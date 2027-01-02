export interface ErpUser {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  companyName: string;
  role: string;
  department: string;
  approvalStatus: 'approved' | 'pending' | 'rejected' | string;
  allowedModules: string[];
  workspaceOwnerId: number | null;
  sessionActiveCompanyId?: number | null;
  activeCompanyId?: number | null;
}

export type PreferenceTheme = 'light' | 'dark' | 'system';
export type PreferenceFontFamily =
  | 'Inter'
  | 'Roboto'
  | 'Poppins'
  | 'Arial'
  | 'System Default';
export type PreferenceFontSize = 'small' | 'normal' | 'large';
export type PreferenceTableDensity = 'compact' | 'comfortable';
export type PreferenceLanguage = 'id' | 'en';
export type PreferenceNumberFormat = 'id-ID' | 'en-US' | 'space';
export type PreferenceDateFormat = 'DD/MM/YYYY' | 'YYYY-MM-DD' | 'DD MMM YYYY';
export type PreferenceLandingPage =
  | 'home'
  | 'dashboard'
  | 'sales'
  | 'invoicing'
  | 'purchase'
  | 'inventory'
  | 'manufacturing'
  | 'quality'
  | 'shopfloor'
  | 'contacts'
  | 'settings';

export interface UserPreferences {
  userId?: number;
  theme: PreferenceTheme;
  fontFamily: PreferenceFontFamily;
  fontSize: PreferenceFontSize;
  defaultLandingPage: PreferenceLandingPage;
  tableDensity: PreferenceTableDensity;
  language: PreferenceLanguage;
  numberFormat: PreferenceNumberFormat;
  dateFormat: PreferenceDateFormat;
  updatedAt?: string | null;
}

export interface CompanyProfile {
  id: number;
  workspaceOwnerId: number | null;
  code: string;
  legalName: string;
  shortName: string;
  companyRole: 'manufacturer_maklon' | 'trading' | string;
  npwp: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  bpomFacilityCode: string | null;
  logoUrl: string | null;
  isActive: boolean;
}

export interface CompanyAccessInfo {
  id: number;
  code: string;
  legalName: string;
  shortName: string;
  companyRole: 'manufacturer_maklon' | 'trading' | string;
  npwp: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  bpomFacilityCode: string | null;
  logoUrl: string | null;
  isActive: boolean;
  role: string;
  department: string;
  approvalLevel: number;
  allowedModules: string[];
  allowedActions: Record<string, string[]>;
  canCrossCompanyFinance: boolean;
  isDefault: boolean;
}

export interface CompanyMatrixRow {
  id: number;
  userId: number;
  companyId: number;
  companyCode: string;
  companyShortName: string;
  role: string;
  department: string;
  approvalLevel: number;
  allowedModules: string[];
  allowedActions: Record<string, string[]>;
  canCrossCompanyFinance: boolean;
  isDefault: boolean;
  isActive: boolean;
}

export interface WarehouseInfo {
  id: number;
  companyId: number;
  code: string;
  name: string;
  address: string | null;
  isActive: boolean;
}

export interface WarehouseLocationInfo {
  id: number;
  warehouseId: number;
  companyId: number;
  code: string;
  name: string;
  locationType: string;
  isQuarantine: boolean;
  isActive: boolean;
}

export interface AuditLogEntry {
  id: number;
  companyId: number | null;
  userId: number | null;
  action: string;
  entityType: string;
  entityId: number | null;
  summary: string;
  beforeJson: string | null;
  afterJson: string | null;
  createdAt: string | null;
}

export interface RegisteredCompanyUser extends ErpUser {
  createdAt: string | null;
}

export interface Partner {
  id: number;
  userId: number;
  companyId?: number | null;
  isShared?: boolean;
  isTradingEntity?: boolean;
  linkedCompanyId?: number | null;
  name: string;
  partnerType: 'client' | 'supplier' | 'both' | string;
  phone: string | null;
  email: string | null;
  city: string | null;
  address?: string | null;
  npwp?: string | null;
  bpomRegPrefix: string | null;
  notes: string | null;
}

