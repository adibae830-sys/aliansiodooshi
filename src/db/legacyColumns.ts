import {
  appSettings,
  bomLines,
  boms,
  chartOfAccounts,
  clientMaterialReceipts,
  externalIntegrations,
  invoices,
  manufacturingOrders,
  moMaterialMoves,
  partners,
  products,
  purchaseOrders,
  salesOrders,
  stockLots,
  workspaceMembers,
} from './schema.ts';

// Exact pre-V2 columns matching BASE_SCHEMA_DDL in bootstrap.ts so Drizzle queries
// never select/return columns that haven't been migrated yet when multiCompanyReady === false.

export const LEGACY_PARTNER_COLS = {
  id: partners.id,
  userId: partners.userId,
  name: partners.name,
  partnerType: partners.partnerType,
  phone: partners.phone,
  email: partners.email,
  city: partners.city,
  bpomRegPrefix: partners.bpomRegPrefix,
  notes: partners.notes,
  createdAt: partners.createdAt,
};

export function normalizeLegacyPartner(
  row: { [K in keyof typeof LEGACY_PARTNER_COLS]: (typeof partners.$inferSelect)[K] }
): typeof partners.$inferSelect {
  return {
    ...row,
    companyId: null,
    isShared: true,
    isTradingEntity: false,
    linkedCompanyId: null,
    address: null,
    npwp: null,
    externalSource: null,
    externalId: null,
  };
}

export const LEGACY_PRODUCT_COLS = {
  id: products.id,
  userId: products.userId,
  sku: products.sku,
  name: products.name,
  category: products.category,
  ownership: products.ownership,
  ownerPartnerId: products.ownerPartnerId,
  uom: products.uom,
  unitCost: products.unitCost,
  salePrice: products.salePrice,
  minStock: products.minStock,
  requiresLot: products.requiresLot,
  productType: products.productType,
  canSell: products.canSell,
  canPurchase: products.canPurchase,
  invoicePolicy: products.invoicePolicy,
  trackInventory: products.trackInventory,
  salesTaxRate: products.salesTaxRate,
  purchaseTaxRate: products.purchaseTaxRate,
  barcode: products.barcode,
  tags: products.tags,
  internalNotes: products.internalNotes,
  salesNotes: products.salesNotes,
  purchaseNotes: products.purchaseNotes,
  purchaseControlPolicy: products.purchaseControlPolicy,
  weight: products.weight,
  volume: products.volume,
  deliveryLeadDays: products.deliveryLeadDays,
  receiptDescription: products.receiptDescription,
  deliveryDescription: products.deliveryDescription,
  incomeAccount: products.incomeAccount,
  expenseAccount: products.expenseAccount,
  efakturCode: products.efakturCode,
  isFavorite: products.isFavorite,
  createdAt: products.createdAt,
};

export function normalizeLegacyProduct(
  row: { [K in keyof typeof LEGACY_PRODUCT_COLS]: (typeof products.$inferSelect)[K] }
): typeof products.$inferSelect {
  return {
    ...row,
    companyId: null,
    isShared: true,
    ownerCompanyId: null,
    createsRepairOrder: false,
    defaultSalesTaxId: null,
    isActive: true,
    externalSource: null,
    externalId: null,
  };
}

export const LEGACY_STOCK_LOT_COLS = {
  id: stockLots.id,
  userId: stockLots.userId,
  productId: stockLots.productId,
  lotNumber: stockLots.lotNumber,
  warehouseLocation: stockLots.warehouseLocation,
  ownerPartnerId: stockLots.ownerPartnerId,
  qtyOnHand: stockLots.qtyOnHand,
  qtyReserved: stockLots.qtyReserved,
  expiryDate: stockLots.expiryDate,
  qcStatus: stockLots.qcStatus,
  createdAt: stockLots.createdAt,
};

export function normalizeLegacyStockLot(
  row: { [K in keyof typeof LEGACY_STOCK_LOT_COLS]: (typeof stockLots.$inferSelect)[K] }
): typeof stockLots.$inferSelect {
  return {
    ...row,
    companyId: null,
    physicalCompanyId: null,
    ownerCompanyId: null,
    ownershipType: row.warehouseLocation === 'WH/Stock/Client-Consigned' ? 'customer_owned' : 'shi_owned',
    warehouseId: null,
    locationId: null,
    stockStatus: row.qcStatus === 'rejected' ? 'rejected' : 'available',
    sourceGrId: null,
    rejectSource: null,
  };
}

