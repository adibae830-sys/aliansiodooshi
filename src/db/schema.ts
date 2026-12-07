import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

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

export const userSessions = pgTable('user_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  rememberDevice: boolean('remember_device').notNull().default(true),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const partners = pgTable('partners', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  partnerType: text('partner_type').notNull(), // 'client' | 'supplier' | 'both'
  phone: text('phone'),
  email: text('email'),
  city: text('city'),
  bpomRegPrefix: text('bpom_reg_prefix'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  sku: text('sku').notNull(),
  name: text('name').notNull(),
  category: text('category').notNull(), // 'finished_good' | 'raw_material' | 'packaging'
  ownership: text('ownership').notNull(), // 'factory' | 'client_consigned'
  ownerPartnerId: integer('owner_partner_id').references(() => partners.id, {
    onDelete: 'set null',
  }),
  uom: text('uom').notNull(), // 'kg' | 'gram' | 'liter' | 'ml' | 'pcs' | 'botol' | 'Unit'
  unitCost: integer('unit_cost').notNull().default(0),
  salePrice: integer('sale_price').notNull().default(0),
  minStock: numeric('min_stock', { precision: 12, scale: 2 }).notNull().default('0'),
  requiresLot: boolean('requires_lot').notNull().default(true),
  productType: text('product_type').notNull().default('goods'), // 'goods' | 'service' | 'combo'
  canSell: boolean('can_sell').notNull().default(true),
  canPurchase: boolean('can_purchase').notNull().default(true),
  invoicePolicy: text('invoice_policy').notNull().default('ordered'), // 'ordered' | 'delivered'
  trackInventory: boolean('track_inventory').notNull().default(true),
  salesTaxRate: integer('sales_tax_rate').notNull().default(12),
  purchaseTaxRate: integer('purchase_tax_rate').notNull().default(12),
  barcode: text('barcode'),
  tags: text('tags'),
  internalNotes: text('internal_notes'),
  salesNotes: text('sales_notes'),
  purchaseNotes: text('purchase_notes'),
  purchaseControlPolicy: text('purchase_control_policy').notNull().default('received'), // 'ordered' | 'received'
  weight: numeric('weight', { precision: 10, scale: 2 }).notNull().default('0'),
  volume: numeric('volume', { precision: 10, scale: 2 }).notNull().default('0'),
  deliveryLeadDays: integer('delivery_lead_days').notNull().default(0),
  receiptDescription: text('receipt_description'),
  deliveryDescription: text('delivery_description'),
  incomeAccount: text('income_account'),
  expenseAccount: text('expense_account'),
  efakturCode: text('efaktur_code').notNull().default('000000 - Barang'),
  isFavorite: boolean('is_favorite').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

export const stockLots = pgTable('stock_lots', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  lotNumber: text('lot_number').notNull(),
  warehouseLocation: text('warehouse_location').notNull(), // 'WH/Stock/Factory' | 'WH/Stock/Client-Consigned' | 'WH/Finished-Goods'
  ownerPartnerId: integer('owner_partner_id').references(() => partners.id, {
    onDelete: 'set null',
  }),
  qtyOnHand: numeric('qty_on_hand', { precision: 12, scale: 2 }).notNull().default('0'),
  qtyReserved: numeric('qty_reserved', { precision: 12, scale: 2 }).notNull().default('0'),
  expiryDate: text('expiry_date'),
  qcStatus: text('qc_status').notNull().default('passed'), // 'pending' | 'passed' | 'rejected'
  createdAt: timestamp('created_at').defaultNow(),
});

export const boms = pgTable('boms', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  clientId: integer('client_id').references(() => partners.id, {
    onDelete: 'set null',
  }),
  batchSize: numeric('batch_size', { precision: 12, scale: 2 }).notNull().default('100'),
  dosageForm: text('dosage_form').notNull(), // 'Kapsul' | 'Sirup' | 'Teh Celup' | 'Serbuk Instan' | 'Minyak Balur'
  bpomStatus: text('bpom_status').notNull().default('Terdaftar'), // 'Draft R&D' | 'Uji Stabilitas' | 'Terdaftar'
  maklonFeePerUnit: integer('maklon_fee_per_unit').notNull().default(0),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const bomLines = pgTable('bom_lines', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  bomId: integer('bom_id')
    .references(() => boms.id, { onDelete: 'cascade' })
    .notNull(),
  componentId: integer('component_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  qtyPerBatch: numeric('qty_per_batch', { precision: 12, scale: 3 }).notNull(),
  supplySource: text('supply_source').notNull(), // 'factory_stock' | 'client_provided'
});

export const salesOrders = pgTable('sales_orders', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  orderNumber: text('order_number').notNull(),
  clientId: integer('client_id')
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  bomId: integer('bom_id')
    .references(() => boms.id, { onDelete: 'cascade' })
    .notNull(),
  qtyOrdered: numeric('qty_ordered', { precision: 12, scale: 2 }).notNull(),
  unitPrice: integer('unit_price').notNull(),
  dpPercent: integer('dp_percent').notNull().default(50),
  dpPaid: boolean('dp_paid').notNull().default(false),
  totalAmount: integer('total_amount').notNull(),
  state: text('state').notNull().default('draft'), // 'draft' | 'confirmed' | 'locked' | 'in_production' | 'ready' | 'delivered' | 'delivered_unlocked' | 'invoiced' | 'invoiced_unlocked' | 'cancelled'
  orderDate: text('order_date').notNull(),
  commitmentDate: text('commitment_date').notNull(),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const manufacturingOrders = pgTable('manufacturing_orders', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  moNumber: text('mo_number').notNull(),
  salesOrderId: integer('sales_order_id').references(() => salesOrders.id, {
    onDelete: 'set null',
  }),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  bomId: integer('bom_id')
    .references(() => boms.id, { onDelete: 'cascade' })
    .notNull(),
  clientId: integer('client_id')
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  qtyToProduce: numeric('qty_to_produce', { precision: 12, scale: 2 }).notNull(),
  qtyProduced: numeric('qty_produced', { precision: 12, scale: 2 }).notNull().default('0'),
  batchLotNumber: text('batch_lot_number').notNull(),
  stage: text('stage').notNull().default('material_check'), // 'material_check' | 'weighing_mixing' | 'filling_packaging' | 'qc_passed' | 'done'
  materialStatus: text('material_status').notNull().default('checking'), // 'ready' | 'waiting_po' | 'waiting_client_material' | 'waiting_both'
  qcNotes: text('qc_notes'),
  scheduledDate: text('scheduled_date').notNull(),
  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const moMaterialMoves = pgTable('mo_material_moves', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  moId: integer('mo_id')
    .references(() => manufacturingOrders.id, { onDelete: 'cascade' })
    .notNull(),
  componentId: integer('component_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  supplySource: text('supply_source').notNull(), // 'factory_stock' | 'client_provided'
  qtyRequired: numeric('qty_required', { precision: 12, scale: 3 }).notNull(),
  qtyAvailable: numeric('qty_available', { precision: 12, scale: 3 }).notNull().default('0'),
  qtyConsumed: numeric('qty_consumed', { precision: 12, scale: 3 }).notNull().default('0'),
  lotId: integer('lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
  status: text('status').notNull().default('pending'), // 'ready' | 'shortage_po' | 'shortage_client' | 'consumed'
});

export const purchaseOrders = pgTable('purchase_orders', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  poNumber: text('po_number').notNull(),
  supplierId: integer('supplier_id')
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  sourceMoId: integer('source_mo_id').references(() => manufacturingOrders.id, {
    onDelete: 'set null',
  }),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  qty: numeric('qty', { precision: 12, scale: 2 }).notNull(),
  unitCost: integer('unit_cost').notNull(),
  totalCost: integer('total_cost').notNull(),
  state: text('state').notNull().default('rfq'), // 'rfq' | 'ordered' | 'received'
  expectedDate: text('expected_date').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const clientMaterialReceipts = pgTable('client_material_receipts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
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
  state: text('state').notNull().default('waiting_client'), // 'waiting_client' | 'qc_checking' | 'received'
  createdAt: timestamp('created_at').defaultNow(),
});

export const invoices = pgTable('invoices', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  invoiceNumber: text('invoice_number').notNull(),
  moveType: text('move_type').notNull(), // 'out_invoice' | 'in_bill'
  partnerId: integer('partner_id')
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  salesOrderId: integer('sales_order_id').references(() => salesOrders.id, {
    onDelete: 'set null',
  }),
  purchaseOrderId: integer('purchase_order_id').references(() => purchaseOrders.id, {
    onDelete: 'set null',
  }),
  description: text('description').notNull(),
  amount: integer('amount').notNull(),
  state: text('state').notNull().default('draft'), // 'draft' | 'posted' | 'paid'
  dueDate: text('due_date').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const appSettings = pgTable('app_settings', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  companyPhone: text('company_phone'),
  companyEmail: text('company_email'),
  companyAddress: text('company_address'),
  bpomFacilityCode: text('bpom_facility_code').default('CPOBAB-ID-2026'),
  accentColor: text('accent_color').notNull().default('#2E7D32'),
  uiDensity: text('ui_density').notNull().default('compact'), // 'compact' | 'comfortable'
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
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  role: text('role').notNull().default('sales'), // 'admin' | 'sales' | 'manufacturing' | 'warehouse' | 'accounting'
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
  name: text('name').notNull(),
  category: text('category').notNull().default('webhook'), // 'webhook' | 'whatsapp' | 'bpom' | 'payment' | 'shipping' | 'custom_api'
  baseUrl: text('base_url').notNull(),
  httpMethod: text('http_method').notNull().default('POST'), // 'GET' | 'POST' | 'PUT'
  authType: text('auth_type').notNull().default('none'), // 'none' | 'bearer_env' | 'header_env'
  envVarName: text('env_var_name'),
  customHeaderName: text('custom_header_name'),
  customHeaderValue: text('custom_header_value'),
  triggerEvent: text('trigger_event').notNull().default('manual'), // 'manual' | 'so.confirmed' | 'mo.done' | 'cmr.received' | 'invoice.posted'
  isActive: boolean('is_active').notNull().default(true),
  lastTestStatus: text('last_test_status'),
  lastTestedAt: timestamp('last_tested_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const chartOfAccounts = pgTable('chart_of_accounts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  accountType: text('account_type').notNull(),
  allowReconcile: boolean('allow_reconcile').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  partners: many(partners),
  products: many(products),
  boms: many(boms),
  salesOrders: many(salesOrders),
  manufacturingOrders: many(manufacturingOrders),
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

export const manufacturingOrdersRelations = relations(manufacturingOrders, ({ one, many }) => ({
  salesOrder: one(salesOrders, {
    fields: [manufacturingOrders.salesOrderId],
    references: [salesOrders.id],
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
