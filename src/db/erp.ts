import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { db, runDbTasks } from './index.ts';
import { timeAsync } from '../server/perfTiming.ts';
import { AppError, appError } from '../server/errors.ts';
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
  bankAccounts,
  bomByproducts,
  bomChangeLog,
  bomLines,
  bomOperations,
  boms,
  clientMaterialReceipts,
  companies,
  companyAccountingConfigs,
  companySettings,
  componentPickingLines,
  componentPickingRequests,
  customerDeliveryOrderLines,
  customerDeliveryOrders,
  deliveryInstructionLines,
  deliveryInstructions,
  externalIntegrations,
  fgReceiptTransfers,
  fiscalPeriods,
  goodsReceiptLines,
  goodsReceipts,
  intercompanyTransactions,
  internalWarehouseDoLines,
  internalWarehouseDos,
  invoiceLines,
  invoices,
  journalEntries,
  journalItems,
  journals,
  manufacturingOrders,
  materialReturnLines,
  materialReturns,
  moMaterialMoves,
  moUnbuilds,
  moWorkorders,
  partners,
  payments,
  poMessages,
  productionOutputs,
  products,
  purchaseOrderLines,
  purchaseOrders,
  purchaseRequests,
  qcInspections,
  qcSortingRecords,
  rejectRecords,
  reorderRules,
  repairMessages,
  repairOrders,
  salesOrderLines,
  salesOrders,
  stockLots,
  stockMoves,
  stockScraps,
  taxConfigurations,
  users,
  vendorReturnLines,
  vendorReturns,
  warehouseLocations,
  warehouses,
  workcenters,
  workspaceMembers,
} from './schema.ts';
import { ensureStarterData } from './seed.ts';
import { getSettingsBundle } from './settings.ts';
import { ensureCompanyAccountingDefaults, listChartOfAccounts } from './coa.ts';
import { listCompanyUsers } from './users.ts';
import { getQualityBundle } from './quality.ts';
import { warehouseMasterCache } from './cache.ts';

const VALID_WORKSPACE_MODULES = new Set([
  'home',
  'dashboard',
  'sales',
  'purchase',
  'inventory',
  'manufacturing',
  'quality',
  'shopfloor',
  'invoicing',
  'expenses',
  'contacts',
  'settings',
  'all',
]);

export const VALID_WORKSPACE_TABLES = new Set<string>([
  'partners',
  'products',
  'stockLots',
  'boms',
  'bomLines',
  'bomOperations',
  'bomByproducts',
  'bomChangeLogs',
  'workcenters',
  'salesOrders',
  'salesOrderLines',
  'manufacturingOrders',
  'moMaterialMoves',
  'moWorkorders',
  'purchaseOrders',
  'purchaseOrderLines',
  'clientMaterialReceipts',
  'invoices',
  'invoiceLines',
  'accounts',
  'registeredUsers',
  'userCompanyMatrix',
  'workspaceMembers',
  'externalIntegrations',
  'quality',
  'purchaseRequests',
  'deliveryInstructions',
  'deliveryInstructionLines',
  'internalWarehouseDos',
  'internalWarehouseDoLines',
  'customerDeliveryOrders',
  'customerDeliveryOrderLines',
  'stockMoves',
  'stockScraps',
  'moUnbuilds',
  'reorderRules',
  'fgReceiptTransfers',
  'intercompanyTransactions',
  'auditLogs',
  'warehouses',
  'warehouseLocations',
  'componentPickingRequests',
  'componentPickingLines',
  'productionOutputs',
  'materialReturns',
  'materialReturnLines',
  'goodsReceipts',
  'goodsReceiptLines',
  'qcInspections',
  'qcSortingRecords',
  'rejectRecords',
  'vendorReturns',
  'vendorReturnLines',
  'journals',
  'taxConfigurations',
  'fiscalPeriods',
  'bankAccounts',
  'accountingConfig',
  'journalEntries',
  'journalItems',
  'payments',
  'allCompanies',
  'appSettings',
]);

export function resolveWorkspaceDataNeeds(modules?: string[], tables?: string[]) {
  const hasExplicitTables = Array.isArray(tables);
  const validTables = hasExplicitTables
    ? Array.from(
        new Set(
          tables
            .map((t) => t.trim())
            .filter((t) => VALID_WORKSPACE_TABLES.has(t))
        )
      )
    : [];
  const useTables = hasExplicitTables;
  const tableSet = new Set(validTables);

  const clean = (modules || [])
    .map((m) => m.trim().toLowerCase())
    .filter((m) => VALID_WORKSPACE_MODULES.has(m));
  const full = !useTables && (clean.length === 0 || clean.includes('all'));
  const modSet = new Set(clean);
  const has = (...keys: string[]) => !useTables && (full || keys.some((k) => modSet.has(k)));
  const needTable = (name: string, ...mods: string[]) =>
    useTables ? tableSet.has(name) : has(...mods);

  return {
    full,
    useTables,
    loadedTables: useTables ? validTables : [],
    normalizedModules: useTables ? [] : full ? ['all'] : Array.from(modSet),
    partners: needTable('partners', 'sales', 'purchase', 'inventory', 'manufacturing', 'quality', 'shopfloor', 'invoicing', 'expenses', 'contacts'),
    products: needTable('products', 'sales', 'purchase', 'inventory', 'manufacturing', 'quality', 'shopfloor', 'invoicing'),
    stockLots: needTable('stockLots', 'purchase', 'inventory', 'manufacturing', 'quality', 'invoicing'),
    boms: needTable('boms', 'sales', 'inventory', 'manufacturing', 'quality', 'shopfloor'),
    bomLines: needTable('bomLines', 'sales', 'inventory', 'manufacturing', 'shopfloor'),
    bomOperations: needTable('bomOperations', 'sales', 'inventory', 'manufacturing', 'shopfloor'),
    bomByproducts: needTable('bomByproducts', 'sales', 'inventory', 'manufacturing', 'shopfloor'),
    bomChangeLogs: needTable('bomChangeLogs', 'sales', 'inventory', 'manufacturing', 'shopfloor'),
    workcenters: needTable('workcenters', 'inventory', 'manufacturing', 'shopfloor'),
    salesOrders: needTable('salesOrders', 'sales', 'purchase', 'inventory', 'manufacturing', 'quality', 'invoicing'),
    salesOrderLines: needTable('salesOrderLines', 'sales', 'purchase', 'inventory', 'manufacturing', 'invoicing'),
    manufacturingOrders: needTable('manufacturingOrders', 'sales', 'purchase', 'inventory', 'manufacturing', 'quality', 'shopfloor'),
    moMaterialMoves: needTable('moMaterialMoves', 'inventory', 'manufacturing', 'shopfloor'),
    moWorkorders: needTable('moWorkorders', 'inventory', 'manufacturing', 'shopfloor'),
    purchaseOrders: needTable('purchaseOrders', 'sales', 'purchase', 'inventory', 'manufacturing', 'quality', 'invoicing'),
    purchaseOrderLines: needTable('purchaseOrderLines', 'sales', 'purchase', 'inventory', 'manufacturing'),
    clientMaterialReceipts: needTable('clientMaterialReceipts', 'sales', 'purchase', 'inventory', 'manufacturing', 'quality'),
    invoices: needTable('invoices', 'sales', 'purchase', 'invoicing', 'manufacturing'),
    invoiceLines: needTable('invoiceLines', 'sales', 'purchase', 'invoicing', 'manufacturing'),
    accounts: needTable('accounts', 'sales', 'purchase', 'inventory', 'manufacturing', 'invoicing', 'expenses'),
    registeredUsers: needTable('registeredUsers', 'home', 'settings', 'manufacturing', 'expenses'),
    userCompanyMatrix: needTable('userCompanyMatrix', 'settings'),
    workspaceMembers: needTable('workspaceMembers', 'settings', 'manufacturing', 'expenses'),
    externalIntegrations: needTable('externalIntegrations', 'settings', 'quality'),
    quality: needTable('quality', 'quality'),
    purchaseRequests: needTable('purchaseRequests', 'purchase', 'manufacturing'),
    deliveryInstructions: needTable('deliveryInstructions', 'sales', 'inventory', 'manufacturing'),
    deliveryInstructionLines: needTable('deliveryInstructionLines', 'sales', 'inventory', 'manufacturing'),
    internalWarehouseDos: needTable('internalWarehouseDos', 'sales', 'inventory', 'invoicing', 'manufacturing'),
    internalWarehouseDoLines: needTable('internalWarehouseDoLines', 'sales', 'inventory', 'invoicing', 'manufacturing'),
    customerDeliveryOrders: needTable('customerDeliveryOrders', 'sales', 'inventory', 'invoicing', 'manufacturing'),
    customerDeliveryOrderLines: needTable('customerDeliveryOrderLines', 'sales', 'inventory', 'invoicing', 'manufacturing'),
    stockMoves: needTable('stockMoves', 'inventory'),
    stockScraps: needTable('stockScraps', 'inventory', 'manufacturing'),
    moUnbuilds: needTable('moUnbuilds', 'inventory', 'manufacturing'),
    reorderRules: needTable('reorderRules', 'inventory', 'manufacturing', 'purchase'),
    fgReceiptTransfers: needTable('fgReceiptTransfers', 'inventory', 'manufacturing'),
    intercompanyTransactions: needTable('intercompanyTransactions', 'invoicing'),
    auditLogs: needTable('auditLogs', 'settings', 'manufacturing', 'purchase'),
    warehouses: needTable('warehouses', 'purchase', 'inventory', 'manufacturing'),
    warehouseLocations: needTable('warehouseLocations', 'purchase', 'inventory', 'manufacturing'),
    componentPickingRequests: needTable('componentPickingRequests', 'inventory', 'manufacturing', 'shopfloor'),
    componentPickingLines: needTable('componentPickingLines', 'inventory', 'manufacturing'),
    productionOutputs: needTable('productionOutputs', 'inventory', 'manufacturing', 'shopfloor'),
    materialReturns: needTable('materialReturns', 'inventory', 'manufacturing'),
    materialReturnLines: needTable('materialReturnLines', 'inventory', 'manufacturing'),
    goodsReceipts: needTable('goodsReceipts', 'purchase', 'inventory', 'quality', 'manufacturing'),
    goodsReceiptLines: needTable('goodsReceiptLines', 'purchase', 'inventory', 'quality', 'manufacturing'),
    qcInspections: needTable('qcInspections', 'inventory', 'quality'),
    qcSortingRecords: needTable('qcSortingRecords', 'inventory', 'quality'),
    rejectRecords: needTable('rejectRecords', 'purchase', 'inventory'),
    vendorReturns: needTable('vendorReturns', 'purchase', 'inventory'),
    vendorReturnLines: needTable('vendorReturnLines', 'purchase', 'inventory'),
    journals: needTable('journals', 'invoicing', 'expenses'),
    taxConfigurations: needTable('taxConfigurations', 'invoicing', 'expenses'),
    fiscalPeriods: needTable('fiscalPeriods', 'invoicing'),
    bankAccounts: needTable('bankAccounts', 'invoicing'),
    accountingConfig: needTable('accountingConfig', 'invoicing'),
    journalEntries: needTable('journalEntries', 'invoicing'),
    journalItems: needTable('journalItems', 'invoicing'),
    payments: needTable('payments', 'invoicing'),
    allCompanies: useTables
      ? tableSet.has('allCompanies') ||
        tableSet.has('warehouses') ||
        tableSet.has('warehouseLocations') ||
        tableSet.has('workcenters')
      : true,
    settingsBundle: useTables
      ? tableSet.has('appSettings') ||
        tableSet.has('workspaceMembers') ||
        tableSet.has('externalIntegrations')
      : true,
  };
}

export interface ErpMutationContext {
  companyId?: number | null;
  companyCode?: string | null;
  companyRole?: string | null;
  actorUserId?: number | null;
  actorRole?: string | null;
  companyUserRole?: string | null;
  approvalLevel?: number | null;
  canCrossCompanyFinance?: boolean;
  isCrossCompanyFinanceSession?: boolean;
}

export type MoOdooState = 'draft' | 'confirmed' | 'progress' | 'to_close' | 'done' | 'cancel';
export type BomConsumptionMode = 'flexible' | 'warning' | 'strict';
export type BomType = 'manufacture' | 'kit' | 'subcontract';

const VALID_BOM_CONSUMPTION_MODES = new Set<string>(['flexible', 'warning', 'strict']);
const VALID_BOM_TYPES = new Set<string>(['manufacture', 'kit', 'subcontract']);
const MANAGER_OVERRIDE_ROLES = new Set<string>(['admin', 'manager']);

export function normalizeBomType(raw?: string | null): BomType {
  const val = String(raw || 'manufacture').toLowerCase().trim();
  if (val === 'phantom') return 'kit';
  if (val === 'subkontrak') return 'subcontract';
  return VALID_BOM_TYPES.has(val) ? (val as BomType) : 'manufacture';
}

export function validateByproductsCostShare(
  items: Array<{ costSharePct?: number | string | null }>
): number {
  let total = 0;
  for (const item of items) {
    const pct = Number(item.costSharePct ?? 0);
    if (!Number.isFinite(pct) || pct < 0) {
      throw appError(
        'err.mo.byproductShareNegative',
        undefined,
        'Porsi biaya (cost_share_pct) byproduct tidak boleh negatif.'
      );
    }
    total += pct;
  }
  const rounded = Number(total.toFixed(2));
  if (rounded > 100.001) {
    throw appError(
      'err.mo.byproductShareOver100',
      { total: rounded },
      `Total porsi biaya (cost_share_pct) byproduct (${rounded}%) melebihi 100%.`
    );
  }
  return rounded;
}

export interface ExplodedBomComponent {
  componentId: number;
  qty: number;
  supplySource: string;
  alternativeGroup: string | null;
  allowancePct: number;
  fromKitBomId: number | null;
}

/**
 * Recursive pure helper to explode kit (phantom) BoMs into leaf child components.
 * Prevents infinite cycles via `visited` set.
 */
export function explodeKitComponents(
  rootProductId: number,
  rootQty: number,
  allBoms: Array<{ id: number; productId: number; bomType?: string | null; isActive?: boolean | null; batchSize: string | number }>,
  allLines: Array<{ bomId: number; componentId: number; qtyPerBatch: string | number; supplySource: string; allowancePct?: string | number | null; alternativeGroup?: string | null }>,
  options?: {
    explodeRootIfKit?: boolean;
    rootSupplySource?: string;
    rootAllowancePct?: number;
    rootAlternativeGroup?: string | null;
    maxDepth?: number;
  }
): ExplodedBomComponent[] {
  const maxDepth = options?.maxDepth ?? 8;
  const activeKitByProduct = new Map<number, (typeof allBoms)[number]>();
  const ordered = [...allBoms].sort((a, b) => Number(b.isActive !== false) - Number(a.isActive !== false) || b.id - a.id);
  for (const b of ordered) {
    if (normalizeBomType(b.bomType) === 'kit' && !activeKitByProduct.has(b.productId)) {
      activeKitByProduct.set(b.productId, b);
    }
  }
  const linesByBom = new Map<number, typeof allLines>();
  for (const l of allLines) {
    const arr = linesByBom.get(l.bomId) || [];
    arr.push(l);
    linesByBom.set(l.bomId, arr);
  }

  const out: ExplodedBomComponent[] = [];
  const visit = (
    productId: number,
    qty: number,
    supplySource: string,
    allowancePct: number,
    alternativeGroup: string | null,
    fromKitBomId: number | null,
    depth: number,
    visited: Set<number>
  ) => {
    const kitBom = activeKitByProduct.get(productId);
    const shouldExplode =
      Boolean(kitBom) &&
      depth < maxDepth &&
      !visited.has(productId) &&
      (depth > 0 || options?.explodeRootIfKit !== false);

    if (shouldExplode && kitBom) {
      const kitLines = linesByBom.get(kitBom.id) || [];
      if (kitLines.length > 0) {
        const batchBase = Math.max(1e-6, Number(kitBom.batchSize || 1));
        const nextVisited = new Set(visited);
        nextVisited.add(productId);
        for (const kl of kitLines) {
          const childAllowance = Math.max(0, Number(kl.allowancePct || 0));
          const childQty = Number(((qty / batchBase) * Number(kl.qtyPerBatch || 0)).toFixed(3));
          if (childQty <= 0) continue;
          visit(
            kl.componentId,
            childQty,
            kl.supplySource || supplySource,
            childAllowance,
            kl.alternativeGroup?.trim() || null,
            kitBom.id,
            depth + 1,
            nextVisited
          );
        }
        return;
      }
    }

    out.push({
      componentId: productId,
      qty: Number(qty.toFixed(3)),
      supplySource,
      alternativeGroup,
      allowancePct,
      fromKitBomId,
    });
  };

  visit(
    rootProductId,
    rootQty,
    options?.rootSupplySource || 'factory_stock',
    options?.rootAllowancePct || 0,
    options?.rootAlternativeGroup ?? null,
    null,
    0,
    new Set()
  );
  return out;
}

async function resolveActorDisplayName(tx: DbExecutor, actorUserId?: number | null): Promise<string | null> {
  if (!actorUserId) return null;
  const [u] = await tx
    .select({ displayName: users.displayName, email: users.email })
    .from(users)
    .where(eq(users.id, actorUserId))
    .limit(1);
  return u?.displayName || u?.email || `User #${actorUserId}`;
}

async function logBomChange(
  tx: DbExecutor,
  params: {
    userId: number;
    companyId: number;
    bomId: number;
    changedByUserId?: number | null;
    fieldName: string;
    oldValue?: string | null;
    newValue?: string | null;
    summary?: string | null;
  }
): Promise<void> {
  const actorName = await resolveActorDisplayName(tx, params.changedByUserId ?? params.userId);
  await tx.insert(bomChangeLog).values({
    userId: params.userId,
    companyId: params.companyId,
    bomId: params.bomId,
    changedByUserId: params.changedByUserId ?? params.userId,
    changedByName: actorName,
    fieldName: params.fieldName,
    oldValue: params.oldValue ?? null,
    newValue: params.newValue ?? null,
    summary: params.summary ?? null,
  });
}

function normalizeBomConsumption(raw?: string | null): BomConsumptionMode {
  const val = String(raw || 'flexible').toLowerCase().trim();
  return VALID_BOM_CONSUMPTION_MODES.has(val) ? (val as BomConsumptionMode) : 'flexible';
}

function isManagerOverrideAllowed(ctx?: ErpMutationContext): boolean {
  if (!ctx) return false;
  if (ctx.actorRole && MANAGER_OVERRIDE_ROLES.has(ctx.actorRole.toLowerCase())) return true;
  if (ctx.companyUserRole && MANAGER_OVERRIDE_ROLES.has(ctx.companyUserRole.toLowerCase())) {
    return true;
  }
  if (typeof ctx.approvalLevel === 'number' && ctx.approvalLevel >= 2) return true;
  return false;
}

/**
 * Satu-satunya sumber kebenaran server untuk menghitung kolom `state` MO ala Odoo
 * dari rincian `stage` historis dan status `mo_workorders`.
 */
export function computeMoState(
  stage: string,
  workorders?: Array<{ state: string }> | null
): MoOdooState {
  if (stage === 'cancelled') return 'cancel';
  if (stage === 'done') return 'done';
  if (stage === 'draft') return 'draft';
  if (stage === 'qc_passed') return 'to_close';

  const activeWos = (workorders || []).filter((w) => w.state !== 'cancel');
  if (activeWos.length > 0 && activeWos.every((w) => w.state === 'done')) {
    return 'to_close';
  }
  if (activeWos.some((w) => w.state === 'progress' || w.state === 'done')) {
    return 'progress';
  }
  if (stage === 'weighing_mixing' || stage === 'filling_packaging') {
    return 'progress';
  }
  return 'confirmed';
}

async function syncMoState(tx: DbExecutor, moId: number): Promise<MoOdooState> {
  const [mo] = await tx
    .select({ id: manufacturingOrders.id, stage: manufacturingOrders.stage })
    .from(manufacturingOrders)
    .where(eq(manufacturingOrders.id, moId))
    .limit(1);
  if (!mo) return 'confirmed';
  const wos = await tx
    .select({ state: moWorkorders.state })
    .from(moWorkorders)
    .where(eq(moWorkorders.moId, moId));
  const nextState = computeMoState(mo.stage, wos);
  await tx
    .update(manufacturingOrders)
    .set({ state: nextState })
    .where(eq(manufacturingOrders.id, moId));
  return nextState;
}

// ============================================================================
// TAHAP 7: MANUAL LOT & EXPIRY VALIDATION HELPERS (PURE + DB)
// ============================================================================

export function normalizeBatchLot(raw?: string | null): string {
  return String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

const VALID_LOT_FORMAT_RE = /^[A-Z0-9][A-Z0-9\-_/. ]*$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidCalendarDate(dateStr: string): boolean {
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const [yStr, mStr, dStr] = dateStr.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function validateBatchLotFormat(
  raw?: string | null,
  options?: { required?: boolean; label?: string }
): string {
  const normalized = normalizeBatchLot(raw);
  const label = options?.label || 'Nomor Lot';
  if (!normalized) {
    if (options?.required) {
      throw appError(
        'err.lot.required',
        { label },
        `${label} wajib diisi secara manual sebelum melanjutkan.`
      );
    }
    return '';
  }
  if (normalized.length > 64) {
    throw appError(
      'err.lot.tooLong',
      { label, value: normalized },
      `${label} "${normalized}" terlalu panjang (maksimal 64 karakter).`
    );
  }
  if (!VALID_LOT_FORMAT_RE.test(normalized)) {
    throw appError(
      'err.lot.invalidFormat',
      { label, value: normalized },
      `Format ${label} "${normalized}" tidak valid. Gunakan huruf, angka, spasi tunggal, atau simbol - _ / .`
    );
  }
  return normalized;
}

export function validateExpiryDate(
  raw: string | null | undefined,
  lotNumber: string,
  productionDate?: string | null
): string {
  const cleanLot = normalizeBatchLot(lotNumber) || '(tanpa nomor lot)';
  const cleanExpiry = String(raw ?? '').trim();
  if (!cleanExpiry) {
    throw appError(
      'err.lot.expiryRequired',
      { lot: cleanLot },
      `Tanggal kedaluwarsa wajib diisi untuk lot ${cleanLot}`
    );
  }
  if (!isValidCalendarDate(cleanExpiry)) {
    throw appError(
      'err.lot.expiryInvalidFormat',
      { date: cleanExpiry, lot: cleanLot },
      `Format tanggal kedaluwarsa tidak valid (${cleanExpiry}) untuk lot ${cleanLot}. Gunakan format YYYY-MM-DD.`
    );
  }
  const cleanProdDate = String(productionDate ?? '').trim().slice(0, 10);
  if (cleanProdDate && isValidCalendarDate(cleanProdDate) && cleanExpiry <= cleanProdDate) {
    throw appError(
      'err.lot.expiryBeforeProduction',
      { expiry: cleanExpiry, lot: cleanLot, prodDate: cleanProdDate },
      `Tanggal kedaluwarsa (${cleanExpiry}) untuk lot ${cleanLot} harus lebih besar dari tanggal produksi (${cleanProdDate}).`
    );
  }
  return cleanExpiry;
}

export function isExpiryWithinMonths(
  expiryDate?: string | null,
  months = 6,
  refDate?: string
): boolean {
  const cleanExp = String(expiryDate ?? '').trim().slice(0, 10);
  if (!isValidCalendarDate(cleanExp)) return false;
  const baseStr = refDate && isValidCalendarDate(refDate) ? refDate : todayDate();
  const [by, bm, bd] = baseStr.split('-').map(Number);
  const threshold = new Date(Date.UTC(by, bm - 1 + months, bd));
  const thresholdStr = threshold.toISOString().slice(0, 10);
  return cleanExp < thresholdStr;
}

export interface LotProductRow {
  id: number;
  moNumber: string;
  productId: number;
  batchLotNumber: string;
  productName?: string | null;
}

export function checkLotProductUniqueness(
  existingRows: LotProductRow[],
  candidate: { productId: number; batchLotNumber: string; excludeMoId?: number }
): { ok: boolean; normalizedLot: string; conflict?: LotProductRow; sameProductMatches: LotProductRow[] } {
  const normalizedLot = normalizeBatchLot(candidate.batchLotNumber);
  if (!normalizedLot) {
    return { ok: true, normalizedLot: '', sameProductMatches: [] };
  }
  const sameProductMatches: LotProductRow[] = [];
  for (const row of existingRows) {
    if (candidate.excludeMoId && row.id === candidate.excludeMoId) continue;
    if (normalizeBatchLot(row.batchLotNumber) !== normalizedLot) continue;
    if (row.productId !== candidate.productId) {
      return { ok: false, normalizedLot, conflict: row, sameProductMatches };
    }
    sameProductMatches.push(row);
  }
  return { ok: true, normalizedLot, sameProductMatches };
}

export interface LotExpiryRecord {
  source: string;
  productId: number;
  lotNumber: string;
  expiryDate: string | null | undefined;
}

export function checkLotExpiryConsistency(
  existingRecords: LotExpiryRecord[],
  candidate: { productId: number; lotNumber: string; expiryDate: string }
): { ok: boolean; conflict?: { source: string; expiryDate: string } } {
  const normalizedLot = normalizeBatchLot(candidate.lotNumber);
  const cleanExpiry = String(candidate.expiryDate ?? '').trim();
  if (!normalizedLot || !cleanExpiry) return { ok: true };
  for (const rec of existingRecords) {
    if (rec.productId !== candidate.productId) continue;
    if (normalizeBatchLot(rec.lotNumber) !== normalizedLot) continue;
    const recExp = String(rec.expiryDate ?? '').trim();
    if (recExp && recExp !== cleanExpiry) {
      return { ok: false, conflict: { source: rec.source, expiryDate: recExp } };
    }
  }
  return { ok: true };
}

async function assertUniqueBatchLot(
  tx: DbExecutor,
  companyId: number,
  batchLotNumber: string,
  productId: number,
  excludeMoId?: number
): Promise<void> {
  const normalized = normalizeBatchLot(batchLotNumber);
  if (!normalized) return;
  const rows = await tx
    .select({
      id: manufacturingOrders.id,
      moNumber: manufacturingOrders.moNumber,
      productId: manufacturingOrders.productId,
      batchLotNumber: manufacturingOrders.batchLotNumber,
      productName: products.name,
    })
    .from(manufacturingOrders)
    .leftJoin(products, eq(products.id, manufacturingOrders.productId))
    .where(
      and(
        eq(manufacturingOrders.companyId, companyId),
        sql`upper(btrim(${manufacturingOrders.batchLotNumber})) = ${normalized}`
      )
    );
  const check = checkLotProductUniqueness(rows, {
    productId,
    batchLotNumber: normalized,
    excludeMoId,
  });
  if (!check.ok && check.conflict) {
    const prodLabel = check.conflict.productName || `ID #${check.conflict.productId}`;
    throw appError(
      'err.lot.duplicateDifferentProduct',
      { lot: normalized, product: prodLabel, moNumber: check.conflict.moNumber },
      `Nomor Lot "${normalized}" sudah digunakan oleh produk berbeda (${prodLabel}) pada ${check.conflict.moNumber}. Satu nomor lot hanya boleh dipakai ulang untuk produk yang sama.`
    );
  }
}

async function assertConsistentLotExpiry(
  tx: DbExecutor,
  companyId: number,
  productId: number,
  lotNumber: string,
  expiryDate: string,
  excludeMoId?: number
): Promise<void> {
  const normalizedLot = normalizeBatchLot(lotNumber);
  const cleanExpiry = String(expiryDate ?? '').trim();
  if (!normalizedLot || !cleanExpiry) return;

  const [moRows, outRows, lotRows] = await Promise.all([
    tx
      .select({
        id: manufacturingOrders.id,
        moNumber: manufacturingOrders.moNumber,
        productId: manufacturingOrders.productId,
        lotNumber: manufacturingOrders.batchLotNumber,
        expiryDate: manufacturingOrders.expiryDate,
      })
      .from(manufacturingOrders)
      .where(
        and(
          eq(manufacturingOrders.companyId, companyId),
          eq(manufacturingOrders.productId, productId),
          sql`upper(btrim(${manufacturingOrders.batchLotNumber})) = ${normalizedLot}`
        )
      ),
    tx
      .select({
        id: productionOutputs.id,
        moNumber: manufacturingOrders.moNumber,
        productId: manufacturingOrders.productId,
        lotNumber: productionOutputs.batchLotNumber,
        expiryDate: productionOutputs.expiryDate,
      })
      .from(productionOutputs)
      .innerJoin(manufacturingOrders, eq(manufacturingOrders.id, productionOutputs.moId))
      .where(
        and(
          eq(productionOutputs.companyId, companyId),
          eq(manufacturingOrders.productId, productId),
          sql`upper(btrim(${productionOutputs.batchLotNumber})) = ${normalizedLot}`
        )
      ),
    tx
      .select({
        id: stockLots.id,
        productId: stockLots.productId,
        lotNumber: stockLots.lotNumber,
        expiryDate: stockLots.expiryDate,
        warehouseLocation: stockLots.warehouseLocation,
      })
      .from(stockLots)
      .where(
        and(
          eq(stockLots.companyId, companyId),
          eq(stockLots.productId, productId),
          sql`upper(btrim(${stockLots.lotNumber})) = ${normalizedLot}`
        )
      ),
  ]);

  const records: LotExpiryRecord[] = [
    ...moRows
      .filter((r) => !(excludeMoId && r.id === excludeMoId))
      .map((r) => ({
        source: `MO ${r.moNumber}`,
        productId: r.productId,
        lotNumber: r.lotNumber,
        expiryDate: r.expiryDate,
      })),
    ...outRows.map((r) => ({
      source: `Laporan Produksi ${r.moNumber}`,
      productId: r.productId,
      lotNumber: r.lotNumber,
      expiryDate: r.expiryDate,
    })),
    ...lotRows.map((r) => ({
      source: `Stok Lot (${r.warehouseLocation})`,
      productId: r.productId,
      lotNumber: r.lotNumber,
      expiryDate: r.expiryDate,
    })),
  ];

  const check = checkLotExpiryConsistency(records, {
    productId,
    lotNumber: normalizedLot,
    expiryDate: cleanExpiry,
  });
  if (!check.ok && check.conflict) {
    throw appError(
      'err.lot.expiryConflict',
      {
        lot: normalizedLot,
        expiry: cleanExpiry,
        existingExpiry: check.conflict.expiryDate,
        source: check.conflict.source,
      },
      `Tanggal kedaluwarsa untuk lot "${normalizedLot}" (${cleanExpiry}) berbeda dengan tanggal yang sudah tercatat (${check.conflict.expiryDate}) pada ${check.conflict.source}.`
    );
  }
}

async function generateUniqueBackorderLot(
  tx: DbExecutor,
  companyId: number,
  productId: number,
  baseLot: string,
  startSeq: number
): Promise<{ batchLotNumber: string; seq: number }> {
  const normalizedBase = normalizeBatchLot(baseLot);
  if (!normalizedBase) {
    return { batchLotNumber: '', seq: Math.max(1, startSeq) };
  }
  let seq = Math.max(1, startSeq);
  while (seq < startSeq + 500) {
    const candidate = `${normalizedBase}-BO${seq}`;
    const [dup] = await tx
      .select({ id: manufacturingOrders.id })
      .from(manufacturingOrders)
      .where(
        and(
          eq(manufacturingOrders.companyId, companyId),
          sql`${manufacturingOrders.productId} <> ${productId}`,
          sql`upper(btrim(${manufacturingOrders.batchLotNumber})) = ${candidate}`
        )
      )
      .limit(1);
    if (!dup) return { batchLotNumber: candidate, seq };
    seq += 1;
  }
  return { batchLotNumber: `${normalizedBase}-BO${Date.now()}`, seq };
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

export function enrichSalesOrder<T extends typeof salesOrders.$inferSelect>(
  row: T,
  lineAgg?: { qtyDelivered?: number; qtyInvoiced?: number }
) {
  const m = row.notes?.match(DO_TAG_REGEX);
  const parsedQty = m ? Number(m[1]) : 0;
  const isDeliveredState = DELIVERED_SO_STATES.has(row.state);
  const legacyQtyDeliveredNum =
    Number.isFinite(parsedQty) && parsedQty > 0
      ? parsedQty
      : isDeliveredState
        ? Number(row.qtyOrdered || 0)
        : 0;
  const qtyDeliveredNum = Math.max(legacyQtyDeliveredNum, Number(lineAgg?.qtyDelivered || 0));
  const qtyInvoicedNum = Math.max(0, Number(lineAgg?.qtyInvoiced || 0));
  const totalOrdered = Number(row.qtyOrdered || 0);
  const resolvedDeliveryStatus =
    qtyDeliveredNum <= 0.001
      ? row.deliveryStatus || 'nothing'
      : totalOrdered > 0 && qtyDeliveredNum >= totalOrdered - 0.001
        ? 'full'
        : 'partial';
  const resolvedInvoiceStatus =
    qtyInvoicedNum > 0.001
      ? totalOrdered > 0 && qtyInvoicedNum >= totalOrdered - 0.001
        ? 'invoiced'
        : 'partial'
      : qtyDeliveredNum > 0.001 && (!row.invoiceStatus || row.invoiceStatus === 'no')
        ? 'to_invoice'
        : row.invoiceStatus || 'no';
  return {
    ...row,
    notes: stripDoQtyTag(row.notes),
    qtyDelivered: qtyDeliveredNum.toFixed(2),
    qtyInvoiced: qtyInvoicedNum.toFixed(2),
    deliveryStatus: resolvedDeliveryStatus,
    invoiceStatus: resolvedInvoiceStatus,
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
  selectedCompanyIds?: number[] | null,
  modules?: string[],
  tables?: string[]
) {
  return timeAsync('workspace_total', async () => {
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
    const need = resolveWorkspaceDataNeeds(modules, tables);

    const fetchWave1 = () =>
      mcReady
        ? timeAsync('workspace_wave1', () =>
            runDbTasks([
            // 0: partners
            () =>
              need.partners
                ? timeAsync('q_partners', () =>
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
                      .orderBy(desc(partners.id))
                  )
                : Promise.resolve([]),
            // 1: products
            () =>
              need.products
                ? timeAsync('q_products', () =>
                    db
                      .select()
                      .from(products)
                      .where(
                        hasScope
                          ? and(
                              eq(products.userId, userId),
                              eq(products.isActive, true),
                              or(
                                inScope(products.companyId),
                                eq(products.isShared, true),
                                isNull(products.companyId)
                              )
                            )
                          : and(eq(products.userId, userId), eq(products.isActive, true))
                      )
                      .orderBy(desc(products.id))
                  )
                : Promise.resolve([]),
            // 2: stockLots
            () =>
              need.stockLots
                ? timeAsync('q_stock_lots', () =>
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
                      .orderBy(desc(stockLots.id))
                  )
                : Promise.resolve([]),
            // 3: boms
            () =>
              need.boms
                ? timeAsync('q_boms', () =>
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
                      .orderBy(desc(boms.id))
                  )
                : Promise.resolve([]),
            // 4: salesOrders
            () =>
              need.salesOrders
                ? timeAsync('q_sales_orders', () =>
                    db
                      .select()
                      .from(salesOrders)
                      .where(
                        hasScope
                          ? and(eq(salesOrders.userId, userId), inScope(salesOrders.companyId))
                          : eq(salesOrders.userId, userId)
                      )
                      .orderBy(desc(salesOrders.id))
                  )
                : Promise.resolve([]),
            // 5: manufacturingOrders
            () =>
              need.manufacturingOrders
                ? timeAsync('q_manufacturing_orders', () =>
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
                      .orderBy(desc(manufacturingOrders.id))
                  )
                : Promise.resolve([]),
            // 6: moMaterialMoves
            () =>
              need.moMaterialMoves
                ? timeAsync('q_mo_material_moves', () =>
                    db
                      .select()
                      .from(moMaterialMoves)
                      .where(
                        hasScope
                          ? and(
                              eq(moMaterialMoves.userId, userId),
                              or(
                                inScope(moMaterialMoves.companyId),
                                inScope(moMaterialMoves.ownerCompanyId)
                              )
                            )
                          : eq(moMaterialMoves.userId, userId)
                      )
                  )
                : Promise.resolve([]),
            // 7: purchaseOrders
            () =>
              need.purchaseOrders
                ? timeAsync('q_purchase_orders', () =>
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
                      .orderBy(desc(purchaseOrders.id))
                  )
                : Promise.resolve([]),
            // 8: clientMaterialReceipts
            () =>
              need.clientMaterialReceipts
                ? timeAsync('q_client_material_receipts', () =>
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
                      .orderBy(desc(clientMaterialReceipts.id))
                  )
                : Promise.resolve([]),
            // 9: invoices
            () =>
              need.invoices
                ? timeAsync('q_invoices', () =>
                    db
                      .select()
                      .from(invoices)
                      .where(
                        hasScope
                          ? and(eq(invoices.userId, userId), inScope(invoices.companyId))
                          : eq(invoices.userId, userId)
                      )
                      .orderBy(desc(invoices.id))
                  )
                : Promise.resolve([]),
            // 10: workspaceMembers
            () =>
              need.workspaceMembers
                ? timeAsync('q_workspace_members', () =>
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
                      .orderBy(desc(workspaceMembers.id))
                  )
                : Promise.resolve([]),
            // 11: externalIntegrations
            () =>
              need.externalIntegrations
                ? timeAsync('q_external_integrations', () =>
                    db
                      .select()
                      .from(externalIntegrations)
                      .where(eq(externalIntegrations.userId, userId))
                      .orderBy(desc(externalIntegrations.id))
                  )
                : Promise.resolve([]),
            // 12: productMetaMap (fast single-row query when products requested without all externalIntegrations)
            () =>
              need.products && !need.externalIntegrations
                ? timeAsync('q_product_meta_map', () => readProductMetaMap(userId))
                : Promise.resolve({ rowId: null, map: {} }),
            // 13: accounts
            () =>
              need.accounts
                ? timeAsync('q_accounts', () =>
                    listChartOfAccounts(userId, hasScope ? targetCompanyIds : null)
                  )
                : Promise.resolve([]),
            // 14: registeredUsers
            () =>
              includeRegisteredUsers && need.registeredUsers
                ? timeAsync('q_registered_users', () => listCompanyUsers(userId))
                : Promise.resolve([]),
            // 15: allCompanies (30s cached)
            () =>
              need.allCompanies
                ? timeAsync('q_all_companies', () => listWorkspaceCompanies(userId))
                : Promise.resolve([]),
            // 16: userCompanyMatrix
            () =>
              includeRegisteredUsers && need.userCompanyMatrix
                ? timeAsync('q_user_company_matrix', () => listUserCompanyMatrix(userId))
                : Promise.resolve([]),
            // 17: salesOrderLines
            () =>
              need.salesOrderLines && hasScope
                ? timeAsync('q_sales_order_lines', () =>
                    db
                      .select()
                      .from(salesOrderLines)
                      .where(and(eq(salesOrderLines.userId, userId), inScope(salesOrderLines.companyId)))
                      .orderBy(asc(salesOrderLines.lineOrder), asc(salesOrderLines.id))
                  )
                : Promise.resolve([]),
            // 18: purchaseRequests
            () =>
              need.purchaseRequests && hasScope
                ? timeAsync('q_purchase_requests', () =>
                    db
                      .select()
                      .from(purchaseRequests)
                      .where(
                        and(
                          eq(purchaseRequests.userId, userId),
                          or(
                            inScope(purchaseRequests.companyId),
                            inScope(purchaseRequests.tradingOwnerId),
                            inScope(purchaseRequests.buyerCompanyId),
                            inScope(purchaseRequests.physicalCompanyId)
                          )
                        )
                      )
                      .orderBy(desc(purchaseRequests.id))
                  )
                : Promise.resolve([]),
            // 19: deliveryInstructions
            () =>
              need.deliveryInstructions && hasScope
                ? timeAsync('q_delivery_instructions', () =>
                    db
                      .select()
                      .from(deliveryInstructions)
                      .where(
                        or(
                          inScope(deliveryInstructions.companyId),
                          inScope(deliveryInstructions.tradingCompanyId)
                        )
                      )
                      .orderBy(desc(deliveryInstructions.id))
                  )
                : Promise.resolve([]),
            // 20: internalWarehouseDos
            () =>
              need.internalWarehouseDos && hasScope
                ? timeAsync('q_internal_warehouse_dos', () =>
                    db
                      .select()
                      .from(internalWarehouseDos)
                      .where(
                        or(
                          inScope(internalWarehouseDos.companyId),
                          inScope(internalWarehouseDos.ownerCompanyId)
                        )
                      )
                      .orderBy(desc(internalWarehouseDos.id))
                  )
                : Promise.resolve([]),
            // 21: customerDeliveryOrders
            () =>
              need.customerDeliveryOrders && hasScope
                ? timeAsync('q_customer_delivery_orders', () =>
                    db
                      .select()
                      .from(customerDeliveryOrders)
                      .where(inScope(customerDeliveryOrders.companyId))
                      .orderBy(desc(customerDeliveryOrders.id))
                  )
                : Promise.resolve([]),
            // 22: stockMoves
            () =>
              need.stockMoves && hasScope
                ? timeAsync('q_stock_moves', () =>
                    db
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
                  )
                : Promise.resolve([]),
            // 23: fgReceiptTransfers
            () =>
              need.fgReceiptTransfers && hasScope
                ? timeAsync('q_fg_receipt_transfers', () =>
                    db
                      .select()
                      .from(fgReceiptTransfers)
                      .where(
                        or(
                          inScope(fgReceiptTransfers.companyId),
                          inScope(fgReceiptTransfers.ownerCompanyId)
                        )
                      )
                      .orderBy(desc(fgReceiptTransfers.id))
                  )
                : Promise.resolve([]),
            // 24: intercompanyTransactions
            () =>
              need.intercompanyTransactions && hasScope
                ? timeAsync('q_intercompany_transactions', () =>
                    db
                      .select()
                      .from(intercompanyTransactions)
                      .where(
                        or(
                          inScope(intercompanyTransactions.sourceCompanyId),
                          inScope(intercompanyTransactions.targetCompanyId)
                        )
                      )
                      .orderBy(desc(intercompanyTransactions.id))
                  )
                : Promise.resolve([]),
            // 25: auditLogs
            () =>
              need.auditLogs && hasScope
                ? timeAsync('q_audit_logs', () =>
                    db
                      .select()
                      .from(auditLogs)
                      .where(inScope(auditLogs.companyId))
                      .orderBy(desc(auditLogs.id))
                      .limit(100)
                  )
                : Promise.resolve([]),
            // 26: componentPickingRequests
            () =>
              need.componentPickingRequests && hasScope
                ? timeAsync('q_component_picking_requests', () =>
                    db
                      .select()
                      .from(componentPickingRequests)
                      .where(
                        or(
                          inScope(componentPickingRequests.companyId),
                          inScope(componentPickingRequests.ownerCompanyId)
                        )
                      )
                      .orderBy(desc(componentPickingRequests.id))
                  )
                : Promise.resolve([]),
            // 27: materialReturns
            () =>
              need.materialReturns && hasScope
                ? timeAsync('q_material_returns', () =>
                    db
                      .select()
                      .from(materialReturns)
                      .where(
                        or(
                          inScope(materialReturns.companyId),
                          inScope(materialReturns.ownerCompanyId)
                        )
                      )
                      .orderBy(desc(materialReturns.id))
                  )
                : Promise.resolve([]),
            // 28: goodsReceipts
            () =>
              need.goodsReceipts && hasScope
                ? timeAsync('q_goods_receipts', () =>
                    db
                      .select()
                      .from(goodsReceipts)
                      .where(
                        or(inScope(goodsReceipts.companyId), inScope(goodsReceipts.ownerCompanyId))
                      )
                      .orderBy(desc(goodsReceipts.id))
                  )
                : Promise.resolve([]),
            // 29: qcInspections
            () =>
              need.qcInspections && hasScope
                ? timeAsync('q_qc_inspections', () =>
                    db
                      .select()
                      .from(qcInspections)
                      .where(
                        or(inScope(qcInspections.companyId), inScope(qcInspections.ownerCompanyId))
                      )
                      .orderBy(desc(qcInspections.id))
                  )
                : Promise.resolve([]),
            // 30: qcSortingRecords
            () =>
              need.qcSortingRecords && hasScope
                ? timeAsync('q_qc_sorting_records', () =>
                    db
                      .select()
                      .from(qcSortingRecords)
                      .where(
                        or(
                          inScope(qcSortingRecords.companyId),
                          inScope(qcSortingRecords.ownerCompanyId)
                        )
                      )
                      .orderBy(desc(qcSortingRecords.id))
                  )
                : Promise.resolve([]),
            // 31: rejectRecords
            () =>
              need.rejectRecords && hasScope
                ? timeAsync('q_reject_records', () =>
                    db
                      .select()
                      .from(rejectRecords)
                      .where(
                        or(inScope(rejectRecords.companyId), inScope(rejectRecords.ownerCompanyId))
                      )
                      .orderBy(desc(rejectRecords.id))
                  )
                : Promise.resolve([]),
            // 32: vendorReturns
            () =>
              need.vendorReturns && hasScope
                ? timeAsync('q_vendor_returns', () =>
                    db
                      .select()
                      .from(vendorReturns)
                      .where(
                        or(
                          inScope(vendorReturns.companyId),
                          inScope(vendorReturns.buyerCompanyId),
                          inScope(vendorReturns.ownerCompanyId)
                        )
                      )
                      .orderBy(desc(vendorReturns.id))
                  )
                : Promise.resolve([]),
            // 33: journals
            () =>
              need.journals && hasScope
                ? timeAsync('q_journals', () =>
                    db.select().from(journals).where(inScope(journals.companyId)).orderBy(asc(journals.id))
                  )
                : Promise.resolve([]),
            // 34: taxConfigurations
            () =>
              need.taxConfigurations && hasScope
                ? timeAsync('q_tax_configurations', () =>
                    db
                      .select()
                      .from(taxConfigurations)
                      .where(inScope(taxConfigurations.companyId))
                      .orderBy(asc(taxConfigurations.id))
                  )
                : Promise.resolve([]),
            // 35: fiscalPeriods
            () =>
              need.fiscalPeriods && hasScope
                ? timeAsync('q_fiscal_periods', () =>
                    db
                      .select()
                      .from(fiscalPeriods)
                      .where(inScope(fiscalPeriods.companyId))
                      .orderBy(asc(fiscalPeriods.year), asc(fiscalPeriods.month))
                  )
                : Promise.resolve([]),
            // 36: bankAccounts
            () =>
              need.bankAccounts && hasScope
                ? timeAsync('q_bank_accounts', () =>
                    db
                      .select()
                      .from(bankAccounts)
                      .where(inScope(bankAccounts.companyId))
                      .orderBy(asc(bankAccounts.id))
                  )
                : Promise.resolve([]),
            // 37: accountingConfigs
            () =>
              need.accountingConfig && hasScope
                ? timeAsync('q_accounting_config', () =>
                    db
                      .select()
                      .from(companyAccountingConfigs)
                      .where(inScope(companyAccountingConfigs.companyId))
                  )
                : Promise.resolve([]),
            // 38: journalEntries
            () =>
              need.journalEntries && hasScope
                ? timeAsync('q_journal_entries', () =>
                    db
                      .select()
                      .from(journalEntries)
                      .where(inScope(journalEntries.companyId))
                      .orderBy(desc(journalEntries.entryDate), desc(journalEntries.id))
                      .limit(300)
                  )
                : Promise.resolve([]),
            // 39: payments
            () =>
              need.payments && hasScope
                ? timeAsync('q_payments', () =>
                    db
                      .select()
                      .from(payments)
                      .where(inScope(payments.companyId))
                      .orderBy(desc(payments.paymentDate), desc(payments.id))
                      .limit(300)
                  )
                : Promise.resolve([]),
          ])
          )
        : timeAsync('workspace_wave1_legacy', () =>
            runDbTasks([
            // Legacy single-company schema fallback
            () =>
              need.partners
                ? timeAsync('q_partners_legacy', () =>
                    db
                      .select(LEGACY_PARTNER_COLS)
                      .from(partners)
                      .where(eq(partners.userId, userId))
                      .orderBy(desc(partners.id))
                      .then((rows) => rows.map(normalizeLegacyPartner))
                  )
                : Promise.resolve([]),
            () =>
              need.products
                ? timeAsync('q_products_legacy', () =>
                    db
                      .select(LEGACY_PRODUCT_COLS)
                      .from(products)
                      .where(eq(products.userId, userId))
                      .orderBy(desc(products.id))
                      .then((rows) => rows.map(normalizeLegacyProduct))
                  )
                : Promise.resolve([]),
            () =>
              need.stockLots
                ? timeAsync('q_stock_lots_legacy', () =>
                    db
                      .select(LEGACY_STOCK_LOT_COLS)
                      .from(stockLots)
                      .where(eq(stockLots.userId, userId))
                      .orderBy(desc(stockLots.id))
                      .then((rows) => rows.map(normalizeLegacyStockLot))
                  )
                : Promise.resolve([]),
            () =>
              need.boms
                ? timeAsync('q_boms_legacy', () =>
                    db
                      .select(LEGACY_BOM_COLS)
                      .from(boms)
                      .where(eq(boms.userId, userId))
                      .orderBy(desc(boms.id))
                      .then((rows) => rows.map(normalizeLegacyBom))
                  )
                : Promise.resolve([]),
            () =>
              need.salesOrders
                ? timeAsync('q_sales_orders_legacy', () =>
                    db
                      .select(LEGACY_SALES_ORDER_COLS)
                      .from(salesOrders)
                      .where(eq(salesOrders.userId, userId))
                      .orderBy(desc(salesOrders.id))
                      .then((rows) => rows.map(normalizeLegacySalesOrder))
                  )
                : Promise.resolve([]),
            () =>
              need.manufacturingOrders
                ? timeAsync('q_manufacturing_orders_legacy', () =>
                    db
                      .select(LEGACY_MO_COLS)
                      .from(manufacturingOrders)
                      .where(eq(manufacturingOrders.userId, userId))
                      .orderBy(desc(manufacturingOrders.id))
                      .then((rows) => rows.map(normalizeLegacyMo))
                  )
                : Promise.resolve([]),
            () =>
              need.moMaterialMoves
                ? timeAsync('q_mo_material_moves_legacy', () =>
                    db
                      .select(LEGACY_MO_MOVE_COLS)
                      .from(moMaterialMoves)
                      .where(eq(moMaterialMoves.userId, userId))
                      .then((rows) => rows.map(normalizeLegacyMoMove))
                  )
                : Promise.resolve([]),
            () =>
              need.purchaseOrders
                ? timeAsync('q_purchase_orders_legacy', () =>
                    db
                      .select(LEGACY_PO_COLS)
                      .from(purchaseOrders)
                      .where(eq(purchaseOrders.userId, userId))
                      .orderBy(desc(purchaseOrders.id))
                      .then((rows) => rows.map(normalizeLegacyPo))
                  )
                : Promise.resolve([]),
            () =>
              need.clientMaterialReceipts
                ? timeAsync('q_client_material_receipts_legacy', () =>
                    db
                      .select(LEGACY_CMR_COLS)
                      .from(clientMaterialReceipts)
                      .where(eq(clientMaterialReceipts.userId, userId))
                      .orderBy(desc(clientMaterialReceipts.id))
                      .then((rows) => rows.map(normalizeLegacyCmr))
                  )
                : Promise.resolve([]),
            () =>
              need.invoices
                ? timeAsync('q_invoices_legacy', () =>
                    db
                      .select(LEGACY_INVOICE_COLS)
                      .from(invoices)
                      .where(eq(invoices.userId, userId))
                      .orderBy(desc(invoices.id))
                      .then((rows) => rows.map(normalizeLegacyInvoice))
                  )
                : Promise.resolve([]),
            () =>
              need.workspaceMembers
                ? timeAsync('q_workspace_members_legacy', () =>
                    db
                      .select(LEGACY_WORKSPACE_MEMBER_COLS)
                      .from(workspaceMembers)
                      .where(eq(workspaceMembers.userId, userId))
                      .orderBy(desc(workspaceMembers.id))
                      .then((rows) => rows.map(normalizeLegacyWorkspaceMember))
                  )
                : Promise.resolve([]),
            () =>
              need.externalIntegrations
                ? timeAsync('q_external_integrations_legacy', () =>
                    db
                      .select(LEGACY_EXTERNAL_INTEGRATION_COLS)
                      .from(externalIntegrations)
                      .where(eq(externalIntegrations.userId, userId))
                      .orderBy(desc(externalIntegrations.id))
                      .then((rows) => rows.map(normalizeLegacyExternalIntegration))
                  )
                : Promise.resolve([]),
            () =>
              need.products && !need.externalIntegrations
                ? timeAsync('q_product_meta_map_legacy', () => readProductMetaMap(userId))
                : Promise.resolve({ rowId: null, map: {} }),
            () =>
              need.accounts
                ? timeAsync('q_accounts_legacy', () => listChartOfAccounts(userId, companyId))
                : Promise.resolve([]),
            () =>
              includeRegisteredUsers && need.registeredUsers
                ? timeAsync('q_registered_users_legacy', () => listCompanyUsers(userId))
                : Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
            () => Promise.resolve([]),
          ])
          );

    let wave1 = await fetchWave1();
    if (need.partners && wave1[0].length === 0) {
      const totalPartners = await timeAsync('q_partners_count_check', () =>
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(partners)
          .where(eq(partners.userId, userId))
      );
      if ((totalPartners[0]?.count || 0) === 0) {
        await timeAsync('q_ensure_starter_data', () => ensureStarterData(userId));
        if (mcReady) {
          await timeAsync('q_ensure_mc_baseline', () => ensureMultiCompanyBaselineData(userId));
        }
        wave1 = await fetchWave1();
      }
    }

    const [
      partnerRows,
      productRows,
      lotRows,
      bomRows,
      soRows,
      moRows,
      moMoveRows,
      poRows,
      cmrRows,
      invoiceRows,
      memberRows,
      integrationRows,
      directProductMeta,
      accountRows,
      registeredUsers,
      allCompanies,
      userCompanyMatrix,
      soLineRows,
      prRows,
      diRows,
      intDoRows,
      custDoRows,
      stockMoveRows,
      fgTransferRows,
      icTxRows,
      auditLogRows,
      pickingReqRows,
      materialReturnRows,
      goodsReceiptRows,
      qcInspectionRows,
      qcSortingRows,
      rejectRecordRows,
      vendorReturnRows,
      journalRowsRaw,
      taxConfigRowsRaw,
      fiscalPeriodRowsRaw,
      bankAccountRowsRaw,
      accountingConfigRowsRaw,
      journalEntryRows,
      paymentRows,
    ] = wave1;

    let journalRows = journalRowsRaw;
    let taxConfigRows = taxConfigRowsRaw;
    let fiscalPeriodRows = fiscalPeriodRowsRaw;
    let bankAccountRows = bankAccountRowsRaw;
    let accountingConfigRows = accountingConfigRowsRaw;

    if (
      mcReady &&
      companyId &&
      need.journals &&
      (journalRows.length === 0 || accountingConfigRows.length === 0)
    ) {
      await timeAsync('q_ensure_accounting_defaults', () =>
        ensureCompanyAccountingDefaults(
          db,
          userId,
          companyId,
          activeCompany?.code || 'CO',
          activeCompany?.companyRole || 'trading'
        )
      );
      [journalRows, taxConfigRows, fiscalPeriodRows, bankAccountRows, accountingConfigRows] =
        await runDbTasks([
          () =>
            timeAsync('q_journals_reload', () =>
              db.select().from(journals).where(inScope(journals.companyId)).orderBy(asc(journals.id))
            ),
          () =>
            timeAsync('q_tax_configurations_reload', () =>
              db
                .select()
                .from(taxConfigurations)
                .where(inScope(taxConfigurations.companyId))
                .orderBy(asc(taxConfigurations.id))
            ),
          () =>
            timeAsync('q_fiscal_periods_reload', () =>
              db
                .select()
                .from(fiscalPeriods)
                .where(inScope(fiscalPeriods.companyId))
                .orderBy(asc(fiscalPeriods.year), asc(fiscalPeriods.month))
            ),
          () =>
            timeAsync('q_bank_accounts_reload', () =>
              db
                .select()
                .from(bankAccounts)
                .where(inScope(bankAccounts.companyId))
                .orderBy(asc(bankAccounts.id))
            ),
          () =>
            timeAsync('q_accounting_config_reload', () =>
              db
                .select()
                .from(companyAccountingConfigs)
                .where(inScope(companyAccountingConfigs.companyId))
            ),
        ]);
    }

    const companyScopedIntegrations = companyId
      ? integrationRows.filter((r) => r.companyId === companyId)
      : integrationRows;

    const visibleBomIds = bomRows.map((b) => b.id);
    const visiblePoIds = poRows.map((p) => p.id);
    const visibleMoIds = moRows.map((m) => m.id);
    const visiblePickingIds = pickingReqRows.map((p) => p.id);
    const visibleReturnIds = materialReturnRows.map((r) => r.id);
    const visibleGrIds = goodsReceiptRows.map((g) => g.id);
    const visibleVendorReturnIds = vendorReturnRows.map((v) => v.id);
    const visibleDiIds = diRows.map((d) => d.id);
    const visibleIntDoIds = intDoRows.map((d) => d.id);
    const visibleCustDoIds = custDoRows.map((d) => d.id);
    const visibleInvoiceIds = invoiceRows.map((i) => i.id);
    const visibleJournalEntryIds = journalEntryRows.map((j) => j.id);
    const allCompanyIds = allCompanies.map((c) => c.id);
    const warehouseCacheKey = allCompanyIds.slice().sort((a, b) => a - b).join(',');
    const cachedWarehouses =
      mcReady && (need.warehouses || need.warehouseLocations) && warehouseCacheKey
        ? warehouseMasterCache.get(warehouseCacheKey)
        : undefined;

    const getProductMeta = () =>
      !need.products
        ? Promise.resolve({ rowId: null, map: {} as Record<string, ProductExtendedMeta> })
        : need.externalIntegrations
          ? readProductMetaMap(userId, integrationRows)
          : Promise.resolve(directProductMeta);

    const [
      settingsBundle,
      productMetaStore,
      qualityBundle,
      filteredBomLines,
      poLineRows,
      productionOutputRows,
      pickingLineRows,
      materialReturnLineRows,
      goodsReceiptLineRows,
      vendorReturnLineRows,
      warehouseRows,
      locationRows,
      diLineRows,
      intDoLineRows,
      custDoLineRows,
      invoiceLineRows,
      journalItemRows,
      workcenterRows,
      bomOperationRows,
      bomByproductRows,
      bomChangeLogRows,
      moWorkorderRows,
      stockScrapRows,
      moUnbuildRows,
      reorderRuleRows,
    ] = await timeAsync('workspace_wave2', () =>
      runDbTasks([
      () =>
        need.settingsBundle
          ? timeAsync('q_settings_bundle', () =>
              getSettingsBundle(
                userId,
                {
                  members: need.workspaceMembers ? memberRows : [],
                  integrations: need.externalIntegrations ? companyScopedIntegrations : [],
                },
                companyId
              )
            )
          : Promise.resolve({}),
      () =>
        need.products && need.externalIntegrations
          ? timeAsync('q_product_meta_map', () => getProductMeta())
          : getProductMeta(),
      () =>
        need.quality
          ? timeAsync('q_quality_bundle', () =>
              getQualityBundle(
                userId,
                {
                  products: productRows,
                  stockLots: lotRows,
                  manufacturingOrders: moRows,
                  purchaseOrders: poRows,
                  salesOrders: soRows.map((so) => enrichSalesOrder(so)),
                  clientMaterialReceipts: cmrRows,
                },
                integrationRows,
                companyId
              )
            )
          : Promise.resolve(undefined),
      () =>
        need.bomLines && visibleBomIds.length > 0
          ? timeAsync('q_bom_lines', () =>
              mcReady
                ? db
                    .select()
                    .from(bomLines)
                    .where(inArray(bomLines.bomId, visibleBomIds))
                    .orderBy(asc(bomLines.id))
                : db
                    .select(LEGACY_BOM_LINE_COLS)
                    .from(bomLines)
                    .where(inArray(bomLines.bomId, visibleBomIds))
                    .orderBy(asc(bomLines.id))
                    .then((rows) => rows.map(normalizeLegacyBomLine))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.purchaseOrderLines && visiblePoIds.length > 0
          ? timeAsync('q_purchase_order_lines', () =>
              db
                .select()
                .from(purchaseOrderLines)
                .where(inArray(purchaseOrderLines.purchaseOrderId, visiblePoIds))
                .orderBy(asc(purchaseOrderLines.lineOrder), asc(purchaseOrderLines.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.productionOutputs && hasScope && visibleMoIds.length > 0
          ? timeAsync('q_production_outputs', () =>
              db
                .select()
                .from(productionOutputs)
                .where(inArray(productionOutputs.moId, visibleMoIds))
                .orderBy(desc(productionOutputs.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.componentPickingLines && visiblePickingIds.length > 0
          ? timeAsync('q_component_picking_lines', () =>
              db
                .select()
                .from(componentPickingLines)
                .where(inArray(componentPickingLines.pickingRequestId, visiblePickingIds))
                .orderBy(asc(componentPickingLines.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.materialReturnLines && visibleReturnIds.length > 0
          ? timeAsync('q_material_return_lines', () =>
              db
                .select()
                .from(materialReturnLines)
                .where(inArray(materialReturnLines.materialReturnId, visibleReturnIds))
                .orderBy(asc(materialReturnLines.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.goodsReceiptLines && visibleGrIds.length > 0
          ? timeAsync('q_goods_receipt_lines', () =>
              db
                .select()
                .from(goodsReceiptLines)
                .where(inArray(goodsReceiptLines.goodsReceiptId, visibleGrIds))
                .orderBy(asc(goodsReceiptLines.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.vendorReturnLines && visibleVendorReturnIds.length > 0
          ? timeAsync('q_vendor_return_lines', () =>
              db
                .select()
                .from(vendorReturnLines)
                .where(inArray(vendorReturnLines.vendorReturnId, visibleVendorReturnIds))
                .orderBy(asc(vendorReturnLines.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.warehouses && allCompanyIds.length > 0
          ? cachedWarehouses
            ? Promise.resolve(cachedWarehouses.warehouses as Array<typeof warehouses.$inferSelect>)
            : timeAsync('q_warehouses', () =>
                db.select().from(warehouses).where(inArray(warehouses.companyId, allCompanyIds))
              )
          : Promise.resolve([]),
      () =>
        mcReady && need.warehouseLocations && allCompanyIds.length > 0
          ? cachedWarehouses
            ? Promise.resolve(
                cachedWarehouses.warehouseLocations as Array<typeof warehouseLocations.$inferSelect>
              )
            : timeAsync('q_warehouse_locations', () =>
                db
                  .select()
                  .from(warehouseLocations)
                  .where(inArray(warehouseLocations.companyId, allCompanyIds))
              )
          : Promise.resolve([]),
      () =>
        mcReady && need.deliveryInstructionLines && visibleDiIds.length > 0
          ? timeAsync('q_delivery_instruction_lines', () =>
              db
                .select()
                .from(deliveryInstructionLines)
                .where(inArray(deliveryInstructionLines.deliveryInstructionId, visibleDiIds))
                .orderBy(asc(deliveryInstructionLines.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.internalWarehouseDoLines && visibleIntDoIds.length > 0
          ? timeAsync('q_internal_warehouse_do_lines', () =>
              db
                .select()
                .from(internalWarehouseDoLines)
                .where(inArray(internalWarehouseDoLines.internalDoId, visibleIntDoIds))
                .orderBy(asc(internalWarehouseDoLines.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.customerDeliveryOrderLines && visibleCustDoIds.length > 0
          ? timeAsync('q_customer_delivery_order_lines', () =>
              db
                .select()
                .from(customerDeliveryOrderLines)
                .where(inArray(customerDeliveryOrderLines.customerDoId, visibleCustDoIds))
                .orderBy(asc(customerDeliveryOrderLines.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.invoiceLines && visibleInvoiceIds.length > 0
          ? timeAsync('q_invoice_lines', () =>
              db
                .select()
                .from(invoiceLines)
                .where(inArray(invoiceLines.invoiceId, visibleInvoiceIds))
                .orderBy(asc(invoiceLines.lineOrder), asc(invoiceLines.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.journalItems && visibleJournalEntryIds.length > 0
          ? timeAsync('q_journal_items', () =>
              db
                .select()
                .from(journalItems)
                .where(inArray(journalItems.journalEntryId, visibleJournalEntryIds))
                .orderBy(asc(journalItems.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.workcenters && allCompanyIds.length > 0
          ? timeAsync('q_workcenters', () =>
              db
                .select()
                .from(workcenters)
                .where(inArray(workcenters.companyId, allCompanyIds))
                .orderBy(asc(workcenters.code), asc(workcenters.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.bomOperations && visibleBomIds.length > 0
          ? timeAsync('q_bom_operations', () =>
              db
                .select()
                .from(bomOperations)
                .where(inArray(bomOperations.bomId, visibleBomIds))
                .orderBy(asc(bomOperations.sequence), asc(bomOperations.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.bomByproducts && visibleBomIds.length > 0
          ? timeAsync('q_bom_byproducts', () =>
              db
                .select()
                .from(bomByproducts)
                .where(inArray(bomByproducts.bomId, visibleBomIds))
                .orderBy(asc(bomByproducts.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.bomChangeLogs && visibleBomIds.length > 0
          ? timeAsync('q_bom_change_log', () =>
              db
                .select()
                .from(bomChangeLog)
                .where(inArray(bomChangeLog.bomId, visibleBomIds))
                .orderBy(desc(bomChangeLog.changedAt), desc(bomChangeLog.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.moWorkorders && visibleMoIds.length > 0
          ? timeAsync('q_mo_workorders', () =>
              db
                .select()
                .from(moWorkorders)
                .where(inArray(moWorkorders.moId, visibleMoIds))
                .orderBy(asc(moWorkorders.sequence), asc(moWorkorders.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.stockScraps && hasScope
          ? timeAsync('q_stock_scraps', () =>
              db
                .select()
                .from(stockScraps)
                .where(inScope(stockScraps.companyId))
                .orderBy(desc(stockScraps.createdAt), desc(stockScraps.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.moUnbuilds && hasScope
          ? timeAsync('q_mo_unbuilds', () =>
              db
                .select()
                .from(moUnbuilds)
                .where(inScope(moUnbuilds.companyId))
                .orderBy(desc(moUnbuilds.createdAt), desc(moUnbuilds.id))
            )
          : Promise.resolve([]),
      () =>
        mcReady && need.reorderRules && hasScope
          ? timeAsync('q_reorder_rules', () =>
              db
                .select()
                .from(reorderRules)
                .where(inScope(reorderRules.companyId))
                .orderBy(asc(reorderRules.productId), asc(reorderRules.id))
            )
          : Promise.resolve([]),
    ])
    );

    if (
      mcReady &&
      need.warehouses &&
      need.warehouseLocations &&
      warehouseCacheKey &&
      !cachedWarehouses
    ) {
      warehouseMasterCache.set(
        warehouseCacheKey,
        {
          warehouses: warehouseRows,
          warehouseLocations: locationRows,
        },
        60000
      );
    }

    const enrichedProducts = need.products
      ? productRows.map((p) => attachProductMeta(p, productMetaStore.map))
      : [];

    // Aggregate authoritative qtyDelivered & qtyInvoiced across sales_order_lines,
    // validated Internal DOs (done + stock_deducted=true), and posted/paid out_invoices.
    const validatedIntDoById = new Map<number, typeof internalWarehouseDos.$inferSelect>();
    for (const d of intDoRows) {
      if (d.status === 'done' && d.stockDeducted) {
        validatedIntDoById.set(d.id, d);
      }
    }
    const doQtyBySoLineId = new Map<number, number>();
    const doQtyBySoAndProduct = new Map<string, number>();
    const doQtyTotalBySoId = new Map<number, number>();
    for (const dl of intDoLineRows) {
      const parentDo = validatedIntDoById.get(dl.internalDoId);
      if (!parentDo) continue;
      const q =
        Number(dl.qtyIssuedActual || 0) > 0
          ? Number(dl.qtyIssuedActual)
          : Number(dl.qtyPlanned || 0);
      if (q <= 0) continue;
      if (dl.soLineId) {
        doQtyBySoLineId.set(dl.soLineId, (doQtyBySoLineId.get(dl.soLineId) || 0) + q);
      }
      for (const targetSoId of [parentDo.salesOrderId, parentDo.tradingSalesOrderId]) {
        if (!targetSoId) continue;
        doQtyTotalBySoId.set(targetSoId, (doQtyTotalBySoId.get(targetSoId) || 0) + q);
        const prodKey = `${targetSoId}:${dl.productId}`;
        doQtyBySoAndProduct.set(prodKey, (doQtyBySoAndProduct.get(prodKey) || 0) + q);
      }
    }

    const postedInvById = new Map<number, typeof invoices.$inferSelect>();
    const postedInvFallbackBySoId = new Map<number, number>();
    for (const inv of invoiceRows) {
      if (inv.moveType !== 'out_invoice') continue;
      if (inv.state !== 'posted' && inv.state !== 'paid') continue;
      postedInvById.set(inv.id, inv);
    }
    const invIdsWithLines = new Set<number>();
    const invQtyBySoLineId = new Map<number, number>();
    const invQtyBySoAndProduct = new Map<string, number>();
    const invQtyTotalBySoId = new Map<number, number>();
    for (const il of invoiceLineRows) {
      const parentInv = postedInvById.get(il.invoiceId);
      if (!parentInv) continue;
      invIdsWithLines.add(il.invoiceId);
      const q = Number(il.qty || 0);
      if (q <= 0) continue;
      if (il.soLineId) {
        invQtyBySoLineId.set(il.soLineId, (invQtyBySoLineId.get(il.soLineId) || 0) + q);
      }
      if (parentInv.salesOrderId) {
        invQtyTotalBySoId.set(
          parentInv.salesOrderId,
          (invQtyTotalBySoId.get(parentInv.salesOrderId) || 0) + q
        );
        if (il.productId) {
          const prodKey = `${parentInv.salesOrderId}:${il.productId}`;
          invQtyBySoAndProduct.set(prodKey, (invQtyBySoAndProduct.get(prodKey) || 0) + q);
        }
      }
    }
    const soRowMap = new Map(soRows.map((s) => [s.id, s]));
    for (const inv of postedInvById.values()) {
      if (!inv.salesOrderId || invIdsWithLines.has(inv.id)) continue;
      const soObj = soRowMap.get(inv.salesOrderId);
      if (soObj && soObj.unitPrice > 0) {
        const estQty = Math.min(
          Number(soObj.qtyOrdered || 0),
          Math.round((inv.amount / soObj.unitPrice) * 100) / 100
        );
        postedInvFallbackBySoId.set(
          inv.salesOrderId,
          (postedInvFallbackBySoId.get(inv.salesOrderId) || 0) + estQty
        );
      }
    }

    const soProductLinesBySo = new Map<number, Array<typeof salesOrderLines.$inferSelect>>();
    for (const sl of soLineRows) {
      if (sl.lineType !== 'product') continue;
      const arr = soProductLinesBySo.get(sl.salesOrderId) || [];
      arr.push(sl);
      soProductLinesBySo.set(sl.salesOrderId, arr);
    }

    const enrichedSoLines = soLineRows.map((sl) => {
      const numericTaxRate = Number(sl.taxRate || 0);
      if (sl.lineType !== 'product') {
        return { ...sl, taxRate: numericTaxRate };
      }
      const siblings = soProductLinesBySo.get(sl.salesOrderId) || [sl];
      const sameProdCount = siblings.filter((x) => x.productId === sl.productId).length;
      const persistedDelivered = Number(sl.qtyDelivered || 0);
      const doDirect = doQtyBySoLineId.get(sl.id) || 0;
      const doByProd =
        sl.productId && sameProdCount <= 1
          ? doQtyBySoAndProduct.get(`${sl.salesOrderId}:${sl.productId}`) || 0
          : siblings.length === 1
            ? doQtyTotalBySoId.get(sl.salesOrderId) || 0
            : 0;
      const effDelivered = Math.max(persistedDelivered, doDirect, doByProd);

      const persistedInvoiced = Number(sl.qtyInvoiced || 0);
      const invDirect = invQtyBySoLineId.get(sl.id) || 0;
      const invByProd =
        sl.productId && sameProdCount <= 1
          ? invQtyBySoAndProduct.get(`${sl.salesOrderId}:${sl.productId}`) || 0
          : siblings.length === 1
            ? (invQtyTotalBySoId.get(sl.salesOrderId) || 0) +
              (postedInvFallbackBySoId.get(sl.salesOrderId) || 0)
            : 0;
      const effInvoiced = Math.max(persistedInvoiced, invDirect, invByProd);

      return {
        ...sl,
        taxRate: numericTaxRate,
        qtyDelivered: effDelivered.toFixed(2),
        qtyInvoiced: effInvoiced.toFixed(2),
      };
    });

    const soLineAggMap = new Map<number, { qtyDelivered: number; qtyInvoiced: number }>();
    for (const sl of enrichedSoLines) {
      if (sl.lineType !== 'product') continue;
      const cur = soLineAggMap.get(sl.salesOrderId) || { qtyDelivered: 0, qtyInvoiced: 0 };
      cur.qtyDelivered += Number(sl.qtyDelivered || 0);
      cur.qtyInvoiced += Number(sl.qtyInvoiced || 0);
      soLineAggMap.set(sl.salesOrderId, cur);
    }

    const enrichedSos = soRows.map((so) => {
      const lineAgg = soLineAggMap.get(so.id);
      const qtyDelivered = Math.max(
        lineAgg?.qtyDelivered || 0,
        doQtyTotalBySoId.get(so.id) || 0
      );
      const qtyInvoiced = Math.max(
        lineAgg?.qtyInvoiced || 0,
        (invQtyTotalBySoId.get(so.id) || 0) + (postedInvFallbackBySoId.get(so.id) || 0)
      );
      return enrichSalesOrder(so, { qtyDelivered, qtyInvoiced });
    });

    const wosByMoId = new Map<number, Array<{ state: string }>>();
    for (const wo of moWorkorderRows) {
      const list = wosByMoId.get(wo.moId) || [];
      list.push({ state: wo.state });
      wosByMoId.set(wo.moId, list);
    }
    const hydratedMoRows = moRows.map((mo) => ({
      ...mo,
      state: computeMoState(mo.stage, wosByMoId.get(mo.id)),
    }));

    return {
      loadedModules: need.normalizedModules,
      loadedTables: need.loadedTables,
      partners: partnerRows,
      products: enrichedProducts,
      stockLots: lotRows,
      boms: bomRows,
      bomLines: filteredBomLines,
      salesOrders: enrichedSos,
      manufacturingOrders: hydratedMoRows,
      moMaterialMoves: moMoveRows,
      purchaseOrders: poRows,
      clientMaterialReceipts: cmrRows,
      invoices: invoiceRows,
      invoiceLines: invoiceLineRows.map((il) => ({
        ...il,
        taxRate: Number(il.taxRate || 0),
      })),
      accounts: accountRows,
      journals: journalRows,
      taxConfigurations: taxConfigRows,
      fiscalPeriods: fiscalPeriodRows,
      bankAccounts: bankAccountRows,
      accountingConfig: accountingConfigRows.find((c) => c.companyId === companyId) ?? accountingConfigRows[0] ?? null,
      journalEntries: journalEntryRows,
      journalItems: journalItemRows,
      payments: paymentRows,
      registeredUsers,
      quality: qualityBundle,
      allCompanies,
      userCompanyMatrix,
      warehouses: warehouseRows,
      warehouseLocations: locationRows,
      workcenters: workcenterRows,
      bomOperations: bomOperationRows,
      bomByproducts: bomByproductRows,
      bomChangeLogs: bomChangeLogRows,
      moWorkorders: moWorkorderRows,
      stockScraps: stockScrapRows,
      moUnbuilds: moUnbuildRows,
      reorderRules: reorderRuleRows,
      salesOrderLines: enrichedSoLines,
      purchaseOrderLines: poLineRows,
      purchaseRequests: prRows,
      componentPickingRequests: pickingReqRows,
      componentPickingLines: pickingLineRows,
      productionOutputs: productionOutputRows,
      materialReturns: materialReturnRows,
      materialReturnLines: materialReturnLineRows,
      goodsReceipts: goodsReceiptRows,
      goodsReceiptLines: goodsReceiptLineRows,
      qcInspections: qcInspectionRows,
      qcSortingRecords: qcSortingRows,
      rejectRecords: rejectRecordRows,
      vendorReturns: vendorReturnRows,
      vendorReturnLines: vendorReturnLineRows,
      deliveryInstructions: diRows,
      deliveryInstructionLines: diLineRows,
      internalWarehouseDos: intDoRows,
      internalWarehouseDoLines: intDoLineRows,
      customerDeliveryOrders: custDoRows,
      customerDeliveryOrderLines: custDoLineRows,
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
  });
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
  isActive?: boolean;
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
          input.salesTaxRate !== undefined
            ? Math.max(0, Math.min(100, Number(input.salesTaxRate) || 0)).toFixed(2)
            : '12.00',
        purchaseTaxRate:
          input.purchaseTaxRate !== undefined
            ? Math.max(0, Math.min(100, Number(input.purchaseTaxRate) || 0)).toFixed(2)
            : '12.00',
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
          lotNumber: validateBatchLotFormat(input.initialLotNumber, {
            required: true,
            label: 'Nomor Lot Awal',
          }),
          warehouseLocation: location,
          ownerPartnerId: ownership === 'client_consigned' ? input.ownerPartnerId || null : null,
          qtyOnHand: String(Number(input.initialQty)),
          qtyReserved: '0.00',
          expiryDate: validateExpiryDate(
            input.initialExpiryDate,
            input.initialLotNumber || product.sku
          ),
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
          ? Math.max(0, Math.min(100, Number(input.salesTaxRate) || 0)).toFixed(2)
          : existing.salesTaxRate,
      purchaseTaxRate:
        input.purchaseTaxRate !== undefined
          ? Math.max(0, Math.min(100, Number(input.purchaseTaxRate) || 0)).toFixed(2)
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
      ...(input.isActive !== undefined ? { isActive: Boolean(input.isActive) } : {}),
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
    ownerCompanyId?: number | null;
    warehouseLocation?: string;
    stockStatus?: string;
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
      throw appError('err.stock.productNotFound', undefined, 'Produk tidak ditemukan.');
    }

    const defaultLocation =
      product.category === 'finished_good'
        ? mcReady && companyId
          ? 'WH-SHI/FG'
          : 'WH/Finished-Goods'
        : product.ownership === 'client_consigned'
          ? 'WH/Stock/Client-Consigned'
          : mcReady && companyId
            ? 'WH-SHI/RM'
            : 'WH/Stock/Factory';

    const warehouseLocation = input.warehouseLocation?.trim() || defaultLocation;
    const resolvedOwnerCompanyId = input.ownerCompanyId ?? companyId;
    const resolvedOwnershipType =
      product.ownership === 'client_consigned'
        ? 'customer_owned'
        : resolvedOwnerCompanyId && companyId && resolvedOwnerCompanyId !== companyId
          ? 'trading_owned'
          : ctx?.companyRole === 'trading'
            ? 'trading_owned'
            : 'shi_owned';

    const lotValues = {
      userId,
      ...(companyId
        ? {
            companyId,
            physicalCompanyId: companyId,
            ownerCompanyId: resolvedOwnerCompanyId,
            ownershipType: resolvedOwnershipType,
            stockStatus: input.stockStatus || 'available',
          }
        : {}),
      productId: product.id,
      lotNumber: validateBatchLotFormat(input.lotNumber, { required: true }),
      warehouseLocation,
      ownerPartnerId:
        product.ownership === 'client_consigned'
          ? input.ownerPartnerId || product.ownerPartnerId || null
          : null,
      qtyOnHand: String(Math.max(0, input.qtyOnHand)),
      qtyReserved: '0.00',
      expiryDate: validateExpiryDate(input.expiryDate, input.lotNumber),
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
    if (error instanceof AppError) throw error;
    console.error('Database query failed in addStockLot:', error);
    throw appError('err.stock.addLotFailed', undefined, 'Gagal mencatat lot stok gudang.', { cause: error });
  }
}

export async function createBom(
  userId: number,
  input: {
    code: string;
    version?: string;
    activate?: boolean;
    productId: number;
    clientId?: number | null;
    batchSize: number;
    dosageForm: string;
    bpomStatus: string;
    bomType?: 'manufacture' | 'kit' | 'subcontract' | string;
    subcontractVendorId?: number | null;
    consumption?: 'flexible' | 'warning' | 'strict' | string;
    maklonFeePerUnit: number;
    notes?: string;
    lines: Array<{
      componentId: number;
      qtyPerBatch: number;
      allowancePct?: number;
      supplySource: 'factory_stock' | 'client_provided' | 'trading_owned';
      alternativeGroup?: string | null;
      notes?: string;
    }>;
    byproducts?: Array<{
      productId: number;
      qtyPerBatch: number;
      costSharePct?: number;
      notes?: string;
    }>;
    operations?: Array<{
      sequence: number;
      name: string;
      workcenterId: number;
      durationExpectedMin: number;
      notes?: string;
    }>;
  },
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const activate = input.activate !== false;
    const normalizedBomType = normalizeBomType(input.bomType);
    if (Array.isArray(input.byproducts) && input.byproducts.length > 0) {
      validateByproductsCostShare(input.byproducts);
    }

    return await db.transaction(async (tx) => {
      if (mcReady && activate) {
        const archiveCond = input.clientId
          ? and(
              eq(boms.userId, userId),
              eq(boms.productId, input.productId),
              eq(boms.clientId, input.clientId),
              eq(boms.isActive, true)
            )
          : and(
              eq(boms.userId, userId),
              eq(boms.productId, input.productId),
              isNull(boms.clientId),
              eq(boms.isActive, true)
            );
        await tx
          .update(boms)
          .set({ isActive: false, versionStatus: 'archived' })
          .where(archiveCond);
      }

      const bomValues = {
        userId,
        ...(companyId
          ? {
              companyId,
              isShared: true,
              version: input.version?.trim() || 'v1.0',
              versionStatus: activate ? 'active' : 'draft',
              isActive: activate,
              activatedAt: activate ? new Date() : null,
              activatedByUserId: activate ? ctx?.actorUserId ?? userId : null,
            }
          : {}),
        code: input.code.trim().toUpperCase(),
        productId: input.productId,
        clientId: input.clientId || null,
        batchSize: String(Math.max(1, input.batchSize)),
        dosageForm: input.dosageForm,
        bpomStatus: input.bpomStatus,
        ...(mcReady
          ? {
              bomType: normalizedBomType,
              subcontractVendorId:
                normalizedBomType === 'subcontract' && input.subcontractVendorId
                  ? Number(input.subcontractVendorId)
                  : null,
              consumption: normalizeBomConsumption(input.consumption),
            }
          : {}),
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
            ...(companyId
              ? {
                  companyId,
                  allowancePct: String(Math.max(0, Number(line.allowancePct || 0)).toFixed(2)),
                  alternativeGroup: line.alternativeGroup?.trim() || null,
                  notes: line.notes?.trim() || null,
                }
              : {}),
            bomId: bom.id,
            componentId: line.componentId,
            qtyPerBatch: String(Math.max(0.001, line.qtyPerBatch)),
            supplySource: line.supplySource,
          }))
        );
      }

      if (mcReady && companyId && Array.isArray(input.byproducts) && input.byproducts.length > 0) {
        const cleanBp = input.byproducts.filter(
          (bp) => Number(bp.productId) > 0 && Number(bp.qtyPerBatch) > 0
        );
        if (cleanBp.length > 0) {
          await tx.insert(bomByproducts).values(
            cleanBp.map((bp) => ({
              userId,
              companyId,
              bomId: bom.id,
              productId: Number(bp.productId),
              qtyPerBatch: Math.max(0.001, Number(bp.qtyPerBatch)).toFixed(3),
              costSharePct: Math.max(0, Number(bp.costSharePct || 0)).toFixed(2),
              notes: bp.notes?.trim() || null,
            }))
          );
        }
      }

      if (mcReady && companyId && Array.isArray(input.operations) && input.operations.length > 0) {
        const cleanOps = input.operations
          .filter((op) => op.name?.trim() && Number(op.workcenterId) > 0)
          .sort((a, b) => Number(a.sequence || 10) - Number(b.sequence || 10));
        if (cleanOps.length > 0) {
          await tx.insert(bomOperations).values(
            cleanOps.map((op, idx) => ({
              userId,
              companyId,
              bomId: bom.id,
              sequence: Math.max(1, Math.round(Number(op.sequence || (idx + 1) * 10))),
              name: op.name.trim(),
              workcenterId: Number(op.workcenterId),
              durationExpectedMin: Math.max(0.1, Number(op.durationExpectedMin || 30)).toFixed(2),
              notes: op.notes?.trim() || null,
            }))
          );
        }
      }

      if (mcReady && companyId) {
        await logBomChange(tx, {
          userId,
          companyId,
          bomId: bom.id,
          changedByUserId: ctx?.actorUserId ?? userId,
          fieldName: 'created',
          oldValue: null,
          newValue: `${bom.code} (${bom.version || 'v1.0'}, type=${normalizedBomType})`,
          summary: `BoM baru dibuat: ${bom.code} [${normalizedBomType}]`,
        });
      }

      await writeAuditLog(tx, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: 'create_bom',
        entityType: 'bom',
        entityId: bom.id,
        summary: `Membuat Formula BoM ${bom.code} (${bom.version || 'v1.0'}, tipe=${normalizedBomType})`,
      });

      return bom;
    });
  } catch (error) {
    console.error('Database query failed in createBom:', error);
    throw new Error('Gagal menyimpan Bill of Materials (Formula).', { cause: error });
  }
}

export async function createBomVersion(
  userId: number,
  sourceBomId: number,
  input: {
    version?: string;
    activate?: boolean;
    batchSize?: number;
    consumption?: 'flexible' | 'warning' | 'strict' | string;
    maklonFeePerUnit?: number;
    notes?: string;
    lines?: Array<{
      componentId: number;
      qtyPerBatch: number;
      allowancePct?: number;
      supplySource: 'factory_stock' | 'client_provided' | 'trading_owned';
      notes?: string;
    }>;
    operations?: Array<{
      sequence: number;
      name: string;
      workcenterId: number;
      durationExpectedMin: number;
      notes?: string;
    }>;
  },
  ctx?: ErpMutationContext
) {
  const mcReady = isMultiCompanySchemaReady();
  const companyId = mcReady ? ctx?.companyId ?? null : null;
  if (!mcReady) {
    throw new Error('Versioning BOM memerlukan skema Multi-Company Step 4.');
  }

  return await db.transaction(async (tx) => {
    const [source] = await tx
      .select()
      .from(boms)
      .where(and(eq(boms.id, sourceBomId), eq(boms.userId, userId)))
      .limit(1);
    if (!source) throw new Error('Formula BOM sumber tidak ditemukan.');

    const existingSiblings = await tx
      .select({ version: boms.version })
      .from(boms)
      .where(and(eq(boms.userId, userId), eq(boms.code, source.code)));

    let maxMajor = 1;
    for (const row of existingSiblings) {
      const m = String(row.version || '').match(/^v?(\d+)/i);
      if (m) maxMajor = Math.max(maxMajor, Number(m[1]));
    }
    const nextVersion = input.version?.trim() || `v${maxMajor + 1}.0`;
    const activate = input.activate !== false;

    if (activate) {
      const archiveCond = source.clientId
        ? and(
            eq(boms.userId, userId),
            eq(boms.productId, source.productId),
            eq(boms.clientId, source.clientId),
            eq(boms.isActive, true)
          )
        : and(
            eq(boms.userId, userId),
            eq(boms.productId, source.productId),
            isNull(boms.clientId),
            eq(boms.isActive, true)
          );
      await tx
        .update(boms)
        .set({ isActive: false, versionStatus: 'archived' })
        .where(archiveCond);
    }

    const [created] = await tx
      .insert(boms)
      .values({
        userId,
        companyId: companyId ?? source.companyId,
        isShared: source.isShared,
        code: source.code,
        version: nextVersion,
        versionStatus: activate ? 'active' : 'draft',
        isActive: activate,
        parentBomId: source.id,
        activatedAt: activate ? new Date() : null,
        activatedByUserId: activate ? ctx?.actorUserId ?? userId : null,
        productId: source.productId,
        clientId: source.clientId,
        batchSize: String(Math.max(1, Number(input.batchSize ?? source.batchSize))),
        dosageForm: source.dosageForm,
        bpomStatus: source.bpomStatus,
        bomType: normalizeBomType(source.bomType),
        subcontractVendorId: source.subcontractVendorId ?? null,
        consumption:
          input.consumption !== undefined
            ? normalizeBomConsumption(input.consumption)
            : normalizeBomConsumption(source.consumption),
        maklonFeePerUnit:
          input.maklonFeePerUnit !== undefined
            ? Math.max(0, Math.round(input.maklonFeePerUnit))
            : source.maklonFeePerUnit,
        notes: input.notes !== undefined ? input.notes.trim() || null : source.notes,
      })
      .returning();

    const sourceLines = await tx
      .select()
      .from(bomLines)
      .where(eq(bomLines.bomId, source.id));

    const linesToInsert =
      Array.isArray(input.lines) && input.lines.length > 0
        ? input.lines.map((l) => ({
            userId,
            companyId: companyId ?? source.companyId,
            bomId: created.id,
            componentId: l.componentId,
            qtyPerBatch: String(Math.max(0.001, l.qtyPerBatch)),
            allowancePct: String(Math.max(0, Number(l.allowancePct || 0)).toFixed(2)),
            supplySource: l.supplySource,
            alternativeGroup: (l as { alternativeGroup?: string | null }).alternativeGroup?.trim() || null,
            notes: l.notes?.trim() || null,
          }))
        : sourceLines.map((l) => ({
            userId,
            companyId: companyId ?? l.companyId,
            bomId: created.id,
            componentId: l.componentId,
            qtyPerBatch: l.qtyPerBatch,
            allowancePct: l.allowancePct ?? '0.00',
            supplySource: l.supplySource,
            alternativeGroup: l.alternativeGroup ?? null,
            notes: l.notes ?? null,
          }));

    if (linesToInsert.length > 0) {
      await tx.insert(bomLines).values(linesToInsert);
    }

    const sourceByproducts = await tx
      .select()
      .from(bomByproducts)
      .where(eq(bomByproducts.bomId, source.id));
    if (sourceByproducts.length > 0) {
      await tx.insert(bomByproducts).values(
        sourceByproducts.map((bp) => ({
          userId,
          companyId: companyId ?? bp.companyId,
          bomId: created.id,
          productId: bp.productId,
          qtyPerBatch: bp.qtyPerBatch,
          costSharePct: bp.costSharePct,
          notes: bp.notes ?? null,
        }))
      );
    }

    const sourceOps = await tx
      .select()
      .from(bomOperations)
      .where(eq(bomOperations.bomId, source.id))
      .orderBy(asc(bomOperations.sequence), asc(bomOperations.id));
    const opsToInsert =
      Array.isArray(input.operations) && input.operations.length > 0
        ? input.operations
            .filter((op) => op.name?.trim() && Number(op.workcenterId) > 0)
            .map((op, idx) => ({
              userId,
              companyId: companyId ?? source.companyId!,
              bomId: created.id,
              sequence: Math.max(1, Math.round(Number(op.sequence || (idx + 1) * 10))),
              name: op.name.trim(),
              workcenterId: Number(op.workcenterId),
              durationExpectedMin: Math.max(0.1, Number(op.durationExpectedMin || 30)).toFixed(2),
              notes: op.notes?.trim() || null,
            }))
        : sourceOps.map((op) => ({
            userId,
            companyId: companyId ?? op.companyId,
            bomId: created.id,
            sequence: op.sequence,
            name: op.name,
            workcenterId: op.workcenterId,
            durationExpectedMin: op.durationExpectedMin,
            notes: op.notes ?? null,
          }));
    if (opsToInsert.length > 0) {
      await tx.insert(bomOperations).values(opsToInsert);
    }

    if (companyId ?? source.companyId) {
      await logBomChange(tx, {
        userId,
        companyId: (companyId ?? source.companyId)!,
        bomId: created.id,
        changedByUserId: ctx?.actorUserId ?? userId,
        fieldName: 'version_created',
        oldValue: source.version,
        newValue: created.version,
        summary: `Versi baru ${created.version} dibuat dari ${source.version} (aktif=${activate})`,
      });
    }

    await writeAuditLog(tx, {
      companyId: companyId ?? source.companyId,
      userId: ctx?.actorUserId ?? userId,
      action: 'create_bom_version',
      entityType: 'bom',
      entityId: created.id,
      summary: `Membuat versi baru BOM ${created.code} ${created.version} dari ${source.version} (aktif=${activate})`,
      afterJson: JSON.stringify({
        sourceBomId: source.id,
        newBomId: created.id,
        version: created.version,
        isActive: created.isActive,
      }),
    });

    return created;
  });
}

export async function activateBomVersion(
  userId: number,
  bomId: number,
  ctx?: ErpMutationContext
) {
  const mcReady = isMultiCompanySchemaReady();
  const companyId = mcReady ? ctx?.companyId ?? null : null;
  if (!mcReady) {
    throw new Error('Aktivasi versi BOM memerlukan skema Multi-Company Step 4.');
  }

  return await db.transaction(async (tx) => {
    const [target] = await tx
      .select()
      .from(boms)
      .where(and(eq(boms.id, bomId), eq(boms.userId, userId)))
      .limit(1);
    if (!target) throw new Error('Formula BOM tidak ditemukan.');

    const archiveCond = target.clientId
      ? and(
          eq(boms.userId, userId),
          eq(boms.productId, target.productId),
          eq(boms.clientId, target.clientId),
          eq(boms.isActive, true)
        )
      : and(
          eq(boms.userId, userId),
          eq(boms.productId, target.productId),
          isNull(boms.clientId),
          eq(boms.isActive, true)
        );
    await tx
      .update(boms)
      .set({ isActive: false, versionStatus: 'archived' })
      .where(archiveCond);

    const [activated] = await tx
      .update(boms)
      .set({
        isActive: true,
        versionStatus: 'active',
        activatedAt: new Date(),
        activatedByUserId: ctx?.actorUserId ?? userId,
      })
      .where(eq(boms.id, target.id))
      .returning();

    await writeAuditLog(tx, {
      companyId: companyId ?? target.companyId,
      userId: ctx?.actorUserId ?? userId,
      action: 'activate_bom_version',
      entityType: 'bom',
      entityId: activated.id,
      summary: `Mengaktifkan versi BOM ${activated.code} (${activated.version})`,
    });

    return activated;
  });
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
    const taxRate = Math.max(0, Math.round(Number(raw.taxRate || 0) * 100) / 100);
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
            taxRate: Number(line.taxRate || 0).toFixed(2),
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
            taxRate: Number(line.taxRate || 0).toFixed(2),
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

const RM_VALID_LOCATIONS = new Set([
  'WH-SHI/RM',
  'WH/Stock/Factory',
  'WH/Stock/Client-Consigned',
]);

async function getAvailableLotsForComponent(
  tx: DbExecutor,
  userId: number,
  componentId: number,
  supplySource: string,
  clientId: number,
  ownerCompanyId?: number | null,
  physicalCompanyId?: number | null,
  lockForUpdate = true
) {
  const mcReady = isMultiCompanySchemaReady();
  let lots: Array<typeof stockLots.$inferSelect>;
  if (mcReady) {
    const q = tx
      .select()
      .from(stockLots)
      .where(
        and(
          eq(stockLots.userId, userId),
          eq(stockLots.productId, componentId),
          eq(stockLots.qcStatus, 'passed'),
          eq(stockLots.stockStatus, 'available')
        )
      )
      .orderBy(
        sql`CASE WHEN ${stockLots.expiryDate} IS NULL OR ${stockLots.expiryDate} = '' THEN 1 ELSE 0 END ASC`,
        asc(stockLots.expiryDate),
        asc(stockLots.createdAt),
        asc(stockLots.id)
      );
    lots = await (lockForUpdate ? q.for('update') : q);
  } else {
    const rows = await tx
      .select(LEGACY_STOCK_LOT_COLS)
      .from(stockLots)
      .where(
        and(
          eq(stockLots.userId, userId),
          eq(stockLots.productId, componentId),
          eq(stockLots.qcStatus, 'passed')
        )
      )
      .orderBy(
        sql`CASE WHEN ${stockLots.expiryDate} IS NULL OR ${stockLots.expiryDate} = '' THEN 1 ELSE 0 END ASC`,
        asc(stockLots.expiryDate),
        asc(stockLots.createdAt),
        asc(stockLots.id)
      );
    lots = rows.map(normalizeLegacyStockLot);
  }

  return lots.filter((lot) => {
    const avail = Number(lot.qtyOnHand) - Number(lot.qtyReserved);
    if (avail <= 0) return false;
    if (lot.qcStatus !== 'passed') return false;
    if (mcReady && lot.stockStatus !== 'available') return false;
    if (!RM_VALID_LOCATIONS.has(lot.warehouseLocation)) return false;

    if (physicalCompanyId && lot.physicalCompanyId && lot.physicalCompanyId !== physicalCompanyId) {
      return false;
    }

    if (mcReady && ownerCompanyId) {
      // Strict Trading ownership isolation: NEVER consume another Trading company's stock
      if (lot.ownerCompanyId !== ownerCompanyId) return false;
    }

    if (supplySource === 'client_provided') {
      if (lot.warehouseLocation === 'WH-SHI/RM') {
        return lot.ownerPartnerId === clientId || lot.ownerPartnerId === null;
      }
      return (
        lot.warehouseLocation === 'WH/Stock/Client-Consigned' &&
        (lot.ownerPartnerId === clientId || lot.ownerPartnerId === null)
      );
    }

    return lot.warehouseLocation === 'WH-SHI/RM' || lot.warehouseLocation === 'WH/Stock/Factory';
  });
}

async function reserveFromLots(
  tx: DbExecutor,
  lots: Array<typeof stockLots.$inferSelect>,
  qtyToReserve: number
): Promise<{
  reserved: number;
  primaryLotId: number | null;
  allocations: Array<{ lotId: number; lotNumber: string; expiryDate: string | null; fromLocation: string; qty: number }>;
}> {
  let remaining = qtyToReserve;
  let primaryLotId: number | null = null;
  let totalReserved = 0;
  const allocations: Array<{
    lotId: number;
    lotNumber: string;
    expiryDate: string | null;
    fromLocation: string;
    qty: number;
  }> = [];

  for (const lot of lots) {
    if (remaining <= 0.0001) break;
    const avail = Math.max(0, Number(lot.qtyOnHand) - Number(lot.qtyReserved));
    if (avail <= 0) continue;

    const take = Number(Math.min(avail, remaining).toFixed(3));
    const newReserved = Number(lot.qtyReserved) + take;
    await tx
      .update(stockLots)
      .set({ qtyReserved: newReserved.toFixed(2) })
      .where(eq(stockLots.id, lot.id));

    if (primaryLotId === null) primaryLotId = lot.id;
    allocations.push({
      lotId: lot.id,
      lotNumber: lot.lotNumber,
      expiryDate: lot.expiryDate ?? null,
      fromLocation: lot.warehouseLocation,
      qty: take,
    });
    totalReserved = Number((totalReserved + take).toFixed(3));
    remaining = Number((remaining - take).toFixed(3));
  }

  return { reserved: totalReserved, primaryLotId, allocations };
}

async function upsertConsolidatedWaitingPickingForMo(
  tx: DbExecutor,
  mo: {
    id: number;
    companyId: number | null;
    salesOrderId: number | null;
    ownerCompanyId: number | null;
    moNumber: string;
  },
  allocs: Array<{
    componentId: number;
    lotId: number;
    lotNumber: string;
    expiryDate: string | null;
    fromLocation: string;
    qty: number;
  }>,
  notes: string
) {
  if (!mo.companyId || allocs.length === 0) return null;

  const [openPick] = await tx
    .select()
    .from(componentPickingRequests)
    .where(
      and(
        eq(componentPickingRequests.moId, mo.id),
        eq(componentPickingRequests.status, 'waiting_warehouse')
      )
    )
    .orderBy(asc(componentPickingRequests.id))
    .limit(1);

  if (openPick) {
    const existingLines = await tx
      .select()
      .from(componentPickingLines)
      .where(eq(componentPickingLines.pickingRequestId, openPick.id));

    const toInsert: Array<{
      pickingRequestId: number;
      componentId: number;
      lotId: number;
      lotNumber: string;
      expiryDate: string | null;
      fromLocation: string;
      toLocation: string;
      qtyRequested: string;
      qtyPickedActual: string;
      qtyReceivedProduction: string;
    }> = [];

    for (const alloc of allocs) {
      const matched = existingLines.find(
        (l) => l.componentId === alloc.componentId && l.lotId === alloc.lotId
      );
      if (matched) {
        const nextReq = Number((Number(matched.qtyRequested || 0) + alloc.qty).toFixed(3));
        await tx
          .update(componentPickingLines)
          .set({ qtyRequested: nextReq.toFixed(3) })
          .where(eq(componentPickingLines.id, matched.id));
        matched.qtyRequested = nextReq.toFixed(3);
      } else {
        toInsert.push({
          pickingRequestId: openPick.id,
          componentId: alloc.componentId,
          lotId: alloc.lotId,
          lotNumber: alloc.lotNumber,
          expiryDate: alloc.expiryDate,
          fromLocation: alloc.fromLocation,
          toLocation: 'WH-SHI/Production',
          qtyRequested: alloc.qty.toFixed(3),
          qtyPickedActual: '0.000',
          qtyReceivedProduction: '0.000',
        });
      }
    }

    if (toInsert.length > 0) {
      await tx.insert(componentPickingLines).values(toInsert);
    }

    return openPick;
  }

  const pickNumber = await getNextCompanySequence(tx, mo.companyId, 'PICK');
  const [newPick] = await tx
    .insert(componentPickingRequests)
    .values({
      companyId: mo.companyId,
      pickNumber,
      salesOrderId: mo.salesOrderId,
      moId: mo.id,
      ownerCompanyId: mo.ownerCompanyId ?? mo.companyId,
      status: 'waiting_warehouse',
      notes,
    })
    .returning();

  await tx.insert(componentPickingLines).values(
    allocs.map((alloc) => ({
      pickingRequestId: newPick.id,
      componentId: alloc.componentId,
      lotId: alloc.lotId,
      lotNumber: alloc.lotNumber,
      expiryDate: alloc.expiryDate,
      fromLocation: alloc.fromLocation,
      toLocation: 'WH-SHI/Production',
      qtyRequested: alloc.qty.toFixed(3),
      qtyPickedActual: '0.000',
      qtyReceivedProduction: '0.000',
    }))
  );

  return newPick;
}

async function recalculateWaitingMosForProduct(
  tx: DbExecutor,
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
  const pendingPickAllocationsByMo = new Map<
    number,
    {
      mo: {
        id: number;
        companyId: number | null;
        salesOrderId: number | null;
        ownerCompanyId: number | null;
        moNumber: string;
      };
      allocs: Array<{
        componentId: number;
        lotId: number;
        lotNumber: string;
        expiryDate: string | null;
        fromLocation: string;
        qty: number;
      }>;
    }
  >();

  for (const move of shortageMoves) {
    if (
      move.status !== 'shortage_pr' &&
      move.status !== 'shortage_po' &&
      move.status !== 'shortage_client'
    ) {
      continue;
    }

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

    if (!mo || (mo.stage !== 'draft' && mo.stage !== 'material_check')) continue;

    const lots = await getAvailableLotsForComponent(
      tx,
      userId,
      componentId,
      move.supplySource,
      mo.clientId,
      mcReady ? mo.ownerCompanyId : null,
      mcReady ? mo.companyId : null,
      true
    );
    const totalAvail = lots.reduce(
      (sum, l) => sum + Math.max(0, Number(l.qtyOnHand) - Number(l.qtyReserved)),
      0
    );

    const alreadyReserved = Number(move.qtyReserved || move.qtyAvailable || 0);
    const required = Number(move.qtyRequired);
    const neededNow = Number(Math.max(0, required - alreadyReserved).toFixed(3));

    if (neededNow <= 0.001) {
      await tx
        .update(moMaterialMoves)
        .set({ status: 'ready' })
        .where(eq(moMaterialMoves.id, move.id));
      affectedMoIds.add(mo.id);
      continue;
    }

    if (totalAvail > 0) {
      const toReserve = Math.min(totalAvail, neededNow);
      const { primaryLotId, reserved, allocations } = await reserveFromLots(tx, lots, toReserve);
      const nextReserved = Number((alreadyReserved + reserved).toFixed(3));
      const fullyReady = nextReserved >= required - 0.001;

      await tx
        .update(moMaterialMoves)
        .set({
          qtyAvailable: String(nextReserved.toFixed(3)),
          ...(mcReady ? { qtyReserved: nextReserved.toFixed(3) } : {}),
          lotId: move.lotId || primaryLotId,
          status: fullyReady ? 'ready' : move.status,
        })
        .where(eq(moMaterialMoves.id, move.id));

      if (mcReady && mo.companyId && allocations.length > 0) {
        const entry = pendingPickAllocationsByMo.get(mo.id) || {
          mo: {
            id: mo.id,
            companyId: mo.companyId,
            salesOrderId: mo.salesOrderId,
            ownerCompanyId: mo.ownerCompanyId ?? mo.companyId,
            moNumber: mo.moNumber,
          },
          allocs: [],
        };
        for (const alloc of allocations) {
          entry.allocs.push({
            componentId,
            lotId: alloc.lotId,
            lotNumber: alloc.lotNumber,
            expiryDate: alloc.expiryDate,
            fromLocation: alloc.fromLocation,
            qty: alloc.qty,
          });
        }
        pendingPickAllocationsByMo.set(mo.id, entry);
      }

      affectedMoIds.add(mo.id);
    }
  }

  for (const entry of pendingPickAllocationsByMo.values()) {
    await upsertConsolidatedWaitingPickingForMo(
      tx,
      entry.mo,
      entry.allocs,
      `Picking komponen terpadu ${entry.mo.moNumber} (FEFO/FIFO)`
    );
  }

  for (const moId of affectedMoIds) {
    const moves = mcReady
      ? await tx.select().from(moMaterialMoves).where(eq(moMaterialMoves.moId, moId))
      : (
          await tx
            .select(LEGACY_MO_MOVE_COLS)
            .from(moMaterialMoves)
            .where(eq(moMaterialMoves.moId, moId))
        ).map(normalizeLegacyMoMove);

    const hasPrShortage = moves.some((m) => m.status === 'shortage_pr' || m.status === 'shortage_po');
    const hasClientShortage = moves.some((m) => m.status === 'shortage_client');

    let materialStatus = mcReady ? 'waiting_picking' : 'ready';
    if (hasPrShortage && hasClientShortage) materialStatus = 'waiting_both';
    else if (hasPrShortage) materialStatus = mcReady ? 'waiting_pr' : 'waiting_po';
    else if (hasClientShortage) materialStatus = 'waiting_client_material';

    await tx
      .update(manufacturingOrders)
      .set({ materialStatus })
      .where(eq(manufacturingOrders.id, moId));
  }
}

async function ensureAutoDraftMosForShiSo(
  tx: DbExecutor,
  userId: number,
  so: typeof salesOrders.$inferSelect,
  ctx?: ErpMutationContext
) {
  const mcReady = isMultiCompanySchemaReady();
  const shiCompanyId = so.companyId ?? ctx?.companyId ?? null;
  if (!mcReady || !shiCompanyId || so.soScope === 'trading_customer_so' || so.sourceRepairOrderId) {
    return {
      salesOrder: so,
      manufacturingOrders: [] as Array<typeof manufacturingOrders.$inferSelect>,
      purchaseRequests: [] as Array<typeof purchaseRequests.$inferSelect>,
      componentPickingRequests: [] as Array<typeof componentPickingRequests.$inferSelect>,
    };
  }

  let trdCompanyId: number | null = so.tradingCompanyId ?? null;
  if (!trdCompanyId) {
    const [trdCo] = await tx
      .select({ id: companies.id })
      .from(companies)
      .where(and(eq(companies.workspaceOwnerId, userId), eq(companies.companyRole, 'trading')))
      .limit(1);
    trdCompanyId = trdCo?.id ?? null;
  }

  const soLines = await tx
    .select()
    .from(salesOrderLines)
    .where(eq(salesOrderLines.salesOrderId, so.id))
    .orderBy(asc(salesOrderLines.lineOrder), asc(salesOrderLines.id));

  const mfgSoLines = soLines.filter(
    (l) => l.lineType === 'product' && l.requiresManufacturing && l.productId
  );

  const existingMosForSo = await tx
    .select()
    .from(manufacturingOrders)
    .where(
      and(
        eq(manufacturingOrders.salesOrderId, so.id),
        sql`${manufacturingOrders.stage} <> 'cancelled'`
      )
    );

  const targets: Array<{
    salesOrderLineId: number | null;
    productId: number;
    bomId: number | null;
    qtyToProduce: number;
    scheduledDate: string;
  }> = [];

  if (mfgSoLines.length > 0) {
    for (const line of mfgSoLines) {
      const hasAutoDraftForLine = existingMosForSo.some(
        (m) => m.autoCreatedFromSo && m.salesOrderLineId === line.id
      );
      if (hasAutoDraftForLine) continue;
      const alreadyScheduled = existingMosForSo
        .filter((m) => m.salesOrderLineId === line.id)
        .reduce((sum, m) => sum + Number(m.qtyToProduce || 0), 0);
      const remaining = Number(Math.max(0, Number(line.qtyOrdered) - alreadyScheduled).toFixed(2));
      if (remaining > 0.001 && line.productId) {
        targets.push({
          salesOrderLineId: line.id,
          productId: line.productId,
          bomId: line.bomId ?? so.bomId ?? null,
          qtyToProduce: remaining,
          scheduledDate: line.scheduleTargetDate || so.commitmentDate || addDaysDate(2),
        });
      }
    }
  } else if (so.productId) {
    const hasAutoDraftForHeader = existingMosForSo.some(
      (m) => m.autoCreatedFromSo && m.salesOrderLineId === null
    );
    const alreadyScheduled = existingMosForSo.reduce(
      (sum, m) => sum + Number(m.qtyToProduce || 0),
      0
    );
    const remaining = Number(Math.max(0, Number(so.qtyOrdered) - alreadyScheduled).toFixed(2));
    if (!hasAutoDraftForHeader && remaining > 0.001) {
      targets.push({
        salesOrderLineId: null,
        productId: so.productId,
        bomId: so.bomId ?? null,
        qtyToProduce: remaining,
        scheduledDate: so.commitmentDate || addDaysDate(2),
      });
    }
  }

  if (targets.length === 0) {
    return {
      salesOrder: so,
      manufacturingOrders: [] as Array<typeof manufacturingOrders.$inferSelect>,
      purchaseRequests: [] as Array<typeof purchaseRequests.$inferSelect>,
      componentPickingRequests: [] as Array<typeof componentPickingRequests.$inferSelect>,
    };
  }

  const moCountRow = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(manufacturingOrders)
    .where(eq(manufacturingOrders.userId, userId));
  let moSeq = (moCountRow[0]?.count || 0) + 1;

  const cmrCountRow = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(clientMaterialReceipts)
    .where(eq(clientMaterialReceipts.userId, userId));
  let cmrSeq = (cmrCountRow[0]?.count || 0) + 1;

  const createdMos: Array<typeof manufacturingOrders.$inferSelect> = [];
  const createdPrs: Array<typeof purchaseRequests.$inferSelect> = [];
  const createdPickings: Array<typeof componentPickingRequests.$inferSelect> = [];

  for (const target of targets) {
    let bom: typeof boms.$inferSelect | undefined;
    if (target.bomId) {
      const [foundBom] = await tx
        .select()
        .from(boms)
        .where(and(eq(boms.id, target.bomId), eq(boms.userId, userId)));
      if (foundBom && foundBom.productId === target.productId) {
        bom = foundBom;
      }
    }
    if (!bom) {
      const candidateBoms = await tx
        .select()
        .from(boms)
        .where(and(eq(boms.userId, userId), eq(boms.productId, target.productId)))
        .orderBy(desc(boms.isActive), desc(boms.id));
      bom = candidateBoms.find((b) => b.isActive) || candidateBoms[0];
    }
    if (!bom) {
      // Produk belum memiliki formula BoM aktif; biarkan SO tetap ready_for_mo untuk baris ini
      continue;
    }

    const [fgProduct] = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, target.productId), eq(products.userId, userId)));

    const bomLineRows = await tx
      .select()
      .from(bomLines)
      .where(and(eq(bomLines.bomId, bom.id), eq(bomLines.userId, userId)));

    const moNumber = await getNextCompanySequence(tx, shiCompanyId, 'MO');
    // Tahap 7: Nomor lot draft MO wajib diketik manual (tidak dibuat otomatis).
    const batchLotNumber = '';
    moSeq += 1;

    let insertedMo: typeof manufacturingOrders.$inferSelect | null = null;
    try {
      insertedMo = await tx.transaction(async (sp) => {
        const [row] = await sp
          .insert(manufacturingOrders)
          .values({
            userId,
            companyId: shiCompanyId,
            ownerCompanyId: trdCompanyId ?? shiCompanyId,
            moNumber,
            salesOrderId: so.id,
            salesOrderLineId: target.salesOrderLineId,
            splitSequence: 1,
            productId: target.productId,
            bomId: bom.id,
            bomVersionSnapshot: bom.version || 'v1.0',
            bomBatchSizeSnapshot: bom.batchSize,
            clientId: so.clientId,
            qtyToProduce: target.qtyToProduce.toFixed(2),
            qtyProduced: '0.00',
            batchLotNumber,
            stage: 'draft',
            state: computeMoState('draft', []),
            materialStatus: 'checking',
            autoCreatedFromSo: true,
            planningNotes: `Auto Draft MO dari konfirmasi SO ${so.orderNumber}`,
            qcNotes: `Formula ${bom.code} (${bom.version || 'v1.0'}) — Owner Trading #${trdCompanyId ?? shiCompanyId}`,
            scheduledDate: target.scheduledDate,
          })
          .returning();
        return row;
      });
    } catch (err: unknown) {
      const pgCode =
        (err as { code?: string; cause?: { code?: string } })?.code ||
        (err as { cause?: { code?: string } })?.cause?.code;
      if (pgCode === '23505') {
        // DB-level partial unique index guard caught concurrent duplicate Draft MO
        continue;
      }
      throw err;
    }

    if (!insertedMo) continue;

    const scale = target.qtyToProduce / Math.max(1, Number(bom.batchSize));
    let hasPrShortage = false;
    let hasClientShortage = false;
    const pickingAllocations: Array<{
      componentId: number;
      lotId: number;
      lotNumber: string;
      expiryDate: string | null;
      fromLocation: string;
      qty: number;
    }> = [];

    const allUserBomsForKit = await tx.select().from(boms).where(eq(boms.userId, userId));
    const allUserBomLinesForKit = await tx.select().from(bomLines).where(eq(bomLines.userId, userId));
    const expandedAutoLines = bomLineRows.flatMap((bl) =>
      explodeKitComponents(
        bl.componentId,
        Number(bl.qtyPerBatch) * scale,
        allUserBomsForKit,
        allUserBomLinesForKit,
        {
          explodeRootIfKit: true,
          rootSupplySource: bl.supplySource,
          rootAllowancePct: Math.max(0, Number(bl.allowancePct || 0)),
          rootAlternativeGroup: bl.alternativeGroup ?? null,
        }
      )
    );

    for (const line of expandedAutoLines) {
      const allowanceFactor = 1 + Math.max(0, Number(line.allowancePct || 0)) / 100;
      const qtyRequired = Number((Number(line.qty) * allowanceFactor).toFixed(3));
      const [comp] = await tx.select().from(products).where(eq(products.id, line.componentId));

      const matchingLots = await getAvailableLotsForComponent(
        tx,
        userId,
        line.componentId,
        line.supplySource,
        so.clientId,
        trdCompanyId,
        shiCompanyId,
        true
      );
      const totalAvailable = Number(
        matchingLots
          .reduce((sum, lot) => sum + Math.max(0, Number(lot.qtyOnHand) - Number(lot.qtyReserved)), 0)
          .toFixed(3)
      );
      const toReserve = Number(Math.min(totalAvailable, qtyRequired).toFixed(3));
      const { primaryLotId, reserved, allocations } =
        toReserve > 0
          ? await reserveFromLots(tx, matchingLots, toReserve)
          : { primaryLotId: null, reserved: 0, allocations: [] };

      for (const alloc of allocations) {
        pickingAllocations.push({
          componentId: line.componentId,
          lotId: alloc.lotId,
          lotNumber: alloc.lotNumber,
          expiryDate: alloc.expiryDate,
          fromLocation: alloc.fromLocation,
          qty: alloc.qty,
        });
      }

      const shortage = Number(Math.max(0, qtyRequired - reserved).toFixed(3));
      if (shortage <= 0.001) {
        await tx.insert(moMaterialMoves).values({
          userId,
          companyId: shiCompanyId,
          ownerCompanyId: trdCompanyId ?? shiCompanyId,
          moId: insertedMo.id,
          componentId: line.componentId,
          supplySource: line.supplySource,
          qtyRequired: qtyRequired.toFixed(3),
          qtyAvailable: totalAvailable.toFixed(3),
          qtyReserved: reserved.toFixed(3),
          qtyConsumed: '0.000',
          lotId: primaryLotId,
          status: 'ready',
        });
      } else if (line.supplySource === 'client_provided') {
        hasClientShortage = true;
        await tx.insert(moMaterialMoves).values({
          userId,
          companyId: shiCompanyId,
          ownerCompanyId: trdCompanyId ?? shiCompanyId,
          moId: insertedMo.id,
          componentId: line.componentId,
          supplySource: line.supplySource,
          qtyRequired: qtyRequired.toFixed(3),
          qtyAvailable: totalAvailable.toFixed(3),
          qtyReserved: reserved.toFixed(3),
          qtyConsumed: '0.000',
          lotId: primaryLotId,
          status: 'shortage_client',
        });
        await tx.insert(clientMaterialReceipts).values({
          userId,
          companyId: shiCompanyId,
          ownerCompanyId: trdCompanyId ?? shiCompanyId,
          receiptNumber: `CMR-2026-${String(cmrSeq++).padStart(3, '0')}`,
          clientId: so.clientId,
          sourceMoId: insertedMo.id,
          productId: line.componentId,
          qtyExpected: shortage.toFixed(2),
          qtyReceived: '0.00',
          lotNumber: null,
          expiryDate: null,
          state: 'waiting_client',
        });
      } else {
        hasPrShortage = true;
        await tx.insert(moMaterialMoves).values({
          userId,
          companyId: shiCompanyId,
          ownerCompanyId: trdCompanyId ?? shiCompanyId,
          moId: insertedMo.id,
          componentId: line.componentId,
          supplySource: line.supplySource,
          qtyRequired: qtyRequired.toFixed(3),
          qtyAvailable: totalAvailable.toFixed(3),
          qtyReserved: reserved.toFixed(3),
          qtyConsumed: '0.000',
          lotId: primaryLotId,
          status: 'shortage_pr',
        });

        const prNumber = await getNextCompanySequence(tx, shiCompanyId, 'PR');
        const tradingBuyerId = trdCompanyId ?? shiCompanyId;
        const [prRow] = await tx
          .insert(purchaseRequests)
          .values({
            userId,
            companyId: shiCompanyId,
            prNumber,
            componentId: line.componentId,
            componentName: comp?.name || `Komponen #${line.componentId}`,
            uom: comp?.uom || 'Kg',
            requiredQty: qtyRequired.toFixed(3),
            availableQty: totalAvailable.toFixed(3),
            reservedQty: reserved.toFixed(3),
            shortageQty: shortage.toFixed(3),
            tradingOwnerId: tradingBuyerId,
            buyerCompanyId: tradingBuyerId,
            physicalCompanyId: shiCompanyId,
            salesOrderId: so.id,
            sourceMoId: insertedMo.id,
            requiredDate: target.scheduledDate,
            approvalStatus: 'pending_approval',
            notes: `Kekurangan bahan baku Draft MO ${moNumber} (${so.orderNumber})`,
          })
          .returning();
        createdPrs.push(prRow);
      }
    }

    if (pickingAllocations.length > 0) {
      const pickNumber = await getNextCompanySequence(tx, shiCompanyId, 'PICK');
      const [pickingReq] = await tx
        .insert(componentPickingRequests)
        .values({
          companyId: shiCompanyId,
          pickNumber,
          salesOrderId: so.id,
          moId: insertedMo.id,
          ownerCompanyId: trdCompanyId ?? shiCompanyId,
          status: 'waiting_warehouse',
          notes: `Picking komponen Draft MO ${moNumber} (FEFO/FIFO)`,
        })
        .returning();

      await tx.insert(componentPickingLines).values(
        pickingAllocations.map((alloc) => ({
          pickingRequestId: pickingReq.id,
          componentId: alloc.componentId,
          lotId: alloc.lotId,
          lotNumber: alloc.lotNumber,
          expiryDate: alloc.expiryDate,
          fromLocation: alloc.fromLocation,
          toLocation: 'WH-SHI/Production',
          qtyRequested: alloc.qty.toFixed(3),
          qtyPickedActual: '0.000',
          qtyReceivedProduction: '0.000',
        }))
      );
      createdPickings.push(pickingReq);
    }

    let materialStatus = pickingAllocations.length > 0 ? 'waiting_picking' : 'ready';
    if (hasPrShortage && hasClientShortage) materialStatus = 'waiting_both';
    else if (hasPrShortage) materialStatus = 'waiting_pr';
    else if (hasClientShortage) materialStatus = 'waiting_client_material';

    const [finalMo] = await tx
      .update(manufacturingOrders)
      .set({ materialStatus })
      .where(eq(manufacturingOrders.id, insertedMo.id))
      .returning();

    createdMos.push(finalMo);
  }

  let updatedSo = so;
  if (createdMos.length > 0) {
    const allActiveMosNow = [...existingMosForSo, ...createdMos];
    let allLinesCovered = true;
    if (mfgSoLines.length > 0) {
      for (const l of mfgSoLines) {
        const sumForLine = allActiveMosNow
          .filter((m) => m.salesOrderLineId === l.id)
          .reduce((sum, m) => sum + Number(m.qtyToProduce || 0), 0);
        if (sumForLine + 0.01 < Number(l.qtyOrdered)) {
          allLinesCovered = false;
          break;
        }
      }
    } else {
      const totalPlanned = allActiveMosNow.reduce((sum, m) => sum + Number(m.qtyToProduce || 0), 0);
      allLinesCovered = totalPlanned + 0.01 >= Number(so.qtyOrdered);
    }

    const nextPlanningStatus = allLinesCovered ? 'mo_created' : 'partial_mo';
    const [refreshedSo] = await tx
      .update(salesOrders)
      .set({ planningStatus: nextPlanningStatus })
      .where(eq(salesOrders.id, so.id))
      .returning();
    if (refreshedSo) updatedSo = refreshedSo;

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx?.actorUserId ?? userId,
      action: 'auto_draft_mo_from_so',
      entityType: 'sales_order',
      entityId: so.id,
      summary: `Auto-create ${createdMos.length} Draft MO (${createdMos.map((m) => m.moNumber).join(', ')}) saat konfirmasi SO ${so.orderNumber} (PR=${createdPrs.length}, Picking=${createdPickings.length})`,
      afterJson: JSON.stringify({
        salesOrderId: so.id,
        moIds: createdMos.map((m) => m.id),
        moNumbers: createdMos.map((m) => m.moNumber),
        prIds: createdPrs.map((p) => p.id),
        pickingIds: createdPickings.map((pk) => pk.id),
        planningStatus: nextPlanningStatus,
      }),
    });
  }

  return {
    salesOrder: updatedSo,
    manufacturingOrders: createdMos,
    purchaseRequests: createdPrs,
    componentPickingRequests: createdPickings,
  };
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

      const isRepairSo = Boolean(so.sourceRepairOrderId);
      const nextPlanningStatus =
        isRepairSo || so.soScope === 'trading_customer_so' || ctx?.companyRole === 'trading'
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

      const isShiMaklonSo =
        mcReady && !isRepairSo && so.soScope !== 'trading_customer_so' && ctx?.companyRole !== 'trading';
      const autoDraft = isShiMaklonSo
        ? await ensureAutoDraftMosForShiSo(tx, userId, updatedSo, ctx)
        : {
            salesOrder: updatedSo,
            manufacturingOrders: [],
            purchaseRequests: [],
            componentPickingRequests: [],
          };

      // Auto-create draft Repair Orders for SO service lines flagged creates_repair_order = true
      const createdRepairOrders: Array<{ id: number; repairNumber: string }> = [];
      if (mcReady && (companyId ?? updatedSo.companyId)) {
        const effectiveCoId = (companyId ?? updatedSo.companyId)!;
        const soLinesForRepair = await tx
          .select({
            id: salesOrderLines.id,
            productId: salesOrderLines.productId,
            qtyOrdered: salesOrderLines.qtyOrdered,
            uom: salesOrderLines.uom,
            description: salesOrderLines.description,
          })
          .from(salesOrderLines)
          .where(
            and(
              eq(salesOrderLines.salesOrderId, updatedSo.id),
              eq(salesOrderLines.lineType, 'product')
            )
          );
        const repairCandidateProdIds = Array.from(
          new Set(
            soLinesForRepair
              .map((l) => l.productId)
              .filter((id): id is number => typeof id === 'number')
          )
        );
        if (repairCandidateProdIds.length > 0) {
          const repairProds = await tx
            .select({
              id: products.id,
              uom: products.uom,
              productType: products.productType,
              createsRepairOrder: products.createsRepairOrder,
            })
            .from(products)
            .where(inArray(products.id, repairCandidateProdIds));
          const triggerMap = new Map(
            repairProds
              .filter((p) => p.productType === 'service' && p.createsRepairOrder)
              .map((p) => [p.id, p])
          );
          if (triggerMap.size > 0) {
            const [coSettings] = await tx
              .select({
                repairDefaultSrcLocation: companySettings.repairDefaultSrcLocation,
                repairDefaultDestLocation: companySettings.repairDefaultDestLocation,
                repairDefaultPartsLocation: companySettings.repairDefaultPartsLocation,
                repairDefaultRemovedLocation: companySettings.repairDefaultRemovedLocation,
                repairDefaultRecycleLocation: companySettings.repairDefaultRecycleLocation,
              })
              .from(companySettings)
              .where(eq(companySettings.companyId, effectiveCoId))
              .limit(1);
            const [wh] = await tx
              .select({ code: warehouses.code })
              .from(warehouses)
              .where(eq(warehouses.companyId, effectiveCoId))
              .limit(1);
            const whPrefix = wh?.code || 'WH-SHI';
            const fiscalYear =
              Number((updatedSo.orderDate || '').slice(0, 4)) || new Date().getFullYear();

            for (const sl of soLinesForRepair) {
              if (!sl.productId || !triggerMap.has(sl.productId)) continue;
              const existingRo = await tx
                .select({ id: repairOrders.id })
                .from(repairOrders)
                .where(
                  and(
                    eq(repairOrders.companyId, effectiveCoId),
                    eq(repairOrders.sourceSoLineId, sl.id)
                  )
                )
                .limit(1);
              if (existingRo.length > 0) continue;

              const repairNumber = await getNextCompanySequence(
                tx,
                effectiveCoId,
                'RO',
                fiscalYear
              );
              const qtyVal = Math.max(1, Number(sl.qtyOrdered || 1));
              const [createdRo] = await tx
                .insert(repairOrders)
                .values({
                  companyId: effectiveCoId,
                  ownerCompanyId: effectiveCoId,
                  repairNumber,
                  description: sl.description || null,
                  state: 'quotation',
                  priority: 'normal',
                  underWarranty: false,
                  invoiceMethod: 'none',
                  partnerId: updatedSo.clientId,
                  productId: sl.productId,
                  qty: qtyVal.toFixed(3),
                  uom: sl.uom || triggerMap.get(sl.productId)?.uom || 'Unit',
                  productSrcLocation:
                    coSettings?.repairDefaultSrcLocation || `${whPrefix}/Quarantine`,
                  productDestLocation:
                    coSettings?.repairDefaultDestLocation || `${whPrefix}/FG`,
                  partsSrcLocation:
                    coSettings?.repairDefaultPartsLocation || `${whPrefix}/RM`,
                  removedLocation:
                    coSettings?.repairDefaultRemovedLocation || `${whPrefix}/Repair-Removed`,
                  recycleLocation:
                    coSettings?.repairDefaultRecycleLocation || `${whPrefix}/Repair-Recycle`,
                  sourceSoId: updatedSo.id,
                  sourceSoLineId: sl.id,
                  diagnosis: sl.description || null,
                  createdByUserId: ctx?.actorUserId ?? userId,
                })
                .returning({ id: repairOrders.id, repairNumber: repairOrders.repairNumber });

              await tx.insert(repairMessages).values({
                companyId: effectiveCoId,
                repairOrderId: createdRo.id,
                userId: ctx?.actorUserId ?? userId,
                type: 'tracking',
                body: '',
                trackingJson: JSON.stringify({
                  code: 'rep.msg.createdFromSo',
                  soNumber: updatedSo.orderNumber,
                }),
              });
              createdRepairOrders.push(createdRo);
            }
          }
        }
      }

      await writeAuditLog(tx, {
        companyId: companyId ?? so.companyId ?? null,
        userId: ctx?.actorUserId ?? userId,
        action: 'confirm_sales_order',
        entityType: 'sales_order',
        entityId: so.id,
        summary:
          autoDraft.manufacturingOrders.length > 0
            ? `Konfirmasi Sales Order ${so.orderNumber} + Auto-Draft ${autoDraft.manufacturingOrders.length} MO (${autoDraft.manufacturingOrders.map((m) => m.moNumber).join(', ')})`
            : createdRepairOrders.length > 0
              ? `Konfirmasi Sales Order ${so.orderNumber} + Auto-Draft ${createdRepairOrders.length} RO (${createdRepairOrders.map((r) => r.repairNumber).join(', ')})`
              : `Konfirmasi Sales Order ${so.orderNumber} (status=confirmed)`,
        beforeJson: JSON.stringify({ state: so.state, planningStatus: so.planningStatus }),
        afterJson: JSON.stringify({
          state: 'confirmed',
          planningStatus: autoDraft.salesOrder.planningStatus,
          soScope: so.soScope,
          autoDraftMoIds: autoDraft.manufacturingOrders.map((m) => m.id),
          autoDraftRepairIds: createdRepairOrders.map((r) => r.id),
        }),
      });

      return {
        salesOrder: enrichSalesOrder(autoDraft.salesOrder),
        manufacturingOrder: autoDraft.manufacturingOrders[0] ?? null,
        manufacturingOrders: autoDraft.manufacturingOrders,
        repairOrders: createdRepairOrders,
        purchaseRequests: autoDraft.purchaseRequests,
        componentPickingRequests: autoDraft.componentPickingRequests,
      };
    });
  } catch (error) {
    console.error('Database query failed in confirmSalesOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal mengonfirmasi Sales Order.',
      { cause: error }
    );
  }
}

export interface MoPlanBatchInput {
  qtyToProduce: number;
  scheduledDate?: string;
  batchLotNumber?: string;
  notes?: string;
}

export interface MoLinePlanInput {
  salesOrderLineId?: number | null;
  productId?: number | null;
  bomId?: number | null;
  batches: MoPlanBatchInput[];
}

export async function createManufacturingOrdersFromSalesOrder(
  userId: number,
  soId: number,
  input?: {
    plans?: MoLinePlanInput[];
    bomId?: number | null;
    qtyToProduce?: number;
    scheduledDate?: string;
    batchLotNumber?: string;
    notes?: string;
  },
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    if (mcReady && ctx?.companyRole === 'trading') {
      throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat membuat Manufacturing Order.');
    }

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
      if (so.sourceRepairOrderId) {
        throw new Error(`SO ${so.orderNumber} berasal dari Repair Order dan tidak membuat Manufacturing Order.`);
      }
      if (so.soScope === 'trading_customer_so') {
        throw new Error('Sales Order Customer Trading tidak langsung memicu MO. Buat PO Jasa Maklon ke PT SHI terlebih dahulu.');
      }
      if (so.state === 'draft' || so.state === 'cancelled') {
        throw new Error('Sales Order SHI harus dikonfirmasi (ready_for_mo) terlebih dahulu sebelum membuat MO.');
      }

      const soLines = mcReady
        ? await tx
            .select()
            .from(salesOrderLines)
            .where(eq(salesOrderLines.salesOrderId, so.id))
            .orderBy(asc(salesOrderLines.lineOrder), asc(salesOrderLines.id))
        : [];
      const mfgSoLines = soLines.filter(
        (l) => l.lineType === 'product' && l.requiresManufacturing && l.productId
      );

      const existingMosForSo = mcReady
        ? await tx
            .select()
            .from(manufacturingOrders)
            .where(
              and(
                eq(manufacturingOrders.salesOrderId, so.id),
                sql`${manufacturingOrders.stage} <> 'cancelled'`
              )
            )
        : await tx
            .select(LEGACY_MO_COLS)
            .from(manufacturingOrders)
            .where(eq(manufacturingOrders.salesOrderId, so.id))
            .then((rows) => rows.map(normalizeLegacyMo));

      // Lookup Trading owner company (mandatory isolation)
      let trdCompanyId: number | null = so.tradingCompanyId ?? null;
      if (!trdCompanyId && mcReady && companyId) {
        const [trdCo] = await tx
          .select({ id: companies.id })
          .from(companies)
          .where(and(eq(companies.workspaceOwnerId, userId), eq(companies.companyRole, 'trading')))
          .limit(1);
        trdCompanyId = trdCo?.id ?? null;
      }
      const shiCompanyId = companyId ?? so.companyId ?? null;

      // Normalize plans (supports explicit multi-line + split batches OR default from SO lines/header)
      let plansToExecute: MoLinePlanInput[] = [];
      if (Array.isArray(input?.plans) && input.plans.length > 0) {
        plansToExecute = input.plans.filter(
          (p) => Array.isArray(p.batches) && p.batches.some((b) => Number(b.qtyToProduce) > 0)
        );
      } else if (mfgSoLines.length > 0) {
        for (const line of mfgSoLines) {
          const scheduledAlready = existingMosForSo
            .filter((m) => m.salesOrderLineId === line.id)
            .reduce((sum, m) => sum + Number(m.qtyToProduce || 0), 0);
          const remaining = Number(Math.max(0, Number(line.qtyOrdered) - scheduledAlready).toFixed(2));
          if (remaining > 0.001) {
            plansToExecute.push({
              salesOrderLineId: line.id,
              productId: line.productId,
              bomId: input?.bomId ?? line.bomId ?? so.bomId,
              batches: [
                {
                  qtyToProduce:
                    input?.qtyToProduce && mfgSoLines.length === 1
                      ? Math.min(remaining, Number(input.qtyToProduce))
                      : remaining,
                  scheduledDate: input?.scheduledDate || line.scheduleTargetDate || addDaysDate(2),
                  batchLotNumber: input?.batchLotNumber,
                  notes: input?.notes,
                },
              ],
            });
          }
        }
      } else {
        const scheduledTotal = existingMosForSo.reduce(
          (sum, m) => sum + Number(m.qtyToProduce || 0),
          0
        );
        const remaining = Number(Math.max(0, Number(so.qtyOrdered) - scheduledTotal).toFixed(2));
        if (remaining > 0.001 && so.productId) {
          plansToExecute = [
            {
              salesOrderLineId: null,
              productId: so.productId,
              bomId: input?.bomId ?? so.bomId,
              batches: [
                {
                  qtyToProduce: input?.qtyToProduce
                    ? Math.min(remaining, Number(input.qtyToProduce))
                    : remaining,
                  scheduledDate: input?.scheduledDate || addDaysDate(2),
                  batchLotNumber: input?.batchLotNumber,
                  notes: input?.notes,
                },
              ],
            },
          ];
        }
      }

      if (plansToExecute.length === 0) {
        throw new Error(
          'Tidak ada item/kuantitas tersisa pada Sales Order untuk dibuatkan Manufacturing Order.'
        );
      }

      const moCountRow = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(manufacturingOrders)
        .where(eq(manufacturingOrders.userId, userId));
      let moSeq = (moCountRow[0]?.count || 0) + 1;

      const cmrCountRow = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(clientMaterialReceipts)
        .where(eq(clientMaterialReceipts.userId, userId));
      let cmrSeq = (cmrCountRow[0]?.count || 0) + 1;

      const createdMos: Array<typeof manufacturingOrders.$inferSelect> = [];
      const createdPrs: Array<typeof purchaseRequests.$inferSelect> = [];
      const createdPickings: Array<typeof componentPickingRequests.$inferSelect> = [];

      for (const plan of plansToExecute) {
        const soLine = plan.salesOrderLineId
          ? soLines.find((l) => l.id === plan.salesOrderLineId)
          : undefined;
        const targetProductId = plan.productId ?? soLine?.productId ?? so.productId;
        if (!targetProductId) {
          throw new Error('Produk jadi pada baris Sales Order wajib dipilih.');
        }

        // Resolve BOM: explicit bomId -> line bomId -> active BOM for product -> latest BOM for product
        let targetBomId = plan.bomId ?? soLine?.bomId ?? so.bomId ?? null;
        let bom: typeof boms.$inferSelect | undefined;
        if (targetBomId) {
          const [foundBom] = mcReady
            ? await tx
                .select()
                .from(boms)
                .where(and(eq(boms.id, targetBomId), eq(boms.userId, userId)))
            : (
                await tx
                  .select(LEGACY_BOM_COLS)
                  .from(boms)
                  .where(and(eq(boms.id, targetBomId), eq(boms.userId, userId)))
              ).map(normalizeLegacyBom);
          if (foundBom && foundBom.productId === targetProductId) {
            bom = foundBom;
          }
        }
        if (!bom) {
          const candidateBoms = mcReady
            ? await tx
                .select()
                .from(boms)
                .where(and(eq(boms.userId, userId), eq(boms.productId, targetProductId)))
                .orderBy(desc(boms.isActive), desc(boms.id))
            : (
                await tx
                  .select(LEGACY_BOM_COLS)
                  .from(boms)
                  .where(and(eq(boms.userId, userId), eq(boms.productId, targetProductId)))
                  .orderBy(desc(boms.id))
              ).map(normalizeLegacyBom);
          bom = candidateBoms.find((b) => b.isActive) || candidateBoms[0];
        }
        if (!bom) {
          throw new Error(
            `Formula BoM aktif untuk produk #${targetProductId} belum tersedia. Buat atau aktifkan BoM terlebih dahulu.`
          );
        }
        targetBomId = bom.id;

        const [fgProduct] = mcReady
          ? await tx
              .select()
              .from(products)
              .where(and(eq(products.id, targetProductId), eq(products.userId, userId)))
          : (
              await tx
                .select(LEGACY_PRODUCT_COLS)
                .from(products)
                .where(and(eq(products.id, targetProductId), eq(products.userId, userId)))
            ).map(normalizeLegacyProduct);

        const bomLineRows = mcReady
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

        // Enforce batch total does not exceed remaining SO line qty
        if (soLine) {
          const alreadyScheduled = existingMosForSo
            .filter((m) => m.salesOrderLineId === soLine.id)
            .reduce((sum, m) => sum + Number(m.qtyToProduce || 0), 0);
          const plannedSum = plan.batches.reduce(
            (sum, b) => sum + Math.max(0, Number(b.qtyToProduce || 0)),
            0
          );
          if (alreadyScheduled + plannedSum > Number(soLine.qtyOrdered) + 0.01) {
            throw new Error(
              `Total kuantitas rencana MO untuk ${soLine.description} melebihi sisa order (${Number(soLine.qtyOrdered) - alreadyScheduled}).`
            );
          }
        }

        const existingLineSplitCount = soLine
          ? existingMosForSo.filter((m) => m.salesOrderLineId === soLine.id).length
          : existingMosForSo.length;

        for (let batchIdx = 0; batchIdx < plan.batches.length; batchIdx++) {
          const batch = plan.batches[batchIdx];
          const qtyNum = Number(batch.qtyToProduce || 0);
          if (qtyNum <= 0) continue;

          const splitSeq = existingLineSplitCount + batchIdx + 1;
          const moNumber =
            mcReady && shiCompanyId
              ? await getNextCompanySequence(tx, shiCompanyId, 'MO')
              : `MO-2026-${String(moSeq).padStart(3, '0')}`;

          const batchLotNumber = validateBatchLotFormat(batch.batchLotNumber, {
            required: false,
          });
          if (batchLotNumber && shiCompanyId) {
            await assertUniqueBatchLot(tx, shiCompanyId, batchLotNumber, targetProductId);
          }
          const initialStage = batchLotNumber ? 'material_check' : 'draft';
          moSeq += 1;

          const scheduledDate =
            batch.scheduledDate || soLine?.scheduleTargetDate || so.commitmentDate || addDaysDate(2);

          const moValues = {
            userId,
            ...(shiCompanyId
              ? {
                  companyId: shiCompanyId,
                  ownerCompanyId: trdCompanyId ?? shiCompanyId,
                  salesOrderLineId: soLine?.id ?? null,
                  splitSequence: splitSeq,
                  bomVersionSnapshot: bom.version || 'v1.0',
                  bomBatchSizeSnapshot: bom.batchSize,
                  planningNotes: batch.notes?.trim() || null,
                }
              : {}),
            moNumber,
            salesOrderId: so.id,
            productId: targetProductId,
            bomId: targetBomId,
            clientId: so.clientId,
            qtyToProduce: qtyNum.toFixed(2),
            qtyProduced: '0.00',
            batchLotNumber,
            stage: initialStage,
            ...(mcReady ? { state: computeMoState(initialStage, []) } : {}),
            materialStatus: 'checking',
            qcNotes: `Formula ${bom.code} (${bom.version || 'v1.0'}) — Owner Trading #${trdCompanyId ?? shiCompanyId ?? '-'}`,
            scheduledDate,
          };

          const [mo] = mcReady
            ? await tx.insert(manufacturingOrders).values(moValues).returning()
            : (
                await tx
                  .insert(manufacturingOrders)
                  .values(moValues)
                  .returning(LEGACY_MO_COLS)
              ).map(normalizeLegacyMo);

          const scale = qtyNum / Math.max(1, Number(bom.batchSize));
          let hasPrShortage = false;
          let hasClientShortage = false;
          const pickingAllocations: Array<{
            componentId: number;
            lotId: number;
            lotNumber: string;
            expiryDate: string | null;
            fromLocation: string;
            qty: number;
          }> = [];

          const allBomsForKit = mcReady
            ? await tx.select().from(boms).where(eq(boms.userId, userId))
            : [];
          const allBomLinesForKit = mcReady
            ? await tx.select().from(bomLines).where(eq(bomLines.userId, userId))
            : [];
          const expandedBomLines = mcReady
            ? bomLineRows.flatMap((bl) =>
                explodeKitComponents(
                  bl.componentId,
                  Number(bl.qtyPerBatch) * scale,
                  allBomsForKit,
                  allBomLinesForKit,
                  {
                    explodeRootIfKit: true,
                    rootSupplySource: bl.supplySource,
                    rootAllowancePct: Math.max(0, Number(bl.allowancePct || 0)),
                    rootAlternativeGroup: bl.alternativeGroup ?? null,
                  }
                )
              )
            : bomLineRows.map((bl) => ({
                componentId: bl.componentId,
                qty: Number(bl.qtyPerBatch) * scale,
                supplySource: bl.supplySource,
                alternativeGroup: null,
                allowancePct: Math.max(0, Number(bl.allowancePct || 0)),
                fromKitBomId: null,
              }));

          for (const line of expandedBomLines) {
            const allowanceFactor = 1 + Math.max(0, Number(line.allowancePct || 0)) / 100;
            const qtyRequired = Number((Number(line.qty) * allowanceFactor).toFixed(3));
            const [comp] = mcReady
              ? await tx.select().from(products).where(eq(products.id, line.componentId))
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
              so.clientId,
              mcReady ? trdCompanyId : null,
              mcReady ? shiCompanyId : null,
              true
            );

            const totalAvailable = Number(
              matchingLots
                .reduce(
                  (sum, lot) => sum + Math.max(0, Number(lot.qtyOnHand) - Number(lot.qtyReserved)),
                  0
                )
                .toFixed(3)
            );

            const toReserve = Number(Math.min(totalAvailable, qtyRequired).toFixed(3));
            const { primaryLotId, reserved, allocations } =
              toReserve > 0
                ? await reserveFromLots(tx, matchingLots, toReserve)
                : { primaryLotId: null, reserved: 0, allocations: [] };

            for (const alloc of allocations) {
              pickingAllocations.push({
                componentId: line.componentId,
                lotId: alloc.lotId,
                lotNumber: alloc.lotNumber,
                expiryDate: alloc.expiryDate,
                fromLocation: alloc.fromLocation,
                qty: alloc.qty,
              });
            }

            const shortage = Number(Math.max(0, qtyRequired - reserved).toFixed(3));

            if (shortage <= 0.001) {
              await tx.insert(moMaterialMoves).values({
                userId,
                ...(shiCompanyId
                  ? {
                      companyId: shiCompanyId,
                      ownerCompanyId: trdCompanyId ?? shiCompanyId,
                      qtyReserved: reserved.toFixed(3),
                    }
                  : {}),
                moId: mo.id,
                componentId: line.componentId,
                supplySource: line.supplySource,
                qtyRequired: qtyRequired.toFixed(3),
                qtyAvailable: totalAvailable.toFixed(3),
                qtyConsumed: '0.000',
                lotId: primaryLotId,
                status: 'ready',
              });
            } else if (line.supplySource === 'client_provided') {
              hasClientShortage = true;
              await tx.insert(moMaterialMoves).values({
                userId,
                ...(shiCompanyId
                  ? {
                      companyId: shiCompanyId,
                      ownerCompanyId: trdCompanyId ?? shiCompanyId,
                      qtyReserved: reserved.toFixed(3),
                    }
                  : {}),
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
                ...(shiCompanyId
                  ? { companyId: shiCompanyId, ownerCompanyId: trdCompanyId ?? shiCompanyId }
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
            } else {
              // Step 4 Rule: Shortage creates Purchase Request ONLY (for shortageQty only), never auto-PO
              hasPrShortage = true;
              await tx.insert(moMaterialMoves).values({
                userId,
                ...(shiCompanyId
                  ? {
                      companyId: shiCompanyId,
                      ownerCompanyId: trdCompanyId ?? shiCompanyId,
                      qtyReserved: reserved.toFixed(3),
                    }
                  : {}),
                moId: mo.id,
                componentId: line.componentId,
                supplySource: line.supplySource,
                qtyRequired: qtyRequired.toFixed(3),
                qtyAvailable: totalAvailable.toFixed(3),
                qtyConsumed: '0.000',
                lotId: primaryLotId,
                status: mcReady ? 'shortage_pr' : 'shortage_po',
              });

              if (mcReady && shiCompanyId) {
                const prNumber = await getNextCompanySequence(tx, shiCompanyId, 'PR');
                const tradingBuyerId = trdCompanyId ?? shiCompanyId;
                const [prRow] = await tx
                  .insert(purchaseRequests)
                  .values({
                    userId,
                    companyId: shiCompanyId,
                    prNumber,
                    componentId: line.componentId,
                    componentName: comp?.name || `Komponen #${line.componentId}`,
                    uom: comp?.uom || 'Kg',
                    requiredQty: qtyRequired.toFixed(3),
                    availableQty: totalAvailable.toFixed(3),
                    reservedQty: reserved.toFixed(3),
                    shortageQty: shortage.toFixed(3),
                    tradingOwnerId: tradingBuyerId,
                    buyerCompanyId: tradingBuyerId,
                    physicalCompanyId: shiCompanyId,
                    salesOrderId: so.id,
                    sourceMoId: mo.id,
                    requiredDate: scheduledDate,
                    approvalStatus: 'pending_approval',
                    notes: `Kekurangan bahan baku ${moNumber} (${so.orderNumber})`,
                  })
                  .returning();
                createdPrs.push(prRow);
              }
            }
          }

          // Create Component Picking Request for all reserved components (Gudang -> Produksi)
          if (mcReady && shiCompanyId && pickingAllocations.length > 0) {
            const pickNumber = await getNextCompanySequence(tx, shiCompanyId, 'PICK');
            const [pickingReq] = await tx
              .insert(componentPickingRequests)
              .values({
                companyId: shiCompanyId,
                pickNumber,
                salesOrderId: so.id,
                moId: mo.id,
                ownerCompanyId: trdCompanyId ?? shiCompanyId,
                status: 'waiting_warehouse',
                notes: `Picking komponen ${moNumber} (FEFO/FIFO)`,
              })
              .returning();

            await tx.insert(componentPickingLines).values(
              pickingAllocations.map((alloc) => ({
                pickingRequestId: pickingReq.id,
                componentId: alloc.componentId,
                lotId: alloc.lotId,
                lotNumber: alloc.lotNumber,
                expiryDate: alloc.expiryDate,
                fromLocation: alloc.fromLocation,
                toLocation: 'WH-SHI/Production',
                qtyRequested: alloc.qty.toFixed(3),
                qtyPickedActual: '0.000',
                qtyReceivedProduction: '0.000',
              }))
            );
            createdPickings.push(pickingReq);
          }

          let materialStatus =
            mcReady && pickingAllocations.length > 0 ? 'waiting_picking' : 'ready';
          if (hasPrShortage && hasClientShortage) materialStatus = 'waiting_both';
          else if (hasPrShortage) materialStatus = mcReady ? 'waiting_pr' : 'waiting_po';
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

          if (mcReady && shiCompanyId && finalMo.stage !== 'draft') {
            await syncMoWorkordersFromBom(tx, finalMo, userId, shiCompanyId);
          }

          createdMos.push(finalMo);
        }
      }

      // Update SO planning_status & state = 'in_production' (never auto-lock)
      const allActiveMosNow = [...existingMosForSo, ...createdMos];
      let allLinesCovered = true;
      if (mfgSoLines.length > 0) {
        for (const l of mfgSoLines) {
          const sumForLine = allActiveMosNow
            .filter((m) => m.salesOrderLineId === l.id)
            .reduce((sum, m) => sum + Number(m.qtyToProduce || 0), 0);
          if (sumForLine + 0.01 < Number(l.qtyOrdered)) {
            allLinesCovered = false;
            break;
          }
        }
      } else {
        const totalPlanned = allActiveMosNow.reduce(
          (sum, m) => sum + Number(m.qtyToProduce || 0),
          0
        );
        allLinesCovered = totalPlanned + 0.01 >= Number(so.qtyOrdered);
      }

      const nextPlanningStatus = allLinesCovered ? 'mo_created' : 'partial_mo';
      const [updatedSo] = mcReady
        ? await tx
            .update(salesOrders)
            .set({
              state: 'in_production',
              planningStatus: nextPlanningStatus,
              notes: stripDoQtyTag(so.notes),
            })
            .where(eq(salesOrders.id, so.id))
            .returning()
        : (
            await tx
              .update(salesOrders)
              .set({ state: 'in_production', notes: stripDoQtyTag(so.notes) })
              .where(eq(salesOrders.id, so.id))
              .returning(LEGACY_SALES_ORDER_COLS)
          ).map(normalizeLegacySalesOrder);

      if (mcReady && so.sourceIntercompanyPoId) {
        await tx
          .update(intercompanyTransactions)
          .set({ status: 'in_production' })
          .where(
            and(
              eq(intercompanyTransactions.sourceDocType, 'purchase_order'),
              eq(intercompanyTransactions.sourceDocId, so.sourceIntercompanyPoId)
            )
          );
      }

      await writeAuditLog(tx, {
        companyId: shiCompanyId,
        userId: ctx?.actorUserId ?? userId,
        action: 'create_mo_from_sales_order',
        entityType: 'sales_order',
        entityId: so.id,
        summary: `Membuat ${createdMos.length} MO (${createdMos.map((m) => m.moNumber).join(', ')}) dari SO ${so.orderNumber} (PR=${createdPrs.length}, Picking=${createdPickings.length})`,
        afterJson: JSON.stringify({
          salesOrderId: so.id,
          moIds: createdMos.map((m) => m.id),
          moNumbers: createdMos.map((m) => m.moNumber),
          prIds: createdPrs.map((p) => p.id),
          pickingIds: createdPickings.map((pk) => pk.id),
          planningStatus: nextPlanningStatus,
        }),
      });

      return {
        salesOrder: enrichSalesOrder(updatedSo),
        manufacturingOrder: createdMos[0] ?? null,
        manufacturingOrders: createdMos,
        purchaseRequests: createdPrs,
        componentPickingRequests: createdPickings,
      };
    });
  } catch (error) {
    console.error('Database query failed in createManufacturingOrdersFromSalesOrder:', error);
    throw new Error(
      error instanceof Error
        ? error.message
        : 'Gagal membuat Manufacturing Order dari Sales Order.',
      { cause: error }
    );
  }
}

export async function confirmSalesOrderAndTriggerMto(
  userId: number,
  soId: number,
  ctx?: ErpMutationContext
) {
  return createManufacturingOrdersFromSalesOrder(userId, soId, undefined, ctx);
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

const PO_STATE_TRACKING_LABEL: Record<string, string> = {
  rfq: 'RFQ',
  sent: 'RFQ Sent',
  to_approve: 'To Approve',
  ordered: 'Purchase Order',
  purchase: 'Purchase Order',
  received: 'Received',
  locked: 'Locked',
  cancelled: 'Cancelled',
};

const VALID_PO_MESSAGE_TYPES = new Set(['message', 'note', 'activity', 'attachment']);
const MAX_PO_MESSAGE_BODY_LEN = 4000;
let poMessagesTableAvailableCache: boolean | null = null;

function formatPoStateTrackingLabel(state: string | null | undefined): string {
  const key = String(state || '').trim().toLowerCase();
  return PO_STATE_TRACKING_LABEL[key] || String(state || '-');
}

function sanitizeSafeAttachmentUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

async function isPoMessagesTableAvailable(txOrDb: any): Promise<boolean> {
  if (poMessagesTableAvailableCache === true) return true;
  try {
    const res = await txOrDb.execute(sql`SELECT to_regclass('public.po_messages') AS reg`);
    const row = Array.isArray(res) ? res[0] : (res as { rows?: Array<{ reg?: unknown }> })?.rows?.[0];
    const exists = Boolean(row?.reg);
    if (exists) poMessagesTableAvailableCache = true;
    return exists;
  } catch {
    return false;
  }
}

async function writePoMessage(
  tx: any,
  entry: {
    companyId: number | null | undefined;
    poId: number;
    userId: number | null;
    type: 'message' | 'note' | 'activity' | 'tracking' | 'attachment';
    body: string;
    trackingJson?: string | null;
  }
) {
  if (!entry.companyId || !Number.isInteger(Number(entry.companyId)) || Number(entry.companyId) <= 0) {
    return null;
  }
  const available = await isPoMessagesTableAvailable(tx);
  if (!available) return null;

  const [row] = await tx
    .insert(poMessages)
    .values({
      companyId: Number(entry.companyId),
      poId: entry.poId,
      userId: entry.userId,
      type: entry.type,
      body: String(entry.body || '').slice(0, MAX_PO_MESSAGE_BODY_LEN),
      trackingJson: entry.trackingJson ?? null,
    })
    .returning();
  return row ?? null;
}

async function writePoStateTracking(
  tx: any,
  entry: {
    companyId: number | null | undefined;
    poId: number;
    userId: number | null;
    oldState: string | null | undefined;
    newState: string;
  }
) {
  if (!entry.oldState || entry.oldState === entry.newState) return null;
  const oldLabel = formatPoStateTrackingLabel(entry.oldState);
  const newLabel = formatPoStateTrackingLabel(entry.newState);
  return writePoMessage(tx, {
    companyId: entry.companyId,
    poId: entry.poId,
    userId: entry.userId,
    type: 'tracking',
    body: `${oldLabel} -> ${newLabel} (Status)`,
    trackingJson: JSON.stringify({
      field: 'Status',
      oldValue: entry.oldState,
      oldLabel,
      newValue: entry.newState,
      newLabel,
    }),
  });
}

async function writePoCreatedTracking(
  tx: any,
  entry: {
    companyId: number | null | undefined;
    poId: number;
    userId: number | null;
    state: string;
  }
) {
  const newLabel = formatPoStateTrackingLabel(entry.state);
  return writePoMessage(tx, {
    companyId: entry.companyId,
    poId: entry.poId,
    userId: entry.userId,
    type: 'tracking',
    body: `Purchase Order created (${newLabel})`,
    trackingJson: JSON.stringify({
      field: 'Status',
      oldValue: null,
      oldLabel: null,
      newValue: entry.state,
      newLabel,
    }),
  });
}

function buildPoScopeCondition(userId: number, poId: number, companyId: number | null) {
  return companyId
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
}

export async function listPoMessages(
  userId: number,
  poId: number,
  ctx?: ErpMutationContext
) {
  const mcReady = isMultiCompanySchemaReady();
  const companyId = mcReady ? ctx?.companyId ?? null : null;
  if (!Number.isInteger(poId) || poId <= 0) {
    throw new Error('ID Purchase Order tidak valid.');
  }

  const poScopeWhere = buildPoScopeCondition(userId, poId, companyId);
  const [existing] = mcReady
    ? await db.select({ id: purchaseOrders.id }).from(purchaseOrders).where(poScopeWhere).limit(1)
    : await db.select({ id: purchaseOrders.id }).from(purchaseOrders).where(poScopeWhere).limit(1);
  if (!existing) {
    throw new Error('Purchase Order tidak ditemukan.');
  }

  const available = await isPoMessagesTableAvailable(db);
  if (!available) return [];

  const rows = await db
    .select({
      id: poMessages.id,
      companyId: poMessages.companyId,
      poId: poMessages.poId,
      userId: poMessages.userId,
      authorName: users.displayName,
      authorEmail: users.email,
      type: poMessages.type,
      body: poMessages.body,
      trackingJson: poMessages.trackingJson,
      createdAt: poMessages.createdAt,
    })
    .from(poMessages)
    .leftJoin(users, eq(poMessages.userId, users.id))
    .where(eq(poMessages.poId, existing.id))
    .orderBy(desc(poMessages.createdAt), desc(poMessages.id));

  return rows;
}

export async function createPoMessage(
  userId: number,
  poId: number,
  input: {
    type?: string;
    body?: string;
    activityType?: string;
    dueDate?: string;
    summary?: string;
    fileName?: string;
    url?: string;
    mimeType?: string;
    size?: number;
  },
  ctx?: ErpMutationContext
) {
  const mcReady = isMultiCompanySchemaReady();
  const companyId = mcReady ? ctx?.companyId ?? null : null;
  if (!Number.isInteger(poId) || poId <= 0) {
    throw new Error('ID Purchase Order tidak valid.');
  }

  const rawType = String(input.type || 'note').trim().toLowerCase();
  if (!VALID_PO_MESSAGE_TYPES.has(rawType)) {
    throw new Error('Tipe pesan chatter tidak valid.');
  }

  const available = await isPoMessagesTableAvailable(db);
  if (!available) {
    throw new Error('Tabel po_messages belum tersedia. Jalankan migrasi 024_po_messages.sql.');
  }

  return await db.transaction(async (tx) => {
    const poScopeWhere = buildPoScopeCondition(userId, poId, companyId);
    const [existing] = await tx
      .select({ id: purchaseOrders.id, companyId: purchaseOrders.companyId })
      .from(purchaseOrders)
      .where(poScopeWhere)
      .limit(1);
    if (!existing) {
      throw new Error('Purchase Order tidak ditemukan.');
    }

    const effectiveCompanyId = companyId ?? existing.companyId;
    if (!effectiveCompanyId) {
      throw new Error('Konteks perusahaan aktif diperlukan untuk menulis pesan chatter.');
    }

    let body = String(input.body || '').trim();
    let trackingJson: string | null = null;

    if (rawType === 'activity') {
      const activityType = String(input.activityType || 'To Do').trim().slice(0, 60) || 'To Do';
      const summary = String(input.summary || body).trim().slice(0, 240);
      const dueDate = String(input.dueDate || '').trim().slice(0, 30);
      if (!summary) {
        throw new Error('Ringkasan aktivitas wajib diisi.');
      }
      if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
        throw new Error('Format tanggal jatuh tempo aktivitas tidak valid (YYYY-MM-DD).');
      }
      body = body || summary;
      trackingJson = JSON.stringify({
        activityType,
        summary,
        dueDate: dueDate || null,
        done: false,
        doneAt: null,
      });
    } else if (rawType === 'attachment') {
      const fileName = String(input.fileName || '').trim().slice(0, 200);
      if (!fileName) {
        throw new Error('Nama lampiran wajib diisi.');
      }
      const safeUrl = input.url ? sanitizeSafeAttachmentUrl(input.url) : null;
      if (input.url && !safeUrl) {
        throw new Error('URL lampiran harus diawali https://, http://, atau /.');
      }
      const mimeType = input.mimeType ? String(input.mimeType).trim().slice(0, 120) : null;
      const size =
        typeof input.size === 'number' && Number.isFinite(input.size) && input.size >= 0
          ? Math.round(input.size)
          : null;
      body = body || fileName;
      trackingJson = JSON.stringify({
        fileName,
        url: safeUrl,
        mimeType,
        size,
      });
    } else if (!body) {
      throw new Error('Isi pesan atau catatan wajib diisi.');
    }

    const created = await writePoMessage(tx, {
      companyId: effectiveCompanyId,
      poId: existing.id,
      userId: ctx?.actorUserId ?? userId,
      type: rawType as 'message' | 'note' | 'activity' | 'attachment',
      body,
      trackingJson,
    });
    if (!created) {
      throw new Error('Gagal menyimpan pesan chatter PO.');
    }

    const [author] = created.userId
      ? await tx
          .select({ displayName: users.displayName, email: users.email })
          .from(users)
          .where(eq(users.id, created.userId))
          .limit(1)
      : [];

    return {
      ...created,
      authorName: author?.displayName ?? null,
      authorEmail: author?.email ?? null,
    };
  });
}

export async function togglePoActivityDone(
  userId: number,
  poId: number,
  messageId: number,
  done: boolean,
  ctx?: ErpMutationContext
) {
  const mcReady = isMultiCompanySchemaReady();
  const companyId = mcReady ? ctx?.companyId ?? null : null;
  if (!Number.isInteger(poId) || poId <= 0 || !Number.isInteger(messageId) || messageId <= 0) {
    throw new Error('Parameter aktivitas tidak valid.');
  }

  const available = await isPoMessagesTableAvailable(db);
  if (!available) {
    throw new Error('Tabel po_messages belum tersedia. Jalankan migrasi 024_po_messages.sql.');
  }

  return await db.transaction(async (tx) => {
    const poScopeWhere = buildPoScopeCondition(userId, poId, companyId);
    const [existingPo] = await tx
      .select({ id: purchaseOrders.id })
      .from(purchaseOrders)
      .where(poScopeWhere)
      .limit(1);
    if (!existingPo) {
      throw new Error('Purchase Order tidak ditemukan.');
    }

    const [msg] = await tx
      .select()
      .from(poMessages)
      .where(and(eq(poMessages.id, messageId), eq(poMessages.poId, existingPo.id)))
      .limit(1);
    if (!msg) {
      throw new Error('Aktivitas chatter tidak ditemukan.');
    }
    if (msg.type !== 'activity') {
      throw new Error('Item ini bukan aktivitas yang dapat ditandai selesai.');
    }

    let meta: Record<string, unknown> = {};
    try {
      const parsed = msg.trackingJson ? JSON.parse(msg.trackingJson) : {};
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        meta = parsed as Record<string, unknown>;
      }
    } catch {
      meta = {};
    }

    const nextTracking = JSON.stringify({
      ...meta,
      done: Boolean(done),
      doneAt: done ? new Date().toISOString() : null,
    });

    const [updated] = await tx
      .update(poMessages)
      .set({ trackingJson: nextTracking })
      .where(eq(poMessages.id, msg.id))
      .returning();

    const [author] = updated.userId
      ? await tx
          .select({ displayName: users.displayName, email: users.email })
          .from(users)
          .where(eq(users.id, updated.userId))
          .limit(1)
      : [];

    return {
      ...updated,
      authorName: author?.displayName ?? null,
      authorEmail: author?.email ?? null,
    };
  });
}

export async function updatePurchaseOrderState(
  userId: number,
  poId: number,
  nextState: string,
  ctx?: ErpMutationContext
) {
  try {
    const validStates = ['rfq', 'sent', 'ordered', 'received', 'locked', 'cancelled'];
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

      if (nextState === 'locked' && existing.state !== 'ordered' && existing.state !== 'received') {
        throw new Error('Hanya Purchase Order yang sudah dikonfirmasi atau diterima yang dapat dikunci.');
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

      if (existing.state !== nextState) {
        await writePoStateTracking(tx, {
          companyId: companyId ?? po.companyId ?? null,
          poId: po.id,
          userId: ctx?.actorUserId ?? userId,
          oldState: existing.state,
          newState: nextState,
        });
      }

      await writeAuditLog(tx, {
        companyId: companyId ?? po.companyId ?? null,
        userId: ctx?.actorUserId ?? userId,
        action:
          nextState === 'locked'
            ? 'lock_po'
            : existing.state === 'locked' && (nextState === 'ordered' || nextState === 'received')
              ? 'unlock_po'
              : nextState === 'ordered'
                ? 'confirm_po'
                : nextState === 'sent'
                  ? 'send_po'
                  : nextState === 'cancelled'
                    ? 'cancel_po'
                    : 'update_po_state',
        entityType: 'purchase_order',
        entityId: po.id,
        summary:
          nextState === 'locked'
            ? `Mengunci PO ${po.poNumber}`
            : existing.state === 'locked'
              ? `Membuka kunci PO ${po.poNumber} menjadi ${nextState}`
              : `Mengubah status PO ${po.poNumber} menjadi ${nextState}`,
        beforeJson: JSON.stringify({ state: existing.state }),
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

export async function updatePurchaseOrderPriority(
  userId: number,
  poId: number,
  priority: boolean,
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    if (!mcReady) {
      throw new Error(
        'Kolom priority belum tersedia di database. Jalankan migrasi 023_purchase_order_priority.sql.'
      );
    }
    const companyId = ctx?.companyId ?? null;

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

      const [existing] = await tx.select().from(purchaseOrders).where(poScopeWhere);
      if (!existing) throw new Error('Purchase Order tidak ditemukan.');

      if (
        existing.poScope === 'intercompany_maklon' &&
        ctx?.companyRole === 'manufacturer_maklon'
      ) {
        throw new Error(
          'PO Jasa Maklon dari Trading hanya dapat dibaca oleh PT SHI; ubah prioritas di company Trading.'
        );
      }

      const [po] = await tx
        .update(purchaseOrders)
        .set({ priority: Boolean(priority) })
        .where(eq(purchaseOrders.id, existing.id))
        .returning();

      await writeAuditLog(tx, {
        companyId: companyId ?? po.companyId ?? null,
        userId: ctx?.actorUserId ?? userId,
        action: 'toggle_po_priority',
        entityType: 'purchase_order',
        entityId: po.id,
        summary: `${priority ? 'Menandai' : 'Menghapus'} prioritas PO ${po.poNumber}`,
        beforeJson: JSON.stringify({ priority: existing.priority }),
        afterJson: JSON.stringify({ poNumber: po.poNumber, priority: po.priority }),
      });

      return po;
    });
  } catch (error) {
    console.error('Database query failed in updatePurchaseOrderPriority:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal memperbarui prioritas Purchase Order.',
      { cause: error }
    );
  }
}

export async function receivePurchaseOrder(
  userId: number,
  poId: number,
  ctx?: ErpMutationContext
) {
  const res = await createGoodsReceipt(
    userId,
    {
      poId,
      createQcForm: true,
      notes: 'Penerimaan PO masuk lokasi Karantina (wajib QC Incoming sebelum tersedia)',
    },
    ctx
  );
  return res.purchaseOrder;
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

      if (!cmr) throw appError('err.receipt.cmrNotFound', undefined, 'Penerimaan bahan titipan klien tidak ditemukan.');
      if (cmr.state === 'received') return cmr;

      const lotNumber = validateBatchLotFormat(input?.lotNumber, {
        required: true,
        label: 'Nomor Lot Bahan Titipan Klien',
      });
      const expiryDate = validateExpiryDate(input?.expiryDate, lotNumber);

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
    if (error instanceof AppError) throw error;
    console.error('Database query failed in receiveClientMaterial:', error);
    throw appError('err.receipt.cmrReceiveFailed', undefined, 'Gagal memproses penerimaan bahan titipan klien.', { cause: error });
  }
}

export async function scheduleManufacturingOrder(
  userId: number,
  moId: number,
  input: {
    scheduledDate?: string;
    planningNotes?: string | null;
    batchLotNumber?: string | null;
    expiryDate?: string | null;
    confirmSchedule?: boolean;
  },
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    if (!mcReady || !ctx?.companyId) {
      throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
    }
    const shiCompanyId = ctx.companyId;
    if (ctx.companyRole === 'trading') {
      throw new Error('Hanya PPIC PT SHI (manufacturer_maklon) yang dapat menjadwalkan MO.');
    }

    return await db.transaction(async (tx) => {
      const [mo] = await tx
        .select()
        .from(manufacturingOrders)
        .where(
          and(
            eq(manufacturingOrders.id, moId),
            eq(manufacturingOrders.userId, userId),
            eq(manufacturingOrders.companyId, shiCompanyId)
          )
        )
        .for('update');

      if (!mo) throw new Error('Manufacturing Order tidak ditemukan.');
      if (mo.stage === 'cancelled' || mo.stage === 'done') {
        throw new Error(`MO ${mo.moNumber} berstatus "${mo.stage}" dan tidak dapat dijadwalkan ulang.`);
      }
      if (mo.stage !== 'draft' && mo.stage !== 'material_check') {
        throw new Error(
          `MO ${mo.moNumber} sudah berjalan (${mo.stage}). Penjadwalan PPIC hanya untuk tahap Draft atau Cek Bahan.`
        );
      }

      const nextStage =
        input.confirmSchedule && mo.stage === 'draft' ? 'material_check' : mo.stage;
      const nextDate = input.scheduledDate?.trim() || mo.scheduledDate;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
        throw new Error('Format tanggal jadwal produksi harus YYYY-MM-DD.');
      }

      const rawLotInput =
        input.batchLotNumber !== undefined ? input.batchLotNumber : mo.batchLotNumber;
      const nextLot = validateBatchLotFormat(rawLotInput, {
        required: nextStage === 'material_check',
        label: 'Nomor Lot',
      });
      if (nextLot) {
        await assertUniqueBatchLot(tx, shiCompanyId, nextLot, mo.productId, mo.id);
      }

      const rawExpiryInput =
        input.expiryDate !== undefined ? input.expiryDate : mo.expiryDate;
      const nextExpiry =
        rawExpiryInput && String(rawExpiryInput).trim()
          ? validateExpiryDate(String(rawExpiryInput).trim(), nextLot || mo.moNumber, nextDate)
          : null;
      if (nextLot && nextExpiry) {
        await assertConsistentLotExpiry(tx, shiCompanyId, mo.productId, nextLot, nextExpiry, mo.id);
      }

      const [updated] = await tx
        .update(manufacturingOrders)
        .set({
          scheduledDate: nextDate,
          ...(input.planningNotes !== undefined
            ? { planningNotes: input.planningNotes?.trim() || null }
            : {}),
          batchLotNumber: nextLot,
          ...(input.expiryDate !== undefined ? { expiryDate: nextExpiry } : {}),
          stage: nextStage,
        })
        .where(eq(manufacturingOrders.id, mo.id))
        .returning();

      if (nextStage === 'material_check') {
        await syncMoWorkordersFromBom(tx, updated, userId, shiCompanyId);
      }
      const computedState = await syncMoState(tx, mo.id);
      const updatedWithState = { ...updated, state: computedState };

      await writeAuditLog(tx, {
        companyId: shiCompanyId,
        userId: ctx.actorUserId ?? userId,
        action: 'schedule_mo',
        entityType: 'manufacturing_order',
        entityId: mo.id,
        summary: `PPIC menjadwalkan MO ${mo.moNumber} pada ${nextDate}${
          nextStage !== mo.stage ? ` (${mo.stage} -> ${nextStage})` : ''
        } [materialStatus=${mo.materialStatus}]`,
        beforeJson: JSON.stringify({
          stage: mo.stage,
          scheduledDate: mo.scheduledDate,
          planningNotes: mo.planningNotes,
          materialStatus: mo.materialStatus,
        }),
        afterJson: JSON.stringify({
          stage: nextStage,
          scheduledDate: nextDate,
          planningNotes: updated.planningNotes,
          materialStatus: updated.materialStatus,
        }),
      });

      return updatedWithState;
    });
  } catch (error) {
    console.error('Database query failed in scheduleManufacturingOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal menjadwalkan Manufacturing Order.',
      { cause: error }
    );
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
      if (mo.stage === 'cancelled') {
        throw new Error('Manufacturing Order sudah dibatalkan.');
      }

      if (mcReady && nextStage === 'done') {
        throw new Error(
          'Tahap Selesai (done) & masuk stok Barang Jadi wajib melalui Input Output Aktual, Validasi Leader Produksi, dan Terima FG oleh Gudang.'
        );
      }

      if (mo.stage === 'draft' && nextStage !== 'material_check' && nextStage !== 'draft') {
        throw new Error(
          'MO berstatus Draft wajib dikonfirmasi jadwalnya oleh PPIC ke tahap Cek Bahan sebelum produksi dimulai.'
        );
      }

      const moves = mcReady
        ? await tx.select().from(moMaterialMoves).where(eq(moMaterialMoves.moId, mo.id))
        : (
            await tx.select(LEGACY_MO_MOVE_COLS).from(moMaterialMoves).where(eq(moMaterialMoves.moId, mo.id))
          ).map(normalizeLegacyMoMove);

      if (mcReady && companyId && mo.stage === 'draft' && nextStage === 'material_check') {
        const validatedLot = validateBatchLotFormat(mo.batchLotNumber, {
          required: true,
          label: 'Nomor Lot',
        });
        await assertUniqueBatchLot(tx, companyId, validatedLot, mo.productId, mo.id);
        await syncMoWorkordersFromBom(tx, mo, userId, companyId);
      }

      if (mo.stage === 'material_check' && nextStage !== 'material_check') {
        await assertMoMaterialsAndPickingReady(tx, mo, moves, mcReady);
      }

      if (mcReady && nextStage === 'qc_passed') {
        const moWos = await tx
          .select()
          .from(moWorkorders)
          .where(eq(moWorkorders.moId, mo.id));
        const activeWos = moWos.filter((w) => w.state !== 'cancel');
        if (activeWos.length > 0) {
          const incomplete = activeWos.filter((w) => w.state !== 'done');
          if (incomplete.length > 0) {
            throw new Error(
              `Semua Work Order pada MO ${mo.moNumber} wajib berstatus Selesai (done) sebelum masuk tahap Lolos QC (${incomplete.map((w) => w.name).join(', ')} belum selesai).`
            );
          }
        } else {
          const validatedOutputs = await tx
            .select()
            .from(productionOutputs)
            .where(and(eq(productionOutputs.moId, mo.id), eq(productionOutputs.status, 'validated')))
            .limit(1);
          if (validatedOutputs.length === 0) {
            throw new Error(
              'Tahap Lolos QC / Validasi Selesai MO harus diproses melalui Validasi Leader Produksi.'
            );
          }
        }
      }

      const updateValues: Partial<typeof manufacturingOrders.$inferInsert> = {
        stage: nextStage,
        ...(qcNotes !== undefined ? { qcNotes } : {}),
      };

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

      const computedState = mcReady ? await syncMoState(tx, mo.id) : computeMoState(nextStage, []);

      await writeAuditLog(tx, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: 'advance_mo_stage',
        entityType: 'manufacturing_order',
        entityId: mo.id,
        summary: `Memajukan tahap MO ${mo.moNumber} ke ${nextStage} (state=${computedState})`,
      });

      return { ...updatedMo, state: computedState };
    });
  } catch (error) {
    console.error('Database query failed in advanceManufacturingStage:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal memperbarui tahap produksi.',
      { cause: error }
    );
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

      if (mcReady) {
        const [existingIntDo] = await tx
          .select({ id: internalWarehouseDos.id, doNumber: internalWarehouseDos.doNumber })
          .from(internalWarehouseDos)
          .where(
            and(
              or(
                eq(internalWarehouseDos.salesOrderId, so.id),
                eq(internalWarehouseDos.tradingSalesOrderId, so.id)
              ),
              sql`${internalWarehouseDos.status} <> 'cancelled'`
            )
          )
          .limit(1);
        if (existingIntDo) {
          throw new Error(
            `Order ${so.orderNumber} sudah menggunakan alur DO 2-Layer (${existingIntDo.doNumber}). Validasi pengiriman melalui antrean Internal DO / Surat Jalan Customer.`
          );
        }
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
        // Kit (phantom) explosion on Delivery: if product has an active kit BoM, deduct child components instead
        const kitCheckBoms = mcReady
          ? await tx.select().from(boms).where(eq(boms.userId, userId))
          : [];
        const kitCheckLines = mcReady
          ? await tx.select().from(bomLines).where(eq(bomLines.userId, userId))
          : [];
        const shipTargets = mcReady
          ? explodeKitComponents(so.productId, shipDelta, kitCheckBoms, kitCheckLines, {
              explodeRootIfKit: true,
            })
          : [{ componentId: so.productId, qty: shipDelta, supplySource: 'factory_stock', alternativeGroup: null, allowancePct: 0, fromKitBomId: null }];

        for (const target of shipTargets) {
          const isKitChild = target.fromKitBomId !== null;
          const locList = isKitChild
            ? ['WH-SHI/RM', 'WH-SHI/Packaging', 'WH-SHI/FG', 'WH/Finished-Goods', 'WH/Stock/Factory']
            : ['WH-SHI/FG', 'WH/Finished-Goods'];
          const fgWhere = mcReady
            ? and(
                eq(stockLots.userId, userId),
                eq(stockLots.productId, target.componentId),
                inArray(stockLots.warehouseLocation, locList),
                eq(stockLots.stockStatus, 'available'),
                eq(stockLots.qcStatus, 'passed')
              )
            : and(
                eq(stockLots.userId, userId),
                eq(stockLots.productId, target.componentId),
                inArray(stockLots.warehouseLocation, locList)
              );
          const fgLots = mcReady
            ? await tx
                .select()
                .from(stockLots)
                .where(fgWhere)
                .orderBy(asc(sql`COALESCE(${stockLots.expiryDate}, '9999-12-31')`), asc(stockLots.id))
            : (await tx.select(LEGACY_STOCK_LOT_COLS).from(stockLots).where(fgWhere)).map(
                normalizeLegacyStockLot
              );

          let remainingToShip = target.qty;
          for (const lot of fgLots) {
            if (remainingToShip <= 0) break;
            const onHand = Number(lot.qtyOnHand);
            if (onHand <= 0) continue;
            const take = Math.min(onHand, remainingToShip);
            await tx
              .update(stockLots)
              .set({ qtyOnHand: (onHand - take).toFixed(2) })
              .where(eq(stockLots.id, lot.id));
            if (mcReady && companyId) {
              await tx.insert(stockMoves).values({
                companyId,
                physicalCompanyId: lot.physicalCompanyId ?? companyId,
                ownerCompanyId: lot.ownerCompanyId ?? so.tradingCompanyId ?? companyId,
                productId: target.componentId,
                lotId: lot.id,
                fromLocation: lot.warehouseLocation || 'WH-SHI/FG',
                toLocation: 'Partner Locations/Customers',
                qty: take.toFixed(3),
                stockStatus: 'available',
                sourceDocType: 'internal_do',
                sourceDocId: so.id,
                sourceDocNumber: so.orderNumber,
                actorUserId: ctx?.actorUserId ?? userId,
                notes: isKitChild
                  ? `Pengiriman Kit DO ${so.orderNumber} (ledakan BoM #${target.fromKitBomId}) lot ${lot.lotNumber}`
                  : `Pengiriman DO ${so.orderNumber} lot ${lot.lotNumber}`,
              });
            }
            remainingToShip -= take;
          }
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

    if (mcReady && companyId && (state === 'posted' || state === 'paid' || state === 'cancelled')) {
      const [existingInv] = await db
        .select({
          id: invoices.id,
          moveType: invoices.moveType,
          state: invoices.state,
          journalEntryId: invoices.journalEntryId,
        })
        .from(invoices)
        .where(invScope)
        .limit(1);
      if (existingInv && (state === 'posted' || state === 'paid')) {
        if (existingInv.moveType === 'out_invoice') {
          const { postStep6Invoice, payStep6Invoice } = await import('./step6.ts');
          if (state === 'posted' && existingInv.state === 'draft') {
            return await postStep6Invoice(userId, invoiceId, ctx);
          }
          if (state === 'paid' && existingInv.state === 'posted') {
            const paidRes = await payStep6Invoice(userId, invoiceId, undefined, ctx);
            return paidRes.invoice;
          }
        } else {
          const { postInvoiceWithJournal, registerInvoicePayment } = await import('./step7.ts');
          if (state === 'posted' && existingInv.state === 'draft') {
            const res = await postInvoiceWithJournal(userId, invoiceId, ctx);
            return res.invoice;
          }
          if (state === 'paid' && existingInv.state === 'posted') {
            const paidRes = await registerInvoicePayment(userId, invoiceId, undefined, ctx);
            return paidRes.invoice;
          }
        }
      }
      if (existingInv && state === 'cancelled' && existingInv.state === 'posted' && existingInv.journalEntryId) {
        const { reverseJournalEntry } = await import('./step7.ts');
        await reverseJournalEntry(userId, existingInv.journalEntryId, { reason: 'Pembatalan dokumen' }, ctx);
      }
    }

    return await db.transaction(async (tx) => {
      const [inv] = mcReady
        ? await tx
            .update(invoices)
            .set({
              state,
              ...(state === 'cancelled' ? { residualAmount: 0 } : {}),
            })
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

      if (mcReady && inv.salesOrderId && inv.moveType === 'out_invoice') {
        const { recomputeSoInvoicedAndSyncStatus } = await import('./step6.ts');
        await recomputeSoInvoicedAndSyncStatus(tx, inv.salesOrderId);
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
    throw new Error(
      error instanceof Error ? error.message : 'Gagal memperbarui status pembayaran invoice.',
      { cause: error }
    );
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

    const amountInt = Math.max(0, Math.round(input.amount));
    const targetState = input.state === 'posted' ? 'posted' : 'draft';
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
            residualAmount: amountInt,
            ...(targetState === 'posted' ? { postedAt: new Date(), validatedByUserId: ctx?.actorUserId ?? userId } : {}),
          }
        : {}),
      invoiceNumber,
      moveType: input.moveType,
      partnerId: input.partnerId,
      salesOrderId: null,
      purchaseOrderId: null,
      description: input.description.trim(),
      amount: amountInt,
      state: targetState,
      dueDate: input.dueDate || addDaysDate(14),
    };
    let created = mcReady
      ? (await db.insert(invoices).values(manualInvValues).returning())[0]
      : normalizeLegacyInvoice(
          (
            await db
              .insert(invoices)
              .values(manualInvValues)
              .returning(LEGACY_INVOICE_COLS)
          )[0]
        );

    if (mcReady && companyId && targetState === 'posted' && input.moveType !== 'entry') {
      const { generateJournalForInvoiceInTx } = await import('./step7.ts');
      const jr = await db.transaction((tx) =>
        generateJournalForInvoiceInTx(tx, userId, created.id, ctx!)
      );
      if (jr?.invoice) {
        created = jr.invoice;
      }
    }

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

export async function createVendorBillFromPurchaseOrder(
  userId: number,
  poId: number,
  input?: {
    amount?: number;
    taxAmount?: number;
    dueDate?: string;
    description?: string;
    state?: 'draft' | 'posted';
  },
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    if (!mcReady || !ctx?.companyId) {
      throw new Error('Skema Multi-Company & konteks perusahaan Trading aktif diperlukan.');
    }
    const activeCompanyId = ctx.companyId;
    if (ctx.companyRole !== 'trading') {
      throw new Error(
        'Vendor Bill pembelian barang hanya dapat diterbitkan atas nama dan di entitas Trading.'
      );
    }

    return await db.transaction(async (tx) => {
      const [po] = await tx
        .select()
        .from(purchaseOrders)
        .where(
          and(
            eq(purchaseOrders.id, poId),
            eq(purchaseOrders.userId, userId),
            or(
              eq(purchaseOrders.companyId, activeCompanyId),
              eq(purchaseOrders.buyerCompanyId, activeCompanyId)
            )
          )
        );
      if (!po) {
        throw new Error('Purchase Order tidak ditemukan pada entitas Trading aktif.');
      }
      if (po.poScope === 'intercompany_maklon') {
        throw new Error(
          'PO Jasa Maklon antar perusahaan ditagih melalui Faktur Jasa Maklon SHI, bukan Vendor Bill vendor eksternal.'
        );
      }
      if (po.state !== 'ordered' && po.state !== 'received' && po.state !== 'locked') {
        throw new Error(
          `PO ${po.poNumber} berstatus "${po.state}". Konfirmasi PO (Ordered) terlebih dahulu sebelum membuat Vendor Bill.`
        );
      }

      const billCompanyId = po.buyerCompanyId ?? po.companyId ?? activeCompanyId;
      if (billCompanyId !== activeCompanyId) {
        throw new Error('Entitas pembeli PO tidak cocok dengan perusahaan Trading aktif.');
      }

      const [existingBill] = await tx
        .select()
        .from(invoices)
        .where(
          and(
            eq(invoices.userId, userId),
            eq(invoices.purchaseOrderId, po.id),
            eq(invoices.moveType, 'in_bill'),
            sql`${invoices.state} <> 'cancelled'`
          )
        )
        .limit(1);
      if (existingBill) {
        throw new Error(
          `Vendor Bill untuk PO ${po.poNumber} sudah tersedia (${existingBill.invoiceNumber}).`
        );
      }

      const shiCo = po.physicalCompanyId
        ? await tx
            .select()
            .from(companies)
            .where(eq(companies.id, po.physicalCompanyId))
            .limit(1)
            .then((r) => r[0])
        : undefined;
      const shipToAddress =
        po.shippingAddress?.trim() ||
        (shiCo ? [shiCo.legalName || shiCo.shortName, shiCo.address].filter(Boolean).join(' — ') : null);

      const invoiceNumber = await getNextCompanySequence(tx, billCompanyId, 'BILL');
      const amount =
        input?.amount !== undefined ? Math.max(0, Math.round(Number(input.amount))) : po.totalCost;
      const taxAmount =
        input?.taxAmount !== undefined ? Math.max(0, Math.round(Number(input.taxAmount))) : 0;
      const targetState = input?.state === 'posted' ? 'posted' : 'draft';

      const [createdBill] = await tx
        .insert(invoices)
        .values({
          userId,
          companyId: billCompanyId,
          buyerCompanyId: billCompanyId,
          physicalCompanyId: po.physicalCompanyId ?? null,
          shippingAddress: shipToAddress,
          invoiceScope: 'trading_vendor_bill',
          invoiceNumber,
          moveType: 'in_bill',
          partnerId: po.supplierId,
          salesOrderId: po.sourceSalesOrderId ?? null,
          purchaseOrderId: po.id,
          tradingPoRef: po.poNumber,
          description:
            input?.description?.trim() ||
            `Vendor Bill PO ${po.poNumber}${
              po.deliveryLocationCode ? ` — Ship-To ${po.deliveryLocationCode}` : ''
            }`,
          amount,
          taxAmount,
          residualAmount: amount,
          state: targetState,
          ...(targetState === 'posted' ? { postedAt: new Date(), validatedByUserId: ctx.actorUserId ?? userId } : {}),
          dueDate: input?.dueDate || addDaysDate(30),
          createdByUserId: ctx.actorUserId ?? userId,
        })
        .returning();

      let finalBill = createdBill;
      if (targetState === 'posted') {
        const { generateJournalForInvoiceInTx } = await import('./step7.ts');
        const journalRes = await generateJournalForInvoiceInTx(tx, userId, createdBill.id, ctx);
        if (journalRes?.invoice) {
          finalBill = journalRes.invoice;
        }
      }

      const isCrossCo = Boolean(ctx.isCrossCompanyFinanceSession);
      await writeAuditLog(tx, {
        companyId: billCompanyId,
        userId: ctx.actorUserId ?? userId,
        action: isCrossCo
          ? 'cross_company_finance_create_bill'
          : 'create_vendor_bill_from_po',
        entityType: 'invoice',
        entityId: finalBill.id,
        summary: `${isCrossCo ? '[Cross-Company Finance] ' : ''}Menerbitkan Vendor Bill ${finalBill.invoiceNumber} atas nama Trading dari PO ${po.poNumber} (Ship-To Gudang SHI)`,
        afterJson: JSON.stringify({
          invoiceNumber: finalBill.invoiceNumber,
          purchaseOrderId: po.id,
          poNumber: po.poNumber,
          buyerCompanyId: billCompanyId,
          physicalCompanyId: po.physicalCompanyId ?? null,
          shippingAddress: shipToAddress,
          amount,
          journalEntryId: finalBill.journalEntryId ?? null,
          state: targetState,
        }),
      });

      return finalBill;
    });
  } catch (error) {
    console.error('Database query failed in createVendorBillFromPurchaseOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal membuat Vendor Bill dari Purchase Order.',
      { cause: error }
    );
  }
}

export async function createVendorBillsBulkFromPurchaseOrders(
  userId: number,
  poIds: number[],
  input?: { state?: 'draft' | 'posted' },
  ctx?: ErpMutationContext
) {
  const uniqueIds = Array.from(
    new Set(poIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
  ).slice(0, 200);
  if (uniqueIds.length === 0) {
    throw new Error('Pilih minimal satu Purchase Order.');
  }

  const mcReady = isMultiCompanySchemaReady();
  if (!mcReady || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan Trading aktif diperlukan.');
  }
  if (ctx.companyRole !== 'trading') {
    throw new Error(
      'Vendor Bill pembelian barang hanya dapat diterbitkan atas nama dan di entitas Trading.'
    );
  }

  const poRows = await db
    .select({ id: purchaseOrders.id, poNumber: purchaseOrders.poNumber })
    .from(purchaseOrders)
    .where(and(inArray(purchaseOrders.id, uniqueIds), eq(purchaseOrders.userId, userId)));
  const poNumberMap = new Map(poRows.map((p) => [p.id, p.poNumber]));

  const results: Array<{
    poId: number;
    poNumber: string;
    ok: boolean;
    invoiceId?: number;
    invoiceNumber?: string;
    message: string;
  }> = [];

  for (const poId of uniqueIds) {
    const fallbackNum = poNumberMap.get(poId) || `PO #${poId}`;
    try {
      const bill = await createVendorBillFromPurchaseOrder(
        userId,
        poId,
        { state: input?.state === 'posted' ? 'posted' : 'draft' },
        ctx
      );
      results.push({
        poId,
        poNumber: fallbackNum,
        ok: true,
        invoiceId: bill.id,
        invoiceNumber: bill.invoiceNumber,
        message: `Vendor Bill ${bill.invoiceNumber} berhasil dibuat.`,
      });
    } catch (error) {
      results.push({
        poId,
        poNumber: fallbackNum,
        ok: false,
        message: error instanceof Error ? error.message : 'Gagal membuat Vendor Bill.',
      });
    }
  }

  const createdCount = results.filter((r) => r.ok).length;
  return {
    createdCount,
    failedCount: results.length - createdCount,
    results,
  };
}

export async function deletePurchaseOrdersBulk(
  userId: number,
  poIds: number[],
  ctx?: ErpMutationContext
) {
  const uniqueIds = Array.from(
    new Set(poIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
  ).slice(0, 200);
  if (uniqueIds.length === 0) {
    throw new Error('Pilih minimal satu Purchase Order untuk dihapus.');
  }

  const mcReady = isMultiCompanySchemaReady();
  const companyId = mcReady ? ctx?.companyId ?? null : null;
  if (mcReady && !companyId) {
    throw new Error('Konteks perusahaan aktif diperlukan untuk menghapus Purchase Order.');
  }

  const results: Array<{
    poId: number;
    poNumber: string;
    ok: boolean;
    message: string;
  }> = [];
  const deletedIds: number[] = [];

  for (const poId of uniqueIds) {
    try {
      const outcome = await db.transaction(async (tx) => {
        const poScopeWhere = buildPoScopeCondition(userId, poId, companyId);
        const [existing] = mcReady
          ? await tx.select().from(purchaseOrders).where(poScopeWhere).limit(1)
          : (await tx.select(LEGACY_PO_COLS).from(purchaseOrders).where(poScopeWhere).limit(1)).map(
              normalizeLegacyPo
            );
        if (!existing) {
          return {
            poNumber: `PO #${poId}`,
            ok: false,
            message: 'PO tidak ditemukan atau di luar akses perusahaan aktif.',
          };
        }

        if (
          existing.poScope === 'intercompany_maklon' &&
          ctx?.companyRole === 'manufacturer_maklon'
        ) {
          return {
            poNumber: existing.poNumber,
            ok: false,
            message: 'PO Jasa Maklon dari Trading hanya dapat dihapus di perusahaan Trading.',
          };
        }

        if (existing.state !== 'rfq' && existing.state !== 'cancelled') {
          return {
            poNumber: existing.poNumber,
            ok: false,
            message: `Tidak dapat dihapus karena berstatus "${existing.state}". Hanya PO berstatus RFQ atau Cancelled yang boleh dihapus.`,
          };
        }

        const [deleted] = await tx
          .delete(purchaseOrders)
          .where(eq(purchaseOrders.id, existing.id))
          .returning({ id: purchaseOrders.id, poNumber: purchaseOrders.poNumber });

        if (!deleted) {
          return {
            poNumber: existing.poNumber,
            ok: false,
            message: 'PO gagal dihapus.',
          };
        }

        await writeAuditLog(tx, {
          companyId: companyId ?? existing.companyId ?? null,
          userId: ctx?.actorUserId ?? userId,
          action: 'delete_po',
          entityType: 'purchase_order',
          entityId: existing.id,
          summary: `Menghapus PO ${existing.poNumber} (state: ${existing.state})`,
          beforeJson: JSON.stringify({
            poNumber: existing.poNumber,
            state: existing.state,
            totalCost: existing.totalCost,
            poScope: existing.poScope,
          }),
        });

        return {
          poNumber: existing.poNumber,
          ok: true,
          message: `PO ${existing.poNumber} berhasil dihapus.`,
        };
      });

      if (outcome.ok) deletedIds.push(poId);
      results.push({ poId, ...outcome });
    } catch (error) {
      results.push({
        poId,
        poNumber: `PO #${poId}`,
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : 'PO tidak dapat dihapus karena masih terhubung ke dokumen lain.',
      });
    }
  }

  return {
    deletedIds,
    deletedCount: deletedIds.length,
    failedCount: results.length - deletedIds.length,
    results,
  };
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
    sourcePrIds?: number[];
    poScope?: 'trading_procurement' | 'intercompany_maklon' | 'shi_operational' | string;
    intercompanyTargetCompanyId?: number | null;
    buyerCompanyId?: number | null;
    deliveryWarehouseId?: number | null;
    deliveryLocationCode?: string | null;
    shippingAddress?: string | null;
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
      const tradingCompanies = workspaceCos.filter((c) => c.companyRole === 'trading');
      const firstTradingCo = tradingCompanies[0];

      const normalizedPrIds = Array.isArray(input.sourcePrIds)
        ? Array.from(
            new Set(
              input.sourcePrIds
                .map((id) => Number(id))
                .filter((id) => Number.isInteger(id) && id > 0)
            )
          )
        : [];

      let linkedPrs: Array<typeof purchaseRequests.$inferSelect> = [];
      let prDerivedBuyerCompanyId: number | null = null;
      if (mcReady && normalizedPrIds.length > 0) {
        linkedPrs = await tx
          .select()
          .from(purchaseRequests)
          .where(
            and(
              eq(purchaseRequests.userId, userId),
              inArray(purchaseRequests.id, normalizedPrIds)
            )
          );
        if (linkedPrs.length !== normalizedPrIds.length) {
          throw new Error('Sebagian Purchase Request tidak ditemukan.');
        }
        const prBuyerIds = new Set<number>();
        for (const pr of linkedPrs) {
          if (pr.approvalStatus === 'converted_to_po' || pr.convertedPoId) {
            throw new Error(`PR ${pr.prNumber} sudah dikonversi ke PO sebelumnya.`);
          }
          if (pr.approvalStatus !== 'approved') {
            throw new Error(
              `PR ${pr.prNumber} berstatus "${pr.approvalStatus}". Setujui PR terlebih dahulu sebelum dibuatkan PO.`
            );
          }
          const candidateBuyer = pr.buyerCompanyId ?? pr.tradingOwnerId;
          if (candidateBuyer && tradingCompanies.some((tc) => tc.id === candidateBuyer)) {
            prBuyerIds.add(candidateBuyer);
          }
        }
        if (prBuyerIds.size > 1) {
          throw new Error(
            'PR yang dipilih memiliki entitas pembeli Trading yang berbeda dan tidak dapat digabung ke satu PO.'
          );
        }
        if (prBuyerIds.size === 1) {
          prDerivedBuyerCompanyId = Array.from(prBuyerIds)[0];
        }
      }

      const requestedScope =
        normalizedPrIds.length > 0
          ? 'trading_procurement'
          : input.poScope ||
            (ctx?.companyRole === 'trading' ? 'trading_procurement' : 'shi_operational');

      if (requestedScope === 'intercompany_maklon' && ctx?.companyRole === 'manufacturer_maklon') {
        throw new Error('PO Jasa Maklon antar perusahaan hanya dapat dibuat oleh Trading Company.');
      }

      let buyerCompanyId: number | null = companyId;
      if (mcReady) {
        if (requestedScope === 'intercompany_maklon') {
          buyerCompanyId = ctx?.companyRole === 'trading' ? companyId : firstTradingCo?.id ?? companyId;
        } else if (requestedScope === 'trading_procurement') {
          if (ctx?.companyRole === 'trading') {
            buyerCompanyId = companyId;
          } else {
            const explicitTrading = input.buyerCompanyId
              ? tradingCompanies.find((tc) => tc.id === Number(input.buyerCompanyId))
              : undefined;
            buyerCompanyId =
              explicitTrading?.id ?? prDerivedBuyerCompanyId ?? firstTradingCo?.id ?? companyId;
          }
        } else {
          // shi_operational
          buyerCompanyId = shiCompany?.id ?? companyId;
        }
      }

      const intercompanyTargetCompanyId =
        requestedScope === 'intercompany_maklon'
          ? input.intercompanyTargetCompanyId ?? shiCompany?.id ?? null
          : null;

      if (requestedScope === 'intercompany_maklon' && !intercompanyTargetCompanyId) {
        throw new Error('Perusahaan manufaktur (PT SHI) tujuan maklon tidak ditemukan.');
      }

      const physicalCompanyId =
        requestedScope === 'intercompany_maklon' ? null : shiCompany?.id ?? companyId;

      let deliveryWarehouseId: number | null = null;
      let deliveryLocationCode: string | null = null;
      let shippingAddress: string | null = null;

      if (mcReady && requestedScope !== 'intercompany_maklon') {
        const targetWhCoId = physicalCompanyId ?? shiCompany?.id ?? companyId;
        const [shiWarehouse] = targetWhCoId
          ? await tx
              .select()
              .from(warehouses)
              .where(and(eq(warehouses.companyId, targetWhCoId), eq(warehouses.isActive, true)))
              .orderBy(asc(warehouses.id))
              .limit(1)
          : [];
        deliveryWarehouseId = input.deliveryWarehouseId ?? shiWarehouse?.id ?? null;
        deliveryLocationCode = input.deliveryLocationCode?.trim() || 'WH-SHI/RM';
        const shiLegalAddr = shiCompany
          ? [shiCompany.legalName || shiCompany.shortName, shiCompany.address || shiWarehouse?.address]
              .filter(Boolean)
              .join(' — ')
          : shiWarehouse?.address || null;
        shippingAddress = input.shippingAddress?.trim() || shiLegalAddr || null;
      }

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
      const candidateMoId =
        input.sourceMoId ?? (linkedPrs.length === 1 ? linkedPrs[0]?.sourceMoId ?? null : null);
      if (candidateMoId) {
        const [mo] = await tx
          .select({ id: manufacturingOrders.id })
          .from(manufacturingOrders)
          .where(
            and(
              eq(manufacturingOrders.id, candidateMoId),
              eq(manufacturingOrders.userId, userId)
            )
          );
        if (mo) validMoId = mo.id;
      }

      let validSourceSoId: number | null = null;
      const candidateSoId =
        input.sourceSalesOrderId ??
        (linkedPrs.length === 1 ? linkedPrs[0]?.salesOrderId ?? null : null);
      if (candidateSoId) {
        const [soRef] = await tx
          .select({ id: salesOrders.id })
          .from(salesOrders)
          .where(
            and(
              eq(salesOrders.id, candidateSoId),
              eq(salesOrders.userId, userId)
            )
          );
        if (soRef) validSourceSoId = soRef.id;
      }

      let effectiveInput = input;
      if ((!input.lines || input.lines.length === 0) && linkedPrs.length > 0 && !input.productId) {
        const compIds = Array.from(new Set(linkedPrs.map((pr) => pr.componentId)));
        const compRows =
          compIds.length > 0
            ? await tx
                .select({ id: products.id, unitCost: products.unitCost })
                .from(products)
                .where(inArray(products.id, compIds))
            : [];
        const compCostMap = new Map(compRows.map((c) => [c.id, Number(c.unitCost || 0)]));
        effectiveInput = {
          ...input,
          lines: linkedPrs.map((pr) => ({
            productId: pr.componentId,
            description: pr.componentName,
            uom: pr.uom,
            qtyOrdered: Math.max(0.01, Number(pr.shortageQty || 1)),
            unitCost: Math.max(0, compCostMap.get(pr.componentId) ?? 0),
            notes: `Dari ${pr.prNumber}`,
          })),
        };
      }

      const resolved = await resolveNormalizedPoLines(tx, userId, effectiveInput);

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
              sourcePrIdsJson: normalizedPrIds.length > 0 ? JSON.stringify(normalizedPrIds) : null,
              sourceSalesOrderId: validSourceSoId,
              deliveryWarehouseId,
              deliveryLocationCode,
              shippingAddress,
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
            taxRate: Number(l.taxRate ?? 0).toFixed(2),
            subtotal: l.subtotal,
            notes: l.notes,
          }))
        );
      }

      if (mcReady && normalizedPrIds.length > 0) {
        await tx
          .update(purchaseRequests)
          .set({
            approvalStatus: 'converted_to_po',
            convertedPoId: created.id,
            ...(normalizedPrIds.length > 1
              ? { consolidatedBatchId: `BATCH-${created.poNumber}` }
              : {}),
          })
          .where(inArray(purchaseRequests.id, normalizedPrIds));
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
        action:
          requestedScope === 'intercompany_maklon'
            ? 'create_maklon_po'
            : normalizedPrIds.length > 0
              ? 'convert_pr_to_po'
              : 'create_po',
        entityType: 'purchase_order',
        entityId: created.id,
        summary: `Membuat PO ${created.poNumber} (${requestedScope}, buyer=#${buyerCompanyId}, shipTo=${deliveryLocationCode || '-'}, ${resolved.totalQty} unit)`,
        afterJson: JSON.stringify({
          poNumber: created.poNumber,
          poScope: requestedScope,
          buyerCompanyId,
          physicalCompanyId,
          deliveryLocationCode,
          sourcePrIds: normalizedPrIds,
        }),
      });

      await writePoCreatedTracking(tx, {
        companyId: companyId ?? buyerCompanyId,
        poId: created.id,
        userId: ctx?.actorUserId ?? userId,
        state: created.state,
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

export async function convertPurchaseRequestsToPo(
  userId: number,
  input: {
    prIds: number[];
    supplierId: number;
    buyerCompanyId?: number | null;
    expectedDate?: string;
    deliveryLocationCode?: string | null;
    shippingAddress?: string | null;
    notes?: string | null;
    state?: 'rfq' | 'sent' | 'ordered';
    lineOverrides?: Array<{ prId: number; unitCost?: number; qtyOrdered?: number }>;
  },
  ctx?: ErpMutationContext
) {
  const mcReady = isMultiCompanySchemaReady();
  if (!mcReady || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const prIds = Array.isArray(input.prIds)
    ? Array.from(
        new Set(input.prIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
      )
    : [];
  if (prIds.length === 0) {
    throw new Error('Pilih minimal 1 Purchase Request yang sudah disetujui untuk dijadikan PO.');
  }
  if (!input.supplierId || !Number.isInteger(Number(input.supplierId))) {
    throw new Error('Vendor / Supplier wajib dipilih.');
  }

  const prs = await db
    .select()
    .from(purchaseRequests)
    .where(and(eq(purchaseRequests.userId, userId), inArray(purchaseRequests.id, prIds)))
    .orderBy(asc(purchaseRequests.id));
  if (prs.length !== prIds.length) {
    throw new Error('Sebagian Purchase Request tidak ditemukan.');
  }

  const compIds = Array.from(new Set(prs.map((p) => p.componentId)));
  const prodRows = await db
    .select({ id: products.id, unitCost: products.unitCost })
    .from(products)
    .where(and(eq(products.userId, userId), inArray(products.id, compIds)));
  const costMap = new Map(prodRows.map((p) => [p.id, Number(p.unitCost || 0)]));
  const overrideMap = new Map((input.lineOverrides || []).map((o) => [Number(o.prId), o]));

  const lines: PurchaseOrderLineInput[] = prs.map((pr) => {
    const ov = overrideMap.get(pr.id);
    return {
      productId: pr.componentId,
      description: pr.componentName,
      uom: pr.uom,
      qtyOrdered:
        ov?.qtyOrdered !== undefined && Number(ov.qtyOrdered) > 0
          ? Number(ov.qtyOrdered)
          : Math.max(0.01, Number(pr.shortageQty || 1)),
      unitCost:
        ov?.unitCost !== undefined && Number(ov.unitCost) >= 0
          ? Math.round(Number(ov.unitCost))
          : costMap.get(pr.componentId) ?? 0,
      notes: `Dari ${pr.prNumber}`,
    };
  });

  const uniqueMoIds = Array.from(
    new Set(prs.map((p) => p.sourceMoId).filter((id): id is number => Boolean(id)))
  );
  const uniqueSoIds = Array.from(
    new Set(prs.map((p) => p.salesOrderId).filter((id): id is number => Boolean(id)))
  );
  const earliestReqDate =
    prs
      .map((p) => p.requiredDate)
      .filter(Boolean)
      .sort()[0] || undefined;

  return createPurchaseOrder(
    userId,
    {
      supplierId: Number(input.supplierId),
      poScope: 'trading_procurement',
      buyerCompanyId: input.buyerCompanyId ?? prs[0]?.buyerCompanyId ?? prs[0]?.tradingOwnerId ?? null,
      sourcePrIds: prIds,
      sourceMoId: uniqueMoIds.length === 1 ? uniqueMoIds[0] : null,
      sourceSalesOrderId: uniqueSoIds.length === 1 ? uniqueSoIds[0] : null,
      expectedDate: input.expectedDate || earliestReqDate || addDaysDate(5),
      deliveryLocationCode: input.deliveryLocationCode || 'WH-SHI/RM',
      shippingAddress: input.shippingAddress || null,
      notes:
        input.notes?.trim() ||
        `PO pengadaan kekurangan bahan dari ${prs.map((p) => p.prNumber).join(', ')}`,
      state: input.state || 'rfq',
      lines,
    },
    ctx
  );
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
    buyerCompanyId?: number | null;
    deliveryLocationCode?: string | null;
    shippingAddress?: string | null;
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

      let nextBuyerCompanyId = existing.buyerCompanyId;
      if (
        mcReady &&
        input.buyerCompanyId &&
        existing.poScope === 'trading_procurement' &&
        (existing.state === 'rfq' || existing.state === 'sent')
      ) {
        const [validTradingBuyer] = await tx
          .select({ id: companies.id })
          .from(companies)
          .where(
            and(
              eq(companies.id, Number(input.buyerCompanyId)),
              eq(companies.workspaceOwnerId, userId),
              eq(companies.companyRole, 'trading'),
              eq(companies.isActive, true)
            )
          )
          .limit(1);
        if (validTradingBuyer) {
          nextBuyerCompanyId = validTradingBuyer.id;
        }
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
              ...(nextBuyerCompanyId
                ? {
                    companyId: nextBuyerCompanyId,
                    buyerCompanyId: nextBuyerCompanyId,
                    ownerCompanyId: nextBuyerCompanyId,
                  }
                : {}),
              ...(input.sourceSalesOrderId !== undefined
                ? { sourceSalesOrderId: input.sourceSalesOrderId }
                : {}),
              ...(input.deliveryLocationCode !== undefined
                ? { deliveryLocationCode: input.deliveryLocationCode?.trim() || 'WH-SHI/RM' }
                : {}),
              ...(input.shippingAddress !== undefined
                ? { shippingAddress: input.shippingAddress?.trim() || null }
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
              taxRate: Number(l.taxRate ?? 0).toFixed(2),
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
          taxRate: Number(l.taxRate ?? 0).toFixed(2),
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

      await writePoCreatedTracking(tx, {
        companyId: tradingCompanyId,
        poId: createdPo.id,
        userId: ctx.actorUserId ?? userId,
        state: createdPo.state,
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
            taxRate: Number(l.taxRate ?? 0).toFixed(2),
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
    if (!existing) throw appError('err.stock.lotNotFound', undefined, 'Lot stok tidak ditemukan.');

    const patch: Partial<typeof stockLots.$inferInsert> = {};
    if (input.qtyOnHand !== undefined) {
      const nextQty = Math.max(0, Number(input.qtyOnHand) || 0);
      patch.qtyOnHand = nextQty.toFixed(2);
    }
    if (input.qcStatus !== undefined) {
      const validQc = ['pending', 'passed', 'rejected'];
      if (!validQc.includes(input.qcStatus)) {
        throw appError('err.stock.invalidQcStatus', undefined, 'Status QC lot tidak valid.');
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
    if (error instanceof AppError) throw error;
    console.error('Database query failed in updateStockLotAdjustment:', error);
    throw appError(
      'err.stock.adjustFailed',
      undefined,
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

      if (mcReady && companyId) {
        const [hasStep6Do] = await tx
          .select({ id: internalWarehouseDos.id })
          .from(internalWarehouseDos)
          .where(
            and(
              or(
                eq(internalWarehouseDos.salesOrderId, so.id),
                eq(internalWarehouseDos.tradingSalesOrderId, so.id)
              ),
              eq(internalWarehouseDos.status, 'done'),
              eq(internalWarehouseDos.stockDeducted, true)
            )
          )
          .limit(1);

        if (hasStep6Do) {
          const { createShiServiceInvoiceDraft, createTradingSalesInvoiceDraft } = await import(
            './step6.ts'
          );
          if (so.soScope === 'trading_customer_so') {
            const res = await createTradingSalesInvoiceDraft(
              userId,
              { salesOrderId: so.id },
              ctx
            );
            return { invoice: res.invoice, alreadyBilled: false };
          }
          const res = await createShiServiceInvoiceDraft(
            userId,
            { salesOrderId: so.id },
            ctx
          );
          return { invoice: res.invoice, alreadyBilled: false };
        }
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

// ============================================================================
// STEP 4: PURCHASE REQUESTS, COMPONENT PICKING, OUTPUTS, FG TRANSFERS & RETURNS
// ============================================================================

export async function approvePurchaseRequest(
  userId: number,
  prId: number,
  notes?: string,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [pr] = await tx
      .select()
      .from(purchaseRequests)
      .where(and(eq(purchaseRequests.id, prId), eq(purchaseRequests.companyId, shiCompanyId)));
    if (!pr) throw new Error('Purchase Request tidak ditemukan.');
    if (pr.approvalStatus !== 'pending_approval' && pr.approvalStatus !== 'draft') {
      throw new Error(`PR ${pr.prNumber} berstatus "${pr.approvalStatus}" dan tidak dapat disetujui lagi.`);
    }

    const [updated] = await tx
      .update(purchaseRequests)
      .set({
        approvalStatus: 'approved',
        approvedByUserId: ctx.actorUserId ?? userId,
        approvedAt: new Date(),
        ...(notes ? { notes: notes.trim() } : {}),
      })
      .where(eq(purchaseRequests.id, pr.id))
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'approve_purchase_request',
      entityType: 'purchase_request',
      entityId: pr.id,
      summary: `Menyetujui PR ${pr.prNumber} (${pr.componentName} kekurangan ${pr.shortageQty} ${pr.uom})`,
      afterJson: JSON.stringify({
        prNumber: pr.prNumber,
        shortageQty: pr.shortageQty,
        tradingOwnerId: pr.tradingOwnerId,
        approvalStatus: 'approved',
      }),
    });

    return updated;
  });
}

export async function rejectPurchaseRequest(
  userId: number,
  prId: number,
  notes?: string,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [pr] = await tx
      .select()
      .from(purchaseRequests)
      .where(and(eq(purchaseRequests.id, prId), eq(purchaseRequests.companyId, shiCompanyId)));
    if (!pr) throw new Error('Purchase Request tidak ditemukan.');
    if (pr.approvalStatus !== 'pending_approval' && pr.approvalStatus !== 'draft') {
      throw new Error(`PR ${pr.prNumber} berstatus "${pr.approvalStatus}" dan tidak dapat ditolak.`);
    }

    const [updated] = await tx
      .update(purchaseRequests)
      .set({
        approvalStatus: 'rejected',
        approvedByUserId: ctx.actorUserId ?? userId,
        approvedAt: new Date(),
        ...(notes ? { notes: notes.trim() } : {}),
      })
      .where(eq(purchaseRequests.id, pr.id))
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'reject_purchase_request',
      entityType: 'purchase_request',
      entityId: pr.id,
      summary: `Menolak PR ${pr.prNumber}`,
    });

    return updated;
  });
}

export async function recalculateMoMaterials(
  userId: number,
  moId: number,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(and(eq(manufacturingOrders.id, moId), eq(manufacturingOrders.companyId, shiCompanyId)));
    if (!mo) throw new Error('Manufacturing Order tidak ditemukan.');

    const moves = await tx.select().from(moMaterialMoves).where(eq(moMaterialMoves.moId, mo.id));
    for (const move of moves) {
      if (move.status === 'shortage_pr' || move.status === 'shortage_po' || move.status === 'shortage_client') {
        await recalculateWaitingMosForProduct(tx, userId, move.componentId);
      }
    }

    const [refreshed] = await tx
      .select()
      .from(manufacturingOrders)
      .where(eq(manufacturingOrders.id, mo.id));

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'recalculate_mo_materials',
      entityType: 'manufacturing_order',
      entityId: mo.id,
      summary: `Mengecek ulang ketersediaan stok untuk ${mo.moNumber} (materialStatus=${refreshed?.materialStatus})`,
    });

    return refreshed;
  });
}

export async function createComponentPickingForMo(
  userId: number,
  moId: number,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.multiCompanyRequired', undefined, 'Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(and(eq(manufacturingOrders.id, moId), eq(manufacturingOrders.companyId, shiCompanyId)));
    if (!mo) throw appError('err.mo.notFound', undefined, 'Manufacturing Order tidak ditemukan.');
    if (mo.stage === 'cancelled' || mo.stage === 'done') {
      throw appError(
        'err.picking.moBlockedState',
        { moNumber: mo.moNumber, stage: mo.stage },
        `MO ${mo.moNumber} berstatus ${mo.stage} dan tidak dapat membuat picking.`
      );
    }

    const moves = await tx.select().from(moMaterialMoves).where(eq(moMaterialMoves.moId, mo.id));
    const existingPickings = await tx
      .select()
      .from(componentPickingRequests)
      .where(
        and(
          eq(componentPickingRequests.moId, mo.id),
          sql`${componentPickingRequests.status} <> 'cancelled'`
        )
      );
    const existingPickIds = existingPickings.map((p) => p.id);
    const existingPickLines =
      existingPickIds.length > 0
        ? await tx
            .select()
            .from(componentPickingLines)
            .where(inArray(componentPickingLines.pickingRequestId, existingPickIds))
        : [];

    const allocatedByComp = new Map<number, number>();
    for (const pl of existingPickLines) {
      allocatedByComp.set(
        pl.componentId,
        (allocatedByComp.get(pl.componentId) || 0) + Number(pl.qtyRequested || 0)
      );
    }

    const allocationsToCreate: Array<{
      componentId: number;
      lotId: number;
      lotNumber: string;
      expiryDate: string | null;
      fromLocation: string;
      qty: number;
    }> = [];

    for (const move of moves) {
      const targetQty = Number(move.qtyReserved || 0);
      const alreadyOnPicking = allocatedByComp.get(move.componentId) || 0;
      const missingOnPicking = Number(Math.max(0, targetQty - alreadyOnPicking).toFixed(3));
      if (missingOnPicking <= 0.001) continue;

      if (move.lotId) {
        const [lot] = await tx.select().from(stockLots).where(eq(stockLots.id, move.lotId));
        if (lot) {
          allocationsToCreate.push({
            componentId: move.componentId,
            lotId: lot.id,
            lotNumber: lot.lotNumber,
            expiryDate: lot.expiryDate ?? null,
            fromLocation: lot.warehouseLocation,
            qty: missingOnPicking,
          });
        }
      }
    }

    if (allocationsToCreate.length === 0) {
      throw appError('err.picking.allAlreadyCreated', undefined, 'Semua komponen yang tereservasi sudah memiliki dokumen Picking Request.');
    }

    const created = await upsertConsolidatedWaitingPickingForMo(
      tx,
      {
        id: mo.id,
        companyId: shiCompanyId,
        salesOrderId: mo.salesOrderId,
        ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
        moNumber: mo.moNumber,
      },
      allocationsToCreate,
      `Picking komponen terpadu ${mo.moNumber}`
    );
    if (!created) {
      throw appError('err.picking.createFailed', undefined, 'Gagal membuat dokumen Picking Request komponen.');
    }

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'create_component_picking',
      entityType: 'component_picking_request',
      entityId: created.id,
      summary: `Menyusun Picking Request terpadu ${created.pickNumber} untuk ${mo.moNumber} (${allocationsToCreate.length} baris komponen)`,
    });

    return created;
  });
}

export async function pickComponentRequest(
  userId: number,
  pickingId: number,
  input?: {
    lines?: Array<{
      lineId: number;
      qtyPicked?: number;
      lotId?: number;
      substituteComponentId?: number;
    }>;
    notes?: string;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.multiCompanyRequired', undefined, 'Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [picking] = await tx
      .select()
      .from(componentPickingRequests)
      .where(
        and(
          eq(componentPickingRequests.id, pickingId),
          eq(componentPickingRequests.companyId, shiCompanyId)
        )
      )
      .for('update');
    if (!picking) throw appError('err.picking.notFound', undefined, 'Dokumen Component Picking tidak ditemukan.');
    if (picking.status !== 'waiting_warehouse' && picking.status !== 'partially_picked') {
      throw appError(
        'err.picking.cannotPickState',
        { pickNumber: picking.pickNumber, status: picking.status },
        `Picking ${picking.pickNumber} berstatus "${picking.status}" dan tidak dapat dipick lagi.`
      );
    }

    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(eq(manufacturingOrders.id, picking.moId));
    if (!mo) throw appError('err.picking.relatedMoNotFound', undefined, 'Manufacturing Order terkait tidak ditemukan.');

    const lines = await tx
      .select()
      .from(componentPickingLines)
      .where(eq(componentPickingLines.pickingRequestId, picking.id))
      .orderBy(asc(componentPickingLines.id));
    if (lines.length === 0) throw appError('err.picking.noLines', undefined, 'Picking Request tidak memiliki baris komponen.');

    // Load BoM lines to validate alternative_group substitutions
    const moBomLines = await tx
      .select()
      .from(bomLines)
      .where(eq(bomLines.bomId, mo.bomId));
    const altGroupByComponent = new Map<number, string>();
    const componentsByAltGroup = new Map<string, Set<number>>();
    for (const bl of moBomLines) {
      const grp = bl.alternativeGroup?.trim();
      if (!grp) continue;
      altGroupByComponent.set(bl.componentId, grp);
      const set = componentsByAltGroup.get(grp) || new Set<number>();
      set.add(bl.componentId);
      componentsByAltGroup.set(grp, set);
    }

    const inputMap = new Map<
      number,
      { qtyPicked?: number; lotId?: number; substituteComponentId?: number }
    >();
    if (Array.isArray(input?.lines)) {
      for (const l of input.lines) {
        inputMap.set(Number(l.lineId), l);
      }
    }

    let allLinesFulfilled = true;
    for (const line of lines) {
      const override = inputMap.get(line.id);
      const remainingToPick = Math.max(0, Number(line.qtyRequested) - Number(line.qtyPickedActual));
      const qtyToPick =
        override?.qtyPicked !== undefined
          ? Math.max(0, Math.min(remainingToPick, Number(override.qtyPicked)))
          : remainingToPick;

      if (qtyToPick <= 0.0001) {
        if (Number(line.qtyPickedActual) + 0.001 < Number(line.qtyRequested)) {
          allLinesFulfilled = false;
        }
        continue;
      }

      const subCompId =
        override?.substituteComponentId && Number(override.substituteComponentId) !== line.componentId
          ? Number(override.substituteComponentId)
          : null;
      if (subCompId) {
        const origGrp = altGroupByComponent.get(line.componentId);
        const allowedSet = origGrp ? componentsByAltGroup.get(origGrp) : null;
        if (!origGrp || !allowedSet || !allowedSet.has(subCompId)) {
          throw appError(
            'err.picking.invalidSubstituteGroup',
            { subCompId, compId: line.componentId },
            `Komponen pengganti #${subCompId} tidak berada pada alternative_group yang sama dengan komponen #${line.componentId}.`
          );
        }
      }
      const effectiveComponentId = subCompId ?? line.componentId;

      const targetLotId = override?.lotId || line.lotId;
      if (!targetLotId) {
        throw appError(
          'err.picking.sourceLotRequired',
          { compId: effectiveComponentId },
          `Lot sumber untuk komponen #${effectiveComponentId} wajib dipilih.`
        );
      }

      const [lot] = await tx
        .select()
        .from(stockLots)
        .where(eq(stockLots.id, targetLotId))
        .for('update');
      if (!lot) {
        throw appError(
          'err.picking.sourceLotNotFound',
          { lotId: targetLotId },
          `Lot #${targetLotId} tidak ditemukan.`
        );
      }
      if (lot.productId !== effectiveComponentId) {
        throw appError(
          'err.picking.sourceLotComponentMismatch',
          { lot: lot.lotNumber, compId: effectiveComponentId },
          `Lot ${lot.lotNumber} tidak cocok dengan komponen yang dipick (#${effectiveComponentId}).`
        );
      }
      if (lot.qcStatus !== 'passed' || lot.stockStatus !== 'available') {
        throw appError(
          'err.picking.sourceLotNotAvailable',
          { lot: lot.lotNumber },
          `Lot ${lot.lotNumber} tidak berstatus available / passed QC.`
        );
      }
      if (picking.ownerCompanyId && lot.ownerCompanyId && lot.ownerCompanyId !== picking.ownerCompanyId) {
        throw appError(
          'err.picking.sourceLotOwnerMismatch',
          { lot: lot.lotNumber },
          `Lot ${lot.lotNumber} bukan milik Trading pemilik order (owner mismatch).`
        );
      }

      const onHand = Number(lot.qtyOnHand);
      if (onHand + 0.001 < qtyToPick) {
        throw appError(
          'err.picking.insufficientLotStock',
          { lot: lot.lotNumber, onHand, qty: qtyToPick },
          `Saldo lot ${lot.lotNumber} (${onHand}) tidak cukup untuk picking ${qtyToPick}.`
        );
      }

      // If switching to a different lot than the initially reserved lot, release original lot reservation first
      if (line.lotId && line.lotId !== lot.id) {
        const [origLot] = await tx
          .select()
          .from(stockLots)
          .where(eq(stockLots.id, line.lotId))
          .for('update');
        if (origLot) {
          const origNextReserved = Math.max(0, Number(origLot.qtyReserved) - qtyToPick);
          await tx
            .update(stockLots)
            .set({ qtyReserved: origNextReserved.toFixed(2) })
            .where(eq(stockLots.id, origLot.id));
        }
      }

      const nextOnHand = Math.max(0, onHand - qtyToPick);
      const nextReserved =
        line.lotId && line.lotId !== lot.id
          ? Math.max(0, Number(lot.qtyReserved))
          : Math.max(0, Number(lot.qtyReserved) - qtyToPick);

      await tx
        .update(stockLots)
        .set({
          qtyOnHand: nextOnHand.toFixed(2),
          qtyReserved: nextReserved.toFixed(2),
        })
        .where(eq(stockLots.id, lot.id));

      const nextLinePicked = Number((Number(line.qtyPickedActual) + qtyToPick).toFixed(3));
      if (nextLinePicked + 0.001 < Number(line.qtyRequested)) {
        allLinesFulfilled = false;
      }

      await tx
        .update(componentPickingLines)
        .set({
          lotId: lot.id,
          lotNumber: lot.lotNumber,
          expiryDate: lot.expiryDate ?? null,
          qtyPickedActual: nextLinePicked.toFixed(3),
        })
        .where(eq(componentPickingLines.id, line.id));

      // Update mo_material_moves.qtyPicked
      const [moMove] = await tx
        .select()
        .from(moMaterialMoves)
        .where(
          and(
            eq(moMaterialMoves.moId, mo.id),
            eq(moMaterialMoves.componentId, line.componentId)
          )
        )
        .limit(1);
      if (moMove) {
        const nextMoPicked = Number((Number(moMove.qtyPicked || 0) + qtyToPick).toFixed(3));
        await tx
          .update(moMaterialMoves)
          .set({ qtyPicked: nextMoPicked.toFixed(3) })
          .where(eq(moMaterialMoves.id, moMove.id));
      }

      // Write real stock_moves ledger (WH-SHI/RM -> WH-SHI/Production, ownerCompanyId preserved)
      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: picking.ownerCompanyId ?? mo.ownerCompanyId ?? shiCompanyId,
        productId: effectiveComponentId,
        lotId: lot.id,
        fromLocation: line.fromLocation || lot.warehouseLocation || 'WH-SHI/RM',
        toLocation: 'WH-SHI/Production',
        qty: qtyToPick.toFixed(3),
        stockStatus: 'reserved',
        sourceDocType: 'component_picking',
        sourceDocId: picking.id,
        sourceDocNumber: picking.pickNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: subCompId
          ? `Picking komponen alternatif #${subCompId} pengganti #${line.componentId} untuk ${mo.moNumber} lot ${lot.lotNumber}`
          : `Picking komponen ${mo.moNumber} lot ${lot.lotNumber}`,
      });
    }

    const nextStatus = allLinesFulfilled ? 'picked_by_warehouse' : 'partially_picked';
    const [updatedPicking] = await tx
      .update(componentPickingRequests)
      .set({
        status: nextStatus,
        pickedByUserId: ctx.actorUserId ?? userId,
        pickedAt: new Date(),
        ...(input?.notes ? { notes: input.notes.trim() } : {}),
      })
      .where(eq(componentPickingRequests.id, picking.id))
      .returning();

    await tx
      .update(manufacturingOrders)
      .set({ materialStatus: 'picked_waiting_production' })
      .where(eq(manufacturingOrders.id, mo.id));

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'pick_components',
      entityType: 'component_picking_request',
      entityId: picking.id,
      summary: `Gudang SHI menyelesaikan picking ${picking.pickNumber} untuk ${mo.moNumber} (status=${nextStatus})`,
      afterJson: JSON.stringify({
        pickNumber: picking.pickNumber,
        moId: mo.id,
        moNumber: mo.moNumber,
        ownerCompanyId: picking.ownerCompanyId,
        status: nextStatus,
      }),
    });

    return updatedPicking;
  });
}

export async function recheckComponentPickingAvailability(
  userId: number,
  pickingId: number,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.multiCompanyRequired', undefined, 'Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [picking] = await tx
      .select()
      .from(componentPickingRequests)
      .where(
        and(
          eq(componentPickingRequests.id, pickingId),
          eq(componentPickingRequests.companyId, shiCompanyId)
        )
      )
      .for('update');
    if (!picking) throw appError('err.picking.notFound', undefined, 'Dokumen Component Picking tidak ditemukan.');
    if (picking.status !== 'waiting_warehouse' && picking.status !== 'partially_picked') {
      throw appError(
        'err.picking.cannotRecheckState',
        { pickNumber: picking.pickNumber, status: picking.status },
        `Picking ${picking.pickNumber} berstatus "${picking.status}" dan tidak dapat dicek ulang.`
      );
    }

    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(eq(manufacturingOrders.id, picking.moId));
    if (!mo) throw appError('err.picking.relatedMoNotFound', undefined, 'Manufacturing Order terkait tidak ditemukan.');

    const moves = await tx
      .select()
      .from(moMaterialMoves)
      .where(eq(moMaterialMoves.moId, mo.id));

    for (const move of moves) {
      if (
        move.status === 'shortage_pr' ||
        move.status === 'shortage_po' ||
        move.status === 'shortage_client'
      ) {
        await recalculateWaitingMosForProduct(tx, userId, move.componentId);
      }
    }

    const lines = await tx
      .select()
      .from(componentPickingLines)
      .where(eq(componentPickingLines.pickingRequestId, picking.id))
      .orderBy(asc(componentPickingLines.id));

    let reassignedCount = 0;
    for (const line of lines) {
      const remaining = Math.max(0, Number(line.qtyRequested) - Number(line.qtyPickedActual));
      if (remaining <= 0.0001) continue;
      let needsLot = !line.lotId;
      if (line.lotId) {
        const [curLot] = await tx.select().from(stockLots).where(eq(stockLots.id, line.lotId));
        if (!curLot || curLot.qcStatus !== 'passed' || curLot.stockStatus !== 'available' || Number(curLot.qtyOnHand) + 0.001 < remaining) {
          needsLot = true;
        }
      }
      if (!needsLot) continue;

      const move = moves.find((m) => m.componentId === line.componentId);
      const lots = await getAvailableLotsForComponent(
        tx,
        userId,
        line.componentId,
        move?.supplySource || 'trading_owned',
        mo.clientId,
        picking.ownerCompanyId ?? mo.ownerCompanyId ?? null,
        shiCompanyId,
        true
      );
      const bestLot = lots.find(
        (l) => Math.max(0, Number(l.qtyOnHand) - Number(l.qtyReserved)) + 0.001 >= remaining
      ) || lots[0];
      if (bestLot) {
        await tx
          .update(componentPickingLines)
          .set({
            lotId: bestLot.id,
            lotNumber: bestLot.lotNumber,
            expiryDate: bestLot.expiryDate ?? null,
            fromLocation: bestLot.warehouseLocation || line.fromLocation,
          })
          .where(eq(componentPickingLines.id, line.id));
        reassignedCount += 1;
      }
    }

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'recheck_component_picking_availability',
      entityType: 'component_picking_request',
      entityId: picking.id,
      summary: `Mengecek ulang ketersediaan stok & lot FEFO untuk ${picking.pickNumber} (${reassignedCount} baris diperbarui)`,
    });

    return { picking, reassignedCount };
  });
}

export async function cancelComponentPicking(
  userId: number,
  pickingId: number,
  reason?: string,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.multiCompanyRequired', undefined, 'Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [picking] = await tx
      .select()
      .from(componentPickingRequests)
      .where(
        and(
          eq(componentPickingRequests.id, pickingId),
          eq(componentPickingRequests.companyId, shiCompanyId)
        )
      )
      .for('update');
    if (!picking) throw appError('err.picking.notFound', undefined, 'Dokumen Component Picking tidak ditemukan.');
    if (picking.status !== 'waiting_warehouse') {
      throw appError(
        'err.picking.cannotCancelState',
        { pickNumber: picking.pickNumber, status: picking.status },
        `Picking ${picking.pickNumber} berstatus "${picking.status}" dan tidak dapat dibatalkan.`
      );
    }

    const lines = await tx
      .select()
      .from(componentPickingLines)
      .where(eq(componentPickingLines.pickingRequestId, picking.id));

    for (const line of lines) {
      const reqQty = Math.max(0, Number(line.qtyRequested || 0) - Number(line.qtyPickedActual || 0));
      if (reqQty <= 0) continue;
      if (line.lotId) {
        const [lot] = await tx
          .select()
          .from(stockLots)
          .where(eq(stockLots.id, line.lotId))
          .for('update');
        if (lot) {
          const nextRes = Math.max(0, Number(lot.qtyReserved) - reqQty);
          await tx
            .update(stockLots)
            .set({ qtyReserved: nextRes.toFixed(2) })
            .where(eq(stockLots.id, lot.id));
        }
      }
      const [moMove] = await tx
        .select()
        .from(moMaterialMoves)
        .where(
          and(
            eq(moMaterialMoves.moId, picking.moId),
            eq(moMaterialMoves.componentId, line.componentId)
          )
        )
        .limit(1);
      if (moMove) {
        const nextMoveRes = Math.max(0, Number(moMove.qtyReserved || 0) - reqQty);
        await tx
          .update(moMaterialMoves)
          .set({
            qtyReserved: nextMoveRes.toFixed(3),
            status: nextMoveRes + 0.001 >= Number(moMove.qtyRequired) ? 'ready' : 'pending',
          })
          .where(eq(moMaterialMoves.id, moMove.id));
      }
    }

    const cancelNote = reason?.trim()
      ? `${picking.notes ? `${picking.notes} | ` : ''}Dibatalkan: ${reason.trim()}`
      : picking.notes;

    const [updated] = await tx
      .update(componentPickingRequests)
      .set({
        status: 'cancelled',
        notes: cancelNote,
      })
      .where(eq(componentPickingRequests.id, picking.id))
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'cancel_component_picking',
      entityType: 'component_picking_request',
      entityId: picking.id,
      summary: `Membatalkan Component Picking ${picking.pickNumber} & melepas reservasi stok`,
    });

    return updated;
  });
}

export async function confirmProductionComponentReceipt(
  userId: number,
  pickingId: number,
  notes?: string,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.multiCompanyRequired', undefined, 'Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [picking] = await tx
      .select()
      .from(componentPickingRequests)
      .where(
        and(
          eq(componentPickingRequests.id, pickingId),
          eq(componentPickingRequests.companyId, shiCompanyId)
        )
      )
      .for('update');
    if (!picking) throw appError('err.picking.notFound', undefined, 'Dokumen Component Picking tidak ditemukan.');
    if (picking.status !== 'picked_by_warehouse' && picking.status !== 'partially_picked') {
      throw appError(
        'err.picking.mustPickFirst',
        { pickNumber: picking.pickNumber, status: picking.status },
        `Picking ${picking.pickNumber} harus dipick oleh Gudang terlebih dahulu (status saat ini: ${picking.status}).`
      );
    }

    const lines = await tx
      .select()
      .from(componentPickingLines)
      .where(eq(componentPickingLines.pickingRequestId, picking.id));

    for (const line of lines) {
      await tx
        .update(componentPickingLines)
        .set({ qtyReceivedProduction: line.qtyPickedActual })
        .where(eq(componentPickingLines.id, line.id));
    }

    const [updatedPicking] = await tx
      .update(componentPickingRequests)
      .set({
        status: 'received_by_production',
        productionReceivedByUserId: ctx.actorUserId ?? userId,
        productionReceivedAt: new Date(),
        validatedByUserId: ctx.actorUserId ?? userId,
        validatedAt: new Date(),
        ...(notes ? { notes: notes.trim() } : {}),
      })
      .where(eq(componentPickingRequests.id, picking.id))
      .returning();

    await tx
      .update(moMaterialMoves)
      .set({ status: 'picked' })
      .where(
        and(
          eq(moMaterialMoves.moId, picking.moId),
          eq(moMaterialMoves.status, 'ready')
        )
      );

    await tx
      .update(manufacturingOrders)
      .set({ materialStatus: 'issued_to_production' })
      .where(eq(manufacturingOrders.id, picking.moId));

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'confirm_production_material_receipt',
      entityType: 'component_picking_request',
      entityId: picking.id,
      summary: `Produksi mengonfirmasi penerimaan komponen ${picking.pickNumber} untuk MO #${picking.moId}`,
    });

    return updatedPicking;
  });
}

export async function reportProductionOutput(
  userId: number,
  moId: number,
  input: {
    actualQtyProduced: number;
    rejectQty?: number;
    wasteQty?: number;
    batchLotNumber?: string;
    expiryDate?: string;
    notes?: string;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError(
      'err.common.multiCompanyRequired',
      undefined,
      'Skema Multi-Company & konteks perusahaan aktif diperlukan.'
    );
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(and(eq(manufacturingOrders.id, moId), eq(manufacturingOrders.companyId, shiCompanyId)));
    if (!mo) {
      throw appError('err.mo.notFound', undefined, 'Manufacturing Order tidak ditemukan.');
    }
    if (mo.stage === 'cancelled' || mo.stage === 'done') {
      throw appError(
        'err.mo.outputBlockedByStage',
        { moNumber: mo.moNumber, stage: mo.stage },
        `MO ${mo.moNumber} berstatus "${mo.stage}" dan tidak dapat menerima laporan output.`
      );
    }

    const pickings = await tx
      .select()
      .from(componentPickingRequests)
      .where(
        and(
          eq(componentPickingRequests.moId, mo.id),
          sql`${componentPickingRequests.status} <> 'cancelled'`
        )
      );
    const hasReceivedPicking = pickings.some(
      (p) => p.status === 'received_by_production' || p.status === 'done'
    );
    if (pickings.length > 0 && !hasReceivedPicking) {
      throw appError(
        'err.mo.receiptRequiredBeforeOutput',
        undefined,
        'Produksi wajib mengonfirmasi penerimaan komponen dari Gudang sebelum mencatat hasil produksi.'
      );
    }

    const actualQty = Math.max(0, Number(input.actualQtyProduced));
    const rejectQty = Math.max(0, Number(input.rejectQty || 0));
    const wasteQty = Math.max(0, Number(input.wasteQty || 0));
    const plannedQty = Math.max(1, Number(mo.qtyToProduce));
    const yieldPct = Number(((actualQty / plannedQty) * 100).toFixed(2));
    const lotNum = validateBatchLotFormat(input.batchLotNumber || mo.batchLotNumber, {
      required: true,
      label: 'Nomor Lot',
    });
    const productionDate = mo.scheduledDate || todayDate();
    const expDate = validateExpiryDate(input.expiryDate, lotNum, productionDate);
    await assertUniqueBatchLot(tx, shiCompanyId, lotNum, mo.productId, mo.id);
    await assertConsistentLotExpiry(tx, shiCompanyId, mo.productId, lotNum, expDate, mo.id);

    const [createdOutput] = await tx
      .insert(productionOutputs)
      .values({
        companyId: shiCompanyId,
        moId: mo.id,
        operatorUserId: ctx.actorUserId ?? userId,
        actualQtyProduced: actualQty.toFixed(2),
        rejectQty: rejectQty.toFixed(2),
        wasteQty: wasteQty.toFixed(2),
        yieldPercent: yieldPct.toFixed(2),
        batchLotNumber: lotNum,
        expiryDate: expDate,
        status: 'reported',
        notes: input.notes?.trim() || null,
        reportedAt: new Date(),
      })
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'report_production_output',
      entityType: 'production_output',
      entityId: createdOutput.id,
      summary: `Operator melaporkan output ${mo.moNumber}: aktual=${actualQty}, reject=${rejectQty}, waste=${wasteQty}, yield=${yieldPct}%`,
      afterJson: JSON.stringify({
        moId: mo.id,
        moNumber: mo.moNumber,
        actualQtyProduced: actualQty,
        rejectQty,
        wasteQty,
        yieldPercent: yieldPct,
        status: 'reported',
      }),
    });

    return createdOutput;
  });
}

export async function validateMoCompletion(
  userId: number,
  moId: number,
  input?: {
    outputId?: number;
    actualQtyProduced?: number;
    rejectQty?: number;
    wasteQty?: number;
    batchLotNumber?: string;
    expiryDate?: string;
    notes?: string;
    consumedMoves?: Array<{ moveId: number; qtyConsumed: number }>;
    confirmShortage?: boolean;
    confirmConsumptionVariance?: boolean;
    createBackorder?: boolean;
    backorderLotNumber?: string;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError(
      'err.common.multiCompanyRequired',
      undefined,
      'Skema Multi-Company & konteks perusahaan aktif diperlukan.'
    );
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(and(eq(manufacturingOrders.id, moId), eq(manufacturingOrders.companyId, shiCompanyId)))
      .for('update');
    if (!mo) {
      throw appError('err.mo.notFound', undefined, 'Manufacturing Order tidak ditemukan.');
    }
    if (mo.stage === 'cancelled' || mo.stage === 'done') {
      throw appError(
        'err.mo.alreadyClosed',
        { moNumber: mo.moNumber, stage: mo.stage },
        `MO ${mo.moNumber} sudah berstatus "${mo.stage}".`
      );
    }

    const moves = await tx
      .select()
      .from(moMaterialMoves)
      .where(eq(moMaterialMoves.moId, mo.id));

    const pickings = await tx
      .select()
      .from(componentPickingRequests)
      .where(
        and(
          eq(componentPickingRequests.moId, mo.id),
          sql`${componentPickingRequests.status} <> 'cancelled'`
        )
      );
    const hasPendingPicking = pickings.some(
      (p) =>
        p.status === 'waiting_warehouse' ||
        p.status === 'partially_picked' ||
        p.status === 'picked_by_warehouse'
    );

    const shortageItems: Array<{
      moveId: number;
      componentId: number;
      componentName: string;
      qtyRequired: number;
      qtyPicked: number;
      qtyAvailable: number;
      shortageQty: number;
      status: string;
    }> = [];

    for (const mv of moves) {
      const reqQty = Number(mv.qtyRequired || 0);
      const pickedQty = Number(mv.qtyPicked || 0);
      const isShortageStatus =
        mv.status === 'shortage_pr' ||
        mv.status === 'shortage_po' ||
        mv.status === 'shortage_client';
      const unpickedShortfall = Number(Math.max(0, reqQty - pickedQty).toFixed(3));
      if (isShortageStatus || (unpickedShortfall > 0.001 && (pickings.length === 0 || hasPendingPicking))) {
        const [comp] = await tx
          .select({ name: products.name })
          .from(products)
          .where(eq(products.id, mv.componentId))
          .limit(1);
        shortageItems.push({
          moveId: mv.id,
          componentId: mv.componentId,
          componentName: comp?.name || `Komponen #${mv.componentId}`,
          qtyRequired: reqQty,
          qtyPicked: pickedQty,
          qtyAvailable: Number(mv.qtyAvailable || 0),
          shortageQty: unpickedShortfall,
          status: mv.status,
        });
      }
    }

    if (shortageItems.length > 0 && input?.confirmShortage !== true) {
      throw appError(
        'err.mo.shortageConfirmationRequired',
        { count: shortageItems.length },
        `Masih ada ${shortageItems.length} komponen yang shortage atau belum dipicking. Konfirmasi eksplisit Leader/PPIC diperlukan untuk menyelesaikan MO.`,
        { status: 409, meta: { shortageItems } }
      );
    }

    // Consumption control per BoM (`flexible` | `warning` | `strict`)
    const [bomForCheck] = await tx
      .select()
      .from(boms)
      .where(eq(boms.id, mo.bomId))
      .limit(1);
    const consumptionMode = normalizeBomConsumption(bomForCheck?.consumption);
    const bomLineRowsForCheck = bomForCheck
      ? await tx.select().from(bomLines).where(eq(bomLines.bomId, bomForCheck.id))
      : [];
    const bomLineByComp = new Map<number, typeof bomLines.$inferSelect>();
    for (const bl of bomLineRowsForCheck) {
      bomLineByComp.set(bl.componentId, bl);
    }

    const preConsumedOverrideMap = new Map<number, number>();
    if (Array.isArray(input?.consumedMoves)) {
      for (const item of input.consumedMoves) {
        const mId = Number(item.moveId);
        const qtyVal = Number(item.qtyConsumed);
        if (Number.isInteger(mId) && mId > 0 && Number.isFinite(qtyVal) && qtyVal >= 0) {
          preConsumedOverrideMap.set(mId, qtyVal);
        }
      }
    }

    const consumptionVarianceItems: Array<{
      moveId: number;
      componentId: number;
      componentName: string;
      qtyRequired: number;
      allowancePct: number;
      maxAllowed: number;
      qtyConsumed: number;
      varianceQty: number;
    }> = [];

    if (consumptionMode !== 'flexible') {
      const batchBase = Math.max(
        1,
        Number(mo.bomBatchSizeSnapshot || bomForCheck?.batchSize || 1)
      );
      const scale = Math.max(0, Number(mo.qtyToProduce || 0)) / batchBase;
      for (const mv of moves) {
        const overrideVal = preConsumedOverrideMap.get(mv.id);
        const existingSaved = Number(mv.qtyConsumed || 0);
        const pickedQty = Number(mv.qtyPicked || 0);
        const returnedQty = Number(mv.qtyReturned || 0);
        const defaultFromPicked = Number(Math.max(0, pickedQty - returnedQty).toFixed(3));
        const plannedConsumed =
          overrideVal !== undefined
            ? overrideVal
            : existingSaved > 0
              ? existingSaved
              : defaultFromPicked > 0
                ? defaultFromPicked
                : Number(mv.qtyRequired || 0);

        const reqQty = Number(mv.qtyRequired || 0);
        const bl = bomLineByComp.get(mv.componentId);
        const allowancePct = Math.max(0, Number(bl?.allowancePct || 0));
        const baseFromBom = bl ? Number((Number(bl.qtyPerBatch || 0) * scale).toFixed(3)) : reqQty;
        const maxAllowed = bl
          ? Number(Math.max(reqQty, baseFromBom * (1 + allowancePct / 100)).toFixed(3))
          : reqQty;
        const minExpected = bl ? Number(Math.min(baseFromBom, reqQty).toFixed(3)) : reqQty;

        if (plannedConsumed > maxAllowed + 0.001 || plannedConsumed < minExpected - 0.001) {
          const [comp] = await tx
            .select({ name: products.name })
            .from(products)
            .where(eq(products.id, mv.componentId))
            .limit(1);
          const refQty = plannedConsumed > maxAllowed ? maxAllowed : minExpected;
          consumptionVarianceItems.push({
            moveId: mv.id,
            componentId: mv.componentId,
            componentName: comp?.name || `Komponen #${mv.componentId}`,
            qtyRequired: reqQty,
            allowancePct,
            maxAllowed,
            qtyConsumed: Number(plannedConsumed.toFixed(3)),
            varianceQty: Number((plannedConsumed - refQty).toFixed(3)),
          });
        }
      }

      if (consumptionVarianceItems.length > 0) {
        if (consumptionMode === 'strict' && !isManagerOverrideAllowed(ctx)) {
          throw appError(
            'err.mo.consumptionStrictBlocked',
            { count: consumptionVarianceItems.length },
            `Kebijakan konsumsi BoM "Strict" memblokir penutupan MO karena ${consumptionVarianceItems.length} komponen melebihi/berbeda dari batas target + allowance. Hanya role Manager/Admin yang dapat menutup MO ini.`,
            {
              status: 403,
              meta: {
                consumptionMode: 'strict',
                varianceItems: consumptionVarianceItems,
              },
            }
          );
        }
        if (consumptionMode === 'warning' && input?.confirmConsumptionVariance !== true) {
          throw appError(
            'err.mo.consumptionVarianceConfirmRequired',
            { count: consumptionVarianceItems.length },
            `Terdapat ${consumptionVarianceItems.length} komponen dengan selisih konsumsi di luar target + allowance BoM. Konfirmasi pengguna diperlukan untuk melanjutkan.`,
            {
              status: 409,
              meta: {
                consumptionMode: 'warning',
                varianceItems: consumptionVarianceItems,
              },
            }
          );
        }
      }
    }

    const existingOutputs = await tx
      .select()
      .from(productionOutputs)
      .where(eq(productionOutputs.moId, mo.id))
      .orderBy(desc(productionOutputs.id));

    let targetOutput =
      (input?.outputId
        ? existingOutputs.find((o) => o.id === input.outputId)
        : existingOutputs.find((o) => o.status === 'reported')) || existingOutputs[0];

    const originalQtyToProduce = Number(mo.qtyToProduce || 0);
    const fallbackQtyProduced =
      Number(mo.qtyProduced || 0) > 0 ? Number(mo.qtyProduced) : originalQtyToProduce;

    const plannedActualNum = !targetOutput
      ? Math.max(
          0,
          input?.actualQtyProduced !== undefined ? Number(input.actualQtyProduced) : fallbackQtyProduced
        )
      : input?.actualQtyProduced !== undefined
        ? Math.max(0, Number(input.actualQtyProduced))
        : Number(targetOutput.actualQtyProduced);

    const remainingForBackorder = Number(
      Math.max(0, originalQtyToProduce - plannedActualNum).toFixed(2)
    );
    if (input?.createBackorder === true && plannedActualNum <= 0) {
      throw appError(
        'err.mo.backorderQtyInvalid',
        undefined,
        'Kuantitas hasil aktual harus lebih dari 0 untuk membuat Backorder.'
      );
    }
    const shouldCreateBackorder =
      input?.createBackorder === true && remainingForBackorder > 0.001;
    const yieldDenom = Math.max(
      1,
      shouldCreateBackorder ? plannedActualNum : originalQtyToProduce
    );

    const prodRefDate = mo.scheduledDate || todayDate();
    if (!targetOutput) {
      const actualNum = plannedActualNum;
      const rejectNum = Math.max(0, Number(input?.rejectQty || 0));
      const wasteNum = Math.max(0, Number(input?.wasteQty || 0));
      const yieldPct = Number(((actualNum / yieldDenom) * 100).toFixed(2));
      const validatedLot = validateBatchLotFormat(input?.batchLotNumber || mo.batchLotNumber, {
        required: true,
        label: 'Nomor Lot',
      });
      const validatedExpiry = validateExpiryDate(
        input?.expiryDate ?? mo.expiryDate,
        validatedLot,
        prodRefDate
      );
      await assertUniqueBatchLot(tx, shiCompanyId, validatedLot, mo.productId, mo.id);
      await assertConsistentLotExpiry(
        tx,
        shiCompanyId,
        mo.productId,
        validatedLot,
        validatedExpiry,
        mo.id
      );
      const [inserted] = await tx
        .insert(productionOutputs)
        .values({
          companyId: shiCompanyId,
          moId: mo.id,
          operatorUserId: ctx.actorUserId ?? userId,
          leaderUserId: ctx.actorUserId ?? userId,
          actualQtyProduced: actualNum.toFixed(2),
          rejectQty: rejectNum.toFixed(2),
          wasteQty: wasteNum.toFixed(2),
          yieldPercent: yieldPct.toFixed(2),
          batchLotNumber: validatedLot,
          expiryDate: validatedExpiry,
          status: 'validated',
          notes: input?.notes?.trim() || null,
          reportedAt: new Date(),
          validatedAt: new Date(),
        })
        .returning();
      targetOutput = inserted;
    } else {
      const actualNum = plannedActualNum;
      const rejectNum =
        input?.rejectQty !== undefined
          ? Math.max(0, Number(input.rejectQty))
          : Number(targetOutput.rejectQty || 0);
      const wasteNum =
        input?.wasteQty !== undefined
          ? Math.max(0, Number(input.wasteQty))
          : Number(targetOutput.wasteQty || 0);
      const yieldPct = Number(((actualNum / yieldDenom) * 100).toFixed(2));
      const validatedLot = validateBatchLotFormat(
        input?.batchLotNumber || targetOutput.batchLotNumber || mo.batchLotNumber,
        { required: true, label: 'Nomor Lot' }
      );
      const validatedExpiry = validateExpiryDate(
        input?.expiryDate ?? targetOutput.expiryDate ?? mo.expiryDate,
        validatedLot,
        prodRefDate
      );
      await assertUniqueBatchLot(tx, shiCompanyId, validatedLot, mo.productId, mo.id);
      await assertConsistentLotExpiry(
        tx,
        shiCompanyId,
        mo.productId,
        validatedLot,
        validatedExpiry,
        mo.id
      );

      const [updatedOutput] = await tx
        .update(productionOutputs)
        .set({
          leaderUserId: ctx.actorUserId ?? userId,
          actualQtyProduced: actualNum.toFixed(2),
          rejectQty: rejectNum.toFixed(2),
          wasteQty: wasteNum.toFixed(2),
          yieldPercent: yieldPct.toFixed(2),
          batchLotNumber: validatedLot,
          expiryDate: validatedExpiry,
          status: 'validated',
          notes: input?.notes !== undefined ? input.notes.trim() || null : targetOutput.notes,
          validatedAt: new Date(),
        })
        .where(eq(productionOutputs.id, targetOutput.id))
        .returning();
      targetOutput = updatedOutput;
    }

    // Record consumed material moves & close picking requests (respecting manual/saved qtyConsumed)
    const consumedOverrideMap = new Map<number, number>();
    if (Array.isArray(input?.consumedMoves)) {
      for (const item of input.consumedMoves) {
        const mId = Number(item.moveId);
        const qtyVal = Number(item.qtyConsumed);
        if (Number.isInteger(mId) && mId > 0 && Number.isFinite(qtyVal) && qtyVal >= 0) {
          consumedOverrideMap.set(mId, qtyVal);
        }
      }
    }

    for (const move of moves) {
      const overrideVal = consumedOverrideMap.get(move.id);
      const existingSaved = Number(move.qtyConsumed || 0);
      const pickedQty = Number(move.qtyPicked || 0);
      const returnedQty = Number(move.qtyReturned || 0);
      const defaultFromPicked = Number(Math.max(0, pickedQty - returnedQty).toFixed(3));
      const finalConsumedNum =
        overrideVal !== undefined
          ? overrideVal
          : existingSaved > 0
            ? existingSaved
            : defaultFromPicked > 0
              ? defaultFromPicked
              : Number(move.qtyRequired || 0);
      const finalConsumed = finalConsumedNum.toFixed(3);

      // Release leftover reservation on move's lot and deduct any unpicked stock actually sitting on-hand
      const unpickedConsumed = Math.max(0, finalConsumedNum - defaultFromPicked);
      if (move.lotId && Number(move.qtyReserved || 0) > 0) {
        const [resLot] = await tx
          .select()
          .from(stockLots)
          .where(eq(stockLots.id, move.lotId))
          .for('update');
        if (resLot) {
          const releaseAmt = Math.max(0, Number(move.qtyReserved || 0) - pickedQty);
          if (releaseAmt > 0) {
            await tx
              .update(stockLots)
              .set({
                qtyReserved: Math.max(0, Number(resLot.qtyReserved) - releaseAmt).toFixed(2),
              })
              .where(eq(stockLots.id, resLot.id));
          }
        }
      }

      if (unpickedConsumed > 0.001) {
        const availLots = await getAvailableLotsForComponent(
          tx,
          userId,
          move.componentId,
          move.supplySource,
          mo.clientId,
          mo.ownerCompanyId ?? null,
          shiCompanyId,
          true
        );
        let remainingDeduct = unpickedConsumed;
        for (const availLot of availLots) {
          if (remainingDeduct <= 0.0001) break;
          const onHand = Math.max(0, Number(availLot.qtyOnHand));
          if (onHand <= 0) continue;
          const take = Math.min(onHand, remainingDeduct);
          await tx
            .update(stockLots)
            .set({
              qtyOnHand: Math.max(0, onHand - take).toFixed(2),
              qtyReserved: Math.max(0, Number(availLot.qtyReserved) - take).toFixed(2),
            })
            .where(eq(stockLots.id, availLot.id));
          remainingDeduct -= take;
        }
      }

      await tx
        .update(moMaterialMoves)
        .set({
          qtyConsumed: finalConsumed,
          qtyReserved: '0.000',
          status: 'consumed',
        })
        .where(eq(moMaterialMoves.id, move.id));

      if (finalConsumedNum > 0) {
        await tx.insert(stockMoves).values({
          companyId: shiCompanyId,
          physicalCompanyId: shiCompanyId,
          ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
          productId: move.componentId,
          lotId: move.lotId,
          fromLocation: 'WH-SHI/Production',
          toLocation: 'Production/Consumed',
          qty: finalConsumed,
          stockStatus: 'consumed',
          sourceDocType: 'mo_consumption',
          sourceDocId: mo.id,
          sourceDocNumber: mo.moNumber,
          actorUserId: ctx.actorUserId ?? userId,
          notes:
            shortageItems.some((s) => s.moveId === move.id)
              ? `Konsumsi aktual MO ${mo.moNumber} (konfirmasi shortage Leader/PPIC)`
              : `Konsumsi aktual komponen MO ${mo.moNumber}`,
        });
      }
    }

    await tx
      .update(componentPickingRequests)
      .set({ status: 'done' })
      .where(
        and(
          eq(componentPickingRequests.moId, mo.id),
          or(
            eq(componentPickingRequests.status, 'received_by_production'),
            eq(componentPickingRequests.status, 'picked_by_warehouse')
          )
        )
      );

    // Cancel any leftover unpicked picking requests when Leader overrides shortage completion
    for (const pk of pickings) {
      if (pk.status === 'waiting_warehouse' || pk.status === 'partially_picked') {
        const pkLines = await tx
          .select()
          .from(componentPickingLines)
          .where(eq(componentPickingLines.pickingRequestId, pk.id));
        for (const line of pkLines) {
          const leftRes = Math.max(0, Number(line.qtyRequested) - Number(line.qtyPickedActual));
          if (leftRes > 0 && line.lotId) {
            const [lot] = await tx
              .select()
              .from(stockLots)
              .where(eq(stockLots.id, line.lotId))
              .for('update');
            if (lot) {
              await tx
                .update(stockLots)
                .set({ qtyReserved: Math.max(0, Number(lot.qtyReserved) - leftRes).toFixed(2) })
                .where(eq(stockLots.id, lot.id));
            }
          }
        }
        await tx
          .update(componentPickingRequests)
          .set({
            status: 'cancelled',
            notes: `${pk.notes ? `${pk.notes} | ` : ''}Ditutup saat Validate MO ${mo.moNumber}`,
          })
          .where(eq(componentPickingRequests.id, pk.id));
      }
    }

    // Record scrap/waste stock_move if rejectQty or wasteQty > 0
    const scrapTotal = Number(targetOutput.rejectQty || 0) + Number(targetOutput.wasteQty || 0);
    if (scrapTotal > 0) {
      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
        productId: mo.productId,
        lotId: null,
        fromLocation: 'WH-SHI/Production',
        toLocation: 'WH-SHI/Scrap',
        qty: scrapTotal.toFixed(3),
        stockStatus: 'rejected',
        sourceDocType: 'production_scrap',
        sourceDocId: mo.id,
        sourceDocNumber: mo.moNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Reject (${targetOutput.rejectQty}) + Waste (${targetOutput.wasteQty}) batch ${targetOutput.batchLotNumber}`,
      });
    }

    // Move produced FG into FG Production Staging location (WH-SHI/FG-Production), NOT available WH-SHI/FG
    let stagingLotId: number | null = null;
    const actualFgQty = Number(targetOutput.actualQtyProduced || 0);
    if (actualFgQty > 0) {
      const [prodLoc] = await tx
        .select()
        .from(warehouseLocations)
        .where(
          and(
            eq(warehouseLocations.companyId, shiCompanyId),
            eq(warehouseLocations.code, 'WH-SHI/Production')
          )
        )
        .limit(1);

      const [existingStageLot] = await tx
        .select()
        .from(stockLots)
        .where(
          and(
            eq(stockLots.userId, userId),
            eq(stockLots.productId, mo.productId),
            eq(stockLots.lotNumber, targetOutput.batchLotNumber),
            eq(stockLots.warehouseLocation, 'WH-SHI/FG-Production'),
            eq(stockLots.ownerCompanyId, mo.ownerCompanyId ?? shiCompanyId)
          )
        )
        .limit(1);

      if (existingStageLot) {
        const nextQty = Number(existingStageLot.qtyOnHand) + actualFgQty;
        const nextRes = Number(existingStageLot.qtyReserved) + actualFgQty;
        const [updatedStageLot] = await tx
          .update(stockLots)
          .set({
            qtyOnHand: nextQty.toFixed(2),
            qtyReserved: nextRes.toFixed(2),
            stockStatus: 'staging',
            qcStatus: 'passed',
          })
          .where(eq(stockLots.id, existingStageLot.id))
          .returning();
        stagingLotId = updatedStageLot.id;
      } else {
        const [insertedStageLot] = await tx
          .insert(stockLots)
          .values({
            userId,
            companyId: shiCompanyId,
            physicalCompanyId: shiCompanyId,
            ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
            ownershipType:
              (mo.ownerCompanyId ?? shiCompanyId) === shiCompanyId ? 'shi_owned' : 'trading_owned',
            warehouseId: prodLoc?.warehouseId ?? null,
            locationId: prodLoc?.id ?? null,
            stockStatus: 'staging',
            productId: mo.productId,
            lotNumber: targetOutput.batchLotNumber,
            warehouseLocation: 'WH-SHI/FG-Production',
            ownerPartnerId: mo.clientId,
            qtyOnHand: actualFgQty.toFixed(2),
            qtyReserved: actualFgQty.toFixed(2),
            expiryDate: validateExpiryDate(
              targetOutput.expiryDate,
              targetOutput.batchLotNumber,
              prodRefDate
            ),
            qcStatus: 'passed',
          })
          .returning();
        stagingLotId = insertedStageLot.id;
      }

      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
        productId: mo.productId,
        lotId: stagingLotId,
        fromLocation: 'WH-SHI/Production',
        toLocation: 'WH-SHI/FG-Production',
        qty: actualFgQty.toFixed(3),
        stockStatus: 'staging',
        sourceDocType: 'production_output',
        sourceDocId: mo.id,
        sourceDocNumber: mo.moNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `FG masuk staging Produksi WH-SHI/FG-Production (menunggu serah terima Gudang FG, owner Trading #${mo.ownerCompanyId ?? shiCompanyId})`,
      });
    }

    const [updatedMo] = await tx
      .update(manufacturingOrders)
      .set({
        ...(shouldCreateBackorder ? { qtyToProduce: targetOutput.actualQtyProduced } : {}),
        qtyProduced: targetOutput.actualQtyProduced,
        rejectQty: targetOutput.rejectQty,
        wasteQty: targetOutput.wasteQty,
        yieldPercent: targetOutput.yieldPercent,
        batchLotNumber: targetOutput.batchLotNumber,
        expiryDate: targetOutput.expiryDate,
        stage: 'done',
        state: computeMoState('done', []),
        validatedByUserId: ctx.actorUserId ?? userId,
        validatedAt: new Date(),
        completedAt: new Date(),
      })
      .where(eq(manufacturingOrders.id, mo.id))
      .returning();

    // Auto-create mandatory FG Receipt Transfer for Warehouse FG handover (Owner stays Trading!)
    const [existingTransfer] = await tx
      .select()
      .from(fgReceiptTransfers)
      .where(
        and(
          eq(fgReceiptTransfers.moId, mo.id),
          eq(fgReceiptTransfers.productionOutputId, targetOutput.id)
        )
      )
      .limit(1);

    let fgTransfer = existingTransfer;
    if (!fgTransfer && actualFgQty > 0) {
      const transferNumber = await getNextCompanySequence(tx, shiCompanyId, 'FGT');
      const [createdTransfer] = await tx
        .insert(fgReceiptTransfers)
        .values({
          companyId: shiCompanyId,
          ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
          transferNumber,
          moId: mo.id,
          productionOutputId: targetOutput.id,
          productId: mo.productId,
          lotNumber: targetOutput.batchLotNumber,
          expiryDate: targetOutput.expiryDate,
          fromLocation: 'WH-SHI/FG-Production',
          toLocation: 'WH-SHI/FG',
          qtyExpected: targetOutput.actualQtyProduced,
          actualQtyReceived: '0.00',
          rejectQty: targetOutput.rejectQty,
          status: 'pending_warehouse',
          createdByUserId: ctx.actorUserId ?? userId,
          notes: `Serah terima FG Produksi ${mo.moNumber} → Gudang FG SHI (wajib konfirmasi Gudang)`,
        })
        .returning();
      fgTransfer = createdTransfer;
    }

    // Auto-create byproduct stock lots when BoM defines bom_byproducts (validate total cost_share_pct <= 100)
    if (actualFgQty > 0) {
      const byproductRows = await tx
        .select()
        .from(bomByproducts)
        .where(eq(bomByproducts.bomId, mo.bomId));
      if (byproductRows.length > 0) {
        validateByproductsCostShare(byproductRows);
        const batchBase = Math.max(
          1,
          Number(mo.bomBatchSizeSnapshot || bomForCheck?.batchSize || 1)
        );
        const bpScale = actualFgQty / batchBase;
        for (const bp of byproductRows) {
          const bpQty = Number((Number(bp.qtyPerBatch || 0) * bpScale).toFixed(3));
          if (bpQty <= 0) continue;
          const bpLotNo = `${targetOutput.batchLotNumber}-BP-${bp.id}`;
          const [insertedBpLot] = await tx
            .insert(stockLots)
            .values({
              userId,
              companyId: shiCompanyId,
              physicalCompanyId: shiCompanyId,
              ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
              ownershipType:
                (mo.ownerCompanyId ?? shiCompanyId) === shiCompanyId ? 'shi_owned' : 'trading_owned',
              stockStatus: 'available',
              productId: bp.productId,
              lotNumber: bpLotNo,
              warehouseLocation: 'WH-SHI/FG',
              ownerPartnerId: mo.clientId,
              qtyOnHand: bpQty.toFixed(2),
              qtyReserved: '0.00',
              expiryDate: targetOutput.expiryDate,
              qcStatus: 'passed',
            })
            .returning();

          await tx.insert(stockMoves).values({
            companyId: shiCompanyId,
            physicalCompanyId: shiCompanyId,
            ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
            productId: bp.productId,
            lotId: insertedBpLot.id,
            fromLocation: 'WH-SHI/Production',
            toLocation: 'WH-SHI/FG',
            qty: bpQty.toFixed(3),
            stockStatus: 'available',
            sourceDocType: 'production_byproduct',
            sourceDocId: mo.id,
            sourceDocNumber: mo.moNumber,
            actorUserId: ctx.actorUserId ?? userId,
            notes: `Byproduct MO ${mo.moNumber} (cost share ${Number(bp.costSharePct || 0).toFixed(2)}%)`,
          });
        }
      }
    }

    // Create Backorder MO for remaining qty when Leader/PPIC confirms partial backorder
    let backorderMo: typeof manufacturingOrders.$inferSelect | null = null;
    if (shouldCreateBackorder) {
      const backorderMoNumber = await getNextCompanySequence(tx, shiCompanyId, 'MO');
      const baseLot = normalizeBatchLot(mo.batchLotNumber).replace(/-BO\d+$/i, '');
      const requestedBoLot = validateBatchLotFormat(input?.backorderLotNumber, {
        required: false,
        label: 'Nomor Lot Backorder',
      });
      let backorderBatchLot: string;
      let nextBackorderSeq: number;
      if (requestedBoLot) {
        await assertUniqueBatchLot(tx, shiCompanyId, requestedBoLot, mo.productId);
        backorderBatchLot = requestedBoLot;
        nextBackorderSeq = Number(mo.backorderSequence || 0) + 1;
      } else {
        // Tahap 7: Backorder draft tidak mengarang lot; tetap kosong bila user belum mengisi manual.
        const generated = await generateUniqueBackorderLot(
          tx,
          shiCompanyId,
          mo.productId,
          '',
          Number(mo.backorderSequence || 0) + 1
        );
        backorderBatchLot = generated.batchLotNumber;
        nextBackorderSeq = generated.seq;
      }

      const [insertedBo] = await tx
        .insert(manufacturingOrders)
        .values({
          userId,
          companyId: shiCompanyId,
          ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
          moNumber: backorderMoNumber,
          salesOrderId: mo.salesOrderId,
          salesOrderLineId: mo.salesOrderLineId,
          splitSequence: (mo.splitSequence || 1) + 1,
          productId: mo.productId,
          bomId: mo.bomId,
          bomVersionSnapshot: mo.bomVersionSnapshot,
          bomBatchSizeSnapshot: mo.bomBatchSizeSnapshot,
          clientId: mo.clientId,
          qtyToProduce: remainingForBackorder.toFixed(2),
          qtyProduced: '0.00',
          batchLotNumber: backorderBatchLot,
          stage: 'draft',
          state: computeMoState('draft', []),
          materialStatus: 'checking',
          autoCreatedFromSo: false,
          parentMoId: mo.id,
          backorderSequence: nextBackorderSeq,
          planningNotes: `Backorder #${nextBackorderSeq} dari ${mo.moNumber} (sisa ${remainingForBackorder.toFixed(2)})`,
          qcNotes: mo.qcNotes,
          scheduledDate: mo.scheduledDate,
        })
        .returning();

      const [bom] = await tx
        .select()
        .from(boms)
        .where(eq(boms.id, mo.bomId))
        .limit(1);
      const bomLineRows = bom
        ? await tx.select().from(bomLines).where(eq(bomLines.bomId, bom.id))
        : [];

      const boItemsToPlan: Array<{
        componentId: number;
        supplySource: string;
        qtyRequired: number;
      }> = [];

      if (bom && bomLineRows.length > 0) {
        const batchBase = Math.max(
          1,
          Number(mo.bomBatchSizeSnapshot || bom.batchSize || 1)
        );
        const scale = remainingForBackorder / batchBase;
        for (const bl of bomLineRows) {
          const allowanceFactor = 1 + Math.max(0, Number(bl.allowancePct || 0)) / 100;
          const reqQty = Number((Number(bl.qtyPerBatch) * scale * allowanceFactor).toFixed(3));
          if (reqQty > 0) {
            boItemsToPlan.push({
              componentId: bl.componentId,
              supplySource: bl.supplySource,
              qtyRequired: reqQty,
            });
          }
        }
      } else {
        const ratio =
          originalQtyToProduce > 0 ? remainingForBackorder / originalQtyToProduce : 0;
        for (const mv of moves) {
          const reqQty = Number((Number(mv.qtyRequired || 0) * ratio).toFixed(3));
          if (reqQty > 0) {
            boItemsToPlan.push({
              componentId: mv.componentId,
              supplySource: mv.supplySource,
              qtyRequired: reqQty,
            });
          }
        }
      }

      const cmrCountRow = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(clientMaterialReceipts)
        .where(eq(clientMaterialReceipts.userId, userId));
      let boCmrSeq = (cmrCountRow[0]?.count || 0) + 1;
      const tradingBuyerId = mo.ownerCompanyId ?? shiCompanyId;
      let boHasPrShortage = false;
      let boHasClientShortage = false;
      const boPickingAllocations: Array<{
        componentId: number;
        lotId: number;
        lotNumber: string;
        expiryDate: string | null;
        fromLocation: string;
        qty: number;
      }> = [];

      for (const item of boItemsToPlan) {
        const [comp] = await tx
          .select()
          .from(products)
          .where(eq(products.id, item.componentId))
          .limit(1);

        const matchingLots = await getAvailableLotsForComponent(
          tx,
          userId,
          item.componentId,
          item.supplySource,
          mo.clientId,
          mo.ownerCompanyId ?? null,
          shiCompanyId,
          true
        );
        const totalAvailable = Number(
          matchingLots
            .reduce(
              (sum, lot) => sum + Math.max(0, Number(lot.qtyOnHand) - Number(lot.qtyReserved)),
              0
            )
            .toFixed(3)
        );
        const toReserve = Number(Math.min(totalAvailable, item.qtyRequired).toFixed(3));
        const { primaryLotId, reserved, allocations } =
          toReserve > 0
            ? await reserveFromLots(tx, matchingLots, toReserve)
            : { primaryLotId: null, reserved: 0, allocations: [] };

        for (const alloc of allocations) {
          boPickingAllocations.push({
            componentId: item.componentId,
            lotId: alloc.lotId,
            lotNumber: alloc.lotNumber,
            expiryDate: alloc.expiryDate,
            fromLocation: alloc.fromLocation,
            qty: alloc.qty,
          });
        }

        const shortage = Number(Math.max(0, item.qtyRequired - reserved).toFixed(3));
        if (shortage <= 0.001) {
          await tx.insert(moMaterialMoves).values({
            userId,
            companyId: shiCompanyId,
            ownerCompanyId: tradingBuyerId,
            moId: insertedBo.id,
            componentId: item.componentId,
            supplySource: item.supplySource,
            qtyRequired: item.qtyRequired.toFixed(3),
            qtyAvailable: totalAvailable.toFixed(3),
            qtyReserved: reserved.toFixed(3),
            qtyConsumed: '0.000',
            lotId: primaryLotId,
            status: 'ready',
          });
        } else if (item.supplySource === 'client_provided') {
          boHasClientShortage = true;
          await tx.insert(moMaterialMoves).values({
            userId,
            companyId: shiCompanyId,
            ownerCompanyId: tradingBuyerId,
            moId: insertedBo.id,
            componentId: item.componentId,
            supplySource: item.supplySource,
            qtyRequired: item.qtyRequired.toFixed(3),
            qtyAvailable: totalAvailable.toFixed(3),
            qtyReserved: reserved.toFixed(3),
            qtyConsumed: '0.000',
            lotId: primaryLotId,
            status: 'shortage_client',
          });
          await tx.insert(clientMaterialReceipts).values({
            userId,
            companyId: shiCompanyId,
            ownerCompanyId: tradingBuyerId,
            receiptNumber: `CMR-2026-${String(boCmrSeq++).padStart(3, '0')}`,
            clientId: mo.clientId,
            sourceMoId: insertedBo.id,
            productId: item.componentId,
            qtyExpected: shortage.toFixed(2),
            qtyReceived: '0.00',
            lotNumber: null,
            expiryDate: null,
            state: 'waiting_client',
          });
        } else {
          boHasPrShortage = true;
          await tx.insert(moMaterialMoves).values({
            userId,
            companyId: shiCompanyId,
            ownerCompanyId: tradingBuyerId,
            moId: insertedBo.id,
            componentId: item.componentId,
            supplySource: item.supplySource,
            qtyRequired: item.qtyRequired.toFixed(3),
            qtyAvailable: totalAvailable.toFixed(3),
            qtyReserved: reserved.toFixed(3),
            qtyConsumed: '0.000',
            lotId: primaryLotId,
            status: 'shortage_pr',
          });
          const prNumber = await getNextCompanySequence(tx, shiCompanyId, 'PR');
          await tx.insert(purchaseRequests).values({
            userId,
            companyId: shiCompanyId,
            prNumber,
            componentId: item.componentId,
            componentName: comp?.name || `Komponen #${item.componentId}`,
            uom: comp?.uom || 'Kg',
            requiredQty: item.qtyRequired.toFixed(3),
            availableQty: totalAvailable.toFixed(3),
            reservedQty: reserved.toFixed(3),
            shortageQty: shortage.toFixed(3),
            tradingOwnerId: tradingBuyerId,
            buyerCompanyId: tradingBuyerId,
            physicalCompanyId: shiCompanyId,
            salesOrderId: mo.salesOrderId,
            sourceMoId: insertedBo.id,
            requiredDate: mo.scheduledDate,
            approvalStatus: 'pending_approval',
            notes: `Kekurangan bahan baku Backorder MO ${backorderMoNumber} (induk ${mo.moNumber})`,
          });
        }
      }

      if (boPickingAllocations.length > 0) {
        const pickNumber = await getNextCompanySequence(tx, shiCompanyId, 'PICK');
        const [pickingReq] = await tx
          .insert(componentPickingRequests)
          .values({
            companyId: shiCompanyId,
            pickNumber,
            salesOrderId: mo.salesOrderId,
            moId: insertedBo.id,
            ownerCompanyId: tradingBuyerId,
            status: 'waiting_warehouse',
            notes: `Picking komponen Backorder MO ${backorderMoNumber} (induk ${mo.moNumber})`,
          })
          .returning();

        await tx.insert(componentPickingLines).values(
          boPickingAllocations.map((alloc) => ({
            pickingRequestId: pickingReq.id,
            componentId: alloc.componentId,
            lotId: alloc.lotId,
            lotNumber: alloc.lotNumber,
            expiryDate: alloc.expiryDate,
            fromLocation: alloc.fromLocation,
            toLocation: 'WH-SHI/Production',
            qtyRequested: alloc.qty.toFixed(3),
            qtyPickedActual: '0.000',
            qtyReceivedProduction: '0.000',
          }))
        );
      }

      let boMaterialStatus = boPickingAllocations.length > 0 ? 'waiting_picking' : 'ready';
      if (boHasPrShortage && boHasClientShortage) boMaterialStatus = 'waiting_both';
      else if (boHasPrShortage) boMaterialStatus = 'waiting_pr';
      else if (boHasClientShortage) boMaterialStatus = 'waiting_client_material';

      const [finalBo] = await tx
        .update(manufacturingOrders)
        .set({ materialStatus: boMaterialStatus })
        .where(eq(manufacturingOrders.id, insertedBo.id))
        .returning();
      backorderMo = finalBo;

      await writeAuditLog(tx, {
        companyId: shiCompanyId,
        userId: ctx.actorUserId ?? userId,
        action: 'create_mo_backorder',
        entityType: 'manufacturing_order',
        entityId: insertedBo.id,
        summary: `Membuat Backorder ${backorderMoNumber} (sisa=${remainingForBackorder.toFixed(2)}) dari MO partial ${mo.moNumber}`,
        afterJson: JSON.stringify({
          backorderMoNumber,
          parentMoId: mo.id,
          parentMoNumber: mo.moNumber,
          qtyToProduce: remainingForBackorder.toFixed(2),
          stage: 'draft',
          materialStatus: boMaterialStatus,
          ownerCompanyId: mo.ownerCompanyId,
        }),
      });
    }

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'validate_mo_completion',
      entityType: 'manufacturing_order',
      entityId: mo.id,
      summary: `Leader/PPIC menyelesaikan ${mo.moNumber} (hasil=${targetOutput.actualQtyProduced}, FG staging=WH-SHI/FG-Production, FGT=${fgTransfer?.transferNumber || '-'}${backorderMo ? `, Backorder=${backorderMo.moNumber}` : remainingForBackorder > 0.001 ? ', partial tanpa backorder' : ''}${shortageItems.length > 0 ? ', dengan konfirmasi shortage' : ''})`,
      afterJson: JSON.stringify({
        moNumber: mo.moNumber,
        outputId: targetOutput.id,
        actualQtyProduced: targetOutput.actualQtyProduced,
        rejectQty: targetOutput.rejectQty,
        wasteQty: targetOutput.wasteQty,
        yieldPercent: targetOutput.yieldPercent,
        fgTransferNumber: fgTransfer?.transferNumber ?? null,
        ownerCompanyId: mo.ownerCompanyId,
        shortageConfirmed: shortageItems.length > 0,
        backorderMoId: backorderMo?.id ?? null,
        backorderMoNumber: backorderMo?.moNumber ?? null,
      }),
    });

    return {
      manufacturingOrder: updatedMo,
      productionOutput: targetOutput,
      fgTransfer,
      backorderMo,
    };
  });
}

export async function receiveFgTransfer(
  userId: number,
  transferId: number,
  input?: { actualQtyReceived?: number; expiryDate?: string | null; notes?: string },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.multiCompanyRequired', undefined, 'Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [transfer] = await tx
      .select()
      .from(fgReceiptTransfers)
      .where(
        and(
          eq(fgReceiptTransfers.id, transferId),
          eq(fgReceiptTransfers.companyId, shiCompanyId)
        )
      )
      .for('update');
    if (!transfer) throw appError('err.receipt.fgTransferNotFound', undefined, 'Dokumen FG Receipt Transfer tidak ditemukan.');
    if (transfer.status === 'received') {
      throw appError(
        'err.receipt.fgTransferAlreadyReceived',
        { transferNumber: transfer.transferNumber },
        `Transfer FG ${transfer.transferNumber} sudah diterima di Gudang FG.`
      );
    }

    const qtyReceived =
      input?.actualQtyReceived !== undefined
        ? Math.max(0.01, Number(input.actualQtyReceived))
        : Number(transfer.qtyExpected);

    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(eq(manufacturingOrders.id, transfer.moId));
    if (!mo) throw appError('err.picking.relatedMoNotFound', undefined, 'Manufacturing Order terkait tidak ditemukan.');

    const normalizedLot = validateBatchLotFormat(transfer.lotNumber, {
      required: true,
      label: 'Nomor Lot',
    });
    const validatedExpiry = validateExpiryDate(
      input?.expiryDate ?? transfer.expiryDate ?? mo.expiryDate,
      normalizedLot,
      mo.scheduledDate || todayDate()
    );
    await assertConsistentLotExpiry(
      tx,
      shiCompanyId,
      transfer.productId,
      normalizedLot,
      validatedExpiry,
      mo.id
    );

    const [fgLoc] = await tx
      .select()
      .from(warehouseLocations)
      .where(
        and(
          eq(warehouseLocations.companyId, shiCompanyId),
          eq(warehouseLocations.code, 'WH-SHI/FG')
        )
      )
      .limit(1);

    // Consume staging lot from WH-SHI/FG-Production if present
    const [stagingLot] = await tx
      .select()
      .from(stockLots)
      .where(
        and(
          eq(stockLots.userId, userId),
          eq(stockLots.productId, transfer.productId),
          eq(stockLots.lotNumber, transfer.lotNumber),
          eq(stockLots.warehouseLocation, 'WH-SHI/FG-Production'),
          eq(stockLots.ownerCompanyId, transfer.ownerCompanyId)
        )
      )
      .for('update');

    if (stagingLot) {
      const nextStageQty = Math.max(0, Number(stagingLot.qtyOnHand) - qtyReceived);
      const nextStageRes = Math.max(0, Number(stagingLot.qtyReserved) - qtyReceived);
      await tx
        .update(stockLots)
        .set({
          qtyOnHand: nextStageQty.toFixed(2),
          qtyReserved: nextStageRes.toFixed(2),
        })
        .where(eq(stockLots.id, stagingLot.id));
    }

    // Upsert / create FG lot at WH-SHI/FG preserving ownerCompanyId = Trading
    const [existingLot] = await tx
      .select()
      .from(stockLots)
      .where(
        and(
          eq(stockLots.userId, userId),
          eq(stockLots.productId, transfer.productId),
          eq(stockLots.lotNumber, transfer.lotNumber),
          eq(stockLots.warehouseLocation, 'WH-SHI/FG'),
          eq(stockLots.ownerCompanyId, transfer.ownerCompanyId)
        )
      )
      .limit(1);

    let fgLot: typeof stockLots.$inferSelect;
    if (existingLot) {
      const nextQty = Number(existingLot.qtyOnHand) + qtyReceived;
      const [updatedLot] = await tx
        .update(stockLots)
        .set({ qtyOnHand: nextQty.toFixed(2), stockStatus: 'available', qcStatus: 'passed' })
        .where(eq(stockLots.id, existingLot.id))
        .returning();
      fgLot = updatedLot;
    } else {
      const [insertedLot] = await tx
        .insert(stockLots)
        .values({
          userId,
          companyId: shiCompanyId,
          physicalCompanyId: shiCompanyId,
          ownerCompanyId: transfer.ownerCompanyId,
          ownershipType: transfer.ownerCompanyId === shiCompanyId ? 'shi_owned' : 'trading_owned',
          warehouseId: fgLoc?.warehouseId ?? null,
          locationId: fgLoc?.id ?? null,
          stockStatus: 'available',
          productId: transfer.productId,
          lotNumber: transfer.lotNumber,
          warehouseLocation: 'WH-SHI/FG',
          ownerPartnerId: mo.clientId,
          qtyOnHand: qtyReceived.toFixed(2),
          qtyReserved: '0.00',
          expiryDate: validatedExpiry,
          qcStatus: 'passed',
        })
        .returning();
      fgLot = insertedLot;
    }

    await tx.insert(stockMoves).values({
      companyId: shiCompanyId,
      physicalCompanyId: shiCompanyId,
      ownerCompanyId: transfer.ownerCompanyId,
      productId: transfer.productId,
      lotId: fgLot.id,
      fromLocation: transfer.fromLocation || 'WH-SHI/FG-Production',
      toLocation: transfer.toLocation || 'WH-SHI/FG',
      qty: qtyReceived.toFixed(3),
      stockStatus: 'available',
      sourceDocType: 'fg_receipt_transfer',
      sourceDocId: transfer.id,
      sourceDocNumber: transfer.transferNumber,
      actorUserId: ctx.actorUserId ?? userId,
      notes: `Serah terima FG ${mo.moNumber} diterima Gudang ke WH-SHI/FG (owner Trading #${transfer.ownerCompanyId})`,
    });

    const [updatedTransfer] = await tx
      .update(fgReceiptTransfers)
      .set({
        actualQtyReceived: qtyReceived.toFixed(2),
        status: 'received',
        receivedByUserId: ctx.actorUserId ?? userId,
        receivedAt: new Date(),
        ...(input?.notes ? { notes: input.notes.trim() } : {}),
      })
      .where(eq(fgReceiptTransfers.id, transfer.id))
      .returning();

    const [updatedMo] = await tx
      .update(manufacturingOrders)
      .set({
        stage: 'done',
        completedAt: mo.completedAt ?? new Date(),
      })
      .where(eq(manufacturingOrders.id, mo.id))
      .returning();

    // Update linked SO state -> 'ready' when all non-cancelled MOs are done AND all FG transfers received
    if (mo.salesOrderId) {
      const siblingMos = await tx
        .select()
        .from(manufacturingOrders)
        .where(
          and(
            eq(manufacturingOrders.salesOrderId, mo.salesOrderId),
            sql`${manufacturingOrders.stage} <> 'cancelled'`
          )
        );
      const siblingMoIds = siblingMos.map((m) => m.id);
      const pendingFgHandovers =
        siblingMoIds.length > 0
          ? await tx
              .select({ id: fgReceiptTransfers.id })
              .from(fgReceiptTransfers)
              .where(
                and(
                  inArray(fgReceiptTransfers.moId, siblingMoIds),
                  eq(fgReceiptTransfers.status, 'pending_warehouse')
                )
              )
              .limit(1)
          : [];
      const allDone =
        siblingMos.length > 0 &&
        siblingMos.every((m) => m.stage === 'done') &&
        pendingFgHandovers.length === 0;
      if (allDone) {
        const [linkedSo] = await tx
          .select()
          .from(salesOrders)
          .where(eq(salesOrders.id, mo.salesOrderId));
        if (linkedSo && (linkedSo.state === 'in_production' || linkedSo.state === 'confirmed')) {
          await tx
            .update(salesOrders)
            .set({ state: 'ready' })
            .where(eq(salesOrders.id, linkedSo.id));
        }
      }
    }

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'receive_fg_transfer',
      entityType: 'fg_receipt_transfer',
      entityId: transfer.id,
      summary: `Gudang SHI menerima FG ${transfer.transferNumber} (${qtyReceived} unit lot ${transfer.lotNumber}, owner Trading #${transfer.ownerCompanyId})`,
      afterJson: JSON.stringify({
        transferNumber: transfer.transferNumber,
        lotId: fgLot.id,
        lotNumber: fgLot.lotNumber,
        qtyReceived,
        ownerCompanyId: transfer.ownerCompanyId,
        warehouseLocation: 'WH-SHI/FG',
      }),
    });

    return { fgTransfer: updatedTransfer, stockLot: fgLot, manufacturingOrder: updatedMo };
  });
}

export async function createMaterialReturn(
  userId: number,
  input: {
    moId: number;
    pickingRequestId?: number | null;
    notes?: string;
    lines: Array<{
      componentId: number;
      lotId?: number | null;
      lotNumber?: string | null;
      qtyReturned: number;
      conditionStatus?: 'good' | 'damaged';
      notes?: string;
    }>;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.multiCompanyRequired', undefined, 'Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(and(eq(manufacturingOrders.id, input.moId), eq(manufacturingOrders.companyId, shiCompanyId)));
    if (!mo) throw appError('err.mo.notFound', undefined, 'Manufacturing Order tidak ditemukan.');

    const cleanLines = (input.lines || []).filter((l) => Number(l.qtyReturned) > 0);
    if (cleanLines.length === 0) {
      throw appError('err.return.materialMinOneLine', undefined, 'Minimal 1 baris sisa komponen dengan kuantitas > 0 wajib diisi.');
    }

    const moves = await tx.select().from(moMaterialMoves).where(eq(moMaterialMoves.moId, mo.id));
    for (const line of cleanLines) {
      const move = moves.find((m) => m.componentId === line.componentId);
      if (move) {
        const picked = Number(move.qtyPicked || 0);
        const alreadyReturned = Number(move.qtyReturned || 0);
        if (picked > 0 && alreadyReturned + Number(line.qtyReturned) > picked + 0.001) {
          const remaining = Math.max(0, picked - alreadyReturned);
          throw appError(
            'err.return.materialQtyExceedsPicked',
            { compId: line.componentId, remaining },
            `Qty retur komponen #${line.componentId} melebihi sisa yang dipick (sisa max ${remaining}).`
          );
        }
      }
    }

    const returnNumber = await getNextCompanySequence(tx, shiCompanyId, 'RET');
    const [created] = await tx
      .insert(materialReturns)
      .values({
        companyId: shiCompanyId,
        ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
        returnNumber,
        moId: mo.id,
        pickingRequestId: input.pickingRequestId ?? null,
        fromLocation: 'WH-SHI/Production',
        toLocation: 'WH-SHI/RM',
        status: 'requested',
        requestedByUserId: ctx.actorUserId ?? userId,
        requestedAt: new Date(),
        notes: input.notes?.trim() || null,
      })
      .returning();

    await tx.insert(materialReturnLines).values(
      cleanLines.map((l) => ({
        materialReturnId: created.id,
        componentId: l.componentId,
        lotId: l.lotId ?? null,
        lotNumber: l.lotNumber?.trim() || null,
        qtyReturned: Number(l.qtyReturned).toFixed(3),
        conditionStatus: l.conditionStatus === 'damaged' ? 'damaged' : 'good',
        notes: l.notes?.trim() || null,
      }))
    );

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'create_material_return',
      entityType: 'material_return',
      entityId: created.id,
      summary: `Mengajukan Material Return ${created.returnNumber} untuk ${mo.moNumber}`,
    });

    return created;
  });
}

export async function receiveMaterialReturn(
  userId: number,
  returnId: number,
  notes?: string,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.multiCompanyRequired', undefined, 'Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [mr] = await tx
      .select()
      .from(materialReturns)
      .where(and(eq(materialReturns.id, returnId), eq(materialReturns.companyId, shiCompanyId)))
      .for('update');
    if (!mr) throw appError('err.return.materialNotFound', undefined, 'Dokumen Material Return tidak ditemukan.');
    if (mr.status !== 'requested') {
      throw appError(
        'err.return.materialInvalidState',
        { returnNumber: mr.returnNumber, status: mr.status },
        `Material Return ${mr.returnNumber} berstatus "${mr.status}".`
      );
    }

    const lines = await tx
      .select()
      .from(materialReturnLines)
      .where(eq(materialReturnLines.materialReturnId, mr.id));

    const [rmLoc] = await tx
      .select()
      .from(warehouseLocations)
      .where(
        and(
          eq(warehouseLocations.companyId, shiCompanyId),
          eq(warehouseLocations.code, 'WH-SHI/RM')
        )
      )
      .limit(1);

    for (const line of lines) {
      const qtyRet = Number(line.qtyReturned);
      const isGood = line.conditionStatus !== 'damaged';
      const targetLocation = isGood ? 'WH-SHI/RM' : 'WH-SHI/Scrap';
      let targetLotId = line.lotId;

      if (isGood && targetLotId) {
        const [origLot] = await tx
          .select()
          .from(stockLots)
          .where(eq(stockLots.id, targetLotId))
          .for('update');
        if (origLot) {
          const nextQty = Number(origLot.qtyOnHand) + qtyRet;
          await tx
            .update(stockLots)
            .set({
              qtyOnHand: nextQty.toFixed(2),
              stockStatus: 'available',
            })
            .where(eq(stockLots.id, origLot.id));
        } else {
          targetLotId = null;
        }
      }

      if (isGood && !targetLotId) {
        const retLotNumber = normalizeBatchLot(line.lotNumber) || `RET-${mr.returnNumber}-${line.componentId}`;
        const [matchedExisting] = await tx
          .select({ expiryDate: stockLots.expiryDate })
          .from(stockLots)
          .where(
            and(
              eq(stockLots.companyId, shiCompanyId),
              eq(stockLots.productId, line.componentId),
              sql`upper(btrim(${stockLots.lotNumber})) = ${retLotNumber}`
            )
          )
          .limit(1);
        const [newLot] = await tx
          .insert(stockLots)
          .values({
            userId,
            companyId: shiCompanyId,
            physicalCompanyId: shiCompanyId,
            ownerCompanyId: mr.ownerCompanyId,
            ownershipType: mr.ownerCompanyId === shiCompanyId ? 'shi_owned' : 'trading_owned',
            warehouseId: rmLoc?.warehouseId ?? null,
            locationId: rmLoc?.id ?? null,
            stockStatus: 'available',
            productId: line.componentId,
            lotNumber: retLotNumber,
            warehouseLocation: 'WH-SHI/RM',
            qtyOnHand: qtyRet.toFixed(2),
            qtyReserved: '0.00',
            expiryDate: matchedExisting?.expiryDate || null,
            qcStatus: 'passed',
          })
          .returning();
        targetLotId = newLot.id;
      }

      // Update moMaterialMoves.qtyReturned
      const [moMove] = await tx
        .select()
        .from(moMaterialMoves)
        .where(
          and(
            eq(moMaterialMoves.moId, mr.moId),
            eq(moMaterialMoves.componentId, line.componentId)
          )
        )
        .limit(1);
      if (moMove) {
        const nextRet = Number((Number(moMove.qtyReturned || 0) + qtyRet).toFixed(3));
        const nextConsumed = Number(
          Math.max(0, Number(moMove.qtyPicked || moMove.qtyConsumed || 0) - nextRet).toFixed(3)
        );
        await tx
          .update(moMaterialMoves)
          .set({
            qtyReturned: nextRet.toFixed(3),
            ...(moMove.status === 'consumed' ? { qtyConsumed: nextConsumed.toFixed(3) } : {}),
          })
          .where(eq(moMaterialMoves.id, moMove.id));
      }

      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: mr.ownerCompanyId,
        productId: line.componentId,
        lotId: targetLotId,
        fromLocation: 'WH-SHI/Production',
        toLocation: targetLocation,
        qty: qtyRet.toFixed(3),
        stockStatus: isGood ? 'available' : 'rejected',
        sourceDocType: 'material_return',
        sourceDocId: mr.id,
        sourceDocNumber: mr.returnNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Retur sisa komponen MO #${mr.moId} (${line.conditionStatus})`,
      });
    }

    const [updated] = await tx
      .update(materialReturns)
      .set({
        status: 'received_by_warehouse',
        receivedByUserId: ctx.actorUserId ?? userId,
        receivedAt: new Date(),
        ...(notes ? { notes: notes.trim() } : {}),
      })
      .where(eq(materialReturns.id, mr.id))
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'receive_material_return',
      entityType: 'material_return',
      entityId: mr.id,
      summary: `Gudang SHI menerima Material Return ${mr.returnNumber} kembali ke WH-SHI/RM (owner Trading #${mr.ownerCompanyId})`,
    });

    return updated;
  });
}

export async function cancelManufacturingOrder(
  userId: number,
  moId: number,
  reason?: string,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(and(eq(manufacturingOrders.id, moId), eq(manufacturingOrders.companyId, shiCompanyId)))
      .for('update');
    if (!mo) throw new Error('Manufacturing Order tidak ditemukan.');
    if (mo.stage !== 'draft' && mo.stage !== 'material_check') {
      throw new Error('Hanya MO pada tahap Draft atau Cek Bahan sebelum produksi yang dapat dibatalkan.');
    }

    const pickings = await tx
      .select()
      .from(componentPickingRequests)
      .where(eq(componentPickingRequests.moId, mo.id));
    if (
      pickings.some(
        (p) =>
          p.status === 'picked_by_warehouse' ||
          p.status === 'received_by_production' ||
          p.status === 'done'
      )
    ) {
      throw new Error('Komponen sudah dipick dari gudang. Gunakan Material Return terlebih dahulu.');
    }

    const moves = await tx.select().from(moMaterialMoves).where(eq(moMaterialMoves.moId, mo.id));
    for (const m of moves) {
      const reservedQty = Number(m.qtyReserved || 0);
      if (reservedQty > 0 && m.lotId) {
        const [lot] = await tx.select().from(stockLots).where(eq(stockLots.id, m.lotId));
        if (lot) {
          const nextRes = Math.max(0, Number(lot.qtyReserved) - reservedQty);
          await tx
            .update(stockLots)
            .set({ qtyReserved: nextRes.toFixed(2) })
            .where(eq(stockLots.id, lot.id));
        }
      }
      await tx
        .update(moMaterialMoves)
        .set({ qtyReserved: '0.000', status: 'cancelled' })
        .where(eq(moMaterialMoves.id, m.id));
    }

    await tx
      .update(componentPickingRequests)
      .set({ status: 'cancelled' })
      .where(eq(componentPickingRequests.moId, mo.id));

    await tx
      .update(purchaseRequests)
      .set({ approvalStatus: 'cancelled' })
      .where(
        and(
          eq(purchaseRequests.sourceMoId, mo.id),
          sql`${purchaseRequests.approvalStatus} IN ('draft', 'pending_approval')`
        )
      );

    await tx
      .update(moWorkorders)
      .set({ state: 'cancel', startedAt: null })
      .where(and(eq(moWorkorders.moId, mo.id), sql`${moWorkorders.state} <> 'done'`));

    const [updated] = await tx
      .update(manufacturingOrders)
      .set({
        stage: 'cancelled',
        state: computeMoState('cancelled', []),
        qcNotes: reason?.trim() || mo.qcNotes,
      })
      .where(eq(manufacturingOrders.id, mo.id))
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'cancel_mo',
      entityType: 'manufacturing_order',
      entityId: mo.id,
      summary: `Membatalkan MO ${mo.moNumber}`,
    });

    return updated;
  });
}

export async function updateMoConsumption(
  userId: number,
  moId: number,
  input: {
    qtyProduced?: number;
    moves: Array<{ moveId: number; qtyConsumed: number }>;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError(
      'err.common.multiCompanyRequired',
      undefined,
      'Skema Multi-Company & konteks perusahaan aktif diperlukan.'
    );
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(and(eq(manufacturingOrders.id, moId), eq(manufacturingOrders.companyId, shiCompanyId)))
      .for('update');
    if (!mo) {
      throw appError('err.mo.notFound', undefined, 'Manufacturing Order tidak ditemukan.');
    }
    if (mo.stage === 'cancelled' || mo.stage === 'done') {
      throw appError(
        'err.mo.consumptionBlockedByStage',
        { moNumber: mo.moNumber, stage: mo.stage },
        `MO ${mo.moNumber} berstatus "${mo.stage}" dan tidak dapat diubah konsumsinya.`
      );
    }

    const existingMoves = await tx
      .select()
      .from(moMaterialMoves)
      .where(eq(moMaterialMoves.moId, mo.id));
    const moveIds = new Set(existingMoves.map((m) => m.id));

    for (const item of input.moves || []) {
      const mId = Number(item.moveId);
      const qtyVal = Number(item.qtyConsumed);
      if (!moveIds.has(mId) || !Number.isFinite(qtyVal) || qtyVal < 0) continue;
      await tx
        .update(moMaterialMoves)
        .set({ qtyConsumed: qtyVal.toFixed(3) })
        .where(eq(moMaterialMoves.id, mId));
    }

    let updatedMo = mo;
    if (
      input.qtyProduced !== undefined &&
      Number.isFinite(Number(input.qtyProduced)) &&
      Number(input.qtyProduced) >= 0
    ) {
      const nextQtyProduced = Math.max(0, Number(input.qtyProduced));
      const plannedQty = Math.max(1, Number(mo.qtyToProduce || 1));
      const yieldPct = Number(((nextQtyProduced / plannedQty) * 100).toFixed(2));
      const [savedMo] = await tx
        .update(manufacturingOrders)
        .set({
          qtyProduced: nextQtyProduced.toFixed(2),
          yieldPercent: nextQtyProduced > 0 ? yieldPct.toFixed(2) : null,
        })
        .where(eq(manufacturingOrders.id, mo.id))
        .returning();
      if (savedMo) updatedMo = savedMo;
    }

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'update_mo_consumption',
      entityType: 'manufacturing_order',
      entityId: mo.id,
      summary: `Memperbarui kuantitas proses (${updatedMo.qtyProduced}) & konsumsi aktual bahan pada ${mo.moNumber}`,
      afterJson: JSON.stringify({
        qtyProduced: updatedMo.qtyProduced,
        updatedMovesCount: (input.moves || []).length,
      }),
    });

    return updatedMo;
  });
}

export async function addManualMoComponentLine(
  userId: number,
  moId: number,
  input: {
    componentId: number;
    qtyRequired: number;
    qtyConsumed?: number;
    supplySource?: 'factory_stock' | 'client_provided' | 'trading_owned' | string;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const shiCompanyId = ctx.companyId;
  const componentId = Number(input.componentId);
  const qtyRequired = Number(input.qtyRequired);
  const qtyConsumed = Math.max(0, Number(input.qtyConsumed ?? 0));
  if (!Number.isInteger(componentId) || componentId <= 0) {
    throw new Error('Produk/komponen wajib dipilih.');
  }
  if (!Number.isFinite(qtyRequired) || qtyRequired <= 0) {
    throw new Error('Target konsumsi (qtyRequired) harus lebih besar dari 0.');
  }

  return await db.transaction(async (tx) => {
    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(and(eq(manufacturingOrders.id, moId), eq(manufacturingOrders.companyId, shiCompanyId)))
      .for('update');
    if (!mo) throw new Error('Manufacturing Order tidak ditemukan.');
    if (mo.stage === 'cancelled' || mo.stage === 'done') {
      throw new Error(`MO ${mo.moNumber} berstatus "${mo.stage}" dan tidak dapat ditambah komponen.`);
    }

    const [product] = await tx.select().from(products).where(eq(products.id, componentId)).limit(1);
    if (!product) throw new Error('Komponen/produk tidak ditemukan.');

    const supplySource =
      input.supplySource === 'client_provided' ||
      input.supplySource === 'trading_owned' ||
      input.supplySource === 'factory_stock'
        ? input.supplySource
        : product.ownership === 'client_consigned'
          ? 'client_provided'
          : product.ownership === 'trading_owned'
            ? 'trading_owned'
            : 'factory_stock';

    // Check available stock in active warehouse without modifying master BoM
    const candidateLots = await tx
      .select()
      .from(stockLots)
      .where(
        and(
          eq(stockLots.companyId, shiCompanyId),
          eq(stockLots.productId, componentId),
          eq(stockLots.qcStatus, 'passed'),
          eq(stockLots.stockStatus, 'available')
        )
      )
      .orderBy(asc(stockLots.expiryDate), asc(stockLots.id));

    let totalAvailable = 0;
    let firstLotId: number | null = null;
    for (const lot of candidateLots) {
      const free = Math.max(0, Number(lot.qtyOnHand) - Number(lot.qtyReserved));
      if (free > 0 && firstLotId === null) firstLotId = lot.id;
      totalAvailable += free;
    }

    const status =
      totalAvailable + 0.0001 >= qtyRequired
        ? 'ready'
        : supplySource === 'client_provided'
          ? 'shortage_client'
          : 'shortage_pr';

    const [createdMove] = await tx
      .insert(moMaterialMoves)
      .values({
        userId: mo.userId,
        companyId: shiCompanyId,
        ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
        moId: mo.id,
        componentId,
        supplySource,
        qtyRequired: qtyRequired.toFixed(3),
        qtyAvailable: totalAvailable.toFixed(3),
        qtyReserved: Math.min(totalAvailable, qtyRequired).toFixed(3),
        qtyPicked: '0.000',
        qtyConsumed: qtyConsumed.toFixed(3),
        qtyReturned: '0.000',
        lotId: firstLotId,
        status,
      })
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'add_manual_mo_component',
      entityType: 'manufacturing_order',
      entityId: mo.id,
      summary: `Menambahkan komponen manual/opsional ${product.sku || ''} ${product.name} (${qtyRequired} ${product.uom}) ke ${mo.moNumber} (tanpa mengubah BoM)`,
      afterJson: JSON.stringify({
        moveId: createdMove.id,
        componentId,
        qtyRequired,
        qtyConsumed,
        supplySource,
      }),
    });

    return createdMove;
  });
}

// ============================================================================
// STEP 5: GOODS RECEIPT -> KARANTINA -> QC INCOMING -> REJECT -> RETUR VENDOR
// ============================================================================

export async function createGoodsReceipt(
  userId: number,
  input: {
    poId: number;
    vendorDeliveryNote?: string | null;
    receivedDate?: string;
    notes?: string | null;
    createQcForm?: boolean;
    lines?: Array<{
      poLineId?: number | null;
      productId: number;
      qtyReceived: number;
      lotNumber?: string | null;
      expiryDate?: string | null;
      notes?: string | null;
    }>;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.shiMultiCompanyRequired', undefined, 'Skema Multi-Company & konteks perusahaan aktif PT SHI diperlukan.');
  }
  if (ctx.companyRole !== 'manufacturer_maklon') {
    throw appError('err.receipt.grOnlyShi', undefined, 'Hanya Gudang PT SHI yang berwenang mencatat Goods Receipt fisik.');
  }
  const shiCompanyId = ctx.companyId;

  return await db.transaction(async (tx) => {
    const [po] = await tx
      .select()
      .from(purchaseOrders)
      .where(
        and(
          eq(purchaseOrders.id, input.poId),
          eq(purchaseOrders.userId, userId),
          or(
            eq(purchaseOrders.physicalCompanyId, shiCompanyId),
            eq(purchaseOrders.companyId, shiCompanyId)
          )
        )
      )
      .for('update');

    if (!po) {
      throw appError('err.receipt.grPoNotFound', undefined, 'Purchase Order tidak ditemukan atau tidak ditujukan ke Gudang PT SHI.');
    }
    if (po.poScope === 'intercompany_maklon') {
      throw appError(
        'err.receipt.grIntercompanyBlocked',
        undefined,
        'PO Jasa Maklon antar perusahaan tidak diterima sebagai stok bahan baku. Buat SO Jasa Maklon SHI sebagai gantinya.'
      );
    }
    if (po.state === 'draft' || po.state === 'rfq' || po.state === 'cancelled') {
      throw appError(
        'err.receipt.grPoStateBlocked',
        { poNumber: po.poNumber, state: po.state },
        `PO ${po.poNumber} berstatus "${po.state}". Konfirmasi PO (Ordered) terlebih dahulu sebelum mencatat Goods Receipt.`
      );
    }

    const poLines = await tx
      .select()
      .from(purchaseOrderLines)
      .where(eq(purchaseOrderLines.purchaseOrderId, po.id))
      .orderBy(asc(purchaseOrderLines.lineOrder), asc(purchaseOrderLines.id));

    const existingGrRows = await tx
      .select({ id: goodsReceipts.id })
      .from(goodsReceipts)
      .where(eq(goodsReceipts.poId, po.id));
    const existingGrIds = existingGrRows.map((g) => g.id);
    const prevGrLines =
      existingGrIds.length > 0
        ? await tx
            .select()
            .from(goodsReceiptLines)
            .where(inArray(goodsReceiptLines.goodsReceiptId, existingGrIds))
        : [];

    const receivedByPoLineId = new Map<number, number>();
    const receivedByProductId = new Map<number, number>();
    for (const prev of prevGrLines) {
      const q = Number(prev.qtyReceived || 0);
      if (prev.poLineId) {
        receivedByPoLineId.set(prev.poLineId, (receivedByPoLineId.get(prev.poLineId) || 0) + q);
      }
      receivedByProductId.set(prev.productId, (receivedByProductId.get(prev.productId) || 0) + q);
    }

    const orderedBase: Array<{
      poLineId: number | null;
      productId: number;
      qtyOrdered: number;
      uom: string;
    }> =
      poLines.filter((l) => l.productId && Number(l.qtyOrdered) > 0).length > 0
        ? poLines
            .filter((l) => l.productId && Number(l.qtyOrdered) > 0)
            .map((l) => ({
              poLineId: l.id,
              productId: l.productId!,
              qtyOrdered: Number(l.qtyOrdered),
              uom: l.uom || 'Unit',
            }))
        : po.productId && Number(po.qty) > 0
          ? [{ poLineId: null, productId: po.productId, qtyOrdered: Number(po.qty), uom: 'Unit' }]
          : [];

    if (orderedBase.length === 0) {
      throw appError(
        'err.receipt.grPoNoLines',
        { poNumber: po.poNumber },
        `PO ${po.poNumber} tidak memiliki baris produk yang dapat diterima.`
      );
    }

    const resolvedInputLines: Array<{
      poLineId: number | null;
      productId: number;
      qtyOrderedRef: number;
      qtyReceived: number;
      uom: string;
      lotNumber?: string | null;
      expiryDate?: string | null;
      notes?: string | null;
    }> = [];

    if (input.lines && input.lines.length > 0) {
      for (const line of input.lines) {
        const qtyRec = Number(line.qtyReceived || 0);
        if (qtyRec <= 0) continue;
        const matched =
          (line.poLineId
            ? orderedBase.find((b) => b.poLineId === line.poLineId)
            : orderedBase.find((b) => b.productId === line.productId)) || null;
        if (!matched) {
          throw appError(
            'err.receipt.grProductNotInPo',
            { productId: line.productId, poNumber: po.poNumber },
            `Produk #${line.productId} tidak terdaftar pada PO ${po.poNumber}.`
          );
        }
        const prevQty = matched.poLineId
          ? receivedByPoLineId.get(matched.poLineId) || 0
          : receivedByProductId.get(matched.productId) || 0;
        const remaining = Math.max(0, Number((matched.qtyOrdered - prevQty).toFixed(3)));
        if (qtyRec > remaining + 0.001) {
          throw appError(
            'err.receipt.grQtyExceedsRemaining',
            { qtyRec, remaining, productId: matched.productId },
            `Qty diterima (${qtyRec}) melebihi sisa qty PO (${remaining}) untuk produk #${matched.productId}.`
          );
        }
        resolvedInputLines.push({
          poLineId: matched.poLineId,
          productId: matched.productId,
          qtyOrderedRef: matched.qtyOrdered,
          qtyReceived: Number(qtyRec.toFixed(3)),
          uom: matched.uom,
          lotNumber: line.lotNumber,
          expiryDate: line.expiryDate,
          notes: line.notes,
        });
      }
    } else {
      for (const base of orderedBase) {
        const prevQty = base.poLineId
          ? receivedByPoLineId.get(base.poLineId) || 0
          : receivedByProductId.get(base.productId) || 0;
        const remaining = Math.max(0, Number((base.qtyOrdered - prevQty).toFixed(3)));
        if (remaining > 0.001) {
          resolvedInputLines.push({
            poLineId: base.poLineId,
            productId: base.productId,
            qtyOrderedRef: base.qtyOrdered,
            qtyReceived: remaining,
            uom: base.uom,
          });
        }
      }
    }

    if (resolvedInputLines.length === 0) {
      throw appError(
        'err.receipt.grAllAlreadyReceived',
        { poNumber: po.poNumber },
        `Seluruh item pada PO ${po.poNumber} sudah pernah dibuatkan Goods Receipt.`
      );
    }

    const [quarantineLoc] = await tx
      .select()
      .from(warehouseLocations)
      .where(
        and(
          eq(warehouseLocations.companyId, shiCompanyId),
          eq(warehouseLocations.code, 'WH-SHI/Quarantine')
        )
      )
      .limit(1);

    const ownerCoId = po.ownerCompanyId ?? po.buyerCompanyId ?? po.companyId ?? shiCompanyId;
    const grNumber = await getNextCompanySequence(tx, shiCompanyId, 'GR');
    const shouldCreateQc = Boolean(input.createQcForm);

    const [createdGr] = await tx
      .insert(goodsReceipts)
      .values({
        companyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        poId: po.id,
        supplierId: po.supplierId,
        grNumber,
        vendorDeliveryNote: input.vendorDeliveryNote?.trim() || null,
        receivedDate: input.receivedDate?.trim() || todayDate(),
        warehouseId: quarantineLoc?.warehouseId ?? po.deliveryWarehouseId ?? null,
        locationCode: 'WH-SHI/Quarantine',
        status: shouldCreateQc ? 'qc_pending' : 'quarantined',
        receivedByUserId: ctx.actorUserId ?? userId,
        notes: input.notes?.trim() || null,
      })
      .returning();

    const createdLines: Array<typeof goodsReceiptLines.$inferSelect> = [];
    const createdLots: Array<typeof stockLots.$inferSelect> = [];
    const createdQcForms: Array<typeof qcInspections.$inferSelect> = [];

    for (let idx = 0; idx < resolvedInputLines.length; idx += 1) {
      const line = resolvedInputLines[idx];
      const [prod] = await tx
        .select()
        .from(products)
        .where(eq(products.id, line.productId))
        .limit(1);

      const cleanLot = validateBatchLotFormat(line.lotNumber, {
        required: true,
        label: `Nomor Lot (${prod?.name || `Produk #${line.productId}`})`,
      });
      const cleanExpiry = validateExpiryDate(line.expiryDate, cleanLot);

      // Step 5: Incoming stock ALWAYS enters WH-SHI/Quarantine (NOT available, pending QC)
      // Ownership remains Trading (ownerCompanyId = TRD) while physical location is SHI
      const [insertedLot] = await tx
        .insert(stockLots)
        .values({
          userId,
          companyId: shiCompanyId,
          physicalCompanyId: shiCompanyId,
          ownerCompanyId: ownerCoId,
          ownershipType: ownerCoId !== shiCompanyId ? 'trading_owned' : 'shi_owned',
          warehouseId: quarantineLoc?.warehouseId ?? po.deliveryWarehouseId ?? null,
          locationId: quarantineLoc?.id ?? null,
          stockStatus: 'quarantine',
          sourceGrId: createdGr.id,
          productId: line.productId,
          lotNumber: cleanLot,
          warehouseLocation: 'WH-SHI/Quarantine',
          ownerPartnerId: null,
          qtyOnHand: line.qtyReceived.toFixed(2),
          qtyReserved: '0.00',
          expiryDate: cleanExpiry,
          qcStatus: 'pending',
        })
        .returning();

      const [insertedGrLine] = await tx
        .insert(goodsReceiptLines)
        .values({
          goodsReceiptId: createdGr.id,
          poLineId: line.poLineId,
          productId: line.productId,
          lotId: insertedLot.id,
          lotNumber: cleanLot,
          expiryDate: cleanExpiry,
          qtyOrderedRef: line.qtyOrderedRef.toFixed(3),
          qtyReceived: line.qtyReceived.toFixed(3),
          uom: prod?.uom || line.uom || 'Unit',
          notes: line.notes?.trim() || null,
        })
        .returning();

      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        productId: line.productId,
        lotId: insertedLot.id,
        fromLocation: 'Partner Locations/Vendors',
        toLocation: 'WH-SHI/Quarantine',
        qty: line.qtyReceived.toFixed(3),
        stockStatus: 'quarantine',
        sourceDocType: 'goods_receipt',
        sourceDocId: createdGr.id,
        sourceDocNumber: createdGr.grNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Goods Receipt ${createdGr.grNumber} (PO ${po.poNumber}) masuk Karantina lot ${cleanLot}`,
      });

      if (shouldCreateQc) {
        const inspNum = await getNextCompanySequence(tx, shiCompanyId, 'QC');
        const [qcRow] = await tx
          .insert(qcInspections)
          .values({
            companyId: shiCompanyId,
            ownerCompanyId: ownerCoId,
            inspectionNumber: inspNum,
            qcStage: 'incoming',
            productId: line.productId,
            lotId: insertedLot.id,
            poId: po.id,
            grId: createdGr.id,
            grLineId: insertedGrLine.id,
            decision: 'pending',
            workflowStatus: 'pending',
            decisionLocked: false,
            qtyInspected: line.qtyReceived.toFixed(2),
            qtyPassed: '0.00',
            qtyRejected: '0.00',
            notes: `QC Incoming otomatis dari ${createdGr.grNumber}`,
          })
          .returning();
        createdQcForms.push(qcRow);
      }

      createdLots.push(insertedLot);
      createdLines.push(insertedGrLine);
    }

    // Check total cumulative received across all GRs for this PO
    const totalOrderedQty = orderedBase.reduce((s, b) => s + b.qtyOrdered, 0);
    const totalPreviouslyReceived = prevGrLines.reduce((s, l) => s + Number(l.qtyReceived || 0), 0);
    const totalJustReceived = resolvedInputLines.reduce((s, l) => s + l.qtyReceived, 0);
    const isFullyReceived = totalPreviouslyReceived + totalJustReceived >= totalOrderedQty - 0.001;

    const [updatedPo] = isFullyReceived
      ? await tx
          .update(purchaseOrders)
          .set({ state: 'received' })
          .where(eq(purchaseOrders.id, po.id))
          .returning()
      : [po];

    if (isFullyReceived && po.state !== 'received') {
      await writePoStateTracking(tx, {
        companyId: shiCompanyId,
        poId: po.id,
        userId: ctx.actorUserId ?? userId,
        oldState: po.state,
        newState: 'received',
      });
    }

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'create_goods_receipt',
      entityType: 'goods_receipt',
      entityId: createdGr.id,
      summary: `Gudang SHI mencatat ${createdGr.grNumber} untuk PO ${po.poNumber} (${totalJustReceived} unit ke WH-SHI/Quarantine, owner Trading #${ownerCoId})`,
      afterJson: JSON.stringify({
        grNumber: createdGr.grNumber,
        poNumber: po.poNumber,
        totalJustReceived,
        fullyReceived: isFullyReceived,
        createQcForm: shouldCreateQc,
      }),
    });

    return {
      goodsReceipt: createdGr,
      lines: createdLines,
      lots: createdLots,
      qcInspections: createdQcForms,
      purchaseOrder: updatedPo,
    };
  });
}

export async function createQcIncomingFromGoodsReceipt(
  userId: number,
  grId: number,
  input?: { notes?: string },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.shiContextRequired', undefined, 'Konteks perusahaan PT SHI diperlukan.');
  }
  if (ctx.companyRole !== 'manufacturer_maklon') {
    throw appError('err.qc.createFromGrOnlyShi', undefined, 'Hanya Gudang PT SHI yang dapat membuat Form QC Incoming dari Goods Receipt.');
  }
  const shiCompanyId = ctx.companyId;

  return await db.transaction(async (tx) => {
    const [gr] = await tx
      .select()
      .from(goodsReceipts)
      .where(and(eq(goodsReceipts.id, grId), eq(goodsReceipts.companyId, shiCompanyId)))
      .for('update');

    if (!gr) {
      throw appError('err.qc.grNotFound', undefined, 'Goods Receipt tidak ditemukan.');
    }

    const lines = await tx
      .select()
      .from(goodsReceiptLines)
      .where(eq(goodsReceiptLines.goodsReceiptId, gr.id))
      .orderBy(asc(goodsReceiptLines.id));

    if (lines.length === 0) {
      throw appError(
        'err.qc.grNoLines',
        { grNumber: gr.grNumber },
        `Goods Receipt ${gr.grNumber} tidak memiliki baris barang.`
      );
    }

    const existingQcs = await tx
      .select()
      .from(qcInspections)
      .where(eq(qcInspections.grId, gr.id));
    const existingLineIds = new Set(existingQcs.map((q) => q.grLineId).filter(Boolean));

    const created: Array<typeof qcInspections.$inferSelect> = [];
    for (const line of lines) {
      if (existingLineIds.has(line.id)) continue;
      const inspNumber = await getNextCompanySequence(tx, shiCompanyId, 'QC');
      const [row] = await tx
        .insert(qcInspections)
        .values({
          companyId: shiCompanyId,
          ownerCompanyId: gr.ownerCompanyId ?? shiCompanyId,
          inspectionNumber: inspNumber,
          qcStage: 'incoming',
          productId: line.productId,
          lotId: line.lotId,
          poId: gr.poId,
          grId: gr.id,
          grLineId: line.id,
          decision: 'pending',
          workflowStatus: 'pending',
          decisionLocked: false,
          qtyInspected: Number(line.qtyReceived).toFixed(2),
          qtyPassed: '0.00',
          qtyRejected: '0.00',
          notes: input?.notes?.trim() || `Form QC Incoming dari ${gr.grNumber}`,
        })
        .returning();
      created.push(row);
    }

    if (created.length === 0) {
      throw appError(
        'err.qc.alreadyCreatedForGr',
        { grNumber: gr.grNumber },
        `Form QC Incoming untuk ${gr.grNumber} sudah dibuat sebelumnya.`
      );
    }

    if (gr.status === 'quarantined' || gr.status === 'draft') {
      await tx
        .update(goodsReceipts)
        .set({ status: 'qc_pending' })
        .where(eq(goodsReceipts.id, gr.id));
    }

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'create_qc_incoming',
      entityType: 'goods_receipt',
      entityId: gr.id,
      summary: `Gudang SHI menerbitkan ${created.length} Form QC Incoming dari ${gr.grNumber}`,
    });

    return created;
  });
}

export async function decideQcIncoming(
  userId: number,
  qcId: number,
  input: {
    decision: 'passed_full' | 'passed_partial' | 'conditional_sort' | 'rejected_full';
    qtyPassed?: number;
    qtyRejected?: number;
    notes?: string;
    conditionalNotes?: string;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.shiContextRequired', undefined, 'Konteks perusahaan PT SHI diperlukan.');
  }
  if (ctx.companyRole !== 'manufacturer_maklon') {
    throw appError('err.qc.decideOnlyShi', undefined, 'Hanya tim QC PT SHI yang berwenang memutuskan inspeksi QC Incoming.');
  }
  const shiCompanyId = ctx.companyId;

  return await db.transaction(async (tx) => {
    const [qc] = await tx
      .select()
      .from(qcInspections)
      .where(and(eq(qcInspections.id, qcId), eq(qcInspections.companyId, shiCompanyId)))
      .for('update');

    if (!qc) {
      throw appError('err.qc.notFound', undefined, 'Dokumen QC Incoming tidak ditemukan.');
    }
    if (qc.qcStage !== 'incoming') {
      throw appError('err.qc.stageMustBeIncoming', undefined, 'Endpoint ini khusus untuk inspeksi QC Incoming.');
    }
    if (qc.decisionLocked || qc.workflowStatus === 'finalized' || qc.workflowStatus === 'stock_validated') {
      throw appError('err.qc.decisionLocked', undefined, 'Keputusan QC sudah dikunci dan tidak dapat diubah.');
    }
    if (qc.workflowStatus === 'sorting_requested' || qc.workflowStatus === 'sorted_by_warehouse') {
      throw appError(
        'err.qc.inSortingFlow',
        undefined,
        'Inspeksi QC sedang dalam alur Sortir (Lulus Bersyarat). Selesaikan input/konfirmasi sortir terlebih dahulu.'
      );
    }

    const qtyInspected = Number(qc.qtyInspected || 0);
    if (qtyInspected <= 0) {
      throw appError('err.qc.qtyInspectedInvalid', undefined, 'Kuantitas inspeksi QC harus lebih besar dari 0.');
    }

    const decision = input.decision;
    if (
      decision !== 'passed_full' &&
      decision !== 'passed_partial' &&
      decision !== 'conditional_sort' &&
      decision !== 'rejected_full'
    ) {
      throw appError('err.qc.invalidDecision', undefined, 'Pilihan keputusan QC Incoming tidak valid.');
    }

    if (decision === 'conditional_sort') {
      const sortNumber = await getNextCompanySequence(tx, shiCompanyId, 'SORT');
      const [sortingRec] = await tx
        .insert(qcSortingRecords)
        .values({
          companyId: shiCompanyId,
          ownerCompanyId: qc.ownerCompanyId ?? shiCompanyId,
          sortNumber,
          qcInspectionId: qc.id,
          grId: qc.grId,
          grLineId: qc.grLineId,
          lotId: qc.lotId,
          productId: qc.productId,
          qtyToSort: qtyInspected.toFixed(3),
          qtyOk: '0.000',
          qtyNg: '0.000',
          status: 'requested',
          notes: input.conditionalNotes?.trim() || input.notes?.trim() || 'Instruksi sortir dari QC',
        })
        .returning();

      const [updatedQc] = await tx
        .update(qcInspections)
        .set({
          decision: 'conditional_sort',
          workflowStatus: 'sorting_requested',
          decisionLocked: false,
          qtyPassed: '0.00',
          qtyRejected: '0.00',
          inspectorUserId: ctx.actorUserId ?? userId,
          conditionalNotes: input.conditionalNotes?.trim() || input.notes?.trim() || null,
          notes: input.notes?.trim() || qc.notes,
          inspectedAt: new Date(),
        })
        .where(eq(qcInspections.id, qc.id))
        .returning();

      if (qc.grId) {
        await tx
          .update(goodsReceipts)
          .set({ status: 'qc_in_progress' })
          .where(eq(goodsReceipts.id, qc.grId));
      }

      await writeAuditLog(tx, {
        companyId: shiCompanyId,
        userId: ctx.actorUserId ?? userId,
        action: 'decide_qc_incoming_sort',
        entityType: 'qc_inspection',
        entityId: qc.id,
        summary: `QC ${qc.inspectionNumber}: Lulus Bersyarat (perlu sortir ${qtyInspected} unit, ref ${sortNumber}). Stok tetap di Karantina.`,
      });

      return { qcInspection: updatedQc, sortingRecord: sortingRec };
    }

    let qtyPassed = 0;
    let qtyRejected = 0;

    if (decision === 'passed_full') {
      qtyPassed = qtyInspected;
      qtyRejected = 0;
    } else if (decision === 'rejected_full') {
      qtyPassed = 0;
      qtyRejected = qtyInspected;
    } else {
      qtyPassed = Number(input.qtyPassed ?? -1);
      qtyRejected = Number(input.qtyRejected ?? -1);
      if (qtyPassed <= 0 || qtyRejected <= 0) {
        throw appError('err.qc.partialQtyPositive', undefined, 'Untuk Lulus Sebagian, Qty Lulus dan Qty Reject masing-masing harus > 0.');
      }
      if (Math.abs(qtyPassed + qtyRejected - qtyInspected) > 0.01) {
        throw appError(
          'err.qc.partialQtyMismatch',
          { qtyPassed, qtyRejected, qtyInspected },
          `Total Qty Lulus (${qtyPassed}) + Qty Reject (${qtyRejected}) harus sama dengan Qty Inspeksi (${qtyInspected}).`
        );
      }
    }

    const [updatedQc] = await tx
      .update(qcInspections)
      .set({
        decision,
        workflowStatus: 'finalized',
        decisionLocked: true,
        qtyPassed: qtyPassed.toFixed(2),
        qtyRejected: qtyRejected.toFixed(2),
        inspectorUserId: ctx.actorUserId ?? userId,
        notes: input.notes?.trim() || qc.notes,
        inspectedAt: new Date(),
      })
      .where(eq(qcInspections.id, qc.id))
      .returning();

    if (qc.grId) {
      await tx
        .update(goodsReceipts)
        .set({ status: 'qc_in_progress' })
        .where(eq(goodsReceipts.id, qc.grId));
    }

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'decide_qc_incoming',
      entityType: 'qc_inspection',
      entityId: qc.id,
      summary: `QC ${qc.inspectionNumber} memutuskan ${decision} (Lulus: ${qtyPassed}, Reject: ${qtyRejected}). Menunggu validasi perpindahan stok oleh Gudang.`,
    });

    return { qcInspection: updatedQc, sortingRecord: null };
  });
}

export async function submitWarehouseSorting(
  userId: number,
  sortId: number,
  input: { qtyOk: number; qtyNg: number; notes?: string },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.shiContextRequired', undefined, 'Konteks perusahaan PT SHI diperlukan.');
  }
  if (ctx.companyRole !== 'manufacturer_maklon') {
    throw appError('err.qc.sortOnlyShi', undefined, 'Hanya Gudang PT SHI yang berwenang melakukan sortir fisik.');
  }
  const shiCompanyId = ctx.companyId;

  return await db.transaction(async (tx) => {
    const [sortRec] = await tx
      .select()
      .from(qcSortingRecords)
      .where(and(eq(qcSortingRecords.id, sortId), eq(qcSortingRecords.companyId, shiCompanyId)))
      .for('update');

    if (!sortRec) {
      throw appError('err.qc.sortNotFound', undefined, 'Data sortir QC tidak ditemukan.');
    }
    if (sortRec.status !== 'requested') {
      throw appError(
        'err.qc.sortAlreadySubmitted',
        { sortNumber: sortRec.sortNumber },
        `Hasil sortir ${sortRec.sortNumber} sudah diinput sebelumnya.`
      );
    }

    const qtyToSort = Number(sortRec.qtyToSort || 0);
    const qtyOk = Number(input.qtyOk ?? -1);
    const qtyNg = Number(input.qtyNg ?? -1);
    if (qtyOk < 0 || qtyNg < 0) {
      throw appError('err.qc.sortQtyNegative', undefined, 'Qty OK dan Qty NG tidak boleh bernilai negatif.');
    }
    if (Math.abs(qtyOk + qtyNg - qtyToSort) > 0.01) {
      throw appError(
        'err.qc.sortQtyMismatch',
        { qtyOk, qtyNg, qtyToSort },
        `Total OK (${qtyOk}) + NG (${qtyNg}) harus sama dengan Qty Sortir (${qtyToSort}).`
      );
    }

    const [updatedSort] = await tx
      .update(qcSortingRecords)
      .set({
        qtyOk: qtyOk.toFixed(3),
        qtyNg: qtyNg.toFixed(3),
        status: 'sorted_by_warehouse',
        sortedByUserId: ctx.actorUserId ?? userId,
        sortedAt: new Date(),
        notes: input.notes?.trim() || sortRec.notes,
      })
      .where(eq(qcSortingRecords.id, sortRec.id))
      .returning();

    await tx
      .update(qcInspections)
      .set({ workflowStatus: 'sorted_by_warehouse' })
      .where(eq(qcInspections.id, sortRec.qcInspectionId));

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'warehouse_submit_sorting',
      entityType: 'qc_sorting_record',
      entityId: sortRec.id,
      summary: `Gudang SHI menginput hasil sortir ${sortRec.sortNumber}: OK=${qtyOk}, NG=${qtyNg}`,
    });

    return updatedSort;
  });
}

export async function confirmQcSorting(
  userId: number,
  sortId: number,
  input?: { qtyOk?: number; qtyNg?: number; notes?: string },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.shiContextRequired', undefined, 'Konteks perusahaan PT SHI diperlukan.');
  }
  if (ctx.companyRole !== 'manufacturer_maklon') {
    throw appError('err.qc.sortConfirmOnlyShi', undefined, 'Hanya tim QC PT SHI yang berwenang mengonfirmasi hasil sortir.');
  }
  const shiCompanyId = ctx.companyId;

  return await db.transaction(async (tx) => {
    const [sortRec] = await tx
      .select()
      .from(qcSortingRecords)
      .where(and(eq(qcSortingRecords.id, sortId), eq(qcSortingRecords.companyId, shiCompanyId)))
      .for('update');

    if (!sortRec) {
      throw appError('err.qc.sortNotFound', undefined, 'Data sortir QC tidak ditemukan.');
    }
    if (sortRec.status !== 'sorted_by_warehouse') {
      throw appError(
        'err.qc.sortNotSubmittedByWarehouse',
        { sortNumber: sortRec.sortNumber, status: sortRec.status },
        `Sortir ${sortRec.sortNumber} berstatus "${sortRec.status}". Gudang harus menginput hasil sortir terlebih dahulu.`
      );
    }

    const qtyToSort = Number(sortRec.qtyToSort || 0);
    const finalOk = input?.qtyOk !== undefined ? Number(input.qtyOk) : Number(sortRec.qtyOk);
    const finalNg = input?.qtyNg !== undefined ? Number(input.qtyNg) : Number(sortRec.qtyNg);
    if (finalOk < 0 || finalNg < 0 || Math.abs(finalOk + finalNg - qtyToSort) > 0.01) {
      throw appError(
        'err.qc.sortQtyMismatch',
        { qtyOk: finalOk, qtyNg: finalNg, qtyToSort },
        `Total OK (${finalOk}) + NG (${finalNg}) harus sama dengan Qty Sortir (${qtyToSort}).`
      );
    }

    const [updatedSort] = await tx
      .update(qcSortingRecords)
      .set({
        qtyOk: finalOk.toFixed(3),
        qtyNg: finalNg.toFixed(3),
        status: 'qc_confirmed',
        confirmedByQcUserId: ctx.actorUserId ?? userId,
        confirmedAt: new Date(),
        notes: input?.notes?.trim() || sortRec.notes,
      })
      .where(eq(qcSortingRecords.id, sortRec.id))
      .returning();

    const [updatedQc] = await tx
      .update(qcInspections)
      .set({
        qtyPassed: finalOk.toFixed(2),
        qtyRejected: finalNg.toFixed(2),
        workflowStatus: 'finalized',
        decisionLocked: true,
        inspectorUserId: ctx.actorUserId ?? userId,
        inspectedAt: new Date(),
        notes: input?.notes?.trim() || undefined,
      })
      .where(eq(qcInspections.id, sortRec.qcInspectionId))
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'confirm_qc_sorting',
      entityType: 'qc_sorting_record',
      entityId: sortRec.id,
      summary: `QC mengonfirmasi hasil sortir ${sortRec.sortNumber}: Lulus=${finalOk}, Reject=${finalNg} (Keputusan final dikunci)`,
    });

    return { sortingRecord: updatedSort, qcInspection: updatedQc };
  });
}

export async function validateQcIncomingStockMove(
  userId: number,
  qcId: number,
  input?: { reason?: string; notes?: string },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.shiContextRequired', undefined, 'Konteks perusahaan PT SHI diperlukan.');
  }
  if (ctx.companyRole !== 'manufacturer_maklon') {
    throw appError('err.qc.validateStockOnlyShi', undefined, 'Hanya Gudang PT SHI yang berwenang memvalidasi perpindahan stok hasil QC.');
  }
  const shiCompanyId = ctx.companyId;

  return await db.transaction(async (tx) => {
    const [qc] = await tx
      .select()
      .from(qcInspections)
      .where(and(eq(qcInspections.id, qcId), eq(qcInspections.companyId, shiCompanyId)))
      .for('update');

    if (!qc) {
      throw appError('err.qc.notFound', undefined, 'Dokumen QC Incoming tidak ditemukan.');
    }
    if (qc.workflowStatus === 'stock_validated') {
      throw appError(
        'err.qc.stockAlreadyValidated',
        { inspectionNumber: qc.inspectionNumber },
        `Validasi perpindahan stok untuk ${qc.inspectionNumber} sudah pernah dijalankan.`
      );
    }
    if (qc.workflowStatus !== 'finalized') {
      throw appError(
        'err.qc.decisionNotFinal',
        { inspectionNumber: qc.inspectionNumber, status: qc.workflowStatus },
        `Keputusan QC ${qc.inspectionNumber} belum final (status: ${qc.workflowStatus}).`
      );
    }

    const qtyPassed = Number(qc.qtyPassed || 0);
    const qtyRejected = Number(qc.qtyRejected || 0);
    const qtyInspected = Number(qc.qtyInspected || 0);
    if (Math.abs(qtyPassed + qtyRejected - qtyInspected) > 0.01) {
      throw appError('err.qc.resultQtyMismatch', undefined, 'Ketidaksesuaian qty hasil QC (qtyPassed + qtyRejected != qtyInspected).');
    }

    if (!qc.lotId) {
      throw appError(
        'err.qc.quarantineLotUnlinked',
        { inspectionNumber: qc.inspectionNumber },
        `Lot karantina tidak terhubung dengan ${qc.inspectionNumber}.`
      );
    }

    const [quarantineLot] = await tx
      .select()
      .from(stockLots)
      .where(eq(stockLots.id, qc.lotId))
      .for('update');
    if (!quarantineLot) {
      throw appError('err.qc.quarantineLotNotFound', undefined, 'Lot stok karantina tidak ditemukan.');
    }
    if (
      quarantineLot.stockStatus !== 'quarantine' &&
      quarantineLot.warehouseLocation !== 'WH-SHI/Quarantine'
    ) {
      throw appError('err.qc.lotAlreadyMovedFromQuarantine', undefined, 'Lot tersebut sudah dipindahkan dari lokasi Karantina.');
    }

    const [gr] = qc.grId
      ? await tx.select().from(goodsReceipts).where(eq(goodsReceipts.id, qc.grId)).limit(1)
      : [];
    const [po] = qc.poId
      ? await tx.select().from(purchaseOrders).where(eq(purchaseOrders.id, qc.poId)).limit(1)
      : [];

    const ownerCoId =
      quarantineLot.ownerCompanyId ??
      qc.ownerCompanyId ??
      gr?.ownerCompanyId ??
      po?.ownerCompanyId ??
      po?.buyerCompanyId ??
      shiCompanyId;

    const shiLocs = await tx
      .select()
      .from(warehouseLocations)
      .where(eq(warehouseLocations.companyId, shiCompanyId));
    const rmLoc = shiLocs.find((l) => l.code === 'WH-SHI/RM');
    const rejLoc = shiLocs.find((l) => l.code === 'WH-SHI/Reject');

    let rejectLotId: number | null = null;

    if (qtyPassed > 0 && qtyRejected === 0) {
      await tx
        .update(stockLots)
        .set({
          warehouseId: rmLoc?.warehouseId ?? quarantineLot.warehouseId,
          locationId: rmLoc?.id ?? quarantineLot.locationId,
          warehouseLocation: 'WH-SHI/RM',
          stockStatus: 'available',
          qcStatus: 'passed',
          qtyOnHand: qtyPassed.toFixed(2),
          ownerCompanyId: ownerCoId,
          physicalCompanyId: shiCompanyId,
        })
        .where(eq(stockLots.id, quarantineLot.id));

      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        productId: qc.productId,
        lotId: quarantineLot.id,
        fromLocation: 'WH-SHI/Quarantine',
        toLocation: 'WH-SHI/RM',
        qty: qtyPassed.toFixed(3),
        stockStatus: 'available',
        sourceDocType: 'qc_validation',
        sourceDocId: qc.id,
        sourceDocNumber: qc.inspectionNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Validasi Gudang ${qc.inspectionNumber}: Lulus 100% ke WH-SHI/RM`,
      });
    } else if (qtyPassed === 0 && qtyRejected > 0) {
      await tx
        .update(stockLots)
        .set({
          warehouseId: rejLoc?.warehouseId ?? quarantineLot.warehouseId,
          locationId: rejLoc?.id ?? quarantineLot.locationId,
          warehouseLocation: 'WH-SHI/Reject',
          stockStatus: 'rejected',
          qcStatus: 'rejected',
          rejectSource: 'incoming',
          qtyOnHand: qtyRejected.toFixed(2),
          ownerCompanyId: ownerCoId,
          physicalCompanyId: shiCompanyId,
        })
        .where(eq(stockLots.id, quarantineLot.id));
      rejectLotId = quarantineLot.id;

      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        productId: qc.productId,
        lotId: quarantineLot.id,
        fromLocation: 'WH-SHI/Quarantine',
        toLocation: 'WH-SHI/Reject',
        qty: qtyRejected.toFixed(3),
        stockStatus: 'rejected',
        sourceDocType: 'qc_validation',
        sourceDocId: qc.id,
        sourceDocNumber: qc.inspectionNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Validasi Gudang ${qc.inspectionNumber}: Reject 100% ke WH-SHI/Reject`,
      });
    } else {
      // Split: passed -> WH-SHI/RM, rejected -> new lot in WH-SHI/Reject
      await tx
        .update(stockLots)
        .set({
          warehouseId: rmLoc?.warehouseId ?? quarantineLot.warehouseId,
          locationId: rmLoc?.id ?? quarantineLot.locationId,
          warehouseLocation: 'WH-SHI/RM',
          stockStatus: 'available',
          qcStatus: 'passed',
          qtyOnHand: qtyPassed.toFixed(2),
          ownerCompanyId: ownerCoId,
          physicalCompanyId: shiCompanyId,
        })
        .where(eq(stockLots.id, quarantineLot.id));

      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        productId: qc.productId,
        lotId: quarantineLot.id,
        fromLocation: 'WH-SHI/Quarantine',
        toLocation: 'WH-SHI/RM',
        qty: qtyPassed.toFixed(3),
        stockStatus: 'available',
        sourceDocType: 'qc_validation',
        sourceDocId: qc.id,
        sourceDocNumber: qc.inspectionNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Validasi Gudang ${qc.inspectionNumber}: Qty Lulus (${qtyPassed}) ke WH-SHI/RM`,
      });

      const [insertedRejectLot] = await tx
        .insert(stockLots)
        .values({
          userId,
          companyId: shiCompanyId,
          physicalCompanyId: shiCompanyId,
          ownerCompanyId: ownerCoId,
          ownershipType: quarantineLot.ownershipType,
          warehouseId: rejLoc?.warehouseId ?? quarantineLot.warehouseId,
          locationId: rejLoc?.id ?? null,
          stockStatus: 'rejected',
          sourceGrId: quarantineLot.sourceGrId ?? qc.grId,
          rejectSource: 'incoming',
          productId: qc.productId,
          lotNumber: `${quarantineLot.lotNumber}-REJ`,
          warehouseLocation: 'WH-SHI/Reject',
          ownerPartnerId: quarantineLot.ownerPartnerId,
          qtyOnHand: qtyRejected.toFixed(2),
          qtyReserved: '0.00',
          expiryDate: quarantineLot.expiryDate,
          qcStatus: 'rejected',
        })
        .returning();
      rejectLotId = insertedRejectLot.id;

      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        productId: qc.productId,
        lotId: insertedRejectLot.id,
        fromLocation: 'WH-SHI/Quarantine',
        toLocation: 'WH-SHI/Reject',
        qty: qtyRejected.toFixed(3),
        stockStatus: 'rejected',
        sourceDocType: 'qc_validation',
        sourceDocId: qc.id,
        sourceDocNumber: qc.inspectionNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Validasi Gudang ${qc.inspectionNumber}: Qty Reject (${qtyRejected}) ke WH-SHI/Reject`,
      });
    }

    let createdRejectRecord: typeof rejectRecords.$inferSelect | null = null;
    let vendorReturnDoc: typeof vendorReturns.$inferSelect | null = null;

    if (qtyRejected > 0) {
      const rejNumber = await getNextCompanySequence(tx, shiCompanyId, 'REJ');
      const [rejRow] = await tx
        .insert(rejectRecords)
        .values({
          companyId: shiCompanyId,
          ownerCompanyId: ownerCoId,
          rejectNumber: rejNumber,
          rejectSource: 'incoming',
          productId: qc.productId,
          lotId: rejectLotId,
          grId: qc.grId,
          grLineId: qc.grLineId,
          qcInspectionId: qc.id,
          supplierId: gr?.supplierId ?? po?.supplierId ?? null,
          locationCode: 'WH-SHI/Reject',
          qtyRejected: qtyRejected.toFixed(3),
          qtyReturned: '0.000',
          qtyRemaining: qtyRejected.toFixed(3),
          reason: input?.reason?.trim() || qc.notes || qc.conditionalNotes || 'Reject QC Incoming',
          status: 'open_for_return',
          validatedByUserId: ctx.actorUserId ?? userId,
        })
        .returning();
      createdRejectRecord = rejRow;

      const supplierIdForReturn = gr?.supplierId ?? po?.supplierId;
      if (po?.id && supplierIdForReturn) {
        const [existingOpenVr] = await tx
          .select()
          .from(vendorReturns)
          .where(
            and(
              eq(vendorReturns.poId, po.id),
              qc.grId ? eq(vendorReturns.grId, qc.grId) : isNull(vendorReturns.grId),
              eq(vendorReturns.status, 'waiting_purchasing')
            )
          )
          .limit(1);

        if (existingOpenVr) {
          vendorReturnDoc = existingOpenVr;
        } else {
          const retNumber = await getNextCompanySequence(tx, shiCompanyId, 'RET');
          const [createdVr] = await tx
            .insert(vendorReturns)
            .values({
              companyId: shiCompanyId,
              buyerCompanyId: po.buyerCompanyId ?? ownerCoId,
              ownerCompanyId: ownerCoId,
              returnNumber: retNumber,
              poId: po.id,
              grId: qc.grId,
              supplierId: supplierIdForReturn,
              status: 'waiting_purchasing',
              vendorContactNotes: input?.notes?.trim() || null,
            })
            .returning();
          vendorReturnDoc = createdVr;
        }

        await tx.insert(vendorReturnLines).values({
          vendorReturnId: vendorReturnDoc.id,
          rejectRecordId: rejRow.id,
          productId: qc.productId,
          lotId: rejectLotId,
          qtyRejectedRef: qtyRejected.toFixed(3),
          qtyPlannedReturn: qtyRejected.toFixed(3),
          qtyPickedUp: '0.000',
          notes: rejRow.reason || null,
        });
      }
    }

    const [updatedQc] = await tx
      .update(qcInspections)
      .set({
        workflowStatus: 'stock_validated',
        stockValidatedByUserId: ctx.actorUserId ?? userId,
        stockValidatedAt: new Date(),
      })
      .where(eq(qcInspections.id, qc.id))
      .returning();

    if (qc.grId) {
      const siblingQcs = await tx
        .select()
        .from(qcInspections)
        .where(eq(qcInspections.grId, qc.grId));
      const allValidated = siblingQcs.every((s) => s.workflowStatus === 'stock_validated');
      if (allValidated) {
        const anyPassed = siblingQcs.some((s) => Number(s.qtyPassed || 0) > 0);
        await tx
          .update(goodsReceipts)
          .set({ status: anyPassed ? 'completed' : 'rejected' })
          .where(eq(goodsReceipts.id, qc.grId));
      }
    }

    // Recalculate waiting MOs ONLY AFTER Warehouse validates passed stock into WH-SHI/RM
    if (qtyPassed > 0) {
      await recalculateWaitingMosForProduct(tx, userId, qc.productId);
    }

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'validate_qc_stock_move',
      entityType: 'qc_inspection',
      entityId: qc.id,
      summary: `Gudang SHI memvalidasi stok ${qc.inspectionNumber}: ${qtyPassed} unit -> WH-SHI/RM (Available), ${qtyRejected} unit -> WH-SHI/Reject (owner Trading #${ownerCoId})`,
      afterJson: JSON.stringify({
        qtyPassed,
        qtyRejected,
        rejectRecordNumber: createdRejectRecord?.rejectNumber ?? null,
        vendorReturnNumber: vendorReturnDoc?.returnNumber ?? null,
      }),
    });

    return {
      qcInspection: updatedQc,
      rejectRecord: createdRejectRecord,
      vendorReturn: vendorReturnDoc,
    };
  });
}

export async function updateVendorReturnPurchasingStage(
  userId: number,
  returnId: number,
  input: {
    status: 'contacted' | 'waiting_pickup' | 'cancelled';
    vendorContactNotes?: string;
    pickupScheduledDate?: string | null;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.activeCompanyRequired', undefined, 'Konteks perusahaan aktif diperlukan.');
  }
  const activeCompanyId = ctx.companyId;

  return await db.transaction(async (tx) => {
    const [vr] = await tx
      .select()
      .from(vendorReturns)
      .where(
        and(
          eq(vendorReturns.id, returnId),
          or(
            eq(vendorReturns.companyId, activeCompanyId),
            eq(vendorReturns.buyerCompanyId, activeCompanyId),
            eq(vendorReturns.ownerCompanyId, activeCompanyId)
          )
        )
      )
      .for('update');

    if (!vr) {
      throw appError('err.return.vendorNotFound', undefined, 'Dokumen Retur Vendor tidak ditemukan.');
    }
    if (vr.status === 'completed' || vr.status === 'cancelled') {
      throw appError(
        'err.return.vendorClosedState',
        { returnNumber: vr.returnNumber, status: vr.status },
        `Retur Vendor ${vr.returnNumber} sudah berstatus "${vr.status}".`
      );
    }

    const nextStatus = input.status;
    if (nextStatus !== 'contacted' && nextStatus !== 'waiting_pickup' && nextStatus !== 'cancelled') {
      throw appError(
        'err.return.vendorInvalidNextStatus',
        undefined,
        'Purchasing hanya dapat mengubah status ke "contacted", "waiting_pickup", atau "cancelled". Penyelesaian akhir melalui validasi pickup Gudang.'
      );
    }

    if (nextStatus === 'cancelled') {
      const lines = await tx
        .select()
        .from(vendorReturnLines)
        .where(eq(vendorReturnLines.vendorReturnId, vr.id));
      if (lines.some((l) => Number(l.qtyPickedUp || 0) > 0)) {
        throw appError('err.return.vendorCancelPartialBlocked', undefined, 'Retur yang sudah memiliki pickup parsial tidak dapat dibatalkan.');
      }
    }

    const [updated] = await tx
      .update(vendorReturns)
      .set({
        status: nextStatus,
        ...(input.vendorContactNotes !== undefined
          ? { vendorContactNotes: input.vendorContactNotes.trim() || null }
          : {}),
        ...(input.pickupScheduledDate !== undefined
          ? { pickupScheduledDate: input.pickupScheduledDate || null }
          : {}),
        handledByPurchasingUserId: ctx.actorUserId ?? userId,
        updatedAt: new Date(),
      })
      .where(eq(vendorReturns.id, vr.id))
      .returning();

    await writeAuditLog(tx, {
      companyId: activeCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'update_vendor_return_purchasing',
      entityType: 'vendor_return',
      entityId: vr.id,
      summary: `Purchasing memperbarui Retur Vendor ${vr.returnNumber} ke status "${nextStatus}"`,
    });

    return updated;
  });
}

export async function validateVendorReturnPickup(
  userId: number,
  returnId: number,
  input: {
    lines: Array<{ lineId: number; qtyPickup: number; notes?: string }>;
    notes?: string;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.shiContextRequired', undefined, 'Konteks perusahaan PT SHI diperlukan.');
  }
  if (ctx.companyRole !== 'manufacturer_maklon') {
    throw appError('err.return.vendorPickupOnlyShi', undefined, 'Hanya Gudang PT SHI yang berwenang memvalidasi pengambilan fisik barang retur.');
  }
  const shiCompanyId = ctx.companyId;

  return await db.transaction(async (tx) => {
    const [vr] = await tx
      .select()
      .from(vendorReturns)
      .where(and(eq(vendorReturns.id, returnId), eq(vendorReturns.companyId, shiCompanyId)))
      .for('update');

    if (!vr) {
      throw appError('err.return.vendorNotFoundShi', undefined, 'Dokumen Retur Vendor tidak ditemukan pada Gudang PT SHI.');
    }
    if (vr.status === 'completed' || vr.status === 'cancelled') {
      throw appError(
        'err.return.vendorAlreadyDone',
        { returnNumber: vr.returnNumber },
        `Retur Vendor ${vr.returnNumber} sudah selesai/dibatalkan.`
      );
    }
    if (vr.status !== 'waiting_pickup' && vr.status !== 'partially_returned') {
      throw appError(
        'err.return.vendorPickupWrongState',
        { returnNumber: vr.returnNumber, status: vr.status },
        `Retur Vendor ${vr.returnNumber} masih berstatus "${vr.status}". Koordinasi Purchasing terlebih dahulu hingga status Menunggu Pickup Vendor.`
      );
    }

    const dbLines = await tx
      .select()
      .from(vendorReturnLines)
      .where(eq(vendorReturnLines.vendorReturnId, vr.id))
      .for('update');

    const lineById = new Map(dbLines.map((l) => [l.id, l]));
    let processedCount = 0;

    for (const item of input.lines || []) {
      const qtyPickup = Number(item.qtyPickup || 0);
      if (qtyPickup <= 0) continue;
      const vrLine = lineById.get(item.lineId);
      if (!vrLine) {
        throw appError(
          'err.return.vendorPickupLineNotFound',
          { lineId: item.lineId },
          `Baris retur #${item.lineId} tidak ditemukan.`
        );
      }

      const remainingLine = Number(
        (Number(vrLine.qtyPlannedReturn) - Number(vrLine.qtyPickedUp)).toFixed(3)
      );
      if (qtyPickup > remainingLine + 0.001) {
        throw appError(
          'err.return.vendorPickupQtyExceedsLine',
          { qty: qtyPickup, lineId: vrLine.id, remaining: remainingLine },
          `Qty pickup (${qtyPickup}) melebihi sisa retur pada baris #${vrLine.id} (${remainingLine}).`
        );
      }

      const [rej] = await tx
        .select()
        .from(rejectRecords)
        .where(eq(rejectRecords.id, vrLine.rejectRecordId))
        .for('update');
      if (!rej) {
        throw appError(
          'err.return.vendorPickupRejectNotFound',
          { rejectId: vrLine.rejectRecordId },
          `Catatan reject #${vrLine.rejectRecordId} tidak ditemukan.`
        );
      }
      if (qtyPickup > Number(rej.qtyRemaining) + 0.001) {
        throw appError(
          'err.return.vendorPickupQtyExceedsReject',
          { remaining: rej.qtyRemaining },
          `Qty pickup melebihi sisa stok reject (${rej.qtyRemaining}).`
        );
      }

      if (vrLine.lotId) {
        const [rejLot] = await tx
          .select()
          .from(stockLots)
          .where(eq(stockLots.id, vrLine.lotId))
          .for('update');
        if (rejLot) {
          const nextLotQty = Math.max(0, Number(rejLot.qtyOnHand) - qtyPickup);
          await tx
            .update(stockLots)
            .set({ qtyOnHand: nextLotQty.toFixed(2) })
            .where(eq(stockLots.id, rejLot.id));
        }
      }

      const nextPickedUp = Number((Number(vrLine.qtyPickedUp) + qtyPickup).toFixed(3));
      const nextRejReturned = Number((Number(rej.qtyReturned) + qtyPickup).toFixed(3));
      const nextRejRemaining = Number(Math.max(0, Number(rej.qtyRemaining) - qtyPickup).toFixed(3));

      await tx
        .update(vendorReturnLines)
        .set({
          qtyPickedUp: nextPickedUp.toFixed(3),
          lastPickupAt: new Date(),
          lastPickupByUserId: ctx.actorUserId ?? userId,
          ...(item.notes ? { notes: item.notes.trim() } : {}),
        })
        .where(eq(vendorReturnLines.id, vrLine.id));

      await tx
        .update(rejectRecords)
        .set({
          qtyReturned: nextRejReturned.toFixed(3),
          qtyRemaining: nextRejRemaining.toFixed(3),
          status: nextRejRemaining <= 0.001 ? 'returned_to_vendor' : 'partially_returned',
        })
        .where(eq(rejectRecords.id, rej.id));

      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: vr.ownerCompanyId ?? shiCompanyId,
        productId: vrLine.productId,
        lotId: vrLine.lotId,
        fromLocation: 'WH-SHI/Reject',
        toLocation: 'Partner Locations/Vendors',
        qty: qtyPickup.toFixed(3),
        stockStatus: 'returned_to_vendor',
        sourceDocType: 'vendor_return',
        sourceDocId: vr.id,
        sourceDocNumber: vr.returnNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Pickup Retur Vendor ${vr.returnNumber} (${qtyPickup} unit keluar dari WH-SHI/Reject)`,
      });

      vrLine.qtyPickedUp = nextPickedUp.toFixed(3);
      processedCount += 1;
    }

    if (processedCount === 0) {
      throw appError('err.return.vendorPickupMinOneQty', undefined, 'Masukkan minimal 1 kuantitas pickup > 0.');
    }

    const totalRemainingAll = dbLines.reduce(
      (s, l) => s + Math.max(0, Number(l.qtyPlannedReturn) - Number(l.qtyPickedUp)),
      0
    );
    const nextVrStatus = totalRemainingAll <= 0.001 ? 'completed' : 'partially_returned';

    const [updatedVr] = await tx
      .update(vendorReturns)
      .set({
        status: nextVrStatus,
        ...(input.notes ? { vendorContactNotes: input.notes.trim() } : {}),
        updatedAt: new Date(),
      })
      .where(eq(vendorReturns.id, vr.id))
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'validate_vendor_return_pickup',
      entityType: 'vendor_return',
      entityId: vr.id,
      summary: `Gudang SHI memvalidasi pickup ${vr.returnNumber} -> status "${nextVrStatus}" (sisa belum diambil: ${totalRemainingAll.toFixed(2)})`,
    });

    return updatedVr;
  });
}

export async function createRejectRecordManual(
  userId: number,
  input: {
    rejectSource: 'production' | 'internal';
    productId: number;
    lotId?: number | null;
    moId?: number | null;
    qtyRejected: number;
    expiryDate?: string | null;
    reason?: string;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.shiContextRequired', undefined, 'Konteks perusahaan PT SHI diperlukan.');
  }
  if (ctx.companyRole !== 'manufacturer_maklon') {
    throw appError('err.return.rejectOnlyShi', undefined, 'Hanya operasional PT SHI yang dapat mencatat stok ke Gudang Reject.');
  }
  const shiCompanyId = ctx.companyId;
  if (input.rejectSource !== 'production' && input.rejectSource !== 'internal') {
    throw appError('err.return.rejectInvalidSource', undefined, 'Sumber reject manual harus "production" atau "internal".');
  }
  const qtyRej = Number(input.qtyRejected || 0);
  if (qtyRej <= 0) {
    throw appError('err.return.rejectQtyInvalid', undefined, 'Kuantitas reject harus lebih besar dari 0.');
  }

  return await db.transaction(async (tx) => {
    const [rejLoc] = await tx
      .select()
      .from(warehouseLocations)
      .where(
        and(
          eq(warehouseLocations.companyId, shiCompanyId),
          eq(warehouseLocations.code, 'WH-SHI/Reject')
        )
      )
      .limit(1);

    let ownerCoId = shiCompanyId;
    let targetLotId: number | null = null;
    let fromLoc = input.rejectSource === 'production' ? 'WH-SHI/Production' : 'WH-SHI/RM';

    if (input.lotId) {
      const [srcLot] = await tx
        .select()
        .from(stockLots)
        .where(eq(stockLots.id, input.lotId))
        .for('update');
      if (!srcLot) throw appError('err.return.rejectSourceLotNotFound', undefined, 'Lot asal tidak ditemukan.');
      const avail = Math.max(0, Number(srcLot.qtyOnHand) - Number(srcLot.qtyReserved));
      if (avail < qtyRej - 0.001) {
        throw appError(
          'err.return.rejectInsufficientLotStock',
          { lot: srcLot.lotNumber, avail, qty: qtyRej },
          `Stok tersedia pada lot ${srcLot.lotNumber} (${avail}) kurang dari qty reject (${qtyRej}).`
        );
      }
      ownerCoId = srcLot.ownerCompanyId ?? shiCompanyId;
      fromLoc = srcLot.warehouseLocation || fromLoc;
      await tx
        .update(stockLots)
        .set({ qtyOnHand: Math.max(0, Number(srcLot.qtyOnHand) - qtyRej).toFixed(2) })
        .where(eq(stockLots.id, srcLot.id));

      const [rejLot] = await tx
        .insert(stockLots)
        .values({
          userId,
          companyId: shiCompanyId,
          physicalCompanyId: shiCompanyId,
          ownerCompanyId: ownerCoId,
          ownershipType: srcLot.ownershipType,
          warehouseId: rejLoc?.warehouseId ?? srcLot.warehouseId,
          locationId: rejLoc?.id ?? null,
          stockStatus: 'rejected',
          rejectSource: input.rejectSource,
          productId: input.productId,
          lotNumber: `${srcLot.lotNumber}-REJ-${Date.now().toString().slice(-3)}`,
          warehouseLocation: 'WH-SHI/Reject',
          ownerPartnerId: srcLot.ownerPartnerId,
          qtyOnHand: qtyRej.toFixed(2),
          qtyReserved: '0.00',
          expiryDate: srcLot.expiryDate,
          qcStatus: 'rejected',
        })
        .returning();
      targetLotId = rejLot.id;
    } else {
      const manualRejLot = `LOT-REJ-${Date.now().toString().slice(-5)}`;
      const manualRejExpiry = input.expiryDate?.trim()
        ? validateExpiryDate(input.expiryDate, manualRejLot)
        : null;
      const [rejLot] = await tx
        .insert(stockLots)
        .values({
          userId,
          companyId: shiCompanyId,
          physicalCompanyId: shiCompanyId,
          ownerCompanyId: ownerCoId,
          ownershipType: 'shi_owned',
          warehouseId: rejLoc?.warehouseId ?? null,
          locationId: rejLoc?.id ?? null,
          stockStatus: 'rejected',
          rejectSource: input.rejectSource,
          productId: input.productId,
          lotNumber: manualRejLot,
          warehouseLocation: 'WH-SHI/Reject',
          ownerPartnerId: null,
          qtyOnHand: qtyRej.toFixed(2),
          qtyReserved: '0.00',
          expiryDate: manualRejExpiry,
          qcStatus: 'rejected',
        })
        .returning();
      targetLotId = rejLot.id;
    }

    const rejNumber = await getNextCompanySequence(tx, shiCompanyId, 'REJ');
    const [createdRej] = await tx
      .insert(rejectRecords)
      .values({
        companyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        rejectNumber: rejNumber,
        rejectSource: input.rejectSource,
        productId: input.productId,
        lotId: targetLotId,
        moId: input.moId ?? null,
        locationCode: 'WH-SHI/Reject',
        qtyRejected: qtyRej.toFixed(3),
        qtyReturned: '0.000',
        qtyRemaining: qtyRej.toFixed(3),
        reason: input.reason?.trim() || `Reject ${input.rejectSource}`,
        status: 'quarantined_reject',
        validatedByUserId: ctx.actorUserId ?? userId,
      })
      .returning();

    await tx.insert(stockMoves).values({
      companyId: shiCompanyId,
      physicalCompanyId: shiCompanyId,
      ownerCompanyId: ownerCoId,
      productId: input.productId,
      lotId: targetLotId,
      fromLocation: fromLoc,
      toLocation: 'WH-SHI/Reject',
      qty: qtyRej.toFixed(3),
      stockStatus: 'rejected',
      sourceDocType: 'reject_manual',
      sourceDocId: createdRej.id,
      sourceDocNumber: createdRej.rejectNumber,
      actorUserId: ctx.actorUserId ?? userId,
      notes: `Reject ${input.rejectSource} (${createdRej.rejectNumber})`,
    });

    return createdRej;
  });
}

export {
  listFgReadyToShip,
  createDeliveryInstruction,
  sendDeliveryInstruction,
  createInternalWarehouseDo,
  pickInternalWarehouseDo,
  validateInternalWarehouseDo,
  createCustomerDeliveryOrder,
  updateCustomerDoTracking,
  createTradingSalesInvoiceDraft,
  createShiServiceInvoiceDraft,
  postStep6Invoice,
  payStep6Invoice,
} from './step6.ts';

// ============================================================================
// TAHAP 1 (ODOO 19 MRP): WORKCENTERS, BOM OPERATIONS & MO WORKORDERS
// ============================================================================

async function assertMoMaterialsAndPickingReady(
  tx: DbExecutor,
  mo: { id: number; moNumber: string },
  moves: Array<{ status: string }>,
  mcReady: boolean
) {
  const hasShortage = moves.some(
    (m) =>
      m.status === 'shortage_pr' ||
      m.status === 'shortage_po' ||
      m.status === 'shortage_client'
  );
  if (hasShortage) {
    throw new Error(
      'Bahan baku masih kurang (PR/Titipan Klien belum terpenuhi). Selesaikan pengadaan dan picking bahan terlebih dahulu.'
    );
  }

  if (mcReady && moves.length > 0) {
    const pickings = await tx
      .select()
      .from(componentPickingRequests)
      .where(
        and(
          eq(componentPickingRequests.moId, mo.id),
          sql`${componentPickingRequests.status} <> 'cancelled'`
        )
      );
    if (pickings.length === 0) {
      throw new Error(
        'Component Picking Request belum dibuat. Buat dan proses picking komponen dari Gudang terlebih dahulu.'
      );
    }
    const hasProductionReceipt = pickings.some(
      (p) => p.status === 'received_by_production' || p.status === 'done'
    );
    const hasPendingPicking = pickings.some(
      (p) =>
        p.status === 'waiting_warehouse' ||
        p.status === 'partially_picked' ||
        p.status === 'picked_by_warehouse'
    );
    if (!hasProductionReceipt || hasPendingPicking) {
      throw new Error(
        'Gudang wajib menyelesaikan picking komponen (WH-SHI/RM -> WH-SHI/Production) dan Produksi wajib mengonfirmasi penerimaan komponen sebelum produksi dimulai.'
      );
    }
  }
}

export async function syncMoWorkordersFromBom(
  tx: DbExecutor,
  mo: { id: number; bomId: number; scheduledDate: string },
  userId: number,
  companyId: number
) {
  if (!isMultiCompanySchemaReady() || !companyId) return [];
  const existing = await tx
    .select()
    .from(moWorkorders)
    .where(eq(moWorkorders.moId, mo.id))
    .orderBy(asc(moWorkorders.sequence), asc(moWorkorders.id));
  if (existing.length > 0) return existing;

  const ops = await tx
    .select()
    .from(bomOperations)
    .where(eq(bomOperations.bomId, mo.bomId))
    .orderBy(asc(bomOperations.sequence), asc(bomOperations.id));
  if (ops.length === 0) return [];

  const createdRows: Array<typeof moWorkorders.$inferSelect> = [];
  let prevWoId: number | null = null;
  const firstSeq = ops[0].sequence;

  for (const op of ops) {
    const isFirstWave = op.sequence === firstSeq;
    const insertedRows: Array<typeof moWorkorders.$inferSelect> = await tx
      .insert(moWorkorders)
      .values({
        userId,
        companyId,
        moId: mo.id,
        bomOperationId: op.id,
        sequence: op.sequence,
        name: op.name,
        workcenterId: op.workcenterId,
        state: isFirstWave ? 'ready' : 'pending',
        durationExpectedMin: op.durationExpectedMin,
        durationRealMin: '0.0000',
        scheduledStart: mo.scheduledDate,
        blockedByWorkorderId: isFirstWave ? null : prevWoId,
        notes: op.notes || null,
      })
      .returning();
    const created = insertedRows[0];
    createdRows.push(created);
    prevWoId = created.id;
  }

  return createdRows;
}

export async function listWorkcenters(companyIds: number[]) {
  if (!isMultiCompanySchemaReady() || companyIds.length === 0) return [];
  return db
    .select()
    .from(workcenters)
    .where(inArray(workcenters.companyId, companyIds))
    .orderBy(asc(workcenters.code), asc(workcenters.id));
}

export async function createWorkcenter(
  userId: number,
  input: {
    code: string;
    name: string;
    capacityPerHour?: number;
    costPerHour?: number;
    workingState?: 'normal' | 'blocked' | 'done' | string;
    standard?: string | null;
    isActive?: boolean;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya perusahaan manufaktur (PT SHI) yang dapat mengelola Workcenter.');
  }
  const code = String(input.code || '').trim().toUpperCase();
  const name = String(input.name || '').trim();
  if (!code || !name) {
    throw new Error('Kode dan Nama Workcenter wajib diisi.');
  }
  const workingState = ['normal', 'blocked', 'done'].includes(String(input.workingState || 'normal'))
    ? String(input.workingState || 'normal')
    : 'normal';
  const capacity = Math.max(0, Number(input.capacityPerHour ?? 100));
  const cost = Math.max(0, Number(input.costPerHour ?? 0));

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: workcenters.id })
      .from(workcenters)
      .where(and(eq(workcenters.companyId, ctx.companyId!), eq(workcenters.code, code)))
      .limit(1);
    if (existing) {
      throw new Error(`Kode Workcenter ${code} sudah terdaftar.`);
    }

    const [created] = await tx
      .insert(workcenters)
      .values({
        userId,
        companyId: ctx.companyId!,
        code,
        name,
        capacityPerHour: capacity.toFixed(2),
        costPerHour: cost.toFixed(2),
        workingState,
        standard: input.standard?.trim() || null,
        isActive: input.isActive !== false,
      })
      .returning();

    await writeAuditLog(tx, {
      companyId: ctx.companyId!,
      userId: ctx.actorUserId ?? userId,
      action: 'create_workcenter',
      entityType: 'workcenter',
      entityId: created.id,
      summary: `Membuat Workcenter ${created.code} — ${created.name}`,
    });

    return created;
  });
}

export async function updateWorkcenter(
  userId: number,
  workcenterId: number,
  input: {
    code?: string;
    name?: string;
    capacityPerHour?: number;
    costPerHour?: number;
    workingState?: 'normal' | 'blocked' | 'done' | string;
    standard?: string | null;
    isActive?: boolean;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya perusahaan manufaktur (PT SHI) yang dapat mengubah Workcenter.');
  }

  return db.transaction(async (tx) => {
    const [wc] = await tx
      .select()
      .from(workcenters)
      .where(and(eq(workcenters.id, workcenterId), eq(workcenters.companyId, ctx.companyId!)))
      .for('update');
    if (!wc) throw new Error('Workcenter tidak ditemukan.');

    const nextCode = input.code !== undefined ? input.code.trim().toUpperCase() : wc.code;
    const nextName = input.name !== undefined ? input.name.trim() : wc.name;
    if (!nextCode || !nextName) {
      throw new Error('Kode dan Nama Workcenter tidak boleh kosong.');
    }
    if (nextCode !== wc.code) {
      const [dup] = await tx
        .select({ id: workcenters.id })
        .from(workcenters)
        .where(and(eq(workcenters.companyId, ctx.companyId!), eq(workcenters.code, nextCode)))
        .limit(1);
      if (dup) throw new Error(`Kode Workcenter ${nextCode} sudah digunakan.`);
    }

    const nextState =
      input.workingState !== undefined
        ? ['normal', 'blocked', 'done'].includes(input.workingState)
          ? input.workingState
          : wc.workingState
        : wc.workingState;

    const [updated] = await tx
      .update(workcenters)
      .set({
        code: nextCode,
        name: nextName,
        capacityPerHour:
          input.capacityPerHour !== undefined
            ? Math.max(0, Number(input.capacityPerHour)).toFixed(2)
            : wc.capacityPerHour,
        costPerHour:
          input.costPerHour !== undefined
            ? Math.max(0, Number(input.costPerHour)).toFixed(2)
            : wc.costPerHour,
        workingState: nextState,
        standard:
          input.standard !== undefined ? input.standard?.trim() || null : wc.standard,
        isActive: input.isActive !== undefined ? Boolean(input.isActive) : wc.isActive,
      })
      .where(eq(workcenters.id, wc.id))
      .returning();

    await writeAuditLog(tx, {
      companyId: ctx.companyId!,
      userId: ctx.actorUserId ?? userId,
      action: 'update_workcenter',
      entityType: 'workcenter',
      entityId: updated.id,
      summary: `Memperbarui Workcenter ${updated.code} — ${updated.name}`,
    });

    return updated;
  });
}

export async function listBomOperations(bomId: number) {
  if (!isMultiCompanySchemaReady()) return [];
  return db
    .select()
    .from(bomOperations)
    .where(eq(bomOperations.bomId, bomId))
    .orderBy(asc(bomOperations.sequence), asc(bomOperations.id));
}

export async function saveBomOperations(
  userId: number,
  bomId: number,
  operations: Array<{
    sequence: number;
    name: string;
    workcenterId: number;
    durationExpectedMin: number;
    notes?: string | null;
  }>,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya perusahaan manufaktur (PT SHI) yang dapat mengatur Routing BoM.');
  }

  return db.transaction(async (tx) => {
    const [bom] = await tx
      .select()
      .from(boms)
      .where(and(eq(boms.id, bomId), eq(boms.userId, userId)))
      .limit(1);
    if (!bom) throw new Error('Formula BoM tidak ditemukan.');
    if (bom.companyId && bom.companyId !== ctx.companyId) {
      throw new Error('Formula BoM bukan milik perusahaan aktif.');
    }

    const companyWcs = await tx
      .select({ id: workcenters.id })
      .from(workcenters)
      .where(eq(workcenters.companyId, ctx.companyId!));
    const validWcIds = new Set(companyWcs.map((w) => w.id));

    const normalized = operations.map((op, idx) => {
      const name = String(op.name || '').trim();
      const wcId = Number(op.workcenterId);
      const seq = Math.max(1, Math.round(Number(op.sequence ?? (idx + 1) * 10)));
      const dur = Math.max(0.1, Number(op.durationExpectedMin ?? 30));
      if (!name) throw new Error(`Nama operasi baris #${idx + 1} wajib diisi.`);
      if (!Number.isInteger(wcId) || !validWcIds.has(wcId)) {
        throw new Error(`Workcenter pada operasi "${name}" tidak valid untuk PT SHI.`);
      }
      if (!Number.isFinite(dur) || dur <= 0) {
        throw new Error(`Durasi ekspektasi pada operasi "${name}" harus lebih dari 0 menit.`);
      }
      return {
        userId,
        companyId: ctx.companyId!,
        bomId: bom.id,
        sequence: seq,
        name,
        workcenterId: wcId,
        durationExpectedMin: dur.toFixed(2),
        notes: op.notes?.trim() || null,
      };
    });

    await tx.delete(bomOperations).where(eq(bomOperations.bomId, bom.id));
    const inserted =
      normalized.length > 0
        ? await tx.insert(bomOperations).values(normalized).returning()
        : [];

    await logBomChange(tx, {
      userId,
      companyId: ctx.companyId!,
      bomId: bom.id,
      changedByUserId: ctx.actorUserId ?? userId,
      fieldName: 'operations',
      oldValue: null,
      newValue: `${inserted.length} operasi routing`,
      summary: `Memperbarui ${inserted.length} operasi routing BoM ${bom.code}`,
    });

    await writeAuditLog(tx, {
      companyId: ctx.companyId!,
      userId: ctx.actorUserId ?? userId,
      action: 'save_bom_operations',
      entityType: 'bom',
      entityId: bom.id,
      summary: `Memperbarui ${inserted.length} operasi routing BoM ${bom.code} (${bom.version})`,
    });

    return inserted;
  });
}

export async function createManualMoWorkorder(
  userId: number,
  moId: number,
  input: {
    sequence?: number;
    name: string;
    workcenterId: number;
    durationExpectedMin?: number;
    scheduledStart?: string | null;
    notes?: string | null;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya perusahaan manufaktur (PT SHI) yang dapat menambah Work Order.');
  }
  const opName = String(input.name || '').trim();
  if (!opName) throw new Error('Nama operasi Work Order wajib diisi.');

  return db.transaction(async (tx) => {
    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(and(eq(manufacturingOrders.id, moId), eq(manufacturingOrders.companyId, ctx.companyId!)))
      .for('update');
    if (!mo) throw new Error('Manufacturing Order tidak ditemukan.');
    if (mo.stage === 'done' || mo.stage === 'cancelled') {
      throw new Error(`MO ${mo.moNumber} sudah berstatus "${mo.stage}".`);
    }

    const [wc] = await tx
      .select()
      .from(workcenters)
      .where(and(eq(workcenters.id, Number(input.workcenterId)), eq(workcenters.companyId, ctx.companyId!)))
      .limit(1);
    if (!wc) throw new Error('Workcenter tidak ditemukan pada perusahaan aktif.');

    const existingWos = await tx
      .select()
      .from(moWorkorders)
      .where(eq(moWorkorders.moId, mo.id))
      .orderBy(asc(moWorkorders.sequence), asc(moWorkorders.id));

    const maxSeq = existingWos.reduce((mx, w) => Math.max(mx, w.sequence), 0);
    const seq = Math.max(1, Math.round(Number(input.sequence ?? maxSeq + 10)));
    const unfinishedPredecessors = existingWos.filter(
      (w) => w.state !== 'cancel' && w.sequence < seq && w.state !== 'done'
    );
    const blocker = unfinishedPredecessors[unfinishedPredecessors.length - 1] ?? null;

    const [created] = await tx
      .insert(moWorkorders)
      .values({
        userId,
        companyId: ctx.companyId!,
        moId: mo.id,
        bomOperationId: null,
        sequence: seq,
        name: opName,
        workcenterId: wc.id,
        state: blocker ? 'pending' : 'ready',
        durationExpectedMin: Math.max(0.1, Number(input.durationExpectedMin ?? 30)).toFixed(2),
        durationRealMin: '0.0000',
        scheduledStart: input.scheduledStart?.trim() || mo.scheduledDate,
        blockedByWorkorderId: blocker ? blocker.id : null,
        notes: input.notes?.trim() || null,
      })
      .returning();

    await syncMoState(tx, mo.id);
    return created;
  });
}

export async function startMoWorkorder(
  userId: number,
  workorderId: number,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat memulai Work Order.');
  }

  return db.transaction(async (tx) => {
    const [wo] = await tx
      .select()
      .from(moWorkorders)
      .where(and(eq(moWorkorders.id, workorderId), eq(moWorkorders.companyId, ctx.companyId!)))
      .for('update');
    if (!wo) throw new Error('Work Order tidak ditemukan.');

    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(and(eq(manufacturingOrders.id, wo.moId), eq(manufacturingOrders.companyId, ctx.companyId!)))
      .for('update');
    if (!mo) throw new Error('Manufacturing Order terkait tidak ditemukan.');
    if (mo.stage === 'cancelled' || mo.stage === 'done') {
      throw new Error(`MO ${mo.moNumber} sudah berstatus "${mo.stage}".`);
    }
    if (mo.stage === 'draft') {
      throw new Error(`Konfirmasi jadwal MO ${mo.moNumber} (Draft -> Cek Bahan) terlebih dahulu sebelum memulai Work Order.`);
    }
    if (wo.state === 'done' || wo.state === 'cancel') {
      throw new Error(`Work Order "${wo.name}" sudah berstatus ${wo.state}.`);
    }
    if (wo.state === 'progress') {
      throw new Error(`Work Order "${wo.name}" sedang berjalan.`);
    }

    if (wo.workcenterId) {
      const [wc] = await tx
        .select()
        .from(workcenters)
        .where(eq(workcenters.id, wo.workcenterId))
        .limit(1);
      if (wc && (!wc.isActive || wc.workingState === 'blocked')) {
        throw new Error(`Workcenter ${wc.code} (${wc.name}) sedang diblokir / nonaktif.`);
      }
    }

    const allWos = await tx
      .select()
      .from(moWorkorders)
      .where(eq(moWorkorders.moId, mo.id))
      .orderBy(asc(moWorkorders.sequence), asc(moWorkorders.id));

    const unfinishedPredecessors = allWos.filter(
      (other) =>
        other.id !== wo.id &&
        other.state !== 'cancel' &&
        other.sequence < wo.sequence &&
        other.state !== 'done'
    );
    if (unfinishedPredecessors.length > 0) {
      throw new Error(
        `Work Order "${wo.name}" masih menunggu workorder sebelumnya selesai (${unfinishedPredecessors.map((p) => p.name).join(', ')}).`
      );
    }

    const moves = await tx
      .select()
      .from(moMaterialMoves)
      .where(eq(moMaterialMoves.moId, mo.id));
    if (mo.stage === 'material_check') {
      await assertMoMaterialsAndPickingReady(tx, mo, moves, true);
    }

    const now = new Date();
    const [updatedWo] = await tx
      .update(moWorkorders)
      .set({
        state: 'progress',
        startedAt: now,
        operatorUserId: ctx.actorUserId ?? userId,
        blockedByWorkorderId: null,
      })
      .where(eq(moWorkorders.id, wo.id))
      .returning();

    const firstSeq = allWos.filter((w) => w.state !== 'cancel')[0]?.sequence ?? wo.sequence;
    let nextMoStage = mo.stage;
    if (mo.stage === 'material_check') {
      nextMoStage = 'weighing_mixing';
    } else if (
      mo.stage === 'weighing_mixing' &&
      wo.sequence > firstSeq &&
      !/qc/i.test(wo.name)
    ) {
      nextMoStage = 'filling_packaging';
    }

    let updatedMo = mo;
    if (nextMoStage !== mo.stage) {
      const [mUp] = await tx
        .update(manufacturingOrders)
        .set({ stage: nextMoStage })
        .where(eq(manufacturingOrders.id, mo.id))
        .returning();
      updatedMo = mUp;
    }

    const computedState = await syncMoState(tx, mo.id);
    updatedMo = { ...updatedMo, state: computedState };

    await writeAuditLog(tx, {
      companyId: ctx.companyId!,
      userId: ctx.actorUserId ?? userId,
      action: 'start_workorder',
      entityType: 'mo_workorder',
      entityId: wo.id,
      summary: `Memulai Work Order "${wo.name}" pada ${mo.moNumber}${nextMoStage !== mo.stage ? ` (MO -> ${nextMoStage})` : ''} [state=${computedState}]`,
    });

    return { workorder: updatedWo, manufacturingOrder: updatedMo };
  });
}

export async function pauseMoWorkorder(
  userId: number,
  workorderId: number,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat menjeda Work Order.');
  }

  return db.transaction(async (tx) => {
    const [wo] = await tx
      .select()
      .from(moWorkorders)
      .where(and(eq(moWorkorders.id, workorderId), eq(moWorkorders.companyId, ctx.companyId!)))
      .for('update');
    if (!wo) throw new Error('Work Order tidak ditemukan.');
    if (wo.state !== 'progress') {
      throw new Error(`Hanya Work Order berstatus Berjalan (progress) yang dapat di-Pause.`);
    }

    const elapsedMin = wo.startedAt
      ? Math.max(0, (Date.now() - new Date(wo.startedAt).getTime()) / 60000)
      : 0;
    const totalRealMin = Number(wo.durationRealMin || 0) + elapsedMin;

    const [updatedWo] = await tx
      .update(moWorkorders)
      .set({
        state: 'ready',
        startedAt: null,
        durationRealMin: totalRealMin.toFixed(4),
      })
      .where(eq(moWorkorders.id, wo.id))
      .returning();

    const computedState = await syncMoState(tx, wo.moId);
    const [latestMo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(eq(manufacturingOrders.id, wo.moId))
      .limit(1);

    await writeAuditLog(tx, {
      companyId: ctx.companyId!,
      userId: ctx.actorUserId ?? userId,
      action: 'pause_workorder',
      entityType: 'mo_workorder',
      entityId: wo.id,
      summary: `Pause Work Order "${wo.name}" (akumulasi ${totalRealMin.toFixed(2)} menit)`,
    });

    return {
      ...updatedWo,
      manufacturingOrder: latestMo ? { ...latestMo, state: computedState } : null,
    };
  });
}

export async function doneMoWorkorder(
  userId: number,
  workorderId: number,
  input?: { durationRealMin?: number; notes?: string },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat menyelesaikan Work Order.');
  }

  return db.transaction(async (tx) => {
    const [wo] = await tx
      .select()
      .from(moWorkorders)
      .where(and(eq(moWorkorders.id, workorderId), eq(moWorkorders.companyId, ctx.companyId!)))
      .for('update');
    if (!wo) throw new Error('Work Order tidak ditemukan.');

    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(and(eq(manufacturingOrders.id, wo.moId), eq(manufacturingOrders.companyId, ctx.companyId!)))
      .for('update');
    if (!mo) throw new Error('Manufacturing Order terkait tidak ditemukan.');
    if (mo.stage === 'cancelled' || mo.stage === 'done') {
      throw new Error(`MO ${mo.moNumber} sudah berstatus "${mo.stage}".`);
    }
    if (mo.stage === 'draft') {
      throw new Error(`Konfirmasi jadwal MO ${mo.moNumber} terlebih dahulu.`);
    }
    if (wo.state === 'done' || wo.state === 'cancel') {
      throw new Error(`Work Order "${wo.name}" sudah berstatus ${wo.state}.`);
    }

    const allWos = await tx
      .select()
      .from(moWorkorders)
      .where(eq(moWorkorders.moId, mo.id))
      .orderBy(asc(moWorkorders.sequence), asc(moWorkorders.id))
      .for('update');

    const unfinishedPredecessors = allWos.filter(
      (other) =>
        other.id !== wo.id &&
        other.state !== 'cancel' &&
        other.sequence < wo.sequence &&
        other.state !== 'done'
    );
    if (unfinishedPredecessors.length > 0) {
      throw new Error(
        `Work Order "${wo.name}" tidak dapat diselesaikan sebelum workorder sebelumnya selesai (${unfinishedPredecessors.map((p) => p.name).join(', ')}).`
      );
    }

    const moves = await tx
      .select()
      .from(moMaterialMoves)
      .where(eq(moMaterialMoves.moId, mo.id));
    if (mo.stage === 'material_check') {
      await assertMoMaterialsAndPickingReady(tx, mo, moves, true);
    }

    const elapsedMin = wo.startedAt
      ? Math.max(0, (Date.now() - new Date(wo.startedAt).getTime()) / 60000)
      : 0;
    const totalRealMin =
      input?.durationRealMin !== undefined && Number.isFinite(Number(input.durationRealMin))
        ? Math.max(0, Number(input.durationRealMin))
        : Number(wo.durationRealMin || 0) + elapsedMin;

    const now = new Date();
    const [updatedWo] = await tx
      .update(moWorkorders)
      .set({
        state: 'done',
        startedAt: null,
        finishedAt: now,
        durationRealMin: totalRealMin.toFixed(4),
        operatorUserId: wo.operatorUserId ?? ctx.actorUserId ?? userId,
        blockedByWorkorderId: null,
        notes: input?.notes !== undefined ? input.notes : wo.notes,
      })
      .where(eq(moWorkorders.id, wo.id))
      .returning();

    // Unblock next pending workorders whose predecessors (sequence < candidate.sequence) are all done
    const refreshedMap = new Map<number, typeof moWorkorders.$inferSelect>(
      allWos.map((w) => [w.id, w.id === wo.id ? updatedWo : w])
    );
    const activeWos = Array.from(refreshedMap.values()).filter((w) => w.state !== 'cancel');

    for (const candidate of activeWos) {
      if (candidate.state !== 'pending') continue;
      const stillBlocked = activeWos.some(
        (other) => other.sequence < candidate.sequence && other.state !== 'done'
      );
      if (!stillBlocked) {
        const [unblocked] = await tx
          .update(moWorkorders)
          .set({ state: 'ready', blockedByWorkorderId: null })
          .where(eq(moWorkorders.id, candidate.id))
          .returning();
        refreshedMap.set(candidate.id, unblocked);
      }
    }

    let nextMoStage = mo.stage;
    if (mo.stage === 'material_check') {
      nextMoStage = 'weighing_mixing';
    }
    let updatedMo = mo;
    if (nextMoStage !== mo.stage) {
      const [mUp] = await tx
        .update(manufacturingOrders)
        .set({ stage: nextMoStage })
        .where(eq(manufacturingOrders.id, mo.id))
        .returning();
      updatedMo = mUp;
    }

    const computedState = await syncMoState(tx, mo.id);
    updatedMo = { ...updatedMo, state: computedState };

    await writeAuditLog(tx, {
      companyId: ctx.companyId!,
      userId: ctx.actorUserId ?? userId,
      action: 'done_workorder',
      entityType: 'mo_workorder',
      entityId: wo.id,
      summary: `Menyelesaikan Work Order "${wo.name}" pada ${mo.moNumber} (durasi real ${totalRealMin.toFixed(2)} menit, state=${computedState})`,
    });

    return {
      workorder: updatedWo,
      workorders: Array.from(refreshedMap.values()),
      manufacturingOrder: updatedMo,
    };
  });
}

// ============================================================================
// TAHAP 2: BOM CONSUMPTION MODE, UPDATE MO QTY & RESET MO TO DRAFT
// ============================================================================

export async function updateBomConsumption(
  userId: number,
  bomId: number,
  consumption: 'flexible' | 'warning' | 'strict' | string,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat mengubah kebijakan konsumsi BoM.');
  }
  const mode = normalizeBomConsumption(consumption);
  return db.transaction(async (tx) => {
    const [bom] = await tx
      .select()
      .from(boms)
      .where(and(eq(boms.id, bomId), eq(boms.userId, userId)))
      .limit(1);
    if (!bom) throw new Error('Formula BoM tidak ditemukan.');
    if (bom.companyId && bom.companyId !== ctx.companyId) {
      throw new Error('Formula BoM bukan milik perusahaan aktif.');
    }

    const [updated] = await tx
      .update(boms)
      .set({ consumption: mode })
      .where(eq(boms.id, bom.id))
      .returning();

    await logBomChange(tx, {
      userId,
      companyId: ctx.companyId!,
      bomId: bom.id,
      changedByUserId: ctx.actorUserId ?? userId,
      fieldName: 'consumption',
      oldValue: bom.consumption || 'flexible',
      newValue: mode,
      summary: `Kebijakan konsumsi diubah dari "${bom.consumption || 'flexible'}" ke "${mode}"`,
    });

    await writeAuditLog(tx, {
      companyId: ctx.companyId!,
      userId: ctx.actorUserId ?? userId,
      action: 'update_bom_consumption',
      entityType: 'bom',
      entityId: bom.id,
      summary: `Mengubah kebijakan konsumsi BoM ${bom.code} (${bom.version || 'v1.0'}) ke "${mode}"`,
    });

    return updated;
  });
}

export async function updateMoQtyToProduce(
  userId: number,
  moId: number,
  newQtyInput: number,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError(
      'err.common.multiCompanyRequired',
      undefined,
      'Skema Multi-Company & konteks perusahaan aktif diperlukan.'
    );
  }
  if (ctx.companyRole === 'trading') {
    throw appError(
      'err.mo.qtyChangeOnlyShi',
      undefined,
      'Hanya PT SHI (manufacturer_maklon) yang dapat mengubah qty produksi MO.'
    );
  }
  const newQty = Number(newQtyInput);
  if (!Number.isFinite(newQty) || newQty <= 0) {
    throw appError(
      'err.mo.qtyInvalidNumber',
      undefined,
      'Qty produksi baru harus berupa angka lebih dari 0.'
    );
  }

  const shiCompanyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(and(eq(manufacturingOrders.id, moId), eq(manufacturingOrders.companyId, shiCompanyId)))
      .for('update');
    if (!mo) {
      throw appError('err.mo.notFound', undefined, 'Manufacturing Order tidak ditemukan.');
    }

    const existingWos = await tx
      .select({ state: moWorkorders.state })
      .from(moWorkorders)
      .where(eq(moWorkorders.moId, mo.id));
    const currentState = computeMoState(mo.stage, existingWos);
    if (currentState !== 'draft' && currentState !== 'confirmed') {
      throw appError(
        'err.mo.qtyChangeBlockedByState',
        { state: currentState },
        `Qty produksi hanya dapat diubah sebelum produksi dimulai (state saat ini: "${currentState}").`
      );
    }

    const pickings = await tx
      .select()
      .from(componentPickingRequests)
      .where(
        and(
          eq(componentPickingRequests.moId, mo.id),
          sql`${componentPickingRequests.status} <> 'cancelled'`
        )
      );
    if (
      pickings.some(
        (p) =>
          p.status === 'picked_by_warehouse' ||
          p.status === 'received_by_production' ||
          p.status === 'done'
      )
    ) {
      throw appError(
        'err.mo.qtyChangeBlockedByPicking',
        undefined,
        'Komponen sudah dipick dari gudang. Batalkan atau retur picking terlebih dahulu sebelum mengubah qty produksi.'
      );
    }

    const oldMoves = await tx
      .select()
      .from(moMaterialMoves)
      .where(eq(moMaterialMoves.moId, mo.id));
    if (oldMoves.some((m) => Number(m.qtyConsumed || 0) > 0 || m.status === 'consumed')) {
      throw appError(
        'err.mo.qtyChangeBlockedByConsumption',
        undefined,
        'MO sudah memiliki catatan konsumsi komponen sehingga qty produksi tidak dapat diubah.'
      );
    }

    // Release existing lot reservations before recalculating mo_material_moves
    for (const oldMv of oldMoves) {
      const oldRes = Number(oldMv.qtyReserved || 0);
      if (oldRes > 0 && oldMv.lotId) {
        const [lot] = await tx
          .select()
          .from(stockLots)
          .where(eq(stockLots.id, oldMv.lotId))
          .for('update');
        if (lot) {
          await tx
            .update(stockLots)
            .set({ qtyReserved: Math.max(0, Number(lot.qtyReserved) - oldRes).toFixed(2) })
            .where(eq(stockLots.id, lot.id));
        }
      }
    }

    // Cancel stale waiting_warehouse picking requests because qty changed
    for (const pk of pickings) {
      if (pk.status === 'waiting_warehouse' || pk.status === 'partially_picked') {
        await tx
          .update(componentPickingRequests)
          .set({
            status: 'cancelled',
            notes: `${pk.notes ? `${pk.notes} | ` : ''}Dibatalkan otomatis karena qty MO diubah ke ${newQty.toFixed(2)}`,
          })
          .where(eq(componentPickingRequests.id, pk.id));
      }
    }

    const [bom] = await tx.select().from(boms).where(eq(boms.id, mo.bomId)).limit(1);
    const bomLineRows = bom
      ? await tx.select().from(bomLines).where(eq(bomLines.bomId, bom.id))
      : [];

    const oldQty = Math.max(0.001, Number(mo.qtyToProduce || 1));
    const batchBase = Math.max(
      1,
      Number(mo.bomBatchSizeSnapshot || bom?.batchSize || 1)
    );
    const scale = newQty / batchBase;

    const plannedItems: Array<{
      componentId: number;
      supplySource: string;
      qtyRequired: number;
    }> = [];

    if (bomLineRows.length > 0) {
      for (const bl of bomLineRows) {
        const allowanceFactor = 1 + Math.max(0, Number(bl.allowancePct || 0)) / 100;
        const reqQty = Number((Number(bl.qtyPerBatch || 0) * scale * allowanceFactor).toFixed(3));
        if (reqQty > 0) {
          plannedItems.push({
            componentId: bl.componentId,
            supplySource: bl.supplySource,
            qtyRequired: reqQty,
          });
        }
      }
    } else {
      const ratio = newQty / oldQty;
      for (const oldMv of oldMoves) {
        const reqQty = Number((Number(oldMv.qtyRequired || 0) * ratio).toFixed(3));
        if (reqQty > 0) {
          plannedItems.push({
            componentId: oldMv.componentId,
            supplySource: oldMv.supplySource,
            qtyRequired: reqQty,
          });
        }
      }
    }

    await tx.delete(moMaterialMoves).where(eq(moMaterialMoves.moId, mo.id));

    let hasPrShortage = false;
    let hasClientShortage = false;
    const ownerId = mo.ownerCompanyId ?? shiCompanyId;
    for (const item of plannedItems) {
      const matchingLots = await getAvailableLotsForComponent(
        tx,
        userId,
        item.componentId,
        item.supplySource,
        mo.clientId,
        mo.ownerCompanyId ?? null,
        shiCompanyId,
        true
      );
      const totalAvailable = Number(
        matchingLots
          .reduce((sum, lot) => sum + Math.max(0, Number(lot.qtyOnHand) - Number(lot.qtyReserved)), 0)
          .toFixed(3)
      );
      const toReserve = Number(Math.min(totalAvailable, item.qtyRequired).toFixed(3));
      const { primaryLotId, reserved } =
        toReserve > 0
          ? await reserveFromLots(tx, matchingLots, toReserve)
          : { primaryLotId: null, reserved: 0 };
      const shortage = Number(Math.max(0, item.qtyRequired - reserved).toFixed(3));
      let status = 'ready';
      if (shortage > 0.001) {
        if (item.supplySource === 'client_provided') {
          hasClientShortage = true;
          status = 'shortage_client';
        } else {
          hasPrShortage = true;
          status = 'shortage_pr';
        }
      }

      await tx.insert(moMaterialMoves).values({
        userId,
        companyId: shiCompanyId,
        ownerCompanyId: ownerId,
        moId: mo.id,
        componentId: item.componentId,
        supplySource: item.supplySource,
        qtyRequired: item.qtyRequired.toFixed(3),
        qtyAvailable: totalAvailable.toFixed(3),
        qtyReserved: reserved.toFixed(3),
        qtyPicked: '0.000',
        qtyConsumed: '0.000',
        qtyReturned: '0.000',
        lotId: primaryLotId,
        status,
      });
    }

    const nextMaterialStatus =
      hasPrShortage && hasClientShortage
        ? 'waiting_both'
        : hasClientShortage
          ? 'waiting_client_material'
          : hasPrShortage
            ? 'waiting_pr'
            : 'ready';

    const nextState = computeMoState(mo.stage, existingWos);
    const [updatedMo] = await tx
      .update(manufacturingOrders)
      .set({
        qtyToProduce: newQty.toFixed(2),
        materialStatus: nextMaterialStatus,
        state: nextState,
      })
      .where(eq(manufacturingOrders.id, mo.id))
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'update_mo_qty_to_produce',
      entityType: 'manufacturing_order',
      entityId: mo.id,
      summary: `Mengubah qty produksi ${mo.moNumber} dari ${oldQty.toFixed(2)} menjadi ${newQty.toFixed(2)} & menghitung ulang ${plannedItems.length} komponen`,
      beforeJson: JSON.stringify({ qtyToProduce: mo.qtyToProduce, materialStatus: mo.materialStatus }),
      afterJson: JSON.stringify({ qtyToProduce: updatedMo.qtyToProduce, materialStatus: nextMaterialStatus }),
    });

    return updatedMo;
  });
}

export async function resetMoToDraft(
  userId: number,
  moId: number,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat mengembalikan MO ke Draft.');
  }

  const shiCompanyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(and(eq(manufacturingOrders.id, moId), eq(manufacturingOrders.companyId, shiCompanyId)))
      .for('update');
    if (!mo) throw new Error('Manufacturing Order tidak ditemukan.');

    const existingWos = await tx
      .select()
      .from(moWorkorders)
      .where(eq(moWorkorders.moId, mo.id));
    const currentState = computeMoState(mo.stage, existingWos);

    if (currentState !== 'draft' && currentState !== 'confirmed' && currentState !== 'cancel') {
      throw new Error(
        `Hanya MO berstatus Draft, Confirmed, atau Cancel yang dapat dikembalikan ke Draft (state saat ini: "${currentState}").`
      );
    }

    const moves = await tx
      .select()
      .from(moMaterialMoves)
      .where(eq(moMaterialMoves.moId, mo.id));
    if (moves.some((m) => Number(m.qtyConsumed || 0) > 0 || m.status === 'consumed')) {
      throw new Error(
        `MO ${mo.moNumber} sudah memiliki konsumsi bahan dan tidak dapat dikembalikan ke Draft.`
      );
    }

    const outputs = await tx
      .select({ id: productionOutputs.id })
      .from(productionOutputs)
      .where(eq(productionOutputs.moId, mo.id))
      .limit(1);
    if (outputs.length > 0) {
      throw new Error(
        `MO ${mo.moNumber} sudah memiliki laporan output produksi dan tidak dapat dikembalikan ke Draft.`
      );
    }

    const pickings = await tx
      .select()
      .from(componentPickingRequests)
      .where(eq(componentPickingRequests.moId, mo.id));
    if (
      pickings.some(
        (p) =>
          p.status === 'picked_by_warehouse' ||
          p.status === 'received_by_production' ||
          p.status === 'done'
      )
    ) {
      throw new Error(
        'Komponen sudah dipick dari gudang. Gunakan Material Return terlebih dahulu sebelum mengembalikan MO ke Draft.'
      );
    }

    if (existingWos.some((w) => w.state === 'progress' || w.state === 'done')) {
      throw new Error(
        'Sudah ada Work Order yang berjalan atau selesai sehingga MO tidak dapat dikembalikan ke Draft.'
      );
    }

    // Release lot reservations & reset moves to pending
    for (const m of moves) {
      const reservedQty = Number(m.qtyReserved || 0);
      if (reservedQty > 0 && m.lotId) {
        const [lot] = await tx
          .select()
          .from(stockLots)
          .where(eq(stockLots.id, m.lotId))
          .for('update');
        if (lot) {
          await tx
            .update(stockLots)
            .set({ qtyReserved: Math.max(0, Number(lot.qtyReserved) - reservedQty).toFixed(2) })
            .where(eq(stockLots.id, lot.id));
        }
      }
      await tx
        .update(moMaterialMoves)
        .set({ qtyReserved: '0.000', status: 'pending' })
        .where(eq(moMaterialMoves.id, m.id));
    }

    // Cancel any waiting pickings & clear unstarted workorders (regenerated on re-confirm)
    await tx
      .update(componentPickingRequests)
      .set({ status: 'cancelled' })
      .where(
        and(
          eq(componentPickingRequests.moId, mo.id),
          sql`${componentPickingRequests.status} IN ('waiting_warehouse', 'partially_picked')`
        )
      );

    await tx.delete(moWorkorders).where(eq(moWorkorders.moId, mo.id));

    const [updatedMo] = await tx
      .update(manufacturingOrders)
      .set({
        stage: 'draft',
        state: computeMoState('draft', []),
        materialStatus: 'checking',
      })
      .where(eq(manufacturingOrders.id, mo.id))
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'reset_mo_to_draft',
      entityType: 'manufacturing_order',
      entityId: mo.id,
      summary: `Mengembalikan MO ${mo.moNumber} dari ${currentState} (${mo.stage}) ke Draft`,
    });

    return updatedMo;
  });
}

// ============================================================================
// TAHAP 3: BOM TYPE (KIT / SUBCONTRACT), BYPRODUCTS, ALTERNATIVE GROUP,
//          CHANGE LOG & BULK COMPONENT REPLACE
// ============================================================================

export async function updateBomType(
  userId: number,
  bomId: number,
  input: { bomType: 'manufacture' | 'kit' | 'subcontract' | string; subcontractVendorId?: number | null },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat mengubah tipe BoM.');
  }
  const nextType = normalizeBomType(input.bomType);
  const nextVendorId =
    nextType === 'subcontract' && input.subcontractVendorId ? Number(input.subcontractVendorId) : null;

  return db.transaction(async (tx) => {
    const [bom] = await tx
      .select()
      .from(boms)
      .where(and(eq(boms.id, bomId), eq(boms.userId, userId)))
      .limit(1);
    if (!bom) throw new Error('Formula BoM tidak ditemukan.');
    if (bom.companyId && bom.companyId !== ctx.companyId) {
      throw new Error('Formula BoM bukan milik perusahaan aktif.');
    }

    if (nextType === 'subcontract' && nextVendorId) {
      const [vendor] = await tx
        .select({ id: partners.id })
        .from(partners)
        .where(and(eq(partners.id, nextVendorId), eq(partners.userId, userId)))
        .limit(1);
      if (!vendor) throw new Error('Vendor subkontrak tidak ditemukan di master partners.');
    }

    const [updated] = await tx
      .update(boms)
      .set({
        bomType: nextType,
        subcontractVendorId: nextVendorId,
      })
      .where(eq(boms.id, bom.id))
      .returning();

    if ((bom.bomType || 'manufacture') !== nextType) {
      await logBomChange(tx, {
        userId,
        companyId: ctx.companyId!,
        bomId: bom.id,
        changedByUserId: ctx.actorUserId ?? userId,
        fieldName: 'bom_type',
        oldValue: bom.bomType || 'manufacture',
        newValue: nextType,
        summary: `Tipe BoM diubah dari "${bom.bomType || 'manufacture'}" ke "${nextType}"`,
      });
    }
    if ((bom.subcontractVendorId ?? null) !== nextVendorId) {
      await logBomChange(tx, {
        userId,
        companyId: ctx.companyId!,
        bomId: bom.id,
        changedByUserId: ctx.actorUserId ?? userId,
        fieldName: 'subcontract_vendor_id',
        oldValue: bom.subcontractVendorId ? String(bom.subcontractVendorId) : null,
        newValue: nextVendorId ? String(nextVendorId) : null,
        summary: `Vendor subkontrak diperbarui ke ${nextVendorId ? `#${nextVendorId}` : '-'}`,
      });
    }

    await writeAuditLog(tx, {
      companyId: ctx.companyId!,
      userId: ctx.actorUserId ?? userId,
      action: 'update_bom_type',
      entityType: 'bom',
      entityId: bom.id,
      summary: `Mengubah tipe BoM ${bom.code} ke "${nextType}"`,
    });
    return updated;
  });
}

export async function saveBomByproducts(
  userId: number,
  bomId: number,
  byproductsInput: Array<{
    productId: number;
    qtyPerBatch: number;
    costSharePct?: number;
    notes?: string;
  }>,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat mengelola byproduct BoM.');
  }
  const clean = (byproductsInput || []).filter(
    (bp) => Number(bp.productId) > 0 && Number(bp.qtyPerBatch) > 0
  );
  const totalPct = validateByproductsCostShare(clean);

  return db.transaction(async (tx) => {
    const [bom] = await tx
      .select()
      .from(boms)
      .where(and(eq(boms.id, bomId), eq(boms.userId, userId)))
      .limit(1);
    if (!bom) throw new Error('Formula BoM tidak ditemukan.');
    if (bom.companyId && bom.companyId !== ctx.companyId) {
      throw new Error('Formula BoM bukan milik perusahaan aktif.');
    }

    const oldRows = await tx
      .select()
      .from(bomByproducts)
      .where(eq(bomByproducts.bomId, bom.id));

    await tx.delete(bomByproducts).where(eq(bomByproducts.bomId, bom.id));
    const inserted =
      clean.length > 0
        ? await tx
            .insert(bomByproducts)
            .values(
              clean.map((bp) => ({
                userId,
                companyId: ctx.companyId!,
                bomId: bom.id,
                productId: Number(bp.productId),
                qtyPerBatch: Math.max(0.001, Number(bp.qtyPerBatch)).toFixed(3),
                costSharePct: Math.max(0, Number(bp.costSharePct || 0)).toFixed(2),
                notes: bp.notes?.trim() || null,
              }))
            )
            .returning()
        : [];

    await logBomChange(tx, {
      userId,
      companyId: ctx.companyId!,
      bomId: bom.id,
      changedByUserId: ctx.actorUserId ?? userId,
      fieldName: 'byproducts',
      oldValue: `${oldRows.length} byproduct`,
      newValue: `${inserted.length} byproduct (total cost_share ${totalPct}%)`,
      summary: `Byproduct BoM diperbarui (${inserted.length} item, total cost share ${totalPct}%)`,
    });

    await writeAuditLog(tx, {
      companyId: ctx.companyId!,
      userId: ctx.actorUserId ?? userId,
      action: 'save_bom_byproducts',
      entityType: 'bom',
      entityId: bom.id,
      summary: `Menyimpan ${inserted.length} byproduct untuk BoM ${bom.code} (cost share ${totalPct}%)`,
    });

    return inserted;
  });
}

export async function updateBomLineAlternativeGroup(
  userId: number,
  bomLineId: number,
  alternativeGroup: string | null,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat mengubah grup alternatif komponen.');
  }
  const normalizedGroup = alternativeGroup?.trim() || null;

  return db.transaction(async (tx) => {
    const [line] = await tx
      .select()
      .from(bomLines)
      .where(and(eq(bomLines.id, bomLineId), eq(bomLines.userId, userId)))
      .limit(1);
    if (!line) throw new Error('Baris komponen BoM tidak ditemukan.');
    if (line.companyId && line.companyId !== ctx.companyId) {
      throw new Error('Baris komponen BoM bukan milik perusahaan aktif.');
    }

    const [updated] = await tx
      .update(bomLines)
      .set({ alternativeGroup: normalizedGroup })
      .where(eq(bomLines.id, line.id))
      .returning();

    if ((line.alternativeGroup ?? null) !== normalizedGroup) {
      await logBomChange(tx, {
        userId,
        companyId: ctx.companyId!,
        bomId: line.bomId,
        changedByUserId: ctx.actorUserId ?? userId,
        fieldName: `alternative_group:#${line.componentId}`,
        oldValue: line.alternativeGroup ?? null,
        newValue: normalizedGroup,
        summary: `Grup alternatif komponen #${line.componentId} diubah ke "${normalizedGroup || '-'}"`,
      });
    }

    return updated;
  });
}

export async function createSubcontractPoFromBom(
  userId: number,
  bomId: number,
  input: {
    qty: number;
    vendorId?: number | null;
    unitCost?: number;
    expectedDate?: string;
    notes?: string;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat menerbitkan PO subkontrak dari BoM.');
  }
  const qty = Number(input.qty || 0);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('Kuantitas PO subkontrak harus lebih dari 0.');
  }

  return db.transaction(async (tx) => {
    const [bom] = await tx
      .select()
      .from(boms)
      .where(and(eq(boms.id, bomId), eq(boms.userId, userId)))
      .limit(1);
    if (!bom) throw new Error('Formula BoM tidak ditemukan.');
    if (normalizeBomType(bom.bomType) !== 'subcontract') {
      throw new Error(`BoM ${bom.code} bukan tipe "subcontract". Ubah tipe BoM terlebih dahulu.`);
    }

    const vendorId = Number(input.vendorId || bom.subcontractVendorId || 0);
    if (!vendorId) {
      throw new Error('Vendor subkontrak wajib dipilih pada BoM atau saat membuat PO subkontrak.');
    }
    const [vendor] = await tx
      .select()
      .from(partners)
      .where(and(eq(partners.id, vendorId), eq(partners.userId, userId)))
      .limit(1);
    if (!vendor) throw new Error('Vendor subkontrak tidak ditemukan di master partners.');

    const [fg] = await tx
      .select()
      .from(products)
      .where(eq(products.id, bom.productId))
      .limit(1);

    const unitCost = Math.max(
      0,
      Math.round(Number(input.unitCost ?? bom.maklonFeePerUnit ?? fg?.unitCost ?? 0))
    );
    const totalCost = Math.round(unitCost * qty);
    const poNumber = await getNextCompanySequence(tx, ctx.companyId!, 'PO');

    const [po] = await tx
      .insert(purchaseOrders)
      .values({
        userId,
        companyId: ctx.companyId!,
        createdByUserId: ctx.actorUserId ?? userId,
        createdByCompanyId: ctx.companyId!,
        buyerCompanyId: ctx.companyId!,
        ownerCompanyId: ctx.companyId!,
        physicalCompanyId: ctx.companyId!,
        poScope: 'subcontract',
        poNumber,
        supplierId: vendor.id,
        productId: bom.productId,
        qty: qty.toFixed(2),
        unitCost,
        totalCost,
        state: 'purchase',
        expectedDate: input.expectedDate || addDaysDate(7),
        deliveryLocationCode: 'WH-SHI/FG',
        notes:
          input.notes?.trim() ||
          `[SUBCONTRACT_BOM:${bom.id}] PO Subkontrak BoM ${bom.code} ke ${vendor.name}`,
      })
      .returning();

    await tx.insert(purchaseOrderLines).values({
      userId,
      companyId: ctx.companyId!,
      purchaseOrderId: po.id,
      lineOrder: 1,
      productId: bom.productId,
      description: `${fg?.name || 'Produk Subkontrak'} (Subkontrak ${bom.code})`,
      uom: fg?.uom || 'Unit',
      qtyOrdered: qty.toFixed(2),
      unitCost,
      taxRate: '0.00',
      subtotal: totalCost,
    });

    await logBomChange(tx, {
      userId,
      companyId: ctx.companyId!,
      bomId: bom.id,
      changedByUserId: ctx.actorUserId ?? userId,
      fieldName: 'subcontract_po',
      oldValue: null,
      newValue: `${po.poNumber} (qty ${qty.toFixed(2)})`,
      summary: `PO Subkontrak ${po.poNumber} diterbitkan ke ${vendor.name}`,
    });

    await writeAuditLog(tx, {
      companyId: ctx.companyId!,
      userId: ctx.actorUserId ?? userId,
      action: 'create_subcontract_po',
      entityType: 'purchase_order',
      entityId: po.id,
      summary: `PO Subkontrak ${po.poNumber} dari BoM ${bom.code} ke ${vendor.name} (${qty} unit)`,
    });

    await writePoCreatedTracking(tx, {
      companyId: ctx.companyId!,
      poId: po.id,
      userId: ctx.actorUserId ?? userId,
      state: po.state,
    });

    return po;
  });
}

export async function resupplySubcontractPo(
  userId: number,
  poId: number,
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat mengirim resupply subkontrak.');
  }
  const shiCompanyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const [po] = await tx
      .select()
      .from(purchaseOrders)
      .where(and(eq(purchaseOrders.id, poId), eq(purchaseOrders.userId, userId)))
      .for('update');
    if (!po) throw new Error('PO Subkontrak tidak ditemukan.');
    if (po.poScope !== 'subcontract') {
      throw new Error(`PO ${po.poNumber} bukan PO subkontrak.`);
    }

    const bomIdMatch = String(po.notes || '').match(/\[SUBCONTRACT_BOM:(\d+)\]/);
    const bomRows = bomIdMatch
      ? await tx.select().from(boms).where(eq(boms.id, Number(bomIdMatch[1]))).limit(1)
      : await tx
          .select()
          .from(boms)
          .where(
            and(
              eq(boms.userId, userId),
              eq(boms.productId, po.productId!),
              eq(boms.bomType, 'subcontract')
            )
          )
          .orderBy(desc(boms.isActive), desc(boms.id))
          .limit(1);
    const bom = bomRows[0];
    if (!bom) throw new Error(`BoM subkontrak untuk PO ${po.poNumber} tidak ditemukan.`);

    const lines = await tx.select().from(bomLines).where(eq(bomLines.bomId, bom.id));
    if (lines.length === 0) throw new Error(`BoM ${bom.code} belum memiliki komponen untuk di-resupply.`);

    const scale = Number(po.qty || 0) / Math.max(1, Number(bom.batchSize || 1));
    const movesCreated: Array<{ componentId: number; qty: number; lotNumber: string }> = [];

    for (const line of lines) {
      const allowanceFactor = 1 + Math.max(0, Number(line.allowancePct || 0)) / 100;
      const qtyNeeded = Number((Number(line.qtyPerBatch) * scale * allowanceFactor).toFixed(3));
      if (qtyNeeded <= 0) continue;

      const lots = await tx
        .select()
        .from(stockLots)
        .where(
          and(
            eq(stockLots.userId, userId),
            eq(stockLots.productId, line.componentId),
            eq(stockLots.stockStatus, 'available'),
            eq(stockLots.qcStatus, 'passed')
          )
        )
        .orderBy(asc(sql`COALESCE(${stockLots.expiryDate}, '9999-12-31')`), asc(stockLots.id))
        .for('update');

      let rem = qtyNeeded;
      for (const lot of lots) {
        if (rem <= 0.001) break;
        const onHand = Number(lot.qtyOnHand || 0);
        if (onHand <= 0) continue;
        const take = Math.min(onHand, rem);
        await tx
          .update(stockLots)
          .set({ qtyOnHand: (onHand - take).toFixed(2) })
          .where(eq(stockLots.id, lot.id));

        await tx.insert(stockMoves).values({
          companyId: shiCompanyId,
          physicalCompanyId: shiCompanyId,
          ownerCompanyId: lot.ownerCompanyId ?? shiCompanyId,
          productId: line.componentId,
          lotId: lot.id,
          fromLocation: lot.warehouseLocation || 'WH-SHI/RM',
          toLocation: 'Partner Locations/Subcontractors',
          qty: take.toFixed(3),
          stockStatus: 'available',
          sourceDocType: 'subcontract_resupply',
          sourceDocId: po.id,
          sourceDocNumber: po.poNumber,
          actorUserId: ctx.actorUserId ?? userId,
          notes: `Resupply komponen subkontrak ${po.poNumber} (BoM ${bom.code}) lot ${lot.lotNumber}`,
        });
        movesCreated.push({ componentId: line.componentId, qty: take, lotNumber: lot.lotNumber });
        rem -= take;
      }

      if (rem > 0.001) {
        throw new Error(
          `Stok komponen #${line.componentId} tidak cukup untuk resupply subkontrak ${po.poNumber} (kurang ${rem.toFixed(3)}).`
        );
      }
    }

    const updatedNotes = `${po.notes || ''}\n[RESUPPLIED:${new Date().toISOString()}]`.trim();
    const [updatedPo] = await tx
      .update(purchaseOrders)
      .set({ notes: updatedNotes })
      .where(eq(purchaseOrders.id, po.id))
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'resupply_subcontract_po',
      entityType: 'purchase_order',
      entityId: po.id,
      summary: `Mengirim ${movesCreated.length} lot komponen resupply untuk PO Subkontrak ${po.poNumber}`,
    });

    return { purchaseOrder: updatedPo, resupplyMoves: movesCreated };
  });
}

export async function receiveSubcontractPo(
  userId: number,
  poId: number,
  input?: { lotNumber?: string; expiryDate?: string },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.multiCompanyRequired', undefined, 'Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw appError('err.stock.subcontractOnlyShi', undefined, 'Hanya PT SHI (manufacturer_maklon) yang dapat menerima produk jadi subkontrak.');
  }
  const shiCompanyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const [po] = await tx
      .select()
      .from(purchaseOrders)
      .where(and(eq(purchaseOrders.id, poId), eq(purchaseOrders.userId, userId)))
      .for('update');
    if (!po) throw appError('err.stock.subcontractPoNotFound', undefined, 'PO Subkontrak tidak ditemukan.');
    if (po.poScope !== 'subcontract') {
      throw appError(
        'err.stock.subcontractPoNotSubcontract',
        { poNumber: po.poNumber },
        `PO ${po.poNumber} bukan PO subkontrak.`
      );
    }
    if (po.state === 'received') {
      throw appError(
        'err.stock.subcontractPoAlreadyReceived',
        { poNumber: po.poNumber },
        `PO Subkontrak ${po.poNumber} sudah diterima sebelumnya.`
      );
    }
    if (!po.productId) throw appError('err.stock.subcontractProductInvalid', undefined, 'Produk jadi PO subkontrak tidak valid.');

    const qtyReceived = Number(po.qty || 0);
    const lotNumber = validateBatchLotFormat(input?.lotNumber, {
      required: true,
      label: 'Nomor Lot Subkontrak',
    });
    const expiryDate = validateExpiryDate(input?.expiryDate, lotNumber);

    const [createdLot] = await tx
      .insert(stockLots)
      .values({
        userId,
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: po.ownerCompanyId ?? shiCompanyId,
        ownershipType: 'shi_owned',
        stockStatus: 'available',
        productId: po.productId,
        lotNumber,
        warehouseLocation: 'WH-SHI/FG',
        qtyOnHand: qtyReceived.toFixed(2),
        qtyReserved: '0.00',
        expiryDate,
        qcStatus: 'passed',
      })
      .returning();

    await tx.insert(stockMoves).values({
      companyId: shiCompanyId,
      physicalCompanyId: shiCompanyId,
      ownerCompanyId: po.ownerCompanyId ?? shiCompanyId,
      productId: po.productId,
      lotId: createdLot.id,
      fromLocation: 'Partner Locations/Subcontractors',
      toLocation: 'WH-SHI/FG',
      qty: qtyReceived.toFixed(3),
      stockStatus: 'available',
      sourceDocType: 'subcontract_receipt',
      sourceDocId: po.id,
      sourceDocNumber: po.poNumber,
      actorUserId: ctx.actorUserId ?? userId,
      notes: `Penerimaan produk jadi subkontrak ${po.poNumber} lot ${lotNumber}`,
    });

    const [updatedPo] = await tx
      .update(purchaseOrders)
      .set({ state: 'received' })
      .where(eq(purchaseOrders.id, po.id))
      .returning();

    if (po.state !== 'received') {
      await writePoStateTracking(tx, {
        companyId: shiCompanyId,
        poId: po.id,
        userId: ctx.actorUserId ?? userId,
        oldState: po.state,
        newState: 'received',
      });
    }

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'receive_subcontract_po',
      entityType: 'purchase_order',
      entityId: po.id,
      summary: `Menerima produk jadi PO Subkontrak ${po.poNumber} (${qtyReceived} unit, lot ${lotNumber})`,
    });

    return { purchaseOrder: updatedPo, lot: createdLot };
  });
}

export async function bulkReplaceBomComponent(
  userId: number,
  input: {
    fromComponentId: number;
    toComponentId: number;
    bomIds?: number[];
    ratioMultiplier?: number;
    reason?: string;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat mengganti komponen BoM massal.');
  }
  const fromId = Number(input.fromComponentId);
  const toId = Number(input.toComponentId);
  if (!Number.isInteger(fromId) || !Number.isInteger(toId) || fromId <= 0 || toId <= 0) {
    throw new Error('Komponen asal dan komponen pengganti wajib dipilih.');
  }
  if (fromId === toId) {
    throw new Error('Komponen asal dan pengganti tidak boleh sama.');
  }
  const ratio = Number(input.ratioMultiplier ?? 1);
  if (!Number.isFinite(ratio) || ratio <= 0) {
    throw new Error('Rasio konversi kuantitas harus lebih dari 0.');
  }

  return db.transaction(async (tx) => {
    const [fromProd] = await tx
      .select({ id: products.id, name: products.name })
      .from(products)
      .where(and(eq(products.id, fromId), eq(products.userId, userId)))
      .limit(1);
    const [toProd] = await tx
      .select({ id: products.id, name: products.name })
      .from(products)
      .where(and(eq(products.id, toId), eq(products.userId, userId)))
      .limit(1);
    if (!fromProd || !toProd) {
      throw new Error('Produk komponen asal atau pengganti tidak ditemukan.');
    }

    const filterBomIds =
      Array.isArray(input.bomIds) && input.bomIds.length > 0
        ? input.bomIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
        : null;

    const matchingLines = await tx
      .select()
      .from(bomLines)
      .where(
        filterBomIds && filterBomIds.length > 0
          ? and(
              eq(bomLines.userId, userId),
              eq(bomLines.componentId, fromId),
              inArray(bomLines.bomId, filterBomIds)
            )
          : and(eq(bomLines.userId, userId), eq(bomLines.componentId, fromId))
      );

    if (matchingLines.length === 0) {
      return { updatedLines: 0, affectedBomIds: [] as number[] };
    }

    const affectedBomIds = new Set<number>();
    for (const line of matchingLines) {
      if (line.companyId && line.companyId !== ctx.companyId) continue;
      const oldQty = Number(line.qtyPerBatch || 0);
      const nextQty = Number((oldQty * ratio).toFixed(3));
      await tx
        .update(bomLines)
        .set({
          componentId: toId,
          qtyPerBatch: Math.max(0.001, nextQty).toFixed(3),
        })
        .where(eq(bomLines.id, line.id));

      affectedBomIds.add(line.bomId);
      await logBomChange(tx, {
        userId,
        companyId: ctx.companyId!,
        bomId: line.bomId,
        changedByUserId: ctx.actorUserId ?? userId,
        fieldName: 'bulk_replace_component',
        oldValue: `${fromProd.name} (qty ${oldQty})`,
        newValue: `${toProd.name} (qty ${nextQty})`,
        summary: input.reason?.trim()
          ? `Ganti massal: ${fromProd.name} -> ${toProd.name} (${input.reason.trim()})`
          : `Ganti massal: ${fromProd.name} -> ${toProd.name}`,
      });
    }

    const bomIdArr = Array.from(affectedBomIds);
    await writeAuditLog(tx, {
      companyId: ctx.companyId!,
      userId: ctx.actorUserId ?? userId,
      action: 'bulk_replace_bom_component',
      entityType: 'bom',
      entityId: bomIdArr[0] ?? null,
      summary: `Ganti komponen massal "${fromProd.name}" -> "${toProd.name}" pada ${bomIdArr.length} BoM (${matchingLines.length} baris, rasio ${ratio})`,
    });

    return { updatedLines: matchingLines.length, affectedBomIds: bomIdArr };
  });
}

// ============================================================================
// TAHAP 4: SCRAP, UNBUILD, REORDER RULES & SCHEDULER + MO REPORT HELPERS
// ============================================================================

export function computeReorderSuggestion(params: {
  onHand: number;
  incomingQty: number;
  minQty: number;
  maxQty: number;
}): { needOrder: boolean; projectedQty: number; suggestedQty: number } {
  const onHand = Math.max(0, Number(params.onHand || 0));
  const incomingQty = Math.max(0, Number(params.incomingQty || 0));
  const minQty = Math.max(0, Number(params.minQty || 0));
  const maxQty = Math.max(minQty, Number(params.maxQty || 0));
  const projectedQty = Number((onHand + incomingQty).toFixed(3));
  const needOrder = minQty > 0 && projectedQty < minQty;
  if (!needOrder) {
    return { needOrder: false, projectedQty, suggestedQty: 0 };
  }
  const rawNeed = maxQty > projectedQty ? maxQty - projectedQty : minQty - projectedQty;
  return { needOrder: true, projectedQty, suggestedQty: Math.max(1, Math.ceil(rawNeed)) };
}

export type MoReportFilterKey = 'all' | 'late' | 'material_ready' | 'material_shortage';

export function isMoMaterialReady(materialStatus?: string | null): boolean {
  const status = String(materialStatus || '').toLowerCase();
  return (
    status === 'ready' ||
    status === 'waiting_picking' ||
    status === 'picked_waiting_production' ||
    status === 'issued_to_production'
  );
}

export function filterMoReportRows<
  T extends { stage?: string | null; scheduledDate?: string | null; materialStatus?: string | null }
>(mos: T[], filter: MoReportFilterKey, todayIso: string): T[] {
  return mos.filter((m) => {
    const isClosed = m.stage === 'done' || m.stage === 'cancelled';
    const ready = isMoMaterialReady(m.materialStatus);
    if (filter === 'late') {
      return !isClosed && Boolean(m.scheduledDate) && String(m.scheduledDate).slice(0, 10) < todayIso;
    }
    if (filter === 'material_ready') {
      return !isClosed && ready;
    }
    if (filter === 'material_shortage') {
      return !isClosed && !ready;
    }
    return true;
  });
}

export interface BomYieldRow {
  bomId: number;
  bomCode: string;
  productId: number;
  moCount: number;
  doneCount: number;
  plannedQty: number;
  producedQty: number;
  rejectQty: number;
  wasteQty: number;
  yieldPct: number;
}

export function computeBomYieldSummary(
  mos: Array<{
    id: number;
    bomId?: number | null;
    productId: number;
    stage?: string | null;
    qtyToProduce?: string | number | null;
    qtyProduced?: string | number | null;
  }>,
  bomList: Array<{ id: number; code: string; productId: number }>,
  outputs: Array<{
    moId: number;
    actualQtyProduced?: string | number | null;
    rejectQty?: string | number | null;
    wasteQty?: string | number | null;
  }> = []
): BomYieldRow[] {
  const bomMap = new Map(bomList.map((b) => [b.id, b]));
  const outByMo = new Map<number, { actual: number; reject: number; waste: number }>();
  for (const o of outputs) {
    const prev = outByMo.get(o.moId) || { actual: 0, reject: 0, waste: 0 };
    prev.actual += Number(o.actualQtyProduced || 0);
    prev.reject += Number(o.rejectQty || 0);
    prev.waste += Number(o.wasteQty || 0);
    outByMo.set(o.moId, prev);
  }

  const agg = new Map<number, BomYieldRow>();
  for (const mo of mos) {
    if (!mo.bomId) continue;
    const bom = bomMap.get(mo.bomId);
    if (!bom) continue;
    const row = agg.get(bom.id) || {
      bomId: bom.id,
      bomCode: bom.code,
      productId: bom.productId,
      moCount: 0,
      doneCount: 0,
      plannedQty: 0,
      producedQty: 0,
      rejectQty: 0,
      wasteQty: 0,
      yieldPct: 0,
    };
    row.moCount += 1;
    if (mo.stage === 'done') row.doneCount += 1;
    const planned = Number(mo.qtyToProduce || 0);
    const out = outByMo.get(mo.id);
    const produced = out && out.actual > 0 ? out.actual : Number(mo.qtyProduced || 0);
    row.plannedQty = Number((row.plannedQty + planned).toFixed(2));
    row.producedQty = Number((row.producedQty + produced).toFixed(2));
    row.rejectQty = Number((row.rejectQty + (out?.reject || 0)).toFixed(2));
    row.wasteQty = Number((row.wasteQty + (out?.waste || 0)).toFixed(2));
    agg.set(bom.id, row);
  }

  return Array.from(agg.values())
    .map((r) => ({
      ...r,
      yieldPct: r.plannedQty > 0 ? Number(((r.producedQty / r.plannedQty) * 100).toFixed(2)) : 0,
    }))
    .sort((a, b) => a.bomCode.localeCompare(b.bomCode));
}

export async function createStockScrap(
  userId: number,
  input: {
    lotId: number;
    qty: number;
    moId?: number | null;
    reason?: string | null;
    scrapLocation?: string | null;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.multiCompanyRequired', undefined, 'Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw appError('err.stock.scrapOnlyShi', undefined, 'Hanya PT SHI (manufacturer_maklon) yang dapat memproses pembuangan stok (scrap).');
  }
  const lotId = Number(input.lotId);
  const qty = Number(input.qty);
  if (!Number.isInteger(lotId) || lotId <= 0) {
    throw appError('err.stock.scrapLotRequired', undefined, 'Lot stok wajib dipilih.');
  }
  if (!Number.isFinite(qty) || qty <= 0) {
    throw appError('err.stock.scrapQtyInvalid', undefined, 'Kuantitas scrap harus lebih besar dari 0.');
  }

  return db.transaction(async (tx) => {
    const shiCompanyId = ctx.companyId!;
    const [lot] = await tx
      .select()
      .from(stockLots)
      .where(and(eq(stockLots.id, lotId), eq(stockLots.userId, userId)))
      .for('update');
    if (!lot) {
      throw appError('err.stock.lotNotFound', undefined, 'Lot stok tidak ditemukan.');
    }
    const onHand = Number(lot.qtyOnHand || 0);
    if (onHand < qty - 0.0001) {
      throw appError(
        'err.stock.scrapInsufficientStock',
        { lot: lot.lotNumber, onHand, qty },
        `Stok lot ${lot.lotNumber} (${onHand}) tidak mencukupi untuk scrap ${qty}.`
      );
    }

    const nextOnHand = Math.max(0, Number((onHand - qty).toFixed(2)));
    const nextReserved = Math.min(nextOnHand, Math.max(0, Number(lot.qtyReserved || 0)));
    await tx
      .update(stockLots)
      .set({
        qtyOnHand: nextOnHand.toFixed(2),
        qtyReserved: nextReserved.toFixed(2),
        ...(nextOnHand <= 0 ? { qcStatus: 'rejected', stockStatus: 'rejected' } : {}),
      })
      .where(eq(stockLots.id, lot.id));

    const scrapNumber = await getNextCompanySequence(tx, shiCompanyId, 'SCRAP');
    const sourceLocation = lot.warehouseLocation || 'WH-SHI/RM';
    const scrapLocation = input.scrapLocation?.trim() || 'WH-SHI/Scrap';
    const actorName = await resolveActorDisplayName(tx, ctx.actorUserId ?? userId);
    const reasonText = input.reason?.trim() || 'Pembuangan stok rusak / kedaluwarsa';

    const [moveRow] = await tx
      .insert(stockMoves)
      .values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: lot.ownerCompanyId ?? shiCompanyId,
        productId: lot.productId,
        lotId: lot.id,
        fromLocation: sourceLocation,
        toLocation: scrapLocation,
        qty: qty.toFixed(3),
        stockStatus: 'rejected',
        sourceDocType: 'scrap',
        sourceDocId: lot.id,
        sourceDocNumber: scrapNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Scrap ${scrapNumber} | Lot ${lot.lotNumber} | ${reasonText}`,
      })
      .returning();

    const [scrapRow] = await tx
      .insert(stockScraps)
      .values({
        userId,
        companyId: shiCompanyId,
        scrapNumber,
        productId: lot.productId,
        lotId: lot.id,
        lotNumber: lot.lotNumber,
        moId: input.moId ? Number(input.moId) : null,
        qty: qty.toFixed(3),
        sourceLocation,
        scrapLocation,
        reason: reasonText,
        status: 'done',
        stockMoveId: moveRow.id,
        createdByUserId: ctx.actorUserId ?? userId,
        createdByName: actorName,
        doneAt: new Date(),
      })
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'create_stock_scrap',
      entityType: 'stock_scrap',
      entityId: scrapRow.id,
      summary: `Scrap ${scrapNumber}: buang ${qty} dari lot ${lot.lotNumber} (${sourceLocation} -> ${scrapLocation})`,
    });

    return { scrap: scrapRow, stockMove: moveRow, remainingLotQty: nextOnHand };
  });
}

export async function createMoUnbuild(
  userId: number,
  input: {
    moId?: number | null;
    productId: number;
    bomId?: number | null;
    lotId?: number | null;
    qty: number;
    reason?: string | null;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError('err.common.multiCompanyRequired', undefined, 'Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw appError('err.stock.unbuildOnlyShi', undefined, 'Hanya PT SHI (manufacturer_maklon) yang dapat membongkar produk (unbuild).');
  }
  const qty = Number(input.qty);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw appError('err.stock.unbuildQtyInvalid', undefined, 'Kuantitas unbuild harus lebih besar dari 0.');
  }

  return db.transaction(async (tx) => {
    const shiCompanyId = ctx.companyId!;
    let moRow: typeof manufacturingOrders.$inferSelect | null = null;
    if (input.moId) {
      const [foundMo] = await tx
        .select()
        .from(manufacturingOrders)
        .where(and(eq(manufacturingOrders.id, Number(input.moId)), eq(manufacturingOrders.userId, userId)));
      if (!foundMo) throw appError('err.stock.unbuildMoNotFound', undefined, 'Manufacturing Order asal tidak ditemukan.');
      moRow = foundMo;
    }

    const productId = Number(moRow?.productId ?? input.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw appError('err.stock.unbuildProductRequired', undefined, 'Produk jadi wajib dipilih untuk unbuild.');
    }

    let bomRow: typeof boms.$inferSelect | null = null;
    const candidateBomId = moRow?.bomId ?? (input.bomId ? Number(input.bomId) : null);
    if (candidateBomId) {
      const [foundBom] = await tx
        .select()
        .from(boms)
        .where(and(eq(boms.id, candidateBomId), eq(boms.userId, userId)));
      bomRow = foundBom ?? null;
    }
    if (!bomRow) {
      const [activeBom] = await tx
        .select()
        .from(boms)
        .where(and(eq(boms.userId, userId), eq(boms.productId, productId), eq(boms.isActive, true)))
        .orderBy(desc(boms.id))
        .limit(1);
      bomRow = activeBom ?? null;
    }
    if (!bomRow) {
      throw appError('err.stock.unbuildBomNotFound', undefined, 'BoM aktif untuk produk ini tidak ditemukan sehingga komponen tidak dapat dikembalikan.');
    }

    let fgLot: typeof stockLots.$inferSelect | null = null;
    if (input.lotId) {
      const [foundLot] = await tx
        .select()
        .from(stockLots)
        .where(and(eq(stockLots.id, Number(input.lotId)), eq(stockLots.userId, userId)))
        .for('update');
      if (!foundLot) throw appError('err.stock.unbuildFgLotNotFound', undefined, 'Lot produk jadi tidak ditemukan.');
      if (foundLot.productId !== productId) {
        throw appError('err.stock.unbuildFgLotMismatch', undefined, 'Lot yang dipilih tidak sesuai dengan produk jadi.');
      }
      fgLot = foundLot;
    } else {
      const [autoLot] = await tx
        .select()
        .from(stockLots)
        .where(
          and(
            eq(stockLots.userId, userId),
            eq(stockLots.productId, productId),
            eq(stockLots.stockStatus, 'available')
          )
        )
        .orderBy(desc(stockLots.qtyOnHand), asc(stockLots.id))
        .limit(1)
        .for('update');
      fgLot = autoLot ?? null;
    }
    if (!fgLot) {
      throw appError('err.stock.unbuildNoAvailableFgLot', undefined, 'Stok lot produk jadi tidak ditemukan untuk dibongkar.');
    }
    const fgOnHand = Number(fgLot.qtyOnHand || 0);
    if (fgOnHand < qty - 0.0001) {
      throw appError(
        'err.stock.unbuildInsufficientStock',
        { lot: fgLot.lotNumber, onHand: fgOnHand, qty },
        `Stok lot produk jadi ${fgLot.lotNumber} (${fgOnHand}) tidak mencukupi untuk unbuild ${qty}.`
      );
    }

    const unbuildNumber = await getNextCompanySequence(tx, shiCompanyId, 'UNB');
    const actorName = await resolveActorDisplayName(tx, ctx.actorUserId ?? userId);
    const reasonText = input.reason?.trim() || 'Pembongkaran produk jadi kembali ke komponen';

    // 1. Deduct finished good lot & record stock move OUT
    const nextFgOnHand = Math.max(0, Number((fgOnHand - qty).toFixed(2)));
    await tx
      .update(stockLots)
      .set({
        qtyOnHand: nextFgOnHand.toFixed(2),
        qtyReserved: Math.min(nextFgOnHand, Math.max(0, Number(fgLot.qtyReserved || 0))).toFixed(2),
      })
      .where(eq(stockLots.id, fgLot.id));

    await tx.insert(stockMoves).values({
      companyId: shiCompanyId,
      physicalCompanyId: shiCompanyId,
      ownerCompanyId: fgLot.ownerCompanyId ?? shiCompanyId,
      productId,
      lotId: fgLot.id,
      fromLocation: fgLot.warehouseLocation || 'WH-SHI/FG',
      toLocation: 'WH-SHI/Production',
      qty: qty.toFixed(3),
      stockStatus: 'available',
      sourceDocType: 'unbuild',
      sourceDocId: moRow?.id ?? fgLot.id,
      sourceDocNumber: unbuildNumber,
      actorUserId: ctx.actorUserId ?? userId,
      notes: `Unbuild ${unbuildNumber} (tarik FG lot ${fgLot.lotNumber}) | ${reasonText}`,
    });

    // 2. Restore BoM components back to WH-SHI/RM lots & record stock move IN
    const compLines = await tx
      .select()
      .from(bomLines)
      .where(eq(bomLines.bomId, bomRow.id));
    const batchBase = Math.max(1e-6, Number(bomRow.batchSize || 1));
    const restoredLots: Array<{ productId: number; lotNumber: string; qty: number }> = [];
    for (const bl of compLines) {
      const returnQty = Number(((qty / batchBase) * Number(bl.qtyPerBatch || 0)).toFixed(3));
      if (returnQty <= 0) continue;
      const returnLotNumber = `${unbuildNumber}-C${bl.componentId}`;
      const [compLot] = await tx
        .insert(stockLots)
        .values({
          userId,
          companyId: shiCompanyId,
          physicalCompanyId: shiCompanyId,
          ownerCompanyId: fgLot.ownerCompanyId ?? shiCompanyId,
          ownershipType:
            bl.supplySource === 'client_provided'
              ? 'customer_owned'
              : bl.supplySource === 'trading_owned'
                ? 'trading_owned'
                : 'shi_owned',
          stockStatus: 'available',
          productId: bl.componentId,
          lotNumber: returnLotNumber,
          warehouseLocation: 'WH-SHI/RM',
          qtyOnHand: returnQty.toFixed(2),
          qtyReserved: '0.00',
          qcStatus: 'passed',
        })
        .returning();

      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: fgLot.ownerCompanyId ?? shiCompanyId,
        productId: bl.componentId,
        lotId: compLot.id,
        fromLocation: 'WH-SHI/Production',
        toLocation: 'WH-SHI/RM',
        qty: returnQty.toFixed(3),
        stockStatus: 'available',
        sourceDocType: 'unbuild',
        sourceDocId: moRow?.id ?? compLot.id,
        sourceDocNumber: unbuildNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Unbuild ${unbuildNumber} (kembali komponen dari BoM ${bomRow.code})`,
      });
      restoredLots.push({ productId: bl.componentId, lotNumber: returnLotNumber, qty: returnQty });
    }

    const [unbuildRow] = await tx
      .insert(moUnbuilds)
      .values({
        userId,
        companyId: shiCompanyId,
        unbuildNumber,
        moId: moRow?.id ?? null,
        productId,
        bomId: bomRow.id,
        lotId: fgLot.id,
        lotNumber: fgLot.lotNumber,
        qty: qty.toFixed(3),
        reason: reasonText,
        status: 'done',
        createdByUserId: ctx.actorUserId ?? userId,
        createdByName: actorName,
        doneAt: new Date(),
      })
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'create_mo_unbuild',
      entityType: 'mo_unbuild',
      entityId: unbuildRow.id,
      summary: `Unbuild ${unbuildNumber}: bongkar ${qty} lot ${fgLot.lotNumber}, kembalikan ${restoredLots.length} komponen ke WH-SHI/RM`,
    });

    return { unbuild: unbuildRow, restoredLots };
  });
}

export async function upsertReorderRule(
  userId: number,
  input: {
    productId: number;
    minQty: number;
    maxQty: number;
    leadTimeDays?: number;
    actionType?: 'auto' | 'buy' | 'manufacture' | string;
    isActive?: boolean;
    notes?: string | null;
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat mengatur reorder rule.');
  }
  const productId = Number(input.productId);
  const minQty = Number(input.minQty);
  const maxQty = Number(input.maxQty);
  const leadTimeDays = Math.max(0, Math.round(Number(input.leadTimeDays ?? 7)));
  const rawAction = String(input.actionType || 'auto').toLowerCase();
  const actionType = ['auto', 'buy', 'manufacture'].includes(rawAction) ? rawAction : 'auto';
  if (!Number.isInteger(productId) || productId <= 0) {
    throw new Error('Produk wajib dipilih.');
  }
  if (!Number.isFinite(minQty) || minQty < 0) {
    throw new Error('Min qty tidak boleh negatif.');
  }
  if (!Number.isFinite(maxQty) || maxQty < minQty) {
    throw new Error('Max qty harus lebih besar atau sama dengan Min qty.');
  }

  return db.transaction(async (tx) => {
    const shiCompanyId = ctx.companyId!;
    const [existing] = await tx
      .select()
      .from(reorderRules)
      .where(and(eq(reorderRules.companyId, shiCompanyId), eq(reorderRules.productId, productId)));

    let saved: typeof reorderRules.$inferSelect;
    if (existing) {
      const [updated] = await tx
        .update(reorderRules)
        .set({
          minQty: minQty.toFixed(3),
          maxQty: maxQty.toFixed(3),
          leadTimeDays,
          actionType,
          isActive: input.isActive !== undefined ? Boolean(input.isActive) : existing.isActive,
          notes: input.notes !== undefined ? input.notes : existing.notes,
          updatedAt: new Date(),
        })
        .where(eq(reorderRules.id, existing.id))
        .returning();
      saved = updated;
    } else {
      const [inserted] = await tx
        .insert(reorderRules)
        .values({
          userId,
          companyId: shiCompanyId,
          productId,
          minQty: minQty.toFixed(3),
          maxQty: maxQty.toFixed(3),
          leadTimeDays,
          actionType,
          isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
          notes: input.notes ?? null,
        })
        .returning();
      saved = inserted;
    }

    // Keep legacy products.minStock aligned for existing views
    await tx
      .update(products)
      .set({ minStock: minQty.toFixed(2), deliveryLeadDays: leadTimeDays })
      .where(eq(products.id, productId));

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'upsert_reorder_rule',
      entityType: 'reorder_rule',
      entityId: saved.id,
      summary: `Reorder rule produk #${productId}: min=${minQty}, max=${maxQty}, lead=${leadTimeDays}h, aksi=${actionType}`,
    });

    return saved;
  });
}

export async function deleteReorderRule(userId: number, ruleId: number, ctx?: ErpMutationContext) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat menghapus reorder rule.');
  }
  const [deleted] = await db
    .delete(reorderRules)
    .where(and(eq(reorderRules.id, ruleId), eq(reorderRules.companyId, ctx.companyId), eq(reorderRules.userId, userId)))
    .returning();
  if (!deleted) {
    throw new Error('Reorder rule tidak ditemukan.');
  }
  return deleted;
}

export async function runReplenishmentScheduler(userId: number, ctx?: ErpMutationContext) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole === 'trading') {
    throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat menjalankan scheduler pengadaan.');
  }

  return db.transaction(async (tx) => {
    const shiCompanyId = ctx.companyId!;
    const [allRules, allProducts, allLots, allBoms, openMos, openPrs, allCompanies] = await Promise.all([
      tx
        .select()
        .from(reorderRules)
        .where(and(eq(reorderRules.companyId, shiCompanyId), eq(reorderRules.isActive, true))),
      tx.select().from(products).where(eq(products.userId, userId)),
      tx
        .select()
        .from(stockLots)
        .where(and(eq(stockLots.userId, userId), eq(stockLots.stockStatus, 'available'))),
      tx.select().from(boms).where(and(eq(boms.userId, userId), eq(boms.isActive, true))),
      tx
        .select()
        .from(manufacturingOrders)
        .where(eq(manufacturingOrders.companyId, shiCompanyId)),
      tx
        .select()
        .from(purchaseRequests)
        .where(eq(purchaseRequests.companyId, shiCompanyId)),
      tx.select().from(companies),
    ]);

    const productMap = new Map(allProducts.map((p) => [p.id, p]));
    const activeBomByProduct = new Map<number, typeof allBoms[number]>();
    for (const b of allBoms) {
      if (!activeBomByProduct.has(b.productId) && normalizeBomType(b.bomType) !== 'kit') {
        activeBomByProduct.set(b.productId, b);
      }
    }
    const tradingCompany = allCompanies.find((c) => c.companyRole === 'trading');
    const tradingBuyerId = tradingCompany?.id ?? shiCompanyId;
    const defaultClient = await tx
      .select()
      .from(partners)
      .where(eq(partners.userId, userId))
      .limit(1);
    const fallbackClientId = defaultClient[0]?.id ?? null;

    const createdMos: Array<{ id: number; moNumber: string; productId: number; qty: number }> = [];
    const createdPrs: Array<{ id: number; prNumber: string; componentId: number; qty: number }> = [];
    const skipped: Array<{ productId: number; reason: string }> = [];

    const effectiveRules: Array<{
      productId: number;
      minQty: number;
      maxQty: number;
      leadTimeDays: number;
      actionType: string;
    }> =
      allRules.length > 0
        ? allRules.map((r) => ({
            productId: r.productId,
            minQty: Number(r.minQty || 0),
            maxQty: Number(r.maxQty || 0),
            leadTimeDays: Math.max(0, Number(r.leadTimeDays || 7)),
            actionType: r.actionType || 'auto',
          }))
        : allProducts
            .filter((p) => Number(p.minStock || 0) > 0)
            .map((p) => ({
              productId: p.id,
              minQty: Number(p.minStock || 0),
              maxQty: Math.max(Number(p.minStock || 0) * 2, Number(p.minStock || 0) + 10),
              leadTimeDays: Math.max(0, Number(p.deliveryLeadDays || 7)),
              actionType: p.category === 'finished_good' ? 'manufacture' : 'buy',
            }));

    const today = new Date();
    for (const rule of effectiveRules) {
      const prod = productMap.get(rule.productId);
      if (!prod) continue;

      const onHand = allLots
        .filter((l) => l.productId === prod.id && l.qcStatus === 'passed')
        .reduce((s, l) => s + Number(l.qtyOnHand || 0), 0);

      const incomingMo = openMos
        .filter(
          (m) =>
            m.productId === prod.id &&
            m.stage !== 'done' &&
            m.stage !== 'cancelled'
        )
        .reduce((s, m) => s + Math.max(0, Number(m.qtyToProduce || 0) - Number(m.qtyProduced || 0)), 0);

      const incomingPr = openPrs
        .filter(
          (pr) =>
            pr.componentId === prod.id &&
            (pr.approvalStatus === 'pending_approval' ||
              (pr.approvalStatus === 'approved' && !pr.convertedPoId))
        )
        .reduce((s, pr) => s + Number(pr.shortageQty || 0), 0);

      const calc = computeReorderSuggestion({
        onHand,
        incomingQty: incomingMo + incomingPr,
        minQty: rule.minQty,
        maxQty: rule.maxQty,
      });

      if (!calc.needOrder) {
        skipped.push({ productId: prod.id, reason: 'stock_sufficient_or_covered' });
        continue;
      }

      const targetDate = new Date(today);
      targetDate.setDate(targetDate.getDate() + rule.leadTimeDays);
      const scheduledDate = targetDate.toISOString().slice(0, 10);
      const activeBom = activeBomByProduct.get(prod.id) ?? null;
      const shouldManufacture =
        rule.actionType === 'manufacture' ||
        (rule.actionType === 'auto' && (prod.category === 'finished_good' || Boolean(activeBom)));

      if (shouldManufacture && activeBom && fallbackClientId) {
        const moNumber = await getNextCompanySequence(tx, shiCompanyId, 'MO');
        // Tahap 7: Draft MO dari scheduler tidak mengarang nomor lot; wajib diisi manual.
        const lotNumber = '';
        const [moRow] = await tx
          .insert(manufacturingOrders)
          .values({
            userId,
            companyId: shiCompanyId,
            ownerCompanyId: tradingBuyerId,
            moNumber,
            productId: prod.id,
            bomId: activeBom.id,
            bomVersionSnapshot: activeBom.version || 'v1.0',
            bomBatchSizeSnapshot: activeBom.batchSize,
            clientId: activeBom.clientId ?? fallbackClientId,
            qtyToProduce: calc.suggestedQty.toFixed(2),
            qtyProduced: '0.00',
            batchLotNumber: lotNumber,
            stage: 'draft',
            state: computeMoState('draft', []),
            materialStatus: 'checking',
            autoCreatedFromSo: false,
            planningNotes: `Auto Draft MO dari Scheduler (stok ${onHand}, min ${rule.minQty}, max ${rule.maxQty}, lead ${rule.leadTimeDays}h)`,
            scheduledDate,
          })
          .returning();
        createdMos.push({ id: moRow.id, moNumber: moRow.moNumber, productId: prod.id, qty: calc.suggestedQty });
      } else {
        const prNumber = await getNextCompanySequence(tx, shiCompanyId, 'PR');
        const [prRow] = await tx
          .insert(purchaseRequests)
          .values({
            userId,
            companyId: shiCompanyId,
            prNumber,
            componentId: prod.id,
            componentName: prod.name,
            uom: prod.uom,
            requiredQty: rule.maxQty.toFixed(3),
            availableQty: onHand.toFixed(3),
            reservedQty: '0.000',
            shortageQty: calc.suggestedQty.toFixed(3),
            tradingOwnerId: tradingBuyerId,
            buyerCompanyId: tradingBuyerId,
            physicalCompanyId: shiCompanyId,
            requiredDate: scheduledDate,
            approvalStatus: 'pending_approval',
            notes: `Auto PR dari Scheduler (stok ${onHand}, min ${rule.minQty}, max ${rule.maxQty}, lead ${rule.leadTimeDays}h)`,
          })
          .returning();
        createdPrs.push({ id: prRow.id, prNumber: prRow.prNumber, componentId: prod.id, qty: calc.suggestedQty });
      }
    }

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'run_replenishment_scheduler',
      entityType: 'reorder_rule',
      entityId: null,
      summary: `Scheduler dijalankan: ${effectiveRules.length} aturan dicek, ${createdMos.length} Draft MO & ${createdPrs.length} PR dibuat.`,
    });

    return {
      checkedRules: effectiveRules.length,
      createdMos,
      createdPrs,
      skipped,
    };
  });
}

// ============================================================================
// TAHAP SPLIT MO: PECAH PRODUKSI (SEBELUM PRODUKSI DIMULAI)
// ============================================================================

export interface MoSplitLineInput {
  qty: number;
  responsibleName?: string | null;
  scheduledDate: string;
  batchLotNumber?: string | null;
  expiryDate?: string | null;
}

export interface NormalizedMoSplitLine {
  qty: number;
  responsibleName: string | null;
  scheduledDate: string;
  batchLotNumber: string;
  expiryDate: string | null;
}

export function computeInitialMoSplits(
  totalQty: number,
  maxBatchSize: number
): { splitCount: number; qtys: number[] } {
  const safeTotal = Number(totalQty);
  const safeMax = Number(maxBatchSize);
  if (!Number.isFinite(safeTotal) || safeTotal <= 0) {
    return { splitCount: 0, qtys: [] };
  }
  if (!Number.isFinite(safeMax) || safeMax <= 0) {
    return { splitCount: 1, qtys: [Number(safeTotal.toFixed(2))] };
  }
  const splitCount = Math.max(1, Math.ceil((safeTotal - 1e-9) / safeMax));
  const qtys: number[] = [];
  let remaining = safeTotal;
  for (let i = 0; i < splitCount; i += 1) {
    const qty =
      i === splitCount - 1
        ? Number(remaining.toFixed(2))
        : Number(Math.min(safeMax, remaining).toFixed(2));
    qtys.push(Math.max(0, qty));
    remaining = Number((remaining - qty).toFixed(6));
  }
  return { splitCount, qtys };
}

export function validateMoSplitLines(
  originalQty: number,
  rawLines: MoSplitLineInput[],
  options: {
    moState: string;
    hasConsumptionOrOutput: boolean;
    requireManualLot: boolean;
  }
): NormalizedMoSplitLine[] {
  if (options.moState !== 'draft' && options.moState !== 'confirmed') {
    throw appError(
      'err.mo.splitBlockedByState',
      { state: options.moState },
      `MO hanya dapat dipecah pada status draft atau confirmed (status saat ini: "${options.moState}").`
    );
  }
  if (options.hasConsumptionOrOutput) {
    throw appError(
      'err.mo.splitBlockedByActivity',
      undefined,
      'MO sudah memiliki konsumsi komponen, picking yang berjalan, atau hasil produksi sehingga tidak dapat dipecah.'
    );
  }
  if (!Array.isArray(rawLines) || rawLines.length < 2) {
    throw appError(
      'err.mo.splitMinLines',
      undefined,
      'Pecah produksi memerlukan minimal 2 baris split.'
    );
  }
  const safeOriginal = Number(originalQty);
  if (!Number.isFinite(safeOriginal) || safeOriginal <= 0) {
    throw appError(
      'err.mo.splitOriginalQtyInvalid',
      undefined,
      'Qty produksi MO asal tidak valid.'
    );
  }

  const normalized: NormalizedMoSplitLine[] = [];
  const expiryByLot = new Map<string, string>();
  let totalQty = 0;

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    const rowNo = i + 1;
    const qtyNum = Number(line.qty);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      throw appError(
        'err.mo.splitLineQtyInvalid',
        { row: rowNo },
        `Baris split #${rowNo}: Qty harus lebih besar dari 0.`
      );
    }
    const roundedQty = Number(qtyNum.toFixed(2));
    totalQty = Number((totalQty + roundedQty).toFixed(6));

    const sched = String(line.scheduledDate ?? '').trim();
    if (!isValidCalendarDate(sched)) {
      const dateVal = sched || 'kosong';
      throw appError(
        'err.mo.splitLineDateInvalid',
        { row: rowNo, date: dateVal },
        `Baris split #${rowNo}: Format tanggal jadwal (${dateVal}) harus YYYY-MM-DD.`
      );
    }

    const cleanLot = validateBatchLotFormat(line.batchLotNumber, {
      required: options.requireManualLot,
      label: `Nomor Lot (baris #${rowNo})`,
    });

    const rawExp = String(line.expiryDate ?? '').trim();
    const cleanExp = rawExp
      ? validateExpiryDate(rawExp, cleanLot || `baris #${rowNo}`, sched)
      : null;

    if (cleanLot && cleanExp) {
      const prevExp = expiryByLot.get(cleanLot);
      if (prevExp && prevExp !== cleanExp) {
        throw appError(
          'err.mo.splitExpiryMismatch',
          { lot: cleanLot, first: prevExp, second: cleanExp },
          `Tanggal kedaluwarsa untuk lot "${cleanLot}" tidak konsisten antar baris split (${prevExp} vs ${cleanExp}).`
        );
      }
      expiryByLot.set(cleanLot, cleanExp);
    }

    const responsibleName = line.responsibleName?.trim() || null;
    normalized.push({
      qty: roundedQty,
      responsibleName,
      scheduledDate: sched,
      batchLotNumber: cleanLot,
      expiryDate: cleanExp,
    });
  }

  const diff = Number((safeOriginal - totalQty).toFixed(2));
  if (Math.abs(diff) > 0.001) {
    throw appError(
      'err.mo.splitTotalMismatch',
      {
        total: totalQty.toFixed(2),
        expected: safeOriginal.toFixed(2),
        diff: diff.toFixed(2),
      },
      `Total qty baris split (${totalQty.toFixed(2)}) harus sama persis dengan qty MO (${safeOriginal.toFixed(2)}). Selisih: ${diff.toFixed(2)}.`
    );
  }

  return normalized;
}

export interface ProportionalSourceMove {
  componentId: number;
  supplySource: string;
  qtyRequired: number;
}

export function allocateProportionalComponentMoves(
  sourceMoves: ProportionalSourceMove[],
  originalQty: number,
  splitQtys: number[]
): ProportionalSourceMove[][] {
  const safeOriginal = Math.max(0.0001, Number(originalQty));
  const result: ProportionalSourceMove[][] = splitQtys.map(() => []);

  for (const mv of sourceMoves) {
    const totalReq = Number(mv.qtyRequired || 0);
    if (totalReq <= 0) continue;
    let allocatedSoFar = 0;
    for (let i = 0; i < splitQtys.length; i += 1) {
      const isLast = i === splitQtys.length - 1;
      const portion = isLast
        ? Number(Math.max(0, totalReq - allocatedSoFar).toFixed(3))
        : Number(((totalReq * Number(splitQtys[i] || 0)) / safeOriginal).toFixed(3));
      allocatedSoFar = Number((allocatedSoFar + portion).toFixed(3));
      result[i].push({
        componentId: mv.componentId,
        supplySource: mv.supplySource,
        qtyRequired: portion,
      });
    }
  }

  return result;
}

export async function splitManufacturingOrder(
  userId: number,
  moId: number,
  input: {
    maxBatchSize?: number;
    lines: MoSplitLineInput[];
  },
  ctx?: ErpMutationContext
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw appError(
      'err.common.multiCompanyRequired',
      undefined,
      'Skema Multi-Company & konteks perusahaan aktif diperlukan.'
    );
  }
  if (ctx.companyRole === 'trading') {
    throw appError(
      'err.mo.splitOnlyShi',
      undefined,
      'Hanya PT SHI (manufacturer_maklon) yang dapat memecah Manufacturing Order.'
    );
  }

  const shiCompanyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const [mo] = await tx
      .select()
      .from(manufacturingOrders)
      .where(and(eq(manufacturingOrders.id, moId), eq(manufacturingOrders.companyId, shiCompanyId)))
      .for('update');
    if (!mo) {
      throw appError('err.mo.notFound', undefined, 'Manufacturing Order tidak ditemukan.');
    }

    const existingWos = await tx
      .select({ state: moWorkorders.state })
      .from(moWorkorders)
      .where(eq(moWorkorders.moId, mo.id));
    const currentState = computeMoState(mo.stage, existingWos);

    const pickings = await tx
      .select()
      .from(componentPickingRequests)
      .where(
        and(
          eq(componentPickingRequests.moId, mo.id),
          sql`${componentPickingRequests.status} <> 'cancelled'`
        )
      );
    const hasConfirmedPicking = pickings.some(
      (p) =>
        p.status === 'picked_by_warehouse' ||
        p.status === 'received_by_production' ||
        p.status === 'done'
    );

    const [oldMoves, existingOutputs] = await Promise.all([
      tx.select().from(moMaterialMoves).where(eq(moMaterialMoves.moId, mo.id)),
      tx
        .select({ id: productionOutputs.id })
        .from(productionOutputs)
        .where(eq(productionOutputs.moId, mo.id))
        .limit(1),
    ]);

    const hasConsumptionOrOutput =
      hasConfirmedPicking ||
      existingOutputs.length > 0 ||
      Number(mo.qtyProduced || 0) > 0 ||
      oldMoves.some((m) => Number(m.qtyConsumed || 0) > 0 || m.status === 'consumed');

    const originalQty = Number(mo.qtyToProduce || 0);
    const validatedLines = validateMoSplitLines(originalQty, input?.lines || [], {
      moState: currentState,
      hasConsumptionOrOutput,
      requireManualLot: currentState === 'confirmed',
    });

    // Validate unique lots across different products & expiry consistency in DB
    for (const line of validatedLines) {
      if (line.batchLotNumber) {
        await assertUniqueBatchLot(tx, shiCompanyId, line.batchLotNumber, mo.productId, mo.id);
        if (line.expiryDate) {
          await assertConsistentLotExpiry(
            tx,
            shiCompanyId,
            mo.productId,
            line.batchLotNumber,
            line.expiryDate,
            mo.id
          );
        }
      }
    }

    // Release existing stock lot reservations on original MO
    for (const oldMv of oldMoves) {
      const oldRes = Number(oldMv.qtyReserved || 0);
      if (oldRes > 0 && oldMv.lotId) {
        const [lot] = await tx
          .select()
          .from(stockLots)
          .where(eq(stockLots.id, oldMv.lotId))
          .for('update');
        if (lot) {
          await tx
            .update(stockLots)
            .set({ qtyReserved: Math.max(0, Number(lot.qtyReserved) - oldRes).toFixed(2) })
            .where(eq(stockLots.id, lot.id));
        }
      }
    }

    // Cancel stale waiting_warehouse pickings because MO qty is being split
    for (const pk of pickings) {
      if (pk.status === 'waiting_warehouse' || pk.status === 'partially_picked') {
        await tx
          .update(componentPickingRequests)
          .set({
            status: 'cancelled',
            notes: `${pk.notes ? `${pk.notes} | ` : ''}Dibatalkan otomatis karena MO ${mo.moNumber} dipecah menjadi ${validatedLines.length} bagian.`,
          })
          .where(eq(componentPickingRequests.id, pk.id));
      }
    }

    // Build source component requirements to split proportionally
    const [bom] = await tx.select().from(boms).where(eq(boms.id, mo.bomId)).limit(1);
    const bomLineRows = bom
      ? await tx.select().from(bomLines).where(eq(bomLines.bomId, bom.id))
      : [];

    const sourceMoves: ProportionalSourceMove[] =
      oldMoves.length > 0
        ? oldMoves.map((m) => ({
            componentId: m.componentId,
            supplySource: m.supplySource,
            qtyRequired: Number(m.qtyRequired || 0),
          }))
        : bomLineRows.map((bl) => {
            const batchBase = Math.max(1, Number(mo.bomBatchSizeSnapshot || bom?.batchSize || 1));
            const allowanceFactor = 1 + Math.max(0, Number(bl.allowancePct || 0)) / 100;
            return {
              componentId: bl.componentId,
              supplySource: bl.supplySource,
              qtyRequired: Number(
                (Number(bl.qtyPerBatch || 0) * (originalQty / batchBase) * allowanceFactor).toFixed(3)
              ),
            };
          });

    const allocatedMovesPerPart = allocateProportionalComponentMoves(
      sourceMoves,
      originalQty,
      validatedLines.map((l) => l.qty)
    );

    await tx.delete(moMaterialMoves).where(eq(moMaterialMoves.moId, mo.id));

    // Determine next split_sequence among original MO and any existing children
    const siblingRows = await tx
      .select({ splitSequence: manufacturingOrders.splitSequence })
      .from(manufacturingOrders)
      .where(eq(manufacturingOrders.parentMoId, mo.id));
    let nextSplitSeq =
      Math.max(
        Number(mo.splitSequence || 1),
        ...siblingRows.map((r) => Number(r.splitSequence || 0))
      ) + 1;

    // 1. Update original MO with first split line
    const firstLine = validatedLines[0];
    const [updatedOriginal] = await tx
      .update(manufacturingOrders)
      .set({
        qtyToProduce: firstLine.qty.toFixed(2),
        scheduledDate: firstLine.scheduledDate,
        batchLotNumber: firstLine.batchLotNumber,
        expiryDate: firstLine.expiryDate,
        responsibleName: firstLine.responsibleName,
        planningNotes: `${mo.planningNotes ? `${mo.planningNotes} | ` : ''}Dipecah menjadi ${validatedLines.length} MO (asal: ${originalQty.toFixed(2)})`,
      })
      .where(eq(manufacturingOrders.id, mo.id))
      .returning();

    // 2. Create child MOs for remaining split lines
    const createdMos: Array<typeof manufacturingOrders.$inferSelect> = [];
    for (let i = 1; i < validatedLines.length; i += 1) {
      const line = validatedLines[i];
      const childMoNumber = await getNextCompanySequence(tx, shiCompanyId, 'MO');
      const [insertedChild] = await tx
        .insert(manufacturingOrders)
        .values({
          userId,
          companyId: shiCompanyId,
          ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
          moNumber: childMoNumber,
          salesOrderId: mo.salesOrderId,
          salesOrderLineId: mo.salesOrderLineId,
          splitSequence: nextSplitSeq,
          productId: mo.productId,
          bomId: mo.bomId,
          bomVersionSnapshot: mo.bomVersionSnapshot || bom?.version || 'v1.0',
          bomBatchSizeSnapshot: mo.bomBatchSizeSnapshot || bom?.batchSize || null,
          clientId: mo.clientId,
          qtyToProduce: line.qty.toFixed(2),
          qtyProduced: '0.00',
          batchLotNumber: line.batchLotNumber,
          expiryDate: line.expiryDate,
          responsibleName: line.responsibleName,
          stage: mo.stage,
          state: computeMoState(mo.stage, []),
          materialStatus: 'checking',
          autoCreatedFromSo: false,
          parentMoId: mo.id,
          backorderSequence: 0,
          planningNotes: `Split #${nextSplitSeq} dari ${mo.moNumber} (qty ${line.qty.toFixed(2)} dari ${originalQty.toFixed(2)})`,
          qcNotes: mo.qcNotes,
          scheduledDate: line.scheduledDate,
        })
        .returning();
      createdMos.push(insertedChild);
      nextSplitSeq += 1;
    }

    // 3. Rebuild mo_material_moves & re-reserve stock for original + child MOs
    const allTargetMos = [updatedOriginal, ...createdMos];
    const ownerId = mo.ownerCompanyId ?? shiCompanyId;
    const finalMos: Array<typeof manufacturingOrders.$inferSelect> = [];
    const shouldSyncChildWos = mo.stage === 'material_check' || existingWos.length > 0;

    for (let i = 0; i < allTargetMos.length; i += 1) {
      const targetMo = allTargetMos[i];
      const partMoves = allocatedMovesPerPart[i] || [];
      let hasPrShortage = false;
      let hasClientShortage = false;

      for (const item of partMoves) {
        if (item.qtyRequired <= 0) continue;
        const matchingLots = await getAvailableLotsForComponent(
          tx,
          userId,
          item.componentId,
          item.supplySource,
          targetMo.clientId,
          targetMo.ownerCompanyId ?? null,
          shiCompanyId,
          true
        );
        const totalAvailable = Number(
          matchingLots
            .reduce((sum, lot) => sum + Math.max(0, Number(lot.qtyOnHand) - Number(lot.qtyReserved)), 0)
            .toFixed(3)
        );
        const toReserve = Number(Math.min(totalAvailable, item.qtyRequired).toFixed(3));
        const { primaryLotId, reserved } =
          toReserve > 0
            ? await reserveFromLots(tx, matchingLots, toReserve)
            : { primaryLotId: null, reserved: 0 };
        const shortage = Number(Math.max(0, item.qtyRequired - reserved).toFixed(3));
        let status = 'ready';
        if (shortage > 0.001) {
          if (item.supplySource === 'client_provided') {
            hasClientShortage = true;
            status = 'shortage_client';
          } else {
            hasPrShortage = true;
            status = 'shortage_pr';
          }
        }

        await tx.insert(moMaterialMoves).values({
          userId,
          companyId: shiCompanyId,
          ownerCompanyId: ownerId,
          moId: targetMo.id,
          componentId: item.componentId,
          supplySource: item.supplySource,
          qtyRequired: item.qtyRequired.toFixed(3),
          qtyAvailable: totalAvailable.toFixed(3),
          qtyReserved: reserved.toFixed(3),
          qtyPicked: '0.000',
          qtyConsumed: '0.000',
          qtyReturned: '0.000',
          lotId: primaryLotId,
          status,
        });
      }

      const nextMaterialStatus =
        hasPrShortage && hasClientShortage
          ? 'waiting_both'
          : hasClientShortage
            ? 'waiting_client_material'
            : hasPrShortage
              ? 'waiting_pr'
              : 'ready';

      if (i > 0 && shouldSyncChildWos) {
        await syncMoWorkordersFromBom(tx, targetMo, userId, shiCompanyId);
      }
      const nextState = await syncMoState(tx, targetMo.id);
      const [refreshedMo] = await tx
        .update(manufacturingOrders)
        .set({ materialStatus: nextMaterialStatus, state: nextState })
        .where(eq(manufacturingOrders.id, targetMo.id))
        .returning();
      finalMos.push(refreshedMo);
    }

    const partsSummary = finalMos.map((m) => ({
      id: m.id,
      moNumber: m.moNumber,
      splitSequence: m.splitSequence,
      qtyToProduce: Number(m.qtyToProduce),
      batchLotNumber: m.batchLotNumber,
      expiryDate: m.expiryDate,
      responsibleName: m.responsibleName,
      scheduledDate: m.scheduledDate,
    }));

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'split_mo',
      entityType: 'manufacturing_order',
      entityId: mo.id,
      summary: `Memecah MO ${mo.moNumber} (${originalQty.toFixed(2)}) menjadi ${finalMos.length} bagian: ${partsSummary.map((p) => `${p.moNumber}=${p.qtyToProduce}`).join(', ')}`,
      beforeJson: JSON.stringify({
        moNumber: mo.moNumber,
        qtyToProduce: mo.qtyToProduce,
        stage: mo.stage,
        state: currentState,
      }),
      afterJson: JSON.stringify({
        totalParts: finalMos.length,
        parts: partsSummary,
      }),
    });

    return {
      originalMo: finalMos[0],
      createdMos: finalMos.slice(1),
      totalParts: finalMos.length,
      totalQty: originalQty,
    };
  });
}