export const LEGACY_BOM_COLS = {
  id: boms.id,
  userId: boms.userId,
  code: boms.code,
  productId: boms.productId,
  clientId: boms.clientId,
  batchSize: boms.batchSize,
  dosageForm: boms.dosageForm,
  bpomStatus: boms.bpomStatus,
  maklonFeePerUnit: boms.maklonFeePerUnit,
  notes: boms.notes,
  createdAt: boms.createdAt,
};

export function normalizeLegacyBom(
  row: { [K in keyof typeof LEGACY_BOM_COLS]: (typeof boms.$inferSelect)[K] }
): typeof boms.$inferSelect {
  return {
    ...row,
    companyId: null,
    isShared: true,
    version: 'v1.0',
    versionStatus: 'active',
    isActive: true,
    parentBomId: null,
    activatedAt: row.createdAt ?? null,
    activatedByUserId: null,
    bomType: 'manufacture',
    subcontractVendorId: null,
    consumption: 'flexible',
    externalSource: null,
    externalId: null,
  };
}

export const LEGACY_BOM_LINE_COLS = {
  id: bomLines.id,
  userId: bomLines.userId,
  bomId: bomLines.bomId,
  componentId: bomLines.componentId,
  qtyPerBatch: bomLines.qtyPerBatch,
  supplySource: bomLines.supplySource,
};

export function normalizeLegacyBomLine(
  row: { [K in keyof typeof LEGACY_BOM_LINE_COLS]: (typeof bomLines.$inferSelect)[K] }
): typeof bomLines.$inferSelect {
  return {
    ...row,
    companyId: null,
    allowancePct: '0.00',
    alternativeGroup: null,
    notes: null,
  };
}

export const LEGACY_SALES_ORDER_COLS = {
  id: salesOrders.id,
  userId: salesOrders.userId,
  orderNumber: salesOrders.orderNumber,
  clientId: salesOrders.clientId,
  productId: salesOrders.productId,
  bomId: salesOrders.bomId,
  qtyOrdered: salesOrders.qtyOrdered,
  unitPrice: salesOrders.unitPrice,
  dpPercent: salesOrders.dpPercent,
  dpPaid: salesOrders.dpPaid,
  totalAmount: salesOrders.totalAmount,
  state: salesOrders.state,
  orderDate: salesOrders.orderDate,
  commitmentDate: salesOrders.commitmentDate,
  notes: salesOrders.notes,
  createdAt: salesOrders.createdAt,
};

export function normalizeLegacySalesOrder(
  row: { [K in keyof typeof LEGACY_SALES_ORDER_COLS]: (typeof salesOrders.$inferSelect)[K] }
): typeof salesOrders.$inferSelect {
  return {
    ...row,
    companyId: null,
    tradingCompanyId: null,
    finalCustomerId: null,
    tradingPoRef: null,
    customerOrderRef: null,
    sourceIntercompanyPoId: null,
    sourceRepairOrderId: null,
    soScope: 'shi_maklon_service',
    planningStatus: 'not_started',
    deliveryStatus: 'nothing',
    invoiceStatus: 'no',
    expiryDate: null,
    quotationSentAt: null,
    paymentTerm: null,
    shippingPolicy: 'asap',
    salespersonUserId: null,
  };
}

export const LEGACY_MO_COLS = {
  id: manufacturingOrders.id,
  userId: manufacturingOrders.userId,
  moNumber: manufacturingOrders.moNumber,
  salesOrderId: manufacturingOrders.salesOrderId,
  productId: manufacturingOrders.productId,
  bomId: manufacturingOrders.bomId,
  clientId: manufacturingOrders.clientId,
  qtyToProduce: manufacturingOrders.qtyToProduce,
  qtyProduced: manufacturingOrders.qtyProduced,
  batchLotNumber: manufacturingOrders.batchLotNumber,
  stage: manufacturingOrders.stage,
  materialStatus: manufacturingOrders.materialStatus,
  qcNotes: manufacturingOrders.qcNotes,
  scheduledDate: manufacturingOrders.scheduledDate,
  completedAt: manufacturingOrders.completedAt,
  createdAt: manufacturingOrders.createdAt,
};

export function normalizeLegacyMo(
  row: { [K in keyof typeof LEGACY_MO_COLS]: (typeof manufacturingOrders.$inferSelect)[K] }
): typeof manufacturingOrders.$inferSelect {
  return {
    ...row,
    batchLotNumber: row.batchLotNumber,
    expiryDate: null,
    companyId: null,
    ownerCompanyId: null,
    salesOrderLineId: null,
    splitSequence: 1,
    bomVersionSnapshot: 'v1.0',
    bomBatchSizeSnapshot: null,
    rejectQty: '0.00',
    wasteQty: '0.00',
    yieldPercent: null,
    validatedByUserId: null,
    validatedAt: null,
    planningNotes: null,
    responsibleName: null,
    autoCreatedFromSo: false,
    parentMoId: null,
    backorderSequence: 0,
    state:
      row.stage === 'cancelled'
        ? 'cancel'
        : row.stage === 'done'
          ? 'done'
          : row.stage === 'draft'
            ? 'draft'
            : row.stage === 'qc_passed'
              ? 'to_close'
              : row.stage === 'weighing_mixing' || row.stage === 'filling_packaging'
                ? 'progress'
                : 'confirmed',
  };
}

