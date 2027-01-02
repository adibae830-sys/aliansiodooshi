import { relations } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ============================================================================
// CORE AUTH & MULTI-COMPANY ARCHITECTURE
// ============================================================================

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  passwordHash: text('password_hash'),
  companyName: text('company_name').notNull().default('PT. Sentra Herbal Internasional'),
  role: text('role').notNull().default('staff'),
  department: text('department').notNull().default('Menunggu Penempatan'),
  approvalStatus: text('approval_status').notNull().default('pending'),
  allowedModulesJson: text('allowed_modules_json').notNull().default('[]'),
  workspaceOwnerId: integer('workspace_owner_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const companies = pgTable('companies', {
  id: serial('id').primaryKey(),
  workspaceOwnerId: integer('workspace_owner_id'),
  code: text('code').notNull(), // 'SHI' | 'TRD'
  legalName: text('legal_name').notNull(),
  shortName: text('short_name').notNull(),
  companyRole: text('company_role').notNull().default('manufacturer_maklon'), // 'manufacturer_maklon' | 'trading'
  npwp: text('npwp'),
  phone: text('phone'),
  email: text('email'),
  address: text('address'),
  bpomFacilityCode: text('bpom_facility_code'),
  logoUrl: text('logo_url'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const userSessions = pgTable('user_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  activeCompanyId: integer('active_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  rememberDevice: boolean('remember_device').notNull().default(true),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const userPreferences = pgTable('user_preferences', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  theme: text('theme').notNull().default('light'),
  fontFamily: text('font_family').notNull().default('Inter'),
  fontSize: text('font_size').notNull().default('normal'),
  defaultLandingPage: text('default_landing_page').notNull().default('home'),
  tableDensity: text('table_density').notNull().default('compact'),
  language: text('language').notNull().default('id'),
  numberFormat: text('number_format').notNull().default('id-ID'),
  dateFormat: text('date_format').notNull().default('DD/MM/YYYY'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const userCompanies = pgTable('user_companies', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull().default('staff'),
  department: text('department').notNull().default('Operasional'),
  approvalLevel: integer('approval_level').notNull().default(0), // 0=Staff, 1=Lead, 2=Manager, 3=Finance/Director, 9=Admin
  allowedModulesJson: text('allowed_modules_json').notNull().default('[]'),
  allowedActionsJson: text('allowed_actions_json').notNull().default('{}'),
  canCrossCompanyFinance: boolean('can_cross_company_finance').notNull().default(false),
  expenseApproverUserId: integer('expense_approver_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  externalSource: text('external_source'),
  externalId: text('external_id'),
  isDefault: boolean('is_default').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

export const companySettings = pgTable('company_settings', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  accentColor: text('accent_color').notNull().default('#2E7D32'),
  uiDensity: text('ui_density').notNull().default('compact'),
  showSalesSummary: boolean('show_sales_summary').notNull().default(true),
  visibleAppsJson: text('visible_apps_json')
    .notNull()
    .default(
      '["sales","invoicing","purchase","inventory","manufacturing","quality","shopfloor","contacts","settings"]'
    ),
  appLabelsJson: text('app_labels_json').notNull().default('{}'),
  defaultTaxRate: integer('default_tax_rate').notNull().default(11),
  defaultDpPercent: integer('default_dp_percent').notNull().default(50),
  defaultLeadDays: integer('default_lead_days').notNull().default(14),
  autoTriggerMto: boolean('auto_trigger_mto').notNull().default(true),
  invoiceFooterNote: text('invoice_footer_note'),
  repairRequireQc: boolean('repair_require_qc').notNull().default(false),
  repairDefaultSrcLocation: text('repair_default_src_location'),
  repairDefaultDestLocation: text('repair_default_dest_location'),
  repairDefaultPartsLocation: text('repair_default_parts_location'),
  repairDefaultRemovedLocation: text('repair_default_removed_location'),
  repairDefaultRecycleLocation: text('repair_default_recycle_location'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const companySequences = pgTable('company_sequences', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  docType: text('doc_type').notNull(), // 'SO' | 'PR' | 'PO' | 'MO' | 'PICK' | 'DI' | 'DO_INT' | 'DO_CUST' | 'INV' | 'BILL' | 'PAY' | 'JRN'
  prefix: text('prefix').notNull(), // e.g. 'SHI/SO' | 'TRD/SO'
  fiscalYear: integer('fiscal_year').notNull().default(2026),
  nextNumber: integer('next_number').notNull().default(1),
  padding: integer('padding').notNull().default(4),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const intercompanyTransactions = pgTable('intercompany_transactions', {
  id: serial('id').primaryKey(),
  icNumber: text('ic_number').notNull(),
  sourceCompanyId: integer('source_company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  sourceDocType: text('source_doc_type').notNull(), // 'po_maklon' | 'service_invoice' | 'internal_do'
  sourceDocId: integer('source_doc_id').notNull(),
  sourceDocNumber: text('source_doc_number').notNull(),
  targetCompanyId: integer('target_company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  targetDocType: text('target_doc_type').notNull(), // 'sales_order' | 'intercompany_bill' | 'customer_do'
  targetDocId: integer('target_doc_id'),
  targetDocNumber: text('target_doc_number'),
  amount: integer('amount').notNull().default(0),
  taxAmount: integer('tax_amount').notNull().default(0),
  currency: text('currency').notNull().default('IDR'),
  status: text('status').notNull().default('pending'), // 'pending' | 'synced' | 'posted' | 'paid' | 'cancelled'
  createdAt: timestamp('created_at').defaultNow(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'set null' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: integer('entity_id'),
  summary: text('summary').notNull(),
  beforeJson: text('before_json'),
  afterJson: text('after_json'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ============================================================================
// MASTER DATA (SUPPORTS COMPANY-SPECIFIC OR SHARED VISIBILITY)
// ============================================================================

export const partners = pgTable('partners', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'set null' }),
  isShared: boolean('is_shared').notNull().default(true),
  isTradingEntity: boolean('is_trading_entity').notNull().default(false),
  linkedCompanyId: integer('linked_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  name: text('name').notNull(),
  partnerType: text('partner_type').notNull(), // 'client' | 'supplier' | 'both' | 'trading_company' | 'customer'
  phone: text('phone'),
  email: text('email'),
  city: text('city'),
  address: text('address'),
  npwp: text('npwp'),
  bpomRegPrefix: text('bpom_reg_prefix'),
  notes: text('notes'),
  externalSource: text('external_source'),
  externalId: text('external_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'set null' }),
  isShared: boolean('is_shared').notNull().default(true),
  ownerCompanyId: integer('owner_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  sku: text('sku').notNull(),
  name: text('name').notNull(),
  category: text('category').notNull(), // 'finished_good' | 'raw_material' | 'packaging'
  ownership: text('ownership').notNull(), // 'factory' | 'client_consigned' | 'trading_owned'
  ownerPartnerId: integer('owner_partner_id').references(() => partners.id, {
    onDelete: 'set null',
  }),
  uom: text('uom').notNull(),
  unitCost: integer('unit_cost').notNull().default(0),
  salePrice: integer('sale_price').notNull().default(0),
  minStock: numeric('min_stock', { precision: 12, scale: 2 }).notNull().default('0'),
  requiresLot: boolean('requires_lot').notNull().default(true),
  productType: text('product_type').notNull().default('goods'),
  createsRepairOrder: boolean('creates_repair_order').notNull().default(false),
  canSell: boolean('can_sell').notNull().default(true),
  canPurchase: boolean('can_purchase').notNull().default(true),
  invoicePolicy: text('invoice_policy').notNull().default('ordered'),
  trackInventory: boolean('track_inventory').notNull().default(true),
  salesTaxRate: numeric('sales_tax_rate', { precision: 5, scale: 2 }).notNull().default('12'),
  purchaseTaxRate: numeric('purchase_tax_rate', { precision: 5, scale: 2 }).notNull().default('12'),
  defaultSalesTaxId: integer('default_sales_tax_id'),
  barcode: text('barcode'),
  tags: text('tags'),
  internalNotes: text('internal_notes'),
  salesNotes: text('sales_notes'),
  purchaseNotes: text('purchase_notes'),
  purchaseControlPolicy: text('purchase_control_policy').notNull().default('received'),
  weight: numeric('weight', { precision: 10, scale: 2 }).notNull().default('0'),
  volume: numeric('volume', { precision: 10, scale: 2 }).notNull().default('0'),
  deliveryLeadDays: integer('delivery_lead_days').notNull().default(0),
  receiptDescription: text('receipt_description'),
  deliveryDescription: text('delivery_description'),
  incomeAccount: text('income_account'),
  expenseAccount: text('expense_account'),
  efakturCode: text('efaktur_code').notNull().default('000000 - Barang'),
  isFavorite: boolean('is_favorite').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  externalSource: text('external_source'),
  externalId: text('external_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ============================================================================
// INVENTORY WAREHOUSE, OWNERSHIP & LOT TRACEABILITY
// ============================================================================

export const warehouses = pgTable('warehouses', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull(), // 'WH-SHI'
  name: text('name').notNull(),
  address: text('address'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

export const warehouseLocations = pgTable('warehouse_locations', {
  id: serial('id').primaryKey(),
  warehouseId: integer('warehouse_id')
    .references(() => warehouses.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull(), // 'WH-SHI/Quarantine', 'WH-SHI/RM', 'WH-SHI/Production', 'WH-SHI/FG'
  name: text('name').notNull(),
  locationType: text('location_type').notNull(), // 'quarantine' | 'raw_material' | 'production' | 'finished_goods' | 'scrap'
  isActive: boolean('is_active').notNull().default(true),
});

export const stockLots = pgTable('stock_lots', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'cascade' }), // Physical manager company (SHI)
  physicalCompanyId: integer('physical_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  ownerCompanyId: integer('owner_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  ownershipType: text('ownership_type').notNull().default('shi_owned'), // 'shi_owned' | 'trading_owned' | 'customer_owned'
  warehouseId: integer('warehouse_id').references(() => warehouses.id, { onDelete: 'set null' }),
  locationId: integer('location_id').references(() => warehouseLocations.id, {
    onDelete: 'set null',
  }),
  stockStatus: text('stock_status').notNull().default('available'), // 'quarantine' | 'available' | 'reserved' | 'conditional_sort' | 'rejected'
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  lotNumber: text('lot_number').notNull(),
  warehouseLocation: text('warehouse_location').notNull(),
  ownerPartnerId: integer('owner_partner_id').references(() => partners.id, {
    onDelete: 'set null',
  }),
  qtyOnHand: numeric('qty_on_hand', { precision: 12, scale: 2 }).notNull().default('0'),
  qtyReserved: numeric('qty_reserved', { precision: 12, scale: 2 }).notNull().default('0'),
  expiryDate: text('expiry_date'),
  qcStatus: text('qc_status').notNull().default('passed'),
  sourceGrId: integer('source_gr_id'),
  rejectSource: text('reject_source'), // 'incoming' | 'production' | 'internal'
  createdAt: timestamp('created_at').defaultNow(),
});

export const stockMoves = pgTable('stock_moves', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  physicalCompanyId: integer('physical_company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  ownerCompanyId: integer('owner_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  lotId: integer('lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
  fromLocation: text('from_location').notNull(),
  toLocation: text('to_location').notNull(),
  qty: numeric('qty', { precision: 12, scale: 3 }).notNull(),
  stockStatus: text('stock_status').notNull().default('available'),
  sourceDocType: text('source_doc_type').notNull(), // 'po_receipt' | 'qc_decision' | 'component_picking' | 'fg_receipt_transfer' | 'internal_warehouse_do' | 'adjustment'
  sourceDocId: integer('source_doc_id'),
  sourceDocNumber: text('source_doc_number'),
  actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ============================================================================
// FORMULATION (BOM)
// ============================================================================

export const boms = pgTable('boms', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  isShared: boolean('is_shared').notNull().default(true),
  code: text('code').notNull(),
  version: text('version').notNull().default('v1.0'),
  versionStatus: text('version_status').notNull().default('active'), // 'draft' | 'active' | 'archived'
  isActive: boolean('is_active').notNull().default(true),
  parentBomId: integer('parent_bom_id'),
  activatedAt: timestamp('activated_at'),
  activatedByUserId: integer('activated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  clientId: integer('client_id').references(() => partners.id, {
    onDelete: 'set null',
  }),
  batchSize: numeric('batch_size', { precision: 12, scale: 2 }).notNull().default('100'),
  dosageForm: text('dosage_form').notNull(),
  bpomStatus: text('bpom_status').notNull().default('Terdaftar'),
  bomType: text('bom_type').notNull().default('manufacture'), // 'manufacture' | 'kit' | 'subcontract'
  subcontractVendorId: integer('subcontract_vendor_id').references(() => partners.id, {
    onDelete: 'set null',
  }),
  consumption: text('consumption').notNull().default('flexible'), // 'flexible' | 'warning' | 'strict'
  maklonFeePerUnit: integer('maklon_fee_per_unit').notNull().default(0),
  notes: text('notes'),
  externalSource: text('external_source'),
  externalId: text('external_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const bomLines = pgTable('bom_lines', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  bomId: integer('bom_id')
    .references(() => boms.id, { onDelete: 'cascade' })
    .notNull(),
  componentId: integer('component_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  qtyPerBatch: numeric('qty_per_batch', { precision: 12, scale: 3 }).notNull(),
  allowancePct: numeric('allowance_pct', { precision: 5, scale: 2 }).notNull().default('0'),
  supplySource: text('supply_source').notNull(), // 'factory_stock' | 'client_provided' | 'trading_owned'
  alternativeGroup: text('alternative_group'),
  notes: text('notes'),
});

export const bomByproducts = pgTable('bom_byproducts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  bomId: integer('bom_id')
    .references(() => boms.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  qtyPerBatch: numeric('qty_per_batch', { precision: 12, scale: 3 }).notNull().default('1.000'),
  costSharePct: numeric('cost_share_pct', { precision: 5, scale: 2 }).notNull().default('0.00'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const bomChangeLog = pgTable('bom_change_log', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  bomId: integer('bom_id')
    .references(() => boms.id, { onDelete: 'cascade' })
    .notNull(),
  changedByUserId: integer('changed_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  changedByName: text('changed_by_name'),
  changedAt: timestamp('changed_at').defaultNow().notNull(),
  fieldName: text('field_name').notNull(),
  oldValue: text('old_value'),
  newValue: text('new_value'),
  summary: text('summary'),
});

export const bomChatterItems = pgTable('bom_chatter_items', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  bomId: integer('bom_id')
    .references(() => boms.id, { onDelete: 'cascade' })
    .notNull(),
  kind: text('kind').notNull().default('note'), // 'note' | 'attachment'
  body: text('body').notNull().default(''),
  fileName: text('file_name'),
  storageBucket: text('storage_bucket').default('bom-attachments'),
  filePath: text('file_path'),
  mimeType: text('mime_type'),
  sizeBytes: integer('size_bytes'),
  createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const stockScraps = pgTable('stock_scraps', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  scrapNumber: text('scrap_number').notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'restrict' })
    .notNull(),
  lotId: integer('lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
  lotNumber: text('lot_number'),
  moId: integer('mo_id').references(() => manufacturingOrders.id, { onDelete: 'set null' }),
  qty: numeric('qty', { precision: 12, scale: 3 }).notNull(),
  sourceLocation: text('source_location').notNull().default('WH-SHI/RM'),
  scrapLocation: text('scrap_location').notNull().default('WH-SHI/Scrap'),
  reason: text('reason'),
  status: text('status').notNull().default('done'), // 'draft' | 'done' | 'cancel'
  stockMoveId: integer('stock_move_id').references(() => stockMoves.id, { onDelete: 'set null' }),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdByName: text('created_by_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  doneAt: timestamp('done_at'),
});

export const moUnbuilds = pgTable('mo_unbuilds', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  unbuildNumber: text('unbuild_number').notNull(),
  moId: integer('mo_id').references(() => manufacturingOrders.id, { onDelete: 'set null' }),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'restrict' })
    .notNull(),
  bomId: integer('bom_id').references(() => boms.id, { onDelete: 'set null' }),
  lotId: integer('lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
  lotNumber: text('lot_number'),
  qty: numeric('qty', { precision: 12, scale: 3 }).notNull(),
  reason: text('reason'),
  status: text('status').notNull().default('done'), // 'draft' | 'done' | 'cancel'
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdByName: text('created_by_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  doneAt: timestamp('done_at'),
});

export const reorderRules = pgTable('reorder_rules', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  minQty: numeric('min_qty', { precision: 12, scale: 3 }).notNull().default('0.000'),
  maxQty: numeric('max_qty', { precision: 12, scale: 3 }).notNull().default('0.000'),
  leadTimeDays: integer('lead_time_days').notNull().default(7),
  actionType: text('action_type').notNull().default('auto'), // 'auto' | 'buy' | 'manufacture'
  isActive: boolean('is_active').notNull().default(true),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const workcenters = pgTable(
  'workcenters',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    companyId: integer('company_id')
      .references(() => companies.id, { onDelete: 'cascade' })
      .notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    capacityPerHour: numeric('capacity_per_hour', { precision: 12, scale: 2 })
      .notNull()
      .default('100.00'),
    costPerHour: numeric('cost_per_hour', { precision: 14, scale: 2 })
      .notNull()
      .default('0.00'),
    workingState: text('working_state').notNull().default('normal'), // 'normal' | 'blocked' | 'done'
    standard: text('standard'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [uniqueIndex('idx_workcenters_company_code_uq').on(table.companyId, table.code)]
);

export const bomOperations = pgTable('bom_operations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  bomId: integer('bom_id')
    .references(() => boms.id, { onDelete: 'cascade' })
    .notNull(),
  sequence: integer('sequence').notNull().default(10),
  name: text('name').notNull(),
  workcenterId: integer('workcenter_id')
    .references(() => workcenters.id, { onDelete: 'restrict' })
    .notNull(),
  durationExpectedMin: numeric('duration_expected_min', { precision: 12, scale: 2 })
    .notNull()
    .default('30.00'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ============================================================================
// SALES ORDERS, LINES, DELIVERY INSTRUCTIONS & 2-LAYER DELIVERY ORDERS
// ============================================================================

export const salesOrders = pgTable('sales_orders', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  orderNumber: text('order_number').notNull(),
  clientId: integer('client_id')
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  tradingCompanyId: integer('trading_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  finalCustomerId: integer('final_customer_id').references(() => partners.id, {
    onDelete: 'set null',
  }),
  tradingPoRef: text('trading_po_ref'),
  customerOrderRef: text('customer_order_ref'),
  sourceIntercompanyPoId: integer('source_intercompany_po_id'),
  sourceRepairOrderId: integer('source_repair_order_id'),
  soScope: text('so_scope').notNull().default('shi_maklon_service'), // 'trading_customer_so' | 'shi_maklon_service'
  planningStatus: text('planning_status').notNull().default('not_started'), // 'not_started' | 'ready_for_mo' | 'mo_created' | 'not_applicable'
  productId: integer('product_id').references(() => products.id, { onDelete: 'cascade' }),
  bomId: integer('bom_id').references(() => boms.id, { onDelete: 'cascade' }),
  qtyOrdered: numeric('qty_ordered', { precision: 12, scale: 2 }).notNull(),
  unitPrice: integer('unit_price').notNull(),
  dpPercent: integer('dp_percent').notNull().default(50),
  dpPaid: boolean('dp_paid').notNull().default(false),
  totalAmount: integer('total_amount').notNull(),
  state: text('state').notNull().default('draft'),
  deliveryStatus: text('delivery_status').notNull().default('nothing'), // 'nothing' | 'partial' | 'full'
  invoiceStatus: text('invoice_status').notNull().default('no'), // 'no' | 'to_invoice' | 'partial' | 'invoiced'
  orderDate: text('order_date').notNull(),
  commitmentDate: text('commitment_date').notNull(),
  expiryDate: text('expiry_date'),
  quotationSentAt: timestamp('quotation_sent_at'),
  paymentTerm: text('payment_term'),
  shippingPolicy: text('shipping_policy').default('asap'),
  salespersonUserId: integer('salesperson_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const salesOrderLines = pgTable('sales_order_lines', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  salesOrderId: integer('sales_order_id')
    .references(() => salesOrders.id, { onDelete: 'cascade' })
    .notNull(),
  lineOrder: integer('line_order').notNull().default(1),
  lineType: text('line_type').notNull().default('product'), // 'product' | 'section' | 'note'
  productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
  bomId: integer('bom_id').references(() => boms.id, { onDelete: 'set null' }),
  sourcePoLineId: integer('source_po_line_id'),
  sourceRepairOrderId: integer('source_repair_order_id'),
  sourceRepairLineId: integer('source_repair_line_id'),
  sourceRepairOperationId: integer('source_repair_operation_id'),
  requiresManufacturing: boolean('requires_manufacturing').notNull().default(true),
  description: text('description').notNull(),
  uom: text('uom').notNull().default('Unit'),
  qtyOrdered: numeric('qty_ordered', { precision: 12, scale: 2 }).notNull().default('0'),
  qtyInstructed: numeric('qty_instructed', { precision: 12, scale: 2 }).notNull().default('0'),
  qtyDelivered: numeric('qty_delivered', { precision: 12, scale: 2 }).notNull().default('0'),
  qtyInvoiced: numeric('qty_invoiced', { precision: 12, scale: 2 }).notNull().default('0'),
  maklonFeePerUnit: integer('maklon_fee_per_unit').notNull().default(0),
  unitPrice: integer('unit_price').notNull().default(0),
  taxRate: numeric('tax_rate', { precision: 5, scale: 2 }).notNull().default('0'),
  subtotal: integer('subtotal').notNull().default(0),
  scheduleTargetDate: text('schedule_target_date'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const salesOrderLogs = pgTable('sales_order_logs', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  salesOrderId: integer('sales_order_id')
    .references(() => salesOrders.id, { onDelete: 'cascade' })
    .notNull(),
  authorUserId: integer('author_user_id').references(() => users.id, { onDelete: 'set null' }),
  authorName: text('author_name').notNull(),
  kind: text('kind').notNull().default('note'), // 'note' | 'message' | 'system'
  body: text('body').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const deliveryInstructions = pgTable('delivery_instructions', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(), // SHI
  diNumber: text('di_number').notNull(),
  salesOrderId: integer('sales_order_id')
    .references(() => salesOrders.id, { onDelete: 'cascade' })
    .notNull(),
  tradingSalesOrderId: integer('trading_sales_order_id').references(() => salesOrders.id, {
    onDelete: 'set null',
  }),
  tradingCompanyId: integer('trading_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  customerId: integer('customer_id').references(() => partners.id, { onDelete: 'set null' }),
  shippingAddress: text('shipping_address').notNull(),
  recipientName: text('recipient_name'),
  recipientPhone: text('recipient_phone'),
  requestedShipDate: text('requested_ship_date').notNull(),
  status: text('status').notNull().default('draft'), // 'draft' | 'sent_to_warehouse' | 'in_progress' | 'completed' | 'cancelled'
  instructionNotes: text('instruction_notes'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  sentAt: timestamp('sent_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const deliveryInstructionLines = pgTable('delivery_instruction_lines', {
  id: serial('id').primaryKey(),
  deliveryInstructionId: integer('delivery_instruction_id')
    .references(() => deliveryInstructions.id, { onDelete: 'cascade' })
    .notNull(),
  soLineId: integer('so_line_id')
    .references(() => salesOrderLines.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  preferredLotId: integer('preferred_lot_id').references(() => stockLots.id, {
    onDelete: 'set null',
  }),
  preferredBatchNumber: text('preferred_batch_number'),
  qtyInstructed: numeric('qty_instructed', { precision: 12, scale: 2 }).notNull(),
  qtyFulfilled: numeric('qty_fulfilled', { precision: 12, scale: 2 }).notNull().default('0'),
});

// Decision 3A Layer 1: Internal Warehouse DO (SHI) — ONLY point that deducts physical stock
export const internalWarehouseDos = pgTable('internal_warehouse_dos', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(), // SHI
  ownerCompanyId: integer('owner_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }), // TRD
  doNumber: text('do_number').notNull(),
  salesOrderId: integer('sales_order_id')
    .references(() => salesOrders.id, { onDelete: 'cascade' })
    .notNull(),
  tradingSalesOrderId: integer('trading_sales_order_id').references(() => salesOrders.id, {
    onDelete: 'set null',
  }),
  deliveryInstructionId: integer('delivery_instruction_id').references(
    () => deliveryInstructions.id,
    { onDelete: 'set null' }
  ),
  intercompanyTxId: integer('intercompany_tx_id').references(
    () => intercompanyTransactions.id,
    { onDelete: 'set null' }
  ),
  customerId: integer('customer_id').references(() => partners.id, { onDelete: 'set null' }),
  shippingAddress: text('shipping_address'),
  status: text('status').notNull().default('draft'), // 'draft' | 'picking' | 'ready' | 'done' | 'cancelled'
  stockDeducted: boolean('stock_deducted').notNull().default(false),
  scheduledDate: text('scheduled_date').notNull(),
  validatedByUserId: integer('validated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  validatedAt: timestamp('validated_at'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const internalWarehouseDoLines = pgTable('internal_warehouse_do_lines', {
  id: serial('id').primaryKey(),
  internalDoId: integer('internal_do_id')
    .references(() => internalWarehouseDos.id, { onDelete: 'cascade' })
    .notNull(),
  soLineId: integer('so_line_id').references(() => salesOrderLines.id, {
    onDelete: 'set null',
  }),
  diLineId: integer('di_line_id').references(() => deliveryInstructionLines.id, {
    onDelete: 'set null',
  }),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  lotId: integer('lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
  batchNumber: text('batch_number'),
  expiryDate: text('expiry_date'),
  warehouseLocation: text('warehouse_location'),
  qtyPlanned: numeric('qty_planned', { precision: 12, scale: 2 }).notNull().default('0'),
  qtyIssuedActual: numeric('qty_issued_actual', { precision: 12, scale: 2 })
    .notNull()
    .default('0'),
});

// Decision 3A Layer 2: Official Customer Delivery Order / Surat Jalan (Trading -> Customer, NEVER deducts stock)
export const customerDeliveryOrders = pgTable('customer_delivery_orders', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(), // TRD
  suratJalanNumber: text('surat_jalan_number').notNull(),
  tradingSalesOrderId: integer('trading_sales_order_id').references(() => salesOrders.id, {
    onDelete: 'set null',
  }),
  internalWarehouseDoId: integer('internal_warehouse_do_id')
    .references(() => internalWarehouseDos.id, { onDelete: 'restrict' })
    .notNull(),
  customerId: integer('customer_id').references(() => partners.id, { onDelete: 'set null' }),
  shippingAddress: text('shipping_address').notNull(),
  carrierName: text('carrier_name'),
  driverName: text('driver_name'),
  vehiclePlate: text('vehicle_plate'),
  trackingNumber: text('tracking_number'),
  trackingStatus: text('tracking_status').notNull().default('preparing'), // 'preparing' | 'dispatched' | 'in_transit' | 'delivered_to_customer'
  stockImpact: text('stock_impact').notNull().default('none'), // ALWAYS 'none'
  issuedByUserId: integer('issued_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  issuedAt: timestamp('issued_at').defaultNow(),
  deliveredToCustomerAt: timestamp('delivered_to_customer_at'),
  notes: text('notes'),
});

export const customerDeliveryOrderLines = pgTable('customer_delivery_order_lines', {
  id: serial('id').primaryKey(),
  customerDoId: integer('customer_do_id')
    .references(() => customerDeliveryOrders.id, { onDelete: 'cascade' })
    .notNull(),
  internalDoLineId: integer('internal_do_line_id').references(() => internalWarehouseDoLines.id, {
    onDelete: 'set null',
  }),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  batchNumber: text('batch_number'),
  qtyDelivered: numeric('qty_delivered', { precision: 12, scale: 2 }).notNull(),
});

// ============================================================================
// MANUFACTURING, COMPONENT PICKING & PRODUCTION OUTPUT (DECISION 1A)
// ============================================================================

export const manufacturingOrders = pgTable('manufacturing_orders', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'cascade' }), // SHI
  ownerCompanyId: integer('owner_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }), // TRD
  moNumber: text('mo_number').notNull(),
  salesOrderId: integer('sales_order_id').references(() => salesOrders.id, {
    onDelete: 'set null',
  }),
  salesOrderLineId: integer('sales_order_line_id').references(() => salesOrderLines.id, {
    onDelete: 'set null',
  }),
  splitSequence: integer('split_sequence').notNull().default(1),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  bomId: integer('bom_id')
    .references(() => boms.id, { onDelete: 'cascade' })
    .notNull(),
  bomVersionSnapshot: text('bom_version_snapshot'),
  bomBatchSizeSnapshot: numeric('bom_batch_size_snapshot', { precision: 12, scale: 2 }),
  clientId: integer('client_id')
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  qtyToProduce: numeric('qty_to_produce', { precision: 12, scale: 2 }).notNull(),
  qtyProduced: numeric('qty_produced', { precision: 12, scale: 2 }).notNull().default('0'),
  rejectQty: numeric('reject_qty', { precision: 12, scale: 2 }).notNull().default('0'),
  wasteQty: numeric('waste_qty', { precision: 12, scale: 2 }).notNull().default('0'),
  yieldPercent: numeric('yield_percent', { precision: 6, scale: 2 }),
  batchLotNumber: text('batch_lot_number').notNull(),
  expiryDate: text('expiry_date'),
  stage: text('stage').notNull().default('material_check'),
  state: text('state').notNull().default('confirmed'), // 'draft' | 'confirmed' | 'progress' | 'to_close' | 'done' | 'cancel' (computed from stage + mo_workorders)
  materialStatus: text('material_status').notNull().default('checking'),
  qcNotes: text('qc_notes'),
  planningNotes: text('planning_notes'),
  responsibleName: text('responsible_name'),
  scheduledDate: text('scheduled_date').notNull(),
  validatedByUserId: integer('validated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  validatedAt: timestamp('validated_at'),
  completedAt: timestamp('completed_at'),
  autoCreatedFromSo: boolean('auto_created_from_so').notNull().default(false),
  parentMoId: integer('parent_mo_id'),
  backorderSequence: integer('backorder_sequence').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow(),
});

export const moMaterialMoves = pgTable('mo_material_moves', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  ownerCompanyId: integer('owner_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  moId: integer('mo_id')
    .references(() => manufacturingOrders.id, { onDelete: 'cascade' })
    .notNull(),
  componentId: integer('component_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  supplySource: text('supply_source').notNull(),
  qtyRequired: numeric('qty_required', { precision: 12, scale: 3 }).notNull(),
  qtyAvailable: numeric('qty_available', { precision: 12, scale: 3 }).notNull().default('0'),
  qtyReserved: numeric('qty_reserved', { precision: 12, scale: 3 }).notNull().default('0'),
  qtyPicked: numeric('qty_picked', { precision: 12, scale: 3 }).notNull().default('0'),
  qtyConsumed: numeric('qty_consumed', { precision: 12, scale: 3 }).notNull().default('0'),
  qtyReturned: numeric('qty_returned', { precision: 12, scale: 3 }).notNull().default('0'),
  lotId: integer('lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
  status: text('status').notNull().default('pending'),
});

export const moWorkorders = pgTable('mo_workorders', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  moId: integer('mo_id')
    .references(() => manufacturingOrders.id, { onDelete: 'cascade' })
    .notNull(),
  bomOperationId: integer('bom_operation_id').references(() => bomOperations.id, {
    onDelete: 'set null',
  }),
  sequence: integer('sequence').notNull().default(10),
  name: text('name').notNull(),
  workcenterId: integer('workcenter_id').references(() => workcenters.id, {
    onDelete: 'set null',
  }),
  state: text('state').notNull().default('pending'), // 'pending' | 'ready' | 'progress' | 'done' | 'cancel'
  durationExpectedMin: numeric('duration_expected_min', { precision: 12, scale: 2 })
    .notNull()
    .default('30.00'),
  durationRealMin: numeric('duration_real_min', { precision: 12, scale: 4 })
    .notNull()
    .default('0.0000'),
  scheduledStart: text('scheduled_start'),
  startedAt: timestamp('started_at'),
  finishedAt: timestamp('finished_at'),
  operatorUserId: integer('operator_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  blockedByWorkorderId: integer('blocked_by_workorder_id'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const componentPickingRequests = pgTable('component_picking_requests', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(), // SHI
  pickNumber: text('pick_number').notNull(),
  salesOrderId: integer('sales_order_id').references(() => salesOrders.id, {
    onDelete: 'set null',
  }),
  moId: integer('mo_id')
    .references(() => manufacturingOrders.id, { onDelete: 'cascade' })
    .notNull(),
  ownerCompanyId: integer('owner_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  status: text('status').notNull().default('waiting_warehouse'), // 'waiting_warehouse' | 'partially_picked' | 'picked_by_warehouse' | 'received_by_production' | 'done' | 'cancelled'
  pickedByUserId: integer('picked_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  pickedAt: timestamp('picked_at'),
  productionReceivedByUserId: integer('production_received_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  productionReceivedAt: timestamp('production_received_at'),
  validatedByUserId: integer('validated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  validatedAt: timestamp('validated_at'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const componentPickingLines = pgTable('component_picking_lines', {
  id: serial('id').primaryKey(),
  pickingRequestId: integer('picking_request_id')
    .references(() => componentPickingRequests.id, { onDelete: 'cascade' })
    .notNull(),
  componentId: integer('component_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  lotId: integer('lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
  lotNumber: text('lot_number'),
  expiryDate: text('expiry_date'),
  fromLocation: text('from_location').notNull().default('WH-SHI/RM'),
  toLocation: text('to_location').notNull().default('WH-SHI/Production'),
  qtyRequested: numeric('qty_requested', { precision: 12, scale: 3 }).notNull(),
  qtyPickedActual: numeric('qty_picked_actual', { precision: 12, scale: 3 })
    .notNull()
    .default('0'),
  qtyReceivedProduction: numeric('qty_received_production', { precision: 12, scale: 3 })
    .notNull()
    .default('0'),
});

export const productionOutputs = pgTable('production_outputs', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(), // SHI
  moId: integer('mo_id')
    .references(() => manufacturingOrders.id, { onDelete: 'cascade' })
    .notNull(),
  operatorUserId: integer('operator_user_id').references(() => users.id, { onDelete: 'set null' }),
  leaderUserId: integer('leader_user_id').references(() => users.id, { onDelete: 'set null' }),
  actualQtyProduced: numeric('actual_qty_produced', { precision: 12, scale: 2 }).notNull(),
  rejectQty: numeric('reject_qty', { precision: 12, scale: 2 }).notNull().default('0'),
  wasteQty: numeric('waste_qty', { precision: 12, scale: 2 }).notNull().default('0'),
  yieldPercent: numeric('yield_percent', { precision: 6, scale: 2 }),
  batchLotNumber: text('batch_lot_number').notNull(),
  expiryDate: text('expiry_date'),
  status: text('status').notNull().default('reported'), // 'reported' | 'validated'
  notes: text('notes'),
  reportedAt: timestamp('reported_at').defaultNow(),
  validatedAt: timestamp('validated_at'),
});

export const fgReceiptTransfers = pgTable('fg_receipt_transfers', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(), // SHI
  ownerCompanyId: integer('owner_company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(), // TRD (Decision 1A)
  transferNumber: text('transfer_number').notNull(),
  moId: integer('mo_id')
    .references(() => manufacturingOrders.id, { onDelete: 'cascade' })
    .notNull(),
  productionOutputId: integer('production_output_id').references(() => productionOutputs.id, {
    onDelete: 'set null',
  }),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  lotNumber: text('lot_number').notNull(),
  expiryDate: text('expiry_date'),
  fromLocation: text('from_location').notNull().default('WH-SHI/Production'),
  toLocation: text('to_location').notNull().default('WH-SHI/FG'),
  qtyExpected: numeric('qty_expected', { precision: 12, scale: 2 }).notNull(),
  actualQtyReceived: numeric('actual_qty_received', { precision: 12, scale: 2 })
    .notNull()
    .default('0'),
  rejectQty: numeric('reject_qty', { precision: 12, scale: 2 }).notNull().default('0'),
  status: text('status').notNull().default('pending_warehouse'), // 'pending_warehouse' | 'received'
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  receivedByUserId: integer('received_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  receivedAt: timestamp('received_at'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const materialReturns = pgTable('material_returns', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(), // SHI
  ownerCompanyId: integer('owner_company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(), // TRD
  returnNumber: text('return_number').notNull(),
  moId: integer('mo_id')
    .references(() => manufacturingOrders.id, { onDelete: 'cascade' })
    .notNull(),
  pickingRequestId: integer('picking_request_id').references(() => componentPickingRequests.id, {
    onDelete: 'set null',
  }),
  fromLocation: text('from_location').notNull().default('WH-SHI/Production'),
  toLocation: text('to_location').notNull().default('WH-SHI/RM'),
  status: text('status').notNull().default('requested'), // 'requested' | 'received_by_warehouse' | 'cancelled'
  requestedByUserId: integer('requested_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  receivedByUserId: integer('received_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  requestedAt: timestamp('requested_at').defaultNow(),
  receivedAt: timestamp('received_at'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const materialReturnLines = pgTable('material_return_lines', {
  id: serial('id').primaryKey(),
  materialReturnId: integer('material_return_id')
    .references(() => materialReturns.id, { onDelete: 'cascade' })
    .notNull(),
  componentId: integer('component_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  lotId: integer('lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
  lotNumber: text('lot_number'),
  qtyReturned: numeric('qty_returned', { precision: 12, scale: 3 }).notNull(),
  conditionStatus: text('condition_status').notNull().default('good'), // 'good' | 'damaged'
  notes: text('notes'),
});

// ============================================================================
// PROCUREMENT: PURCHASE REQUESTS & 5-ACTOR PURCHASE ORDERS (DECISION 2A)
// ============================================================================

export const purchaseRequests = pgTable('purchase_requests', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(), // SHI
  prNumber: text('pr_number').notNull(),
  componentId: integer('component_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  componentName: text('component_name').notNull(),
  uom: text('uom').notNull(),
  requiredQty: numeric('required_qty', { precision: 12, scale: 3 }).notNull(),
  availableQty: numeric('available_qty', { precision: 12, scale: 3 }).notNull().default('0'),
  reservedQty: numeric('reserved_qty', { precision: 12, scale: 3 }).notNull().default('0'),
  shortageQty: numeric('shortage_qty', { precision: 12, scale: 3 }).notNull(),
  tradingOwnerId: integer('trading_owner_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  buyerCompanyId: integer('buyer_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  physicalCompanyId: integer('physical_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  salesOrderId: integer('sales_order_id').references(() => salesOrders.id, {
    onDelete: 'set null',
  }),
  sourceMoId: integer('source_mo_id').references(() => manufacturingOrders.id, {
    onDelete: 'set null',
  }),
  requiredDate: text('required_date').notNull(),
  approvalStatus: text('approval_status').notNull().default('pending_approval'), // 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'consolidated' | 'converted_to_po' | 'cancelled'
  consolidatedBatchId: text('consolidated_batch_id'),
  convertedPoId: integer('converted_po_id'),
  approvedByUserId: integer('approved_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  approvedAt: timestamp('approved_at'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const purchaseOrders = pgTable('purchase_orders', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'cascade' }), // Legal buyer company (TRD for vendor procurement)
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdByCompanyId: integer('created_by_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }), // SHI Purchasing
  buyerCompanyId: integer('buyer_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }), // TRD
  ownerCompanyId: integer('owner_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }), // TRD
  physicalCompanyId: integer('physical_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }), // SHI Warehouse
  poScope: text('po_scope').notNull().default('trading_procurement'), // 'trading_procurement' | 'intercompany_maklon' | 'shi_operational'
  intercompanyTargetCompanyId: integer('intercompany_target_company_id').references(
    () => companies.id,
    { onDelete: 'set null' }
  ),
  sourcePrIdsJson: text('source_pr_ids_json'),
  sourceSalesOrderId: integer('source_sales_order_id').references(() => salesOrders.id, {
    onDelete: 'set null',
  }),
  deliveryWarehouseId: integer('delivery_warehouse_id').references(() => warehouses.id, {
    onDelete: 'set null',
  }),
  deliveryLocationCode: text('delivery_location_code').default('WH-SHI/RM'),
  shippingAddress: text('shipping_address'),
  vendorRef: text('vendor_ref'),
  notes: text('notes'),
  poNumber: text('po_number').notNull(),
  supplierId: integer('supplier_id')
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  sourceMoId: integer('source_mo_id').references(() => manufacturingOrders.id, {
    onDelete: 'set null',
  }),
  productId: integer('product_id').references(() => products.id, { onDelete: 'cascade' }),
  qty: numeric('qty', { precision: 12, scale: 2 }).notNull(),
  unitCost: integer('unit_cost').notNull(),
  totalCost: integer('total_cost').notNull(),
  state: text('state').notNull().default('rfq'),
  priority: boolean('priority').notNull().default(false),
  expectedDate: text('expected_date').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const purchaseOrderLines = pgTable('purchase_order_lines', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  purchaseOrderId: integer('purchase_order_id')
    .references(() => purchaseOrders.id, { onDelete: 'cascade' })
    .notNull(),
  lineOrder: integer('line_order').notNull().default(1),
  productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
  sourceSoLineId: integer('source_so_line_id'),
  description: text('description').notNull(),
  uom: text('uom').notNull().default('Unit'),
  qtyOrdered: numeric('qty_ordered', { precision: 12, scale: 2 }).notNull().default('0'),
  unitCost: integer('unit_cost').notNull().default(0),
  taxRate: numeric('tax_rate', { precision: 5, scale: 2 }).notNull().default('0'),
  subtotal: integer('subtotal').notNull().default(0),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const poMessages = pgTable('po_messages', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  poId: integer('po_id')
    .references(() => purchaseOrders.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  type: text('type').notNull().default('note'),
  body: text('body').notNull().default(''),
  trackingJson: text('tracking_json'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const clientMaterialReceipts = pgTable('client_material_receipts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  ownerCompanyId: integer('owner_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  receiptNumber: text('receipt_number').notNull(),
  clientId: integer('client_id')
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  sourceMoId: integer('source_mo_id').references(() => manufacturingOrders.id, {
    onDelete: 'set null',
  }),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  qtyExpected: numeric('qty_expected', { precision: 12, scale: 2 }).notNull(),
  qtyReceived: numeric('qty_received', { precision: 12, scale: 2 }).notNull().default('0'),
  lotNumber: text('lot_number'),
  expiryDate: text('expiry_date'),
  state: text('state').notNull().default('waiting_client'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const goodsReceipts = pgTable('goods_receipts', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(), // SHI
  ownerCompanyId: integer('owner_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }), // TRD
  poId: integer('po_id')
    .references(() => purchaseOrders.id, { onDelete: 'cascade' })
    .notNull(),
  supplierId: integer('supplier_id')
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  grNumber: text('gr_number').notNull(),
  vendorDeliveryNote: text('vendor_delivery_note'),
  receivedDate: text('received_date').notNull(),
  warehouseId: integer('warehouse_id').references(() => warehouses.id, { onDelete: 'set null' }),
  locationCode: text('location_code').notNull().default('WH-SHI/Quarantine'),
  status: text('status').notNull().default('quarantined'), // 'draft' | 'quarantined' | 'qc_pending' | 'qc_in_progress' | 'completed' | 'rejected'
  receivedByUserId: integer('received_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const goodsReceiptLines = pgTable('goods_receipt_lines', {
  id: serial('id').primaryKey(),
  goodsReceiptId: integer('goods_receipt_id')
    .references(() => goodsReceipts.id, { onDelete: 'cascade' })
    .notNull(),
  poLineId: integer('po_line_id').references(() => purchaseOrderLines.id, {
    onDelete: 'set null',
  }),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  lotId: integer('lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
  lotNumber: text('lot_number').notNull(),
  expiryDate: text('expiry_date'),
  qtyOrderedRef: numeric('qty_ordered_ref', { precision: 12, scale: 3 }).notNull().default('0'),
  qtyReceived: numeric('qty_received', { precision: 12, scale: 3 }).notNull(),
  uom: text('uom').notNull().default('Unit'),
  notes: text('notes'),
});

export const qcInspections = pgTable('qc_inspections', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(), // SHI
  ownerCompanyId: integer('owner_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }), // TRD
  inspectionNumber: text('inspection_number').notNull(),
  qcStage: text('qc_stage').notNull(), // 'incoming' | 'ipc'
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  lotId: integer('lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
  poId: integer('po_id').references(() => purchaseOrders.id, { onDelete: 'set null' }),
  cmrId: integer('cmr_id').references(() => clientMaterialReceipts.id, { onDelete: 'set null' }),
  grId: integer('gr_id').references(() => goodsReceipts.id, { onDelete: 'set null' }),
  grLineId: integer('gr_line_id').references(() => goodsReceiptLines.id, {
    onDelete: 'set null',
  }),
  repairOrderId: integer('repair_order_id'),
  decision: text('decision').notNull().default('pending'), // 'pending' | 'passed_full' | 'passed_partial' | 'rejected_full' | 'conditional_sort'
  workflowStatus: text('workflow_status').notNull().default('pending'), // 'pending' | 'sorting_requested' | 'sorted_by_warehouse' | 'finalized' | 'stock_validated'
  decisionLocked: boolean('decision_locked').notNull().default(false),
  qtyInspected: numeric('qty_inspected', { precision: 12, scale: 2 }).notNull().default('0'),
  qtyPassed: numeric('qty_passed', { precision: 12, scale: 2 }).notNull().default('0'),
  qtyRejected: numeric('qty_rejected', { precision: 12, scale: 2 }).notNull().default('0'),
  inspectorUserId: integer('inspector_user_id').references(() => users.id, { onDelete: 'set null' }),
  notes: text('notes'),
  conditionalNotes: text('conditional_notes'),
  inspectedAt: timestamp('inspected_at'),
  stockValidatedByUserId: integer('stock_validated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  stockValidatedAt: timestamp('stock_validated_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const qcSortingRecords = pgTable('qc_sorting_records', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(), // SHI
  ownerCompanyId: integer('owner_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }), // TRD
  sortNumber: text('sort_number').notNull(),
  qcInspectionId: integer('qc_inspection_id')
    .references(() => qcInspections.id, { onDelete: 'cascade' })
    .notNull(),
  grId: integer('gr_id').references(() => goodsReceipts.id, { onDelete: 'set null' }),
  grLineId: integer('gr_line_id').references(() => goodsReceiptLines.id, {
    onDelete: 'set null',
  }),
  lotId: integer('lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  qtyToSort: numeric('qty_to_sort', { precision: 12, scale: 3 }).notNull(),
  qtyOk: numeric('qty_ok', { precision: 12, scale: 3 }).notNull().default('0'),
  qtyNg: numeric('qty_ng', { precision: 12, scale: 3 }).notNull().default('0'),
  status: text('status').notNull().default('requested'), // 'requested' | 'sorted_by_warehouse' | 'qc_confirmed'
  sortedByUserId: integer('sorted_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  sortedAt: timestamp('sorted_at'),
  confirmedByQcUserId: integer('confirmed_by_qc_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  confirmedAt: timestamp('confirmed_at'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const rejectRecords = pgTable('reject_records', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(), // SHI
  ownerCompanyId: integer('owner_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }), // TRD
  rejectNumber: text('reject_number').notNull(),
  rejectSource: text('reject_source').notNull().default('incoming'), // 'incoming' | 'production' | 'internal'
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  lotId: integer('lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
  grId: integer('gr_id').references(() => goodsReceipts.id, { onDelete: 'set null' }),
  grLineId: integer('gr_line_id').references(() => goodsReceiptLines.id, {
    onDelete: 'set null',
  }),
  qcInspectionId: integer('qc_inspection_id').references(() => qcInspections.id, {
    onDelete: 'set null',
  }),
  moId: integer('mo_id').references(() => manufacturingOrders.id, { onDelete: 'set null' }),
  supplierId: integer('supplier_id').references(() => partners.id, { onDelete: 'set null' }),
  locationCode: text('location_code').notNull().default('WH-SHI/Reject'),
  qtyRejected: numeric('qty_rejected', { precision: 12, scale: 3 }).notNull(),
  qtyReturned: numeric('qty_returned', { precision: 12, scale: 3 }).notNull().default('0'),
  qtyRemaining: numeric('qty_remaining', { precision: 12, scale: 3 }).notNull(),
  reason: text('reason'),
  status: text('status').notNull().default('open_for_return'), // 'quarantined_reject' | 'open_for_return' | 'partially_returned' | 'returned_to_vendor' | 'scrapped'
  validatedByUserId: integer('validated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow(),
});

export const vendorReturns = pgTable('vendor_returns', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(), // SHI physical warehouse
  buyerCompanyId: integer('buyer_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }), // TRD legal buyer
  ownerCompanyId: integer('owner_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }), // TRD owner
  returnNumber: text('return_number').notNull(),
  poId: integer('po_id')
    .references(() => purchaseOrders.id, { onDelete: 'cascade' })
    .notNull(),
  grId: integer('gr_id').references(() => goodsReceipts.id, { onDelete: 'set null' }),
  supplierId: integer('supplier_id')
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  status: text('status').notNull().default('waiting_purchasing'), // 'waiting_purchasing' | 'contacted' | 'waiting_pickup' | 'partially_returned' | 'completed' | 'cancelled'
  vendorContactNotes: text('vendor_contact_notes'),
  pickupScheduledDate: text('pickup_scheduled_date'),
  handledByPurchasingUserId: integer('handled_by_purchasing_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const vendorReturnLines = pgTable('vendor_return_lines', {
  id: serial('id').primaryKey(),
  vendorReturnId: integer('vendor_return_id')
    .references(() => vendorReturns.id, { onDelete: 'cascade' })
    .notNull(),
  rejectRecordId: integer('reject_record_id')
    .references(() => rejectRecords.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  lotId: integer('lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
  qtyRejectedRef: numeric('qty_rejected_ref', { precision: 12, scale: 3 }).notNull(),
  qtyPlannedReturn: numeric('qty_planned_return', { precision: 12, scale: 3 }).notNull(),
  qtyPickedUp: numeric('qty_picked_up', { precision: 12, scale: 3 }).notNull().default('0'),
  lastPickupAt: timestamp('last_pickup_at'),
  lastPickupByUserId: integer('last_pickup_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  notes: text('notes'),
});

// ============================================================================
// COMPANY-ISOLATED ACCOUNTING, INVOICES, JOURNALS & PAYMENTS
// ============================================================================

export const chartOfAccounts = pgTable('chart_of_accounts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  name: text('name').notNull(),
  accountType: text('account_type').notNull(),
  allowReconcile: boolean('allow_reconcile').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

export const journals = pgTable('journals', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  journalType: text('journal_type').notNull(), // 'sales' | 'purchase' | 'bank' | 'cash' | 'general' | 'inventory'
  defaultAccountId: integer('default_account_id').references(() => chartOfAccounts.id, {
    onDelete: 'set null',
  }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

export const taxConfigurations = pgTable('tax_configurations', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  taxScope: text('tax_scope').notNull(), // 'sales' | 'purchase'
  rate: numeric('rate', { precision: 5, scale: 2 }).notNull().default('11.00'),
  taxAccountId: integer('tax_account_id').references(() => chartOfAccounts.id, {
    onDelete: 'set null',
  }),
  priceInclude: boolean('price_include').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
});

export const fiscalPeriods = pgTable('fiscal_periods', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  year: integer('year').notNull(),
  month: integer('month').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  status: text('status').notNull().default('open'), // 'open' | 'locked' | 'closed'
});

export const bankAccounts = pgTable('bank_accounts', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  accountName: text('account_name').notNull(),
  bankName: text('bank_name').notNull(),
  accountNumber: text('account_number').notNull(),
  coaAccountId: integer('coa_account_id').references(() => chartOfAccounts.id, {
    onDelete: 'set null',
  }),
  journalId: integer('journal_id').references(() => journals.id, { onDelete: 'set null' }),
  isActive: boolean('is_active').notNull().default(true),
});

export const companyAccountingConfigs = pgTable('company_accounting_configs', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  arAccountId: integer('ar_account_id').references(() => chartOfAccounts.id, {
    onDelete: 'set null',
  }),
  arIntercompanyAccountId: integer('ar_intercompany_account_id').references(
    () => chartOfAccounts.id,
    { onDelete: 'set null' }
  ),
  apAccountId: integer('ap_account_id').references(() => chartOfAccounts.id, {
    onDelete: 'set null',
  }),
  apIntercompanyAccountId: integer('ap_intercompany_account_id').references(
    () => chartOfAccounts.id,
    { onDelete: 'set null' }
  ),
  salesRevenueAccountId: integer('sales_revenue_account_id').references(
    () => chartOfAccounts.id,
    { onDelete: 'set null' }
  ),
  maklonRevenueAccountId: integer('maklon_revenue_account_id').references(
    () => chartOfAccounts.id,
    { onDelete: 'set null' }
  ),
  inventoryClearingAccountId: integer('inventory_clearing_account_id').references(
    () => chartOfAccounts.id,
    { onDelete: 'set null' }
  ),
  expenseDefaultAccountId: integer('expense_default_account_id').references(
    () => chartOfAccounts.id,
    { onDelete: 'set null' }
  ),
  ppnOutAccountId: integer('ppn_out_account_id').references(() => chartOfAccounts.id, {
    onDelete: 'set null',
  }),
  ppnInAccountId: integer('ppn_in_account_id').references(() => chartOfAccounts.id, {
    onDelete: 'set null',
  }),
  bankDefaultAccountId: integer('bank_default_account_id').references(() => chartOfAccounts.id, {
    onDelete: 'set null',
  }),
  cashDefaultAccountId: integer('cash_default_account_id').references(() => chartOfAccounts.id, {
    onDelete: 'set null',
  }),
  cogsAccountId: integer('cogs_account_id').references(() => chartOfAccounts.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const journalEntries = pgTable('journal_entries', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  journalId: integer('journal_id').references(() => journals.id, { onDelete: 'set null' }),
  fiscalPeriodId: integer('fiscal_period_id').references(() => fiscalPeriods.id, {
    onDelete: 'set null',
  }),
  entryNumber: text('entry_number').notNull(),
  entryDate: text('entry_date').notNull(),
  ref: text('ref'),
  sourceDocType: text('source_doc_type'),
  sourceDocId: integer('source_doc_id'),
  intercompanyTxId: integer('intercompany_tx_id').references(() => intercompanyTransactions.id, {
    onDelete: 'set null',
  }),
  state: text('state').notNull().default('draft'), // 'draft' | 'posted' | 'reversed'
  totalDebit: integer('total_debit').notNull().default(0),
  totalCredit: integer('total_credit').notNull().default(0),
  reversalOfId: integer('reversal_of_id'),
  notes: text('notes'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  postedByUserId: integer('posted_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  postedAt: timestamp('posted_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const journalItems = pgTable('journal_items', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  journalEntryId: integer('journal_entry_id')
    .references(() => journalEntries.id, { onDelete: 'cascade' })
    .notNull(),
  accountId: integer('account_id')
    .references(() => chartOfAccounts.id, { onDelete: 'restrict' })
    .notNull(),
  partnerId: integer('partner_id').references(() => partners.id, { onDelete: 'set null' }),
  label: text('label').notNull(),
  debit: integer('debit').notNull().default(0),
  credit: integer('credit').notNull().default(0),
  reconciled: boolean('reconciled').notNull().default(false),
  entryDate: text('entry_date'),
  currency: text('currency').notNull().default('IDR'),
  reconcileRef: text('reconcile_ref'),
});

export const invoices = pgTable('invoices', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  buyerCompanyId: integer('buyer_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  physicalCompanyId: integer('physical_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  shippingAddress: text('shipping_address'),
  invoiceScope: text('invoice_scope').notNull().default('shi_maklon_service'), // 'shi_maklon_service' | 'trading_customer_sales' | 'trading_vendor_bill' | 'intercompany_maklon_bill' | 'shi_vendor_bill'
  invoiceNumber: text('invoice_number').notNull(),
  moveType: text('move_type').notNull(), // 'out_invoice' | 'in_bill' | 'out_refund' | 'in_refund'
  partnerId: integer('partner_id')
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  salesOrderId: integer('sales_order_id').references(() => salesOrders.id, {
    onDelete: 'set null',
  }),
  purchaseOrderId: integer('purchase_order_id').references(() => purchaseOrders.id, {
    onDelete: 'set null',
  }),
  internalWarehouseDoId: integer('internal_warehouse_do_id').references(
    () => internalWarehouseDos.id,
    { onDelete: 'set null' }
  ),
  customerDoId: integer('customer_do_id').references(() => customerDeliveryOrders.id, {
    onDelete: 'set null',
  }),
  intercompanyTxId: integer('intercompany_tx_id').references(() => intercompanyTransactions.id, {
    onDelete: 'set null',
  }),
  journalId: integer('journal_id').references(() => journals.id, {
    onDelete: 'set null',
  }),
  journalEntryId: integer('journal_entry_id').references(() => journalEntries.id, {
    onDelete: 'set null',
  }),
  reversalEntryId: integer('reversal_entry_id').references(() => journalEntries.id, {
    onDelete: 'set null',
  }),
  tradingPoRef: text('trading_po_ref'),
  description: text('description').notNull(),
  amount: integer('amount').notNull(),
  taxAmount: integer('tax_amount').notNull().default(0),
  amountPaid: integer('amount_paid').notNull().default(0),
  residualAmount: integer('residual_amount'),
  state: text('state').notNull().default('draft'),
  dueDate: text('due_date').notNull(),
  paymentTerm: text('payment_term'),
  postedAt: timestamp('posted_at'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  validatedByUserId: integer('validated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow(),
});

export const invoiceLines = pgTable('invoice_lines', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  invoiceId: integer('invoice_id')
    .references(() => invoices.id, { onDelete: 'cascade' })
    .notNull(),
  lineOrder: integer('line_order').notNull().default(1),
  productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
  soLineId: integer('so_line_id').references(() => salesOrderLines.id, { onDelete: 'set null' }),
  poLineId: integer('po_line_id').references(() => purchaseOrderLines.id, { onDelete: 'set null' }),
  internalDoLineId: integer('internal_do_line_id').references(
    () => internalWarehouseDoLines.id,
    { onDelete: 'set null' }
  ),
  customerDoLineId: integer('customer_do_line_id').references(
    () => customerDeliveryOrderLines.id,
    { onDelete: 'set null' }
  ),
  description: text('description').notNull(),
  uom: text('uom').notNull().default('Unit'),
  qty: numeric('qty', { precision: 12, scale: 2 }).notNull().default('0'),
  unitPrice: integer('unit_price').notNull().default(0),
  taxRate: numeric('tax_rate', { precision: 5, scale: 2 }).notNull().default('0'),
  taxAmount: integer('tax_amount').notNull().default(0),
  subtotal: integer('subtotal').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  paymentNumber: text('payment_number').notNull(),
  paymentType: text('payment_type').notNull(), // 'inbound' | 'outbound'
  paymentMethod: text('payment_method').notNull().default('bank'), // 'bank' | 'cash' | 'transfer' | 'giro'
  partnerId: integer('partner_id').references(() => partners.id, { onDelete: 'set null' }),
  journalId: integer('journal_id').references(() => journals.id, { onDelete: 'set null' }),
  coaAccountId: integer('coa_account_id').references(() => chartOfAccounts.id, {
    onDelete: 'set null',
  }),
  invoiceId: integer('invoice_id').references(() => invoices.id, { onDelete: 'set null' }),
  amount: integer('amount').notNull(),
  paymentDate: text('payment_date').notNull(),
  reference: text('reference'),
  notes: text('notes'),
  intercompanyTxId: integer('intercompany_tx_id').references(() => intercompanyTransactions.id, {
    onDelete: 'set null',
  }),
  journalEntryId: integer('journal_entry_id').references(() => journalEntries.id, {
    onDelete: 'set null',
  }),
  state: text('state').notNull().default('posted'),
  expenseReportId: integer('expense_report_id').references(
    (): AnyPgColumn => expenseReports.id,
    { onDelete: 'set null' }
  ),
  reversedAt: timestamp('reversed_at'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow(),
});

// ============================================================================
// EXPENSES (BIAYA KARYAWAN — ODOO 19 hr_expense)
// ============================================================================

export const expenseCategories = pgTable('expense_categories', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  expenseAccountId: integer('expense_account_id')
    .references(() => chartOfAccounts.id, { onDelete: 'restrict' })
    .notNull(),
  defaultTaxId: integer('default_tax_id').references(() => taxConfigurations.id, {
    onDelete: 'set null',
  }),
  isActive: boolean('is_active').notNull().default(true),
  externalSource: text('external_source'),
  externalId: text('external_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const expenseReports = pgTable('expense_reports', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  reportNumber: text('report_number').notNull(),
  name: text('name').notNull(),
  employeeUserId: integer('employee_user_id')
    .references(() => users.id, { onDelete: 'restrict' })
    .notNull(),
  accountingDate: text('accounting_date'),
  approverUserId: integer('approver_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  approvalState: text('approval_state').notNull().default('draft'), // 'draft' | 'submitted' | 'approved' | 'refused'
  refuseReason: text('refuse_reason'),
  submittedAt: timestamp('submitted_at'),
  approvedAt: timestamp('approved_at'),
  refusedAt: timestamp('refused_at'),
  journalEntryId: integer('journal_entry_id').references(() => journalEntries.id, {
    onDelete: 'set null',
  }),
  reversalEntryId: integer('reversal_entry_id').references(() => journalEntries.id, {
    onDelete: 'set null',
  }),
  paymentId: integer('payment_id').references(() => payments.id, { onDelete: 'set null' }),
  externalSource: text('external_source'),
  externalId: text('external_id'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const expenses = pgTable('expenses', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  expenseNumber: text('expense_number').notNull(),
  description: text('description').notNull(),
  categoryId: integer('category_id')
    .references(() => expenseCategories.id, { onDelete: 'restrict' })
    .notNull(),
  employeeUserId: integer('employee_user_id')
    .references(() => users.id, { onDelete: 'restrict' })
    .notNull(),
  expenseDate: text('expense_date').notNull(),
  quantity: numeric('quantity', { precision: 12, scale: 3 }).notNull().default('1'),
  unitAmount: integer('unit_amount').notNull().default(0),
  taxId: integer('tax_id').references(() => taxConfigurations.id, { onDelete: 'set null' }),
  taxAmount: integer('tax_amount').notNull().default(0),
  totalAmount: integer('total_amount').notNull().default(0),
  paymentMode: text('payment_mode').notNull().default('own_account'), // 'own_account' | 'company_account'
  vendorPartnerId: integer('vendor_partner_id').references(() => partners.id, {
    onDelete: 'set null',
  }),
  reference: text('reference'),
  notes: text('notes'),
  approvalState: text('approval_state').notNull().default('draft'), // 'draft' | 'submitted' | 'approved' | 'refused'
  refuseReason: text('refuse_reason'),
  approverUserId: integer('approver_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  submittedAt: timestamp('submitted_at'),
  approvedAt: timestamp('approved_at'),
  refusedAt: timestamp('refused_at'),
  journalEntryId: integer('journal_entry_id').references(() => journalEntries.id, {
    onDelete: 'set null',
  }),
  reversalEntryId: integer('reversal_entry_id').references(() => journalEntries.id, {
    onDelete: 'set null',
  }),
  paymentId: integer('payment_id').references(() => payments.id, { onDelete: 'set null' }),
  reportId: integer('report_id').references(() => expenseReports.id, { onDelete: 'set null' }),
  splitFromExpenseId: integer('split_from_expense_id').references(
    (): AnyPgColumn => expenses.id,
    { onDelete: 'set null' }
  ),
  externalSource: text('external_source'),
  externalId: text('external_id'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const expenseAttachments = pgTable('expense_attachments', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  expenseId: integer('expense_id')
    .references(() => expenses.id, { onDelete: 'cascade' })
    .notNull(),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  fileSize: integer('file_size').notNull().default(0),
  storageBucket: text('storage_bucket').notNull(),
  storagePath: text('storage_path').notNull(),
  publicUrl: text('public_url'),
  externalSource: text('external_source'),
  externalId: text('external_id'),
  uploadedByUserId: integer('uploaded_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow(),
});

export const expenseMessages = pgTable('expense_messages', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  expenseId: integer('expense_id')
    .references(() => expenses.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  type: text('type').notNull().default('note'), // 'message' | 'note' | 'activity' | 'tracking' | 'attachment'
  body: text('body').notNull().default(''),
  trackingJson: text('tracking_json'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const expenseReportMessages = pgTable('expense_report_messages', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  reportId: integer('report_id')
    .references(() => expenseReports.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  type: text('type').notNull().default('note'), // 'message' | 'note' | 'activity' | 'tracking' | 'attachment'
  body: text('body').notNull().default(''),
  trackingJson: text('tracking_json'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ============================================================================
// LEGACY-COMPATIBLE SETTINGS, MEMBERS & INTEGRATIONS
// ============================================================================

export const appSettings = pgTable('app_settings', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'set null' }),
  companyPhone: text('company_phone'),
  companyEmail: text('company_email'),
  companyAddress: text('company_address'),
  bpomFacilityCode: text('bpom_facility_code').default('CPOBAB-ID-2026'),
  accentColor: text('accent_color').notNull().default('#2E7D32'),
  uiDensity: text('ui_density').notNull().default('compact'),
  showSalesSummary: boolean('show_sales_summary').notNull().default(true),
  visibleAppsJson: text('visible_apps_json')
    .notNull()
    .default(
      '["sales","invoicing","purchase","inventory","manufacturing","shopfloor","contacts","settings"]'
    ),
  appLabelsJson: text('app_labels_json').notNull().default('{}'),
  defaultTaxRate: integer('default_tax_rate').notNull().default(11),
  defaultDpPercent: integer('default_dp_percent').notNull().default(50),
  defaultLeadDays: integer('default_lead_days').notNull().default(14),
  autoTriggerMto: boolean('auto_trigger_mto').notNull().default(true),
  invoiceFooterNote: text('invoice_footer_note'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const workspaceMembers = pgTable('workspace_members', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  role: text('role').notNull().default('sales'),
  department: text('department').notNull().default('Sales Maklon'),
  isActive: boolean('is_active').notNull().default(true),
  allowedModulesJson: text('allowed_modules_json')
    .notNull()
    .default('["sales","manufacturing","shopfloor","inventory","purchase","invoicing","contacts"]'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const externalIntegrations = pgTable('external_integrations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  category: text('category').notNull().default('webhook'),
  baseUrl: text('base_url').notNull(),
  httpMethod: text('http_method').notNull().default('POST'),
  authType: text('auth_type').notNull().default('none'),
  envVarName: text('env_var_name'),
  customHeaderName: text('custom_header_name'),
  customHeaderValue: text('custom_header_value'),
  triggerEvent: text('trigger_event').notNull().default('manual'),
  isActive: boolean('is_active').notNull().default(true),
  lastTestStatus: text('last_test_status'),
  lastTestedAt: timestamp('last_tested_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ============================================================================
// DRIZZLE RELATIONS
// ============================================================================

export const usersRelations = relations(users, ({ many }) => ({
  partners: many(partners),
  products: many(products),
  boms: many(boms),
  salesOrders: many(salesOrders),
  manufacturingOrders: many(manufacturingOrders),
  userCompanies: many(userCompanies),
}));

export const companiesRelations = relations(companies, ({ many, one }) => ({
  userCompanies: many(userCompanies),
  settings: one(companySettings, {
    fields: [companies.id],
    references: [companySettings.companyId],
  }),
  sequences: many(companySequences),
}));

export const bomsRelations = relations(boms, ({ one, many }) => ({
  product: one(products, {
    fields: [boms.productId],
    references: [products.id],
  }),
  client: one(partners, {
    fields: [boms.clientId],
    references: [partners.id],
  }),
  lines: many(bomLines),
  operations: many(bomOperations),
}));

export const bomLinesRelations = relations(bomLines, ({ one }) => ({
  bom: one(boms, {
    fields: [bomLines.bomId],
    references: [boms.id],
  }),
  component: one(products, {
    fields: [bomLines.componentId],
    references: [products.id],
  }),
}));

export const workcentersRelations = relations(workcenters, ({ one, many }) => ({
  company: one(companies, {
    fields: [workcenters.companyId],
    references: [companies.id],
  }),
  bomOperations: many(bomOperations),
  moWorkorders: many(moWorkorders),
}));

export const bomOperationsRelations = relations(bomOperations, ({ one }) => ({
  bom: one(boms, {
    fields: [bomOperations.bomId],
    references: [boms.id],
  }),
  workcenter: one(workcenters, {
    fields: [bomOperations.workcenterId],
    references: [workcenters.id],
  }),
}));

export const salesOrdersRelations = relations(salesOrders, ({ many }) => ({
  lines: many(salesOrderLines),
  manufacturingOrders: many(manufacturingOrders),
  deliveryInstructions: many(deliveryInstructions),
  internalWarehouseDos: many(internalWarehouseDos),
}));

export const purchaseOrdersRelations = relations(purchaseOrders, ({ many }) => ({
  lines: many(purchaseOrderLines),
}));

export const manufacturingOrdersRelations = relations(manufacturingOrders, ({ one, many }) => ({
  salesOrder: one(salesOrders, {
    fields: [manufacturingOrders.salesOrderId],
    references: [salesOrders.id],
  }),
  salesOrderLine: one(salesOrderLines, {
    fields: [manufacturingOrders.salesOrderLineId],
    references: [salesOrderLines.id],
  }),
  product: one(products, {
    fields: [manufacturingOrders.productId],
    references: [products.id],
  }),
  bom: one(boms, {
    fields: [manufacturingOrders.bomId],
    references: [boms.id],
  }),
  client: one(partners, {
    fields: [manufacturingOrders.clientId],
    references: [partners.id],
  }),
  materialMoves: many(moMaterialMoves),
  workorders: many(moWorkorders),
}));

export const moWorkordersRelations = relations(moWorkorders, ({ one }) => ({
  manufacturingOrder: one(manufacturingOrders, {
    fields: [moWorkorders.moId],
    references: [manufacturingOrders.id],
  }),
  bomOperation: one(bomOperations, {
    fields: [moWorkorders.bomOperationId],
    references: [bomOperations.id],
  }),
  workcenter: one(workcenters, {
    fields: [moWorkorders.workcenterId],
    references: [workcenters.id],
  }),
}));

export const moMaterialMovesRelations = relations(moMaterialMoves, ({ one }) => ({
  manufacturingOrder: one(manufacturingOrders, {
    fields: [moMaterialMoves.moId],
    references: [manufacturingOrders.id],
  }),
  component: one(products, {
    fields: [moMaterialMoves.componentId],
    references: [products.id],
  }),
}));

export const userPreferencesRelations = relations(userPreferences, ({ one }) => ({
  user: one(users, {
    fields: [userPreferences.userId],
    references: [users.id],
  }),
}));

export const documentPrintTemplates = pgTable(
  'document_print_templates',
  {
    id: serial('id').primaryKey(),
    companyId: integer('company_id')
      .references(() => companies.id, { onDelete: 'cascade' })
      .notNull(),
    documentType: text('document_type').notNull(),
    name: text('name').notNull().default('Default'),
    isDefault: boolean('is_default').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    paperSize: text('paper_size').notNull().default('A4'),
    orientation: text('orientation').notNull().default('portrait'),
    marginTopMm: integer('margin_top_mm').notNull().default(14),
    marginRightMm: integer('margin_right_mm').notNull().default(14),
    marginBottomMm: integer('margin_bottom_mm').notNull().default(18),
    marginLeftMm: integer('margin_left_mm').notNull().default(14),
    headerConfig: jsonb('header_config').notNull().default({}),
    footerConfig: jsonb('footer_config').notNull().default({}),
    tableConfig: jsonb('table_config').notNull().default({}),
    signatureConfig: jsonb('signature_config').notNull().default({}),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
    updatedByUserId: integer('updated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    uniqueIndex('document_print_templates_company_doc_name_uq').on(
      table.companyId,
      table.documentType,
      table.name
    ),
  ]
);

export const documentPrintTemplatesRelations = relations(
  documentPrintTemplates,
  ({ one }) => ({
    company: one(companies, {
      fields: [documentPrintTemplates.companyId],
      references: [companies.id],
    }),
    updatedByUser: one(users, {
      fields: [documentPrintTemplates.updatedByUserId],
      references: [users.id],
    }),
  })
);

// ============================================================================
// REPAIR MODULE (Odoo 19 repair.order — migration 028_repair.sql)
// ============================================================================

export const pricelists = pgTable('pricelists', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  currencyCode: text('currency_code').notNull().default('IDR'),
  isActive: boolean('is_active').notNull().default(true),
  externalSource: text('external_source'),
  externalId: text('external_id'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const repairOrders = pgTable('repair_orders', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  ownerCompanyId: integer('owner_company_id').references(() => companies.id, {
    onDelete: 'set null',
  }),
  repairNumber: text('repair_number').notNull(),
  description: text('description'),
  state: text('state').notNull().default('quotation'), // 'quotation' | 'confirmed' | 'under_repair' | 'to_be_invoiced' | 'done' | 'cancel'
  priority: text('priority').notNull().default('normal'), // 'normal' | 'urgent'
  underWarranty: boolean('under_warranty').notNull().default(false),
  warrantyExpiryDate: text('warranty_expiry_date'),
  invoiceMethod: text('invoice_method').notNull().default('none'), // 'none' | 'before_repair' | 'after_repair'
  pricelistId: integer('pricelist_id').references(() => pricelists.id, {
    onDelete: 'set null',
  }),
  partnerId: integer('partner_id').references(() => partners.id, {
    onDelete: 'set null',
  }),
  deliveryAddress: text('delivery_address'),
  invoiceAddress: text('invoice_address'),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'restrict' })
    .notNull(),
  lotId: integer('lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
  lotNumber: text('lot_number'),
  expiryDate: text('expiry_date'),
  qty: numeric('qty', { precision: 12, scale: 3 }).notNull().default('1.000'),
  uom: text('uom').notNull().default('Unit'),
  productSrcLocation: text('product_src_location').notNull().default('WH-SHI/Quarantine'),
  productDestLocation: text('product_dest_location').notNull().default('WH-SHI/FG'),
  partsSrcLocation: text('parts_src_location').notNull().default('WH-SHI/RM'),
  removedLocation: text('removed_location').notNull().default('WH-SHI/Repair-Removed'),
  recycleLocation: text('recycle_location').notNull().default('WH-SHI/Repair-Recycle'),
  sourceSoId: integer('source_so_id').references(() => salesOrders.id, {
    onDelete: 'set null',
  }),
  sourceSoLineId: integer('source_so_line_id').references(() => salesOrderLines.id, {
    onDelete: 'set null',
  }),
  quotationSoId: integer('quotation_so_id').references(() => salesOrders.id, {
    onDelete: 'set null',
  }),
  sourceCustomerDoId: integer('source_customer_do_id').references(
    () => customerDeliveryOrders.id,
    { onDelete: 'set null' }
  ),
  sourceRejectId: integer('source_reject_id').references(() => rejectRecords.id, {
    onDelete: 'set null',
  }),
  responsibleUserId: integer('responsible_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  scheduledDate: text('scheduled_date'),
  startedAt: timestamp('started_at'),
  completedAt: timestamp('completed_at'),
  cancelledAt: timestamp('cancelled_at'),
  productStockMoveId: integer('product_stock_move_id').references(() => stockMoves.id, {
    onDelete: 'set null',
  }),
  qcInspectionId: integer('qc_inspection_id').references(() => qcInspections.id, {
    onDelete: 'set null',
  }),
  diagnosis: text('diagnosis'),
  internalNotes: text('internal_notes'),
  quotationNotes: text('quotation_notes'),
  tags: text('tags'),
  amountUntaxed: numeric('amount_untaxed', { precision: 16, scale: 2 }).notNull().default('0'),
  amountTax: numeric('amount_tax', { precision: 16, scale: 2 }).notNull().default('0'),
  amountTotal: numeric('amount_total', { precision: 16, scale: 2 }).notNull().default('0'),
  externalSource: text('external_source'),
  externalId: text('external_id'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const repairOrderLines = pgTable('repair_order_lines', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  repairOrderId: integer('repair_order_id')
    .references(() => repairOrders.id, { onDelete: 'cascade' })
    .notNull(),
  lineType: text('line_type').notNull().default('add'), // 'add' | 'remove' | 'recycle'
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'restrict' })
    .notNull(),
  description: text('description'),
  lotId: integer('lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
  lotNumber: text('lot_number'),
  expiryDate: text('expiry_date'),
  qtyDemand: numeric('qty_demand', { precision: 12, scale: 3 }).notNull().default('1.000'),
  qtyDone: numeric('qty_done', { precision: 12, scale: 3 }).notNull().default('0.000'),
  uom: text('uom').notNull().default('Unit'),
  srcLocation: text('src_location'),
  destLocation: text('dest_location'),
  unitCost: integer('unit_cost').notNull().default(0),
  unitPrice: integer('unit_price').notNull().default(0),
  taxId: integer('tax_id').references(() => taxConfigurations.id, {
    onDelete: 'set null',
  }),
  taxRate: numeric('tax_rate', { precision: 5, scale: 2 }).notNull().default('0'),
  taxPriceInclude: boolean('tax_price_include').notNull().default(false),
  priceSubtotal: numeric('price_subtotal', { precision: 16, scale: 2 }).notNull().default('0'),
  priceTax: numeric('price_tax', { precision: 16, scale: 2 }).notNull().default('0'),
  priceTotal: numeric('price_total', { precision: 16, scale: 2 }).notNull().default('0'),
  stockMoveId: integer('stock_move_id').references(() => stockMoves.id, {
    onDelete: 'set null',
  }),
  notes: text('notes'),
  externalSource: text('external_source'),
  externalId: text('external_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const repairOrderOperations = pgTable('repair_order_operations', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  repairOrderId: integer('repair_order_id')
    .references(() => repairOrders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'restrict' })
    .notNull(),
  description: text('description'),
  qty: numeric('qty', { precision: 12, scale: 3 }).notNull().default('1.000'),
  uom: text('uom').notNull().default('Unit'),
  unitPrice: numeric('unit_price', { precision: 16, scale: 2 }).notNull().default('0'),
  taxId: integer('tax_id').references(() => taxConfigurations.id, {
    onDelete: 'set null',
  }),
  taxRate: numeric('tax_rate', { precision: 5, scale: 2 }).notNull().default('0'),
  taxPriceInclude: boolean('tax_price_include').notNull().default(false),
  priceSubtotal: numeric('price_subtotal', { precision: 16, scale: 2 }).notNull().default('0'),
  priceTax: numeric('price_tax', { precision: 16, scale: 2 }).notNull().default('0'),
  priceTotal: numeric('price_total', { precision: 16, scale: 2 }).notNull().default('0'),
  externalSource: text('external_source'),
  externalId: text('external_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const repairMessages = pgTable('repair_messages', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  repairOrderId: integer('repair_order_id')
    .references(() => repairOrders.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  type: text('type').notNull().default('note'), // 'message' | 'note' | 'activity' | 'tracking' | 'attachment'
  body: text('body').notNull().default(''),
  trackingJson: text('tracking_json'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ============================================================================
// ODOO DATA IMPORT INFRASTRUCTURE (MIGRATION 032)
// ============================================================================

export const importBatches = pgTable('import_batches', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  entityType: text('entity_type').notNull(),
  batchCode: text('batch_code').notNull(),
  externalSource: text('external_source').notNull(),
  fileName: text('file_name'),
  fileSha256: text('file_sha256'),
  status: text('status').notNull().default('previewed'), // 'previewed' | 'committing' | 'completed' | 'partial' | 'rolled_back' | 'failed'
  totalRows: integer('total_rows').notNull().default(0),
  insertedCount: integer('inserted_count').notNull().default(0),
  updatedCount: integer('updated_count').notNull().default(0),
  skippedCount: integer('skipped_count').notNull().default(0),
  failedCount: integer('failed_count').notNull().default(0),
  shareToAllCompanies: boolean('share_to_all_companies').notNull().default(false),
  allowSkuFallback: boolean('allow_sku_fallback').notNull().default(false),
  errorSummaryJson: text('error_summary_json'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  committedAt: timestamp('committed_at'),
  rolledBackAt: timestamp('rolled_back_at'),
  rolledBackByUserId: integer('rolled_back_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});