export interface Product {
  id: number;
  userId: number;
  companyId?: number | null;
  isShared?: boolean;
  ownerCompanyId?: number | null;
  sku: string;
  name: string;
  category: 'finished_good' | 'raw_material' | 'packaging' | string;
  ownership: 'factory' | 'client_consigned' | 'trading_owned' | string;
  ownerPartnerId: number | null;
  uom: string;
  unitCost: number;
  salePrice: number;
  minStock: string;
  requiresLot: boolean;
  productType?: 'goods' | 'service' | 'combo' | string;
  canSell?: boolean;
  canPurchase?: boolean;
  invoicePolicy?: 'ordered' | 'delivered' | string;
  trackInventory?: boolean;
  salesTaxRate?: number;
  purchaseTaxRate?: number;
  barcode?: string | null;
  tags?: string | null;
  internalNotes?: string | null;
  salesNotes?: string | null;
  purchaseNotes?: string | null;
  purchaseControlPolicy?: 'ordered' | 'received' | string;
  weight?: string;
  volume?: string;
  deliveryLeadDays?: number;
  receiptDescription?: string | null;
  deliveryDescription?: string | null;
  incomeAccount?: string | null;
  expenseAccount?: string | null;
  efakturCode?: string;
  isFavorite?: boolean;
  isActive?: boolean;
  qtyOnHand?: number;
  forecastedQty?: number;
  incomingQty?: number;
  outgoingQty?: number;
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

export interface StockLot {
  id: number;
  userId: number;
  companyId?: number | null;
  physicalCompanyId?: number | null;
  ownerCompanyId?: number | null;
  ownershipType?: string | null;
  stockStatus?: string | null;
  productId: number;
  lotNumber: string;
  warehouseLocation: string;
  ownerPartnerId: number | null;
  qtyOnHand: string;
  qtyReserved: string;
  expiryDate: string | null;
  qcStatus: string;
}

export interface Bom {
  id: number;
  userId: number;
  companyId?: number | null;
  isShared?: boolean;
  code: string;
  version?: string;
  versionStatus?: 'draft' | 'active' | 'archived' | string;
  isActive?: boolean;
  parentBomId?: number | null;
  activatedAt?: string | null;
  productId: number;
  clientId: number | null;
  batchSize: string;
  dosageForm: string;
  bpomStatus: string;
  bomType?: 'manufacture' | 'kit' | 'subcontract' | string;
  subcontractVendorId?: number | null;
  consumption?: 'flexible' | 'warning' | 'strict' | string;
  maklonFeePerUnit: number;
  notes: string | null;
}

export interface BomLine {
  id: number;
  userId: number;
  companyId?: number | null;
  bomId: number;
  componentId: number;
  qtyPerBatch: string;
  allowancePct?: string;
  supplySource: 'factory_stock' | 'client_provided' | 'trading_owned' | string;
  alternativeGroup?: string | null;
  notes?: string | null;
}

export interface SalesOrderLine {
  id: number;
  userId: number;
  companyId: number;
  salesOrderId: number;
  lineOrder: number;
  lineType: 'product' | 'section' | 'note' | string;
  productId: number | null;
  bomId: number | null;
  sourcePoLineId?: number | null;
  sourceRepairOrderId?: number | null;
  requiresManufacturing: boolean;
  description: string;
  uom: string;
  qtyOrdered: string;
  qtyInstructed?: string;
  qtyDelivered?: string;
  qtyInvoiced?: string;
  maklonFeePerUnit?: number;
  unitPrice: number;
  taxRate: number;
  subtotal: number;
  scheduleTargetDate?: string | null;
}

export interface SalesOrder {
  id: number;
  userId: number;
  companyId?: number | null;
  orderNumber: string;
  clientId: number;
  tradingCompanyId?: number | null;
  finalCustomerId?: number | null;
  tradingPoRef?: string | null;
  customerOrderRef?: string | null;
  sourceIntercompanyPoId?: number | null;
  sourceRepairOrderId?: number | null;
  soScope?: 'trading_customer_so' | 'shi_maklon_service' | string;
  planningStatus?: 'not_started' | 'ready_for_mo' | 'mo_created' | 'not_applicable' | string;
  productId: number | null;
  bomId: number | null;
  qtyOrdered: string;
  qtyDelivered?: string;
  qtyInvoiced?: string;
  unitPrice: number;
  dpPercent: number;
  dpPaid: boolean;
  totalAmount: number;
  state: 'draft' | 'confirmed' | 'locked' | 'in_production' | 'ready' | 'delivered' | 'delivered_unlocked' | 'invoiced' | 'invoiced_unlocked' | 'cancelled' | string;
  deliveryStatus?: 'nothing' | 'partial' | 'full' | string;
  invoiceStatus?: 'no' | 'to_invoice' | 'partial' | 'invoiced' | string;
  isLocked?: boolean;
  orderDate: string;
  commitmentDate: string;
  expiryDate?: string | null;
  paymentTerm?: string | null;
  shippingPolicy?: string | null;
  notes: string | null;
}

export interface DeliveryInstruction {
  id: number;
  companyId: number;
  diNumber: string;
  salesOrderId: number;
  tradingSalesOrderId?: number | null;
  tradingCompanyId?: number | null;
  customerId?: number | null;
  shippingAddress: string;
  recipientName?: string | null;
  recipientPhone?: string | null;
  requestedShipDate: string;
  status: 'draft' | 'sent_to_warehouse' | 'in_progress' | 'completed' | 'cancelled' | string;
  instructionNotes?: string | null;
  createdByUserId?: number | null;
  sentAt?: string | null;
  createdAt?: string | null;
}

export interface DeliveryInstructionLine {
  id: number;
  deliveryInstructionId: number;
  soLineId: number;
  productId: number;
  preferredLotId?: number | null;
  preferredBatchNumber?: string | null;
  qtyInstructed: string;
  qtyFulfilled: string;
}

export interface InternalWarehouseDo {
  id: number;
  companyId: number;
  ownerCompanyId?: number | null;
  doNumber: string;
  salesOrderId: number;
  tradingSalesOrderId?: number | null;
  deliveryInstructionId?: number | null;
  intercompanyTxId?: number | null;
  customerId?: number | null;
  shippingAddress?: string | null;
  status: 'draft' | 'picking' | 'ready' | 'done' | 'cancelled' | string;
  stockDeducted: boolean;
  scheduledDate: string;
  validatedByUserId?: number | null;
  validatedAt?: string | null;
  notes?: string | null;
  createdAt?: string | null;
}

export interface InternalWarehouseDoLine {
  id: number;
  internalDoId: number;
  soLineId?: number | null;
  diLineId?: number | null;
  productId: number;
  lotId?: number | null;
  batchNumber?: string | null;
  expiryDate?: string | null;
  warehouseLocation?: string | null;
  qtyPlanned: string;
  qtyIssuedActual: string;
}

export interface CustomerDeliveryOrder {
  id: number;
  companyId: number;
  suratJalanNumber: string;
  tradingSalesOrderId?: number | null;
  internalWarehouseDoId: number;
  customerId?: number | null;
  shippingAddress: string;
  carrierName?: string | null;
  driverName?: string | null;
  vehiclePlate?: string | null;
  trackingNumber?: string | null;
  trackingStatus: 'preparing' | 'dispatched' | 'in_transit' | 'delivered_to_customer' | 'cancelled' | string;
  stockImpact: 'none' | string;
  issuedByUserId?: number | null;
  issuedAt?: string | null;
  deliveredToCustomerAt?: string | null;
  notes?: string | null;
}

export interface CustomerDeliveryOrderLine {
  id: number;
  customerDoId: number;
  internalDoLineId?: number | null;
  productId: number;
  batchNumber?: string | null;
  qtyDelivered: string;
}

export interface ManufacturingOrder {
  id: number;
  userId: number;
  companyId?: number | null;
  ownerCompanyId?: number | null;
  moNumber: string;
  salesOrderId: number | null;
  salesOrderLineId?: number | null;
  splitSequence?: number;
  productId: number;
  bomId: number;
  bomVersionSnapshot?: string | null;
  bomBatchSizeSnapshot?: string | null;
  clientId: number;
  qtyToProduce: string;
  qtyProduced: string;
  rejectQty?: string;
  wasteQty?: string;
  yieldPercent?: string | null;
  batchLotNumber: string;
  expiryDate?: string | null;
  stage: 'draft' | 'material_check' | 'weighing_mixing' | 'filling_packaging' | 'qc_passed' | 'done' | 'cancelled' | string;
  state?: 'draft' | 'confirmed' | 'progress' | 'to_close' | 'done' | 'cancel' | string;
  materialStatus:
    | 'checking'
    | 'ready'
    | 'waiting_pr'
    | 'waiting_picking'
    | 'picked_waiting_production'
    | 'issued_to_production'
    | 'waiting_po'
    | 'waiting_client_material'
    | 'waiting_both'
    | string;
  qcNotes: string | null;
  planningNotes?: string | null;
  responsibleName?: string | null;
  scheduledDate: string;
  validatedByUserId?: number | null;
  validatedAt?: string | null;
  completedAt?: string | null;
  createdAt?: string | null;
  autoCreatedFromSo?: boolean;
  parentMoId?: number | null;
  backorderSequence?: number;
}

export interface MoMaterialMove {
  id: number;
  userId: number;
  companyId?: number | null;
  ownerCompanyId?: number | null;
  moId: number;
  componentId: number;
  supplySource: 'factory_stock' | 'client_provided' | 'trading_owned' | string;
  qtyRequired: string;
  qtyAvailable: string;
  qtyReserved?: string;
  qtyPicked?: string;
  qtyConsumed: string;
  qtyReturned?: string;
  lotId: number | null;
  status: 'ready' | 'shortage_pr' | 'shortage_po' | 'shortage_client' | 'picked' | 'consumed' | 'cancelled' | string;
}

export interface ComponentPickingRequest {
  id: number;
  companyId: number;
  pickNumber: string;
  salesOrderId: number | null;
  moId: number;
  ownerCompanyId: number | null;
  status:
    | 'waiting_warehouse'
    | 'partially_picked'
    | 'picked_by_warehouse'
    | 'received_by_production'
    | 'done'
    | 'cancelled'
    | string;
  pickedByUserId?: number | null;
  pickedAt?: string | null;
  productionReceivedByUserId?: number | null;
  productionReceivedAt?: string | null;
  validatedByUserId?: number | null;
  validatedAt?: string | null;
  notes?: string | null;
  createdAt?: string | null;
}

export interface ComponentPickingLine {
  id: number;
  pickingRequestId: number;
  componentId: number;
  lotId: number | null;
  lotNumber?: string | null;
  expiryDate?: string | null;
  fromLocation: string;
  toLocation: string;
  qtyRequested: string;
  qtyPickedActual: string;
  qtyReceivedProduction?: string;
}

export interface ProductionOutput {
  id: number;
  companyId: number;
  moId: number;
  operatorUserId?: number | null;
  leaderUserId?: number | null;
  actualQtyProduced: string;
  rejectQty: string;
  wasteQty?: string;
  yieldPercent?: string | null;
  batchLotNumber: string;
  expiryDate?: string | null;
  status: 'reported' | 'validated' | string;
  notes?: string | null;
  reportedAt?: string | null;
  validatedAt?: string | null;
}

export interface FgReceiptTransfer {
  id: number;
  companyId: number;
  ownerCompanyId: number;
  transferNumber: string;
  moId: number;
  productionOutputId?: number | null;
  productId: number;
  lotNumber: string;
  expiryDate?: string | null;
  fromLocation: string;
  toLocation: string;
  qtyExpected: string;
  actualQtyReceived: string;
  rejectQty?: string;
  status: 'pending_warehouse' | 'received' | string;
  createdByUserId?: number | null;
  receivedByUserId?: number | null;
  receivedAt?: string | null;
  notes?: string | null;
  createdAt?: string | null;
}

export interface PurchaseRequest {
  id: number;
  userId: number;
  companyId: number;
  prNumber: string;
  componentId: number;
  componentName: string;
  uom: string;
  requiredQty: string;
  availableQty: string;
  reservedQty: string;
  shortageQty: string;
  tradingOwnerId: number | null;
  buyerCompanyId?: number | null;
  physicalCompanyId?: number | null;
  salesOrderId: number | null;
  sourceMoId: number | null;
  requiredDate: string;
  approvalStatus:
    | 'draft'
    | 'pending_approval'
    | 'approved'
    | 'rejected'
    | 'consolidated'
    | 'converted_to_po'
    | 'cancelled'
    | string;
  consolidatedBatchId?: string | null;
  convertedPoId?: number | null;
  approvedByUserId?: number | null;
  approvedAt?: string | null;
  notes?: string | null;
  createdAt?: string | null;
}

export interface MaterialReturn {
  id: number;
  companyId: number;
  ownerCompanyId: number;
  returnNumber: string;
  moId: number;
  pickingRequestId?: number | null;
  fromLocation: string;
  toLocation: string;
  status: 'requested' | 'received_by_warehouse' | 'cancelled' | string;
  requestedByUserId?: number | null;
  receivedByUserId?: number | null;
  requestedAt?: string | null;
  receivedAt?: string | null;
  notes?: string | null;
  createdAt?: string | null;
}

export interface MaterialReturnLine {
  id: number;
  materialReturnId: number;
  componentId: number;
  lotId: number | null;
  lotNumber?: string | null;
  qtyReturned: string;
  conditionStatus: 'good' | 'damaged' | string;
  notes?: string | null;
}

export interface StockMove {
  id: number;
  companyId: number;
  physicalCompanyId: number;
  ownerCompanyId: number | null;
  productId: number;
  lotId: number | null;
  fromLocation: string;
  toLocation: string;
  qty: string;
  stockStatus: string;
  sourceDocType: string;
  sourceDocId: number | null;
  sourceDocNumber: string | null;
  actorUserId: number | null;
  notes: string | null;
  createdAt?: string | null;
}

export interface PurchaseOrderLine {
  id: number;
  userId: number;
  companyId: number;
  purchaseOrderId: number;
  lineOrder: number;
  productId: number | null;
  sourceSoLineId?: number | null;
  description: string;
  uom: string;
  qtyOrdered: string;
  unitCost: number;
  taxRate: number;
  subtotal: number;
  notes?: string | null;
}

export interface PurchaseOrder {
  id: number;
  userId: number;
  companyId?: number | null;
  createdByUserId?: number | null;
  buyerCompanyId?: number | null;
  ownerCompanyId?: number | null;
  physicalCompanyId?: number | null;
  createdByCompanyId?: number | null;
  poScope?: 'trading_procurement' | 'intercompany_maklon' | 'shi_operational' | string | null;
  intercompanyTargetCompanyId?: number | null;
  sourcePrIdsJson?: string | null;
  sourceSalesOrderId?: number | null;
  deliveryWarehouseId?: number | null;
  deliveryLocationCode?: string | null;
  shippingAddress?: string | null;
  vendorRef?: string | null;
  notes?: string | null;
  poNumber: string;
  supplierId: number;
  sourceMoId: number | null;
  productId: number | null;
  qty: string;
  unitCost: number;
  totalCost: number;
  state: 'rfq' | 'sent' | 'ordered' | 'received' | 'cancelled' | string;
  priority?: boolean;
  expectedDate: string;
  createdAt?: string | null;
}

export interface PoMessage {
  id: number;
  companyId: number;
  poId: number;
  userId: number | null;
  authorName?: string | null;
  authorEmail?: string | null;
  type: 'message' | 'note' | 'activity' | 'tracking' | 'attachment' | string;
  body: string;
  trackingJson?: string | null;
  createdAt?: string | null;
}

export interface IntercompanyTransaction {
  id: number;
  icNumber: string;
  sourceCompanyId: number;
  targetCompanyId: number;
  sourceDocType: string;
  sourceDocId: number;
  sourceDocNumber: string;
  targetDocType: string;
  targetDocId?: number | null;
  targetDocNumber?: string | null;
  amount: number;
  taxAmount?: number;
  currency?: string;
  status: string;
  createdAt?: string | null;
}

export interface ClientMaterialReceipt {
  id: number;
  userId: number;
  receiptNumber: string;
  clientId: number;
  sourceMoId: number | null;
  productId: number;
  qtyExpected: string;
  qtyReceived: string;
  lotNumber: string | null;
  expiryDate: string | null;
  state: 'waiting_client' | 'qc_checking' | 'received' | string;
}

export interface Invoice {
  id: number;
  userId: number;
  companyId?: number | null;
  buyerCompanyId?: number | null;
  physicalCompanyId?: number | null;
  shippingAddress?: string | null;
  invoiceScope?: string | null;
  invoiceNumber: string;
  moveType: 'out_invoice' | 'in_bill' | 'out_refund' | 'in_refund' | 'entry' | string;
  partnerId: number;
  salesOrderId: number | null;
  purchaseOrderId: number | null;
  internalWarehouseDoId?: number | null;
  customerDoId?: number | null;
  intercompanyTxId?: number | null;
  journalId?: number | null;
  journalEntryId?: number | null;
  reversalEntryId?: number | null;
  tradingPoRef?: string | null;
  description: string;
  amount: number;
  taxAmount?: number;
  amountPaid?: number;
  residualAmount?: number | null;
  state: 'draft' | 'posted' | 'paid' | 'cancelled' | string;
  dueDate: string;
  paymentTerm?: string | null;
  postedAt?: string | null;
  createdByUserId?: number | null;
  validatedByUserId?: number | null;
  createdAt?: string | null;
}

export interface InvoiceLine {
  id: number;
  companyId: number;
  invoiceId: number;
  lineOrder: number;
  productId?: number | null;
  soLineId?: number | null;
  poLineId?: number | null;
  internalDoLineId?: number | null;
  customerDoLineId?: number | null;
  description: string;
  uom: string;
  qty: string;
  unitPrice: number;
  taxRate: number;
  taxAmount: number;
  subtotal: number;
  createdAt?: string | null;
}

export interface AppSettings {
  id: number;
  userId: number;
  companyPhone: string | null;
  companyEmail: string | null;
  companyAddress: string | null;
  bpomFacilityCode: string | null;
  accentColor: string;
  uiDensity: 'compact' | 'comfortable' | string;
  showSalesSummary: boolean;
  visibleAppsJson: string;
  appLabelsJson: string;
  defaultTaxRate: number;
  defaultDpPercent: number;
  defaultLeadDays: number;
  autoTriggerMto: boolean;
  invoiceFooterNote: string | null;
}

export interface WorkspaceMember {
  id: number;
  userId: number;
  fullName: string;
  email: string;
  role: 'admin' | 'sales' | 'manufacturing' | 'warehouse' | 'accounting' | string;
  department: string;
  isActive: boolean;
  allowedModulesJson: string;
}

export interface ExternalIntegration {
  id: number;
  userId: number;
  name: string;
  category: 'webhook' | 'whatsapp' | 'bpom' | 'payment' | 'shipping' | 'custom_api' | string;
  baseUrl: string;
  httpMethod: 'GET' | 'POST' | 'PUT' | string;
  authType: 'none' | 'bearer_env' | 'header_env' | string;
  envVarName: string | null;
  envConfigured?: boolean;
  customHeaderName: string | null;
  customHeaderValue: string | null;
  triggerEvent: string;
  isActive: boolean;
  lastTestStatus: string | null;
  lastTestedAt: string | null;
}

export interface ChartAccount {
  id: number;
  userId: number;
  companyId?: number | null;
  code: string;
  name: string;
  accountType: string;
  allowReconcile: boolean;
}

export interface AccountingJournal {
  id: number;
  companyId: number;
  code: string;
  name: string;
  journalType: 'sales' | 'purchase' | 'bank' | 'cash' | 'general' | 'inventory' | string;
  defaultAccountId: number | null;
  isActive: boolean;
  createdAt?: string | null;
}

export interface TaxConfiguration {
  id: number;
  companyId: number;
  code: string;
  name: string;
  taxScope: 'sales' | 'purchase' | string;
  rate: string;
  taxAccountId: number | null;
  priceInclude?: boolean;
  isActive: boolean;
}

export interface FiscalPeriod {
  id: number;
  companyId: number;
  name: string;
  year: number;
  month: number;
  startDate: string;
  endDate: string;
  status: 'open' | 'locked' | 'closed' | string;
}

export interface BankAccountInfo {
  id: number;
  companyId: number;
  accountName: string;
  bankName: string;
  accountNumber: string;
  coaAccountId: number | null;
  journalId: number | null;
  isActive: boolean;
}

export interface CompanyAccountingConfig {
  id: number;
  companyId: number;
  arAccountId: number | null;
  arIntercompanyAccountId: number | null;
  apAccountId: number | null;
  apIntercompanyAccountId: number | null;
  salesRevenueAccountId: number | null;
  maklonRevenueAccountId: number | null;
  inventoryClearingAccountId: number | null;
  expenseDefaultAccountId: number | null;
  ppnOutAccountId: number | null;
  ppnInAccountId: number | null;
  bankDefaultAccountId: number | null;
  cashDefaultAccountId: number | null;
  cogsAccountId: number | null;
}

export interface CompanySequence {
  id: number;
  companyId: number;
  docType: string;
  prefix: string;
  fiscalYear: number;
  nextNumber: number;
  padding: number;
}

export interface JournalEntry {
  id: number;
  companyId: number;
  journalId: number | null;
  fiscalPeriodId: number | null;
  entryNumber: string;
  entryDate: string;
  ref: string | null;
  sourceDocType: string | null;
  sourceDocId: number | null;
  intercompanyTxId: number | null;
  state: 'draft' | 'posted' | 'reversed' | string;
  totalDebit: number;
  totalCredit: number;
  reversalOfId: number | null;
  notes: string | null;
  createdByUserId?: number | null;
  postedByUserId?: number | null;
  postedAt?: string | null;
  createdAt?: string | null;
}

export interface JournalItem {
  id: number;
  companyId: number;
  journalEntryId: number;
  accountId: number;
  partnerId: number | null;
  label: string;
  debit: number;
  credit: number;
  reconciled: boolean;
  entryDate?: string | null;
  currency?: string;
  reconcileRef?: string | null;
}

export interface AccountingPayment {
  id: number;
  companyId: number;
  paymentNumber: string;
  paymentType: 'inbound' | 'outbound' | string;
  paymentMethod: 'bank' | 'cash' | 'transfer' | 'giro' | string;
  partnerId: number | null;
  journalId: number | null;
  coaAccountId: number | null;
  invoiceId: number | null;
  amount: number;
  paymentDate: string;
  reference: string | null;
  notes?: string | null;
  intercompanyTxId: number | null;
  journalEntryId: number | null;
  state: 'posted' | 'reversed' | string;
  reversedAt?: string | null;
  createdByUserId?: number | null;
  createdAt?: string | null;
}

export interface QualityControlPoint {
  id: number;
  code: string;
  title: string;
  operationType: 'receipts' | 'manufacturing' | 'deliveries' | string;
  productId: number | null;
  testType: 'pass_fail' | 'measure' | 'instructions' | string;
  teamName: string;
  measureNorm: number | null;
  toleranceMin: number | null;
  toleranceMax: number | null;
  uom: string;
  frequencyType: 'all' | 'random' | 'periodic' | string;
  frequencyPct: number;
  instructions: string;
  isActive: boolean;
}

export interface QualityCheck {
  id: number;
  reference: string;
  title: string;
  controlPointId: number | null;
  productId: number;
  lotId: number | null;
  moId: number | null;
  poId: number | null;
  soId: number | null;
  cmrId: number | null;
  sourceDoc: string;
  operationType: 'receipts' | 'manufacturing' | 'deliveries' | string;
  testType: 'pass_fail' | 'measure' | 'instructions' | string;
  teamName: string;
  responsible: string;
  state: 'todo' | 'passed' | 'failed' | string;
  measureValue: number | null;
  toleranceMin: number | null;
  toleranceMax: number | null;
  uom: string;
  notes: string;
  checkedAt: string | null;
  createdAt: string;
}

export interface QualityAlert {
  id: number;
  reference: string;
  title: string;
  checkId: number | null;
  productId: number;
  lotId: number | null;
  sourceDoc: string;
  teamName: string;
  responsible: string;
  reason: string;
  priority: 1 | 2 | 3;
  stage: 'new' | 'confirmed' | 'progress' | 'solved' | string;
  tags: string[];
  rootCause: string;
  correctiveAction: string;
  createdAt: string;
}

export interface QualityTeam {
  id: string;
  name: string;
  email: string;
  active: boolean;
}

export interface QualityTag {
  id: string;
  name: string;
  color: string;
}

export interface QualityReason {
  id: string;
  name: string;
  category: string;
}

export interface QualityConfig {
  teams: QualityTeam[];
  tags: QualityTag[];
  reasons: QualityReason[];
}

export interface QualityBundle {
  controlPoints: QualityControlPoint[];
  checks: QualityCheck[];
  alerts: QualityAlert[];
  config: QualityConfig;
}

export interface GoodsReceipt {
  id: number;
  companyId: number;
  ownerCompanyId?: number | null;
  poId: number;
  supplierId: number;
  grNumber: string;
  vendorDeliveryNote?: string | null;
  receivedDate: string;
  warehouseId?: number | null;
  locationCode: string;
  status: 'draft' | 'quarantined' | 'qc_pending' | 'qc_in_progress' | 'completed' | 'rejected' | string;
  receivedByUserId?: number | null;
  notes?: string | null;
  createdAt?: string | null;
}

export interface GoodsReceiptLine {
  id: number;
  goodsReceiptId: number;
  poLineId?: number | null;
  productId: number;
  lotId?: number | null;
  lotNumber: string;
  expiryDate?: string | null;
  qtyOrderedRef: string;
  qtyReceived: string;
  uom: string;
  notes?: string | null;
}

export interface QcInspectionRecord {
  id: number;
  companyId: number;
  ownerCompanyId?: number | null;
  inspectionNumber: string;
  qcStage: 'incoming' | 'ipc' | string;
  productId: number;
  lotId?: number | null;
  poId?: number | null;
  cmrId?: number | null;
  grId?: number | null;
  grLineId?: number | null;
  decision: 'pending' | 'passed_full' | 'passed_partial' | 'rejected_full' | 'conditional_sort' | string;
  workflowStatus: 'pending' | 'sorting_requested' | 'sorted_by_warehouse' | 'finalized' | 'stock_validated' | string;
  decisionLocked: boolean;
  qtyInspected: string;
  qtyPassed: string;
  qtyRejected: string;
  inspectorUserId?: number | null;
  notes?: string | null;
  conditionalNotes?: string | null;
  inspectedAt?: string | null;
  stockValidatedByUserId?: number | null;
  stockValidatedAt?: string | null;
  createdAt?: string | null;
}

export interface QcSortingRecord {
  id: number;
  companyId: number;
  ownerCompanyId?: number | null;
  sortNumber: string;
  qcInspectionId: number;
  grId?: number | null;
  grLineId?: number | null;
  lotId?: number | null;
  productId: number;
  qtyToSort: string;
  qtyOk: string;
  qtyNg: string;
  status: 'requested' | 'sorted_by_warehouse' | 'qc_confirmed' | string;
  sortedByUserId?: number | null;
  sortedAt?: string | null;
  confirmedByQcUserId?: number | null;
  confirmedAt?: string | null;
  notes?: string | null;
  createdAt?: string | null;
}

export interface RejectRecord {
  id: number;
  companyId: number;
  ownerCompanyId?: number | null;
  rejectNumber: string;
  rejectSource: 'incoming' | 'production' | 'internal' | string;
  productId: number;
  lotId?: number | null;
  grId?: number | null;
  grLineId?: number | null;
  qcInspectionId?: number | null;
  moId?: number | null;
  supplierId?: number | null;
  locationCode: string;
  qtyRejected: string;
  qtyReturned: string;
  qtyRemaining: string;
  reason?: string | null;
  status: 'quarantined_reject' | 'open_for_return' | 'partially_returned' | 'returned_to_vendor' | 'scrapped' | string;
  validatedByUserId?: number | null;
  createdAt?: string | null;
}

export interface VendorReturn {
  id: number;
  companyId: number;
  buyerCompanyId?: number | null;
  ownerCompanyId?: number | null;
  returnNumber: string;
  poId: number;
  grId?: number | null;
  supplierId: number;
  status: 'waiting_purchasing' | 'contacted' | 'waiting_pickup' | 'partially_returned' | 'completed' | 'cancelled' | string;
  vendorContactNotes?: string | null;
  pickupScheduledDate?: string | null;
  handledByPurchasingUserId?: number | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface VendorReturnLine {
  id: number;
  vendorReturnId: number;
  rejectRecordId: number;
  productId: number;
  lotId?: number | null;
  qtyRejectedRef: string;
  qtyPlannedReturn: string;
  qtyPickedUp: string;
  lastPickupAt?: string | null;
  lastPickupByUserId?: number | null;
  notes?: string | null;
}

export interface Workcenter {
  id: number;
  userId: number;
  companyId: number;
  code: string;
  name: string;
  capacityPerHour: string;
  costPerHour: string;
  workingState: 'normal' | 'blocked' | 'done' | string;
  standard: string | null;
  isActive: boolean;
  createdAt?: string | null;
}

export interface BomOperation {
  id: number;
  userId: number;
  companyId: number;
  bomId: number;
  sequence: number;
  name: string;
  workcenterId: number;
  durationExpectedMin: string;
  notes?: string | null;
  createdAt?: string | null;
}

export interface MoWorkorder {
  id: number;
  userId: number;
  companyId: number;
  moId: number;
  bomOperationId?: number | null;
  sequence: number;
  name: string;
  workcenterId?: number | null;
  state: 'pending' | 'ready' | 'progress' | 'done' | 'cancel' | string;
  durationExpectedMin: string;
  durationRealMin: string;
  scheduledStart?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  operatorUserId?: number | null;
  blockedByWorkorderId?: number | null;
  notes?: string | null;
  createdAt?: string | null;
}

export interface BomByproduct {
  id: number;
  userId: number;
  companyId: number;
  bomId: number;
  productId: number;
  qtyPerBatch: string;
  costSharePct: string;
  notes?: string | null;
  createdAt?: string | null;
}

export interface BomChangeLogEntry {
  id: number;
  userId: number;
  companyId: number;
  bomId: number;
  changedByUserId?: number | null;
  changedByName?: string | null;
  changedAt: string;
  fieldName: string;
  oldValue?: string | null;
  newValue?: string | null;
  summary?: string | null;
}

export interface StockScrap {
  id: number;
  userId: number;
  companyId: number;
  scrapNumber: string;
  productId: number;
  lotId?: number | null;
  lotNumber?: string | null;
  moId?: number | null;
  qty: string;
  sourceLocation: string;
  scrapLocation: string;
  reason?: string | null;
  status: 'draft' | 'done' | 'cancel' | string;
  stockMoveId?: number | null;
  createdByUserId?: number | null;
  createdByName?: string | null;
  createdAt?: string | null;
  doneAt?: string | null;
}

export interface MoUnbuild {
  id: number;
  userId: number;
  companyId: number;
  unbuildNumber: string;
  moId?: number | null;
  productId: number;
  bomId?: number | null;
  lotId?: number | null;
  lotNumber?: string | null;
  qty: string;
  reason?: string | null;
  status: 'draft' | 'done' | 'cancel' | string;
  createdByUserId?: number | null;
  createdByName?: string | null;
  createdAt?: string | null;
  doneAt?: string | null;
}

export interface ReorderRule {
  id: number;
  userId: number;
  companyId: number;
  productId: number;
  minQty: string;
  maxQty: string;
  leadTimeDays: number;
  actionType: 'auto' | 'buy' | 'manufacture' | string;
  isActive: boolean;
  notes?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ErpWorkspace {
  user: ErpUser;
  activeCompany?: CompanyAccessInfo | null;
  companies?: CompanyAccessInfo[];
  selectedCompanyIds?: number[];
  loadedModules?: string[];
  loadedTables?: string[];
  allCompanies?: CompanyProfile[];
  userCompanyMatrix?: CompanyMatrixRow[];
  warehouses?: WarehouseInfo[];
  warehouseLocations?: WarehouseLocationInfo[];
  workcenters?: Workcenter[];
  bomOperations?: BomOperation[];
  bomByproducts?: BomByproduct[];
  bomChangeLogs?: BomChangeLogEntry[];
  moWorkorders?: MoWorkorder[];
  salesOrderLines?: SalesOrderLine[];
  purchaseOrderLines?: PurchaseOrderLine[];
  purchaseRequests?: PurchaseRequest[];
  componentPickingRequests?: ComponentPickingRequest[];
  componentPickingLines?: ComponentPickingLine[];
  productionOutputs?: ProductionOutput[];
  materialReturns?: MaterialReturn[];
  materialReturnLines?: MaterialReturnLine[];
  goodsReceipts?: GoodsReceipt[];
  goodsReceiptLines?: GoodsReceiptLine[];
  qcInspections?: QcInspectionRecord[];
  qcSortingRecords?: QcSortingRecord[];
  rejectRecords?: RejectRecord[];
  vendorReturns?: VendorReturn[];
  vendorReturnLines?: VendorReturnLine[];
  deliveryInstructions?: DeliveryInstruction[];
  deliveryInstructionLines?: DeliveryInstructionLine[];
  internalWarehouseDos?: InternalWarehouseDo[];
  internalWarehouseDoLines?: InternalWarehouseDoLine[];
  customerDeliveryOrders?: CustomerDeliveryOrder[];
  customerDeliveryOrderLines?: CustomerDeliveryOrderLine[];
  stockMoves?: StockMove[];
  stockScraps?: StockScrap[];
  moUnbuilds?: MoUnbuild[];
  reorderRules?: ReorderRule[];
  fgReceiptTransfers?: FgReceiptTransfer[];
  intercompanyTransactions?: IntercompanyTransaction[];
  auditLogs?: AuditLogEntry[];
  multiCompanySchemaReady?: boolean;
  multiCompanyNotice?: string | null;
  partners: Partner[];
  products: Product[];
  stockLots: StockLot[];
  boms: Bom[];
  bomLines: BomLine[];
  salesOrders: SalesOrder[];
  manufacturingOrders: ManufacturingOrder[];
  moMaterialMoves: MoMaterialMove[];
  purchaseOrders: PurchaseOrder[];
  clientMaterialReceipts: ClientMaterialReceipt[];
  invoices: Invoice[];
  invoiceLines?: InvoiceLine[];
  accounts: ChartAccount[];
  journals?: AccountingJournal[];
  taxConfigurations?: TaxConfiguration[];
  fiscalPeriods?: FiscalPeriod[];
  bankAccounts?: BankAccountInfo[];
  accountingConfig?: CompanyAccountingConfig | null;
  journalEntries?: JournalEntry[];
  journalItems?: JournalItem[];
  payments?: AccountingPayment[];
  appSettings: AppSettings;
  userPreferences?: UserPreferences;
  workspaceMembers: WorkspaceMember[];
  registeredUsers: RegisteredCompanyUser[];
  externalIntegrations: ExternalIntegration[];
  quality?: QualityBundle;
}

export type ModuleKey =
  | 'overview'
  | 'sales'
  | 'manufacturing'
  | 'bom'
  | 'inventory'
  | 'procurement'
  | 'accounting'
  | 'partners';