export const LEGACY_MO_MOVE_COLS = {
  id: moMaterialMoves.id,
  userId: moMaterialMoves.userId,
  moId: moMaterialMoves.moId,
  componentId: moMaterialMoves.componentId,
  supplySource: moMaterialMoves.supplySource,
  qtyRequired: moMaterialMoves.qtyRequired,
  qtyAvailable: moMaterialMoves.qtyAvailable,
  qtyConsumed: moMaterialMoves.qtyConsumed,
  lotId: moMaterialMoves.lotId,
  status: moMaterialMoves.status,
};

export function normalizeLegacyMoMove(
  row: { [K in keyof typeof LEGACY_MO_MOVE_COLS]: (typeof moMaterialMoves.$inferSelect)[K] }
): typeof moMaterialMoves.$inferSelect {
  return {
    ...row,
    companyId: null,
    ownerCompanyId: null,
    qtyReserved: '0.000',
    qtyPicked: '0.000',
    qtyReturned: '0.000',
  };
}

export const LEGACY_PO_COLS = {
  id: purchaseOrders.id,
  userId: purchaseOrders.userId,
  poNumber: purchaseOrders.poNumber,
  supplierId: purchaseOrders.supplierId,
  sourceMoId: purchaseOrders.sourceMoId,
  productId: purchaseOrders.productId,
  qty: purchaseOrders.qty,
  unitCost: purchaseOrders.unitCost,
  totalCost: purchaseOrders.totalCost,
  state: purchaseOrders.state,
  expectedDate: purchaseOrders.expectedDate,
  createdAt: purchaseOrders.createdAt,
};

export function normalizeLegacyPo(
  row: { [K in keyof typeof LEGACY_PO_COLS]: (typeof purchaseOrders.$inferSelect)[K] }
): typeof purchaseOrders.$inferSelect {
  return {
    ...row,
    companyId: null,
    createdByUserId: null,
    createdByCompanyId: null,
    buyerCompanyId: null,
    ownerCompanyId: null,
    physicalCompanyId: null,
    poScope: 'trading_procurement',
    intercompanyTargetCompanyId: null,
    sourcePrIdsJson: null,
    sourceSalesOrderId: null,
    deliveryWarehouseId: null,
    deliveryLocationCode: null,
    shippingAddress: null,
    vendorRef: null,
    notes: null,
    priority: false,
  };
}

export const LEGACY_CMR_COLS = {
  id: clientMaterialReceipts.id,
  userId: clientMaterialReceipts.userId,
  receiptNumber: clientMaterialReceipts.receiptNumber,
  clientId: clientMaterialReceipts.clientId,
  sourceMoId: clientMaterialReceipts.sourceMoId,
  productId: clientMaterialReceipts.productId,
  qtyExpected: clientMaterialReceipts.qtyExpected,
  qtyReceived: clientMaterialReceipts.qtyReceived,
  lotNumber: clientMaterialReceipts.lotNumber,
  expiryDate: clientMaterialReceipts.expiryDate,
  state: clientMaterialReceipts.state,
  createdAt: clientMaterialReceipts.createdAt,
};

export function normalizeLegacyCmr(
  row: { [K in keyof typeof LEGACY_CMR_COLS]: (typeof clientMaterialReceipts.$inferSelect)[K] }
): typeof clientMaterialReceipts.$inferSelect {
  return {
    ...row,
    companyId: null,
    ownerCompanyId: null,
  };
}

export const LEGACY_INVOICE_COLS = {
  id: invoices.id,
  userId: invoices.userId,
  invoiceNumber: invoices.invoiceNumber,
  moveType: invoices.moveType,
  partnerId: invoices.partnerId,
  salesOrderId: invoices.salesOrderId,
  purchaseOrderId: invoices.purchaseOrderId,
  description: invoices.description,
  amount: invoices.amount,
  state: invoices.state,
  dueDate: invoices.dueDate,
  createdAt: invoices.createdAt,
};

