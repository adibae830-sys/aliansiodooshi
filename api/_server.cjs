var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc7) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc7 = __getOwnPropDesc(from, key)) || desc7.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  appSettings: () => appSettings,
  auditLogs: () => auditLogs,
  bankAccounts: () => bankAccounts,
  bomLines: () => bomLines,
  bomLinesRelations: () => bomLinesRelations,
  boms: () => boms,
  bomsRelations: () => bomsRelations,
  chartOfAccounts: () => chartOfAccounts,
  clientMaterialReceipts: () => clientMaterialReceipts,
  companies: () => companies,
  companiesRelations: () => companiesRelations,
  companyAccountingConfigs: () => companyAccountingConfigs,
  companySequences: () => companySequences,
  companySettings: () => companySettings,
  componentPickingLines: () => componentPickingLines,
  componentPickingRequests: () => componentPickingRequests,
  customerDeliveryOrderLines: () => customerDeliveryOrderLines,
  customerDeliveryOrders: () => customerDeliveryOrders,
  deliveryInstructionLines: () => deliveryInstructionLines,
  deliveryInstructions: () => deliveryInstructions,
  externalIntegrations: () => externalIntegrations,
  fgReceiptTransfers: () => fgReceiptTransfers,
  fiscalPeriods: () => fiscalPeriods,
  goodsReceiptLines: () => goodsReceiptLines,
  goodsReceipts: () => goodsReceipts,
  intercompanyTransactions: () => intercompanyTransactions,
  internalWarehouseDoLines: () => internalWarehouseDoLines,
  internalWarehouseDos: () => internalWarehouseDos,
  invoiceLines: () => invoiceLines,
  invoices: () => invoices,
  journalEntries: () => journalEntries,
  journalItems: () => journalItems,
  journals: () => journals,
  manufacturingOrders: () => manufacturingOrders,
  manufacturingOrdersRelations: () => manufacturingOrdersRelations,
  materialReturnLines: () => materialReturnLines,
  materialReturns: () => materialReturns,
  moMaterialMoves: () => moMaterialMoves,
  moMaterialMovesRelations: () => moMaterialMovesRelations,
  partners: () => partners,
  payments: () => payments,
  productionOutputs: () => productionOutputs,
  products: () => products,
  purchaseOrderLines: () => purchaseOrderLines,
  purchaseOrders: () => purchaseOrders,
  purchaseOrdersRelations: () => purchaseOrdersRelations,
  purchaseRequests: () => purchaseRequests,
  qcInspections: () => qcInspections,
  qcSortingRecords: () => qcSortingRecords,
  rejectRecords: () => rejectRecords,
  salesOrderLines: () => salesOrderLines,
  salesOrderLogs: () => salesOrderLogs,
  salesOrders: () => salesOrders,
  salesOrdersRelations: () => salesOrdersRelations,
  stockLots: () => stockLots,
  stockMoves: () => stockMoves,
  taxConfigurations: () => taxConfigurations,
  userCompanies: () => userCompanies,
  userSessions: () => userSessions,
  users: () => users,
  usersRelations: () => usersRelations,
  vendorReturnLines: () => vendorReturnLines,
  vendorReturns: () => vendorReturns,
  warehouseLocations: () => warehouseLocations,
  warehouses: () => warehouses,
  workspaceMembers: () => workspaceMembers
});
var import_drizzle_orm, import_pg_core, users, companies, userSessions, userCompanies, companySettings, companySequences, intercompanyTransactions, auditLogs, partners, products, warehouses, warehouseLocations, stockLots, stockMoves, boms, bomLines, salesOrders, salesOrderLines, salesOrderLogs, deliveryInstructions, deliveryInstructionLines, internalWarehouseDos, internalWarehouseDoLines, customerDeliveryOrders, customerDeliveryOrderLines, manufacturingOrders, moMaterialMoves, componentPickingRequests, componentPickingLines, productionOutputs, fgReceiptTransfers, materialReturns, materialReturnLines, purchaseRequests, purchaseOrders, purchaseOrderLines, clientMaterialReceipts, goodsReceipts, goodsReceiptLines, qcInspections, qcSortingRecords, rejectRecords, vendorReturns, vendorReturnLines, chartOfAccounts, journals, taxConfigurations, fiscalPeriods, bankAccounts, companyAccountingConfigs, journalEntries, journalItems, invoices, invoiceLines, payments, appSettings, workspaceMembers, externalIntegrations, usersRelations, companiesRelations, bomsRelations, bomLinesRelations, salesOrdersRelations, purchaseOrdersRelations, manufacturingOrdersRelations, moMaterialMovesRelations;
var init_schema = __esm({
  "src/db/schema.ts"() {
    import_drizzle_orm = require("drizzle-orm");
    import_pg_core = require("drizzle-orm/pg-core");
    users = (0, import_pg_core.pgTable)("users", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      uid: (0, import_pg_core.text)("uid").notNull().unique(),
      email: (0, import_pg_core.text)("email").notNull(),
      displayName: (0, import_pg_core.text)("display_name"),
      passwordHash: (0, import_pg_core.text)("password_hash"),
      companyName: (0, import_pg_core.text)("company_name").notNull().default("PT. Sentra Herbal Internasional"),
      role: (0, import_pg_core.text)("role").notNull().default("staff"),
      department: (0, import_pg_core.text)("department").notNull().default("Menunggu Penempatan"),
      approvalStatus: (0, import_pg_core.text)("approval_status").notNull().default("pending"),
      allowedModulesJson: (0, import_pg_core.text)("allowed_modules_json").notNull().default("[]"),
      workspaceOwnerId: (0, import_pg_core.integer)("workspace_owner_id"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    companies = (0, import_pg_core.pgTable)("companies", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      workspaceOwnerId: (0, import_pg_core.integer)("workspace_owner_id"),
      code: (0, import_pg_core.text)("code").notNull(),
      // 'SHI' | 'TRD'
      legalName: (0, import_pg_core.text)("legal_name").notNull(),
      shortName: (0, import_pg_core.text)("short_name").notNull(),
      companyRole: (0, import_pg_core.text)("company_role").notNull().default("manufacturer_maklon"),
      // 'manufacturer_maklon' | 'trading'
      npwp: (0, import_pg_core.text)("npwp"),
      phone: (0, import_pg_core.text)("phone"),
      email: (0, import_pg_core.text)("email"),
      address: (0, import_pg_core.text)("address"),
      bpomFacilityCode: (0, import_pg_core.text)("bpom_facility_code"),
      logoUrl: (0, import_pg_core.text)("logo_url"),
      isActive: (0, import_pg_core.boolean)("is_active").notNull().default(true),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow(),
      updatedAt: (0, import_pg_core.timestamp)("updated_at").defaultNow()
    });
    userSessions = (0, import_pg_core.pgTable)("user_sessions", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      tokenHash: (0, import_pg_core.text)("token_hash").notNull().unique(),
      activeCompanyId: (0, import_pg_core.integer)("active_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      rememberDevice: (0, import_pg_core.boolean)("remember_device").notNull().default(true),
      expiresAt: (0, import_pg_core.timestamp)("expires_at").notNull(),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    userCompanies = (0, import_pg_core.pgTable)("user_companies", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      role: (0, import_pg_core.text)("role").notNull().default("staff"),
      department: (0, import_pg_core.text)("department").notNull().default("Operasional"),
      approvalLevel: (0, import_pg_core.integer)("approval_level").notNull().default(0),
      // 0=Staff, 1=Lead, 2=Manager, 3=Finance/Director, 9=Admin
      allowedModulesJson: (0, import_pg_core.text)("allowed_modules_json").notNull().default("[]"),
      allowedActionsJson: (0, import_pg_core.text)("allowed_actions_json").notNull().default("{}"),
      canCrossCompanyFinance: (0, import_pg_core.boolean)("can_cross_company_finance").notNull().default(false),
      isDefault: (0, import_pg_core.boolean)("is_default").notNull().default(false),
      isActive: (0, import_pg_core.boolean)("is_active").notNull().default(true),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    companySettings = (0, import_pg_core.pgTable)("company_settings", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull().unique(),
      accentColor: (0, import_pg_core.text)("accent_color").notNull().default("#2E7D32"),
      uiDensity: (0, import_pg_core.text)("ui_density").notNull().default("compact"),
      showSalesSummary: (0, import_pg_core.boolean)("show_sales_summary").notNull().default(true),
      visibleAppsJson: (0, import_pg_core.text)("visible_apps_json").notNull().default(
        '["sales","invoicing","purchase","inventory","manufacturing","quality","shopfloor","contacts","settings"]'
      ),
      appLabelsJson: (0, import_pg_core.text)("app_labels_json").notNull().default("{}"),
      defaultTaxRate: (0, import_pg_core.integer)("default_tax_rate").notNull().default(11),
      defaultDpPercent: (0, import_pg_core.integer)("default_dp_percent").notNull().default(50),
      defaultLeadDays: (0, import_pg_core.integer)("default_lead_days").notNull().default(14),
      autoTriggerMto: (0, import_pg_core.boolean)("auto_trigger_mto").notNull().default(true),
      invoiceFooterNote: (0, import_pg_core.text)("invoice_footer_note"),
      updatedAt: (0, import_pg_core.timestamp)("updated_at").defaultNow()
    });
    companySequences = (0, import_pg_core.pgTable)("company_sequences", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      docType: (0, import_pg_core.text)("doc_type").notNull(),
      // 'SO' | 'PR' | 'PO' | 'MO' | 'PICK' | 'DI' | 'DO_INT' | 'DO_CUST' | 'INV' | 'BILL' | 'PAY' | 'JRN'
      prefix: (0, import_pg_core.text)("prefix").notNull(),
      // e.g. 'SHI/SO' | 'TRD/SO'
      fiscalYear: (0, import_pg_core.integer)("fiscal_year").notNull().default(2026),
      nextNumber: (0, import_pg_core.integer)("next_number").notNull().default(1),
      padding: (0, import_pg_core.integer)("padding").notNull().default(4),
      updatedAt: (0, import_pg_core.timestamp)("updated_at").defaultNow()
    });
    intercompanyTransactions = (0, import_pg_core.pgTable)("intercompany_transactions", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      icNumber: (0, import_pg_core.text)("ic_number").notNull(),
      sourceCompanyId: (0, import_pg_core.integer)("source_company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      sourceDocType: (0, import_pg_core.text)("source_doc_type").notNull(),
      // 'po_maklon' | 'service_invoice' | 'internal_do'
      sourceDocId: (0, import_pg_core.integer)("source_doc_id").notNull(),
      sourceDocNumber: (0, import_pg_core.text)("source_doc_number").notNull(),
      targetCompanyId: (0, import_pg_core.integer)("target_company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      targetDocType: (0, import_pg_core.text)("target_doc_type").notNull(),
      // 'sales_order' | 'intercompany_bill' | 'customer_do'
      targetDocId: (0, import_pg_core.integer)("target_doc_id"),
      targetDocNumber: (0, import_pg_core.text)("target_doc_number"),
      amount: (0, import_pg_core.integer)("amount").notNull().default(0),
      taxAmount: (0, import_pg_core.integer)("tax_amount").notNull().default(0),
      currency: (0, import_pg_core.text)("currency").notNull().default("IDR"),
      status: (0, import_pg_core.text)("status").notNull().default("pending"),
      // 'pending' | 'synced' | 'posted' | 'paid' | 'cancelled'
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    auditLogs = (0, import_pg_core.pgTable)("audit_logs", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "set null" }),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "set null" }),
      action: (0, import_pg_core.text)("action").notNull(),
      entityType: (0, import_pg_core.text)("entity_type").notNull(),
      entityId: (0, import_pg_core.integer)("entity_id"),
      summary: (0, import_pg_core.text)("summary").notNull(),
      beforeJson: (0, import_pg_core.text)("before_json"),
      afterJson: (0, import_pg_core.text)("after_json"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    partners = (0, import_pg_core.pgTable)("partners", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "set null" }),
      isShared: (0, import_pg_core.boolean)("is_shared").notNull().default(true),
      isTradingEntity: (0, import_pg_core.boolean)("is_trading_entity").notNull().default(false),
      linkedCompanyId: (0, import_pg_core.integer)("linked_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      name: (0, import_pg_core.text)("name").notNull(),
      partnerType: (0, import_pg_core.text)("partner_type").notNull(),
      // 'client' | 'supplier' | 'both' | 'trading_company' | 'customer'
      phone: (0, import_pg_core.text)("phone"),
      email: (0, import_pg_core.text)("email"),
      city: (0, import_pg_core.text)("city"),
      address: (0, import_pg_core.text)("address"),
      npwp: (0, import_pg_core.text)("npwp"),
      bpomRegPrefix: (0, import_pg_core.text)("bpom_reg_prefix"),
      notes: (0, import_pg_core.text)("notes"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    products = (0, import_pg_core.pgTable)("products", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "set null" }),
      isShared: (0, import_pg_core.boolean)("is_shared").notNull().default(true),
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      sku: (0, import_pg_core.text)("sku").notNull(),
      name: (0, import_pg_core.text)("name").notNull(),
      category: (0, import_pg_core.text)("category").notNull(),
      // 'finished_good' | 'raw_material' | 'packaging'
      ownership: (0, import_pg_core.text)("ownership").notNull(),
      // 'factory' | 'client_consigned' | 'trading_owned'
      ownerPartnerId: (0, import_pg_core.integer)("owner_partner_id").references(() => partners.id, {
        onDelete: "set null"
      }),
      uom: (0, import_pg_core.text)("uom").notNull(),
      unitCost: (0, import_pg_core.integer)("unit_cost").notNull().default(0),
      salePrice: (0, import_pg_core.integer)("sale_price").notNull().default(0),
      minStock: (0, import_pg_core.numeric)("min_stock", { precision: 12, scale: 2 }).notNull().default("0"),
      requiresLot: (0, import_pg_core.boolean)("requires_lot").notNull().default(true),
      productType: (0, import_pg_core.text)("product_type").notNull().default("goods"),
      canSell: (0, import_pg_core.boolean)("can_sell").notNull().default(true),
      canPurchase: (0, import_pg_core.boolean)("can_purchase").notNull().default(true),
      invoicePolicy: (0, import_pg_core.text)("invoice_policy").notNull().default("ordered"),
      trackInventory: (0, import_pg_core.boolean)("track_inventory").notNull().default(true),
      salesTaxRate: (0, import_pg_core.integer)("sales_tax_rate").notNull().default(12),
      purchaseTaxRate: (0, import_pg_core.integer)("purchase_tax_rate").notNull().default(12),
      barcode: (0, import_pg_core.text)("barcode"),
      tags: (0, import_pg_core.text)("tags"),
      internalNotes: (0, import_pg_core.text)("internal_notes"),
      salesNotes: (0, import_pg_core.text)("sales_notes"),
      purchaseNotes: (0, import_pg_core.text)("purchase_notes"),
      purchaseControlPolicy: (0, import_pg_core.text)("purchase_control_policy").notNull().default("received"),
      weight: (0, import_pg_core.numeric)("weight", { precision: 10, scale: 2 }).notNull().default("0"),
      volume: (0, import_pg_core.numeric)("volume", { precision: 10, scale: 2 }).notNull().default("0"),
      deliveryLeadDays: (0, import_pg_core.integer)("delivery_lead_days").notNull().default(0),
      receiptDescription: (0, import_pg_core.text)("receipt_description"),
      deliveryDescription: (0, import_pg_core.text)("delivery_description"),
      incomeAccount: (0, import_pg_core.text)("income_account"),
      expenseAccount: (0, import_pg_core.text)("expense_account"),
      efakturCode: (0, import_pg_core.text)("efaktur_code").notNull().default("000000 - Barang"),
      isFavorite: (0, import_pg_core.boolean)("is_favorite").notNull().default(false),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    warehouses = (0, import_pg_core.pgTable)("warehouses", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      code: (0, import_pg_core.text)("code").notNull(),
      // 'WH-SHI'
      name: (0, import_pg_core.text)("name").notNull(),
      address: (0, import_pg_core.text)("address"),
      isActive: (0, import_pg_core.boolean)("is_active").notNull().default(true),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    warehouseLocations = (0, import_pg_core.pgTable)("warehouse_locations", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      warehouseId: (0, import_pg_core.integer)("warehouse_id").references(() => warehouses.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      code: (0, import_pg_core.text)("code").notNull(),
      // 'WH-SHI/Quarantine', 'WH-SHI/RM', 'WH-SHI/Production', 'WH-SHI/FG'
      name: (0, import_pg_core.text)("name").notNull(),
      locationType: (0, import_pg_core.text)("location_type").notNull(),
      // 'quarantine' | 'raw_material' | 'production' | 'finished_goods' | 'scrap'
      isActive: (0, import_pg_core.boolean)("is_active").notNull().default(true)
    });
    stockLots = (0, import_pg_core.pgTable)("stock_lots", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }),
      // Physical manager company (SHI)
      physicalCompanyId: (0, import_pg_core.integer)("physical_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      ownershipType: (0, import_pg_core.text)("ownership_type").notNull().default("shi_owned"),
      // 'shi_owned' | 'trading_owned' | 'customer_owned'
      warehouseId: (0, import_pg_core.integer)("warehouse_id").references(() => warehouses.id, { onDelete: "set null" }),
      locationId: (0, import_pg_core.integer)("location_id").references(() => warehouseLocations.id, {
        onDelete: "set null"
      }),
      stockStatus: (0, import_pg_core.text)("stock_status").notNull().default("available"),
      // 'quarantine' | 'available' | 'reserved' | 'conditional_sort' | 'rejected'
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      lotNumber: (0, import_pg_core.text)("lot_number").notNull(),
      warehouseLocation: (0, import_pg_core.text)("warehouse_location").notNull(),
      ownerPartnerId: (0, import_pg_core.integer)("owner_partner_id").references(() => partners.id, {
        onDelete: "set null"
      }),
      qtyOnHand: (0, import_pg_core.numeric)("qty_on_hand", { precision: 12, scale: 2 }).notNull().default("0"),
      qtyReserved: (0, import_pg_core.numeric)("qty_reserved", { precision: 12, scale: 2 }).notNull().default("0"),
      expiryDate: (0, import_pg_core.text)("expiry_date"),
      qcStatus: (0, import_pg_core.text)("qc_status").notNull().default("passed"),
      sourceGrId: (0, import_pg_core.integer)("source_gr_id"),
      rejectSource: (0, import_pg_core.text)("reject_source"),
      // 'incoming' | 'production' | 'internal'
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    stockMoves = (0, import_pg_core.pgTable)("stock_moves", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      physicalCompanyId: (0, import_pg_core.integer)("physical_company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      lotId: (0, import_pg_core.integer)("lot_id").references(() => stockLots.id, { onDelete: "set null" }),
      fromLocation: (0, import_pg_core.text)("from_location").notNull(),
      toLocation: (0, import_pg_core.text)("to_location").notNull(),
      qty: (0, import_pg_core.numeric)("qty", { precision: 12, scale: 3 }).notNull(),
      stockStatus: (0, import_pg_core.text)("stock_status").notNull().default("available"),
      sourceDocType: (0, import_pg_core.text)("source_doc_type").notNull(),
      // 'po_receipt' | 'qc_decision' | 'component_picking' | 'fg_receipt_transfer' | 'internal_warehouse_do' | 'adjustment'
      sourceDocId: (0, import_pg_core.integer)("source_doc_id"),
      sourceDocNumber: (0, import_pg_core.text)("source_doc_number"),
      actorUserId: (0, import_pg_core.integer)("actor_user_id").references(() => users.id, { onDelete: "set null" }),
      notes: (0, import_pg_core.text)("notes"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    boms = (0, import_pg_core.pgTable)("boms", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }),
      isShared: (0, import_pg_core.boolean)("is_shared").notNull().default(true),
      code: (0, import_pg_core.text)("code").notNull(),
      version: (0, import_pg_core.text)("version").notNull().default("v1.0"),
      versionStatus: (0, import_pg_core.text)("version_status").notNull().default("active"),
      // 'draft' | 'active' | 'archived'
      isActive: (0, import_pg_core.boolean)("is_active").notNull().default(true),
      parentBomId: (0, import_pg_core.integer)("parent_bom_id"),
      activatedAt: (0, import_pg_core.timestamp)("activated_at"),
      activatedByUserId: (0, import_pg_core.integer)("activated_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      clientId: (0, import_pg_core.integer)("client_id").references(() => partners.id, {
        onDelete: "set null"
      }),
      batchSize: (0, import_pg_core.numeric)("batch_size", { precision: 12, scale: 2 }).notNull().default("100"),
      dosageForm: (0, import_pg_core.text)("dosage_form").notNull(),
      bpomStatus: (0, import_pg_core.text)("bpom_status").notNull().default("Terdaftar"),
      maklonFeePerUnit: (0, import_pg_core.integer)("maklon_fee_per_unit").notNull().default(0),
      notes: (0, import_pg_core.text)("notes"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    bomLines = (0, import_pg_core.pgTable)("bom_lines", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }),
      bomId: (0, import_pg_core.integer)("bom_id").references(() => boms.id, { onDelete: "cascade" }).notNull(),
      componentId: (0, import_pg_core.integer)("component_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      qtyPerBatch: (0, import_pg_core.numeric)("qty_per_batch", { precision: 12, scale: 3 }).notNull(),
      allowancePct: (0, import_pg_core.numeric)("allowance_pct", { precision: 5, scale: 2 }).notNull().default("0"),
      supplySource: (0, import_pg_core.text)("supply_source").notNull(),
      // 'factory_stock' | 'client_provided' | 'trading_owned'
      notes: (0, import_pg_core.text)("notes")
    });
    salesOrders = (0, import_pg_core.pgTable)("sales_orders", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }),
      orderNumber: (0, import_pg_core.text)("order_number").notNull(),
      clientId: (0, import_pg_core.integer)("client_id").references(() => partners.id, { onDelete: "cascade" }).notNull(),
      tradingCompanyId: (0, import_pg_core.integer)("trading_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      finalCustomerId: (0, import_pg_core.integer)("final_customer_id").references(() => partners.id, {
        onDelete: "set null"
      }),
      tradingPoRef: (0, import_pg_core.text)("trading_po_ref"),
      customerOrderRef: (0, import_pg_core.text)("customer_order_ref"),
      sourceIntercompanyPoId: (0, import_pg_core.integer)("source_intercompany_po_id"),
      soScope: (0, import_pg_core.text)("so_scope").notNull().default("shi_maklon_service"),
      // 'trading_customer_so' | 'shi_maklon_service'
      planningStatus: (0, import_pg_core.text)("planning_status").notNull().default("not_started"),
      // 'not_started' | 'ready_for_mo' | 'mo_created' | 'not_applicable'
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }),
      bomId: (0, import_pg_core.integer)("bom_id").references(() => boms.id, { onDelete: "cascade" }),
      qtyOrdered: (0, import_pg_core.numeric)("qty_ordered", { precision: 12, scale: 2 }).notNull(),
      unitPrice: (0, import_pg_core.integer)("unit_price").notNull(),
      dpPercent: (0, import_pg_core.integer)("dp_percent").notNull().default(50),
      dpPaid: (0, import_pg_core.boolean)("dp_paid").notNull().default(false),
      totalAmount: (0, import_pg_core.integer)("total_amount").notNull(),
      state: (0, import_pg_core.text)("state").notNull().default("draft"),
      deliveryStatus: (0, import_pg_core.text)("delivery_status").notNull().default("nothing"),
      // 'nothing' | 'partial' | 'full'
      invoiceStatus: (0, import_pg_core.text)("invoice_status").notNull().default("no"),
      // 'no' | 'to_invoice' | 'partial' | 'invoiced'
      orderDate: (0, import_pg_core.text)("order_date").notNull(),
      commitmentDate: (0, import_pg_core.text)("commitment_date").notNull(),
      expiryDate: (0, import_pg_core.text)("expiry_date"),
      quotationSentAt: (0, import_pg_core.timestamp)("quotation_sent_at"),
      paymentTerm: (0, import_pg_core.text)("payment_term"),
      shippingPolicy: (0, import_pg_core.text)("shipping_policy").default("asap"),
      salespersonUserId: (0, import_pg_core.integer)("salesperson_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      notes: (0, import_pg_core.text)("notes"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    salesOrderLines = (0, import_pg_core.pgTable)("sales_order_lines", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      salesOrderId: (0, import_pg_core.integer)("sales_order_id").references(() => salesOrders.id, { onDelete: "cascade" }).notNull(),
      lineOrder: (0, import_pg_core.integer)("line_order").notNull().default(1),
      lineType: (0, import_pg_core.text)("line_type").notNull().default("product"),
      // 'product' | 'section' | 'note'
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "set null" }),
      bomId: (0, import_pg_core.integer)("bom_id").references(() => boms.id, { onDelete: "set null" }),
      sourcePoLineId: (0, import_pg_core.integer)("source_po_line_id"),
      requiresManufacturing: (0, import_pg_core.boolean)("requires_manufacturing").notNull().default(true),
      description: (0, import_pg_core.text)("description").notNull(),
      uom: (0, import_pg_core.text)("uom").notNull().default("Unit"),
      qtyOrdered: (0, import_pg_core.numeric)("qty_ordered", { precision: 12, scale: 2 }).notNull().default("0"),
      qtyInstructed: (0, import_pg_core.numeric)("qty_instructed", { precision: 12, scale: 2 }).notNull().default("0"),
      qtyDelivered: (0, import_pg_core.numeric)("qty_delivered", { precision: 12, scale: 2 }).notNull().default("0"),
      qtyInvoiced: (0, import_pg_core.numeric)("qty_invoiced", { precision: 12, scale: 2 }).notNull().default("0"),
      maklonFeePerUnit: (0, import_pg_core.integer)("maklon_fee_per_unit").notNull().default(0),
      unitPrice: (0, import_pg_core.integer)("unit_price").notNull().default(0),
      taxRate: (0, import_pg_core.integer)("tax_rate").notNull().default(0),
      subtotal: (0, import_pg_core.integer)("subtotal").notNull().default(0),
      scheduleTargetDate: (0, import_pg_core.text)("schedule_target_date"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    salesOrderLogs = (0, import_pg_core.pgTable)("sales_order_logs", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }),
      salesOrderId: (0, import_pg_core.integer)("sales_order_id").references(() => salesOrders.id, { onDelete: "cascade" }).notNull(),
      authorUserId: (0, import_pg_core.integer)("author_user_id").references(() => users.id, { onDelete: "set null" }),
      authorName: (0, import_pg_core.text)("author_name").notNull(),
      kind: (0, import_pg_core.text)("kind").notNull().default("note"),
      // 'note' | 'message' | 'system'
      body: (0, import_pg_core.text)("body").notNull(),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    deliveryInstructions = (0, import_pg_core.pgTable)("delivery_instructions", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      // SHI
      diNumber: (0, import_pg_core.text)("di_number").notNull(),
      salesOrderId: (0, import_pg_core.integer)("sales_order_id").references(() => salesOrders.id, { onDelete: "cascade" }).notNull(),
      tradingSalesOrderId: (0, import_pg_core.integer)("trading_sales_order_id").references(() => salesOrders.id, {
        onDelete: "set null"
      }),
      tradingCompanyId: (0, import_pg_core.integer)("trading_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      customerId: (0, import_pg_core.integer)("customer_id").references(() => partners.id, { onDelete: "set null" }),
      shippingAddress: (0, import_pg_core.text)("shipping_address").notNull(),
      recipientName: (0, import_pg_core.text)("recipient_name"),
      recipientPhone: (0, import_pg_core.text)("recipient_phone"),
      requestedShipDate: (0, import_pg_core.text)("requested_ship_date").notNull(),
      status: (0, import_pg_core.text)("status").notNull().default("draft"),
      // 'draft' | 'sent_to_warehouse' | 'in_progress' | 'completed' | 'cancelled'
      instructionNotes: (0, import_pg_core.text)("instruction_notes"),
      createdByUserId: (0, import_pg_core.integer)("created_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      sentAt: (0, import_pg_core.timestamp)("sent_at"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    deliveryInstructionLines = (0, import_pg_core.pgTable)("delivery_instruction_lines", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      deliveryInstructionId: (0, import_pg_core.integer)("delivery_instruction_id").references(() => deliveryInstructions.id, { onDelete: "cascade" }).notNull(),
      soLineId: (0, import_pg_core.integer)("so_line_id").references(() => salesOrderLines.id, { onDelete: "cascade" }).notNull(),
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      preferredLotId: (0, import_pg_core.integer)("preferred_lot_id").references(() => stockLots.id, {
        onDelete: "set null"
      }),
      preferredBatchNumber: (0, import_pg_core.text)("preferred_batch_number"),
      qtyInstructed: (0, import_pg_core.numeric)("qty_instructed", { precision: 12, scale: 2 }).notNull(),
      qtyFulfilled: (0, import_pg_core.numeric)("qty_fulfilled", { precision: 12, scale: 2 }).notNull().default("0")
    });
    internalWarehouseDos = (0, import_pg_core.pgTable)("internal_warehouse_dos", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      // SHI
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      // TRD
      doNumber: (0, import_pg_core.text)("do_number").notNull(),
      salesOrderId: (0, import_pg_core.integer)("sales_order_id").references(() => salesOrders.id, { onDelete: "cascade" }).notNull(),
      tradingSalesOrderId: (0, import_pg_core.integer)("trading_sales_order_id").references(() => salesOrders.id, {
        onDelete: "set null"
      }),
      deliveryInstructionId: (0, import_pg_core.integer)("delivery_instruction_id").references(
        () => deliveryInstructions.id,
        { onDelete: "set null" }
      ),
      intercompanyTxId: (0, import_pg_core.integer)("intercompany_tx_id").references(
        () => intercompanyTransactions.id,
        { onDelete: "set null" }
      ),
      customerId: (0, import_pg_core.integer)("customer_id").references(() => partners.id, { onDelete: "set null" }),
      shippingAddress: (0, import_pg_core.text)("shipping_address"),
      status: (0, import_pg_core.text)("status").notNull().default("draft"),
      // 'draft' | 'picking' | 'ready' | 'done' | 'cancelled'
      stockDeducted: (0, import_pg_core.boolean)("stock_deducted").notNull().default(false),
      scheduledDate: (0, import_pg_core.text)("scheduled_date").notNull(),
      validatedByUserId: (0, import_pg_core.integer)("validated_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      validatedAt: (0, import_pg_core.timestamp)("validated_at"),
      notes: (0, import_pg_core.text)("notes"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    internalWarehouseDoLines = (0, import_pg_core.pgTable)("internal_warehouse_do_lines", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      internalDoId: (0, import_pg_core.integer)("internal_do_id").references(() => internalWarehouseDos.id, { onDelete: "cascade" }).notNull(),
      soLineId: (0, import_pg_core.integer)("so_line_id").references(() => salesOrderLines.id, {
        onDelete: "set null"
      }),
      diLineId: (0, import_pg_core.integer)("di_line_id").references(() => deliveryInstructionLines.id, {
        onDelete: "set null"
      }),
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      lotId: (0, import_pg_core.integer)("lot_id").references(() => stockLots.id, { onDelete: "set null" }),
      batchNumber: (0, import_pg_core.text)("batch_number"),
      expiryDate: (0, import_pg_core.text)("expiry_date"),
      warehouseLocation: (0, import_pg_core.text)("warehouse_location"),
      qtyPlanned: (0, import_pg_core.numeric)("qty_planned", { precision: 12, scale: 2 }).notNull().default("0"),
      qtyIssuedActual: (0, import_pg_core.numeric)("qty_issued_actual", { precision: 12, scale: 2 }).notNull().default("0")
    });
    customerDeliveryOrders = (0, import_pg_core.pgTable)("customer_delivery_orders", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      // TRD
      suratJalanNumber: (0, import_pg_core.text)("surat_jalan_number").notNull(),
      tradingSalesOrderId: (0, import_pg_core.integer)("trading_sales_order_id").references(() => salesOrders.id, {
        onDelete: "set null"
      }),
      internalWarehouseDoId: (0, import_pg_core.integer)("internal_warehouse_do_id").references(() => internalWarehouseDos.id, { onDelete: "restrict" }).notNull(),
      customerId: (0, import_pg_core.integer)("customer_id").references(() => partners.id, { onDelete: "set null" }),
      shippingAddress: (0, import_pg_core.text)("shipping_address").notNull(),
      carrierName: (0, import_pg_core.text)("carrier_name"),
      driverName: (0, import_pg_core.text)("driver_name"),
      vehiclePlate: (0, import_pg_core.text)("vehicle_plate"),
      trackingNumber: (0, import_pg_core.text)("tracking_number"),
      trackingStatus: (0, import_pg_core.text)("tracking_status").notNull().default("preparing"),
      // 'preparing' | 'dispatched' | 'in_transit' | 'delivered_to_customer'
      stockImpact: (0, import_pg_core.text)("stock_impact").notNull().default("none"),
      // ALWAYS 'none'
      issuedByUserId: (0, import_pg_core.integer)("issued_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      issuedAt: (0, import_pg_core.timestamp)("issued_at").defaultNow(),
      deliveredToCustomerAt: (0, import_pg_core.timestamp)("delivered_to_customer_at"),
      notes: (0, import_pg_core.text)("notes")
    });
    customerDeliveryOrderLines = (0, import_pg_core.pgTable)("customer_delivery_order_lines", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      customerDoId: (0, import_pg_core.integer)("customer_do_id").references(() => customerDeliveryOrders.id, { onDelete: "cascade" }).notNull(),
      internalDoLineId: (0, import_pg_core.integer)("internal_do_line_id").references(() => internalWarehouseDoLines.id, {
        onDelete: "set null"
      }),
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      batchNumber: (0, import_pg_core.text)("batch_number"),
      qtyDelivered: (0, import_pg_core.numeric)("qty_delivered", { precision: 12, scale: 2 }).notNull()
    });
    manufacturingOrders = (0, import_pg_core.pgTable)("manufacturing_orders", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }),
      // SHI
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      // TRD
      moNumber: (0, import_pg_core.text)("mo_number").notNull(),
      salesOrderId: (0, import_pg_core.integer)("sales_order_id").references(() => salesOrders.id, {
        onDelete: "set null"
      }),
      salesOrderLineId: (0, import_pg_core.integer)("sales_order_line_id").references(() => salesOrderLines.id, {
        onDelete: "set null"
      }),
      splitSequence: (0, import_pg_core.integer)("split_sequence").notNull().default(1),
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      bomId: (0, import_pg_core.integer)("bom_id").references(() => boms.id, { onDelete: "cascade" }).notNull(),
      bomVersionSnapshot: (0, import_pg_core.text)("bom_version_snapshot"),
      bomBatchSizeSnapshot: (0, import_pg_core.numeric)("bom_batch_size_snapshot", { precision: 12, scale: 2 }),
      clientId: (0, import_pg_core.integer)("client_id").references(() => partners.id, { onDelete: "cascade" }).notNull(),
      qtyToProduce: (0, import_pg_core.numeric)("qty_to_produce", { precision: 12, scale: 2 }).notNull(),
      qtyProduced: (0, import_pg_core.numeric)("qty_produced", { precision: 12, scale: 2 }).notNull().default("0"),
      rejectQty: (0, import_pg_core.numeric)("reject_qty", { precision: 12, scale: 2 }).notNull().default("0"),
      wasteQty: (0, import_pg_core.numeric)("waste_qty", { precision: 12, scale: 2 }).notNull().default("0"),
      yieldPercent: (0, import_pg_core.numeric)("yield_percent", { precision: 6, scale: 2 }),
      batchLotNumber: (0, import_pg_core.text)("batch_lot_number").notNull(),
      stage: (0, import_pg_core.text)("stage").notNull().default("material_check"),
      materialStatus: (0, import_pg_core.text)("material_status").notNull().default("checking"),
      qcNotes: (0, import_pg_core.text)("qc_notes"),
      planningNotes: (0, import_pg_core.text)("planning_notes"),
      scheduledDate: (0, import_pg_core.text)("scheduled_date").notNull(),
      validatedByUserId: (0, import_pg_core.integer)("validated_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      validatedAt: (0, import_pg_core.timestamp)("validated_at"),
      completedAt: (0, import_pg_core.timestamp)("completed_at"),
      autoCreatedFromSo: (0, import_pg_core.boolean)("auto_created_from_so").notNull().default(false),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    moMaterialMoves = (0, import_pg_core.pgTable)("mo_material_moves", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }),
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      moId: (0, import_pg_core.integer)("mo_id").references(() => manufacturingOrders.id, { onDelete: "cascade" }).notNull(),
      componentId: (0, import_pg_core.integer)("component_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      supplySource: (0, import_pg_core.text)("supply_source").notNull(),
      qtyRequired: (0, import_pg_core.numeric)("qty_required", { precision: 12, scale: 3 }).notNull(),
      qtyAvailable: (0, import_pg_core.numeric)("qty_available", { precision: 12, scale: 3 }).notNull().default("0"),
      qtyReserved: (0, import_pg_core.numeric)("qty_reserved", { precision: 12, scale: 3 }).notNull().default("0"),
      qtyPicked: (0, import_pg_core.numeric)("qty_picked", { precision: 12, scale: 3 }).notNull().default("0"),
      qtyConsumed: (0, import_pg_core.numeric)("qty_consumed", { precision: 12, scale: 3 }).notNull().default("0"),
      qtyReturned: (0, import_pg_core.numeric)("qty_returned", { precision: 12, scale: 3 }).notNull().default("0"),
      lotId: (0, import_pg_core.integer)("lot_id").references(() => stockLots.id, { onDelete: "set null" }),
      status: (0, import_pg_core.text)("status").notNull().default("pending")
    });
    componentPickingRequests = (0, import_pg_core.pgTable)("component_picking_requests", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      // SHI
      pickNumber: (0, import_pg_core.text)("pick_number").notNull(),
      salesOrderId: (0, import_pg_core.integer)("sales_order_id").references(() => salesOrders.id, {
        onDelete: "set null"
      }),
      moId: (0, import_pg_core.integer)("mo_id").references(() => manufacturingOrders.id, { onDelete: "cascade" }).notNull(),
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      status: (0, import_pg_core.text)("status").notNull().default("waiting_warehouse"),
      // 'waiting_warehouse' | 'partially_picked' | 'picked_by_warehouse' | 'received_by_production' | 'done' | 'cancelled'
      pickedByUserId: (0, import_pg_core.integer)("picked_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      pickedAt: (0, import_pg_core.timestamp)("picked_at"),
      productionReceivedByUserId: (0, import_pg_core.integer)("production_received_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      productionReceivedAt: (0, import_pg_core.timestamp)("production_received_at"),
      validatedByUserId: (0, import_pg_core.integer)("validated_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      validatedAt: (0, import_pg_core.timestamp)("validated_at"),
      notes: (0, import_pg_core.text)("notes"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    componentPickingLines = (0, import_pg_core.pgTable)("component_picking_lines", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      pickingRequestId: (0, import_pg_core.integer)("picking_request_id").references(() => componentPickingRequests.id, { onDelete: "cascade" }).notNull(),
      componentId: (0, import_pg_core.integer)("component_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      lotId: (0, import_pg_core.integer)("lot_id").references(() => stockLots.id, { onDelete: "set null" }),
      lotNumber: (0, import_pg_core.text)("lot_number"),
      expiryDate: (0, import_pg_core.text)("expiry_date"),
      fromLocation: (0, import_pg_core.text)("from_location").notNull().default("WH-SHI/RM"),
      toLocation: (0, import_pg_core.text)("to_location").notNull().default("WH-SHI/Production"),
      qtyRequested: (0, import_pg_core.numeric)("qty_requested", { precision: 12, scale: 3 }).notNull(),
      qtyPickedActual: (0, import_pg_core.numeric)("qty_picked_actual", { precision: 12, scale: 3 }).notNull().default("0"),
      qtyReceivedProduction: (0, import_pg_core.numeric)("qty_received_production", { precision: 12, scale: 3 }).notNull().default("0")
    });
    productionOutputs = (0, import_pg_core.pgTable)("production_outputs", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      // SHI
      moId: (0, import_pg_core.integer)("mo_id").references(() => manufacturingOrders.id, { onDelete: "cascade" }).notNull(),
      operatorUserId: (0, import_pg_core.integer)("operator_user_id").references(() => users.id, { onDelete: "set null" }),
      leaderUserId: (0, import_pg_core.integer)("leader_user_id").references(() => users.id, { onDelete: "set null" }),
      actualQtyProduced: (0, import_pg_core.numeric)("actual_qty_produced", { precision: 12, scale: 2 }).notNull(),
      rejectQty: (0, import_pg_core.numeric)("reject_qty", { precision: 12, scale: 2 }).notNull().default("0"),
      wasteQty: (0, import_pg_core.numeric)("waste_qty", { precision: 12, scale: 2 }).notNull().default("0"),
      yieldPercent: (0, import_pg_core.numeric)("yield_percent", { precision: 6, scale: 2 }),
      batchLotNumber: (0, import_pg_core.text)("batch_lot_number").notNull(),
      expiryDate: (0, import_pg_core.text)("expiry_date"),
      status: (0, import_pg_core.text)("status").notNull().default("reported"),
      // 'reported' | 'validated'
      notes: (0, import_pg_core.text)("notes"),
      reportedAt: (0, import_pg_core.timestamp)("reported_at").defaultNow(),
      validatedAt: (0, import_pg_core.timestamp)("validated_at")
    });
    fgReceiptTransfers = (0, import_pg_core.pgTable)("fg_receipt_transfers", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      // SHI
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      // TRD (Decision 1A)
      transferNumber: (0, import_pg_core.text)("transfer_number").notNull(),
      moId: (0, import_pg_core.integer)("mo_id").references(() => manufacturingOrders.id, { onDelete: "cascade" }).notNull(),
      productionOutputId: (0, import_pg_core.integer)("production_output_id").references(() => productionOutputs.id, {
        onDelete: "set null"
      }),
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      lotNumber: (0, import_pg_core.text)("lot_number").notNull(),
      expiryDate: (0, import_pg_core.text)("expiry_date"),
      fromLocation: (0, import_pg_core.text)("from_location").notNull().default("WH-SHI/Production"),
      toLocation: (0, import_pg_core.text)("to_location").notNull().default("WH-SHI/FG"),
      qtyExpected: (0, import_pg_core.numeric)("qty_expected", { precision: 12, scale: 2 }).notNull(),
      actualQtyReceived: (0, import_pg_core.numeric)("actual_qty_received", { precision: 12, scale: 2 }).notNull().default("0"),
      rejectQty: (0, import_pg_core.numeric)("reject_qty", { precision: 12, scale: 2 }).notNull().default("0"),
      status: (0, import_pg_core.text)("status").notNull().default("pending_warehouse"),
      // 'pending_warehouse' | 'received'
      createdByUserId: (0, import_pg_core.integer)("created_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      receivedByUserId: (0, import_pg_core.integer)("received_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      receivedAt: (0, import_pg_core.timestamp)("received_at"),
      notes: (0, import_pg_core.text)("notes"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    materialReturns = (0, import_pg_core.pgTable)("material_returns", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      // SHI
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      // TRD
      returnNumber: (0, import_pg_core.text)("return_number").notNull(),
      moId: (0, import_pg_core.integer)("mo_id").references(() => manufacturingOrders.id, { onDelete: "cascade" }).notNull(),
      pickingRequestId: (0, import_pg_core.integer)("picking_request_id").references(() => componentPickingRequests.id, {
        onDelete: "set null"
      }),
      fromLocation: (0, import_pg_core.text)("from_location").notNull().default("WH-SHI/Production"),
      toLocation: (0, import_pg_core.text)("to_location").notNull().default("WH-SHI/RM"),
      status: (0, import_pg_core.text)("status").notNull().default("requested"),
      // 'requested' | 'received_by_warehouse' | 'cancelled'
      requestedByUserId: (0, import_pg_core.integer)("requested_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      receivedByUserId: (0, import_pg_core.integer)("received_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      requestedAt: (0, import_pg_core.timestamp)("requested_at").defaultNow(),
      receivedAt: (0, import_pg_core.timestamp)("received_at"),
      notes: (0, import_pg_core.text)("notes"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    materialReturnLines = (0, import_pg_core.pgTable)("material_return_lines", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      materialReturnId: (0, import_pg_core.integer)("material_return_id").references(() => materialReturns.id, { onDelete: "cascade" }).notNull(),
      componentId: (0, import_pg_core.integer)("component_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      lotId: (0, import_pg_core.integer)("lot_id").references(() => stockLots.id, { onDelete: "set null" }),
      lotNumber: (0, import_pg_core.text)("lot_number"),
      qtyReturned: (0, import_pg_core.numeric)("qty_returned", { precision: 12, scale: 3 }).notNull(),
      conditionStatus: (0, import_pg_core.text)("condition_status").notNull().default("good"),
      // 'good' | 'damaged'
      notes: (0, import_pg_core.text)("notes")
    });
    purchaseRequests = (0, import_pg_core.pgTable)("purchase_requests", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      // SHI
      prNumber: (0, import_pg_core.text)("pr_number").notNull(),
      componentId: (0, import_pg_core.integer)("component_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      componentName: (0, import_pg_core.text)("component_name").notNull(),
      uom: (0, import_pg_core.text)("uom").notNull(),
      requiredQty: (0, import_pg_core.numeric)("required_qty", { precision: 12, scale: 3 }).notNull(),
      availableQty: (0, import_pg_core.numeric)("available_qty", { precision: 12, scale: 3 }).notNull().default("0"),
      reservedQty: (0, import_pg_core.numeric)("reserved_qty", { precision: 12, scale: 3 }).notNull().default("0"),
      shortageQty: (0, import_pg_core.numeric)("shortage_qty", { precision: 12, scale: 3 }).notNull(),
      tradingOwnerId: (0, import_pg_core.integer)("trading_owner_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      buyerCompanyId: (0, import_pg_core.integer)("buyer_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      physicalCompanyId: (0, import_pg_core.integer)("physical_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      salesOrderId: (0, import_pg_core.integer)("sales_order_id").references(() => salesOrders.id, {
        onDelete: "set null"
      }),
      sourceMoId: (0, import_pg_core.integer)("source_mo_id").references(() => manufacturingOrders.id, {
        onDelete: "set null"
      }),
      requiredDate: (0, import_pg_core.text)("required_date").notNull(),
      approvalStatus: (0, import_pg_core.text)("approval_status").notNull().default("pending_approval"),
      // 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'consolidated' | 'converted_to_po' | 'cancelled'
      consolidatedBatchId: (0, import_pg_core.text)("consolidated_batch_id"),
      convertedPoId: (0, import_pg_core.integer)("converted_po_id"),
      approvedByUserId: (0, import_pg_core.integer)("approved_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      approvedAt: (0, import_pg_core.timestamp)("approved_at"),
      notes: (0, import_pg_core.text)("notes"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    purchaseOrders = (0, import_pg_core.pgTable)("purchase_orders", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }),
      // Legal buyer company (TRD for vendor procurement)
      createdByUserId: (0, import_pg_core.integer)("created_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      createdByCompanyId: (0, import_pg_core.integer)("created_by_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      // SHI Purchasing
      buyerCompanyId: (0, import_pg_core.integer)("buyer_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      // TRD
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      // TRD
      physicalCompanyId: (0, import_pg_core.integer)("physical_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      // SHI Warehouse
      poScope: (0, import_pg_core.text)("po_scope").notNull().default("trading_procurement"),
      // 'trading_procurement' | 'intercompany_maklon' | 'shi_operational'
      intercompanyTargetCompanyId: (0, import_pg_core.integer)("intercompany_target_company_id").references(
        () => companies.id,
        { onDelete: "set null" }
      ),
      sourcePrIdsJson: (0, import_pg_core.text)("source_pr_ids_json"),
      sourceSalesOrderId: (0, import_pg_core.integer)("source_sales_order_id").references(() => salesOrders.id, {
        onDelete: "set null"
      }),
      deliveryWarehouseId: (0, import_pg_core.integer)("delivery_warehouse_id").references(() => warehouses.id, {
        onDelete: "set null"
      }),
      deliveryLocationCode: (0, import_pg_core.text)("delivery_location_code").default("WH-SHI/RM"),
      shippingAddress: (0, import_pg_core.text)("shipping_address"),
      vendorRef: (0, import_pg_core.text)("vendor_ref"),
      notes: (0, import_pg_core.text)("notes"),
      poNumber: (0, import_pg_core.text)("po_number").notNull(),
      supplierId: (0, import_pg_core.integer)("supplier_id").references(() => partners.id, { onDelete: "cascade" }).notNull(),
      sourceMoId: (0, import_pg_core.integer)("source_mo_id").references(() => manufacturingOrders.id, {
        onDelete: "set null"
      }),
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }),
      qty: (0, import_pg_core.numeric)("qty", { precision: 12, scale: 2 }).notNull(),
      unitCost: (0, import_pg_core.integer)("unit_cost").notNull(),
      totalCost: (0, import_pg_core.integer)("total_cost").notNull(),
      state: (0, import_pg_core.text)("state").notNull().default("rfq"),
      expectedDate: (0, import_pg_core.text)("expected_date").notNull(),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    purchaseOrderLines = (0, import_pg_core.pgTable)("purchase_order_lines", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      purchaseOrderId: (0, import_pg_core.integer)("purchase_order_id").references(() => purchaseOrders.id, { onDelete: "cascade" }).notNull(),
      lineOrder: (0, import_pg_core.integer)("line_order").notNull().default(1),
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "set null" }),
      sourceSoLineId: (0, import_pg_core.integer)("source_so_line_id"),
      description: (0, import_pg_core.text)("description").notNull(),
      uom: (0, import_pg_core.text)("uom").notNull().default("Unit"),
      qtyOrdered: (0, import_pg_core.numeric)("qty_ordered", { precision: 12, scale: 2 }).notNull().default("0"),
      unitCost: (0, import_pg_core.integer)("unit_cost").notNull().default(0),
      taxRate: (0, import_pg_core.integer)("tax_rate").notNull().default(0),
      subtotal: (0, import_pg_core.integer)("subtotal").notNull().default(0),
      notes: (0, import_pg_core.text)("notes"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    clientMaterialReceipts = (0, import_pg_core.pgTable)("client_material_receipts", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }),
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      receiptNumber: (0, import_pg_core.text)("receipt_number").notNull(),
      clientId: (0, import_pg_core.integer)("client_id").references(() => partners.id, { onDelete: "cascade" }).notNull(),
      sourceMoId: (0, import_pg_core.integer)("source_mo_id").references(() => manufacturingOrders.id, {
        onDelete: "set null"
      }),
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      qtyExpected: (0, import_pg_core.numeric)("qty_expected", { precision: 12, scale: 2 }).notNull(),
      qtyReceived: (0, import_pg_core.numeric)("qty_received", { precision: 12, scale: 2 }).notNull().default("0"),
      lotNumber: (0, import_pg_core.text)("lot_number"),
      expiryDate: (0, import_pg_core.text)("expiry_date"),
      state: (0, import_pg_core.text)("state").notNull().default("waiting_client"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    goodsReceipts = (0, import_pg_core.pgTable)("goods_receipts", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      // SHI
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      // TRD
      poId: (0, import_pg_core.integer)("po_id").references(() => purchaseOrders.id, { onDelete: "cascade" }).notNull(),
      supplierId: (0, import_pg_core.integer)("supplier_id").references(() => partners.id, { onDelete: "cascade" }).notNull(),
      grNumber: (0, import_pg_core.text)("gr_number").notNull(),
      vendorDeliveryNote: (0, import_pg_core.text)("vendor_delivery_note"),
      receivedDate: (0, import_pg_core.text)("received_date").notNull(),
      warehouseId: (0, import_pg_core.integer)("warehouse_id").references(() => warehouses.id, { onDelete: "set null" }),
      locationCode: (0, import_pg_core.text)("location_code").notNull().default("WH-SHI/Quarantine"),
      status: (0, import_pg_core.text)("status").notNull().default("quarantined"),
      // 'draft' | 'quarantined' | 'qc_pending' | 'qc_in_progress' | 'completed' | 'rejected'
      receivedByUserId: (0, import_pg_core.integer)("received_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      notes: (0, import_pg_core.text)("notes"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    goodsReceiptLines = (0, import_pg_core.pgTable)("goods_receipt_lines", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      goodsReceiptId: (0, import_pg_core.integer)("goods_receipt_id").references(() => goodsReceipts.id, { onDelete: "cascade" }).notNull(),
      poLineId: (0, import_pg_core.integer)("po_line_id").references(() => purchaseOrderLines.id, {
        onDelete: "set null"
      }),
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      lotId: (0, import_pg_core.integer)("lot_id").references(() => stockLots.id, { onDelete: "set null" }),
      lotNumber: (0, import_pg_core.text)("lot_number").notNull(),
      expiryDate: (0, import_pg_core.text)("expiry_date"),
      qtyOrderedRef: (0, import_pg_core.numeric)("qty_ordered_ref", { precision: 12, scale: 3 }).notNull().default("0"),
      qtyReceived: (0, import_pg_core.numeric)("qty_received", { precision: 12, scale: 3 }).notNull(),
      uom: (0, import_pg_core.text)("uom").notNull().default("Unit"),
      notes: (0, import_pg_core.text)("notes")
    });
    qcInspections = (0, import_pg_core.pgTable)("qc_inspections", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      // SHI
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      // TRD
      inspectionNumber: (0, import_pg_core.text)("inspection_number").notNull(),
      qcStage: (0, import_pg_core.text)("qc_stage").notNull(),
      // 'incoming' | 'ipc'
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      lotId: (0, import_pg_core.integer)("lot_id").references(() => stockLots.id, { onDelete: "set null" }),
      poId: (0, import_pg_core.integer)("po_id").references(() => purchaseOrders.id, { onDelete: "set null" }),
      cmrId: (0, import_pg_core.integer)("cmr_id").references(() => clientMaterialReceipts.id, { onDelete: "set null" }),
      grId: (0, import_pg_core.integer)("gr_id").references(() => goodsReceipts.id, { onDelete: "set null" }),
      grLineId: (0, import_pg_core.integer)("gr_line_id").references(() => goodsReceiptLines.id, {
        onDelete: "set null"
      }),
      decision: (0, import_pg_core.text)("decision").notNull().default("pending"),
      // 'pending' | 'passed_full' | 'passed_partial' | 'rejected_full' | 'conditional_sort'
      workflowStatus: (0, import_pg_core.text)("workflow_status").notNull().default("pending"),
      // 'pending' | 'sorting_requested' | 'sorted_by_warehouse' | 'finalized' | 'stock_validated'
      decisionLocked: (0, import_pg_core.boolean)("decision_locked").notNull().default(false),
      qtyInspected: (0, import_pg_core.numeric)("qty_inspected", { precision: 12, scale: 2 }).notNull().default("0"),
      qtyPassed: (0, import_pg_core.numeric)("qty_passed", { precision: 12, scale: 2 }).notNull().default("0"),
      qtyRejected: (0, import_pg_core.numeric)("qty_rejected", { precision: 12, scale: 2 }).notNull().default("0"),
      inspectorUserId: (0, import_pg_core.integer)("inspector_user_id").references(() => users.id, { onDelete: "set null" }),
      notes: (0, import_pg_core.text)("notes"),
      conditionalNotes: (0, import_pg_core.text)("conditional_notes"),
      inspectedAt: (0, import_pg_core.timestamp)("inspected_at"),
      stockValidatedByUserId: (0, import_pg_core.integer)("stock_validated_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      stockValidatedAt: (0, import_pg_core.timestamp)("stock_validated_at"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    qcSortingRecords = (0, import_pg_core.pgTable)("qc_sorting_records", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      // SHI
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      // TRD
      sortNumber: (0, import_pg_core.text)("sort_number").notNull(),
      qcInspectionId: (0, import_pg_core.integer)("qc_inspection_id").references(() => qcInspections.id, { onDelete: "cascade" }).notNull(),
      grId: (0, import_pg_core.integer)("gr_id").references(() => goodsReceipts.id, { onDelete: "set null" }),
      grLineId: (0, import_pg_core.integer)("gr_line_id").references(() => goodsReceiptLines.id, {
        onDelete: "set null"
      }),
      lotId: (0, import_pg_core.integer)("lot_id").references(() => stockLots.id, { onDelete: "set null" }),
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      qtyToSort: (0, import_pg_core.numeric)("qty_to_sort", { precision: 12, scale: 3 }).notNull(),
      qtyOk: (0, import_pg_core.numeric)("qty_ok", { precision: 12, scale: 3 }).notNull().default("0"),
      qtyNg: (0, import_pg_core.numeric)("qty_ng", { precision: 12, scale: 3 }).notNull().default("0"),
      status: (0, import_pg_core.text)("status").notNull().default("requested"),
      // 'requested' | 'sorted_by_warehouse' | 'qc_confirmed'
      sortedByUserId: (0, import_pg_core.integer)("sorted_by_user_id").references(() => users.id, { onDelete: "set null" }),
      sortedAt: (0, import_pg_core.timestamp)("sorted_at"),
      confirmedByQcUserId: (0, import_pg_core.integer)("confirmed_by_qc_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      confirmedAt: (0, import_pg_core.timestamp)("confirmed_at"),
      notes: (0, import_pg_core.text)("notes"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    rejectRecords = (0, import_pg_core.pgTable)("reject_records", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      // SHI
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      // TRD
      rejectNumber: (0, import_pg_core.text)("reject_number").notNull(),
      rejectSource: (0, import_pg_core.text)("reject_source").notNull().default("incoming"),
      // 'incoming' | 'production' | 'internal'
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      lotId: (0, import_pg_core.integer)("lot_id").references(() => stockLots.id, { onDelete: "set null" }),
      grId: (0, import_pg_core.integer)("gr_id").references(() => goodsReceipts.id, { onDelete: "set null" }),
      grLineId: (0, import_pg_core.integer)("gr_line_id").references(() => goodsReceiptLines.id, {
        onDelete: "set null"
      }),
      qcInspectionId: (0, import_pg_core.integer)("qc_inspection_id").references(() => qcInspections.id, {
        onDelete: "set null"
      }),
      moId: (0, import_pg_core.integer)("mo_id").references(() => manufacturingOrders.id, { onDelete: "set null" }),
      supplierId: (0, import_pg_core.integer)("supplier_id").references(() => partners.id, { onDelete: "set null" }),
      locationCode: (0, import_pg_core.text)("location_code").notNull().default("WH-SHI/Reject"),
      qtyRejected: (0, import_pg_core.numeric)("qty_rejected", { precision: 12, scale: 3 }).notNull(),
      qtyReturned: (0, import_pg_core.numeric)("qty_returned", { precision: 12, scale: 3 }).notNull().default("0"),
      qtyRemaining: (0, import_pg_core.numeric)("qty_remaining", { precision: 12, scale: 3 }).notNull(),
      reason: (0, import_pg_core.text)("reason"),
      status: (0, import_pg_core.text)("status").notNull().default("open_for_return"),
      // 'quarantined_reject' | 'open_for_return' | 'partially_returned' | 'returned_to_vendor' | 'scrapped'
      validatedByUserId: (0, import_pg_core.integer)("validated_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    vendorReturns = (0, import_pg_core.pgTable)("vendor_returns", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      // SHI physical warehouse
      buyerCompanyId: (0, import_pg_core.integer)("buyer_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      // TRD legal buyer
      ownerCompanyId: (0, import_pg_core.integer)("owner_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      // TRD owner
      returnNumber: (0, import_pg_core.text)("return_number").notNull(),
      poId: (0, import_pg_core.integer)("po_id").references(() => purchaseOrders.id, { onDelete: "cascade" }).notNull(),
      grId: (0, import_pg_core.integer)("gr_id").references(() => goodsReceipts.id, { onDelete: "set null" }),
      supplierId: (0, import_pg_core.integer)("supplier_id").references(() => partners.id, { onDelete: "cascade" }).notNull(),
      status: (0, import_pg_core.text)("status").notNull().default("waiting_purchasing"),
      // 'waiting_purchasing' | 'contacted' | 'waiting_pickup' | 'partially_returned' | 'completed' | 'cancelled'
      vendorContactNotes: (0, import_pg_core.text)("vendor_contact_notes"),
      pickupScheduledDate: (0, import_pg_core.text)("pickup_scheduled_date"),
      handledByPurchasingUserId: (0, import_pg_core.integer)("handled_by_purchasing_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow(),
      updatedAt: (0, import_pg_core.timestamp)("updated_at").defaultNow()
    });
    vendorReturnLines = (0, import_pg_core.pgTable)("vendor_return_lines", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      vendorReturnId: (0, import_pg_core.integer)("vendor_return_id").references(() => vendorReturns.id, { onDelete: "cascade" }).notNull(),
      rejectRecordId: (0, import_pg_core.integer)("reject_record_id").references(() => rejectRecords.id, { onDelete: "cascade" }).notNull(),
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
      lotId: (0, import_pg_core.integer)("lot_id").references(() => stockLots.id, { onDelete: "set null" }),
      qtyRejectedRef: (0, import_pg_core.numeric)("qty_rejected_ref", { precision: 12, scale: 3 }).notNull(),
      qtyPlannedReturn: (0, import_pg_core.numeric)("qty_planned_return", { precision: 12, scale: 3 }).notNull(),
      qtyPickedUp: (0, import_pg_core.numeric)("qty_picked_up", { precision: 12, scale: 3 }).notNull().default("0"),
      lastPickupAt: (0, import_pg_core.timestamp)("last_pickup_at"),
      lastPickupByUserId: (0, import_pg_core.integer)("last_pickup_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      notes: (0, import_pg_core.text)("notes")
    });
    chartOfAccounts = (0, import_pg_core.pgTable)("chart_of_accounts", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }),
      code: (0, import_pg_core.text)("code").notNull(),
      name: (0, import_pg_core.text)("name").notNull(),
      accountType: (0, import_pg_core.text)("account_type").notNull(),
      allowReconcile: (0, import_pg_core.boolean)("allow_reconcile").notNull().default(false),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    journals = (0, import_pg_core.pgTable)("journals", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      code: (0, import_pg_core.text)("code").notNull(),
      name: (0, import_pg_core.text)("name").notNull(),
      journalType: (0, import_pg_core.text)("journal_type").notNull(),
      // 'sales' | 'purchase' | 'bank' | 'cash' | 'general' | 'inventory'
      defaultAccountId: (0, import_pg_core.integer)("default_account_id").references(() => chartOfAccounts.id, {
        onDelete: "set null"
      }),
      isActive: (0, import_pg_core.boolean)("is_active").notNull().default(true),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    taxConfigurations = (0, import_pg_core.pgTable)("tax_configurations", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      code: (0, import_pg_core.text)("code").notNull(),
      name: (0, import_pg_core.text)("name").notNull(),
      taxScope: (0, import_pg_core.text)("tax_scope").notNull(),
      // 'sales' | 'purchase'
      rate: (0, import_pg_core.numeric)("rate", { precision: 5, scale: 2 }).notNull().default("11.00"),
      taxAccountId: (0, import_pg_core.integer)("tax_account_id").references(() => chartOfAccounts.id, {
        onDelete: "set null"
      }),
      isActive: (0, import_pg_core.boolean)("is_active").notNull().default(true)
    });
    fiscalPeriods = (0, import_pg_core.pgTable)("fiscal_periods", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      name: (0, import_pg_core.text)("name").notNull(),
      year: (0, import_pg_core.integer)("year").notNull(),
      month: (0, import_pg_core.integer)("month").notNull(),
      startDate: (0, import_pg_core.text)("start_date").notNull(),
      endDate: (0, import_pg_core.text)("end_date").notNull(),
      status: (0, import_pg_core.text)("status").notNull().default("open")
      // 'open' | 'locked' | 'closed'
    });
    bankAccounts = (0, import_pg_core.pgTable)("bank_accounts", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      accountName: (0, import_pg_core.text)("account_name").notNull(),
      bankName: (0, import_pg_core.text)("bank_name").notNull(),
      accountNumber: (0, import_pg_core.text)("account_number").notNull(),
      coaAccountId: (0, import_pg_core.integer)("coa_account_id").references(() => chartOfAccounts.id, {
        onDelete: "set null"
      }),
      journalId: (0, import_pg_core.integer)("journal_id").references(() => journals.id, { onDelete: "set null" }),
      isActive: (0, import_pg_core.boolean)("is_active").notNull().default(true)
    });
    companyAccountingConfigs = (0, import_pg_core.pgTable)("company_accounting_configs", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull().unique(),
      arAccountId: (0, import_pg_core.integer)("ar_account_id").references(() => chartOfAccounts.id, {
        onDelete: "set null"
      }),
      arIntercompanyAccountId: (0, import_pg_core.integer)("ar_intercompany_account_id").references(
        () => chartOfAccounts.id,
        { onDelete: "set null" }
      ),
      apAccountId: (0, import_pg_core.integer)("ap_account_id").references(() => chartOfAccounts.id, {
        onDelete: "set null"
      }),
      apIntercompanyAccountId: (0, import_pg_core.integer)("ap_intercompany_account_id").references(
        () => chartOfAccounts.id,
        { onDelete: "set null" }
      ),
      salesRevenueAccountId: (0, import_pg_core.integer)("sales_revenue_account_id").references(
        () => chartOfAccounts.id,
        { onDelete: "set null" }
      ),
      maklonRevenueAccountId: (0, import_pg_core.integer)("maklon_revenue_account_id").references(
        () => chartOfAccounts.id,
        { onDelete: "set null" }
      ),
      inventoryClearingAccountId: (0, import_pg_core.integer)("inventory_clearing_account_id").references(
        () => chartOfAccounts.id,
        { onDelete: "set null" }
      ),
      expenseDefaultAccountId: (0, import_pg_core.integer)("expense_default_account_id").references(
        () => chartOfAccounts.id,
        { onDelete: "set null" }
      ),
      ppnOutAccountId: (0, import_pg_core.integer)("ppn_out_account_id").references(() => chartOfAccounts.id, {
        onDelete: "set null"
      }),
      ppnInAccountId: (0, import_pg_core.integer)("ppn_in_account_id").references(() => chartOfAccounts.id, {
        onDelete: "set null"
      }),
      bankDefaultAccountId: (0, import_pg_core.integer)("bank_default_account_id").references(() => chartOfAccounts.id, {
        onDelete: "set null"
      }),
      cashDefaultAccountId: (0, import_pg_core.integer)("cash_default_account_id").references(() => chartOfAccounts.id, {
        onDelete: "set null"
      }),
      cogsAccountId: (0, import_pg_core.integer)("cogs_account_id").references(() => chartOfAccounts.id, {
        onDelete: "set null"
      }),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow(),
      updatedAt: (0, import_pg_core.timestamp)("updated_at").defaultNow()
    });
    journalEntries = (0, import_pg_core.pgTable)("journal_entries", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      journalId: (0, import_pg_core.integer)("journal_id").references(() => journals.id, { onDelete: "set null" }),
      fiscalPeriodId: (0, import_pg_core.integer)("fiscal_period_id").references(() => fiscalPeriods.id, {
        onDelete: "set null"
      }),
      entryNumber: (0, import_pg_core.text)("entry_number").notNull(),
      entryDate: (0, import_pg_core.text)("entry_date").notNull(),
      ref: (0, import_pg_core.text)("ref"),
      sourceDocType: (0, import_pg_core.text)("source_doc_type"),
      sourceDocId: (0, import_pg_core.integer)("source_doc_id"),
      intercompanyTxId: (0, import_pg_core.integer)("intercompany_tx_id").references(() => intercompanyTransactions.id, {
        onDelete: "set null"
      }),
      state: (0, import_pg_core.text)("state").notNull().default("draft"),
      // 'draft' | 'posted' | 'reversed'
      totalDebit: (0, import_pg_core.integer)("total_debit").notNull().default(0),
      totalCredit: (0, import_pg_core.integer)("total_credit").notNull().default(0),
      reversalOfId: (0, import_pg_core.integer)("reversal_of_id"),
      notes: (0, import_pg_core.text)("notes"),
      createdByUserId: (0, import_pg_core.integer)("created_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      postedByUserId: (0, import_pg_core.integer)("posted_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      postedAt: (0, import_pg_core.timestamp)("posted_at"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    journalItems = (0, import_pg_core.pgTable)("journal_items", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      journalEntryId: (0, import_pg_core.integer)("journal_entry_id").references(() => journalEntries.id, { onDelete: "cascade" }).notNull(),
      accountId: (0, import_pg_core.integer)("account_id").references(() => chartOfAccounts.id, { onDelete: "restrict" }).notNull(),
      partnerId: (0, import_pg_core.integer)("partner_id").references(() => partners.id, { onDelete: "set null" }),
      label: (0, import_pg_core.text)("label").notNull(),
      debit: (0, import_pg_core.integer)("debit").notNull().default(0),
      credit: (0, import_pg_core.integer)("credit").notNull().default(0),
      reconciled: (0, import_pg_core.boolean)("reconciled").notNull().default(false),
      entryDate: (0, import_pg_core.text)("entry_date"),
      currency: (0, import_pg_core.text)("currency").notNull().default("IDR"),
      reconcileRef: (0, import_pg_core.text)("reconcile_ref")
    });
    invoices = (0, import_pg_core.pgTable)("invoices", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }),
      buyerCompanyId: (0, import_pg_core.integer)("buyer_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      physicalCompanyId: (0, import_pg_core.integer)("physical_company_id").references(() => companies.id, {
        onDelete: "set null"
      }),
      shippingAddress: (0, import_pg_core.text)("shipping_address"),
      invoiceScope: (0, import_pg_core.text)("invoice_scope").notNull().default("shi_maklon_service"),
      // 'shi_maklon_service' | 'trading_customer_sales' | 'trading_vendor_bill' | 'intercompany_maklon_bill' | 'shi_vendor_bill'
      invoiceNumber: (0, import_pg_core.text)("invoice_number").notNull(),
      moveType: (0, import_pg_core.text)("move_type").notNull(),
      // 'out_invoice' | 'in_bill' | 'out_refund' | 'in_refund'
      partnerId: (0, import_pg_core.integer)("partner_id").references(() => partners.id, { onDelete: "cascade" }).notNull(),
      salesOrderId: (0, import_pg_core.integer)("sales_order_id").references(() => salesOrders.id, {
        onDelete: "set null"
      }),
      purchaseOrderId: (0, import_pg_core.integer)("purchase_order_id").references(() => purchaseOrders.id, {
        onDelete: "set null"
      }),
      internalWarehouseDoId: (0, import_pg_core.integer)("internal_warehouse_do_id").references(
        () => internalWarehouseDos.id,
        { onDelete: "set null" }
      ),
      customerDoId: (0, import_pg_core.integer)("customer_do_id").references(() => customerDeliveryOrders.id, {
        onDelete: "set null"
      }),
      intercompanyTxId: (0, import_pg_core.integer)("intercompany_tx_id").references(() => intercompanyTransactions.id, {
        onDelete: "set null"
      }),
      journalId: (0, import_pg_core.integer)("journal_id").references(() => journals.id, {
        onDelete: "set null"
      }),
      journalEntryId: (0, import_pg_core.integer)("journal_entry_id").references(() => journalEntries.id, {
        onDelete: "set null"
      }),
      reversalEntryId: (0, import_pg_core.integer)("reversal_entry_id").references(() => journalEntries.id, {
        onDelete: "set null"
      }),
      tradingPoRef: (0, import_pg_core.text)("trading_po_ref"),
      description: (0, import_pg_core.text)("description").notNull(),
      amount: (0, import_pg_core.integer)("amount").notNull(),
      taxAmount: (0, import_pg_core.integer)("tax_amount").notNull().default(0),
      amountPaid: (0, import_pg_core.integer)("amount_paid").notNull().default(0),
      residualAmount: (0, import_pg_core.integer)("residual_amount"),
      state: (0, import_pg_core.text)("state").notNull().default("draft"),
      dueDate: (0, import_pg_core.text)("due_date").notNull(),
      paymentTerm: (0, import_pg_core.text)("payment_term"),
      postedAt: (0, import_pg_core.timestamp)("posted_at"),
      createdByUserId: (0, import_pg_core.integer)("created_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      validatedByUserId: (0, import_pg_core.integer)("validated_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    invoiceLines = (0, import_pg_core.pgTable)("invoice_lines", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      invoiceId: (0, import_pg_core.integer)("invoice_id").references(() => invoices.id, { onDelete: "cascade" }).notNull(),
      lineOrder: (0, import_pg_core.integer)("line_order").notNull().default(1),
      productId: (0, import_pg_core.integer)("product_id").references(() => products.id, { onDelete: "set null" }),
      soLineId: (0, import_pg_core.integer)("so_line_id").references(() => salesOrderLines.id, { onDelete: "set null" }),
      poLineId: (0, import_pg_core.integer)("po_line_id").references(() => purchaseOrderLines.id, { onDelete: "set null" }),
      internalDoLineId: (0, import_pg_core.integer)("internal_do_line_id").references(
        () => internalWarehouseDoLines.id,
        { onDelete: "set null" }
      ),
      customerDoLineId: (0, import_pg_core.integer)("customer_do_line_id").references(
        () => customerDeliveryOrderLines.id,
        { onDelete: "set null" }
      ),
      description: (0, import_pg_core.text)("description").notNull(),
      uom: (0, import_pg_core.text)("uom").notNull().default("Unit"),
      qty: (0, import_pg_core.numeric)("qty", { precision: 12, scale: 2 }).notNull().default("0"),
      unitPrice: (0, import_pg_core.integer)("unit_price").notNull().default(0),
      taxRate: (0, import_pg_core.integer)("tax_rate").notNull().default(0),
      taxAmount: (0, import_pg_core.integer)("tax_amount").notNull().default(0),
      subtotal: (0, import_pg_core.integer)("subtotal").notNull().default(0),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    payments = (0, import_pg_core.pgTable)("payments", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
      paymentNumber: (0, import_pg_core.text)("payment_number").notNull(),
      paymentType: (0, import_pg_core.text)("payment_type").notNull(),
      // 'inbound' | 'outbound'
      paymentMethod: (0, import_pg_core.text)("payment_method").notNull().default("bank"),
      // 'bank' | 'cash' | 'transfer' | 'giro'
      partnerId: (0, import_pg_core.integer)("partner_id").references(() => partners.id, { onDelete: "set null" }),
      journalId: (0, import_pg_core.integer)("journal_id").references(() => journals.id, { onDelete: "set null" }),
      coaAccountId: (0, import_pg_core.integer)("coa_account_id").references(() => chartOfAccounts.id, {
        onDelete: "set null"
      }),
      invoiceId: (0, import_pg_core.integer)("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
      amount: (0, import_pg_core.integer)("amount").notNull(),
      paymentDate: (0, import_pg_core.text)("payment_date").notNull(),
      reference: (0, import_pg_core.text)("reference"),
      notes: (0, import_pg_core.text)("notes"),
      intercompanyTxId: (0, import_pg_core.integer)("intercompany_tx_id").references(() => intercompanyTransactions.id, {
        onDelete: "set null"
      }),
      journalEntryId: (0, import_pg_core.integer)("journal_entry_id").references(() => journalEntries.id, {
        onDelete: "set null"
      }),
      state: (0, import_pg_core.text)("state").notNull().default("posted"),
      reversedAt: (0, import_pg_core.timestamp)("reversed_at"),
      createdByUserId: (0, import_pg_core.integer)("created_by_user_id").references(() => users.id, {
        onDelete: "set null"
      }),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    appSettings = (0, import_pg_core.pgTable)("app_settings", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull().unique(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "set null" }),
      companyPhone: (0, import_pg_core.text)("company_phone"),
      companyEmail: (0, import_pg_core.text)("company_email"),
      companyAddress: (0, import_pg_core.text)("company_address"),
      bpomFacilityCode: (0, import_pg_core.text)("bpom_facility_code").default("CPOBAB-ID-2026"),
      accentColor: (0, import_pg_core.text)("accent_color").notNull().default("#2E7D32"),
      uiDensity: (0, import_pg_core.text)("ui_density").notNull().default("compact"),
      showSalesSummary: (0, import_pg_core.boolean)("show_sales_summary").notNull().default(true),
      visibleAppsJson: (0, import_pg_core.text)("visible_apps_json").notNull().default(
        '["sales","invoicing","purchase","inventory","manufacturing","shopfloor","contacts","settings"]'
      ),
      appLabelsJson: (0, import_pg_core.text)("app_labels_json").notNull().default("{}"),
      defaultTaxRate: (0, import_pg_core.integer)("default_tax_rate").notNull().default(11),
      defaultDpPercent: (0, import_pg_core.integer)("default_dp_percent").notNull().default(50),
      defaultLeadDays: (0, import_pg_core.integer)("default_lead_days").notNull().default(14),
      autoTriggerMto: (0, import_pg_core.boolean)("auto_trigger_mto").notNull().default(true),
      invoiceFooterNote: (0, import_pg_core.text)("invoice_footer_note"),
      updatedAt: (0, import_pg_core.timestamp)("updated_at").defaultNow()
    });
    workspaceMembers = (0, import_pg_core.pgTable)("workspace_members", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }),
      fullName: (0, import_pg_core.text)("full_name").notNull(),
      email: (0, import_pg_core.text)("email").notNull(),
      role: (0, import_pg_core.text)("role").notNull().default("sales"),
      department: (0, import_pg_core.text)("department").notNull().default("Sales Maklon"),
      isActive: (0, import_pg_core.boolean)("is_active").notNull().default(true),
      allowedModulesJson: (0, import_pg_core.text)("allowed_modules_json").notNull().default('["sales","manufacturing","shopfloor","inventory","purchase","invoicing","contacts"]'),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    externalIntegrations = (0, import_pg_core.pgTable)("external_integrations", {
      id: (0, import_pg_core.serial)("id").primaryKey(),
      userId: (0, import_pg_core.integer)("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
      companyId: (0, import_pg_core.integer)("company_id").references(() => companies.id, { onDelete: "cascade" }),
      name: (0, import_pg_core.text)("name").notNull(),
      category: (0, import_pg_core.text)("category").notNull().default("webhook"),
      baseUrl: (0, import_pg_core.text)("base_url").notNull(),
      httpMethod: (0, import_pg_core.text)("http_method").notNull().default("POST"),
      authType: (0, import_pg_core.text)("auth_type").notNull().default("none"),
      envVarName: (0, import_pg_core.text)("env_var_name"),
      customHeaderName: (0, import_pg_core.text)("custom_header_name"),
      customHeaderValue: (0, import_pg_core.text)("custom_header_value"),
      triggerEvent: (0, import_pg_core.text)("trigger_event").notNull().default("manual"),
      isActive: (0, import_pg_core.boolean)("is_active").notNull().default(true),
      lastTestStatus: (0, import_pg_core.text)("last_test_status"),
      lastTestedAt: (0, import_pg_core.timestamp)("last_tested_at"),
      createdAt: (0, import_pg_core.timestamp)("created_at").defaultNow()
    });
    usersRelations = (0, import_drizzle_orm.relations)(users, ({ many }) => ({
      partners: many(partners),
      products: many(products),
      boms: many(boms),
      salesOrders: many(salesOrders),
      manufacturingOrders: many(manufacturingOrders),
      userCompanies: many(userCompanies)
    }));
    companiesRelations = (0, import_drizzle_orm.relations)(companies, ({ many, one }) => ({
      userCompanies: many(userCompanies),
      settings: one(companySettings, {
        fields: [companies.id],
        references: [companySettings.companyId]
      }),
      sequences: many(companySequences)
    }));
    bomsRelations = (0, import_drizzle_orm.relations)(boms, ({ one, many }) => ({
      product: one(products, {
        fields: [boms.productId],
        references: [products.id]
      }),
      client: one(partners, {
        fields: [boms.clientId],
        references: [partners.id]
      }),
      lines: many(bomLines)
    }));
    bomLinesRelations = (0, import_drizzle_orm.relations)(bomLines, ({ one }) => ({
      bom: one(boms, {
        fields: [bomLines.bomId],
        references: [boms.id]
      }),
      component: one(products, {
        fields: [bomLines.componentId],
        references: [products.id]
      })
    }));
    salesOrdersRelations = (0, import_drizzle_orm.relations)(salesOrders, ({ many }) => ({
      lines: many(salesOrderLines),
      manufacturingOrders: many(manufacturingOrders),
      deliveryInstructions: many(deliveryInstructions),
      internalWarehouseDos: many(internalWarehouseDos)
    }));
    purchaseOrdersRelations = (0, import_drizzle_orm.relations)(purchaseOrders, ({ many }) => ({
      lines: many(purchaseOrderLines)
    }));
    manufacturingOrdersRelations = (0, import_drizzle_orm.relations)(manufacturingOrders, ({ one, many }) => ({
      salesOrder: one(salesOrders, {
        fields: [manufacturingOrders.salesOrderId],
        references: [salesOrders.id]
      }),
      salesOrderLine: one(salesOrderLines, {
        fields: [manufacturingOrders.salesOrderLineId],
        references: [salesOrderLines.id]
      }),
      product: one(products, {
        fields: [manufacturingOrders.productId],
        references: [products.id]
      }),
      bom: one(boms, {
        fields: [manufacturingOrders.bomId],
        references: [boms.id]
      }),
      client: one(partners, {
        fields: [manufacturingOrders.clientId],
        references: [partners.id]
      }),
      materialMoves: many(moMaterialMoves)
    }));
    moMaterialMovesRelations = (0, import_drizzle_orm.relations)(moMaterialMoves, ({ one }) => ({
      manufacturingOrder: one(manufacturingOrders, {
        fields: [moMaterialMoves.moId],
        references: [manufacturingOrders.id]
      }),
      component: one(products, {
        fields: [moMaterialMoves.componentId],
        references: [products.id]
      })
    }));
  }
});

// src/db/index.ts
function cleanEnvUrl(raw) {
  if (!raw) return void 0;
  const trimmed = raw.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"') || trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed || void 0;
}
function normalizePgConnection(rawUrl) {
  const disableSsl = rawUrl.includes("sslmode=disable") || rawUrl.includes("localhost") || rawUrl.includes("127.0.0.1");
  if (disableSsl) {
    return { connectionString: rawUrl, ssl: false };
  }
  try {
    const parsed = new URL(rawUrl);
    parsed.searchParams.delete("sslmode");
    return {
      connectionString: parsed.toString(),
      ssl: { rejectUnauthorized: false }
    };
  } catch {
    return {
      connectionString: rawUrl,
      ssl: { rejectUnauthorized: false }
    };
  }
}
function hasActiveCompanyDbContext() {
  return Boolean(dbContextStorage.getStore());
}
async function runDbTasks(tasks) {
  if (hasActiveCompanyDbContext()) {
    const results = [];
    for (const task of tasks) {
      results.push(await task());
    }
    return results;
  }
  return await Promise.all(tasks.map((task) => task()));
}
async function runWithCompanyDbContext(ctx, fn) {
  const existingStore = dbContextStorage.getStore();
  if (existingStore) {
    return fn();
  }
  const allowedCsv = Array.from(new Set(ctx.allowedCompanyIds)).filter((id) => Number.isInteger(id) && id > 0).join(",");
  const selectedIds = ctx.selectedCompanyIds && ctx.selectedCompanyIds.length > 0 ? ctx.selectedCompanyIds : [ctx.activeCompanyId];
  const selectedCsv = Array.from(new Set(selectedIds)).filter((id) => Number.isInteger(id) && id > 0).join(",");
  return rawDb.transaction(async (tx) => {
    await tx.execute(import_drizzle_orm2.sql`
      SELECT
        set_config('app.current_user_id', ${String(ctx.userId)}, true),
        set_config('app.active_company_id', ${String(ctx.activeCompanyId)}, true),
        set_config('app.allowed_company_ids', ${allowedCsv}, true),
        set_config('app.selected_company_ids', ${selectedCsv}, true)
    `);
    return dbContextStorage.run(tx, fn);
  });
}
var import_node_async_hooks, import_drizzle_orm2, import_node_postgres, import_pg, createPool, pool, rawDb, dbContextStorage, db;
var init_db = __esm({
  "src/db/index.ts"() {
    import_node_async_hooks = require("node:async_hooks");
    import_drizzle_orm2 = require("drizzle-orm");
    import_node_postgres = require("drizzle-orm/node-postgres");
    import_pg = require("pg");
    init_schema();
    createPool = () => {
      if (!global._postgresPool) {
        const isServerless = Boolean(
          process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
        );
        const poolLimits = {
          max: isServerless ? 5 : 10,
          idleTimeoutMillis: isServerless ? 1e4 : 3e4,
          connectionTimeoutMillis: 15e3,
          allowExitOnIdle: isServerless
        };
        const rawConnectionString = cleanEnvUrl(process.env.DATABASE_URL) || cleanEnvUrl(process.env.POSTGRES_URL) || cleanEnvUrl(process.env.POSTGRES_PRISMA_URL) || cleanEnvUrl(process.env.SUPABASE_DB_URL);
        if (rawConnectionString) {
          const { connectionString, ssl } = normalizePgConnection(rawConnectionString);
          global._postgresPool = new import_pg.Pool({
            connectionString,
            ssl,
            ...poolLimits
          });
        } else if (process.env.POSTGRES_HOST && process.env.POSTGRES_DATABASE) {
          global._postgresPool = new import_pg.Pool({
            host: process.env.POSTGRES_HOST,
            user: process.env.POSTGRES_USER,
            password: process.env.POSTGRES_PASSWORD,
            database: process.env.POSTGRES_DATABASE,
            ssl: { rejectUnauthorized: false },
            ...poolLimits
          });
        } else {
          global._postgresPool = new import_pg.Pool({
            host: process.env.SQL_HOST,
            user: process.env.SQL_USER,
            password: process.env.SQL_PASSWORD,
            database: process.env.SQL_DB_NAME,
            ...poolLimits
          });
        }
        global._postgresPool.on("error", (err) => {
          console.error("Unexpected error on idle SQL pool client:", err);
        });
      }
      return global._postgresPool;
    };
    pool = createPool();
    rawDb = (0, import_node_postgres.drizzle)(pool, { schema: schema_exports });
    dbContextStorage = new import_node_async_hooks.AsyncLocalStorage();
    db = new Proxy(rawDb, {
      get(target, prop) {
        const active = dbContextStorage.getStore() ?? target;
        const value = Reflect.get(active, prop, active);
        return typeof value === "function" ? value.bind(active) : value;
      }
    });
  }
});

// src/db/bootstrap.ts
function isMultiCompanySchemaReady() {
  return multiCompanyReady;
}
function getMultiCompanySchemaNotice() {
  return multiCompanySchemaMessage;
}
function isPrivilegeError(error) {
  const errObj = error;
  return errObj?.code === "42501" || typeof errObj?.message === "string" && (errObj.message.includes("permission denied") || errObj.message.includes("must be owner"));
}
async function readMigrationSqlFile(fileName) {
  const candidatePaths = [
    import_node_path.default.resolve(process.cwd(), "src", "db", "migrations", fileName),
    ...typeof __dirname === "string" && __dirname ? [import_node_path.default.resolve(__dirname, "migrations", fileName)] : []
  ];
  for (const candidate of candidatePaths) {
    try {
      return await import_promises.default.readFile(candidate, "utf8");
    } catch {
    }
  }
  return null;
}
async function applyMultiCompanyMigrationSqlIfNeeded(existingTables, soCols, poCols, coaCols, bomCols, moCols, prCols, invCols, intDoCols, jeCols, payCols) {
  const hasMissingV2 = ["companies", "user_companies", "company_settings", "company_sequences", "intercompany_transactions", "sales_order_lines", "delivery_instructions", "internal_warehouse_dos", "customer_delivery_orders", "purchase_requests", "stock_moves"].some(
    (t) => !existingTables.has(t)
  ) || !soCols.has("company_id") || !soCols.has("trading_po_ref") || !coaCols.has("company_id");
  const hasMissingStep3 = !existingTables.has("purchase_order_lines") || !soCols.has("so_scope") || !soCols.has("planning_status") || !poCols.has("source_sales_order_id") || !poCols.has("vendor_ref");
  const hasMissingStep4 = !existingTables.has("material_returns") || !existingTables.has("material_return_lines") || !bomCols.has("version_status") || !bomCols.has("is_active") || !moCols.has("bom_version_snapshot") || !moCols.has("waste_qty");
  const hasMissingTahap1 = !moCols.has("auto_created_from_so") || !prCols.has("buyer_company_id") || !prCols.has("physical_company_id") || !poCols.has("delivery_location_code") || !poCols.has("shipping_address") || !invCols.has("buyer_company_id");
  const hasMissingStep5 = !existingTables.has("goods_receipts") || !existingTables.has("goods_receipt_lines") || !existingTables.has("qc_sorting_records") || !existingTables.has("reject_records") || !existingTables.has("vendor_returns") || !existingTables.has("vendor_return_lines");
  const hasMissingStep6 = !existingTables.has("invoice_lines") || !invCols.has("posted_at") || !intDoCols.has("trading_sales_order_id");
  const hasMissingStep7 = !existingTables.has("company_accounting_configs") || !invCols.has("amount_paid") || !invCols.has("residual_amount") || !jeCols.has("total_debit") || !payCols.has("payment_method");
  if (!hasMissingV2 && !hasMissingStep3 && !hasMissingStep4 && !hasMissingTahap1 && !hasMissingStep5 && !hasMissingStep6 && !hasMissingStep7) {
    multiCompanyReady = true;
    multiCompanySchemaMessage = null;
    return;
  }
  try {
    if (hasMissingV2) {
      const sqlV2 = await readMigrationSqlFile("001_multi_company_v2.sql");
      if (!sqlV2) {
        multiCompanyReady = false;
        multiCompanySchemaMessage = "File migrasi 001_multi_company_v2.sql belum diterapkan di database. Jalankan src/db/migrations/001_multi_company_v2.sql pada SQL Editor Supabase Anda.";
        console.warn("[MultiCompany Bootstrap]", multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlV2);
    }
    if (hasMissingStep3) {
      const sqlStep3 = await readMigrationSqlFile("004_step3_intercompany_so_po.sql");
      if (!sqlStep3) {
        multiCompanyReady = false;
        multiCompanySchemaMessage = "File migrasi 004_step3_intercompany_so_po.sql belum diterapkan di database. Jalankan src/db/migrations/004_step3_intercompany_so_po.sql pada SQL Editor Supabase Anda.";
        console.warn("[MultiCompany Bootstrap]", multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlStep3);
    }
    if (hasMissingStep4) {
      const sqlStep4 = await readMigrationSqlFile("005_step4_manufacturing_inventory.sql");
      if (!sqlStep4) {
        multiCompanyReady = false;
        multiCompanySchemaMessage = "File migrasi 005_step4_manufacturing_inventory.sql belum diterapkan di database. Jalankan src/db/migrations/005_step4_manufacturing_inventory.sql pada SQL Editor Supabase Anda.";
        console.warn("[MultiCompany Bootstrap]", multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlStep4);
    }
    if (hasMissingTahap1) {
      const sqlTahap1 = await readMigrationSqlFile("006_tahap1_so_mo_procurement.sql");
      if (!sqlTahap1) {
        multiCompanyReady = false;
        multiCompanySchemaMessage = "File migrasi 006_tahap1_so_mo_procurement.sql belum diterapkan di database. Jalankan src/db/migrations/006_tahap1_so_mo_procurement.sql pada SQL Editor Supabase Anda.";
        console.warn("[MultiCompany Bootstrap]", multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlTahap1);
    }
    if (hasMissingStep5) {
      const sqlStep5 = await readMigrationSqlFile("007_step5_gr_qc_reject_return.sql");
      if (!sqlStep5) {
        multiCompanyReady = false;
        multiCompanySchemaMessage = "File migrasi 007_step5_gr_qc_reject_return.sql belum diterapkan di database. Jalankan src/db/migrations/007_step5_gr_qc_reject_return.sql pada SQL Editor Supabase Anda.";
        console.warn("[MultiCompany Bootstrap]", multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlStep5);
    }
    if (hasMissingStep6) {
      const sqlStep6 = await readMigrationSqlFile("009_step6_delivery_invoice.sql");
      if (!sqlStep6) {
        multiCompanyReady = false;
        multiCompanySchemaMessage = "File migrasi 009_step6_delivery_invoice.sql belum diterapkan di database. Jalankan src/db/migrations/009_step6_delivery_invoice.sql pada SQL Editor Supabase Anda.";
        console.warn("[MultiCompany Bootstrap]", multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlStep6);
    }
    if (hasMissingStep7) {
      const sqlStep7 = await readMigrationSqlFile("010_step7_accounting.sql");
      if (!sqlStep7) {
        multiCompanyReady = false;
        multiCompanySchemaMessage = "File migrasi 010_step7_accounting.sql belum diterapkan di database. Jalankan src/db/migrations/010_step7_accounting.sql pada SQL Editor Supabase Anda.";
        console.warn("[MultiCompany Bootstrap]", multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlStep7);
    }
    multiCompanyReady = true;
    multiCompanySchemaMessage = null;
  } catch (err) {
    if (isPrivilegeError(err)) {
      multiCompanyReady = false;
      multiCompanySchemaMessage = hasMissingV2 ? "Skema Multi-Company V2 belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/001..010 pada SQL Editor Supabase Anda." : hasMissingStep3 ? "Migrasi Step 3 (SO/PO Multi-Line & Intercompany) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/004_step3_intercompany_so_po.sql pada SQL Editor Supabase Anda." : hasMissingStep4 ? "Migrasi Step 4 (Manufacturing & Inventory) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/005_step4_manufacturing_inventory.sql pada SQL Editor Supabase Anda." : hasMissingTahap1 ? "Migrasi Tahap 1 (SO->Draft MO & Trading Procurement) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/006_tahap1_so_mo_procurement.sql pada SQL Editor Supabase Anda." : hasMissingStep5 ? "Migrasi Step 5 (Goods Receipt, QC Incoming, Reject & Retur Vendor) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/007_step5_gr_qc_reject_return.sql pada SQL Editor Supabase Anda." : hasMissingStep6 ? "Migrasi Step 6 (Delivery & Invoice) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/009_step6_delivery_invoice.sql pada SQL Editor Supabase Anda." : "Migrasi Step 7 (Accounting Multi-Company) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/010_step7_accounting.sql pada SQL Editor Supabase Anda.";
      console.warn("[MultiCompany Bootstrap]", multiCompanySchemaMessage);
      return;
    }
    throw err;
  }
}
async function applyPerfIndexesIfNeeded() {
  try {
    const idxRes = await pool.query(
      `SELECT EXISTS (
         SELECT 1 FROM pg_indexes
         WHERE schemaname = 'public' AND indexname = 'idx_perf_stock_lots_company_scope'
       ) AS exists`
    );
    if (!idxRes.rows[0]?.exists) {
      const sqlPerf = await readMigrationSqlFile("008_perf_indexes.sql");
      if (sqlPerf) {
        await pool.query(sqlPerf);
      }
    }
  } catch (err) {
    if (!isPrivilegeError(err)) {
      console.warn("[Perf Indexes Bootstrap]", err);
    }
  }
}
function invalidateCompanyBaselineCache(workspaceOwnerId) {
  if (typeof workspaceOwnerId === "number") {
    ensuredBaselinePromises.delete(workspaceOwnerId);
  } else {
    ensuredBaselinePromises.clear();
  }
}
async function ensureMultiCompanyBaselineData(workspaceOwnerId) {
  if (!multiCompanyReady) return;
  const existingPromise = ensuredBaselinePromises.get(workspaceOwnerId);
  if (existingPromise) return existingPromise;
  const task = runEnsureMultiCompanyBaselineData(workspaceOwnerId).catch((err) => {
    ensuredBaselinePromises.delete(workspaceOwnerId);
    throw err;
  });
  ensuredBaselinePromises.set(workspaceOwnerId, task);
  return task;
}
async function mergeAndDeleteDuplicateCompany(primaryId, duplicateId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `UPDATE companies p
       SET npwp = COALESCE(NULLIF(p.npwp, ''), d.npwp),
           phone = COALESCE(NULLIF(p.phone, ''), d.phone),
           email = COALESCE(NULLIF(p.email, ''), d.email),
           address = COALESCE(NULLIF(p.address, ''), d.address),
           bpom_facility_code = COALESCE(NULLIF(p.bpom_facility_code, ''), d.bpom_facility_code),
           updated_at = NOW()
       FROM companies d
       WHERE p.id = $1 AND d.id = $2`,
      [primaryId, duplicateId]
    );
    await client.query(
      `DELETE FROM user_companies dup
       WHERE dup.company_id = $2
         AND EXISTS (
           SELECT 1 FROM user_companies pri
           WHERE pri.user_id = dup.user_id AND pri.company_id = $1
         )`,
      [primaryId, duplicateId]
    );
    await client.query(`UPDATE user_companies SET company_id = $1 WHERE company_id = $2`, [
      primaryId,
      duplicateId
    ]);
    await client.query(
      `DELETE FROM company_settings dup
       WHERE dup.company_id = $2
         AND EXISTS (SELECT 1 FROM company_settings pri WHERE pri.company_id = $1)`,
      [primaryId, duplicateId]
    );
    await client.query(`UPDATE company_settings SET company_id = $1 WHERE company_id = $2`, [
      primaryId,
      duplicateId
    ]);
    await client.query(
      `DELETE FROM company_sequences dup
       WHERE dup.company_id = $2
         AND EXISTS (
           SELECT 1 FROM company_sequences pri
           WHERE pri.company_id = $1
             AND pri.doc_type = dup.doc_type
             AND pri.fiscal_year = dup.fiscal_year
         )`,
      [primaryId, duplicateId]
    );
    await client.query(`UPDATE company_sequences SET company_id = $1 WHERE company_id = $2`, [
      primaryId,
      duplicateId
    ]);
    const priWh = await client.query(
      `SELECT id FROM warehouses WHERE company_id = $1 AND code = 'WH-SHI' LIMIT 1`,
      [primaryId]
    );
    const dupWh = await client.query(
      `SELECT id FROM warehouses WHERE company_id = $1 AND code = 'WH-SHI' LIMIT 1`,
      [duplicateId]
    );
    if (priWh.rows[0] && dupWh.rows[0]) {
      const pWhId = priWh.rows[0].id;
      const dWhId = dupWh.rows[0].id;
      await client.query(`UPDATE stock_lots SET warehouse_id = $1 WHERE warehouse_id = $2`, [
        pWhId,
        dWhId
      ]);
      await client.query(
        `UPDATE stock_lots sl
         SET location_id = pri_loc.id
         FROM warehouse_locations dup_loc
         JOIN warehouse_locations pri_loc
           ON pri_loc.warehouse_id = $1 AND pri_loc.code = dup_loc.code
         WHERE dup_loc.warehouse_id = $2 AND sl.location_id = dup_loc.id`,
        [pWhId, dWhId]
      );
      await client.query(
        `DELETE FROM warehouse_locations dup
         WHERE dup.warehouse_id = $2
           AND EXISTS (
             SELECT 1 FROM warehouse_locations pri
             WHERE pri.warehouse_id = $1 AND pri.code = dup.code
           )`,
        [pWhId, dWhId]
      );
      await client.query(
        `UPDATE warehouse_locations SET warehouse_id = $1, company_id = $3 WHERE warehouse_id = $2`,
        [pWhId, dWhId, primaryId]
      );
      await client.query(`DELETE FROM warehouses WHERE id = $1`, [dWhId]);
    }
    const fkUpdates = [
      ["user_sessions", "active_company_id"],
      ["audit_logs", "company_id"],
      ["partners", "company_id"],
      ["partners", "linked_company_id"],
      ["products", "company_id"],
      ["products", "owner_company_id"],
      ["warehouses", "company_id"],
      ["warehouse_locations", "company_id"],
      ["stock_lots", "company_id"],
      ["stock_lots", "physical_company_id"],
      ["stock_lots", "owner_company_id"],
      ["stock_moves", "company_id"],
      ["stock_moves", "physical_company_id"],
      ["stock_moves", "owner_company_id"],
      ["boms", "company_id"],
      ["bom_lines", "company_id"],
      ["sales_orders", "company_id"],
      ["sales_orders", "trading_company_id"],
      ["sales_order_lines", "company_id"],
      ["sales_order_logs", "company_id"],
      ["delivery_instructions", "company_id"],
      ["delivery_instructions", "trading_company_id"],
      ["internal_warehouse_dos", "company_id"],
      ["internal_warehouse_dos", "owner_company_id"],
      ["customer_delivery_orders", "company_id"],
      ["manufacturing_orders", "company_id"],
      ["manufacturing_orders", "owner_company_id"],
      ["mo_material_moves", "company_id"],
      ["component_picking_requests", "company_id"],
      ["component_picking_requests", "owner_company_id"],
      ["production_outputs", "company_id"],
      ["fg_receipt_transfers", "company_id"],
      ["fg_receipt_transfers", "owner_company_id"],
      ["purchase_requests", "company_id"],
      ["purchase_requests", "trading_owner_id"],
      ["purchase_orders", "company_id"],
      ["purchase_orders", "created_by_company_id"],
      ["purchase_orders", "buyer_company_id"],
      ["purchase_orders", "owner_company_id"],
      ["purchase_orders", "physical_company_id"],
      ["purchase_orders", "intercompany_target_company_id"],
      ["purchase_order_lines", "company_id"],
      ["client_material_receipts", "company_id"],
      ["client_material_receipts", "owner_company_id"],
      ["goods_receipts", "company_id"],
      ["goods_receipts", "owner_company_id"],
      ["qc_inspections", "company_id"],
      ["qc_inspections", "owner_company_id"],
      ["qc_sorting_records", "company_id"],
      ["qc_sorting_records", "owner_company_id"],
      ["reject_records", "company_id"],
      ["reject_records", "owner_company_id"],
      ["vendor_returns", "company_id"],
      ["vendor_returns", "buyer_company_id"],
      ["vendor_returns", "owner_company_id"],
      ["chart_of_accounts", "company_id"],
      ["journals", "company_id"],
      ["tax_configurations", "company_id"],
      ["fiscal_periods", "company_id"],
      ["bank_accounts", "company_id"],
      ["journal_entries", "company_id"],
      ["journal_items", "company_id"],
      ["invoices", "company_id"],
      ["payments", "company_id"],
      ["intercompany_transactions", "source_company_id"],
      ["intercompany_transactions", "target_company_id"],
      ["app_settings", "company_id"],
      ["workspace_members", "company_id"],
      ["external_integrations", "company_id"]
    ];
    for (const [tbl, col] of fkUpdates) {
      await client.query(`UPDATE ${tbl} SET ${col} = $1 WHERE ${col} = $2`, [
        primaryId,
        duplicateId
      ]);
    }
    await client.query(`DELETE FROM companies WHERE id = $1`, [duplicateId]);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
    });
    throw err;
  } finally {
    client.release();
  }
}
async function runEnsureMultiCompanyBaselineData(workspaceOwnerId) {
  const year = (/* @__PURE__ */ new Date()).getFullYear();
  const fastCheck = await pool.query(
    `SELECT
       (SELECT COUNT(*)::int FROM companies WHERE (workspace_owner_id = $1 OR workspace_owner_id IS NULL)) AS co_count,
       (SELECT COUNT(*)::int FROM companies WHERE (workspace_owner_id = $1 OR workspace_owner_id IS NULL) AND code = 'SHI') AS shi_count,
       (SELECT COUNT(*)::int FROM user_companies uc JOIN companies c ON c.id = uc.company_id WHERE (c.workspace_owner_id = $1 OR c.workspace_owner_id IS NULL) AND uc.user_id = $1) AS uc_count,
       (SELECT COUNT(*)::int FROM company_sequences cs JOIN companies c ON c.id = cs.company_id WHERE (c.workspace_owner_id = $1 OR c.workspace_owner_id IS NULL) AND cs.fiscal_year = $2) AS seq_count`,
    [workspaceOwnerId, year]
  );
  const fc = fastCheck.rows[0];
  if (fc && fc.co_count >= 2 && fc.shi_count <= 1 && fc.uc_count >= 1 && fc.seq_count >= 20) {
    return;
  }
  let existingCos = await pool.query(
    `SELECT id, code, company_role, legal_name FROM companies WHERE workspace_owner_id = $1 OR workspace_owner_id IS NULL ORDER BY id ASC`,
    [workspaceOwnerId]
  );
  const shiRows = existingCos.rows.filter(
    (c) => c.code === "SHI" && c.company_role === "manufacturer_maklon"
  );
  if (shiRows.length > 1) {
    const primaryShiId = shiRows[0].id;
    for (const dup of shiRows.slice(1)) {
      await mergeAndDeleteDuplicateCompany(primaryShiId, dup.id);
    }
    existingCos = await pool.query(
      `SELECT id, code, company_role, legal_name FROM companies WHERE workspace_owner_id = $1 OR workspace_owner_id IS NULL ORDER BY id ASC`,
      [workspaceOwnerId]
    );
  }
  let shiId = existingCos.rows.find((c) => c.code === "SHI")?.id ?? existingCos.rows.find((c) => c.company_role === "manufacturer_maklon")?.id ?? null;
  let trdId = existingCos.rows.find((c) => c.code === "TRD")?.id ?? existingCos.rows.find((c) => c.company_role === "trading")?.id ?? null;
  if (!shiId) {
    const appSet = await pool.query(
      `SELECT company_phone, company_email, company_address, bpom_facility_code FROM app_settings WHERE user_id = $1 LIMIT 1`,
      [workspaceOwnerId]
    );
    const sRow = appSet.rows[0];
    const ins = await pool.query(
      `INSERT INTO companies (workspace_owner_id, code, legal_name, short_name, company_role, phone, email, address, bpom_facility_code, is_active)
       VALUES ($1, 'SHI', 'PT Sentra Herbal Internasional', 'PT SHI', 'manufacturer_maklon', $2, $3, $4, $5, true)
       RETURNING id`,
      [
        workspaceOwnerId,
        sRow?.company_phone ?? null,
        sRow?.company_email ?? null,
        sRow?.company_address ?? null,
        sRow?.bpom_facility_code ?? "CPOBAB-ID-2026"
      ]
    );
    shiId = ins.rows[0].id;
  }
  if (!trdId) {
    const ins = await pool.query(
      `INSERT INTO companies (workspace_owner_id, code, legal_name, short_name, company_role, is_active)
       VALUES ($1, 'TRD', 'Trading Company (Lengkapi Nama Badan Hukum di Pengaturan)', 'Trading Company', 'trading', true)
       RETURNING id`,
      [workspaceOwnerId]
    );
    trdId = ins.rows[0].id;
  }
  await Promise.all([
    pool.query(
      `INSERT INTO company_settings (company_id, accent_color, visible_apps_json)
       VALUES ($1, '#2E7D32', '["sales","invoicing","purchase","inventory","manufacturing","quality","shopfloor","contacts","settings"]')
       ON CONFLICT (company_id) DO NOTHING`,
      [shiId]
    ),
    pool.query(
      `INSERT INTO company_settings (company_id, accent_color, visible_apps_json)
       VALUES ($1, '#017E84', '["sales","invoicing","purchase","inventory","contacts","settings"]')
       ON CONFLICT (company_id) DO NOTHING`,
      [trdId]
    )
  ]);
  const whRes = await pool.query(
    `SELECT id FROM warehouses WHERE company_id = $1 AND code = 'WH-SHI' LIMIT 1`,
    [shiId]
  );
  let whId = whRes.rows[0]?.id ?? null;
  if (!whId) {
    const whIns = await pool.query(
      `INSERT INTO warehouses (company_id, code, name, is_active)
       VALUES ($1, 'WH-SHI', 'Gudang Fisik PT Sentra Herbal Internasional', true)
       RETURNING id`,
      [shiId]
    );
    whId = whIns.rows[0].id;
  }
  const locs = [
    ["WH-SHI/Quarantine", "Gudang Karantina QC", "quarantine"],
    ["WH-SHI/RM", "Gudang Bahan Baku & Kemas", "raw_material"],
    ["WH-SHI/Production", "Area Produksi / WIP", "production"],
    ["WH-SHI/FG", "Gudang Barang Jadi (FG)", "finished_goods"],
    ["WH-SHI/Reject", "Gudang Reject / Karantina Retur", "reject"]
  ];
  const existingLocsRes = await pool.query(
    `SELECT code FROM warehouse_locations WHERE warehouse_id = $1`,
    [whId]
  );
  const existingLocCodes = new Set(existingLocsRes.rows.map((r) => r.code));
  const missingLocs = locs.filter(([code]) => !existingLocCodes.has(code));
  if (missingLocs.length > 0) {
    await Promise.all(
      missingLocs.map(
        ([code, name, locType]) => pool.query(
          `INSERT INTO warehouse_locations (warehouse_id, company_id, code, name, location_type, is_active)
           VALUES ($1, $2, $3, $4, $5, true)`,
          [whId, shiId, code, name, locType]
        )
      )
    );
  }
  const shiTypes = ["SO", "PR", "PO", "MO", "PICK", "DI", "DO_INT", "INV", "BILL", "PAY", "JRN", "FG_TRF", "QC", "GR", "SORT", "REJ", "RET"];
  const trdTypes = ["SO", "PO", "DO_CUST", "INV", "BILL", "PAY", "JRN"];
  const seqCompanyIds = [];
  const seqDocTypes = [];
  const seqPrefixes = [];
  for (const docType of shiTypes) {
    seqCompanyIds.push(shiId);
    seqDocTypes.push(docType);
    seqPrefixes.push(docType === "DO_INT" ? "SHI/DO-INT" : `SHI/${docType}`);
  }
  for (const docType of trdTypes) {
    seqCompanyIds.push(trdId);
    seqDocTypes.push(docType);
    seqPrefixes.push(docType === "DO_CUST" ? "TRD/DO" : `TRD/${docType}`);
  }
  await pool.query(
    `INSERT INTO company_sequences (company_id, doc_type, prefix, fiscal_year, next_number, padding)
     SELECT u.company_id, u.doc_type, u.prefix, $4, 1, 4
     FROM UNNEST($1::int[], $2::text[], $3::text[]) AS u(company_id, doc_type, prefix)
     WHERE NOT EXISTS (
       SELECT 1 FROM company_sequences cs
       WHERE cs.company_id = u.company_id
         AND cs.doc_type = u.doc_type
         AND cs.fiscal_year = $4
     )`,
    [seqCompanyIds, seqDocTypes, seqPrefixes, year]
  );
  const companyTables = [
    "sales_orders",
    "manufacturing_orders",
    "mo_material_moves",
    "purchase_orders",
    "client_material_receipts",
    "invoices",
    "chart_of_accounts",
    "boms",
    "bom_lines",
    "workspace_members",
    "external_integrations",
    "app_settings"
  ];
  await Promise.all([
    ...companyTables.map(
      (tbl) => pool.query(`UPDATE ${tbl} SET company_id = $1 WHERE user_id = $2 AND company_id IS NULL`, [
        shiId,
        workspaceOwnerId
      ])
    ),
    pool.query(
      `UPDATE stock_lots
       SET company_id = COALESCE(company_id, $1),
           physical_company_id = COALESCE(physical_company_id, $1),
           owner_company_id = COALESCE(owner_company_id, CASE WHEN warehouse_location = 'WH/Stock/Client-Consigned' THEN $2 ELSE $1 END),
           ownership_type = CASE WHEN warehouse_location = 'WH/Stock/Client-Consigned' THEN 'trading_owned' ELSE ownership_type END
       WHERE user_id = $3 AND (company_id IS NULL OR physical_company_id IS NULL)`,
      [shiId, trdId, workspaceOwnerId]
    ),
    pool.query(
      `UPDATE purchase_orders
       SET created_by_company_id = COALESCE(created_by_company_id, $1),
           buyer_company_id = COALESCE(buyer_company_id, company_id, $1),
           owner_company_id = COALESCE(owner_company_id, company_id, $1),
           physical_company_id = COALESCE(physical_company_id, $1)
       WHERE user_id = $2 AND (buyer_company_id IS NULL OR physical_company_id IS NULL)`,
      [shiId, workspaceOwnerId]
    ),
    pool.query(
      `INSERT INTO sales_order_lines (
         user_id, company_id, sales_order_id, line_order, line_type, product_id, bom_id,
         requires_manufacturing, description, uom, qty_ordered, unit_price, subtotal
       )
       SELECT
         so.user_id,
         COALESCE(so.company_id, $1),
         so.id,
         1,
         'product',
         so.product_id,
         so.bom_id,
         true,
         COALESCE(p.name, 'Produk Maklon'),
         COALESCE(p.uom, 'Unit'),
         so.qty_ordered,
         so.unit_price,
         so.total_amount
       FROM sales_orders so
       LEFT JOIN products p ON p.id = so.product_id
       WHERE so.user_id = $2
         AND NOT EXISTS (SELECT 1 FROM sales_order_lines sol WHERE sol.sales_order_id = so.id)`,
      [shiId, workspaceOwnerId]
    ),
    pool.query(
      `INSERT INTO purchase_order_lines (
         user_id, company_id, purchase_order_id, line_order, product_id,
         description, uom, qty_ordered, unit_cost, tax_rate, subtotal
       )
       SELECT
         po.user_id,
         COALESCE(po.buyer_company_id, po.company_id, $1),
         po.id,
         1,
         po.product_id,
         COALESCE(p.name, 'Item Pembelian / Maklon'),
         COALESCE(p.uom, 'Unit'),
         po.qty,
         po.unit_cost,
         0,
         po.total_cost
       FROM purchase_orders po
       LEFT JOIN products p ON p.id = po.product_id
       WHERE po.user_id = $2
         AND NOT EXISTS (SELECT 1 FROM purchase_order_lines pol WHERE pol.purchase_order_id = po.id)`,
      [shiId, workspaceOwnerId]
    )
  ]);
  const usersRes = await pool.query(
    `SELECT id, role, department, approval_status, allowed_modules_json
     FROM users
     WHERE (id = $1 OR workspace_owner_id = $1 OR workspace_owner_id IS NULL)
       AND approval_status = 'approved'`,
    [workspaceOwnerId]
  );
  await Promise.all(
    usersRes.rows.flatMap((u) => {
      const isAdm = u.role === "admin";
      const queries = [
        pool.query(
          `INSERT INTO user_companies (user_id, company_id, role, department, approval_level, allowed_modules_json, can_cross_company_finance, is_default, is_active)
           SELECT $1::int, $2::int, $3, $4, $5::int, $6, $7::boolean, true, true
           WHERE NOT EXISTS (
             SELECT 1 FROM user_companies uc WHERE uc.user_id = $1::int AND uc.company_id = $2::int
           )`,
          [
            u.id,
            shiId,
            u.role || "staff",
            u.department || "Operasional",
            isAdm ? 9 : 1,
            u.allowed_modules_json || "[]",
            isAdm
          ]
        )
      ];
      if (isAdm) {
        queries.push(
          pool.query(
            `INSERT INTO user_companies (user_id, company_id, role, department, approval_level, allowed_modules_json, can_cross_company_finance, is_default, is_active)
             SELECT $1::int, $2::int, 'admin', 'Administrator Multi-Company', 9, '["sales","invoicing","purchase","inventory","contacts","settings"]', true, false, true
             WHERE NOT EXISTS (
               SELECT 1 FROM user_companies uc WHERE uc.user_id = $1::int AND uc.company_id = $2::int
             )`,
            [u.id, trdId]
          )
        );
      }
      return queries;
    })
  );
}
async function runFastSchemaProbe() {
  const res = await pool.query(
    `SELECT
       (
         SELECT COUNT(*)::int FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public'
           AND c.relkind IN ('r', 'p')
           AND c.relname = ANY($1::text[])
       ) AS table_count,
       (
         SELECT COUNT(*)::int FROM pg_attribute a
         JOIN pg_class c ON c.oid = a.attrelid
         JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public'
           AND c.relkind IN ('r', 'p')
           AND a.attnum > 0
           AND NOT a.attisdropped
           AND (
             (c.relname = 'users' AND a.attname IN ('password_hash', 'approval_status')) OR
             (c.relname = 'sales_orders' AND a.attname IN ('company_id', 'trading_po_ref', 'so_scope', 'planning_status')) OR
             (c.relname = 'purchase_orders' AND a.attname IN ('source_sales_order_id', 'vendor_ref', 'delivery_location_code', 'shipping_address')) OR
             (c.relname = 'chart_of_accounts' AND a.attname = 'company_id') OR
             (c.relname = 'boms' AND a.attname IN ('version_status', 'is_active')) OR
             (c.relname = 'manufacturing_orders' AND a.attname IN ('bom_version_snapshot', 'waste_qty', 'auto_created_from_so')) OR
             (c.relname = 'purchase_requests' AND a.attname IN ('buyer_company_id', 'physical_company_id')) OR
             (c.relname = 'invoices' AND a.attname IN ('buyer_company_id', 'posted_at')) OR
             (c.relname = 'internal_warehouse_dos' AND a.attname = 'trading_sales_order_id')
           )
       ) AS col_count,
       (
         SELECT COUNT(*)::int FROM pg_attribute a
         JOIN pg_class c ON c.oid = a.attrelid
         JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public'
           AND c.relkind IN ('r', 'p')
           AND a.attnum > 0
           AND NOT a.attisdropped
           AND (
             (c.relname = 'invoices' AND a.attname IN ('amount_paid', 'residual_amount')) OR
             (c.relname = 'journal_entries' AND a.attname = 'total_debit') OR
             (c.relname = 'payments' AND a.attname = 'payment_method')
           )
       ) AS step7_col_count,
       (to_regclass('public.idx_perf_stock_lots_company_scope') IS NOT NULL) AS perf_ready`,
    [FAST_PROBE_TABLES]
  );
  const row = res.rows[0];
  return {
    allTablesPresent: (row?.table_count ?? 0) === FAST_PROBE_TABLES.length,
    allColumnsPresent: (row?.col_count ?? 0) === REQUIRED_SENTINEL_COLUMN_COUNT && (row?.step7_col_count ?? 0) === STEP7_SENTINEL_COLUMN_COUNT,
    perfReady: Boolean(row?.perf_ready)
  };
}
async function runFullDatabaseBootstrap() {
  const [tblRes, allColsRes] = await Promise.all([
    pool.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
    ),
    pool.query(
      `SELECT table_name, column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name IN ('users', 'sales_orders', 'purchase_orders', 'chart_of_accounts', 'boms', 'manufacturing_orders', 'purchase_requests', 'invoices', 'internal_warehouse_dos', 'journal_entries', 'payments')`
    )
  ]);
  const existing = new Set(tblRes.rows.map((r) => r.table_name));
  const hasMissing = REQUIRED_BASE_TABLES.some((t) => !existing.has(t));
  if (hasMissing) {
    await pool.query(BASE_SCHEMA_DDL);
  }
  const colMap = /* @__PURE__ */ new Map();
  for (const row of allColsRes.rows) {
    let s = colMap.get(row.table_name);
    if (!s) {
      s = /* @__PURE__ */ new Set();
      colMap.set(row.table_name, s);
    }
    s.add(row.column_name);
  }
  const userCols = colMap.get("users") ?? /* @__PURE__ */ new Set();
  if (!userCols.has("password_hash")) {
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT`);
  }
  if (!userCols.has("approval_status")) {
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'staff'`);
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'Menunggu Penempatan'`);
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'pending'`);
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS allowed_modules_json TEXT NOT NULL DEFAULT '[]'`);
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS workspace_owner_id INTEGER`);
  }
  const adminCheck = await pool.query(
    `SELECT id, workspace_owner_id FROM users WHERE role = 'admin' AND approval_status = 'approved' ORDER BY id ASC LIMIT 1`
  );
  let rootAdminId = adminCheck.rows.length > 0 ? adminCheck.rows[0].workspace_owner_id ?? adminCheck.rows[0].id : null;
  if (adminCheck.rows.length === 0) {
    const firstUser = await pool.query(
      `SELECT id FROM users ORDER BY id ASC LIMIT 1`
    );
    if (firstUser.rows.length > 0) {
      rootAdminId = firstUser.rows[0].id;
      await pool.query(
        `UPDATE users SET role = 'admin', department = 'Administrator', approval_status = 'approved', allowed_modules_json = '["sales","invoicing","purchase","inventory","manufacturing","quality","shopfloor","contacts","settings"]', workspace_owner_id = NULL WHERE id = $1`,
        [rootAdminId]
      );
    }
  }
  if (rootAdminId !== null) {
    await pool.query(
      `UPDATE users SET workspace_owner_id = $1 WHERE id <> $1 AND workspace_owner_id IS NULL`,
      [rootAdminId]
    );
  }
  await applyMultiCompanyMigrationSqlIfNeeded(
    existing,
    colMap.get("sales_orders") ?? /* @__PURE__ */ new Set(),
    colMap.get("purchase_orders") ?? /* @__PURE__ */ new Set(),
    colMap.get("chart_of_accounts") ?? /* @__PURE__ */ new Set(),
    colMap.get("boms") ?? /* @__PURE__ */ new Set(),
    colMap.get("manufacturing_orders") ?? /* @__PURE__ */ new Set(),
    colMap.get("purchase_requests") ?? /* @__PURE__ */ new Set(),
    colMap.get("invoices") ?? /* @__PURE__ */ new Set(),
    colMap.get("internal_warehouse_dos") ?? /* @__PURE__ */ new Set(),
    colMap.get("journal_entries") ?? /* @__PURE__ */ new Set(),
    colMap.get("payments") ?? /* @__PURE__ */ new Set()
  );
  if (multiCompanyReady && rootAdminId !== null) {
    await ensureMultiCompanyBaselineData(rootAdminId);
  }
  if (multiCompanyReady) {
    await applyPerfIndexesIfNeeded();
  }
}
async function ensureDatabaseTables(options) {
  if (schemaReady && !options?.full) return;
  if (options?.full) {
    await runFullDatabaseBootstrap();
    schemaReady = true;
    return;
  }
  if (!schemaPromise) {
    schemaPromise = (async () => {
      try {
        const probe = await runFastSchemaProbe();
        if (probe.allTablesPresent && probe.allColumnsPresent) {
          multiCompanyReady = true;
          multiCompanySchemaMessage = null;
          schemaReady = true;
          if (!probe.perfReady) {
            void applyPerfIndexesIfNeeded().catch(() => {
            });
          }
          return;
        }
      } catch {
      }
      await runFullDatabaseBootstrap();
      schemaReady = true;
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}
var import_promises, import_node_path, schemaReady, schemaPromise, multiCompanyReady, multiCompanySchemaMessage, ensuredBaselinePromises, BASE_SCHEMA_DDL, REQUIRED_BASE_TABLES, REQUIRED_MULTI_COMPANY_TABLES, FAST_PROBE_TABLES, REQUIRED_SENTINEL_COLUMN_COUNT, STEP7_SENTINEL_COLUMN_COUNT;
var init_bootstrap = __esm({
  "src/db/bootstrap.ts"() {
    import_promises = __toESM(require("node:fs/promises"), 1);
    import_node_path = __toESM(require("node:path"), 1);
    init_db();
    schemaReady = false;
    schemaPromise = null;
    multiCompanyReady = false;
    multiCompanySchemaMessage = null;
    ensuredBaselinePromises = /* @__PURE__ */ new Map();
    BASE_SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  display_name TEXT,
  password_hash TEXT,
  company_name TEXT NOT NULL DEFAULT 'PT. Sentra Herbal Internasional',
  role TEXT NOT NULL DEFAULT 'staff',
  department TEXT NOT NULL DEFAULT 'Menunggu Penempatan',
  approval_status TEXT NOT NULL DEFAULT 'pending',
  allowed_modules_json TEXT NOT NULL DEFAULT '[]',
  workspace_owner_id INTEGER,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  remember_device BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS partners (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  partner_type TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  city TEXT,
  bpom_reg_prefix TEXT,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  ownership TEXT NOT NULL,
  owner_partner_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
  uom TEXT NOT NULL,
  unit_cost INTEGER NOT NULL DEFAULT 0,
  sale_price INTEGER NOT NULL DEFAULT 0,
  min_stock NUMERIC(12, 2) NOT NULL DEFAULT '0',
  requires_lot BOOLEAN NOT NULL DEFAULT true,
  product_type TEXT NOT NULL DEFAULT 'goods',
  can_sell BOOLEAN NOT NULL DEFAULT true,
  can_purchase BOOLEAN NOT NULL DEFAULT true,
  invoice_policy TEXT NOT NULL DEFAULT 'ordered',
  track_inventory BOOLEAN NOT NULL DEFAULT true,
  sales_tax_rate INTEGER NOT NULL DEFAULT 12,
  purchase_tax_rate INTEGER NOT NULL DEFAULT 12,
  barcode TEXT,
  tags TEXT,
  internal_notes TEXT,
  sales_notes TEXT,
  purchase_notes TEXT,
  purchase_control_policy TEXT NOT NULL DEFAULT 'received',
  weight NUMERIC(10, 2) NOT NULL DEFAULT '0',
  volume NUMERIC(10, 2) NOT NULL DEFAULT '0',
  delivery_lead_days INTEGER NOT NULL DEFAULT 0,
  receipt_description TEXT,
  delivery_description TEXT,
  income_account TEXT,
  expense_account TEXT,
  efaktur_code TEXT NOT NULL DEFAULT '000000 - Barang',
  is_favorite BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_lots (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lot_number TEXT NOT NULL,
  warehouse_location TEXT NOT NULL,
  owner_partner_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
  qty_on_hand NUMERIC(12, 2) NOT NULL DEFAULT '0',
  qty_reserved NUMERIC(12, 2) NOT NULL DEFAULT '0',
  expiry_date TEXT,
  qc_status TEXT NOT NULL DEFAULT 'passed',
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS boms (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
  batch_size NUMERIC(12, 2) NOT NULL DEFAULT '100',
  dosage_form TEXT NOT NULL,
  bpom_status TEXT NOT NULL DEFAULT 'Terdaftar',
  maklon_fee_per_unit INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bom_lines (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bom_id INTEGER NOT NULL REFERENCES boms(id) ON DELETE CASCADE,
  component_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  qty_per_batch NUMERIC(12, 3) NOT NULL,
  supply_source TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sales_orders (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_number TEXT NOT NULL,
  client_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  bom_id INTEGER NOT NULL REFERENCES boms(id) ON DELETE CASCADE,
  qty_ordered NUMERIC(12, 2) NOT NULL,
  unit_price INTEGER NOT NULL,
  dp_percent INTEGER NOT NULL DEFAULT 50,
  dp_paid BOOLEAN NOT NULL DEFAULT false,
  total_amount INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'draft',
  order_date TEXT NOT NULL,
  commitment_date TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS manufacturing_orders (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mo_number TEXT NOT NULL,
  sales_order_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  bom_id INTEGER NOT NULL REFERENCES boms(id) ON DELETE CASCADE,
  client_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  qty_to_produce NUMERIC(12, 2) NOT NULL,
  qty_produced NUMERIC(12, 2) NOT NULL DEFAULT '0',
  batch_lot_number TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'material_check',
  material_status TEXT NOT NULL DEFAULT 'checking',
  qc_notes TEXT,
  scheduled_date TEXT NOT NULL,
  completed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mo_material_moves (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mo_id INTEGER NOT NULL REFERENCES manufacturing_orders(id) ON DELETE CASCADE,
  component_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  supply_source TEXT NOT NULL,
  qty_required NUMERIC(12, 3) NOT NULL,
  qty_available NUMERIC(12, 3) NOT NULL DEFAULT '0',
  qty_consumed NUMERIC(12, 3) NOT NULL DEFAULT '0',
  lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending'
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  po_number TEXT NOT NULL,
  supplier_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  source_mo_id INTEGER REFERENCES manufacturing_orders(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  qty NUMERIC(12, 2) NOT NULL,
  unit_cost INTEGER NOT NULL,
  total_cost INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'rfq',
  expected_date TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS client_material_receipts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receipt_number TEXT NOT NULL,
  client_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  source_mo_id INTEGER REFERENCES manufacturing_orders(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  qty_expected NUMERIC(12, 2) NOT NULL,
  qty_received NUMERIC(12, 2) NOT NULL DEFAULT '0',
  lot_number TEXT,
  expiry_date TEXT,
  state TEXT NOT NULL DEFAULT 'waiting_client',
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  move_type TEXT NOT NULL,
  partner_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  sales_order_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL,
  purchase_order_id INTEGER REFERENCES purchase_orders(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  amount INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'draft',
  due_date TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_settings (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  company_phone TEXT,
  company_email TEXT,
  company_address TEXT,
  bpom_facility_code TEXT DEFAULT 'CPOBAB-ID-2026',
  accent_color TEXT NOT NULL DEFAULT '#2E7D32',
  ui_density TEXT NOT NULL DEFAULT 'compact',
  show_sales_summary BOOLEAN NOT NULL DEFAULT true,
  visible_apps_json TEXT NOT NULL DEFAULT '["sales","invoicing","purchase","inventory","manufacturing","shopfloor","contacts","settings"]',
  app_labels_json TEXT NOT NULL DEFAULT '{}',
  default_tax_rate INTEGER NOT NULL DEFAULT 11,
  default_dp_percent INTEGER NOT NULL DEFAULT 50,
  default_lead_days INTEGER NOT NULL DEFAULT 14,
  auto_trigger_mto BOOLEAN NOT NULL DEFAULT true,
  invoice_footer_note TEXT,
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workspace_members (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'sales',
  department TEXT NOT NULL DEFAULT 'Sales Maklon',
  is_active BOOLEAN NOT NULL DEFAULT true,
  allowed_modules_json TEXT NOT NULL DEFAULT '["sales","manufacturing","shopfloor","inventory","purchase","invoicing","contacts"]',
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS external_integrations (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'webhook',
  base_url TEXT NOT NULL,
  http_method TEXT NOT NULL DEFAULT 'POST',
  auth_type TEXT NOT NULL DEFAULT 'none',
  env_var_name TEXT,
  custom_header_name TEXT,
  custom_header_value TEXT,
  trigger_event TEXT NOT NULL DEFAULT 'manual',
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_test_status TEXT,
  last_tested_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chart_of_accounts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL,
  allow_reconcile BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);
`;
    REQUIRED_BASE_TABLES = [
      "users",
      "user_sessions",
      "partners",
      "products",
      "stock_lots",
      "boms",
      "bom_lines",
      "sales_orders",
      "manufacturing_orders",
      "mo_material_moves",
      "purchase_orders",
      "client_material_receipts",
      "invoices",
      "app_settings",
      "workspace_members",
      "external_integrations",
      "chart_of_accounts"
    ];
    REQUIRED_MULTI_COMPANY_TABLES = [
      "companies",
      "user_companies",
      "company_settings",
      "company_sequences",
      "intercompany_transactions",
      "sales_order_lines",
      "purchase_order_lines",
      "delivery_instructions",
      "internal_warehouse_dos",
      "customer_delivery_orders",
      "purchase_requests",
      "stock_moves"
    ];
    FAST_PROBE_TABLES = Array.from(
      /* @__PURE__ */ new Set([
        ...REQUIRED_BASE_TABLES,
        ...REQUIRED_MULTI_COMPANY_TABLES,
        "material_returns",
        "material_return_lines",
        "goods_receipts",
        "goods_receipt_lines",
        "qc_sorting_records",
        "reject_records",
        "vendor_returns",
        "vendor_return_lines",
        "invoice_lines",
        "journals",
        "tax_configurations",
        "fiscal_periods",
        "bank_accounts",
        "journal_entries",
        "journal_items",
        "payments",
        "company_accounting_configs"
      ])
    );
    REQUIRED_SENTINEL_COLUMN_COUNT = 21;
    STEP7_SENTINEL_COLUMN_COUNT = 4;
  }
});

// src/db/cache.ts
function invalidateSessionCacheByTokenHash(tokenHash) {
  sessionUserCache.delete(tokenHash);
}
function invalidateSessionCacheByUserId(userId) {
  sessionUserCache.deleteWhere((_k, val) => {
    const u = val?.user;
    return u?.id === userId;
  });
}
function invalidateAllSessionCaches() {
  sessionUserCache.clear();
}
function invalidateUserCompaniesCache(userId) {
  if (typeof userId === "number") {
    userCompaniesCache.deleteByPrefix(`${userId}:`);
  } else {
    userCompaniesCache.clear();
  }
}
function invalidateWorkspaceCompaniesCache(workspaceOwnerId) {
  if (typeof workspaceOwnerId === "number") {
    workspaceCompaniesCache.delete(String(workspaceOwnerId));
  } else {
    workspaceCompaniesCache.clear();
  }
}
function invalidateSettingsMasterCache(userId) {
  if (typeof userId === "number") {
    settingsMasterCache.deleteByPrefix(`${userId}:`);
  } else {
    settingsMasterCache.clear();
  }
}
function invalidateAllCompanyContextCaches(workspaceOwnerId) {
  invalidateUserCompaniesCache();
  invalidateWorkspaceCompaniesCache(workspaceOwnerId);
  invalidateSettingsMasterCache();
  invalidateAllSessionCaches();
}
var BoundedTtlCache, sessionUserCache, userCompaniesCache, workspaceCompaniesCache, warehouseMasterCache, settingsMasterCache;
var init_cache = __esm({
  "src/db/cache.ts"() {
    BoundedTtlCache = class {
      constructor(maxSize = 500) {
        this.store = /* @__PURE__ */ new Map();
        this.maxSize = maxSize;
      }
      get(key) {
        const entry = this.store.get(key);
        if (!entry) return void 0;
        if (Date.now() > entry.expiresAtMs) {
          this.store.delete(key);
          return void 0;
        }
        return entry.value;
      }
      set(key, value, ttlMs) {
        if (this.store.size >= this.maxSize && !this.store.has(key)) {
          const oldestKey = this.store.keys().next().value;
          if (oldestKey !== void 0) {
            this.store.delete(oldestKey);
          }
        }
        this.store.set(key, {
          value,
          expiresAtMs: Date.now() + ttlMs
        });
      }
      delete(key) {
        this.store.delete(key);
      }
      deleteByPrefix(prefix) {
        for (const key of this.store.keys()) {
          if (key.startsWith(prefix)) {
            this.store.delete(key);
          }
        }
      }
      deleteWhere(predicate) {
        for (const [key, entry] of this.store.entries()) {
          if (predicate(key, entry.value)) {
            this.store.delete(key);
          }
        }
      }
      clear() {
        this.store.clear();
      }
    };
    sessionUserCache = new BoundedTtlCache(500);
    userCompaniesCache = new BoundedTtlCache(500);
    workspaceCompaniesCache = new BoundedTtlCache(200);
    warehouseMasterCache = new BoundedTtlCache(200);
    settingsMasterCache = new BoundedTtlCache(300);
  }
});

// src/db/users.ts
function parseAllowedModules(rawJson, role) {
  if (role === "admin") {
    return [...ALL_ERP_MODULES];
  }
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    const allowedSet = new Set(ALL_ERP_MODULES);
    return Array.from(
      new Set(parsed.filter((item) => typeof item === "string" && allowedSet.has(item)))
    );
  } catch {
    return [];
  }
}
function toPublicUser(row) {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    companyName: row.companyName,
    role: row.role || "staff",
    department: row.department || "Menunggu Penempatan",
    approvalStatus: row.approvalStatus || "pending",
    allowedModules: row.approvalStatus === "approved" ? parseAllowedModules(row.allowedModulesJson, row.role) : [],
    workspaceOwnerId: row.workspaceOwnerId ?? null
  };
}
function normalizeEmail(rawEmail) {
  return rawEmail.trim().toLowerCase();
}
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
function hashPassword(password) {
  const salt = import_node_crypto.default.randomBytes(16).toString("hex");
  const derived = import_node_crypto.default.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = import_node_crypto.default.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return import_node_crypto.default.timingSafeEqual(derived, expected);
}
function hashSessionToken(token) {
  return import_node_crypto.default.createHash("sha256").update(token).digest("hex");
}
async function findUserByEmail(email) {
  const cleanEmail = normalizeEmail(email);
  const rows = await db.select().from(users).where(import_drizzle_orm3.sql`LOWER(${users.email}) = ${cleanEmail}`).orderBy((0, import_drizzle_orm3.desc)(users.id)).limit(1);
  return rows[0] ?? null;
}
async function findUserByUidOrEmail(uid, email) {
  if (email) {
    const byEmail = await findUserByEmail(email);
    if (byEmail) return byEmail;
  }
  const rows = await db.select().from(users).where((0, import_drizzle_orm3.eq)(users.uid, uid)).limit(1);
  return rows[0] ?? null;
}
async function resolveNewAccountPlacement() {
  const existingUsers = await db.select({
    id: users.id,
    role: users.role,
    approvalStatus: users.approvalStatus,
    workspaceOwnerId: users.workspaceOwnerId
  }).from(users).orderBy((0, import_drizzle_orm3.asc)(users.id)).limit(50);
  if (existingUsers.length === 0) {
    return {
      role: "admin",
      department: "Administrator",
      approvalStatus: "approved",
      allowedModulesJson: JSON.stringify(ALL_ERP_MODULES),
      workspaceOwnerId: null
    };
  }
  const primaryAdmin = existingUsers.find((u) => u.role === "admin" && u.approvalStatus === "approved") || existingUsers[0];
  const rootWorkspaceId = primaryAdmin.workspaceOwnerId ?? primaryAdmin.id;
  return {
    role: "staff",
    department: "Menunggu Penempatan",
    approvalStatus: "pending",
    allowedModulesJson: "[]",
    workspaceOwnerId: rootWorkspaceId
  };
}
async function registerLocalUser(input) {
  const cleanEmail = normalizeEmail(input.email || "");
  if (!isValidEmail(cleanEmail)) {
    throw new AuthFlowError("INVALID_EMAIL", 400, "Format alamat email tidak valid.");
  }
  const password = input.password || "";
  if (password.length < 6) {
    throw new AuthFlowError(
      "WEAK_PASSWORD",
      400,
      "Kata sandi terlalu pendek. Gunakan minimal 6 karakter."
    );
  }
  const cleanName = (input.displayName || "").trim().slice(0, 80);
  if (!cleanName) {
    throw new AuthFlowError("MISSING_NAME", 400, "Nama lengkap wajib diisi untuk mendaftar.");
  }
  const existing = await findUserByEmail(cleanEmail);
  if (existing) {
    throw new AuthFlowError(
      "EMAIL_ALREADY_EXISTS",
      409,
      "Email sudah terdaftar di database. Silakan masuk melalui halaman Login."
    );
  }
  const placement = await resolveNewAccountPlacement();
  const [created] = await db.insert(users).values({
    uid: `local:${import_node_crypto.default.randomUUID()}`,
    email: cleanEmail,
    displayName: cleanName,
    passwordHash: hashPassword(password),
    role: placement.role,
    department: placement.department,
    approvalStatus: placement.approvalStatus,
    allowedModulesJson: placement.allowedModulesJson,
    workspaceOwnerId: placement.workspaceOwnerId
  }).returning();
  return toPublicUser(created);
}
async function loginLocalUser(input) {
  const cleanEmail = normalizeEmail(input.email || "");
  if (!isValidEmail(cleanEmail)) {
    throw new AuthFlowError("INVALID_EMAIL", 400, "Format alamat email tidak valid.");
  }
  const password = input.password || "";
  if (!password) {
    throw new AuthFlowError("MISSING_PASSWORD", 400, "Kata sandi wajib diisi.");
  }
  const existing = await findUserByEmail(cleanEmail);
  if (!existing) {
    throw new AuthFlowError(
      "EMAIL_NOT_REGISTERED",
      404,
      "Email belum terdaftar di database. Silakan daftar akun terlebih dahulu."
    );
  }
  if (!existing.passwordHash) {
    throw new AuthFlowError(
      "GOOGLE_ONLY_ACCOUNT",
      400,
      "Akun ini sebelumnya dibuat melalui Google dan belum memiliki kata sandi. Silakan masuk dengan Google."
    );
  }
  if (!verifyPassword(password, existing.passwordHash)) {
    throw new AuthFlowError(
      "INVALID_PASSWORD",
      401,
      "Kata sandi yang Anda masukkan salah. Silakan periksa kembali."
    );
  }
  return toPublicUser(existing);
}
async function authenticateGoogleUser(input) {
  const cleanEmail = normalizeEmail(input.email || "");
  if (!isValidEmail(cleanEmail)) {
    throw new AuthFlowError("INVALID_EMAIL", 400, "Email akun Google tidak valid.");
  }
  const existing = await findUserByUidOrEmail(input.uid, cleanEmail);
  if (input.mode === "login") {
    if (!existing) {
      throw new AuthFlowError(
        "EMAIL_NOT_REGISTERED",
        404,
        "Email Google Anda belum terdaftar di database. Silakan daftar akun terlebih dahulu."
      );
    }
    return toPublicUser(existing);
  }
  if (existing) {
    throw new AuthFlowError(
      "EMAIL_ALREADY_EXISTS",
      409,
      "Email Google ini sudah terdaftar di database. Silakan masuk melalui halaman Login."
    );
  }
  const cleanName = (input.displayName || cleanEmail.split("@")[0]).trim().slice(0, 80);
  const placement = await resolveNewAccountPlacement();
  const [created] = await db.insert(users).values({
    uid: input.uid,
    email: cleanEmail,
    displayName: cleanName,
    passwordHash: null,
    role: placement.role,
    department: placement.department,
    approvalStatus: placement.approvalStatus,
    allowedModulesJson: placement.allowedModulesJson,
    workspaceOwnerId: placement.workspaceOwnerId
  }).returning();
  return toPublicUser(created);
}
async function createUserSession(userId, rememberDevice = true) {
  const token = import_node_crypto.default.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(token);
  const maxAgeSec = rememberDevice ? 30 * 24 * 60 * 60 : 12 * 60 * 60;
  const expiresAt = new Date(Date.now() + maxAgeSec * 1e3);
  let defaultCompanyId = null;
  if (isMultiCompanySchemaReady()) {
    const [uc] = await db.select({ companyId: userCompanies.companyId, isDefault: userCompanies.isDefault }).from(userCompanies).where((0, import_drizzle_orm3.and)((0, import_drizzle_orm3.eq)(userCompanies.userId, userId), (0, import_drizzle_orm3.eq)(userCompanies.isActive, true))).orderBy((0, import_drizzle_orm3.desc)(userCompanies.isDefault), (0, import_drizzle_orm3.asc)(userCompanies.companyId)).limit(1);
    defaultCompanyId = uc?.companyId ?? null;
  }
  await pool.query(
    isMultiCompanySchemaReady() ? `INSERT INTO user_sessions (user_id, token_hash, active_company_id, remember_device, expires_at) VALUES ($1, $2, $3, $4, $5)` : `INSERT INTO user_sessions (user_id, token_hash, remember_device, expires_at) VALUES ($1, $2, $3, $4)`,
    isMultiCompanySchemaReady() ? [userId, tokenHash, defaultCompanyId, rememberDevice, expiresAt] : [userId, tokenHash, rememberDevice, expiresAt]
  );
  return { token, expiresAt, maxAgeSec };
}
async function getUserBySessionToken(token) {
  if (!token || token.length < 32) return null;
  const tokenHash = hashSessionToken(token);
  const cached = sessionUserCache.get(tokenHash);
  if (cached && cached.sessionExpiresAtMs > Date.now()) {
    const cachedUser = cached.user;
    return {
      ...cachedUser,
      allowedModules: [...cachedUser.allowedModules]
    };
  }
  const selectFields = {
    id: users.id,
    uid: users.uid,
    email: users.email,
    displayName: users.displayName,
    companyName: users.companyName,
    role: users.role,
    department: users.department,
    approvalStatus: users.approvalStatus,
    allowedModulesJson: users.allowedModulesJson,
    workspaceOwnerId: users.workspaceOwnerId,
    sessionExpiresAt: userSessions.expiresAt,
    ...isMultiCompanySchemaReady() ? { activeCompanyId: userSessions.activeCompanyId } : {}
  };
  const rows = await db.select(selectFields).from(userSessions).innerJoin(users, (0, import_drizzle_orm3.eq)(userSessions.userId, users.id)).where((0, import_drizzle_orm3.and)((0, import_drizzle_orm3.eq)(userSessions.tokenHash, tokenHash), (0, import_drizzle_orm3.gt)(userSessions.expiresAt, /* @__PURE__ */ new Date()))).limit(1);
  if (!rows[0]) return null;
  const row = rows[0];
  const publicUser = {
    id: row.id,
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    companyName: row.companyName,
    role: row.role || "staff",
    department: row.department || "Menunggu Penempatan",
    approvalStatus: row.approvalStatus || "pending",
    allowedModules: row.approvalStatus === "approved" ? parseAllowedModules(row.allowedModulesJson, row.role) : [],
    workspaceOwnerId: row.workspaceOwnerId ?? null,
    sessionActiveCompanyId: row.activeCompanyId ?? null
  };
  const sessionExpiresAtMs = row.sessionExpiresAt ? new Date(row.sessionExpiresAt).getTime() : Date.now() + 15e3;
  sessionUserCache.set(
    tokenHash,
    { user: publicUser, sessionExpiresAtMs },
    Math.min(15e3, Math.max(1e3, sessionExpiresAtMs - Date.now()))
  );
  return {
    ...publicUser,
    allowedModules: [...publicUser.allowedModules]
  };
}
async function deleteSessionByToken(token) {
  if (!token) return;
  const tokenHash = hashSessionToken(token);
  invalidateSessionCacheByTokenHash(tokenHash);
  await db.delete(userSessions).where((0, import_drizzle_orm3.eq)(userSessions.tokenHash, tokenHash));
}
async function listCompanyUsers(workspaceOwnerId) {
  const rows = await db.select().from(users).where(
    (0, import_drizzle_orm3.or)(
      (0, import_drizzle_orm3.eq)(users.id, workspaceOwnerId),
      (0, import_drizzle_orm3.eq)(users.workspaceOwnerId, workspaceOwnerId),
      (0, import_drizzle_orm3.isNull)(users.workspaceOwnerId)
    )
  ).orderBy((0, import_drizzle_orm3.asc)(users.id));
  return rows.map((row) => ({
    ...toPublicUser(row),
    createdAt: row.createdAt ?? null
  }));
}
async function updateUserAccess(adminUser, targetUserId, input) {
  if (adminUser.role !== "admin" || adminUser.approvalStatus !== "approved") {
    throw new AuthFlowError(
      "ADMIN_REQUIRED",
      403,
      "Hanya Administrator yang dapat mengatur hak akses pengguna."
    );
  }
  if (targetUserId === adminUser.id) {
    throw new AuthFlowError(
      "CANNOT_MODIFY_SELF",
      400,
      "Anda tidak dapat mengubah status persetujuan akun Administrator Anda sendiri."
    );
  }
  const workspaceId = adminUser.workspaceOwnerId ?? adminUser.id;
  const [target] = await db.select().from(users).where(
    (0, import_drizzle_orm3.and)(
      (0, import_drizzle_orm3.eq)(users.id, targetUserId),
      (0, import_drizzle_orm3.or)(
        (0, import_drizzle_orm3.eq)(users.id, workspaceId),
        (0, import_drizzle_orm3.eq)(users.workspaceOwnerId, workspaceId),
        (0, import_drizzle_orm3.isNull)(users.workspaceOwnerId)
      )
    )
  ).limit(1);
  if (!target) {
    throw new AuthFlowError("USER_NOT_FOUND", 404, "Akun pengguna tidak ditemukan.");
  }
  const validStatuses = ["approved", "pending", "rejected"];
  if (!validStatuses.includes(input.approvalStatus)) {
    throw new AuthFlowError("INVALID_STATUS", 400, "Status persetujuan tidak valid.");
  }
  const validRoles = [
    "admin",
    "sales",
    "purchasing",
    "manufacturing",
    "production_leader",
    "warehouse",
    "accounting",
    "qc",
    "staff"
  ];
  if (!validRoles.includes(input.role)) {
    throw new AuthFlowError("INVALID_ROLE", 400, "Role / jabatan tidak valid.");
  }
  const allowedSet = new Set(ALL_ERP_MODULES);
  const filteredModules = Array.isArray(input.allowedModules) ? Array.from(
    new Set(
      input.allowedModules.filter(
        (m) => typeof m === "string" && allowedSet.has(m)
      )
    )
  ) : [];
  const effectiveModules = input.approvalStatus !== "approved" ? [] : input.role === "admin" ? [...ALL_ERP_MODULES] : filteredModules;
  if (input.approvalStatus === "approved" && effectiveModules.length === 0) {
    throw new AuthFlowError(
      "MODULES_REQUIRED",
      400,
      "Pilih minimal satu modul sesuai job desk sebelum menyetujui akun ini."
    );
  }
  const cleanDept = (input.department || "").trim().slice(0, 60) || (input.approvalStatus === "approved" ? "Operasional" : "Menunggu Penempatan");
  const [updated] = await db.update(users).set({
    approvalStatus: input.approvalStatus,
    role: input.role,
    department: cleanDept,
    allowedModulesJson: JSON.stringify(effectiveModules),
    workspaceOwnerId: target.id === workspaceId ? null : workspaceId
  }).where((0, import_drizzle_orm3.eq)(users.id, targetUserId)).returning();
  if (isMultiCompanySchemaReady()) {
    const [shiCompany] = await db.select({ id: companies.id }).from(companies).where(
      (0, import_drizzle_orm3.and)(
        (0, import_drizzle_orm3.eq)(companies.code, "SHI"),
        (0, import_drizzle_orm3.or)((0, import_drizzle_orm3.eq)(companies.workspaceOwnerId, workspaceId), (0, import_drizzle_orm3.isNull)(companies.workspaceOwnerId))
      )
    ).limit(1);
    if (shiCompany) {
      if (input.approvalStatus === "approved") {
        const [existingUc] = await db.select({ id: userCompanies.id }).from(userCompanies).where(
          (0, import_drizzle_orm3.and)(
            (0, import_drizzle_orm3.eq)(userCompanies.userId, targetUserId),
            (0, import_drizzle_orm3.eq)(userCompanies.companyId, shiCompany.id)
          )
        ).limit(1);
        if (existingUc) {
          await db.update(userCompanies).set({
            role: input.role,
            department: cleanDept,
            approvalLevel: input.role === "admin" ? 9 : 1,
            allowedModulesJson: JSON.stringify(effectiveModules),
            isActive: true
          }).where((0, import_drizzle_orm3.eq)(userCompanies.id, existingUc.id));
        } else {
          await db.insert(userCompanies).values({
            userId: targetUserId,
            companyId: shiCompany.id,
            role: input.role,
            department: cleanDept,
            approvalLevel: input.role === "admin" ? 9 : 1,
            allowedModulesJson: JSON.stringify(effectiveModules),
            isDefault: true,
            isActive: true
          });
        }
      } else {
        await db.update(userCompanies).set({ isActive: false }).where((0, import_drizzle_orm3.eq)(userCompanies.userId, targetUserId));
      }
    }
  }
  if (isMultiCompanySchemaReady()) {
    try {
      await db.insert(auditLogs).values({
        companyId: adminUser.activeCompanyId ?? null,
        userId: adminUser.id,
        action: input.approvalStatus === "approved" ? "approve_user" : input.approvalStatus === "rejected" ? "reject_user" : "update_user_access",
        entityType: "user",
        entityId: targetUserId,
        summary: `Mengubah status user ${updated.email} menjadi ${input.approvalStatus} (role: ${input.role})`,
        beforeJson: JSON.stringify({
          approvalStatus: target.approvalStatus,
          role: target.role,
          department: target.department
        }),
        afterJson: JSON.stringify({
          approvalStatus: updated.approvalStatus,
          role: updated.role,
          department: updated.department,
          allowedModules: effectiveModules
        })
      });
    } catch (err) {
      console.warn("Non-blocking user access audit log warning:", err);
    }
  }
  invalidateSessionCacheByUserId(targetUserId);
  invalidateUserCompaniesCache(targetUserId);
  return {
    ...toPublicUser(updated),
    createdAt: updated.createdAt ?? null
  };
}
async function deleteCompanyUser(adminUser, targetUserId) {
  if (adminUser.role !== "admin" || adminUser.approvalStatus !== "approved") {
    throw new AuthFlowError(
      "ADMIN_REQUIRED",
      403,
      "Hanya Administrator yang dapat menghapus akun pengguna."
    );
  }
  const workspaceId = adminUser.workspaceOwnerId ?? adminUser.id;
  if (targetUserId === adminUser.id || targetUserId === workspaceId) {
    throw new AuthFlowError(
      "CANNOT_DELETE_ADMIN",
      400,
      "Akun Administrator utama atau akun sendiri tidak dapat dihapus."
    );
  }
  const [deleted] = await db.delete(users).where(
    (0, import_drizzle_orm3.and)(
      (0, import_drizzle_orm3.eq)(users.id, targetUserId),
      (0, import_drizzle_orm3.or)((0, import_drizzle_orm3.eq)(users.workspaceOwnerId, workspaceId), (0, import_drizzle_orm3.isNull)(users.workspaceOwnerId))
    )
  ).returning();
  if (!deleted) {
    throw new AuthFlowError("USER_NOT_FOUND", 404, "Akun pengguna tidak ditemukan.");
  }
  if (isMultiCompanySchemaReady()) {
    try {
      await db.insert(auditLogs).values({
        companyId: adminUser.activeCompanyId ?? null,
        userId: adminUser.id,
        action: "delete_user",
        entityType: "user",
        entityId: targetUserId,
        summary: `Menghapus akun pengguna ${deleted.email} (${deleted.displayName})`,
        beforeJson: JSON.stringify({
          email: deleted.email,
          role: deleted.role,
          approvalStatus: deleted.approvalStatus
        })
      });
    } catch (err) {
      console.warn("Non-blocking user delete audit log warning:", err);
    }
  }
  invalidateSessionCacheByUserId(targetUserId);
  invalidateUserCompaniesCache(targetUserId);
  return toPublicUser(deleted);
}
var import_node_crypto, import_drizzle_orm3, ALL_ERP_MODULES, AuthFlowError;
var init_users = __esm({
  "src/db/users.ts"() {
    import_node_crypto = __toESM(require("node:crypto"), 1);
    import_drizzle_orm3 = require("drizzle-orm");
    init_db();
    init_schema();
    init_bootstrap();
    init_cache();
    ALL_ERP_MODULES = [
      "sales",
      "invoicing",
      "purchase",
      "inventory",
      "manufacturing",
      "quality",
      "shopfloor",
      "contacts",
      "settings"
    ];
    AuthFlowError = class extends Error {
      constructor(code, status, message) {
        super(message);
        this.code = code;
        this.status = status;
      }
    };
  }
});

// src/db/legacyColumns.ts
function normalizeLegacyPartner(row) {
  return {
    ...row,
    companyId: null,
    isShared: true,
    isTradingEntity: false,
    linkedCompanyId: null,
    address: null,
    npwp: null
  };
}
function normalizeLegacyProduct(row) {
  return {
    ...row,
    companyId: null,
    isShared: true,
    ownerCompanyId: null
  };
}
function normalizeLegacyStockLot(row) {
  return {
    ...row,
    companyId: null,
    physicalCompanyId: null,
    ownerCompanyId: null,
    ownershipType: row.warehouseLocation === "WH/Stock/Client-Consigned" ? "customer_owned" : "shi_owned",
    warehouseId: null,
    locationId: null,
    stockStatus: row.qcStatus === "rejected" ? "rejected" : "available",
    sourceGrId: null,
    rejectSource: null
  };
}
function normalizeLegacyBom(row) {
  return {
    ...row,
    companyId: null,
    isShared: true,
    version: "v1.0",
    versionStatus: "active",
    isActive: true,
    parentBomId: null,
    activatedAt: row.createdAt ?? null,
    activatedByUserId: null
  };
}
function normalizeLegacyBomLine(row) {
  return {
    ...row,
    companyId: null,
    allowancePct: "0.00",
    notes: null
  };
}
function normalizeLegacySalesOrder(row) {
  return {
    ...row,
    companyId: null,
    tradingCompanyId: null,
    finalCustomerId: null,
    tradingPoRef: null,
    customerOrderRef: null,
    sourceIntercompanyPoId: null,
    soScope: "shi_maklon_service",
    planningStatus: "not_started",
    deliveryStatus: "nothing",
    invoiceStatus: "no",
    expiryDate: null,
    quotationSentAt: null,
    paymentTerm: null,
    shippingPolicy: "asap",
    salespersonUserId: null
  };
}
function normalizeLegacyMo(row) {
  return {
    ...row,
    companyId: null,
    ownerCompanyId: null,
    salesOrderLineId: null,
    splitSequence: 1,
    bomVersionSnapshot: "v1.0",
    bomBatchSizeSnapshot: null,
    rejectQty: "0.00",
    wasteQty: "0.00",
    yieldPercent: null,
    validatedByUserId: null,
    validatedAt: null,
    planningNotes: null,
    autoCreatedFromSo: false
  };
}
function normalizeLegacyMoMove(row) {
  return {
    ...row,
    companyId: null,
    ownerCompanyId: null,
    qtyReserved: "0.000",
    qtyPicked: "0.000",
    qtyReturned: "0.000"
  };
}
function normalizeLegacyPo(row) {
  return {
    ...row,
    companyId: null,
    createdByUserId: null,
    createdByCompanyId: null,
    buyerCompanyId: null,
    ownerCompanyId: null,
    physicalCompanyId: null,
    poScope: "trading_procurement",
    intercompanyTargetCompanyId: null,
    sourcePrIdsJson: null,
    sourceSalesOrderId: null,
    deliveryWarehouseId: null,
    deliveryLocationCode: null,
    shippingAddress: null,
    vendorRef: null,
    notes: null
  };
}
function normalizeLegacyCmr(row) {
  return {
    ...row,
    companyId: null,
    ownerCompanyId: null
  };
}
function normalizeLegacyInvoice(row) {
  return {
    ...row,
    companyId: null,
    buyerCompanyId: null,
    physicalCompanyId: null,
    shippingAddress: null,
    invoiceScope: row.moveType === "in_bill" || row.moveType === "in_refund" ? "shi_vendor_bill" : "shi_maklon_service",
    internalWarehouseDoId: null,
    customerDoId: null,
    intercompanyTxId: null,
    journalId: null,
    journalEntryId: null,
    reversalEntryId: null,
    tradingPoRef: null,
    taxAmount: 0,
    amountPaid: row.state === "paid" ? row.amount : 0,
    residualAmount: row.state === "paid" || row.state === "cancelled" ? 0 : row.amount,
    paymentTerm: null,
    postedAt: null,
    createdByUserId: null,
    validatedByUserId: null
  };
}
function normalizeLegacyAppSettings(row) {
  return {
    ...row,
    companyId: null
  };
}
function normalizeLegacyWorkspaceMember(row) {
  return {
    ...row,
    companyId: null
  };
}
function normalizeLegacyExternalIntegration(row) {
  return {
    ...row,
    companyId: null
  };
}
function normalizeLegacyCoa(row) {
  return {
    ...row,
    companyId: null
  };
}
var LEGACY_PARTNER_COLS, LEGACY_PRODUCT_COLS, LEGACY_STOCK_LOT_COLS, LEGACY_BOM_COLS, LEGACY_BOM_LINE_COLS, LEGACY_SALES_ORDER_COLS, LEGACY_MO_COLS, LEGACY_MO_MOVE_COLS, LEGACY_PO_COLS, LEGACY_CMR_COLS, LEGACY_INVOICE_COLS, LEGACY_APP_SETTINGS_COLS, LEGACY_WORKSPACE_MEMBER_COLS, LEGACY_EXTERNAL_INTEGRATION_COLS, LEGACY_COA_COLS;
var init_legacyColumns = __esm({
  "src/db/legacyColumns.ts"() {
    init_schema();
    LEGACY_PARTNER_COLS = {
      id: partners.id,
      userId: partners.userId,
      name: partners.name,
      partnerType: partners.partnerType,
      phone: partners.phone,
      email: partners.email,
      city: partners.city,
      bpomRegPrefix: partners.bpomRegPrefix,
      notes: partners.notes,
      createdAt: partners.createdAt
    };
    LEGACY_PRODUCT_COLS = {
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
      createdAt: products.createdAt
    };
    LEGACY_STOCK_LOT_COLS = {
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
      createdAt: stockLots.createdAt
    };
    LEGACY_BOM_COLS = {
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
      createdAt: boms.createdAt
    };
    LEGACY_BOM_LINE_COLS = {
      id: bomLines.id,
      userId: bomLines.userId,
      bomId: bomLines.bomId,
      componentId: bomLines.componentId,
      qtyPerBatch: bomLines.qtyPerBatch,
      supplySource: bomLines.supplySource
    };
    LEGACY_SALES_ORDER_COLS = {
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
      createdAt: salesOrders.createdAt
    };
    LEGACY_MO_COLS = {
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
      createdAt: manufacturingOrders.createdAt
    };
    LEGACY_MO_MOVE_COLS = {
      id: moMaterialMoves.id,
      userId: moMaterialMoves.userId,
      moId: moMaterialMoves.moId,
      componentId: moMaterialMoves.componentId,
      supplySource: moMaterialMoves.supplySource,
      qtyRequired: moMaterialMoves.qtyRequired,
      qtyAvailable: moMaterialMoves.qtyAvailable,
      qtyConsumed: moMaterialMoves.qtyConsumed,
      lotId: moMaterialMoves.lotId,
      status: moMaterialMoves.status
    };
    LEGACY_PO_COLS = {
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
      createdAt: purchaseOrders.createdAt
    };
    LEGACY_CMR_COLS = {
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
      createdAt: clientMaterialReceipts.createdAt
    };
    LEGACY_INVOICE_COLS = {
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
      createdAt: invoices.createdAt
    };
    LEGACY_APP_SETTINGS_COLS = {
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
      updatedAt: appSettings.updatedAt
    };
    LEGACY_WORKSPACE_MEMBER_COLS = {
      id: workspaceMembers.id,
      userId: workspaceMembers.userId,
      fullName: workspaceMembers.fullName,
      email: workspaceMembers.email,
      role: workspaceMembers.role,
      department: workspaceMembers.department,
      isActive: workspaceMembers.isActive,
      allowedModulesJson: workspaceMembers.allowedModulesJson,
      createdAt: workspaceMembers.createdAt
    };
    LEGACY_EXTERNAL_INTEGRATION_COLS = {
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
      createdAt: externalIntegrations.createdAt
    };
    LEGACY_COA_COLS = {
      id: chartOfAccounts.id,
      userId: chartOfAccounts.userId,
      code: chartOfAccounts.code,
      name: chartOfAccounts.name,
      accountType: chartOfAccounts.accountType,
      allowReconcile: chartOfAccounts.allowReconcile,
      createdAt: chartOfAccounts.createdAt
    };
  }
});

// src/db/coa.ts
function normalizeCompanyIds(companyScope) {
  if (Array.isArray(companyScope)) {
    return Array.from(new Set(companyScope.filter((id) => Number.isInteger(id) && id > 0)));
  }
  if (typeof companyScope === "number" && Number.isInteger(companyScope) && companyScope > 0) {
    return [companyScope];
  }
  return [];
}
function coaScopeWhere(userId, companyScope) {
  const ids = normalizeCompanyIds(companyScope);
  if (isMultiCompanySchemaReady() && ids.length > 0) {
    return ids.length === 1 ? (0, import_drizzle_orm4.and)((0, import_drizzle_orm4.eq)(chartOfAccounts.userId, userId), (0, import_drizzle_orm4.eq)(chartOfAccounts.companyId, ids[0])) : (0, import_drizzle_orm4.and)((0, import_drizzle_orm4.eq)(chartOfAccounts.userId, userId), (0, import_drizzle_orm4.inArray)(chartOfAccounts.companyId, ids));
  }
  return (0, import_drizzle_orm4.eq)(chartOfAccounts.userId, userId);
}
async function ensureDefaultChartOfAccounts(userId, companyId, txOrDb = db) {
  const mcReady = isMultiCompanySchemaReady();
  const scopedWhere = mcReady && companyId ? (0, import_drizzle_orm4.eq)(chartOfAccounts.companyId, companyId) : (0, import_drizzle_orm4.eq)(chartOfAccounts.userId, userId);
  const existing = await txOrDb.select({ code: chartOfAccounts.code }).from(chartOfAccounts).where(scopedWhere);
  if (existing.length === 0) {
    await txOrDb.insert(chartOfAccounts).values(
      DEFAULT_INDONESIAN_COA.map((acc) => ({
        userId,
        ...mcReady && companyId ? { companyId } : {},
        code: acc.code,
        name: acc.name,
        accountType: acc.accountType,
        allowReconcile: acc.allowReconcile
      }))
    );
    return;
  }
  const existingCodes = new Set(existing.map((r) => r.code));
  const criticalCodes = /* @__PURE__ */ new Set([
    "11110001",
    "11120004",
    "11210010",
    "11210015",
    "11210030",
    "11300180",
    "11300210",
    "21110010",
    "21110025",
    "21210010",
    "41100010",
    "41100020",
    "51100010",
    "61600010"
  ]);
  const missing = DEFAULT_INDONESIAN_COA.filter(
    (acc) => criticalCodes.has(acc.code) && !existingCodes.has(acc.code)
  );
  if (missing.length > 0) {
    await txOrDb.insert(chartOfAccounts).values(
      missing.map((acc) => ({
        userId,
        ...mcReady && companyId ? { companyId } : {},
        code: acc.code,
        name: acc.name,
        accountType: acc.accountType,
        allowReconcile: acc.allowReconcile
      }))
    );
  }
}
async function ensureCompanyAccountingDefaults(txOrDb, userId, companyId, companyCode, companyRole = "trading") {
  await ensureDefaultChartOfAccounts(userId, companyId, txOrDb);
  const coaRows = await txOrDb.select().from(chartOfAccounts).where((0, import_drizzle_orm4.eq)(chartOfAccounts.companyId, companyId)).orderBy((0, import_drizzle_orm4.asc)(chartOfAccounts.code), (0, import_drizzle_orm4.asc)(chartOfAccounts.id));
  const byCode = new Map(coaRows.map((a) => [a.code, a.id]));
  const pick = (...codes) => {
    for (const c of codes) {
      const id = byCode.get(c);
      if (id) return id;
    }
    return null;
  };
  const cshId = pick("11110001", "11110010");
  const bnkId = pick("11120004", "11120001");
  const arId = pick("11210010");
  const arIcId = pick("11210015", "11210010");
  const ppnInId = pick("11210030");
  const clrId = pick("11300210", "11300180");
  const apId = pick("21110010", "21110020");
  const apIcId = pick("21110025", "21110010");
  const ppnOutId = pick("21210010");
  const maklonRevId = pick("41100010");
  const salesRevId = pick("41100020", "41100010");
  const cogsId = pick("51100010");
  const expId = pick("61600010", "61300010");
  const existingJournals = await txOrDb.select().from(journals).where((0, import_drizzle_orm4.eq)(journals.companyId, companyId));
  const jrnByCode = new Set(existingJournals.map((j) => j.code));
  const defaultJournals = [
    {
      code: "SAL",
      name: `Jurnal Penjualan (${companyCode})`,
      journalType: "sales",
      defaultAccountId: companyRole === "manufacturer_maklon" ? maklonRevId : salesRevId
    },
    {
      code: "PUR",
      name: `Jurnal Pembelian (${companyCode})`,
      journalType: "purchase",
      defaultAccountId: clrId
    },
    {
      code: "BNK1",
      name: `Bank Operasional (${companyCode})`,
      journalType: "bank",
      defaultAccountId: bnkId
    },
    {
      code: "CSH1",
      name: `Kas Tunai (${companyCode})`,
      journalType: "cash",
      defaultAccountId: cshId
    },
    {
      code: "MISC",
      name: `Jurnal Memorial & Penyesuaian (${companyCode})`,
      journalType: "general",
      defaultAccountId: null
    },
    {
      code: "INV",
      name: `Penilaian Persediaan (${companyCode})`,
      journalType: "inventory",
      defaultAccountId: clrId
    }
  ];
  const missingJournals = defaultJournals.filter((j) => !jrnByCode.has(j.code));
  if (missingJournals.length > 0) {
    await txOrDb.insert(journals).values(
      missingJournals.map((j) => ({
        companyId,
        code: j.code,
        name: j.name,
        journalType: j.journalType,
        defaultAccountId: j.defaultAccountId,
        isActive: true
      }))
    );
  }
  const allJournals = missingJournals.length > 0 ? await txOrDb.select().from(journals).where((0, import_drizzle_orm4.eq)(journals.companyId, companyId)) : existingJournals;
  const existingTaxes = await txOrDb.select().from(taxConfigurations).where((0, import_drizzle_orm4.eq)(taxConfigurations.companyId, companyId));
  const taxCodes = new Set(existingTaxes.map((t) => t.code));
  const defaultTaxes = [
    {
      code: "PPN-OUT-11",
      name: "PPN Keluaran 11%",
      taxScope: "sales",
      rate: "11.00",
      taxAccountId: ppnOutId
    },
    {
      code: "PPN-IN-11",
      name: "PPN Masukan 11%",
      taxScope: "purchase",
      rate: "11.00",
      taxAccountId: ppnInId
    },
    {
      code: "PPN-0",
      name: "Bebas PPN (0%)",
      taxScope: "sales",
      rate: "0.00",
      taxAccountId: null
    }
  ];
  const missingTaxes = defaultTaxes.filter((t) => !taxCodes.has(t.code));
  if (missingTaxes.length > 0) {
    await txOrDb.insert(taxConfigurations).values(
      missingTaxes.map((t) => ({
        companyId,
        code: t.code,
        name: t.name,
        taxScope: t.taxScope,
        rate: t.rate,
        taxAccountId: t.taxAccountId,
        isActive: true
      }))
    );
  }
  const existingBanks = await txOrDb.select({ id: bankAccounts.id }).from(bankAccounts).where((0, import_drizzle_orm4.eq)(bankAccounts.companyId, companyId)).limit(1);
  if (existingBanks.length === 0) {
    const bnkJournal = allJournals.find((j) => j.code === "BNK1") || allJournals.find((j) => j.journalType === "bank");
    await txOrDb.insert(bankAccounts).values({
      companyId,
      accountName: `Rekening Operasional ${companyCode}`,
      bankName: "Bank BCA",
      accountNumber: `880-${String(companyId).padStart(4, "0")}-001`,
      coaAccountId: bnkId,
      journalId: bnkJournal?.id ?? null,
      isActive: true
    });
  }
  const yr = (/* @__PURE__ */ new Date()).getFullYear();
  const existingPeriods = await txOrDb.select({ month: fiscalPeriods.month }).from(fiscalPeriods).where((0, import_drizzle_orm4.and)((0, import_drizzle_orm4.eq)(fiscalPeriods.companyId, companyId), (0, import_drizzle_orm4.eq)(fiscalPeriods.year, yr)));
  const existingMonths = new Set(existingPeriods.map((p) => p.month));
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const missingPeriods = [];
  for (let m = 1; m <= 12; m++) {
    if (!existingMonths.has(m)) {
      const mm = String(m).padStart(2, "0");
      const lastDay = new Date(yr, m, 0).getDate();
      missingPeriods.push({
        companyId,
        name: `${monthNames[m - 1]} ${yr}`,
        year: yr,
        month: m,
        startDate: `${yr}-${mm}-01`,
        endDate: `${yr}-${mm}-${String(lastDay).padStart(2, "0")}`,
        status: "open"
      });
    }
  }
  if (missingPeriods.length > 0) {
    await txOrDb.insert(fiscalPeriods).values(missingPeriods);
  }
  const [existingCfg] = await txOrDb.select().from(companyAccountingConfigs).where((0, import_drizzle_orm4.eq)(companyAccountingConfigs.companyId, companyId)).limit(1);
  if (!existingCfg) {
    const [createdCfg] = await txOrDb.insert(companyAccountingConfigs).values({
      companyId,
      arAccountId: arId,
      arIntercompanyAccountId: arIcId,
      apAccountId: apId,
      apIntercompanyAccountId: apIcId,
      salesRevenueAccountId: salesRevId,
      maklonRevenueAccountId: maklonRevId,
      inventoryClearingAccountId: clrId,
      expenseDefaultAccountId: expId,
      ppnOutAccountId: ppnOutId,
      ppnInAccountId: ppnInId,
      bankDefaultAccountId: bnkId,
      cashDefaultAccountId: cshId,
      cogsAccountId: cogsId
    }).returning();
    return { config: createdCfg, journals: allJournals, accounts: coaRows };
  }
  return { config: existingCfg, journals: allJournals, accounts: coaRows };
}
async function listChartOfAccounts(userId, companyScope) {
  const mcReady = isMultiCompanySchemaReady();
  const ids = normalizeCompanyIds(companyScope);
  const whereClause = coaScopeWhere(userId, ids);
  const selectCoa = async () => mcReady ? db.select().from(chartOfAccounts).where(whereClause).orderBy((0, import_drizzle_orm4.asc)(chartOfAccounts.code), (0, import_drizzle_orm4.asc)(chartOfAccounts.id)) : (await db.select(LEGACY_COA_COLS).from(chartOfAccounts).where(whereClause).orderBy((0, import_drizzle_orm4.asc)(chartOfAccounts.code), (0, import_drizzle_orm4.asc)(chartOfAccounts.id))).map(normalizeLegacyCoa);
  const existing = await selectCoa();
  if (existing.length > 0) {
    return existing;
  }
  await ensureDefaultChartOfAccounts(userId, ids[0] ?? null);
  return selectCoa();
}
async function createChartAccount(userId, input, companyId, auditCtx) {
  const code = input.code.trim().slice(0, 24);
  const name = input.name.trim().slice(0, 120);
  const accountType = input.accountType.trim().slice(0, 60);
  if (!code || !name || !accountType) {
    throw new Error("Kode, Nama Akun, dan Jenis Akun wajib diisi.");
  }
  const mcReady = isMultiCompanySchemaReady();
  const [duplicate] = await db.select({ id: chartOfAccounts.id }).from(chartOfAccounts).where((0, import_drizzle_orm4.and)(coaScopeWhere(userId, companyId), (0, import_drizzle_orm4.eq)(chartOfAccounts.code, code)));
  if (duplicate) {
    throw new Error(`Kode akun ${code} sudah terdaftar.`);
  }
  const allowReconcile = accountType === "Bank dan Tunai" ? false : Boolean(input.allowReconcile);
  const created = mcReady ? (await db.insert(chartOfAccounts).values({
    userId,
    ...companyId ? { companyId } : {},
    code,
    name,
    accountType,
    allowReconcile
  }).returning())[0] : normalizeLegacyCoa(
    (await db.insert(chartOfAccounts).values({
      userId,
      code,
      name,
      accountType,
      allowReconcile
    }).returning(LEGACY_COA_COLS))[0]
  );
  const isCrossCo = Boolean(auditCtx?.isCrossCompanyFinanceSession);
  await writeAuditLog(db, {
    companyId: companyId ?? null,
    userId: auditCtx?.actorUserId ?? userId,
    action: isCrossCo ? "cross_company_finance_coa" : "manage_coa_create",
    entityType: "chart_of_account",
    entityId: created.id,
    summary: `${isCrossCo ? "[Cross-Company Finance] " : ""}Menambahkan akun COA ${created.code} (${created.name})`,
    afterJson: JSON.stringify({
      code: created.code,
      name: created.name,
      accountType: created.accountType,
      crossCompanyFinance: isCrossCo
    })
  });
  return created;
}
async function updateChartAccount(userId, accountId, input, companyScope, auditCtx) {
  const mcReady = isMultiCompanySchemaReady();
  const [existing] = mcReady ? await db.select().from(chartOfAccounts).where((0, import_drizzle_orm4.and)((0, import_drizzle_orm4.eq)(chartOfAccounts.id, accountId), coaScopeWhere(userId, companyScope))) : (await db.select(LEGACY_COA_COLS).from(chartOfAccounts).where((0, import_drizzle_orm4.and)((0, import_drizzle_orm4.eq)(chartOfAccounts.id, accountId), coaScopeWhere(userId, companyScope)))).map(normalizeLegacyCoa);
  if (!existing) {
    throw new Error("Akun tidak ditemukan.");
  }
  const nextCode = input.code !== void 0 ? input.code.trim().slice(0, 24) : existing.code;
  const nextName = input.name !== void 0 ? input.name.trim().slice(0, 120) : existing.name;
  const nextType = input.accountType !== void 0 ? input.accountType.trim().slice(0, 60) : existing.accountType;
  if (!nextCode || !nextName || !nextType) {
    throw new Error("Kode, Nama Akun, dan Jenis Akun tidak boleh kosong.");
  }
  if (nextCode !== existing.code) {
    const [duplicate] = await db.select({ id: chartOfAccounts.id }).from(chartOfAccounts).where((0, import_drizzle_orm4.and)(coaScopeWhere(userId, existing.companyId ?? companyScope), (0, import_drizzle_orm4.eq)(chartOfAccounts.code, nextCode)));
    if (duplicate) {
      throw new Error(`Kode akun ${nextCode} sudah digunakan akun lain.`);
    }
  }
  const nextReconcile = nextType === "Bank dan Tunai" ? false : input.allowReconcile !== void 0 ? Boolean(input.allowReconcile) : existing.allowReconcile;
  const updated = mcReady ? (await db.update(chartOfAccounts).set({
    code: nextCode,
    name: nextName,
    accountType: nextType,
    allowReconcile: nextReconcile
  }).where((0, import_drizzle_orm4.and)((0, import_drizzle_orm4.eq)(chartOfAccounts.id, accountId), coaScopeWhere(userId, companyScope))).returning())[0] : normalizeLegacyCoa(
    (await db.update(chartOfAccounts).set({
      code: nextCode,
      name: nextName,
      accountType: nextType,
      allowReconcile: nextReconcile
    }).where((0, import_drizzle_orm4.and)((0, import_drizzle_orm4.eq)(chartOfAccounts.id, accountId), coaScopeWhere(userId, companyScope))).returning(LEGACY_COA_COLS))[0]
  );
  const isCrossCo = Boolean(auditCtx?.isCrossCompanyFinanceSession);
  const targetCoId = typeof companyScope === "number" ? companyScope : Array.isArray(companyScope) ? companyScope[0] ?? null : existing.companyId ?? null;
  await writeAuditLog(db, {
    companyId: targetCoId,
    userId: auditCtx?.actorUserId ?? userId,
    action: isCrossCo ? "cross_company_finance_coa" : "manage_coa_update",
    entityType: "chart_of_account",
    entityId: updated.id,
    summary: `${isCrossCo ? "[Cross-Company Finance] " : ""}Memperbarui akun COA ${updated.code} (${updated.name})`,
    beforeJson: JSON.stringify({
      code: existing.code,
      name: existing.name,
      accountType: existing.accountType
    }),
    afterJson: JSON.stringify({
      code: updated.code,
      name: updated.name,
      accountType: updated.accountType,
      crossCompanyFinance: isCrossCo
    })
  });
  return updated;
}
async function importChartAccounts(userId, rows, companyId, auditCtx) {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("Tidak ada baris akun valid untuk diimpor.");
  }
  const mcReady = isMultiCompanySchemaReady();
  const whereClause = coaScopeWhere(userId, companyId);
  const existingRows = mcReady ? await db.select().from(chartOfAccounts).where(whereClause) : (await db.select(LEGACY_COA_COLS).from(chartOfAccounts).where(whereClause)).map(
    normalizeLegacyCoa
  );
  const byCode = new Map(existingRows.map((r) => [r.code, r]));
  let inserted = 0;
  let updated = 0;
  await db.transaction(async (tx) => {
    for (const row of rows.slice(0, 200)) {
      const code = String(row.code || "").trim().slice(0, 24);
      const name = String(row.name || "").trim().slice(0, 120);
      const accountType = String(row.accountType || "Aktiva Lancar").trim().slice(0, 60);
      if (!code || !name) continue;
      const allowReconcile = accountType === "Bank dan Tunai" ? false : Boolean(row.allowReconcile);
      const match = byCode.get(code);
      if (match) {
        await tx.update(chartOfAccounts).set({ name, accountType, allowReconcile }).where((0, import_drizzle_orm4.and)((0, import_drizzle_orm4.eq)(chartOfAccounts.id, match.id), whereClause));
        updated += 1;
      } else {
        await tx.insert(chartOfAccounts).values({
          userId,
          ...mcReady && companyId ? { companyId } : {},
          code,
          name,
          accountType,
          allowReconcile
        });
        byCode.set(code, {
          id: -1,
          userId,
          companyId: companyId ?? null,
          code,
          name,
          accountType,
          allowReconcile,
          createdAt: /* @__PURE__ */ new Date()
        });
        inserted += 1;
      }
    }
  });
  const isCrossCo = Boolean(auditCtx?.isCrossCompanyFinanceSession);
  await writeAuditLog(db, {
    companyId: companyId ?? null,
    userId: auditCtx?.actorUserId ?? userId,
    action: isCrossCo ? "cross_company_finance_coa" : "manage_coa_import",
    entityType: "chart_of_account",
    summary: `${isCrossCo ? "[Cross-Company Finance] " : ""}Impor massal COA: ${inserted} ditambah, ${updated} diperbarui`,
    afterJson: JSON.stringify({ inserted, updated, crossCompanyFinance: isCrossCo })
  });
  return { inserted, updated };
}
async function deleteChartAccount(userId, accountId, companyScope, auditCtx) {
  const mcReady = isMultiCompanySchemaReady();
  const deleted = mcReady ? (await db.delete(chartOfAccounts).where((0, import_drizzle_orm4.and)((0, import_drizzle_orm4.eq)(chartOfAccounts.id, accountId), coaScopeWhere(userId, companyScope))).returning())[0] : (await db.delete(chartOfAccounts).where((0, import_drizzle_orm4.and)((0, import_drizzle_orm4.eq)(chartOfAccounts.id, accountId), coaScopeWhere(userId, companyScope))).returning(LEGACY_COA_COLS)).map(normalizeLegacyCoa)[0];
  if (!deleted) {
    throw new Error("Akun tidak ditemukan.");
  }
  const isCrossCo = Boolean(auditCtx?.isCrossCompanyFinanceSession);
  const targetCoId = typeof companyScope === "number" ? companyScope : Array.isArray(companyScope) ? companyScope[0] ?? null : deleted.companyId ?? null;
  await writeAuditLog(db, {
    companyId: targetCoId,
    userId: auditCtx?.actorUserId ?? userId,
    action: isCrossCo ? "cross_company_finance_coa" : "manage_coa_delete",
    entityType: "chart_of_account",
    entityId: deleted.id,
    summary: `${isCrossCo ? "[Cross-Company Finance] " : ""}Menghapus akun COA ${deleted.code} (${deleted.name})`,
    beforeJson: JSON.stringify({
      code: deleted.code,
      name: deleted.name,
      accountType: deleted.accountType
    }),
    afterJson: JSON.stringify({ crossCompanyFinance: isCrossCo })
  });
  return deleted;
}
var import_drizzle_orm4, DEFAULT_INDONESIAN_COA;
var init_coa = __esm({
  "src/db/coa.ts"() {
    import_drizzle_orm4 = require("drizzle-orm");
    init_db();
    init_bootstrap();
    init_companies();
    init_legacyColumns();
    init_schema();
    DEFAULT_INDONESIAN_COA = [
      // Prefix 1 - Aset (matching Odoo l10n_id Bagan Akun screenshot)
      { code: "11110001", name: "Kas", accountType: "Bank dan Tunai", allowReconcile: false },
      { code: "11110010", name: "Kas Kecil", accountType: "Bank dan Tunai", allowReconcile: false },
      { code: "11120001", name: "Rekening Perantara Bank", accountType: "Aktiva Lancar", allowReconcile: true },
      { code: "11120002", name: "Penerimaan Dalam Proses", accountType: "Aktiva Lancar", allowReconcile: true },
      { code: "11120003", name: "Pembayaran Dalam Proses", accountType: "Aktiva Lancar", allowReconcile: true },
      { code: "11120004", name: "Bank", accountType: "Bank dan Tunai", allowReconcile: false },
      { code: "11210010", name: "Piutang Dagang", accountType: "Piutang", allowReconcile: true },
      { code: "11210011", name: "Piutang Dagang (PoS)", accountType: "Piutang", allowReconcile: true },
      { code: "11210012", name: "Piutang PPN", accountType: "Piutang", allowReconcile: true },
      { code: "11210013", name: "Piutang PPN Barang Mewah", accountType: "Piutang", allowReconcile: true },
      { code: "11210014", name: "PPh 28A", accountType: "Piutang", allowReconcile: true },
      { code: "11210015", name: "Piutang Intercompany Jasa Maklon", accountType: "Piutang", allowReconcile: true },
      { code: "11210030", name: "PPN Masukan", accountType: "Aktiva Lancar", allowReconcile: false },
      { code: "11210040", name: "Biaya Dibayar Dimuka", accountType: "Aktiva Lancar", allowReconcile: false },
      { code: "11210050", name: "Pendapatan yang Masih Harus Diterima", accountType: "Aktiva Lancar", allowReconcile: false },
      { code: "11300180", name: "Persediaan", accountType: "Aktiva Lancar", allowReconcile: false },
      { code: "11300190", name: "Persediaan Bahan Baku Herbal & Kemas", accountType: "Aktiva Lancar", allowReconcile: false },
      { code: "11300200", name: "Persediaan Barang Jadi Maklon", accountType: "Aktiva Lancar", allowReconcile: false },
      { code: "11300210", name: "Persediaan Dalam Perjalanan / Clearing Pembelian", accountType: "Aktiva Lancar", allowReconcile: false },
      { code: "11410010", name: "Sewa Gedung", accountType: "Prabayar", allowReconcile: false },
      { code: "11410020", name: "Asuransi Dibayar Dimuka", accountType: "Prabayar", allowReconcile: false },
      { code: "11410030", name: "Iklan Dibayar Dimuka", accountType: "Prabayar", allowReconcile: false },
      { code: "11510010", name: "Pajak PPh 21 Dibayar Dimuka", accountType: "Prabayar", allowReconcile: false },
      { code: "11510020", name: "Pajak PPh 22 Dibayar Dimuka", accountType: "Prabayar", allowReconcile: false },
      { code: "11510030", name: "Pajak PPh 23 Dibayar Dimuka", accountType: "Prabayar", allowReconcile: false },
      { code: "11510040", name: "Pajak PPh 25 Dibayar Dimuka", accountType: "Prabayar", allowReconcile: false },
      { code: "11800000", name: "Uang Muka", accountType: "Prabayar", allowReconcile: false },
      { code: "12210100", name: "Tanah", accountType: "Aktiva Tetap", allowReconcile: false },
      { code: "12210200", name: "Bangunan Permanen", accountType: "Aktiva Tetap", allowReconcile: false },
      { code: "12210210", name: "Bangunan Non-Permanen", accountType: "Aktiva Tetap", allowReconcile: false },
      { code: "12210300", name: "Sepeda Motor", accountType: "Aktiva Tetap", allowReconcile: false },
      { code: "12210310", name: "Kendaraan Operasional & Box", accountType: "Aktiva Tetap", allowReconcile: false },
      { code: "12210400", name: "Mesin Ekstraksi & Produksi CPOBAB", accountType: "Aktiva Tetap", allowReconcile: false },
      { code: "12210410", name: "Peralatan Laboratorium QC", accountType: "Aktiva Tetap", allowReconcile: false },
      { code: "12210500", name: "Akumulasi Penyusutan Bangunan", accountType: "Aktiva Tetap", allowReconcile: false },
      { code: "12210600", name: "Akumulasi Penyusutan Mesin & Peralatan", accountType: "Aktiva Tetap", allowReconcile: false },
      // Prefix 2 - Kewajiban
      { code: "21110010", name: "Utang Usaha", accountType: "Utang", allowReconcile: true },
      { code: "21110020", name: "Utang Usaha Supplier Bahan Baku", accountType: "Utang", allowReconcile: true },
      { code: "21110025", name: "Utang Intercompany Jasa Maklon", accountType: "Utang", allowReconcile: true },
      { code: "21110030", name: "Penerimaan Barang Belum Ditagih", accountType: "Kewajiban Lancar", allowReconcile: true },
      { code: "21210010", name: "PPN Keluaran", accountType: "Kewajiban Lancar", allowReconcile: false },
      { code: "21210020", name: "Utang Pajak PPh 21", accountType: "Kewajiban Lancar", allowReconcile: false },
      { code: "21210030", name: "Utang Pajak PPh 23", accountType: "Kewajiban Lancar", allowReconcile: false },
      { code: "21210040", name: "Utang Pajak PPh 25/29", accountType: "Kewajiban Lancar", allowReconcile: false },
      { code: "21210050", name: "Utang Pajak PPh Final 4(2)", accountType: "Kewajiban Lancar", allowReconcile: false },
      { code: "21310010", name: "Uang Muka Pelanggan (DP Maklon)", accountType: "Kewajiban Lancar", allowReconcile: false },
      { code: "21410010", name: "Biaya yang Masih Harus Dibayar", accountType: "Kewajiban Lancar", allowReconcile: false },
      { code: "21410020", name: "Utang Gaji & Tunjangan", accountType: "Kewajiban Lancar", allowReconcile: false },
      { code: "22110010", name: "Utang Bank Jangka Panjang", accountType: "Kewajiban Tidak Lancar", allowReconcile: false },
      { code: "22110020", name: "Utang Leasing Mesin Pabrik", accountType: "Kewajiban Tidak Lancar", allowReconcile: false },
      // Prefix 3 - Ekuitas
      { code: "31100010", name: "Modal Saham Disetor", accountType: "Ekuitas", allowReconcile: false },
      { code: "31200010", name: "Tambahan Modal Disetor", accountType: "Ekuitas", allowReconcile: false },
      { code: "32100010", name: "Laba Ditahan", accountType: "Ekuitas", allowReconcile: false },
      { code: "32200010", name: "Dividen", accountType: "Ekuitas", allowReconcile: false },
      { code: "39999999", name: "Laba Tahun Berjalan (Otomatis)", accountType: "Penghasilan Tahun Berjalan", allowReconcile: false },
      // Prefix 4 - Pendapatan
      { code: "41100010", name: "Penjualan Jasa Maklon Herbal", accountType: "Pendapatan", allowReconcile: false },
      { code: "41100020", name: "Penjualan Produk Jadi Herbal", accountType: "Pendapatan", allowReconcile: false },
      { code: "41100030", name: "Pendapatan Jasa Uji Lab & Registrasi BPOM", accountType: "Pendapatan", allowReconcile: false },
      { code: "41100040", name: "Pendapatan Desain & Kemasan", accountType: "Pendapatan", allowReconcile: false },
      { code: "41200010", name: "Potongan Penjualan", accountType: "Pendapatan", allowReconcile: false },
      { code: "41200020", name: "Retur Penjualan", accountType: "Pendapatan", allowReconcile: false },
      // Prefix 5 - HPP / Harga Pokok Penjualan
      { code: "51100010", name: "Harga Pokok Penjualan Bahan Baku", accountType: "Harga Pokok Penjualan", allowReconcile: false },
      { code: "51100020", name: "Harga Pokok Kemasan & Labeling", accountType: "Harga Pokok Penjualan", allowReconcile: false },
      { code: "51200010", name: "Biaya Tenaga Kerja Produksi Langsung", accountType: "Harga Pokok Penjualan", allowReconcile: false },
      { code: "51300010", name: "Biaya Overhead Pabrik & Ekstraksi", accountType: "Harga Pokok Penjualan", allowReconcile: false },
      { code: "51400010", name: "Selisih Penilaian Persediaan", accountType: "Harga Pokok Penjualan", allowReconcile: false },
      // Prefix 6 - Beban Operasional
      { code: "61100010", name: "Beban Gaji Karyawan & Staff", accountType: "Beban", allowReconcile: false },
      { code: "61100020", name: "Beban BPJS & Kesejahteraan Karyawan", accountType: "Beban", allowReconcile: false },
      { code: "61200010", name: "Beban Listrik, Air & Gas Pabrik", accountType: "Beban", allowReconcile: false },
      { code: "61200020", name: "Beban Internet & Telekomunikasi", accountType: "Beban", allowReconcile: false },
      { code: "61300010", name: "Beban Pemeliharaan Mesin & CPOBAB", accountType: "Beban", allowReconcile: false },
      { code: "61300020", name: "Beban Sertifikasi BPOM & Halal", accountType: "Beban", allowReconcile: false },
      { code: "61400010", name: "Beban Pemasaran & Promosi", accountType: "Beban", allowReconcile: false },
      { code: "61500010", name: "Beban Pengiriman & Ekspedisi", accountType: "Beban", allowReconcile: false },
      { code: "61600010", name: "Beban Perlengkapan Kantor & ATK", accountType: "Beban", allowReconcile: false },
      { code: "62100010", name: "Beban Penyusutan Bangunan", accountType: "Depresiasi", allowReconcile: false },
      { code: "62100020", name: "Beban Penyusutan Mesin & Peralatan", accountType: "Depresiasi", allowReconcile: false },
      { code: "62100030", name: "Beban Penyusutan Kendaraan", accountType: "Depresiasi", allowReconcile: false },
      // Prefix 8 - Pendapatan & Beban Lainnya
      { code: "81100010", name: "Pendapatan Bunga Bank & Jasa Giro", accountType: "Pendapatan Lainnya", allowReconcile: false },
      { code: "81100020", name: "Keuntungan Selisih Kurs", accountType: "Pendapatan Lainnya", allowReconcile: false },
      { code: "82100010", name: "Beban Administrasi Bank", accountType: "Pengeluaran Lainnya", allowReconcile: false },
      { code: "82100020", name: "Beban Bunga Pinjaman", accountType: "Pengeluaran Lainnya", allowReconcile: false },
      { code: "82100030", name: "Kerugian Selisih Kurs", accountType: "Pengeluaran Lainnya", allowReconcile: false },
      // Prefix 9 - Penutup & Off-Balance
      { code: "91100010", name: "Ikhtisar Laba Rugi (Penutup)", accountType: "Ekuitas", allowReconcile: false },
      { code: "91200010", name: "Akun Penyeimbang Saldo Awal", accountType: "Ekuitas", allowReconcile: false },
      { code: "99999999", name: "Akun Transfer Likuiditas", accountType: "Aktiva Lancar", allowReconcile: true }
    ];
  }
});

// src/db/companies.ts
function parseAllowedActions(raw) {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (Array.isArray(v)) {
        out[k] = v.filter((item) => typeof item === "string");
      }
    }
    return out;
  } catch {
    return {};
  }
}
function defaultActionsForRole(role, companyRole) {
  const isTrading = companyRole === "trading";
  switch (role) {
    case "admin":
      return {
        sales: [
          "view",
          "create",
          "edit",
          "confirm",
          "lock_unlock",
          "create_di",
          "create_do",
          "validate_do",
          "create_draft_invoice",
          "cancel"
        ],
        purchase: [
          "view",
          "create_pr",
          "approve_pr",
          "consolidate_pr",
          "create_po",
          "edit_po",
          "confirm_po",
          "receive",
          "manage_return",
          "cancel"
        ],
        inventory: isTrading ? ["view"] : [
          "view",
          "receive",
          "qc_quarantine_move",
          "pick_component",
          "receive_fg",
          "validate_do",
          "adjust_stock"
        ],
        ...isTrading ? {} : {
          manufacturing: [
            "view",
            "create_mo",
            "produce",
            "complete_output",
            "validate_mo",
            "cancel_mo"
          ],
          quality: [
            "view",
            "inspect_incoming",
            "inspect_ipc",
            "decide",
            "manage_alerts",
            "manage_config"
          ],
          shopfloor: ["view", "produce"]
        },
        invoicing: [
          "view",
          "create_draft",
          "post_invoice",
          "register_payment",
          "manage_coa",
          "close_period"
        ],
        contacts: ["view", "create", "edit"],
        settings: ["view", "edit", "manage_companies", "manage_users"]
      };
    case "sales":
      return {
        sales: isTrading ? [
          "view",
          "create",
          "edit",
          "confirm",
          "lock_unlock",
          "create_di",
          "create_do",
          "validate_do",
          "create_draft_invoice",
          "cancel"
        ] : [
          "view",
          "create",
          "edit",
          "confirm",
          "lock_unlock",
          "create_di",
          "create_draft_invoice",
          "cancel"
        ],
        contacts: ["view", "create", "edit"],
        inventory: ["view"],
        invoicing: ["view"]
      };
    case "purchasing":
      return {
        purchase: [
          "view",
          "create_pr",
          "approve_pr",
          "consolidate_pr",
          "create_po",
          "edit_po",
          "confirm_po",
          "manage_return",
          "cancel"
        ],
        inventory: ["view"],
        contacts: ["view", "create", "edit"]
      };
    case "warehouse":
      return isTrading ? {
        inventory: ["view"],
        purchase: ["view"],
        contacts: ["view"]
      } : {
        inventory: [
          "view",
          "receive",
          "qc_quarantine_move",
          "pick_component",
          "receive_fg",
          "validate_do",
          "adjust_stock"
        ],
        purchase: ["view", "create_pr", "consolidate_pr", "create_po", "receive"],
        contacts: ["view"]
      };
    case "manufacturing":
      return isTrading ? {} : {
        manufacturing: ["view", "create_mo", "produce", "complete_output"],
        quality: ["view", "inspect_ipc"],
        shopfloor: ["view", "produce"],
        purchase: ["view", "create_pr"],
        inventory: ["view", "pick_component"]
      };
    case "production_leader":
      return isTrading ? {} : {
        manufacturing: [
          "view",
          "create_mo",
          "produce",
          "complete_output",
          "validate_mo",
          "cancel_mo"
        ],
        quality: ["view", "inspect_ipc"],
        shopfloor: ["view", "produce"],
        purchase: ["view", "create_pr"],
        inventory: ["view", "pick_component", "receive_fg"]
      };
    case "qc":
      return isTrading ? {} : {
        quality: [
          "view",
          "inspect_incoming",
          "inspect_ipc",
          "decide",
          "manage_alerts",
          "manage_config"
        ],
        inventory: ["view", "qc_quarantine_move"],
        manufacturing: ["view"]
      };
    case "accounting":
      return {
        invoicing: [
          "view",
          "create_draft",
          "post_invoice",
          "register_payment",
          "manage_coa",
          "close_period"
        ],
        contacts: ["view", "create", "edit"],
        sales: ["view"],
        purchase: ["view"]
      };
    default:
      return {
        sales: ["view"],
        inventory: ["view"],
        contacts: ["view"]
      };
  }
}
async function listUserCompaniesForUser(user) {
  if (!isMultiCompanySchemaReady()) {
    return [
      {
        id: 1,
        code: "SHI",
        legalName: user.companyName || "PT Sentra Herbal Internasional",
        shortName: "PT SHI",
        companyRole: "manufacturer_maklon",
        npwp: null,
        phone: null,
        email: null,
        address: null,
        bpomFacilityCode: "CPOBAB-ID-2026",
        logoUrl: "/assets/aistudio/Logo_SHI_png_2ef5be9e.png",
        isActive: true,
        role: user.role,
        department: user.department,
        approvalLevel: user.role === "admin" ? 9 : 1,
        allowedModules: user.allowedModules,
        allowedActions: defaultActionsForRole(user.role),
        canCrossCompanyFinance: user.role === "admin",
        isDefault: true
      }
    ];
  }
  const workspaceOwnerId = user.workspaceOwnerId ?? user.id;
  const cacheKey = `${user.id}:${workspaceOwnerId}`;
  const cached = userCompaniesCache.get(cacheKey);
  if (cached) {
    return cached.map((c) => ({ ...c }));
  }
  const fetchUserCompanies = () => db.select({
    company: companies,
    access: userCompanies
  }).from(userCompanies).innerJoin(companies, (0, import_drizzle_orm5.eq)(userCompanies.companyId, companies.id)).where(
    (0, import_drizzle_orm5.and)(
      (0, import_drizzle_orm5.eq)(userCompanies.userId, user.id),
      (0, import_drizzle_orm5.eq)(userCompanies.isActive, true),
      (0, import_drizzle_orm5.eq)(companies.isActive, true)
    )
  ).orderBy((0, import_drizzle_orm5.asc)(companies.id));
  let rows = await fetchUserCompanies();
  if (rows.length === 0) {
    await ensureMultiCompanyBaselineData(workspaceOwnerId);
    rows = await fetchUserCompanies();
  }
  const mapped = rows.map(({ company, access }) => {
    const parsedActions = parseAllowedActions(access.allowedActionsJson);
    const effectiveActions = Object.keys(parsedActions).length > 0 ? parsedActions : defaultActionsForRole(access.role, company.companyRole);
    const parsedMods = parseAllowedModules(access.allowedModulesJson, access.role);
    const safeModules = company.companyRole === "trading" ? parsedMods.filter((m) => !["manufacturing", "quality", "shopfloor"].includes(m)) : parsedMods;
    return {
      id: company.id,
      code: company.code,
      legalName: company.legalName,
      shortName: company.shortName,
      companyRole: company.companyRole,
      npwp: company.npwp ?? null,
      phone: company.phone ?? null,
      email: company.email ?? null,
      address: company.address ?? null,
      bpomFacilityCode: company.bpomFacilityCode ?? null,
      logoUrl: company.logoUrl ?? null,
      isActive: company.isActive,
      role: access.role,
      department: access.department,
      approvalLevel: access.approvalLevel,
      allowedModules: safeModules,
      allowedActions: effectiveActions,
      canCrossCompanyFinance: access.canCrossCompanyFinance,
      isDefault: access.isDefault
    };
  });
  userCompaniesCache.set(cacheKey, mapped, 2e4);
  return mapped.map((c) => ({ ...c }));
}
async function resolveActiveCompanyContext(user, requestedCompanyId, sessionActiveCompanyId, preloadedCompanies) {
  const userCompanyList = preloadedCompanies && preloadedCompanies.length > 0 ? preloadedCompanies : await listUserCompaniesForUser(user);
  const allowedCompanyIds = userCompanyList.map((c) => c.id);
  if (requestedCompanyId !== void 0 && requestedCompanyId !== null) {
    const matched = userCompanyList.find((c) => c.id === requestedCompanyId);
    if (!matched) {
      throw new AuthFlowError(
        "COMPANY_ACCESS_DENIED",
        403,
        "Anda tidak memiliki akses ke perusahaan yang dipilih pada akun ini."
      );
    }
    return {
      companies: userCompanyList,
      activeCompany: matched,
      allowedCompanyIds
    };
  }
  const fromSession = sessionActiveCompanyId ? userCompanyList.find((c) => c.id === sessionActiveCompanyId) : void 0;
  const fromDefault = userCompanyList.find((c) => c.isDefault);
  const activeCompany = fromSession || fromDefault || userCompanyList[0] || null;
  return {
    companies: userCompanyList,
    activeCompany,
    allowedCompanyIds
  };
}
async function switchUserActiveCompany(sessionToken, user, targetCompanyId, preloadedCompanies) {
  if (!isMultiCompanySchemaReady()) {
    throw new AuthFlowError(
      "MULTI_COMPANY_NOT_MIGRATED",
      400,
      "Migrasi Multi-Company V2 belum diterapkan di database."
    );
  }
  const resolved = await resolveActiveCompanyContext(
    user,
    targetCompanyId,
    null,
    preloadedCompanies
  );
  if (!resolved.activeCompany) {
    throw new AuthFlowError(
      "COMPANY_ACCESS_DENIED",
      403,
      "Perusahaan tidak ditemukan atau Anda tidak memiliki akses."
    );
  }
  const tokenHash = hashSessionToken(sessionToken);
  await db.update(userSessions).set({ activeCompanyId: resolved.activeCompany.id }).where((0, import_drizzle_orm5.eq)(userSessions.tokenHash, tokenHash));
  invalidateSessionCacheByTokenHash(tokenHash);
  await writeAuditLog(db, {
    companyId: resolved.activeCompany.id,
    userId: user.id,
    action: "switch_company",
    entityType: "company",
    entityId: resolved.activeCompany.id,
    summary: `Berpindah Company Context ke ${resolved.activeCompany.legalName} (${resolved.activeCompany.code})`,
    beforeJson: JSON.stringify({
      previousCompanyId: user.sessionActiveCompanyId ?? user.activeCompanyId ?? null
    }),
    afterJson: JSON.stringify({
      companyId: resolved.activeCompany.id,
      code: resolved.activeCompany.code,
      legalName: resolved.activeCompany.legalName,
      companyRole: resolved.activeCompany.companyRole,
      role: resolved.activeCompany.role
    })
  });
  return {
    activeCompany: resolved.activeCompany,
    companies: resolved.companies
  };
}
async function listWorkspaceCompanies(workspaceOwnerId) {
  if (!isMultiCompanySchemaReady()) return [];
  const cacheKey = String(workspaceOwnerId);
  const cached = workspaceCompaniesCache.get(cacheKey);
  if (cached) {
    return cached;
  }
  const fetchWorkspaceCompanies = () => db.select().from(companies).where(
    (0, import_drizzle_orm5.or)(
      (0, import_drizzle_orm5.eq)(companies.workspaceOwnerId, workspaceOwnerId),
      (0, import_drizzle_orm5.isNull)(companies.workspaceOwnerId)
    )
  ).orderBy((0, import_drizzle_orm5.asc)(companies.id));
  let rows = await fetchWorkspaceCompanies();
  if (rows.length < 2 || !rows.some((c) => c.code === "SHI")) {
    await ensureMultiCompanyBaselineData(workspaceOwnerId);
    rows = await fetchWorkspaceCompanies();
  }
  workspaceCompaniesCache.set(cacheKey, rows, 3e4);
  return rows;
}
function normalizeCompanyCode(raw) {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 12);
}
async function updateCompanyProfile(adminUser, companyId, input) {
  if (!isMultiCompanySchemaReady()) {
    throw new AuthFlowError(
      "MULTI_COMPANY_NOT_MIGRATED",
      400,
      "Tabel companies belum tersedia di database."
    );
  }
  const workspaceOwnerId = adminUser.workspaceOwnerId ?? adminUser.id;
  const [existing] = await db.select().from(companies).where(
    (0, import_drizzle_orm5.and)(
      (0, import_drizzle_orm5.eq)(companies.id, companyId),
      (0, import_drizzle_orm5.or)(
        (0, import_drizzle_orm5.eq)(companies.workspaceOwnerId, workspaceOwnerId),
        (0, import_drizzle_orm5.isNull)(companies.workspaceOwnerId)
      )
    )
  ).limit(1);
  if (!existing) {
    throw new AuthFlowError("COMPANY_NOT_FOUND", 404, "Data perusahaan tidak ditemukan.");
  }
  const patch = {
    updatedAt: /* @__PURE__ */ new Date()
  };
  if (input.code !== void 0) {
    const cleanCode = normalizeCompanyCode(String(input.code));
    if (cleanCode.length < 2) {
      throw new AuthFlowError(
        "INVALID_COMPANY_CODE",
        400,
        "Kode perusahaan minimal 2 karakter (huruf/angka, contoh: SHI, HCS, BBA)."
      );
    }
    if (cleanCode !== existing.code) {
      const [dup] = await db.select({ id: companies.id }).from(companies).where(
        (0, import_drizzle_orm5.and)(
          (0, import_drizzle_orm5.ne)(companies.id, companyId),
          (0, import_drizzle_orm5.eq)(companies.code, cleanCode),
          (0, import_drizzle_orm5.or)(
            (0, import_drizzle_orm5.eq)(companies.workspaceOwnerId, workspaceOwnerId),
            (0, import_drizzle_orm5.isNull)(companies.workspaceOwnerId)
          )
        )
      ).limit(1);
      if (dup) {
        throw new AuthFlowError(
          "DUPLICATE_COMPANY_CODE",
          400,
          `Kode perusahaan "${cleanCode}" sudah digunakan oleh entitas lain.`
        );
      }
      patch.code = cleanCode;
    }
  }
  if (input.companyRole !== void 0) {
    if (input.companyRole !== "manufacturer_maklon" && input.companyRole !== "trading") {
      throw new AuthFlowError(
        "INVALID_COMPANY_ROLE",
        400,
        "Peran perusahaan harus manufacturer_maklon atau trading."
      );
    }
    patch.companyRole = input.companyRole;
  }
  if (input.legalName !== void 0) {
    const clean = input.legalName.trim().slice(0, 140);
    if (!clean) throw new AuthFlowError("INVALID_LEGAL_NAME", 400, "Nama badan hukum wajib diisi.");
    patch.legalName = clean;
  }
  if (input.shortName !== void 0) {
    const clean = input.shortName.trim().slice(0, 60);
    if (clean) patch.shortName = clean;
  }
  if (input.npwp !== void 0) patch.npwp = input.npwp?.trim().slice(0, 40) || null;
  if (input.phone !== void 0) patch.phone = input.phone?.trim().slice(0, 40) || null;
  if (input.email !== void 0) patch.email = input.email?.trim().slice(0, 100) || null;
  if (input.address !== void 0) patch.address = input.address?.trim().slice(0, 250) || null;
  if (input.bpomFacilityCode !== void 0) {
    patch.bpomFacilityCode = input.bpomFacilityCode?.trim().slice(0, 60) || null;
  }
  if (input.isActive !== void 0) {
    patch.isActive = Boolean(input.isActive);
  }
  const [updated] = await db.update(companies).set(patch).where((0, import_drizzle_orm5.eq)(companies.id, companyId)).returning();
  invalidateAllCompanyContextCaches(workspaceOwnerId);
  await writeAuditLog(db, {
    companyId: updated.id,
    userId: adminUser.id,
    action: "update_company",
    entityType: "company",
    entityId: updated.id,
    summary: `Memperbarui profil perusahaan ${updated.code}: ${updated.legalName}`,
    beforeJson: JSON.stringify(existing),
    afterJson: JSON.stringify(updated)
  });
  return updated;
}
async function createWorkspaceCompany(adminUser, input) {
  if (!isMultiCompanySchemaReady()) {
    throw new AuthFlowError(
      "MULTI_COMPANY_NOT_MIGRATED",
      400,
      "Skema Multi-Company V2 belum tersedia di database."
    );
  }
  const workspaceOwnerId = adminUser.workspaceOwnerId ?? adminUser.id;
  const cleanCode = normalizeCompanyCode(String(input.code || ""));
  if (cleanCode.length < 2) {
    throw new AuthFlowError(
      "INVALID_COMPANY_CODE",
      400,
      "Kode perusahaan minimal 2 karakter (contoh: HCS, BBA, TRD2)."
    );
  }
  const cleanLegalName = String(input.legalName || "").trim().slice(0, 140);
  if (!cleanLegalName) {
    throw new AuthFlowError("INVALID_LEGAL_NAME", 400, "Nama badan hukum resmi wajib diisi.");
  }
  const cleanShortName = (String(input.shortName || "").trim() || cleanCode).slice(0, 60);
  const companyRole = input.companyRole === "manufacturer_maklon" ? "manufacturer_maklon" : "trading";
  const [duplicate] = await db.select({ id: companies.id }).from(companies).where(
    (0, import_drizzle_orm5.and)(
      (0, import_drizzle_orm5.eq)(companies.code, cleanCode),
      (0, import_drizzle_orm5.or)(
        (0, import_drizzle_orm5.eq)(companies.workspaceOwnerId, workspaceOwnerId),
        (0, import_drizzle_orm5.isNull)(companies.workspaceOwnerId)
      )
    )
  ).limit(1);
  if (duplicate) {
    throw new AuthFlowError(
      "DUPLICATE_COMPANY_CODE",
      400,
      `Kode perusahaan "${cleanCode}" sudah terdaftar. Gunakan kode unik lain.`
    );
  }
  const year = (/* @__PURE__ */ new Date()).getFullYear();
  const isTrading = companyRole === "trading";
  const created = await db.transaction(async (tx) => {
    const [co] = await tx.insert(companies).values({
      workspaceOwnerId,
      code: cleanCode,
      legalName: cleanLegalName,
      shortName: cleanShortName,
      companyRole,
      npwp: input.npwp?.trim().slice(0, 40) || null,
      phone: input.phone?.trim().slice(0, 40) || null,
      email: input.email?.trim().slice(0, 100) || null,
      address: input.address?.trim().slice(0, 250) || null,
      bpomFacilityCode: isTrading ? null : input.bpomFacilityCode?.trim().slice(0, 60) || "CPOBAB-ID-2026",
      isActive: true
    }).returning();
    await tx.insert(companySettings).values({
      companyId: co.id,
      accentColor: isTrading ? "#017E84" : "#2E7D32",
      visibleAppsJson: isTrading ? '["sales","invoicing","purchase","inventory","contacts","settings"]' : '["sales","invoicing","purchase","inventory","manufacturing","quality","shopfloor","contacts","settings"]'
    });
    const docTypes = isTrading ? ["SO", "PO", "DO_CUST", "INV", "BILL", "PAY", "JRN"] : [
      "SO",
      "PR",
      "PO",
      "GR",
      "SORT",
      "REJ",
      "RET",
      "MO",
      "PICK",
      "DI",
      "DO_INT",
      "INV",
      "BILL",
      "PAY",
      "JRN",
      "FG_TRF",
      "QC"
    ];
    await tx.insert(companySequences).values(
      docTypes.map((docType) => ({
        companyId: co.id,
        docType,
        prefix: docType === "DO_INT" ? `${cleanCode}/DO-INT` : docType === "DO_CUST" ? `${cleanCode}/DO` : `${cleanCode}/${docType}`,
        fiscalYear: year,
        nextNumber: 1,
        padding: 4
      }))
    );
    const adminUserIds = Array.from(/* @__PURE__ */ new Set([adminUser.id, workspaceOwnerId]));
    const allowedMods = isTrading ? '["sales","invoicing","purchase","inventory","contacts","settings"]' : JSON.stringify(ALL_ERP_MODULES);
    for (const uid of adminUserIds) {
      await tx.insert(userCompanies).values({
        userId: uid,
        companyId: co.id,
        role: "admin",
        department: "Administrator Multi-Company",
        approvalLevel: 9,
        allowedModulesJson: allowedMods,
        allowedActionsJson: JSON.stringify(defaultActionsForRole("admin")),
        canCrossCompanyFinance: true,
        isDefault: false,
        isActive: true
      });
    }
    await ensureCompanyAccountingDefaults(tx, workspaceOwnerId, co.id, co.code, co.companyRole);
    return co;
  });
  invalidateCompanyBaselineCache(workspaceOwnerId);
  invalidateAllCompanyContextCaches(workspaceOwnerId);
  await writeAuditLog(db, {
    companyId: created.id,
    userId: adminUser.id,
    action: "create_company",
    entityType: "company",
    entityId: created.id,
    summary: `Menambahkan perusahaan baru ${created.code}: ${created.legalName}`,
    afterJson: JSON.stringify(created)
  });
  return created;
}
async function deleteWorkspaceCompany(adminUser, companyId) {
  if (!isMultiCompanySchemaReady()) {
    throw new AuthFlowError(
      "MULTI_COMPANY_NOT_MIGRATED",
      400,
      "Skema Multi-Company V2 belum tersedia di database."
    );
  }
  const workspaceOwnerId = adminUser.workspaceOwnerId ?? adminUser.id;
  const allCos = await db.select().from(companies).where(
    (0, import_drizzle_orm5.or)(
      (0, import_drizzle_orm5.eq)(companies.workspaceOwnerId, workspaceOwnerId),
      (0, import_drizzle_orm5.isNull)(companies.workspaceOwnerId)
    )
  ).orderBy((0, import_drizzle_orm5.asc)(companies.id));
  const target = allCos.find((c) => c.id === companyId);
  if (!target) {
    throw new AuthFlowError("COMPANY_NOT_FOUND", 404, "Perusahaan tidak ditemukan.");
  }
  if (allCos.length <= 1) {
    throw new AuthFlowError(
      "LAST_COMPANY_FORBIDDEN",
      400,
      "Minimal harus ada satu perusahaan aktif dalam sistem."
    );
  }
  const primaryMaker = allCos.find((c) => c.companyRole === "manufacturer_maklon");
  if (target.code === "SHI" || primaryMaker && primaryMaker.id === target.id) {
    throw new AuthFlowError(
      "PRIMARY_SHI_FORBIDDEN",
      400,
      "Perusahaan induk manufaktur PT Sentra Herbal Internasional (SHI) tidak dapat dihapus."
    );
  }
  const usageCheck = await pool.query(
    `SELECT (
       (SELECT COUNT(*)::int FROM sales_orders WHERE company_id = $1 OR trading_company_id = $1) +
       (SELECT COUNT(*)::int FROM purchase_orders WHERE company_id = $1 OR buyer_company_id = $1 OR owner_company_id = $1) +
       (SELECT COUNT(*)::int FROM manufacturing_orders WHERE company_id = $1 OR owner_company_id = $1) +
       (SELECT COUNT(*)::int FROM invoices WHERE company_id = $1) +
       (SELECT COUNT(*)::int FROM stock_lots WHERE company_id = $1 OR owner_company_id = $1) +
       (SELECT COUNT(*)::int FROM journal_entries WHERE company_id = $1) +
       (SELECT COUNT(*)::int FROM delivery_instructions WHERE company_id = $1 OR trading_company_id = $1) +
       (SELECT COUNT(*)::int FROM purchase_requests WHERE company_id = $1 OR trading_owner_id = $1)
     ) AS used_count`,
    [companyId]
  );
  if ((usageCheck.rows[0]?.used_count ?? 0) > 0) {
    throw new AuthFlowError(
      "COMPANY_HAS_TRANSACTIONS",
      400,
      `Perusahaan "${target.shortName}" sudah memiliki data transaksi atau stok sehingga tidak dapat dihapus permanen.`
    );
  }
  await db.transaction(async (tx) => {
    await tx.update(userSessions).set({ activeCompanyId: null }).where((0, import_drizzle_orm5.eq)(userSessions.activeCompanyId, companyId));
    await tx.delete(userCompanies).where((0, import_drizzle_orm5.eq)(userCompanies.companyId, companyId));
    await tx.delete(companySettings).where((0, import_drizzle_orm5.eq)(companySettings.companyId, companyId));
    await tx.delete(companySequences).where((0, import_drizzle_orm5.eq)(companySequences.companyId, companyId));
    await tx.delete(companies).where((0, import_drizzle_orm5.eq)(companies.id, companyId));
  });
  invalidateCompanyBaselineCache(workspaceOwnerId);
  invalidateAllCompanyContextCaches(workspaceOwnerId);
  await writeAuditLog(db, {
    companyId: adminUser.activeCompanyId ?? null,
    userId: adminUser.id,
    action: "delete_company",
    entityType: "company",
    entityId: companyId,
    summary: `Menghapus entitas perusahaan ${target.code}: ${target.legalName}`,
    beforeJson: JSON.stringify(target)
  });
  return target;
}
async function listUserCompanyMatrix(workspaceOwnerId) {
  if (!isMultiCompanySchemaReady()) return [];
  await ensureMultiCompanyBaselineData(workspaceOwnerId);
  const rows = await db.select({
    access: userCompanies,
    company: companies,
    user: users
  }).from(userCompanies).innerJoin(companies, (0, import_drizzle_orm5.eq)(userCompanies.companyId, companies.id)).innerJoin(users, (0, import_drizzle_orm5.eq)(userCompanies.userId, users.id)).where(
    (0, import_drizzle_orm5.or)(
      (0, import_drizzle_orm5.eq)(users.id, workspaceOwnerId),
      (0, import_drizzle_orm5.eq)(users.workspaceOwnerId, workspaceOwnerId),
      (0, import_drizzle_orm5.isNull)(users.workspaceOwnerId)
    )
  ).orderBy((0, import_drizzle_orm5.asc)(userCompanies.userId), (0, import_drizzle_orm5.asc)(companies.id));
  return rows.map(({ access, company }) => ({
    id: access.id,
    userId: access.userId,
    companyId: company.id,
    companyCode: company.code,
    companyShortName: company.shortName,
    role: access.role,
    department: access.department,
    approvalLevel: access.approvalLevel,
    allowedModules: parseAllowedModules(access.allowedModulesJson, access.role),
    allowedActions: parseAllowedActions(access.allowedActionsJson),
    canCrossCompanyFinance: access.canCrossCompanyFinance,
    isDefault: access.isDefault,
    isActive: access.isActive
  }));
}
async function upsertUserCompanyAccess(adminUser, targetUserId, assignments) {
  if (!isMultiCompanySchemaReady()) {
    throw new AuthFlowError(
      "MULTI_COMPANY_NOT_MIGRATED",
      400,
      "Tabel user_companies belum tersedia di database."
    );
  }
  if (adminUser.role !== "admin" || adminUser.approvalStatus !== "approved") {
    throw new AuthFlowError("ADMIN_REQUIRED", 403, "Hanya Administrator yang dapat mengatur akses multi-company.");
  }
  const workspaceOwnerId = adminUser.workspaceOwnerId ?? adminUser.id;
  const workspaceCompanies = await listWorkspaceCompanies(workspaceOwnerId);
  const validCompanyIds = new Set(workspaceCompanies.map((c) => c.id));
  const allowedModSet = new Set(ALL_ERP_MODULES);
  await db.transaction(async (tx) => {
    const activeAssignments = assignments.filter((a) => a.isActive && validCompanyIds.has(a.companyId));
    if (activeAssignments.length === 0) {
      throw new AuthFlowError(
        "COMPANY_REQUIRED",
        400,
        "Pilih minimal satu perusahaan aktif untuk pengguna."
      );
    }
    let hasDefault = activeAssignments.some((a) => a.isDefault);
    for (let i = 0; i < assignments.length; i += 1) {
      const item = assignments[i];
      if (!validCompanyIds.has(item.companyId)) continue;
      const targetCo = workspaceCompanies.find((c) => c.id === item.companyId);
      const isTradingCo = targetCo?.companyRole === "trading";
      const rawModules = item.role === "admin" ? [...ALL_ERP_MODULES] : Array.from(new Set((item.allowedModules || []).filter((m) => allowedModSet.has(m))));
      const cleanModules = isTradingCo ? rawModules.filter((m) => !["manufacturing", "quality", "shopfloor"].includes(m)) : rawModules;
      const actions = item.allowedActions && Object.keys(item.allowedActions).length > 0 ? item.allowedActions : defaultActionsForRole(item.role, targetCo?.companyRole);
      const isDefault = item.isActive && (item.isDefault || !hasDefault && activeAssignments[0]?.companyId === item.companyId);
      if (isDefault) hasDefault = true;
      const [existing] = await tx.select().from(userCompanies).where(
        (0, import_drizzle_orm5.and)(
          (0, import_drizzle_orm5.eq)(userCompanies.userId, targetUserId),
          (0, import_drizzle_orm5.eq)(userCompanies.companyId, item.companyId)
        )
      ).limit(1);
      if (existing) {
        await tx.update(userCompanies).set({
          isActive: Boolean(item.isActive),
          role: item.role || "staff",
          department: (item.department || "Operasional").trim().slice(0, 60),
          approvalLevel: Math.max(0, Math.min(9, Math.round(item.approvalLevel ?? (item.role === "admin" ? 9 : 1)))),
          allowedModulesJson: JSON.stringify(cleanModules),
          allowedActionsJson: JSON.stringify(actions),
          canCrossCompanyFinance: Boolean(item.canCrossCompanyFinance),
          isDefault: Boolean(isDefault)
        }).where((0, import_drizzle_orm5.eq)(userCompanies.id, existing.id));
      } else if (item.isActive) {
        await tx.insert(userCompanies).values({
          userId: targetUserId,
          companyId: item.companyId,
          role: item.role || "staff",
          department: (item.department || "Operasional").trim().slice(0, 60),
          approvalLevel: Math.max(0, Math.min(9, Math.round(item.approvalLevel ?? (item.role === "admin" ? 9 : 1)))),
          allowedModulesJson: JSON.stringify(cleanModules),
          allowedActionsJson: JSON.stringify(actions),
          canCrossCompanyFinance: Boolean(item.canCrossCompanyFinance),
          isDefault: Boolean(isDefault),
          isActive: true
        });
      }
    }
  });
  invalidateUserCompaniesCache(targetUserId);
  invalidateSessionCacheByUserId(targetUserId);
  await writeAuditLog(db, {
    companyId: adminUser.activeCompanyId ?? null,
    userId: adminUser.id,
    action: "update_user_companies",
    entityType: "user",
    entityId: targetUserId,
    summary: `Memperbarui akses multi-company untuk user #${targetUserId}`,
    afterJson: JSON.stringify(assignments)
  });
  return listUserCompanyMatrix(workspaceOwnerId);
}
async function getNextCompanySequence(txOrDb, companyId, docType, fiscalYear = (/* @__PURE__ */ new Date()).getFullYear()) {
  const [companyRow] = await txOrDb.select({ code: companies.code }).from(companies).where((0, import_drizzle_orm5.eq)(companies.id, companyId)).limit(1);
  const companyCode = companyRow?.code || "SHI";
  const defaultPrefix = docType === "DO_INT" ? `${companyCode}/DO-INT` : docType === "DO_CUST" ? `${companyCode}/DO` : `${companyCode}/${docType}`;
  const [existing] = await txOrDb.select().from(companySequences).where(
    (0, import_drizzle_orm5.and)(
      (0, import_drizzle_orm5.eq)(companySequences.companyId, companyId),
      (0, import_drizzle_orm5.eq)(companySequences.docType, docType),
      (0, import_drizzle_orm5.eq)(companySequences.fiscalYear, fiscalYear)
    )
  ).limit(1);
  if (!existing) {
    const [inserted] = await txOrDb.insert(companySequences).values({
      companyId,
      docType,
      prefix: defaultPrefix,
      fiscalYear,
      nextNumber: 2,
      padding: 4
    }).returning();
    const seqNum = String(1).padStart(inserted.padding, "0");
    return `${inserted.prefix}/${fiscalYear}/${seqNum}`;
  }
  const [updated] = await txOrDb.update(companySequences).set({
    nextNumber: import_drizzle_orm5.sql`${companySequences.nextNumber} + 1`,
    updatedAt: /* @__PURE__ */ new Date()
  }).where((0, import_drizzle_orm5.eq)(companySequences.id, existing.id)).returning();
  const usedNum = Math.max(1, (updated.nextNumber ?? 2) - 1);
  return `${updated.prefix}/${fiscalYear}/${String(usedNum).padStart(updated.padding, "0")}`;
}
async function writeAuditLog(txOrDb, input) {
  if (!isMultiCompanySchemaReady()) return;
  try {
    await txOrDb.insert(auditLogs).values({
      companyId: input.companyId,
      userId: input.userId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      summary: input.summary.slice(0, 500),
      beforeJson: input.beforeJson ?? null,
      afterJson: input.afterJson ?? null
    });
  } catch (err) {
    console.warn("Non-blocking audit log write warning:", err);
  }
}
var import_drizzle_orm5;
var init_companies = __esm({
  "src/db/companies.ts"() {
    import_drizzle_orm5 = require("drizzle-orm");
    init_db();
    init_schema();
    init_bootstrap();
    init_users();
    init_cache();
    init_coa();
  }
});

// src/db/step7.ts
var step7_exports = {};
__export(step7_exports, {
  assertOpenFiscalPeriod: () => assertOpenFiscalPeriod,
  backfillMissingJournalsForCompany: () => backfillMissingJournalsForCompany,
  computeAccountingReportFromData: () => computeAccountingReportFromData,
  createAndPostJournalEntryInTx: () => createAndPostJournalEntryInTx,
  createManualJournalEntry: () => createManualJournalEntry,
  createPaymentJournalInTx: () => createPaymentJournalInTx,
  generateAccountingReport: () => generateAccountingReport,
  generateJournalForInvoiceInTx: () => generateJournalForInvoiceInTx,
  getCompanyAccountingSnapshot: () => getCompanyAccountingSnapshot,
  listJournalEntriesWithItems: () => listJournalEntriesWithItems,
  postInvoiceWithJournal: () => postInvoiceWithJournal,
  postJournalEntry: () => postJournalEntry,
  registerInvoicePayment: () => registerInvoicePayment,
  reverseJournalEntry: () => reverseJournalEntry,
  updateCompanyAccountingConfig: () => updateCompanyAccountingConfig,
  updateFiscalPeriodStatus: () => updateFiscalPeriodStatus
});
function todayDate() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
}
function toDateStr(d) {
  if (!d) return todayDate();
  if (typeof d === "string") return d.slice(0, 10);
  return d.toISOString().slice(0, 10);
}
function assertCompanyContext(ctx) {
  if (!isMultiCompanySchemaReady()) {
    throw new Error("Skema Multi-Company & Accounting Step 7 belum siap di database.");
  }
  if (!ctx?.companyId) {
    throw new Error("Konteks perusahaan aktif (companyId) wajib tersedia untuk operasi Akuntansi.");
  }
}
async function resolveCompanyMeta(txOrDb, companyId, ctx) {
  if (ctx?.companyCode && ctx?.companyRole) {
    return { code: ctx.companyCode, companyRole: ctx.companyRole };
  }
  const [co] = await txOrDb.select({ code: companies.code, companyRole: companies.companyRole }).from(companies).where((0, import_drizzle_orm9.eq)(companies.id, companyId)).limit(1);
  return {
    code: ctx?.companyCode || co?.code || "CO",
    companyRole: ctx?.companyRole || co?.companyRole || "trading"
  };
}
async function assertOpenFiscalPeriod(txOrDb, companyId, entryDate) {
  const cleanDate = (entryDate || todayDate()).slice(0, 10);
  const yr = Number(cleanDate.slice(0, 4));
  const mo = Number(cleanDate.slice(5, 7));
  const periods = await txOrDb.select().from(fiscalPeriods).where((0, import_drizzle_orm9.eq)(fiscalPeriods.companyId, companyId));
  const matched = periods.find((p) => p.startDate <= cleanDate && p.endDate >= cleanDate) || periods.find((p) => p.year === yr && p.month === mo);
  if (matched && (matched.status === "locked" || matched.status === "closed")) {
    throw new Error(
      `Periode fiskal ${matched.name} berstatus "${matched.status}". Posting jurnal pada tanggal ${cleanDate} ditolak.`
    );
  }
  return matched?.id ?? null;
}
async function createAndPostJournalEntryInTx(tx, input) {
  const entryDate = (input.entryDate || todayDate()).slice(0, 10);
  const autoPost = input.autoPost !== false;
  const cleanLines = input.lines.map((l) => ({
    accountId: l.accountId,
    partnerId: l.partnerId ?? null,
    label: (l.label || "Baris Jurnal").trim().slice(0, 240),
    debit: Math.max(0, Math.round(Number(l.debit || 0))),
    credit: Math.max(0, Math.round(Number(l.credit || 0))),
    reconciled: Boolean(l.reconciled),
    reconcileRef: l.reconcileRef ?? null
  })).filter((l) => l.debit > 0 || l.credit > 0);
  if (cleanLines.length < 2) {
    throw new Error("Jurnal akuntansi wajib memiliki minimal 2 baris item (Debit & Credit).");
  }
  for (const l of cleanLines) {
    if (l.debit > 0 && l.credit > 0) {
      throw new Error(`Baris jurnal "${l.label}" tidak boleh memiliki Debit dan Credit sekaligus.`);
    }
  }
  const totalDebit = cleanLines.reduce((s, l) => s + l.debit, 0);
  const totalCredit = cleanLines.reduce((s, l) => s + l.credit, 0);
  if (totalDebit <= 0 || totalDebit !== totalCredit) {
    throw new Error(
      `Jurnal tidak seimbang: Total Debit (${totalDebit}) != Total Credit (${totalCredit}).`
    );
  }
  const accountIds = Array.from(new Set(cleanLines.map((l) => l.accountId)));
  const validAccounts = await tx.select({ id: chartOfAccounts.id, companyId: chartOfAccounts.companyId }).from(chartOfAccounts).where((0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(chartOfAccounts.companyId, input.companyId), (0, import_drizzle_orm9.inArray)(chartOfAccounts.id, accountIds)));
  if (validAccounts.length !== accountIds.length) {
    throw new Error(
      "Isolasi GL ditolak: terdapat akun COA yang tidak dimiliki oleh entitas perusahaan aktif."
    );
  }
  const fiscalPeriodId = autoPost ? await assertOpenFiscalPeriod(tx, input.companyId, entryDate) : null;
  const entryYear = Number(entryDate.slice(0, 4)) || (/* @__PURE__ */ new Date()).getFullYear();
  const entryNumber = await getNextCompanySequence(tx, input.companyId, "JRN", entryYear);
  const [je] = await tx.insert(journalEntries).values({
    companyId: input.companyId,
    journalId: input.journalId,
    fiscalPeriodId,
    entryNumber,
    entryDate,
    ref: input.ref?.trim() || null,
    sourceDocType: input.sourceDocType ?? null,
    sourceDocId: input.sourceDocId ?? null,
    intercompanyTxId: input.intercompanyTxId ?? null,
    reversalOfId: input.reversalOfId ?? null,
    notes: input.notes?.trim() || null,
    state: "draft",
    totalDebit,
    totalCredit,
    createdByUserId: input.actorUserId ?? null
  }).returning();
  const createdItems = await tx.insert(journalItems).values(
    cleanLines.map((l) => ({
      companyId: input.companyId,
      journalEntryId: je.id,
      accountId: l.accountId,
      partnerId: l.partnerId,
      label: l.label,
      debit: l.debit,
      credit: l.credit,
      reconciled: l.reconciled,
      entryDate,
      currency: "IDR",
      reconcileRef: l.reconcileRef
    }))
  ).returning();
  let finalJe = je;
  if (autoPost) {
    const [postedJe] = await tx.update(journalEntries).set({
      state: "posted",
      postedByUserId: input.actorUserId ?? null,
      postedAt: /* @__PURE__ */ new Date()
    }).where((0, import_drizzle_orm9.eq)(journalEntries.id, je.id)).returning();
    finalJe = postedJe;
  }
  return { entry: finalJe, items: createdItems };
}
function pickFallbackAccount(accounts, ...codes) {
  const map = new Map(accounts.map((a) => [a.code, a.id]));
  for (const c of codes) {
    const id = map.get(c);
    if (id) return id;
  }
  if (accounts[0]) return accounts[0].id;
  throw new Error("Chart of Accounts perusahaan masih kosong. Inisialisasi COA terlebih dahulu.");
}
async function generateJournalForInvoiceInTx(tx, userId, invoiceId, ctx) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  const [inv] = await tx.select().from(invoices).where((0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(invoices.id, invoiceId), (0, import_drizzle_orm9.eq)(invoices.companyId, companyId))).for("update");
  if (!inv) {
    throw new Error("Dokumen invoice/bill tidak ditemukan pada perusahaan aktif.");
  }
  if (inv.journalEntryId) {
    const [existingJe] = await tx.select().from(journalEntries).where(
      (0, import_drizzle_orm9.and)(
        (0, import_drizzle_orm9.eq)(journalEntries.id, inv.journalEntryId),
        (0, import_drizzle_orm9.eq)(journalEntries.companyId, companyId),
        (0, import_drizzle_orm9.ne)(journalEntries.state, "reversed")
      )
    ).limit(1);
    if (existingJe) {
      const items2 = await tx.select().from(journalItems).where((0, import_drizzle_orm9.eq)(journalItems.journalEntryId, existingJe.id));
      return { entry: existingJe, items: items2, invoice: inv };
    }
  }
  const [existingBySource] = await tx.select().from(journalEntries).where(
    (0, import_drizzle_orm9.and)(
      (0, import_drizzle_orm9.eq)(journalEntries.companyId, companyId),
      (0, import_drizzle_orm9.eq)(journalEntries.sourceDocType, "invoice"),
      (0, import_drizzle_orm9.eq)(journalEntries.sourceDocId, inv.id),
      (0, import_drizzle_orm9.ne)(journalEntries.state, "reversed"),
      (0, import_drizzle_orm9.isNull)(journalEntries.reversalOfId)
    )
  ).limit(1);
  if (existingBySource) {
    const items2 = await tx.select().from(journalItems).where((0, import_drizzle_orm9.eq)(journalItems.journalEntryId, existingBySource.id));
    await tx.update(invoices).set({ journalEntryId: existingBySource.id, journalId: existingBySource.journalId }).where((0, import_drizzle_orm9.eq)(invoices.id, inv.id));
    return { entry: existingBySource, items: items2, invoice: inv };
  }
  const total = Math.max(0, Math.round(Number(inv.amount || 0)));
  if (total <= 0) {
    return null;
  }
  const tax = Math.max(0, Math.min(total, Math.round(Number(inv.taxAmount || 0))));
  const untaxed = total - tax;
  const meta = await resolveCompanyMeta(tx, companyId, ctx);
  const { config, journals: companyJournals, accounts } = await ensureCompanyAccountingDefaults(
    tx,
    userId,
    companyId,
    meta.code,
    meta.companyRole
  );
  const isPurchaseDoc = inv.moveType === "in_bill" || inv.moveType === "in_refund";
  const isRefund = inv.moveType === "out_refund" || inv.moveType === "in_refund";
  const isIntercompanyMaklonService = inv.invoiceScope === "shi_maklon_service";
  const isIntercompanyMaklonBill = inv.invoiceScope === "intercompany_maklon_bill";
  const targetJournal = isPurchaseDoc ? companyJournals.find((j) => j.code === "PUR" || j.journalType === "purchase") : companyJournals.find((j) => j.code === "SAL" || j.journalType === "sales");
  const arAcctId = isIntercompanyMaklonService ? config.arIntercompanyAccountId || pickFallbackAccount(accounts, "11210015", "11210010") : config.arAccountId || pickFallbackAccount(accounts, "11210010");
  const apAcctId = isIntercompanyMaklonBill ? config.apIntercompanyAccountId || pickFallbackAccount(accounts, "21110025", "21110010") : config.apAccountId || pickFallbackAccount(accounts, "21110010", "21110020");
  const revenueAcctId = isIntercompanyMaklonService ? config.maklonRevenueAccountId || pickFallbackAccount(accounts, "41100010", "41100020") : config.salesRevenueAccountId || pickFallbackAccount(accounts, "41100020", "41100010");
  const purchaseDebitAcctId = inv.purchaseOrderId || inv.invoiceScope === "trading_vendor_bill" ? config.inventoryClearingAccountId || pickFallbackAccount(accounts, "11300210", "11300180", "61600010") : config.expenseDefaultAccountId || pickFallbackAccount(accounts, "61600010", "11300210");
  const ppnOutAcctId = config.ppnOutAccountId || pickFallbackAccount(accounts, "21210010");
  const ppnInAcctId = config.ppnInAccountId || pickFallbackAccount(accounts, "11210030");
  const lines = [];
  if (!isPurchaseDoc) {
    if (!isRefund) {
      lines.push({
        accountId: arAcctId,
        partnerId: inv.partnerId,
        label: isIntercompanyMaklonService ? `Piutang Jasa Maklon Intercompany \u2014 ${inv.invoiceNumber}` : `Piutang Penjualan \u2014 ${inv.invoiceNumber}`,
        debit: total,
        credit: 0
      });
      if (untaxed > 0) {
        lines.push({
          accountId: revenueAcctId,
          partnerId: inv.partnerId,
          label: isIntercompanyMaklonService ? `Pendapatan Jasa Maklon Herbal (${inv.tradingPoRef || inv.invoiceNumber})` : `Pendapatan Penjualan Produk (${inv.invoiceNumber})`,
          debit: 0,
          credit: untaxed
        });
      }
      if (tax > 0) {
        lines.push({
          accountId: ppnOutAcctId,
          partnerId: inv.partnerId,
          label: `PPN Keluaran 11% \u2014 ${inv.invoiceNumber}`,
          debit: 0,
          credit: tax
        });
      }
    } else {
      lines.push({
        accountId: arAcctId,
        partnerId: inv.partnerId,
        label: `Retur / Nota Kredit Piutang \u2014 ${inv.invoiceNumber}`,
        debit: 0,
        credit: total
      });
      if (untaxed > 0) {
        lines.push({
          accountId: revenueAcctId,
          partnerId: inv.partnerId,
          label: `Pembalikan Pendapatan \u2014 ${inv.invoiceNumber}`,
          debit: untaxed,
          credit: 0
        });
      }
      if (tax > 0) {
        lines.push({
          accountId: ppnOutAcctId,
          partnerId: inv.partnerId,
          label: `Pembalikan PPN Keluaran \u2014 ${inv.invoiceNumber}`,
          debit: tax,
          credit: 0
        });
      }
    }
  } else {
    if (!isRefund) {
      if (untaxed > 0) {
        lines.push({
          accountId: purchaseDebitAcctId,
          partnerId: inv.partnerId,
          label: inv.tradingPoRef ? `Pembelian / Persediaan Clearing PO ${inv.tradingPoRef} \u2014 ${inv.invoiceNumber}` : `Beban / Pembelian \u2014 ${inv.invoiceNumber}`,
          debit: untaxed,
          credit: 0
        });
      }
      if (tax > 0) {
        lines.push({
          accountId: ppnInAcctId,
          partnerId: inv.partnerId,
          label: `PPN Masukan 11% \u2014 ${inv.invoiceNumber}`,
          debit: tax,
          credit: 0
        });
      }
      lines.push({
        accountId: apAcctId,
        partnerId: inv.partnerId,
        label: isIntercompanyMaklonBill ? `Utang Jasa Maklon Intercompany \u2014 ${inv.invoiceNumber}` : `Utang Usaha Vendor \u2014 ${inv.invoiceNumber}`,
        debit: 0,
        credit: total
      });
    } else {
      lines.push({
        accountId: apAcctId,
        partnerId: inv.partnerId,
        label: `Retur / Nota Kredit Vendor \u2014 ${inv.invoiceNumber}`,
        debit: total,
        credit: 0
      });
      if (untaxed > 0) {
        lines.push({
          accountId: purchaseDebitAcctId,
          partnerId: inv.partnerId,
          label: `Pembalikan Pembelian / Beban \u2014 ${inv.invoiceNumber}`,
          debit: 0,
          credit: untaxed
        });
      }
      if (tax > 0) {
        lines.push({
          accountId: ppnInAcctId,
          partnerId: inv.partnerId,
          label: `Pembalikan PPN Masukan \u2014 ${inv.invoiceNumber}`,
          debit: 0,
          credit: tax
        });
      }
    }
  }
  const entryDate = inv.postedAt ? toDateStr(inv.postedAt) : todayDate();
  const refParts = [inv.invoiceNumber, inv.tradingPoRef ? `PO ${inv.tradingPoRef}` : null].filter(Boolean);
  const { entry, items } = await createAndPostJournalEntryInTx(tx, {
    companyId,
    journalId: inv.journalId ?? targetJournal?.id ?? null,
    entryDate,
    ref: refParts.join(" \xB7 "),
    sourceDocType: "invoice",
    sourceDocId: inv.id,
    intercompanyTxId: inv.intercompanyTxId ?? null,
    notes: inv.description,
    actorUserId: ctx.actorUserId ?? userId,
    autoPost: true,
    lines
  });
  const amountPaid = Math.max(0, Number(inv.amountPaid || 0));
  const nextResidual = inv.state === "paid" ? 0 : inv.residualAmount !== null && inv.residualAmount !== void 0 ? Math.max(0, Number(inv.residualAmount)) : Math.max(0, total - amountPaid);
  const [updatedInv] = await tx.update(invoices).set({
    journalId: inv.journalId ?? targetJournal?.id ?? null,
    journalEntryId: entry.id,
    amountPaid: inv.state === "paid" && amountPaid === 0 ? total : amountPaid,
    residualAmount: nextResidual
  }).where((0, import_drizzle_orm9.eq)(invoices.id, inv.id)).returning();
  return { entry, items, invoice: updatedInv };
}
async function createPaymentJournalInTx(tx, userId, input, ctx) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  const inv = input.invoice;
  const payAmount = Math.round(Number(input.payAmount || 0));
  if (payAmount <= 0) {
    throw new Error("Nominal pembayaran harus lebih besar dari 0.");
  }
  const meta = await resolveCompanyMeta(tx, companyId, ctx);
  const { config, journals: companyJournals, accounts } = await ensureCompanyAccountingDefaults(
    tx,
    userId,
    companyId,
    meta.code,
    meta.companyRole
  );
  const method = input.paymentMethod || "bank";
  let chosenJournal = (input.journalId ? companyJournals.find((j) => j.id === input.journalId) : void 0) || (method === "cash" ? companyJournals.find((j) => j.code === "CSH1" || j.journalType === "cash") : companyJournals.find((j) => j.code === "BNK1" || j.journalType === "bank")) || companyJournals.find((j) => j.journalType === "bank" || j.journalType === "cash");
  if (!chosenJournal) {
    chosenJournal = companyJournals[0];
  }
  const liquidityCoaId = chosenJournal?.defaultAccountId || (chosenJournal?.journalType === "cash" || method === "cash" ? config.cashDefaultAccountId || pickFallbackAccount(accounts, "11110001") : config.bankDefaultAccountId || pickFallbackAccount(accounts, "11120004"));
  const isPurchaseDoc = inv.moveType === "in_bill" || inv.moveType === "in_refund";
  const isIntercompanyService = inv.invoiceScope === "shi_maklon_service";
  const isIntercompanyBill = inv.invoiceScope === "intercompany_maklon_bill";
  const counterpartCoaId = isPurchaseDoc ? isIntercompanyBill ? config.apIntercompanyAccountId || pickFallbackAccount(accounts, "21110025", "21110010") : config.apAccountId || pickFallbackAccount(accounts, "21110010", "21110020") : isIntercompanyService ? config.arIntercompanyAccountId || pickFallbackAccount(accounts, "11210015", "11210010") : config.arAccountId || pickFallbackAccount(accounts, "11210010");
  const isInbound = inv.moveType === "out_invoice" || inv.moveType === "in_refund";
  const lines = isInbound ? [
    {
      accountId: liquidityCoaId,
      partnerId: inv.partnerId,
      label: `Penerimaan Pembayaran ${input.paymentNumber} (${inv.invoiceNumber})`,
      debit: payAmount,
      credit: 0
    },
    {
      accountId: counterpartCoaId,
      partnerId: inv.partnerId,
      label: `Pelunasan ${isIntercompanyService ? "Piutang Intercompany" : "Piutang"} ${inv.invoiceNumber}`,
      debit: 0,
      credit: payAmount
    }
  ] : [
    {
      accountId: counterpartCoaId,
      partnerId: inv.partnerId,
      label: `Pembayaran ${isIntercompanyBill ? "Utang Intercompany" : "Utang"} ${inv.invoiceNumber}`,
      debit: payAmount,
      credit: 0
    },
    {
      accountId: liquidityCoaId,
      partnerId: inv.partnerId,
      label: `Pengeluaran Pembayaran ${input.paymentNumber} (${inv.invoiceNumber})`,
      debit: 0,
      credit: payAmount
    }
  ];
  const { entry, items } = await createAndPostJournalEntryInTx(tx, {
    companyId,
    journalId: chosenJournal?.id ?? null,
    entryDate: input.paymentDate,
    ref: `${input.paymentNumber} \xB7 ${input.reference || inv.invoiceNumber}`,
    sourceDocType: "payment",
    sourceDocId: input.paymentId,
    intercompanyTxId: inv.intercompanyTxId ?? null,
    notes: `Pembayaran ${inv.invoiceNumber}`,
    actorUserId: ctx.actorUserId ?? userId,
    autoPost: true,
    lines
  });
  return {
    entry,
    items,
    journalId: chosenJournal?.id ?? null,
    coaAccountId: liquidityCoaId,
    counterpartCoaId
  };
}
async function registerInvoicePayment(userId, invoiceId, input, ctx) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const [inv] = await tx.select().from(invoices).where((0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(invoices.id, invoiceId), (0, import_drizzle_orm9.eq)(invoices.companyId, companyId))).for("update");
    if (!inv) {
      throw new Error("Dokumen tagihan tidak ditemukan pada perusahaan aktif.");
    }
    if (inv.state !== "posted") {
      throw new Error(
        `Dokumen ${inv.invoiceNumber} berstatus "${inv.state}". Hanya dokumen Posted yang dapat dibayar.`
      );
    }
    let activeInv = inv;
    if (!activeInv.journalEntryId) {
      const generated = await generateJournalForInvoiceInTx(tx, userId, activeInv.id, ctx);
      if (generated?.invoice) {
        activeInv = generated.invoice;
      }
    }
    const paidSoFar = Math.max(0, Number(activeInv.amountPaid || 0));
    const residual = activeInv.residualAmount !== null && activeInv.residualAmount !== void 0 ? Math.max(0, Number(activeInv.residualAmount)) : Math.max(0, Number(activeInv.amount || 0) - paidSoFar);
    if (residual <= 0) {
      throw new Error(`Dokumen ${activeInv.invoiceNumber} sudah lunas (sisa tagihan Rp 0).`);
    }
    const payAmount = input?.amount !== void 0 && input?.amount !== null ? Math.round(Number(input.amount)) : residual;
    if (!Number.isFinite(payAmount) || payAmount <= 0) {
      throw new Error("Nominal pembayaran harus lebih besar dari 0.");
    }
    if (payAmount > residual) {
      throw new Error(
        `Nominal pembayaran (Rp ${payAmount.toLocaleString("id-ID")}) melebihi sisa tagihan (Rp ${residual.toLocaleString("id-ID")}).`
      );
    }
    const payDate = (input?.paymentDate || todayDate()).slice(0, 10);
    const payMethod = input?.paymentMethod || "bank";
    const paymentNumber = await getNextCompanySequence(
      tx,
      companyId,
      "PAY",
      Number(payDate.slice(0, 4)) || (/* @__PURE__ */ new Date()).getFullYear()
    );
    const isInbound = activeInv.moveType === "out_invoice" || activeInv.moveType === "in_refund";
    const [createdPay] = await tx.insert(payments).values({
      companyId,
      paymentNumber,
      paymentType: isInbound ? "inbound" : "outbound",
      paymentMethod: payMethod,
      partnerId: activeInv.partnerId,
      journalId: input?.journalId ?? null,
      invoiceId: activeInv.id,
      amount: payAmount,
      paymentDate: payDate,
      reference: input?.reference?.trim() || activeInv.invoiceNumber,
      notes: input?.notes?.trim() || null,
      intercompanyTxId: activeInv.intercompanyTxId ?? null,
      state: "posted",
      createdByUserId: ctx.actorUserId ?? userId
    }).returning();
    const payJournal = await createPaymentJournalInTx(
      tx,
      userId,
      {
        invoice: activeInv,
        paymentId: createdPay.id,
        paymentNumber: createdPay.paymentNumber,
        payAmount,
        paymentDate: payDate,
        paymentMethod: payMethod,
        journalId: input?.journalId ?? null,
        reference: createdPay.reference
      },
      ctx
    );
    const [updatedPay] = await tx.update(payments).set({
      journalId: payJournal.journalId,
      coaAccountId: payJournal.coaAccountId,
      journalEntryId: payJournal.entry.id
    }).where((0, import_drizzle_orm9.eq)(payments.id, createdPay.id)).returning();
    const nextPaid = paidSoFar + payAmount;
    const nextResidual = Math.max(0, Number(activeInv.amount || 0) - nextPaid);
    const isFullyPaid = nextResidual === 0;
    const [updatedInv] = await tx.update(invoices).set({
      amountPaid: nextPaid,
      residualAmount: nextResidual,
      state: isFullyPaid ? "paid" : "posted"
    }).where((0, import_drizzle_orm9.eq)(invoices.id, activeInv.id)).returning();
    if (isFullyPaid) {
      const relPayments = await tx.select({ journalEntryId: payments.journalEntryId }).from(payments).where((0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(payments.invoiceId, activeInv.id), (0, import_drizzle_orm9.eq)(payments.companyId, companyId)));
      const jeIds = Array.from(
        new Set(
          [
            activeInv.journalEntryId,
            payJournal.entry.id,
            ...relPayments.map((p) => p.journalEntryId)
          ].filter((id) => id !== null && Number.isInteger(id) && id > 0)
        )
      );
      if (jeIds.length > 0) {
        await tx.update(journalItems).set({ reconciled: true, reconcileRef: updatedPay.paymentNumber }).where(
          (0, import_drizzle_orm9.and)(
            (0, import_drizzle_orm9.eq)(journalItems.companyId, companyId),
            (0, import_drizzle_orm9.inArray)(journalItems.journalEntryId, jeIds),
            (0, import_drizzle_orm9.eq)(journalItems.accountId, payJournal.counterpartCoaId)
          )
        );
      }
      if (updatedInv.salesOrderId && updatedInv.moveType === "out_invoice") {
        await tx.update(salesOrders).set({ dpPaid: true }).where((0, import_drizzle_orm9.eq)(salesOrders.id, updatedInv.salesOrderId));
      }
    }
    await writeAuditLog(tx, {
      companyId,
      userId: ctx.actorUserId ?? userId,
      action: ctx.isCrossCompanyFinanceSession ? "cross_company_finance_payment" : "register_payment",
      entityType: "payment",
      entityId: updatedPay.id,
      summary: `${isFullyPaid ? "Pelunasan" : "Pembayaran parsial"} ${updatedPay.paymentNumber} untuk ${updatedInv.invoiceNumber} (Rp ${payAmount.toLocaleString("id-ID")})`,
      afterJson: JSON.stringify({
        paymentNumber: updatedPay.paymentNumber,
        invoiceNumber: updatedInv.invoiceNumber,
        amount: payAmount,
        amountPaid: nextPaid,
        residualAmount: nextResidual,
        state: updatedInv.state,
        journalEntryId: payJournal.entry.id
      })
    });
    return {
      invoice: updatedInv,
      payment: updatedPay,
      journalEntry: payJournal.entry,
      journalItems: payJournal.items
    };
  });
}
async function postInvoiceWithJournal(userId, invoiceId, ctx) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const [inv] = await tx.select().from(invoices).where((0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(invoices.id, invoiceId), (0, import_drizzle_orm9.eq)(invoices.companyId, companyId))).for("update");
    if (!inv) {
      throw new Error("Dokumen akuntansi tidak ditemukan pada entitas perusahaan aktif.");
    }
    if (inv.state !== "draft") {
      throw new Error(`Dokumen ${inv.invoiceNumber} berstatus "${inv.state}", hanya Draft yang dapat diposting.`);
    }
    const [posted] = await tx.update(invoices).set({
      state: "posted",
      validatedByUserId: ctx.actorUserId ?? userId,
      postedAt: /* @__PURE__ */ new Date(),
      residualAmount: inv.residualAmount ?? inv.amount
    }).where((0, import_drizzle_orm9.eq)(invoices.id, inv.id)).returning();
    const journalRes = await generateJournalForInvoiceInTx(tx, userId, posted.id, ctx);
    await writeAuditLog(tx, {
      companyId,
      userId: ctx.actorUserId ?? userId,
      action: ctx.isCrossCompanyFinanceSession ? "cross_company_finance_post" : "post_invoice",
      entityType: "invoice",
      entityId: posted.id,
      summary: `Posting dokumen ${posted.invoiceNumber} + Auto-Journal ${journalRes?.entry.entryNumber || ""}`,
      afterJson: JSON.stringify({
        invoiceNumber: posted.invoiceNumber,
        moveType: posted.moveType,
        invoiceScope: posted.invoiceScope,
        amount: posted.amount,
        journalEntryId: journalRes?.entry.id ?? null
      })
    });
    return {
      invoice: journalRes?.invoice ?? posted,
      journalEntry: journalRes?.entry ?? null,
      journalItems: journalRes?.items ?? []
    };
  });
}
async function getCompanyAccountingSnapshot(userId, ctx) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  const meta = await resolveCompanyMeta(db, companyId, ctx);
  await ensureCompanyAccountingDefaults(db, userId, companyId, meta.code, meta.companyRole);
  const [configRows, journalRows, taxRows, periodRows, bankRows, accountRows] = await Promise.all([
    db.select().from(companyAccountingConfigs).where((0, import_drizzle_orm9.eq)(companyAccountingConfigs.companyId, companyId)).limit(1),
    db.select().from(journals).where((0, import_drizzle_orm9.eq)(journals.companyId, companyId)).orderBy((0, import_drizzle_orm9.asc)(journals.id)),
    db.select().from(taxConfigurations).where((0, import_drizzle_orm9.eq)(taxConfigurations.companyId, companyId)).orderBy((0, import_drizzle_orm9.asc)(taxConfigurations.id)),
    db.select().from(fiscalPeriods).where((0, import_drizzle_orm9.eq)(fiscalPeriods.companyId, companyId)).orderBy((0, import_drizzle_orm9.asc)(fiscalPeriods.year), (0, import_drizzle_orm9.asc)(fiscalPeriods.month)),
    db.select().from(bankAccounts).where((0, import_drizzle_orm9.eq)(bankAccounts.companyId, companyId)).orderBy((0, import_drizzle_orm9.asc)(bankAccounts.id)),
    db.select().from(chartOfAccounts).where((0, import_drizzle_orm9.eq)(chartOfAccounts.companyId, companyId)).orderBy((0, import_drizzle_orm9.asc)(chartOfAccounts.code))
  ]);
  return {
    config: configRows[0] ?? null,
    journals: journalRows,
    taxConfigurations: taxRows,
    fiscalPeriods: periodRows,
    bankAccounts: bankRows,
    accounts: accountRows
  };
}
async function updateCompanyAccountingConfig(userId, input, ctx) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  const meta = await resolveCompanyMeta(db, companyId, ctx);
  await ensureCompanyAccountingDefaults(db, userId, companyId, meta.code, meta.companyRole);
  const candidateIds = Object.values(input).filter(
    (v) => typeof v === "number" && Number.isInteger(v) && v > 0
  );
  if (candidateIds.length > 0) {
    const valid = await db.select({ id: chartOfAccounts.id }).from(chartOfAccounts).where(
      (0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(chartOfAccounts.companyId, companyId), (0, import_drizzle_orm9.inArray)(chartOfAccounts.id, candidateIds))
    );
    if (valid.length !== new Set(candidateIds).size) {
      throw new Error("Akun COA yang dipilih tidak berada dalam entitas perusahaan aktif.");
    }
  }
  const [updated] = await db.update(companyAccountingConfigs).set({
    ...input.arAccountId !== void 0 ? { arAccountId: input.arAccountId } : {},
    ...input.arIntercompanyAccountId !== void 0 ? { arIntercompanyAccountId: input.arIntercompanyAccountId } : {},
    ...input.apAccountId !== void 0 ? { apAccountId: input.apAccountId } : {},
    ...input.apIntercompanyAccountId !== void 0 ? { apIntercompanyAccountId: input.apIntercompanyAccountId } : {},
    ...input.salesRevenueAccountId !== void 0 ? { salesRevenueAccountId: input.salesRevenueAccountId } : {},
    ...input.maklonRevenueAccountId !== void 0 ? { maklonRevenueAccountId: input.maklonRevenueAccountId } : {},
    ...input.inventoryClearingAccountId !== void 0 ? { inventoryClearingAccountId: input.inventoryClearingAccountId } : {},
    ...input.expenseDefaultAccountId !== void 0 ? { expenseDefaultAccountId: input.expenseDefaultAccountId } : {},
    ...input.ppnOutAccountId !== void 0 ? { ppnOutAccountId: input.ppnOutAccountId } : {},
    ...input.ppnInAccountId !== void 0 ? { ppnInAccountId: input.ppnInAccountId } : {},
    ...input.bankDefaultAccountId !== void 0 ? { bankDefaultAccountId: input.bankDefaultAccountId } : {},
    ...input.cashDefaultAccountId !== void 0 ? { cashDefaultAccountId: input.cashDefaultAccountId } : {},
    ...input.cogsAccountId !== void 0 ? { cogsAccountId: input.cogsAccountId } : {},
    updatedAt: /* @__PURE__ */ new Date()
  }).where((0, import_drizzle_orm9.eq)(companyAccountingConfigs.companyId, companyId)).returning();
  await writeAuditLog(db, {
    companyId,
    userId: ctx.actorUserId ?? userId,
    action: "update_accounting_config",
    entityType: "company_accounting_config",
    entityId: updated?.id ?? null,
    summary: `Memperbarui pemetaan akun default perusahaan ${meta.code}`,
    afterJson: JSON.stringify(input)
  });
  return updated;
}
async function listJournalEntriesWithItems(ctx, filters) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  const conditions = [(0, import_drizzle_orm9.eq)(journalEntries.companyId, companyId)];
  if (filters?.state) conditions.push((0, import_drizzle_orm9.eq)(journalEntries.state, filters.state));
  if (filters?.journalId) conditions.push((0, import_drizzle_orm9.eq)(journalEntries.journalId, filters.journalId));
  const entries = await db.select().from(journalEntries).where((0, import_drizzle_orm9.and)(...conditions)).orderBy((0, import_drizzle_orm9.desc)(journalEntries.entryDate), (0, import_drizzle_orm9.desc)(journalEntries.id)).limit(filters?.limit ?? 200);
  const filteredEntries = entries.filter((e) => {
    if (filters?.dateFrom && e.entryDate < filters.dateFrom) return false;
    if (filters?.dateTo && e.entryDate > filters.dateTo) return false;
    return true;
  });
  const entryIds = filteredEntries.map((e) => e.id);
  const items = entryIds.length > 0 ? await db.select().from(journalItems).where((0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(journalItems.companyId, companyId), (0, import_drizzle_orm9.inArray)(journalItems.journalEntryId, entryIds))).orderBy((0, import_drizzle_orm9.asc)(journalItems.id)) : [];
  return { entries: filteredEntries, items };
}
async function createManualJournalEntry(userId, input, ctx) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const meta = await resolveCompanyMeta(tx, companyId, ctx);
    const { journals: companyJournals } = await ensureCompanyAccountingDefaults(
      tx,
      userId,
      companyId,
      meta.code,
      meta.companyRole
    );
    const chosenJournal = (input.journalId ? companyJournals.find((j) => j.id === input.journalId) : void 0) || companyJournals.find((j) => j.code === "MISC" || j.journalType === "general") || companyJournals[0];
    const res = await createAndPostJournalEntryInTx(tx, {
      companyId,
      journalId: chosenJournal?.id ?? null,
      entryDate: input.entryDate || todayDate(),
      ref: input.ref || "Memorial Manual",
      sourceDocType: "manual_journal",
      sourceDocId: null,
      notes: input.notes || null,
      actorUserId: ctx.actorUserId ?? userId,
      autoPost: input.autoPost !== false,
      lines: input.lines
    });
    await writeAuditLog(tx, {
      companyId,
      userId: ctx.actorUserId ?? userId,
      action: "create_manual_journal",
      entityType: "journal_entry",
      entityId: res.entry.id,
      summary: `Membuat jurnal manual ${res.entry.entryNumber} (${res.entry.state}) senilai Rp ${res.entry.totalDebit.toLocaleString("id-ID")}`,
      afterJson: JSON.stringify({
        entryNumber: res.entry.entryNumber,
        state: res.entry.state,
        totalDebit: res.entry.totalDebit
      })
    });
    return res;
  });
}
async function postJournalEntry(userId, journalEntryId, ctx) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const [je] = await tx.select().from(journalEntries).where((0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(journalEntries.id, journalEntryId), (0, import_drizzle_orm9.eq)(journalEntries.companyId, companyId))).for("update");
    if (!je) throw new Error("Jurnal tidak ditemukan pada entitas perusahaan aktif.");
    if (je.state === "posted") return { entry: je };
    if (je.state !== "draft") {
      throw new Error(`Jurnal ${je.entryNumber} berstatus "${je.state}" dan tidak dapat diposting.`);
    }
    const items = await tx.select().from(journalItems).where((0, import_drizzle_orm9.eq)(journalItems.journalEntryId, je.id));
    if (items.length < 2) {
      throw new Error(`Jurnal ${je.entryNumber} wajib memiliki minimal 2 baris item.`);
    }
    const totD = items.reduce((s, i) => s + Number(i.debit || 0), 0);
    const totC = items.reduce((s, i) => s + Number(i.credit || 0), 0);
    if (totD <= 0 || totD !== totC) {
      throw new Error(`Jurnal ${je.entryNumber} tidak seimbang: Debit ${totD} != Credit ${totC}.`);
    }
    const fiscalPeriodId = await assertOpenFiscalPeriod(tx, companyId, je.entryDate);
    const [posted] = await tx.update(journalEntries).set({
      state: "posted",
      fiscalPeriodId,
      totalDebit: totD,
      totalCredit: totC,
      postedByUserId: ctx.actorUserId ?? userId,
      postedAt: /* @__PURE__ */ new Date()
    }).where((0, import_drizzle_orm9.eq)(journalEntries.id, je.id)).returning();
    await writeAuditLog(tx, {
      companyId,
      userId: ctx.actorUserId ?? userId,
      action: "post_journal_entry",
      entityType: "journal_entry",
      entityId: posted.id,
      summary: `Posting jurnal ${posted.entryNumber} (Rp ${totD.toLocaleString("id-ID")})`
    });
    return { entry: posted, items };
  });
}
async function reverseJournalEntry(userId, journalEntryId, input, ctx) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const [orig] = await tx.select().from(journalEntries).where((0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(journalEntries.id, journalEntryId), (0, import_drizzle_orm9.eq)(journalEntries.companyId, companyId))).for("update");
    if (!orig) throw new Error("Jurnal tidak ditemukan pada perusahaan aktif.");
    if (orig.state === "reversed") {
      throw new Error(`Jurnal ${orig.entryNumber} sudah pernah dibatalkan/direverse sebelumnya.`);
    }
    if (orig.state !== "posted") {
      throw new Error(`Hanya jurnal berstatus Posted yang dapat di-reverse.`);
    }
    const origItems = await tx.select().from(journalItems).where((0, import_drizzle_orm9.eq)(journalItems.journalEntryId, orig.id)).orderBy((0, import_drizzle_orm9.asc)(journalItems.id));
    const revDate = (input?.entryDate || todayDate()).slice(0, 10);
    const revRes = await createAndPostJournalEntryInTx(tx, {
      companyId,
      journalId: orig.journalId,
      entryDate: revDate,
      ref: `REV ${orig.entryNumber}${orig.ref ? ` \xB7 ${orig.ref}` : ""}`,
      sourceDocType: orig.sourceDocType ? `${orig.sourceDocType}_reversal` : "reversal",
      sourceDocId: orig.sourceDocId,
      intercompanyTxId: orig.intercompanyTxId,
      reversalOfId: orig.id,
      notes: input?.reason?.trim() || `Pembalikan jurnal ${orig.entryNumber}`,
      actorUserId: ctx.actorUserId ?? userId,
      autoPost: true,
      lines: origItems.map((it) => ({
        accountId: it.accountId,
        partnerId: it.partnerId,
        label: `[Pembalikan] ${it.label}`,
        debit: it.credit,
        credit: it.debit
      }))
    });
    const [markedOrig] = await tx.update(journalEntries).set({ state: "reversed" }).where((0, import_drizzle_orm9.eq)(journalEntries.id, orig.id)).returning();
    if (orig.sourceDocType === "invoice" && orig.sourceDocId) {
      await tx.update(invoices).set({ reversalEntryId: revRes.entry.id }).where((0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(invoices.id, orig.sourceDocId), (0, import_drizzle_orm9.eq)(invoices.companyId, companyId)));
    }
    await writeAuditLog(tx, {
      companyId,
      userId: ctx.actorUserId ?? userId,
      action: "reverse_journal_entry",
      entityType: "journal_entry",
      entityId: revRes.entry.id,
      summary: `Membalik jurnal ${orig.entryNumber} -> ${revRes.entry.entryNumber}`,
      afterJson: JSON.stringify({
        originalEntryId: orig.id,
        reversalEntryId: revRes.entry.id,
        reversalNumber: revRes.entry.entryNumber
      })
    });
    return { originalEntry: markedOrig, reversalEntry: revRes.entry, reversalItems: revRes.items };
  });
}
async function backfillMissingJournalsForCompany(userId, ctx) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const meta = await resolveCompanyMeta(tx, companyId, ctx);
    await ensureCompanyAccountingDefaults(tx, userId, companyId, meta.code, meta.companyRole);
    const unjournaledInvoices = await tx.select().from(invoices).where(
      (0, import_drizzle_orm9.and)(
        (0, import_drizzle_orm9.eq)(invoices.companyId, companyId),
        (0, import_drizzle_orm9.inArray)(invoices.state, ["posted", "paid"]),
        (0, import_drizzle_orm9.isNull)(invoices.journalEntryId)
      )
    ).orderBy((0, import_drizzle_orm9.asc)(invoices.id));
    let generatedInvoiceJournals = 0;
    for (const inv of unjournaledInvoices) {
      const res = await generateJournalForInvoiceInTx(tx, userId, inv.id, ctx);
      if (res?.entry) generatedInvoiceJournals += 1;
    }
    const unjournaledPayments = await tx.select().from(payments).where(
      (0, import_drizzle_orm9.and)(
        (0, import_drizzle_orm9.eq)(payments.companyId, companyId),
        (0, import_drizzle_orm9.eq)(payments.state, "posted"),
        (0, import_drizzle_orm9.isNull)(payments.journalEntryId)
      )
    ).orderBy((0, import_drizzle_orm9.asc)(payments.id));
    let generatedPaymentJournals = 0;
    for (const pay of unjournaledPayments) {
      if (!pay.invoiceId) continue;
      const [inv] = await tx.select().from(invoices).where((0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(invoices.id, pay.invoiceId), (0, import_drizzle_orm9.eq)(invoices.companyId, companyId))).limit(1);
      if (!inv) continue;
      const pj = await createPaymentJournalInTx(
        tx,
        userId,
        {
          invoice: inv,
          paymentId: pay.id,
          paymentNumber: pay.paymentNumber,
          payAmount: pay.amount,
          paymentDate: pay.paymentDate,
          paymentMethod: pay.paymentMethod || "bank",
          journalId: pay.journalId,
          reference: pay.reference
        },
        ctx
      );
      await tx.update(payments).set({
        journalId: pj.journalId,
        coaAccountId: pj.coaAccountId,
        journalEntryId: pj.entry.id
      }).where((0, import_drizzle_orm9.eq)(payments.id, pay.id));
      generatedPaymentJournals += 1;
    }
    const paidInvoicesNoPay = await tx.select().from(invoices).where((0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(invoices.companyId, companyId), (0, import_drizzle_orm9.eq)(invoices.state, "paid"))).orderBy((0, import_drizzle_orm9.asc)(invoices.id));
    for (const inv of paidInvoicesNoPay) {
      if (inv.amount <= 0) continue;
      const existingPays = await tx.select({ id: payments.id }).from(payments).where((0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(payments.invoiceId, inv.id), (0, import_drizzle_orm9.eq)(payments.companyId, companyId))).limit(1);
      if (existingPays.length > 0) continue;
      const payDate = inv.postedAt ? toDateStr(inv.postedAt) : todayDate();
      const paymentNumber = await getNextCompanySequence(
        tx,
        companyId,
        "PAY",
        Number(payDate.slice(0, 4)) || (/* @__PURE__ */ new Date()).getFullYear()
      );
      const isInbound = inv.moveType === "out_invoice" || inv.moveType === "in_refund";
      const [createdPay] = await tx.insert(payments).values({
        companyId,
        paymentNumber,
        paymentType: isInbound ? "inbound" : "outbound",
        paymentMethod: "bank",
        partnerId: inv.partnerId,
        invoiceId: inv.id,
        amount: inv.amount,
        paymentDate: payDate,
        reference: inv.invoiceNumber,
        notes: "Backfill pelunasan historis",
        intercompanyTxId: inv.intercompanyTxId ?? null,
        state: "posted",
        createdByUserId: ctx.actorUserId ?? userId
      }).returning();
      const pj = await createPaymentJournalInTx(
        tx,
        userId,
        {
          invoice: inv,
          paymentId: createdPay.id,
          paymentNumber: createdPay.paymentNumber,
          payAmount: inv.amount,
          paymentDate: payDate,
          paymentMethod: "bank",
          reference: inv.invoiceNumber
        },
        ctx
      );
      await tx.update(payments).set({
        journalId: pj.journalId,
        coaAccountId: pj.coaAccountId,
        journalEntryId: pj.entry.id
      }).where((0, import_drizzle_orm9.eq)(payments.id, createdPay.id));
      await tx.update(invoices).set({ amountPaid: inv.amount, residualAmount: 0 }).where((0, import_drizzle_orm9.eq)(invoices.id, inv.id));
      generatedPaymentJournals += 1;
    }
    return {
      companyId,
      generatedInvoiceJournals,
      generatedPaymentJournals
    };
  });
}
function classifyAccountCategory(acc) {
  const t = (acc.accountType || "").toLowerCase();
  const c = acc.code || "";
  if (t === "pendapatan lainnya" || c.startsWith("81")) return "other_revenue";
  if (t === "pendapatan" || c.startsWith("4")) return "revenue";
  if (t === "harga pokok penjualan" || c.startsWith("5")) return "cogs";
  if (t === "pengeluaran lainnya" || c.startsWith("82")) return "other_expense";
  if (t === "beban" || t === "depresiasi" || c.startsWith("6")) return "expense";
  if (t === "utang" || t === "kartu kredit" || t === "kewajiban lancar" || t === "kewajiban tidak lancar" || c.startsWith("2")) {
    return "liability";
  }
  if (t === "ekuitas" || t === "penghasilan tahun berjalan" || c.startsWith("3") || c.startsWith("91")) {
    return "equity";
  }
  return "asset";
}
function computeAccountingReportFromData(data, reportType, filters) {
  const today = todayDate();
  const dateFrom = filters?.dateFrom || `${today.slice(0, 4)}-01-01`;
  const dateTo = filters?.dateTo || today;
  const companyId = data.companyId;
  const postedEntries = data.entries.filter(
    (e) => e.companyId === companyId && e.state === "posted" && e.entryDate <= dateTo
  );
  const entryMap = new Map(postedEntries.map((e) => [e.id, e]));
  const partnerMap = new Map(data.partners.map((p) => [p.id, p.name]));
  const accountMap = new Map(data.accounts.map((a) => [a.id, a]));
  const postedItems = data.items.filter(
    (it) => it.companyId === companyId && entryMap.has(it.journalEntryId)
  );
  if (reportType === "trial_balance") {
    const byAcc = /* @__PURE__ */ new Map();
    for (const acc of data.accounts) {
      byAcc.set(acc.id, {
        accountId: acc.id,
        code: acc.code,
        name: acc.name,
        accountType: acc.accountType,
        openingDebit: 0,
        openingCredit: 0,
        periodDebit: 0,
        periodCredit: 0
      });
    }
    for (const it of postedItems) {
      const je = entryMap.get(it.journalEntryId);
      const eDate = it.entryDate || je.entryDate;
      const row = byAcc.get(it.accountId);
      if (!row) continue;
      if (eDate < dateFrom) {
        row.openingDebit += Number(it.debit || 0);
        row.openingCredit += Number(it.credit || 0);
      } else {
        row.periodDebit += Number(it.debit || 0);
        row.periodCredit += Number(it.credit || 0);
      }
    }
    const rows = Array.from(byAcc.values()).map((r) => {
      const netEnd = r.openingDebit - r.openingCredit + (r.periodDebit - r.periodCredit);
      return {
        ...r,
        endingDebit: netEnd > 0 ? netEnd : 0,
        endingCredit: netEnd < 0 ? Math.abs(netEnd) : 0
      };
    }).filter(
      (r) => r.openingDebit !== 0 || r.openingCredit !== 0 || r.periodDebit !== 0 || r.periodCredit !== 0
    ).sort((a, b) => a.code.localeCompare(b.code));
    const totals = rows.reduce(
      (acc, r) => ({
        openingDebit: acc.openingDebit + r.openingDebit,
        openingCredit: acc.openingCredit + r.openingCredit,
        periodDebit: acc.periodDebit + r.periodDebit,
        periodCredit: acc.periodCredit + r.periodCredit,
        endingDebit: acc.endingDebit + r.endingDebit,
        endingCredit: acc.endingCredit + r.endingCredit
      }),
      {
        openingDebit: 0,
        openingCredit: 0,
        periodDebit: 0,
        periodCredit: 0,
        endingDebit: 0,
        endingCredit: 0
      }
    );
    return {
      reportType,
      companyId,
      dateFrom,
      dateTo,
      rows,
      totals,
      isBalanced: totals.periodDebit === totals.periodCredit && totals.endingDebit === totals.endingCredit
    };
  }
  if (reportType === "profit_loss") {
    const periodItems = postedItems.filter((it) => {
      const eDate = it.entryDate || entryMap.get(it.journalEntryId).entryDate;
      return eDate >= dateFrom && eDate <= dateTo;
    });
    const netByAccount = /* @__PURE__ */ new Map();
    for (const it of periodItems) {
      const cur = netByAccount.get(it.accountId) || { debit: 0, credit: 0 };
      cur.debit += Number(it.debit || 0);
      cur.credit += Number(it.credit || 0);
      netByAccount.set(it.accountId, cur);
    }
    const revenueRows = [];
    const cogsRows = [];
    const expenseRows = [];
    const otherIncomeRows = [];
    const otherExpenseRows = [];
    for (const acc of data.accounts) {
      const m = netByAccount.get(acc.id);
      if (!m) continue;
      const cat = classifyAccountCategory(acc);
      if (cat === "revenue") {
        const amt = m.credit - m.debit;
        if (amt !== 0) revenueRows.push({ accountId: acc.id, code: acc.code, name: acc.name, amount: amt });
      } else if (cat === "other_revenue") {
        const amt = m.credit - m.debit;
        if (amt !== 0) otherIncomeRows.push({ accountId: acc.id, code: acc.code, name: acc.name, amount: amt });
      } else if (cat === "cogs") {
        const amt = m.debit - m.credit;
        if (amt !== 0) cogsRows.push({ accountId: acc.id, code: acc.code, name: acc.name, amount: amt });
      } else if (cat === "expense") {
        const amt = m.debit - m.credit;
        if (amt !== 0) expenseRows.push({ accountId: acc.id, code: acc.code, name: acc.name, amount: amt });
      } else if (cat === "other_expense") {
        const amt = m.debit - m.credit;
        if (amt !== 0) otherExpenseRows.push({ accountId: acc.id, code: acc.code, name: acc.name, amount: amt });
      }
    }
    const totalRevenue = revenueRows.reduce((s, r) => s + r.amount, 0);
    const totalCogs = cogsRows.reduce((s, r) => s + r.amount, 0);
    const grossProfit = totalRevenue - totalCogs;
    const totalOperatingExpense = expenseRows.reduce((s, r) => s + r.amount, 0);
    const operatingProfit = grossProfit - totalOperatingExpense;
    const totalOtherIncome = otherIncomeRows.reduce((s, r) => s + r.amount, 0);
    const totalOtherExpense = otherExpenseRows.reduce((s, r) => s + r.amount, 0);
    const netProfit = operatingProfit + totalOtherIncome - totalOtherExpense;
    return {
      reportType,
      companyId,
      dateFrom,
      dateTo,
      revenueRows,
      cogsRows,
      expenseRows,
      otherIncomeRows,
      otherExpenseRows,
      totalRevenue,
      totalCogs,
      grossProfit,
      totalOperatingExpense,
      operatingProfit,
      totalOtherIncome,
      totalOtherExpense,
      netProfit
    };
  }
  if (reportType === "balance_sheet") {
    const netByAccount = /* @__PURE__ */ new Map();
    for (const it of postedItems) {
      const cur = netByAccount.get(it.accountId) || { debit: 0, credit: 0 };
      cur.debit += Number(it.debit || 0);
      cur.credit += Number(it.credit || 0);
      netByAccount.set(it.accountId, cur);
    }
    const assetRows = [];
    const liabilityRows = [];
    const equityRows = [];
    let currentYearEarnings = 0;
    for (const acc of data.accounts) {
      const m = netByAccount.get(acc.id);
      if (!m) continue;
      const cat = classifyAccountCategory(acc);
      if (cat === "asset") {
        const bal = m.debit - m.credit;
        if (bal !== 0) assetRows.push({ accountId: acc.id, code: acc.code, name: acc.name, accountType: acc.accountType, balance: bal });
      } else if (cat === "liability") {
        const bal = m.credit - m.debit;
        if (bal !== 0) liabilityRows.push({ accountId: acc.id, code: acc.code, name: acc.name, accountType: acc.accountType, balance: bal });
      } else if (cat === "equity") {
        const bal = m.credit - m.debit;
        if (bal !== 0) equityRows.push({ accountId: acc.id, code: acc.code, name: acc.name, accountType: acc.accountType, balance: bal });
      } else if (cat === "revenue" || cat === "other_revenue") {
        currentYearEarnings += m.credit - m.debit;
      } else {
        currentYearEarnings -= m.debit - m.credit;
      }
    }
    if (currentYearEarnings !== 0) {
      equityRows.push({
        accountId: -1,
        code: "39999999",
        name: "Laba/Rugi Tahun Berjalan (Ledger Otomatis)",
        accountType: "Penghasilan Tahun Berjalan",
        balance: currentYearEarnings
      });
    }
    const totalAssets = assetRows.reduce((s, r) => s + r.balance, 0);
    const totalLiabilities = liabilityRows.reduce((s, r) => s + r.balance, 0);
    const totalEquity = equityRows.reduce((s, r) => s + r.balance, 0);
    return {
      reportType,
      companyId,
      asOfDate: dateTo,
      assetRows,
      liabilityRows,
      equityRows,
      currentYearEarnings,
      totalAssets,
      totalLiabilities,
      totalEquity,
      totalLiabilitiesAndEquity: totalLiabilities + totalEquity,
      isBalanced: totalAssets === totalLiabilities + totalEquity
    };
  }
  if (reportType === "ar_aging" || reportType === "ap_aging") {
    const isAr = reportType === "ar_aging";
    const targetMoveTypes = isAr ? /* @__PURE__ */ new Set(["out_invoice"]) : /* @__PURE__ */ new Set(["in_bill"]);
    const asOfMs = (/* @__PURE__ */ new Date(`${dateTo}T00:00:00Z`)).getTime();
    const openDocs = data.invoices.filter((inv) => {
      if (inv.companyId && inv.companyId !== companyId) return false;
      if (!targetMoveTypes.has(inv.moveType)) return false;
      if (inv.state !== "posted") return false;
      const residual = inv.residualAmount !== null && inv.residualAmount !== void 0 ? Math.max(0, Number(inv.residualAmount)) : Math.max(0, Number(inv.amount || 0) - Number(inv.amountPaid || 0));
      return residual > 0;
    });
    const partnerBuckets = /* @__PURE__ */ new Map();
    for (const inv of openDocs) {
      const residual = inv.residualAmount !== null && inv.residualAmount !== void 0 ? Math.max(0, Number(inv.residualAmount)) : Math.max(0, Number(inv.amount || 0) - Number(inv.amountPaid || 0));
      const dueMs = (/* @__PURE__ */ new Date(`${(inv.dueDate || dateTo).slice(0, 10)}T00:00:00Z`)).getTime();
      const daysOverdue = Math.max(0, Math.floor((asOfMs - dueMs) / 864e5));
      const bucket = daysOverdue <= 0 ? "current" : daysOverdue <= 30 ? "1_30" : daysOverdue <= 60 ? "31_60" : daysOverdue <= 90 ? "61_90" : "over_90";
      let row = partnerBuckets.get(inv.partnerId);
      if (!row) {
        row = {
          partnerId: inv.partnerId,
          partnerName: partnerMap.get(inv.partnerId) || `Partner #${inv.partnerId}`,
          current: 0,
          days1_30: 0,
          days31_60: 0,
          days61_90: 0,
          over90: 0,
          total: 0,
          documents: []
        };
        partnerBuckets.set(inv.partnerId, row);
      }
      if (bucket === "current") row.current += residual;
      else if (bucket === "1_30") row.days1_30 += residual;
      else if (bucket === "31_60") row.days31_60 += residual;
      else if (bucket === "61_90") row.days61_90 += residual;
      else row.over90 += residual;
      row.total += residual;
      row.documents.push({
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        invoiceScope: inv.invoiceScope ?? null,
        isIntercompany: inv.invoiceScope === "shi_maklon_service" || inv.invoiceScope === "intercompany_maklon_bill",
        dueDate: inv.dueDate,
        daysOverdue,
        totalAmount: inv.amount,
        amountPaid: Number(inv.amountPaid || 0),
        residualAmount: residual,
        bucket
      });
    }
    const rows = Array.from(partnerBuckets.values()).sort((a, b) => b.total - a.total);
    const totals = rows.reduce(
      (acc, r) => ({
        current: acc.current + r.current,
        days1_30: acc.days1_30 + r.days1_30,
        days31_60: acc.days31_60 + r.days31_60,
        days61_90: acc.days61_90 + r.days61_90,
        over90: acc.over90 + r.over90,
        total: acc.total + r.total
      }),
      { current: 0, days1_30: 0, days31_60: 0, days61_90: 0, over90: 0, total: 0 }
    );
    return {
      reportType,
      companyId,
      asOfDate: dateTo,
      rows,
      totals
    };
  }
  const ledgerLines = postedItems.filter((it) => {
    if (filters?.accountId && it.accountId !== filters.accountId) return false;
    const eDate = it.entryDate || entryMap.get(it.journalEntryId).entryDate;
    return eDate >= dateFrom && eDate <= dateTo;
  }).map((it) => {
    const je = entryMap.get(it.journalEntryId);
    const acc = accountMap.get(it.accountId);
    return {
      id: it.id,
      accountId: it.accountId,
      accountCode: acc?.code || "",
      accountName: acc?.name || "",
      entryId: je.id,
      entryNumber: je.entryNumber,
      entryDate: it.entryDate || je.entryDate,
      ref: je.ref,
      partnerName: it.partnerId ? partnerMap.get(it.partnerId) || null : null,
      label: it.label,
      debit: Number(it.debit || 0),
      credit: Number(it.credit || 0),
      reconciled: Boolean(it.reconciled)
    };
  }).sort((a, b) => a.accountCode.localeCompare(b.accountCode) || a.entryDate.localeCompare(b.entryDate) || a.id - b.id);
  return {
    reportType: "general_ledger",
    companyId,
    dateFrom,
    dateTo,
    rows: ledgerLines,
    totalDebit: ledgerLines.reduce((s, r) => s + r.debit, 0),
    totalCredit: ledgerLines.reduce((s, r) => s + r.credit, 0)
  };
}
async function generateAccountingReport(userId, reportType, filters, ctx) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  const meta = await resolveCompanyMeta(db, companyId, ctx);
  await ensureCompanyAccountingDefaults(db, userId, companyId, meta.code, meta.companyRole);
  const [acctRows, jeRows, jiRows, invRows, partnerRows] = await Promise.all([
    db.select().from(chartOfAccounts).where((0, import_drizzle_orm9.eq)(chartOfAccounts.companyId, companyId)).orderBy((0, import_drizzle_orm9.asc)(chartOfAccounts.code)),
    db.select().from(journalEntries).where((0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(journalEntries.companyId, companyId), (0, import_drizzle_orm9.eq)(journalEntries.state, "posted"))).orderBy((0, import_drizzle_orm9.asc)(journalEntries.entryDate), (0, import_drizzle_orm9.asc)(journalEntries.id)),
    db.select().from(journalItems).where((0, import_drizzle_orm9.eq)(journalItems.companyId, companyId)).orderBy((0, import_drizzle_orm9.asc)(journalItems.id)),
    db.select().from(invoices).where((0, import_drizzle_orm9.eq)(invoices.companyId, companyId)),
    db.select({ id: partners.id, name: partners.name }).from(partners).where(
      (0, import_drizzle_orm9.and)(
        (0, import_drizzle_orm9.eq)(partners.userId, userId),
        (0, import_drizzle_orm9.or)((0, import_drizzle_orm9.eq)(partners.companyId, companyId), (0, import_drizzle_orm9.eq)(partners.isShared, true), (0, import_drizzle_orm9.isNull)(partners.companyId))
      )
    )
  ]);
  return computeAccountingReportFromData(
    {
      companyId,
      accounts: acctRows,
      entries: jeRows,
      items: jiRows,
      invoices: invRows,
      partners: partnerRows
    },
    reportType,
    filters
  );
}
async function updateFiscalPeriodStatus(userId, periodId, status, ctx) {
  assertCompanyContext(ctx);
  const companyId = ctx.companyId;
  if (!["open", "locked", "closed"].includes(status)) {
    throw new Error("Status periode fiskal harus open, locked, atau closed.");
  }
  const [existing] = await db.select().from(fiscalPeriods).where((0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(fiscalPeriods.id, periodId), (0, import_drizzle_orm9.eq)(fiscalPeriods.companyId, companyId))).limit(1);
  if (!existing) {
    throw new Error("Periode fiskal tidak ditemukan pada perusahaan aktif.");
  }
  const [updated] = await db.update(fiscalPeriods).set({ status }).where((0, import_drizzle_orm9.and)((0, import_drizzle_orm9.eq)(fiscalPeriods.id, periodId), (0, import_drizzle_orm9.eq)(fiscalPeriods.companyId, companyId))).returning();
  await writeAuditLog(db, {
    companyId,
    userId: ctx.actorUserId ?? userId,
    action: "update_fiscal_period",
    entityType: "fiscal_period",
    entityId: updated.id,
    summary: `Mengubah status periode fiskal ${updated.name} menjadi ${status}`,
    afterJson: JSON.stringify({ periodId: updated.id, name: updated.name, status })
  });
  return updated;
}
var import_drizzle_orm9;
var init_step7 = __esm({
  "src/db/step7.ts"() {
    import_drizzle_orm9 = require("drizzle-orm");
    init_db();
    init_bootstrap();
    init_coa();
    init_companies();
    init_schema();
  }
});

// src/db/step6.ts
var step6_exports = {};
__export(step6_exports, {
  createCustomerDeliveryOrder: () => createCustomerDeliveryOrder,
  createDeliveryInstruction: () => createDeliveryInstruction,
  createInternalWarehouseDo: () => createInternalWarehouseDo,
  createShiServiceInvoiceDraft: () => createShiServiceInvoiceDraft,
  createTradingSalesInvoiceDraft: () => createTradingSalesInvoiceDraft,
  listFgReadyToShip: () => listFgReadyToShip,
  payStep6Invoice: () => payStep6Invoice,
  pickInternalWarehouseDo: () => pickInternalWarehouseDo,
  postStep6Invoice: () => postStep6Invoice,
  recomputeSoDeliveredAndSyncStatus: () => recomputeSoDeliveredAndSyncStatus,
  recomputeSoInvoicedAndSyncStatus: () => recomputeSoInvoicedAndSyncStatus,
  sendDeliveryInstruction: () => sendDeliveryInstruction,
  syncSalesOrderDeliveryAndInvoiceStatuses: () => syncSalesOrderDeliveryAndInvoiceStatuses,
  updateCustomerDoTracking: () => updateCustomerDoTracking,
  validateInternalWarehouseDo: () => validateInternalWarehouseDo
});
function todayDate2() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
}
function addDaysDate(days) {
  const d = /* @__PURE__ */ new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
function roundQty(val) {
  return Math.round(val * 100) / 100;
}
async function getDefaultTaxRate(tx, userId) {
  const [settings] = await tx.select({ defaultTaxRate: appSettings.defaultTaxRate }).from(appSettings).where((0, import_drizzle_orm10.eq)(appSettings.userId, userId)).limit(1);
  return Number(settings?.defaultTaxRate ?? 11);
}
async function resolveTradingChainForShiSo(tx, shiSo) {
  let maklonPo = null;
  if (shiSo.sourceIntercompanyPoId) {
    const [po] = await tx.select().from(purchaseOrders).where((0, import_drizzle_orm10.eq)(purchaseOrders.id, shiSo.sourceIntercompanyPoId)).limit(1);
    maklonPo = po ?? null;
  } else {
    const [icPoLink] = await tx.select({ sourceDocId: intercompanyTransactions.sourceDocId }).from(intercompanyTransactions).where(
      (0, import_drizzle_orm10.and)(
        (0, import_drizzle_orm10.eq)(intercompanyTransactions.targetDocType, "sales_order"),
        (0, import_drizzle_orm10.eq)(intercompanyTransactions.targetDocId, shiSo.id),
        (0, import_drizzle_orm10.eq)(intercompanyTransactions.sourceDocType, "purchase_order")
      )
    ).orderBy((0, import_drizzle_orm10.desc)(intercompanyTransactions.id)).limit(1);
    if (icPoLink?.sourceDocId) {
      const [po] = await tx.select().from(purchaseOrders).where((0, import_drizzle_orm10.eq)(purchaseOrders.id, icPoLink.sourceDocId)).limit(1);
      maklonPo = po ?? null;
    }
  }
  let tradingSalesOrderId = maklonPo?.sourceSalesOrderId ?? null;
  let tradingSo = null;
  if (tradingSalesOrderId) {
    const [trdSo] = await tx.select().from(salesOrders).where((0, import_drizzle_orm10.eq)(salesOrders.id, tradingSalesOrderId)).limit(1);
    tradingSo = trdSo ?? null;
  } else if (shiSo.customerOrderRef && shiSo.tradingCompanyId) {
    const [trdSo] = await tx.select().from(salesOrders).where(
      (0, import_drizzle_orm10.and)(
        (0, import_drizzle_orm10.eq)(salesOrders.companyId, shiSo.tradingCompanyId),
        (0, import_drizzle_orm10.eq)(salesOrders.orderNumber, shiSo.customerOrderRef),
        (0, import_drizzle_orm10.ne)(salesOrders.state, "cancelled")
      )
    ).limit(1);
    if (trdSo) {
      tradingSo = trdSo;
      tradingSalesOrderId = trdSo.id;
    }
  }
  const tradingCompanyId = shiSo.tradingCompanyId ?? maklonPo?.buyerCompanyId ?? maklonPo?.companyId ?? tradingSo?.companyId ?? null;
  const finalCustomerId = tradingSo?.clientId ?? shiSo.finalCustomerId ?? shiSo.clientId ?? null;
  return {
    tradingCompanyId,
    tradingSalesOrderId: tradingSo?.id ?? null,
    tradingSo,
    maklonPo,
    finalCustomerId
  };
}
async function ensureSoProductLines(tx, so) {
  const existing = await tx.select().from(salesOrderLines).where((0, import_drizzle_orm10.and)((0, import_drizzle_orm10.eq)(salesOrderLines.salesOrderId, so.id), (0, import_drizzle_orm10.eq)(salesOrderLines.lineType, "product"))).orderBy((0, import_drizzle_orm10.asc)(salesOrderLines.lineOrder), (0, import_drizzle_orm10.asc)(salesOrderLines.id));
  if (existing.length > 0) return existing;
  if (!so.productId || !so.companyId) {
    return [];
  }
  const [prod] = await tx.select().from(products).where((0, import_drizzle_orm10.eq)(products.id, so.productId)).limit(1);
  const [inserted] = await tx.insert(salesOrderLines).values({
    userId: so.userId,
    companyId: so.companyId,
    salesOrderId: so.id,
    lineOrder: 1,
    lineType: "product",
    productId: so.productId,
    bomId: so.bomId ?? null,
    requiresManufacturing: so.soScope !== "trading_customer_so",
    description: prod?.name || "Produk Herbal",
    uom: prod?.uom || "Unit",
    qtyOrdered: String(so.qtyOrdered),
    qtyInstructed: "0.00",
    qtyDelivered: "0.00",
    qtyInvoiced: "0.00",
    maklonFeePerUnit: so.soScope === "shi_maklon_service" ? so.unitPrice : 0,
    unitPrice: so.unitPrice,
    taxRate: 0,
    subtotal: so.totalAmount
  }).returning();
  return [inserted];
}
async function syncSalesOrderDeliveryAndInvoiceStatuses(tx, soId) {
  const [so] = await tx.select().from(salesOrders).where((0, import_drizzle_orm10.eq)(salesOrders.id, soId)).limit(1);
  if (!so || so.state === "cancelled") return;
  const lines = await tx.select().from(salesOrderLines).where((0, import_drizzle_orm10.and)((0, import_drizzle_orm10.eq)(salesOrderLines.salesOrderId, soId), (0, import_drizzle_orm10.eq)(salesOrderLines.lineType, "product")));
  if (lines.length === 0) return;
  const totalOrdered = lines.reduce((s, l) => s + Number(l.qtyOrdered || 0), 0);
  const totalDelivered = lines.reduce((s, l) => s + Number(l.qtyDelivered || 0), 0);
  const totalInvoiced = lines.reduce((s, l) => s + Number(l.qtyInvoiced || 0), 0);
  const deliveryStatus = totalDelivered <= 1e-3 ? "nothing" : totalDelivered >= totalOrdered - 1e-3 ? "full" : "partial";
  const invoiceStatus = totalDelivered <= 1e-3 && totalInvoiced <= 1e-3 ? "no" : totalInvoiced <= 1e-3 ? "to_invoice" : totalInvoiced >= totalOrdered - 1e-3 ? "invoiced" : "partial";
  let nextState = so.state;
  const isLocked = LOCKED_SO_STATES.has(so.state);
  if (invoiceStatus === "invoiced") {
    nextState = isLocked ? "invoiced" : "invoiced_unlocked";
  } else if (deliveryStatus === "full" && !["invoiced", "invoiced_unlocked"].includes(so.state)) {
    nextState = isLocked ? "delivered" : "delivered_unlocked";
  }
  await tx.update(salesOrders).set({
    deliveryStatus,
    invoiceStatus,
    ...nextState !== so.state ? { state: nextState } : {}
  }).where((0, import_drizzle_orm10.eq)(salesOrders.id, soId));
}
function allocateQtyAcrossSoLines(soLines, qtyByLineId, qtyByProductUnmatched) {
  const allocated = /* @__PURE__ */ new Map();
  for (const sl of soLines) {
    allocated.set(sl.id, roundQty(qtyByLineId.get(sl.id) || 0));
  }
  for (const [productId, rawQty] of qtyByProductUnmatched.entries()) {
    let remaining = roundQty(rawQty);
    if (remaining <= 0) continue;
    const matching = soLines.filter((sl) => sl.productId === productId);
    const targets = matching.length > 0 ? matching : soLines.length === 1 ? [soLines[0]] : [];
    if (targets.length === 0) continue;
    for (let i = 0; i < targets.length; i += 1) {
      const target = targets[i];
      const already = allocated.get(target.id) || 0;
      const cap = Math.max(0, roundQty(Number(target.qtyOrdered || 0) - already));
      const add = i === targets.length - 1 ? remaining : Math.min(remaining, cap);
      if (add > 0) {
        allocated.set(target.id, roundQty(already + add));
        remaining = roundQty(remaining - add);
      }
      if (remaining <= 1e-3) break;
    }
  }
  return allocated;
}
async function recomputeSoDeliveredAndSyncStatus(tx, soId) {
  const [so] = await tx.select().from(salesOrders).where((0, import_drizzle_orm10.eq)(salesOrders.id, soId)).limit(1);
  if (!so || so.state === "cancelled") return;
  const soLines = await ensureSoProductLines(tx, so);
  if (soLines.length === 0) return;
  const validatedDos = await tx.select({ id: internalWarehouseDos.id }).from(internalWarehouseDos).where(
    (0, import_drizzle_orm10.and)(
      (0, import_drizzle_orm10.or)(
        (0, import_drizzle_orm10.eq)(internalWarehouseDos.salesOrderId, so.id),
        (0, import_drizzle_orm10.eq)(internalWarehouseDos.tradingSalesOrderId, so.id)
      ),
      (0, import_drizzle_orm10.eq)(internalWarehouseDos.status, "done"),
      (0, import_drizzle_orm10.eq)(internalWarehouseDos.stockDeducted, true)
    )
  );
  if (validatedDos.length > 0) {
    const validatedDoIds = validatedDos.map((d) => d.id);
    const validatedDoLines = await tx.select().from(internalWarehouseDoLines).where((0, import_drizzle_orm10.inArray)(internalWarehouseDoLines.internalDoId, validatedDoIds));
    const soLineIdSet = new Set(soLines.map((l) => l.id));
    const qtyByLineId = /* @__PURE__ */ new Map();
    const qtyByProductUnmatched = /* @__PURE__ */ new Map();
    for (const dl of validatedDoLines) {
      const qtyIssued = Number(dl.qtyIssuedActual || 0) > 0 ? roundQty(Number(dl.qtyIssuedActual)) : roundQty(Number(dl.qtyPlanned || 0));
      if (qtyIssued <= 0) continue;
      if (dl.soLineId && soLineIdSet.has(dl.soLineId)) {
        qtyByLineId.set(dl.soLineId, roundQty((qtyByLineId.get(dl.soLineId) || 0) + qtyIssued));
      } else {
        qtyByProductUnmatched.set(
          dl.productId,
          roundQty((qtyByProductUnmatched.get(dl.productId) || 0) + qtyIssued)
        );
      }
    }
    const finalByLineId = allocateQtyAcrossSoLines(soLines, qtyByLineId, qtyByProductUnmatched);
    for (const sl of soLines) {
      const nextDelivered = roundQty(finalByLineId.get(sl.id) || 0);
      await tx.update(salesOrderLines).set({ qtyDelivered: nextDelivered.toFixed(2) }).where((0, import_drizzle_orm10.eq)(salesOrderLines.id, sl.id));
    }
  }
  await syncSalesOrderDeliveryAndInvoiceStatuses(tx, so.id);
}
async function recomputeSoInvoicedAndSyncStatus(tx, soId) {
  const [so] = await tx.select().from(salesOrders).where((0, import_drizzle_orm10.eq)(salesOrders.id, soId)).limit(1);
  if (!so || so.state === "cancelled") return;
  const soLines = await ensureSoProductLines(tx, so);
  if (soLines.length === 0) return;
  const postedInvs = await tx.select().from(invoices).where(
    (0, import_drizzle_orm10.and)(
      (0, import_drizzle_orm10.eq)(invoices.salesOrderId, so.id),
      (0, import_drizzle_orm10.eq)(invoices.moveType, "out_invoice"),
      (0, import_drizzle_orm10.inArray)(invoices.state, ["posted", "paid"])
    )
  );
  if (postedInvs.length > 0) {
    const invIds = postedInvs.map((i) => i.id);
    const invLineRows = await tx.select().from(invoiceLines).where((0, import_drizzle_orm10.inArray)(invoiceLines.invoiceId, invIds));
    const linesByInvId = /* @__PURE__ */ new Map();
    for (const il of invLineRows) {
      const arr = linesByInvId.get(il.invoiceId) || [];
      arr.push(il);
      linesByInvId.set(il.invoiceId, arr);
    }
    const soLineIdSet = new Set(soLines.map((l) => l.id));
    const qtyByLineId = /* @__PURE__ */ new Map();
    const qtyByProductUnmatched = /* @__PURE__ */ new Map();
    for (const inv of postedInvs) {
      const ilRows = linesByInvId.get(inv.id) || [];
      if (ilRows.length > 0) {
        for (const il of ilRows) {
          const qty = roundQty(Number(il.qty || 0));
          if (qty <= 0) continue;
          if (il.soLineId && soLineIdSet.has(il.soLineId)) {
            qtyByLineId.set(il.soLineId, roundQty((qtyByLineId.get(il.soLineId) || 0) + qty));
          } else if (il.productId) {
            qtyByProductUnmatched.set(
              il.productId,
              roundQty((qtyByProductUnmatched.get(il.productId) || 0) + qty)
            );
          } else if (soLines[0]) {
            qtyByLineId.set(soLines[0].id, roundQty((qtyByLineId.get(soLines[0].id) || 0) + qty));
          }
        }
      } else {
        const primaryLine = soLines[0];
        const refUnitPrice = Number(primaryLine?.unitPrice || so.unitPrice || 0);
        const estQty = refUnitPrice > 0 ? roundQty(Math.max(0, Number(inv.amount || 0) / refUnitPrice)) : roundQty(Number(primaryLine?.qtyDelivered || so.qtyOrdered || 0));
        if (estQty > 0 && primaryLine) {
          const cap = Number(primaryLine.qtyDelivered || 0) > 0 ? Number(primaryLine.qtyDelivered) : Number(primaryLine.qtyOrdered || 0);
          qtyByLineId.set(
            primaryLine.id,
            roundQty((qtyByLineId.get(primaryLine.id) || 0) + Math.min(estQty, cap || estQty))
          );
        }
      }
    }
    const finalByLineId = allocateQtyAcrossSoLines(soLines, qtyByLineId, qtyByProductUnmatched);
    for (const sl of soLines) {
      const nextInvoiced = roundQty(finalByLineId.get(sl.id) || 0);
      await tx.update(salesOrderLines).set({ qtyInvoiced: nextInvoiced.toFixed(2) }).where((0, import_drizzle_orm10.eq)(salesOrderLines.id, sl.id));
    }
  } else {
    for (const sl of soLines) {
      if (Number(sl.qtyInvoiced || 0) !== 0) {
        await tx.update(salesOrderLines).set({ qtyInvoiced: "0.00" }).where((0, import_drizzle_orm10.eq)(salesOrderLines.id, sl.id));
      }
    }
  }
  await syncSalesOrderDeliveryAndInvoiceStatuses(tx, so.id);
}
async function listFgReadyToShip(userId, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const activeCompanyId = ctx.companyId;
  const isShi = ctx.companyRole === "manufacturer_maklon";
  const lots = await db.select().from(stockLots).where(
    (0, import_drizzle_orm10.and)(
      (0, import_drizzle_orm10.eq)(stockLots.userId, userId),
      (0, import_drizzle_orm10.inArray)(stockLots.warehouseLocation, ["WH-SHI/FG", "WH/Finished-Goods"]),
      (0, import_drizzle_orm10.eq)(stockLots.stockStatus, "available"),
      (0, import_drizzle_orm10.eq)(stockLots.qcStatus, "passed"),
      import_drizzle_orm10.sql`CAST(${stockLots.qtyOnHand} AS NUMERIC) > 0`,
      isShi ? (0, import_drizzle_orm10.or)((0, import_drizzle_orm10.eq)(stockLots.physicalCompanyId, activeCompanyId), (0, import_drizzle_orm10.eq)(stockLots.companyId, activeCompanyId)) : (0, import_drizzle_orm10.eq)(stockLots.ownerCompanyId, activeCompanyId)
    )
  ).orderBy((0, import_drizzle_orm10.asc)(import_drizzle_orm10.sql`COALESCE(${stockLots.expiryDate}, '9999-12-31')`), (0, import_drizzle_orm10.asc)(stockLots.id));
  const openDos = await db.select({ id: internalWarehouseDos.id }).from(internalWarehouseDos).where(
    (0, import_drizzle_orm10.and)(
      isShi ? (0, import_drizzle_orm10.eq)(internalWarehouseDos.companyId, activeCompanyId) : (0, import_drizzle_orm10.eq)(internalWarehouseDos.ownerCompanyId, activeCompanyId),
      (0, import_drizzle_orm10.inArray)(internalWarehouseDos.status, ["draft", "picking", "ready"]),
      (0, import_drizzle_orm10.eq)(internalWarehouseDos.stockDeducted, false)
    )
  );
  const openDoIds = openDos.map((d) => d.id);
  const openDoLines = openDoIds.length > 0 ? await db.select().from(internalWarehouseDoLines).where((0, import_drizzle_orm10.inArray)(internalWarehouseDoLines.internalDoId, openDoIds)) : [];
  const reservedByLot = /* @__PURE__ */ new Map();
  for (const line of openDoLines) {
    if (!line.lotId) continue;
    const qty = Number(line.qtyIssuedActual || 0) > 0 ? Number(line.qtyIssuedActual) : Number(line.qtyPlanned || 0);
    reservedByLot.set(line.lotId, (reservedByLot.get(line.lotId) || 0) + qty);
  }
  const prodIds = Array.from(new Set(lots.map((l) => l.productId)));
  const prodRows = prodIds.length > 0 ? await db.select().from(products).where((0, import_drizzle_orm10.inArray)(products.id, prodIds)) : [];
  const prodMap = new Map(prodRows.map((p) => [p.id, p]));
  const readyLots = lots.map((lot) => {
    const prod = prodMap.get(lot.productId);
    const onHand = Number(lot.qtyOnHand || 0);
    const doReserved = reservedByLot.get(lot.id) || 0;
    const lotReserved = Math.max(Number(lot.qtyReserved || 0), doReserved);
    const availableForDo = Math.max(0, roundQty(onHand - lotReserved));
    return {
      lotId: lot.id,
      lotNumber: lot.lotNumber,
      productId: lot.productId,
      productSku: prod?.sku || "",
      productName: prod?.name || "Produk Jadi",
      uom: prod?.uom || "Unit",
      warehouseLocation: lot.warehouseLocation,
      ownerCompanyId: lot.ownerCompanyId,
      physicalCompanyId: lot.physicalCompanyId,
      expiryDate: lot.expiryDate,
      qtyOnHand: onHand,
      qtyReserved: lotReserved,
      qtyAvailableForDo: availableForDo
    };
  });
  const soRows = await db.select().from(salesOrders).where(
    (0, import_drizzle_orm10.and)(
      (0, import_drizzle_orm10.eq)(salesOrders.userId, userId),
      (0, import_drizzle_orm10.eq)(salesOrders.companyId, activeCompanyId),
      (0, import_drizzle_orm10.ne)(salesOrders.state, "draft"),
      (0, import_drizzle_orm10.ne)(salesOrders.state, "cancelled")
    )
  ).orderBy((0, import_drizzle_orm10.desc)(salesOrders.id));
  const soIds = soRows.map((s) => s.id);
  const soLineRows = soIds.length > 0 ? await db.select().from(salesOrderLines).where((0, import_drizzle_orm10.and)((0, import_drizzle_orm10.inArray)(salesOrderLines.salesOrderId, soIds), (0, import_drizzle_orm10.eq)(salesOrderLines.lineType, "product"))) : [];
  const availableByProduct = /* @__PURE__ */ new Map();
  for (const l of readyLots) {
    availableByProduct.set(l.productId, (availableByProduct.get(l.productId) || 0) + l.qtyAvailableForDo);
  }
  const linesBySo = /* @__PURE__ */ new Map();
  for (const line of soLineRows) {
    const arr = linesBySo.get(line.salesOrderId) || [];
    arr.push(line);
    linesBySo.set(line.salesOrderId, arr);
  }
  const readyOrders = soRows.map((so) => {
    const lines = linesBySo.get(so.id) || [];
    const totalOrdered = lines.length > 0 ? lines.reduce((s, l) => s + Number(l.qtyOrdered || 0), 0) : Number(so.qtyOrdered || 0);
    const totalInstructed = lines.reduce((s, l) => s + Number(l.qtyInstructed || 0), 0);
    const totalDelivered = lines.reduce((s, l) => s + Number(l.qtyDelivered || 0), 0);
    const fgAvailable = lines.length > 0 ? lines.reduce((s, l) => s + (l.productId ? availableByProduct.get(l.productId) || 0 : 0), 0) : so.productId ? availableByProduct.get(so.productId) || 0 : 0;
    return {
      salesOrderId: so.id,
      orderNumber: so.orderNumber,
      state: so.state,
      deliveryStatus: so.deliveryStatus,
      commitmentDate: so.commitmentDate,
      totalOrdered: roundQty(totalOrdered),
      totalInstructed: roundQty(totalInstructed),
      totalDelivered: roundQty(totalDelivered),
      remainingToDeliver: Math.max(0, roundQty(totalOrdered - totalDelivered)),
      fgAvailable: roundQty(fgAvailable)
    };
  });
  return {
    lots: readyLots,
    orders: readyOrders
  };
}
async function createDeliveryInstruction(userId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  if (ctx.companyRole !== "manufacturer_maklon") {
    throw new Error("Hanya Marketing/Sales PT SHI yang dapat membuat Delivery Instruction.");
  }
  const shiCompanyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const [so] = await tx.select().from(salesOrders).where(
      (0, import_drizzle_orm10.and)(
        (0, import_drizzle_orm10.eq)(salesOrders.id, input.salesOrderId),
        (0, import_drizzle_orm10.eq)(salesOrders.userId, userId),
        (0, import_drizzle_orm10.eq)(salesOrders.companyId, shiCompanyId)
      )
    ).for("update");
    if (!so) throw new Error("Sales Order SHI tidak ditemukan.");
    if (so.state === "draft" || so.state === "cancelled") {
      throw new Error(`SO ${so.orderNumber} harus dikonfirmasi terlebih dahulu sebelum membuat Delivery Instruction.`);
    }
    const soLines = await ensureSoProductLines(tx, so);
    if (soLines.length === 0) {
      throw new Error(`SO ${so.orderNumber} tidak memiliki item produk.`);
    }
    const chain = await resolveTradingChainForShiSo(tx, so);
    const resolvedTradingSoId = input.tradingSalesOrderId ?? chain.tradingSalesOrderId;
    const customerId = chain.finalCustomerId ?? so.clientId;
    const [customer] = customerId ? await tx.select().from(partners).where((0, import_drizzle_orm10.eq)(partners.id, customerId)).limit(1) : [void 0];
    const shippingAddress = input.shippingAddress?.trim() || customer?.address?.trim() || customer?.city?.trim() || "Alamat Customer (lihat profil mitra)";
    const openDraftDis = await tx.select({ id: deliveryInstructions.id }).from(deliveryInstructions).where(
      (0, import_drizzle_orm10.and)(
        (0, import_drizzle_orm10.eq)(deliveryInstructions.salesOrderId, so.id),
        (0, import_drizzle_orm10.eq)(deliveryInstructions.status, "draft")
      )
    );
    const draftDiIds = openDraftDis.map((d) => d.id);
    const openDraftLines = draftDiIds.length > 0 ? await tx.select().from(deliveryInstructionLines).where((0, import_drizzle_orm10.inArray)(deliveryInstructionLines.deliveryInstructionId, draftDiIds)) : [];
    const draftQtyBySoLine = /* @__PURE__ */ new Map();
    for (const dl of openDraftLines) {
      draftQtyBySoLine.set(
        dl.soLineId,
        (draftQtyBySoLine.get(dl.soLineId) || 0) + Number(dl.qtyInstructed || 0)
      );
    }
    const soLineMap = new Map(soLines.map((l) => [l.id, l]));
    const requestedLines = Array.isArray(input.lines) && input.lines.length > 0 ? input.lines : soLines.map((l) => ({
      soLineId: l.id,
      productId: l.productId,
      preferredLotId: null,
      preferredBatchNumber: null,
      qtyInstructed: Math.max(
        0,
        roundQty(
          Number(l.qtyOrdered || 0) - Number(l.qtyInstructed || 0) - (draftQtyBySoLine.get(l.id) || 0)
        )
      )
    })).filter((l) => l.qtyInstructed > 0);
    if (requestedLines.length === 0) {
      throw new Error(`Seluruh qty pada SO ${so.orderNumber} sudah masuk dalam Delivery Instruction.`);
    }
    const normalizedLines = [];
    for (const reqLine of requestedLines) {
      const matchedSoLine = (reqLine.soLineId ? soLineMap.get(reqLine.soLineId) : void 0) || soLines.find((l) => l.productId === reqLine.productId) || (soLines.length === 1 ? soLines[0] : void 0);
      if (!matchedSoLine || !matchedSoLine.productId) {
        throw new Error("Baris produk SO untuk Delivery Instruction tidak valid.");
      }
      const qty = roundQty(Number(reqLine.qtyInstructed || 0));
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new Error("Qty instruksi pengiriman harus lebih besar dari 0.");
      }
      const alreadyReserved = Number(matchedSoLine.qtyInstructed || 0) + (draftQtyBySoLine.get(matchedSoLine.id) || 0);
      const remainingAllowable = roundQty(Number(matchedSoLine.qtyOrdered || 0) - alreadyReserved);
      if (qty > remainingAllowable + 1e-3) {
        throw new Error(
          `Qty instruksi (${qty}) melebihi sisa qty SO yang belum diinstruksikan (${Math.max(0, remainingAllowable)}).`
        );
      }
      let preferredLotId = reqLine.preferredLotId ?? null;
      let preferredBatchNumber = reqLine.preferredBatchNumber?.trim() || null;
      if (preferredLotId) {
        const [lot] = await tx.select().from(stockLots).where(
          (0, import_drizzle_orm10.and)(
            (0, import_drizzle_orm10.eq)(stockLots.id, preferredLotId),
            (0, import_drizzle_orm10.eq)(stockLots.productId, matchedSoLine.productId),
            (0, import_drizzle_orm10.inArray)(stockLots.warehouseLocation, ["WH-SHI/FG", "WH/Finished-Goods"]),
            (0, import_drizzle_orm10.eq)(stockLots.stockStatus, "available"),
            (0, import_drizzle_orm10.eq)(stockLots.qcStatus, "passed")
          )
        ).limit(1);
        if (!lot) {
          throw new Error("Lot FG pilihan tidak tersedia / belum lolos QC di WH-SHI/FG.");
        }
        preferredBatchNumber = lot.lotNumber;
      } else {
        const [fefoLot] = await tx.select().from(stockLots).where(
          (0, import_drizzle_orm10.and)(
            (0, import_drizzle_orm10.eq)(stockLots.userId, userId),
            (0, import_drizzle_orm10.eq)(stockLots.productId, matchedSoLine.productId),
            (0, import_drizzle_orm10.inArray)(stockLots.warehouseLocation, ["WH-SHI/FG", "WH/Finished-Goods"]),
            (0, import_drizzle_orm10.eq)(stockLots.stockStatus, "available"),
            (0, import_drizzle_orm10.eq)(stockLots.qcStatus, "passed"),
            import_drizzle_orm10.sql`CAST(${stockLots.qtyOnHand} AS NUMERIC) > 0`
          )
        ).orderBy((0, import_drizzle_orm10.asc)(import_drizzle_orm10.sql`COALESCE(${stockLots.expiryDate}, '9999-12-31')`), (0, import_drizzle_orm10.asc)(stockLots.id)).limit(1);
        if (fefoLot) {
          preferredLotId = fefoLot.id;
          preferredBatchNumber = fefoLot.lotNumber;
        }
      }
      normalizedLines.push({
        soLine: matchedSoLine,
        productId: matchedSoLine.productId,
        preferredLotId,
        preferredBatchNumber,
        qtyInstructed: qty
      });
    }
    const diNumber = await getNextCompanySequence(tx, shiCompanyId, "DI");
    const shouldSend = Boolean(input.autoSend);
    const [createdDi] = await tx.insert(deliveryInstructions).values({
      companyId: shiCompanyId,
      diNumber,
      salesOrderId: so.id,
      tradingSalesOrderId: resolvedTradingSoId,
      tradingCompanyId: chain.tradingCompanyId,
      customerId,
      shippingAddress,
      recipientName: input.recipientName?.trim() || customer?.name || null,
      recipientPhone: input.recipientPhone?.trim() || customer?.phone || null,
      requestedShipDate: input.requestedShipDate || so.commitmentDate || todayDate2(),
      status: shouldSend ? "sent_to_warehouse" : "draft",
      instructionNotes: input.instructionNotes?.trim() || null,
      createdByUserId: ctx.actorUserId ?? userId,
      sentAt: shouldSend ? /* @__PURE__ */ new Date() : null
    }).returning();
    const createdLines = await tx.insert(deliveryInstructionLines).values(
      normalizedLines.map((l) => ({
        deliveryInstructionId: createdDi.id,
        soLineId: l.soLine.id,
        productId: l.productId,
        preferredLotId: l.preferredLotId,
        preferredBatchNumber: l.preferredBatchNumber,
        qtyInstructed: l.qtyInstructed.toFixed(2),
        qtyFulfilled: "0.00"
      }))
    ).returning();
    if (shouldSend) {
      for (const l of normalizedLines) {
        const nextInstructed = roundQty(Number(l.soLine.qtyInstructed || 0) + l.qtyInstructed);
        await tx.update(salesOrderLines).set({ qtyInstructed: nextInstructed.toFixed(2) }).where((0, import_drizzle_orm10.eq)(salesOrderLines.id, l.soLine.id));
      }
    }
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "create_delivery_instruction",
      entityType: "delivery_instruction",
      entityId: createdDi.id,
      summary: `Membuat Delivery Instruction ${createdDi.diNumber} untuk ${so.orderNumber} (${createdDi.status})`,
      afterJson: JSON.stringify({
        diNumber: createdDi.diNumber,
        salesOrderId: so.id,
        tradingSalesOrderId: resolvedTradingSoId,
        status: createdDi.status,
        lineCount: createdLines.length
      })
    });
    let createdInternalDo = null;
    if (shouldSend && input.autoCreateInternalDo) {
      createdInternalDo = await createInternalDoInTx(
        tx,
        userId,
        shiCompanyId,
        { deliveryInstructionId: createdDi.id },
        ctx
      );
    }
    return {
      deliveryInstruction: createdDi,
      lines: createdLines,
      internalDo: createdInternalDo
    };
  });
}
async function sendDeliveryInstruction(userId, diId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  if (ctx.companyRole !== "manufacturer_maklon") {
    throw new Error("Hanya PT SHI yang dapat mengirim Delivery Instruction ke Gudang.");
  }
  const shiCompanyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const [di] = await tx.select().from(deliveryInstructions).where((0, import_drizzle_orm10.and)((0, import_drizzle_orm10.eq)(deliveryInstructions.id, diId), (0, import_drizzle_orm10.eq)(deliveryInstructions.companyId, shiCompanyId))).for("update");
    if (!di) throw new Error("Delivery Instruction tidak ditemukan.");
    if (di.status === "cancelled") throw new Error("Delivery Instruction sudah dibatalkan.");
    if (di.status !== "draft") {
      return { deliveryInstruction: di, internalDo: null };
    }
    const diLines = await tx.select().from(deliveryInstructionLines).where((0, import_drizzle_orm10.eq)(deliveryInstructionLines.deliveryInstructionId, di.id));
    for (const line of diLines) {
      const [soLine] = await tx.select().from(salesOrderLines).where((0, import_drizzle_orm10.eq)(salesOrderLines.id, line.soLineId)).for("update");
      if (soLine) {
        const nextInstructed = roundQty(
          Number(soLine.qtyInstructed || 0) + Number(line.qtyInstructed || 0)
        );
        if (nextInstructed > Number(soLine.qtyOrdered || 0) + 1e-3) {
          throw new Error(`Total qty diinstruksikan melebihi qty order pada baris ${soLine.description}.`);
        }
        await tx.update(salesOrderLines).set({ qtyInstructed: nextInstructed.toFixed(2) }).where((0, import_drizzle_orm10.eq)(salesOrderLines.id, soLine.id));
      }
    }
    const [updatedDi] = await tx.update(deliveryInstructions).set({ status: "sent_to_warehouse", sentAt: /* @__PURE__ */ new Date() }).where((0, import_drizzle_orm10.eq)(deliveryInstructions.id, di.id)).returning();
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "send_delivery_instruction",
      entityType: "delivery_instruction",
      entityId: di.id,
      summary: `Mengirim Delivery Instruction ${di.diNumber} ke Gudang SHI`
    });
    let createdInternalDo = null;
    if (input?.autoCreateInternalDo) {
      createdInternalDo = await createInternalDoInTx(
        tx,
        userId,
        shiCompanyId,
        { deliveryInstructionId: updatedDi.id },
        ctx
      );
    }
    return {
      deliveryInstruction: updatedDi,
      internalDo: createdInternalDo
    };
  });
}
async function createInternalDoInTx(tx, userId, shiCompanyId, input, ctx) {
  let di;
  if (input.deliveryInstructionId) {
    const [foundDi] = await tx.select().from(deliveryInstructions).where(
      (0, import_drizzle_orm10.and)(
        (0, import_drizzle_orm10.eq)(deliveryInstructions.id, input.deliveryInstructionId),
        (0, import_drizzle_orm10.eq)(deliveryInstructions.companyId, shiCompanyId)
      )
    ).for("update");
    if (!foundDi) throw new Error("Delivery Instruction tidak ditemukan.");
    if (foundDi.status === "draft" || foundDi.status === "cancelled") {
      throw new Error(
        `Delivery Instruction ${foundDi.diNumber} berstatus "${foundDi.status}". Kirim ke Gudang terlebih dahulu.`
      );
    }
    if (foundDi.status === "completed") {
      throw new Error(`Delivery Instruction ${foundDi.diNumber} sudah selesai dipenuhi.`);
    }
    di = foundDi;
  }
  const targetSoId = di?.salesOrderId ?? input.salesOrderId;
  if (!targetSoId) {
    throw new Error("Delivery Instruction ID atau Sales Order ID diperlukan untuk membuat Internal DO.");
  }
  const [so] = await tx.select().from(salesOrders).where((0, import_drizzle_orm10.and)((0, import_drizzle_orm10.eq)(salesOrders.id, targetSoId), (0, import_drizzle_orm10.eq)(salesOrders.companyId, shiCompanyId)));
  if (!so) throw new Error("Sales Order SHI tidak ditemukan.");
  if (so.state === "draft" || so.state === "cancelled") {
    throw new Error(`SO ${so.orderNumber} belum dikonfirmasi atau sudah dibatalkan.`);
  }
  const chain = await resolveTradingChainForShiSo(tx, so);
  const [fallbackTrading] = !chain.tradingCompanyId ? await tx.select({ id: companies.id }).from(companies).where((0, import_drizzle_orm10.and)((0, import_drizzle_orm10.eq)(companies.workspaceOwnerId, userId), (0, import_drizzle_orm10.eq)(companies.companyRole, "trading"))).limit(1) : [void 0];
  const ownerCompanyId = chain.tradingCompanyId ?? fallbackTrading?.id ?? shiCompanyId;
  const tradingSalesOrderId = di?.tradingSalesOrderId ?? chain.tradingSalesOrderId;
  const lineValues = [];
  if (di) {
    const diLines = await tx.select().from(deliveryInstructionLines).where((0, import_drizzle_orm10.eq)(deliveryInstructionLines.deliveryInstructionId, di.id)).orderBy((0, import_drizzle_orm10.asc)(deliveryInstructionLines.id));
    for (const dl of diLines) {
      const remaining = roundQty(Number(dl.qtyInstructed || 0) - Number(dl.qtyFulfilled || 0));
      if (remaining <= 0) continue;
      let lotInfo;
      if (dl.preferredLotId) {
        const [l] = await tx.select().from(stockLots).where((0, import_drizzle_orm10.eq)(stockLots.id, dl.preferredLotId)).limit(1);
        lotInfo = l;
      }
      lineValues.push({
        soLineId: dl.soLineId,
        diLineId: dl.id,
        productId: dl.productId,
        lotId: dl.preferredLotId ?? null,
        batchNumber: dl.preferredBatchNumber ?? lotInfo?.lotNumber ?? null,
        expiryDate: lotInfo?.expiryDate ?? null,
        warehouseLocation: lotInfo?.warehouseLocation ?? "WH-SHI/FG",
        qtyPlanned: remaining.toFixed(2)
      });
    }
  } else {
    const soLines = await ensureSoProductLines(tx, so);
    for (const sl of soLines) {
      if (!sl.productId) continue;
      const remaining = roundQty(Number(sl.qtyOrdered || 0) - Number(sl.qtyDelivered || 0));
      if (remaining <= 0) continue;
      lineValues.push({
        soLineId: sl.id,
        diLineId: null,
        productId: sl.productId,
        lotId: null,
        batchNumber: null,
        expiryDate: null,
        warehouseLocation: "WH-SHI/FG",
        qtyPlanned: remaining.toFixed(2)
      });
    }
  }
  if (lineValues.length === 0) {
    throw new Error("Tidak ada sisa qty yang perlu dikirim untuk membuat Internal Warehouse DO.");
  }
  const doNumber = await getNextCompanySequence(tx, shiCompanyId, "DO_INT");
  const [createdDo] = await tx.insert(internalWarehouseDos).values({
    companyId: shiCompanyId,
    ownerCompanyId,
    doNumber,
    salesOrderId: so.id,
    tradingSalesOrderId,
    deliveryInstructionId: di?.id ?? null,
    customerId: di?.customerId ?? chain.finalCustomerId ?? so.clientId,
    shippingAddress: di?.shippingAddress ?? null,
    status: "draft",
    stockDeducted: false,
    scheduledDate: input.scheduledDate || di?.requestedShipDate || so.commitmentDate || todayDate2(),
    notes: input.notes?.trim() || (di ? `Dari DI ${di.diNumber}` : `DO Internal dari ${so.orderNumber}`)
  }).returning();
  await tx.insert(internalWarehouseDoLines).values(
    lineValues.map((lv) => ({
      internalDoId: createdDo.id,
      soLineId: lv.soLineId,
      diLineId: lv.diLineId,
      productId: lv.productId,
      lotId: lv.lotId,
      batchNumber: lv.batchNumber,
      expiryDate: lv.expiryDate,
      warehouseLocation: lv.warehouseLocation,
      qtyPlanned: lv.qtyPlanned,
      qtyIssuedActual: "0.00"
    }))
  );
  if (di && di.status === "sent_to_warehouse") {
    await tx.update(deliveryInstructions).set({ status: "in_progress" }).where((0, import_drizzle_orm10.eq)(deliveryInstructions.id, di.id));
  }
  await writeAuditLog(tx, {
    companyId: shiCompanyId,
    userId: ctx?.actorUserId ?? userId,
    action: "create_internal_warehouse_do",
    entityType: "internal_warehouse_do",
    entityId: createdDo.id,
    summary: `Membuat Internal Warehouse DO ${createdDo.doNumber} untuk ${so.orderNumber}`,
    afterJson: JSON.stringify({
      doNumber: createdDo.doNumber,
      deliveryInstructionId: di?.id ?? null,
      salesOrderId: so.id,
      tradingSalesOrderId,
      ownerCompanyId
    })
  });
  return createdDo;
}
async function createInternalWarehouseDo(userId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  if (ctx.companyRole !== "manufacturer_maklon") {
    throw new Error("Hanya Gudang PT SHI yang dapat membuat Internal Warehouse DO.");
  }
  const shiCompanyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const created = await createInternalDoInTx(tx, userId, shiCompanyId, input, ctx);
    const lines = await tx.select().from(internalWarehouseDoLines).where((0, import_drizzle_orm10.eq)(internalWarehouseDoLines.internalDoId, created.id)).orderBy((0, import_drizzle_orm10.asc)(internalWarehouseDoLines.id));
    return { internalDo: created, lines };
  });
}
async function allocateFefoLotsForProduct(tx, userId, shiCompanyId, productId, qtyNeeded) {
  const lots = await tx.select().from(stockLots).where(
    (0, import_drizzle_orm10.and)(
      (0, import_drizzle_orm10.eq)(stockLots.userId, userId),
      (0, import_drizzle_orm10.eq)(stockLots.productId, productId),
      (0, import_drizzle_orm10.inArray)(stockLots.warehouseLocation, ["WH-SHI/FG", "WH/Finished-Goods"]),
      (0, import_drizzle_orm10.eq)(stockLots.stockStatus, "available"),
      (0, import_drizzle_orm10.eq)(stockLots.qcStatus, "passed"),
      (0, import_drizzle_orm10.or)((0, import_drizzle_orm10.eq)(stockLots.physicalCompanyId, shiCompanyId), (0, import_drizzle_orm10.eq)(stockLots.companyId, shiCompanyId)),
      import_drizzle_orm10.sql`CAST(${stockLots.qtyOnHand} AS NUMERIC) > 0`
    )
  ).orderBy((0, import_drizzle_orm10.asc)(import_drizzle_orm10.sql`COALESCE(${stockLots.expiryDate}, '9999-12-31')`), (0, import_drizzle_orm10.asc)(stockLots.id)).for("update");
  let remaining = roundQty(qtyNeeded);
  const picks = [];
  for (const lot of lots) {
    if (remaining <= 1e-3) break;
    const onHand = Number(lot.qtyOnHand || 0);
    if (onHand <= 0) continue;
    const take = roundQty(Math.min(onHand, remaining));
    if (take > 0) {
      picks.push({ lot, qty: take });
      remaining = roundQty(remaining - take);
    }
  }
  if (remaining > 1e-3) {
    const totalAvail = lots.reduce((s, l) => s + Number(l.qtyOnHand || 0), 0);
    throw new Error(
      `Stok FG tersedia di WH-SHI/FG untuk produk ID ${productId} tidak mencukupi (butuh ${qtyNeeded}, tersedia ${roundQty(totalAvail)}).`
    );
  }
  return picks;
}
async function pickInternalWarehouseDo(userId, doId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  if (ctx.companyRole !== "manufacturer_maklon") {
    throw new Error("Hanya Gudang PT SHI yang dapat melakukan picking FG pada Internal Warehouse DO.");
  }
  const shiCompanyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const [intDo] = await tx.select().from(internalWarehouseDos).where((0, import_drizzle_orm10.and)((0, import_drizzle_orm10.eq)(internalWarehouseDos.id, doId), (0, import_drizzle_orm10.eq)(internalWarehouseDos.companyId, shiCompanyId))).for("update");
    if (!intDo) throw new Error("Internal Warehouse DO tidak ditemukan.");
    if (intDo.stockDeducted || intDo.status === "done") {
      throw new Error(`Internal DO ${intDo.doNumber} sudah selesai & stok sudah dipotong.`);
    }
    if (intDo.status === "cancelled") {
      throw new Error(`Internal DO ${intDo.doNumber} sudah dibatalkan.`);
    }
    const existingLines = await tx.select().from(internalWarehouseDoLines).where((0, import_drizzle_orm10.eq)(internalWarehouseDoLines.internalDoId, intDo.id)).orderBy((0, import_drizzle_orm10.asc)(internalWarehouseDoLines.id));
    if (existingLines.length === 0) {
      throw new Error("Internal Warehouse DO tidak memiliki baris produk.");
    }
    const existingById = new Map(existingLines.map((l) => [l.id, l]));
    const updatedLineIds = [];
    if (Array.isArray(input?.lines) && input.lines.length > 0) {
      for (const reqLine of input.lines) {
        const target = (reqLine.lineId ? existingById.get(reqLine.lineId) : void 0) || existingLines.find((l) => l.productId === reqLine.productId);
        if (!target) {
          throw new Error("Baris Internal DO yang dipilih tidak ditemukan.");
        }
        const qty = roundQty(Number(reqLine.qtyIssuedActual || 0));
        if (qty <= 0) {
          throw new Error("Qty picking FG harus lebih besar dari 0.");
        }
        if (reqLine.lotId) {
          const [lot] = await tx.select().from(stockLots).where(
            (0, import_drizzle_orm10.and)(
              (0, import_drizzle_orm10.eq)(stockLots.id, reqLine.lotId),
              (0, import_drizzle_orm10.eq)(stockLots.productId, target.productId),
              (0, import_drizzle_orm10.inArray)(stockLots.warehouseLocation, ["WH-SHI/FG", "WH/Finished-Goods"]),
              (0, import_drizzle_orm10.eq)(stockLots.stockStatus, "available"),
              (0, import_drizzle_orm10.eq)(stockLots.qcStatus, "passed")
            )
          ).for("update");
          if (!lot) {
            throw new Error("Lot FG tidak valid atau tidak berstatus available/passed di WH-SHI/FG.");
          }
          if (Number(lot.qtyOnHand || 0) < qty - 1e-3) {
            throw new Error(
              `Stok lot ${lot.lotNumber} (${lot.qtyOnHand}) kurang dari qty picking (${qty}).`
            );
          }
          await tx.update(internalWarehouseDoLines).set({
            lotId: lot.id,
            batchNumber: lot.lotNumber,
            expiryDate: lot.expiryDate,
            warehouseLocation: lot.warehouseLocation,
            qtyIssuedActual: qty.toFixed(2)
          }).where((0, import_drizzle_orm10.eq)(internalWarehouseDoLines.id, target.id));
          updatedLineIds.push(target.id);
        } else {
          const picks = await allocateFefoLotsForProduct(tx, userId, shiCompanyId, target.productId, qty);
          const first = picks[0];
          await tx.update(internalWarehouseDoLines).set({
            lotId: first.lot.id,
            batchNumber: first.lot.lotNumber,
            expiryDate: first.lot.expiryDate,
            warehouseLocation: first.lot.warehouseLocation,
            qtyPlanned: first.qty.toFixed(2),
            qtyIssuedActual: first.qty.toFixed(2)
          }).where((0, import_drizzle_orm10.eq)(internalWarehouseDoLines.id, target.id));
          updatedLineIds.push(target.id);
          for (let idx = 1; idx < picks.length; idx++) {
            const extra = picks[idx];
            const [insertedExtra] = await tx.insert(internalWarehouseDoLines).values({
              internalDoId: intDo.id,
              soLineId: target.soLineId,
              diLineId: target.diLineId,
              productId: target.productId,
              lotId: extra.lot.id,
              batchNumber: extra.lot.lotNumber,
              expiryDate: extra.lot.expiryDate,
              warehouseLocation: extra.lot.warehouseLocation,
              qtyPlanned: extra.qty.toFixed(2),
              qtyIssuedActual: extra.qty.toFixed(2)
            }).returning();
            updatedLineIds.push(insertedExtra.id);
          }
        }
      }
    } else {
      for (const line of existingLines) {
        const qtyToPick = Number(line.qtyIssuedActual || 0) > 0 ? Number(line.qtyIssuedActual) : Number(line.qtyPlanned || 0);
        if (qtyToPick <= 0) continue;
        const picks = await allocateFefoLotsForProduct(
          tx,
          userId,
          shiCompanyId,
          line.productId,
          qtyToPick
        );
        const first = picks[0];
        await tx.update(internalWarehouseDoLines).set({
          lotId: first.lot.id,
          batchNumber: first.lot.lotNumber,
          expiryDate: first.lot.expiryDate,
          warehouseLocation: first.lot.warehouseLocation,
          qtyPlanned: first.qty.toFixed(2),
          qtyIssuedActual: first.qty.toFixed(2)
        }).where((0, import_drizzle_orm10.eq)(internalWarehouseDoLines.id, line.id));
        updatedLineIds.push(line.id);
        for (let idx = 1; idx < picks.length; idx++) {
          const extra = picks[idx];
          const [insertedExtra] = await tx.insert(internalWarehouseDoLines).values({
            internalDoId: intDo.id,
            soLineId: line.soLineId,
            diLineId: line.diLineId,
            productId: line.productId,
            lotId: extra.lot.id,
            batchNumber: extra.lot.lotNumber,
            expiryDate: extra.lot.expiryDate,
            warehouseLocation: extra.lot.warehouseLocation,
            qtyPlanned: extra.qty.toFixed(2),
            qtyIssuedActual: extra.qty.toFixed(2)
          }).returning();
          updatedLineIds.push(insertedExtra.id);
        }
      }
    }
    const finalLines = await tx.select().from(internalWarehouseDoLines).where((0, import_drizzle_orm10.eq)(internalWarehouseDoLines.internalDoId, intDo.id)).orderBy((0, import_drizzle_orm10.asc)(internalWarehouseDoLines.id));
    const allReady = finalLines.every(
      (l) => Boolean(l.lotId) && Number(l.qtyIssuedActual || 0) > 0
    );
    const [updatedDo] = await tx.update(internalWarehouseDos).set({ status: allReady ? "ready" : "picking" }).where((0, import_drizzle_orm10.eq)(internalWarehouseDos.id, intDo.id)).returning();
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "pick_internal_do_fefo",
      entityType: "internal_warehouse_do",
      entityId: intDo.id,
      summary: `Picking FG (FEFO/FIFO) pada Internal DO ${intDo.doNumber} (${updatedDo.status})`,
      afterJson: JSON.stringify({
        doNumber: intDo.doNumber,
        status: updatedDo.status,
        pickedLines: finalLines.map((l) => ({
          id: l.id,
          lotId: l.lotId,
          batchNumber: l.batchNumber,
          qtyIssuedActual: l.qtyIssuedActual
        }))
      })
    });
    return { internalDo: updatedDo, lines: finalLines };
  });
}
async function validateInternalWarehouseDo(userId, doId, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  if (ctx.companyRole !== "manufacturer_maklon") {
    throw new Error("Hanya Gudang PT SHI yang dapat memvalidasi pengeluaran fisik Internal Warehouse DO.");
  }
  const shiCompanyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const [intDo] = await tx.select().from(internalWarehouseDos).where((0, import_drizzle_orm10.and)((0, import_drizzle_orm10.eq)(internalWarehouseDos.id, doId), (0, import_drizzle_orm10.eq)(internalWarehouseDos.companyId, shiCompanyId))).for("update");
    if (!intDo) throw new Error("Internal Warehouse DO tidak ditemukan.");
    if (intDo.stockDeducted || intDo.status === "done") {
      throw new Error(
        `Internal DO ${intDo.doNumber} sudah divalidasi dan stok FG sudah dipotong sebelumnya (anti double deduction).`
      );
    }
    if (intDo.status === "cancelled") {
      throw new Error(`Internal DO ${intDo.doNumber} sudah dibatalkan.`);
    }
    const doLines = await tx.select().from(internalWarehouseDoLines).where((0, import_drizzle_orm10.eq)(internalWarehouseDoLines.internalDoId, intDo.id)).orderBy((0, import_drizzle_orm10.asc)(internalWarehouseDoLines.id));
    if (doLines.length === 0) {
      throw new Error(`Internal DO ${intDo.doNumber} tidak memiliki baris produk.`);
    }
    const [shiSo] = await tx.select().from(salesOrders).where((0, import_drizzle_orm10.eq)(salesOrders.id, intDo.salesOrderId)).limit(1);
    const chain = shiSo ? await resolveTradingChainForShiSo(tx, shiSo) : null;
    const resolvedTradingSoId = intDo.tradingSalesOrderId ?? chain?.tradingSalesOrderId ?? null;
    const ownerCompanyId = intDo.ownerCompanyId ?? chain?.tradingCompanyId ?? shiCompanyId;
    const shiSoLines = shiSo ? await ensureSoProductLines(tx, shiSo) : [];
    const deliveredByDiLine = /* @__PURE__ */ new Map();
    for (const line of doLines) {
      const qtyToIssue = Number(line.qtyIssuedActual || 0) > 0 ? roundQty(Number(line.qtyIssuedActual)) : roundQty(Number(line.qtyPlanned || 0));
      if (qtyToIssue <= 0) {
        throw new Error(`Qty pengeluaran pada baris produk ID ${line.productId} harus > 0.`);
      }
      const matchedShiSoLineId = line.soLineId ?? shiSoLines.find((sl) => sl.productId === line.productId)?.id ?? (shiSoLines.length === 1 ? shiSoLines[0].id : null);
      if (line.lotId) {
        const [lot] = await tx.select().from(stockLots).where((0, import_drizzle_orm10.eq)(stockLots.id, line.lotId)).for("update");
        if (!lot) throw new Error(`Lot ID ${line.lotId} tidak ditemukan.`);
        if (lot.stockStatus !== "available" || lot.qcStatus !== "passed") {
          throw new Error(`Lot ${lot.lotNumber} belum berstatus available / passed QC.`);
        }
        const onHand = Number(lot.qtyOnHand || 0);
        if (onHand < qtyToIssue - 1e-3) {
          throw new Error(
            `Stok lot ${lot.lotNumber} (${onHand}) kurang dari qty DO (${qtyToIssue}).`
          );
        }
        const nextOnHand = Math.max(0, roundQty(onHand - qtyToIssue));
        const nextReserved = Math.max(0, roundQty(Number(lot.qtyReserved || 0) - qtyToIssue));
        await tx.update(stockLots).set({
          qtyOnHand: nextOnHand.toFixed(2),
          qtyReserved: nextReserved.toFixed(2)
        }).where((0, import_drizzle_orm10.eq)(stockLots.id, lot.id));
        await tx.update(internalWarehouseDoLines).set({
          ...matchedShiSoLineId && !line.soLineId ? { soLineId: matchedShiSoLineId } : {},
          batchNumber: lot.lotNumber,
          expiryDate: lot.expiryDate,
          warehouseLocation: lot.warehouseLocation,
          qtyIssuedActual: qtyToIssue.toFixed(2)
        }).where((0, import_drizzle_orm10.eq)(internalWarehouseDoLines.id, line.id));
        await tx.insert(stockMoves).values({
          companyId: shiCompanyId,
          physicalCompanyId: shiCompanyId,
          ownerCompanyId: lot.ownerCompanyId ?? ownerCompanyId,
          productId: line.productId,
          lotId: lot.id,
          fromLocation: lot.warehouseLocation || "WH-SHI/FG",
          toLocation: "Partner Locations/Customers",
          qty: qtyToIssue.toFixed(3),
          stockStatus: "available",
          sourceDocType: "internal_do",
          sourceDocId: intDo.id,
          sourceDocNumber: intDo.doNumber,
          actorUserId: ctx.actorUserId ?? userId,
          notes: `Validasi Internal DO ${intDo.doNumber} | Batch ${lot.lotNumber}`
        });
      } else {
        const picks = await allocateFefoLotsForProduct(
          tx,
          userId,
          shiCompanyId,
          line.productId,
          qtyToIssue
        );
        for (let idx = 0; idx < picks.length; idx++) {
          const { lot, qty } = picks[idx];
          const nextOnHand = Math.max(0, roundQty(Number(lot.qtyOnHand || 0) - qty));
          const nextReserved = Math.max(0, roundQty(Number(lot.qtyReserved || 0) - qty));
          await tx.update(stockLots).set({
            qtyOnHand: nextOnHand.toFixed(2),
            qtyReserved: nextReserved.toFixed(2)
          }).where((0, import_drizzle_orm10.eq)(stockLots.id, lot.id));
          if (idx === 0) {
            await tx.update(internalWarehouseDoLines).set({
              ...matchedShiSoLineId && !line.soLineId ? { soLineId: matchedShiSoLineId } : {},
              lotId: lot.id,
              batchNumber: lot.lotNumber,
              expiryDate: lot.expiryDate,
              warehouseLocation: lot.warehouseLocation,
              qtyPlanned: qty.toFixed(2),
              qtyIssuedActual: qty.toFixed(2)
            }).where((0, import_drizzle_orm10.eq)(internalWarehouseDoLines.id, line.id));
          } else {
            await tx.insert(internalWarehouseDoLines).values({
              internalDoId: intDo.id,
              soLineId: matchedShiSoLineId,
              diLineId: line.diLineId,
              productId: line.productId,
              lotId: lot.id,
              batchNumber: lot.lotNumber,
              expiryDate: lot.expiryDate,
              warehouseLocation: lot.warehouseLocation,
              qtyPlanned: qty.toFixed(2),
              qtyIssuedActual: qty.toFixed(2)
            });
          }
          await tx.insert(stockMoves).values({
            companyId: shiCompanyId,
            physicalCompanyId: shiCompanyId,
            ownerCompanyId: lot.ownerCompanyId ?? ownerCompanyId,
            productId: line.productId,
            lotId: lot.id,
            fromLocation: lot.warehouseLocation || "WH-SHI/FG",
            toLocation: "Partner Locations/Customers",
            qty: qty.toFixed(3),
            stockStatus: "available",
            sourceDocType: "internal_do",
            sourceDocId: intDo.id,
            sourceDocNumber: intDo.doNumber,
            actorUserId: ctx.actorUserId ?? userId,
            notes: `Validasi Internal DO ${intDo.doNumber} (Auto FEFO) | Batch ${lot.lotNumber}`
          });
        }
      }
      if (line.diLineId) {
        deliveredByDiLine.set(
          line.diLineId,
          roundQty((deliveredByDiLine.get(line.diLineId) || 0) + qtyToIssue)
        );
      }
    }
    for (const [diLineId, qtyDone] of deliveredByDiLine.entries()) {
      const [dl] = await tx.select().from(deliveryInstructionLines).where((0, import_drizzle_orm10.eq)(deliveryInstructionLines.id, diLineId)).limit(1);
      if (dl) {
        await tx.update(deliveryInstructionLines).set({ qtyFulfilled: roundQty(Number(dl.qtyFulfilled || 0) + qtyDone).toFixed(2) }).where((0, import_drizzle_orm10.eq)(deliveryInstructionLines.id, dl.id));
      }
    }
    if (intDo.deliveryInstructionId) {
      const diLinesAll = await tx.select().from(deliveryInstructionLines).where((0, import_drizzle_orm10.eq)(deliveryInstructionLines.deliveryInstructionId, intDo.deliveryInstructionId));
      const diCompleted = diLinesAll.length > 0 && diLinesAll.every(
        (l) => Number(l.qtyFulfilled || 0) >= Number(l.qtyInstructed || 0) - 1e-3
      );
      await tx.update(deliveryInstructions).set({ status: diCompleted ? "completed" : "in_progress" }).where((0, import_drizzle_orm10.eq)(deliveryInstructions.id, intDo.deliveryInstructionId));
    }
    let icTxId = intDo.intercompanyTxId ?? null;
    if (ownerCompanyId && ownerCompanyId !== shiCompanyId) {
      const [icRow] = await tx.insert(intercompanyTransactions).values({
        icNumber: `IC-DO-${(/* @__PURE__ */ new Date()).getFullYear()}-${String(Date.now()).slice(-6)}`,
        sourceCompanyId: shiCompanyId,
        targetCompanyId: ownerCompanyId,
        sourceDocType: "internal_do",
        sourceDocId: intDo.id,
        sourceDocNumber: intDo.doNumber,
        targetDocType: "customer_do",
        amount: 0,
        status: "ready_for_customer_do"
      }).returning();
      icTxId = icRow.id;
    }
    const [validatedDo] = await tx.update(internalWarehouseDos).set({
      status: "done",
      stockDeducted: true,
      tradingSalesOrderId: resolvedTradingSoId,
      ownerCompanyId,
      intercompanyTxId: icTxId,
      validatedByUserId: ctx.actorUserId ?? userId,
      validatedAt: /* @__PURE__ */ new Date()
    }).where((0, import_drizzle_orm10.eq)(internalWarehouseDos.id, intDo.id)).returning();
    if (shiSo) {
      await recomputeSoDeliveredAndSyncStatus(tx, shiSo.id);
    }
    if (resolvedTradingSoId && resolvedTradingSoId !== shiSo?.id) {
      await recomputeSoDeliveredAndSyncStatus(tx, resolvedTradingSoId);
    }
    const finalLines = await tx.select().from(internalWarehouseDoLines).where((0, import_drizzle_orm10.eq)(internalWarehouseDoLines.internalDoId, intDo.id)).orderBy((0, import_drizzle_orm10.asc)(internalWarehouseDoLines.id));
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "validate_internal_do_stock_deduct",
      entityType: "internal_warehouse_do",
      entityId: intDo.id,
      summary: `Validasi pengeluaran fisik Internal DO ${intDo.doNumber} (Potong Stok FG 1x di WH-SHI/FG)`,
      afterJson: JSON.stringify({
        doNumber: intDo.doNumber,
        stockDeducted: true,
        tradingSalesOrderId: resolvedTradingSoId,
        ownerCompanyId,
        lineCount: finalLines.length
      })
    });
    return { internalDo: validatedDo, lines: finalLines };
  });
}
async function createCustomerDeliveryOrder(userId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  if (ctx.companyRole !== "trading") {
    throw new Error("Hanya Trading Company yang dapat menerbitkan Surat Jalan Resmi (Customer DO).");
  }
  const tradingCompanyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const [intDo] = await tx.select().from(internalWarehouseDos).where((0, import_drizzle_orm10.eq)(internalWarehouseDos.id, input.internalWarehouseDoId)).limit(1);
    if (!intDo) {
      throw new Error("Internal Warehouse DO PT SHI tidak ditemukan.");
    }
    if (intDo.ownerCompanyId && intDo.ownerCompanyId !== tradingCompanyId) {
      throw new Error("Internal Warehouse DO ini bukan milik entitas Trading aktif.");
    }
    if (intDo.status !== "done" || !intDo.stockDeducted) {
      throw new Error(
        `Internal DO ${intDo.doNumber} belum divalidasi oleh Gudang PT SHI. Surat Jalan Customer hanya bisa terbit setelah pengeluaran fisik selesai.`
      );
    }
    const [existingCustDo] = await tx.select().from(customerDeliveryOrders).where(
      (0, import_drizzle_orm10.and)(
        (0, import_drizzle_orm10.eq)(customerDeliveryOrders.internalWarehouseDoId, intDo.id),
        (0, import_drizzle_orm10.ne)(customerDeliveryOrders.trackingStatus, "cancelled")
      )
    ).limit(1);
    if (existingCustDo) {
      throw new Error(
        `Internal DO ${intDo.doNumber} sudah memiliki Surat Jalan aktif (${existingCustDo.suratJalanNumber}).`
      );
    }
    let resolvedTradingSoId = input.tradingSalesOrderId ?? intDo.tradingSalesOrderId ?? null;
    if (!resolvedTradingSoId && intDo.salesOrderId) {
      const [shiSo] = await tx.select().from(salesOrders).where((0, import_drizzle_orm10.eq)(salesOrders.id, intDo.salesOrderId)).limit(1);
      if (shiSo) {
        const chain = await resolveTradingChainForShiSo(tx, shiSo);
        resolvedTradingSoId = chain.tradingSalesOrderId;
      }
    }
    let tradingSo;
    if (resolvedTradingSoId) {
      const [foundTrdSo] = await tx.select().from(salesOrders).where(
        (0, import_drizzle_orm10.and)(
          (0, import_drizzle_orm10.eq)(salesOrders.id, resolvedTradingSoId),
          (0, import_drizzle_orm10.eq)(salesOrders.userId, userId),
          (0, import_drizzle_orm10.eq)(salesOrders.companyId, tradingCompanyId)
        )
      ).limit(1);
      if (!foundTrdSo) {
        throw new Error("Sales Order Trading yang ditautkan tidak ditemukan pada entitas aktif.");
      }
      tradingSo = foundTrdSo;
    }
    const customerId = tradingSo?.clientId ?? intDo.customerId ?? null;
    const [customer] = customerId ? await tx.select().from(partners).where((0, import_drizzle_orm10.eq)(partners.id, customerId)).limit(1) : [void 0];
    const shippingAddress = input.shippingAddress?.trim() || intDo.shippingAddress?.trim() || customer?.address?.trim() || customer?.city?.trim() || "Alamat Tujuan Customer";
    const intLines = await tx.select().from(internalWarehouseDoLines).where((0, import_drizzle_orm10.eq)(internalWarehouseDoLines.internalDoId, intDo.id)).orderBy((0, import_drizzle_orm10.asc)(internalWarehouseDoLines.id));
    if (intLines.length === 0) {
      throw new Error("Internal Warehouse DO tidak memiliki detail item pengiriman.");
    }
    const suratJalanNumber = await getNextCompanySequence(tx, tradingCompanyId, "DO_CUST");
    const [createdCustDo] = await tx.insert(customerDeliveryOrders).values({
      companyId: tradingCompanyId,
      suratJalanNumber,
      tradingSalesOrderId: tradingSo?.id ?? null,
      internalWarehouseDoId: intDo.id,
      customerId,
      shippingAddress,
      carrierName: input.carrierName?.trim() || null,
      driverName: input.driverName?.trim() || null,
      vehiclePlate: input.vehiclePlate?.trim() || null,
      trackingNumber: input.trackingNumber?.trim() || null,
      trackingStatus: "preparing",
      stockImpact: "none",
      // ENFORCED BY DB TRIGGER: NEVER DEDUCTS STOCK
      issuedByUserId: ctx.actorUserId ?? userId,
      notes: input.notes?.trim() || `Surat Jalan resmi ref ${intDo.doNumber}`
    }).returning();
    const custLines = await tx.insert(customerDeliveryOrderLines).values(
      intLines.map((il) => ({
        customerDoId: createdCustDo.id,
        internalDoLineId: il.id,
        productId: il.productId,
        batchNumber: il.batchNumber,
        qtyDelivered: Number(il.qtyIssuedActual || 0) > 0 ? il.qtyIssuedActual : il.qtyPlanned
      }))
    ).returning();
    if (tradingSo) {
      await recomputeSoDeliveredAndSyncStatus(tx, tradingSo.id);
    }
    if (intDo.intercompanyTxId) {
      await tx.update(intercompanyTransactions).set({
        targetDocId: createdCustDo.id,
        targetDocNumber: createdCustDo.suratJalanNumber,
        status: "customer_do_issued"
      }).where((0, import_drizzle_orm10.eq)(intercompanyTransactions.id, intDo.intercompanyTxId));
    }
    await writeAuditLog(tx, {
      companyId: tradingCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "create_customer_do_no_stock",
      entityType: "customer_delivery_order",
      entityId: createdCustDo.id,
      summary: `Menerbitkan Surat Jalan Customer ${createdCustDo.suratJalanNumber} dari ${intDo.doNumber} (stock_impact=none)`,
      afterJson: JSON.stringify({
        suratJalanNumber: createdCustDo.suratJalanNumber,
        internalWarehouseDoId: intDo.id,
        tradingSalesOrderId: tradingSo?.id ?? null,
        stockImpact: "none"
      })
    });
    return { customerDo: createdCustDo, lines: custLines };
  });
}
async function updateCustomerDoTracking(userId, custDoId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  if (ctx.companyRole !== "trading") {
    throw new Error("Hanya Trading Company yang dapat memperbarui status pengiriman Customer DO.");
  }
  const tradingCompanyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(customerDeliveryOrders).where(
      (0, import_drizzle_orm10.and)(
        (0, import_drizzle_orm10.eq)(customerDeliveryOrders.id, custDoId),
        (0, import_drizzle_orm10.eq)(customerDeliveryOrders.companyId, tradingCompanyId)
      )
    ).for("update");
    if (!existing) throw new Error("Surat Jalan Customer tidak ditemukan.");
    const nextStatus = input.trackingStatus || existing.trackingStatus;
    const [updated] = await tx.update(customerDeliveryOrders).set({
      ...input.carrierName !== void 0 ? { carrierName: input.carrierName.trim() || null } : {},
      ...input.driverName !== void 0 ? { driverName: input.driverName.trim() || null } : {},
      ...input.vehiclePlate !== void 0 ? { vehiclePlate: input.vehiclePlate.trim() || null } : {},
      ...input.trackingNumber !== void 0 ? { trackingNumber: input.trackingNumber.trim() || null } : {},
      ...input.notes !== void 0 ? { notes: input.notes.trim() || null } : {},
      trackingStatus: nextStatus,
      stockImpact: "none",
      ...nextStatus === "delivered_to_customer" && !existing.deliveredToCustomerAt ? { deliveredToCustomerAt: /* @__PURE__ */ new Date() } : {}
    }).where((0, import_drizzle_orm10.eq)(customerDeliveryOrders.id, existing.id)).returning();
    if (nextStatus === "delivered_to_customer" && existing.internalWarehouseDoId) {
      const [intDo] = await tx.select({ intercompanyTxId: internalWarehouseDos.intercompanyTxId }).from(internalWarehouseDos).where((0, import_drizzle_orm10.eq)(internalWarehouseDos.id, existing.internalWarehouseDoId)).limit(1);
      if (intDo?.intercompanyTxId) {
        await tx.update(intercompanyTransactions).set({ status: "delivered_to_customer" }).where((0, import_drizzle_orm10.eq)(intercompanyTransactions.id, intDo.intercompanyTxId));
      }
    }
    await writeAuditLog(tx, {
      companyId: tradingCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "update_customer_do_tracking",
      entityType: "customer_delivery_order",
      entityId: updated.id,
      summary: `Memperbarui tracking Surat Jalan ${updated.suratJalanNumber} -> ${updated.trackingStatus}`
    });
    return updated;
  });
}
async function createTradingSalesInvoiceDraft(userId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  if (ctx.companyRole !== "trading") {
    throw new Error("Hanya Trading Company yang dapat menerbitkan Sales Invoice ke Customer.");
  }
  const tradingCompanyId = ctx.companyId;
  return db.transaction(async (tx) => {
    let custDo;
    let intDo;
    if (input.customerDoId) {
      const [found] = await tx.select().from(customerDeliveryOrders).where(
        (0, import_drizzle_orm10.and)(
          (0, import_drizzle_orm10.eq)(customerDeliveryOrders.id, input.customerDoId),
          (0, import_drizzle_orm10.eq)(customerDeliveryOrders.companyId, tradingCompanyId)
        )
      ).limit(1);
      if (!found) throw new Error("Surat Jalan Customer tidak ditemukan.");
      if (found.trackingStatus === "cancelled") {
        throw new Error(`Surat Jalan ${found.suratJalanNumber} berstatus dibatalkan.`);
      }
      custDo = found;
      const [linkedInt] = await tx.select().from(internalWarehouseDos).where((0, import_drizzle_orm10.eq)(internalWarehouseDos.id, found.internalWarehouseDoId)).limit(1);
      intDo = linkedInt;
    } else if (input.internalWarehouseDoId) {
      const [foundInt] = await tx.select().from(internalWarehouseDos).where((0, import_drizzle_orm10.eq)(internalWarehouseDos.id, input.internalWarehouseDoId)).limit(1);
      if (!foundInt || foundInt.ownerCompanyId !== tradingCompanyId) {
        throw new Error("Internal DO milik Trading tidak ditemukan.");
      }
      if (foundInt.status !== "done" || !foundInt.stockDeducted) {
        throw new Error("Internal DO belum divalidasi oleh Gudang PT SHI.");
      }
      intDo = foundInt;
      const [foundCust] = await tx.select().from(customerDeliveryOrders).where(
        (0, import_drizzle_orm10.and)(
          (0, import_drizzle_orm10.eq)(customerDeliveryOrders.internalWarehouseDoId, foundInt.id),
          (0, import_drizzle_orm10.ne)(customerDeliveryOrders.trackingStatus, "cancelled")
        )
      ).limit(1);
      custDo = foundCust;
    }
    const tradingSoId = custDo?.tradingSalesOrderId ?? intDo?.tradingSalesOrderId ?? input.salesOrderId ?? null;
    if (!tradingSoId) {
      throw new Error("Sales Order Trading tidak ditemukan untuk pembuatan faktur penjualan.");
    }
    const [so] = await tx.select().from(salesOrders).where(
      (0, import_drizzle_orm10.and)(
        (0, import_drizzle_orm10.eq)(salesOrders.id, tradingSoId),
        (0, import_drizzle_orm10.eq)(salesOrders.userId, userId),
        (0, import_drizzle_orm10.eq)(salesOrders.companyId, tradingCompanyId)
      )
    );
    if (!so) throw new Error("Sales Order Trading tidak ditemukan.");
    if (so.state === "cancelled") throw new Error(`SO ${so.orderNumber} sudah dibatalkan.`);
    if (!custDo && !intDo) {
      const [latestCustDo] = await tx.select().from(customerDeliveryOrders).where(
        (0, import_drizzle_orm10.and)(
          (0, import_drizzle_orm10.eq)(customerDeliveryOrders.companyId, tradingCompanyId),
          (0, import_drizzle_orm10.eq)(customerDeliveryOrders.tradingSalesOrderId, so.id),
          (0, import_drizzle_orm10.ne)(customerDeliveryOrders.trackingStatus, "cancelled")
        )
      ).orderBy((0, import_drizzle_orm10.desc)(customerDeliveryOrders.id)).limit(1);
      custDo = latestCustDo;
      if (custDo) {
        const [linkedInt] = await tx.select().from(internalWarehouseDos).where((0, import_drizzle_orm10.eq)(internalWarehouseDos.id, custDo.internalWarehouseDoId)).limit(1);
        intDo = linkedInt;
      } else {
        const [latestIntDo] = await tx.select().from(internalWarehouseDos).where(
          (0, import_drizzle_orm10.and)(
            (0, import_drizzle_orm10.eq)(internalWarehouseDos.ownerCompanyId, tradingCompanyId),
            (0, import_drizzle_orm10.eq)(internalWarehouseDos.tradingSalesOrderId, so.id),
            (0, import_drizzle_orm10.eq)(internalWarehouseDos.status, "done"),
            (0, import_drizzle_orm10.eq)(internalWarehouseDos.stockDeducted, true)
          )
        ).orderBy((0, import_drizzle_orm10.desc)(internalWarehouseDos.id)).limit(1);
        intDo = latestIntDo;
      }
    }
    if (!custDo && !intDo) {
      throw new Error(
        `Belum ada barang terkirim (Internal DO / Surat Jalan Customer) untuk ${so.orderNumber}. Selesaikan pengiriman terlebih dahulu.`
      );
    }
    const trdLines = await ensureSoProductLines(tx, so);
    const defaultTaxRate = await getDefaultTaxRate(tx, userId);
    const existingTradingInvs = await tx.select({ id: invoices.id }).from(invoices).where(
      (0, import_drizzle_orm10.and)(
        (0, import_drizzle_orm10.eq)(invoices.companyId, tradingCompanyId),
        (0, import_drizzle_orm10.eq)(invoices.salesOrderId, so.id),
        (0, import_drizzle_orm10.eq)(invoices.invoiceScope, "trading_customer_sales"),
        (0, import_drizzle_orm10.ne)(invoices.state, "cancelled")
      )
    );
    const existingInvIds = existingTradingInvs.map((i) => i.id);
    const existingInvLines = existingInvIds.length > 0 ? await tx.select().from(invoiceLines).where((0, import_drizzle_orm10.inArray)(invoiceLines.invoiceId, existingInvIds)) : [];
    const billedByCustDoLine = /* @__PURE__ */ new Map();
    const billedByIntDoLine = /* @__PURE__ */ new Map();
    const billedBySoLine = /* @__PURE__ */ new Map();
    for (const il of existingInvLines) {
      const q = Number(il.qty || 0);
      if (il.customerDoLineId) {
        billedByCustDoLine.set(il.customerDoLineId, (billedByCustDoLine.get(il.customerDoLineId) || 0) + q);
      }
      if (il.internalDoLineId) {
        billedByIntDoLine.set(il.internalDoLineId, (billedByIntDoLine.get(il.internalDoLineId) || 0) + q);
      }
      if (il.soLineId) {
        billedBySoLine.set(il.soLineId, (billedBySoLine.get(il.soLineId) || 0) + q);
      }
    }
    const draftLines = [];
    if (custDo) {
      const custLines = await tx.select().from(customerDeliveryOrderLines).where((0, import_drizzle_orm10.eq)(customerDeliveryOrderLines.customerDoId, custDo.id)).orderBy((0, import_drizzle_orm10.asc)(customerDeliveryOrderLines.id));
      for (const cl of custLines) {
        const delivered = Number(cl.qtyDelivered || 0);
        const already = billedByCustDoLine.get(cl.id) || 0 || (cl.internalDoLineId ? billedByIntDoLine.get(cl.internalDoLineId) || 0 : 0);
        const toBill = roundQty(delivered - already);
        if (toBill <= 1e-3) continue;
        const soLine = trdLines.find((l) => l.productId === cl.productId) || trdLines[0];
        const unitPrice = soLine ? Number(soLine.unitPrice || 0) : Number(so.unitPrice || 0);
        const taxRate = soLine ? Number(soLine.taxRate ?? defaultTaxRate) : defaultTaxRate;
        const subtotal = Math.round(toBill * unitPrice);
        const taxAmount = Math.round(subtotal * taxRate / 100);
        draftLines.push({
          productId: cl.productId,
          soLineId: soLine?.id ?? null,
          internalDoLineId: cl.internalDoLineId ?? null,
          customerDoLineId: cl.id,
          description: `${soLine?.description || "Produk Herbal"}${cl.batchNumber ? ` (Batch ${cl.batchNumber})` : ""}`,
          uom: soLine?.uom || "Unit",
          qty: toBill,
          unitPrice,
          taxRate,
          taxAmount,
          subtotal
        });
      }
    } else if (intDo) {
      const intLines = await tx.select().from(internalWarehouseDoLines).where((0, import_drizzle_orm10.eq)(internalWarehouseDoLines.internalDoId, intDo.id)).orderBy((0, import_drizzle_orm10.asc)(internalWarehouseDoLines.id));
      for (const il of intLines) {
        const delivered = Number(il.qtyIssuedActual || 0) > 0 ? Number(il.qtyIssuedActual) : Number(il.qtyPlanned || 0);
        const already = billedByIntDoLine.get(il.id) || 0;
        const toBill = roundQty(delivered - already);
        if (toBill <= 1e-3) continue;
        const soLine = trdLines.find((l) => l.productId === il.productId) || trdLines[0];
        const unitPrice = soLine ? Number(soLine.unitPrice || 0) : Number(so.unitPrice || 0);
        const taxRate = soLine ? Number(soLine.taxRate ?? defaultTaxRate) : defaultTaxRate;
        const subtotal = Math.round(toBill * unitPrice);
        const taxAmount = Math.round(subtotal * taxRate / 100);
        draftLines.push({
          productId: il.productId,
          soLineId: soLine?.id ?? null,
          internalDoLineId: il.id,
          customerDoLineId: null,
          description: `${soLine?.description || "Produk Herbal"}${il.batchNumber ? ` (Batch ${il.batchNumber})` : ""}`,
          uom: soLine?.uom || "Unit",
          qty: toBill,
          unitPrice,
          taxRate,
          taxAmount,
          subtotal
        });
      }
    }
    if (draftLines.length === 0) {
      throw new Error("Seluruh qty terkirim pada DO ini sudah dibuatkan Faktur Penjualan Customer.");
    }
    for (const dl of draftLines) {
      if (dl.soLineId) {
        const soLine = trdLines.find((l) => l.id === dl.soLineId);
        if (soLine) {
          const totalDeliveredOnLine = Number(soLine.qtyDelivered || 0);
          const prevBilledOnLine = billedBySoLine.get(soLine.id) || 0;
          if (totalDeliveredOnLine > 0 && prevBilledOnLine + dl.qty > totalDeliveredOnLine + 1e-3) {
            throw new Error(
              `Qty faktur (${prevBilledOnLine + dl.qty}) melebihi qty terkirim (${totalDeliveredOnLine}) untuk ${soLine.description}.`
            );
          }
          billedBySoLine.set(soLine.id, prevBilledOnLine + dl.qty);
        }
      }
    }
    const totalUntaxed = draftLines.reduce((s, l) => s + l.subtotal, 0);
    const totalTax = draftLines.reduce((s, l) => s + l.taxAmount, 0);
    const grandTotal = totalUntaxed + totalTax;
    const totalQtyText = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(
      draftLines.reduce((s, l) => s + l.qty, 0)
    );
    const invoiceNumber = await getNextCompanySequence(tx, tradingCompanyId, "INV");
    const docRef = custDo ? custDo.suratJalanNumber : intDo.doNumber;
    const [createdInv] = await tx.insert(invoices).values({
      userId,
      companyId: tradingCompanyId,
      buyerCompanyId: null,
      invoiceScope: "trading_customer_sales",
      invoiceNumber,
      moveType: "out_invoice",
      partnerId: so.clientId,
      salesOrderId: so.id,
      purchaseOrderId: null,
      internalWarehouseDoId: intDo?.id ?? custDo?.internalWarehouseDoId ?? null,
      customerDoId: custDo?.id ?? null,
      intercompanyTxId: intDo?.intercompanyTxId ?? null,
      description: input.notes?.trim() || `Faktur Penjualan Customer (${totalQtyText} unit \xB7 Ref ${docRef} \xB7 ${so.orderNumber})`,
      amount: grandTotal,
      taxAmount: totalTax,
      state: "draft",
      dueDate: input.dueDate || addDaysDate(14),
      paymentTerm: input.paymentTerm || so.paymentTerm || "NET 14",
      createdByUserId: ctx.actorUserId ?? userId
    }).returning();
    const createdLines = await tx.insert(invoiceLines).values(
      draftLines.map((l, idx) => ({
        companyId: tradingCompanyId,
        invoiceId: createdInv.id,
        lineOrder: idx + 1,
        productId: l.productId,
        soLineId: l.soLineId,
        internalDoLineId: l.internalDoLineId,
        customerDoLineId: l.customerDoLineId,
        description: l.description,
        uom: l.uom,
        qty: l.qty.toFixed(2),
        unitPrice: l.unitPrice,
        taxRate: l.taxRate,
        taxAmount: l.taxAmount,
        subtotal: l.subtotal
      }))
    ).returning();
    await writeAuditLog(tx, {
      companyId: tradingCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "create_draft_trading_sales_invoice",
      entityType: "invoice",
      entityId: createdInv.id,
      summary: `Membuat Draft Sales Invoice Trading ${createdInv.invoiceNumber} dari ${docRef}`,
      afterJson: JSON.stringify({
        invoiceNumber: createdInv.invoiceNumber,
        invoiceScope: "trading_customer_sales",
        customerDoId: custDo?.id ?? null,
        amount: createdInv.amount,
        taxAmount: createdInv.taxAmount,
        state: "draft"
      })
    });
    return { invoice: createdInv, lines: createdLines };
  });
}
async function createShiServiceInvoiceDraft(userId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  if (ctx.companyRole !== "manufacturer_maklon") {
    throw new Error("Hanya PT SHI yang dapat menerbitkan Service Invoice (Jasa Maklon) ke Trading.");
  }
  const shiCompanyId = ctx.companyId;
  return db.transaction(async (tx) => {
    let intDo;
    if (input.internalWarehouseDoId) {
      const [found] = await tx.select().from(internalWarehouseDos).where(
        (0, import_drizzle_orm10.and)(
          (0, import_drizzle_orm10.eq)(internalWarehouseDos.id, input.internalWarehouseDoId),
          (0, import_drizzle_orm10.eq)(internalWarehouseDos.companyId, shiCompanyId)
        )
      ).limit(1);
      if (!found) throw new Error("Internal Warehouse DO PT SHI tidak ditemukan.");
      if (found.status !== "done" || !found.stockDeducted) {
        throw new Error(`Internal DO ${found.doNumber} belum selesai divalidasi oleh Gudang SHI.`);
      }
      intDo = found;
    } else if (input.salesOrderId) {
      const [found] = await tx.select().from(internalWarehouseDos).where(
        (0, import_drizzle_orm10.and)(
          (0, import_drizzle_orm10.eq)(internalWarehouseDos.companyId, shiCompanyId),
          (0, import_drizzle_orm10.eq)(internalWarehouseDos.salesOrderId, input.salesOrderId),
          (0, import_drizzle_orm10.eq)(internalWarehouseDos.status, "done"),
          (0, import_drizzle_orm10.eq)(internalWarehouseDos.stockDeducted, true)
        )
      ).orderBy((0, import_drizzle_orm10.desc)(internalWarehouseDos.id)).limit(1);
      intDo = found;
    }
    if (!intDo) {
      throw new Error("Internal Warehouse DO tervalidasi tidak ditemukan untuk pembuatan Tagihan Jasa Maklon.");
    }
    const [shiSo] = await tx.select().from(salesOrders).where((0, import_drizzle_orm10.and)((0, import_drizzle_orm10.eq)(salesOrders.id, intDo.salesOrderId), (0, import_drizzle_orm10.eq)(salesOrders.companyId, shiCompanyId)));
    if (!shiSo) throw new Error("Sales Order Jasa Maklon SHI tidak ditemukan.");
    const chain = await resolveTradingChainForShiSo(tx, shiSo);
    const shiLines = await ensureSoProductLines(tx, shiSo);
    const intLines = await tx.select().from(internalWarehouseDoLines).where((0, import_drizzle_orm10.eq)(internalWarehouseDoLines.internalDoId, intDo.id)).orderBy((0, import_drizzle_orm10.asc)(internalWarehouseDoLines.id));
    if (intLines.length === 0) {
      throw new Error(`Internal DO ${intDo.doNumber} tidak memiliki baris pengiriman.`);
    }
    const existingShiInvs = await tx.select({ id: invoices.id }).from(invoices).where(
      (0, import_drizzle_orm10.and)(
        (0, import_drizzle_orm10.eq)(invoices.companyId, shiCompanyId),
        (0, import_drizzle_orm10.eq)(invoices.salesOrderId, shiSo.id),
        (0, import_drizzle_orm10.eq)(invoices.invoiceScope, "shi_maklon_service"),
        (0, import_drizzle_orm10.ne)(invoices.state, "cancelled")
      )
    );
    const existingInvIds = existingShiInvs.map((i) => i.id);
    const existingInvLines = existingInvIds.length > 0 ? await tx.select().from(invoiceLines).where((0, import_drizzle_orm10.inArray)(invoiceLines.invoiceId, existingInvIds)) : [];
    const billedByIntDoLine = /* @__PURE__ */ new Map();
    for (const il of existingInvLines) {
      if (il.internalDoLineId) {
        billedByIntDoLine.set(
          il.internalDoLineId,
          (billedByIntDoLine.get(il.internalDoLineId) || 0) + Number(il.qty || 0)
        );
      }
    }
    const defaultTaxRate = await getDefaultTaxRate(tx, userId);
    const draftLines = [];
    for (const il of intLines) {
      const issued = Number(il.qtyIssuedActual || 0) > 0 ? Number(il.qtyIssuedActual) : Number(il.qtyPlanned || 0);
      const already = billedByIntDoLine.get(il.id) || 0;
      const toBill = roundQty(issued - already);
      if (toBill <= 1e-3) continue;
      const soLine = (il.soLineId ? shiLines.find((l) => l.id === il.soLineId) : void 0) || shiLines.find((l) => l.productId === il.productId) || shiLines[0];
      const maklonUnitFee = soLine && Number(soLine.maklonFeePerUnit || 0) > 0 ? Number(soLine.maklonFeePerUnit) : soLine ? Number(soLine.unitPrice || 0) : Number(shiSo.unitPrice || 0);
      const taxRate = soLine ? Number(soLine.taxRate ?? defaultTaxRate) : defaultTaxRate;
      const subtotal = Math.round(toBill * maklonUnitFee);
      const taxAmount = Math.round(subtotal * taxRate / 100);
      draftLines.push({
        productId: il.productId,
        soLineId: soLine?.id ?? null,
        poLineId: soLine?.sourcePoLineId ?? null,
        internalDoLineId: il.id,
        description: `Jasa Maklon ${soLine?.description || "Produk Herbal"}${il.batchNumber ? ` (Batch ${il.batchNumber})` : ""}`,
        uom: soLine?.uom || "Unit",
        qty: toBill,
        unitPrice: maklonUnitFee,
        taxRate,
        taxAmount,
        subtotal
      });
    }
    if (draftLines.length === 0) {
      throw new Error(
        `Seluruh qty pada Internal DO ${intDo.doNumber} sudah dibuatkan Service Invoice PT SHI.`
      );
    }
    const totalUntaxed = draftLines.reduce((s, l) => s + l.subtotal, 0);
    const totalTax = draftLines.reduce((s, l) => s + l.taxAmount, 0);
    const grandTotal = totalUntaxed + totalTax;
    const totalQtyText = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(
      draftLines.reduce((s, l) => s + l.qty, 0)
    );
    const invoiceNumber = await getNextCompanySequence(tx, shiCompanyId, "INV");
    const tradingPoRef = shiSo.tradingPoRef ?? chain.maklonPo?.poNumber ?? null;
    const [createdInv] = await tx.insert(invoices).values({
      userId,
      companyId: shiCompanyId,
      buyerCompanyId: chain.tradingCompanyId ?? intDo.ownerCompanyId ?? null,
      physicalCompanyId: shiCompanyId,
      invoiceScope: "shi_maklon_service",
      invoiceNumber,
      moveType: "out_invoice",
      partnerId: shiSo.clientId,
      salesOrderId: shiSo.id,
      purchaseOrderId: chain.maklonPo?.id ?? null,
      internalWarehouseDoId: intDo.id,
      customerDoId: null,
      intercompanyTxId: intDo.intercompanyTxId ?? null,
      tradingPoRef,
      description: input.notes?.trim() || `Invoice Jasa Maklon (${totalQtyText} unit \xB7 Ref ${intDo.doNumber}${tradingPoRef ? ` \xB7 PO ${tradingPoRef}` : ""})`,
      amount: grandTotal,
      taxAmount: totalTax,
      state: "draft",
      dueDate: input.dueDate || addDaysDate(14),
      paymentTerm: input.paymentTerm || shiSo.paymentTerm || "NET 14",
      createdByUserId: ctx.actorUserId ?? userId
    }).returning();
    const createdLines = await tx.insert(invoiceLines).values(
      draftLines.map((l, idx) => ({
        companyId: shiCompanyId,
        invoiceId: createdInv.id,
        lineOrder: idx + 1,
        productId: l.productId,
        soLineId: l.soLineId,
        poLineId: l.poLineId,
        internalDoLineId: l.internalDoLineId,
        customerDoLineId: null,
        description: l.description,
        uom: l.uom,
        qty: l.qty.toFixed(2),
        unitPrice: l.unitPrice,
        taxRate: l.taxRate,
        taxAmount: l.taxAmount,
        subtotal: l.subtotal
      }))
    ).returning();
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "create_draft_shi_service_invoice",
      entityType: "invoice",
      entityId: createdInv.id,
      summary: `Membuat Draft Service Invoice Jasa Maklon ${createdInv.invoiceNumber} ke Trading (${intDo.doNumber})`,
      afterJson: JSON.stringify({
        invoiceNumber: createdInv.invoiceNumber,
        invoiceScope: "shi_maklon_service",
        internalWarehouseDoId: intDo.id,
        purchaseOrderId: chain.maklonPo?.id ?? null,
        amount: createdInv.amount,
        taxAmount: createdInv.taxAmount,
        state: "draft"
      })
    });
    return { invoice: createdInv, lines: createdLines };
  });
}
async function postStep6Invoice(userId, invoiceId, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const activeCompanyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const [inv] = await tx.select().from(invoices).where(
      (0, import_drizzle_orm10.and)(
        (0, import_drizzle_orm10.eq)(invoices.id, invoiceId),
        (0, import_drizzle_orm10.eq)(invoices.userId, userId),
        (0, import_drizzle_orm10.eq)(invoices.companyId, activeCompanyId)
      )
    ).for("update");
    if (!inv) {
      throw new Error("Invoice tidak ditemukan pada entitas perusahaan aktif.");
    }
    if (inv.state !== "draft") {
      throw new Error(`Invoice ${inv.invoiceNumber} berstatus "${inv.state}", hanya Draft yang bisa divalidasi/post.`);
    }
    const lines = await tx.select().from(invoiceLines).where((0, import_drizzle_orm10.eq)(invoiceLines.invoiceId, inv.id));
    if (inv.salesOrderId) {
      const [targetSo] = await tx.select().from(salesOrders).where((0, import_drizzle_orm10.eq)(salesOrders.id, inv.salesOrderId)).limit(1);
      if (targetSo) {
        await recomputeSoDeliveredAndSyncStatus(tx, targetSo.id);
        const soLines = await ensureSoProductLines(tx, targetSo);
        for (const il of lines) {
          const matchedSoLine = (il.soLineId ? soLines.find((l) => l.id === il.soLineId) : void 0) || (il.productId ? soLines.find((l) => l.productId === il.productId) : void 0) || soLines[0];
          if (matchedSoLine) {
            const delivered = Number(matchedSoLine.qtyDelivered || 0);
            const nextInvoiced = roundQty(Number(matchedSoLine.qtyInvoiced || 0) + Number(il.qty || 0));
            if (delivered > 0 && nextInvoiced > delivered + 1e-3) {
              throw new Error(
                `Validasi ditolak: total ditagihkan (${nextInvoiced}) melebihi qty terkirim (${delivered}) pada ${matchedSoLine.description}.`
              );
            }
          }
        }
      }
    }
    const [posted] = await tx.update(invoices).set({
      state: "posted",
      validatedByUserId: ctx.actorUserId ?? userId,
      postedAt: /* @__PURE__ */ new Date(),
      residualAmount: inv.residualAmount ?? inv.amount
    }).where((0, import_drizzle_orm10.eq)(invoices.id, inv.id)).returning();
    if (posted.salesOrderId) {
      await recomputeSoInvoicedAndSyncStatus(tx, posted.salesOrderId);
    }
    const journalResult = await generateJournalForInvoiceInTx(tx, userId, posted.id, ctx);
    const finalPosted = journalResult?.invoice ?? posted;
    await writeAuditLog(tx, {
      companyId: activeCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "post_invoice",
      entityType: "invoice",
      entityId: finalPosted.id,
      summary: `Validasi & Posting Invoice ${finalPosted.invoiceNumber} (${finalPosted.invoiceScope})${journalResult?.entry ? ` \xB7 Jurnal ${journalResult.entry.entryNumber}` : ""}`,
      afterJson: JSON.stringify({
        invoiceNumber: finalPosted.invoiceNumber,
        invoiceScope: finalPosted.invoiceScope,
        amount: finalPosted.amount,
        journalEntryId: journalResult?.entry?.id ?? null,
        state: "posted"
      })
    });
    return finalPosted;
  });
}
async function payStep6Invoice(userId, invoiceId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const activeCompanyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const [inv] = await tx.select().from(invoices).where(
      (0, import_drizzle_orm10.and)(
        (0, import_drizzle_orm10.eq)(invoices.id, invoiceId),
        (0, import_drizzle_orm10.eq)(invoices.userId, userId),
        (0, import_drizzle_orm10.eq)(invoices.companyId, activeCompanyId)
      )
    ).for("update");
    if (!inv) {
      throw new Error("Invoice tidak ditemukan pada entitas perusahaan aktif.");
    }
    if (inv.state !== "posted") {
      throw new Error(
        `Invoice ${inv.invoiceNumber} berstatus "${inv.state}". Hanya invoice berstatus Posted yang dapat dilunasi.`
      );
    }
    let activeInv = inv;
    if (!activeInv.journalEntryId) {
      const backfilled = await generateJournalForInvoiceInTx(tx, userId, activeInv.id, ctx);
      if (backfilled?.invoice) {
        activeInv = backfilled.invoice;
      }
    }
    const paidSoFar = Math.max(0, Number(activeInv.amountPaid || 0));
    const currentResidual = activeInv.residualAmount !== null && activeInv.residualAmount !== void 0 ? Math.max(0, Number(activeInv.residualAmount)) : Math.max(0, Number(activeInv.amount || 0) - paidSoFar);
    if (currentResidual <= 0) {
      throw new Error(`Dokumen ${activeInv.invoiceNumber} sudah lunas.`);
    }
    const payAmount = Math.round(Number(input?.amount ?? currentResidual));
    if (!Number.isFinite(payAmount) || payAmount <= 0) {
      throw new Error("Nominal pembayaran harus lebih besar dari 0.");
    }
    if (payAmount > currentResidual) {
      throw new Error(
        `Nominal pembayaran (Rp ${payAmount.toLocaleString("id-ID")}) melebihi sisa tagihan (Rp ${currentResidual.toLocaleString("id-ID")}).`
      );
    }
    const paymentDate = (input?.paymentDate || todayDate2()).slice(0, 10);
    const paymentMethod = input?.paymentMethod || "bank";
    const paymentNumber = await getNextCompanySequence(
      tx,
      activeCompanyId,
      "PAY",
      Number(paymentDate.slice(0, 4)) || (/* @__PURE__ */ new Date()).getFullYear()
    );
    const isInbound = activeInv.moveType === "out_invoice" || activeInv.moveType === "in_refund";
    const [createdPay] = await tx.insert(payments).values({
      companyId: activeCompanyId,
      paymentNumber,
      paymentType: isInbound ? "inbound" : "outbound",
      paymentMethod,
      partnerId: activeInv.partnerId,
      journalId: input?.journalId ?? null,
      invoiceId: activeInv.id,
      amount: payAmount,
      paymentDate,
      reference: input?.reference?.trim() || activeInv.invoiceNumber,
      notes: input?.notes?.trim() || null,
      intercompanyTxId: activeInv.intercompanyTxId ?? null,
      state: "posted",
      createdByUserId: ctx.actorUserId ?? userId
    }).returning();
    const payJournal = await createPaymentJournalInTx(
      tx,
      userId,
      {
        invoice: activeInv,
        paymentId: createdPay.id,
        paymentNumber: createdPay.paymentNumber,
        payAmount,
        paymentDate,
        paymentMethod,
        journalId: input?.journalId ?? null,
        reference: createdPay.reference
      },
      ctx
    );
    const [updatedPay] = await tx.update(payments).set({
      journalId: payJournal.journalId,
      coaAccountId: payJournal.coaAccountId,
      journalEntryId: payJournal.entry.id
    }).where((0, import_drizzle_orm10.eq)(payments.id, createdPay.id)).returning();
    const nextPaid = paidSoFar + payAmount;
    const nextResidual = Math.max(0, Number(activeInv.amount || 0) - nextPaid);
    const isFullyPaid = nextResidual === 0;
    const [paidInv] = await tx.update(invoices).set({
      amountPaid: nextPaid,
      residualAmount: nextResidual,
      state: isFullyPaid ? "paid" : "posted"
    }).where((0, import_drizzle_orm10.eq)(invoices.id, activeInv.id)).returning();
    if (isFullyPaid) {
      const relPayments = await tx.select({ journalEntryId: payments.journalEntryId }).from(payments).where((0, import_drizzle_orm10.and)((0, import_drizzle_orm10.eq)(payments.invoiceId, activeInv.id), (0, import_drizzle_orm10.eq)(payments.companyId, activeCompanyId)));
      const jeIds = Array.from(
        new Set(
          [
            activeInv.journalEntryId,
            payJournal.entry.id,
            ...relPayments.map((p) => p.journalEntryId)
          ].filter((id) => id !== null && Number.isInteger(id) && id > 0)
        )
      );
      if (jeIds.length > 0) {
        await tx.update(journalItems).set({ reconciled: true, reconcileRef: updatedPay.paymentNumber }).where(
          (0, import_drizzle_orm10.and)(
            (0, import_drizzle_orm10.eq)(journalItems.companyId, activeCompanyId),
            (0, import_drizzle_orm10.inArray)(journalItems.journalEntryId, jeIds),
            (0, import_drizzle_orm10.eq)(journalItems.accountId, payJournal.counterpartCoaId)
          )
        );
      }
      if (paidInv.salesOrderId && paidInv.moveType === "out_invoice") {
        await tx.update(salesOrders).set({ dpPaid: true }).where((0, import_drizzle_orm10.eq)(salesOrders.id, paidInv.salesOrderId));
      }
    }
    await writeAuditLog(tx, {
      companyId: activeCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "register_payment",
      entityType: "invoice",
      entityId: paidInv.id,
      summary: `${isFullyPaid ? "Pelunasan" : "Pembayaran parsial"} ${updatedPay.paymentNumber} untuk ${paidInv.invoiceNumber} (Rp ${payAmount.toLocaleString("id-ID")})`,
      afterJson: JSON.stringify({
        paymentNumber: updatedPay.paymentNumber,
        invoiceNumber: paidInv.invoiceNumber,
        amount: updatedPay.amount,
        amountPaid: nextPaid,
        residualAmount: nextResidual,
        journalEntryId: payJournal.entry.id,
        state: paidInv.state
      })
    });
    return {
      invoice: paidInv,
      payment: updatedPay,
      journalEntry: payJournal.entry,
      journalItems: payJournal.items
    };
  });
}
var import_drizzle_orm10, LOCKED_SO_STATES;
var init_step6 = __esm({
  "src/db/step6.ts"() {
    import_drizzle_orm10 = require("drizzle-orm");
    init_db();
    init_bootstrap();
    init_companies();
    init_schema();
    init_step7();
    LOCKED_SO_STATES = /* @__PURE__ */ new Set(["locked", "delivered", "invoiced"]);
  }
});

// src/vercel-entry.ts
var vercel_entry_exports = {};
__export(vercel_entry_exports, {
  default: () => handler
});
module.exports = __toCommonJS(vercel_entry_exports);

// src/server/createApp.ts
var import_express = __toESM(require("express"), 1);
var import_dotenv = __toESM(require("dotenv"), 1);
var import_drizzle_orm12 = require("drizzle-orm");
init_db();
init_schema();
init_bootstrap();
init_companies();

// src/middleware/auth.ts
init_users();
init_companies();
init_db();
var SESSION_COOKIE_NAME = "shi_session";
function extractAuthToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice("Bearer ".length).trim();
    if (bearer) {
      return { token: bearer, source: "bearer" };
    }
  }
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    const parts = cookieHeader.split(";");
    for (const part of parts) {
      const idx = part.indexOf("=");
      if (idx === -1) continue;
      const name = part.slice(0, idx).trim();
      if (name === SESSION_COOKIE_NAME) {
        const rawVal = part.slice(idx + 1).trim();
        try {
          const decoded = decodeURIComponent(rawVal);
          if (decoded) return { token: decoded, source: "cookie" };
        } catch {
          if (rawVal) return { token: rawVal, source: "cookie" };
        }
      }
    }
  }
  return null;
}
function extractRequestedCompanyId(req) {
  const raw = req.headers["x-company-id"];
  if (!raw || typeof raw !== "string") return null;
  const parsed = Number(raw.trim());
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}
function extractRequestedCompanyIds(req) {
  const raw = req.headers["x-company-ids"];
  if (!raw || typeof raw !== "string") return [];
  const ids = raw.split(",").map((part) => Number(part.trim())).filter((n) => Number.isInteger(n) && n > 0);
  return Array.from(new Set(ids)).slice(0, 50);
}
function isTrustedSameOriginRequest(req) {
  const customHeader = req.headers["x-requested-with"];
  if (typeof customHeader === "string" && customHeader.toLowerCase() === "xmlhttprequest") {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers["x-forwarded-host"] || req.headers.host || "").toString().split(",")[0].trim().toLowerCase();
  if (typeof origin === "string" && host) {
    try {
      const parsedOrigin = new URL(origin);
      return parsedOrigin.host.toLowerCase() === host;
    } catch {
      return false;
    }
  }
  return false;
}
function setSessionCookie(res, token, maxAgeSec) {
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(
      token
    )}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}
function clearSessionCookie(res) {
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}
function formatDbAuthError(error) {
  let current = error;
  let code;
  let rootMsg = "";
  for (let i = 0; i < 5 && current && typeof current === "object"; i += 1) {
    const errObj = current;
    if (!code && errObj.code) {
      code = errObj.code;
    }
    if (errObj.message) {
      rootMsg = errObj.message;
    }
    current = errObj.cause;
  }
  if (code === "42P01") {
    return "Tabel database belum dibuat (missing table). Jalankan npx drizzle-kit push --config=src/db/drizzle.config.ts ke database PostgreSQL Anda.";
  }
  if (code === "ECONNREFUSED" || code === "ENOTFOUND" || code === "ETIMEDOUT") {
    return "Tidak dapat terhubung ke server PostgreSQL. Periksa DATABASE_URL di Environment Variables.";
  }
  if (code === "28P01" || code === "28000") {
    return "Autentikasi ke database PostgreSQL ditolak. Periksa username/password pada DATABASE_URL.";
  }
  return rootMsg ? `Kesalahan database saat memverifikasi sesi: ${rootMsg}` : "Kesalahan koneksi database saat memverifikasi sesi.";
}
function logAccessDeniedAsync(req, reason, detail) {
  if (!req.dbUser) return;
  void writeAuditLog(rawDb, {
    companyId: req.activeCompanyId ?? null,
    userId: req.dbUser.id,
    action: "access_denied",
    entityType: "security",
    entityId: req.activeCompanyId ?? null,
    summary: `Akses ditolak (${req.method} ${req.path}): ${reason}`,
    afterJson: JSON.stringify({
      method: req.method,
      path: req.path,
      companyCode: req.activeCompany?.code ?? null,
      companyRole: req.activeCompany?.companyRole ?? null,
      userRole: req.activeCompany?.role ?? req.dbUser.role,
      ...detail
    })
  });
}
var requireAuth = async (req, res, next) => {
  const extracted = extractAuthToken(req);
  if (!extracted) {
    return res.status(401).json({ error: "Unauthorized: Sesi tidak ditemukan." });
  }
  if (extracted.source === "cookie" && ["POST", "PUT", "PATCH", "DELETE"].includes(req.method.toUpperCase()) && !isTrustedSameOriginRequest(req)) {
    return res.status(403).json({ error: "Forbidden: Validasi origin permintaan gagal." });
  }
  try {
    const dbUser = await getUserBySessionToken(extracted.token);
    if (!dbUser) {
      return res.status(401).json({
        error: "Unauthorized: Sesi tidak valid atau akun belum terdaftar. Silakan masuk kembali."
      });
    }
    req.dbUser = dbUser;
    req.workspaceUserId = dbUser.workspaceOwnerId ?? dbUser.id;
    req.sessionToken = extracted.token;
    if (dbUser.approvalStatus === "approved") {
      const requestedCompanyId = extractRequestedCompanyId(req);
      const ctx = await resolveActiveCompanyContext(
        dbUser,
        requestedCompanyId,
        dbUser.sessionActiveCompanyId ?? null
      );
      req.allowedCompanies = ctx.companies;
      req.allowedCompanyIds = ctx.allowedCompanyIds;
      if (ctx.activeCompany) {
        req.activeCompany = ctx.activeCompany;
        req.activeCompanyId = ctx.activeCompany.id;
        req.dbUser.activeCompanyId = ctx.activeCompany.id;
      }
      const allowedSet = new Set(ctx.allowedCompanyIds);
      const requestedMulti = extractRequestedCompanyIds(req).filter((id) => allowedSet.has(id));
      req.selectedCompanyIds = requestedMulti.length > 0 ? requestedMulti : ctx.activeCompany ? [ctx.activeCompany.id] : [];
    }
    next();
  } catch (error) {
    if (error instanceof AuthFlowError) {
      if (error.code === "COMPANY_ACCESS_DENIED" && req.dbUser) {
        logAccessDeniedAsync(req, "COMPANY_ACCESS_DENIED", {
          requestedCompanyId: extractRequestedCompanyId(req)
        });
      }
      return res.status(error.status).json({ code: error.code, error: error.message });
    }
    console.error("Database error in requireAuth:", error);
    return res.status(500).json({ error: formatDbAuthError(error) });
  }
};
var requireApproved = (req, res, next) => {
  const user = req.dbUser;
  if (!user) {
    return res.status(401).json({ error: "Unauthorized: Sesi tidak ditemukan." });
  }
  if (user.approvalStatus !== "approved") {
    return res.status(403).json({
      code: "ACCOUNT_PENDING_APPROVAL",
      error: user.approvalStatus === "rejected" ? "Akses akun Anda telah dinonaktifkan oleh Administrator." : "Akun Anda masih menunggu persetujuan Administrator untuk membuka akses modul."
    });
  }
  if (!req.activeCompany) {
    return res.status(403).json({
      code: "NO_COMPANY_ASSIGNED",
      error: "Akun Anda belum memiliki akses perusahaan aktif (user_companies). Hubungi Administrator."
    });
  }
  next();
};
function requireCompanyContext(options) {
  return (req, res, next) => {
    const user = req.dbUser;
    if (!user) {
      return res.status(401).json({ error: "Unauthorized: Sesi tidak ditemukan." });
    }
    if (user.approvalStatus !== "approved") {
      return res.status(403).json({
        code: "ACCOUNT_PENDING_APPROVAL",
        error: user.approvalStatus === "rejected" ? "Akses akun Anda telah dinonaktifkan oleh Administrator." : "Akun Anda masih menunggu persetujuan Administrator."
      });
    }
    const activeCo = req.activeCompany;
    const activeCompanyId = req.activeCompanyId;
    if (!activeCo || !activeCompanyId) {
      return res.status(403).json({
        code: "NO_COMPANY_ASSIGNED",
        error: "Akun Anda belum memiliki perusahaan aktif pada user_companies."
      });
    }
    if (!activeCo.isActive) {
      return res.status(403).json({
        code: "COMPANY_INACTIVE",
        error: `Perusahaan ${activeCo.shortName} sedang berstatus nonaktif.`
      });
    }
    if (!req.allowedCompanyIds || !req.allowedCompanyIds.includes(activeCompanyId)) {
      logAccessDeniedAsync(req, "COMPANY_ACCESS_DENIED");
      return res.status(403).json({
        code: "COMPANY_ACCESS_DENIED",
        error: "Anda tidak memiliki hak akses pada perusahaan aktif ini."
      });
    }
    if (options?.allowedCompanyRoles && options.allowedCompanyRoles.length > 0) {
      const roleMatch = options.allowedCompanyRoles.includes(
        activeCo.companyRole
      );
      if (!roleMatch) {
        logAccessDeniedAsync(req, "COMPANY_ROLE_MISMATCH", {
          requiredCompanyRoles: options.allowedCompanyRoles
        });
        return res.status(403).json({
          code: "COMPANY_ROLE_MISMATCH",
          error: `Operasi ini tidak tersedia pada entitas ${activeCo.shortName} (${activeCo.companyRole}). Silakan pindah ke perusahaan yang sesuai.`
        });
      }
    }
    next();
  };
}
function isCrossCompanyFinanceBlocked(req) {
  const user = req.dbUser;
  const activeCo = req.activeCompany;
  if (!user || !activeCo) return true;
  if (user.role === "admin" || activeCo.role === "admin") return false;
  const homeCompany = req.allowedCompanies?.find((c) => c.isDefault) ?? req.allowedCompanies?.[0];
  const isShiFinanceWorkingInTrading = homeCompany && homeCompany.id !== activeCo.id && homeCompany.companyRole === "manufacturer_maklon" && activeCo.companyRole === "trading";
  if (isShiFinanceWorkingInTrading && !activeCo.canCrossCompanyFinance) {
    return true;
  }
  return false;
}
function checkSinglePermission(req, perm) {
  const user = req.dbUser;
  const activeCo = req.activeCompany;
  if (!user || !activeCo) {
    return {
      ok: false,
      code: "NO_COMPANY_ASSIGNED",
      message: "Konteks perusahaan aktif tidak ditemukan."
    };
  }
  if (activeCo.role === "admin" || user.role === "admin") {
    return { ok: true };
  }
  if (!activeCo.allowedModules.includes(perm.module)) {
    return {
      ok: false,
      code: "COMPANY_MODULE_FORBIDDEN",
      message: `Akses modul ${perm.module} tidak tersedia untuk Anda di ${activeCo.shortName}.`
    };
  }
  if (perm.action) {
    const actions = activeCo.allowedActions?.[perm.module] || [];
    if (!actions.includes(perm.action)) {
      return {
        ok: false,
        code: "ACTION_FORBIDDEN",
        message: `Peran Anda di ${activeCo.shortName} tidak diizinkan menjalankan aksi "${perm.action}" pada modul ${perm.module}.`
      };
    }
  }
  if (perm.minApprovalLevel && activeCo.approvalLevel < perm.minApprovalLevel) {
    return {
      ok: false,
      code: "APPROVAL_LEVEL_REQUIRED",
      message: `Aksi ini memerlukan level persetujuan minimal ${perm.minApprovalLevel} pada perusahaan ${activeCo.shortName}.`
    };
  }
  if (perm.requireCrossCompanyFinanceIfHomeShi && isCrossCompanyFinanceBlocked(req)) {
    return {
      ok: false,
      code: "CROSS_COMPANY_FINANCE_FORBIDDEN",
      message: `Finance SHI memerlukan izin eksplisit "Akuntansi Lintas Perusahaan" (can_cross_company_finance) pada Company Context ${activeCo.shortName}.`
    };
  }
  return { ok: true };
}
function requirePermission(moduleKey, actionKey, minApprovalLevel = 0, options) {
  return requireAnyPermission([
    {
      module: moduleKey,
      action: actionKey,
      minApprovalLevel,
      requireCrossCompanyFinanceIfHomeShi: options?.requireCrossCompanyFinanceIfHomeShi
    }
  ]);
}
function requireAnyPermission(requirements) {
  return (req, res, next) => {
    const user = req.dbUser;
    const activeCo = req.activeCompany;
    if (!user || !activeCo) {
      return res.status(401).json({ error: "Unauthorized: Konteks perusahaan aktif tidak ditemukan." });
    }
    if (user.approvalStatus !== "approved") {
      return res.status(403).json({
        code: "ACCOUNT_PENDING_APPROVAL",
        error: "Akun Anda belum disetujui Administrator."
      });
    }
    let firstFailure = null;
    for (const perm of requirements) {
      const result = checkSinglePermission(req, perm);
      if (result.ok) {
        return next();
      }
      if (!firstFailure) {
        firstFailure = result;
      }
    }
    logAccessDeniedAsync(req, firstFailure?.code || "PERMISSION_DENIED", {
      requirements
    });
    return res.status(403).json({
      code: firstFailure?.code || "PERMISSION_DENIED",
      error: firstFailure?.message || `Anda tidak memiliki izin aksi yang diperlukan pada ${activeCo.shortName}.`
    });
  };
}
function withCompanyContext(handler2) {
  return async (req, res) => {
    const user = req.dbUser;
    const activeCompanyId = req.activeCompanyId;
    if (!user || !activeCompanyId) {
      return res.status(403).json({
        code: "COMPANY_CONTEXT_REQUIRED",
        error: "Konteks perusahaan aktif tidak valid."
      });
    }
    let pendingStatus = 200;
    let deferredJson = {
      hasPayload: false,
      payload: void 0
    };
    let deferredSend = {
      hasPayload: false,
      payload: void 0
    };
    const origStatus = res.status.bind(res);
    const origJson = res.json.bind(res);
    const origSend = res.send.bind(res);
    const bufferedRes = Object.create(res);
    bufferedRes.status = ((code) => {
      pendingStatus = code;
      return bufferedRes;
    });
    bufferedRes.json = ((body) => {
      deferredJson = { hasPayload: true, payload: body };
      return bufferedRes;
    });
    bufferedRes.send = ((body) => {
      deferredSend = { hasPayload: true, payload: body };
      return bufferedRes;
    });
    try {
      await runWithCompanyDbContext(
        {
          userId: user.id,
          activeCompanyId,
          allowedCompanyIds: req.allowedCompanyIds ?? [activeCompanyId],
          selectedCompanyIds: req.selectedCompanyIds ?? [activeCompanyId]
        },
        async () => {
          await handler2(req, bufferedRes);
        }
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Terjadi kesalahan server.";
      if (!res.headersSent) {
        return origStatus(pendingStatus >= 400 ? pendingStatus : 500).json({ error: msg });
      }
      return;
    }
    if (res.headersSent) return;
    if (deferredJson.hasPayload) {
      return origStatus(pendingStatus).json(deferredJson.payload);
    }
    if (deferredSend.hasPayload) {
      return origStatus(pendingStatus).send(deferredSend.payload);
    }
    return origStatus(pendingStatus).end();
  };
}
var requireAdmin = (req, res, next) => {
  const user = req.dbUser;
  if (!user) {
    return res.status(401).json({ error: "Unauthorized: Sesi tidak ditemukan." });
  }
  if (user.approvalStatus !== "approved" || user.role !== "admin") {
    logAccessDeniedAsync(req, "ADMIN_REQUIRED");
    return res.status(403).json({
      code: "ADMIN_REQUIRED",
      error: "Akses ditolak: Hanya Administrator yang dapat melakukan tindakan ini."
    });
  }
  next();
};

// src/server/createApp.ts
init_users();

// src/lib/firebase-admin.ts
var import_node_crypto2 = __toESM(require("node:crypto"), 1);
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_path2 = __toESM(require("node:path"), 1);
var GOOGLE_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var cachedCerts = null;
var certsExpiresAt = 0;
function resolveFirebaseProjectId() {
  const envId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
  if (envId && envId.trim()) {
    return envId.trim();
  }
  try {
    const configPath = import_node_path2.default.resolve(process.cwd(), "firebase-applet-config.json");
    if (import_node_fs.default.existsSync(configPath)) {
      const parsed = JSON.parse(import_node_fs.default.readFileSync(configPath, "utf8"));
      if (parsed?.projectId) {
        return parsed.projectId;
      }
    }
  } catch {
  }
  return "circular-torus-z4dh4";
}
function base64UrlDecode(segment) {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - normalized.length % 4) % 4;
  return Buffer.from(normalized + "=".repeat(padLen), "base64");
}
async function fetchGooglePublicCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < certsExpiresAt) {
    return cachedCerts;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Gagal mengambil sertifikat publik Google (${res.status})`);
  }
  const certs = await res.json();
  const cacheControl = res.headers.get("cache-control") || "";
  const match = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = match ? Number(match[1]) : 3600;
  cachedCerts = certs;
  certsExpiresAt = now + Math.max(60, maxAgeSec) * 1e3;
  return certs;
}
async function verifyFirebaseIdToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Format token Firebase tidak valid.");
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString("utf8"));
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString("utf8"));
  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Header algoritma atau kid token tidak valid.");
  }
  let certs = await fetchGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await fetchGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error("Kunci penandatanganan Google (kid) tidak ditemukan.");
  }
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, "utf8");
  const signature = base64UrlDecode(sigB64);
  const isValidSignature = import_node_crypto2.default.verify("RSA-SHA256", signingInput, certPem, signature);
  if (!isValidSignature) {
    throw new Error("Tanda tangan token Firebase tidak valid.");
  }
  const projectId = resolveFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1e3);
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    throw new Error("Sesi token Firebase sudah kedaluwarsa.");
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) {
    throw new Error("Waktu penerbitan token Firebase tidak valid.");
  }
  if (payload.aud !== projectId) {
    throw new Error("Audience token Firebase tidak cocok dengan projectId.");
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error("Issuer token Firebase tidak valid.");
  }
  if (typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 128) {
    throw new Error("Subject (uid) token Firebase tidak valid.");
  }
  if (typeof payload.auth_time === "number" && payload.auth_time > nowSec + 300) {
    throw new Error("Auth time token Firebase tidak valid.");
  }
  return {
    ...payload,
    uid: payload.sub,
    sub: payload.sub
  };
}

// src/db/erp.ts
var import_drizzle_orm11 = require("drizzle-orm");
init_db();
init_bootstrap();
init_legacyColumns();
init_companies();
init_schema();

// src/db/seed.ts
var import_drizzle_orm6 = require("drizzle-orm");
init_db();
init_schema();
async function ensureStarterData(userId) {
  try {
    const existing = await db.select({ id: partners.id }).from(partners).where((0, import_drizzle_orm6.eq)(partners.userId, userId)).limit(1);
    if (existing.length > 0) {
      return;
    }
    await db.transaction(async (tx) => {
      const doubleCheck = await tx.select({ id: partners.id }).from(partners).where((0, import_drizzle_orm6.eq)(partners.userId, userId)).limit(1);
      if (doubleCheck.length > 0) return;
      const [clientHerba, clientBotanika, suppEkstrak, suppKemas] = await tx.insert(partners).values([
        {
          userId,
          name: "CV Herba Sehat Sentosa",
          partnerType: "client",
          phone: "0812-8840-2211",
          email: "order@herbasehat.co.id",
          city: "Bandung",
          bpomRegPrefix: "TR243",
          notes: "Klien maklon kapsul herbal & titip minyak habbatussauda."
        },
        {
          userId,
          name: "PT Alam Botanika Mandiri",
          partnerType: "client",
          phone: "0811-9022-4455",
          email: "procurement@alambotanika.id",
          city: "Jakarta Selatan",
          bpomRegPrefix: "TR251",
          notes: "Klien maklon sirup herbal & titip madu hutan Sumbawa."
        },
        {
          userId,
          name: "UD Ekstrak Nusantara",
          partnerType: "supplier",
          phone: "0813-2277-8899",
          email: "sales@ekstraknusantara.com",
          city: "Solo",
          bpomRegPrefix: null,
          notes: "Supplier ekstrak terstandar CoA & simplisia herbal."
        },
        {
          userId,
          name: "PT Kemas Farma Prima",
          partnerType: "supplier",
          phone: "0815-7700-1122",
          email: "cs@kemasfarma.co.id",
          city: "Bekasi",
          bpomRegPrefix: null,
          notes: "Supplier botol HDPE food-grade & cangkang kapsul halal."
        }
      ]).returning({ id: partners.id });
      const [
        fgKunyit,
        fgJahe,
        fgKelor,
        rmKunyit,
        rmJahe,
        rmKelor,
        rmCangkang,
        rmHabbatus,
        rmMadu,
        pkgBotol,
        pkgLabelClient
      ] = await tx.insert(products).values([
        {
          userId,
          sku: "FG-KNY-60",
          name: "Kapsul Ekstrak Kunyit Putih 60s",
          category: "finished_good",
          ownership: "factory",
          ownerPartnerId: clientHerba.id,
          uom: "botol",
          unitCost: 24500,
          salePrice: 42e3,
          minStock: "0",
          requiresLot: true
        },
        {
          userId,
          sku: "FG-JHM-100",
          name: "Sirup Jahe Merah & Madu 100ml",
          category: "finished_good",
          ownership: "factory",
          ownerPartnerId: clientBotanika.id,
          uom: "botol",
          unitCost: 21e3,
          salePrice: 36500,
          minStock: "0",
          requiresLot: true
        },
        {
          userId,
          sku: "FG-KLR-20",
          name: "Teh Celup Daun Kelor Organik 20s",
          category: "finished_good",
          ownership: "factory",
          ownerPartnerId: clientHerba.id,
          uom: "box",
          unitCost: 15500,
          salePrice: 28e3,
          minStock: "0",
          requiresLot: true
        },
        {
          userId,
          sku: "RM-FAC-KNY",
          name: "Ekstrak Kunyit Putih Terstandar",
          category: "raw_material",
          ownership: "factory",
          ownerPartnerId: null,
          uom: "kg",
          unitCost: 42e4,
          salePrice: 0,
          minStock: "10",
          requiresLot: true
        },
        {
          userId,
          sku: "RM-FAC-JHM",
          name: "Ekstrak Jahe Merah Pekat",
          category: "raw_material",
          ownership: "factory",
          ownerPartnerId: null,
          uom: "kg",
          unitCost: 38e4,
          salePrice: 0,
          minStock: "8",
          requiresLot: true
        },
        {
          userId,
          sku: "RM-FAC-KLR",
          name: "Serbuk Daun Kelor Organik",
          category: "raw_material",
          ownership: "factory",
          ownerPartnerId: null,
          uom: "kg",
          unitCost: 175e3,
          salePrice: 0,
          minStock: "15",
          requiresLot: true
        },
        {
          userId,
          sku: "RM-FAC-CPS",
          name: "Cangkang Kapsul Halal No. 0",
          category: "raw_material",
          ownership: "factory",
          ownerPartnerId: null,
          uom: "pcs",
          unitCost: 110,
          salePrice: 0,
          minStock: "25000",
          requiresLot: true
        },
        {
          userId,
          sku: "RM-CLI-HBT",
          name: "Minyak Habbatussauda Cold-Press (Titipan)",
          category: "raw_material",
          ownership: "client_consigned",
          ownerPartnerId: clientHerba.id,
          uom: "liter",
          unitCost: 0,
          salePrice: 0,
          minStock: "0",
          requiresLot: true
        },
        {
          userId,
          sku: "RM-CLI-MDU",
          name: "Madu Hutan Sumbawa Asli (Titipan)",
          category: "raw_material",
          ownership: "client_consigned",
          ownerPartnerId: clientBotanika.id,
          uom: "kg",
          unitCost: 0,
          salePrice: 0,
          minStock: "0",
          requiresLot: true
        },
        {
          userId,
          sku: "PKG-FAC-BTL",
          name: "Botol HDPE Putih 60ml + Tutup Segel",
          category: "packaging",
          ownership: "factory",
          ownerPartnerId: null,
          uom: "pcs",
          unitCost: 3200,
          salePrice: 0,
          minStock: "500",
          requiresLot: true
        },
        {
          userId,
          sku: "PKG-CLI-LBL",
          name: "Label Stiker Brand HerbaSehat (Titipan)",
          category: "packaging",
          ownership: "client_consigned",
          ownerPartnerId: clientHerba.id,
          uom: "pcs",
          unitCost: 0,
          salePrice: 0,
          minStock: "0",
          requiresLot: true
        }
      ]).returning({ id: products.id });
      const [lotKny, lotCps, lotHbt, lotBtl, lotLbl, lotJhm, lotMdu] = await tx.insert(stockLots).values([
        {
          userId,
          productId: rmKunyit.id,
          lotNumber: "LOT-KNY-2610-A",
          warehouseLocation: "WH/Stock/Factory",
          ownerPartnerId: null,
          qtyOnHand: "25.00",
          qtyReserved: "6.00",
          expiryDate: "2028-06-30",
          qcStatus: "passed"
        },
        {
          userId,
          productId: rmCangkang.id,
          lotNumber: "LOT-CPS-2611-B",
          warehouseLocation: "WH/Stock/Factory",
          ownerPartnerId: null,
          qtyOnHand: "60000.00",
          qtyReserved: "12000.00",
          expiryDate: "2029-01-15",
          qcStatus: "passed"
        },
        {
          userId,
          productId: rmHabbatus.id,
          lotNumber: "CLI-HBT-2611-01",
          warehouseLocation: "WH/Stock/Client-Consigned",
          ownerPartnerId: clientHerba.id,
          qtyOnHand: "18.00",
          qtyReserved: "4.00",
          expiryDate: "2027-11-20",
          qcStatus: "passed"
        },
        {
          userId,
          productId: pkgBotol.id,
          lotNumber: "LOT-BTL-2610-C",
          warehouseLocation: "WH/Stock/Factory",
          ownerPartnerId: null,
          qtyOnHand: "1500.00",
          qtyReserved: "200.00",
          expiryDate: "2030-12-31",
          qcStatus: "passed"
        },
        {
          userId,
          productId: pkgLabelClient.id,
          lotNumber: "CLI-LBL-2611-02",
          warehouseLocation: "WH/Stock/Client-Consigned",
          ownerPartnerId: clientHerba.id,
          qtyOnHand: "1200.00",
          qtyReserved: "200.00",
          expiryDate: "2029-12-31",
          qcStatus: "passed"
        },
        {
          userId,
          productId: rmJahe.id,
          lotNumber: "LOT-JHM-2609-A",
          warehouseLocation: "WH/Stock/Factory",
          ownerPartnerId: null,
          qtyOnHand: "4.00",
          // sengaja sedikit agar memicu Auto-PO saat order 500 botol!
          qtyReserved: "0.00",
          expiryDate: "2028-03-10",
          qcStatus: "passed"
        },
        {
          userId,
          productId: rmMadu.id,
          lotNumber: "CLI-MDU-2610-01",
          warehouseLocation: "WH/Stock/Client-Consigned",
          ownerPartnerId: clientBotanika.id,
          qtyOnHand: "5.00",
          // sengaja kurang untuk order besar agar memicu Client Material Receipt!
          qtyReserved: "0.00",
          expiryDate: "2028-08-15",
          qcStatus: "passed"
        }
      ]).returning({ id: stockLots.id });
      const [bomKunyit, bomJahe, bomKelor] = await tx.insert(boms).values([
        {
          userId,
          code: "BOM-KNY-60",
          productId: fgKunyit.id,
          clientId: clientHerba.id,
          batchSize: "100.00",
          dosageForm: "Kapsul",
          bpomStatus: "Terdaftar",
          maklonFeePerUnit: 12e3,
          notes: "Formula kombinasi ekstrak kunyit pabrik + minyak habbatussauda & label titipan klien."
        },
        {
          userId,
          code: "BOM-JHM-100",
          productId: fgJahe.id,
          clientId: clientBotanika.id,
          batchSize: "100.00",
          dosageForm: "Sirup",
          bpomStatus: "Terdaftar",
          maklonFeePerUnit: 11500,
          notes: "Sirup jahe merah dengan madu hutan Sumbawa titipan PT Alam Botanika."
        },
        {
          userId,
          code: "BOM-KLR-20",
          productId: fgKelor.id,
          clientId: clientHerba.id,
          batchSize: "100.00",
          dosageForm: "Teh Celup",
          bpomStatus: "Uji Stabilitas",
          maklonFeePerUnit: 9500,
          notes: "100% bahan serbuk daun kelor disediakan pabrik."
        }
      ]).returning({ id: boms.id });
      await tx.insert(bomLines).values([
        // BoM Kunyit (mix pabrik + klien)
        {
          userId,
          bomId: bomKunyit.id,
          componentId: rmKunyit.id,
          qtyPerBatch: "3.000",
          supplySource: "factory_stock"
        },
        {
          userId,
          bomId: bomKunyit.id,
          componentId: rmCangkang.id,
          qtyPerBatch: "6000.000",
          supplySource: "factory_stock"
        },
        {
          userId,
          bomId: bomKunyit.id,
          componentId: pkgBotol.id,
          qtyPerBatch: "100.000",
          supplySource: "factory_stock"
        },
        {
          userId,
          bomId: bomKunyit.id,
          componentId: rmHabbatus.id,
          qtyPerBatch: "2.000",
          supplySource: "client_provided"
        },
        {
          userId,
          bomId: bomKunyit.id,
          componentId: pkgLabelClient.id,
          qtyPerBatch: "100.000",
          supplySource: "client_provided"
        },
        // BoM Sirup Jahe (mix pabrik + madu klien)
        {
          userId,
          bomId: bomJahe.id,
          componentId: rmJahe.id,
          qtyPerBatch: "2.500",
          supplySource: "factory_stock"
        },
        {
          userId,
          bomId: bomJahe.id,
          componentId: pkgBotol.id,
          qtyPerBatch: "100.000",
          supplySource: "factory_stock"
        },
        {
          userId,
          bomId: bomJahe.id,
          componentId: rmMadu.id,
          qtyPerBatch: "4.000",
          supplySource: "client_provided"
        },
        // BoM Teh Kelor (full pabrik)
        {
          userId,
          bomId: bomKelor.id,
          componentId: rmKelor.id,
          qtyPerBatch: "4.000",
          supplySource: "factory_stock"
        }
      ]);
      const [soActive, soDraft] = await tx.insert(salesOrders).values([
        {
          userId,
          orderNumber: "SO-2026-001",
          clientId: clientHerba.id,
          productId: fgKunyit.id,
          bomId: bomKunyit.id,
          qtyOrdered: "200.00",
          unitPrice: 42e3,
          dpPercent: 50,
          dpPaid: true,
          totalAmount: 84e5,
          state: "in_production",
          orderDate: "2026-12-01",
          commitmentDate: "2026-12-12",
          notes: "Batch perdana akhir tahun, stiker label sudah diterima QC."
        },
        {
          userId,
          orderNumber: "SO-2026-002",
          clientId: clientBotanika.id,
          productId: fgJahe.id,
          bomId: bomJahe.id,
          qtyOrdered: "500.00",
          unitPrice: 36500,
          dpPercent: 50,
          dpPaid: false,
          totalAmount: 1825e4,
          state: "draft",
          orderDate: "2026-12-03",
          commitmentDate: "2026-12-18",
          notes: "Klik Konfirmasi Order untuk melihat sistem otomatis membuat MO, PO Ekstrak Jahe, dan permintaan Madu Titipan Klien."
        }
      ]).returning({ id: salesOrders.id });
      const [moActive] = await tx.insert(manufacturingOrders).values([
        {
          userId,
          moNumber: "MO-2026-001",
          salesOrderId: soActive.id,
          productId: fgKunyit.id,
          bomId: bomKunyit.id,
          clientId: clientHerba.id,
          qtyToProduce: "200.00",
          qtyProduced: "0.00",
          batchLotNumber: "BATCH-KNY-2612-01",
          stage: "weighing_mixing",
          materialStatus: "ready",
          qcNotes: "Semua bahan baku pabrik & titipan klien lolos uji organoleptik.",
          scheduledDate: "2026-12-04"
        }
      ]).returning({ id: manufacturingOrders.id });
      await tx.insert(moMaterialMoves).values([
        {
          userId,
          moId: moActive.id,
          componentId: rmKunyit.id,
          supplySource: "factory_stock",
          qtyRequired: "6.000",
          qtyAvailable: "25.000",
          qtyConsumed: "6.000",
          lotId: lotKny.id,
          status: "consumed"
        },
        {
          userId,
          moId: moActive.id,
          componentId: rmCangkang.id,
          supplySource: "factory_stock",
          qtyRequired: "12000.000",
          qtyAvailable: "60000.000",
          qtyConsumed: "12000.000",
          lotId: lotCps.id,
          status: "consumed"
        },
        {
          userId,
          moId: moActive.id,
          componentId: pkgBotol.id,
          supplySource: "factory_stock",
          qtyRequired: "200.000",
          qtyAvailable: "1500.000",
          qtyConsumed: "0.000",
          lotId: lotBtl.id,
          status: "ready"
        },
        {
          userId,
          moId: moActive.id,
          componentId: rmHabbatus.id,
          supplySource: "client_provided",
          qtyRequired: "4.000",
          qtyAvailable: "18.000",
          qtyConsumed: "4.000",
          lotId: lotHbt.id,
          status: "consumed"
        },
        {
          userId,
          moId: moActive.id,
          componentId: pkgLabelClient.id,
          supplySource: "client_provided",
          qtyRequired: "200.000",
          qtyAvailable: "1200.000",
          qtyConsumed: "0.000",
          lotId: lotLbl.id,
          status: "ready"
        }
      ]);
      await tx.insert(invoices).values([
        {
          userId,
          invoiceNumber: "INV-2026-001",
          moveType: "out_invoice",
          partnerId: clientHerba.id,
          salesOrderId: soActive.id,
          purchaseOrderId: null,
          description: "DP 50% Maklon Kapsul Ekstrak Kunyit Putih (SO-2026-001)",
          amount: 42e5,
          state: "paid",
          dueDate: "2026-12-03"
        }
      ]);
      await tx.insert(purchaseOrders).values([
        {
          userId,
          poNumber: "PO-2026-001",
          supplierId: suppEkstrak.id,
          sourceMoId: null,
          productId: rmKelor.id,
          qty: "20.00",
          unitCost: 175e3,
          totalCost: 35e5,
          state: "ordered",
          expectedDate: "2026-12-06"
        }
      ]);
      await tx.insert(clientMaterialReceipts).values([
        {
          userId,
          receiptNumber: "CMR-2026-001",
          clientId: clientHerba.id,
          sourceMoId: moActive.id,
          productId: rmHabbatus.id,
          qtyExpected: "18.00",
          qtyReceived: "18.00",
          lotNumber: "CLI-HBT-2611-01",
          expiryDate: "2027-11-20",
          state: "received"
        }
      ]);
    });
  } catch (error) {
    console.error("Error seeding starter data:", error);
    throw new Error("Gagal menyiapkan data awal ERP.", { cause: error });
  }
}

// src/db/settings.ts
var import_promises2 = __toESM(require("node:dns/promises"), 1);
var import_node_net = __toESM(require("node:net"), 1);
var import_drizzle_orm7 = require("drizzle-orm");
init_db();
init_bootstrap();
init_cache();
init_legacyColumns();
init_schema();
var ALLOWED_APPS = [
  "sales",
  "invoicing",
  "purchase",
  "inventory",
  "manufacturing",
  "quality",
  "shopfloor",
  "contacts",
  "settings"
];
var FORBIDDEN_ENV_VARS = /* @__PURE__ */ new Set([
  "DATABASE_URL",
  "PGPASSWORD",
  "PGUSER",
  "PGHOST",
  "PGPORT",
  "PGDATABASE",
  "GEMINI_API_KEY",
  "GOOGLE_APPLICATION_CREDENTIALS",
  "FIREBASE_SERVICE_ACCOUNT",
  "APP_URL"
]);
function isPrivateOrReservedIp(ip) {
  const normalized = ip.toLowerCase();
  if (normalized.startsWith("::ffff:")) {
    return isPrivateOrReservedIp(normalized.slice(7));
  }
  if (import_node_net.default.isIPv4(normalized)) {
    const parts = normalized.split(".").map(Number);
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return true;
    const [a, b] = parts;
    if (a === 0) return true;
    if (a === 10) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  if (import_node_net.default.isIPv6(normalized)) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
    if (normalized.startsWith("fe80")) return true;
    if (normalized.startsWith("ff")) return true;
    return false;
  }
  return true;
}
async function assertSafeExternalUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Format URL endpoint eksternal tidak valid.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("URL harus menggunakan protokol https:// atau http://.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("URL tidak boleh menyertakan username/password langsung.");
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === "localhost" || hostname.endsWith(".local") || hostname.endsWith(".internal") || hostname.endsWith(".localhost") || hostname === "metadata.google.internal") {
    throw new Error("Alamat host internal/lokal tidak diizinkan untuk integrasi eksternal.");
  }
  if (import_node_net.default.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error("IP privat/lokal tidak diizinkan untuk integrasi eksternal.");
    }
    return parsed;
  }
  try {
    const records = await import_promises2.default.lookup(hostname, { all: true });
    if (!records || records.length === 0) {
      throw new Error("Domain endpoint tidak dapat di-resolve.");
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new Error("Domain mengarah ke alamat jaringan internal yang dilarang.");
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("jaringan internal")) {
      throw err;
    }
    throw new Error("Gagal memverifikasi DNS domain endpoint eksternal.");
  }
  return parsed;
}
function validateEnvVarName(envVarName) {
  if (!envVarName || !envVarName.trim()) return null;
  const clean = envVarName.trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(clean)) {
    throw new Error(
      "Nama variabel server hanya boleh huruf kapital, angka, dan underscore (contoh: WA_GATEWAY_TOKEN)."
    );
  }
  if (FORBIDDEN_ENV_VARS.has(clean) || clean.startsWith("FIREBASE_") || clean.startsWith("PG")) {
    throw new Error("Variabel sistem internal tidak dapat dipilih untuk integrasi eksternal.");
  }
  return clean;
}
async function ensureDefaultAppSettings(userId) {
  const mcReady = isMultiCompanySchemaReady();
  const [existing] = mcReady ? await db.select().from(appSettings).where((0, import_drizzle_orm7.eq)(appSettings.userId, userId)) : (await db.select(LEGACY_APP_SETTINGS_COLS).from(appSettings).where((0, import_drizzle_orm7.eq)(appSettings.userId, userId))).map(normalizeLegacyAppSettings);
  if (existing) {
    return existing;
  }
  await db.insert(appSettings).values({ userId }).onConflictDoNothing();
  const [row] = mcReady ? await db.select().from(appSettings).where((0, import_drizzle_orm7.eq)(appSettings.userId, userId)) : (await db.select(LEGACY_APP_SETTINGS_COLS).from(appSettings).where((0, import_drizzle_orm7.eq)(appSettings.userId, userId))).map(normalizeLegacyAppSettings);
  return row;
}
async function ensureCompanySettingsRow(companyId, companyRole) {
  const [existing] = await db.select().from(companySettings).where((0, import_drizzle_orm7.eq)(companySettings.companyId, companyId)).limit(1);
  if (existing) return existing;
  const isTrading = companyRole === "trading";
  await db.insert(companySettings).values({
    companyId,
    accentColor: isTrading ? "#017E84" : "#2E7D32",
    visibleAppsJson: isTrading ? '["sales","invoicing","purchase","inventory","contacts","settings"]' : '["sales","invoicing","purchase","inventory","manufacturing","quality","shopfloor","contacts","settings"]'
  }).onConflictDoNothing();
  const [row] = await db.select().from(companySettings).where((0, import_drizzle_orm7.eq)(companySettings.companyId, companyId)).limit(1);
  return row;
}
async function getSettingsBundle(userId, preloaded, companyId) {
  const mcReady = isMultiCompanySchemaReady();
  const useCompanyScope = Boolean(mcReady && companyId);
  const settingsCacheKey = `${userId}:${companyId ?? 0}`;
  const canUseSettingsCache = !preloaded?.settingsRow && !preloaded?.companySettingsRow && !preloaded?.companyRow;
  const cachedSettingsMaster = canUseSettingsCache ? settingsMasterCache.get(settingsCacheKey) : void 0;
  const [baseSettings, compSettings, compRow, members, integrations] = await runDbTasks([
    () => preloaded?.settingsRow ? Promise.resolve(preloaded.settingsRow) : cachedSettingsMaster ? Promise.resolve(cachedSettingsMaster.appSettings) : ensureDefaultAppSettings(userId),
    () => useCompanyScope && companyId ? preloaded?.companySettingsRow !== void 0 ? Promise.resolve(preloaded.companySettingsRow) : cachedSettingsMaster ? Promise.resolve(
      cachedSettingsMaster.companySettings?.compSettings ?? null
    ) : ensureCompanySettingsRow(companyId, preloaded?.companyRow?.companyRole) : Promise.resolve(null),
    () => useCompanyScope && companyId ? preloaded?.companyRow !== void 0 ? Promise.resolve(preloaded.companyRow) : cachedSettingsMaster ? Promise.resolve(
      cachedSettingsMaster.companySettings?.compRow ?? null
    ) : db.select().from(companies).where((0, import_drizzle_orm7.eq)(companies.id, companyId)).limit(1).then((r) => r[0] ?? null) : Promise.resolve(null),
    () => preloaded?.members ? Promise.resolve(preloaded.members) : mcReady ? db.select().from(workspaceMembers).where(
      useCompanyScope && companyId ? (0, import_drizzle_orm7.and)((0, import_drizzle_orm7.eq)(workspaceMembers.userId, userId), (0, import_drizzle_orm7.eq)(workspaceMembers.companyId, companyId)) : (0, import_drizzle_orm7.eq)(workspaceMembers.userId, userId)
    ).orderBy((0, import_drizzle_orm7.desc)(workspaceMembers.id)) : db.select(LEGACY_WORKSPACE_MEMBER_COLS).from(workspaceMembers).where((0, import_drizzle_orm7.eq)(workspaceMembers.userId, userId)).orderBy((0, import_drizzle_orm7.desc)(workspaceMembers.id)).then((rows) => rows.map(normalizeLegacyWorkspaceMember)),
    () => preloaded?.integrations ? Promise.resolve(preloaded.integrations) : mcReady ? db.select().from(externalIntegrations).where(
      useCompanyScope && companyId ? (0, import_drizzle_orm7.and)(
        (0, import_drizzle_orm7.eq)(externalIntegrations.userId, userId),
        (0, import_drizzle_orm7.eq)(externalIntegrations.companyId, companyId)
      ) : (0, import_drizzle_orm7.eq)(externalIntegrations.userId, userId)
    ).orderBy((0, import_drizzle_orm7.desc)(externalIntegrations.id)) : db.select(LEGACY_EXTERNAL_INTEGRATION_COLS).from(externalIntegrations).where((0, import_drizzle_orm7.eq)(externalIntegrations.userId, userId)).orderBy((0, import_drizzle_orm7.desc)(externalIntegrations.id)).then((rows) => rows.map(normalizeLegacyExternalIntegration))
  ]);
  if (canUseSettingsCache && !cachedSettingsMaster && baseSettings) {
    settingsMasterCache.set(
      settingsCacheKey,
      {
        appSettings: baseSettings,
        companySettings: {
          compSettings: compSettings ?? null,
          compRow: compRow ?? null
        }
      },
      2e4
    );
  }
  const sanitizedIntegrations = integrations.filter(
    (item) => item.category !== "__internal_qc__" && item.category !== "__internal_product_meta__"
  ).map((item) => ({
    ...item,
    envConfigured: Boolean(item.envVarName && process.env[item.envVarName])
  }));
  let effectiveSettings = baseSettings;
  if (useCompanyScope && compSettings) {
    effectiveSettings = {
      ...baseSettings,
      companyId: companyId ?? baseSettings.companyId,
      companyPhone: compRow ? compRow.phone : baseSettings.companyPhone,
      companyEmail: compRow ? compRow.email : baseSettings.companyEmail,
      companyAddress: compRow ? compRow.address : baseSettings.companyAddress,
      bpomFacilityCode: compRow ? compRow.bpomFacilityCode : baseSettings.bpomFacilityCode,
      accentColor: compSettings.accentColor,
      uiDensity: compSettings.uiDensity,
      showSalesSummary: compSettings.showSalesSummary,
      visibleAppsJson: compSettings.visibleAppsJson,
      appLabelsJson: compSettings.appLabelsJson,
      defaultTaxRate: compSettings.defaultTaxRate,
      defaultDpPercent: compSettings.defaultDpPercent,
      defaultLeadDays: compSettings.defaultLeadDays,
      autoTriggerMto: compSettings.autoTriggerMto,
      invoiceFooterNote: compSettings.invoiceFooterNote
    };
  }
  let normalizedSettings = effectiveSettings;
  if (effectiveSettings && effectiveSettings.visibleAppsJson === '["sales","invoicing","purchase","inventory","manufacturing","shopfloor","contacts","settings"]') {
    normalizedSettings = {
      ...effectiveSettings,
      visibleAppsJson: JSON.stringify([
        "sales",
        "invoicing",
        "purchase",
        "inventory",
        "manufacturing",
        "quality",
        "shopfloor",
        "contacts",
        "settings"
      ])
    };
  }
  return {
    appSettings: normalizedSettings,
    workspaceMembers: members,
    externalIntegrations: sanitizedIntegrations
  };
}
async function updateUserAndSettings(userId, input, companyId) {
  await ensureDefaultAppSettings(userId);
  const mcReady = isMultiCompanySchemaReady();
  const useCompanyScope = Boolean(mcReady && companyId);
  if (useCompanyScope && companyId) {
    await ensureCompanySettingsRow(companyId);
  }
  const result = await db.transaction(async (tx) => {
    if (input.displayName !== void 0 || input.companyName !== void 0) {
      const userPatch = {};
      if (input.displayName !== void 0) {
        const cleanName = input.displayName.trim().slice(0, 80);
        if (cleanName) userPatch.displayName = cleanName;
      }
      if (input.companyName !== void 0 && !useCompanyScope) {
        const cleanCompany = input.companyName.trim().slice(0, 120);
        if (cleanCompany) userPatch.companyName = cleanCompany;
      }
      if (Object.keys(userPatch).length > 0) {
        await tx.update(users).set(userPatch).where((0, import_drizzle_orm7.eq)(users.id, userId));
      }
    }
    const settingsPatch = {
      updatedAt: /* @__PURE__ */ new Date()
    };
    const compSettingsPatch = {
      updatedAt: /* @__PURE__ */ new Date()
    };
    const companyProfilePatch = {
      updatedAt: /* @__PURE__ */ new Date()
    };
    if (input.companyName !== void 0 && useCompanyScope && companyId) {
      const cleanLegal = input.companyName.trim().slice(0, 140);
      if (cleanLegal) companyProfilePatch.legalName = cleanLegal;
    }
    if (input.companyPhone !== void 0) {
      const val = input.companyPhone.trim().slice(0, 40) || null;
      settingsPatch.companyPhone = val;
      companyProfilePatch.phone = val;
    }
    if (input.companyEmail !== void 0) {
      const val = input.companyEmail.trim().slice(0, 100) || null;
      settingsPatch.companyEmail = val;
      companyProfilePatch.email = val;
    }
    if (input.companyAddress !== void 0) {
      const val = input.companyAddress.trim().slice(0, 250) || null;
      settingsPatch.companyAddress = val;
      companyProfilePatch.address = val;
    }
    if (input.bpomFacilityCode !== void 0) {
      const val = input.bpomFacilityCode.trim().slice(0, 60) || null;
      settingsPatch.bpomFacilityCode = val;
      companyProfilePatch.bpomFacilityCode = val;
    }
    if (input.accentColor !== void 0) {
      if (!/^#[0-9A-Fa-f]{6}$/.test(input.accentColor)) {
        throw new Error("Format warna tema tidak valid.");
      }
      settingsPatch.accentColor = input.accentColor;
      compSettingsPatch.accentColor = input.accentColor;
    }
    if (input.uiDensity !== void 0) {
      if (input.uiDensity !== "compact" && input.uiDensity !== "comfortable") {
        throw new Error("Pilihan kepadatan tampilan tidak valid.");
      }
      settingsPatch.uiDensity = input.uiDensity;
      compSettingsPatch.uiDensity = input.uiDensity;
    }
    if (input.showSalesSummary !== void 0) {
      settingsPatch.showSalesSummary = Boolean(input.showSalesSummary);
      compSettingsPatch.showSalesSummary = Boolean(input.showSalesSummary);
    }
    if (Array.isArray(input.visibleApps)) {
      const filtered = input.visibleApps.filter(
        (a) => ALLOWED_APPS.includes(a)
      );
      if (!filtered.includes("settings")) filtered.push("settings");
      const json = JSON.stringify(Array.from(new Set(filtered)));
      settingsPatch.visibleAppsJson = json;
      compSettingsPatch.visibleAppsJson = json;
    }
    if (input.appLabels && typeof input.appLabels === "object") {
      const cleanLabels = {};
      for (const key of ALLOWED_APPS) {
        const val = input.appLabels[key];
        if (typeof val === "string" && val.trim()) {
          cleanLabels[key] = val.trim().slice(0, 32);
        }
      }
      const json = JSON.stringify(cleanLabels);
      settingsPatch.appLabelsJson = json;
      compSettingsPatch.appLabelsJson = json;
    }
    if (input.defaultTaxRate !== void 0) {
      const val = Math.min(30, Math.max(0, Math.round(input.defaultTaxRate)));
      settingsPatch.defaultTaxRate = val;
      compSettingsPatch.defaultTaxRate = val;
    }
    if (input.defaultDpPercent !== void 0) {
      const val = Math.min(100, Math.max(0, Math.round(input.defaultDpPercent)));
      settingsPatch.defaultDpPercent = val;
      compSettingsPatch.defaultDpPercent = val;
    }
    if (input.defaultLeadDays !== void 0) {
      const val = Math.min(180, Math.max(1, Math.round(input.defaultLeadDays)));
      settingsPatch.defaultLeadDays = val;
      compSettingsPatch.defaultLeadDays = val;
    }
    if (input.autoTriggerMto !== void 0) {
      settingsPatch.autoTriggerMto = Boolean(input.autoTriggerMto);
      compSettingsPatch.autoTriggerMto = Boolean(input.autoTriggerMto);
    }
    if (input.invoiceFooterNote !== void 0) {
      const val = input.invoiceFooterNote.trim().slice(0, 300) || null;
      settingsPatch.invoiceFooterNote = val;
      compSettingsPatch.invoiceFooterNote = val;
    }
    if (useCompanyScope && companyId) {
      if (Object.keys(companyProfilePatch).length > 1) {
        await tx.update(companies).set(companyProfilePatch).where((0, import_drizzle_orm7.eq)(companies.id, companyId));
      }
      const [updatedCompSettings] = await tx.update(companySettings).set(compSettingsPatch).where((0, import_drizzle_orm7.eq)(companySettings.companyId, companyId)).returning();
      const [comp] = await tx.select().from(companies).where((0, import_drizzle_orm7.eq)(companies.id, companyId)).limit(1);
      if (comp?.code === "SHI") {
        await tx.update(appSettings).set(settingsPatch).where((0, import_drizzle_orm7.eq)(appSettings.userId, userId));
      }
      return updatedCompSettings;
    }
    const [updated] = mcReady ? await tx.update(appSettings).set(settingsPatch).where((0, import_drizzle_orm7.eq)(appSettings.userId, userId)).returning() : (await tx.update(appSettings).set(settingsPatch).where((0, import_drizzle_orm7.eq)(appSettings.userId, userId)).returning(LEGACY_APP_SETTINGS_COLS)).map(normalizeLegacyAppSettings);
    return updated;
  });
  invalidateSettingsMasterCache(userId);
  invalidateWorkspaceCompaniesCache();
  invalidateUserCompaniesCache();
  return result;
}
async function createWorkspaceMember(userId, input, companyId) {
  const validRoles = ["admin", "sales", "manufacturing", "qc", "warehouse", "accounting"];
  if (!validRoles.includes(input.role)) {
    throw new Error("Role pengguna tidak valid.");
  }
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Format email pengguna tidak valid.");
  }
  const modules = Array.isArray(input.allowedModules) ? input.allowedModules.filter((m) => ALLOWED_APPS.includes(m)) : ["sales", "manufacturing", "shopfloor", "inventory", "purchase", "invoicing", "contacts"];
  const mcReady = isMultiCompanySchemaReady();
  const memberValues = {
    userId,
    ...mcReady && companyId ? { companyId } : {},
    fullName: input.fullName.trim().slice(0, 80),
    email,
    role: input.role,
    department: (input.department || "Umum").trim().slice(0, 60),
    isActive: true,
    allowedModulesJson: JSON.stringify(modules)
  };
  const [member] = mcReady ? await db.insert(workspaceMembers).values(memberValues).returning() : (await db.insert(workspaceMembers).values(memberValues).returning(LEGACY_WORKSPACE_MEMBER_COLS)).map(normalizeLegacyWorkspaceMember);
  return member;
}
async function toggleWorkspaceMember(userId, memberId, companyId) {
  const mcReady = isMultiCompanySchemaReady();
  const whereClause = mcReady && companyId ? (0, import_drizzle_orm7.and)(
    (0, import_drizzle_orm7.eq)(workspaceMembers.id, memberId),
    (0, import_drizzle_orm7.eq)(workspaceMembers.userId, userId),
    (0, import_drizzle_orm7.eq)(workspaceMembers.companyId, companyId)
  ) : (0, import_drizzle_orm7.and)((0, import_drizzle_orm7.eq)(workspaceMembers.id, memberId), (0, import_drizzle_orm7.eq)(workspaceMembers.userId, userId));
  const [existing] = mcReady ? await db.select().from(workspaceMembers).where(whereClause) : (await db.select(LEGACY_WORKSPACE_MEMBER_COLS).from(workspaceMembers).where(whereClause)).map(normalizeLegacyWorkspaceMember);
  if (!existing) throw new Error("Akun pengguna tidak ditemukan.");
  const [updated] = mcReady ? await db.update(workspaceMembers).set({ isActive: !existing.isActive }).where(whereClause).returning() : (await db.update(workspaceMembers).set({ isActive: !existing.isActive }).where(whereClause).returning(LEGACY_WORKSPACE_MEMBER_COLS)).map(normalizeLegacyWorkspaceMember);
  return updated;
}
async function deleteWorkspaceMember(userId, memberId, companyId) {
  const mcReady = isMultiCompanySchemaReady();
  const whereClause = mcReady && companyId ? (0, import_drizzle_orm7.and)(
    (0, import_drizzle_orm7.eq)(workspaceMembers.id, memberId),
    (0, import_drizzle_orm7.eq)(workspaceMembers.userId, userId),
    (0, import_drizzle_orm7.eq)(workspaceMembers.companyId, companyId)
  ) : (0, import_drizzle_orm7.and)((0, import_drizzle_orm7.eq)(workspaceMembers.id, memberId), (0, import_drizzle_orm7.eq)(workspaceMembers.userId, userId));
  const [deleted] = mcReady ? await db.delete(workspaceMembers).where(whereClause).returning() : (await db.delete(workspaceMembers).where(whereClause).returning(LEGACY_WORKSPACE_MEMBER_COLS)).map(normalizeLegacyWorkspaceMember);
  if (!deleted) throw new Error("Akun pengguna tidak ditemukan.");
  return deleted;
}
async function createExternalIntegration(userId, input, companyId) {
  const safeUrl = await assertSafeExternalUrl(input.baseUrl);
  const validCategories = ["webhook", "whatsapp", "bpom", "payment", "shipping", "custom_api"];
  const validMethods = ["GET", "POST", "PUT"];
  const validAuth = ["none", "bearer_env", "header_env"];
  const validTriggers = ["manual", "so.confirmed", "mo.done", "cmr.received", "invoice.posted"];
  if (!validCategories.includes(input.category)) throw new Error("Kategori integrasi tidak valid.");
  if (!validMethods.includes(input.httpMethod)) throw new Error("Metode HTTP tidak valid.");
  if (!validAuth.includes(input.authType)) throw new Error("Tipe autentikasi tidak valid.");
  if (!validTriggers.includes(input.triggerEvent)) throw new Error("Event pemicu tidak valid.");
  const envVarName = input.authType === "none" ? null : validateEnvVarName(input.envVarName);
  if (input.authType !== "none" && !envVarName) {
    throw new Error("Masukkan nama variabel secret server (contoh: WA_GATEWAY_TOKEN).");
  }
  let customHeaderName = input.customHeaderName?.trim().slice(0, 64) || null;
  if (customHeaderName && ["host", "cookie", "content-length"].includes(customHeaderName.toLowerCase())) {
    throw new Error("Nama header tersebut tidak diizinkan.");
  }
  if (input.authType === "header_env" && !customHeaderName) {
    customHeaderName = "X-Api-Key";
  }
  const mcReady = isMultiCompanySchemaReady();
  const integrationValues = {
    userId,
    ...mcReady && companyId ? { companyId } : {},
    name: input.name.trim().slice(0, 80),
    category: input.category,
    baseUrl: safeUrl.toString(),
    httpMethod: input.httpMethod,
    authType: input.authType,
    envVarName,
    customHeaderName,
    customHeaderValue: input.authType === "header_env" ? null : input.customHeaderValue?.trim().slice(0, 120) || null,
    triggerEvent: input.triggerEvent,
    isActive: true,
    lastTestStatus: "Belum diuji"
  };
  const [created] = mcReady ? await db.insert(externalIntegrations).values(integrationValues).returning() : (await db.insert(externalIntegrations).values(integrationValues).returning(LEGACY_EXTERNAL_INTEGRATION_COLS)).map(normalizeLegacyExternalIntegration);
  return created;
}
async function toggleExternalIntegration(userId, id, companyId) {
  const mcReady = isMultiCompanySchemaReady();
  const whereClause = mcReady && companyId ? (0, import_drizzle_orm7.and)(
    (0, import_drizzle_orm7.eq)(externalIntegrations.id, id),
    (0, import_drizzle_orm7.eq)(externalIntegrations.userId, userId),
    (0, import_drizzle_orm7.eq)(externalIntegrations.companyId, companyId)
  ) : (0, import_drizzle_orm7.and)((0, import_drizzle_orm7.eq)(externalIntegrations.id, id), (0, import_drizzle_orm7.eq)(externalIntegrations.userId, userId));
  const [existing] = mcReady ? await db.select().from(externalIntegrations).where(whereClause) : (await db.select(LEGACY_EXTERNAL_INTEGRATION_COLS).from(externalIntegrations).where(whereClause)).map(normalizeLegacyExternalIntegration);
  if (!existing || existing.category === "__internal_qc__" || existing.category === "__internal_product_meta__") {
    throw new Error("Integrasi API tidak ditemukan.");
  }
  const [updated] = mcReady ? await db.update(externalIntegrations).set({ isActive: !existing.isActive }).where(whereClause).returning() : (await db.update(externalIntegrations).set({ isActive: !existing.isActive }).where(whereClause).returning(LEGACY_EXTERNAL_INTEGRATION_COLS)).map(normalizeLegacyExternalIntegration);
  return updated;
}
async function deleteExternalIntegration(userId, id, companyId) {
  const mcReady = isMultiCompanySchemaReady();
  const whereClause = mcReady && companyId ? (0, import_drizzle_orm7.and)(
    (0, import_drizzle_orm7.eq)(externalIntegrations.id, id),
    (0, import_drizzle_orm7.eq)(externalIntegrations.userId, userId),
    (0, import_drizzle_orm7.eq)(externalIntegrations.companyId, companyId)
  ) : (0, import_drizzle_orm7.and)((0, import_drizzle_orm7.eq)(externalIntegrations.id, id), (0, import_drizzle_orm7.eq)(externalIntegrations.userId, userId));
  const [existing] = mcReady ? await db.select().from(externalIntegrations).where(whereClause) : (await db.select(LEGACY_EXTERNAL_INTEGRATION_COLS).from(externalIntegrations).where(whereClause)).map(normalizeLegacyExternalIntegration);
  if (!existing || existing.category === "__internal_qc__" || existing.category === "__internal_product_meta__") {
    throw new Error("Integrasi API tidak ditemukan.");
  }
  const [deleted] = mcReady ? await db.delete(externalIntegrations).where(whereClause).returning() : (await db.delete(externalIntegrations).where(whereClause).returning(LEGACY_EXTERNAL_INTEGRATION_COLS)).map(normalizeLegacyExternalIntegration);
  if (!deleted) throw new Error("Integrasi API tidak ditemukan.");
  return deleted;
}
async function testExternalIntegration(userId, id, companyId) {
  const mcReady = isMultiCompanySchemaReady();
  const whereClause = mcReady && companyId ? (0, import_drizzle_orm7.and)(
    (0, import_drizzle_orm7.eq)(externalIntegrations.id, id),
    (0, import_drizzle_orm7.eq)(externalIntegrations.userId, userId),
    (0, import_drizzle_orm7.eq)(externalIntegrations.companyId, companyId)
  ) : (0, import_drizzle_orm7.and)((0, import_drizzle_orm7.eq)(externalIntegrations.id, id), (0, import_drizzle_orm7.eq)(externalIntegrations.userId, userId));
  const [integration] = mcReady ? await db.select().from(externalIntegrations).where(whereClause) : (await db.select(LEGACY_EXTERNAL_INTEGRATION_COLS).from(externalIntegrations).where(whereClause)).map(normalizeLegacyExternalIntegration);
  if (!integration || integration.category === "__internal_qc__" || integration.category === "__internal_product_meta__") {
    throw new Error("Integrasi API tidak ditemukan.");
  }
  const safeUrl = await assertSafeExternalUrl(integration.baseUrl);
  const headers = {
    "User-Agent": "HerbaMaklon-ERP-Webhook/1.0",
    Accept: "application/json, text/plain, */*"
  };
  if (integration.customHeaderName && integration.customHeaderValue) {
    headers[integration.customHeaderName] = integration.customHeaderValue;
  }
  if (integration.authType !== "none" && integration.envVarName) {
    const safeVar = validateEnvVarName(integration.envVarName);
    const tokenVal = safeVar ? process.env[safeVar] : void 0;
    if (!tokenVal) {
      const statusMsg = `Secret server "${integration.envVarName}" belum diatur`;
      await db.update(externalIntegrations).set({ lastTestStatus: statusMsg, lastTestedAt: /* @__PURE__ */ new Date() }).where((0, import_drizzle_orm7.eq)(externalIntegrations.id, id));
      return {
        ok: false,
        statusCode: 0,
        statusText: statusMsg
      };
    }
    if (integration.authType === "bearer_env") {
      headers.Authorization = `Bearer ${tokenVal}`;
    } else if (integration.authType === "header_env" && integration.customHeaderName) {
      headers[integration.customHeaderName] = tokenVal;
    }
  }
  let statusCode = 0;
  let statusText = "";
  let ok = false;
  try {
    const init = {
      method: integration.httpMethod,
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(5e3)
    };
    if (integration.httpMethod !== "GET") {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify({
        event: "herbamaklon.ping",
        integrationName: integration.name,
        triggerEvent: integration.triggerEvent,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    const res = await fetch(safeUrl.toString(), init);
    statusCode = res.status;
    ok = res.status >= 200 && res.status < 400;
    statusText = `HTTP ${res.status} ${res.statusText || (ok ? "OK" : "Error")}`.trim();
  } catch (err) {
    statusText = err instanceof Error ? `Gagal terhubung: ${err.message.slice(0, 60)}` : "Koneksi gagal";
  }
  await db.update(externalIntegrations).set({
    lastTestStatus: statusText,
    lastTestedAt: /* @__PURE__ */ new Date()
  }).where(whereClause);
  return { ok, statusCode, statusText };
}

// src/db/erp.ts
init_coa();
init_users();

// src/db/quality.ts
var import_drizzle_orm8 = require("drizzle-orm");
init_db();
init_bootstrap();
init_companies();
init_legacyColumns();
init_schema();
var QC_STORE_CATEGORY = "__internal_qc__";
var QC_STORE_NAME = "__shi_qc_store__";
function todayIso() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
}
function defaultQualityConfig() {
  return {
    teams: [
      { id: "team-qa-cpobab", name: "Tim QA / QC CPOBAB", email: "qc@sentraherbal.co.id", active: true },
      { id: "team-lab-mikro", name: "Lab Mikrobiologi & Kimia", email: "lab@sentraherbal.co.id", active: true },
      { id: "team-ipc", name: "In-Process Control (IPC)", email: "ipc@sentraherbal.co.id", active: true }
    ],
    tags: [
      { id: "tag-kadar-air", name: "Kadar Air Tinggi", color: "#D97706" },
      { id: "tag-coa", name: "Verifikasi CoA", color: "#017E84" },
      { id: "tag-kemasan", name: "Cacat Kemasan", color: "#DC2626" },
      { id: "tag-cpobab", name: "Audit CPOBAB", color: "#2E7D32" }
    ],
    reasons: [
      { id: "rsn-coa", name: "Bahan Tidak Sesuai CoA Supplier", category: "Bahan Baku" },
      { id: "rsn-moisture", name: "Kadar Air Melebihi Batas Standar (> 10%)", category: "Proses & Lab" },
      { id: "rsn-weight", name: "Bobot Netto di Luar Toleransi", category: "Filling & Kemas" },
      { id: "rsn-seal", name: "Segel / Shrink / Label Rusak", category: "Pengemasan" },
      { id: "rsn-organo", name: "Perubahan Warna / Aroma Organoleptik", category: "Organoleptik" }
    ]
  };
}
function buildInitialQualityBundle(ctx) {
  const fgProduct = ctx?.products.find((p) => p.category === "finished_good") || ctx?.products[0];
  const rmProduct = ctx?.products.find((p) => p.category === "raw_material") || ctx?.products[0];
  const pkgProduct = ctx?.products.find((p) => p.category === "packaging") || fgProduct;
  const firstMo = ctx?.manufacturingOrders[0];
  const firstPo = ctx?.purchaseOrders[0];
  const firstSo = ctx?.salesOrders.find((s) => s.state !== "draft" && s.state !== "cancelled");
  const firstRmLot = ctx?.stockLots.find((l) => rmProduct && l.productId === rmProduct.id) || ctx?.stockLots[0];
  const firstFgLot = ctx?.stockLots.find((l) => fgProduct && l.productId === fgProduct.id) || ctx?.stockLots[0];
  const controlPoints = [
    {
      id: 1,
      code: "QCP0001",
      title: "Pemeriksaan Organoleptik & CoA Bahan Baku Masuk",
      operationType: "receipts",
      productId: rmProduct?.id ?? null,
      testType: "pass_fail",
      teamName: "Tim QA / QC CPOBAB",
      measureNorm: null,
      toleranceMin: null,
      toleranceMax: null,
      uom: "Unit",
      frequencyType: "all",
      frequencyPct: 100,
      instructions: "Periksa kesesuaian Certificate of Analysis (CoA), kondisi segel karung/drum, warna, bau khas simplisia, dan bebas cemaran fisik.",
      isActive: true
    },
    {
      id: 2,
      code: "QCP0002",
      title: "Uji Kadar Air & Homogenitas Pencampuran (IPC)",
      operationType: "manufacturing",
      productId: fgProduct?.id ?? null,
      testType: "measure",
      teamName: "Lab Mikrobiologi & Kimia",
      measureNorm: 7.5,
      toleranceMin: 3,
      toleranceMax: 10,
      uom: "%",
      frequencyType: "all",
      frequencyPct: 100,
      instructions: "Ambil sampel komposit dari atas, tengah, dan bawah tangki pencampuran. Pastikan kadar air berada pada rentang 3.0% - 10.0% sesuai standar CPOBAB.",
      isActive: true
    },
    {
      id: 3,
      code: "QCP0003",
      title: "Verifikasi Bobot Netto, Kode Batch & Segel Kemasan",
      operationType: "manufacturing",
      productId: pkgProduct?.id ?? null,
      testType: "instructions",
      teamName: "In-Process Control (IPC)",
      measureNorm: null,
      toleranceMin: null,
      toleranceMax: null,
      uom: "gram",
      frequencyType: "all",
      frequencyPct: 100,
      instructions: "Pastikan cetakan nomor batch & expired date jelas terbaca, bobot netto sesuai etiket BPOM, dan tidak ada kebocoran segel.",
      isActive: true
    },
    {
      id: 4,
      code: "QCP0004",
      title: "Inspeksi Akhir Release Barang Jadi sebelum Pengiriman (DO)",
      operationType: "deliveries",
      productId: fgProduct?.id ?? null,
      testType: "pass_fail",
      teamName: "Tim QA / QC CPOBAB",
      measureNorm: null,
      toleranceMin: null,
      toleranceMax: null,
      uom: fgProduct?.uom || "Unit",
      frequencyType: "all",
      frequencyPct: 100,
      instructions: "Verifikasi status lot telah Lolos QC (Released), kelengkapan karton master, label pengiriman, dan dokumen CoA batch.",
      isActive: true
    }
  ];
  const today = todayIso();
  const checks = [];
  let seq = 1;
  if (firstMo) {
    const moDone = firstMo.stage === "qc_passed" || firstMo.stage === "done";
    checks.push({
      id: seq,
      reference: `QC${String(seq).padStart(4, "0")}`,
      title: "Uji Kadar Air & Homogenitas Pencampuran (IPC)",
      controlPointId: 2,
      productId: firstMo.productId,
      lotId: firstFgLot?.id ?? null,
      moId: firstMo.id,
      poId: null,
      soId: null,
      cmrId: null,
      sourceDoc: firstMo.moNumber,
      operationType: "manufacturing",
      testType: "measure",
      teamName: "Lab Mikrobiologi & Kimia",
      responsible: "Tim QA / QC CPOBAB",
      state: moDone ? "passed" : "todo",
      measureValue: moDone ? 7.2 : null,
      toleranceMin: 3,
      toleranceMax: 10,
      uom: "%",
      notes: firstMo.qcNotes || "Pemeriksaan IPC batch produksi sesuai protokol CPOBAB.",
      checkedAt: moDone ? today : null,
      createdAt: today
    });
    seq += 1;
  }
  if (firstPo && (firstPo.productId || rmProduct?.id || fgProduct?.id)) {
    const poDone = firstPo.state === "received";
    checks.push({
      id: seq,
      reference: `QC${String(seq).padStart(4, "0")}`,
      title: "Pemeriksaan Organoleptik & CoA Bahan Baku Masuk",
      controlPointId: 1,
      productId: firstPo.productId ?? rmProduct?.id ?? fgProduct.id,
      lotId: firstRmLot?.id ?? null,
      moId: null,
      poId: firstPo.id,
      soId: null,
      cmrId: null,
      sourceDoc: `WH/IN/${firstPo.poNumber}`,
      operationType: "receipts",
      testType: "pass_fail",
      teamName: "Tim QA / QC CPOBAB",
      responsible: "Tim QA / QC CPOBAB",
      state: poDone ? "passed" : "todo",
      measureValue: null,
      toleranceMin: null,
      toleranceMax: null,
      uom: "Unit",
      notes: poDone ? "CoA vendor lengkap dan kondisi fisik kemasan baik." : "Menunggu inspeksi penerimaan bahan.",
      checkedAt: poDone ? today : null,
      createdAt: today
    });
    seq += 1;
  }
  if (firstSo && (firstSo.productId || fgProduct?.id)) {
    const soDone = ["delivered", "delivered_unlocked", "invoiced", "invoiced_unlocked"].includes(
      firstSo.state
    );
    checks.push({
      id: seq,
      reference: `QC${String(seq).padStart(4, "0")}`,
      title: "Inspeksi Akhir Release Barang Jadi sebelum Pengiriman (DO)",
      controlPointId: 4,
      productId: firstSo.productId ?? fgProduct.id,
      lotId: firstFgLot?.id ?? null,
      moId: null,
      poId: null,
      soId: firstSo.id,
      cmrId: null,
      sourceDoc: `WH/OUT/${firstSo.orderNumber}`,
      operationType: "deliveries",
      testType: "pass_fail",
      teamName: "Tim QA / QC CPOBAB",
      responsible: "Tim QA / QC CPOBAB",
      state: soDone ? "passed" : "todo",
      measureValue: null,
      toleranceMin: null,
      toleranceMax: null,
      uom: "Unit",
      notes: soDone ? "Lot barang jadi telah dirilis QA dan siap dikirim ke klien." : "Menunggu verifikasi akhir sebelum validasi DO Gudang.",
      checkedAt: soDone ? today : null,
      createdAt: today
    });
    seq += 1;
  }
  if (checks.length === 0 && fgProduct) {
    checks.push({
      id: 1,
      reference: "QC0001",
      title: "Uji Kadar Air & Homogenitas Pencampuran (IPC)",
      controlPointId: 2,
      productId: fgProduct.id,
      lotId: firstFgLot?.id ?? null,
      moId: null,
      poId: null,
      soId: null,
      cmrId: null,
      sourceDoc: "IPC-SHIFT-1",
      operationType: "manufacturing",
      testType: "measure",
      teamName: "Lab Mikrobiologi & Kimia",
      responsible: "Tim QA / QC CPOBAB",
      state: "todo",
      measureValue: null,
      toleranceMin: 3,
      toleranceMax: 10,
      uom: "%",
      notes: "Menunggu hasil pengukuran kadar air sampel batch.",
      checkedAt: null,
      createdAt: today
    });
  }
  const alerts = fgProduct ? [
    {
      id: 1,
      reference: "QA0001",
      title: "Verifikasi Ulang Kelembaban Ruang Penyimpanan Bahan Higroskopis",
      checkId: null,
      productId: rmProduct?.id ?? fgProduct.id,
      lotId: firstRmLot?.id ?? null,
      sourceDoc: firstMo?.moNumber || "WH/Stock/Factory",
      teamName: "Tim QA / QC CPOBAB",
      responsible: "Tim QA / QC CPOBAB",
      reason: "Kadar Air Melebihi Batas Standar (> 10%)",
      priority: 2,
      stage: "confirmed",
      tags: ["Kadar Air Tinggi", "Audit CPOBAB"],
      rootCause: "Fluktuasi RH gudang bahan baku saat shift malam.",
      correctiveAction: "Aktifkan dehumidifier tambahan dan kalibrasi thermohygrometer harian.",
      createdAt: today
    }
  ] : [];
  return {
    controlPoints,
    checks,
    alerts,
    config: defaultQualityConfig()
  };
}
function normalizeBundle(raw, ctx) {
  const defaults = buildInitialQualityBundle(ctx);
  return {
    controlPoints: Array.isArray(raw.controlPoints) ? raw.controlPoints : defaults.controlPoints,
    checks: Array.isArray(raw.checks) ? raw.checks : defaults.checks,
    alerts: Array.isArray(raw.alerts) ? raw.alerts : defaults.alerts,
    config: raw.config && Array.isArray(raw.config.teams) ? {
      teams: raw.config.teams,
      tags: Array.isArray(raw.config.tags) ? raw.config.tags : defaults.config.tags,
      reasons: Array.isArray(raw.config.reasons) ? raw.config.reasons : defaults.config.reasons
    } : defaults.config
  };
}
async function readOrSeedQualityStore(userId, ctx, preloadedIntegrations, companyId) {
  const mcReady = isMultiCompanySchemaReady();
  const useCompanyScope = Boolean(mcReady && companyId);
  const existingRows = preloadedIntegrations ? preloadedIntegrations.filter(
    (r) => r.category === QC_STORE_CATEGORY && (!useCompanyScope || r.companyId === companyId)
  ) : mcReady ? await db.select().from(externalIntegrations).where(
    useCompanyScope && companyId ? (0, import_drizzle_orm8.and)(
      (0, import_drizzle_orm8.eq)(externalIntegrations.userId, userId),
      (0, import_drizzle_orm8.eq)(externalIntegrations.companyId, companyId),
      (0, import_drizzle_orm8.eq)(externalIntegrations.category, QC_STORE_CATEGORY)
    ) : (0, import_drizzle_orm8.and)(
      (0, import_drizzle_orm8.eq)(externalIntegrations.userId, userId),
      (0, import_drizzle_orm8.eq)(externalIntegrations.category, QC_STORE_CATEGORY)
    )
  ).limit(1) : (await db.select(LEGACY_EXTERNAL_INTEGRATION_COLS).from(externalIntegrations).where(
    (0, import_drizzle_orm8.and)(
      (0, import_drizzle_orm8.eq)(externalIntegrations.userId, userId),
      (0, import_drizzle_orm8.eq)(externalIntegrations.category, QC_STORE_CATEGORY)
    )
  ).limit(1)).map(normalizeLegacyExternalIntegration);
  if (existingRows[0]) {
    let parsed = {};
    try {
      parsed = JSON.parse(existingRows[0].customHeaderValue || "{}");
    } catch {
      parsed = {};
    }
    return { rowId: existingRows[0].id, bundle: normalizeBundle(parsed, ctx) };
  }
  const initial = buildInitialQualityBundle(ctx);
  const insertValues = {
    userId,
    ...useCompanyScope && companyId ? { companyId } : {},
    name: QC_STORE_NAME,
    category: QC_STORE_CATEGORY,
    baseUrl: "internal://qc",
    httpMethod: "POST",
    authType: "none",
    envVarName: null,
    customHeaderName: "X-Internal-Store",
    customHeaderValue: JSON.stringify(initial),
    triggerEvent: "manual",
    isActive: true,
    lastTestStatus: "Active"
  };
  const [inserted] = mcReady ? await db.insert(externalIntegrations).values(insertValues).returning() : await db.insert(externalIntegrations).values(insertValues).returning({ id: externalIntegrations.id });
  return { rowId: inserted.id, bundle: initial };
}
async function saveQualityStore(rowId, bundle) {
  await db.update(externalIntegrations).set({
    customHeaderValue: JSON.stringify(bundle),
    lastTestedAt: /* @__PURE__ */ new Date()
  }).where((0, import_drizzle_orm8.eq)(externalIntegrations.id, rowId));
}
async function getQualityBundle(userId, ctx, preloadedIntegrations, companyId) {
  const { bundle } = await readOrSeedQualityStore(userId, ctx, preloadedIntegrations, companyId);
  return bundle;
}
async function createQualityControlPoint(userId, input, companyId) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, void 0, void 0, companyId);
  const nextId = bundle.controlPoints.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  const code = `QCP${String(nextId).padStart(4, "0")}`;
  const validOps = ["receipts", "manufacturing", "deliveries"];
  const validTests = ["pass_fail", "measure", "instructions"];
  const created = {
    id: nextId,
    code,
    title: input.title.trim().slice(0, 140),
    operationType: validOps.includes(input.operationType) ? input.operationType : "manufacturing",
    productId: input.productId ? Number(input.productId) : null,
    testType: validTests.includes(input.testType) ? input.testType : "pass_fail",
    teamName: input.teamName?.trim() || bundle.config.teams[0]?.name || "Tim QA / QC CPOBAB",
    measureNorm: input.measureNorm !== void 0 && input.measureNorm !== null && input.measureNorm !== 0 ? Number(input.measureNorm) : null,
    toleranceMin: input.toleranceMin !== void 0 && input.toleranceMin !== null ? Number(input.toleranceMin) : null,
    toleranceMax: input.toleranceMax !== void 0 && input.toleranceMax !== null ? Number(input.toleranceMax) : null,
    uom: input.uom?.trim() || "Unit",
    frequencyType: input.frequencyType || "all",
    frequencyPct: Math.min(100, Math.max(1, Number(input.frequencyPct) || 100)),
    instructions: input.instructions?.trim() || "",
    isActive: true
  };
  bundle.controlPoints = [created, ...bundle.controlPoints];
  await saveQualityStore(rowId, bundle);
  return created;
}
async function updateQualityControlPoint(userId, qcpId, patch, companyId) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, void 0, void 0, companyId);
  const idx = bundle.controlPoints.findIndex((q) => q.id === qcpId);
  if (idx === -1) throw new Error("Titik Kontrol Kualitas (QCP) tidak ditemukan.");
  const current = bundle.controlPoints[idx];
  const updated = {
    ...current,
    ...patch.title !== void 0 ? { title: String(patch.title).trim().slice(0, 140) } : {},
    ...patch.operationType !== void 0 ? { operationType: String(patch.operationType) } : {},
    ...patch.productId !== void 0 ? { productId: patch.productId ? Number(patch.productId) : null } : {},
    ...patch.testType !== void 0 ? { testType: String(patch.testType) } : {},
    ...patch.teamName !== void 0 ? { teamName: String(patch.teamName) } : {},
    ...patch.toleranceMin !== void 0 ? { toleranceMin: patch.toleranceMin } : {},
    ...patch.toleranceMax !== void 0 ? { toleranceMax: patch.toleranceMax } : {},
    ...patch.uom !== void 0 ? { uom: String(patch.uom) } : {},
    ...patch.instructions !== void 0 ? { instructions: String(patch.instructions) } : {},
    ...patch.isActive !== void 0 ? { isActive: Boolean(patch.isActive) } : {}
  };
  bundle.controlPoints[idx] = updated;
  await saveQualityStore(rowId, bundle);
  return updated;
}
async function deleteQualityControlPoint(userId, qcpId, companyId) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, void 0, void 0, companyId);
  const before = bundle.controlPoints.length;
  bundle.controlPoints = bundle.controlPoints.filter((q) => q.id !== qcpId);
  if (bundle.controlPoints.length === before) {
    throw new Error("Titik Kontrol Kualitas (QCP) tidak ditemukan.");
  }
  await saveQualityStore(rowId, bundle);
  return { deletedId: qcpId };
}
async function createQualityCheck(userId, input, companyId) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, void 0, void 0, companyId);
  const nextId = bundle.checks.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  const reference = `QC${String(nextId).padStart(4, "0")}`;
  const today = todayIso();
  const created = {
    id: nextId,
    reference,
    title: input.title.trim().slice(0, 140),
    controlPointId: input.controlPointId ? Number(input.controlPointId) : null,
    productId: Number(input.productId),
    lotId: input.lotId ? Number(input.lotId) : null,
    moId: input.moId ? Number(input.moId) : null,
    poId: input.poId ? Number(input.poId) : null,
    soId: input.soId ? Number(input.soId) : null,
    cmrId: input.cmrId ? Number(input.cmrId) : null,
    sourceDoc: input.sourceDoc?.trim() || "Manual QC",
    operationType: ["receipts", "manufacturing", "deliveries"].includes(input.operationType) ? input.operationType : "manufacturing",
    testType: ["pass_fail", "measure", "instructions"].includes(input.testType) ? input.testType : "pass_fail",
    teamName: input.teamName?.trim() || bundle.config.teams[0]?.name || "Tim QA / QC CPOBAB",
    responsible: input.responsible?.trim() || "Tim QA / QC CPOBAB",
    state: "todo",
    measureValue: null,
    toleranceMin: input.toleranceMin !== void 0 && input.toleranceMin !== null ? Number(input.toleranceMin) : null,
    toleranceMax: input.toleranceMax !== void 0 && input.toleranceMax !== null ? Number(input.toleranceMax) : null,
    uom: input.uom?.trim() || "Unit",
    notes: input.notes?.trim() || "",
    checkedAt: null,
    createdAt: today
  };
  bundle.checks = [created, ...bundle.checks];
  await saveQualityStore(rowId, bundle);
  return created;
}
async function evaluateQualityCheck(userId, checkId, input, companyId) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, void 0, void 0, companyId);
  const idx = bundle.checks.findIndex((c) => c.id === checkId);
  if (idx === -1) throw new Error("Dokumen Pemeriksaan Kualitas tidak ditemukan.");
  const current = bundle.checks[idx];
  let resolvedState = input.outcome;
  const measureVal = input.measureValue !== void 0 && input.measureValue !== null ? Number(input.measureValue) : current.measureValue;
  if (current.testType === "measure" && input.outcome !== "todo" && measureVal !== null && Number.isFinite(measureVal)) {
    if (current.toleranceMin !== null && measureVal < current.toleranceMin || current.toleranceMax !== null && measureVal > current.toleranceMax) {
      resolvedState = "failed";
    }
  }
  const today = todayIso();
  const updatedCheck = {
    ...current,
    state: resolvedState,
    measureValue: measureVal,
    notes: input.notes !== void 0 ? input.notes.trim() : current.notes,
    responsible: input.actorName?.trim() || current.responsible,
    checkedAt: resolvedState === "todo" ? null : today
  };
  bundle.checks[idx] = updatedCheck;
  await saveQualityStore(rowId, bundle);
  if (updatedCheck.lotId && (resolvedState === "passed" || resolvedState === "failed")) {
    await db.update(stockLots).set({ qcStatus: resolvedState === "passed" ? "passed" : "rejected" }).where((0, import_drizzle_orm8.and)((0, import_drizzle_orm8.eq)(stockLots.id, updatedCheck.lotId), (0, import_drizzle_orm8.eq)(stockLots.userId, userId)));
  }
  if (updatedCheck.moId && (resolvedState === "passed" || resolvedState === "failed")) {
    const statusLabel = resolvedState === "passed" ? "LULUS QC" : "GAGAL QC";
    const measureText = updatedCheck.testType === "measure" && updatedCheck.measureValue !== null ? ` (${updatedCheck.measureValue} ${updatedCheck.uom})` : "";
    const noteLine = `[${updatedCheck.reference} ${statusLabel}${measureText}] ${updatedCheck.notes || updatedCheck.title}`.slice(0, 300);
    await db.update(manufacturingOrders).set({ qcNotes: noteLine }).where(
      (0, import_drizzle_orm8.and)((0, import_drizzle_orm8.eq)(manufacturingOrders.id, updatedCheck.moId), (0, import_drizzle_orm8.eq)(manufacturingOrders.userId, userId))
    );
  }
  await writeAuditLog(db, {
    companyId: companyId ?? null,
    userId: input.actorUserId ?? userId,
    action: "qc_decision",
    entityType: "quality_check",
    entityId: updatedCheck.id,
    summary: `Keputusan QC ${updatedCheck.reference} (${updatedCheck.title}): ${resolvedState.toUpperCase()}`,
    beforeJson: JSON.stringify({ state: current.state, measureValue: current.measureValue }),
    afterJson: JSON.stringify({
      state: updatedCheck.state,
      measureValue: updatedCheck.measureValue,
      lotId: updatedCheck.lotId ?? null,
      moId: updatedCheck.moId ?? null
    })
  });
  return updatedCheck;
}
async function syncQualityChecksFromOperations(userId, ctx, actorName, companyId) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, ctx, void 0, companyId);
  const existingKeys = new Set(
    bundle.checks.map((c) => {
      if (c.moId) return `mo:${c.moId}`;
      if (c.poId) return `po:${c.poId}`;
      if (c.soId) return `so:${c.soId}`;
      if (c.cmrId) return `cmr:${c.cmrId}`;
      return `ref:${c.sourceDoc}`;
    })
  );
  let nextId = bundle.checks.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  const today = todayIso();
  const added = [];
  const qcpReceipts = bundle.controlPoints.find(
    (q) => q.isActive && q.operationType === "receipts"
  );
  const qcpMfg = bundle.controlPoints.find(
    (q) => q.isActive && q.operationType === "manufacturing"
  );
  const qcpDeliveries = bundle.controlPoints.find(
    (q) => q.isActive && q.operationType === "deliveries"
  );
  for (const mo of ctx.manufacturingOrders) {
    if (existingKeys.has(`mo:${mo.id}`)) continue;
    const lot = ctx.stockLots.find((l) => l.lotNumber === mo.batchLotNumber);
    const moDone = mo.stage === "qc_passed" || mo.stage === "done";
    const check = {
      id: nextId,
      reference: `QC${String(nextId).padStart(4, "0")}`,
      title: qcpMfg?.title || "Inspeksi Batch Produksi CPOBAB",
      controlPointId: qcpMfg?.id ?? null,
      productId: mo.productId,
      lotId: lot?.id ?? null,
      moId: mo.id,
      poId: null,
      soId: null,
      cmrId: null,
      sourceDoc: mo.moNumber,
      operationType: "manufacturing",
      testType: qcpMfg?.testType || "measure",
      teamName: qcpMfg?.teamName || "Tim QA / QC CPOBAB",
      responsible: actorName || "Tim QA / QC CPOBAB",
      state: moDone ? "passed" : "todo",
      measureValue: moDone ? qcpMfg?.measureNorm ?? 7.5 : null,
      toleranceMin: qcpMfg?.toleranceMin ?? 3,
      toleranceMax: qcpMfg?.toleranceMax ?? 10,
      uom: qcpMfg?.uom || "%",
      notes: mo.qcNotes || "Pemeriksaan otomatis dari Manufacturing Order aktif.",
      checkedAt: moDone ? today : null,
      createdAt: today
    };
    added.push(check);
    nextId += 1;
  }
  const fallbackProductId = ctx.products[0]?.id ?? 0;
  for (const po of ctx.purchaseOrders.filter((p) => p.state !== "cancelled")) {
    if (existingKeys.has(`po:${po.id}`)) continue;
    if (!po.productId && !fallbackProductId) continue;
    const poDone = po.state === "received";
    const check = {
      id: nextId,
      reference: `QC${String(nextId).padStart(4, "0")}`,
      title: qcpReceipts?.title || "Inspeksi Bahan Baku Masuk (PO)",
      controlPointId: qcpReceipts?.id ?? null,
      productId: po.productId ?? fallbackProductId,
      lotId: null,
      moId: null,
      poId: po.id,
      soId: null,
      cmrId: null,
      sourceDoc: `WH/IN/${po.poNumber}`,
      operationType: "receipts",
      testType: qcpReceipts?.testType || "pass_fail",
      teamName: qcpReceipts?.teamName || "Tim QA / QC CPOBAB",
      responsible: actorName || "Tim QA / QC CPOBAB",
      state: poDone ? "passed" : "todo",
      measureValue: null,
      toleranceMin: null,
      toleranceMax: null,
      uom: "Unit",
      notes: "Inspeksi organoleptik & CoA penerimaan supplier.",
      checkedAt: poDone ? today : null,
      createdAt: today
    };
    added.push(check);
    nextId += 1;
  }
  for (const so of ctx.salesOrders.filter((s) => s.state !== "draft" && s.state !== "cancelled")) {
    if (existingKeys.has(`so:${so.id}`)) continue;
    if (!so.productId && !fallbackProductId) continue;
    const soDone = ["delivered", "delivered_unlocked", "invoiced", "invoiced_unlocked"].includes(
      so.state
    );
    const check = {
      id: nextId,
      reference: `QC${String(nextId).padStart(4, "0")}`,
      title: qcpDeliveries?.title || "Release Produk Jadi Sebelum Delivery Order",
      controlPointId: qcpDeliveries?.id ?? null,
      productId: so.productId ?? fallbackProductId,
      lotId: null,
      moId: null,
      poId: null,
      soId: so.id,
      cmrId: null,
      sourceDoc: `WH/OUT/${so.orderNumber}`,
      operationType: "deliveries",
      testType: qcpDeliveries?.testType || "pass_fail",
      teamName: qcpDeliveries?.teamName || "Tim QA / QC CPOBAB",
      responsible: actorName || "Tim QA / QC CPOBAB",
      state: soDone ? "passed" : "todo",
      measureValue: null,
      toleranceMin: null,
      toleranceMax: null,
      uom: "Unit",
      notes: "Pemeriksaan akhir kemasan & release barang jadi DO.",
      checkedAt: soDone ? today : null,
      createdAt: today
    };
    added.push(check);
    nextId += 1;
  }
  if (added.length > 0) {
    bundle.checks = [...added, ...bundle.checks];
    await saveQualityStore(rowId, bundle);
  }
  return { addedCount: added.length, checks: bundle.checks };
}
async function createQualityAlert(userId, input, companyId) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, void 0, void 0, companyId);
  const nextId = bundle.alerts.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  const reference = `QA${String(nextId).padStart(4, "0")}`;
  const today = todayIso();
  const created = {
    id: nextId,
    reference,
    title: input.title.trim().slice(0, 140),
    checkId: input.checkId ? Number(input.checkId) : null,
    productId: Number(input.productId),
    lotId: input.lotId ? Number(input.lotId) : null,
    sourceDoc: input.sourceDoc?.trim() || "Internal QA",
    teamName: input.teamName?.trim() || bundle.config.teams[0]?.name || "Tim QA / QC CPOBAB",
    responsible: input.responsible?.trim() || "Tim QA / QC CPOBAB",
    reason: input.reason?.trim() || bundle.config.reasons[0]?.name || "Deviasi Kualitas",
    priority: input.priority === 3 ? 3 : input.priority === 1 ? 1 : 2,
    stage: "new",
    tags: Array.isArray(input.tags) ? input.tags : [],
    rootCause: input.rootCause?.trim() || "",
    correctiveAction: input.correctiveAction?.trim() || "",
    createdAt: today
  };
  bundle.alerts = [created, ...bundle.alerts];
  await saveQualityStore(rowId, bundle);
  return created;
}
async function updateQualityAlert(userId, alertId, patch, companyId) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, void 0, void 0, companyId);
  const idx = bundle.alerts.findIndex((a) => a.id === alertId);
  if (idx === -1) throw new Error("Peringatan Kualitas (Quality Alert) tidak ditemukan.");
  const validStages = ["new", "confirmed", "progress", "solved"];
  const current = bundle.alerts[idx];
  const updated = {
    ...current,
    ...patch.title !== void 0 ? { title: String(patch.title).trim().slice(0, 140) } : {},
    ...patch.stage !== void 0 && validStages.includes(String(patch.stage)) ? { stage: String(patch.stage) } : {},
    ...patch.priority !== void 0 ? { priority: patch.priority === 3 ? 3 : patch.priority === 1 ? 1 : 2 } : {},
    ...patch.reason !== void 0 ? { reason: String(patch.reason) } : {},
    ...patch.responsible !== void 0 ? { responsible: String(patch.responsible) } : {},
    ...patch.teamName !== void 0 ? { teamName: String(patch.teamName) } : {},
    ...patch.tags !== void 0 && Array.isArray(patch.tags) ? { tags: patch.tags } : {},
    ...patch.rootCause !== void 0 ? { rootCause: String(patch.rootCause) } : {},
    ...patch.correctiveAction !== void 0 ? { correctiveAction: String(patch.correctiveAction) } : {}
  };
  bundle.alerts[idx] = updated;
  await saveQualityStore(rowId, bundle);
  return updated;
}
async function updateQualityConfig(userId, configPatch, companyId) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, void 0, void 0, companyId);
  bundle.config = {
    teams: Array.isArray(configPatch.teams) ? configPatch.teams : bundle.config.teams,
    tags: Array.isArray(configPatch.tags) ? configPatch.tags : bundle.config.tags,
    reasons: Array.isArray(configPatch.reasons) ? configPatch.reasons : bundle.config.reasons
  };
  await saveQualityStore(rowId, bundle);
  return bundle.config;
}

// src/db/erp.ts
init_cache();
init_step6();
var VALID_WORKSPACE_MODULES = /* @__PURE__ */ new Set([
  "home",
  "sales",
  "purchase",
  "inventory",
  "manufacturing",
  "quality",
  "shopfloor",
  "invoicing",
  "contacts",
  "settings",
  "all"
]);
function resolveWorkspaceDataNeeds(modules) {
  const clean = (modules || []).map((m) => m.trim().toLowerCase()).filter((m) => VALID_WORKSPACE_MODULES.has(m));
  const full = clean.length === 0 || clean.includes("all");
  const modSet = new Set(clean);
  const has = (...keys) => full || keys.some((k) => modSet.has(k));
  return {
    full,
    normalizedModules: full ? ["all"] : Array.from(modSet),
    partners: has("sales", "purchase", "inventory", "manufacturing", "quality", "shopfloor", "invoicing", "contacts"),
    products: has("sales", "purchase", "inventory", "manufacturing", "quality", "shopfloor", "invoicing"),
    stockLots: has("purchase", "inventory", "manufacturing", "quality", "invoicing"),
    boms: has("sales", "inventory", "manufacturing", "quality", "shopfloor"),
    bomLines: has("sales", "inventory", "manufacturing", "shopfloor"),
    salesOrders: has("sales", "purchase", "inventory", "manufacturing", "quality", "invoicing"),
    salesOrderLines: has("sales", "purchase", "inventory", "manufacturing", "invoicing"),
    manufacturingOrders: has("sales", "purchase", "inventory", "manufacturing", "quality", "shopfloor"),
    moMaterialMoves: has("inventory", "manufacturing", "shopfloor"),
    purchaseOrders: has("sales", "purchase", "inventory", "manufacturing", "quality", "invoicing"),
    purchaseOrderLines: has("sales", "purchase", "inventory"),
    clientMaterialReceipts: has("sales", "purchase", "inventory", "manufacturing", "quality"),
    invoices: has("sales", "purchase", "invoicing"),
    invoiceLines: has("sales", "purchase", "invoicing"),
    accounts: has("sales", "purchase", "inventory", "manufacturing", "invoicing"),
    registeredUsers: has("home", "settings"),
    userCompanyMatrix: has("settings"),
    workspaceMembers: has("settings"),
    externalIntegrations: has("settings", "quality"),
    quality: has("quality"),
    purchaseRequests: has("purchase", "manufacturing"),
    deliveryInstructions: has("sales", "inventory"),
    deliveryInstructionLines: has("sales", "inventory"),
    internalWarehouseDos: has("sales", "inventory", "invoicing"),
    internalWarehouseDoLines: has("sales", "inventory", "invoicing"),
    customerDeliveryOrders: has("sales", "inventory", "invoicing"),
    customerDeliveryOrderLines: has("sales", "inventory", "invoicing"),
    stockMoves: has("inventory"),
    fgReceiptTransfers: has("inventory", "manufacturing"),
    intercompanyTransactions: has("invoicing"),
    auditLogs: has("settings"),
    warehouses: has("purchase", "inventory", "manufacturing"),
    warehouseLocations: has("purchase", "inventory", "manufacturing"),
    componentPickingRequests: has("inventory", "manufacturing", "shopfloor"),
    componentPickingLines: has("inventory", "manufacturing"),
    productionOutputs: has("inventory", "manufacturing", "shopfloor"),
    materialReturns: has("inventory", "manufacturing"),
    materialReturnLines: has("inventory", "manufacturing"),
    goodsReceipts: has("purchase", "inventory", "quality"),
    goodsReceiptLines: has("inventory", "quality"),
    qcInspections: has("inventory", "quality"),
    qcSortingRecords: has("inventory", "quality"),
    rejectRecords: has("purchase", "inventory"),
    vendorReturns: has("purchase", "inventory"),
    vendorReturnLines: has("purchase", "inventory"),
    journals: has("invoicing"),
    taxConfigurations: has("invoicing"),
    fiscalPeriods: has("invoicing"),
    bankAccounts: has("invoicing"),
    accountingConfig: has("invoicing"),
    journalEntries: has("invoicing"),
    journalItems: has("invoicing"),
    payments: has("invoicing")
  };
}
function addYearsDate(years) {
  const d = /* @__PURE__ */ new Date();
  d.setFullYear(d.getFullYear() + years);
  return d.toISOString().slice(0, 10);
}
function todayDate3() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
}
function addDaysDate2(days) {
  const d = /* @__PURE__ */ new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
var DO_TAG_REGEX = /\n?\[DO_QTY:([0-9.]+)\]\s*$/;
var DELIVERED_SO_STATES = /* @__PURE__ */ new Set([
  "delivered",
  "delivered_unlocked",
  "invoiced",
  "invoiced_unlocked"
]);
var LOCKED_SO_STATES2 = /* @__PURE__ */ new Set(["locked", "delivered", "invoiced"]);
function stripDoQtyTag(notes) {
  if (!notes) return null;
  const cleaned = notes.replace(DO_TAG_REGEX, "").trim();
  return cleaned || null;
}
function attachDoQtyNote(notes, qty) {
  const cleaned = stripDoQtyTag(notes);
  const tag = `[DO_QTY:${qty.toFixed(2)}]`;
  return cleaned ? `${cleaned}
${tag}` : tag;
}
function enrichSalesOrder(row, lineAgg) {
  const m = row.notes?.match(DO_TAG_REGEX);
  const parsedQty = m ? Number(m[1]) : 0;
  const isDeliveredState = DELIVERED_SO_STATES.has(row.state);
  const legacyQtyDeliveredNum = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : isDeliveredState ? Number(row.qtyOrdered || 0) : 0;
  const qtyDeliveredNum = Math.max(legacyQtyDeliveredNum, Number(lineAgg?.qtyDelivered || 0));
  const qtyInvoicedNum = Math.max(0, Number(lineAgg?.qtyInvoiced || 0));
  const totalOrdered = Number(row.qtyOrdered || 0);
  const resolvedDeliveryStatus = qtyDeliveredNum <= 1e-3 ? row.deliveryStatus || "nothing" : totalOrdered > 0 && qtyDeliveredNum >= totalOrdered - 1e-3 ? "full" : "partial";
  const resolvedInvoiceStatus = qtyInvoicedNum > 1e-3 ? totalOrdered > 0 && qtyInvoicedNum >= totalOrdered - 1e-3 ? "invoiced" : "partial" : qtyDeliveredNum > 1e-3 && (!row.invoiceStatus || row.invoiceStatus === "no") ? "to_invoice" : row.invoiceStatus || "no";
  return {
    ...row,
    notes: stripDoQtyTag(row.notes),
    qtyDelivered: qtyDeliveredNum.toFixed(2),
    qtyInvoiced: qtyInvoicedNum.toFixed(2),
    deliveryStatus: resolvedDeliveryStatus,
    invoiceStatus: resolvedInvoiceStatus,
    isLocked: LOCKED_SO_STATES2.has(row.state)
  };
}
var PRODUCT_META_CATEGORY = "__internal_product_meta__";
var PRODUCT_META_NAME = "__shi_product_meta_store__";
function defaultRoutesForProduct(row) {
  if (row.category === "finished_good") return ["mto", "manufacture"];
  if (row.ownership === "client_consigned") return ["terima_cv_shi"];
  return ["buy"];
}
function attachProductMeta(row, metaMap) {
  const m = metaMap[String(row.id)] || {};
  return {
    ...row,
    canExpense: m.canExpense ?? false,
    purchaseUom: m.purchaseUom || row.uom,
    allowNegativeStock: m.allowNegativeStock ?? false,
    routes: Array.isArray(m.routes) ? m.routes : defaultRoutesForProduct(row),
    manufLeadDays: m.manufLeadDays ?? (row.category === "finished_good" ? 14 : 0),
    prepareMoDays: m.prepareMoDays ?? (row.category === "finished_good" ? 1 : 0),
    trackingMode: m.trackingMode || (row.trackInventory || row.requiresLot ? "lot" : "none"),
    useExpirationDate: m.useExpirationDate ?? row.category !== "packaging",
    expirationDays: m.expirationDays ?? 0,
    bestBeforeDays: m.bestBeforeDays ?? 0,
    removalDays: m.removalDays ?? 0,
    alertDays: m.alertDays ?? 0,
    internalTransferDescription: m.internalTransferDescription ?? null
  };
}
async function readProductMetaMap(userId, preloadedIntegrations) {
  const mcReady = isMultiCompanySchemaReady();
  const rows = preloadedIntegrations ? preloadedIntegrations.filter((r) => r.category === PRODUCT_META_CATEGORY) : mcReady ? await db.select().from(externalIntegrations).where(
    (0, import_drizzle_orm11.and)(
      (0, import_drizzle_orm11.eq)(externalIntegrations.userId, userId),
      (0, import_drizzle_orm11.eq)(externalIntegrations.category, PRODUCT_META_CATEGORY)
    )
  ).limit(1) : (await db.select(LEGACY_EXTERNAL_INTEGRATION_COLS).from(externalIntegrations).where(
    (0, import_drizzle_orm11.and)(
      (0, import_drizzle_orm11.eq)(externalIntegrations.userId, userId),
      (0, import_drizzle_orm11.eq)(externalIntegrations.category, PRODUCT_META_CATEGORY)
    )
  ).limit(1)).map(normalizeLegacyExternalIntegration);
  if (!rows[0]) return { rowId: null, map: {} };
  try {
    const parsed = JSON.parse(rows[0].customHeaderValue || "{}");
    return {
      rowId: rows[0].id,
      map: parsed && typeof parsed === "object" ? parsed : {}
    };
  } catch {
    return { rowId: rows[0].id, map: {} };
  }
}
async function saveProductMetaEntry(userId, productId, patch) {
  const { rowId, map } = await readProductMetaMap(userId);
  const key = String(productId);
  const nextEntry = {
    ...map[key] || {},
    ...patch
  };
  const nextMap = { ...map, [key]: nextEntry };
  const serialized = JSON.stringify(nextMap);
  if (rowId) {
    await db.update(externalIntegrations).set({ customHeaderValue: serialized, lastTestedAt: /* @__PURE__ */ new Date() }).where((0, import_drizzle_orm11.eq)(externalIntegrations.id, rowId));
  } else {
    await db.insert(externalIntegrations).values({
      userId,
      name: PRODUCT_META_NAME,
      category: PRODUCT_META_CATEGORY,
      baseUrl: "internal://product-meta",
      httpMethod: "POST",
      authType: "none",
      envVarName: null,
      customHeaderName: "X-Internal-Store",
      customHeaderValue: serialized,
      triggerEvent: "manual",
      isActive: true,
      lastTestStatus: "Active"
    });
  }
  return nextMap;
}
async function getErpWorkspace(userId, includeRegisteredUsers = false, activeCompany, selectedCompanyIds, modules) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady && activeCompany ? activeCompany.id : null;
    const targetCompanyIds = mcReady ? Array.from(
      new Set(
        (selectedCompanyIds && selectedCompanyIds.length > 0 ? selectedCompanyIds : companyId ? [companyId] : []).filter((id) => Number.isInteger(id) && id > 0)
      )
    ) : [];
    const hasScope = targetCompanyIds.length > 0;
    const inScope = (col) => targetCompanyIds.length === 1 ? (0, import_drizzle_orm11.eq)(col, targetCompanyIds[0]) : (0, import_drizzle_orm11.inArray)(col, targetCompanyIds);
    const need = resolveWorkspaceDataNeeds(modules);
    const fetchWave1 = () => mcReady ? runDbTasks([
      // 0: partners
      () => need.partners ? db.select().from(partners).where(
        hasScope ? (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(partners.userId, userId),
          (0, import_drizzle_orm11.or)(
            inScope(partners.companyId),
            (0, import_drizzle_orm11.eq)(partners.isShared, true),
            (0, import_drizzle_orm11.isNull)(partners.companyId)
          )
        ) : (0, import_drizzle_orm11.eq)(partners.userId, userId)
      ).orderBy((0, import_drizzle_orm11.desc)(partners.id)) : Promise.resolve([]),
      // 1: products
      () => need.products ? db.select().from(products).where(
        hasScope ? (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(products.userId, userId),
          (0, import_drizzle_orm11.or)(
            inScope(products.companyId),
            (0, import_drizzle_orm11.eq)(products.isShared, true),
            (0, import_drizzle_orm11.isNull)(products.companyId)
          )
        ) : (0, import_drizzle_orm11.eq)(products.userId, userId)
      ).orderBy((0, import_drizzle_orm11.desc)(products.id)) : Promise.resolve([]),
      // 2: stockLots
      () => need.stockLots ? db.select().from(stockLots).where(
        hasScope ? (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(stockLots.userId, userId),
          (0, import_drizzle_orm11.or)(
            inScope(stockLots.companyId),
            inScope(stockLots.physicalCompanyId),
            inScope(stockLots.ownerCompanyId)
          )
        ) : (0, import_drizzle_orm11.eq)(stockLots.userId, userId)
      ).orderBy((0, import_drizzle_orm11.desc)(stockLots.id)) : Promise.resolve([]),
      // 3: boms
      () => need.boms ? db.select().from(boms).where(
        hasScope ? (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(boms.userId, userId),
          (0, import_drizzle_orm11.or)(
            inScope(boms.companyId),
            (0, import_drizzle_orm11.eq)(boms.isShared, true),
            (0, import_drizzle_orm11.isNull)(boms.companyId)
          )
        ) : (0, import_drizzle_orm11.eq)(boms.userId, userId)
      ).orderBy((0, import_drizzle_orm11.desc)(boms.id)) : Promise.resolve([]),
      // 4: salesOrders
      () => need.salesOrders ? db.select().from(salesOrders).where(
        hasScope ? (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.userId, userId), inScope(salesOrders.companyId)) : (0, import_drizzle_orm11.eq)(salesOrders.userId, userId)
      ).orderBy((0, import_drizzle_orm11.desc)(salesOrders.id)) : Promise.resolve([]),
      // 5: manufacturingOrders
      () => need.manufacturingOrders ? db.select().from(manufacturingOrders).where(
        hasScope ? (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(manufacturingOrders.userId, userId),
          (0, import_drizzle_orm11.or)(
            inScope(manufacturingOrders.companyId),
            inScope(manufacturingOrders.ownerCompanyId)
          )
        ) : (0, import_drizzle_orm11.eq)(manufacturingOrders.userId, userId)
      ).orderBy((0, import_drizzle_orm11.desc)(manufacturingOrders.id)) : Promise.resolve([]),
      // 6: moMaterialMoves
      () => need.moMaterialMoves ? db.select().from(moMaterialMoves).where(
        hasScope ? (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(moMaterialMoves.userId, userId),
          (0, import_drizzle_orm11.or)(
            inScope(moMaterialMoves.companyId),
            inScope(moMaterialMoves.ownerCompanyId)
          )
        ) : (0, import_drizzle_orm11.eq)(moMaterialMoves.userId, userId)
      ) : Promise.resolve([]),
      // 7: purchaseOrders
      () => need.purchaseOrders ? db.select().from(purchaseOrders).where(
        hasScope ? (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(purchaseOrders.userId, userId),
          (0, import_drizzle_orm11.or)(
            inScope(purchaseOrders.companyId),
            inScope(purchaseOrders.buyerCompanyId),
            inScope(purchaseOrders.physicalCompanyId),
            inScope(purchaseOrders.createdByCompanyId),
            inScope(purchaseOrders.intercompanyTargetCompanyId)
          )
        ) : (0, import_drizzle_orm11.eq)(purchaseOrders.userId, userId)
      ).orderBy((0, import_drizzle_orm11.desc)(purchaseOrders.id)) : Promise.resolve([]),
      // 8: clientMaterialReceipts
      () => need.clientMaterialReceipts ? db.select().from(clientMaterialReceipts).where(
        hasScope ? (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(clientMaterialReceipts.userId, userId),
          (0, import_drizzle_orm11.or)(
            inScope(clientMaterialReceipts.companyId),
            inScope(clientMaterialReceipts.ownerCompanyId)
          )
        ) : (0, import_drizzle_orm11.eq)(clientMaterialReceipts.userId, userId)
      ).orderBy((0, import_drizzle_orm11.desc)(clientMaterialReceipts.id)) : Promise.resolve([]),
      // 9: invoices
      () => need.invoices ? db.select().from(invoices).where(
        hasScope ? (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(invoices.userId, userId), inScope(invoices.companyId)) : (0, import_drizzle_orm11.eq)(invoices.userId, userId)
      ).orderBy((0, import_drizzle_orm11.desc)(invoices.id)) : Promise.resolve([]),
      // 10: workspaceMembers
      () => need.workspaceMembers ? db.select().from(workspaceMembers).where(
        hasScope ? (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(workspaceMembers.userId, userId),
          inScope(workspaceMembers.companyId)
        ) : (0, import_drizzle_orm11.eq)(workspaceMembers.userId, userId)
      ).orderBy((0, import_drizzle_orm11.desc)(workspaceMembers.id)) : Promise.resolve([]),
      // 11: externalIntegrations
      () => need.externalIntegrations ? db.select().from(externalIntegrations).where((0, import_drizzle_orm11.eq)(externalIntegrations.userId, userId)).orderBy((0, import_drizzle_orm11.desc)(externalIntegrations.id)) : Promise.resolve([]),
      // 12: productMetaMap (fast single-row query when products requested without all externalIntegrations)
      () => need.products && !need.externalIntegrations ? readProductMetaMap(userId) : Promise.resolve({ rowId: null, map: {} }),
      // 13: accounts
      () => need.accounts ? listChartOfAccounts(userId, hasScope ? targetCompanyIds : null) : Promise.resolve([]),
      // 14: registeredUsers
      () => includeRegisteredUsers && need.registeredUsers ? listCompanyUsers(userId) : Promise.resolve([]),
      // 15: allCompanies (30s cached)
      () => listWorkspaceCompanies(userId),
      // 16: userCompanyMatrix
      () => includeRegisteredUsers && need.userCompanyMatrix ? listUserCompanyMatrix(userId) : Promise.resolve([]),
      // 17: salesOrderLines
      () => need.salesOrderLines && hasScope ? db.select().from(salesOrderLines).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrderLines.userId, userId), inScope(salesOrderLines.companyId))).orderBy((0, import_drizzle_orm11.asc)(salesOrderLines.lineOrder), (0, import_drizzle_orm11.asc)(salesOrderLines.id)) : Promise.resolve([]),
      // 18: purchaseRequests
      () => need.purchaseRequests && hasScope ? db.select().from(purchaseRequests).where(
        (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(purchaseRequests.userId, userId),
          (0, import_drizzle_orm11.or)(
            inScope(purchaseRequests.companyId),
            inScope(purchaseRequests.tradingOwnerId),
            inScope(purchaseRequests.buyerCompanyId),
            inScope(purchaseRequests.physicalCompanyId)
          )
        )
      ).orderBy((0, import_drizzle_orm11.desc)(purchaseRequests.id)) : Promise.resolve([]),
      // 19: deliveryInstructions
      () => need.deliveryInstructions && hasScope ? db.select().from(deliveryInstructions).where(
        (0, import_drizzle_orm11.or)(
          inScope(deliveryInstructions.companyId),
          inScope(deliveryInstructions.tradingCompanyId)
        )
      ).orderBy((0, import_drizzle_orm11.desc)(deliveryInstructions.id)) : Promise.resolve([]),
      // 20: internalWarehouseDos
      () => need.internalWarehouseDos && hasScope ? db.select().from(internalWarehouseDos).where(
        (0, import_drizzle_orm11.or)(
          inScope(internalWarehouseDos.companyId),
          inScope(internalWarehouseDos.ownerCompanyId)
        )
      ).orderBy((0, import_drizzle_orm11.desc)(internalWarehouseDos.id)) : Promise.resolve([]),
      // 21: customerDeliveryOrders
      () => need.customerDeliveryOrders && hasScope ? db.select().from(customerDeliveryOrders).where(inScope(customerDeliveryOrders.companyId)).orderBy((0, import_drizzle_orm11.desc)(customerDeliveryOrders.id)) : Promise.resolve([]),
      // 22: stockMoves
      () => need.stockMoves && hasScope ? db.select().from(stockMoves).where(
        (0, import_drizzle_orm11.or)(
          inScope(stockMoves.companyId),
          inScope(stockMoves.physicalCompanyId),
          inScope(stockMoves.ownerCompanyId)
        )
      ).orderBy((0, import_drizzle_orm11.desc)(stockMoves.id)).limit(200) : Promise.resolve([]),
      // 23: fgReceiptTransfers
      () => need.fgReceiptTransfers && hasScope ? db.select().from(fgReceiptTransfers).where(
        (0, import_drizzle_orm11.or)(
          inScope(fgReceiptTransfers.companyId),
          inScope(fgReceiptTransfers.ownerCompanyId)
        )
      ).orderBy((0, import_drizzle_orm11.desc)(fgReceiptTransfers.id)) : Promise.resolve([]),
      // 24: intercompanyTransactions
      () => need.intercompanyTransactions && hasScope ? db.select().from(intercompanyTransactions).where(
        (0, import_drizzle_orm11.or)(
          inScope(intercompanyTransactions.sourceCompanyId),
          inScope(intercompanyTransactions.targetCompanyId)
        )
      ).orderBy((0, import_drizzle_orm11.desc)(intercompanyTransactions.id)) : Promise.resolve([]),
      // 25: auditLogs
      () => need.auditLogs && hasScope ? db.select().from(auditLogs).where(inScope(auditLogs.companyId)).orderBy((0, import_drizzle_orm11.desc)(auditLogs.id)).limit(100) : Promise.resolve([]),
      // 26: componentPickingRequests
      () => need.componentPickingRequests && hasScope ? db.select().from(componentPickingRequests).where(
        (0, import_drizzle_orm11.or)(
          inScope(componentPickingRequests.companyId),
          inScope(componentPickingRequests.ownerCompanyId)
        )
      ).orderBy((0, import_drizzle_orm11.desc)(componentPickingRequests.id)) : Promise.resolve([]),
      // 27: materialReturns
      () => need.materialReturns && hasScope ? db.select().from(materialReturns).where(
        (0, import_drizzle_orm11.or)(
          inScope(materialReturns.companyId),
          inScope(materialReturns.ownerCompanyId)
        )
      ).orderBy((0, import_drizzle_orm11.desc)(materialReturns.id)) : Promise.resolve([]),
      // 28: goodsReceipts
      () => need.goodsReceipts && hasScope ? db.select().from(goodsReceipts).where(
        (0, import_drizzle_orm11.or)(inScope(goodsReceipts.companyId), inScope(goodsReceipts.ownerCompanyId))
      ).orderBy((0, import_drizzle_orm11.desc)(goodsReceipts.id)) : Promise.resolve([]),
      // 29: qcInspections
      () => need.qcInspections && hasScope ? db.select().from(qcInspections).where(
        (0, import_drizzle_orm11.or)(inScope(qcInspections.companyId), inScope(qcInspections.ownerCompanyId))
      ).orderBy((0, import_drizzle_orm11.desc)(qcInspections.id)) : Promise.resolve([]),
      // 30: qcSortingRecords
      () => need.qcSortingRecords && hasScope ? db.select().from(qcSortingRecords).where(
        (0, import_drizzle_orm11.or)(
          inScope(qcSortingRecords.companyId),
          inScope(qcSortingRecords.ownerCompanyId)
        )
      ).orderBy((0, import_drizzle_orm11.desc)(qcSortingRecords.id)) : Promise.resolve([]),
      // 31: rejectRecords
      () => need.rejectRecords && hasScope ? db.select().from(rejectRecords).where(
        (0, import_drizzle_orm11.or)(inScope(rejectRecords.companyId), inScope(rejectRecords.ownerCompanyId))
      ).orderBy((0, import_drizzle_orm11.desc)(rejectRecords.id)) : Promise.resolve([]),
      // 32: vendorReturns
      () => need.vendorReturns && hasScope ? db.select().from(vendorReturns).where(
        (0, import_drizzle_orm11.or)(
          inScope(vendorReturns.companyId),
          inScope(vendorReturns.buyerCompanyId),
          inScope(vendorReturns.ownerCompanyId)
        )
      ).orderBy((0, import_drizzle_orm11.desc)(vendorReturns.id)) : Promise.resolve([]),
      // 33: journals
      () => need.journals && hasScope ? db.select().from(journals).where(inScope(journals.companyId)).orderBy((0, import_drizzle_orm11.asc)(journals.id)) : Promise.resolve([]),
      // 34: taxConfigurations
      () => need.taxConfigurations && hasScope ? db.select().from(taxConfigurations).where(inScope(taxConfigurations.companyId)).orderBy((0, import_drizzle_orm11.asc)(taxConfigurations.id)) : Promise.resolve([]),
      // 35: fiscalPeriods
      () => need.fiscalPeriods && hasScope ? db.select().from(fiscalPeriods).where(inScope(fiscalPeriods.companyId)).orderBy((0, import_drizzle_orm11.asc)(fiscalPeriods.year), (0, import_drizzle_orm11.asc)(fiscalPeriods.month)) : Promise.resolve([]),
      // 36: bankAccounts
      () => need.bankAccounts && hasScope ? db.select().from(bankAccounts).where(inScope(bankAccounts.companyId)).orderBy((0, import_drizzle_orm11.asc)(bankAccounts.id)) : Promise.resolve([]),
      // 37: accountingConfigs
      () => need.accountingConfig && hasScope ? db.select().from(companyAccountingConfigs).where(inScope(companyAccountingConfigs.companyId)) : Promise.resolve([]),
      // 38: journalEntries
      () => need.journalEntries && hasScope ? db.select().from(journalEntries).where(inScope(journalEntries.companyId)).orderBy((0, import_drizzle_orm11.desc)(journalEntries.entryDate), (0, import_drizzle_orm11.desc)(journalEntries.id)).limit(300) : Promise.resolve([]),
      // 39: payments
      () => need.payments && hasScope ? db.select().from(payments).where(inScope(payments.companyId)).orderBy((0, import_drizzle_orm11.desc)(payments.paymentDate), (0, import_drizzle_orm11.desc)(payments.id)).limit(300) : Promise.resolve([])
    ]) : runDbTasks([
      // Legacy single-company schema fallback
      () => need.partners ? db.select(LEGACY_PARTNER_COLS).from(partners).where((0, import_drizzle_orm11.eq)(partners.userId, userId)).orderBy((0, import_drizzle_orm11.desc)(partners.id)).then((rows) => rows.map(normalizeLegacyPartner)) : Promise.resolve([]),
      () => need.products ? db.select(LEGACY_PRODUCT_COLS).from(products).where((0, import_drizzle_orm11.eq)(products.userId, userId)).orderBy((0, import_drizzle_orm11.desc)(products.id)).then((rows) => rows.map(normalizeLegacyProduct)) : Promise.resolve([]),
      () => need.stockLots ? db.select(LEGACY_STOCK_LOT_COLS).from(stockLots).where((0, import_drizzle_orm11.eq)(stockLots.userId, userId)).orderBy((0, import_drizzle_orm11.desc)(stockLots.id)).then((rows) => rows.map(normalizeLegacyStockLot)) : Promise.resolve([]),
      () => need.boms ? db.select(LEGACY_BOM_COLS).from(boms).where((0, import_drizzle_orm11.eq)(boms.userId, userId)).orderBy((0, import_drizzle_orm11.desc)(boms.id)).then((rows) => rows.map(normalizeLegacyBom)) : Promise.resolve([]),
      () => need.salesOrders ? db.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where((0, import_drizzle_orm11.eq)(salesOrders.userId, userId)).orderBy((0, import_drizzle_orm11.desc)(salesOrders.id)).then((rows) => rows.map(normalizeLegacySalesOrder)) : Promise.resolve([]),
      () => need.manufacturingOrders ? db.select(LEGACY_MO_COLS).from(manufacturingOrders).where((0, import_drizzle_orm11.eq)(manufacturingOrders.userId, userId)).orderBy((0, import_drizzle_orm11.desc)(manufacturingOrders.id)).then((rows) => rows.map(normalizeLegacyMo)) : Promise.resolve([]),
      () => need.moMaterialMoves ? db.select(LEGACY_MO_MOVE_COLS).from(moMaterialMoves).where((0, import_drizzle_orm11.eq)(moMaterialMoves.userId, userId)).then((rows) => rows.map(normalizeLegacyMoMove)) : Promise.resolve([]),
      () => need.purchaseOrders ? db.select(LEGACY_PO_COLS).from(purchaseOrders).where((0, import_drizzle_orm11.eq)(purchaseOrders.userId, userId)).orderBy((0, import_drizzle_orm11.desc)(purchaseOrders.id)).then((rows) => rows.map(normalizeLegacyPo)) : Promise.resolve([]),
      () => need.clientMaterialReceipts ? db.select(LEGACY_CMR_COLS).from(clientMaterialReceipts).where((0, import_drizzle_orm11.eq)(clientMaterialReceipts.userId, userId)).orderBy((0, import_drizzle_orm11.desc)(clientMaterialReceipts.id)).then((rows) => rows.map(normalizeLegacyCmr)) : Promise.resolve([]),
      () => need.invoices ? db.select(LEGACY_INVOICE_COLS).from(invoices).where((0, import_drizzle_orm11.eq)(invoices.userId, userId)).orderBy((0, import_drizzle_orm11.desc)(invoices.id)).then((rows) => rows.map(normalizeLegacyInvoice)) : Promise.resolve([]),
      () => need.workspaceMembers ? db.select(LEGACY_WORKSPACE_MEMBER_COLS).from(workspaceMembers).where((0, import_drizzle_orm11.eq)(workspaceMembers.userId, userId)).orderBy((0, import_drizzle_orm11.desc)(workspaceMembers.id)).then((rows) => rows.map(normalizeLegacyWorkspaceMember)) : Promise.resolve([]),
      () => need.externalIntegrations ? db.select(LEGACY_EXTERNAL_INTEGRATION_COLS).from(externalIntegrations).where((0, import_drizzle_orm11.eq)(externalIntegrations.userId, userId)).orderBy((0, import_drizzle_orm11.desc)(externalIntegrations.id)).then((rows) => rows.map(normalizeLegacyExternalIntegration)) : Promise.resolve([]),
      () => need.products && !need.externalIntegrations ? readProductMetaMap(userId) : Promise.resolve({ rowId: null, map: {} }),
      () => need.accounts ? listChartOfAccounts(userId, companyId) : Promise.resolve([]),
      () => includeRegisteredUsers && need.registeredUsers ? listCompanyUsers(userId) : Promise.resolve([]),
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
      () => Promise.resolve([])
    ]);
    let wave1 = await fetchWave1();
    if (need.partners && wave1[0].length === 0) {
      const totalPartners = await db.select({ count: import_drizzle_orm11.sql`count(*)::int` }).from(partners).where((0, import_drizzle_orm11.eq)(partners.userId, userId));
      if ((totalPartners[0]?.count || 0) === 0) {
        await ensureStarterData(userId);
        if (mcReady) {
          await ensureMultiCompanyBaselineData(userId);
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
      paymentRows
    ] = wave1;
    let journalRows = journalRowsRaw;
    let taxConfigRows = taxConfigRowsRaw;
    let fiscalPeriodRows = fiscalPeriodRowsRaw;
    let bankAccountRows = bankAccountRowsRaw;
    let accountingConfigRows = accountingConfigRowsRaw;
    if (mcReady && companyId && need.journals && (journalRows.length === 0 || accountingConfigRows.length === 0)) {
      await ensureCompanyAccountingDefaults(
        db,
        userId,
        companyId,
        activeCompany?.code || "CO",
        activeCompany?.companyRole || "trading"
      );
      [journalRows, taxConfigRows, fiscalPeriodRows, bankAccountRows, accountingConfigRows] = await runDbTasks([
        () => db.select().from(journals).where(inScope(journals.companyId)).orderBy((0, import_drizzle_orm11.asc)(journals.id)),
        () => db.select().from(taxConfigurations).where(inScope(taxConfigurations.companyId)).orderBy((0, import_drizzle_orm11.asc)(taxConfigurations.id)),
        () => db.select().from(fiscalPeriods).where(inScope(fiscalPeriods.companyId)).orderBy((0, import_drizzle_orm11.asc)(fiscalPeriods.year), (0, import_drizzle_orm11.asc)(fiscalPeriods.month)),
        () => db.select().from(bankAccounts).where(inScope(bankAccounts.companyId)).orderBy((0, import_drizzle_orm11.asc)(bankAccounts.id)),
        () => db.select().from(companyAccountingConfigs).where(inScope(companyAccountingConfigs.companyId))
      ]);
    }
    const companyScopedIntegrations = companyId ? integrationRows.filter((r) => r.companyId === companyId) : integrationRows;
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
    const warehouseCacheKey = allCompanyIds.slice().sort((a, b) => a - b).join(",");
    const cachedWarehouses = mcReady && (need.warehouses || need.warehouseLocations) && warehouseCacheKey ? warehouseMasterCache.get(warehouseCacheKey) : void 0;
    const getProductMeta = () => !need.products ? Promise.resolve({ rowId: null, map: {} }) : need.externalIntegrations ? readProductMetaMap(userId, integrationRows) : Promise.resolve(directProductMeta);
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
      journalItemRows
    ] = await runDbTasks([
      () => getSettingsBundle(
        userId,
        {
          members: need.workspaceMembers ? memberRows : [],
          integrations: need.externalIntegrations ? companyScopedIntegrations : []
        },
        companyId
      ),
      () => getProductMeta(),
      () => need.quality ? getQualityBundle(
        userId,
        {
          products: productRows,
          stockLots: lotRows,
          manufacturingOrders: moRows,
          purchaseOrders: poRows,
          salesOrders: soRows.map((so) => enrichSalesOrder(so)),
          clientMaterialReceipts: cmrRows
        },
        integrationRows,
        companyId
      ) : Promise.resolve(void 0),
      () => need.bomLines && visibleBomIds.length > 0 ? mcReady ? db.select().from(bomLines).where((0, import_drizzle_orm11.inArray)(bomLines.bomId, visibleBomIds)) : db.select(LEGACY_BOM_LINE_COLS).from(bomLines).where((0, import_drizzle_orm11.inArray)(bomLines.bomId, visibleBomIds)).then((rows) => rows.map(normalizeLegacyBomLine)) : Promise.resolve([]),
      () => mcReady && need.purchaseOrderLines && visiblePoIds.length > 0 ? db.select().from(purchaseOrderLines).where((0, import_drizzle_orm11.inArray)(purchaseOrderLines.purchaseOrderId, visiblePoIds)).orderBy((0, import_drizzle_orm11.asc)(purchaseOrderLines.lineOrder), (0, import_drizzle_orm11.asc)(purchaseOrderLines.id)) : Promise.resolve([]),
      () => mcReady && need.productionOutputs && hasScope && visibleMoIds.length > 0 ? db.select().from(productionOutputs).where((0, import_drizzle_orm11.inArray)(productionOutputs.moId, visibleMoIds)).orderBy((0, import_drizzle_orm11.desc)(productionOutputs.id)) : Promise.resolve([]),
      () => mcReady && need.componentPickingLines && visiblePickingIds.length > 0 ? db.select().from(componentPickingLines).where((0, import_drizzle_orm11.inArray)(componentPickingLines.pickingRequestId, visiblePickingIds)).orderBy((0, import_drizzle_orm11.asc)(componentPickingLines.id)) : Promise.resolve([]),
      () => mcReady && need.materialReturnLines && visibleReturnIds.length > 0 ? db.select().from(materialReturnLines).where((0, import_drizzle_orm11.inArray)(materialReturnLines.materialReturnId, visibleReturnIds)).orderBy((0, import_drizzle_orm11.asc)(materialReturnLines.id)) : Promise.resolve([]),
      () => mcReady && need.goodsReceiptLines && visibleGrIds.length > 0 ? db.select().from(goodsReceiptLines).where((0, import_drizzle_orm11.inArray)(goodsReceiptLines.goodsReceiptId, visibleGrIds)).orderBy((0, import_drizzle_orm11.asc)(goodsReceiptLines.id)) : Promise.resolve([]),
      () => mcReady && need.vendorReturnLines && visibleVendorReturnIds.length > 0 ? db.select().from(vendorReturnLines).where((0, import_drizzle_orm11.inArray)(vendorReturnLines.vendorReturnId, visibleVendorReturnIds)).orderBy((0, import_drizzle_orm11.asc)(vendorReturnLines.id)) : Promise.resolve([]),
      () => mcReady && need.warehouses && allCompanyIds.length > 0 ? cachedWarehouses ? Promise.resolve(cachedWarehouses.warehouses) : db.select().from(warehouses).where((0, import_drizzle_orm11.inArray)(warehouses.companyId, allCompanyIds)) : Promise.resolve([]),
      () => mcReady && need.warehouseLocations && allCompanyIds.length > 0 ? cachedWarehouses ? Promise.resolve(
        cachedWarehouses.warehouseLocations
      ) : db.select().from(warehouseLocations).where((0, import_drizzle_orm11.inArray)(warehouseLocations.companyId, allCompanyIds)) : Promise.resolve([]),
      () => mcReady && need.deliveryInstructionLines && visibleDiIds.length > 0 ? db.select().from(deliveryInstructionLines).where((0, import_drizzle_orm11.inArray)(deliveryInstructionLines.deliveryInstructionId, visibleDiIds)).orderBy((0, import_drizzle_orm11.asc)(deliveryInstructionLines.id)) : Promise.resolve([]),
      () => mcReady && need.internalWarehouseDoLines && visibleIntDoIds.length > 0 ? db.select().from(internalWarehouseDoLines).where((0, import_drizzle_orm11.inArray)(internalWarehouseDoLines.internalDoId, visibleIntDoIds)).orderBy((0, import_drizzle_orm11.asc)(internalWarehouseDoLines.id)) : Promise.resolve([]),
      () => mcReady && need.customerDeliveryOrderLines && visibleCustDoIds.length > 0 ? db.select().from(customerDeliveryOrderLines).where((0, import_drizzle_orm11.inArray)(customerDeliveryOrderLines.customerDoId, visibleCustDoIds)).orderBy((0, import_drizzle_orm11.asc)(customerDeliveryOrderLines.id)) : Promise.resolve([]),
      () => mcReady && need.invoiceLines && visibleInvoiceIds.length > 0 ? db.select().from(invoiceLines).where((0, import_drizzle_orm11.inArray)(invoiceLines.invoiceId, visibleInvoiceIds)).orderBy((0, import_drizzle_orm11.asc)(invoiceLines.lineOrder), (0, import_drizzle_orm11.asc)(invoiceLines.id)) : Promise.resolve([]),
      () => mcReady && need.journalItems && visibleJournalEntryIds.length > 0 ? db.select().from(journalItems).where((0, import_drizzle_orm11.inArray)(journalItems.journalEntryId, visibleJournalEntryIds)).orderBy((0, import_drizzle_orm11.asc)(journalItems.id)) : Promise.resolve([])
    ]);
    if (mcReady && need.warehouses && need.warehouseLocations && warehouseCacheKey && !cachedWarehouses) {
      warehouseMasterCache.set(
        warehouseCacheKey,
        {
          warehouses: warehouseRows,
          warehouseLocations: locationRows
        },
        6e4
      );
    }
    const enrichedProducts = need.products ? productRows.map((p) => attachProductMeta(p, productMetaStore.map)) : [];
    const validatedIntDoById = /* @__PURE__ */ new Map();
    for (const d of intDoRows) {
      if (d.status === "done" && d.stockDeducted) {
        validatedIntDoById.set(d.id, d);
      }
    }
    const doQtyBySoLineId = /* @__PURE__ */ new Map();
    const doQtyBySoAndProduct = /* @__PURE__ */ new Map();
    const doQtyTotalBySoId = /* @__PURE__ */ new Map();
    for (const dl of intDoLineRows) {
      const parentDo = validatedIntDoById.get(dl.internalDoId);
      if (!parentDo) continue;
      const q = Number(dl.qtyIssuedActual || 0) > 0 ? Number(dl.qtyIssuedActual) : Number(dl.qtyPlanned || 0);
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
    const postedInvById = /* @__PURE__ */ new Map();
    const postedInvFallbackBySoId = /* @__PURE__ */ new Map();
    for (const inv of invoiceRows) {
      if (inv.moveType !== "out_invoice") continue;
      if (inv.state !== "posted" && inv.state !== "paid") continue;
      postedInvById.set(inv.id, inv);
    }
    const invIdsWithLines = /* @__PURE__ */ new Set();
    const invQtyBySoLineId = /* @__PURE__ */ new Map();
    const invQtyBySoAndProduct = /* @__PURE__ */ new Map();
    const invQtyTotalBySoId = /* @__PURE__ */ new Map();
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
          Math.round(inv.amount / soObj.unitPrice * 100) / 100
        );
        postedInvFallbackBySoId.set(
          inv.salesOrderId,
          (postedInvFallbackBySoId.get(inv.salesOrderId) || 0) + estQty
        );
      }
    }
    const soProductLinesBySo = /* @__PURE__ */ new Map();
    for (const sl of soLineRows) {
      if (sl.lineType !== "product") continue;
      const arr = soProductLinesBySo.get(sl.salesOrderId) || [];
      arr.push(sl);
      soProductLinesBySo.set(sl.salesOrderId, arr);
    }
    const enrichedSoLines = soLineRows.map((sl) => {
      if (sl.lineType !== "product") return sl;
      const siblings = soProductLinesBySo.get(sl.salesOrderId) || [sl];
      const sameProdCount = siblings.filter((x) => x.productId === sl.productId).length;
      const persistedDelivered = Number(sl.qtyDelivered || 0);
      const doDirect = doQtyBySoLineId.get(sl.id) || 0;
      const doByProd = sl.productId && sameProdCount <= 1 ? doQtyBySoAndProduct.get(`${sl.salesOrderId}:${sl.productId}`) || 0 : siblings.length === 1 ? doQtyTotalBySoId.get(sl.salesOrderId) || 0 : 0;
      const effDelivered = Math.max(persistedDelivered, doDirect, doByProd);
      const persistedInvoiced = Number(sl.qtyInvoiced || 0);
      const invDirect = invQtyBySoLineId.get(sl.id) || 0;
      const invByProd = sl.productId && sameProdCount <= 1 ? invQtyBySoAndProduct.get(`${sl.salesOrderId}:${sl.productId}`) || 0 : siblings.length === 1 ? (invQtyTotalBySoId.get(sl.salesOrderId) || 0) + (postedInvFallbackBySoId.get(sl.salesOrderId) || 0) : 0;
      const effInvoiced = Math.max(persistedInvoiced, invDirect, invByProd);
      return {
        ...sl,
        qtyDelivered: effDelivered.toFixed(2),
        qtyInvoiced: effInvoiced.toFixed(2)
      };
    });
    const soLineAggMap = /* @__PURE__ */ new Map();
    for (const sl of enrichedSoLines) {
      if (sl.lineType !== "product") continue;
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
    return {
      loadedModules: need.normalizedModules,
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
      invoiceLines: invoiceLineRows,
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
      ...settingsBundle
    };
  } catch (error) {
    console.error("Database query failed in getErpWorkspace:", error);
    const errObj = error;
    const code = errObj?.code || errObj?.cause?.code;
    const causeMsg = errObj?.cause?.message || errObj?.message || "";
    if (code === "42P01") {
      throw new Error(
        `Tabel database belum lengkap (${causeMsg}). Jalankan npx drizzle-kit push --config=src/db/drizzle.config.ts.`,
        { cause: error }
      );
    }
    if (code === "42703") {
      throw new Error(
        `Skema kolom database belum diperbarui (${causeMsg}). Jalankan npx drizzle-kit push --config=src/db/drizzle.config.ts.`,
        { cause: error }
      );
    }
    throw new Error(
      causeMsg ? `Gagal memuat data workspace ERP: ${causeMsg}` : "Gagal memuat data workspace ERP.",
      { cause: error }
    );
  }
}
async function createPartner(userId, input, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const partnerValues = {
      userId,
      ...companyId ? { companyId, isShared: input.isShared ?? true } : {},
      name: input.name.trim(),
      partnerType: input.partnerType,
      phone: input.phone?.trim() || null,
      email: input.email?.trim() || null,
      city: input.city?.trim() || null,
      bpomRegPrefix: input.bpomRegPrefix?.trim() || null,
      notes: input.notes?.trim() || null
    };
    const [row] = mcReady ? await db.insert(partners).values(partnerValues).returning() : (await db.insert(partners).values(partnerValues).returning(LEGACY_PARTNER_COLS)).map(
      normalizeLegacyPartner
    );
    await writeAuditLog(db, {
      companyId,
      userId: ctx?.actorUserId ?? userId,
      action: "create_partner",
      entityType: "partner",
      entityId: row.id,
      summary: `Menambah mitra/kontak ${row.name} (${row.partnerType})`
    });
    return row;
  } catch (error) {
    console.error("Database query failed in createPartner:", error);
    throw new Error("Gagal menyimpan data mitra/klien.", { cause: error });
  }
}
async function createProduct(userId, input, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const cleanSku = input.sku && input.sku.trim() ? input.sku.trim().toUpperCase() : `PRD-${Date.now().toString().slice(-6)}`;
    const ownership = input.ownership || "factory";
    const category = input.category || "finished_good";
    const trackInventory = input.trackInventory !== void 0 ? Boolean(input.trackInventory) : true;
    return await db.transaction(async (tx) => {
      const productValues = {
        userId,
        ...companyId ? { companyId, isShared: true, ownerCompanyId: companyId } : {},
        sku: cleanSku,
        name: input.name.trim(),
        category,
        ownership,
        ownerPartnerId: ownership === "client_consigned" ? input.ownerPartnerId || null : null,
        uom: input.uom || "Unit",
        unitCost: ownership === "client_consigned" ? 0 : Math.max(0, Math.round(Number(input.unitCost || 0))),
        salePrice: Math.max(0, Math.round(Number(input.salePrice || 0))),
        minStock: String(Math.max(0, Number(input.minStock || 0))),
        requiresLot: trackInventory,
        productType: input.productType || "goods",
        canSell: input.canSell !== void 0 ? Boolean(input.canSell) : true,
        canPurchase: input.canPurchase !== void 0 ? Boolean(input.canPurchase) : true,
        invoicePolicy: input.invoicePolicy || "ordered",
        trackInventory,
        salesTaxRate: input.salesTaxRate !== void 0 ? Math.max(0, Math.round(Number(input.salesTaxRate))) : 12,
        purchaseTaxRate: input.purchaseTaxRate !== void 0 ? Math.max(0, Math.round(Number(input.purchaseTaxRate))) : 12,
        barcode: input.barcode?.trim() || null,
        tags: input.tags?.trim() || null,
        internalNotes: input.internalNotes?.trim() || null,
        salesNotes: input.salesNotes?.trim() || null,
        purchaseNotes: input.purchaseNotes?.trim() || null,
        purchaseControlPolicy: input.purchaseControlPolicy || "received",
        weight: String(Math.max(0, Number(input.weight || 0)).toFixed(2)),
        volume: String(Math.max(0, Number(input.volume || 0)).toFixed(2)),
        deliveryLeadDays: Math.max(0, Math.round(Number(input.deliveryLeadDays || 0))),
        receiptDescription: input.receiptDescription?.trim() || null,
        deliveryDescription: input.deliveryDescription?.trim() || null,
        incomeAccount: input.incomeAccount?.trim() || null,
        expenseAccount: input.expenseAccount?.trim() || null,
        efakturCode: input.efakturCode?.trim() || "000000 - Barang",
        isFavorite: Boolean(input.isFavorite)
      };
      const [product] = mcReady ? await tx.insert(products).values(productValues).returning() : (await tx.insert(products).values(productValues).returning(LEGACY_PRODUCT_COLS)).map(
        normalizeLegacyProduct
      );
      if (input.initialQty && Number(input.initialQty) > 0) {
        const location = category === "finished_good" ? "WH/Finished-Goods" : ownership === "client_consigned" ? "WH/Stock/Client-Consigned" : "WH/Stock/Factory";
        await tx.insert(stockLots).values({
          userId,
          ...companyId ? {
            companyId,
            physicalCompanyId: companyId,
            ownerCompanyId: companyId,
            ownershipType: ctx?.companyRole === "trading" ? "trading_owned" : "shi_owned"
          } : {},
          productId: product.id,
          lotNumber: input.initialLotNumber?.trim() || `LOT-${product.sku.slice(0, 4)}-${Date.now().toString().slice(-4)}`,
          warehouseLocation: location,
          ownerPartnerId: ownership === "client_consigned" ? input.ownerPartnerId || null : null,
          qtyOnHand: String(Number(input.initialQty)),
          qtyReserved: "0.00",
          expiryDate: input.initialExpiryDate || addYearsDate(2),
          qcStatus: "passed"
        });
      }
      return product;
    }).then(async (product) => {
      const metaMap = await saveProductMetaEntry(userId, product.id, {
        canExpense: Boolean(input.canExpense),
        purchaseUom: input.purchaseUom || product.uom,
        allowNegativeStock: Boolean(input.allowNegativeStock),
        routes: Array.isArray(input.routes) ? input.routes : defaultRoutesForProduct(product),
        manufLeadDays: input.manufLeadDays !== void 0 ? Math.max(0, Number(input.manufLeadDays)) : 0,
        prepareMoDays: input.prepareMoDays !== void 0 ? Math.max(0, Number(input.prepareMoDays)) : 0,
        trackingMode: input.trackingMode || (product.trackInventory ? "lot" : "none"),
        useExpirationDate: input.useExpirationDate !== void 0 ? Boolean(input.useExpirationDate) : product.category !== "packaging",
        expirationDays: input.expirationDays !== void 0 ? Math.max(0, Number(input.expirationDays)) : 0,
        bestBeforeDays: input.bestBeforeDays !== void 0 ? Math.max(0, Number(input.bestBeforeDays)) : 0,
        removalDays: input.removalDays !== void 0 ? Math.max(0, Number(input.removalDays)) : 0,
        alertDays: input.alertDays !== void 0 ? Math.max(0, Number(input.alertDays)) : 0,
        internalTransferDescription: input.internalTransferDescription?.trim() || null
      });
      await writeAuditLog(db, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: "create_product",
        entityType: "product",
        entityId: product.id,
        summary: `Menambah produk [${product.sku}] ${product.name}`
      });
      return attachProductMeta(product, metaMap);
    });
  } catch (error) {
    console.error("Database query failed in createProduct:", error);
    throw new Error("Gagal menambahkan produk/bahan baru.", { cause: error });
  }
}
async function updateProduct(userId, productId, input) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const [existing] = mcReady ? await db.select().from(products).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(products.id, productId), (0, import_drizzle_orm11.eq)(products.userId, userId))) : (await db.select(LEGACY_PRODUCT_COLS).from(products).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(products.id, productId), (0, import_drizzle_orm11.eq)(products.userId, userId)))).map(normalizeLegacyProduct);
    if (!existing) {
      throw new Error("Produk tidak ditemukan.");
    }
    const nextOwnership = input.ownership ?? existing.ownership;
    const nextTrack = input.trackInventory !== void 0 ? Boolean(input.trackInventory) : existing.trackInventory;
    const productPatch = {
      sku: input.sku !== void 0 && input.sku.trim() ? input.sku.trim().toUpperCase() : existing.sku,
      name: input.name !== void 0 && input.name.trim() ? input.name.trim() : existing.name,
      category: input.category ?? existing.category,
      ownership: nextOwnership,
      ownerPartnerId: nextOwnership === "client_consigned" ? input.ownerPartnerId !== void 0 ? input.ownerPartnerId : existing.ownerPartnerId : null,
      uom: input.uom ?? existing.uom,
      unitCost: nextOwnership === "client_consigned" ? 0 : input.unitCost !== void 0 ? Math.max(0, Math.round(Number(input.unitCost))) : existing.unitCost,
      salePrice: input.salePrice !== void 0 ? Math.max(0, Math.round(Number(input.salePrice))) : existing.salePrice,
      minStock: input.minStock !== void 0 ? String(Math.max(0, Number(input.minStock))) : existing.minStock,
      requiresLot: nextTrack,
      productType: input.productType ?? existing.productType,
      canSell: input.canSell !== void 0 ? Boolean(input.canSell) : existing.canSell,
      canPurchase: input.canPurchase !== void 0 ? Boolean(input.canPurchase) : existing.canPurchase,
      invoicePolicy: input.invoicePolicy ?? existing.invoicePolicy,
      trackInventory: nextTrack,
      salesTaxRate: input.salesTaxRate !== void 0 ? Math.max(0, Math.round(Number(input.salesTaxRate))) : existing.salesTaxRate,
      purchaseTaxRate: input.purchaseTaxRate !== void 0 ? Math.max(0, Math.round(Number(input.purchaseTaxRate))) : existing.purchaseTaxRate,
      barcode: input.barcode !== void 0 ? input.barcode?.trim() || null : existing.barcode,
      tags: input.tags !== void 0 ? input.tags?.trim() || null : existing.tags,
      internalNotes: input.internalNotes !== void 0 ? input.internalNotes?.trim() || null : existing.internalNotes,
      salesNotes: input.salesNotes !== void 0 ? input.salesNotes?.trim() || null : existing.salesNotes,
      purchaseNotes: input.purchaseNotes !== void 0 ? input.purchaseNotes?.trim() || null : existing.purchaseNotes,
      purchaseControlPolicy: input.purchaseControlPolicy ?? existing.purchaseControlPolicy,
      weight: input.weight !== void 0 ? String(Math.max(0, Number(input.weight)).toFixed(2)) : existing.weight,
      volume: input.volume !== void 0 ? String(Math.max(0, Number(input.volume)).toFixed(2)) : existing.volume,
      deliveryLeadDays: input.deliveryLeadDays !== void 0 ? Math.max(0, Math.round(Number(input.deliveryLeadDays))) : existing.deliveryLeadDays,
      receiptDescription: input.receiptDescription !== void 0 ? input.receiptDescription?.trim() || null : existing.receiptDescription,
      deliveryDescription: input.deliveryDescription !== void 0 ? input.deliveryDescription?.trim() || null : existing.deliveryDescription,
      incomeAccount: input.incomeAccount !== void 0 ? input.incomeAccount?.trim() || null : existing.incomeAccount,
      expenseAccount: input.expenseAccount !== void 0 ? input.expenseAccount?.trim() || null : existing.expenseAccount,
      efakturCode: input.efakturCode !== void 0 ? input.efakturCode?.trim() || "000000 - Barang" : existing.efakturCode,
      isFavorite: input.isFavorite !== void 0 ? Boolean(input.isFavorite) : existing.isFavorite
    };
    const [updated] = mcReady ? await db.update(products).set(productPatch).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(products.id, productId), (0, import_drizzle_orm11.eq)(products.userId, userId))).returning() : (await db.update(products).set(productPatch).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(products.id, productId), (0, import_drizzle_orm11.eq)(products.userId, userId))).returning(LEGACY_PRODUCT_COLS)).map(normalizeLegacyProduct);
    const metaPatch = {
      ...input.canExpense !== void 0 ? { canExpense: Boolean(input.canExpense) } : {},
      ...input.purchaseUom !== void 0 ? { purchaseUom: String(input.purchaseUom) } : {},
      ...input.allowNegativeStock !== void 0 ? { allowNegativeStock: Boolean(input.allowNegativeStock) } : {},
      ...Array.isArray(input.routes) ? { routes: input.routes } : {},
      ...input.manufLeadDays !== void 0 ? { manufLeadDays: Math.max(0, Number(input.manufLeadDays)) } : {},
      ...input.prepareMoDays !== void 0 ? { prepareMoDays: Math.max(0, Number(input.prepareMoDays)) } : {},
      ...input.trackingMode !== void 0 ? { trackingMode: String(input.trackingMode) } : {},
      ...input.useExpirationDate !== void 0 ? { useExpirationDate: Boolean(input.useExpirationDate) } : {},
      ...input.expirationDays !== void 0 ? { expirationDays: Math.max(0, Number(input.expirationDays)) } : {},
      ...input.bestBeforeDays !== void 0 ? { bestBeforeDays: Math.max(0, Number(input.bestBeforeDays)) } : {},
      ...input.removalDays !== void 0 ? { removalDays: Math.max(0, Number(input.removalDays)) } : {},
      ...input.alertDays !== void 0 ? { alertDays: Math.max(0, Number(input.alertDays)) } : {},
      ...input.internalTransferDescription !== void 0 ? { internalTransferDescription: input.internalTransferDescription?.trim() || null } : {}
    };
    const metaMap = Object.keys(metaPatch).length > 0 ? await saveProductMetaEntry(userId, productId, metaPatch) : (await readProductMetaMap(userId)).map;
    return attachProductMeta(updated, metaMap);
  } catch (error) {
    console.error("Database query failed in updateProduct:", error);
    throw new Error(error instanceof Error ? error.message : "Gagal memperbarui produk.", {
      cause: error
    });
  }
}
async function addStockLot(userId, input, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const [product] = mcReady ? await db.select().from(products).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(products.id, input.productId), (0, import_drizzle_orm11.eq)(products.userId, userId))) : (await db.select(LEGACY_PRODUCT_COLS).from(products).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(products.id, input.productId), (0, import_drizzle_orm11.eq)(products.userId, userId)))).map(normalizeLegacyProduct);
    if (!product) {
      throw new Error("Produk tidak ditemukan.");
    }
    const defaultLocation = product.category === "finished_good" ? mcReady && companyId ? "WH-SHI/FG" : "WH/Finished-Goods" : product.ownership === "client_consigned" ? "WH/Stock/Client-Consigned" : mcReady && companyId ? "WH-SHI/RM" : "WH/Stock/Factory";
    const warehouseLocation = input.warehouseLocation?.trim() || defaultLocation;
    const resolvedOwnerCompanyId = input.ownerCompanyId ?? companyId;
    const resolvedOwnershipType = product.ownership === "client_consigned" ? "customer_owned" : resolvedOwnerCompanyId && companyId && resolvedOwnerCompanyId !== companyId ? "trading_owned" : ctx?.companyRole === "trading" ? "trading_owned" : "shi_owned";
    const lotValues = {
      userId,
      ...companyId ? {
        companyId,
        physicalCompanyId: companyId,
        ownerCompanyId: resolvedOwnerCompanyId,
        ownershipType: resolvedOwnershipType,
        stockStatus: input.stockStatus || "available"
      } : {},
      productId: product.id,
      lotNumber: input.lotNumber.trim(),
      warehouseLocation,
      ownerPartnerId: product.ownership === "client_consigned" ? input.ownerPartnerId || product.ownerPartnerId || null : null,
      qtyOnHand: String(Math.max(0, input.qtyOnHand)),
      qtyReserved: "0.00",
      expiryDate: input.expiryDate || addYearsDate(2),
      qcStatus: input.qcStatus || "passed"
    };
    const [lot] = mcReady ? await db.insert(stockLots).values(lotValues).returning() : (await db.insert(stockLots).values(lotValues).returning(LEGACY_STOCK_LOT_COLS)).map(
      normalizeLegacyStockLot
    );
    await writeAuditLog(db, {
      companyId,
      userId: ctx?.actorUserId ?? userId,
      action: "create_stock_lot",
      entityType: "stock_lot",
      entityId: lot.id,
      summary: `Mencatat lot stok ${lot.lotNumber} (${lot.qtyOnHand} ${product.uom})`
    });
    return lot;
  } catch (error) {
    console.error("Database query failed in addStockLot:", error);
    throw new Error("Gagal mencatat lot stok gudang.", { cause: error });
  }
}
async function createBom(userId, input, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const activate = input.activate !== false;
    return await db.transaction(async (tx) => {
      if (mcReady && activate) {
        const archiveCond = input.clientId ? (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(boms.userId, userId),
          (0, import_drizzle_orm11.eq)(boms.productId, input.productId),
          (0, import_drizzle_orm11.eq)(boms.clientId, input.clientId),
          (0, import_drizzle_orm11.eq)(boms.isActive, true)
        ) : (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(boms.userId, userId),
          (0, import_drizzle_orm11.eq)(boms.productId, input.productId),
          (0, import_drizzle_orm11.isNull)(boms.clientId),
          (0, import_drizzle_orm11.eq)(boms.isActive, true)
        );
        await tx.update(boms).set({ isActive: false, versionStatus: "archived" }).where(archiveCond);
      }
      const bomValues = {
        userId,
        ...companyId ? {
          companyId,
          isShared: true,
          version: input.version?.trim() || "v1.0",
          versionStatus: activate ? "active" : "draft",
          isActive: activate,
          activatedAt: activate ? /* @__PURE__ */ new Date() : null,
          activatedByUserId: activate ? ctx?.actorUserId ?? userId : null
        } : {},
        code: input.code.trim().toUpperCase(),
        productId: input.productId,
        clientId: input.clientId || null,
        batchSize: String(Math.max(1, input.batchSize)),
        dosageForm: input.dosageForm,
        bpomStatus: input.bpomStatus,
        maklonFeePerUnit: Math.max(0, Math.round(input.maklonFeePerUnit || 0)),
        notes: input.notes?.trim() || null
      };
      const [bom] = mcReady ? await tx.insert(boms).values(bomValues).returning() : (await tx.insert(boms).values(bomValues).returning(LEGACY_BOM_COLS)).map(
        normalizeLegacyBom
      );
      if (input.lines.length > 0) {
        await tx.insert(bomLines).values(
          input.lines.map((line) => ({
            userId,
            ...companyId ? {
              companyId,
              allowancePct: String(Math.max(0, Number(line.allowancePct || 0)).toFixed(2)),
              notes: line.notes?.trim() || null
            } : {},
            bomId: bom.id,
            componentId: line.componentId,
            qtyPerBatch: String(Math.max(1e-3, line.qtyPerBatch)),
            supplySource: line.supplySource
          }))
        );
      }
      await writeAuditLog(tx, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: "create_bom",
        entityType: "bom",
        entityId: bom.id,
        summary: `Membuat Formula BoM ${bom.code} (${bom.version || "v1.0"})`
      });
      return bom;
    });
  } catch (error) {
    console.error("Database query failed in createBom:", error);
    throw new Error("Gagal menyimpan Bill of Materials (Formula).", { cause: error });
  }
}
async function createBomVersion(userId, sourceBomId, input, ctx) {
  const mcReady = isMultiCompanySchemaReady();
  const companyId = mcReady ? ctx?.companyId ?? null : null;
  if (!mcReady) {
    throw new Error("Versioning BOM memerlukan skema Multi-Company Step 4.");
  }
  return await db.transaction(async (tx) => {
    const [source] = await tx.select().from(boms).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(boms.id, sourceBomId), (0, import_drizzle_orm11.eq)(boms.userId, userId))).limit(1);
    if (!source) throw new Error("Formula BOM sumber tidak ditemukan.");
    const existingSiblings = await tx.select({ version: boms.version }).from(boms).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(boms.userId, userId), (0, import_drizzle_orm11.eq)(boms.code, source.code)));
    let maxMajor = 1;
    for (const row of existingSiblings) {
      const m = String(row.version || "").match(/^v?(\d+)/i);
      if (m) maxMajor = Math.max(maxMajor, Number(m[1]));
    }
    const nextVersion = input.version?.trim() || `v${maxMajor + 1}.0`;
    const activate = input.activate !== false;
    if (activate) {
      const archiveCond = source.clientId ? (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(boms.userId, userId),
        (0, import_drizzle_orm11.eq)(boms.productId, source.productId),
        (0, import_drizzle_orm11.eq)(boms.clientId, source.clientId),
        (0, import_drizzle_orm11.eq)(boms.isActive, true)
      ) : (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(boms.userId, userId),
        (0, import_drizzle_orm11.eq)(boms.productId, source.productId),
        (0, import_drizzle_orm11.isNull)(boms.clientId),
        (0, import_drizzle_orm11.eq)(boms.isActive, true)
      );
      await tx.update(boms).set({ isActive: false, versionStatus: "archived" }).where(archiveCond);
    }
    const [created] = await tx.insert(boms).values({
      userId,
      companyId: companyId ?? source.companyId,
      isShared: source.isShared,
      code: source.code,
      version: nextVersion,
      versionStatus: activate ? "active" : "draft",
      isActive: activate,
      parentBomId: source.id,
      activatedAt: activate ? /* @__PURE__ */ new Date() : null,
      activatedByUserId: activate ? ctx?.actorUserId ?? userId : null,
      productId: source.productId,
      clientId: source.clientId,
      batchSize: String(Math.max(1, Number(input.batchSize ?? source.batchSize))),
      dosageForm: source.dosageForm,
      bpomStatus: source.bpomStatus,
      maklonFeePerUnit: input.maklonFeePerUnit !== void 0 ? Math.max(0, Math.round(input.maklonFeePerUnit)) : source.maklonFeePerUnit,
      notes: input.notes !== void 0 ? input.notes.trim() || null : source.notes
    }).returning();
    const sourceLines = await tx.select().from(bomLines).where((0, import_drizzle_orm11.eq)(bomLines.bomId, source.id));
    const linesToInsert = Array.isArray(input.lines) && input.lines.length > 0 ? input.lines.map((l) => ({
      userId,
      companyId: companyId ?? source.companyId,
      bomId: created.id,
      componentId: l.componentId,
      qtyPerBatch: String(Math.max(1e-3, l.qtyPerBatch)),
      allowancePct: String(Math.max(0, Number(l.allowancePct || 0)).toFixed(2)),
      supplySource: l.supplySource,
      notes: l.notes?.trim() || null
    })) : sourceLines.map((l) => ({
      userId,
      companyId: companyId ?? l.companyId,
      bomId: created.id,
      componentId: l.componentId,
      qtyPerBatch: l.qtyPerBatch,
      allowancePct: l.allowancePct ?? "0.00",
      supplySource: l.supplySource,
      notes: l.notes ?? null
    }));
    if (linesToInsert.length > 0) {
      await tx.insert(bomLines).values(linesToInsert);
    }
    await writeAuditLog(tx, {
      companyId: companyId ?? source.companyId,
      userId: ctx?.actorUserId ?? userId,
      action: "create_bom_version",
      entityType: "bom",
      entityId: created.id,
      summary: `Membuat versi baru BOM ${created.code} ${created.version} dari ${source.version} (aktif=${activate})`,
      afterJson: JSON.stringify({
        sourceBomId: source.id,
        newBomId: created.id,
        version: created.version,
        isActive: created.isActive
      })
    });
    return created;
  });
}
async function activateBomVersion(userId, bomId, ctx) {
  const mcReady = isMultiCompanySchemaReady();
  const companyId = mcReady ? ctx?.companyId ?? null : null;
  if (!mcReady) {
    throw new Error("Aktivasi versi BOM memerlukan skema Multi-Company Step 4.");
  }
  return await db.transaction(async (tx) => {
    const [target] = await tx.select().from(boms).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(boms.id, bomId), (0, import_drizzle_orm11.eq)(boms.userId, userId))).limit(1);
    if (!target) throw new Error("Formula BOM tidak ditemukan.");
    const archiveCond = target.clientId ? (0, import_drizzle_orm11.and)(
      (0, import_drizzle_orm11.eq)(boms.userId, userId),
      (0, import_drizzle_orm11.eq)(boms.productId, target.productId),
      (0, import_drizzle_orm11.eq)(boms.clientId, target.clientId),
      (0, import_drizzle_orm11.eq)(boms.isActive, true)
    ) : (0, import_drizzle_orm11.and)(
      (0, import_drizzle_orm11.eq)(boms.userId, userId),
      (0, import_drizzle_orm11.eq)(boms.productId, target.productId),
      (0, import_drizzle_orm11.isNull)(boms.clientId),
      (0, import_drizzle_orm11.eq)(boms.isActive, true)
    );
    await tx.update(boms).set({ isActive: false, versionStatus: "archived" }).where(archiveCond);
    const [activated] = await tx.update(boms).set({
      isActive: true,
      versionStatus: "active",
      activatedAt: /* @__PURE__ */ new Date(),
      activatedByUserId: ctx?.actorUserId ?? userId
    }).where((0, import_drizzle_orm11.eq)(boms.id, target.id)).returning();
    await writeAuditLog(tx, {
      companyId: companyId ?? target.companyId,
      userId: ctx?.actorUserId ?? userId,
      action: "activate_bom_version",
      entityType: "bom",
      entityId: activated.id,
      summary: `Mengaktifkan versi BOM ${activated.code} (${activated.version})`
    });
    return activated;
  });
}
async function ensureIntercompanyPartnerPair(tx, userId, company) {
  const existingRows = await tx.select().from(partners).where(
    (0, import_drizzle_orm11.and)(
      (0, import_drizzle_orm11.eq)(partners.userId, userId),
      (0, import_drizzle_orm11.or)((0, import_drizzle_orm11.eq)(partners.linkedCompanyId, company.id), (0, import_drizzle_orm11.eq)(partners.name, company.legalName))
    )
  ).limit(1);
  if (existingRows[0]) {
    if (existingRows[0].linkedCompanyId !== company.id || !existingRows[0].isShared) {
      const [updated] = await tx.update(partners).set({
        linkedCompanyId: company.id,
        isShared: true,
        isTradingEntity: company.companyRole === "trading"
      }).where((0, import_drizzle_orm11.eq)(partners.id, existingRows[0].id)).returning();
      return updated;
    }
    return existingRows[0];
  }
  const [created] = await tx.insert(partners).values({
    userId,
    companyId: company.id,
    isShared: true,
    isTradingEntity: company.companyRole === "trading",
    linkedCompanyId: company.id,
    name: company.legalName,
    partnerType: "both",
    phone: company.phone || null,
    email: company.email || null,
    address: company.address || null,
    npwp: company.npwp || null,
    notes: `Mitra Intercompany otomatis (${company.code})`
  }).returning();
  return created;
}
async function resolveNormalizedSalesOrderLines(tx, userId, input, isTrading) {
  const rawLines = Array.isArray(input.lines) && input.lines.length > 0 ? input.lines : [
    {
      lineType: "product",
      bomId: input.bomId ?? null,
      productId: input.productId ?? null,
      qtyOrdered: input.qtyOrdered ?? 1,
      unitPrice: input.unitPrice ?? 0,
      taxRate: 0
    }
  ];
  const bomIds = Array.from(
    new Set(
      rawLines.map((l) => Number(l.bomId || 0)).filter((id) => Number.isInteger(id) && id > 0)
    )
  );
  const bomList = bomIds.length > 0 ? await tx.select().from(boms).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(boms.userId, userId), (0, import_drizzle_orm11.inArray)(boms.id, bomIds))) : [];
  const bomById = new Map(bomList.map((b) => [b.id, b]));
  const requestedProductIds = Array.from(
    new Set(
      [
        ...rawLines.map((l) => Number(l.productId || 0)),
        ...bomList.map((b) => b.productId)
      ].filter((id) => Number.isInteger(id) && id > 0)
    )
  );
  const prodList = requestedProductIds.length > 0 ? await tx.select().from(products).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(products.userId, userId), (0, import_drizzle_orm11.inArray)(products.id, requestedProductIds))) : [];
  const prodById = new Map(prodList.map((p) => [p.id, p]));
  const normalizedLines = [];
  for (let idx = 0; idx < rawLines.length; idx++) {
    const raw = rawLines[idx];
    const lineType = raw.lineType || "product";
    if (lineType !== "product") {
      const descText = String(raw.description || "").trim();
      if (!descText) continue;
      normalizedLines.push({
        lineOrder: idx + 1,
        lineType,
        productId: null,
        bomId: null,
        sourcePoLineId: null,
        requiresManufacturing: false,
        description: descText,
        uom: "Unit",
        qtyOrdered: "0.00",
        maklonFeePerUnit: 0,
        unitPrice: 0,
        taxRate: 0,
        subtotal: 0,
        scheduleTargetDate: null
      });
      continue;
    }
    const bom = raw.bomId ? bomById.get(Number(raw.bomId)) : void 0;
    if (raw.bomId && !bom) {
      throw new Error("Formula BoM pada baris order tidak ditemukan.");
    }
    const resolvedProductId = Number(raw.productId || bom?.productId || 0) || null;
    const prod = resolvedProductId ? prodById.get(resolvedProductId) : void 0;
    if (resolvedProductId && !prod) {
      throw new Error("Produk pada baris order tidak ditemukan.");
    }
    if (!resolvedProductId && !bom) {
      throw new Error("Setiap baris produk harus memilih Produk atau Formula BoM.");
    }
    const qty = Math.max(0.01, Number(raw.qtyOrdered || 1));
    const unitPrice = Math.max(
      0,
      Math.round(
        raw.unitPrice !== void 0 ? Number(raw.unitPrice) : prod?.salePrice ?? 0
      )
    );
    const taxRate = Math.max(0, Math.round(Number(raw.taxRate || 0)));
    const baseSubtotal = Math.round(qty * unitPrice);
    const taxAmount = Math.round(baseSubtotal * taxRate / 100);
    const subtotal = baseSubtotal + taxAmount;
    normalizedLines.push({
      lineOrder: idx + 1,
      lineType: "product",
      productId: resolvedProductId,
      bomId: bom ? bom.id : null,
      sourcePoLineId: raw.sourcePoLineId ?? null,
      requiresManufacturing: raw.requiresManufacturing ?? !isTrading,
      description: String(raw.description || prod?.name || `Formula ${bom?.code || ""}`).trim(),
      uom: String(raw.uom || prod?.uom || "Unit").trim() || "Unit",
      qtyOrdered: qty.toFixed(2),
      maklonFeePerUnit: raw.maklonFeePerUnit ?? bom?.maklonFeePerUnit ?? 0,
      unitPrice,
      taxRate,
      subtotal,
      scheduleTargetDate: raw.scheduleTargetDate ?? null
    });
  }
  const productLines = normalizedLines.filter((l) => l.lineType === "product");
  if (productLines.length === 0) {
    throw new Error("Sales Order wajib memiliki minimal 1 baris produk.");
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
    primaryUnitPrice: primaryLine.unitPrice
  };
}
async function createSalesOrder(userId, input, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const isTrading = ctx?.companyRole === "trading";
    return await db.transaction(async (tx) => {
      const [clientRow] = await tx.select({ id: partners.id }).from(partners).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(partners.id, input.clientId), (0, import_drizzle_orm11.eq)(partners.userId, userId))).limit(1);
      if (!clientRow) {
        throw new Error("Customer / Klien tidak ditemukan.");
      }
      const resolved = await resolveNormalizedSalesOrderLines(tx, userId, input, isTrading);
      let orderNumber;
      if (mcReady && companyId) {
        orderNumber = await getNextCompanySequence(tx, companyId, "SO");
      } else {
        const existingCount = await tx.select({ count: import_drizzle_orm11.sql`count(*)::int` }).from(salesOrders).where((0, import_drizzle_orm11.eq)(salesOrders.userId, userId));
        const nextNum = (existingCount[0]?.count || 0) + 1;
        orderNumber = `SO-2026-${String(nextNum).padStart(3, "0")}`;
      }
      const soScopeVal = isTrading ? "trading_customer_so" : "shi_maklon_service";
      const planningStatusVal = isTrading ? "not_applicable" : "not_started";
      const soValues = {
        userId,
        ...companyId ? { companyId } : {},
        orderNumber,
        clientId: input.clientId,
        ...mcReady && input.tradingPoRef ? { tradingPoRef: input.tradingPoRef.trim() } : {},
        ...mcReady && input.customerOrderRef ? { customerOrderRef: input.customerOrderRef.trim() } : {},
        ...mcReady ? {
          soScope: soScopeVal,
          planningStatus: planningStatusVal,
          expiryDate: input.expiryDate ?? null,
          paymentTerm: input.paymentTerm ?? null,
          shippingPolicy: input.shippingPolicy ?? "asap"
        } : {},
        productId: resolved.primaryProductId,
        bomId: resolved.primaryBomId,
        qtyOrdered: resolved.totalQty.toFixed(2),
        unitPrice: resolved.primaryUnitPrice,
        dpPercent: Math.min(100, Math.max(0, Math.round(input.dpPercent ?? 0))),
        dpPaid: false,
        totalAmount: resolved.totalAmount,
        state: "draft",
        orderDate: input.orderDate || todayDate3(),
        commitmentDate: input.commitmentDate || addDaysDate2(14),
        notes: stripDoQtyTag(input.notes?.trim())
      };
      const [so] = mcReady ? await tx.insert(salesOrders).values(soValues).returning() : (await tx.insert(salesOrders).values(soValues).returning(LEGACY_SALES_ORDER_COLS)).map(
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
            scheduleTargetDate: line.scheduleTargetDate
          }))
        );
      }
      await writeAuditLog(tx, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: "create_sales_order",
        entityType: "sales_order",
        entityId: so.id,
        summary: `Membuat Sales Order ${so.orderNumber} (${soScopeVal}) senilai Rp ${resolved.totalAmount.toLocaleString("id-ID")}`
      });
      return enrichSalesOrder(so);
    });
  } catch (error) {
    console.error("Database query failed in createSalesOrder:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal membuat Sales Order.",
      { cause: error }
    );
  }
}
async function updateDraftSalesOrder(userId, soId, input, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const isTrading = ctx?.companyRole === "trading";
    return await db.transaction(async (tx) => {
      const soScopeWhere = companyId ? (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(salesOrders.id, soId),
        (0, import_drizzle_orm11.eq)(salesOrders.userId, userId),
        (0, import_drizzle_orm11.eq)(salesOrders.companyId, companyId)
      ) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId));
      const [existing] = mcReady ? await tx.select().from(salesOrders).where(soScopeWhere) : (await tx.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScopeWhere)).map(
        normalizeLegacySalesOrder
      );
      if (!existing) throw new Error("Sales Order tidak ditemukan.");
      if (existing.state !== "draft") {
        throw new Error("Hanya penawaran berstatus Draft yang dapat diubah.");
      }
      const hasLinesPayload = Array.isArray(input.lines) && input.lines.length > 0;
      let nextProductId = existing.productId;
      let nextBomId = existing.bomId;
      let nextQty = Number(existing.qtyOrdered);
      let nextUnitPrice = existing.unitPrice;
      let nextTotalAmount = existing.totalAmount;
      let resolvedLinesToReplace = null;
      if (hasLinesPayload) {
        const resolved = await resolveNormalizedSalesOrderLines(
          tx,
          userId,
          { lines: input.lines },
          isTrading || existing.soScope === "trading_customer_so"
        );
        nextProductId = resolved.primaryProductId;
        nextBomId = resolved.primaryBomId;
        nextQty = resolved.totalQty;
        nextUnitPrice = resolved.primaryUnitPrice;
        nextTotalAmount = resolved.totalAmount;
        resolvedLinesToReplace = resolved.normalizedLines;
      } else {
        if (input.bomId && input.bomId !== existing.bomId) {
          const [bom] = mcReady ? await tx.select().from(boms).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(boms.id, input.bomId), (0, import_drizzle_orm11.eq)(boms.userId, userId))) : (await tx.select(LEGACY_BOM_COLS).from(boms).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(boms.id, input.bomId), (0, import_drizzle_orm11.eq)(boms.userId, userId)))).map(normalizeLegacyBom);
          if (!bom) throw new Error("Formula BoM tidak ditemukan.");
          nextBomId = bom.id;
          nextProductId = bom.productId;
        } else if (input.productId !== void 0 && input.productId !== existing.productId) {
          nextProductId = input.productId;
        }
        nextQty = input.qtyOrdered !== void 0 ? Math.max(0.01, Number(input.qtyOrdered)) : Number(existing.qtyOrdered);
        nextUnitPrice = input.unitPrice !== void 0 ? Math.max(0, Math.round(input.unitPrice)) : existing.unitPrice;
        nextTotalAmount = Math.round(nextQty * nextUnitPrice);
      }
      const soUpdateSet = {
        clientId: input.clientId ?? existing.clientId,
        bomId: nextBomId,
        productId: nextProductId,
        qtyOrdered: nextQty.toFixed(2),
        unitPrice: nextUnitPrice,
        dpPercent: input.dpPercent !== void 0 ? Math.min(100, Math.max(0, Math.round(input.dpPercent))) : existing.dpPercent,
        totalAmount: nextTotalAmount,
        orderDate: input.orderDate ?? existing.orderDate,
        commitmentDate: input.commitmentDate ?? existing.commitmentDate,
        ...mcReady ? {
          ...input.expiryDate !== void 0 ? { expiryDate: input.expiryDate } : {},
          ...input.paymentTerm !== void 0 ? { paymentTerm: input.paymentTerm } : {},
          ...input.shippingPolicy !== void 0 ? { shippingPolicy: input.shippingPolicy } : {},
          ...input.tradingPoRef !== void 0 ? { tradingPoRef: input.tradingPoRef?.trim() || null } : {},
          ...input.customerOrderRef !== void 0 ? { customerOrderRef: input.customerOrderRef?.trim() || null } : {}
        } : {},
        notes: input.notes !== void 0 ? stripDoQtyTag(input.notes.trim()) : existing.notes
      };
      const [updated] = mcReady ? await tx.update(salesOrders).set(soUpdateSet).where(soScopeWhere).returning() : (await tx.update(salesOrders).set(soUpdateSet).where(soScopeWhere).returning(LEGACY_SALES_ORDER_COLS)).map(normalizeLegacySalesOrder);
      if (mcReady && companyId && resolvedLinesToReplace) {
        await tx.delete(salesOrderLines).where((0, import_drizzle_orm11.eq)(salesOrderLines.salesOrderId, existing.id));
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
            scheduleTargetDate: line.scheduleTargetDate
          }))
        );
      }
      return enrichSalesOrder(updated);
    });
  } catch (error) {
    console.error("Database query failed in updateDraftSalesOrder:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal memperbarui penawaran.",
      { cause: error }
    );
  }
}
async function cancelSalesOrder(userId, soId, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const soScope = companyId ? (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId), (0, import_drizzle_orm11.eq)(salesOrders.companyId, companyId)) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId));
    const [existing] = mcReady ? await db.select().from(salesOrders).where(soScope) : (await db.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
      normalizeLegacySalesOrder
    );
    if (!existing) throw new Error("Sales Order tidak ditemukan.");
    if (DELIVERED_SO_STATES.has(existing.state)) {
      throw new Error("Order yang sudah dikirim atau difakturkan tidak dapat dibatalkan.");
    }
    if (LOCKED_SO_STATES2.has(existing.state)) {
      throw new Error("Order berstatus Locked. Klik Buka Kunci (Unlock) terlebih dahulu sebelum membatalkan.");
    }
    const [updated] = mcReady ? await db.update(salesOrders).set({ state: "cancelled" }).where(soScope).returning() : (await db.update(salesOrders).set({ state: "cancelled" }).where(soScope).returning(LEGACY_SALES_ORDER_COLS)).map(normalizeLegacySalesOrder);
    await writeAuditLog(db, {
      companyId,
      userId: ctx?.actorUserId ?? userId,
      action: "cancel_sales_order",
      entityType: "sales_order",
      entityId: updated.id,
      summary: `Membatalkan Sales Order ${updated.orderNumber}`
    });
    return enrichSalesOrder(updated);
  } catch (error) {
    console.error("Database query failed in cancelSalesOrder:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal membatalkan penawaran.",
      { cause: error }
    );
  }
}
var RM_VALID_LOCATIONS = /* @__PURE__ */ new Set([
  "WH-SHI/RM",
  "WH/Stock/Factory",
  "WH/Stock/Client-Consigned"
]);
async function getAvailableLotsForComponent(tx, userId, componentId, supplySource, clientId, ownerCompanyId, physicalCompanyId, lockForUpdate = true) {
  const mcReady = isMultiCompanySchemaReady();
  let lots;
  if (mcReady) {
    const q = tx.select().from(stockLots).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(stockLots.userId, userId),
        (0, import_drizzle_orm11.eq)(stockLots.productId, componentId),
        (0, import_drizzle_orm11.eq)(stockLots.qcStatus, "passed"),
        (0, import_drizzle_orm11.eq)(stockLots.stockStatus, "available")
      )
    ).orderBy(
      import_drizzle_orm11.sql`CASE WHEN ${stockLots.expiryDate} IS NULL OR ${stockLots.expiryDate} = '' THEN 1 ELSE 0 END ASC`,
      (0, import_drizzle_orm11.asc)(stockLots.expiryDate),
      (0, import_drizzle_orm11.asc)(stockLots.createdAt),
      (0, import_drizzle_orm11.asc)(stockLots.id)
    );
    lots = await (lockForUpdate ? q.for("update") : q);
  } else {
    const rows = await tx.select(LEGACY_STOCK_LOT_COLS).from(stockLots).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(stockLots.userId, userId),
        (0, import_drizzle_orm11.eq)(stockLots.productId, componentId),
        (0, import_drizzle_orm11.eq)(stockLots.qcStatus, "passed")
      )
    ).orderBy(
      import_drizzle_orm11.sql`CASE WHEN ${stockLots.expiryDate} IS NULL OR ${stockLots.expiryDate} = '' THEN 1 ELSE 0 END ASC`,
      (0, import_drizzle_orm11.asc)(stockLots.expiryDate),
      (0, import_drizzle_orm11.asc)(stockLots.createdAt),
      (0, import_drizzle_orm11.asc)(stockLots.id)
    );
    lots = rows.map(normalizeLegacyStockLot);
  }
  return lots.filter((lot) => {
    const avail = Number(lot.qtyOnHand) - Number(lot.qtyReserved);
    if (avail <= 0) return false;
    if (lot.qcStatus !== "passed") return false;
    if (mcReady && lot.stockStatus !== "available") return false;
    if (!RM_VALID_LOCATIONS.has(lot.warehouseLocation)) return false;
    if (physicalCompanyId && lot.physicalCompanyId && lot.physicalCompanyId !== physicalCompanyId) {
      return false;
    }
    if (mcReady && ownerCompanyId) {
      if (lot.ownerCompanyId !== ownerCompanyId) return false;
    }
    if (supplySource === "client_provided") {
      if (lot.warehouseLocation === "WH-SHI/RM") {
        return lot.ownerPartnerId === clientId || lot.ownerPartnerId === null;
      }
      return lot.warehouseLocation === "WH/Stock/Client-Consigned" && (lot.ownerPartnerId === clientId || lot.ownerPartnerId === null);
    }
    return lot.warehouseLocation === "WH-SHI/RM" || lot.warehouseLocation === "WH/Stock/Factory";
  });
}
async function reserveFromLots(tx, lots, qtyToReserve) {
  let remaining = qtyToReserve;
  let primaryLotId = null;
  let totalReserved = 0;
  const allocations = [];
  for (const lot of lots) {
    if (remaining <= 1e-4) break;
    const avail = Math.max(0, Number(lot.qtyOnHand) - Number(lot.qtyReserved));
    if (avail <= 0) continue;
    const take = Number(Math.min(avail, remaining).toFixed(3));
    const newReserved = Number(lot.qtyReserved) + take;
    await tx.update(stockLots).set({ qtyReserved: newReserved.toFixed(2) }).where((0, import_drizzle_orm11.eq)(stockLots.id, lot.id));
    if (primaryLotId === null) primaryLotId = lot.id;
    allocations.push({
      lotId: lot.id,
      lotNumber: lot.lotNumber,
      expiryDate: lot.expiryDate ?? null,
      fromLocation: lot.warehouseLocation,
      qty: take
    });
    totalReserved = Number((totalReserved + take).toFixed(3));
    remaining = Number((remaining - take).toFixed(3));
  }
  return { reserved: totalReserved, primaryLotId, allocations };
}
async function recalculateWaitingMosForProduct(tx, userId, componentId) {
  const mcReady = isMultiCompanySchemaReady();
  const shortageMoves = mcReady ? await tx.select().from(moMaterialMoves).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(moMaterialMoves.userId, userId), (0, import_drizzle_orm11.eq)(moMaterialMoves.componentId, componentId))) : (await tx.select(LEGACY_MO_MOVE_COLS).from(moMaterialMoves).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(moMaterialMoves.userId, userId), (0, import_drizzle_orm11.eq)(moMaterialMoves.componentId, componentId)))).map(normalizeLegacyMoMove);
  const affectedMoIds = /* @__PURE__ */ new Set();
  for (const move of shortageMoves) {
    if (move.status !== "shortage_pr" && move.status !== "shortage_po" && move.status !== "shortage_client") {
      continue;
    }
    const [mo] = mcReady ? await tx.select().from(manufacturingOrders).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(manufacturingOrders.id, move.moId), (0, import_drizzle_orm11.eq)(manufacturingOrders.userId, userId))) : (await tx.select(LEGACY_MO_COLS).from(manufacturingOrders).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(manufacturingOrders.id, move.moId), (0, import_drizzle_orm11.eq)(manufacturingOrders.userId, userId)))).map(normalizeLegacyMo);
    if (!mo || mo.stage !== "draft" && mo.stage !== "material_check") continue;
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
    if (neededNow <= 1e-3) {
      await tx.update(moMaterialMoves).set({ status: "ready" }).where((0, import_drizzle_orm11.eq)(moMaterialMoves.id, move.id));
      affectedMoIds.add(mo.id);
      continue;
    }
    if (totalAvail > 0) {
      const toReserve = Math.min(totalAvail, neededNow);
      const { primaryLotId, reserved, allocations } = await reserveFromLots(tx, lots, toReserve);
      const nextReserved = Number((alreadyReserved + reserved).toFixed(3));
      const fullyReady = nextReserved >= required - 1e-3;
      await tx.update(moMaterialMoves).set({
        qtyAvailable: String(nextReserved.toFixed(3)),
        ...mcReady ? { qtyReserved: nextReserved.toFixed(3) } : {},
        lotId: move.lotId || primaryLotId,
        status: fullyReady ? "ready" : move.status
      }).where((0, import_drizzle_orm11.eq)(moMaterialMoves.id, move.id));
      if (mcReady && mo.companyId && allocations.length > 0) {
        const pickNumber = await getNextCompanySequence(tx, mo.companyId, "PICK");
        const [newPick] = await tx.insert(componentPickingRequests).values({
          companyId: mo.companyId,
          pickNumber,
          salesOrderId: mo.salesOrderId,
          moId: mo.id,
          ownerCompanyId: mo.ownerCompanyId ?? mo.companyId,
          status: "waiting_warehouse",
          notes: `Picking tambahan setelah stok komponen tersedia (${mo.moNumber})`
        }).returning();
        await tx.insert(componentPickingLines).values(
          allocations.map((alloc) => ({
            pickingRequestId: newPick.id,
            componentId,
            lotId: alloc.lotId,
            lotNumber: alloc.lotNumber,
            expiryDate: alloc.expiryDate,
            fromLocation: alloc.fromLocation,
            toLocation: "WH-SHI/Production",
            qtyRequested: alloc.qty.toFixed(3),
            qtyPickedActual: "0.000",
            qtyReceivedProduction: "0.000"
          }))
        );
      }
      affectedMoIds.add(mo.id);
    }
  }
  for (const moId of affectedMoIds) {
    const moves = mcReady ? await tx.select().from(moMaterialMoves).where((0, import_drizzle_orm11.eq)(moMaterialMoves.moId, moId)) : (await tx.select(LEGACY_MO_MOVE_COLS).from(moMaterialMoves).where((0, import_drizzle_orm11.eq)(moMaterialMoves.moId, moId))).map(normalizeLegacyMoMove);
    const hasPrShortage = moves.some((m) => m.status === "shortage_pr" || m.status === "shortage_po");
    const hasClientShortage = moves.some((m) => m.status === "shortage_client");
    let materialStatus = mcReady ? "waiting_picking" : "ready";
    if (hasPrShortage && hasClientShortage) materialStatus = "waiting_both";
    else if (hasPrShortage) materialStatus = mcReady ? "waiting_pr" : "waiting_po";
    else if (hasClientShortage) materialStatus = "waiting_client_material";
    await tx.update(manufacturingOrders).set({ materialStatus }).where((0, import_drizzle_orm11.eq)(manufacturingOrders.id, moId));
  }
}
async function ensureAutoDraftMosForShiSo(tx, userId, so, ctx) {
  const mcReady = isMultiCompanySchemaReady();
  const shiCompanyId = so.companyId ?? ctx?.companyId ?? null;
  if (!mcReady || !shiCompanyId || so.soScope === "trading_customer_so") {
    return {
      salesOrder: so,
      manufacturingOrders: [],
      purchaseRequests: [],
      componentPickingRequests: []
    };
  }
  let trdCompanyId = so.tradingCompanyId ?? null;
  if (!trdCompanyId) {
    const [trdCo] = await tx.select({ id: companies.id }).from(companies).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(companies.workspaceOwnerId, userId), (0, import_drizzle_orm11.eq)(companies.companyRole, "trading"))).limit(1);
    trdCompanyId = trdCo?.id ?? null;
  }
  const soLines = await tx.select().from(salesOrderLines).where((0, import_drizzle_orm11.eq)(salesOrderLines.salesOrderId, so.id)).orderBy((0, import_drizzle_orm11.asc)(salesOrderLines.lineOrder), (0, import_drizzle_orm11.asc)(salesOrderLines.id));
  const mfgSoLines = soLines.filter(
    (l) => l.lineType === "product" && l.requiresManufacturing && l.productId
  );
  const existingMosForSo = await tx.select().from(manufacturingOrders).where(
    (0, import_drizzle_orm11.and)(
      (0, import_drizzle_orm11.eq)(manufacturingOrders.salesOrderId, so.id),
      import_drizzle_orm11.sql`${manufacturingOrders.stage} <> 'cancelled'`
    )
  );
  const targets = [];
  if (mfgSoLines.length > 0) {
    for (const line of mfgSoLines) {
      const hasAutoDraftForLine = existingMosForSo.some(
        (m) => m.autoCreatedFromSo && m.salesOrderLineId === line.id
      );
      if (hasAutoDraftForLine) continue;
      const alreadyScheduled = existingMosForSo.filter((m) => m.salesOrderLineId === line.id).reduce((sum, m) => sum + Number(m.qtyToProduce || 0), 0);
      const remaining = Number(Math.max(0, Number(line.qtyOrdered) - alreadyScheduled).toFixed(2));
      if (remaining > 1e-3 && line.productId) {
        targets.push({
          salesOrderLineId: line.id,
          productId: line.productId,
          bomId: line.bomId ?? so.bomId ?? null,
          qtyToProduce: remaining,
          scheduledDate: line.scheduleTargetDate || so.commitmentDate || addDaysDate2(2)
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
    if (!hasAutoDraftForHeader && remaining > 1e-3) {
      targets.push({
        salesOrderLineId: null,
        productId: so.productId,
        bomId: so.bomId ?? null,
        qtyToProduce: remaining,
        scheduledDate: so.commitmentDate || addDaysDate2(2)
      });
    }
  }
  if (targets.length === 0) {
    return {
      salesOrder: so,
      manufacturingOrders: [],
      purchaseRequests: [],
      componentPickingRequests: []
    };
  }
  const moCountRow = await tx.select({ count: import_drizzle_orm11.sql`count(*)::int` }).from(manufacturingOrders).where((0, import_drizzle_orm11.eq)(manufacturingOrders.userId, userId));
  let moSeq = (moCountRow[0]?.count || 0) + 1;
  const cmrCountRow = await tx.select({ count: import_drizzle_orm11.sql`count(*)::int` }).from(clientMaterialReceipts).where((0, import_drizzle_orm11.eq)(clientMaterialReceipts.userId, userId));
  let cmrSeq = (cmrCountRow[0]?.count || 0) + 1;
  const createdMos = [];
  const createdPrs = [];
  const createdPickings = [];
  for (const target of targets) {
    let bom;
    if (target.bomId) {
      const [foundBom] = await tx.select().from(boms).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(boms.id, target.bomId), (0, import_drizzle_orm11.eq)(boms.userId, userId)));
      if (foundBom && foundBom.productId === target.productId) {
        bom = foundBom;
      }
    }
    if (!bom) {
      const candidateBoms = await tx.select().from(boms).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(boms.userId, userId), (0, import_drizzle_orm11.eq)(boms.productId, target.productId))).orderBy((0, import_drizzle_orm11.desc)(boms.isActive), (0, import_drizzle_orm11.desc)(boms.id));
      bom = candidateBoms.find((b) => b.isActive) || candidateBoms[0];
    }
    if (!bom) {
      continue;
    }
    const [fgProduct] = await tx.select().from(products).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(products.id, target.productId), (0, import_drizzle_orm11.eq)(products.userId, userId)));
    const bomLineRows = await tx.select().from(bomLines).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(bomLines.bomId, bom.id), (0, import_drizzle_orm11.eq)(bomLines.userId, userId)));
    const moNumber = await getNextCompanySequence(tx, shiCompanyId, "MO");
    const skuSlug = (fgProduct?.sku || "HRB").split("-")[1] || fgProduct?.sku?.slice(0, 4) || "HRB";
    const batchLotNumber = `BATCH-${skuSlug}-${(/* @__PURE__ */ new Date()).toISOString().slice(2, 7).replace("-", "")}-${String(moSeq).padStart(2, "0")}-D1`;
    moSeq += 1;
    let insertedMo = null;
    try {
      insertedMo = await tx.transaction(async (sp) => {
        const [row] = await sp.insert(manufacturingOrders).values({
          userId,
          companyId: shiCompanyId,
          ownerCompanyId: trdCompanyId ?? shiCompanyId,
          moNumber,
          salesOrderId: so.id,
          salesOrderLineId: target.salesOrderLineId,
          splitSequence: 1,
          productId: target.productId,
          bomId: bom.id,
          bomVersionSnapshot: bom.version || "v1.0",
          bomBatchSizeSnapshot: bom.batchSize,
          clientId: so.clientId,
          qtyToProduce: target.qtyToProduce.toFixed(2),
          qtyProduced: "0.00",
          batchLotNumber,
          stage: "draft",
          materialStatus: "checking",
          autoCreatedFromSo: true,
          planningNotes: `Auto Draft MO dari konfirmasi SO ${so.orderNumber}`,
          qcNotes: `Formula ${bom.code} (${bom.version || "v1.0"}) \u2014 Owner Trading #${trdCompanyId ?? shiCompanyId}`,
          scheduledDate: target.scheduledDate
        }).returning();
        return row;
      });
    } catch (err) {
      const pgCode = err?.code || err?.cause?.code;
      if (pgCode === "23505") {
        continue;
      }
      throw err;
    }
    if (!insertedMo) continue;
    const scale = target.qtyToProduce / Math.max(1, Number(bom.batchSize));
    let hasPrShortage = false;
    let hasClientShortage = false;
    const pickingAllocations = [];
    for (const line of bomLineRows) {
      const allowanceFactor = 1 + Math.max(0, Number(line.allowancePct || 0)) / 100;
      const qtyRequired = Number((Number(line.qtyPerBatch) * scale * allowanceFactor).toFixed(3));
      const [comp] = await tx.select().from(products).where((0, import_drizzle_orm11.eq)(products.id, line.componentId));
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
        matchingLots.reduce((sum, lot) => sum + Math.max(0, Number(lot.qtyOnHand) - Number(lot.qtyReserved)), 0).toFixed(3)
      );
      const toReserve = Number(Math.min(totalAvailable, qtyRequired).toFixed(3));
      const { primaryLotId, reserved, allocations } = toReserve > 0 ? await reserveFromLots(tx, matchingLots, toReserve) : { primaryLotId: null, reserved: 0, allocations: [] };
      for (const alloc of allocations) {
        pickingAllocations.push({
          componentId: line.componentId,
          lotId: alloc.lotId,
          lotNumber: alloc.lotNumber,
          expiryDate: alloc.expiryDate,
          fromLocation: alloc.fromLocation,
          qty: alloc.qty
        });
      }
      const shortage = Number(Math.max(0, qtyRequired - reserved).toFixed(3));
      if (shortage <= 1e-3) {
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
          qtyConsumed: "0.000",
          lotId: primaryLotId,
          status: "ready"
        });
      } else if (line.supplySource === "client_provided") {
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
          qtyConsumed: "0.000",
          lotId: primaryLotId,
          status: "shortage_client"
        });
        await tx.insert(clientMaterialReceipts).values({
          userId,
          companyId: shiCompanyId,
          ownerCompanyId: trdCompanyId ?? shiCompanyId,
          receiptNumber: `CMR-2026-${String(cmrSeq++).padStart(3, "0")}`,
          clientId: so.clientId,
          sourceMoId: insertedMo.id,
          productId: line.componentId,
          qtyExpected: shortage.toFixed(2),
          qtyReceived: "0.00",
          lotNumber: null,
          expiryDate: null,
          state: "waiting_client"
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
          qtyConsumed: "0.000",
          lotId: primaryLotId,
          status: "shortage_pr"
        });
        const prNumber = await getNextCompanySequence(tx, shiCompanyId, "PR");
        const tradingBuyerId = trdCompanyId ?? shiCompanyId;
        const [prRow] = await tx.insert(purchaseRequests).values({
          userId,
          companyId: shiCompanyId,
          prNumber,
          componentId: line.componentId,
          componentName: comp?.name || `Komponen #${line.componentId}`,
          uom: comp?.uom || "Kg",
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
          approvalStatus: "pending_approval",
          notes: `Kekurangan bahan baku Draft MO ${moNumber} (${so.orderNumber})`
        }).returning();
        createdPrs.push(prRow);
      }
    }
    if (pickingAllocations.length > 0) {
      const pickNumber = await getNextCompanySequence(tx, shiCompanyId, "PICK");
      const [pickingReq] = await tx.insert(componentPickingRequests).values({
        companyId: shiCompanyId,
        pickNumber,
        salesOrderId: so.id,
        moId: insertedMo.id,
        ownerCompanyId: trdCompanyId ?? shiCompanyId,
        status: "waiting_warehouse",
        notes: `Picking komponen Draft MO ${moNumber} (FEFO/FIFO)`
      }).returning();
      await tx.insert(componentPickingLines).values(
        pickingAllocations.map((alloc) => ({
          pickingRequestId: pickingReq.id,
          componentId: alloc.componentId,
          lotId: alloc.lotId,
          lotNumber: alloc.lotNumber,
          expiryDate: alloc.expiryDate,
          fromLocation: alloc.fromLocation,
          toLocation: "WH-SHI/Production",
          qtyRequested: alloc.qty.toFixed(3),
          qtyPickedActual: "0.000",
          qtyReceivedProduction: "0.000"
        }))
      );
      createdPickings.push(pickingReq);
    }
    let materialStatus = pickingAllocations.length > 0 ? "waiting_picking" : "ready";
    if (hasPrShortage && hasClientShortage) materialStatus = "waiting_both";
    else if (hasPrShortage) materialStatus = "waiting_pr";
    else if (hasClientShortage) materialStatus = "waiting_client_material";
    const [finalMo] = await tx.update(manufacturingOrders).set({ materialStatus }).where((0, import_drizzle_orm11.eq)(manufacturingOrders.id, insertedMo.id)).returning();
    createdMos.push(finalMo);
  }
  let updatedSo = so;
  if (createdMos.length > 0) {
    const allActiveMosNow = [...existingMosForSo, ...createdMos];
    let allLinesCovered = true;
    if (mfgSoLines.length > 0) {
      for (const l of mfgSoLines) {
        const sumForLine = allActiveMosNow.filter((m) => m.salesOrderLineId === l.id).reduce((sum, m) => sum + Number(m.qtyToProduce || 0), 0);
        if (sumForLine + 0.01 < Number(l.qtyOrdered)) {
          allLinesCovered = false;
          break;
        }
      }
    } else {
      const totalPlanned = allActiveMosNow.reduce((sum, m) => sum + Number(m.qtyToProduce || 0), 0);
      allLinesCovered = totalPlanned + 0.01 >= Number(so.qtyOrdered);
    }
    const nextPlanningStatus = allLinesCovered ? "mo_created" : "partial_mo";
    const [refreshedSo] = await tx.update(salesOrders).set({ planningStatus: nextPlanningStatus }).where((0, import_drizzle_orm11.eq)(salesOrders.id, so.id)).returning();
    if (refreshedSo) updatedSo = refreshedSo;
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx?.actorUserId ?? userId,
      action: "auto_draft_mo_from_so",
      entityType: "sales_order",
      entityId: so.id,
      summary: `Auto-create ${createdMos.length} Draft MO (${createdMos.map((m) => m.moNumber).join(", ")}) saat konfirmasi SO ${so.orderNumber} (PR=${createdPrs.length}, Picking=${createdPickings.length})`,
      afterJson: JSON.stringify({
        salesOrderId: so.id,
        moIds: createdMos.map((m) => m.id),
        moNumbers: createdMos.map((m) => m.moNumber),
        prIds: createdPrs.map((p) => p.id),
        pickingIds: createdPickings.map((pk) => pk.id),
        planningStatus: nextPlanningStatus
      })
    });
  }
  return {
    salesOrder: updatedSo,
    manufacturingOrders: createdMos,
    purchaseRequests: createdPrs,
    componentPickingRequests: createdPickings
  };
}
async function confirmSalesOrder(userId, soId, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    return await db.transaction(async (tx) => {
      const soScopeWhere = companyId ? (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(salesOrders.id, soId),
        (0, import_drizzle_orm11.eq)(salesOrders.userId, userId),
        (0, import_drizzle_orm11.eq)(salesOrders.companyId, companyId)
      ) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId));
      const [so] = mcReady ? await tx.select().from(salesOrders).where(soScopeWhere) : (await tx.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScopeWhere)).map(
        normalizeLegacySalesOrder
      );
      if (!so) throw new Error("Sales Order tidak ditemukan.");
      if (so.state !== "draft") {
        throw new Error("Sales Order sudah dikonfirmasi sebelumnya.");
      }
      const nextPlanningStatus = so.soScope === "trading_customer_so" || ctx?.companyRole === "trading" ? "not_applicable" : "ready_for_mo";
      const [updatedSo] = mcReady ? await tx.update(salesOrders).set({
        state: "confirmed",
        planningStatus: nextPlanningStatus,
        notes: stripDoQtyTag(so.notes)
      }).where((0, import_drizzle_orm11.eq)(salesOrders.id, so.id)).returning() : (await tx.update(salesOrders).set({
        state: "confirmed",
        notes: stripDoQtyTag(so.notes)
      }).where((0, import_drizzle_orm11.eq)(salesOrders.id, so.id)).returning(LEGACY_SALES_ORDER_COLS)).map(normalizeLegacySalesOrder);
      if (mcReady && so.sourceIntercompanyPoId) {
        await tx.update(intercompanyTransactions).set({
          targetDocType: "sales_order",
          targetDocId: updatedSo.id,
          targetDocNumber: updatedSo.orderNumber,
          status: "so_confirmed"
        }).where(
          (0, import_drizzle_orm11.and)(
            (0, import_drizzle_orm11.eq)(intercompanyTransactions.sourceDocType, "purchase_order"),
            (0, import_drizzle_orm11.eq)(intercompanyTransactions.sourceDocId, so.sourceIntercompanyPoId)
          )
        );
      }
      const isShiMaklonSo = mcReady && so.soScope !== "trading_customer_so" && ctx?.companyRole !== "trading";
      const autoDraft = isShiMaklonSo ? await ensureAutoDraftMosForShiSo(tx, userId, updatedSo, ctx) : {
        salesOrder: updatedSo,
        manufacturingOrders: [],
        purchaseRequests: [],
        componentPickingRequests: []
      };
      await writeAuditLog(tx, {
        companyId: companyId ?? so.companyId ?? null,
        userId: ctx?.actorUserId ?? userId,
        action: "confirm_sales_order",
        entityType: "sales_order",
        entityId: so.id,
        summary: autoDraft.manufacturingOrders.length > 0 ? `Konfirmasi Sales Order ${so.orderNumber} + Auto-Draft ${autoDraft.manufacturingOrders.length} MO (${autoDraft.manufacturingOrders.map((m) => m.moNumber).join(", ")})` : `Konfirmasi Sales Order ${so.orderNumber} (status=confirmed)`,
        beforeJson: JSON.stringify({ state: so.state, planningStatus: so.planningStatus }),
        afterJson: JSON.stringify({
          state: "confirmed",
          planningStatus: autoDraft.salesOrder.planningStatus,
          soScope: so.soScope,
          autoDraftMoIds: autoDraft.manufacturingOrders.map((m) => m.id)
        })
      });
      return {
        salesOrder: enrichSalesOrder(autoDraft.salesOrder),
        manufacturingOrder: autoDraft.manufacturingOrders[0] ?? null,
        manufacturingOrders: autoDraft.manufacturingOrders,
        purchaseRequests: autoDraft.purchaseRequests,
        componentPickingRequests: autoDraft.componentPickingRequests
      };
    });
  } catch (error) {
    console.error("Database query failed in confirmSalesOrder:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal mengonfirmasi Sales Order.",
      { cause: error }
    );
  }
}
async function createManufacturingOrdersFromSalesOrder(userId, soId, input, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    if (mcReady && ctx?.companyRole === "trading") {
      throw new Error("Hanya PT SHI (manufacturer_maklon) yang dapat membuat Manufacturing Order.");
    }
    return await db.transaction(async (tx) => {
      const soScope = companyId ? (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId), (0, import_drizzle_orm11.eq)(salesOrders.companyId, companyId)) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId));
      const [so] = mcReady ? await tx.select().from(salesOrders).where(soScope) : (await tx.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
        normalizeLegacySalesOrder
      );
      if (!so) throw new Error("Sales Order tidak ditemukan.");
      if (so.soScope === "trading_customer_so") {
        throw new Error("Sales Order Customer Trading tidak langsung memicu MO. Buat PO Jasa Maklon ke PT SHI terlebih dahulu.");
      }
      if (so.state === "draft" || so.state === "cancelled") {
        throw new Error("Sales Order SHI harus dikonfirmasi (ready_for_mo) terlebih dahulu sebelum membuat MO.");
      }
      const soLines = mcReady ? await tx.select().from(salesOrderLines).where((0, import_drizzle_orm11.eq)(salesOrderLines.salesOrderId, so.id)).orderBy((0, import_drizzle_orm11.asc)(salesOrderLines.lineOrder), (0, import_drizzle_orm11.asc)(salesOrderLines.id)) : [];
      const mfgSoLines = soLines.filter(
        (l) => l.lineType === "product" && l.requiresManufacturing && l.productId
      );
      const existingMosForSo = mcReady ? await tx.select().from(manufacturingOrders).where(
        (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(manufacturingOrders.salesOrderId, so.id),
          import_drizzle_orm11.sql`${manufacturingOrders.stage} <> 'cancelled'`
        )
      ) : await tx.select(LEGACY_MO_COLS).from(manufacturingOrders).where((0, import_drizzle_orm11.eq)(manufacturingOrders.salesOrderId, so.id)).then((rows) => rows.map(normalizeLegacyMo));
      let trdCompanyId = so.tradingCompanyId ?? null;
      if (!trdCompanyId && mcReady && companyId) {
        const [trdCo] = await tx.select({ id: companies.id }).from(companies).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(companies.workspaceOwnerId, userId), (0, import_drizzle_orm11.eq)(companies.companyRole, "trading"))).limit(1);
        trdCompanyId = trdCo?.id ?? null;
      }
      const shiCompanyId = companyId ?? so.companyId ?? null;
      let plansToExecute = [];
      if (Array.isArray(input?.plans) && input.plans.length > 0) {
        plansToExecute = input.plans.filter(
          (p) => Array.isArray(p.batches) && p.batches.some((b) => Number(b.qtyToProduce) > 0)
        );
      } else if (mfgSoLines.length > 0) {
        for (const line of mfgSoLines) {
          const scheduledAlready = existingMosForSo.filter((m) => m.salesOrderLineId === line.id).reduce((sum, m) => sum + Number(m.qtyToProduce || 0), 0);
          const remaining = Number(Math.max(0, Number(line.qtyOrdered) - scheduledAlready).toFixed(2));
          if (remaining > 1e-3) {
            plansToExecute.push({
              salesOrderLineId: line.id,
              productId: line.productId,
              bomId: input?.bomId ?? line.bomId ?? so.bomId,
              batches: [
                {
                  qtyToProduce: input?.qtyToProduce && mfgSoLines.length === 1 ? Math.min(remaining, Number(input.qtyToProduce)) : remaining,
                  scheduledDate: input?.scheduledDate || line.scheduleTargetDate || addDaysDate2(2),
                  batchLotNumber: input?.batchLotNumber,
                  notes: input?.notes
                }
              ]
            });
          }
        }
      } else {
        const scheduledTotal = existingMosForSo.reduce(
          (sum, m) => sum + Number(m.qtyToProduce || 0),
          0
        );
        const remaining = Number(Math.max(0, Number(so.qtyOrdered) - scheduledTotal).toFixed(2));
        if (remaining > 1e-3 && so.productId) {
          plansToExecute = [
            {
              salesOrderLineId: null,
              productId: so.productId,
              bomId: input?.bomId ?? so.bomId,
              batches: [
                {
                  qtyToProduce: input?.qtyToProduce ? Math.min(remaining, Number(input.qtyToProduce)) : remaining,
                  scheduledDate: input?.scheduledDate || addDaysDate2(2),
                  batchLotNumber: input?.batchLotNumber,
                  notes: input?.notes
                }
              ]
            }
          ];
        }
      }
      if (plansToExecute.length === 0) {
        throw new Error(
          "Tidak ada item/kuantitas tersisa pada Sales Order untuk dibuatkan Manufacturing Order."
        );
      }
      const moCountRow = await tx.select({ count: import_drizzle_orm11.sql`count(*)::int` }).from(manufacturingOrders).where((0, import_drizzle_orm11.eq)(manufacturingOrders.userId, userId));
      let moSeq = (moCountRow[0]?.count || 0) + 1;
      const cmrCountRow = await tx.select({ count: import_drizzle_orm11.sql`count(*)::int` }).from(clientMaterialReceipts).where((0, import_drizzle_orm11.eq)(clientMaterialReceipts.userId, userId));
      let cmrSeq = (cmrCountRow[0]?.count || 0) + 1;
      const createdMos = [];
      const createdPrs = [];
      const createdPickings = [];
      for (const plan of plansToExecute) {
        const soLine = plan.salesOrderLineId ? soLines.find((l) => l.id === plan.salesOrderLineId) : void 0;
        const targetProductId = plan.productId ?? soLine?.productId ?? so.productId;
        if (!targetProductId) {
          throw new Error("Produk jadi pada baris Sales Order wajib dipilih.");
        }
        let targetBomId = plan.bomId ?? soLine?.bomId ?? so.bomId ?? null;
        let bom;
        if (targetBomId) {
          const [foundBom] = mcReady ? await tx.select().from(boms).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(boms.id, targetBomId), (0, import_drizzle_orm11.eq)(boms.userId, userId))) : (await tx.select(LEGACY_BOM_COLS).from(boms).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(boms.id, targetBomId), (0, import_drizzle_orm11.eq)(boms.userId, userId)))).map(normalizeLegacyBom);
          if (foundBom && foundBom.productId === targetProductId) {
            bom = foundBom;
          }
        }
        if (!bom) {
          const candidateBoms = mcReady ? await tx.select().from(boms).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(boms.userId, userId), (0, import_drizzle_orm11.eq)(boms.productId, targetProductId))).orderBy((0, import_drizzle_orm11.desc)(boms.isActive), (0, import_drizzle_orm11.desc)(boms.id)) : (await tx.select(LEGACY_BOM_COLS).from(boms).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(boms.userId, userId), (0, import_drizzle_orm11.eq)(boms.productId, targetProductId))).orderBy((0, import_drizzle_orm11.desc)(boms.id))).map(normalizeLegacyBom);
          bom = candidateBoms.find((b) => b.isActive) || candidateBoms[0];
        }
        if (!bom) {
          throw new Error(
            `Formula BoM aktif untuk produk #${targetProductId} belum tersedia. Buat atau aktifkan BoM terlebih dahulu.`
          );
        }
        targetBomId = bom.id;
        const [fgProduct] = mcReady ? await tx.select().from(products).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(products.id, targetProductId), (0, import_drizzle_orm11.eq)(products.userId, userId))) : (await tx.select(LEGACY_PRODUCT_COLS).from(products).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(products.id, targetProductId), (0, import_drizzle_orm11.eq)(products.userId, userId)))).map(normalizeLegacyProduct);
        const bomLineRows = mcReady ? await tx.select().from(bomLines).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(bomLines.bomId, bom.id), (0, import_drizzle_orm11.eq)(bomLines.userId, userId))) : (await tx.select(LEGACY_BOM_LINE_COLS).from(bomLines).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(bomLines.bomId, bom.id), (0, import_drizzle_orm11.eq)(bomLines.userId, userId)))).map(normalizeLegacyBomLine);
        if (soLine) {
          const alreadyScheduled = existingMosForSo.filter((m) => m.salesOrderLineId === soLine.id).reduce((sum, m) => sum + Number(m.qtyToProduce || 0), 0);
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
        const existingLineSplitCount = soLine ? existingMosForSo.filter((m) => m.salesOrderLineId === soLine.id).length : existingMosForSo.length;
        for (let batchIdx = 0; batchIdx < plan.batches.length; batchIdx++) {
          const batch = plan.batches[batchIdx];
          const qtyNum = Number(batch.qtyToProduce || 0);
          if (qtyNum <= 0) continue;
          const splitSeq = existingLineSplitCount + batchIdx + 1;
          const moNumber = mcReady && shiCompanyId ? await getNextCompanySequence(tx, shiCompanyId, "MO") : `MO-2026-${String(moSeq).padStart(3, "0")}`;
          const skuSlug = (fgProduct?.sku || "HRB").split("-")[1] || fgProduct?.sku?.slice(0, 4) || "HRB";
          const batchLotNumber = batch.batchLotNumber?.trim() || `BATCH-${skuSlug}-${(/* @__PURE__ */ new Date()).toISOString().slice(2, 7).replace("-", "")}-${String(moSeq).padStart(2, "0")}-B${splitSeq}`;
          moSeq += 1;
          const scheduledDate = batch.scheduledDate || soLine?.scheduleTargetDate || so.commitmentDate || addDaysDate2(2);
          const moValues = {
            userId,
            ...shiCompanyId ? {
              companyId: shiCompanyId,
              ownerCompanyId: trdCompanyId ?? shiCompanyId,
              salesOrderLineId: soLine?.id ?? null,
              splitSequence: splitSeq,
              bomVersionSnapshot: bom.version || "v1.0",
              bomBatchSizeSnapshot: bom.batchSize,
              planningNotes: batch.notes?.trim() || null
            } : {},
            moNumber,
            salesOrderId: so.id,
            productId: targetProductId,
            bomId: targetBomId,
            clientId: so.clientId,
            qtyToProduce: qtyNum.toFixed(2),
            qtyProduced: "0.00",
            batchLotNumber,
            stage: "material_check",
            materialStatus: "checking",
            qcNotes: `Formula ${bom.code} (${bom.version || "v1.0"}) \u2014 Owner Trading #${trdCompanyId ?? shiCompanyId ?? "-"}`,
            scheduledDate
          };
          const [mo] = mcReady ? await tx.insert(manufacturingOrders).values(moValues).returning() : (await tx.insert(manufacturingOrders).values(moValues).returning(LEGACY_MO_COLS)).map(normalizeLegacyMo);
          const scale = qtyNum / Math.max(1, Number(bom.batchSize));
          let hasPrShortage = false;
          let hasClientShortage = false;
          const pickingAllocations = [];
          for (const line of bomLineRows) {
            const allowanceFactor = 1 + Math.max(0, Number(line.allowancePct || 0)) / 100;
            const qtyRequired = Number(
              (Number(line.qtyPerBatch) * scale * allowanceFactor).toFixed(3)
            );
            const [comp] = mcReady ? await tx.select().from(products).where((0, import_drizzle_orm11.eq)(products.id, line.componentId)) : (await tx.select(LEGACY_PRODUCT_COLS).from(products).where((0, import_drizzle_orm11.eq)(products.id, line.componentId))).map(normalizeLegacyProduct);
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
              matchingLots.reduce(
                (sum, lot) => sum + Math.max(0, Number(lot.qtyOnHand) - Number(lot.qtyReserved)),
                0
              ).toFixed(3)
            );
            const toReserve = Number(Math.min(totalAvailable, qtyRequired).toFixed(3));
            const { primaryLotId, reserved, allocations } = toReserve > 0 ? await reserveFromLots(tx, matchingLots, toReserve) : { primaryLotId: null, reserved: 0, allocations: [] };
            for (const alloc of allocations) {
              pickingAllocations.push({
                componentId: line.componentId,
                lotId: alloc.lotId,
                lotNumber: alloc.lotNumber,
                expiryDate: alloc.expiryDate,
                fromLocation: alloc.fromLocation,
                qty: alloc.qty
              });
            }
            const shortage = Number(Math.max(0, qtyRequired - reserved).toFixed(3));
            if (shortage <= 1e-3) {
              await tx.insert(moMaterialMoves).values({
                userId,
                ...shiCompanyId ? {
                  companyId: shiCompanyId,
                  ownerCompanyId: trdCompanyId ?? shiCompanyId,
                  qtyReserved: reserved.toFixed(3)
                } : {},
                moId: mo.id,
                componentId: line.componentId,
                supplySource: line.supplySource,
                qtyRequired: qtyRequired.toFixed(3),
                qtyAvailable: totalAvailable.toFixed(3),
                qtyConsumed: "0.000",
                lotId: primaryLotId,
                status: "ready"
              });
            } else if (line.supplySource === "client_provided") {
              hasClientShortage = true;
              await tx.insert(moMaterialMoves).values({
                userId,
                ...shiCompanyId ? {
                  companyId: shiCompanyId,
                  ownerCompanyId: trdCompanyId ?? shiCompanyId,
                  qtyReserved: reserved.toFixed(3)
                } : {},
                moId: mo.id,
                componentId: line.componentId,
                supplySource: line.supplySource,
                qtyRequired: qtyRequired.toFixed(3),
                qtyAvailable: totalAvailable.toFixed(3),
                qtyConsumed: "0.000",
                lotId: primaryLotId,
                status: "shortage_client"
              });
              await tx.insert(clientMaterialReceipts).values({
                userId,
                ...shiCompanyId ? { companyId: shiCompanyId, ownerCompanyId: trdCompanyId ?? shiCompanyId } : {},
                receiptNumber: `CMR-2026-${String(cmrSeq++).padStart(3, "0")}`,
                clientId: so.clientId,
                sourceMoId: mo.id,
                productId: line.componentId,
                qtyExpected: shortage.toFixed(2),
                qtyReceived: "0.00",
                lotNumber: null,
                expiryDate: null,
                state: "waiting_client"
              });
            } else {
              hasPrShortage = true;
              await tx.insert(moMaterialMoves).values({
                userId,
                ...shiCompanyId ? {
                  companyId: shiCompanyId,
                  ownerCompanyId: trdCompanyId ?? shiCompanyId,
                  qtyReserved: reserved.toFixed(3)
                } : {},
                moId: mo.id,
                componentId: line.componentId,
                supplySource: line.supplySource,
                qtyRequired: qtyRequired.toFixed(3),
                qtyAvailable: totalAvailable.toFixed(3),
                qtyConsumed: "0.000",
                lotId: primaryLotId,
                status: mcReady ? "shortage_pr" : "shortage_po"
              });
              if (mcReady && shiCompanyId) {
                const prNumber = await getNextCompanySequence(tx, shiCompanyId, "PR");
                const tradingBuyerId = trdCompanyId ?? shiCompanyId;
                const [prRow] = await tx.insert(purchaseRequests).values({
                  userId,
                  companyId: shiCompanyId,
                  prNumber,
                  componentId: line.componentId,
                  componentName: comp?.name || `Komponen #${line.componentId}`,
                  uom: comp?.uom || "Kg",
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
                  approvalStatus: "pending_approval",
                  notes: `Kekurangan bahan baku ${moNumber} (${so.orderNumber})`
                }).returning();
                createdPrs.push(prRow);
              }
            }
          }
          if (mcReady && shiCompanyId && pickingAllocations.length > 0) {
            const pickNumber = await getNextCompanySequence(tx, shiCompanyId, "PICK");
            const [pickingReq] = await tx.insert(componentPickingRequests).values({
              companyId: shiCompanyId,
              pickNumber,
              salesOrderId: so.id,
              moId: mo.id,
              ownerCompanyId: trdCompanyId ?? shiCompanyId,
              status: "waiting_warehouse",
              notes: `Picking komponen ${moNumber} (FEFO/FIFO)`
            }).returning();
            await tx.insert(componentPickingLines).values(
              pickingAllocations.map((alloc) => ({
                pickingRequestId: pickingReq.id,
                componentId: alloc.componentId,
                lotId: alloc.lotId,
                lotNumber: alloc.lotNumber,
                expiryDate: alloc.expiryDate,
                fromLocation: alloc.fromLocation,
                toLocation: "WH-SHI/Production",
                qtyRequested: alloc.qty.toFixed(3),
                qtyPickedActual: "0.000",
                qtyReceivedProduction: "0.000"
              }))
            );
            createdPickings.push(pickingReq);
          }
          let materialStatus = mcReady && pickingAllocations.length > 0 ? "waiting_picking" : "ready";
          if (hasPrShortage && hasClientShortage) materialStatus = "waiting_both";
          else if (hasPrShortage) materialStatus = mcReady ? "waiting_pr" : "waiting_po";
          else if (hasClientShortage) materialStatus = "waiting_client_material";
          const [finalMo] = mcReady ? await tx.update(manufacturingOrders).set({ materialStatus }).where((0, import_drizzle_orm11.eq)(manufacturingOrders.id, mo.id)).returning() : (await tx.update(manufacturingOrders).set({ materialStatus }).where((0, import_drizzle_orm11.eq)(manufacturingOrders.id, mo.id)).returning(LEGACY_MO_COLS)).map(normalizeLegacyMo);
          createdMos.push(finalMo);
        }
      }
      const allActiveMosNow = [...existingMosForSo, ...createdMos];
      let allLinesCovered = true;
      if (mfgSoLines.length > 0) {
        for (const l of mfgSoLines) {
          const sumForLine = allActiveMosNow.filter((m) => m.salesOrderLineId === l.id).reduce((sum, m) => sum + Number(m.qtyToProduce || 0), 0);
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
      const nextPlanningStatus = allLinesCovered ? "mo_created" : "partial_mo";
      const [updatedSo] = mcReady ? await tx.update(salesOrders).set({
        state: "in_production",
        planningStatus: nextPlanningStatus,
        notes: stripDoQtyTag(so.notes)
      }).where((0, import_drizzle_orm11.eq)(salesOrders.id, so.id)).returning() : (await tx.update(salesOrders).set({ state: "in_production", notes: stripDoQtyTag(so.notes) }).where((0, import_drizzle_orm11.eq)(salesOrders.id, so.id)).returning(LEGACY_SALES_ORDER_COLS)).map(normalizeLegacySalesOrder);
      if (mcReady && so.sourceIntercompanyPoId) {
        await tx.update(intercompanyTransactions).set({ status: "in_production" }).where(
          (0, import_drizzle_orm11.and)(
            (0, import_drizzle_orm11.eq)(intercompanyTransactions.sourceDocType, "purchase_order"),
            (0, import_drizzle_orm11.eq)(intercompanyTransactions.sourceDocId, so.sourceIntercompanyPoId)
          )
        );
      }
      await writeAuditLog(tx, {
        companyId: shiCompanyId,
        userId: ctx?.actorUserId ?? userId,
        action: "create_mo_from_sales_order",
        entityType: "sales_order",
        entityId: so.id,
        summary: `Membuat ${createdMos.length} MO (${createdMos.map((m) => m.moNumber).join(", ")}) dari SO ${so.orderNumber} (PR=${createdPrs.length}, Picking=${createdPickings.length})`,
        afterJson: JSON.stringify({
          salesOrderId: so.id,
          moIds: createdMos.map((m) => m.id),
          moNumbers: createdMos.map((m) => m.moNumber),
          prIds: createdPrs.map((p) => p.id),
          pickingIds: createdPickings.map((pk) => pk.id),
          planningStatus: nextPlanningStatus
        })
      });
      return {
        salesOrder: enrichSalesOrder(updatedSo),
        manufacturingOrder: createdMos[0] ?? null,
        manufacturingOrders: createdMos,
        purchaseRequests: createdPrs,
        componentPickingRequests: createdPickings
      };
    });
  } catch (error) {
    console.error("Database query failed in createManufacturingOrdersFromSalesOrder:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal membuat Manufacturing Order dari Sales Order.",
      { cause: error }
    );
  }
}
async function confirmSalesOrderAndTriggerMto(userId, soId, ctx) {
  return createManufacturingOrdersFromSalesOrder(userId, soId, void 0, ctx);
}
async function unlockSalesOrder(userId, soId, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const soScope = companyId ? (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId), (0, import_drizzle_orm11.eq)(salesOrders.companyId, companyId)) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId));
    const [existing] = mcReady ? await db.select().from(salesOrders).where(soScope) : (await db.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
      normalizeLegacySalesOrder
    );
    if (!existing) throw new Error("Sales Order tidak ditemukan.");
    if (existing.state === "draft" || existing.state === "cancelled") {
      throw new Error("Hanya Sales Order yang sudah dikonfirmasi yang dapat dibuka kuncinya.");
    }
    const nextState = existing.state === "locked" ? "confirmed" : existing.state === "delivered" ? "delivered_unlocked" : existing.state === "invoiced" ? "invoiced_unlocked" : existing.state;
    const [updated] = mcReady ? await db.update(salesOrders).set({ state: nextState }).where(soScope).returning() : (await db.update(salesOrders).set({ state: nextState }).where(soScope).returning(LEGACY_SALES_ORDER_COLS)).map(normalizeLegacySalesOrder);
    await writeAuditLog(db, {
      companyId,
      userId: ctx?.actorUserId ?? userId,
      action: "unlock_sales_order",
      entityType: "sales_order",
      entityId: updated.id,
      summary: `Membuka kunci Sales Order ${updated.orderNumber} (${existing.state} -> ${updated.state})`,
      beforeJson: JSON.stringify({ state: existing.state }),
      afterJson: JSON.stringify({ state: updated.state })
    });
    return enrichSalesOrder(updated);
  } catch (error) {
    console.error("Database query failed in unlockSalesOrder:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal membuka kunci Sales Order.",
      { cause: error }
    );
  }
}
async function lockSalesOrder(userId, soId, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const soScope = companyId ? (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId), (0, import_drizzle_orm11.eq)(salesOrders.companyId, companyId)) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId));
    const [existing] = mcReady ? await db.select().from(salesOrders).where(soScope) : (await db.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
      normalizeLegacySalesOrder
    );
    if (!existing) throw new Error("Sales Order tidak ditemukan.");
    if (existing.state === "draft" || existing.state === "cancelled") {
      throw new Error("Konfirmasi Penawaran terlebih dahulu sebelum mengunci order.");
    }
    const nextState = existing.state === "confirmed" || existing.state === "in_production" || existing.state === "ready" ? "locked" : existing.state === "delivered_unlocked" ? "delivered" : existing.state === "invoiced_unlocked" ? "invoiced" : existing.state;
    const [updated] = mcReady ? await db.update(salesOrders).set({ state: nextState }).where(soScope).returning() : (await db.update(salesOrders).set({ state: nextState }).where(soScope).returning(LEGACY_SALES_ORDER_COLS)).map(normalizeLegacySalesOrder);
    await writeAuditLog(db, {
      companyId,
      userId: ctx?.actorUserId ?? userId,
      action: "lock_sales_order",
      entityType: "sales_order",
      entityId: updated.id,
      summary: `Mengunci Sales Order ${updated.orderNumber} (${existing.state} -> ${updated.state})`,
      beforeJson: JSON.stringify({ state: existing.state }),
      afterJson: JSON.stringify({ state: updated.state })
    });
    return enrichSalesOrder(updated);
  } catch (error) {
    console.error("Database query failed in lockSalesOrder:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal mengunci Sales Order.",
      { cause: error }
    );
  }
}
async function syncIntercompanyTxForMaklonPo(tx, po, actorUserId) {
  if (po.poScope !== "intercompany_maklon" || !po.intercompanyTargetCompanyId || !(po.buyerCompanyId ?? po.companyId)) {
    return null;
  }
  const sourceCompanyId = po.buyerCompanyId ?? po.companyId;
  const targetCompanyId = po.intercompanyTargetCompanyId;
  const nextStatus = po.state === "ordered" ? "po_ordered" : "po_sent";
  const [existingTx] = await tx.select().from(intercompanyTransactions).where(
    (0, import_drizzle_orm11.and)(
      (0, import_drizzle_orm11.eq)(intercompanyTransactions.sourceDocType, "purchase_order"),
      (0, import_drizzle_orm11.eq)(intercompanyTransactions.sourceDocId, po.id)
    )
  ).limit(1);
  if (existingTx) {
    const [updatedTx] = await tx.update(intercompanyTransactions).set({
      amount: po.totalCost,
      status: existingTx.targetDocId ? existingTx.status : nextStatus
    }).where((0, import_drizzle_orm11.eq)(intercompanyTransactions.id, existingTx.id)).returning();
    return updatedTx;
  }
  const icNumber = `IC-${(/* @__PURE__ */ new Date()).getFullYear()}-${String(Date.now()).slice(-6)}`;
  const [createdTx] = await tx.insert(intercompanyTransactions).values({
    icNumber,
    sourceCompanyId,
    targetCompanyId,
    sourceDocType: "purchase_order",
    sourceDocId: po.id,
    sourceDocNumber: po.poNumber,
    targetDocType: "sales_order",
    amount: po.totalCost,
    status: nextStatus
  }).returning();
  return createdTx;
}
async function updatePurchaseOrderState(userId, poId, nextState, ctx) {
  try {
    const validStates = ["rfq", "sent", "ordered", "received", "cancelled"];
    if (!validStates.includes(nextState)) {
      throw new Error("Status Purchase Order tidak valid.");
    }
    if (nextState === "received") {
      return await receivePurchaseOrder(userId, poId, ctx);
    }
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    return await db.transaction(async (tx) => {
      const poScopeWhere = companyId ? (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(purchaseOrders.id, poId),
        (0, import_drizzle_orm11.eq)(purchaseOrders.userId, userId),
        (0, import_drizzle_orm11.or)(
          (0, import_drizzle_orm11.eq)(purchaseOrders.companyId, companyId),
          (0, import_drizzle_orm11.eq)(purchaseOrders.buyerCompanyId, companyId),
          (0, import_drizzle_orm11.eq)(purchaseOrders.physicalCompanyId, companyId),
          (0, import_drizzle_orm11.eq)(purchaseOrders.createdByCompanyId, companyId),
          (0, import_drizzle_orm11.eq)(purchaseOrders.intercompanyTargetCompanyId, companyId)
        )
      ) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(purchaseOrders.id, poId), (0, import_drizzle_orm11.eq)(purchaseOrders.userId, userId));
      const [existing] = mcReady ? await tx.select().from(purchaseOrders).where(poScopeWhere) : (await tx.select(LEGACY_PO_COLS).from(purchaseOrders).where(poScopeWhere)).map(
        normalizeLegacyPo
      );
      if (!existing) throw new Error("Purchase Order tidak ditemukan.");
      if (existing.poScope === "intercompany_maklon" && ctx?.companyRole === "manufacturer_maklon") {
        throw new Error(
          "PO Jasa Maklon dari Trading hanya dapat dibaca oleh PT SHI; ubah status di company Trading."
        );
      }
      const [po] = mcReady ? await tx.update(purchaseOrders).set({ state: nextState }).where((0, import_drizzle_orm11.eq)(purchaseOrders.id, existing.id)).returning() : (await tx.update(purchaseOrders).set({ state: nextState }).where((0, import_drizzle_orm11.eq)(purchaseOrders.id, existing.id)).returning(LEGACY_PO_COLS)).map(normalizeLegacyPo);
      if (mcReady && po.poScope === "intercompany_maklon" && (nextState === "sent" || nextState === "ordered")) {
        await syncIntercompanyTxForMaklonPo(tx, po, ctx?.actorUserId ?? userId);
      }
      await writeAuditLog(tx, {
        companyId: companyId ?? po.companyId ?? null,
        userId: ctx?.actorUserId ?? userId,
        action: nextState === "ordered" ? "confirm_po" : nextState === "sent" ? "send_po" : nextState === "cancelled" ? "cancel_po" : "update_po_state",
        entityType: "purchase_order",
        entityId: po.id,
        summary: `Mengubah status PO ${po.poNumber} menjadi ${nextState}`,
        afterJson: JSON.stringify({
          poNumber: po.poNumber,
          state: nextState,
          poScope: po.poScope,
          buyerCompanyId: po.buyerCompanyId ?? null
        })
      });
      return po;
    });
  } catch (error) {
    console.error("Database query failed in updatePurchaseOrderState:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal memperbarui status Purchase Order.",
      { cause: error }
    );
  }
}
async function receivePurchaseOrder(userId, poId, ctx) {
  const res = await createGoodsReceipt(
    userId,
    {
      poId,
      createQcForm: true,
      notes: "Penerimaan PO masuk lokasi Karantina (wajib QC Incoming sebelum tersedia)"
    },
    ctx
  );
  return res.purchaseOrder;
}
async function receiveClientMaterial(userId, receiptId, input, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    return await db.transaction(async (tx) => {
      const cmrScope = companyId ? (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(clientMaterialReceipts.id, receiptId),
        (0, import_drizzle_orm11.eq)(clientMaterialReceipts.userId, userId),
        (0, import_drizzle_orm11.or)(
          (0, import_drizzle_orm11.eq)(clientMaterialReceipts.companyId, companyId),
          (0, import_drizzle_orm11.eq)(clientMaterialReceipts.ownerCompanyId, companyId)
        )
      ) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(clientMaterialReceipts.id, receiptId), (0, import_drizzle_orm11.eq)(clientMaterialReceipts.userId, userId));
      const [cmr] = mcReady ? await tx.select().from(clientMaterialReceipts).where(cmrScope) : (await tx.select(LEGACY_CMR_COLS).from(clientMaterialReceipts).where(cmrScope)).map(
        normalizeLegacyCmr
      );
      if (!cmr) throw new Error("Penerimaan bahan titipan klien tidak ditemukan.");
      if (cmr.state === "received") return cmr;
      const lotNumber = input?.lotNumber?.trim() || `CLI-${Date.now().toString().slice(-6)}`;
      const expiryDate = input?.expiryDate || addYearsDate(2);
      const [updatedCmr] = mcReady ? await tx.update(clientMaterialReceipts).set({
        state: "received",
        qtyReceived: cmr.qtyExpected,
        lotNumber,
        expiryDate
      }).where((0, import_drizzle_orm11.eq)(clientMaterialReceipts.id, cmr.id)).returning() : (await tx.update(clientMaterialReceipts).set({
        state: "received",
        qtyReceived: cmr.qtyExpected,
        lotNumber,
        expiryDate
      }).where((0, import_drizzle_orm11.eq)(clientMaterialReceipts.id, cmr.id)).returning(LEGACY_CMR_COLS)).map(normalizeLegacyCmr);
      await tx.insert(stockLots).values({
        userId,
        ...companyId ? {
          companyId: cmr.companyId ?? companyId,
          physicalCompanyId: cmr.companyId ?? companyId,
          ownerCompanyId: cmr.ownerCompanyId ?? companyId,
          ownershipType: "customer_owned"
        } : {},
        productId: cmr.productId,
        lotNumber,
        warehouseLocation: "WH/Stock/Client-Consigned",
        ownerPartnerId: cmr.clientId,
        qtyOnHand: cmr.qtyExpected,
        qtyReserved: "0.00",
        expiryDate,
        qcStatus: "passed"
      });
      await recalculateWaitingMosForProduct(tx, userId, cmr.productId);
      await writeAuditLog(tx, {
        companyId: cmr.companyId ?? companyId,
        userId: ctx?.actorUserId ?? userId,
        action: "receive_client_material",
        entityType: "client_material_receipt",
        entityId: cmr.id,
        summary: `Menerima bahan titipan klien ${cmr.receiptNumber} (${cmr.qtyExpected} unit, lot ${lotNumber})`,
        afterJson: JSON.stringify({
          receiptNumber: cmr.receiptNumber,
          lotNumber,
          qtyReceived: cmr.qtyExpected
        })
      });
      return updatedCmr;
    });
  } catch (error) {
    console.error("Database query failed in receiveClientMaterial:", error);
    throw new Error("Gagal memproses penerimaan bahan titipan klien.", { cause: error });
  }
}
async function scheduleManufacturingOrder(userId, moId, input, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    if (!mcReady || !ctx?.companyId) {
      throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
    }
    const shiCompanyId = ctx.companyId;
    if (ctx.companyRole === "trading") {
      throw new Error("Hanya PPIC PT SHI (manufacturer_maklon) yang dapat menjadwalkan MO.");
    }
    return await db.transaction(async (tx) => {
      const [mo] = await tx.select().from(manufacturingOrders).where(
        (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(manufacturingOrders.id, moId),
          (0, import_drizzle_orm11.eq)(manufacturingOrders.userId, userId),
          (0, import_drizzle_orm11.eq)(manufacturingOrders.companyId, shiCompanyId)
        )
      ).for("update");
      if (!mo) throw new Error("Manufacturing Order tidak ditemukan.");
      if (mo.stage === "cancelled" || mo.stage === "done") {
        throw new Error(`MO ${mo.moNumber} berstatus "${mo.stage}" dan tidak dapat dijadwalkan ulang.`);
      }
      if (mo.stage !== "draft" && mo.stage !== "material_check") {
        throw new Error(
          `MO ${mo.moNumber} sudah berjalan (${mo.stage}). Penjadwalan PPIC hanya untuk tahap Draft atau Cek Bahan.`
        );
      }
      const nextStage = input.confirmSchedule && mo.stage === "draft" ? "material_check" : mo.stage;
      const nextDate = input.scheduledDate?.trim() || mo.scheduledDate;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
        throw new Error("Format tanggal jadwal produksi harus YYYY-MM-DD.");
      }
      const [updated] = await tx.update(manufacturingOrders).set({
        scheduledDate: nextDate,
        ...input.planningNotes !== void 0 ? { planningNotes: input.planningNotes?.trim() || null } : {},
        ...input.batchLotNumber && input.batchLotNumber.trim() ? { batchLotNumber: input.batchLotNumber.trim() } : {},
        stage: nextStage
      }).where((0, import_drizzle_orm11.eq)(manufacturingOrders.id, mo.id)).returning();
      await writeAuditLog(tx, {
        companyId: shiCompanyId,
        userId: ctx.actorUserId ?? userId,
        action: "schedule_mo",
        entityType: "manufacturing_order",
        entityId: mo.id,
        summary: `PPIC menjadwalkan MO ${mo.moNumber} pada ${nextDate}${nextStage !== mo.stage ? ` (${mo.stage} -> ${nextStage})` : ""} [materialStatus=${mo.materialStatus}]`,
        beforeJson: JSON.stringify({
          stage: mo.stage,
          scheduledDate: mo.scheduledDate,
          planningNotes: mo.planningNotes,
          materialStatus: mo.materialStatus
        }),
        afterJson: JSON.stringify({
          stage: nextStage,
          scheduledDate: nextDate,
          planningNotes: updated.planningNotes,
          materialStatus: updated.materialStatus
        })
      });
      return updated;
    });
  } catch (error) {
    console.error("Database query failed in scheduleManufacturingOrder:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal menjadwalkan Manufacturing Order.",
      { cause: error }
    );
  }
}
async function advanceManufacturingStage(userId, moId, nextStage, qcNotes, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    return await db.transaction(async (tx) => {
      const moScope = companyId ? (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(manufacturingOrders.id, moId),
        (0, import_drizzle_orm11.eq)(manufacturingOrders.userId, userId),
        (0, import_drizzle_orm11.eq)(manufacturingOrders.companyId, companyId)
      ) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(manufacturingOrders.id, moId), (0, import_drizzle_orm11.eq)(manufacturingOrders.userId, userId));
      const [mo] = mcReady ? await tx.select().from(manufacturingOrders).where(moScope) : (await tx.select(LEGACY_MO_COLS).from(manufacturingOrders).where(moScope)).map(
        normalizeLegacyMo
      );
      if (!mo) throw new Error("Manufacturing Order tidak ditemukan.");
      if (mo.stage === "cancelled") {
        throw new Error("Manufacturing Order sudah dibatalkan.");
      }
      if (mcReady && nextStage === "done") {
        throw new Error(
          "Tahap Selesai (done) & masuk stok Barang Jadi wajib melalui Input Output Aktual, Validasi Leader Produksi, dan Terima FG oleh Gudang."
        );
      }
      if (mo.stage === "draft" && nextStage !== "material_check" && nextStage !== "draft") {
        throw new Error(
          "MO berstatus Draft wajib dikonfirmasi jadwalnya oleh PPIC ke tahap Cek Bahan sebelum produksi dimulai."
        );
      }
      const moves = mcReady ? await tx.select().from(moMaterialMoves).where((0, import_drizzle_orm11.eq)(moMaterialMoves.moId, mo.id)) : (await tx.select(LEGACY_MO_MOVE_COLS).from(moMaterialMoves).where((0, import_drizzle_orm11.eq)(moMaterialMoves.moId, mo.id))).map(normalizeLegacyMoMove);
      if (mo.stage === "material_check" && nextStage !== "material_check") {
        const hasShortage = moves.some(
          (m) => m.status === "shortage_pr" || m.status === "shortage_po" || m.status === "shortage_client"
        );
        if (hasShortage) {
          throw new Error(
            "Bahan baku masih kurang (PR/Titipan Klien belum terpenuhi). Selesaikan pengadaan dan picking bahan terlebih dahulu."
          );
        }
        if (mcReady && moves.length > 0) {
          const pickings = await tx.select().from(componentPickingRequests).where(
            (0, import_drizzle_orm11.and)(
              (0, import_drizzle_orm11.eq)(componentPickingRequests.moId, mo.id),
              import_drizzle_orm11.sql`${componentPickingRequests.status} <> 'cancelled'`
            )
          );
          if (pickings.length === 0) {
            throw new Error(
              "Component Picking Request belum dibuat. Buat dan proses picking komponen dari Gudang terlebih dahulu."
            );
          }
          const hasProductionReceipt = pickings.some(
            (p) => p.status === "received_by_production" || p.status === "done"
          );
          const hasPendingPicking = pickings.some(
            (p) => p.status === "waiting_warehouse" || p.status === "partially_picked" || p.status === "picked_by_warehouse"
          );
          if (!hasProductionReceipt || hasPendingPicking) {
            throw new Error(
              "Gudang wajib menyelesaikan picking komponen (WH-SHI/RM -> WH-SHI/Production) dan Produksi wajib mengonfirmasi penerimaan komponen sebelum produksi dimulai."
            );
          }
        }
      }
      if (mcReady && nextStage === "qc_passed") {
        const validatedOutputs = await tx.select().from(productionOutputs).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(productionOutputs.moId, mo.id), (0, import_drizzle_orm11.eq)(productionOutputs.status, "validated"))).limit(1);
        if (validatedOutputs.length === 0) {
          throw new Error(
            "Tahap Lolos QC / Validasi Selesai MO harus diproses melalui Validasi Leader Produksi."
          );
        }
      }
      const updateValues = {
        stage: nextStage,
        ...qcNotes !== void 0 ? { qcNotes } : {}
      };
      const [updatedMo] = mcReady ? await tx.update(manufacturingOrders).set(updateValues).where((0, import_drizzle_orm11.eq)(manufacturingOrders.id, mo.id)).returning() : (await tx.update(manufacturingOrders).set(updateValues).where((0, import_drizzle_orm11.eq)(manufacturingOrders.id, mo.id)).returning(LEGACY_MO_COLS)).map(normalizeLegacyMo);
      await writeAuditLog(tx, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: "advance_mo_stage",
        entityType: "manufacturing_order",
        entityId: mo.id,
        summary: `Memajukan tahap MO ${mo.moNumber} ke ${nextStage}`
      });
      return updatedMo;
    });
  } catch (error) {
    console.error("Database query failed in advanceManufacturingStage:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal memperbarui tahap produksi.",
      { cause: error }
    );
  }
}
async function deliverSalesOrder(userId, soId, qtyDeliveredInput, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    return await db.transaction(async (tx) => {
      const soScope = companyId ? (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId), (0, import_drizzle_orm11.eq)(salesOrders.companyId, companyId)) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId));
      const [so] = mcReady ? await tx.select().from(salesOrders).where(soScope) : (await tx.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
        normalizeLegacySalesOrder
      );
      if (!so) throw new Error("Sales Order tidak ditemukan.");
      if (so.state === "draft" || so.state === "cancelled") {
        throw new Error("Penawaran belum dikonfirmasi atau sudah dibatalkan.");
      }
      if (mcReady) {
        const [existingIntDo] = await tx.select({ id: internalWarehouseDos.id, doNumber: internalWarehouseDos.doNumber }).from(internalWarehouseDos).where(
          (0, import_drizzle_orm11.and)(
            (0, import_drizzle_orm11.or)(
              (0, import_drizzle_orm11.eq)(internalWarehouseDos.salesOrderId, so.id),
              (0, import_drizzle_orm11.eq)(internalWarehouseDos.tradingSalesOrderId, so.id)
            ),
            import_drizzle_orm11.sql`${internalWarehouseDos.status} <> 'cancelled'`
          )
        ).limit(1);
        if (existingIntDo) {
          throw new Error(
            `Order ${so.orderNumber} sudah menggunakan alur DO 2-Layer (${existingIntDo.doNumber}). Validasi pengiriman melalui antrean Internal DO / Surat Jalan Customer.`
          );
        }
      }
      const enriched = enrichSalesOrder(so);
      const orderedQty = Number(so.qtyOrdered);
      const prevDelivered = Number(enriched.qtyDelivered || 0);
      const targetDelivered = qtyDeliveredInput !== void 0 && Number.isFinite(qtyDeliveredInput) && qtyDeliveredInput > 0 ? Math.min(orderedQty, Number(qtyDeliveredInput)) : orderedQty;
      const shipDelta = Math.max(0, targetDelivered - prevDelivered);
      const isTradingCustomerDo = ctx?.companyRole === "trading";
      if (shipDelta > 0 && !isTradingCustomerDo && so.productId) {
        const fgWhere = mcReady ? (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(stockLots.userId, userId),
          (0, import_drizzle_orm11.eq)(stockLots.productId, so.productId),
          (0, import_drizzle_orm11.inArray)(stockLots.warehouseLocation, ["WH-SHI/FG", "WH/Finished-Goods"]),
          (0, import_drizzle_orm11.eq)(stockLots.stockStatus, "available"),
          (0, import_drizzle_orm11.eq)(stockLots.qcStatus, "passed")
        ) : (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(stockLots.userId, userId),
          (0, import_drizzle_orm11.eq)(stockLots.productId, so.productId),
          (0, import_drizzle_orm11.inArray)(stockLots.warehouseLocation, ["WH-SHI/FG", "WH/Finished-Goods"])
        );
        const fgLots = mcReady ? await tx.select().from(stockLots).where(fgWhere).orderBy((0, import_drizzle_orm11.asc)(import_drizzle_orm11.sql`COALESCE(${stockLots.expiryDate}, '9999-12-31')`), (0, import_drizzle_orm11.asc)(stockLots.id)) : (await tx.select(LEGACY_STOCK_LOT_COLS).from(stockLots).where(fgWhere)).map(
          normalizeLegacyStockLot
        );
        let remainingToShip = shipDelta;
        for (const lot of fgLots) {
          if (remainingToShip <= 0) break;
          const onHand = Number(lot.qtyOnHand);
          if (onHand <= 0) continue;
          const take = Math.min(onHand, remainingToShip);
          await tx.update(stockLots).set({ qtyOnHand: (onHand - take).toFixed(2) }).where((0, import_drizzle_orm11.eq)(stockLots.id, lot.id));
          if (mcReady && companyId) {
            await tx.insert(stockMoves).values({
              companyId,
              physicalCompanyId: lot.physicalCompanyId ?? companyId,
              ownerCompanyId: lot.ownerCompanyId ?? so.tradingCompanyId ?? companyId,
              productId: so.productId,
              lotId: lot.id,
              fromLocation: lot.warehouseLocation || "WH-SHI/FG",
              toLocation: "Partner Locations/Customers",
              qty: take.toFixed(3),
              stockStatus: "available",
              sourceDocType: "internal_do",
              sourceDocId: so.id,
              sourceDocNumber: so.orderNumber,
              actorUserId: ctx?.actorUserId ?? userId,
              notes: `Pengiriman DO ${so.orderNumber} lot ${lot.lotNumber}`
            });
          }
          remainingToShip -= take;
        }
      }
      const nextState = so.state === "invoiced" || so.state === "invoiced_unlocked" ? so.state : LOCKED_SO_STATES2.has(so.state) ? "delivered" : "delivered_unlocked";
      const [updatedSo] = mcReady ? await tx.update(salesOrders).set({
        state: nextState,
        notes: attachDoQtyNote(so.notes, targetDelivered)
      }).where((0, import_drizzle_orm11.eq)(salesOrders.id, so.id)).returning() : (await tx.update(salesOrders).set({
        state: nextState,
        notes: attachDoQtyNote(so.notes, targetDelivered)
      }).where((0, import_drizzle_orm11.eq)(salesOrders.id, so.id)).returning(LEGACY_SALES_ORDER_COLS)).map(normalizeLegacySalesOrder);
      await writeAuditLog(tx, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: isTradingCustomerDo ? "validate_customer_do_trading" : "deliver_sales_order",
        entityType: "sales_order",
        entityId: so.id,
        summary: isTradingCustomerDo ? `Validasi Surat Jalan Customer Trading untuk ${so.orderNumber} (${targetDelivered} unit, stock_impact=none)` : `Validasi pengiriman DO Internal Gudang SHI untuk ${so.orderNumber} (${targetDelivered} unit)`,
        afterJson: JSON.stringify({
          orderNumber: so.orderNumber,
          qtyDelivered: targetDelivered,
          stockImpact: isTradingCustomerDo ? "none" : "physical_deduct"
        })
      });
      return enrichSalesOrder(updatedSo);
    });
  } catch (error) {
    console.error("Database query failed in deliverSalesOrder:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal memvalidasi pengiriman barang jadi.",
      { cause: error }
    );
  }
}
async function updateInvoiceState(userId, invoiceId, state, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const invScope = companyId ? (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(invoices.id, invoiceId), (0, import_drizzle_orm11.eq)(invoices.userId, userId), (0, import_drizzle_orm11.eq)(invoices.companyId, companyId)) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(invoices.id, invoiceId), (0, import_drizzle_orm11.eq)(invoices.userId, userId));
    if (mcReady && companyId && (state === "posted" || state === "paid" || state === "cancelled")) {
      const [existingInv] = await db.select({
        id: invoices.id,
        moveType: invoices.moveType,
        state: invoices.state,
        journalEntryId: invoices.journalEntryId
      }).from(invoices).where(invScope).limit(1);
      if (existingInv && (state === "posted" || state === "paid")) {
        if (existingInv.moveType === "out_invoice") {
          const { postStep6Invoice: postStep6Invoice2, payStep6Invoice: payStep6Invoice2 } = await Promise.resolve().then(() => (init_step6(), step6_exports));
          if (state === "posted" && existingInv.state === "draft") {
            return await postStep6Invoice2(userId, invoiceId, ctx);
          }
          if (state === "paid" && existingInv.state === "posted") {
            const paidRes = await payStep6Invoice2(userId, invoiceId, void 0, ctx);
            return paidRes.invoice;
          }
        } else {
          const { postInvoiceWithJournal: postInvoiceWithJournal2, registerInvoicePayment: registerInvoicePayment2 } = await Promise.resolve().then(() => (init_step7(), step7_exports));
          if (state === "posted" && existingInv.state === "draft") {
            const res = await postInvoiceWithJournal2(userId, invoiceId, ctx);
            return res.invoice;
          }
          if (state === "paid" && existingInv.state === "posted") {
            const paidRes = await registerInvoicePayment2(userId, invoiceId, void 0, ctx);
            return paidRes.invoice;
          }
        }
      }
      if (existingInv && state === "cancelled" && existingInv.state === "posted" && existingInv.journalEntryId) {
        const { reverseJournalEntry: reverseJournalEntry2 } = await Promise.resolve().then(() => (init_step7(), step7_exports));
        await reverseJournalEntry2(userId, existingInv.journalEntryId, { reason: "Pembatalan dokumen" }, ctx);
      }
    }
    return await db.transaction(async (tx) => {
      const [inv] = mcReady ? await tx.update(invoices).set({
        state,
        ...state === "cancelled" ? { residualAmount: 0 } : {}
      }).where(invScope).returning() : (await tx.update(invoices).set({ state }).where(invScope).returning(LEGACY_INVOICE_COLS)).map(normalizeLegacyInvoice);
      if (!inv) throw new Error("Invoice tidak ditemukan.");
      if (state === "paid" && inv.salesOrderId && inv.moveType === "out_invoice") {
        await tx.update(salesOrders).set({ dpPaid: true }).where((0, import_drizzle_orm11.eq)(salesOrders.id, inv.salesOrderId));
      }
      if (mcReady && inv.salesOrderId && inv.moveType === "out_invoice") {
        const { recomputeSoInvoicedAndSyncStatus: recomputeSoInvoicedAndSyncStatus2 } = await Promise.resolve().then(() => (init_step6(), step6_exports));
        await recomputeSoInvoicedAndSyncStatus2(tx, inv.salesOrderId);
      }
      const isCrossCo = Boolean(ctx?.isCrossCompanyFinanceSession);
      const auditAction = isCrossCo ? "cross_company_finance_invoice" : state === "posted" ? "post_invoice" : state === "paid" ? "register_payment" : "update_invoice_state";
      await writeAuditLog(tx, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: auditAction,
        entityType: "invoice",
        entityId: inv.id,
        summary: isCrossCo ? `[Cross-Company Finance] Mengubah status ${inv.invoiceNumber} menjadi ${state}` : `Mengubah status ${inv.invoiceNumber} menjadi ${state}`,
        afterJson: JSON.stringify({
          invoiceNumber: inv.invoiceNumber,
          state,
          moveType: inv.moveType,
          crossCompanyFinance: isCrossCo
        })
      });
      return inv;
    });
  } catch (error) {
    console.error("Database query failed in updateInvoiceState:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal memperbarui status pembayaran invoice.",
      { cause: error }
    );
  }
}
async function createManualInvoice(userId, input, ctx) {
  try {
    const validTypes = ["out_invoice", "out_refund", "in_bill", "in_refund", "entry"];
    if (!validTypes.includes(input.moveType)) {
      throw new Error("Tipe dokumen akuntansi tidak valid.");
    }
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const seqDocTypeMap = {
      out_invoice: "INV",
      out_refund: "INV",
      in_bill: "BILL",
      in_refund: "BILL",
      entry: "JRN"
    };
    const prefixMap = {
      out_invoice: "INV-2026",
      out_refund: "RINV-2026",
      in_bill: "BILL-2026",
      in_refund: "RBILL-2026",
      entry: "MISC-2026"
    };
    let invoiceNumber;
    if (mcReady && companyId) {
      invoiceNumber = await getNextCompanySequence(db, companyId, seqDocTypeMap[input.moveType]);
    } else {
      const countRow = await db.select({ count: import_drizzle_orm11.sql`count(*)::int` }).from(invoices).where((0, import_drizzle_orm11.eq)(invoices.userId, userId));
      const seq = (countRow[0]?.count || 0) + 1;
      invoiceNumber = `${prefixMap[input.moveType]}-${String(seq).padStart(3, "0")}`;
    }
    const amountInt = Math.max(0, Math.round(input.amount));
    const targetState = input.state === "posted" ? "posted" : "draft";
    const manualInvValues = {
      userId,
      ...companyId ? {
        companyId,
        createdByUserId: ctx?.actorUserId ?? userId,
        invoiceScope: input.moveType === "in_bill" || input.moveType === "in_refund" ? ctx?.companyRole === "trading" ? "trading_vendor_bill" : "shi_vendor_bill" : ctx?.companyRole === "trading" ? "trading_customer_sales" : "shi_maklon_service",
        residualAmount: amountInt,
        ...targetState === "posted" ? { postedAt: /* @__PURE__ */ new Date(), validatedByUserId: ctx?.actorUserId ?? userId } : {}
      } : {},
      invoiceNumber,
      moveType: input.moveType,
      partnerId: input.partnerId,
      salesOrderId: null,
      purchaseOrderId: null,
      description: input.description.trim(),
      amount: amountInt,
      state: targetState,
      dueDate: input.dueDate || addDaysDate2(14)
    };
    let created = mcReady ? (await db.insert(invoices).values(manualInvValues).returning())[0] : normalizeLegacyInvoice(
      (await db.insert(invoices).values(manualInvValues).returning(LEGACY_INVOICE_COLS))[0]
    );
    if (mcReady && companyId && targetState === "posted" && input.moveType !== "entry") {
      const { generateJournalForInvoiceInTx: generateJournalForInvoiceInTx2 } = await Promise.resolve().then(() => (init_step7(), step7_exports));
      const jr = await db.transaction(
        (tx) => generateJournalForInvoiceInTx2(tx, userId, created.id, ctx)
      );
      if (jr?.invoice) {
        created = jr.invoice;
      }
    }
    const isCrossCo = Boolean(ctx?.isCrossCompanyFinanceSession);
    await writeAuditLog(db, {
      companyId,
      userId: ctx?.actorUserId ?? userId,
      action: isCrossCo ? "cross_company_finance_create_bill" : "create_invoice",
      entityType: "invoice",
      entityId: created.id,
      summary: isCrossCo ? `[Cross-Company Finance] Membuat dokumen akuntansi ${created.invoiceNumber} senilai Rp ${created.amount.toLocaleString("id-ID")}` : `Membuat dokumen akuntansi ${created.invoiceNumber} senilai Rp ${created.amount.toLocaleString("id-ID")}`,
      afterJson: JSON.stringify({
        invoiceNumber: created.invoiceNumber,
        moveType: created.moveType,
        amount: created.amount,
        state: created.state,
        crossCompanyFinance: isCrossCo
      })
    });
    return created;
  } catch (error) {
    console.error("Database query failed in createManualInvoice:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal membuat dokumen akuntansi.",
      { cause: error }
    );
  }
}
async function createVendorBillFromPurchaseOrder(userId, poId, input, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    if (!mcReady || !ctx?.companyId) {
      throw new Error("Skema Multi-Company & konteks perusahaan Trading aktif diperlukan.");
    }
    const activeCompanyId = ctx.companyId;
    if (ctx.companyRole !== "trading") {
      throw new Error(
        "Vendor Bill pembelian barang hanya dapat diterbitkan atas nama dan di entitas Trading."
      );
    }
    return await db.transaction(async (tx) => {
      const [po] = await tx.select().from(purchaseOrders).where(
        (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(purchaseOrders.id, poId),
          (0, import_drizzle_orm11.eq)(purchaseOrders.userId, userId),
          (0, import_drizzle_orm11.or)(
            (0, import_drizzle_orm11.eq)(purchaseOrders.companyId, activeCompanyId),
            (0, import_drizzle_orm11.eq)(purchaseOrders.buyerCompanyId, activeCompanyId)
          )
        )
      );
      if (!po) {
        throw new Error("Purchase Order tidak ditemukan pada entitas Trading aktif.");
      }
      if (po.poScope === "intercompany_maklon") {
        throw new Error(
          "PO Jasa Maklon antar perusahaan ditagih melalui Faktur Jasa Maklon SHI, bukan Vendor Bill vendor eksternal."
        );
      }
      if (po.state !== "ordered" && po.state !== "received") {
        throw new Error(
          `PO ${po.poNumber} berstatus "${po.state}". Konfirmasi PO (Ordered) terlebih dahulu sebelum membuat Vendor Bill.`
        );
      }
      const billCompanyId = po.buyerCompanyId ?? po.companyId ?? activeCompanyId;
      if (billCompanyId !== activeCompanyId) {
        throw new Error("Entitas pembeli PO tidak cocok dengan perusahaan Trading aktif.");
      }
      const [existingBill] = await tx.select().from(invoices).where(
        (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(invoices.userId, userId),
          (0, import_drizzle_orm11.eq)(invoices.purchaseOrderId, po.id),
          (0, import_drizzle_orm11.eq)(invoices.moveType, "in_bill"),
          import_drizzle_orm11.sql`${invoices.state} <> 'cancelled'`
        )
      ).limit(1);
      if (existingBill) {
        throw new Error(
          `Vendor Bill untuk PO ${po.poNumber} sudah tersedia (${existingBill.invoiceNumber}).`
        );
      }
      const shiCo = po.physicalCompanyId ? await tx.select().from(companies).where((0, import_drizzle_orm11.eq)(companies.id, po.physicalCompanyId)).limit(1).then((r) => r[0]) : void 0;
      const shipToAddress = po.shippingAddress?.trim() || (shiCo ? [shiCo.legalName || shiCo.shortName, shiCo.address].filter(Boolean).join(" \u2014 ") : null);
      const invoiceNumber = await getNextCompanySequence(tx, billCompanyId, "BILL");
      const amount = input?.amount !== void 0 ? Math.max(0, Math.round(Number(input.amount))) : po.totalCost;
      const taxAmount = input?.taxAmount !== void 0 ? Math.max(0, Math.round(Number(input.taxAmount))) : 0;
      const targetState = input?.state === "posted" ? "posted" : "draft";
      const [createdBill] = await tx.insert(invoices).values({
        userId,
        companyId: billCompanyId,
        buyerCompanyId: billCompanyId,
        physicalCompanyId: po.physicalCompanyId ?? null,
        shippingAddress: shipToAddress,
        invoiceScope: "trading_vendor_bill",
        invoiceNumber,
        moveType: "in_bill",
        partnerId: po.supplierId,
        salesOrderId: po.sourceSalesOrderId ?? null,
        purchaseOrderId: po.id,
        tradingPoRef: po.poNumber,
        description: input?.description?.trim() || `Vendor Bill PO ${po.poNumber}${po.deliveryLocationCode ? ` \u2014 Ship-To ${po.deliveryLocationCode}` : ""}`,
        amount,
        taxAmount,
        residualAmount: amount,
        state: targetState,
        ...targetState === "posted" ? { postedAt: /* @__PURE__ */ new Date(), validatedByUserId: ctx.actorUserId ?? userId } : {},
        dueDate: input?.dueDate || addDaysDate2(30),
        createdByUserId: ctx.actorUserId ?? userId
      }).returning();
      let finalBill = createdBill;
      if (targetState === "posted") {
        const { generateJournalForInvoiceInTx: generateJournalForInvoiceInTx2 } = await Promise.resolve().then(() => (init_step7(), step7_exports));
        const journalRes = await generateJournalForInvoiceInTx2(tx, userId, createdBill.id, ctx);
        if (journalRes?.invoice) {
          finalBill = journalRes.invoice;
        }
      }
      const isCrossCo = Boolean(ctx.isCrossCompanyFinanceSession);
      await writeAuditLog(tx, {
        companyId: billCompanyId,
        userId: ctx.actorUserId ?? userId,
        action: isCrossCo ? "cross_company_finance_create_bill" : "create_vendor_bill_from_po",
        entityType: "invoice",
        entityId: finalBill.id,
        summary: `${isCrossCo ? "[Cross-Company Finance] " : ""}Menerbitkan Vendor Bill ${finalBill.invoiceNumber} atas nama Trading dari PO ${po.poNumber} (Ship-To Gudang SHI)`,
        afterJson: JSON.stringify({
          invoiceNumber: finalBill.invoiceNumber,
          purchaseOrderId: po.id,
          poNumber: po.poNumber,
          buyerCompanyId: billCompanyId,
          physicalCompanyId: po.physicalCompanyId ?? null,
          shippingAddress: shipToAddress,
          amount,
          journalEntryId: finalBill.journalEntryId ?? null,
          state: targetState
        })
      });
      return finalBill;
    });
  } catch (error) {
    console.error("Database query failed in createVendorBillFromPurchaseOrder:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal membuat Vendor Bill dari Purchase Order.",
      { cause: error }
    );
  }
}
async function resolveNormalizedPoLines(tx, userId, input) {
  const rawLines = Array.isArray(input.lines) && input.lines.length > 0 ? input.lines : [
    {
      productId: input.productId ?? null,
      qtyOrdered: input.qty ?? 1,
      unitCost: input.unitCost
    }
  ];
  const prodIds = Array.from(
    new Set(
      rawLines.map((l) => Number(l.productId || 0)).filter((id) => Number.isInteger(id) && id > 0)
    )
  );
  const prodList = prodIds.length > 0 ? await tx.select().from(products).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(products.userId, userId), (0, import_drizzle_orm11.inArray)(products.id, prodIds))) : [];
  const prodById = new Map(prodList.map((p) => [p.id, p]));
  const normalizedLines = [];
  for (let idx = 0; idx < rawLines.length; idx++) {
    const raw = rawLines[idx];
    const prodId = Number(raw.productId || 0) || null;
    const prod = prodId ? prodById.get(prodId) : void 0;
    if (prodId && !prod) {
      throw new Error("Produk / bahan baku pada baris PO tidak ditemukan.");
    }
    if (!prod && !String(raw.description || "").trim()) {
      throw new Error("Setiap baris PO wajib memilih Produk atau mengisi deskripsi item.");
    }
    const qtyNum = Math.max(0.01, Number(raw.qtyOrdered || 1));
    const unitCost = raw.unitCost !== void 0 ? Math.max(0, Math.round(Number(raw.unitCost) || 0)) : prod?.unitCost || 0;
    const taxRate = Math.max(0, Math.round(Number(raw.taxRate || 0)));
    const baseSub = Math.round(qtyNum * unitCost);
    const subtotal = baseSub + Math.round(baseSub * taxRate / 100);
    normalizedLines.push({
      lineOrder: idx + 1,
      productId: prod?.id ?? null,
      sourceSoLineId: raw.sourceSoLineId ?? null,
      description: String(raw.description || prod?.name || "Item PO").trim(),
      uom: String(raw.uom || prod?.uom || "Unit").trim() || "Unit",
      qtyOrdered: qtyNum.toFixed(2),
      unitCost,
      taxRate,
      subtotal,
      notes: raw.notes?.trim() || null
    });
  }
  if (normalizedLines.length === 0) {
    throw new Error("Purchase Order wajib memiliki minimal 1 baris item.");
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
    primaryUom: firstLine.uom
  };
}
async function createPurchaseOrder(userId, input, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    return await db.transaction(async (tx) => {
      const workspaceCos = mcReady ? await tx.select().from(companies).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(companies.workspaceOwnerId, userId), (0, import_drizzle_orm11.eq)(companies.isActive, true))) : [];
      const shiCompany = workspaceCos.find((c) => c.companyRole === "manufacturer_maklon");
      const tradingCompanies = workspaceCos.filter((c) => c.companyRole === "trading");
      const firstTradingCo = tradingCompanies[0];
      const normalizedPrIds = Array.isArray(input.sourcePrIds) ? Array.from(
        new Set(
          input.sourcePrIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
        )
      ) : [];
      let linkedPrs = [];
      let prDerivedBuyerCompanyId = null;
      if (mcReady && normalizedPrIds.length > 0) {
        linkedPrs = await tx.select().from(purchaseRequests).where(
          (0, import_drizzle_orm11.and)(
            (0, import_drizzle_orm11.eq)(purchaseRequests.userId, userId),
            (0, import_drizzle_orm11.inArray)(purchaseRequests.id, normalizedPrIds)
          )
        );
        if (linkedPrs.length !== normalizedPrIds.length) {
          throw new Error("Sebagian Purchase Request tidak ditemukan.");
        }
        const prBuyerIds = /* @__PURE__ */ new Set();
        for (const pr of linkedPrs) {
          if (pr.approvalStatus === "converted_to_po" || pr.convertedPoId) {
            throw new Error(`PR ${pr.prNumber} sudah dikonversi ke PO sebelumnya.`);
          }
          if (pr.approvalStatus !== "approved") {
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
            "PR yang dipilih memiliki entitas pembeli Trading yang berbeda dan tidak dapat digabung ke satu PO."
          );
        }
        if (prBuyerIds.size === 1) {
          prDerivedBuyerCompanyId = Array.from(prBuyerIds)[0];
        }
      }
      const requestedScope = normalizedPrIds.length > 0 ? "trading_procurement" : input.poScope || (ctx?.companyRole === "trading" ? "trading_procurement" : "shi_operational");
      if (requestedScope === "intercompany_maklon" && ctx?.companyRole === "manufacturer_maklon") {
        throw new Error("PO Jasa Maklon antar perusahaan hanya dapat dibuat oleh Trading Company.");
      }
      let buyerCompanyId = companyId;
      if (mcReady) {
        if (requestedScope === "intercompany_maklon") {
          buyerCompanyId = ctx?.companyRole === "trading" ? companyId : firstTradingCo?.id ?? companyId;
        } else if (requestedScope === "trading_procurement") {
          if (ctx?.companyRole === "trading") {
            buyerCompanyId = companyId;
          } else {
            const explicitTrading = input.buyerCompanyId ? tradingCompanies.find((tc) => tc.id === Number(input.buyerCompanyId)) : void 0;
            buyerCompanyId = explicitTrading?.id ?? prDerivedBuyerCompanyId ?? firstTradingCo?.id ?? companyId;
          }
        } else {
          buyerCompanyId = shiCompany?.id ?? companyId;
        }
      }
      const intercompanyTargetCompanyId = requestedScope === "intercompany_maklon" ? input.intercompanyTargetCompanyId ?? shiCompany?.id ?? null : null;
      if (requestedScope === "intercompany_maklon" && !intercompanyTargetCompanyId) {
        throw new Error("Perusahaan manufaktur (PT SHI) tujuan maklon tidak ditemukan.");
      }
      const physicalCompanyId = requestedScope === "intercompany_maklon" ? null : shiCompany?.id ?? companyId;
      let deliveryWarehouseId = null;
      let deliveryLocationCode = null;
      let shippingAddress = null;
      if (mcReady && requestedScope !== "intercompany_maklon") {
        const targetWhCoId = physicalCompanyId ?? shiCompany?.id ?? companyId;
        const [shiWarehouse] = targetWhCoId ? await tx.select().from(warehouses).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(warehouses.companyId, targetWhCoId), (0, import_drizzle_orm11.eq)(warehouses.isActive, true))).orderBy((0, import_drizzle_orm11.asc)(warehouses.id)).limit(1) : [];
        deliveryWarehouseId = input.deliveryWarehouseId ?? shiWarehouse?.id ?? null;
        deliveryLocationCode = input.deliveryLocationCode?.trim() || "WH-SHI/RM";
        const shiLegalAddr = shiCompany ? [shiCompany.legalName || shiCompany.shortName, shiCompany.address || shiWarehouse?.address].filter(Boolean).join(" \u2014 ") : shiWarehouse?.address || null;
        shippingAddress = input.shippingAddress?.trim() || shiLegalAddr || null;
      }
      let supplierId = input.supplierId ? Number(input.supplierId) : null;
      if (requestedScope === "intercompany_maklon" && !supplierId && shiCompany) {
        const shiPartner = await ensureIntercompanyPartnerPair(tx, userId, shiCompany);
        supplierId = shiPartner.id;
      }
      if (!supplierId) {
        throw new Error("Vendor / Supplier wajib dipilih.");
      }
      const [supplier] = mcReady ? await tx.select().from(partners).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(partners.id, supplierId), (0, import_drizzle_orm11.eq)(partners.userId, userId))) : (await tx.select(LEGACY_PARTNER_COLS).from(partners).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(partners.id, supplierId), (0, import_drizzle_orm11.eq)(partners.userId, userId)))).map(normalizeLegacyPartner);
      if (!supplier) throw new Error("Vendor tidak ditemukan.");
      let validMoId = null;
      const candidateMoId = input.sourceMoId ?? (linkedPrs.length === 1 ? linkedPrs[0]?.sourceMoId ?? null : null);
      if (candidateMoId) {
        const [mo] = await tx.select({ id: manufacturingOrders.id }).from(manufacturingOrders).where(
          (0, import_drizzle_orm11.and)(
            (0, import_drizzle_orm11.eq)(manufacturingOrders.id, candidateMoId),
            (0, import_drizzle_orm11.eq)(manufacturingOrders.userId, userId)
          )
        );
        if (mo) validMoId = mo.id;
      }
      let validSourceSoId = null;
      const candidateSoId = input.sourceSalesOrderId ?? (linkedPrs.length === 1 ? linkedPrs[0]?.salesOrderId ?? null : null);
      if (candidateSoId) {
        const [soRef] = await tx.select({ id: salesOrders.id }).from(salesOrders).where(
          (0, import_drizzle_orm11.and)(
            (0, import_drizzle_orm11.eq)(salesOrders.id, candidateSoId),
            (0, import_drizzle_orm11.eq)(salesOrders.userId, userId)
          )
        );
        if (soRef) validSourceSoId = soRef.id;
      }
      let effectiveInput = input;
      if ((!input.lines || input.lines.length === 0) && linkedPrs.length > 0 && !input.productId) {
        const compIds = Array.from(new Set(linkedPrs.map((pr) => pr.componentId)));
        const compRows = compIds.length > 0 ? await tx.select({ id: products.id, unitCost: products.unitCost }).from(products).where((0, import_drizzle_orm11.inArray)(products.id, compIds)) : [];
        const compCostMap = new Map(compRows.map((c) => [c.id, Number(c.unitCost || 0)]));
        effectiveInput = {
          ...input,
          lines: linkedPrs.map((pr) => ({
            productId: pr.componentId,
            description: pr.componentName,
            uom: pr.uom,
            qtyOrdered: Math.max(0.01, Number(pr.shortageQty || 1)),
            unitCost: Math.max(0, compCostMap.get(pr.componentId) ?? 0),
            notes: `Dari ${pr.prNumber}`
          }))
        };
      }
      const resolved = await resolveNormalizedPoLines(tx, userId, effectiveInput);
      let poNumber;
      if (mcReady && buyerCompanyId) {
        poNumber = await getNextCompanySequence(tx, buyerCompanyId, "PO");
      } else {
        const countRow = await tx.select({ count: import_drizzle_orm11.sql`count(*)::int` }).from(purchaseOrders).where((0, import_drizzle_orm11.eq)(purchaseOrders.userId, userId));
        const seq = (countRow[0]?.count || 0) + 1;
        poNumber = `PO-2026-${String(seq).padStart(3, "0")}`;
      }
      const validInitialStates = ["rfq", "sent", "ordered"];
      const initialState = input.state && validInitialStates.includes(input.state) ? input.state : "rfq";
      const poValues = {
        userId,
        ...companyId ? {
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
          notes: input.notes?.trim() || null
        } : {},
        poNumber,
        supplierId: supplier.id,
        sourceMoId: validMoId,
        productId: resolved.primaryProductId,
        qty: resolved.totalQty.toFixed(2),
        unitCost: resolved.primaryUnitCost,
        totalCost: resolved.totalCost,
        state: initialState,
        expectedDate: input.expectedDate || addDaysDate2(5)
      };
      const [created] = mcReady ? await tx.insert(purchaseOrders).values(poValues).returning() : (await tx.insert(purchaseOrders).values(poValues).returning(LEGACY_PO_COLS)).map(normalizeLegacyPo);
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
            notes: l.notes
          }))
        );
      }
      if (mcReady && normalizedPrIds.length > 0) {
        await tx.update(purchaseRequests).set({
          approvalStatus: "converted_to_po",
          convertedPoId: created.id,
          ...normalizedPrIds.length > 1 ? { consolidatedBatchId: `BATCH-${created.poNumber}` } : {}
        }).where((0, import_drizzle_orm11.inArray)(purchaseRequests.id, normalizedPrIds));
      }
      if (mcReady && requestedScope === "intercompany_maklon" && (initialState === "sent" || initialState === "ordered")) {
        await syncIntercompanyTxForMaklonPo(tx, created, ctx?.actorUserId ?? userId);
      }
      await writeAuditLog(tx, {
        companyId: companyId ?? buyerCompanyId,
        userId: ctx?.actorUserId ?? userId,
        action: requestedScope === "intercompany_maklon" ? "create_maklon_po" : normalizedPrIds.length > 0 ? "convert_pr_to_po" : "create_po",
        entityType: "purchase_order",
        entityId: created.id,
        summary: `Membuat PO ${created.poNumber} (${requestedScope}, buyer=#${buyerCompanyId}, shipTo=${deliveryLocationCode || "-"}, ${resolved.totalQty} unit)`,
        afterJson: JSON.stringify({
          poNumber: created.poNumber,
          poScope: requestedScope,
          buyerCompanyId,
          physicalCompanyId,
          deliveryLocationCode,
          sourcePrIds: normalizedPrIds
        })
      });
      return created;
    });
  } catch (error) {
    console.error("Database query failed in createPurchaseOrder:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal membuat Permintaan Penawaran / PO.",
      { cause: error }
    );
  }
}
async function convertPurchaseRequestsToPo(userId, input, ctx) {
  const mcReady = isMultiCompanySchemaReady();
  if (!mcReady || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const prIds = Array.isArray(input.prIds) ? Array.from(
    new Set(input.prIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
  ) : [];
  if (prIds.length === 0) {
    throw new Error("Pilih minimal 1 Purchase Request yang sudah disetujui untuk dijadikan PO.");
  }
  if (!input.supplierId || !Number.isInteger(Number(input.supplierId))) {
    throw new Error("Vendor / Supplier wajib dipilih.");
  }
  const prs = await db.select().from(purchaseRequests).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(purchaseRequests.userId, userId), (0, import_drizzle_orm11.inArray)(purchaseRequests.id, prIds))).orderBy((0, import_drizzle_orm11.asc)(purchaseRequests.id));
  if (prs.length !== prIds.length) {
    throw new Error("Sebagian Purchase Request tidak ditemukan.");
  }
  const compIds = Array.from(new Set(prs.map((p) => p.componentId)));
  const prodRows = await db.select({ id: products.id, unitCost: products.unitCost }).from(products).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(products.userId, userId), (0, import_drizzle_orm11.inArray)(products.id, compIds)));
  const costMap = new Map(prodRows.map((p) => [p.id, Number(p.unitCost || 0)]));
  const overrideMap = new Map((input.lineOverrides || []).map((o) => [Number(o.prId), o]));
  const lines = prs.map((pr) => {
    const ov = overrideMap.get(pr.id);
    return {
      productId: pr.componentId,
      description: pr.componentName,
      uom: pr.uom,
      qtyOrdered: ov?.qtyOrdered !== void 0 && Number(ov.qtyOrdered) > 0 ? Number(ov.qtyOrdered) : Math.max(0.01, Number(pr.shortageQty || 1)),
      unitCost: ov?.unitCost !== void 0 && Number(ov.unitCost) >= 0 ? Math.round(Number(ov.unitCost)) : costMap.get(pr.componentId) ?? 0,
      notes: `Dari ${pr.prNumber}`
    };
  });
  const uniqueMoIds = Array.from(
    new Set(prs.map((p) => p.sourceMoId).filter((id) => Boolean(id)))
  );
  const uniqueSoIds = Array.from(
    new Set(prs.map((p) => p.salesOrderId).filter((id) => Boolean(id)))
  );
  const earliestReqDate = prs.map((p) => p.requiredDate).filter(Boolean).sort()[0] || void 0;
  return createPurchaseOrder(
    userId,
    {
      supplierId: Number(input.supplierId),
      poScope: "trading_procurement",
      buyerCompanyId: input.buyerCompanyId ?? prs[0]?.buyerCompanyId ?? prs[0]?.tradingOwnerId ?? null,
      sourcePrIds: prIds,
      sourceMoId: uniqueMoIds.length === 1 ? uniqueMoIds[0] : null,
      sourceSalesOrderId: uniqueSoIds.length === 1 ? uniqueSoIds[0] : null,
      expectedDate: input.expectedDate || earliestReqDate || addDaysDate2(5),
      deliveryLocationCode: input.deliveryLocationCode || "WH-SHI/RM",
      shippingAddress: input.shippingAddress || null,
      notes: input.notes?.trim() || `PO pengadaan kekurangan bahan dari ${prs.map((p) => p.prNumber).join(", ")}`,
      state: input.state || "rfq",
      lines
    },
    ctx
  );
}
async function updatePurchaseOrder(userId, poId, input, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    return await db.transaction(async (tx) => {
      const poScopeWhere = companyId ? (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(purchaseOrders.id, poId),
        (0, import_drizzle_orm11.eq)(purchaseOrders.userId, userId),
        (0, import_drizzle_orm11.or)(
          (0, import_drizzle_orm11.eq)(purchaseOrders.companyId, companyId),
          (0, import_drizzle_orm11.eq)(purchaseOrders.buyerCompanyId, companyId),
          (0, import_drizzle_orm11.eq)(purchaseOrders.physicalCompanyId, companyId),
          (0, import_drizzle_orm11.eq)(purchaseOrders.createdByCompanyId, companyId),
          (0, import_drizzle_orm11.eq)(purchaseOrders.intercompanyTargetCompanyId, companyId)
        )
      ) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(purchaseOrders.id, poId), (0, import_drizzle_orm11.eq)(purchaseOrders.userId, userId));
      const [existing] = mcReady ? await tx.select().from(purchaseOrders).where(poScopeWhere) : (await tx.select(LEGACY_PO_COLS).from(purchaseOrders).where(poScopeWhere)).map(
        normalizeLegacyPo
      );
      if (!existing) throw new Error("Purchase Order tidak ditemukan.");
      if (existing.poScope === "intercompany_maklon" && ctx?.companyRole === "manufacturer_maklon") {
        throw new Error(
          "PO Jasa Maklon dari Trading hanya dapat dibaca oleh PT SHI; perubahan PO dilakukan di company Trading."
        );
      }
      const nextSupplierId = input.supplierId ?? existing.supplierId;
      if (input.supplierId !== void 0) {
        const [sup] = await tx.select({ id: partners.id }).from(partners).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(partners.id, nextSupplierId), (0, import_drizzle_orm11.eq)(partners.userId, userId)));
        if (!sup) throw new Error("Vendor tidak ditemukan.");
      }
      const hasLinesPayload = Array.isArray(input.lines) && input.lines.length > 0;
      let nextProductId = existing.productId;
      let nextQty = Number(existing.qty);
      let nextUnitCost = existing.unitCost;
      let nextTotalCost = existing.totalCost;
      let linesToSave = null;
      if (hasLinesPayload) {
        const resolved = await resolveNormalizedPoLines(tx, userId, { lines: input.lines });
        nextProductId = resolved.primaryProductId;
        nextQty = resolved.totalQty;
        nextUnitCost = resolved.primaryUnitCost;
        nextTotalCost = resolved.totalCost;
        linesToSave = resolved.normalizedLines;
      } else {
        nextProductId = input.productId !== void 0 ? input.productId : existing.productId;
        if (input.productId !== void 0 && input.productId !== null) {
          const [prod] = await tx.select({ id: products.id }).from(products).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(products.id, input.productId), (0, import_drizzle_orm11.eq)(products.userId, userId)));
          if (!prod) throw new Error("Produk tidak ditemukan.");
        }
        nextQty = input.qty !== void 0 ? Math.max(0.01, Number(input.qty) || 1) : Number(existing.qty);
        nextUnitCost = input.unitCost !== void 0 ? Math.max(0, Math.round(Number(input.unitCost) || 0)) : existing.unitCost;
        nextTotalCost = Math.round(nextQty * nextUnitCost);
      }
      let nextBuyerCompanyId = existing.buyerCompanyId;
      if (mcReady && input.buyerCompanyId && existing.poScope === "trading_procurement" && (existing.state === "rfq" || existing.state === "sent")) {
        const [validTradingBuyer] = await tx.select({ id: companies.id }).from(companies).where(
          (0, import_drizzle_orm11.and)(
            (0, import_drizzle_orm11.eq)(companies.id, Number(input.buyerCompanyId)),
            (0, import_drizzle_orm11.eq)(companies.workspaceOwnerId, userId),
            (0, import_drizzle_orm11.eq)(companies.companyRole, "trading"),
            (0, import_drizzle_orm11.eq)(companies.isActive, true)
          )
        ).limit(1);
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
        sourceMoId: input.sourceMoId !== void 0 ? input.sourceMoId : existing.sourceMoId,
        ...mcReady ? {
          ...nextBuyerCompanyId ? {
            companyId: nextBuyerCompanyId,
            buyerCompanyId: nextBuyerCompanyId,
            ownerCompanyId: nextBuyerCompanyId
          } : {},
          ...input.sourceSalesOrderId !== void 0 ? { sourceSalesOrderId: input.sourceSalesOrderId } : {},
          ...input.deliveryLocationCode !== void 0 ? { deliveryLocationCode: input.deliveryLocationCode?.trim() || "WH-SHI/RM" } : {},
          ...input.shippingAddress !== void 0 ? { shippingAddress: input.shippingAddress?.trim() || null } : {},
          ...input.vendorRef !== void 0 ? { vendorRef: input.vendorRef?.trim() || null } : {},
          ...input.notes !== void 0 ? { notes: input.notes?.trim() || null } : {}
        } : {}
      };
      const [updated] = mcReady ? await tx.update(purchaseOrders).set(poUpdateSet).where((0, import_drizzle_orm11.eq)(purchaseOrders.id, existing.id)).returning() : (await tx.update(purchaseOrders).set(poUpdateSet).where((0, import_drizzle_orm11.eq)(purchaseOrders.id, existing.id)).returning(LEGACY_PO_COLS)).map(normalizeLegacyPo);
      if (mcReady && linesToSave) {
        const lineCompanyId = updated.buyerCompanyId ?? updated.companyId ?? companyId;
        if (lineCompanyId) {
          await tx.delete(purchaseOrderLines).where((0, import_drizzle_orm11.eq)(purchaseOrderLines.purchaseOrderId, updated.id));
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
              notes: l.notes
            }))
          );
        }
      }
      return updated;
    });
  } catch (error) {
    console.error("Database query failed in updatePurchaseOrder:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal memperbarui Purchase Order.",
      { cause: error }
    );
  }
}
async function createMaklonPoFromTradingSo(userId, soId, input, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    if (!mcReady || !ctx?.companyId) {
      throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
    }
    if (ctx.companyRole !== "trading") {
      throw new Error("Hanya Trading Company yang dapat menerbitkan PO Jasa Maklon ke PT SHI.");
    }
    const tradingCompanyId = ctx.companyId;
    return await db.transaction(async (tx) => {
      const [so] = await tx.select().from(salesOrders).where(
        (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(salesOrders.id, soId),
          (0, import_drizzle_orm11.eq)(salesOrders.userId, userId),
          (0, import_drizzle_orm11.eq)(salesOrders.companyId, tradingCompanyId)
        )
      );
      if (!so) {
        throw new Error("Sales Order Trading tidak ditemukan pada entitas aktif.");
      }
      if (so.state === "draft" || so.state === "cancelled") {
        throw new Error("Sales Order Trading harus dikonfirmasi terlebih dahulu sebelum membuat PO Maklon.");
      }
      const [shiCompany] = await tx.select().from(companies).where(
        (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(companies.workspaceOwnerId, userId),
          (0, import_drizzle_orm11.eq)(companies.companyRole, "manufacturer_maklon"),
          (0, import_drizzle_orm11.eq)(companies.isActive, true)
        )
      ).limit(1);
      if (!shiCompany) {
        throw new Error("Perusahaan manufaktur tujuan (PT SHI) tidak ditemukan.");
      }
      const shiPartner = await ensureIntercompanyPartnerPair(tx, userId, shiCompany);
      const soLines = await tx.select().from(salesOrderLines).where((0, import_drizzle_orm11.eq)(salesOrderLines.salesOrderId, so.id)).orderBy((0, import_drizzle_orm11.asc)(salesOrderLines.lineOrder), (0, import_drizzle_orm11.asc)(salesOrderLines.id));
      const sourceProductLines = soLines.filter((l) => l.lineType === "product" && l.productId);
      let poLinesInput = [];
      if (Array.isArray(input?.lines) && input.lines.length > 0) {
        poLinesInput = input.lines.map((l) => ({
          productId: l.productId,
          sourceSoLineId: l.sourceSoLineId ?? null,
          description: l.description,
          uom: l.uom,
          qtyOrdered: l.qtyOrdered,
          unitCost: l.unitCost,
          taxRate: 0
        }));
      } else if (sourceProductLines.length > 0) {
        const prodIds = sourceProductLines.map((l) => l.productId).filter(Boolean);
        const prodList = prodIds.length > 0 ? await tx.select().from(products).where((0, import_drizzle_orm11.inArray)(products.id, prodIds)) : [];
        const prodMap = new Map(prodList.map((p) => [p.id, p]));
        poLinesInput = sourceProductLines.map((l) => {
          const p = prodMap.get(l.productId);
          const defaultMaklonCost = l.maklonFeePerUnit > 0 ? l.maklonFeePerUnit : p?.unitCost || l.unitPrice;
          return {
            productId: l.productId,
            sourceSoLineId: l.id,
            description: l.description,
            uom: l.uom,
            qtyOrdered: Number(l.qtyOrdered),
            unitCost: Math.max(0, defaultMaklonCost),
            taxRate: 0
          };
        });
      } else if (so.productId) {
        const [p] = await tx.select().from(products).where((0, import_drizzle_orm11.eq)(products.id, so.productId)).limit(1);
        poLinesInput = [
          {
            productId: so.productId,
            description: p?.name || "Jasa Maklon Produk Jadi",
            uom: p?.uom || "Unit",
            qtyOrdered: Number(so.qtyOrdered),
            unitCost: p?.unitCost || so.unitPrice,
            taxRate: 0
          }
        ];
      }
      const resolved = await resolveNormalizedPoLines(tx, userId, { lines: poLinesInput });
      const poNumber = await getNextCompanySequence(tx, tradingCompanyId, "PO");
      const poState = input?.autoSend ? "sent" : "rfq";
      const [createdPo] = await tx.insert(purchaseOrders).values({
        userId,
        companyId: tradingCompanyId,
        createdByUserId: ctx.actorUserId ?? userId,
        createdByCompanyId: tradingCompanyId,
        buyerCompanyId: tradingCompanyId,
        ownerCompanyId: tradingCompanyId,
        physicalCompanyId: null,
        poScope: "intercompany_maklon",
        intercompanyTargetCompanyId: shiCompany.id,
        sourceSalesOrderId: so.id,
        vendorRef: so.orderNumber,
        notes: input?.notes?.trim() || `PO Jasa Maklon dari Customer SO ${so.orderNumber}`,
        poNumber,
        supplierId: shiPartner.id,
        sourceMoId: null,
        productId: resolved.primaryProductId,
        qty: resolved.totalQty.toFixed(2),
        unitCost: resolved.primaryUnitCost,
        totalCost: resolved.totalCost,
        state: poState,
        expectedDate: input?.expectedDate || so.commitmentDate || addDaysDate2(14)
      }).returning();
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
          notes: l.notes
        }))
      );
      if (poState === "sent") {
        await syncIntercompanyTxForMaklonPo(tx, createdPo, ctx.actorUserId ?? userId);
      }
      await writeAuditLog(tx, {
        companyId: tradingCompanyId,
        userId: ctx.actorUserId ?? userId,
        action: "create_maklon_po_from_so",
        entityType: "purchase_order",
        entityId: createdPo.id,
        summary: `Menerbitkan PO Jasa Maklon ${createdPo.poNumber} ke ${shiCompany.shortName} dari ${so.orderNumber}`,
        afterJson: JSON.stringify({
          poNumber: createdPo.poNumber,
          sourceSalesOrderId: so.id,
          sourceOrderNumber: so.orderNumber,
          targetShiCompanyId: shiCompany.id,
          state: createdPo.state,
          lineCount: resolved.normalizedLines.length
        })
      });
      return createdPo;
    });
  } catch (error) {
    console.error("Database query failed in createMaklonPoFromTradingSo:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal membuat PO Jasa Maklon dari SO Trading.",
      { cause: error }
    );
  }
}
async function createShiSalesOrderFromIntercompanyPo(userId, poId, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    if (!mcReady || !ctx?.companyId) {
      throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
    }
    if (ctx.companyRole !== "manufacturer_maklon") {
      throw new Error("Hanya PT SHI (manufacturer_maklon) yang dapat membuat SO Jasa Maklon dari PO Trading.");
    }
    const shiCompanyId = ctx.companyId;
    return await db.transaction(async (tx) => {
      const [po] = await tx.select().from(purchaseOrders).where(
        (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(purchaseOrders.id, poId),
          (0, import_drizzle_orm11.eq)(purchaseOrders.userId, userId),
          (0, import_drizzle_orm11.eq)(purchaseOrders.poScope, "intercompany_maklon"),
          (0, import_drizzle_orm11.eq)(purchaseOrders.intercompanyTargetCompanyId, shiCompanyId)
        )
      );
      if (!po) {
        throw new Error("PO Jasa Maklon antar perusahaan untuk PT SHI tidak ditemukan.");
      }
      if (po.state !== "sent" && po.state !== "ordered") {
        throw new Error(
          `PO ${po.poNumber} berstatus "${po.state}". Trading harus mengirim/mengonfirmasi PO (sent/ordered) terlebih dahulu.`
        );
      }
      const [existingShiSo] = await tx.select({ id: salesOrders.id, orderNumber: salesOrders.orderNumber }).from(salesOrders).where(
        (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(salesOrders.companyId, shiCompanyId),
          (0, import_drizzle_orm11.eq)(salesOrders.sourceIntercompanyPoId, po.id),
          import_drizzle_orm11.sql`${salesOrders.state} <> 'cancelled'`
        )
      ).limit(1);
      if (existingShiSo) {
        throw new Error(
          `PO ${po.poNumber} sudah dikonversi menjadi Sales Order SHI ${existingShiSo.orderNumber}.`
        );
      }
      const buyerCoId = po.buyerCompanyId ?? po.companyId;
      if (!buyerCoId) {
        throw new Error("Entitas Trading pembuat PO tidak ditemukan.");
      }
      const [buyerCompany] = await tx.select().from(companies).where((0, import_drizzle_orm11.eq)(companies.id, buyerCoId)).limit(1);
      if (!buyerCompany) {
        throw new Error("Data perusahaan Trading pembuat PO tidak ditemukan.");
      }
      const tradingPartner = await ensureIntercompanyPartnerPair(tx, userId, buyerCompany);
      const [sourceTradingSo] = po.sourceSalesOrderId ? await tx.select().from(salesOrders).where((0, import_drizzle_orm11.eq)(salesOrders.id, po.sourceSalesOrderId)).limit(1) : [void 0];
      const poLines = await tx.select().from(purchaseOrderLines).where((0, import_drizzle_orm11.eq)(purchaseOrderLines.purchaseOrderId, po.id)).orderBy((0, import_drizzle_orm11.asc)(purchaseOrderLines.lineOrder), (0, import_drizzle_orm11.asc)(purchaseOrderLines.id));
      const lineSource = poLines.length > 0 ? poLines : [
        {
          id: 0,
          productId: po.productId,
          description: "Jasa Maklon Produk Herbal",
          uom: "Unit",
          qtyOrdered: po.qty,
          unitCost: po.unitCost,
          taxRate: 0,
          subtotal: po.totalCost
        }
      ];
      const prodIds = Array.from(
        new Set(lineSource.map((l) => l.productId).filter((id) => Boolean(id)))
      );
      const existingBoms = prodIds.length > 0 ? await tx.select().from(boms).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(boms.userId, userId), (0, import_drizzle_orm11.inArray)(boms.productId, prodIds))).orderBy((0, import_drizzle_orm11.desc)(boms.id)) : [];
      const latestBomByProduct = /* @__PURE__ */ new Map();
      for (const b of existingBoms) {
        if (!latestBomByProduct.has(b.productId)) {
          latestBomByProduct.set(b.productId, b);
        }
      }
      const soNumber = await getNextCompanySequence(tx, shiCompanyId, "SO");
      const totalQty = lineSource.reduce((sum, l) => sum + Number(l.qtyOrdered || 0), 0);
      const totalAmount = lineSource.reduce((sum, l) => sum + Number(l.subtotal || 0), 0);
      const firstLine = lineSource[0];
      const firstMatchedBom = firstLine?.productId ? latestBomByProduct.get(firstLine.productId) : void 0;
      const [createdSo] = await tx.insert(salesOrders).values({
        userId,
        companyId: shiCompanyId,
        orderNumber: soNumber,
        clientId: tradingPartner.id,
        tradingCompanyId: buyerCompany.id,
        finalCustomerId: sourceTradingSo?.clientId ?? null,
        tradingPoRef: po.poNumber,
        customerOrderRef: sourceTradingSo?.customerOrderRef || sourceTradingSo?.orderNumber || po.vendorRef || null,
        sourceIntercompanyPoId: po.id,
        soScope: "shi_maklon_service",
        planningStatus: "not_started",
        productId: firstLine?.productId ?? null,
        bomId: firstMatchedBom?.id ?? null,
        qtyOrdered: totalQty.toFixed(2),
        unitPrice: firstLine?.unitCost ?? po.unitCost,
        dpPercent: 50,
        dpPaid: false,
        totalAmount,
        state: "draft",
        orderDate: todayDate3(),
        commitmentDate: po.expectedDate || addDaysDate2(14),
        notes: `SO Jasa Maklon dari PO ${buyerCompany.shortName} (${po.poNumber})${sourceTradingSo ? ` | SO Customer: ${sourceTradingSo.orderNumber}` : ""}`
      }).returning();
      await tx.insert(salesOrderLines).values(
        lineSource.map((l, idx) => {
          const matchedBom = l.productId ? latestBomByProduct.get(l.productId) : void 0;
          return {
            userId,
            companyId: shiCompanyId,
            salesOrderId: createdSo.id,
            lineOrder: idx + 1,
            lineType: "product",
            productId: l.productId ?? null,
            bomId: matchedBom?.id ?? null,
            sourcePoLineId: l.id > 0 ? l.id : null,
            requiresManufacturing: true,
            description: l.description,
            uom: l.uom || "Unit",
            qtyOrdered: String(l.qtyOrdered),
            maklonFeePerUnit: matchedBom?.maklonFeePerUnit ?? l.unitCost ?? 0,
            unitPrice: l.unitCost ?? 0,
            taxRate: l.taxRate ?? 0,
            subtotal: l.subtotal ?? 0
          };
        })
      );
      const [existingIcTx] = await tx.select().from(intercompanyTransactions).where(
        (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(intercompanyTransactions.sourceDocType, "purchase_order"),
          (0, import_drizzle_orm11.eq)(intercompanyTransactions.sourceDocId, po.id)
        )
      ).limit(1);
      if (existingIcTx) {
        await tx.update(intercompanyTransactions).set({
          targetDocType: "sales_order",
          targetDocId: createdSo.id,
          targetDocNumber: createdSo.orderNumber,
          status: "so_draft"
        }).where((0, import_drizzle_orm11.eq)(intercompanyTransactions.id, existingIcTx.id));
      } else {
        await tx.insert(intercompanyTransactions).values({
          icNumber: `IC-${(/* @__PURE__ */ new Date()).getFullYear()}-${String(Date.now()).slice(-6)}`,
          sourceCompanyId: buyerCompany.id,
          targetCompanyId: shiCompanyId,
          sourceDocType: "purchase_order",
          sourceDocId: po.id,
          sourceDocNumber: po.poNumber,
          targetDocType: "sales_order",
          targetDocId: createdSo.id,
          targetDocNumber: createdSo.orderNumber,
          amount: totalAmount,
          status: "so_draft"
        });
      }
      await writeAuditLog(tx, {
        companyId: shiCompanyId,
        userId: ctx.actorUserId ?? userId,
        action: "create_shi_so_from_maklon_po",
        entityType: "sales_order",
        entityId: createdSo.id,
        summary: `Membuat SO Jasa Maklon SHI ${createdSo.orderNumber} dari PO ${po.poNumber} (${buyerCompany.shortName})`,
        afterJson: JSON.stringify({
          orderNumber: createdSo.orderNumber,
          sourceIntercompanyPoId: po.id,
          tradingPoRef: po.poNumber,
          tradingCompanyId: buyerCompany.id,
          finalCustomerId: sourceTradingSo?.clientId ?? null
        })
      });
      return enrichSalesOrder(createdSo);
    });
  } catch (error) {
    console.error("Database query failed in createShiSalesOrderFromIntercompanyPo:", error);
    const pgCode = error?.code || error?.cause?.code;
    if (pgCode === "23505") {
      throw new Error("PO Jasa Maklon ini sudah dikonversi menjadi Sales Order SHI.");
    }
    throw new Error(
      error instanceof Error ? error.message : "Gagal membuat SO Jasa Maklon dari PO Trading.",
      { cause: error }
    );
  }
}
async function updateStockLotAdjustment(userId, lotId, input, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const lotScope = companyId ? (0, import_drizzle_orm11.and)(
      (0, import_drizzle_orm11.eq)(stockLots.id, lotId),
      (0, import_drizzle_orm11.eq)(stockLots.userId, userId),
      (0, import_drizzle_orm11.or)(
        (0, import_drizzle_orm11.eq)(stockLots.companyId, companyId),
        (0, import_drizzle_orm11.eq)(stockLots.physicalCompanyId, companyId),
        (0, import_drizzle_orm11.eq)(stockLots.ownerCompanyId, companyId)
      )
    ) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(stockLots.id, lotId), (0, import_drizzle_orm11.eq)(stockLots.userId, userId));
    const [existing] = mcReady ? await db.select().from(stockLots).where(lotScope) : (await db.select(LEGACY_STOCK_LOT_COLS).from(stockLots).where(lotScope)).map(
      normalizeLegacyStockLot
    );
    if (!existing) throw new Error("Lot stok tidak ditemukan.");
    const patch = {};
    if (input.qtyOnHand !== void 0) {
      const nextQty = Math.max(0, Number(input.qtyOnHand) || 0);
      patch.qtyOnHand = nextQty.toFixed(2);
    }
    if (input.qcStatus !== void 0) {
      const validQc = ["pending", "passed", "rejected"];
      if (!validQc.includes(input.qcStatus)) {
        throw new Error("Status QC lot tidak valid.");
      }
      patch.qcStatus = input.qcStatus;
    }
    const [updated] = mcReady ? await db.update(stockLots).set(patch).where((0, import_drizzle_orm11.eq)(stockLots.id, existing.id)).returning() : (await db.update(stockLots).set(patch).where((0, import_drizzle_orm11.eq)(stockLots.id, existing.id)).returning(LEGACY_STOCK_LOT_COLS)).map(normalizeLegacyStockLot);
    await writeAuditLog(db, {
      companyId,
      userId: ctx?.actorUserId ?? userId,
      action: "adjust_stock_lot",
      entityType: "stock_lot",
      entityId: existing.id,
      summary: `Penyesuaian lot ${existing.lotNumber} (qty=${updated.qtyOnHand}, qc=${updated.qcStatus})`
    });
    return updated;
  } catch (error) {
    console.error("Database query failed in updateStockLotAdjustment:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal menyesuaikan stok lot.",
      { cause: error }
    );
  }
}
async function duplicateSalesOrder(userId, soId, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const soScope = companyId ? (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId), (0, import_drizzle_orm11.eq)(salesOrders.companyId, companyId)) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId));
    const [existing] = mcReady ? await db.select().from(salesOrders).where(soScope) : (await db.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
      normalizeLegacySalesOrder
    );
    if (!existing) {
      throw new Error("Penawaran / Sales Order tidak ditemukan.");
    }
    let orderNumber;
    if (mcReady && companyId) {
      orderNumber = await getNextCompanySequence(db, companyId, "SO");
    } else {
      const allOrders = await db.select({ orderNumber: salesOrders.orderNumber }).from(salesOrders).where((0, import_drizzle_orm11.eq)(salesOrders.userId, userId));
      let maxSeq = allOrders.length;
      for (const row of allOrders) {
        const m = row.orderNumber.match(/(\d+)$/);
        if (m) {
          const n = Number(m[1]);
          if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
        }
      }
      orderNumber = `SO-2026-${String(maxSeq + 1).padStart(3, "0")}`;
    }
    const dupValues = {
      userId,
      ...companyId ? { companyId } : {},
      orderNumber,
      clientId: existing.clientId,
      ...mcReady ? {
        tradingCompanyId: existing.tradingCompanyId,
        finalCustomerId: existing.finalCustomerId,
        customerOrderRef: existing.customerOrderRef,
        soScope: existing.soScope,
        planningStatus: existing.soScope === "trading_customer_so" ? "not_applicable" : "not_started",
        paymentTerm: existing.paymentTerm,
        shippingPolicy: existing.shippingPolicy
      } : {},
      productId: existing.productId,
      bomId: existing.bomId,
      qtyOrdered: existing.qtyOrdered,
      unitPrice: existing.unitPrice,
      dpPercent: existing.dpPercent,
      dpPaid: false,
      totalAmount: existing.totalAmount,
      state: "draft",
      orderDate: todayDate3(),
      commitmentDate: existing.commitmentDate || addDaysDate2(14),
      notes: stripDoQtyTag(existing.notes)
    };
    const [created] = mcReady ? await db.insert(salesOrders).values(dupValues).returning() : (await db.insert(salesOrders).values(dupValues).returning(LEGACY_SALES_ORDER_COLS)).map(normalizeLegacySalesOrder);
    if (mcReady && companyId) {
      const origLines = await db.select().from(salesOrderLines).where((0, import_drizzle_orm11.eq)(salesOrderLines.salesOrderId, existing.id)).orderBy((0, import_drizzle_orm11.asc)(salesOrderLines.lineOrder), (0, import_drizzle_orm11.asc)(salesOrderLines.id));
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
            scheduleTargetDate: l.scheduleTargetDate
          }))
        );
      }
    }
    return enrichSalesOrder(created);
  } catch (error) {
    console.error("Database query failed in duplicateSalesOrder:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal menggandakan penawaran.",
      { cause: error }
    );
  }
}
async function deleteSalesOrder(userId, soId, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const soScope = companyId ? (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId), (0, import_drizzle_orm11.eq)(salesOrders.companyId, companyId)) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId));
    const [existing] = mcReady ? await db.select().from(salesOrders).where(soScope) : (await db.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
      normalizeLegacySalesOrder
    );
    if (!existing) {
      throw new Error("Penawaran / Sales Order tidak ditemukan.");
    }
    if (existing.state !== "draft" && existing.state !== "cancelled") {
      throw new Error(
        `Order ${existing.orderNumber} sudah dikonfirmasi/berjalan. Batalkan terlebih dahulu sebelum menghapus.`
      );
    }
    const [deleted] = mcReady ? await db.delete(salesOrders).where(soScope).returning() : (await db.delete(salesOrders).where(soScope).returning(LEGACY_SALES_ORDER_COLS)).map(normalizeLegacySalesOrder);
    return deleted;
  } catch (error) {
    console.error("Database query failed in deleteSalesOrder:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal menghapus penawaran.",
      { cause: error }
    );
  }
}
async function createInvoiceForSalesOrder(userId, soId, ctx) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    return await db.transaction(async (tx) => {
      const soScope = companyId ? (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId), (0, import_drizzle_orm11.eq)(salesOrders.companyId, companyId)) : (0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(salesOrders.id, soId), (0, import_drizzle_orm11.eq)(salesOrders.userId, userId));
      const [so] = mcReady ? await tx.select().from(salesOrders).where(soScope) : (await tx.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
        normalizeLegacySalesOrder
      );
      if (!so) throw new Error("Sales Order tidak ditemukan.");
      if (so.state === "cancelled") {
        throw new Error(`Order ${so.orderNumber} berstatus Dibatalkan dan tidak dapat difakturkan.`);
      }
      if (mcReady && companyId) {
        const [hasStep6Do] = await tx.select({ id: internalWarehouseDos.id }).from(internalWarehouseDos).where(
          (0, import_drizzle_orm11.and)(
            (0, import_drizzle_orm11.or)(
              (0, import_drizzle_orm11.eq)(internalWarehouseDos.salesOrderId, so.id),
              (0, import_drizzle_orm11.eq)(internalWarehouseDos.tradingSalesOrderId, so.id)
            ),
            (0, import_drizzle_orm11.eq)(internalWarehouseDos.status, "done"),
            (0, import_drizzle_orm11.eq)(internalWarehouseDos.stockDeducted, true)
          )
        ).limit(1);
        if (hasStep6Do) {
          const { createShiServiceInvoiceDraft: createShiServiceInvoiceDraft2, createTradingSalesInvoiceDraft: createTradingSalesInvoiceDraft2 } = await Promise.resolve().then(() => (init_step6(), step6_exports));
          if (so.soScope === "trading_customer_so") {
            const res2 = await createTradingSalesInvoiceDraft2(
              userId,
              { salesOrderId: so.id },
              ctx
            );
            return { invoice: res2.invoice, alreadyBilled: false };
          }
          const res = await createShiServiceInvoiceDraft2(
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
      const invWhere = (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(invoices.userId, userId),
        (0, import_drizzle_orm11.eq)(invoices.salesOrderId, so.id),
        (0, import_drizzle_orm11.eq)(invoices.moveType, "out_invoice")
      );
      const existingInvoices = mcReady ? await tx.select().from(invoices).where(invWhere) : (await tx.select(LEGACY_INVOICE_COLS).from(invoices).where(invWhere)).map(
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
          alreadyBilled: true
        };
      }
      let invoiceNumber;
      if (mcReady && companyId) {
        invoiceNumber = await getNextCompanySequence(tx, companyId, "INV");
      } else {
        const invCountRow = await tx.select({ count: import_drizzle_orm11.sql`count(*)::int` }).from(invoices).where((0, import_drizzle_orm11.eq)(invoices.userId, userId));
        const invSeq = (invCountRow[0]?.count || 0) + 1;
        invoiceNumber = `INV-2026-${String(invSeq).padStart(3, "0")}`;
      }
      const [prod] = so.productId ? mcReady ? await tx.select().from(products).where((0, import_drizzle_orm11.eq)(products.id, so.productId)) : (await tx.select(LEGACY_PRODUCT_COLS).from(products).where((0, import_drizzle_orm11.eq)(products.id, so.productId))).map(normalizeLegacyProduct) : [void 0];
      const qtyText = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(
        deliveredQty
      );
      const soInvValues = {
        userId,
        ...companyId ? {
          companyId,
          createdByUserId: ctx?.actorUserId ?? userId,
          invoiceScope: ctx?.companyRole === "trading" ? "trading_customer_sales" : "shi_maklon_service"
        } : {},
        invoiceNumber,
        moveType: "out_invoice",
        partnerId: so.clientId,
        salesOrderId: so.id,
        purchaseOrderId: null,
        description: `Faktur Penjualan ${prod?.name || ""} (${qtyText} ${prod?.uom || "Unit"} Terkirim - ${so.orderNumber})`,
        amount: remainingBill,
        state: "posted",
        dueDate: addDaysDate2(7)
      };
      const [created] = mcReady ? await tx.insert(invoices).values(soInvValues).returning() : (await tx.insert(invoices).values(soInvValues).returning(LEGACY_INVOICE_COLS)).map(normalizeLegacyInvoice);
      const nextState = LOCKED_SO_STATES2.has(so.state) ? "invoiced" : "invoiced_unlocked";
      await tx.update(salesOrders).set({ state: nextState }).where((0, import_drizzle_orm11.eq)(salesOrders.id, so.id));
      const isCrossCo = Boolean(ctx?.isCrossCompanyFinanceSession);
      await writeAuditLog(tx, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: isCrossCo ? "cross_company_finance_invoice" : "post_invoice",
        entityType: "invoice",
        entityId: created.id,
        summary: isCrossCo ? `[Cross-Company Finance] Menerbitkan & memposting faktur ${created.invoiceNumber} dari ${so.orderNumber}` : `Menerbitkan & memposting faktur ${created.invoiceNumber} dari ${so.orderNumber}`,
        afterJson: JSON.stringify({
          invoiceNumber: created.invoiceNumber,
          salesOrderId: so.id,
          orderNumber: so.orderNumber,
          amount: created.amount,
          state: created.state,
          sourceAction: "create_so_invoice",
          crossCompanyFinance: isCrossCo
        })
      });
      return { invoice: created, alreadyBilled: false };
    });
  } catch (error) {
    console.error("Database query failed in createInvoiceForSalesOrder:", error);
    throw new Error(
      error instanceof Error ? error.message : "Gagal membuat faktur untuk Sales Order.",
      { cause: error }
    );
  }
}
async function approvePurchaseRequest(userId, prId, notes, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [pr] = await tx.select().from(purchaseRequests).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(purchaseRequests.id, prId), (0, import_drizzle_orm11.eq)(purchaseRequests.companyId, shiCompanyId)));
    if (!pr) throw new Error("Purchase Request tidak ditemukan.");
    if (pr.approvalStatus !== "pending_approval" && pr.approvalStatus !== "draft") {
      throw new Error(`PR ${pr.prNumber} berstatus "${pr.approvalStatus}" dan tidak dapat disetujui lagi.`);
    }
    const [updated] = await tx.update(purchaseRequests).set({
      approvalStatus: "approved",
      approvedByUserId: ctx.actorUserId ?? userId,
      approvedAt: /* @__PURE__ */ new Date(),
      ...notes ? { notes: notes.trim() } : {}
    }).where((0, import_drizzle_orm11.eq)(purchaseRequests.id, pr.id)).returning();
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "approve_purchase_request",
      entityType: "purchase_request",
      entityId: pr.id,
      summary: `Menyetujui PR ${pr.prNumber} (${pr.componentName} kekurangan ${pr.shortageQty} ${pr.uom})`,
      afterJson: JSON.stringify({
        prNumber: pr.prNumber,
        shortageQty: pr.shortageQty,
        tradingOwnerId: pr.tradingOwnerId,
        approvalStatus: "approved"
      })
    });
    return updated;
  });
}
async function rejectPurchaseRequest(userId, prId, notes, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [pr] = await tx.select().from(purchaseRequests).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(purchaseRequests.id, prId), (0, import_drizzle_orm11.eq)(purchaseRequests.companyId, shiCompanyId)));
    if (!pr) throw new Error("Purchase Request tidak ditemukan.");
    if (pr.approvalStatus !== "pending_approval" && pr.approvalStatus !== "draft") {
      throw new Error(`PR ${pr.prNumber} berstatus "${pr.approvalStatus}" dan tidak dapat ditolak.`);
    }
    const [updated] = await tx.update(purchaseRequests).set({
      approvalStatus: "rejected",
      approvedByUserId: ctx.actorUserId ?? userId,
      approvedAt: /* @__PURE__ */ new Date(),
      ...notes ? { notes: notes.trim() } : {}
    }).where((0, import_drizzle_orm11.eq)(purchaseRequests.id, pr.id)).returning();
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "reject_purchase_request",
      entityType: "purchase_request",
      entityId: pr.id,
      summary: `Menolak PR ${pr.prNumber}`
    });
    return updated;
  });
}
async function recalculateMoMaterials(userId, moId, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [mo] = await tx.select().from(manufacturingOrders).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(manufacturingOrders.id, moId), (0, import_drizzle_orm11.eq)(manufacturingOrders.companyId, shiCompanyId)));
    if (!mo) throw new Error("Manufacturing Order tidak ditemukan.");
    const moves = await tx.select().from(moMaterialMoves).where((0, import_drizzle_orm11.eq)(moMaterialMoves.moId, mo.id));
    for (const move of moves) {
      if (move.status === "shortage_pr" || move.status === "shortage_po" || move.status === "shortage_client") {
        await recalculateWaitingMosForProduct(tx, userId, move.componentId);
      }
    }
    const [refreshed] = await tx.select().from(manufacturingOrders).where((0, import_drizzle_orm11.eq)(manufacturingOrders.id, mo.id));
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "recalculate_mo_materials",
      entityType: "manufacturing_order",
      entityId: mo.id,
      summary: `Mengecek ulang ketersediaan stok untuk ${mo.moNumber} (materialStatus=${refreshed?.materialStatus})`
    });
    return refreshed;
  });
}
async function createComponentPickingForMo(userId, moId, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [mo] = await tx.select().from(manufacturingOrders).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(manufacturingOrders.id, moId), (0, import_drizzle_orm11.eq)(manufacturingOrders.companyId, shiCompanyId)));
    if (!mo) throw new Error("Manufacturing Order tidak ditemukan.");
    if (mo.stage === "cancelled" || mo.stage === "done") {
      throw new Error(`MO ${mo.moNumber} berstatus ${mo.stage} dan tidak dapat membuat picking.`);
    }
    const moves = await tx.select().from(moMaterialMoves).where((0, import_drizzle_orm11.eq)(moMaterialMoves.moId, mo.id));
    const existingPickings = await tx.select().from(componentPickingRequests).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(componentPickingRequests.moId, mo.id),
        import_drizzle_orm11.sql`${componentPickingRequests.status} <> 'cancelled'`
      )
    );
    const existingPickIds = existingPickings.map((p) => p.id);
    const existingPickLines = existingPickIds.length > 0 ? await tx.select().from(componentPickingLines).where((0, import_drizzle_orm11.inArray)(componentPickingLines.pickingRequestId, existingPickIds)) : [];
    const allocatedByComp = /* @__PURE__ */ new Map();
    for (const pl of existingPickLines) {
      allocatedByComp.set(
        pl.componentId,
        (allocatedByComp.get(pl.componentId) || 0) + Number(pl.qtyRequested || 0)
      );
    }
    const allocationsToCreate = [];
    for (const move of moves) {
      const targetQty = Number(move.qtyReserved || 0);
      const alreadyOnPicking = allocatedByComp.get(move.componentId) || 0;
      const missingOnPicking = Number(Math.max(0, targetQty - alreadyOnPicking).toFixed(3));
      if (missingOnPicking <= 1e-3) continue;
      if (move.lotId) {
        const [lot] = await tx.select().from(stockLots).where((0, import_drizzle_orm11.eq)(stockLots.id, move.lotId));
        if (lot) {
          allocationsToCreate.push({
            componentId: move.componentId,
            lotId: lot.id,
            lotNumber: lot.lotNumber,
            expiryDate: lot.expiryDate ?? null,
            fromLocation: lot.warehouseLocation,
            qty: missingOnPicking
          });
        }
      }
    }
    if (allocationsToCreate.length === 0) {
      throw new Error("Semua komponen yang tereservasi sudah memiliki dokumen Picking Request.");
    }
    const pickNumber = await getNextCompanySequence(tx, shiCompanyId, "PICK");
    const [created] = await tx.insert(componentPickingRequests).values({
      companyId: shiCompanyId,
      pickNumber,
      salesOrderId: mo.salesOrderId,
      moId: mo.id,
      ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
      status: "waiting_warehouse",
      notes: `Picking komponen ${mo.moNumber}`
    }).returning();
    await tx.insert(componentPickingLines).values(
      allocationsToCreate.map((a) => ({
        pickingRequestId: created.id,
        componentId: a.componentId,
        lotId: a.lotId,
        lotNumber: a.lotNumber,
        expiryDate: a.expiryDate,
        fromLocation: a.fromLocation,
        toLocation: "WH-SHI/Production",
        qtyRequested: a.qty.toFixed(3),
        qtyPickedActual: "0.000",
        qtyReceivedProduction: "0.000"
      }))
    );
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "create_component_picking",
      entityType: "component_picking_request",
      entityId: created.id,
      summary: `Membuat Picking Request ${created.pickNumber} untuk ${mo.moNumber}`
    });
    return created;
  });
}
async function pickComponentRequest(userId, pickingId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [picking] = await tx.select().from(componentPickingRequests).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(componentPickingRequests.id, pickingId),
        (0, import_drizzle_orm11.eq)(componentPickingRequests.companyId, shiCompanyId)
      )
    ).for("update");
    if (!picking) throw new Error("Dokumen Component Picking tidak ditemukan.");
    if (picking.status !== "waiting_warehouse" && picking.status !== "partially_picked") {
      throw new Error(`Picking ${picking.pickNumber} berstatus "${picking.status}" dan tidak dapat dipick lagi.`);
    }
    const [mo] = await tx.select().from(manufacturingOrders).where((0, import_drizzle_orm11.eq)(manufacturingOrders.id, picking.moId));
    if (!mo) throw new Error("Manufacturing Order terkait tidak ditemukan.");
    const lines = await tx.select().from(componentPickingLines).where((0, import_drizzle_orm11.eq)(componentPickingLines.pickingRequestId, picking.id)).orderBy((0, import_drizzle_orm11.asc)(componentPickingLines.id));
    if (lines.length === 0) throw new Error("Picking Request tidak memiliki baris komponen.");
    const inputMap = /* @__PURE__ */ new Map();
    if (Array.isArray(input?.lines)) {
      for (const l of input.lines) {
        inputMap.set(Number(l.lineId), l);
      }
    }
    let allLinesFulfilled = true;
    for (const line of lines) {
      const override = inputMap.get(line.id);
      const remainingToPick = Math.max(0, Number(line.qtyRequested) - Number(line.qtyPickedActual));
      const qtyToPick = override?.qtyPicked !== void 0 ? Math.max(0, Math.min(remainingToPick, Number(override.qtyPicked))) : remainingToPick;
      if (qtyToPick <= 1e-4) {
        if (Number(line.qtyPickedActual) + 1e-3 < Number(line.qtyRequested)) {
          allLinesFulfilled = false;
        }
        continue;
      }
      const targetLotId = override?.lotId || line.lotId;
      if (!targetLotId) {
        throw new Error(`Lot sumber untuk komponen #${line.componentId} wajib dipilih.`);
      }
      const [lot] = await tx.select().from(stockLots).where((0, import_drizzle_orm11.eq)(stockLots.id, targetLotId)).for("update");
      if (!lot) throw new Error(`Lot #${targetLotId} tidak ditemukan.`);
      if (lot.qcStatus !== "passed" || lot.stockStatus !== "available") {
        throw new Error(`Lot ${lot.lotNumber} tidak berstatus available / passed QC.`);
      }
      if (picking.ownerCompanyId && lot.ownerCompanyId && lot.ownerCompanyId !== picking.ownerCompanyId) {
        throw new Error(
          `Lot ${lot.lotNumber} bukan milik Trading pemilik order (owner mismatch).`
        );
      }
      const onHand = Number(lot.qtyOnHand);
      if (onHand + 1e-3 < qtyToPick) {
        throw new Error(`Saldo lot ${lot.lotNumber} (${onHand}) tidak cukup untuk picking ${qtyToPick}.`);
      }
      const nextOnHand = Math.max(0, onHand - qtyToPick);
      const nextReserved = Math.max(0, Number(lot.qtyReserved) - qtyToPick);
      await tx.update(stockLots).set({
        qtyOnHand: nextOnHand.toFixed(2),
        qtyReserved: nextReserved.toFixed(2)
      }).where((0, import_drizzle_orm11.eq)(stockLots.id, lot.id));
      const nextLinePicked = Number((Number(line.qtyPickedActual) + qtyToPick).toFixed(3));
      if (nextLinePicked + 1e-3 < Number(line.qtyRequested)) {
        allLinesFulfilled = false;
      }
      await tx.update(componentPickingLines).set({
        lotId: lot.id,
        lotNumber: lot.lotNumber,
        expiryDate: lot.expiryDate ?? null,
        qtyPickedActual: nextLinePicked.toFixed(3)
      }).where((0, import_drizzle_orm11.eq)(componentPickingLines.id, line.id));
      const [moMove] = await tx.select().from(moMaterialMoves).where(
        (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(moMaterialMoves.moId, mo.id),
          (0, import_drizzle_orm11.eq)(moMaterialMoves.componentId, line.componentId)
        )
      ).limit(1);
      if (moMove) {
        const nextMoPicked = Number((Number(moMove.qtyPicked || 0) + qtyToPick).toFixed(3));
        await tx.update(moMaterialMoves).set({ qtyPicked: nextMoPicked.toFixed(3) }).where((0, import_drizzle_orm11.eq)(moMaterialMoves.id, moMove.id));
      }
      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: picking.ownerCompanyId ?? mo.ownerCompanyId ?? shiCompanyId,
        productId: line.componentId,
        lotId: lot.id,
        fromLocation: line.fromLocation || lot.warehouseLocation || "WH-SHI/RM",
        toLocation: "WH-SHI/Production",
        qty: qtyToPick.toFixed(3),
        stockStatus: "reserved",
        sourceDocType: "component_picking",
        sourceDocId: picking.id,
        sourceDocNumber: picking.pickNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Picking komponen ${mo.moNumber} lot ${lot.lotNumber}`
      });
    }
    const nextStatus = allLinesFulfilled ? "picked_by_warehouse" : "partially_picked";
    const [updatedPicking] = await tx.update(componentPickingRequests).set({
      status: nextStatus,
      pickedByUserId: ctx.actorUserId ?? userId,
      pickedAt: /* @__PURE__ */ new Date(),
      ...input?.notes ? { notes: input.notes.trim() } : {}
    }).where((0, import_drizzle_orm11.eq)(componentPickingRequests.id, picking.id)).returning();
    await tx.update(manufacturingOrders).set({ materialStatus: "picked_waiting_production" }).where((0, import_drizzle_orm11.eq)(manufacturingOrders.id, mo.id));
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "pick_components",
      entityType: "component_picking_request",
      entityId: picking.id,
      summary: `Gudang SHI menyelesaikan picking ${picking.pickNumber} untuk ${mo.moNumber} (status=${nextStatus})`,
      afterJson: JSON.stringify({
        pickNumber: picking.pickNumber,
        moId: mo.id,
        moNumber: mo.moNumber,
        ownerCompanyId: picking.ownerCompanyId,
        status: nextStatus
      })
    });
    return updatedPicking;
  });
}
async function confirmProductionComponentReceipt(userId, pickingId, notes, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [picking] = await tx.select().from(componentPickingRequests).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(componentPickingRequests.id, pickingId),
        (0, import_drizzle_orm11.eq)(componentPickingRequests.companyId, shiCompanyId)
      )
    ).for("update");
    if (!picking) throw new Error("Dokumen Component Picking tidak ditemukan.");
    if (picking.status !== "picked_by_warehouse" && picking.status !== "partially_picked") {
      throw new Error(
        `Picking ${picking.pickNumber} harus dipick oleh Gudang terlebih dahulu (status saat ini: ${picking.status}).`
      );
    }
    const lines = await tx.select().from(componentPickingLines).where((0, import_drizzle_orm11.eq)(componentPickingLines.pickingRequestId, picking.id));
    for (const line of lines) {
      await tx.update(componentPickingLines).set({ qtyReceivedProduction: line.qtyPickedActual }).where((0, import_drizzle_orm11.eq)(componentPickingLines.id, line.id));
    }
    const [updatedPicking] = await tx.update(componentPickingRequests).set({
      status: "received_by_production",
      productionReceivedByUserId: ctx.actorUserId ?? userId,
      productionReceivedAt: /* @__PURE__ */ new Date(),
      validatedByUserId: ctx.actorUserId ?? userId,
      validatedAt: /* @__PURE__ */ new Date(),
      ...notes ? { notes: notes.trim() } : {}
    }).where((0, import_drizzle_orm11.eq)(componentPickingRequests.id, picking.id)).returning();
    await tx.update(moMaterialMoves).set({ status: "picked" }).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(moMaterialMoves.moId, picking.moId),
        (0, import_drizzle_orm11.eq)(moMaterialMoves.status, "ready")
      )
    );
    await tx.update(manufacturingOrders).set({ materialStatus: "issued_to_production" }).where((0, import_drizzle_orm11.eq)(manufacturingOrders.id, picking.moId));
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "confirm_production_material_receipt",
      entityType: "component_picking_request",
      entityId: picking.id,
      summary: `Produksi mengonfirmasi penerimaan komponen ${picking.pickNumber} untuk MO #${picking.moId}`
    });
    return updatedPicking;
  });
}
async function reportProductionOutput(userId, moId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [mo] = await tx.select().from(manufacturingOrders).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(manufacturingOrders.id, moId), (0, import_drizzle_orm11.eq)(manufacturingOrders.companyId, shiCompanyId)));
    if (!mo) throw new Error("Manufacturing Order tidak ditemukan.");
    if (mo.stage === "cancelled" || mo.stage === "done") {
      throw new Error(`MO ${mo.moNumber} berstatus "${mo.stage}" dan tidak dapat menerima laporan output.`);
    }
    const pickings = await tx.select().from(componentPickingRequests).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(componentPickingRequests.moId, mo.id),
        import_drizzle_orm11.sql`${componentPickingRequests.status} <> 'cancelled'`
      )
    );
    const hasReceivedPicking = pickings.some(
      (p) => p.status === "received_by_production" || p.status === "done"
    );
    if (pickings.length > 0 && !hasReceivedPicking) {
      throw new Error(
        "Produksi wajib mengonfirmasi penerimaan komponen dari Gudang sebelum mencatat hasil produksi."
      );
    }
    const actualQty = Math.max(0, Number(input.actualQtyProduced));
    const rejectQty = Math.max(0, Number(input.rejectQty || 0));
    const wasteQty = Math.max(0, Number(input.wasteQty || 0));
    const plannedQty = Math.max(1, Number(mo.qtyToProduce));
    const yieldPct = Number((actualQty / plannedQty * 100).toFixed(2));
    const lotNum = input.batchLotNumber?.trim() || mo.batchLotNumber;
    const expDate = input.expiryDate?.trim() || addYearsDate(2);
    const [createdOutput] = await tx.insert(productionOutputs).values({
      companyId: shiCompanyId,
      moId: mo.id,
      operatorUserId: ctx.actorUserId ?? userId,
      actualQtyProduced: actualQty.toFixed(2),
      rejectQty: rejectQty.toFixed(2),
      wasteQty: wasteQty.toFixed(2),
      yieldPercent: yieldPct.toFixed(2),
      batchLotNumber: lotNum,
      expiryDate: expDate,
      status: "reported",
      notes: input.notes?.trim() || null,
      reportedAt: /* @__PURE__ */ new Date()
    }).returning();
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "report_production_output",
      entityType: "production_output",
      entityId: createdOutput.id,
      summary: `Operator melaporkan output ${mo.moNumber}: aktual=${actualQty}, reject=${rejectQty}, waste=${wasteQty}, yield=${yieldPct}%`,
      afterJson: JSON.stringify({
        moId: mo.id,
        moNumber: mo.moNumber,
        actualQtyProduced: actualQty,
        rejectQty,
        wasteQty,
        yieldPercent: yieldPct,
        status: "reported"
      })
    });
    return createdOutput;
  });
}
async function validateMoCompletion(userId, moId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [mo] = await tx.select().from(manufacturingOrders).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(manufacturingOrders.id, moId), (0, import_drizzle_orm11.eq)(manufacturingOrders.companyId, shiCompanyId))).for("update");
    if (!mo) throw new Error("Manufacturing Order tidak ditemukan.");
    if (mo.stage === "cancelled" || mo.stage === "done") {
      throw new Error(`MO ${mo.moNumber} sudah berstatus "${mo.stage}".`);
    }
    const pickings = await tx.select().from(componentPickingRequests).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(componentPickingRequests.moId, mo.id),
        import_drizzle_orm11.sql`${componentPickingRequests.status} <> 'cancelled'`
      )
    );
    const hasPendingPicking = pickings.some(
      (p) => p.status === "waiting_warehouse" || p.status === "partially_picked" || p.status === "picked_by_warehouse"
    );
    if (pickings.length === 0 || hasPendingPicking) {
      throw new Error(
        "Seluruh picking komponen harus sudah dipick Gudang dan diterima Produksi sebelum Leader memvalidasi selesai MO."
      );
    }
    const existingOutputs = await tx.select().from(productionOutputs).where((0, import_drizzle_orm11.eq)(productionOutputs.moId, mo.id)).orderBy((0, import_drizzle_orm11.desc)(productionOutputs.id));
    let targetOutput = (input?.outputId ? existingOutputs.find((o) => o.id === input.outputId) : existingOutputs.find((o) => o.status === "reported")) || existingOutputs[0];
    if (!targetOutput) {
      if (input?.actualQtyProduced === void 0) {
        throw new Error("Belum ada laporan hasil produksi. Input hasil aktual terlebih dahulu.");
      }
      const actualNum = Math.max(0, Number(input.actualQtyProduced));
      const rejectNum = Math.max(0, Number(input.rejectQty || 0));
      const wasteNum = Math.max(0, Number(input.wasteQty || 0));
      const yieldPct = Number((actualNum / Math.max(1, Number(mo.qtyToProduce)) * 100).toFixed(2));
      const [inserted] = await tx.insert(productionOutputs).values({
        companyId: shiCompanyId,
        moId: mo.id,
        operatorUserId: ctx.actorUserId ?? userId,
        leaderUserId: ctx.actorUserId ?? userId,
        actualQtyProduced: actualNum.toFixed(2),
        rejectQty: rejectNum.toFixed(2),
        wasteQty: wasteNum.toFixed(2),
        yieldPercent: yieldPct.toFixed(2),
        batchLotNumber: input.batchLotNumber?.trim() || mo.batchLotNumber,
        expiryDate: input.expiryDate?.trim() || addYearsDate(2),
        status: "validated",
        notes: input.notes?.trim() || null,
        reportedAt: /* @__PURE__ */ new Date(),
        validatedAt: /* @__PURE__ */ new Date()
      }).returning();
      targetOutput = inserted;
    } else {
      const actualNum = input?.actualQtyProduced !== void 0 ? Math.max(0, Number(input.actualQtyProduced)) : Number(targetOutput.actualQtyProduced);
      const rejectNum = input?.rejectQty !== void 0 ? Math.max(0, Number(input.rejectQty)) : Number(targetOutput.rejectQty || 0);
      const wasteNum = input?.wasteQty !== void 0 ? Math.max(0, Number(input.wasteQty)) : Number(targetOutput.wasteQty || 0);
      const yieldPct = Number((actualNum / Math.max(1, Number(mo.qtyToProduce)) * 100).toFixed(2));
      const [updatedOutput] = await tx.update(productionOutputs).set({
        leaderUserId: ctx.actorUserId ?? userId,
        actualQtyProduced: actualNum.toFixed(2),
        rejectQty: rejectNum.toFixed(2),
        wasteQty: wasteNum.toFixed(2),
        yieldPercent: yieldPct.toFixed(2),
        batchLotNumber: input?.batchLotNumber?.trim() || targetOutput.batchLotNumber,
        expiryDate: input?.expiryDate?.trim() || targetOutput.expiryDate || addYearsDate(2),
        status: "validated",
        notes: input?.notes !== void 0 ? input.notes.trim() || null : targetOutput.notes,
        validatedAt: /* @__PURE__ */ new Date()
      }).where((0, import_drizzle_orm11.eq)(productionOutputs.id, targetOutput.id)).returning();
      targetOutput = updatedOutput;
    }
    const moves = await tx.select().from(moMaterialMoves).where((0, import_drizzle_orm11.eq)(moMaterialMoves.moId, mo.id));
    for (const move of moves) {
      const pickedQty = Number(move.qtyPicked || 0);
      const returnedQty = Number(move.qtyReturned || 0);
      const consumedQty = Number(Math.max(0, pickedQty - returnedQty).toFixed(3));
      await tx.update(moMaterialMoves).set({
        qtyConsumed: consumedQty > 0 ? consumedQty.toFixed(3) : move.qtyRequired,
        status: "consumed"
      }).where((0, import_drizzle_orm11.eq)(moMaterialMoves.id, move.id));
    }
    await tx.update(componentPickingRequests).set({ status: "done" }).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(componentPickingRequests.moId, mo.id),
        (0, import_drizzle_orm11.eq)(componentPickingRequests.status, "received_by_production")
      )
    );
    const scrapTotal = Number(targetOutput.rejectQty || 0) + Number(targetOutput.wasteQty || 0);
    if (scrapTotal > 0) {
      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
        productId: mo.productId,
        lotId: null,
        fromLocation: "WH-SHI/Production",
        toLocation: "WH-SHI/Scrap",
        qty: scrapTotal.toFixed(3),
        stockStatus: "rejected",
        sourceDocType: "production_scrap",
        sourceDocId: mo.id,
        sourceDocNumber: mo.moNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Reject (${targetOutput.rejectQty}) + Waste (${targetOutput.wasteQty}) batch ${targetOutput.batchLotNumber}`
      });
    }
    const [updatedMo] = await tx.update(manufacturingOrders).set({
      qtyProduced: targetOutput.actualQtyProduced,
      rejectQty: targetOutput.rejectQty,
      wasteQty: targetOutput.wasteQty,
      yieldPercent: targetOutput.yieldPercent,
      batchLotNumber: targetOutput.batchLotNumber,
      stage: "qc_passed",
      validatedByUserId: ctx.actorUserId ?? userId,
      validatedAt: /* @__PURE__ */ new Date()
    }).where((0, import_drizzle_orm11.eq)(manufacturingOrders.id, mo.id)).returning();
    const [existingTransfer] = await tx.select().from(fgReceiptTransfers).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(fgReceiptTransfers.moId, mo.id),
        (0, import_drizzle_orm11.eq)(fgReceiptTransfers.productionOutputId, targetOutput.id)
      )
    ).limit(1);
    let fgTransfer = existingTransfer;
    if (!fgTransfer && Number(targetOutput.actualQtyProduced) > 0) {
      const transferNumber = await getNextCompanySequence(tx, shiCompanyId, "FGT");
      const [createdTransfer] = await tx.insert(fgReceiptTransfers).values({
        companyId: shiCompanyId,
        ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
        transferNumber,
        moId: mo.id,
        productionOutputId: targetOutput.id,
        productId: mo.productId,
        lotNumber: targetOutput.batchLotNumber,
        expiryDate: targetOutput.expiryDate || addYearsDate(2),
        fromLocation: "WH-SHI/Production",
        toLocation: "WH-SHI/FG",
        qtyExpected: targetOutput.actualQtyProduced,
        actualQtyReceived: "0.00",
        rejectQty: targetOutput.rejectQty,
        status: "pending_warehouse",
        createdByUserId: ctx.actorUserId ?? userId,
        notes: `Transfer FG hasil produksi ${mo.moNumber}`
      }).returning();
      fgTransfer = createdTransfer;
    }
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "validate_mo_completion",
      entityType: "manufacturing_order",
      entityId: mo.id,
      summary: `Leader memvalidasi selesai ${mo.moNumber} (hasil=${targetOutput.actualQtyProduced}, reject=${targetOutput.rejectQty}, waste=${targetOutput.wasteQty}, FGT=${fgTransfer?.transferNumber || "-"})`,
      afterJson: JSON.stringify({
        moNumber: mo.moNumber,
        outputId: targetOutput.id,
        actualQtyProduced: targetOutput.actualQtyProduced,
        rejectQty: targetOutput.rejectQty,
        wasteQty: targetOutput.wasteQty,
        yieldPercent: targetOutput.yieldPercent,
        fgTransferNumber: fgTransfer?.transferNumber ?? null,
        ownerCompanyId: mo.ownerCompanyId
      })
    });
    return { manufacturingOrder: updatedMo, productionOutput: targetOutput, fgTransfer };
  });
}
async function receiveFgTransfer(userId, transferId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [transfer] = await tx.select().from(fgReceiptTransfers).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(fgReceiptTransfers.id, transferId),
        (0, import_drizzle_orm11.eq)(fgReceiptTransfers.companyId, shiCompanyId)
      )
    ).for("update");
    if (!transfer) throw new Error("Dokumen FG Receipt Transfer tidak ditemukan.");
    if (transfer.status === "received") {
      throw new Error(`Transfer FG ${transfer.transferNumber} sudah diterima di Gudang FG.`);
    }
    const qtyReceived = input?.actualQtyReceived !== void 0 ? Math.max(0.01, Number(input.actualQtyReceived)) : Number(transfer.qtyExpected);
    const [mo] = await tx.select().from(manufacturingOrders).where((0, import_drizzle_orm11.eq)(manufacturingOrders.id, transfer.moId));
    if (!mo) throw new Error("Manufacturing Order terkait tidak ditemukan.");
    const [fgLoc] = await tx.select().from(warehouseLocations).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(warehouseLocations.companyId, shiCompanyId),
        (0, import_drizzle_orm11.eq)(warehouseLocations.code, "WH-SHI/FG")
      )
    ).limit(1);
    const [existingLot] = await tx.select().from(stockLots).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(stockLots.userId, userId),
        (0, import_drizzle_orm11.eq)(stockLots.productId, transfer.productId),
        (0, import_drizzle_orm11.eq)(stockLots.lotNumber, transfer.lotNumber),
        (0, import_drizzle_orm11.eq)(stockLots.warehouseLocation, "WH-SHI/FG"),
        (0, import_drizzle_orm11.eq)(stockLots.ownerCompanyId, transfer.ownerCompanyId)
      )
    ).limit(1);
    let fgLot;
    if (existingLot) {
      const nextQty = Number(existingLot.qtyOnHand) + qtyReceived;
      const [updatedLot] = await tx.update(stockLots).set({ qtyOnHand: nextQty.toFixed(2), stockStatus: "available", qcStatus: "passed" }).where((0, import_drizzle_orm11.eq)(stockLots.id, existingLot.id)).returning();
      fgLot = updatedLot;
    } else {
      const [insertedLot] = await tx.insert(stockLots).values({
        userId,
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: transfer.ownerCompanyId,
        ownershipType: transfer.ownerCompanyId === shiCompanyId ? "shi_owned" : "trading_owned",
        warehouseId: fgLoc?.warehouseId ?? null,
        locationId: fgLoc?.id ?? null,
        stockStatus: "available",
        productId: transfer.productId,
        lotNumber: transfer.lotNumber,
        warehouseLocation: "WH-SHI/FG",
        ownerPartnerId: mo.clientId,
        qtyOnHand: qtyReceived.toFixed(2),
        qtyReserved: "0.00",
        expiryDate: transfer.expiryDate || addYearsDate(2),
        qcStatus: "passed"
      }).returning();
      fgLot = insertedLot;
    }
    await tx.insert(stockMoves).values({
      companyId: shiCompanyId,
      physicalCompanyId: shiCompanyId,
      ownerCompanyId: transfer.ownerCompanyId,
      productId: transfer.productId,
      lotId: fgLot.id,
      fromLocation: transfer.fromLocation || "WH-SHI/Production",
      toLocation: transfer.toLocation || "WH-SHI/FG",
      qty: qtyReceived.toFixed(3),
      stockStatus: "available",
      sourceDocType: "fg_receipt_transfer",
      sourceDocId: transfer.id,
      sourceDocNumber: transfer.transferNumber,
      actorUserId: ctx.actorUserId ?? userId,
      notes: `Penerimaan FG ${mo.moNumber} ke WH-SHI/FG (owner Trading #${transfer.ownerCompanyId})`
    });
    const [updatedTransfer] = await tx.update(fgReceiptTransfers).set({
      actualQtyReceived: qtyReceived.toFixed(2),
      status: "received",
      receivedByUserId: ctx.actorUserId ?? userId,
      receivedAt: /* @__PURE__ */ new Date(),
      ...input?.notes ? { notes: input.notes.trim() } : {}
    }).where((0, import_drizzle_orm11.eq)(fgReceiptTransfers.id, transfer.id)).returning();
    const [updatedMo] = await tx.update(manufacturingOrders).set({
      stage: "done",
      completedAt: /* @__PURE__ */ new Date()
    }).where((0, import_drizzle_orm11.eq)(manufacturingOrders.id, mo.id)).returning();
    if (mo.salesOrderId) {
      const siblingMos = await tx.select().from(manufacturingOrders).where(
        (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(manufacturingOrders.salesOrderId, mo.salesOrderId),
          import_drizzle_orm11.sql`${manufacturingOrders.stage} <> 'cancelled'`
        )
      );
      const allDone = siblingMos.length > 0 && siblingMos.every((m) => m.stage === "done");
      if (allDone) {
        const [linkedSo] = await tx.select().from(salesOrders).where((0, import_drizzle_orm11.eq)(salesOrders.id, mo.salesOrderId));
        if (linkedSo && (linkedSo.state === "in_production" || linkedSo.state === "confirmed")) {
          await tx.update(salesOrders).set({ state: "ready" }).where((0, import_drizzle_orm11.eq)(salesOrders.id, linkedSo.id));
        }
      }
    }
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "receive_fg_transfer",
      entityType: "fg_receipt_transfer",
      entityId: transfer.id,
      summary: `Gudang SHI menerima FG ${transfer.transferNumber} (${qtyReceived} unit lot ${transfer.lotNumber}, owner Trading #${transfer.ownerCompanyId})`,
      afterJson: JSON.stringify({
        transferNumber: transfer.transferNumber,
        lotId: fgLot.id,
        lotNumber: fgLot.lotNumber,
        qtyReceived,
        ownerCompanyId: transfer.ownerCompanyId,
        warehouseLocation: "WH-SHI/FG"
      })
    });
    return { fgTransfer: updatedTransfer, stockLot: fgLot, manufacturingOrder: updatedMo };
  });
}
async function createMaterialReturn(userId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [mo] = await tx.select().from(manufacturingOrders).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(manufacturingOrders.id, input.moId), (0, import_drizzle_orm11.eq)(manufacturingOrders.companyId, shiCompanyId)));
    if (!mo) throw new Error("Manufacturing Order tidak ditemukan.");
    const cleanLines = (input.lines || []).filter((l) => Number(l.qtyReturned) > 0);
    if (cleanLines.length === 0) {
      throw new Error("Minimal 1 baris sisa komponen dengan kuantitas > 0 wajib diisi.");
    }
    const moves = await tx.select().from(moMaterialMoves).where((0, import_drizzle_orm11.eq)(moMaterialMoves.moId, mo.id));
    for (const line of cleanLines) {
      const move = moves.find((m) => m.componentId === line.componentId);
      if (move) {
        const picked = Number(move.qtyPicked || 0);
        const alreadyReturned = Number(move.qtyReturned || 0);
        if (picked > 0 && alreadyReturned + Number(line.qtyReturned) > picked + 1e-3) {
          throw new Error(
            `Qty retur komponen #${line.componentId} melebihi sisa yang dipick (sisa max ${Math.max(0, picked - alreadyReturned)}).`
          );
        }
      }
    }
    const returnNumber = await getNextCompanySequence(tx, shiCompanyId, "RET");
    const [created] = await tx.insert(materialReturns).values({
      companyId: shiCompanyId,
      ownerCompanyId: mo.ownerCompanyId ?? shiCompanyId,
      returnNumber,
      moId: mo.id,
      pickingRequestId: input.pickingRequestId ?? null,
      fromLocation: "WH-SHI/Production",
      toLocation: "WH-SHI/RM",
      status: "requested",
      requestedByUserId: ctx.actorUserId ?? userId,
      requestedAt: /* @__PURE__ */ new Date(),
      notes: input.notes?.trim() || null
    }).returning();
    await tx.insert(materialReturnLines).values(
      cleanLines.map((l) => ({
        materialReturnId: created.id,
        componentId: l.componentId,
        lotId: l.lotId ?? null,
        lotNumber: l.lotNumber?.trim() || null,
        qtyReturned: Number(l.qtyReturned).toFixed(3),
        conditionStatus: l.conditionStatus === "damaged" ? "damaged" : "good",
        notes: l.notes?.trim() || null
      }))
    );
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "create_material_return",
      entityType: "material_return",
      entityId: created.id,
      summary: `Mengajukan Material Return ${created.returnNumber} untuk ${mo.moNumber}`
    });
    return created;
  });
}
async function receiveMaterialReturn(userId, returnId, notes, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [mr] = await tx.select().from(materialReturns).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(materialReturns.id, returnId), (0, import_drizzle_orm11.eq)(materialReturns.companyId, shiCompanyId))).for("update");
    if (!mr) throw new Error("Dokumen Material Return tidak ditemukan.");
    if (mr.status !== "requested") {
      throw new Error(`Material Return ${mr.returnNumber} berstatus "${mr.status}".`);
    }
    const lines = await tx.select().from(materialReturnLines).where((0, import_drizzle_orm11.eq)(materialReturnLines.materialReturnId, mr.id));
    const [rmLoc] = await tx.select().from(warehouseLocations).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(warehouseLocations.companyId, shiCompanyId),
        (0, import_drizzle_orm11.eq)(warehouseLocations.code, "WH-SHI/RM")
      )
    ).limit(1);
    for (const line of lines) {
      const qtyRet = Number(line.qtyReturned);
      const isGood = line.conditionStatus !== "damaged";
      const targetLocation = isGood ? "WH-SHI/RM" : "WH-SHI/Scrap";
      let targetLotId = line.lotId;
      if (isGood && targetLotId) {
        const [origLot] = await tx.select().from(stockLots).where((0, import_drizzle_orm11.eq)(stockLots.id, targetLotId)).for("update");
        if (origLot) {
          const nextQty = Number(origLot.qtyOnHand) + qtyRet;
          await tx.update(stockLots).set({
            qtyOnHand: nextQty.toFixed(2),
            stockStatus: "available"
          }).where((0, import_drizzle_orm11.eq)(stockLots.id, origLot.id));
        } else {
          targetLotId = null;
        }
      }
      if (isGood && !targetLotId) {
        const [newLot] = await tx.insert(stockLots).values({
          userId,
          companyId: shiCompanyId,
          physicalCompanyId: shiCompanyId,
          ownerCompanyId: mr.ownerCompanyId,
          ownershipType: mr.ownerCompanyId === shiCompanyId ? "shi_owned" : "trading_owned",
          warehouseId: rmLoc?.warehouseId ?? null,
          locationId: rmLoc?.id ?? null,
          stockStatus: "available",
          productId: line.componentId,
          lotNumber: line.lotNumber || `RET-${mr.returnNumber}-${line.componentId}`,
          warehouseLocation: "WH-SHI/RM",
          qtyOnHand: qtyRet.toFixed(2),
          qtyReserved: "0.00",
          expiryDate: addYearsDate(2),
          qcStatus: "passed"
        }).returning();
        targetLotId = newLot.id;
      }
      const [moMove] = await tx.select().from(moMaterialMoves).where(
        (0, import_drizzle_orm11.and)(
          (0, import_drizzle_orm11.eq)(moMaterialMoves.moId, mr.moId),
          (0, import_drizzle_orm11.eq)(moMaterialMoves.componentId, line.componentId)
        )
      ).limit(1);
      if (moMove) {
        const nextRet = Number((Number(moMove.qtyReturned || 0) + qtyRet).toFixed(3));
        const nextConsumed = Number(
          Math.max(0, Number(moMove.qtyPicked || moMove.qtyConsumed || 0) - nextRet).toFixed(3)
        );
        await tx.update(moMaterialMoves).set({
          qtyReturned: nextRet.toFixed(3),
          ...moMove.status === "consumed" ? { qtyConsumed: nextConsumed.toFixed(3) } : {}
        }).where((0, import_drizzle_orm11.eq)(moMaterialMoves.id, moMove.id));
      }
      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: mr.ownerCompanyId,
        productId: line.componentId,
        lotId: targetLotId,
        fromLocation: "WH-SHI/Production",
        toLocation: targetLocation,
        qty: qtyRet.toFixed(3),
        stockStatus: isGood ? "available" : "rejected",
        sourceDocType: "material_return",
        sourceDocId: mr.id,
        sourceDocNumber: mr.returnNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Retur sisa komponen MO #${mr.moId} (${line.conditionStatus})`
      });
    }
    const [updated] = await tx.update(materialReturns).set({
      status: "received_by_warehouse",
      receivedByUserId: ctx.actorUserId ?? userId,
      receivedAt: /* @__PURE__ */ new Date(),
      ...notes ? { notes: notes.trim() } : {}
    }).where((0, import_drizzle_orm11.eq)(materialReturns.id, mr.id)).returning();
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "receive_material_return",
      entityType: "material_return",
      entityId: mr.id,
      summary: `Gudang SHI menerima Material Return ${mr.returnNumber} kembali ke WH-SHI/RM (owner Trading #${mr.ownerCompanyId})`
    });
    return updated;
  });
}
async function cancelManufacturingOrder(userId, moId, reason, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif diperlukan.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [mo] = await tx.select().from(manufacturingOrders).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(manufacturingOrders.id, moId), (0, import_drizzle_orm11.eq)(manufacturingOrders.companyId, shiCompanyId))).for("update");
    if (!mo) throw new Error("Manufacturing Order tidak ditemukan.");
    if (mo.stage !== "draft" && mo.stage !== "material_check") {
      throw new Error("Hanya MO pada tahap Draft atau Cek Bahan sebelum produksi yang dapat dibatalkan.");
    }
    const pickings = await tx.select().from(componentPickingRequests).where((0, import_drizzle_orm11.eq)(componentPickingRequests.moId, mo.id));
    if (pickings.some(
      (p) => p.status === "picked_by_warehouse" || p.status === "received_by_production" || p.status === "done"
    )) {
      throw new Error("Komponen sudah dipick dari gudang. Gunakan Material Return terlebih dahulu.");
    }
    const moves = await tx.select().from(moMaterialMoves).where((0, import_drizzle_orm11.eq)(moMaterialMoves.moId, mo.id));
    for (const m of moves) {
      const reservedQty = Number(m.qtyReserved || 0);
      if (reservedQty > 0 && m.lotId) {
        const [lot] = await tx.select().from(stockLots).where((0, import_drizzle_orm11.eq)(stockLots.id, m.lotId));
        if (lot) {
          const nextRes = Math.max(0, Number(lot.qtyReserved) - reservedQty);
          await tx.update(stockLots).set({ qtyReserved: nextRes.toFixed(2) }).where((0, import_drizzle_orm11.eq)(stockLots.id, lot.id));
        }
      }
      await tx.update(moMaterialMoves).set({ qtyReserved: "0.000", status: "cancelled" }).where((0, import_drizzle_orm11.eq)(moMaterialMoves.id, m.id));
    }
    await tx.update(componentPickingRequests).set({ status: "cancelled" }).where((0, import_drizzle_orm11.eq)(componentPickingRequests.moId, mo.id));
    await tx.update(purchaseRequests).set({ approvalStatus: "cancelled" }).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(purchaseRequests.sourceMoId, mo.id),
        import_drizzle_orm11.sql`${purchaseRequests.approvalStatus} IN ('draft', 'pending_approval')`
      )
    );
    const [updated] = await tx.update(manufacturingOrders).set({
      stage: "cancelled",
      qcNotes: reason?.trim() || mo.qcNotes
    }).where((0, import_drizzle_orm11.eq)(manufacturingOrders.id, mo.id)).returning();
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "cancel_mo",
      entityType: "manufacturing_order",
      entityId: mo.id,
      summary: `Membatalkan MO ${mo.moNumber}`
    });
    return updated;
  });
}
async function createGoodsReceipt(userId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Skema Multi-Company & konteks perusahaan aktif PT SHI diperlukan.");
  }
  if (ctx.companyRole !== "manufacturer_maklon") {
    throw new Error("Hanya Gudang PT SHI yang berwenang mencatat Goods Receipt fisik.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [po] = await tx.select().from(purchaseOrders).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(purchaseOrders.id, input.poId),
        (0, import_drizzle_orm11.eq)(purchaseOrders.userId, userId),
        (0, import_drizzle_orm11.or)(
          (0, import_drizzle_orm11.eq)(purchaseOrders.physicalCompanyId, shiCompanyId),
          (0, import_drizzle_orm11.eq)(purchaseOrders.companyId, shiCompanyId)
        )
      )
    ).for("update");
    if (!po) {
      throw new Error("Purchase Order tidak ditemukan atau tidak ditujukan ke Gudang PT SHI.");
    }
    if (po.poScope === "intercompany_maklon") {
      throw new Error(
        "PO Jasa Maklon antar perusahaan tidak diterima sebagai stok bahan baku. Buat SO Jasa Maklon SHI sebagai gantinya."
      );
    }
    if (po.state === "draft" || po.state === "rfq" || po.state === "cancelled") {
      throw new Error(
        `PO ${po.poNumber} berstatus "${po.state}". Konfirmasi PO (Ordered) terlebih dahulu sebelum mencatat Goods Receipt.`
      );
    }
    const poLines = await tx.select().from(purchaseOrderLines).where((0, import_drizzle_orm11.eq)(purchaseOrderLines.purchaseOrderId, po.id)).orderBy((0, import_drizzle_orm11.asc)(purchaseOrderLines.lineOrder), (0, import_drizzle_orm11.asc)(purchaseOrderLines.id));
    const existingGrRows = await tx.select({ id: goodsReceipts.id }).from(goodsReceipts).where((0, import_drizzle_orm11.eq)(goodsReceipts.poId, po.id));
    const existingGrIds = existingGrRows.map((g) => g.id);
    const prevGrLines = existingGrIds.length > 0 ? await tx.select().from(goodsReceiptLines).where((0, import_drizzle_orm11.inArray)(goodsReceiptLines.goodsReceiptId, existingGrIds)) : [];
    const receivedByPoLineId = /* @__PURE__ */ new Map();
    const receivedByProductId = /* @__PURE__ */ new Map();
    for (const prev of prevGrLines) {
      const q = Number(prev.qtyReceived || 0);
      if (prev.poLineId) {
        receivedByPoLineId.set(prev.poLineId, (receivedByPoLineId.get(prev.poLineId) || 0) + q);
      }
      receivedByProductId.set(prev.productId, (receivedByProductId.get(prev.productId) || 0) + q);
    }
    const orderedBase = poLines.filter((l) => l.productId && Number(l.qtyOrdered) > 0).length > 0 ? poLines.filter((l) => l.productId && Number(l.qtyOrdered) > 0).map((l) => ({
      poLineId: l.id,
      productId: l.productId,
      qtyOrdered: Number(l.qtyOrdered),
      uom: l.uom || "Unit"
    })) : po.productId && Number(po.qty) > 0 ? [{ poLineId: null, productId: po.productId, qtyOrdered: Number(po.qty), uom: "Unit" }] : [];
    if (orderedBase.length === 0) {
      throw new Error(`PO ${po.poNumber} tidak memiliki baris produk yang dapat diterima.`);
    }
    const resolvedInputLines = [];
    if (input.lines && input.lines.length > 0) {
      for (const line of input.lines) {
        const qtyRec = Number(line.qtyReceived || 0);
        if (qtyRec <= 0) continue;
        const matched = (line.poLineId ? orderedBase.find((b) => b.poLineId === line.poLineId) : orderedBase.find((b) => b.productId === line.productId)) || null;
        if (!matched) {
          throw new Error(`Produk #${line.productId} tidak terdaftar pada PO ${po.poNumber}.`);
        }
        const prevQty = matched.poLineId ? receivedByPoLineId.get(matched.poLineId) || 0 : receivedByProductId.get(matched.productId) || 0;
        const remaining = Math.max(0, Number((matched.qtyOrdered - prevQty).toFixed(3)));
        if (qtyRec > remaining + 1e-3) {
          throw new Error(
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
          notes: line.notes
        });
      }
    } else {
      for (const base of orderedBase) {
        const prevQty = base.poLineId ? receivedByPoLineId.get(base.poLineId) || 0 : receivedByProductId.get(base.productId) || 0;
        const remaining = Math.max(0, Number((base.qtyOrdered - prevQty).toFixed(3)));
        if (remaining > 1e-3) {
          resolvedInputLines.push({
            poLineId: base.poLineId,
            productId: base.productId,
            qtyOrderedRef: base.qtyOrdered,
            qtyReceived: remaining,
            uom: base.uom
          });
        }
      }
    }
    if (resolvedInputLines.length === 0) {
      throw new Error(`Seluruh item pada PO ${po.poNumber} sudah pernah dibuatkan Goods Receipt.`);
    }
    const [quarantineLoc] = await tx.select().from(warehouseLocations).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(warehouseLocations.companyId, shiCompanyId),
        (0, import_drizzle_orm11.eq)(warehouseLocations.code, "WH-SHI/Quarantine")
      )
    ).limit(1);
    const ownerCoId = po.ownerCompanyId ?? po.buyerCompanyId ?? po.companyId ?? shiCompanyId;
    const grNumber = await getNextCompanySequence(tx, shiCompanyId, "GR");
    const shouldCreateQc = Boolean(input.createQcForm);
    const [createdGr] = await tx.insert(goodsReceipts).values({
      companyId: shiCompanyId,
      ownerCompanyId: ownerCoId,
      poId: po.id,
      supplierId: po.supplierId,
      grNumber,
      vendorDeliveryNote: input.vendorDeliveryNote?.trim() || null,
      receivedDate: input.receivedDate?.trim() || todayDate3(),
      warehouseId: quarantineLoc?.warehouseId ?? po.deliveryWarehouseId ?? null,
      locationCode: "WH-SHI/Quarantine",
      status: shouldCreateQc ? "qc_pending" : "quarantined",
      receivedByUserId: ctx.actorUserId ?? userId,
      notes: input.notes?.trim() || null
    }).returning();
    const createdLines = [];
    const createdLots = [];
    const createdQcForms = [];
    for (let idx = 0; idx < resolvedInputLines.length; idx += 1) {
      const line = resolvedInputLines[idx];
      const [prod] = await tx.select().from(products).where((0, import_drizzle_orm11.eq)(products.id, line.productId)).limit(1);
      const cleanLot = line.lotNumber?.trim() || `LOT-Q-${(prod?.sku || "RM").slice(-4)}-${createdGr.id}-${idx + 1}`;
      const cleanExpiry = line.expiryDate?.trim() || addYearsDate(2);
      const [insertedLot] = await tx.insert(stockLots).values({
        userId,
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        ownershipType: ownerCoId !== shiCompanyId ? "trading_owned" : "shi_owned",
        warehouseId: quarantineLoc?.warehouseId ?? po.deliveryWarehouseId ?? null,
        locationId: quarantineLoc?.id ?? null,
        stockStatus: "quarantine",
        sourceGrId: createdGr.id,
        productId: line.productId,
        lotNumber: cleanLot,
        warehouseLocation: "WH-SHI/Quarantine",
        ownerPartnerId: null,
        qtyOnHand: line.qtyReceived.toFixed(2),
        qtyReserved: "0.00",
        expiryDate: cleanExpiry,
        qcStatus: "pending"
      }).returning();
      const [insertedGrLine] = await tx.insert(goodsReceiptLines).values({
        goodsReceiptId: createdGr.id,
        poLineId: line.poLineId,
        productId: line.productId,
        lotId: insertedLot.id,
        lotNumber: cleanLot,
        expiryDate: cleanExpiry,
        qtyOrderedRef: line.qtyOrderedRef.toFixed(3),
        qtyReceived: line.qtyReceived.toFixed(3),
        uom: prod?.uom || line.uom || "Unit",
        notes: line.notes?.trim() || null
      }).returning();
      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        productId: line.productId,
        lotId: insertedLot.id,
        fromLocation: "Partner Locations/Vendors",
        toLocation: "WH-SHI/Quarantine",
        qty: line.qtyReceived.toFixed(3),
        stockStatus: "quarantine",
        sourceDocType: "goods_receipt",
        sourceDocId: createdGr.id,
        sourceDocNumber: createdGr.grNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Goods Receipt ${createdGr.grNumber} (PO ${po.poNumber}) masuk Karantina lot ${cleanLot}`
      });
      if (shouldCreateQc) {
        const inspNum = await getNextCompanySequence(tx, shiCompanyId, "QC");
        const [qcRow] = await tx.insert(qcInspections).values({
          companyId: shiCompanyId,
          ownerCompanyId: ownerCoId,
          inspectionNumber: inspNum,
          qcStage: "incoming",
          productId: line.productId,
          lotId: insertedLot.id,
          poId: po.id,
          grId: createdGr.id,
          grLineId: insertedGrLine.id,
          decision: "pending",
          workflowStatus: "pending",
          decisionLocked: false,
          qtyInspected: line.qtyReceived.toFixed(2),
          qtyPassed: "0.00",
          qtyRejected: "0.00",
          notes: `QC Incoming otomatis dari ${createdGr.grNumber}`
        }).returning();
        createdQcForms.push(qcRow);
      }
      createdLots.push(insertedLot);
      createdLines.push(insertedGrLine);
    }
    const totalOrderedQty = orderedBase.reduce((s, b) => s + b.qtyOrdered, 0);
    const totalPreviouslyReceived = prevGrLines.reduce((s, l) => s + Number(l.qtyReceived || 0), 0);
    const totalJustReceived = resolvedInputLines.reduce((s, l) => s + l.qtyReceived, 0);
    const isFullyReceived = totalPreviouslyReceived + totalJustReceived >= totalOrderedQty - 1e-3;
    const [updatedPo] = isFullyReceived ? await tx.update(purchaseOrders).set({ state: "received" }).where((0, import_drizzle_orm11.eq)(purchaseOrders.id, po.id)).returning() : [po];
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "create_goods_receipt",
      entityType: "goods_receipt",
      entityId: createdGr.id,
      summary: `Gudang SHI mencatat ${createdGr.grNumber} untuk PO ${po.poNumber} (${totalJustReceived} unit ke WH-SHI/Quarantine, owner Trading #${ownerCoId})`,
      afterJson: JSON.stringify({
        grNumber: createdGr.grNumber,
        poNumber: po.poNumber,
        totalJustReceived,
        fullyReceived: isFullyReceived,
        createQcForm: shouldCreateQc
      })
    });
    return {
      goodsReceipt: createdGr,
      lines: createdLines,
      lots: createdLots,
      qcInspections: createdQcForms,
      purchaseOrder: updatedPo
    };
  });
}
async function createQcIncomingFromGoodsReceipt(userId, grId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Konteks perusahaan PT SHI diperlukan.");
  }
  if (ctx.companyRole !== "manufacturer_maklon") {
    throw new Error("Hanya Gudang PT SHI yang dapat membuat Form QC Incoming dari Goods Receipt.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [gr] = await tx.select().from(goodsReceipts).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(goodsReceipts.id, grId), (0, import_drizzle_orm11.eq)(goodsReceipts.companyId, shiCompanyId))).for("update");
    if (!gr) {
      throw new Error("Goods Receipt tidak ditemukan.");
    }
    const lines = await tx.select().from(goodsReceiptLines).where((0, import_drizzle_orm11.eq)(goodsReceiptLines.goodsReceiptId, gr.id)).orderBy((0, import_drizzle_orm11.asc)(goodsReceiptLines.id));
    if (lines.length === 0) {
      throw new Error(`Goods Receipt ${gr.grNumber} tidak memiliki baris barang.`);
    }
    const existingQcs = await tx.select().from(qcInspections).where((0, import_drizzle_orm11.eq)(qcInspections.grId, gr.id));
    const existingLineIds = new Set(existingQcs.map((q) => q.grLineId).filter(Boolean));
    const created = [];
    for (const line of lines) {
      if (existingLineIds.has(line.id)) continue;
      const inspNumber = await getNextCompanySequence(tx, shiCompanyId, "QC");
      const [row] = await tx.insert(qcInspections).values({
        companyId: shiCompanyId,
        ownerCompanyId: gr.ownerCompanyId ?? shiCompanyId,
        inspectionNumber: inspNumber,
        qcStage: "incoming",
        productId: line.productId,
        lotId: line.lotId,
        poId: gr.poId,
        grId: gr.id,
        grLineId: line.id,
        decision: "pending",
        workflowStatus: "pending",
        decisionLocked: false,
        qtyInspected: Number(line.qtyReceived).toFixed(2),
        qtyPassed: "0.00",
        qtyRejected: "0.00",
        notes: input?.notes?.trim() || `Form QC Incoming dari ${gr.grNumber}`
      }).returning();
      created.push(row);
    }
    if (created.length === 0) {
      throw new Error(`Form QC Incoming untuk ${gr.grNumber} sudah dibuat sebelumnya.`);
    }
    if (gr.status === "quarantined" || gr.status === "draft") {
      await tx.update(goodsReceipts).set({ status: "qc_pending" }).where((0, import_drizzle_orm11.eq)(goodsReceipts.id, gr.id));
    }
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "create_qc_incoming",
      entityType: "goods_receipt",
      entityId: gr.id,
      summary: `Gudang SHI menerbitkan ${created.length} Form QC Incoming dari ${gr.grNumber}`
    });
    return created;
  });
}
async function decideQcIncoming(userId, qcId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Konteks perusahaan PT SHI diperlukan.");
  }
  if (ctx.companyRole !== "manufacturer_maklon") {
    throw new Error("Hanya tim QC PT SHI yang berwenang memutuskan inspeksi QC Incoming.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [qc] = await tx.select().from(qcInspections).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(qcInspections.id, qcId), (0, import_drizzle_orm11.eq)(qcInspections.companyId, shiCompanyId))).for("update");
    if (!qc) {
      throw new Error("Dokumen QC Incoming tidak ditemukan.");
    }
    if (qc.qcStage !== "incoming") {
      throw new Error("Endpoint ini khusus untuk inspeksi QC Incoming.");
    }
    if (qc.decisionLocked || qc.workflowStatus === "finalized" || qc.workflowStatus === "stock_validated") {
      throw new Error("Keputusan QC sudah dikunci dan tidak dapat diubah.");
    }
    if (qc.workflowStatus === "sorting_requested" || qc.workflowStatus === "sorted_by_warehouse") {
      throw new Error(
        "Inspeksi QC sedang dalam alur Sortir (Lulus Bersyarat). Selesaikan input/konfirmasi sortir terlebih dahulu."
      );
    }
    const qtyInspected = Number(qc.qtyInspected || 0);
    if (qtyInspected <= 0) {
      throw new Error("Kuantitas inspeksi QC harus lebih besar dari 0.");
    }
    const decision = input.decision;
    if (decision !== "passed_full" && decision !== "passed_partial" && decision !== "conditional_sort" && decision !== "rejected_full") {
      throw new Error("Pilihan keputusan QC Incoming tidak valid.");
    }
    if (decision === "conditional_sort") {
      const sortNumber = await getNextCompanySequence(tx, shiCompanyId, "SORT");
      const [sortingRec] = await tx.insert(qcSortingRecords).values({
        companyId: shiCompanyId,
        ownerCompanyId: qc.ownerCompanyId ?? shiCompanyId,
        sortNumber,
        qcInspectionId: qc.id,
        grId: qc.grId,
        grLineId: qc.grLineId,
        lotId: qc.lotId,
        productId: qc.productId,
        qtyToSort: qtyInspected.toFixed(3),
        qtyOk: "0.000",
        qtyNg: "0.000",
        status: "requested",
        notes: input.conditionalNotes?.trim() || input.notes?.trim() || "Instruksi sortir dari QC"
      }).returning();
      const [updatedQc2] = await tx.update(qcInspections).set({
        decision: "conditional_sort",
        workflowStatus: "sorting_requested",
        decisionLocked: false,
        qtyPassed: "0.00",
        qtyRejected: "0.00",
        inspectorUserId: ctx.actorUserId ?? userId,
        conditionalNotes: input.conditionalNotes?.trim() || input.notes?.trim() || null,
        notes: input.notes?.trim() || qc.notes,
        inspectedAt: /* @__PURE__ */ new Date()
      }).where((0, import_drizzle_orm11.eq)(qcInspections.id, qc.id)).returning();
      if (qc.grId) {
        await tx.update(goodsReceipts).set({ status: "qc_in_progress" }).where((0, import_drizzle_orm11.eq)(goodsReceipts.id, qc.grId));
      }
      await writeAuditLog(tx, {
        companyId: shiCompanyId,
        userId: ctx.actorUserId ?? userId,
        action: "decide_qc_incoming_sort",
        entityType: "qc_inspection",
        entityId: qc.id,
        summary: `QC ${qc.inspectionNumber}: Lulus Bersyarat (perlu sortir ${qtyInspected} unit, ref ${sortNumber}). Stok tetap di Karantina.`
      });
      return { qcInspection: updatedQc2, sortingRecord: sortingRec };
    }
    let qtyPassed = 0;
    let qtyRejected = 0;
    if (decision === "passed_full") {
      qtyPassed = qtyInspected;
      qtyRejected = 0;
    } else if (decision === "rejected_full") {
      qtyPassed = 0;
      qtyRejected = qtyInspected;
    } else {
      qtyPassed = Number(input.qtyPassed ?? -1);
      qtyRejected = Number(input.qtyRejected ?? -1);
      if (qtyPassed <= 0 || qtyRejected <= 0) {
        throw new Error("Untuk Lulus Sebagian, Qty Lulus dan Qty Reject masing-masing harus > 0.");
      }
      if (Math.abs(qtyPassed + qtyRejected - qtyInspected) > 0.01) {
        throw new Error(
          `Total Qty Lulus (${qtyPassed}) + Qty Reject (${qtyRejected}) harus sama dengan Qty Inspeksi (${qtyInspected}).`
        );
      }
    }
    const [updatedQc] = await tx.update(qcInspections).set({
      decision,
      workflowStatus: "finalized",
      decisionLocked: true,
      qtyPassed: qtyPassed.toFixed(2),
      qtyRejected: qtyRejected.toFixed(2),
      inspectorUserId: ctx.actorUserId ?? userId,
      notes: input.notes?.trim() || qc.notes,
      inspectedAt: /* @__PURE__ */ new Date()
    }).where((0, import_drizzle_orm11.eq)(qcInspections.id, qc.id)).returning();
    if (qc.grId) {
      await tx.update(goodsReceipts).set({ status: "qc_in_progress" }).where((0, import_drizzle_orm11.eq)(goodsReceipts.id, qc.grId));
    }
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "decide_qc_incoming",
      entityType: "qc_inspection",
      entityId: qc.id,
      summary: `QC ${qc.inspectionNumber} memutuskan ${decision} (Lulus: ${qtyPassed}, Reject: ${qtyRejected}). Menunggu validasi perpindahan stok oleh Gudang.`
    });
    return { qcInspection: updatedQc, sortingRecord: null };
  });
}
async function submitWarehouseSorting(userId, sortId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Konteks perusahaan PT SHI diperlukan.");
  }
  if (ctx.companyRole !== "manufacturer_maklon") {
    throw new Error("Hanya Gudang PT SHI yang berwenang melakukan sortir fisik.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [sortRec] = await tx.select().from(qcSortingRecords).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(qcSortingRecords.id, sortId), (0, import_drizzle_orm11.eq)(qcSortingRecords.companyId, shiCompanyId))).for("update");
    if (!sortRec) {
      throw new Error("Data sortir QC tidak ditemukan.");
    }
    if (sortRec.status !== "requested") {
      throw new Error(`Hasil sortir ${sortRec.sortNumber} sudah diinput sebelumnya.`);
    }
    const qtyToSort = Number(sortRec.qtyToSort || 0);
    const qtyOk = Number(input.qtyOk ?? -1);
    const qtyNg = Number(input.qtyNg ?? -1);
    if (qtyOk < 0 || qtyNg < 0) {
      throw new Error("Qty OK dan Qty NG tidak boleh bernilai negatif.");
    }
    if (Math.abs(qtyOk + qtyNg - qtyToSort) > 0.01) {
      throw new Error(
        `Total OK (${qtyOk}) + NG (${qtyNg}) harus sama dengan Qty Sortir (${qtyToSort}).`
      );
    }
    const [updatedSort] = await tx.update(qcSortingRecords).set({
      qtyOk: qtyOk.toFixed(3),
      qtyNg: qtyNg.toFixed(3),
      status: "sorted_by_warehouse",
      sortedByUserId: ctx.actorUserId ?? userId,
      sortedAt: /* @__PURE__ */ new Date(),
      notes: input.notes?.trim() || sortRec.notes
    }).where((0, import_drizzle_orm11.eq)(qcSortingRecords.id, sortRec.id)).returning();
    await tx.update(qcInspections).set({ workflowStatus: "sorted_by_warehouse" }).where((0, import_drizzle_orm11.eq)(qcInspections.id, sortRec.qcInspectionId));
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "warehouse_submit_sorting",
      entityType: "qc_sorting_record",
      entityId: sortRec.id,
      summary: `Gudang SHI menginput hasil sortir ${sortRec.sortNumber}: OK=${qtyOk}, NG=${qtyNg}`
    });
    return updatedSort;
  });
}
async function confirmQcSorting(userId, sortId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Konteks perusahaan PT SHI diperlukan.");
  }
  if (ctx.companyRole !== "manufacturer_maklon") {
    throw new Error("Hanya tim QC PT SHI yang berwenang mengonfirmasi hasil sortir.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [sortRec] = await tx.select().from(qcSortingRecords).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(qcSortingRecords.id, sortId), (0, import_drizzle_orm11.eq)(qcSortingRecords.companyId, shiCompanyId))).for("update");
    if (!sortRec) {
      throw new Error("Data sortir QC tidak ditemukan.");
    }
    if (sortRec.status !== "sorted_by_warehouse") {
      throw new Error(
        `Sortir ${sortRec.sortNumber} berstatus "${sortRec.status}". Gudang harus menginput hasil sortir terlebih dahulu.`
      );
    }
    const qtyToSort = Number(sortRec.qtyToSort || 0);
    const finalOk = input?.qtyOk !== void 0 ? Number(input.qtyOk) : Number(sortRec.qtyOk);
    const finalNg = input?.qtyNg !== void 0 ? Number(input.qtyNg) : Number(sortRec.qtyNg);
    if (finalOk < 0 || finalNg < 0 || Math.abs(finalOk + finalNg - qtyToSort) > 0.01) {
      throw new Error(
        `Total OK (${finalOk}) + NG (${finalNg}) harus sama dengan Qty Sortir (${qtyToSort}).`
      );
    }
    const [updatedSort] = await tx.update(qcSortingRecords).set({
      qtyOk: finalOk.toFixed(3),
      qtyNg: finalNg.toFixed(3),
      status: "qc_confirmed",
      confirmedByQcUserId: ctx.actorUserId ?? userId,
      confirmedAt: /* @__PURE__ */ new Date(),
      notes: input?.notes?.trim() || sortRec.notes
    }).where((0, import_drizzle_orm11.eq)(qcSortingRecords.id, sortRec.id)).returning();
    const [updatedQc] = await tx.update(qcInspections).set({
      qtyPassed: finalOk.toFixed(2),
      qtyRejected: finalNg.toFixed(2),
      workflowStatus: "finalized",
      decisionLocked: true,
      inspectorUserId: ctx.actorUserId ?? userId,
      inspectedAt: /* @__PURE__ */ new Date(),
      notes: input?.notes?.trim() || void 0
    }).where((0, import_drizzle_orm11.eq)(qcInspections.id, sortRec.qcInspectionId)).returning();
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "confirm_qc_sorting",
      entityType: "qc_sorting_record",
      entityId: sortRec.id,
      summary: `QC mengonfirmasi hasil sortir ${sortRec.sortNumber}: Lulus=${finalOk}, Reject=${finalNg} (Keputusan final dikunci)`
    });
    return { sortingRecord: updatedSort, qcInspection: updatedQc };
  });
}
async function validateQcIncomingStockMove(userId, qcId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Konteks perusahaan PT SHI diperlukan.");
  }
  if (ctx.companyRole !== "manufacturer_maklon") {
    throw new Error("Hanya Gudang PT SHI yang berwenang memvalidasi perpindahan stok hasil QC.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [qc] = await tx.select().from(qcInspections).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(qcInspections.id, qcId), (0, import_drizzle_orm11.eq)(qcInspections.companyId, shiCompanyId))).for("update");
    if (!qc) {
      throw new Error("Dokumen QC Incoming tidak ditemukan.");
    }
    if (qc.workflowStatus === "stock_validated") {
      throw new Error(`Validasi perpindahan stok untuk ${qc.inspectionNumber} sudah pernah dijalankan.`);
    }
    if (qc.workflowStatus !== "finalized") {
      throw new Error(
        `Keputusan QC ${qc.inspectionNumber} belum final (status: ${qc.workflowStatus}).`
      );
    }
    const qtyPassed = Number(qc.qtyPassed || 0);
    const qtyRejected = Number(qc.qtyRejected || 0);
    const qtyInspected = Number(qc.qtyInspected || 0);
    if (Math.abs(qtyPassed + qtyRejected - qtyInspected) > 0.01) {
      throw new Error("Ketidaksesuaian qty hasil QC (qtyPassed + qtyRejected != qtyInspected).");
    }
    if (!qc.lotId) {
      throw new Error(`Lot karantina tidak terhubung dengan ${qc.inspectionNumber}.`);
    }
    const [quarantineLot] = await tx.select().from(stockLots).where((0, import_drizzle_orm11.eq)(stockLots.id, qc.lotId)).for("update");
    if (!quarantineLot) {
      throw new Error("Lot stok karantina tidak ditemukan.");
    }
    if (quarantineLot.stockStatus !== "quarantine" && quarantineLot.warehouseLocation !== "WH-SHI/Quarantine") {
      throw new Error("Lot tersebut sudah dipindahkan dari lokasi Karantina.");
    }
    const [gr] = qc.grId ? await tx.select().from(goodsReceipts).where((0, import_drizzle_orm11.eq)(goodsReceipts.id, qc.grId)).limit(1) : [];
    const [po] = qc.poId ? await tx.select().from(purchaseOrders).where((0, import_drizzle_orm11.eq)(purchaseOrders.id, qc.poId)).limit(1) : [];
    const ownerCoId = quarantineLot.ownerCompanyId ?? qc.ownerCompanyId ?? gr?.ownerCompanyId ?? po?.ownerCompanyId ?? po?.buyerCompanyId ?? shiCompanyId;
    const shiLocs = await tx.select().from(warehouseLocations).where((0, import_drizzle_orm11.eq)(warehouseLocations.companyId, shiCompanyId));
    const rmLoc = shiLocs.find((l) => l.code === "WH-SHI/RM");
    const rejLoc = shiLocs.find((l) => l.code === "WH-SHI/Reject");
    let rejectLotId = null;
    if (qtyPassed > 0 && qtyRejected === 0) {
      await tx.update(stockLots).set({
        warehouseId: rmLoc?.warehouseId ?? quarantineLot.warehouseId,
        locationId: rmLoc?.id ?? quarantineLot.locationId,
        warehouseLocation: "WH-SHI/RM",
        stockStatus: "available",
        qcStatus: "passed",
        qtyOnHand: qtyPassed.toFixed(2),
        ownerCompanyId: ownerCoId,
        physicalCompanyId: shiCompanyId
      }).where((0, import_drizzle_orm11.eq)(stockLots.id, quarantineLot.id));
      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        productId: qc.productId,
        lotId: quarantineLot.id,
        fromLocation: "WH-SHI/Quarantine",
        toLocation: "WH-SHI/RM",
        qty: qtyPassed.toFixed(3),
        stockStatus: "available",
        sourceDocType: "qc_validation",
        sourceDocId: qc.id,
        sourceDocNumber: qc.inspectionNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Validasi Gudang ${qc.inspectionNumber}: Lulus 100% ke WH-SHI/RM`
      });
    } else if (qtyPassed === 0 && qtyRejected > 0) {
      await tx.update(stockLots).set({
        warehouseId: rejLoc?.warehouseId ?? quarantineLot.warehouseId,
        locationId: rejLoc?.id ?? quarantineLot.locationId,
        warehouseLocation: "WH-SHI/Reject",
        stockStatus: "rejected",
        qcStatus: "rejected",
        rejectSource: "incoming",
        qtyOnHand: qtyRejected.toFixed(2),
        ownerCompanyId: ownerCoId,
        physicalCompanyId: shiCompanyId
      }).where((0, import_drizzle_orm11.eq)(stockLots.id, quarantineLot.id));
      rejectLotId = quarantineLot.id;
      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        productId: qc.productId,
        lotId: quarantineLot.id,
        fromLocation: "WH-SHI/Quarantine",
        toLocation: "WH-SHI/Reject",
        qty: qtyRejected.toFixed(3),
        stockStatus: "rejected",
        sourceDocType: "qc_validation",
        sourceDocId: qc.id,
        sourceDocNumber: qc.inspectionNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Validasi Gudang ${qc.inspectionNumber}: Reject 100% ke WH-SHI/Reject`
      });
    } else {
      await tx.update(stockLots).set({
        warehouseId: rmLoc?.warehouseId ?? quarantineLot.warehouseId,
        locationId: rmLoc?.id ?? quarantineLot.locationId,
        warehouseLocation: "WH-SHI/RM",
        stockStatus: "available",
        qcStatus: "passed",
        qtyOnHand: qtyPassed.toFixed(2),
        ownerCompanyId: ownerCoId,
        physicalCompanyId: shiCompanyId
      }).where((0, import_drizzle_orm11.eq)(stockLots.id, quarantineLot.id));
      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        productId: qc.productId,
        lotId: quarantineLot.id,
        fromLocation: "WH-SHI/Quarantine",
        toLocation: "WH-SHI/RM",
        qty: qtyPassed.toFixed(3),
        stockStatus: "available",
        sourceDocType: "qc_validation",
        sourceDocId: qc.id,
        sourceDocNumber: qc.inspectionNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Validasi Gudang ${qc.inspectionNumber}: Qty Lulus (${qtyPassed}) ke WH-SHI/RM`
      });
      const [insertedRejectLot] = await tx.insert(stockLots).values({
        userId,
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        ownershipType: quarantineLot.ownershipType,
        warehouseId: rejLoc?.warehouseId ?? quarantineLot.warehouseId,
        locationId: rejLoc?.id ?? null,
        stockStatus: "rejected",
        sourceGrId: quarantineLot.sourceGrId ?? qc.grId,
        rejectSource: "incoming",
        productId: qc.productId,
        lotNumber: `${quarantineLot.lotNumber}-REJ`,
        warehouseLocation: "WH-SHI/Reject",
        ownerPartnerId: quarantineLot.ownerPartnerId,
        qtyOnHand: qtyRejected.toFixed(2),
        qtyReserved: "0.00",
        expiryDate: quarantineLot.expiryDate,
        qcStatus: "rejected"
      }).returning();
      rejectLotId = insertedRejectLot.id;
      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        productId: qc.productId,
        lotId: insertedRejectLot.id,
        fromLocation: "WH-SHI/Quarantine",
        toLocation: "WH-SHI/Reject",
        qty: qtyRejected.toFixed(3),
        stockStatus: "rejected",
        sourceDocType: "qc_validation",
        sourceDocId: qc.id,
        sourceDocNumber: qc.inspectionNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Validasi Gudang ${qc.inspectionNumber}: Qty Reject (${qtyRejected}) ke WH-SHI/Reject`
      });
    }
    let createdRejectRecord = null;
    let vendorReturnDoc = null;
    if (qtyRejected > 0) {
      const rejNumber = await getNextCompanySequence(tx, shiCompanyId, "REJ");
      const [rejRow] = await tx.insert(rejectRecords).values({
        companyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        rejectNumber: rejNumber,
        rejectSource: "incoming",
        productId: qc.productId,
        lotId: rejectLotId,
        grId: qc.grId,
        grLineId: qc.grLineId,
        qcInspectionId: qc.id,
        supplierId: gr?.supplierId ?? po?.supplierId ?? null,
        locationCode: "WH-SHI/Reject",
        qtyRejected: qtyRejected.toFixed(3),
        qtyReturned: "0.000",
        qtyRemaining: qtyRejected.toFixed(3),
        reason: input?.reason?.trim() || qc.notes || qc.conditionalNotes || "Reject QC Incoming",
        status: "open_for_return",
        validatedByUserId: ctx.actorUserId ?? userId
      }).returning();
      createdRejectRecord = rejRow;
      const supplierIdForReturn = gr?.supplierId ?? po?.supplierId;
      if (po?.id && supplierIdForReturn) {
        const [existingOpenVr] = await tx.select().from(vendorReturns).where(
          (0, import_drizzle_orm11.and)(
            (0, import_drizzle_orm11.eq)(vendorReturns.poId, po.id),
            qc.grId ? (0, import_drizzle_orm11.eq)(vendorReturns.grId, qc.grId) : (0, import_drizzle_orm11.isNull)(vendorReturns.grId),
            (0, import_drizzle_orm11.eq)(vendorReturns.status, "waiting_purchasing")
          )
        ).limit(1);
        if (existingOpenVr) {
          vendorReturnDoc = existingOpenVr;
        } else {
          const retNumber = await getNextCompanySequence(tx, shiCompanyId, "RET");
          const [createdVr] = await tx.insert(vendorReturns).values({
            companyId: shiCompanyId,
            buyerCompanyId: po.buyerCompanyId ?? ownerCoId,
            ownerCompanyId: ownerCoId,
            returnNumber: retNumber,
            poId: po.id,
            grId: qc.grId,
            supplierId: supplierIdForReturn,
            status: "waiting_purchasing",
            vendorContactNotes: input?.notes?.trim() || null
          }).returning();
          vendorReturnDoc = createdVr;
        }
        await tx.insert(vendorReturnLines).values({
          vendorReturnId: vendorReturnDoc.id,
          rejectRecordId: rejRow.id,
          productId: qc.productId,
          lotId: rejectLotId,
          qtyRejectedRef: qtyRejected.toFixed(3),
          qtyPlannedReturn: qtyRejected.toFixed(3),
          qtyPickedUp: "0.000",
          notes: rejRow.reason || null
        });
      }
    }
    const [updatedQc] = await tx.update(qcInspections).set({
      workflowStatus: "stock_validated",
      stockValidatedByUserId: ctx.actorUserId ?? userId,
      stockValidatedAt: /* @__PURE__ */ new Date()
    }).where((0, import_drizzle_orm11.eq)(qcInspections.id, qc.id)).returning();
    if (qc.grId) {
      const siblingQcs = await tx.select().from(qcInspections).where((0, import_drizzle_orm11.eq)(qcInspections.grId, qc.grId));
      const allValidated = siblingQcs.every((s) => s.workflowStatus === "stock_validated");
      if (allValidated) {
        const anyPassed = siblingQcs.some((s) => Number(s.qtyPassed || 0) > 0);
        await tx.update(goodsReceipts).set({ status: anyPassed ? "completed" : "rejected" }).where((0, import_drizzle_orm11.eq)(goodsReceipts.id, qc.grId));
      }
    }
    if (qtyPassed > 0) {
      await recalculateWaitingMosForProduct(tx, userId, qc.productId);
    }
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "validate_qc_stock_move",
      entityType: "qc_inspection",
      entityId: qc.id,
      summary: `Gudang SHI memvalidasi stok ${qc.inspectionNumber}: ${qtyPassed} unit -> WH-SHI/RM (Available), ${qtyRejected} unit -> WH-SHI/Reject (owner Trading #${ownerCoId})`,
      afterJson: JSON.stringify({
        qtyPassed,
        qtyRejected,
        rejectRecordNumber: createdRejectRecord?.rejectNumber ?? null,
        vendorReturnNumber: vendorReturnDoc?.returnNumber ?? null
      })
    });
    return {
      qcInspection: updatedQc,
      rejectRecord: createdRejectRecord,
      vendorReturn: vendorReturnDoc
    };
  });
}
async function updateVendorReturnPurchasingStage(userId, returnId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Konteks perusahaan aktif diperlukan.");
  }
  const activeCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [vr] = await tx.select().from(vendorReturns).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(vendorReturns.id, returnId),
        (0, import_drizzle_orm11.or)(
          (0, import_drizzle_orm11.eq)(vendorReturns.companyId, activeCompanyId),
          (0, import_drizzle_orm11.eq)(vendorReturns.buyerCompanyId, activeCompanyId),
          (0, import_drizzle_orm11.eq)(vendorReturns.ownerCompanyId, activeCompanyId)
        )
      )
    ).for("update");
    if (!vr) {
      throw new Error("Dokumen Retur Vendor tidak ditemukan.");
    }
    if (vr.status === "completed" || vr.status === "cancelled") {
      throw new Error(`Retur Vendor ${vr.returnNumber} sudah berstatus "${vr.status}".`);
    }
    const nextStatus = input.status;
    if (nextStatus !== "contacted" && nextStatus !== "waiting_pickup" && nextStatus !== "cancelled") {
      throw new Error(
        'Purchasing hanya dapat mengubah status ke "contacted", "waiting_pickup", atau "cancelled". Penyelesaian akhir melalui validasi pickup Gudang.'
      );
    }
    if (nextStatus === "cancelled") {
      const lines = await tx.select().from(vendorReturnLines).where((0, import_drizzle_orm11.eq)(vendorReturnLines.vendorReturnId, vr.id));
      if (lines.some((l) => Number(l.qtyPickedUp || 0) > 0)) {
        throw new Error("Retur yang sudah memiliki pickup parsial tidak dapat dibatalkan.");
      }
    }
    const [updated] = await tx.update(vendorReturns).set({
      status: nextStatus,
      ...input.vendorContactNotes !== void 0 ? { vendorContactNotes: input.vendorContactNotes.trim() || null } : {},
      ...input.pickupScheduledDate !== void 0 ? { pickupScheduledDate: input.pickupScheduledDate || null } : {},
      handledByPurchasingUserId: ctx.actorUserId ?? userId,
      updatedAt: /* @__PURE__ */ new Date()
    }).where((0, import_drizzle_orm11.eq)(vendorReturns.id, vr.id)).returning();
    await writeAuditLog(tx, {
      companyId: activeCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "update_vendor_return_purchasing",
      entityType: "vendor_return",
      entityId: vr.id,
      summary: `Purchasing memperbarui Retur Vendor ${vr.returnNumber} ke status "${nextStatus}"`
    });
    return updated;
  });
}
async function validateVendorReturnPickup(userId, returnId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Konteks perusahaan PT SHI diperlukan.");
  }
  if (ctx.companyRole !== "manufacturer_maklon") {
    throw new Error("Hanya Gudang PT SHI yang berwenang memvalidasi pengambilan fisik barang retur.");
  }
  const shiCompanyId = ctx.companyId;
  return await db.transaction(async (tx) => {
    const [vr] = await tx.select().from(vendorReturns).where((0, import_drizzle_orm11.and)((0, import_drizzle_orm11.eq)(vendorReturns.id, returnId), (0, import_drizzle_orm11.eq)(vendorReturns.companyId, shiCompanyId))).for("update");
    if (!vr) {
      throw new Error("Dokumen Retur Vendor tidak ditemukan pada Gudang PT SHI.");
    }
    if (vr.status === "completed" || vr.status === "cancelled") {
      throw new Error(`Retur Vendor ${vr.returnNumber} sudah selesai/dibatalkan.`);
    }
    if (vr.status !== "waiting_pickup" && vr.status !== "partially_returned") {
      throw new Error(
        `Retur Vendor ${vr.returnNumber} masih berstatus "${vr.status}". Koordinasi Purchasing terlebih dahulu hingga status Menunggu Pickup Vendor.`
      );
    }
    const dbLines = await tx.select().from(vendorReturnLines).where((0, import_drizzle_orm11.eq)(vendorReturnLines.vendorReturnId, vr.id)).for("update");
    const lineById = new Map(dbLines.map((l) => [l.id, l]));
    let processedCount = 0;
    for (const item of input.lines || []) {
      const qtyPickup = Number(item.qtyPickup || 0);
      if (qtyPickup <= 0) continue;
      const vrLine = lineById.get(item.lineId);
      if (!vrLine) {
        throw new Error(`Baris retur #${item.lineId} tidak ditemukan.`);
      }
      const remainingLine = Number(
        (Number(vrLine.qtyPlannedReturn) - Number(vrLine.qtyPickedUp)).toFixed(3)
      );
      if (qtyPickup > remainingLine + 1e-3) {
        throw new Error(
          `Qty pickup (${qtyPickup}) melebihi sisa retur pada baris #${vrLine.id} (${remainingLine}).`
        );
      }
      const [rej] = await tx.select().from(rejectRecords).where((0, import_drizzle_orm11.eq)(rejectRecords.id, vrLine.rejectRecordId)).for("update");
      if (!rej) {
        throw new Error(`Catatan reject #${vrLine.rejectRecordId} tidak ditemukan.`);
      }
      if (qtyPickup > Number(rej.qtyRemaining) + 1e-3) {
        throw new Error(`Qty pickup melebihi sisa stok reject (${rej.qtyRemaining}).`);
      }
      if (vrLine.lotId) {
        const [rejLot] = await tx.select().from(stockLots).where((0, import_drizzle_orm11.eq)(stockLots.id, vrLine.lotId)).for("update");
        if (rejLot) {
          const nextLotQty = Math.max(0, Number(rejLot.qtyOnHand) - qtyPickup);
          await tx.update(stockLots).set({ qtyOnHand: nextLotQty.toFixed(2) }).where((0, import_drizzle_orm11.eq)(stockLots.id, rejLot.id));
        }
      }
      const nextPickedUp = Number((Number(vrLine.qtyPickedUp) + qtyPickup).toFixed(3));
      const nextRejReturned = Number((Number(rej.qtyReturned) + qtyPickup).toFixed(3));
      const nextRejRemaining = Number(Math.max(0, Number(rej.qtyRemaining) - qtyPickup).toFixed(3));
      await tx.update(vendorReturnLines).set({
        qtyPickedUp: nextPickedUp.toFixed(3),
        lastPickupAt: /* @__PURE__ */ new Date(),
        lastPickupByUserId: ctx.actorUserId ?? userId,
        ...item.notes ? { notes: item.notes.trim() } : {}
      }).where((0, import_drizzle_orm11.eq)(vendorReturnLines.id, vrLine.id));
      await tx.update(rejectRecords).set({
        qtyReturned: nextRejReturned.toFixed(3),
        qtyRemaining: nextRejRemaining.toFixed(3),
        status: nextRejRemaining <= 1e-3 ? "returned_to_vendor" : "partially_returned"
      }).where((0, import_drizzle_orm11.eq)(rejectRecords.id, rej.id));
      await tx.insert(stockMoves).values({
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: vr.ownerCompanyId ?? shiCompanyId,
        productId: vrLine.productId,
        lotId: vrLine.lotId,
        fromLocation: "WH-SHI/Reject",
        toLocation: "Partner Locations/Vendors",
        qty: qtyPickup.toFixed(3),
        stockStatus: "returned_to_vendor",
        sourceDocType: "vendor_return",
        sourceDocId: vr.id,
        sourceDocNumber: vr.returnNumber,
        actorUserId: ctx.actorUserId ?? userId,
        notes: `Pickup Retur Vendor ${vr.returnNumber} (${qtyPickup} unit keluar dari WH-SHI/Reject)`
      });
      vrLine.qtyPickedUp = nextPickedUp.toFixed(3);
      processedCount += 1;
    }
    if (processedCount === 0) {
      throw new Error("Masukkan minimal 1 kuantitas pickup > 0.");
    }
    const totalRemainingAll = dbLines.reduce(
      (s, l) => s + Math.max(0, Number(l.qtyPlannedReturn) - Number(l.qtyPickedUp)),
      0
    );
    const nextVrStatus = totalRemainingAll <= 1e-3 ? "completed" : "partially_returned";
    const [updatedVr] = await tx.update(vendorReturns).set({
      status: nextVrStatus,
      ...input.notes ? { vendorContactNotes: input.notes.trim() } : {},
      updatedAt: /* @__PURE__ */ new Date()
    }).where((0, import_drizzle_orm11.eq)(vendorReturns.id, vr.id)).returning();
    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: "validate_vendor_return_pickup",
      entityType: "vendor_return",
      entityId: vr.id,
      summary: `Gudang SHI memvalidasi pickup ${vr.returnNumber} -> status "${nextVrStatus}" (sisa belum diambil: ${totalRemainingAll.toFixed(2)})`
    });
    return updatedVr;
  });
}
async function createRejectRecordManual(userId, input, ctx) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error("Konteks perusahaan PT SHI diperlukan.");
  }
  if (ctx.companyRole !== "manufacturer_maklon") {
    throw new Error("Hanya operasional PT SHI yang dapat mencatat stok ke Gudang Reject.");
  }
  const shiCompanyId = ctx.companyId;
  if (input.rejectSource !== "production" && input.rejectSource !== "internal") {
    throw new Error('Sumber reject manual harus "production" atau "internal".');
  }
  const qtyRej = Number(input.qtyRejected || 0);
  if (qtyRej <= 0) {
    throw new Error("Kuantitas reject harus lebih besar dari 0.");
  }
  return await db.transaction(async (tx) => {
    const [rejLoc] = await tx.select().from(warehouseLocations).where(
      (0, import_drizzle_orm11.and)(
        (0, import_drizzle_orm11.eq)(warehouseLocations.companyId, shiCompanyId),
        (0, import_drizzle_orm11.eq)(warehouseLocations.code, "WH-SHI/Reject")
      )
    ).limit(1);
    let ownerCoId = shiCompanyId;
    let targetLotId = null;
    let fromLoc = input.rejectSource === "production" ? "WH-SHI/Production" : "WH-SHI/RM";
    if (input.lotId) {
      const [srcLot] = await tx.select().from(stockLots).where((0, import_drizzle_orm11.eq)(stockLots.id, input.lotId)).for("update");
      if (!srcLot) throw new Error("Lot asal tidak ditemukan.");
      const avail = Math.max(0, Number(srcLot.qtyOnHand) - Number(srcLot.qtyReserved));
      if (avail < qtyRej - 1e-3) {
        throw new Error(`Stok tersedia pada lot ${srcLot.lotNumber} (${avail}) kurang dari qty reject (${qtyRej}).`);
      }
      ownerCoId = srcLot.ownerCompanyId ?? shiCompanyId;
      fromLoc = srcLot.warehouseLocation || fromLoc;
      await tx.update(stockLots).set({ qtyOnHand: Math.max(0, Number(srcLot.qtyOnHand) - qtyRej).toFixed(2) }).where((0, import_drizzle_orm11.eq)(stockLots.id, srcLot.id));
      const [rejLot] = await tx.insert(stockLots).values({
        userId,
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        ownershipType: srcLot.ownershipType,
        warehouseId: rejLoc?.warehouseId ?? srcLot.warehouseId,
        locationId: rejLoc?.id ?? null,
        stockStatus: "rejected",
        rejectSource: input.rejectSource,
        productId: input.productId,
        lotNumber: `${srcLot.lotNumber}-REJ-${Date.now().toString().slice(-3)}`,
        warehouseLocation: "WH-SHI/Reject",
        ownerPartnerId: srcLot.ownerPartnerId,
        qtyOnHand: qtyRej.toFixed(2),
        qtyReserved: "0.00",
        expiryDate: srcLot.expiryDate,
        qcStatus: "rejected"
      }).returning();
      targetLotId = rejLot.id;
    } else {
      const [rejLot] = await tx.insert(stockLots).values({
        userId,
        companyId: shiCompanyId,
        physicalCompanyId: shiCompanyId,
        ownerCompanyId: ownerCoId,
        ownershipType: "shi_owned",
        warehouseId: rejLoc?.warehouseId ?? null,
        locationId: rejLoc?.id ?? null,
        stockStatus: "rejected",
        rejectSource: input.rejectSource,
        productId: input.productId,
        lotNumber: `LOT-REJ-${Date.now().toString().slice(-5)}`,
        warehouseLocation: "WH-SHI/Reject",
        ownerPartnerId: null,
        qtyOnHand: qtyRej.toFixed(2),
        qtyReserved: "0.00",
        expiryDate: addYearsDate(1),
        qcStatus: "rejected"
      }).returning();
      targetLotId = rejLot.id;
    }
    const rejNumber = await getNextCompanySequence(tx, shiCompanyId, "REJ");
    const [createdRej] = await tx.insert(rejectRecords).values({
      companyId: shiCompanyId,
      ownerCompanyId: ownerCoId,
      rejectNumber: rejNumber,
      rejectSource: input.rejectSource,
      productId: input.productId,
      lotId: targetLotId,
      moId: input.moId ?? null,
      locationCode: "WH-SHI/Reject",
      qtyRejected: qtyRej.toFixed(3),
      qtyReturned: "0.000",
      qtyRemaining: qtyRej.toFixed(3),
      reason: input.reason?.trim() || `Reject ${input.rejectSource}`,
      status: "quarantined_reject",
      validatedByUserId: ctx.actorUserId ?? userId
    }).returning();
    await tx.insert(stockMoves).values({
      companyId: shiCompanyId,
      physicalCompanyId: shiCompanyId,
      ownerCompanyId: ownerCoId,
      productId: input.productId,
      lotId: targetLotId,
      fromLocation: fromLoc,
      toLocation: "WH-SHI/Reject",
      qty: qtyRej.toFixed(3),
      stockStatus: "rejected",
      sourceDocType: "reject_manual",
      sourceDocId: createdRej.id,
      sourceDocNumber: createdRej.rejectNumber,
      actorUserId: ctx.actorUserId ?? userId,
      notes: `Reject ${input.rejectSource} (${createdRej.rejectNumber})`
    });
    return createdRej;
  });
}

// src/server/createApp.ts
init_coa();
init_step7();
if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
  import_dotenv.default.config();
}
function createApiApp() {
  const app = (0, import_express.default)();
  app.set("trust proxy", 1);
  app.use(import_express.default.json({ limit: "2mb" }));
  const hasConfiguredDb = () => Boolean(
    process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL || process.env.SUPABASE_DB_URL || process.env.POSTGRES_HOST && process.env.POSTGRES_DATABASE || process.env.SQL_HOST && process.env.SQL_DB_NAME
  );
  app.get("/api/health", async (_req, res) => {
    const hasDbConfig = hasConfiguredDb();
    if (!hasDbConfig) {
      return res.status(503).json({
        ok: false,
        dbConfigured: false,
        dbConnected: false,
        error: "DATABASE_URL atau POSTGRES_URL belum dikonfigurasi di Vercel."
      });
    }
    try {
      await pool.query("SELECT 1");
      await ensureDatabaseTables({ full: true });
      const requiredTables = [
        "users",
        "user_sessions",
        "partners",
        "products",
        "stock_lots",
        "boms",
        "bom_lines",
        "sales_orders",
        "manufacturing_orders",
        "mo_material_moves",
        "purchase_orders",
        "client_material_receipts",
        "invoices",
        "app_settings",
        "workspace_members",
        "external_integrations",
        "chart_of_accounts"
      ];
      const tblRes = await pool.query(
        `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
      );
      const existingSet = new Set(tblRes.rows.map((r) => r.table_name));
      const missingTables = requiredTables.filter((t) => !existingSet.has(t));
      return res.status(missingTables.length === 0 ? 200 : 500).json({
        ok: missingTables.length === 0,
        dbConfigured: true,
        dbConnected: true,
        missingTables,
        multiCompanyReady: isMultiCompanySchemaReady(),
        multiCompanyNotice: getMultiCompanySchemaNotice()
      });
    } catch (error) {
      const errObj = error;
      const code = errObj?.code;
      let msg = errObj?.message || "Koneksi database gagal.";
      if (code === "ENETUNREACH" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
        msg = `${msg} \u2014 Jika memakai Supabase di Vercel, gunakan URI Transaction/Session Pooler (*.pooler.supabase.com:6543 atau :5432), bukan Direct Connection (IPv6).`;
      }
      return res.status(500).json({
        ok: false,
        dbConfigured: true,
        dbConnected: false,
        code,
        error: msg
      });
    }
  });
  app.use("/api", async (_req, res, next) => {
    if (!hasConfiguredDb()) {
      return res.status(503).json({
        error: "Database PostgreSQL belum terhubung. Tambahkan Environment Variable DATABASE_URL (atau POSTGRES_URL dari Supabase) pada pengaturan Vercel."
      });
    }
    try {
      await ensureDatabaseTables();
      next();
    } catch (error) {
      const errObj = error;
      const code = errObj?.code;
      let msg = errObj?.message || "Gagal menyiapkan skema database.";
      if (code === "ENETUNREACH" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
        msg = `${msg} \u2014 Jika memakai Supabase di Vercel, gunakan URI Transaction/Session Pooler (*.pooler.supabase.com:6543 atau :5432), bukan Direct Connection (IPv6).`;
      }
      return res.status(500).json({ error: msg });
    }
  });
  const getMutationCtx = (req) => {
    const homeCompany = req.allowedCompanies?.find((c) => c.isDefault) ?? req.allowedCompanies?.[0];
    const isCrossCompanyFinanceSession = Boolean(
      homeCompany && req.activeCompany && homeCompany.id !== req.activeCompany.id && homeCompany.companyRole === "manufacturer_maklon" && req.activeCompany.companyRole === "trading" && req.activeCompany.canCrossCompanyFinance
    );
    return {
      companyId: req.activeCompanyId ?? null,
      companyCode: req.activeCompany?.code ?? null,
      companyRole: req.activeCompany?.companyRole ?? null,
      actorUserId: req.dbUser?.id ?? null,
      canCrossCompanyFinance: req.activeCompany?.canCrossCompanyFinance ?? false,
      isCrossCompanyFinanceSession
    };
  };
  app.get("/api/auth/me", async (req, res) => {
    try {
      const extracted = extractAuthToken(req);
      if (!extracted) {
        return res.json({ authenticated: false, user: null, activeCompany: null, companies: [] });
      }
      const user = await getUserBySessionToken(extracted.token);
      if (!user) {
        if (extracted.source === "cookie") {
          clearSessionCookie(res);
        }
        return res.json({ authenticated: false, user: null, activeCompany: null, companies: [] });
      }
      if (user.approvalStatus === "approved") {
        const companyCtx = await resolveActiveCompanyContext(
          user,
          null,
          user.sessionActiveCompanyId ?? null
        );
        return res.json({
          authenticated: true,
          user: {
            ...user,
            activeCompanyId: companyCtx.activeCompany?.id ?? null
          },
          activeCompany: companyCtx.activeCompany,
          companies: companyCtx.companies
        });
      }
      return res.json({ authenticated: true, user, activeCompany: null, companies: [] });
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Gagal memeriksa sesi.";
      return res.status(500).json({ error: msg });
    }
  });
  app.post("/api/auth/register", async (req, res) => {
    try {
      const { fullName, email, password, rememberDevice = true } = req.body || {};
      const user = await registerLocalUser({
        displayName: typeof fullName === "string" ? fullName : "",
        email: typeof email === "string" ? email : "",
        password: typeof password === "string" ? password : ""
      });
      const session = await createUserSession(user.id, Boolean(rememberDevice));
      if (rememberDevice) {
        setSessionCookie(res, session.token, session.maxAgeSec);
      } else {
        clearSessionCookie(res);
      }
      const companyCtx = user.approvalStatus === "approved" ? await resolveActiveCompanyContext(user, null, null) : { activeCompany: null, companies: [] };
      return res.status(201).json({
        user,
        token: session.token,
        activeCompany: companyCtx.activeCompany,
        companies: companyCtx.companies
      });
    } catch (error) {
      if (error instanceof AuthFlowError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : "Gagal mendaftarkan akun baru.";
      return res.status(500).json({ error: msg });
    }
  });
  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password, rememberDevice = true } = req.body || {};
      const user = await loginLocalUser({
        email: typeof email === "string" ? email : "",
        password: typeof password === "string" ? password : ""
      });
      const session = await createUserSession(user.id, Boolean(rememberDevice));
      if (rememberDevice) {
        setSessionCookie(res, session.token, session.maxAgeSec);
      } else {
        clearSessionCookie(res);
      }
      const companyCtx = user.approvalStatus === "approved" ? await resolveActiveCompanyContext(user, null, null) : { activeCompany: null, companies: [] };
      await writeAuditLog(rawDb, {
        companyId: companyCtx.activeCompany?.id ?? null,
        userId: user.id,
        action: "login",
        entityType: "user",
        entityId: user.id,
        summary: `Login berhasil (email/password): ${user.email}`,
        afterJson: JSON.stringify({
          method: "password",
          activeCompanyCode: companyCtx.activeCompany?.code ?? null
        })
      });
      return res.json({
        user,
        token: session.token,
        activeCompany: companyCtx.activeCompany,
        companies: companyCtx.companies
      });
    } catch (error) {
      if (error instanceof AuthFlowError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : "Gagal memproses login.";
      return res.status(500).json({ error: msg });
    }
  });
  app.post("/api/auth/google", async (req, res) => {
    try {
      const { idToken, mode, rememberDevice = true } = req.body || {};
      if (!idToken || typeof idToken !== "string") {
        return res.status(400).json({ error: "Token Google tidak ditemukan." });
      }
      const decoded = await verifyFirebaseIdToken(idToken);
      if (!decoded.email) {
        return res.status(400).json({ error: "Akun Google tidak menyertakan alamat email." });
      }
      const authMode = mode === "register" ? "register" : "login";
      const user = await authenticateGoogleUser({
        uid: decoded.uid,
        email: decoded.email,
        displayName: decoded.name,
        mode: authMode
      });
      const session = await createUserSession(user.id, Boolean(rememberDevice));
      if (rememberDevice) {
        setSessionCookie(res, session.token, session.maxAgeSec);
      } else {
        clearSessionCookie(res);
      }
      const companyCtx = user.approvalStatus === "approved" ? await resolveActiveCompanyContext(user, null, null) : { activeCompany: null, companies: [] };
      await writeAuditLog(rawDb, {
        companyId: companyCtx.activeCompany?.id ?? null,
        userId: user.id,
        action: "login",
        entityType: "user",
        entityId: user.id,
        summary: `Login berhasil (Google SSO): ${user.email}`,
        afterJson: JSON.stringify({
          method: "google",
          mode: authMode,
          activeCompanyCode: companyCtx.activeCompany?.code ?? null
        })
      });
      return res.json({
        user,
        token: session.token,
        activeCompany: companyCtx.activeCompany,
        companies: companyCtx.companies
      });
    } catch (error) {
      if (error instanceof AuthFlowError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : "Gagal memverifikasi akun Google.";
      return res.status(401).json({ error: msg });
    }
  });
  app.post("/api/auth/logout", async (req, res) => {
    try {
      const extracted = extractAuthToken(req);
      if (extracted?.source === "cookie" && !isTrustedSameOriginRequest(req)) {
        return res.status(403).json({ error: "Forbidden: Validasi origin gagal." });
      }
      if (extracted) {
        const user = await getUserBySessionToken(extracted.token);
        if (user) {
          await writeAuditLog(rawDb, {
            companyId: user.sessionActiveCompanyId ?? user.activeCompanyId ?? null,
            userId: user.id,
            action: "logout",
            entityType: "user",
            entityId: user.id,
            summary: `Logout sesi: ${user.email}`
          });
        }
        await deleteSessionByToken(extracted.token);
      }
      clearSessionCookie(res);
      return res.json({ ok: true });
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Gagal keluar dari sesi.";
      return res.status(500).json({ error: msg });
    }
  });
  app.post(
    "/api/auth/switch-company",
    requireAuth,
    requireApproved,
    async (req, res) => {
      try {
        const companyId = Number(req.body?.companyId);
        if (!Number.isInteger(companyId) || companyId <= 0) {
          return res.status(400).json({ error: "ID perusahaan tidak valid." });
        }
        const extracted = extractAuthToken(req);
        if (!extracted) {
          return res.status(401).json({ error: "Unauthorized: Sesi tidak ditemukan." });
        }
        const result = await switchUserActiveCompany(
          extracted.token,
          req.dbUser,
          companyId,
          req.allowedCompanies
        );
        return res.json(result);
      } catch (error) {
        if (error instanceof AuthFlowError) {
          return res.status(error.status).json({ code: error.code, error: error.message });
        }
        const msg = error instanceof Error ? error.message : "Gagal berpindah perusahaan aktif.";
        return res.status(400).json({ error: msg });
      }
    }
  );
  app.get(
    "/api/companies",
    requireAuth,
    requireCompanyContext(),
    withCompanyContext(async (req, res) => {
      try {
        const isAdmin = req.dbUser.role === "admin";
        const allCompanies = isAdmin ? await listWorkspaceCompanies(req.workspaceUserId) : [];
        return res.json({
          activeCompany: req.activeCompany ?? null,
          companies: req.allowedCompanies ?? [],
          allCompanies
        });
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memuat daftar perusahaan.";
        return res.status(500).json({ error: msg });
      }
    })
  );
  app.post("/api/companies", requireAuth, requireAdmin, async (req, res) => {
    try {
      const created = await createWorkspaceCompany(req.dbUser, req.body || {});
      return res.status(201).json(created);
    } catch (error) {
      if (error instanceof AuthFlowError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : "Gagal menambah perusahaan baru.";
      return res.status(400).json({ error: msg });
    }
  });
  app.patch("/api/companies/:id", requireAuth, requireAdmin, async (req, res) => {
    try {
      const companyId = Number(req.params.id);
      if (!Number.isInteger(companyId) || companyId <= 0) {
        return res.status(400).json({ error: "ID perusahaan tidak valid." });
      }
      const updated = await updateCompanyProfile(req.dbUser, companyId, req.body || {});
      return res.json(updated);
    } catch (error) {
      if (error instanceof AuthFlowError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : "Gagal memperbarui profil perusahaan.";
      return res.status(400).json({ error: msg });
    }
  });
  app.delete("/api/companies/:id", requireAuth, requireAdmin, async (req, res) => {
    try {
      const companyId = Number(req.params.id);
      if (!Number.isInteger(companyId) || companyId <= 0) {
        return res.status(400).json({ error: "ID perusahaan tidak valid." });
      }
      const deleted = await deleteWorkspaceCompany(req.dbUser, companyId);
      return res.json(deleted);
    } catch (error) {
      if (error instanceof AuthFlowError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : "Gagal menghapus perusahaan.";
      return res.status(400).json({ error: msg });
    }
  });
  app.get(
    "/api/admin/user-companies",
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const matrix = await listUserCompanyMatrix(req.workspaceUserId);
        return res.json(matrix);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memuat matriks akses perusahaan.";
        return res.status(500).json({ error: msg });
      }
    }
  );
  app.put(
    "/api/admin/users/:id/companies",
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const targetId = Number(req.params.id);
        if (!Number.isInteger(targetId) || targetId <= 0) {
          return res.status(400).json({ error: "ID pengguna tidak valid." });
        }
        const assignments = req.body?.assignments;
        if (!Array.isArray(assignments)) {
          return res.status(400).json({ error: "Daftar assignment perusahaan wajib diisi." });
        }
        const matrix = await upsertUserCompanyAccess(req.dbUser, targetId, assignments);
        return res.json(matrix);
      } catch (error) {
        if (error instanceof AuthFlowError) {
          return res.status(error.status).json({ code: error.code, error: error.message });
        }
        const msg = error instanceof Error ? error.message : "Gagal memperbarui akses multi-company.";
        return res.status(400).json({ error: msg });
      }
    }
  );
  app.get(
    "/api/audit-logs",
    requireAuth,
    requireCompanyContext(),
    withCompanyContext(async (req, res) => {
      try {
        const scopeIds = req.selectedCompanyIds && req.selectedCompanyIds.length > 0 ? req.selectedCompanyIds : req.activeCompanyId ? [req.activeCompanyId] : [];
        if (!isMultiCompanySchemaReady() || scopeIds.length === 0) {
          return res.json([]);
        }
        const isAdmin = req.dbUser?.role === "admin" || req.activeCompany?.role === "admin";
        const whereCondition = isAdmin ? (0, import_drizzle_orm12.or)((0, import_drizzle_orm12.inArray)(auditLogs.companyId, scopeIds), (0, import_drizzle_orm12.isNull)(auditLogs.companyId)) : (0, import_drizzle_orm12.inArray)(auditLogs.companyId, scopeIds);
        const rows = await db.select().from(auditLogs).where(whereCondition).orderBy((0, import_drizzle_orm12.desc)(auditLogs.id)).limit(100);
        return res.json(rows);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memuat audit log.";
        return res.status(500).json({ error: msg });
      }
    })
  );
  app.get(
    "/api/workspace",
    requireAuth,
    requireCompanyContext(),
    withCompanyContext(async (req, res) => {
      try {
        const isAdmin = req.dbUser.role === "admin";
        const rawModules = typeof req.query.modules === "string" ? req.query.modules : "";
        const requestedModules = rawModules ? rawModules.split(",").map((m) => m.trim()).filter(Boolean) : void 0;
        const data = await getErpWorkspace(
          req.workspaceUserId,
          isAdmin,
          req.activeCompany,
          req.selectedCompanyIds,
          requestedModules
        );
        res.json({
          user: req.dbUser,
          activeCompany: req.activeCompany ?? null,
          companies: req.allowedCompanies ?? [],
          selectedCompanyIds: req.selectedCompanyIds ?? [],
          ...data
        });
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memuat data ERP.";
        res.status(500).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/partners",
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: "contacts", action: "create" },
      { module: "sales", action: "create" },
      { module: "purchase", action: "create_po" },
      { module: "invoicing", action: "create_draft" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        if (!req.body?.name || !req.body?.partnerType) {
          return res.status(400).json({ error: "Nama dan tipe mitra wajib diisi." });
        }
        const partner = await createPartner(req.workspaceUserId, req.body, getMutationCtx(req));
        res.status(201).json(partner);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menyimpan mitra.";
        res.status(500).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/products",
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: "sales", action: "create" },
      { module: "manufacturing", action: "create_mo" },
      { module: "inventory", action: "adjust_stock" },
      { module: "purchase", action: "create_po" },
      { module: "invoicing", action: "create_draft" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        if (!req.body?.name || !String(req.body.name).trim()) {
          return res.status(400).json({ error: "Nama produk wajib diisi." });
        }
        const product = await createProduct(req.workspaceUserId, req.body, getMutationCtx(req));
        res.status(201).json(product);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menyimpan produk.";
        res.status(500).json({ error: msg });
      }
    })
  );
  app.patch(
    "/api/products/:id",
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: "sales", action: "edit" },
      { module: "manufacturing", action: "create_mo" },
      { module: "inventory", action: "adjust_stock" },
      { module: "purchase", action: "edit_po" },
      { module: "invoicing", action: "create_draft" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const productId = Number(req.params.id);
        if (!Number.isInteger(productId) || productId <= 0) {
          return res.status(400).json({ error: "ID produk tidak valid." });
        }
        const updated = await updateProduct(req.workspaceUserId, productId, req.body || {});
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memperbarui produk.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/stock-lots",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "inventory", action: "receive" },
      { module: "inventory", action: "adjust_stock" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        if (!req.body?.productId || !req.body?.lotNumber) {
          return res.status(400).json({ error: "Produk dan nomor lot wajib diisi." });
        }
        const lot = await addStockLot(req.workspaceUserId, req.body, getMutationCtx(req));
        res.status(201).json(lot);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menambah stok lot.";
        res.status(500).json({ error: msg });
      }
    })
  );
  app.patch(
    "/api/stock-lots/:id",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "inventory", action: "adjust_stock" },
      { module: "inventory", action: "qc_quarantine_move" },
      { module: "quality", action: "decide" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const lotId = Number(req.params.id);
        if (!Number.isInteger(lotId) || lotId <= 0) {
          return res.status(400).json({ error: "ID lot tidak valid." });
        }
        const updated = await updateStockLotAdjustment(
          req.workspaceUserId,
          lotId,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menyesuaikan stok lot.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/boms",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "manufacturing", action: "create_mo" },
      { module: "sales", action: "create" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        if (!req.body?.code || !req.body?.productId || !Array.isArray(req.body?.lines)) {
          return res.status(400).json({ error: "Kode formula, produk jadi, dan komponen wajib diisi." });
        }
        const bom = await createBom(req.workspaceUserId, req.body, getMutationCtx(req));
        res.status(201).json(bom);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menyimpan formula BoM.";
        res.status(500).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/boms/:id/new-version",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("manufacturing", "create_mo"),
    withCompanyContext(async (req, res) => {
      try {
        const bomId = Number(req.params.id);
        if (!Number.isInteger(bomId) || bomId <= 0) {
          return res.status(400).json({ error: "ID BoM tidak valid." });
        }
        const created = await createBomVersion(
          req.workspaceUserId,
          bomId,
          req.body || {},
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat versi baru formula BoM.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/boms/:id/activate",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("manufacturing", "create_mo"),
    withCompanyContext(async (req, res) => {
      try {
        const bomId = Number(req.params.id);
        if (!Number.isInteger(bomId) || bomId <= 0) {
          return res.status(400).json({ error: "ID BoM tidak valid." });
        }
        const activated = await activateBomVersion(
          req.workspaceUserId,
          bomId,
          getMutationCtx(req)
        );
        res.json(activated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mengaktifkan versi BoM.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/sales-orders",
    requireAuth,
    requireCompanyContext(),
    requirePermission("sales", "create"),
    withCompanyContext(async (req, res) => {
      try {
        const hasLines = Array.isArray(req.body?.lines) && req.body.lines.length > 0;
        const hasLegacySingle = Boolean(req.body?.bomId || req.body?.productId) && Number(req.body?.qtyOrdered || 0) > 0;
        if (!req.body?.clientId || !hasLines && !hasLegacySingle) {
          return res.status(400).json({ error: "Pelanggan dan minimal 1 baris produk / jumlah order wajib diisi." });
        }
        const so = await createSalesOrder(req.workspaceUserId, req.body, getMutationCtx(req));
        res.status(201).json(so);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat Sales Order.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.patch(
    "/api/sales-orders/:id",
    requireAuth,
    requireCompanyContext(),
    requirePermission("sales", "edit"),
    withCompanyContext(async (req, res) => {
      try {
        const soId = Number(req.params.id);
        const updated = await updateDraftSalesOrder(
          req.workspaceUserId,
          soId,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memperbarui penawaran.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/sales-orders/:id/cancel",
    requireAuth,
    requireCompanyContext(),
    requirePermission("sales", "cancel"),
    withCompanyContext(async (req, res) => {
      try {
        const soId = Number(req.params.id);
        const updated = await cancelSalesOrder(req.workspaceUserId, soId, getMutationCtx(req));
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membatalkan penawaran.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/sales-orders/:id/confirm",
    requireAuth,
    requireCompanyContext(),
    requirePermission("sales", "confirm"),
    withCompanyContext(async (req, res) => {
      try {
        const soId = Number(req.params.id);
        if (!Number.isInteger(soId) || soId <= 0) {
          return res.status(400).json({ error: "ID Sales Order tidak valid." });
        }
        const result = await confirmSalesOrder(
          req.workspaceUserId,
          soId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mengonfirmasi Sales Order.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/manufacturing-orders/from-sales-order",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("manufacturing", "create_mo"),
    withCompanyContext(async (req, res) => {
      try {
        const soId = Number(req.body?.salesOrderId || req.body?.id);
        if (!Number.isInteger(soId) || soId <= 0) {
          return res.status(400).json({ error: "ID Sales Order untuk pembuatan MO wajib diisi." });
        }
        const { plans, bomId, qtyToProduce, scheduledDate, batchLotNumber, notes } = req.body || {};
        const hasPlanInput = Array.isArray(plans) && plans.length > 0 || bomId !== void 0 || qtyToProduce !== void 0 || scheduledDate !== void 0 || batchLotNumber !== void 0 || notes !== void 0;
        const result = hasPlanInput ? await createManufacturingOrdersFromSalesOrder(
          req.workspaceUserId,
          soId,
          {
            plans: Array.isArray(plans) ? plans : void 0,
            bomId: bomId !== void 0 && bomId !== null ? Number(bomId) : void 0,
            qtyToProduce: qtyToProduce !== void 0 && qtyToProduce !== null ? Number(qtyToProduce) : void 0,
            scheduledDate: scheduledDate ? String(scheduledDate) : void 0,
            batchLotNumber: batchLotNumber ? String(batchLotNumber) : void 0,
            notes: notes ? String(notes) : void 0
          },
          getMutationCtx(req)
        ) : await confirmSalesOrderAndTriggerMto(req.workspaceUserId, soId, getMutationCtx(req));
        res.status(201).json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat Manufacturing Order dari SO.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/sales-orders/:id/unlock",
    requireAuth,
    requireCompanyContext(),
    requirePermission("sales", "lock_unlock"),
    withCompanyContext(async (req, res) => {
      try {
        const soId = Number(req.params.id);
        const updated = await unlockSalesOrder(req.workspaceUserId, soId, getMutationCtx(req));
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuka kunci Sales Order.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/sales-orders/:id/lock",
    requireAuth,
    requireCompanyContext(),
    requirePermission("sales", "lock_unlock"),
    withCompanyContext(async (req, res) => {
      try {
        const soId = Number(req.params.id);
        const updated = await lockSalesOrder(req.workspaceUserId, soId, getMutationCtx(req));
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mengunci Sales Order.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/sales-orders/:id/deliver",
    requireAuth,
    requireCompanyContext(),
    (req, res, next) => {
      const guard = req.activeCompany?.companyRole === "trading" ? requirePermission("sales", "validate_do") : requirePermission("inventory", "validate_do");
      return guard(req, res, next);
    },
    withCompanyContext(async (req, res) => {
      try {
        const soId = Number(req.params.id);
        const rawQty = req.body?.qtyDelivered;
        const qtyDelivered = rawQty !== void 0 && rawQty !== null && Number(rawQty) > 0 ? Number(rawQty) : void 0;
        const result = await deliverSalesOrder(
          req.workspaceUserId,
          soId,
          qtyDelivered,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memvalidasi pengiriman.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/sales-orders/:id/duplicate",
    requireAuth,
    requireCompanyContext(),
    requirePermission("sales", "create"),
    withCompanyContext(async (req, res) => {
      try {
        const soId = Number(req.params.id);
        const created = await duplicateSalesOrder(
          req.workspaceUserId,
          soId,
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menggandakan penawaran.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/sales-orders/:id/create-invoice",
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: "sales", action: "create_draft_invoice" },
      { module: "invoicing", action: "create_draft" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const soId = Number(req.params.id);
        const result = await createInvoiceForSalesOrder(
          req.workspaceUserId,
          soId,
          getMutationCtx(req)
        );
        res.status(201).json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat faktur penjualan.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.delete(
    "/api/sales-orders/:id",
    requireAuth,
    requireCompanyContext(),
    requirePermission("sales", "cancel"),
    withCompanyContext(async (req, res) => {
      try {
        const soId = Number(req.params.id);
        const deleted = await deleteSalesOrder(req.workspaceUserId, soId, getMutationCtx(req));
        res.json(deleted);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menghapus penawaran.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/manufacturing-orders/:id/stage",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    (req, res, next) => {
      const nextStage = String(req.body?.nextStage || "");
      if (nextStage === "done") {
        return requirePermission("manufacturing", "validate_mo", 1)(req, res, next);
      }
      if (nextStage === "qc_check") {
        return requireAnyPermission([
          { module: "manufacturing", action: "produce" },
          { module: "shopfloor", action: "produce" },
          { module: "quality", action: "inspect_ipc" },
          { module: "quality", action: "decide" }
        ])(req, res, next);
      }
      return requireAnyPermission([
        { module: "manufacturing", action: "produce" },
        { module: "shopfloor", action: "produce" },
        { module: "quality", action: "decide" }
      ])(req, res, next);
    },
    withCompanyContext(async (req, res) => {
      try {
        const moId = Number(req.params.id);
        const { nextStage, qcNotes } = req.body || {};
        if (!nextStage) {
          return res.status(400).json({ error: "Tahap produksi berikutnya wajib ditentukan." });
        }
        const result = await advanceManufacturingStage(
          req.workspaceUserId,
          moId,
          nextStage,
          qcNotes,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memajukan tahap produksi.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.patch(
    "/api/manufacturing-orders/:id/schedule",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "manufacturing", action: "create_mo" },
      { module: "manufacturing", action: "produce" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return res.status(400).json({ error: "ID MO tidak valid." });
        }
        const updated = await scheduleManufacturingOrder(
          req.workspaceUserId,
          moId,
          {
            scheduledDate: typeof req.body?.scheduledDate === "string" ? req.body.scheduledDate : void 0,
            planningNotes: req.body?.planningNotes !== void 0 ? req.body.planningNotes === null ? null : String(req.body.planningNotes) : void 0,
            batchLotNumber: req.body?.batchLotNumber !== void 0 ? req.body.batchLotNumber === null ? null : String(req.body.batchLotNumber) : void 0,
            confirmSchedule: Boolean(req.body?.confirmSchedule)
          },
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menjadwalkan Manufacturing Order.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/manufacturing-orders/:id/recalculate-materials",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "manufacturing", action: "create_mo" },
      { module: "inventory", action: "pick_component" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return res.status(400).json({ error: "ID MO tidak valid." });
        }
        const updated = await recalculateMoMaterials(
          req.workspaceUserId,
          moId,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mengecek ulang ketersediaan bahan MO.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/manufacturing-orders/:id/cancel",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("manufacturing", "cancel_mo"),
    withCompanyContext(async (req, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return res.status(400).json({ error: "ID MO tidak valid." });
        }
        const updated = await cancelManufacturingOrder(
          req.workspaceUserId,
          moId,
          typeof req.body?.reason === "string" ? req.body.reason : void 0,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membatalkan Manufacturing Order.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/manufacturing-orders/:id/create-picking",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "manufacturing", action: "create_mo" },
      { module: "manufacturing", action: "produce" },
      { module: "inventory", action: "pick_component" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return res.status(400).json({ error: "ID MO tidak valid." });
        }
        const picking = await createComponentPickingForMo(
          req.workspaceUserId,
          moId,
          getMutationCtx(req)
        );
        res.status(201).json(picking);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat Component Picking Request.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/component-pickings/:id/pick",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("inventory", "pick_component"),
    withCompanyContext(async (req, res) => {
      try {
        const pickingId = Number(req.params.id);
        if (!Number.isInteger(pickingId) || pickingId <= 0) {
          return res.status(400).json({ error: "ID Component Picking tidak valid." });
        }
        const updated = await pickComponentRequest(
          req.workspaceUserId,
          pickingId,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memproses picking komponen gudang.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/component-pickings/:id/confirm-receipt",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "manufacturing", action: "produce" },
      { module: "shopfloor", action: "produce" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const pickingId = Number(req.params.id);
        if (!Number.isInteger(pickingId) || pickingId <= 0) {
          return res.status(400).json({ error: "ID Component Picking tidak valid." });
        }
        const updated = await confirmProductionComponentReceipt(
          req.workspaceUserId,
          pickingId,
          typeof req.body?.notes === "string" ? req.body.notes : void 0,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mengonfirmasi penerimaan komponen oleh Produksi.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/manufacturing-orders/:id/outputs",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "manufacturing", action: "complete_output" },
      { module: "shopfloor", action: "produce" },
      { module: "manufacturing", action: "produce" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return res.status(400).json({ error: "ID MO tidak valid." });
        }
        if (req.body?.actualQtyProduced === void 0 || req.body?.actualQtyProduced === null) {
          return res.status(400).json({ error: "Kuantitas hasil produksi aktual wajib diisi." });
        }
        const created = await reportProductionOutput(
          req.workspaceUserId,
          moId,
          {
            actualQtyProduced: Number(req.body.actualQtyProduced),
            rejectQty: req.body.rejectQty !== void 0 ? Number(req.body.rejectQty) : 0,
            wasteQty: req.body.wasteQty !== void 0 ? Number(req.body.wasteQty) : 0,
            batchLotNumber: typeof req.body.batchLotNumber === "string" ? req.body.batchLotNumber : void 0,
            expiryDate: typeof req.body.expiryDate === "string" ? req.body.expiryDate : void 0,
            notes: typeof req.body.notes === "string" ? req.body.notes : void 0
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mencatat output produksi.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/manufacturing-orders/:id/validate-completion",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("manufacturing", "validate_mo", 1),
    withCompanyContext(async (req, res) => {
      try {
        const moId = Number(req.params.id);
        if (!Number.isInteger(moId) || moId <= 0) {
          return res.status(400).json({ error: "ID MO tidak valid." });
        }
        const result = await validateMoCompletion(
          req.workspaceUserId,
          moId,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memvalidasi selesai MO.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/fg-transfers/:id/receive",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "inventory", action: "receive_fg" },
      { module: "inventory", action: "receive" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const transferId = Number(req.params.id);
        if (!Number.isInteger(transferId) || transferId <= 0) {
          return res.status(400).json({ error: "ID FG Receipt Transfer tidak valid." });
        }
        const result = await receiveFgTransfer(
          req.workspaceUserId,
          transferId,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menerima Barang Jadi ke Gudang FG.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/material-returns",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "manufacturing", action: "produce" },
      { module: "shopfloor", action: "produce" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const moId = Number(req.body?.moId);
        if (!Number.isInteger(moId) || moId <= 0 || !Array.isArray(req.body?.lines)) {
          return res.status(400).json({ error: "MO dan daftar baris sisa bahan wajib diisi." });
        }
        const created = await createMaterialReturn(
          req.workspaceUserId,
          {
            moId,
            pickingRequestId: req.body.pickingRequestId ? Number(req.body.pickingRequestId) : null,
            notes: typeof req.body.notes === "string" ? req.body.notes : void 0,
            lines: req.body.lines
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mengajukan Material Return.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/material-returns/:id/receive",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "inventory", action: "pick_component" },
      { module: "inventory", action: "receive" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const returnId = Number(req.params.id);
        if (!Number.isInteger(returnId) || returnId <= 0) {
          return res.status(400).json({ error: "ID Material Return tidak valid." });
        }
        const updated = await receiveMaterialReturn(
          req.workspaceUserId,
          returnId,
          typeof req.body?.notes === "string" ? req.body.notes : void 0,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menerima Material Return ke Gudang RM.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.get(
    "/api/purchase-requests",
    requireAuth,
    requireCompanyContext(),
    requirePermission("purchase", "view"),
    withCompanyContext(async (req, res) => {
      try {
        const scopeIds = req.selectedCompanyIds && req.selectedCompanyIds.length > 0 ? req.selectedCompanyIds : req.activeCompanyId ? [req.activeCompanyId] : [];
        if (!isMultiCompanySchemaReady() || scopeIds.length === 0) {
          return res.json([]);
        }
        const rows = await db.select().from(purchaseRequests).where(
          (0, import_drizzle_orm12.or)(
            (0, import_drizzle_orm12.inArray)(purchaseRequests.companyId, scopeIds),
            (0, import_drizzle_orm12.inArray)(purchaseRequests.tradingOwnerId, scopeIds),
            (0, import_drizzle_orm12.inArray)(purchaseRequests.buyerCompanyId, scopeIds),
            (0, import_drizzle_orm12.inArray)(purchaseRequests.physicalCompanyId, scopeIds)
          )
        ).orderBy((0, import_drizzle_orm12.desc)(purchaseRequests.id));
        return res.json(rows);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memuat Purchase Request.";
        return res.status(500).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/purchase-requests/:id/approve",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("purchase", "approve_pr", 1),
    withCompanyContext(async (req, res) => {
      try {
        const prId = Number(req.params.id);
        if (!Number.isInteger(prId) || prId <= 0) {
          return res.status(400).json({ error: "ID Purchase Request tidak valid." });
        }
        const updated = await approvePurchaseRequest(
          req.workspaceUserId,
          prId,
          typeof req.body?.notes === "string" ? req.body.notes : void 0,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menyetujui Purchase Request.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/purchase-requests/:id/reject",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("purchase", "approve_pr", 1),
    withCompanyContext(async (req, res) => {
      try {
        const prId = Number(req.params.id);
        if (!Number.isInteger(prId) || prId <= 0) {
          return res.status(400).json({ error: "ID Purchase Request tidak valid." });
        }
        const updated = await rejectPurchaseRequest(
          req.workspaceUserId,
          prId,
          typeof req.body?.notes === "string" ? req.body.notes : void 0,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menolak Purchase Request.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.get(
    "/api/stock-moves",
    requireAuth,
    requireCompanyContext(),
    requirePermission("inventory", "view"),
    withCompanyContext(async (req, res) => {
      try {
        const scopeIds = req.selectedCompanyIds && req.selectedCompanyIds.length > 0 ? req.selectedCompanyIds : req.activeCompanyId ? [req.activeCompanyId] : [];
        if (!isMultiCompanySchemaReady() || scopeIds.length === 0) {
          return res.json([]);
        }
        const rows = await db.select().from(stockMoves).where(
          (0, import_drizzle_orm12.or)(
            (0, import_drizzle_orm12.inArray)(stockMoves.companyId, scopeIds),
            (0, import_drizzle_orm12.inArray)(stockMoves.physicalCompanyId, scopeIds),
            (0, import_drizzle_orm12.inArray)(stockMoves.ownerCompanyId, scopeIds)
          )
        ).orderBy((0, import_drizzle_orm12.desc)(stockMoves.id)).limit(200);
        return res.json(rows);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memuat histori pergerakan stok.";
        return res.status(500).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/purchase-requests/convert-to-po",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon", "trading"] }),
    requireAnyPermission([
      { module: "purchase", action: "create_po" },
      { module: "purchase", action: "create_pr" },
      { module: "purchase", action: "consolidate_pr" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const {
          prIds,
          supplierId,
          buyerCompanyId,
          expectedDate,
          deliveryLocationCode,
          shippingAddress,
          notes,
          state,
          lineOverrides
        } = req.body || {};
        if (!Array.isArray(prIds) || prIds.length === 0 || !supplierId) {
          return res.status(400).json({ error: "Pilih minimal 1 Purchase Request dan Vendor tujuan." });
        }
        const created = await convertPurchaseRequestsToPo(
          req.workspaceUserId,
          {
            prIds: prIds.map((id) => Number(id)),
            supplierId: Number(supplierId),
            buyerCompanyId: buyerCompanyId ? Number(buyerCompanyId) : null,
            expectedDate: expectedDate ? String(expectedDate) : void 0,
            deliveryLocationCode: deliveryLocationCode ? String(deliveryLocationCode) : void 0,
            shippingAddress: shippingAddress ? String(shippingAddress) : void 0,
            notes: notes ? String(notes) : null,
            state,
            lineOverrides: Array.isArray(lineOverrides) ? lineOverrides : void 0
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mengonversi PR menjadi PO atas nama Trading.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/purchase-orders",
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: "purchase", action: "create_po" },
      { module: "purchase", action: "create_pr" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const {
          supplierId,
          productId,
          qty,
          unitCost,
          expectedDate,
          sourceMoId,
          sourceSalesOrderId,
          sourcePrIds,
          poScope,
          intercompanyTargetCompanyId,
          buyerCompanyId,
          deliveryWarehouseId,
          deliveryLocationCode,
          shippingAddress,
          vendorRef,
          notes,
          state,
          lines
        } = req.body || {};
        const hasLines = Array.isArray(lines) && lines.length > 0;
        const hasSingleItem = Boolean(productId) && Number(qty || 0) > 0;
        const hasSourcePrs = Array.isArray(sourcePrIds) && sourcePrIds.length > 0;
        const isIntercompanyMaklon = poScope === "intercompany_maklon";
        if (!supplierId && !isIntercompanyMaklon || !hasLines && !hasSingleItem && !hasSourcePrs) {
          return res.status(400).json({ error: "Vendor dan minimal 1 baris produk / PR / kuantitas wajib diisi." });
        }
        const created = await createPurchaseOrder(
          req.workspaceUserId,
          {
            supplierId: supplierId ? Number(supplierId) : null,
            productId: productId ? Number(productId) : null,
            qty: qty !== void 0 ? Number(qty) : void 0,
            unitCost: unitCost !== void 0 ? Number(unitCost) : void 0,
            expectedDate: expectedDate ? String(expectedDate) : void 0,
            sourceMoId: sourceMoId ? Number(sourceMoId) : null,
            sourceSalesOrderId: sourceSalesOrderId ? Number(sourceSalesOrderId) : null,
            sourcePrIds: Array.isArray(sourcePrIds) ? sourcePrIds.map((id) => Number(id)) : void 0,
            poScope,
            intercompanyTargetCompanyId: intercompanyTargetCompanyId ? Number(intercompanyTargetCompanyId) : null,
            buyerCompanyId: buyerCompanyId ? Number(buyerCompanyId) : null,
            deliveryWarehouseId: deliveryWarehouseId ? Number(deliveryWarehouseId) : null,
            deliveryLocationCode: deliveryLocationCode ? String(deliveryLocationCode) : null,
            shippingAddress: shippingAddress ? String(shippingAddress) : null,
            vendorRef: vendorRef ? String(vendorRef) : null,
            notes: notes ? String(notes) : null,
            state,
            lines
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat Permintaan Penawaran / PO.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/trading/sales-orders/:id/create-maklon-po",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["trading"] }),
    requireAnyPermission([
      { module: "purchase", action: "create_po" },
      { module: "sales", action: "confirm" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const soId = Number(req.params.id);
        if (!Number.isInteger(soId) || soId <= 0) {
          return res.status(400).json({ error: "ID Sales Order Trading tidak valid." });
        }
        const created = await createMaklonPoFromTradingSo(
          req.workspaceUserId,
          soId,
          req.body || {},
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menerbitkan PO Jasa Maklon dari SO Trading.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/shi/intercompany-pos/:poId/create-sales-order",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("sales", "create"),
    withCompanyContext(async (req, res) => {
      try {
        const poId = Number(req.params.poId);
        if (!Number.isInteger(poId) || poId <= 0) {
          return res.status(400).json({ error: "ID PO Jasa Maklon tidak valid." });
        }
        const createdSo = await createShiSalesOrderFromIntercompanyPo(
          req.workspaceUserId,
          poId,
          getMutationCtx(req)
        );
        res.status(201).json(createdSo);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat Sales Order Jasa Maklon SHI dari PO Trading.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.patch(
    "/api/purchase-orders/:id",
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: "purchase", action: "edit_po" },
      { module: "purchase", action: "create_po" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const poId = Number(req.params.id);
        if (!Number.isInteger(poId) || poId <= 0) {
          return res.status(400).json({ error: "ID Purchase Order tidak valid." });
        }
        const updated = await updatePurchaseOrder(
          req.workspaceUserId,
          poId,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memperbarui Purchase Order.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/purchase-orders/:id/create-bill",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["trading"] }),
    (req, res, next) => {
      const targetState = String(req.body?.state || "draft");
      const actionKey = targetState === "posted" ? "post_invoice" : "create_draft";
      return requirePermission("invoicing", actionKey, 0, {
        requireCrossCompanyFinanceIfHomeShi: true
      })(req, res, next);
    },
    withCompanyContext(async (req, res) => {
      try {
        const poId = Number(req.params.id);
        if (!Number.isInteger(poId) || poId <= 0) {
          return res.status(400).json({ error: "ID Purchase Order tidak valid." });
        }
        const { amount, taxAmount, dueDate, description, state } = req.body || {};
        const created = await createVendorBillFromPurchaseOrder(
          req.workspaceUserId,
          poId,
          {
            amount: amount !== void 0 ? Number(amount) : void 0,
            taxAmount: taxAmount !== void 0 ? Number(taxAmount) : void 0,
            dueDate: dueDate ? String(dueDate) : void 0,
            description: description ? String(description) : void 0,
            state: state === "posted" ? "posted" : "draft"
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menerbitkan Vendor Bill Trading dari Purchase Order.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/purchase-orders/:id/state",
    requireAuth,
    requireCompanyContext(),
    (req, res, next) => {
      const nextState = String(req.body?.state || "");
      if (nextState === "ordered") {
        return requirePermission("purchase", "confirm_po")(req, res, next);
      }
      if (nextState === "cancelled") {
        return requirePermission("purchase", "cancel")(req, res, next);
      }
      return requireAnyPermission([
        { module: "purchase", action: "edit_po" },
        { module: "purchase", action: "create_po" }
      ])(req, res, next);
    },
    withCompanyContext(async (req, res) => {
      try {
        const poId = Number(req.params.id);
        const { state } = req.body || {};
        if (!state) return res.status(400).json({ error: "Status PO wajib diisi." });
        const result = await updatePurchaseOrderState(
          req.workspaceUserId,
          poId,
          state,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memperbarui PO.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/purchase-orders/:id/receive",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "inventory", action: "receive" },
      { module: "purchase", action: "receive" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const poId = Number(req.params.id);
        const result = await receivePurchaseOrder(
          req.workspaceUserId,
          poId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menerima barang PO.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/goods-receipts",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "inventory", action: "receive" },
      { module: "purchase", action: "receive" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const poId = Number(req.body?.poId);
        if (!Number.isInteger(poId) || poId <= 0) {
          return res.status(400).json({ error: "Purchase Order tujuan wajib dipilih." });
        }
        const created = await createGoodsReceipt(
          req.workspaceUserId,
          {
            poId,
            vendorDeliveryNote: typeof req.body?.vendorDeliveryNote === "string" ? req.body.vendorDeliveryNote : null,
            receivedDate: typeof req.body?.receivedDate === "string" ? req.body.receivedDate : void 0,
            notes: typeof req.body?.notes === "string" ? req.body.notes : null,
            createQcForm: Boolean(req.body?.createQcForm),
            lines: Array.isArray(req.body?.lines) ? req.body.lines : void 0
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mencatat Goods Receipt.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/goods-receipts/:id/create-qc",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "inventory", action: "receive" },
      { module: "inventory", action: "qc_quarantine_move" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const grId = Number(req.params.id);
        if (!Number.isInteger(grId) || grId <= 0) {
          return res.status(400).json({ error: "ID Goods Receipt tidak valid." });
        }
        const created = await createQcIncomingFromGoodsReceipt(
          req.workspaceUserId,
          grId,
          { notes: typeof req.body?.notes === "string" ? req.body.notes : void 0 },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat Form QC Incoming dari GR.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/qc-inspections/:id/decide",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("quality", "decide"),
    withCompanyContext(async (req, res) => {
      try {
        const qcId = Number(req.params.id);
        if (!Number.isInteger(qcId) || qcId <= 0) {
          return res.status(400).json({ error: "ID QC Inspection tidak valid." });
        }
        const result = await decideQcIncoming(
          req.workspaceUserId,
          qcId,
          {
            decision: req.body?.decision,
            qtyPassed: req.body?.qtyPassed !== void 0 ? Number(req.body.qtyPassed) : void 0,
            qtyRejected: req.body?.qtyRejected !== void 0 ? Number(req.body.qtyRejected) : void 0,
            notes: typeof req.body?.notes === "string" ? req.body.notes : void 0,
            conditionalNotes: typeof req.body?.conditionalNotes === "string" ? req.body.conditionalNotes : void 0
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menyimpan keputusan QC Incoming.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/qc-sorting/:id/submit-warehouse",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "inventory", action: "qc_quarantine_move" },
      { module: "inventory", action: "receive" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const sortId = Number(req.params.id);
        if (!Number.isInteger(sortId) || sortId <= 0) {
          return res.status(400).json({ error: "ID Sortir QC tidak valid." });
        }
        const updated = await submitWarehouseSorting(
          req.workspaceUserId,
          sortId,
          {
            qtyOk: Number(req.body?.qtyOk),
            qtyNg: Number(req.body?.qtyNg),
            notes: typeof req.body?.notes === "string" ? req.body.notes : void 0
          },
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menginput hasil sortir Gudang.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/qc-sorting/:id/confirm-qc",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("quality", "decide"),
    withCompanyContext(async (req, res) => {
      try {
        const sortId = Number(req.params.id);
        if (!Number.isInteger(sortId) || sortId <= 0) {
          return res.status(400).json({ error: "ID Sortir QC tidak valid." });
        }
        const result = await confirmQcSorting(
          req.workspaceUserId,
          sortId,
          {
            qtyOk: req.body?.qtyOk !== void 0 ? Number(req.body.qtyOk) : void 0,
            qtyNg: req.body?.qtyNg !== void 0 ? Number(req.body.qtyNg) : void 0,
            notes: typeof req.body?.notes === "string" ? req.body.notes : void 0
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mengonfirmasi hasil sortir QC.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/qc-inspections/:id/validate-stock",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "inventory", action: "qc_quarantine_move" },
      { module: "inventory", action: "receive" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const qcId = Number(req.params.id);
        if (!Number.isInteger(qcId) || qcId <= 0) {
          return res.status(400).json({ error: "ID QC Inspection tidak valid." });
        }
        const result = await validateQcIncomingStockMove(
          req.workspaceUserId,
          qcId,
          {
            reason: typeof req.body?.reason === "string" ? req.body.reason : void 0,
            notes: typeof req.body?.notes === "string" ? req.body.notes : void 0
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memvalidasi perpindahan stok hasil QC.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.patch(
    "/api/vendor-returns/:id/purchasing-stage",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon", "trading"] }),
    requireAnyPermission([
      { module: "purchase", action: "manage_return" },
      { module: "purchase", action: "create_po" },
      { module: "purchase", action: "approve_pr" },
      { module: "purchase", action: "edit_po" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const returnId = Number(req.params.id);
        if (!Number.isInteger(returnId) || returnId <= 0) {
          return res.status(400).json({ error: "ID Retur Vendor tidak valid." });
        }
        const updated = await updateVendorReturnPurchasingStage(
          req.workspaceUserId,
          returnId,
          {
            status: req.body?.status,
            vendorContactNotes: typeof req.body?.vendorContactNotes === "string" ? req.body.vendorContactNotes : void 0,
            pickupScheduledDate: req.body?.pickupScheduledDate !== void 0 ? req.body.pickupScheduledDate ? String(req.body.pickupScheduledDate) : null : void 0
          },
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memperbarui status Retur Vendor.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/vendor-returns/:id/validate-pickup",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "inventory", action: "qc_quarantine_move" },
      { module: "inventory", action: "receive" },
      { module: "inventory", action: "validate_do" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const returnId = Number(req.params.id);
        if (!Number.isInteger(returnId) || returnId <= 0) {
          return res.status(400).json({ error: "ID Retur Vendor tidak valid." });
        }
        if (!Array.isArray(req.body?.lines) || req.body.lines.length === 0) {
          return res.status(400).json({ error: "Minimal 1 baris pickup retur wajib diisi." });
        }
        const updated = await validateVendorReturnPickup(
          req.workspaceUserId,
          returnId,
          {
            lines: req.body.lines.map((l) => ({
              lineId: Number(l.lineId),
              qtyPickup: Number(l.qtyPickup),
              notes: typeof l.notes === "string" ? l.notes : void 0
            })),
            notes: typeof req.body?.notes === "string" ? req.body.notes : void 0
          },
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memvalidasi pickup Retur Vendor.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/reject-records",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "inventory", action: "qc_quarantine_move" },
      { module: "inventory", action: "receive" },
      { module: "manufacturing", action: "produce" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const productId = Number(req.body?.productId);
        const qtyRejected = Number(req.body?.qtyRejected);
        if (!Number.isInteger(productId) || productId <= 0 || qtyRejected <= 0) {
          return res.status(400).json({ error: "Produk dan kuantitas reject wajib diisi." });
        }
        const created = await createRejectRecordManual(
          req.workspaceUserId,
          {
            rejectSource: req.body?.rejectSource,
            productId,
            lotId: req.body?.lotId ? Number(req.body.lotId) : null,
            moId: req.body?.moId ? Number(req.body.moId) : null,
            qtyRejected,
            reason: typeof req.body?.reason === "string" ? req.body.reason : void 0
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mencatat barang ke Gudang Reject.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/client-receipts/:id/receive",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("inventory", "receive"),
    withCompanyContext(async (req, res) => {
      try {
        const receiptId = Number(req.params.id);
        const result = await receiveClientMaterial(
          req.workspaceUserId,
          receiptId,
          req.body,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menerima bahan titipan klien.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/invoices",
    requireAuth,
    requireCompanyContext(),
    (req, res, next) => {
      const targetState = String(req.body?.state || "draft");
      const actionKey = targetState === "posted" ? "post_invoice" : "create_draft";
      return requirePermission("invoicing", actionKey, 0, {
        requireCrossCompanyFinanceIfHomeShi: true
      })(req, res, next);
    },
    withCompanyContext(async (req, res) => {
      try {
        const { moveType, partnerId, description, amount, dueDate, state } = req.body || {};
        if (!moveType || !partnerId || !description || amount === void 0) {
          return res.status(400).json({ error: "Tipe dokumen, mitra, deskripsi, dan nominal wajib diisi." });
        }
        const created = await createManualInvoice(
          req.workspaceUserId,
          {
            moveType,
            partnerId: Number(partnerId),
            description,
            amount: Number(amount),
            dueDate,
            state
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat dokumen akuntansi.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/invoices/:id/state",
    requireAuth,
    requireCompanyContext(),
    (req, res, next) => {
      const nextState = String(req.body?.state || "");
      const actionKey = nextState === "posted" ? "post_invoice" : nextState === "paid" ? "register_payment" : "create_draft";
      return requirePermission("invoicing", actionKey, 0, {
        requireCrossCompanyFinanceIfHomeShi: true
      })(req, res, next);
    },
    withCompanyContext(async (req, res) => {
      try {
        const invoiceId = Number(req.params.id);
        const { state } = req.body || {};
        if (!state) return res.status(400).json({ error: "Status invoice wajib diisi." });
        const result = await updateInvoiceState(
          req.workspaceUserId,
          invoiceId,
          state,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memperbarui invoice.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.get(
    "/api/deliveries/fg-ready",
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: "sales", action: "view" },
      { module: "inventory", action: "view" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const result = await listFgReadyToShip(req.workspaceUserId, getMutationCtx(req));
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memuat FG siap kirim.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/delivery-instructions",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("sales", "create_di"),
    withCompanyContext(async (req, res) => {
      try {
        const salesOrderId = Number(req.body?.salesOrderId);
        if (!Number.isInteger(salesOrderId) || salesOrderId <= 0) {
          return res.status(400).json({ error: "Sales Order SHI wajib dipilih." });
        }
        const result = await createDeliveryInstruction(
          req.workspaceUserId,
          {
            salesOrderId,
            tradingSalesOrderId: req.body?.tradingSalesOrderId ? Number(req.body.tradingSalesOrderId) : null,
            shippingAddress: req.body?.shippingAddress,
            recipientName: req.body?.recipientName,
            recipientPhone: req.body?.recipientPhone,
            requestedShipDate: req.body?.requestedShipDate,
            instructionNotes: req.body?.instructionNotes,
            autoSend: Boolean(req.body?.autoSend),
            autoCreateInternalDo: Boolean(req.body?.autoCreateInternalDo),
            lines: Array.isArray(req.body?.lines) ? req.body.lines : void 0
          },
          getMutationCtx(req)
        );
        res.status(201).json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat Delivery Instruction.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/delivery-instructions/:id/send",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("sales", "create_di"),
    withCompanyContext(async (req, res) => {
      try {
        const diId = Number(req.params.id);
        const result = await sendDeliveryInstruction(
          req.workspaceUserId,
          diId,
          { autoCreateInternalDo: Boolean(req.body?.autoCreateInternalDo) },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mengirim Delivery Instruction.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/internal-dos",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("inventory", "validate_do"),
    withCompanyContext(async (req, res) => {
      try {
        const result = await createInternalWarehouseDo(
          req.workspaceUserId,
          {
            deliveryInstructionId: req.body?.deliveryInstructionId ? Number(req.body.deliveryInstructionId) : null,
            salesOrderId: req.body?.salesOrderId ? Number(req.body.salesOrderId) : null,
            scheduledDate: req.body?.scheduledDate,
            notes: req.body?.notes
          },
          getMutationCtx(req)
        );
        res.status(201).json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat Internal Warehouse DO.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/internal-dos/:id/pick",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("inventory", "validate_do"),
    withCompanyContext(async (req, res) => {
      try {
        const doId = Number(req.params.id);
        const result = await pickInternalWarehouseDo(
          req.workspaceUserId,
          doId,
          {
            autoFefo: Boolean(req.body?.autoFefo),
            lines: Array.isArray(req.body?.lines) ? req.body.lines : void 0
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal melakukan picking FG pada Internal DO.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/internal-dos/:id/validate",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("inventory", "validate_do"),
    withCompanyContext(async (req, res) => {
      try {
        const doId = Number(req.params.id);
        const result = await validateInternalWarehouseDo(
          req.workspaceUserId,
          doId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memvalidasi Internal Warehouse DO.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/customer-dos",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["trading"] }),
    requirePermission("sales", "create_do"),
    withCompanyContext(async (req, res) => {
      try {
        const internalWarehouseDoId = Number(req.body?.internalWarehouseDoId);
        if (!Number.isInteger(internalWarehouseDoId) || internalWarehouseDoId <= 0) {
          return res.status(400).json({ error: "Internal Warehouse DO PT SHI wajib dipilih." });
        }
        const result = await createCustomerDeliveryOrder(
          req.workspaceUserId,
          {
            internalWarehouseDoId,
            tradingSalesOrderId: req.body?.tradingSalesOrderId ? Number(req.body.tradingSalesOrderId) : null,
            shippingAddress: req.body?.shippingAddress,
            carrierName: req.body?.carrierName,
            driverName: req.body?.driverName,
            vehiclePlate: req.body?.vehiclePlate,
            trackingNumber: req.body?.trackingNumber,
            notes: req.body?.notes
          },
          getMutationCtx(req)
        );
        res.status(201).json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menerbitkan Surat Jalan Customer.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/customer-dos/:id/tracking",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["trading"] }),
    requirePermission("sales", "validate_do"),
    withCompanyContext(async (req, res) => {
      try {
        const custDoId = Number(req.params.id);
        const result = await updateCustomerDoTracking(
          req.workspaceUserId,
          custDoId,
          {
            carrierName: req.body?.carrierName,
            driverName: req.body?.driverName,
            vehiclePlate: req.body?.vehiclePlate,
            trackingNumber: req.body?.trackingNumber,
            trackingStatus: req.body?.trackingStatus,
            notes: req.body?.notes
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memperbarui tracking Customer DO.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/invoices/trading-sales",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["trading"] }),
    requireAnyPermission([
      {
        module: "invoicing",
        action: "create_draft",
        requireCrossCompanyFinanceIfHomeShi: true
      },
      { module: "sales", action: "create_draft_invoice" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const result = await createTradingSalesInvoiceDraft(
          req.workspaceUserId,
          {
            customerDoId: req.body?.customerDoId ? Number(req.body.customerDoId) : null,
            internalWarehouseDoId: req.body?.internalWarehouseDoId ? Number(req.body.internalWarehouseDoId) : null,
            salesOrderId: req.body?.salesOrderId ? Number(req.body.salesOrderId) : null,
            dueDate: req.body?.dueDate,
            paymentTerm: req.body?.paymentTerm,
            notes: req.body?.notes
          },
          getMutationCtx(req)
        );
        res.status(201).json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat Draft Sales Invoice Trading.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/invoices/shi-service",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "invoicing", action: "create_draft" },
      { module: "sales", action: "create_draft_invoice" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const result = await createShiServiceInvoiceDraft(
          req.workspaceUserId,
          {
            internalWarehouseDoId: req.body?.internalWarehouseDoId ? Number(req.body.internalWarehouseDoId) : null,
            salesOrderId: req.body?.salesOrderId ? Number(req.body.salesOrderId) : null,
            dueDate: req.body?.dueDate,
            paymentTerm: req.body?.paymentTerm,
            notes: req.body?.notes
          },
          getMutationCtx(req)
        );
        res.status(201).json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat Draft Service Invoice SHI.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/invoices/:id/post",
    requireAuth,
    requireCompanyContext(),
    requirePermission("invoicing", "post_invoice", 0, {
      requireCrossCompanyFinanceIfHomeShi: true
    }),
    withCompanyContext(async (req, res) => {
      try {
        const invoiceId = Number(req.params.id);
        const result = await postStep6Invoice(
          req.workspaceUserId,
          invoiceId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memposting invoice.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/invoices/:id/pay",
    requireAuth,
    requireCompanyContext(),
    requirePermission("invoicing", "register_payment", 0, {
      requireCrossCompanyFinanceIfHomeShi: true
    }),
    withCompanyContext(async (req, res) => {
      try {
        const invoiceId = Number(req.params.id);
        const result = await payStep6Invoice(
          req.workspaceUserId,
          invoiceId,
          {
            amount: req.body?.amount !== void 0 && req.body?.amount !== null && req.body?.amount !== "" ? Number(req.body.amount) : void 0,
            paymentDate: req.body?.paymentDate,
            paymentMethod: req.body?.paymentMethod,
            journalId: req.body?.journalId ? Number(req.body.journalId) : void 0,
            reference: req.body?.reference,
            notes: typeof req.body?.notes === "string" ? req.body.notes : void 0
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mencatat pembayaran invoice.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/accounts",
    requireAuth,
    requireCompanyContext(),
    requirePermission("invoicing", "manage_coa", 0, {
      requireCrossCompanyFinanceIfHomeShi: true
    }),
    withCompanyContext(async (req, res) => {
      try {
        const { code, name, accountType, allowReconcile } = req.body || {};
        if (!code || !name || !accountType) {
          return res.status(400).json({ error: "Kode, Nama Akun, dan Jenis wajib diisi." });
        }
        const created = await createChartAccount(
          req.workspaceUserId,
          {
            code: String(code),
            name: String(name),
            accountType: String(accountType),
            allowReconcile: Boolean(allowReconcile)
          },
          req.activeCompanyId,
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat akun baru.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/accounts/import",
    requireAuth,
    requireCompanyContext(),
    requirePermission("invoicing", "manage_coa", 0, {
      requireCrossCompanyFinanceIfHomeShi: true
    }),
    withCompanyContext(async (req, res) => {
      try {
        const rows = req.body?.rows;
        if (!Array.isArray(rows) || rows.length === 0) {
          return res.status(400).json({ error: "Daftar akun impor wajib diisi." });
        }
        const result = await importChartAccounts(
          req.workspaceUserId,
          rows,
          req.activeCompanyId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mengimpor bagan akun.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.patch(
    "/api/accounts/:id",
    requireAuth,
    requireCompanyContext(),
    requirePermission("invoicing", "manage_coa", 0, {
      requireCrossCompanyFinanceIfHomeShi: true
    }),
    withCompanyContext(async (req, res) => {
      try {
        const accountId = Number(req.params.id);
        if (!Number.isInteger(accountId) || accountId <= 0) {
          return res.status(400).json({ error: "ID akun tidak valid." });
        }
        const updated = await updateChartAccount(
          req.workspaceUserId,
          accountId,
          req.body || {},
          req.activeCompanyId,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memperbarui akun.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.delete(
    "/api/accounts/:id",
    requireAuth,
    requireCompanyContext(),
    requirePermission("invoicing", "manage_coa", 0, {
      requireCrossCompanyFinanceIfHomeShi: true
    }),
    withCompanyContext(async (req, res) => {
      try {
        const accountId = Number(req.params.id);
        if (!Number.isInteger(accountId) || accountId <= 0) {
          return res.status(400).json({ error: "ID akun tidak valid." });
        }
        const deleted = await deleteChartAccount(
          req.workspaceUserId,
          accountId,
          req.activeCompanyId,
          getMutationCtx(req)
        );
        res.json(deleted);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menghapus akun.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.get(
    "/api/accounting/config",
    requireAuth,
    requireCompanyContext(),
    requirePermission("invoicing", "view"),
    withCompanyContext(async (req, res) => {
      try {
        const snapshot = await getCompanyAccountingSnapshot(
          req.workspaceUserId,
          getMutationCtx(req)
        );
        res.json(snapshot);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memuat konfigurasi akuntansi.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.put(
    "/api/accounting/config",
    requireAuth,
    requireCompanyContext(),
    requirePermission("invoicing", "manage_coa", 0, {
      requireCrossCompanyFinanceIfHomeShi: true
    }),
    withCompanyContext(async (req, res) => {
      try {
        const updated = await updateCompanyAccountingConfig(
          req.workspaceUserId,
          req.body || {},
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memperbarui konfigurasi akuntansi.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.patch(
    "/api/accounting/fiscal-periods/:id",
    requireAuth,
    requireCompanyContext(),
    requirePermission("invoicing", "close_period", 0, {
      requireCrossCompanyFinanceIfHomeShi: true
    }),
    withCompanyContext(async (req, res) => {
      try {
        const periodId = Number(req.params.id);
        if (!Number.isInteger(periodId) || periodId <= 0) {
          return res.status(400).json({ error: "ID periode fiskal tidak valid." });
        }
        const status = req.body?.status;
        const updated = await updateFiscalPeriodStatus(
          req.workspaceUserId,
          periodId,
          status,
          getMutationCtx(req)
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memperbarui periode fiskal.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.get(
    "/api/accounting/journal-entries",
    requireAuth,
    requireCompanyContext(),
    requirePermission("invoicing", "view"),
    withCompanyContext(async (req, res) => {
      try {
        const state = typeof req.query.state === "string" ? req.query.state : void 0;
        const journalId = req.query.journalId ? Number(req.query.journalId) : void 0;
        const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom : void 0;
        const dateTo = typeof req.query.dateTo === "string" ? req.query.dateTo : void 0;
        const limit = req.query.limit ? Number(req.query.limit) : void 0;
        const result = await listJournalEntriesWithItems(getMutationCtx(req), {
          state,
          journalId: journalId && Number.isInteger(journalId) ? journalId : void 0,
          dateFrom,
          dateTo,
          limit: limit && Number.isInteger(limit) ? limit : void 0
        });
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memuat entri jurnal.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/accounting/journal-entries",
    requireAuth,
    requireCompanyContext(),
    requirePermission("invoicing", "create_draft", 0, {
      requireCrossCompanyFinanceIfHomeShi: true
    }),
    withCompanyContext(async (req, res) => {
      try {
        const lines = Array.isArray(req.body?.lines) ? req.body.lines : [];
        if (lines.length < 2) {
          return res.status(400).json({ error: "Jurnal manual minimal memiliki 2 baris (Debit & Credit)." });
        }
        const created = await createManualJournalEntry(
          req.workspaceUserId,
          {
            journalId: req.body?.journalId ? Number(req.body.journalId) : void 0,
            entryDate: typeof req.body?.entryDate === "string" ? req.body.entryDate : void 0,
            ref: typeof req.body?.ref === "string" ? req.body.ref : void 0,
            notes: typeof req.body?.notes === "string" ? req.body.notes : void 0,
            autoPost: req.body?.autoPost !== false,
            lines: lines.map((l) => ({
              accountId: Number(l.accountId),
              partnerId: l.partnerId ? Number(l.partnerId) : null,
              label: typeof l.label === "string" ? l.label : "Baris Jurnal",
              debit: Number(l.debit || 0),
              credit: Number(l.credit || 0)
            }))
          },
          getMutationCtx(req)
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat jurnal manual.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/accounting/journal-entries/:id/post",
    requireAuth,
    requireCompanyContext(),
    requirePermission("invoicing", "post_invoice", 0, {
      requireCrossCompanyFinanceIfHomeShi: true
    }),
    withCompanyContext(async (req, res) => {
      try {
        const entryId = Number(req.params.id);
        if (!Number.isInteger(entryId) || entryId <= 0) {
          return res.status(400).json({ error: "ID jurnal tidak valid." });
        }
        const result = await postJournalEntry(
          req.workspaceUserId,
          entryId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memposting jurnal.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/accounting/journal-entries/:id/reverse",
    requireAuth,
    requireCompanyContext(),
    requirePermission("invoicing", "post_invoice", 0, {
      requireCrossCompanyFinanceIfHomeShi: true
    }),
    withCompanyContext(async (req, res) => {
      try {
        const entryId = Number(req.params.id);
        if (!Number.isInteger(entryId) || entryId <= 0) {
          return res.status(400).json({ error: "ID jurnal tidak valid." });
        }
        const result = await reverseJournalEntry(
          req.workspaceUserId,
          entryId,
          {
            entryDate: typeof req.body?.entryDate === "string" ? req.body.entryDate : void 0,
            reason: typeof req.body?.reason === "string" ? req.body.reason : void 0
          },
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membalik jurnal.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/accounting/backfill-journals",
    requireAuth,
    requireCompanyContext(),
    requirePermission("invoicing", "post_invoice", 0, {
      requireCrossCompanyFinanceIfHomeShi: true
    }),
    withCompanyContext(async (req, res) => {
      try {
        const result = await backfillMissingJournalsForCompany(
          req.workspaceUserId,
          getMutationCtx(req)
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal melengkapi jurnal historis.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.get(
    "/api/accounting/reports",
    requireAuth,
    requireCompanyContext(),
    requirePermission("invoicing", "view"),
    withCompanyContext(async (req, res) => {
      try {
        const reportType = String(req.query.type || "trial_balance");
        const allowed = [
          "trial_balance",
          "profit_loss",
          "balance_sheet",
          "ar_aging",
          "ap_aging",
          "general_ledger"
        ];
        if (!allowed.includes(reportType)) {
          return res.status(400).json({ error: `Tipe laporan "${reportType}" tidak dikenal.` });
        }
        const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom : void 0;
        const dateTo = typeof req.query.dateTo === "string" ? req.query.dateTo : void 0;
        const accountId = req.query.accountId ? Number(req.query.accountId) : null;
        const report = await generateAccountingReport(
          req.workspaceUserId,
          reportType,
          {
            dateFrom,
            dateTo,
            accountId: accountId && Number.isInteger(accountId) ? accountId : null
          },
          getMutationCtx(req)
        );
        res.json(report);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menghitung laporan akuntansi.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.get("/api/admin/users", requireAuth, requireAdmin, async (req, res) => {
    try {
      const list = await listCompanyUsers(req.workspaceUserId);
      res.json(list);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Gagal memuat daftar akun pengguna.";
      res.status(500).json({ error: msg });
    }
  });
  app.patch(
    "/api/admin/users/:id/access",
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const targetId = Number(req.params.id);
        if (!Number.isInteger(targetId) || targetId <= 0) {
          return res.status(400).json({ error: "ID pengguna tidak valid." });
        }
        const { approvalStatus, role, department, allowedModules } = req.body || {};
        const updated = await updateUserAccess(req.dbUser, targetId, {
          approvalStatus: String(approvalStatus || "pending"),
          role: String(role || "staff"),
          department: String(department || ""),
          allowedModules: Array.isArray(allowedModules) ? allowedModules : []
        });
        res.json(updated);
      } catch (error) {
        if (error instanceof AuthFlowError) {
          return res.status(error.status).json({ code: error.code, error: error.message });
        }
        const msg = error instanceof Error ? error.message : "Gagal memperbarui hak akses.";
        res.status(400).json({ error: msg });
      }
    }
  );
  app.delete("/api/admin/users/:id", requireAuth, requireAdmin, async (req, res) => {
    try {
      const targetId = Number(req.params.id);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: "ID pengguna tidak valid." });
      }
      const deleted = await deleteCompanyUser(req.dbUser, targetId);
      res.json(deleted);
    } catch (error) {
      if (error instanceof AuthFlowError) {
        return res.status(error.status).json({ code: error.code, error: error.message });
      }
      const msg = error instanceof Error ? error.message : "Gagal menghapus akun pengguna.";
      res.status(400).json({ error: msg });
    }
  });
  app.put(
    "/api/settings",
    requireAuth,
    requireCompanyContext(),
    requireAnyPermission([
      { module: "settings", action: "edit" },
      { module: "sales", action: "edit" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const user = req.dbUser;
        const activeMods = req.activeCompany?.allowedModules || user.allowedModules || [];
        const hasFullSettingsAccess = user.role === "admin" || req.activeCompany?.role === "admin" || activeMods.includes("settings");
        const body = req.body || {};
        const safePayload = hasFullSettingsAccess ? body : {
          defaultDpPercent: body.defaultDpPercent,
          defaultLeadDays: body.defaultLeadDays,
          autoTriggerMto: body.autoTriggerMto
        };
        const updated = await updateUserAndSettings(
          req.workspaceUserId,
          safePayload,
          req.activeCompanyId
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menyimpan pengaturan.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/settings/members",
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        if (!req.body?.fullName || !req.body?.email || !req.body?.role) {
          return res.status(400).json({ error: "Nama, email, dan role wajib diisi." });
        }
        const member = await createWorkspaceMember(
          req.workspaceUserId,
          req.body,
          req.activeCompanyId
        );
        res.status(201).json(member);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menambah pengguna.";
        res.status(400).json({ error: msg });
      }
    }
  );
  app.post(
    "/api/settings/members/:id/toggle",
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const updated = await toggleWorkspaceMember(
          req.workspaceUserId,
          Number(req.params.id),
          req.activeCompanyId
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mengubah status pengguna.";
        res.status(400).json({ error: msg });
      }
    }
  );
  app.delete(
    "/api/settings/members/:id",
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const deleted = await deleteWorkspaceMember(
          req.workspaceUserId,
          Number(req.params.id),
          req.activeCompanyId
        );
        res.json(deleted);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menghapus pengguna.";
        res.status(400).json({ error: msg });
      }
    }
  );
  app.post(
    "/api/settings/integrations",
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        if (!req.body?.name || !req.body?.baseUrl) {
          return res.status(400).json({ error: "Nama integrasi dan Endpoint URL wajib diisi." });
        }
        const created = await createExternalIntegration(
          req.workspaceUserId,
          req.body,
          req.activeCompanyId
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menambah API eksternal.";
        res.status(400).json({ error: msg });
      }
    }
  );
  app.post(
    "/api/settings/integrations/:id/toggle",
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const updated = await toggleExternalIntegration(
          req.workspaceUserId,
          Number(req.params.id),
          req.activeCompanyId
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mengubah status API.";
        res.status(400).json({ error: msg });
      }
    }
  );
  app.post(
    "/api/settings/integrations/:id/test",
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const result = await testExternalIntegration(
          req.workspaceUserId,
          Number(req.params.id),
          req.activeCompanyId
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menguji koneksi API.";
        res.status(400).json({ error: msg });
      }
    }
  );
  app.delete(
    "/api/settings/integrations/:id",
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const deleted = await deleteExternalIntegration(
          req.workspaceUserId,
          Number(req.params.id),
          req.activeCompanyId
        );
        res.json(deleted);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menghapus API eksternal.";
        res.status(400).json({ error: msg });
      }
    }
  );
  app.post(
    "/api/quality/control-points",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "quality", action: "manage_config" },
      { module: "quality", action: "decide" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        if (!req.body?.title || !String(req.body.title).trim()) {
          return res.status(400).json({ error: "Judul Titik Kontrol Kualitas wajib diisi." });
        }
        const created = await createQualityControlPoint(
          req.workspaceUserId,
          req.body,
          req.activeCompanyId
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menyimpan Titik Kontrol Kualitas.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.patch(
    "/api/quality/control-points/:id",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "quality", action: "manage_config" },
      { module: "quality", action: "decide" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const qcpId = Number(req.params.id);
        if (!Number.isInteger(qcpId) || qcpId <= 0) {
          return res.status(400).json({ error: "ID Titik Kontrol tidak valid." });
        }
        const updated = await updateQualityControlPoint(
          req.workspaceUserId,
          qcpId,
          req.body || {},
          req.activeCompanyId
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memperbarui Titik Kontrol Kualitas.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.delete(
    "/api/quality/control-points/:id",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "quality", action: "manage_config" },
      { module: "quality", action: "decide" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const qcpId = Number(req.params.id);
        if (!Number.isInteger(qcpId) || qcpId <= 0) {
          return res.status(400).json({ error: "ID Titik Kontrol tidak valid." });
        }
        const result = await deleteQualityControlPoint(
          req.workspaceUserId,
          qcpId,
          req.activeCompanyId
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menghapus Titik Kontrol Kualitas.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/quality/checks",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "quality", action: "inspect_incoming" },
      { module: "quality", action: "inspect_ipc" },
      { module: "quality", action: "decide" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        if (!req.body?.title || !req.body?.productId) {
          return res.status(400).json({ error: "Judul pemeriksaan dan produk wajib diisi." });
        }
        const created = await createQualityCheck(
          req.workspaceUserId,
          {
            ...req.body,
            responsible: req.body.responsible || req.dbUser?.displayName || req.dbUser?.email
          },
          req.activeCompanyId
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat Pemeriksaan Kualitas.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/quality/checks/sync",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requireAnyPermission([
      { module: "quality", action: "inspect_incoming" },
      { module: "quality", action: "inspect_ipc" },
      { module: "quality", action: "decide" }
    ]),
    withCompanyContext(async (req, res) => {
      try {
        const ws = await getErpWorkspace(req.workspaceUserId, false, req.activeCompany);
        const result = await syncQualityChecksFromOperations(
          req.workspaceUserId,
          {
            products: ws.products,
            stockLots: ws.stockLots,
            manufacturingOrders: ws.manufacturingOrders,
            purchaseOrders: ws.purchaseOrders,
            salesOrders: ws.salesOrders,
            clientMaterialReceipts: ws.clientMaterialReceipts
          },
          req.dbUser?.displayName || req.dbUser?.email,
          req.activeCompanyId
        );
        res.json(result);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menyinkronkan Pemeriksaan Kualitas.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/quality/checks/:id/evaluate",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("quality", "decide"),
    withCompanyContext(async (req, res) => {
      try {
        const checkId = Number(req.params.id);
        const { outcome, measureValue, notes } = req.body || {};
        if (!["passed", "failed", "todo"].includes(outcome)) {
          return res.status(400).json({ error: "Hasil evaluasi QC tidak valid." });
        }
        const updated = await evaluateQualityCheck(
          req.workspaceUserId,
          checkId,
          {
            outcome,
            measureValue: measureValue !== void 0 && measureValue !== null && measureValue !== "" ? Number(measureValue) : void 0,
            notes,
            actorName: req.dbUser?.displayName || req.dbUser?.email,
            actorUserId: req.dbUser?.id ?? null
          },
          req.activeCompanyId
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal mengevaluasi Pemeriksaan Kualitas.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.post(
    "/api/quality/alerts",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("quality", "manage_alerts"),
    withCompanyContext(async (req, res) => {
      try {
        if (!req.body?.title || !req.body?.productId) {
          return res.status(400).json({ error: "Judul peringatan dan produk wajib diisi." });
        }
        const created = await createQualityAlert(
          req.workspaceUserId,
          {
            ...req.body,
            responsible: req.body.responsible || req.dbUser?.displayName || req.dbUser?.email
          },
          req.activeCompanyId
        );
        res.status(201).json(created);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal membuat Peringatan Kualitas.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.patch(
    "/api/quality/alerts/:id",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("quality", "manage_alerts"),
    withCompanyContext(async (req, res) => {
      try {
        const alertId = Number(req.params.id);
        if (!Number.isInteger(alertId) || alertId <= 0) {
          return res.status(400).json({ error: "ID Peringatan Kualitas tidak valid." });
        }
        const updated = await updateQualityAlert(
          req.workspaceUserId,
          alertId,
          req.body || {},
          req.activeCompanyId
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal memperbarui Peringatan Kualitas.";
        res.status(400).json({ error: msg });
      }
    })
  );
  app.put(
    "/api/quality/config",
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ["manufacturer_maklon"] }),
    requirePermission("quality", "manage_config"),
    withCompanyContext(async (req, res) => {
      try {
        const updated = await updateQualityConfig(
          req.workspaceUserId,
          req.body || {},
          req.activeCompanyId
        );
        res.json(updated);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menyimpan konfigurasi Kualitas.";
        res.status(400).json({ error: msg });
      }
    })
  );
  return app;
}

// src/vercel-entry.ts
var cachedApp = null;
function getApp() {
  if (!cachedApp) {
    cachedApp = createApiApp();
  }
  return cachedApp;
}
function handler(req, res) {
  try {
    const rawUrl = req.url || "/";
    if (rawUrl.startsWith("/api/index")) {
      const parsed = new URL(rawUrl, "http://localhost");
      const pathParam = parsed.searchParams.get("__path");
      if (pathParam !== null) {
        parsed.searchParams.delete("__path");
        const cleanPath = pathParam.replace(/^\/+/, "");
        const qs = parsed.searchParams.toString();
        req.url = `/api${cleanPath ? `/${cleanPath}` : ""}${qs ? `?${qs}` : ""}`;
      } else if (req.originalUrl && !req.originalUrl.startsWith("/api/index")) {
        req.url = req.originalUrl;
      }
    }
    const app = getApp();
    return app(req, res);
  } catch (error) {
    console.error("Unhandled error in Vercel serverless handler:", error);
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        ok: false,
        stage: "express_handler",
        error: error instanceof Error ? error.message : "Internal server error"
      })
    );
  }
}