export function normalizeLegacyInvoice(
  row: { [K in keyof typeof LEGACY_INVOICE_COLS]: (typeof invoices.$inferSelect)[K] }
): typeof invoices.$inferSelect {
  return {
    ...row,
    companyId: null,
    buyerCompanyId: null,
    physicalCompanyId: null,
    shippingAddress: null,
    invoiceScope:
      row.moveType === 'in_bill' || row.moveType === 'in_refund'
        ? 'shi_vendor_bill'
        : 'shi_maklon_service',
    internalWarehouseDoId: null,
    customerDoId: null,
    intercompanyTxId: null,
    journalId: null,
    journalEntryId: null,
    reversalEntryId: null,
    tradingPoRef: null,
    taxAmount: 0,
    amountPaid: row.state === 'paid' ? row.amount : 0,
    residualAmount: row.state === 'paid' || row.state === 'cancelled' ? 0 : row.amount,
    paymentTerm: null,
    postedAt: null,
    createdByUserId: null,
    validatedByUserId: null,
  };
}

export const LEGACY_APP_SETTINGS_COLS = {
  id: appSettings.id,
  userId: appSettings.userId,
  companyPhone: appSettings.companyPhone,
  companyEmail: appSettings.companyEmail,
  companyAddress: appSettings.companyAddress,
  bpomFacilityCode: appSettings.bpomFacilityCode,
  accentColor: appSettings.accentColor,
  uiDensity: appSettings.uiDensity,
  showSalesSummary: appSettings.showSalesSummary,
  visibleAppsJson: appSettings.visibleAppsJson,
  appLabelsJson: appSettings.appLabelsJson,
  defaultTaxRate: appSettings.defaultTaxRate,
  defaultDpPercent: appSettings.defaultDpPercent,
  defaultLeadDays: appSettings.defaultLeadDays,
  autoTriggerMto: appSettings.autoTriggerMto,
  invoiceFooterNote: appSettings.invoiceFooterNote,
  updatedAt: appSettings.updatedAt,
};

export function normalizeLegacyAppSettings(
  row: { [K in keyof typeof LEGACY_APP_SETTINGS_COLS]: (typeof appSettings.$inferSelect)[K] }
): typeof appSettings.$inferSelect {
  return {
    ...row,
    companyId: null,
  };
}

export const LEGACY_WORKSPACE_MEMBER_COLS = {
  id: workspaceMembers.id,
  userId: workspaceMembers.userId,
  fullName: workspaceMembers.fullName,
  email: workspaceMembers.email,
  role: workspaceMembers.role,
  department: workspaceMembers.department,
  isActive: workspaceMembers.isActive,
  allowedModulesJson: workspaceMembers.allowedModulesJson,
  createdAt: workspaceMembers.createdAt,
};

export function normalizeLegacyWorkspaceMember(
  row: { [K in keyof typeof LEGACY_WORKSPACE_MEMBER_COLS]: (typeof workspaceMembers.$inferSelect)[K] }
): typeof workspaceMembers.$inferSelect {
  return {
    ...row,
    companyId: null,
  };
}

export const LEGACY_EXTERNAL_INTEGRATION_COLS = {
  id: externalIntegrations.id,
  userId: externalIntegrations.userId,
  name: externalIntegrations.name,
  category: externalIntegrations.category,
  baseUrl: externalIntegrations.baseUrl,
  httpMethod: externalIntegrations.httpMethod,
  authType: externalIntegrations.authType,
  envVarName: externalIntegrations.envVarName,
  customHeaderName: externalIntegrations.customHeaderName,
  customHeaderValue: externalIntegrations.customHeaderValue,
  triggerEvent: externalIntegrations.triggerEvent,
  isActive: externalIntegrations.isActive,
  lastTestStatus: externalIntegrations.lastTestStatus,
  lastTestedAt: externalIntegrations.lastTestedAt,
  createdAt: externalIntegrations.createdAt,
};

export function normalizeLegacyExternalIntegration(
  row: {
    [K in keyof typeof LEGACY_EXTERNAL_INTEGRATION_COLS]: (typeof externalIntegrations.$inferSelect)[K];
  }
): typeof externalIntegrations.$inferSelect {
  return {
    ...row,
    companyId: null,
  };
}

export const LEGACY_COA_COLS = {
  id: chartOfAccounts.id,
  userId: chartOfAccounts.userId,
  code: chartOfAccounts.code,
  name: chartOfAccounts.name,
  accountType: chartOfAccounts.accountType,
  allowReconcile: chartOfAccounts.allowReconcile,
  createdAt: chartOfAccounts.createdAt,
};

export function normalizeLegacyCoa(
  row: { [K in keyof typeof LEGACY_COA_COLS]: (typeof chartOfAccounts.$inferSelect)[K] }
): typeof chartOfAccounts.$inferSelect {
  return {
    ...row,
    companyId: null,
  };
}
