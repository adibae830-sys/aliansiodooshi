import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  LayoutGrid,
  Loader2,
  LogOut,
  X,
} from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { ShiLoginScreen } from './components/ShiLoginScreen';
import { ShiPendingApprovalScreen } from './components/ShiPendingApprovalScreen';
import {
  apiDownloadBlob,
  apiRequest,
  apiUploadBinary,
  isDebugPerfEnabled,
  logDebugPerf,
} from './lib/api';
import { applyPreferencesToDocument } from './lib/preferencesTheme';
import {
  applyCompanyFaviconAsync,
  invalidateCompanyFaviconCache,
  isDarkBrowserTab,
  resetFaviconToDefault,
  setErpTabTitle,
  STATIC_SHI_FAVICON_ICON_SRC,
} from './lib/dynamicFavicon';
import { I18nProvider, translate, translateMenuText } from './lib/i18n';
import { translateApiError } from './lib/apiErrors';
import {
  CompanyProfile,
  CompanySequence,
  ErpWorkspace,
  PoMessage,
  PreferenceLandingPage,
  PreferenceLanguage,
  UserPreferences,
} from './types/erp';

const makeTranslator =
  (lang: PreferenceLanguage) =>
  (k: string, fb?: string | Record<string, string | number>, p?: Record<string, string | number>) =>
    translate(lang, k, fb, p);
import { OdooAppKey, OdooAppSwitcher } from './components/odoo/OdooAppSwitcher';
import {
  DashboardSummaryData,
  IntegrityCheckReport,
  OdooExecutiveDashboard,
} from './components/odoo/OdooExecutiveDashboard';
import { OdooSalesView, SalesSubMenu } from './components/odoo/OdooSalesView';
import {
  ManufacturingSubMenu,
  OdooManufacturingView,
} from './components/odoo/OdooManufacturingView';
import { OdooQualityView, QualitySubMenu } from './components/odoo/OdooQualityView';
import {
  OdooShopFloorView,
  ShopFloorSubMenu,
} from './components/odoo/OdooShopFloorView';
import {
  InventorySubMenu,
  OdooInventoryView,
} from './components/odoo/OdooInventoryView';
import {
  OdooPurchaseView,
  PurchaseSubMenu,
} from './components/odoo/OdooPurchaseView';
import {
  AccountingSubMenu,
  OdooAccountingView,
} from './components/odoo/OdooAccountingView';
import { OdooExpensesView } from './components/odoo/OdooExpensesView';
import {
  ExpensesSubMenu,
  getExpensePermissions,
} from './components/odoo/expenses/expenseTypes';
import { OdooRepairView } from './components/odoo/OdooRepairView';
import type {
  RepairPricelistRow,
  RepairSettingsPayload,
  RepairSubMenu,
} from './components/odoo/repair/repairTypes';
import { ContactsSubMenu, OdooContactsView } from './components/odoo/OdooContactsView';
import { OdooSettingsView, SettingsSubMenu } from './components/odoo/OdooSettingsView';
import { LandingPageOption } from './components/odoo/PersonalSettingsPanel';
import { ProductFormPayload } from './components/odoo/OdooProductFormSheet';
import { ErpModals, ModalKind } from './components/ErpModals';
import { ErpActionsProvider } from './context/ErpActionsContext';
import { SkeletonAppShell, SkeletonStat, SkeletonTable } from './components/ui/Skeleton';
import { OrbitLoadingPill } from './components/ui/OrbitLoadingPill';
import { CompanyLogoImg } from './components/ui/CompanyLogoImg';

const APP_TITLES: Record<OdooAppKey, string> = {
  home: 'Aplikasi',
  dashboard: 'Dashboard',
  sales: 'Sales',
  manufacturing: 'Manufaktur',
  quality: 'Kualitas',
  shopfloor: 'Shop Floor',
  inventory: 'Inventaris',
  purchase: 'Purchase',
  invoicing: 'Akuntansi',
  expenses: 'Biaya',
  repair: 'Repair',
  contacts: 'Kontak',
  settings: 'Pengaturan',
};

interface DropdownItem {
  key: string;
  label: string;
  section?: string;
}

interface TopMenuGroup {
  id: string;
  label: string;
  directKey?: string;
  items: DropdownItem[];
}

const MODULE_DROPDOWNS: Record<Exclude<OdooAppKey, 'home'>, TopMenuGroup[]> = {
  dashboard: [
    { id: 'dash_overview', label: 'Ringkasan Eksekutif', directKey: 'overview', items: [] },
    { id: 'dash_operational', label: 'Laporan Operasional', directKey: 'operational', items: [] },
    { id: 'dash_intercompany', label: 'Laporan Intercompany', directKey: 'intercompany', items: [] },
    { id: 'dash_integrity', label: 'Audit Integritas Data', directKey: 'integrity', items: [] },
  ],
  sales: [
    {
      id: 'sales_order',
      label: 'Order',
      items: [
        { key: 'quotations', label: 'Penawaran' },
        { key: 'orders', label: 'Order' },
        { key: 'sales_teams', label: 'Tim Penjualan' },
        { key: 'customers', label: 'Pelanggan' },
      ],
    },
    {
      id: 'sales_to_invoice',
      label: 'Untuk Difakturkan',
      items: [
        { key: 'to_invoice_orders', label: 'Order untuk Difakturkan' },
        { key: 'to_upsell_orders', label: 'Order untuk di-Upsell' },
      ],
    },
    {
      id: 'sales_product',
      label: 'Produk',
      items: [
        { key: 'products', label: 'Produk' },
        { key: 'product_variants', label: 'Varian Produk' },
        { key: 'pricelists', label: 'Daftar Harga' },
        { key: 'loyalty', label: 'Program Diskon & Loyalitas' },
      ],
    },
    {
      id: 'sales_report',
      label: 'Laporan',
      items: [
        { key: 'report_sales', label: 'Sales' },
        { key: 'report_salesperson', label: 'Salesperson' },
        { key: 'report_product', label: 'Produk' },
        { key: 'report_customer', label: 'Pelanggan' },
      ],
    },
    {
      id: 'sales_config',
      label: 'Konfigurasi',
      items: [
        { key: 'config_settings', label: 'Pengaturan' },
        { key: 'config_team', label: 'Tim Penjualan', section: 'Order Penjualan' },
        { key: 'config_tags', label: 'Tag', section: 'Order Penjualan' },
        { key: 'config_template', label: 'Template Penawaran', section: 'Order Penjualan' },
        { key: 'config_categories', label: 'Kategori Produk', section: 'Produk' },
        { key: 'config_attributes', label: 'Atribut', section: 'Produk' },
        { key: 'config_uom', label: 'Satuan Ukuran', section: 'Produk' },
        { key: 'config_payment', label: 'Termin Pembayaran', section: 'Penagihan' },
        { key: 'config_activity_types', label: 'Tipe Aktivitas', section: 'Aktivitas & Pengiriman' },
        { key: 'config_shipping', label: 'Metode Pengiriman', section: 'Aktivitas & Pengiriman' },
      ],
    },
  ],
  manufacturing: [
    {
      id: 'mrp_ops',
      label: 'Operasi',
      directKey: 'operations',
      items: [{ key: 'operations', label: 'Order Manufaktur' }],
    },
    {
      id: 'mrp_plan',
      label: 'Perencanaan',
      directKey: 'planning',
      items: [{ key: 'planning', label: 'Jadwal Produksi (PPIC)' }],
    },
    {
      id: 'mrp_prod',
      label: 'Produk',
      items: [
        { key: 'products', label: 'Produk & Bahan Baku' },
        { key: 'bom', label: 'Formula (BoM)' },
      ],
    },
    {
      id: 'mrp_rep',
      label: 'Laporan',
      directKey: 'reporting',
      items: [{ key: 'reporting', label: 'Laporan Produksi' }],
    },
    {
      id: 'mrp_cfg',
      label: 'Konfigurasi',
      directKey: 'config',
      items: [{ key: 'config', label: 'Workcenter & Pengaturan Produksi' }],
    },
  ],
  quality: [
    {
      id: 'qc_ov',
      label: 'Overview',
      directKey: 'overview',
      items: [{ key: 'overview', label: 'Gambaran Umum Kualitas' }],
    },
    {
      id: 'qc_ctrl',
      label: 'Quality Control',
      items: [
        { key: 'incoming_qc', label: 'QC Incoming & Sortir', section: 'Penerimaan Supplier' },
        { key: 'control_points', label: 'Titik Kontrol Kualitas' },
        { key: 'checks', label: 'Pemeriksaan Kualitas' },
        { key: 'alerts', label: 'Peringatan Kualitas' },
        { key: 'lot_qc', label: 'Status QC Lot & Karantina', section: 'Lab & Karantina' },
      ],
    },
    {
      id: 'qc_rep',
      label: 'Laporan',
      items: [
        { key: 'report_checks', label: 'Analisis Pemeriksaan' },
        { key: 'report_alerts', label: 'Analisis Peringatan Kualitas' },
      ],
    },
    {
      id: 'qc_cfg',
      label: 'Konfigurasi',
      items: [
        { key: 'config_teams', label: 'Tim Kualitas' },
        { key: 'config_tags', label: 'Tag Kualitas' },
        { key: 'config_reasons', label: 'Alasan Kegagalan' },
      ],
    },
  ],
  shopfloor: [
    {
      id: 'sf_wc',
      label: 'Workcenter',
      items: [
        { key: 'all', label: 'Semua Workcenter' },
        { key: 'weighing_mixing', label: 'Timbang & Ekstraksi' },
        { key: 'filling_packaging', label: 'Filling & Kemas' },
        { key: 'qc_passed', label: 'QC / CPOBAB' },
      ],
    },
  ],
  inventory: [
    {
      id: 'inv_ov',
      label: 'Overview',
      directKey: 'overview',
      items: [{ key: 'overview', label: 'Gambaran Umum Inventaris' }],
    },
    {
      id: 'inv_ops',
      label: 'Operasi',
      items: [
        { key: 'receipts', label: 'Penerimaan', section: 'Transfer' },
        { key: 'deliveries', label: 'Pengiriman', section: 'Transfer' },
        { key: 'manufacturing_ops', label: 'Manufaktur', section: 'Transfer' },
        { key: 'picking_fg', label: 'Antrean Picking & Terima FG', section: 'Transfer' },
        { key: 'qc_reject_warehouse', label: 'Karantina QC, Sortir & Reject', section: 'Transfer' },
        { key: 'physical_inventory', label: 'Inventaris Fisik', section: 'Penyesuaian' },
        { key: 'scrap', label: 'Pembuangan', section: 'Penyesuaian' },
        { key: 'replenishment', label: 'Replenishment', section: 'Pengadaan' },
        { key: 'lots', label: 'Referensi', section: 'Pengadaan' },
        { key: 'run_scheduler', label: 'Pengadaan: jalankan penjadwal', section: 'Pengadaan' },
      ],
    },
    {
      id: 'inv_prod',
      label: 'Produk',
      items: [{ key: 'products', label: 'Produk' }],
    },
    {
      id: 'inv_rep',
      label: 'Laporan',
      items: [
        { key: 'report_stock', label: 'Stok' },
        { key: 'report_locations', label: 'Stok per Lokasi' },
        { key: 'report_moves', label: 'Riwayat Pergerakan' },
        { key: 'report_move_analysis', label: 'Analisis Pergerakan' },
        { key: 'report_valuation', label: 'Penyesuaian Penilaian' },
        { key: 'report_performance', label: 'Performa' },
        { key: 'report_returns', label: 'Pengembalian' },
      ],
    },
    {
      id: 'inv_cfg',
      label: 'Konfigurasi',
      items: [
        { key: 'config_settings', label: 'Pengaturan' },
        { key: 'config_warehouses', label: 'Gudang', section: 'Manajemen Gudang' },
        { key: 'config_operation_types', label: 'Tipe operasi', section: 'Manajemen Gudang' },
        { key: 'config_categories', label: 'Kategori', section: 'Produk' },
        { key: 'config_barcodes', label: 'Tatanama Barcode', section: 'Produk' },
      ],
    },
  ],
  purchase: [
    {
      id: 'po_ord',
      label: 'Order',
      items: [
        { key: 'rfq', label: 'Permintaan Penawaran' },
        { key: 'po', label: 'Order Pembelian' },
        { key: 'vendors', label: 'Vendor' },
        { key: 'cmr', label: 'Titipan Bahan Klien', section: 'Maklon' },
        { key: 'pr_shortage', label: 'Purchase Request (Shortage MO)', section: 'Maklon' },
        { key: 'vendor_returns', label: 'Retur Vendor (Reject)', section: 'Maklon' },
      ],
    },
    {
      id: 'po_prod',
      label: 'Produk',
      items: [{ key: 'products', label: 'Produk' }],
    },
    {
      id: 'po_rep',
      label: 'Laporan',
      items: [{ key: 'reporting', label: 'Purchase' }],
    },
    {
      id: 'po_cfg',
      label: 'Konfigurasi',
      items: [
        { key: 'config_settings', label: 'Pengaturan' },
        { key: 'config_pricelists', label: 'Daftar Harga Vendor' },
        { key: 'config_categories', label: 'Kategori', section: 'Produk' },
      ],
    },
  ],
  invoicing: [
    {
      id: 'acc_dash',
      label: 'Dashboard',
      directKey: 'dashboard',
      items: [{ key: 'dashboard', label: 'Dashboard' }],
    },
    {
      id: 'acc_cust',
      label: 'Pelanggan',
      items: [
        { key: 'customer_invoices', label: 'Faktur' },
        { key: 'credit_notes', label: 'Nota Kredit' },
        { key: 'customer_payments', label: 'Pembayaran' },
        { key: 'customer_products', label: 'Produk' },
        { key: 'customers', label: 'Pelanggan' },
      ],
    },
    {
      id: 'acc_vend',
      label: 'Vendor',
      items: [
        { key: 'vendor_bills', label: 'Tagihan' },
        { key: 'vendor_refunds', label: 'Pengembalian' },
        { key: 'vendor_payments', label: 'Pembayaran' },
        { key: 'vendor_products', label: 'Produk' },
        { key: 'vendors', label: 'Vendor' },
      ],
    },
    {
      id: 'acc_acc',
      label: 'Akuntansi',
      items: [
        { key: 'journal_entries', label: 'Entri Jurnal', section: 'Transaksi' },
        { key: 'assets', label: 'Aktiva', section: 'Aset & Kewajiban' },
        { key: 'loans', label: 'Pinjaman', section: 'Aset & Kewajiban' },
        { key: 'reconciliation', label: 'Rekonsiliasi', section: 'Menutup' },
        { key: 'tax_return', label: 'SPT', section: 'Menutup' },
        { key: 'lock_dates', label: 'Kunci Tanggal...', section: 'Menutup' },
        { key: 'lock_entries', label: 'Amankan Entri', section: 'Menutup' },
      ],
    },
    {
      id: 'acc_rev',
      label: 'Tinjauan',
      items: [
        { key: 'journal_items', label: 'Item Jurnal', section: 'Kontrol' },
        { key: 'audit_trail', label: 'Audit Trail', section: 'Kontrol' },
        { key: 'audit_journals', label: 'Audit Jurnal', section: 'Kontrol' },
        { key: 'workpapers', label: 'File Kerja', section: 'Audit' },
        { key: 'inventory_valuation', label: 'Inventory Valuation', section: 'Stok Persediaan' },
        { key: 'deferred_revenues', label: 'Deferred Revenues', section: 'Entri Regulasi' },
        { key: 'deferred_expenses', label: 'Deferred Expenses', section: 'Entri Regulasi' },
        { key: 'bills_to_receive', label: 'Bills To Receive', section: 'Pembelian' },
        { key: 'billed_not_received', label: 'Ditagih Belum Diterima', section: 'Pembelian' },
        { key: 'invoices_to_issue', label: 'Faktur Untuk Diterbitkan', section: 'Penjualan' },
        { key: 'invoiced_not_delivered', label: 'Difaktur Belum Dikirim', section: 'Penjualan' },
      ],
    },
    {
      id: 'acc_rep',
      label: 'Laporan',
      items: [
        { key: 'balance_sheet', label: 'Neraca Keuangan', section: 'Laporan Statement' },
        { key: 'profit_loss', label: 'Laba dan Rugi', section: 'Laporan Statement' },
        { key: 'cash_flow', label: 'Laporan Alur Kas', section: 'Laporan Statement' },
        { key: 'depreciation', label: 'Jadwal Depresiasi', section: 'Laporan Statement' },
        { key: 'trial_balance', label: 'Neraca Saldo', section: 'Buku Besar' },
        { key: 'general_ledger', label: 'Buku Besar Umum', section: 'Buku Besar' },
        { key: 'partner_ledger', label: 'Buku Besar Mitra', section: 'Laporan Partner' },
        { key: 'aged_receivable_summary', label: 'Laporan Pelanggan', section: 'Laporan Partner' },
        { key: 'aged_receivable', label: 'Umur Piutang', section: 'Laporan Partner' },
        { key: 'aged_payable', label: 'Umur Utang Dagang', section: 'Laporan Partner' },
        { key: 'tax_report', label: 'Laporan Pajak', section: 'Pajak & Fiskal' },
        { key: 'fiscal_report', label: 'Laporan Fiskal', section: 'Pajak & Fiskal' },
        { key: 'invoice_analysis', label: 'Analisis Faktur', section: 'Manajemen' },
        { key: 'cash_flow_analysis', label: 'Analisis Arus Kas', section: 'Manajemen' },
        { key: 'analytic_report', label: 'Laporan Analitik', section: 'Manajemen' },
        { key: 'executive_summary', label: 'Ringkasan Eksekutif', section: 'Manajemen' },
        { key: 'loan_analysis', label: 'Analisis Pinjaman', section: 'Manajemen' },
      ],
    },
    {
      id: 'acc_cfg',
      label: 'Konfigurasi',
      items: [
        { key: 'config_settings', label: 'Pengaturan' },
        { key: 'config_online_payments', label: 'Online Payments' },
        { key: 'chart_of_accounts', label: 'Bagan Akun', section: 'Akuntansi' },
        { key: 'taxes', label: 'Pajak', section: 'Akuntansi' },
        { key: 'journals', label: 'Jurnal', section: 'Akuntansi' },
        { key: 'currencies', label: 'Mata Uang', section: 'Akuntansi' },
        { key: 'fiscal_positions', label: 'Posisi Fiskal', section: 'Akuntansi' },
        { key: 'multi_ledger', label: 'Multi-Ledger', section: 'Akuntansi' },
        { key: 'tax_groups', label: 'Tax Groups', section: 'Akuntansi' },
        { key: 'tax_units', label: 'Unit-Unit Pajak', section: 'Akuntansi' },
        { key: 'rounding', label: 'Metode Pembulatan', section: 'Akuntansi' },
        { key: 'account_tags', label: 'Tanda Akun', section: 'Akuntansi' },
        { key: 'accounting_reports', label: 'Laporan Akuntansi', section: 'Akuntansi' },
        { key: 'horizontal_groups', label: 'Grup Horizontal', section: 'Akuntansi' },
        { key: 'checks', label: 'Pemeriksaan', section: 'Akuntansi' },
        { key: 'fiscal_categories', label: 'Kategori Fiskal', section: 'Akuntansi' },
        { key: 'depreciation_models', label: 'Model Penyusutan', section: 'Akuntansi' },
        { key: 'spt_types', label: 'Tipe SPT', section: 'Akuntansi' },
        { key: 'invoice_followups', label: 'Pengingat Faktur', section: 'Akuntansi' },
        { key: 'budgets', label: 'Budget Keuangan', section: 'Akuntansi' },
        { key: 'online_sync', label: 'Sinkronisasi Online', section: 'Akuntansi' },
        { key: 'payment_terms', label: 'Termin Pembayaran', section: 'Penagihan' },
        { key: 'incoterms', label: 'Incoterm', section: 'Penagihan' },
        { key: 'product_categories', label: 'Kategori Produk', section: 'Penagihan' },
      ],
    },
  ],
  expenses: [
    {
      id: 'exp_my_group',
      label: 'Biaya Saya',
      items: [
        { key: 'my', label: 'Biaya Saya' },
        { key: 'my_reports', label: 'Laporan Saya' },
      ],
    },
    { id: 'exp_reports', label: 'Laporan Biaya', directKey: 'reports', items: [] },
    { id: 'exp_categories', label: 'Kategori Biaya', directKey: 'categories', items: [] },
    { id: 'exp_config', label: 'Konfigurasi', directKey: 'config', items: [] },
  ],
  repair: [
    { id: 'rep_orders', label: 'Repair Orders', directKey: 'orders', items: [] },
  ],
  contacts: [
    {
      id: 'ct_all',
      label: 'Kontak',
      items: [
        { key: 'all', label: 'Semua Kontak' },
        { key: 'clients', label: 'Klien Maklon' },
        { key: 'suppliers', label: 'Supplier Bahan' },
      ],
    },
  ],
  settings: [
    {
      id: 'set_cfg',
      label: 'Pengaturan',
      items: [
        { key: 'general', label: 'Pengaturan Umum' },
        { key: 'appearance', label: 'Tampilan & Modul' },
        { key: 'print_templates', label: 'Template Cetak Dokumen' },
        { key: 'personal', label: 'Personal Settings' },
      ],
    },
    {
      id: 'set_personal',
      label: 'Personal Settings',
      directKey: 'personal',
      items: [],
    },
    {
      id: 'set_usr',
      label: 'Pengguna & Perusahaan',
      items: [{ key: 'users', label: 'User & Akun Tim' }],
    },
    {
      id: 'set_api',
      label: 'Integrasi',
      items: [{ key: 'integrations', label: 'API Eksternal & Webhook' }],
    },
  ],
};

const DEFAULT_SUBMENU: Record<Exclude<OdooAppKey, 'home'>, string> = {
  dashboard: 'overview',
  sales: 'quotations',
  manufacturing: 'operations',
  quality: 'overview',
  shopfloor: 'all',
  inventory: 'overview',
  purchase: 'rfq',
  invoicing: 'dashboard',
  expenses: 'my',
  repair: 'orders',
  contacts: 'all',
  settings: 'general',
};

const MODULE_FIELDS: Record<OdooAppKey, Array<keyof ErpWorkspace>> = {
  home: ['registeredUsers'],
  dashboard: ['registeredUsers', 'allCompanies'],
  sales: [
    'partners',
    'products',
    'stockLots',
    'boms',
    'bomLines',
    'salesOrders',
    'salesOrderLines',
    'purchaseOrders',
    'purchaseOrderLines',
    'manufacturingOrders',
    'clientMaterialReceipts',
    'invoices',
    'invoiceLines',
    'accounts',
    'deliveryInstructions',
    'deliveryInstructionLines',
    'internalWarehouseDos',
    'internalWarehouseDoLines',
    'customerDeliveryOrders',
    'customerDeliveryOrderLines',
  ],
  purchase: [
    'partners',
    'products',
    'stockLots',
    'salesOrders',
    'salesOrderLines',
    'manufacturingOrders',
    'purchaseOrders',
    'purchaseOrderLines',
    'clientMaterialReceipts',
    'invoices',
    'accounts',
    'purchaseRequests',
    'warehouses',
    'warehouseLocations',
    'goodsReceipts',
    'rejectRecords',
    'vendorReturns',
    'vendorReturnLines',
  ],
  inventory: [
    'partners',
    'products',
    'stockLots',
    'boms',
    'bomLines',
    'salesOrders',
    'salesOrderLines',
    'manufacturingOrders',
    'moMaterialMoves',
    'purchaseOrders',
    'purchaseOrderLines',
    'clientMaterialReceipts',
    'accounts',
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
  ],
  manufacturing: [
    'partners',
    'products',
    'stockLots',
    'boms',
    'bomLines',
    'salesOrders',
    'salesOrderLines',
    'manufacturingOrders',
    'moMaterialMoves',
    'purchaseOrders',
    'purchaseOrderLines',
    'clientMaterialReceipts',
    'accounts',
    'purchaseRequests',
    'fgReceiptTransfers',
    'warehouses',
    'warehouseLocations',
    'componentPickingRequests',
    'componentPickingLines',
    'productionOutputs',
    'materialReturns',
    'materialReturnLines',
    'goodsReceipts',
    'goodsReceiptLines',
    'invoices',
    'invoiceLines',
    'deliveryInstructions',
    'deliveryInstructionLines',
    'internalWarehouseDos',
    'internalWarehouseDoLines',
    'customerDeliveryOrders',
    'customerDeliveryOrderLines',
    'auditLogs',
    'registeredUsers',
    'workspaceMembers',
    'workcenters',
    'bomOperations',
    'bomByproducts',
    'bomChangeLogs',
    'moWorkorders',
    'stockScraps',
    'moUnbuilds',
    'reorderRules',
  ],
  quality: [
    'partners',
    'products',
    'stockLots',
    'boms',
    'salesOrders',
    'manufacturingOrders',
    'purchaseOrders',
    'clientMaterialReceipts',
    'externalIntegrations',
    'quality',
    'goodsReceipts',
    'goodsReceiptLines',
    'qcInspections',
    'qcSortingRecords',
  ],
  shopfloor: [
    'partners',
    'products',
    'boms',
    'bomLines',
    'manufacturingOrders',
    'moMaterialMoves',
    'componentPickingRequests',
    'productionOutputs',
    'workcenters',
    'bomOperations',
    'bomByproducts',
    'bomChangeLogs',
    'moWorkorders',
  ],
  invoicing: [
    'partners',
    'products',
    'stockLots',
    'salesOrders',
    'salesOrderLines',
    'purchaseOrders',
    'invoices',
    'invoiceLines',
    'accounts',
    'journals',
    'taxConfigurations',
    'fiscalPeriods',
    'bankAccounts',
    'accountingConfig',
    'journalEntries',
    'journalItems',
    'payments',
    'internalWarehouseDos',
    'internalWarehouseDoLines',
    'customerDeliveryOrders',
    'customerDeliveryOrderLines',
    'intercompanyTransactions',
  ],
  expenses: [
    'accounts',
    'journals',
    'taxConfigurations',
    'workspaceMembers',
    'registeredUsers',
  ],
  repair: ['registeredUsers'],
  contacts: ['partners'],
  settings: [
    'registeredUsers',
    'userCompanyMatrix',
    'workspaceMembers',
    'externalIntegrations',
    'auditLogs',
  ],
};

type WorkspaceTableKey = keyof ErpWorkspace;

type RefreshTarget =
  | OdooAppKey[]
  | 'all'
  | { tables: readonly WorkspaceTableKey[]; modules?: never }
  | { modules: OdooAppKey[]; tables?: never };

const REFRESH_SETS = {
  mo: [
    'manufacturingOrders',
    'moMaterialMoves',
    'moWorkorders',
    'componentPickingRequests',
    'productionOutputs',
    'fgReceiptTransfers',
    'stockLots',
  ] as readonly WorkspaceTableKey[],
  moWithPickLines: [
    'manufacturingOrders',
    'moMaterialMoves',
    'moWorkorders',
    'componentPickingRequests',
    'componentPickingLines',
    'productionOutputs',
    'fgReceiptTransfers',
    'stockLots',
  ] as readonly WorkspaceTableKey[],
  moWithPr: [
    'manufacturingOrders',
    'moMaterialMoves',
    'moWorkorders',
    'componentPickingRequests',
    'productionOutputs',
    'fgReceiptTransfers',
    'stockLots',
    'purchaseRequests',
  ] as readonly WorkspaceTableKey[],
  moValidate: [
    'manufacturingOrders',
    'moMaterialMoves',
    'moWorkorders',
    'componentPickingRequests',
    'productionOutputs',
    'fgReceiptTransfers',
    'stockLots',
    'stockMoves',
  ] as readonly WorkspaceTableKey[],
  moReturn: [
    'manufacturingOrders',
    'moMaterialMoves',
    'materialReturns',
    'materialReturnLines',
    'stockLots',
  ] as readonly WorkspaceTableKey[],
  moFromSo: [
    'manufacturingOrders',
    'moMaterialMoves',
    'moWorkorders',
    'componentPickingRequests',
    'purchaseRequests',
    'stockLots',
    'salesOrders',
    'salesOrderLines',
  ] as readonly WorkspaceTableKey[],
  bom: [
    'boms',
    'bomLines',
    'bomOperations',
    'bomByproducts',
    'bomChangeLogs',
  ] as readonly WorkspaceTableKey[],
  workcenter: ['workcenters'] as readonly WorkspaceTableKey[],
  sales: ['salesOrders', 'salesOrderLines'] as readonly WorkspaceTableKey[],
  salesWithPo: [
    'salesOrders',
    'salesOrderLines',
    'purchaseOrders',
    'purchaseOrderLines',
  ] as readonly WorkspaceTableKey[],
  purchaseOrder: [
    'purchaseOrders',
    'purchaseOrderLines',
    'purchaseRequests',
  ] as readonly WorkspaceTableKey[],
  purchaseBill: [
    'purchaseOrders',
    'purchaseOrderLines',
    'invoices',
    'invoiceLines',
  ] as readonly WorkspaceTableKey[],
  invoiceDraft: [
    'invoices',
    'invoiceLines',
    'salesOrders',
    'salesOrderLines',
  ] as readonly WorkspaceTableKey[],
  product: ['products', 'stockLots'] as readonly WorkspaceTableKey[],
  scheduler: [
    'reorderRules',
    'manufacturingOrders',
    'moMaterialMoves',
    'purchaseRequests',
    'stockLots',
  ] as readonly WorkspaceTableKey[],
  integrations: ['externalIntegrations'] as readonly WorkspaceTableKey[],
} as const;

const REFRESH_COALESCE_MS = 300;

function extractMoRecordsFromResponse(payload: unknown): ErpWorkspace['manufacturingOrders'] {
  if (!payload || typeof payload !== 'object') return [];
  const obj = payload as Record<string, unknown>;
  const out: ErpWorkspace['manufacturingOrders'] = [];
  const pushIfMo = (candidate: unknown) => {
    if (
      candidate &&
      typeof candidate === 'object' &&
      typeof (candidate as { id?: unknown }).id === 'number' &&
      typeof (candidate as { moNumber?: unknown }).moNumber === 'string'
    ) {
      out.push(candidate as ErpWorkspace['manufacturingOrders'][number]);
    }
  };
  pushIfMo(obj);
  pushIfMo(obj.mo);
  pushIfMo(obj.manufacturingOrder);
  pushIfMo(obj.originalMo);
  pushIfMo(obj.backorderMo);
  if (Array.isArray(obj.mos)) {
    for (const item of obj.mos) pushIfMo(item);
  }
  if (Array.isArray(obj.createdMos)) {
    for (const item of obj.createdMos) pushIfMo(item);
  }
  return out;
}

function mergeWorkspaceSlice(
  prev: ErpWorkspace | null,
  next: ErpWorkspace,
  requestedModules: OdooAppKey[] | 'all',
  requestedTables?: readonly WorkspaceTableKey[]
): ErpWorkspace {
  const hasLoadedTables = Array.isArray(next.loadedTables) && next.loadedTables.length > 0;
  if (
    !prev ||
    (!hasLoadedTables &&
      (!requestedTables || requestedTables.length === 0) &&
      (requestedModules === 'all' || next.loadedModules?.includes('all')))
  ) {
    return next;
  }

  const merged: ErpWorkspace = {
    ...prev,
    user: next.user,
    activeCompany: next.activeCompany,
    companies: next.companies,
    selectedCompanyIds: next.selectedCompanyIds,
    allCompanies:
      next.allCompanies && next.allCompanies.length > 0 ? next.allCompanies : prev.allCompanies,
    appSettings: next.appSettings ?? prev.appSettings,
    userPreferences: next.userPreferences ?? prev.userPreferences,
    multiCompanySchemaReady: next.multiCompanySchemaReady,
    multiCompanyNotice: next.multiCompanyNotice,
  };

  if (hasLoadedTables || (requestedTables && requestedTables.length > 0)) {
    const fields = (hasLoadedTables ? next.loadedTables : requestedTables) || [];
    for (const rawField of fields) {
      const field = rawField as keyof ErpWorkspace;
      if (field === 'allCompanies' && (!next.allCompanies || next.allCompanies.length === 0)) {
        continue;
      }
      if (field === 'appSettings' && !next.appSettings) {
        continue;
      }
      (merged as unknown as Record<string, unknown>)[field] =
        (next as unknown as Record<string, unknown>)[field];
    }
    return merged;
  }

  for (const mod of requestedModules as OdooAppKey[]) {
    const fields = MODULE_FIELDS[mod] || [];
    for (const field of fields) {
      (merged as unknown as Record<string, unknown>)[field] =
        (next as unknown as Record<string, unknown>)[field];
    }
  }
  return merged;
}

function buildScopeKey(
  userId: number | null | undefined,
  companyId: number | null | undefined,
  selectedIds: number[]
): string {
  if (!userId) return '';
  const effectiveIds =
    selectedIds && selectedIds.length > 0
      ? selectedIds
      : companyId
        ? [companyId]
        : [];
  return `${userId}:${companyId ?? 0}:${effectiveIds.join(',')}`;
}

async function runBulkConcurrent<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<unknown>
) {
  for (let i = 0; i < items.length; i += concurrency) {
    await Promise.all(items.slice(i, i + concurrency).map((item) => worker(item)));
  }
}

export default function App() {
  const {
    user,
    activeCompany: authActiveCompany,
    companies: authCompanies,
    selectedCompanyIds,
    preferences,
    loading: authLoading,
    logout,
    getToken,
    switchCompany,
    toggleSelectedCompany,
    setSelectedCompanies,
    selectAllCompanies,
    refreshSession,
    updateUserPreferences,
    resetUserPreferences,
  } = useAuth();
  const [activeApp, setActiveApp] = useState<OdooAppKey>('home');
  const [lastApp, setLastApp] = useState<OdooAppKey>('sales');
  const [subMenuMap, setSubMenuMap] = useState<Record<Exclude<OdooAppKey, 'home'>, string>>(
    DEFAULT_SUBMENU
  );
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [companyMenuOpen, setCompanyMenuOpen] = useState(false);
  const [switchingCompanyId, setSwitchingCompanyId] = useState<number | null>(null);
  const [jumpMoId, setJumpMoId] = useState<number | null>(null);
  const [jumpSoId, setJumpSoId] = useState<number | null>(null);
  const [jumpPoId, setJumpPoId] = useState<number | null>(null);
  const [jumpInvoiceId, setJumpInvoiceId] = useState<number | null>(null);
  const [jumpRepairId, setJumpRepairId] = useState<number | null>(null);
  const [jumpInventoryMoId, setJumpInventoryMoId] = useState<number | null>(null);
  const [jumpPurchaseMoId, setJumpPurchaseMoId] = useState<number | null>(null);
  const [jumpReceiptSearch, setJumpReceiptSearch] = useState<string | null>(null);
  const [jumpReceiptBackorder, setJumpReceiptBackorder] = useState(false);
  const [workspace, setWorkspace] = useState<ErpWorkspace | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [moduleLoading, setModuleLoading] = useState<Set<OdooAppKey>>(() => new Set());
  const [loadedModulesVersion, setLoadedModulesVersion] = useState(0);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [modal, setModal] = useState<ModalKind>(null);
  const [homeLogoFailed, setHomeLogoFailed] = useState(false);
  const [switcherLogoFailed, setSwitcherLogoFailed] = useState(false);
  const [previewPreferences, setPreviewPreferences] = useState<UserPreferences | null>(null);
  const navRef = useRef<HTMLDivElement | null>(null);
  const appliedLandingUserIdRef = useRef<number | null>(null);

  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      const el = document.activeElement;
      if (el instanceof HTMLInputElement && el.type === 'number' && el === e.target) {
        el.blur();
      }
    };
    document.addEventListener('wheel', handleWheel, { passive: true });
    return () => {
      document.removeEventListener('wheel', handleWheel);
    };
  }, []);

  const pendingRefreshRef = useRef<{
    timer: ReturnType<typeof setTimeout> | null;
    all: boolean;
    modules: Set<OdooAppKey>;
    tables: Set<WorkspaceTableKey>;
    lastTarget: RefreshTarget | null;
    queuedAt: number;
  }>({
    timer: null,
    all: false,
    modules: new Set(),
    tables: new Set(),
    lastTarget: null,
    queuedAt: 0,
  });

  const activePreferences = previewPreferences ?? preferences;

  useEffect(() => {
    const mq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const syncDom = () => {
      applyPreferencesToDocument(activePreferences, mq ? mq.matches : undefined);
    };
    syncDom();
    if (!mq || activePreferences.theme !== 'system') return;
    const handleMedia = () => syncDom();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleMedia);
      return () => mq.removeEventListener('change', handleMedia);
    }
    mq.addListener(handleMedia);
    return () => mq.removeListener(handleMedia);
  }, [activePreferences]);

  useEffect(() => {
    if (activeApp !== 'settings' || subMenuMap.settings !== 'personal') {
      setPreviewPreferences(null);
    }
  }, [activeApp, subMenuMap.settings]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDropdownId(null);
        setCompanyMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const effectiveUser = workspace?.user || user;
  const currentCompany = workspace?.activeCompany ?? authActiveCompany ?? null;

  useEffect(() => {
    setHomeLogoFailed(false);
    setSwitcherLogoFailed(false);
  }, [currentCompany?.id, currentCompany?.logoUrl]);

  // Keep prefersDarkTab listener before availableCompanies (moved effect below isAccountApproved)
  const [prefersDarkTab, setPrefersDarkTab] = useState<boolean>(() => isDarkBrowserTab());
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setPrefersDarkTab(mq.matches);
    setPrefersDarkTab(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);
  const availableCompanies =
    (workspace?.companies && workspace.companies.length > 0
      ? workspace.companies
      : authCompanies) || [];
  const activeSelectedCompanyIds =
    selectedCompanyIds.length > 0
      ? selectedCompanyIds
      : currentCompany
        ? [currentCompany.id]
        : [];
  const isAdminUser =
    effectiveUser?.role === 'admin' && effectiveUser?.approvalStatus === 'approved';
  const hasCompanySettingsAccess = Boolean(
    isAdminUser ||
      currentCompany?.role === 'admin' ||
      (currentCompany?.allowedModules ?? effectiveUser?.allowedModules ?? []).includes('settings')
  );
  const isAccountApproved =
    Boolean(user) &&
    user!.approvalStatus === 'approved' &&
    (user!.role === 'admin' ||
      (user!.allowedModules?.length ?? 0) > 0 ||
      (currentCompany?.allowedModules?.length ?? 0) > 0);

  // Dynamic tab title & company favicon (respects login state, active module, and dark tabs)
  const appAccentForFavicon = workspace?.appSettings?.accentColor || null;
  let customLabelsForTitle: Record<string, string> = {};
  try {
    customLabelsForTitle =
      JSON.parse(workspace?.appSettings?.appLabelsJson || '{}') || {};
  } catch {
    customLabelsForTitle = {};
  }
  const activeModuleTitleForTab =
    user && isAccountApproved && activeApp !== 'home'
      ? customLabelsForTitle[activeApp]?.trim() ||
        (activeApp === 'settings' && !hasCompanySettingsAccess
          ? translate(activePreferences.language, 'app.personalSettings')
          : translate(activePreferences.language, `app.${activeApp}`, APP_TITLES[activeApp]))
      : null;

  useEffect(() => {
    if (!user || !isAccountApproved) {
      setErpTabTitle({ isLoggedIn: false });
      resetFaviconToDefault();
      return;
    }

    const shortLabel =
      currentCompany?.shortName ||
      currentCompany?.code ||
      currentCompany?.legalName ||
      workspace?.user?.companyName ||
      '';

    setErpTabTitle({
      isLoggedIn: true,
      companyShortName: shortLabel,
      moduleLabel: activeModuleTitleForTab,
    });

    if (currentCompany) {
      applyCompanyFaviconAsync(
        {
          id: currentCompany.id,
          code: currentCompany.code,
          shortName: currentCompany.shortName,
          legalName: currentCompany.legalName,
          companyRole: currentCompany.companyRole,
          logoUrl: currentCompany.logoUrl,
          accentColor: appAccentForFavicon,
        },
        prefersDarkTab
      );
    } else {
      resetFaviconToDefault();
    }
  }, [
    user,
    isAccountApproved,
    currentCompany?.id,
    currentCompany?.code,
    currentCompany?.shortName,
    currentCompany?.legalName,
    currentCompany?.companyRole,
    currentCompany?.logoUrl,
    workspace?.user?.companyName,
    appAccentForFavicon,
    activeModuleTitleForTab,
    prefersDarkTab,
  ]);

  const canAccessApp = useCallback(
    (app: OdooAppKey): boolean => {
      if (app === 'home') return true;
      if (!effectiveUser || effectiveUser.approvalStatus !== 'approved') return false;
      if (app === 'settings') return true;
      if (
        currentCompany?.companyRole === 'trading' &&
        ['manufacturing', 'quality', 'shopfloor'].includes(app)
      ) {
        return false;
      }
      if (effectiveUser.role === 'admin' || currentCompany?.role === 'admin') return true;
      if (app === 'dashboard') {
        const acts = currentCompany?.allowedActions;
        const allowedMods =
          currentCompany?.allowedModules ?? effectiveUser.allowedModules ?? [];
        if (acts && Object.prototype.hasOwnProperty.call(acts, 'dashboard')) {
          return (
            allowedMods.includes('dashboard') &&
            (acts.dashboard || []).includes('view')
          );
        }
        return true;
      }
      const allowedMods =
        currentCompany?.allowedModules ?? effectiveUser.allowedModules ?? [];
      return allowedMods.includes(app);
    },
    [effectiveUser, currentCompany]
  );

  const companyVisibleAppsSet = useMemo(() => {
    const defaults = [
      'dashboard',
      'sales',
      'invoicing',
      'expenses',
      'repair',
      'purchase',
      'inventory',
      'manufacturing',
      'quality',
      'shopfloor',
      'contacts',
      'settings',
    ];
    try {
      const raw = workspace?.appSettings?.visibleAppsJson;
      if (!raw) return new Set(defaults);
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return new Set(defaults);
      const cleaned = parsed.filter((k): k is string => typeof k === 'string');
      const hasDashOff = cleaned.includes('__dashboard_off');
      const hasExpOff = cleaned.includes('__expenses_off');
      const hasRepOff = cleaned.includes('__repair_off');
      const filtered = cleaned.filter(
        (k) => k !== '__dashboard_off' && k !== '__expenses_off' && k !== '__repair_off'
      );
      if (!hasDashOff && !filtered.includes('dashboard')) {
        filtered.unshift('dashboard');
      }
      if (!hasExpOff && !filtered.includes('expenses')) {
        filtered.push('expenses');
      }
      if (!hasRepOff && !filtered.includes('repair')) {
        filtered.push('repair');
      }
      if (!filtered.includes('settings')) filtered.push('settings');
      return new Set(filtered);
    } catch {
      return new Set(defaults);
    }
  }, [workspace?.appSettings?.visibleAppsJson]);

  const availableLandingPages = useMemo<LandingPageOption[]>(() => {
    let customLabels: Record<string, string> = {};
    try {
      customLabels = JSON.parse(workspace?.appSettings?.appLabelsJson || '{}') || {};
    } catch {
      customLabels = {};
    }
    const candidates: OdooAppKey[] = [
      'home',
      'dashboard',
      'sales',
      'invoicing',
      'expenses',
      'repair',
      'purchase',
      'inventory',
      'manufacturing',
      'quality',
      'shopfloor',
      'contacts',
      'settings',
    ];
    return candidates
      .filter((key) => {
        if (key === 'home') return true;
        if (!canAccessApp(key)) return false;
        if (key === 'settings') return true;
        return companyVisibleAppsSet.has(key);
      })
      .map((key) => ({
        key: key as PreferenceLandingPage,
        label:
          key === 'home'
            ? translate(activePreferences.language, 'app.homeLandingOption')
            : key === 'settings' && !hasCompanySettingsAccess
              ? translate(activePreferences.language, 'app.personalSettings')
              : customLabels[key]?.trim() ||
                translate(activePreferences.language, `app.${key}`, APP_TITLES[key]),
      }));
  }, [
    workspace?.appSettings?.appLabelsJson,
    canAccessApp,
    companyVisibleAppsSet,
    hasCompanySettingsAccess,
    activePreferences.language,
  ]);

  const selectApp = (app: OdooAppKey) => {
    if (!canAccessApp(app)) {
      showToast(
        'err',
        translate(activePreferences.language, 'toast.accessDeniedApp')
      );
      return;
    }
    if (app === 'settings' && !hasCompanySettingsAccess) {
      setSubMenuMap((prev) => ({ ...prev, settings: 'personal' }));
    }
    if (app !== 'home') {
      setLastApp(app);
    }
    setActiveApp(app);
    setOpenDropdownId(null);
    setJumpMoId(null);
    if (app !== 'inventory') setJumpInventoryMoId(null);
    if (app !== 'purchase') setJumpPurchaseMoId(null);
  };

  const setAppSubMenu = (app: Exclude<OdooAppKey, 'home'>, sub: string) => {
    setSubMenuMap((prev) => ({ ...prev, [app]: sub }));
    setOpenDropdownId(null);
    setJumpMoId(null);
    if (app === 'inventory' && sub !== 'picking_fg') setJumpInventoryMoId(null);
    if (app === 'purchase' && sub !== 'pr_shortage') setJumpPurchaseMoId(null);
  };

  const workspaceCacheRef = useRef<Map<string, ErpWorkspace>>(new Map());
  const loadedModulesByScopeRef = useRef<Map<string, Set<OdooAppKey>>>(new Map());
  const inFlightScopeModRef = useRef<Set<string>>(new Set());
  const fetchSeqRef = useRef(0);
  const activeAppRef = useRef<OdooAppKey>(activeApp);
  activeAppRef.current = activeApp;

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  const activeScopeKey =
    user && isAccountApproved
      ? buildScopeKey(
          user.id,
          authActiveCompany?.id ?? currentCompany?.id ?? null,
          activeSelectedCompanyIds
        )
      : '';

  const patchManufacturingOrders = useCallback(
    (payload: unknown) => {
      const incoming = extractMoRecordsFromResponse(payload);
      if (incoming.length === 0) return;
      const applyPatch = (prev: ErpWorkspace | null): ErpWorkspace | null => {
        if (!prev) return prev;
        const map = new Map<number, ErpWorkspace['manufacturingOrders'][number]>();
        for (const mo of incoming) {
          map.set(mo.id, mo);
        }
        const seen = new Set<number>();
        const updatedList = (prev.manufacturingOrders || []).map((existing) => {
          const replacement = map.get(existing.id);
          if (replacement) {
            seen.add(existing.id);
            return { ...existing, ...replacement };
          }
          return existing;
        });
        const newOnes = incoming.filter((m) => !seen.has(m.id));
        return {
          ...prev,
          manufacturingOrders: [...newOnes, ...updatedList],
        };
      };
      setWorkspace((prev) => {
        const next = applyPatch(prev);
        if (next && activeScopeKey) {
          workspaceCacheRef.current.set(activeScopeKey, next);
        }
        return next;
      });
    },
    [activeScopeKey]
  );

  const loadWorkspace = useCallback(
    async (options?: {
      modules?: OdooAppKey[] | 'all';
      tables?: readonly WorkspaceTableKey[];
      skipPrefs?: boolean;
      background?: boolean;
      targetScopeKey?: string;
      silent?: boolean;
      merge?: boolean;
      clearOtherScopes?: boolean;
      resetCurrentModules?: boolean;
    }) => {
      if (!user || !isAccountApproved) return;
      const scopeKey =
        options?.targetScopeKey ||
        buildScopeKey(
          user.id,
          authActiveCompany?.id ?? currentCompany?.id ?? null,
          activeSelectedCompanyIds
        );
      const useTables = Boolean(options?.tables && options.tables.length > 0);
      const mods: OdooAppKey[] | 'all' =
        options?.modules ?? [activeAppRef.current];
      const seq = ++fetchSeqRef.current;
      const trackedMods = useTables
        ? []
        : mods === 'all'
          ? (Object.keys(MODULE_FIELDS) as OdooAppKey[])
          : mods;
      const flightKeys = trackedMods.map((m) => `${scopeKey}:${m}`);
      flightKeys.forEach((k) => inFlightScopeModRef.current.add(k));

      if (options?.background) {
        setIsSyncing(true);
      } else {
        if (!options?.silent) {
          setLoadingData(true);
        }
        setFetchError(null);
      }
      try {
        const params = new URLSearchParams();
        if (useTables && options?.tables) {
          params.set('tables', options.tables.join(','));
        } else if (mods !== 'all') {
          params.set('modules', mods.join(','));
        }
        if (options?.skipPrefs) {
          params.set('skipPrefs', '1');
        }
        const qs = params.toString();
        const query = qs ? `?${qs}` : '';
        const data = await apiRequest<ErpWorkspace>(`/api/workspace${query}`, getToken);
        if (seq !== fetchSeqRef.current) return;

        if (options?.clearOtherScopes && !useTables) {
          const prevEntry = workspaceCacheRef.current.get(scopeKey);
          workspaceCacheRef.current.clear();
          loadedModulesByScopeRef.current.clear();
          setLoadedModulesVersion((v) => v + 1);
          if (prevEntry && !options.resetCurrentModules) {
            workspaceCacheRef.current.set(scopeKey, prevEntry);
          }
        } else if (options?.resetCurrentModules && !useTables) {
          loadedModulesByScopeRef.current.delete(scopeKey);
          setLoadedModulesVersion((v) => v + 1);
        }

        const responseScopeKey = buildScopeKey(
          user.id,
          data.activeCompany?.id ?? authActiveCompany?.id ?? null,
          data.selectedCompanyIds && data.selectedCompanyIds.length > 0
            ? data.selectedCompanyIds
            : activeSelectedCompanyIds
        );
        const effectiveScopeKey = responseScopeKey || scopeKey;

        const prevCached =
          options?.merge === false
            ? null
            : workspaceCacheRef.current.get(effectiveScopeKey) ?? null;
        const merged = mergeWorkspaceSlice(prevCached, data, mods, options?.tables);

        workspaceCacheRef.current.set(effectiveScopeKey, merged);
        if (!useTables) {
          const modSet =
            options?.resetCurrentModules || !loadedModulesByScopeRef.current.has(effectiveScopeKey)
              ? new Set<OdooAppKey>()
              : new Set(loadedModulesByScopeRef.current.get(effectiveScopeKey));
          if (mods === 'all') {
            (Object.keys(MODULE_FIELDS) as OdooAppKey[]).forEach((k) => modSet.add(k));
          } else {
            mods.forEach((k) => modSet.add(k));
          }
          loadedModulesByScopeRef.current.set(effectiveScopeKey, modSet);
          setLoadedModulesVersion((v) => v + 1);
        }

        setWorkspace(merged);
        if (options?.background) {
          setSyncError(null);
        }
      } catch (err: unknown) {
        if (seq !== fetchSeqRef.current) return;
        const msg =
          translateApiError(
            err,
            makeTranslator(activePreferences.language),
            translate(activePreferences.language, 'toast.loadErpErr')
          );
        if (options?.background) {
          setSyncError(msg);
        } else {
          setFetchError(msg);
        }
      } finally {
        flightKeys.forEach((k) => inFlightScopeModRef.current.delete(k));
        if (seq === fetchSeqRef.current) {
          if (options?.background) {
            setIsSyncing(false);
          } else if (!options?.silent) {
            setLoadingData(false);
          }
        }
      }
    },
    [user, isAccountApproved, getToken, authActiveCompany?.id, currentCompany?.id, activeSelectedCompanyIds]
  );

  const flushPendingRefresh = useCallback(() => {
    const pending = pendingRefreshRef.current;
    if (pending.timer) {
      clearTimeout(pending.timer);
      pending.timer = null;
    }
    const useAll = pending.all;
    const modsArr = Array.from(pending.modules);
    const tablesArr = Array.from(pending.tables);
    const debugPerf = isDebugPerfEnabled();
    const queuedAt = pending.queuedAt;
    pending.all = false;
    pending.modules.clear();
    pending.tables.clear();
    pending.queuedAt = 0;

    let options: Parameters<typeof loadWorkspace>[0];
    if (useAll) {
      options = {
        modules: 'all',
        skipPrefs: true,
        background: true,
        silent: true,
        merge: true,
        clearOtherScopes: true,
        resetCurrentModules: true,
      };
    } else if (modsArr.length > 0 && tablesArr.length > 0) {
      // Combine tables + expanded module fields into one narrow ?tables= request
      const unionTables = new Set<WorkspaceTableKey>(tablesArr);
      for (const m of modsArr) {
        for (const f of MODULE_FIELDS[m] || []) {
          unionTables.add(f);
        }
      }
      options = {
        tables: Array.from(unionTables),
        skipPrefs: true,
        background: true,
        silent: true,
        merge: true,
      };
    } else if (tablesArr.length > 0) {
      options = {
        tables: tablesArr,
        skipPrefs: true,
        background: true,
        silent: true,
        merge: true,
      };
    } else {
      options = {
        modules: modsArr.length > 0 ? modsArr : [activeAppRef.current],
        skipPrefs: true,
        background: true,
        silent: true,
        merge: true,
        clearOtherScopes: true,
        resetCurrentModules: true,
      };
    }

    const t0 = debugPerf ? performance.now() : 0;
    void loadWorkspace(options).finally(() => {
      if (debugPerf) {
        logDebugPerf('refreshAfterMutation', {
          tables: options.tables ?? undefined,
          modules: options.tables ? undefined : options.modules,
          refreshMs: Math.round((performance.now() - t0) * 10) / 10,
          waitMs: queuedAt ? Math.round((performance.now() - queuedAt) * 10) / 10 : undefined,
        });
      }
    });
  }, [loadWorkspace]);

  const refreshAfterMutation = useCallback(
    (target?: RefreshTarget) => {
      const pending = pendingRefreshRef.current;
      pending.lastTarget = target ?? [activeAppRef.current];
      if (!pending.queuedAt) {
        pending.queuedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
      }
      if (target === 'all') {
        pending.all = true;
      } else if (Array.isArray(target)) {
        if (target.length > 0) {
          target.forEach((m) => pending.modules.add(m));
        } else {
          pending.modules.add(activeAppRef.current);
        }
      } else if (target && 'tables' in target && target.tables) {
        target.tables.forEach((t) => pending.tables.add(t));
      } else if (target && 'modules' in target && target.modules) {
        target.modules.forEach((m) => pending.modules.add(m));
      } else {
        pending.modules.add(activeAppRef.current);
      }

      if (pending.timer) {
        clearTimeout(pending.timer);
      }
      pending.timer = setTimeout(() => {
        flushPendingRefresh();
      }, REFRESH_COALESCE_MS);
    },
    [flushPendingRefresh]
  );

  const retrySync = useCallback(() => {
    const last = pendingRefreshRef.current.lastTarget;
    if (last === 'all') {
      pendingRefreshRef.current.all = true;
    } else if (Array.isArray(last)) {
      last.forEach((m) => pendingRefreshRef.current.modules.add(m));
    } else if (last && 'tables' in last && last.tables) {
      last.tables.forEach((t) => pendingRefreshRef.current.tables.add(t));
    } else if (last && 'modules' in last && last.modules) {
      last.modules.forEach((m) => pendingRefreshRef.current.modules.add(m));
    } else {
      pendingRefreshRef.current.modules.add(activeAppRef.current);
    }
    flushPendingRefresh();
  }, [flushPendingRefresh]);

  useEffect(() => {
    const pending = pendingRefreshRef.current;
    return () => {
      if (pending.timer) {
        clearTimeout(pending.timer);
        pending.timer = null;
      }
    };
  }, []);

  useEffect(() => {
    if (user && isAccountApproved) {
      const initialScopeKey = buildScopeKey(
        user.id,
        authActiveCompany?.id ?? null,
        selectedCompanyIds
      );
      if (
        !workspaceCacheRef.current.has(initialScopeKey) &&
        fetchSeqRef.current === 0
      ) {
        void loadWorkspace({
          modules: [activeAppRef.current],
          targetScopeKey: initialScopeKey,
        });
      }
    } else {
      fetchSeqRef.current = 0;
      appliedLandingUserIdRef.current = null;
      setPreviewPreferences(null);
      workspaceCacheRef.current.clear();
      loadedModulesByScopeRef.current.clear();
      setModuleLoading(new Set());
      setLoadedModulesVersion((v) => v + 1);
      setWorkspace(null);
      setActiveApp('home');
    }
    // Intentionally triggered only on login/approval/logout transitions
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, isAccountApproved]);

  useEffect(() => {
    if (!user || !isAccountApproved || !workspace) return;
    if (appliedLandingUserIdRef.current === user.id) return;
    appliedLandingUserIdRef.current = user.id;

    const desired = preferences.defaultLandingPage || 'home';
    const isPermittedAndActive = availableLandingPages.some((opt) => opt.key === desired);
    if (isPermittedAndActive && desired !== 'home') {
      const targetApp = desired as OdooAppKey;
      if (targetApp === 'settings' && !hasCompanySettingsAccess) {
        setSubMenuMap((prev) => ({ ...prev, settings: 'personal' }));
      }
      setLastApp(targetApp);
      setActiveApp(targetApp);
    } else if (!isPermittedAndActive) {
      setActiveApp('home');
    }
  }, [
    user,
    isAccountApproved,
    workspace,
    preferences.defaultLandingPage,
    availableLandingPages,
    hasCompanySettingsAccess,
  ]);

  useEffect(() => {
    if (activeApp !== 'home' && !canAccessApp(activeApp)) {
      setActiveApp('home');
    }
  }, [activeApp, canAccessApp]);

  useEffect(() => {
    if (!user || !isAccountApproved || !workspace || !activeScopeKey) return;
    if (activeApp !== 'home' && !canAccessApp(activeApp)) return;
    const loadedSet = loadedModulesByScopeRef.current.get(activeScopeKey);
    if (
      loadedSet?.has(activeApp) ||
      inFlightScopeModRef.current.has(`${activeScopeKey}:${activeApp}`)
    ) {
      return;
    }
    const targetApp = activeApp;
    let cancelled = false;
    setModuleLoading((prev) => {
      if (prev.has(targetApp)) return prev;
      const next = new Set(prev);
      next.add(targetApp);
      return next;
    });
    void loadWorkspace({
      modules: [targetApp],
      targetScopeKey: activeScopeKey,
      silent: true,
      merge: true,
    }).finally(() => {
      if (!cancelled) {
        setModuleLoading((prev) => {
          if (!prev.has(targetApp)) return prev;
          const next = new Set(prev);
          next.delete(targetApp);
          return next;
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeApp, activeScopeKey, user, isAccountApproved, workspace, canAccessApp, loadWorkspace]);

  const isModuleLoading = useCallback(
    (mod: OdooAppKey): boolean => {
      if (!user || !isAccountApproved || !workspace || !activeScopeKey) return true;
      const loadedSet = loadedModulesByScopeRef.current.get(activeScopeKey);
      if (loadedSet?.has(mod)) return false;
      return moduleLoading.has(mod) || !loadedSet?.has(mod);
    },
    // loadedModulesVersion triggers re-evaluation when loadedModulesByScopeRef updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, isAccountApproved, workspace, activeScopeKey, moduleLoading, loadedModulesVersion]
  );

  const runAction = async (
    busyKey: string,
    fn: () => Promise<unknown>,
    successMsg: string,
    refreshTarget?: RefreshTarget,
    options?: {
      onSuccess?: (result: unknown) => void;
      rethrow?: boolean;
      silentSuccess?: boolean;
      silentError?: boolean;
    }
  ) => {
    setBusyId(busyKey);
    const debugPerf = isDebugPerfEnabled();
    try {
      const tMut0 = debugPerf ? performance.now() : 0;
      const result = await fn();
      const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
      if (options?.onSuccess) {
        options.onSuccess(result);
      }
      setBusyId(null);
      if (!options?.silentSuccess) {
        showToast('ok', successMsg);
      }
      refreshAfterMutation(refreshTarget);
      if (debugPerf) {
        logDebugPerf('action', {
          action: busyKey,
          mutationMs,
          refreshScheduled: true,
          refreshTarget: refreshTarget ?? [activeAppRef.current],
        });
      }
    } catch (err: unknown) {
      const msg = translateApiError(
        err,
        makeTranslator(activePreferences.language),
        translate(activePreferences.language, 'common.errorGeneric')
      );
      if (!options?.silentError) {
        showToast('err', msg);
      }
      if (options?.rethrow) {
        throw new Error(msg);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateProduct = async (payload: ProductFormPayload): Promise<number | void> => {
    setBusyId('save-product');
    const debugPerf = isDebugPerfEnabled();
    try {
      const tMut0 = debugPerf ? performance.now() : 0;
      const created = await apiRequest<{ id: number }>('/api/products', getToken, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
      setBusyId(null);
      showToast('ok', translate(activePreferences.language, 'toast.saveProductOk'));
      refreshAfterMutation({ tables: REFRESH_SETS.product });
      if (debugPerf) {
        logDebugPerf('action', {
          action: 'save-product',
          mutationMs,
          refreshScheduled: true,
          refreshTables: REFRESH_SETS.product,
        });
      }
      return created?.id;
    } catch (err: unknown) {
      showToast(
        'err',
        translateApiError(
          err,
          makeTranslator(activePreferences.language),
          translate(activePreferences.language, 'toast.saveProductErr')
        )
      );
      return undefined;
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateTradingSalesInvoiceDraft = async (payload: {
    customerDoId?: number | null;
    internalWarehouseDoId?: number | null;
    salesOrderId?: number | null;
    dueDate?: string;
    paymentTerm?: string;
    notes?: string;
  }): Promise<number | void> => {
    const keyId = payload.customerDoId || payload.internalWarehouseDoId || payload.salesOrderId || 'new';
    const busyKey = `draft-trd-inv-${keyId}`;
    setBusyId(busyKey);
    const debugPerf = isDebugPerfEnabled();
    try {
      const tMut0 = debugPerf ? performance.now() : 0;
      const res = await apiRequest<{ invoice?: { id: number; invoiceNumber: string } }>(
        '/api/invoices/trading-sales',
        getToken,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
      setBusyId(null);
      showToast(
        'ok',
        `Draft Faktur Penjualan Customer ${res?.invoice?.invoiceNumber || ''} dibuat (siap di-Posting Finance).`
      );
      refreshAfterMutation({ tables: REFRESH_SETS.invoiceDraft });
      if (debugPerf) {
        logDebugPerf('action', {
          action: busyKey,
          mutationMs,
          refreshScheduled: true,
          refreshTables: REFRESH_SETS.invoiceDraft,
        });
      }
      return res?.invoice?.id;
    } catch (err: unknown) {
      showToast(
        'err',
        translateApiError(
          err,
          makeTranslator(activePreferences.language),
          'Gagal membuat Draft Faktur Penjualan Customer.'
        )
      );
      return undefined;
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateShiServiceInvoiceDraft = async (payload: {
    internalWarehouseDoId?: number | null;
    salesOrderId?: number | null;
    dueDate?: string;
    paymentTerm?: string;
    notes?: string;
  }): Promise<number | void> => {
    const keyId = payload.internalWarehouseDoId || payload.salesOrderId || 'new';
    const busyKey = `draft-shi-inv-${keyId}`;
    setBusyId(busyKey);
    const debugPerf = isDebugPerfEnabled();
    try {
      const tMut0 = debugPerf ? performance.now() : 0;
      const res = await apiRequest<{ invoice?: { id: number; invoiceNumber: string } }>(
        '/api/invoices/shi-service',
        getToken,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
      setBusyId(null);
      showToast(
        'ok',
        `Draft Invoice Jasa Maklon ${res?.invoice?.invoiceNumber || ''} dibuat ke Trading.`
      );
      refreshAfterMutation({ tables: REFRESH_SETS.invoiceDraft });
      if (debugPerf) {
        logDebugPerf('action', {
          action: busyKey,
          mutationMs,
          refreshScheduled: true,
          refreshTables: REFRESH_SETS.invoiceDraft,
        });
      }
      return res?.invoice?.id;
    } catch (err: unknown) {
      showToast(
        'err',
        translateApiError(
          err,
          makeTranslator(activePreferences.language),
          'Gagal membuat Draft Invoice Jasa Maklon SHI.'
        )
      );
      return undefined;
    } finally {
      setBusyId(null);
    }
  };

  const switchToScope = async (
    nextCompanyId: number | null | undefined,
    nextSelectedIds: number[],
    nextCompanyRole?: string | null
  ) => {
    const resolvedApp: OdooAppKey =
      nextCompanyRole === 'trading' &&
      ['manufacturing', 'quality', 'shopfloor'].includes(activeAppRef.current)
        ? 'home'
        : activeAppRef.current;
    if (resolvedApp !== activeAppRef.current) {
      setActiveApp(resolvedApp);
    }
    setJumpMoId(null);
    setJumpInventoryMoId(null);
    setJumpPurchaseMoId(null);
    const targetScopeKey = buildScopeKey(user?.id, nextCompanyId, nextSelectedIds);
    const cached = workspaceCacheRef.current.get(targetScopeKey);
    if (cached) {
      setWorkspace(cached);
      const loadedSet = loadedModulesByScopeRef.current.get(targetScopeKey);
      if (loadedSet?.has(resolvedApp)) {
        void loadWorkspace({
          modules: [resolvedApp],
          targetScopeKey,
          silent: true,
          merge: true,
        });
        return;
      }
    }
    await loadWorkspace({
      modules: [resolvedApp],
      targetScopeKey,
      silent: Boolean(cached),
      merge: true,
    });
  };

  const handleSwitchCompany = async (companyId: number) => {
    setCompanyMenuOpen(false);
    if (companyId === currentCompany?.id) return;
    setSwitchingCompanyId(companyId);
    setBusyId('switch-company');
    setOpenDropdownId(null);
    setModal(null);
    try {
      const nextCo = await switchCompany(companyId);
      const prevSelected = activeSelectedCompanyIds;
      const nextSelected =
        prevSelected.length <= 1
          ? [companyId]
          : prevSelected.includes(companyId)
            ? prevSelected
            : availableCompanies
                .map((c) => c.id)
                .filter((id) => id === companyId || prevSelected.includes(id));
      await switchToScope(companyId, nextSelected, nextCo?.companyRole);
      showToast(
        'ok',
        translate(activePreferences.language, 'toast.switchedCompany', {
          name: nextCo?.legalName || nextCo?.shortName || 'ERP',
        })
      );
    } catch (err: unknown) {
      showToast(
        'err',
        translateApiError(
          err,
          makeTranslator(activePreferences.language),
          translate(activePreferences.language, 'toast.switchCompanyErr')
        )
      );
    } finally {
      setSwitchingCompanyId(null);
      setBusyId(null);
    }
  };

  const handleToggleSelectedCompany = async (companyId: number) => {
    if (
      activeSelectedCompanyIds.includes(companyId) &&
      activeSelectedCompanyIds.length <= 1
    ) {
      showToast('err', translate(activePreferences.language, 'toast.atLeastOneCompany'));
      return;
    }
    setBusyId('switch-company');
    try {
      const nextSelected = await toggleSelectedCompany(companyId);
      const nextCompanyId =
        currentCompany?.id === companyId && !nextSelected.includes(companyId)
          ? nextSelected[0] ?? currentCompany?.id
          : currentCompany?.id;
      const nextCoObj = availableCompanies.find((c) => c.id === nextCompanyId);
      await switchToScope(nextCompanyId, nextSelected, nextCoObj?.companyRole ?? currentCompany?.companyRole);
    } catch (err: unknown) {
      showToast(
        'err',
        translateApiError(
          err,
          makeTranslator(activePreferences.language),
          translate(activePreferences.language, 'toast.switchCompanyErr')
        )
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSelectAllCompanies = async () => {
    setBusyId('switch-company');
    try {
      const nextSelected = selectAllCompanies();
      await switchToScope(currentCompany?.id, nextSelected, currentCompany?.companyRole);
      showToast(
        'ok',
        translate(activePreferences.language, 'toast.selectedAllCompanies', {
          count: availableCompanies.length,
        })
      );
    } catch (err: unknown) {
      showToast(
        'err',
        translateApiError(
          err,
          makeTranslator(activePreferences.language),
          'Gagal memilih semua perusahaan.'
        )
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleResetSingleCompany = async () => {
    if (!currentCompany) return;
    setBusyId('switch-company');
    try {
      const nextSelected = setSelectedCompanies([currentCompany.id]);
      await switchToScope(currentCompany.id, nextSelected, currentCompany.companyRole);
    } catch (err: unknown) {
      showToast(
        'err',
        translateApiError(
          err,
          makeTranslator(activePreferences.language),
          'Gagal mereset filter perusahaan.'
        )
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateProduct = async (productId: number, payload: ProductFormPayload) => {
    await runAction(
      'save-product',
      () =>
        apiRequest(`/api/products/${productId}`, getToken, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }),
      'Perubahan produk berhasil disimpan.'
    );
  };

  const tApp = (key: string, fallbackOrParams?: string | Record<string, string | number>) =>
    translate(activePreferences.language, key, fallbackOrParams);

  if (authLoading) {
    return (
      <I18nProvider
        language={activePreferences.language}
        numberFormat={activePreferences.numberFormat}
        dateFormat={activePreferences.dateFormat}
      >
        <SkeletonAppShell message={tApp('common.loadingSystem')} />
      </I18nProvider>
    );
  }

  if (!user) {
    return (
      <I18nProvider
        language={activePreferences.language}
        numberFormat={activePreferences.numberFormat}
        dateFormat={activePreferences.dateFormat}
      >
        <ShiLoginScreen />
      </I18nProvider>
    );
  }

  if (!isAccountApproved) {
    return (
      <I18nProvider
        language={activePreferences.language}
        numberFormat={activePreferences.numberFormat}
        dateFormat={activePreferences.dateFormat}
      >
        <ShiPendingApprovalScreen />
      </I18nProvider>
    );
  }

  const firstAllowedApp = (
    ['sales', 'invoicing', 'expenses', 'repair', 'purchase', 'inventory', 'manufacturing', 'quality', 'shopfloor', 'contacts', 'settings', 'dashboard'] as OdooAppKey[]
  ).find((appKey) => canAccessApp(appKey));
  const fallbackReturnApp = canAccessApp(lastApp) ? lastApp : firstAllowedApp;

  const effectiveDisplayName =
    workspace?.user?.displayName || user.displayName || user.email?.split('@')[0] || 'User';
  const companyBrandName =
    currentCompany?.legalName ||
    workspace?.user?.companyName ||
    'ERP Workspace';
  const companyShortLabel = currentCompany?.shortName || companyBrandName;
  const navbarLogoSrc =
    currentCompany?.logoUrl ||
    (currentCompany?.companyRole !== 'trading'
      ? '/assets/aistudio/Logo_SHI_png_2ef5be9e.png'
      : null);
  const navbarSquareLogoSrc =
    navbarLogoSrc === '/assets/aistudio/Logo_SHI_png_2ef5be9e.png'
      ? STATIC_SHI_FAVICON_ICON_SRC
      : navbarLogoSrc;
  const userInitial = effectiveDisplayName.charAt(0).toUpperCase();
  const isHome = activeApp === 'home';
  const canViewDashIntercompany = Boolean(
    isAdminUser ||
      currentCompany?.role === 'admin' ||
      currentCompany?.canCrossCompanyFinance ||
      (currentCompany?.allowedModules ?? effectiveUser?.allowedModules ?? []).includes('invoicing')
  );
  const currentMenuGroups = !isHome
    ? MODULE_DROPDOWNS[activeApp].filter((group) => {
        if (activeApp === 'settings') {
          if (!hasCompanySettingsAccess) {
            return group.id === 'set_personal';
          }
          if (group.id === 'set_personal') return false;
          return isAdminUser || (group.id !== 'set_usr' && group.id !== 'set_api');
        }
        if (activeApp === 'dashboard') {
          if (group.id === 'dash_integrity') return isAdminUser;
          if (group.id === 'dash_intercompany') return canViewDashIntercompany;
        }
        if (activeApp === 'expenses') {
          const ep = getExpensePermissions(effectiveUser, currentCompany);
          if (group.id === 'exp_my_group') return true;
          if (group.id === 'exp_reports') return ep.canAccessReports;
          if (group.id === 'exp_categories') return ep.canConfigure;
          if (group.id === 'exp_config') return ep.canConfigure;
        }
        return true;
      })
    : [];
  const currentSubMenu = !isHome
    ? activeApp === 'settings' && !hasCompanySettingsAccess
      ? 'personal'
      : subMenuMap[activeApp]
    : '';

  let customLabels: Record<string, string> = {};
  try {
    customLabels = JSON.parse(workspace?.appSettings?.appLabelsJson || '{}') || {};
  } catch {
    customLabels = {};
  }
  const activeAppLabel =
    !isHome && customLabels[activeApp]?.trim()
      ? customLabels[activeApp].trim()
      : activeApp === 'settings' && !hasCompanySettingsAccess
        ? tApp('app.personalSettings')
        : tApp(`app.${activeApp}`, APP_TITLES[activeApp]);
  const accentColor = workspace?.appSettings?.accentColor || '#2E7D32';

  return (
    <I18nProvider
      language={activePreferences.language}
      numberFormat={activePreferences.numberFormat}
      dateFormat={activePreferences.dateFormat}
    >
    <div className="min-h-screen flex flex-col shi-canvas-bg relative overflow-x-clip">
      {/* Subtle fixed botanical accents shared across Home & all opened modules */}
      <div
        className="pointer-events-none fixed -bottom-28 -left-24 w-80 h-80 rounded-full bg-[#2E7D32]/10 z-0"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none fixed -top-20 -right-24 w-72 h-72 rounded-full bg-[#66B82D]/10 z-0"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none fixed -bottom-16 -right-14 w-48 h-48 rounded-full border border-[#54A823]/25 z-0"
        aria-hidden="true"
      />

      {/* Odoo Enterprise Top Navbar with Dropdowns scoped strictly to the active app */}
      <header
        ref={navRef}
        className={`min-h-[48px] px-4 py-1 flex items-center justify-between gap-6 sticky top-0 z-30 transition-colors ${
          isHome
            ? 'bg-white/80 dark:bg-slate-900/90 backdrop-blur-sm border-b border-[#2E7D32]/12 dark:border-slate-700/80 text-slate-700 dark:text-slate-200'
            : 'bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-[#2E7D32]/15 dark:border-slate-700 text-slate-800 dark:text-slate-100'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {isHome ? (
            <div className="flex items-center gap-2.5">
              {navbarLogoSrc && !homeLogoFailed ? (
                <CompanyLogoImg
                  src={navbarLogoSrc}
                  companyId={currentCompany?.id}
                  alt={companyBrandName}
                  surface="header"
                  fallback={
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                        currentCompany?.companyRole === 'trading'
                          ? 'bg-[#0F766E] text-white'
                          : 'bg-[#2E7D32] text-white'
                      }`}
                    >
                      {currentCompany?.code || 'ERP'}
                    </span>
                  }
                />
              ) : (
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                    currentCompany?.companyRole === 'trading'
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-[#2E7D32] text-white'
                  }`}
                >
                  {currentCompany?.code || 'ERP'}
                </span>
              )}
              <span className="text-xs font-semibold text-[#17331C] hidden sm:inline truncate max-w-[240px]">
                {companyBrandName}
              </span>
              {fallbackReturnApp && (
                <button
                  onClick={() => selectApp(fallbackReturnApp)}
                  title={tApp('nav.backToApp', {
                    app: tApp(`app.${fallbackReturnApp}`, APP_TITLES[fallbackReturnApp]),
                  })}
                  className="p-1.5 hover:bg-[#2E7D32]/10 rounded transition-colors shrink-0"
                  style={{ color: accentColor }}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            <>
              <button
                onClick={() => selectApp('home')}
                title={tApp('nav.mainMenu')}
                className="p-1.5 text-slate-600 hover:bg-slate-100 rounded transition-colors shrink-0"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>

              <button
                onClick={() =>
                  setAppSubMenu(
                    activeApp,
                    activeApp === 'settings' && !hasCompanySettingsAccess
                      ? 'personal'
                      : DEFAULT_SUBMENU[activeApp]
                  )
                }
                className="text-sm font-semibold text-slate-900 whitespace-nowrap shrink-0 mr-2"
              >
                {activeAppLabel}
              </button>

              <nav className="hidden md:flex items-center gap-1 text-xs">
                {currentMenuGroups.map((group) => {
                  const isOpen = openDropdownId === group.id;
                  const containsActive =
                    (Boolean(group.directKey) && group.directKey === currentSubMenu) ||
                    group.items.some((i) => i.key === currentSubMenu);

                  return (
                    <div key={group.id} className="relative">
                      <button
                        onClick={() => {
                          if (group.directKey) {
                            setAppSubMenu(activeApp, group.directKey);
                          } else {
                            setOpenDropdownId(isOpen ? null : group.id);
                          }
                        }}
                        className={`px-2.5 py-1.5 rounded-t transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                          isOpen
                            ? 'border-[#2E7D32] bg-white text-slate-900 font-medium'
                            : containsActive
                              ? 'border-[#2E7D32] text-[#2E7D32] font-semibold hover:bg-slate-100'
                              : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        {translateMenuText(activePreferences.language, group.label)}
                      </button>

                      {isOpen && !group.directKey && (
                        <div className="absolute left-0 top-full mt-1 w-56 max-h-[75vh] overflow-y-auto bg-white border border-slate-200 rounded-md shadow-lg py-1.5 z-50">
                          {group.items.map((item, idx) => {
                            const prevSection =
                              idx > 0 ? group.items[idx - 1].section : undefined;
                            const showSectionHeader =
                              item.section && item.section !== prevSection;

                            return (
                              <div key={item.key}>
                                {showSectionHeader && (
                                  <div className="mt-1.5 pt-1.5 border-t border-slate-100 px-3.5 py-1 text-[11px] font-semibold text-slate-400">
                                    {translateMenuText(activePreferences.language, item.section)}
                                  </div>
                                )}
                                <button
                                  onClick={() => setAppSubMenu(activeApp, item.key)}
                                  className={`w-full text-left px-3.5 py-1.5 text-xs transition-colors ${
                                    currentSubMenu === item.key
                                      ? 'font-semibold'
                                      : 'text-slate-700 hover:bg-slate-100'
                                  }`}
                                  style={
                                    currentSubMenu === item.key
                                      ? { backgroundColor: `${accentColor}18`, color: accentColor }
                                      : undefined
                                  }
                                >
                                  {translateMenuText(activePreferences.language, item.label)}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </nav>
            </>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0 text-xs">
          {/* Multi-Company Context Switcher (Odoo-style multi-select + active company) */}
          {availableCompanies.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setOpenDropdownId(null);
                  setCompanyMenuOpen((v) => !v);
                }}
                disabled={switchingCompanyId !== null}
                title={companyBrandName}
                className={`px-2.5 py-1 rounded-md border flex items-center gap-2 transition-colors ${
                  currentCompany?.companyRole === 'trading'
                    ? 'bg-teal-50/90 border-teal-300 text-teal-950 hover:bg-teal-100/80'
                    : 'bg-emerald-50/90 border-emerald-300/90 text-[#17331C] hover:bg-emerald-100/80'
                }`}
              >
                {navbarSquareLogoSrc && !switcherLogoFailed ? (
                  <CompanyLogoImg
                    src={navbarSquareLogoSrc}
                    companyId={currentCompany?.id}
                    alt={companyBrandName}
                    surface="switcher"
                    fallback={
                      <Building2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          currentCompany?.companyRole === 'trading'
                            ? 'text-teal-700'
                            : 'text-[#2E7D32]'
                        }`}
                      />
                    }
                  />
                ) : (
                  <Building2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      currentCompany?.companyRole === 'trading'
                        ? 'text-teal-700'
                        : 'text-[#2E7D32]'
                    }`}
                  />
                )}
                <span
                  className={`px-1.5 py-0.2 rounded text-[10px] font-bold tracking-wide uppercase ${
                    currentCompany?.companyRole === 'trading'
                      ? 'bg-teal-700 text-white'
                      : 'bg-[#2E7D32] text-white'
                  }`}
                >
                  {currentCompany?.code || 'SHI'}
                </span>
                <span className="hidden sm:inline font-semibold truncate max-w-[165px]">
                  {companyShortLabel}
                </span>
                {activeSelectedCompanyIds.length > 1 && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-white text-[10px] font-bold">
                    {activeSelectedCompanyIds.length === availableCompanies.length
                      ? tApp('nav.allCount', { count: activeSelectedCompanyIds.length })
                      : `+${activeSelectedCompanyIds.length - 1}`}
                  </span>
                )}
                <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
              </button>

              {companyMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-[355px] bg-white border border-slate-200 rounded-lg shadow-xl py-2 z-50">
                  <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                        {tApp('nav.multiCompanyTitle', {
                          selected: activeSelectedCompanyIds.length,
                          total: availableCompanies.length,
                        })}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {tApp('nav.multiCompanyHint')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {activeSelectedCompanyIds.length < availableCompanies.length && (
                        <button
                          type="button"
                          onClick={handleSelectAllCompanies}
                          disabled={busyId === 'switch-company'}
                          className="px-2 py-1 text-[10px] font-semibold rounded border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors"
                        >
                          {tApp('common.all')}
                        </button>
                      )}
                      {activeSelectedCompanyIds.length > 1 && (
                        <button
                          type="button"
                          onClick={handleResetSingleCompany}
                          disabled={busyId === 'switch-company'}
                          className="px-2 py-1 text-[10px] font-semibold rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 transition-colors"
                        >
                          {tApp('nav.singleActive')}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="py-1 divide-y divide-slate-100 max-h-[60vh] overflow-y-auto">
                    {availableCompanies.map((c) => {
                      const isCurrent = c.id === currentCompany?.id;
                      const isChecked = activeSelectedCompanyIds.includes(c.id);
                      const isOnlyChecked = isChecked && activeSelectedCompanyIds.length <= 1;
                      const isTrading = c.companyRole === 'trading';
                      return (
                        <div
                          key={c.id}
                          className={`px-3 py-2 flex items-start gap-2.5 transition-colors ${
                            isCurrent
                              ? 'bg-emerald-50/75'
                              : isChecked
                                ? 'bg-slate-50/80'
                                : 'hover:bg-slate-50'
                          }`}
                        >
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isChecked}
                            disabled={isOnlyChecked || busyId === 'switch-company'}
                            onClick={() => handleToggleSelectedCompany(c.id)}
                            title={
                              isOnlyChecked
                                ? tApp('common.minOneCompany')
                                : isChecked
                                  ? tApp('common.hideCompanyData', { name: c.shortName })
                                  : tApp('common.showCompanyData', { name: c.shortName })
                            }
                            className={`mt-1 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                              isChecked
                                ? isTrading
                                  ? 'bg-teal-700 border-teal-700 text-white'
                                  : 'bg-[#2E7D32] border-[#2E7D32] text-white'
                                : 'bg-white border-slate-300 hover:border-slate-500'
                            } ${isOnlyChecked ? 'opacity-60 cursor-not-allowed' : ''}`}
                          >
                            {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSwitchCompany(c.id)}
                            className="min-w-0 flex-1 text-left flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    isTrading
                                      ? 'bg-teal-100 text-teal-900'
                                      : 'bg-emerald-100 text-emerald-900'
                                  }`}
                                >
                                  {c.code}
                                </span>
                                <span className="font-semibold text-slate-900 truncate">
                                  {c.shortName}
                                </span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                                  {c.role}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-600 truncate mt-0.5">
                                {c.legalName}
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                {isTrading
                                  ? tApp('nav.tradingRoleDesc')
                                  : tApp('nav.maklonRoleDesc')}
                              </div>
                            </div>
                            {isCurrent && (
                              <span className="px-1.5 py-0.5 rounded bg-[#2E7D32]/15 text-[#17331C] text-[10px] font-bold shrink-0 mt-0.5">
                                {tApp('common.active')}
                              </span>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="px-3.5 pt-2 pb-1 border-t border-slate-100 text-[10px] text-slate-500 leading-relaxed">
                    {tApp('nav.switchCompanyFooter')}
                  </div>
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setAppSubMenu('settings', 'personal');
              selectApp('settings');
            }}
            title={tApp('nav.openPersonalSettings')}
            className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-slate-200/60 transition-colors shrink-0"
          >
            <span className="hidden sm:inline text-slate-700 font-medium truncate max-w-[140px]">
              {effectiveDisplayName}
            </span>
            <div
              className="w-7 h-7 rounded text-white font-semibold flex items-center justify-center text-xs shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              {userInitial}
            </div>
          </button>
          <button
            onClick={logout}
            title={tApp('common.logout')}
            className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-slate-200/70 rounded transition-colors shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Mobile Submenu Bar when inside a module */}
      {!isHome && (
        <div className="md:hidden bg-white border-b border-slate-200 px-4 py-1.5 flex items-center gap-1 overflow-x-auto text-xs">
          {currentMenuGroups
            .flatMap((g) => (g.directKey ? [{ key: g.directKey, label: g.label }] : g.items))
            .map((item) => (
            <button
              key={item.key}
              onClick={() => setAppSubMenu(activeApp, item.key)}
              className={`px-2.5 py-1 rounded whitespace-nowrap shrink-0 ${
                currentSubMenu === item.key
                  ? 'font-semibold'
                  : 'text-slate-600'
              }`}
              style={
                currentSubMenu === item.key
                  ? { backgroundColor: `${accentColor}18`, color: accentColor }
                  : undefined
              }
            >
              {translateMenuText(activePreferences.language, item.label)}
            </button>
          ))}
        </div>
      )}

      {/* Global Instant Action Feedback Bar & Floating Status Pill */}
      {busyId !== null && !busyId.startsWith('load-') && (
        <>
          <div
            className="fixed top-0 left-0 right-0 h-[3px] z-50 overflow-hidden bg-emerald-100"
            aria-hidden="true"
          >
            <div
              className="h-full w-full animate-pulse"
              style={{ backgroundColor: accentColor }}
            />
          </div>
          <OrbitLoadingPill
            company={currentCompany}
            logoUrl={navbarSquareLogoSrc}
            accentColor={accentColor}
            label={tApp('common.processing')}
            subtitle={companyBrandName}
            variant="auto"
            positioning="fixed"
          />
        </>
      )}

      {/* Admin-only non-blocking schema migration notice if DB privileges skip DDL */}
      {isAdminUser && workspace?.multiCompanyNotice && (
        <div className="px-5 py-2 text-xs bg-amber-50 border-b border-amber-200 text-amber-950 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{workspace.multiCompanyNotice}</span>
        </div>
      )}

      {/* Toast & Error Alerts */}
      {toast && (
        <div
          className={`px-5 py-2 text-xs font-medium flex items-center justify-between border-b ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{toast.text}</span>
          <button onClick={() => setToast(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {fetchError && (
        <div className="px-5 py-3 bg-rose-50 border-b border-rose-200 flex items-center justify-between text-xs text-rose-800">
          <span>{fetchError}</span>
          <button
            onClick={() => void loadWorkspace({ modules: [activeApp], merge: true })}
            className="px-3 py-1 bg-rose-700 text-white rounded font-medium"
          >
            {tApp('common.refresh')}
          </button>
        </div>
      )}

      {syncError && (
        <button
          type="button"
          onClick={retrySync}
          className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium shadow-lg flex items-center gap-2 transition"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{tApp('common.unsyncedReload')}</span>
        </button>
      )}

      {!syncError && isSyncing && (
        <div className="fixed bottom-4 right-4 z-40 px-3 py-1.5 rounded-lg bg-slate-900/85 text-white text-[11px] font-medium shadow-md flex items-center gap-1.5 pointer-events-none">
          <Loader2 className="w-3 h-3 animate-spin text-emerald-400" />
          <span>{tApp('common.syncing')}</span>
        </div>
      )}

      {loadingData && !workspace ? (
        <div className="p-5 space-y-4 max-w-[1400px] w-full mx-auto">
          <div className="flex items-center justify-between gap-3" aria-hidden="true">
            <div className="h-6 w-44 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
            <div className="h-8 w-64 max-w-[45%] rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
          </div>
          <SkeletonStat count={4} />
          <SkeletonTable rows={6} cols={5} />
        </div>
      ) : workspace ? (
        <ErpActionsProvider
          value={{
            createBom: (payload) =>
              runAction(
                'create-bom',
                () =>
                  apiRequest('/api/boms', getToken, {
                    method: 'POST',
                    body: JSON.stringify(payload),
                  }),
                'Daftar Kebutuhan Material (BoM) berhasil disimpan.'
              ),
            createStockLot: (payload) =>
              runAction(
                'create-lot',
                () =>
                  apiRequest('/api/stock-lots', getToken, {
                    method: 'POST',
                    body: JSON.stringify(payload),
                  }),
                'Kuantitas stok & nomor lot berhasil ditambahkan.'
              ),
            adjustStockLot: (lotId, payload) =>
              runAction(
                `adj-lot-${lotId}`,
                () =>
                  apiRequest(`/api/stock-lots/${lotId}`, getToken, {
                    method: 'PATCH',
                    body: JSON.stringify(payload),
                  }),
                'Kuantitas Di Tangan berhasil diperbarui.'
              ),
            createReplenishmentPo: (payload) =>
              runAction(
                'replenish-po',
                () =>
                  apiRequest('/api/purchase-orders', getToken, {
                    method: 'POST',
                    body: JSON.stringify(payload),
                  }),
                'Permintaan pengadaan stok (Isi Ulang) berhasil dibuat.'
              ),
            createManufacturingOrder: (payload) =>
              runAction(
                'create-mo-mto',
                async () => {
                  const created = await apiRequest<{ id: number }>(
                    '/api/sales-orders',
                    getToken,
                    {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }
                  );
                  await apiRequest('/api/manufacturing-orders/from-sales-order', getToken, {
                    method: 'POST',
                    body: JSON.stringify({ salesOrderId: created.id, dpPaid: true }),
                  });
                },
                'Pesanan Manufaktur (MO) baru berhasil dibuat.'
              ),
          }}
        >
          <main className="flex-1 w-full min-w-0 relative z-10">
              {activeApp === 'home' && (
                <OdooAppSwitcher
                  data={workspace}
                  onSelectApp={selectApp}
                  onOpenUserApprovals={
                    isAdminUser
                      ? () => {
                          setAppSubMenu('settings', 'users');
                          selectApp('settings');
                        }
                      : undefined
                  }
                />
              )}

          {activeApp === 'dashboard' && (
            <div className="px-4 sm:px-6 py-5 flex justify-center">
              <OdooExecutiveDashboard
                data={workspace}
                activeTab={
                  (subMenuMap.dashboard as 'overview' | 'operational' | 'intercompany' | 'integrity') ||
                  'overview'
                }
                onSelectTab={(tab) => setAppSubMenu('dashboard', tab)}
                onSelectApp={selectApp}
                onJumpToSubMenu={(app, sub) => {
                  setAppSubMenu(app, sub);
                  selectApp(app);
                }}
                onFetchDashboardSummary={({ dateFrom, dateTo }) => {
                  const qs = new URLSearchParams({ dateFrom, dateTo });
                  return apiRequest<DashboardSummaryData>(
                    `/api/dashboard/summary?${qs.toString()}`,
                    getToken
                  );
                }}
                onFetchOperationalReport={(reportType, { dateFrom, dateTo }) => {
                  const qs = new URLSearchParams({ type: reportType, dateFrom, dateTo });
                  return apiRequest<Record<string, unknown>>(
                    `/api/reports/operational?${qs.toString()}`,
                    getToken
                  );
                }}
                onFetchIntercompanyReport={({ dateFrom, dateTo }) => {
                  const qs = new URLSearchParams({ dateFrom, dateTo });
                  return apiRequest<Record<string, unknown>>(
                    `/api/reports/intercompany?${qs.toString()}`,
                    getToken
                  );
                }}
                onFetchIntegrityCheck={
                  isAdminUser
                    ? () => apiRequest<IntegrityCheckReport>('/api/admin/integrity-check', getToken)
                    : undefined
                }
                onRepairIntegrityCheck={
                  isAdminUser
                    ? async () => {
                        const debugPerf = isDebugPerfEnabled();
                        const tMut0 = debugPerf ? performance.now() : 0;
                        const res = await apiRequest<{
                          repaired: {
                            residualsRepaired: number;
                            generatedInvoiceJournals: number;
                            generatedPaymentJournals: number;
                            sosResynced: number;
                          };
                          report: IntegrityCheckReport;
                        }>('/api/admin/integrity-check/repair', getToken, {
                          method: 'POST',
                        });
                        const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                        // TODO: persempit daftar tabel untuk integrity-check/repair bila perlu
                        refreshAfterMutation(['invoicing', 'sales']);
                        if (debugPerf) {
                          logDebugPerf('action', {
                            action: 'integrity-check-repair',
                            mutationMs,
                            refreshScheduled: true,
                            refreshModules: ['invoicing', 'sales'],
                          });
                        }
                        return res;
                      }
                    : undefined
                }
              />
            </div>
          )}

          {activeApp === 'sales' && (
            <OdooSalesView
              data={workspace}
              subMenu={subMenuMap.sales as SalesSubMenu}
              busyId={busyId}
              isLoading={isModuleLoading('sales')}
              onCreateSo={async (payload, confirmAfter) => {
                setBusyId('save-so');
                const debugPerf = isDebugPerfEnabled();
                try {
                  const tMut0 = debugPerf ? performance.now() : 0;
                  const created = await apiRequest<{ id: number }>(
                    '/api/sales-orders',
                    getToken,
                    {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }
                  );
                  if (confirmAfter && created?.id) {
                    await apiRequest(`/api/sales-orders/${created.id}/confirm`, getToken, {
                      method: 'POST',
                    });
                    const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                    setBusyId(null);
                    showToast(
                      'ok',
                      'Penawaran disimpan & dikonfirmasi menjadi Sales Order.'
                    );
                    refreshAfterMutation({ tables: REFRESH_SETS.sales });
                    if (debugPerf) {
                      logDebugPerf('action', {
                        action: 'save-so-confirm',
                        mutationMs,
                        refreshScheduled: true,
                        refreshTables: REFRESH_SETS.sales,
                      });
                    }
                  } else {
                    const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                    setBusyId(null);
                    showToast('ok', 'Penawaran Quotation tersimpan.');
                    refreshAfterMutation({ tables: REFRESH_SETS.sales });
                    if (debugPerf) {
                      logDebugPerf('action', {
                        action: 'save-so',
                        mutationMs,
                        refreshScheduled: true,
                        refreshTables: REFRESH_SETS.sales,
                      });
                    }
                  }
                  return created?.id;
                } catch (err: unknown) {
                  showToast(
                    'err',
                    translateApiError(
                      err,
                      makeTranslator(activePreferences.language),
                      'Gagal menyimpan penawaran.'
                    )
                  );
                  return undefined;
                } finally {
                  setBusyId(null);
                }
              }}
              onUpdateDraftSo={(soId, payload) =>
                runAction(
                  'save-so',
                  () =>
                    apiRequest(`/api/sales-orders/${soId}`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    }),
                  'Perubahan penawaran tersimpan.'
                )
              }
              onCancelSo={(soId) =>
                runAction(
                  `cancel-so-${soId}`,
                  () =>
                    apiRequest(`/api/sales-orders/${soId}/cancel`, getToken, {
                      method: 'POST',
                    }),
                  'Penawaran dibatalkan.'
                )
              }
              onCreateProduct={handleCreateProduct}
              onUpdateProduct={handleUpdateProduct}
              onOpenNewPartner={() => setModal({ type: 'new_partner' })}
              onConfirmSo={(soId) =>
                runAction(
                  `confirm-so-${soId}`,
                  () =>
                    apiRequest(`/api/sales-orders/${soId}/confirm`, getToken, {
                      method: 'POST',
                    }),
                  'Sales Order berhasil dikonfirmasi.'
                )
              }
              onDeliverSo={(soId) =>
                runAction(
                  `deliver-so-${soId}`,
                  () =>
                    apiRequest(`/api/sales-orders/${soId}/deliver`, getToken, {
                      method: 'POST',
                    }),
                  'Delivery Order (DO) berhasil divalidasi Gudang.'
                )
              }
              onUnlockSo={(soId) =>
                runAction(
                  `unlock-so-${soId}`,
                  () =>
                    apiRequest(`/api/sales-orders/${soId}/unlock`, getToken, {
                      method: 'POST',
                    }),
                  'Kunci Sales Order dibuka (Sales Order).'
                )
              }
              onLockSo={(soId) =>
                runAction(
                  `lock-so-${soId}`,
                  () =>
                    apiRequest(`/api/sales-orders/${soId}/lock`, getToken, {
                      method: 'POST',
                    }),
                  'Sales Order dikunci kembali (Locked).'
                )
              }
              onOpenDelivery={() => {
                if (!canAccessApp('inventory')) {
                  showToast(
                    'err',
                    'Akses ke modul Inventaris ditutup untuk akun Anda.'
                  );
                  return;
                }
                setSubMenuMap((prev) => ({ ...prev, inventory: 'deliveries' }));
                setActiveApp('inventory');
                setLastApp('inventory');
              }}
              onJumpToMo={(moId) => {
                if (!canAccessApp('manufacturing')) {
                  showToast(
                    'err',
                    'Akses ke modul Manufaktur ditutup untuk akun Anda.'
                  );
                  return;
                }
                setJumpMoId(moId);
                setSubMenuMap((prev) => ({ ...prev, manufacturing: 'operations' }));
                setActiveApp('manufacturing');
                setLastApp('manufacturing');
              }}
              onJumpToApp={selectApp}
              onDuplicateSo={(soIds) =>
                runAction(
                  'bulk-dup-so',
                  () =>
                    runBulkConcurrent(soIds, 4, (id) =>
                      apiRequest(`/api/sales-orders/${id}/duplicate`, getToken, {
                        method: 'POST',
                      })
                    ),
                  `${soIds.length} penawaran berhasil digandakan.`,
                  ['sales']
                )
              }
              onDeleteSo={(soIds) =>
                runAction(
                  'bulk-del-so',
                  () =>
                    runBulkConcurrent(soIds, 4, (id) =>
                      apiRequest(`/api/sales-orders/${id}`, getToken, {
                        method: 'DELETE',
                      })
                    ),
                  `${soIds.length} penawaran berhasil dihapus.`,
                  ['sales']
                )
              }
              onCreateInvoiceForSo={(soIds) =>
                runAction(
                  'bulk-inv-so',
                  () =>
                    runBulkConcurrent(soIds, 4, (id) =>
                      apiRequest(`/api/sales-orders/${id}/create-invoice`, getToken, {
                        method: 'POST',
                      })
                    ),
                  `Faktur untuk ${soIds.length} order berhasil diproses.`,
                  ['sales']
                )
              }
              onBulkConfirmSo={(soIds) =>
                runAction(
                  'bulk-conf-so',
                  () =>
                    runBulkConcurrent(soIds, 4, (id) =>
                      apiRequest(`/api/sales-orders/${id}/confirm`, getToken, {
                        method: 'POST',
                      })
                    ),
                  `${soIds.length} penawaran dikonfirmasi menjadi Sales Order.`,
                  ['sales']
                )
              }
              onBulkCancelSo={(soIds) =>
                runAction(
                  'bulk-cancel-so',
                  () =>
                    runBulkConcurrent(soIds, 4, (id) =>
                      apiRequest(`/api/sales-orders/${id}/cancel`, getToken, {
                        method: 'POST',
                      })
                    ),
                  `${soIds.length} penawaran dibatalkan.`,
                  ['sales']
                )
              }
              onBulkDeliverSo={(soIds) =>
                runAction(
                  'bulk-deliv-so',
                  () =>
                    runBulkConcurrent(soIds, 4, (id) =>
                      apiRequest(`/api/sales-orders/${id}/deliver`, getToken, {
                        method: 'POST',
                      })
                    ),
                  `${soIds.length} order ditandai terkirim.`,
                  ['sales']
                )
              }
              onSaveSalesConfig={(payload) =>
                runAction(
                  'save-settings',
                  () =>
                    apiRequest('/api/settings', getToken, {
                      method: 'PUT',
                      body: JSON.stringify(payload),
                    }),
                  'Pengaturan Sales berhasil disimpan.'
                )
              }
              onSelectSubMenu={(next) => setAppSubMenu('sales', next)}
              onNotify={showToast}
              jumpSoId={jumpSoId}
              onConsumeJumpSoId={() => setJumpSoId(null)}
              onJumpToRepairOrder={(repairOrderId) => {
                if (!canAccessApp('repair')) {
                  showToast('err', translate(activePreferences.language, 'toast.accessDeniedApp'));
                  return;
                }
                setJumpRepairId(repairOrderId);
                setActiveApp('repair');
                setLastApp('repair');
                setOpenDropdownId(null);
              }}
              onCreateMaklonPoFromSo={async (soId, payload) => {
                const busyKey = `maklon-po-${soId}`;
                setBusyId(busyKey);
                const debugPerf = isDebugPerfEnabled();
                try {
                  const tMut0 = debugPerf ? performance.now() : 0;
                  const created = await apiRequest<{ id: number; poNumber: string }>(
                    `/api/trading/sales-orders/${soId}/create-maklon-po`,
                    getToken,
                    {
                      method: 'POST',
                      body: JSON.stringify(payload || { autoSend: true }),
                    }
                  );
                  const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                  setBusyId(null);
                  showToast(
                    'ok',
                    `PO Jasa Maklon ${created?.poNumber || ''} ke PT SHI berhasil diterbitkan.`
                  );
                  refreshAfterMutation({ tables: REFRESH_SETS.salesWithPo });
                  if (debugPerf) {
                    logDebugPerf('action', {
                      action: busyKey,
                      mutationMs,
                      refreshScheduled: true,
                      refreshTables: REFRESH_SETS.salesWithPo,
                    });
                  }
                  return created?.id;
                } catch (err: unknown) {
                  showToast(
                    'err',
                    translateApiError(
                      err,
                      makeTranslator(activePreferences.language),
                      'Gagal menerbitkan PO Jasa Maklon ke PT SHI.'
                    )
                  );
                  return undefined;
                } finally {
                  setBusyId(null);
                }
              }}
              onCreateShiSoFromPo={async (poId) => {
                const busyKey = `shi-so-from-po-${poId}`;
                setBusyId(busyKey);
                const debugPerf = isDebugPerfEnabled();
                try {
                  const tMut0 = debugPerf ? performance.now() : 0;
                  const created = await apiRequest<{ id: number; orderNumber: string }>(
                    `/api/shi/intercompany-pos/${poId}/create-sales-order`,
                    getToken,
                    { method: 'POST' }
                  );
                  const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                  setBusyId(null);
                  if (created?.id) {
                    setJumpSoId(created.id);
                  }
                  showToast(
                    'ok',
                    `Draft Sales Order Jasa Maklon ${created?.orderNumber || ''} berhasil dibuat di PT SHI.`
                  );
                  refreshAfterMutation({ tables: REFRESH_SETS.salesWithPo });
                  if (debugPerf) {
                    logDebugPerf('action', {
                      action: busyKey,
                      mutationMs,
                      refreshScheduled: true,
                      refreshTables: REFRESH_SETS.salesWithPo,
                    });
                  }
                  return created?.id;
                } catch (err: unknown) {
                  showToast(
                    'err',
                    translateApiError(
                      err,
                      makeTranslator(activePreferences.language),
                      'Gagal membuat Sales Order Jasa Maklon SHI.'
                    )
                  );
                  return undefined;
                } finally {
                  setBusyId(null);
                }
              }}
              onCreateMoFromSo={async (soId, payload) => {
                const busyKey = `create-mo-so-${soId}`;
                setBusyId(busyKey);
                const debugPerf = isDebugPerfEnabled();
                try {
                  const tMut0 = debugPerf ? performance.now() : 0;
                  const res = await apiRequest<{
                    mos?: Array<{ id: number; moNumber: string }>;
                    mo?: { id: number; moNumber: string };
                    purchaseRequests?: Array<{ id: number; prNumber: string }>;
                    pickings?: Array<{ id: number; pickingNumber: string }>;
                  }>('/api/manufacturing-orders/from-sales-order', getToken, {
                    method: 'POST',
                    body: JSON.stringify({ salesOrderId: soId, ...(payload || {}) }),
                  });
                  const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                  patchManufacturingOrders(res);
                  const createdMos = res?.mos || (res?.mo ? [res.mo] : []);
                  const prCount = res?.purchaseRequests?.length || 0;
                  const pickingCount = res?.pickings?.length || 0;
                  setBusyId(null);
                  showToast(
                    'ok',
                    createdMos.length > 0
                      ? `${createdMos.length} MO (${createdMos.map((m) => m.moNumber).join(', ')}) dibuat${pickingCount ? `, ${pickingCount} Picking` : ''}${prCount ? `, & ${prCount} PR Shortage diterbitkan` : ''}.`
                      : 'Manufacturing Order berhasil dibuat dari Sales Order.'
                  );
                  refreshAfterMutation({ tables: REFRESH_SETS.moFromSo });
                  if (debugPerf) {
                    logDebugPerf('action', {
                      action: busyKey,
                      mutationMs,
                      refreshScheduled: true,
                      refreshTables: REFRESH_SETS.moFromSo,
                    });
                  }
                  return createdMos[0]?.id;
                } catch (err: unknown) {
                  showToast(
                    'err',
                    translateApiError(
                      err,
                      makeTranslator(activePreferences.language),
                      'Gagal membuat Manufacturing Order dari Sales Order.'
                    )
                  );
                  return undefined;
                } finally {
                  setBusyId(null);
                }
              }}
              onOpenPurchaseOrder={(poId) => {
                if (!canAccessApp('purchase')) {
                  showToast(
                    'err',
                    'Akses ke modul Pembelian ditutup untuk akun Anda.'
                  );
                  return;
                }
                setJumpPoId(poId);
                setSubMenuMap((prev) => ({ ...prev, purchase: 'rfq' }));
                setActiveApp('purchase');
                setLastApp('purchase');
              }}
              onCreateTradingSalesInvoiceDraft={handleCreateTradingSalesInvoiceDraft}
              onCreateShiServiceInvoiceDraft={handleCreateShiServiceInvoiceDraft}
            />
          )}

          {activeApp === 'manufacturing' && (
            <OdooManufacturingView
              data={workspace}
              subMenu={subMenuMap.manufacturing as ManufacturingSubMenu}
              busyId={busyId}
              isLoading={isModuleLoading('manufacturing')}
              initialMoId={jumpMoId}
              onChangeSubMenu={(sub) => setAppSubMenu('manufacturing', sub)}
              onOpenNewBom={() => setModal({ type: 'new_bom' })}
              onCreateProduct={handleCreateProduct}
              onUpdateProduct={handleUpdateProduct}
              onJumpToApp={selectApp}
              onOpenPurchasePr={(moId) => {
                if (!canAccessApp('purchase')) {
                  showToast('err', 'Akses ke modul Pembelian ditutup untuk akun Anda.');
                  return;
                }
                setJumpPurchaseMoId(moId ?? null);
                setSubMenuMap((prev) => ({ ...prev, purchase: 'pr_shortage' }));
                setActiveApp('purchase');
                setLastApp('purchase');
                setOpenDropdownId(null);
              }}
              onOpenInventoryReplenishment={(moId) => {
                if (!canAccessApp('inventory')) {
                  showToast('err', 'Akses ke modul Inventaris ditutup untuk akun Anda.');
                  return;
                }
                setJumpInventoryMoId(moId ?? null);
                setSubMenuMap((prev) => ({ ...prev, inventory: 'replenishment' }));
                setActiveApp('inventory');
                setLastApp('inventory');
                setOpenDropdownId(null);
              }}
              onOpenInventoryPicking={(moId) => {
                if (!canAccessApp('inventory')) {
                  showToast('err', 'Akses ke modul Inventaris ditutup untuk akun Anda.');
                  return;
                }
                setJumpInventoryMoId(moId ?? null);
                setSubMenuMap((prev) => ({ ...prev, inventory: 'picking_fg' }));
                setActiveApp('inventory');
                setLastApp('inventory');
                setOpenDropdownId(null);
              }}
              onOpenSalesOrder={(soId) => {
                if (!canAccessApp('sales')) {
                  showToast('err', 'Akses ke modul Penjualan ditutup untuk akun Anda.');
                  return;
                }
                setJumpSoId(soId);
                setSubMenuMap((prev) => ({ ...prev, sales: 'orders' }));
                setActiveApp('sales');
                setLastApp('sales');
                setOpenDropdownId(null);
              }}
              onAdvanceStage={(moId, nextStage, qcNotes) =>
                runAction(
                  `advance-mo-${moId}`,
                  () =>
                    apiRequest(`/api/manufacturing-orders/${moId}/stage`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ nextStage, qcNotes }),
                    }),
                  'Tahap produksi batch diperbarui.',
                  { tables: REFRESH_SETS.mo },
                  { onSuccess: patchManufacturingOrders }
                )
              }
              onScheduleMo={(moId, payload) =>
                runAction(
                  `schedule-mo-${moId}`,
                  () =>
                    apiRequest(`/api/manufacturing-orders/${moId}/schedule`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    }),
                  payload.confirmSchedule
                    ? 'Jadwal PPIC dikonfirmasi & MO masuk ke tahap Cek Bahan (walau bahan kurang).'
                    : 'Jadwal produksi PPIC diperbarui.',
                  { tables: REFRESH_SETS.mo },
                  { onSuccess: patchManufacturingOrders }
                )
              }
              onCreateBomVersion={(bomId, payload) =>
                runAction(
                  `bom-ver-${bomId}`,
                  () =>
                    apiRequest(`/api/boms/${bomId}/new-version`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Versi baru BoM berhasil dibuat.',
                  { tables: REFRESH_SETS.bom }
                )
              }
              onActivateBomVersion={(bomId) =>
                runAction(
                  `bom-act-${bomId}`,
                  () =>
                    apiRequest(`/api/boms/${bomId}/activate`, getToken, {
                      method: 'POST',
                    }),
                  'Versi BoM diaktifkan sebagai formula standar.',
                  { tables: REFRESH_SETS.bom }
                )
              }
              onRecalculateMoMaterials={(moId) =>
                runAction(
                  `recalc-mo-${moId}`,
                  () =>
                    apiRequest(`/api/manufacturing-orders/${moId}/recalculate-materials`, getToken, {
                      method: 'POST',
                    }),
                  'Kebutuhan bahan baku MO dihitung ulang & antrean PR/Picking disinkronkan.',
                  { tables: REFRESH_SETS.moWithPr },
                  { onSuccess: patchManufacturingOrders }
                )
              }
              onCreateComponentPicking={(moId) =>
                runAction(
                  `create-pick-${moId}`,
                  () =>
                    apiRequest(`/api/manufacturing-orders/${moId}/create-picking`, getToken, {
                      method: 'POST',
                    }),
                  'Permintaan Picking Komponen ke Gudang berhasil dibuat.',
                  { tables: REFRESH_SETS.moWithPickLines }
                )
              }
              onCheckComponentPicking={(pickingId) =>
                runAction(
                  `check-pick-${pickingId}`,
                  () =>
                    apiRequest(`/api/component-pickings/${pickingId}/check-availability`, getToken, {
                      method: 'POST',
                    }),
                  'Status ketersediaan stok lot FEFO berhasil diperbarui.',
                  { tables: REFRESH_SETS.moWithPickLines }
                )
              }
              onPickComponent={(pickingId, payload) =>
                runAction(
                  `pick-comp-${pickingId}`,
                  () =>
                    apiRequest(`/api/component-pickings/${pickingId}/pick`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload || {}),
                    }),
                  'Komponen berhasil dipicking (FEFO) ke lokasi Produksi.',
                  { tables: REFRESH_SETS.moWithPickLines }
                )
              }
              onConfirmPickingReceipt={(pickingId, notes) =>
                runAction(
                  `confirm-pick-${pickingId}`,
                  () =>
                    apiRequest(`/api/component-pickings/${pickingId}/confirm-receipt`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ notes }),
                    }),
                  'Penerimaan bahan di lantai produksi terkonfirmasi.',
                  { tables: REFRESH_SETS.moWithPickLines }
                )
              }
              onCancelComponentPicking={(pickingId, reason) =>
                runAction(
                  `cancel-pick-${pickingId}`,
                  () =>
                    apiRequest(`/api/component-pickings/${pickingId}/cancel`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ reason }),
                    }),
                  'Dokumen Internal Transfer Picking dibatalkan & reservasi dilepas.',
                  { tables: REFRESH_SETS.moWithPickLines }
                )
              }
              onCancelMo={(moId, reason) =>
                runAction(
                  `cancel-mo-${moId}`,
                  () =>
                    apiRequest(`/api/manufacturing-orders/${moId}/cancel`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ reason }),
                    }),
                  'Manufacturing Order dibatalkan & reservasi bahan dilepas.',
                  { tables: REFRESH_SETS.mo },
                  { onSuccess: patchManufacturingOrders }
                )
              }
              onReportProductionOutput={(moId, payload) =>
                runAction(
                  `output-mo-${moId}`,
                  () =>
                    apiRequest(`/api/manufacturing-orders/${moId}/outputs`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Output produksi aktual berhasil dicatat.',
                  { tables: REFRESH_SETS.mo }
                )
              }
              onValidateMoCompletion={async (moId, payload) => {
                const busyKey = `validate-mo-${moId}`;
                setBusyId(busyKey);
                const debugPerf = isDebugPerfEnabled();
                try {
                  const tMut0 = debugPerf ? performance.now() : 0;
                  const res = await apiRequest<{
                    backorderMo?: { moNumber: string; qtyToProduce: string } | null;
                  }>(`/api/manufacturing-orders/${moId}/validate-completion`, getToken, {
                    method: 'POST',
                    body: JSON.stringify(payload || {}),
                  });
                  const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                  patchManufacturingOrders(res);
                  setBusyId(null);
                  if (res?.backorderMo) {
                    showToast(
                      'ok',
                      `MO selesai partial & Backorder ${res.backorderMo.moNumber} (${res.backorderMo.qtyToProduce}) berhasil dibuat. FG masuk staging WH-SHI/FG-Production.`
                    );
                  } else {
                    showToast(
                      'ok',
                      'MO selesai divalidasi: komponen terpotong & FG masuk staging WH-SHI/FG-Production (menunggu serah terima Gudang).'
                    );
                  }
                  refreshAfterMutation({ tables: REFRESH_SETS.moValidate });
                  if (debugPerf) {
                    logDebugPerf('action', {
                      action: busyKey,
                      mutationMs,
                      refreshScheduled: true,
                      refreshTables: REFRESH_SETS.moValidate,
                    });
                  }
                } catch (err: unknown) {
                  showToast(
                    'err',
                    translateApiError(
                      err,
                      makeTranslator(activePreferences.language),
                      translate(activePreferences.language, 'common.errorGeneric')
                    )
                  );
                } finally {
                  setBusyId(null);
                }
              }}
              onUpdateMoConsumption={(moId, payload) =>
                runAction(
                  `consume-mo-${moId}`,
                  () =>
                    apiRequest(`/api/manufacturing-orders/${moId}/consumption`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    }),
                  'Kuantitas proses & konsumsi bahan MO tersimpan.',
                  { tables: REFRESH_SETS.mo }
                )
              }
              onAddMoComponentLine={(moId, payload) =>
                runAction(
                  `add-comp-mo-${moId}`,
                  () =>
                    apiRequest(`/api/manufacturing-orders/${moId}/components`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Komponen tambahan berhasil ditambahkan ke MO ini (tanpa mengubah BoM).',
                  { tables: REFRESH_SETS.mo }
                )
              }
              onCreateMaterialReturn={(payload) =>
                runAction(
                  `return-mo-${payload.moId}`,
                  () =>
                    apiRequest('/api/material-returns', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Permintaan retur sisa material ke Gudang berhasil dibuat.',
                  { tables: REFRESH_SETS.moReturn }
                )
              }
              onUpdateDraftSo={(soId, payload) =>
                runAction(
                  'save-so',
                  () =>
                    apiRequest(`/api/sales-orders/${soId}`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    }),
                  'Perubahan penawaran tersimpan.',
                  ['sales', 'manufacturing']
                )
              }
              onConfirmSo={(soId) =>
                runAction(
                  `confirm-so-${soId}`,
                  () =>
                    apiRequest(`/api/sales-orders/${soId}/confirm`, getToken, {
                      method: 'POST',
                    }),
                  'Sales Order berhasil dikonfirmasi.',
                  ['sales', 'manufacturing']
                )
              }
              onCancelSo={(soId) =>
                runAction(
                  `cancel-so-${soId}`,
                  () =>
                    apiRequest(`/api/sales-orders/${soId}/cancel`, getToken, {
                      method: 'POST',
                    }),
                  'Penawaran dibatalkan.',
                  ['sales', 'manufacturing']
                )
              }
              onDeliverSo={(soId) =>
                runAction(
                  `deliver-so-${soId}`,
                  () =>
                    apiRequest(`/api/sales-orders/${soId}/deliver`, getToken, {
                      method: 'POST',
                    }),
                  'Delivery Order (DO) berhasil divalidasi Gudang.',
                  ['sales', 'manufacturing']
                )
              }
              onUnlockSo={(soId) =>
                runAction(
                  `unlock-so-${soId}`,
                  () =>
                    apiRequest(`/api/sales-orders/${soId}/unlock`, getToken, {
                      method: 'POST',
                    }),
                  'Kunci Sales Order dibuka (Sales Order).',
                  ['sales', 'manufacturing']
                )
              }
              onLockSo={(soId) =>
                runAction(
                  `lock-so-${soId}`,
                  () =>
                    apiRequest(`/api/sales-orders/${soId}/lock`, getToken, {
                      method: 'POST',
                    }),
                  'Sales Order dikunci kembali (Locked).',
                  ['sales', 'manufacturing']
                )
              }
              onCreateInvoiceForSo={(soId) =>
                runAction(
                  `inv-so-${soId}`,
                  () =>
                    apiRequest(`/api/sales-orders/${soId}/create-invoice`, getToken, {
                      method: 'POST',
                    }),
                  'Faktur untuk Sales Order berhasil diproses.',
                  ['sales', 'manufacturing', 'invoicing']
                )
              }
              onCreateMaklonPoFromSo={async (soId, payload) => {
                const busyKey = `maklon-po-${soId}`;
                setBusyId(busyKey);
                const debugPerf = isDebugPerfEnabled();
                try {
                  const tMut0 = debugPerf ? performance.now() : 0;
                  const created = await apiRequest<{ id: number; poNumber: string }>(
                    `/api/trading/sales-orders/${soId}/create-maklon-po`,
                    getToken,
                    {
                      method: 'POST',
                      body: JSON.stringify(payload || { autoSend: true }),
                    }
                  );
                  const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                  setBusyId(null);
                  showToast(
                    'ok',
                    `PO Jasa Maklon ${created?.poNumber || ''} ke PT SHI berhasil diterbitkan.`
                  );
                  refreshAfterMutation({ tables: REFRESH_SETS.salesWithPo });
                  if (debugPerf) {
                    logDebugPerf('action', {
                      action: busyKey,
                      mutationMs,
                      refreshScheduled: true,
                      refreshTables: REFRESH_SETS.salesWithPo,
                    });
                  }
                  return created?.id;
                } catch (err: unknown) {
                  showToast(
                    'err',
                    translateApiError(
                      err,
                      makeTranslator(activePreferences.language),
                      'Gagal menerbitkan PO Jasa Maklon ke PT SHI.'
                    )
                  );
                  return undefined;
                } finally {
                  setBusyId(null);
                }
              }}
              onCreateMoFromSo={async (soId, payload) => {
                const busyKey = `create-mo-so-${soId}`;
                setBusyId(busyKey);
                const debugPerf = isDebugPerfEnabled();
                try {
                  const tMut0 = debugPerf ? performance.now() : 0;
                  const res = await apiRequest<{
                    mos?: Array<{ id: number; moNumber: string }>;
                    mo?: { id: number; moNumber: string };
                    purchaseRequests?: Array<{ id: number; prNumber: string }>;
                    pickings?: Array<{ id: number; pickingNumber: string }>;
                  }>('/api/manufacturing-orders/from-sales-order', getToken, {
                    method: 'POST',
                    body: JSON.stringify({ salesOrderId: soId, ...(payload || {}) }),
                  });
                  const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                  patchManufacturingOrders(res);
                  const createdMos = res?.mos || (res?.mo ? [res.mo] : []);
                  const prCount = res?.purchaseRequests?.length || 0;
                  const pickingCount = res?.pickings?.length || 0;
                  setBusyId(null);
                  showToast(
                    'ok',
                    createdMos.length > 0
                      ? `${createdMos.length} MO (${createdMos.map((m) => m.moNumber).join(', ')}) dibuat${pickingCount ? `, ${pickingCount} Picking` : ''}${prCount ? `, & ${prCount} PR Shortage diterbitkan` : ''}.`
                      : 'Manufacturing Order berhasil dibuat dari Sales Order.'
                  );
                  refreshAfterMutation({ tables: REFRESH_SETS.moFromSo });
                  if (debugPerf) {
                    logDebugPerf('action', {
                      action: busyKey,
                      mutationMs,
                      refreshScheduled: true,
                      refreshTables: REFRESH_SETS.moFromSo,
                    });
                  }
                  return createdMos[0]?.id;
                } catch (err: unknown) {
                  showToast(
                    'err',
                    translateApiError(
                      err,
                      makeTranslator(activePreferences.language),
                      'Gagal membuat Manufacturing Order dari Sales Order.'
                    )
                  );
                  return undefined;
                } finally {
                  setBusyId(null);
                }
              }}
              onOpenPurchaseOrder={(poId) => {
                if (!canAccessApp('purchase')) {
                  showToast('err', 'Akses ke modul Pembelian ditutup untuk akun Anda.');
                  return;
                }
                setJumpPoId(poId);
                setSubMenuMap((prev) => ({ ...prev, purchase: 'rfq' }));
                setActiveApp('purchase');
                setLastApp('purchase');
              }}
              onCreateTradingSalesInvoiceDraft={handleCreateTradingSalesInvoiceDraft}
              onCreateShiServiceInvoiceDraft={handleCreateShiServiceInvoiceDraft}
              onOpenNewPartner={() => setModal({ type: 'new_partner' })}
              onOpenDelivery={() => {
                if (!canAccessApp('inventory')) {
                  showToast('err', 'Akses ke modul Inventaris ditutup untuk akun Anda.');
                  return;
                }
                setSubMenuMap((prev) => ({ ...prev, inventory: 'deliveries' }));
                setActiveApp('inventory');
                setLastApp('inventory');
              }}
              onCreateWorkcenter={(payload) =>
                runAction(
                  'create-workcenter',
                  () =>
                    apiRequest('/api/workcenters', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Workcenter baru berhasil ditambahkan.',
                  { tables: REFRESH_SETS.workcenter }
                )
              }
              onUpdateWorkcenter={(workcenterId, payload) =>
                runAction(
                  `update-wc-${workcenterId}`,
                  () =>
                    apiRequest(`/api/workcenters/${workcenterId}`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    }),
                  'Konfigurasi Workcenter berhasil diperbarui.',
                  { tables: REFRESH_SETS.workcenter }
                )
              }
              onSaveBomOperations={(bomId, operations) =>
                runAction(
                  `bom-ops-${bomId}`,
                  () =>
                    apiRequest(`/api/boms/${bomId}/operations`, getToken, {
                      method: 'PUT',
                      body: JSON.stringify({ operations }),
                    }),
                  'Routing operasi BoM berhasil disimpan.',
                  { tables: REFRESH_SETS.bom }
                )
              }
              onCreateMoWorkorder={(moId, payload) =>
                runAction(
                  `wo-add-${moId}`,
                  () =>
                    apiRequest(`/api/manufacturing-orders/${moId}/workorders`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Baris Work Order berhasil ditambahkan ke MO.',
                  { tables: REFRESH_SETS.mo }
                )
              }
              onStartMoWorkorder={(workorderId) =>
                runAction(
                  `wo-start-${workorderId}`,
                  () =>
                    apiRequest(`/api/mo-workorders/${workorderId}/start`, getToken, {
                      method: 'POST',
                    }),
                  'Work Order dimulai & timer berjalan.',
                  { tables: REFRESH_SETS.mo },
                  { onSuccess: patchManufacturingOrders }
                )
              }
              onPauseMoWorkorder={(workorderId) =>
                runAction(
                  `wo-pause-${workorderId}`,
                  () =>
                    apiRequest(`/api/mo-workorders/${workorderId}/pause`, getToken, {
                      method: 'POST',
                    }),
                  'Work Order di-pause & durasi tersimpan.',
                  { tables: REFRESH_SETS.mo },
                  { onSuccess: patchManufacturingOrders }
                )
              }
              onDoneMoWorkorder={(workorderId, payload) =>
                runAction(
                  `wo-done-${workorderId}`,
                  () =>
                    apiRequest(`/api/mo-workorders/${workorderId}/done`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload || {}),
                    }),
                  'Work Order selesai & operasi berikutnya siap dijalankan.',
                  { tables: REFRESH_SETS.mo },
                  { onSuccess: patchManufacturingOrders }
                )
              }
              onUpdateBomConsumption={(bomId, consumption) =>
                runAction(
                  `bom-cons-${bomId}`,
                  () =>
                    apiRequest(`/api/boms/${bomId}/consumption`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify({ consumption }),
                    }),
                  'Kebijakan konsumsi BoM diperbarui.',
                  { tables: REFRESH_SETS.bom }
                )
              }
              onUpdateMoQtyToProduce={(moId, qtyToProduce) =>
                runAction(
                  `qty-mo-${moId}`,
                  () =>
                    apiRequest(`/api/manufacturing-orders/${moId}/qty-to-produce`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify({ qtyToProduce }),
                    }),
                  'Qty produksi MO diperbarui & komponen dihitung ulang.',
                  { tables: REFRESH_SETS.mo },
                  { onSuccess: patchManufacturingOrders }
                )
              }
              onResetMoToDraft={(moId) =>
                runAction(
                  `reset-draft-mo-${moId}`,
                  () =>
                    apiRequest(`/api/manufacturing-orders/${moId}/reset-to-draft`, getToken, {
                      method: 'POST',
                    }),
                  'MO dikembalikan ke status Draft.',
                  { tables: REFRESH_SETS.mo },
                  { onSuccess: patchManufacturingOrders }
                )
              }
              onSplitMo={(moId, payload) =>
                runAction(
                  `split-mo-${moId}`,
                  () =>
                    apiRequest(`/api/manufacturing-orders/${moId}/split`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  `MO berhasil dipecah menjadi ${payload.lines.length} bagian.`,
                  { tables: REFRESH_SETS.mo },
                  { onSuccess: patchManufacturingOrders }
                )
              }
              onUpdateBomType={(bomId, payload) =>
                runAction(
                  `bom-type-${bomId}`,
                  () =>
                    apiRequest(`/api/boms/${bomId}/type`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    }),
                  'Tipe BoM berhasil diperbarui.',
                  { tables: REFRESH_SETS.bom }
                )
              }
              onSaveBomByproducts={(bomId, byproducts) =>
                runAction(
                  `bom-bp-${bomId}`,
                  () =>
                    apiRequest(`/api/boms/${bomId}/byproducts`, getToken, {
                      method: 'PUT',
                      body: JSON.stringify({ byproducts }),
                    }),
                  'Byproduct BoM berhasil disimpan.',
                  { tables: REFRESH_SETS.bom }
                )
              }
              onUpdateBomLineAlternativeGroup={(bomLineId, alternativeGroup) =>
                runAction(
                  `bom-alt-${bomLineId}`,
                  () =>
                    apiRequest(`/api/bom-lines/${bomLineId}/alternative-group`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify({ alternativeGroup }),
                    }),
                  'Grup alternatif komponen diperbarui.',
                  { tables: REFRESH_SETS.bom }
                )
              }
              onCreateSubcontractPo={(bomId, payload) =>
                runAction(
                  `sub-po-${bomId}`,
                  () =>
                    apiRequest(`/api/boms/${bomId}/subcontract-po`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'PO subkontrak berhasil dibuat dari BoM.',
                  // TODO: persempit daftar tabel untuk aksi PO subkontrak
                  ['manufacturing', 'purchase', 'inventory']
                )
              }
              onResupplySubcontractPo={(poId) =>
                runAction(
                  `sub-resupply-${poId}`,
                  () =>
                    apiRequest(`/api/purchase-orders/${poId}/subcontract-resupply`, getToken, {
                      method: 'POST',
                    }),
                  'Pengiriman bahan (resupply) ke vendor subkontrak dicatat.',
                  // TODO: persempit daftar tabel untuk aksi resupply subkontrak
                  ['manufacturing', 'purchase', 'inventory']
                )
              }
              onReceiveSubcontractPo={(poId, payload) =>
                runAction(
                  `sub-receive-${poId}`,
                  () =>
                    apiRequest(`/api/purchase-orders/${poId}/subcontract-receive`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload || {}),
                    }),
                  'Penerimaan produk jadi subkontrak berhasil dicatat.',
                  // TODO: persempit daftar tabel untuk aksi terima subkontrak
                  ['manufacturing', 'purchase', 'inventory']
                )
              }
              onBulkReplaceBomComponent={(payload) =>
                runAction(
                  'bom-bulk-replace',
                  () =>
                    apiRequest('/api/boms/bulk-replace-component', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Penggantian komponen massal berhasil dijalankan.',
                  { tables: REFRESH_SETS.bom }
                )
              }
              canImportData={
                workspace.activeCompany?.role === 'admin' ||
                workspace.user?.role === 'admin' ||
                Boolean(workspace.activeCompany?.allowedActions?.settings?.includes('import_data'))
              }
              getToken={getToken}
              onImportComplete={() => {
                refreshAfterMutation({ tables: REFRESH_SETS.bom });
              }}
              onToast={showToast}
            />
          )}

          {activeApp === 'quality' && (
            <OdooQualityView
              data={workspace}
              subMenu={subMenuMap.quality as QualitySubMenu}
              busyId={busyId}
              isLoading={isModuleLoading('quality')}
              onChangeSubMenu={(sub) => setAppSubMenu('quality', sub)}
              onCreateControlPoint={(payload) =>
                runAction(
                  'save-qcp',
                  () =>
                    apiRequest('/api/quality/control-points', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Titik Kontrol Kualitas (QCP) berhasil disimpan.'
                )
              }
              onUpdateControlPoint={(qcpId, patch) =>
                runAction(
                  'save-qcp',
                  () =>
                    apiRequest(`/api/quality/control-points/${qcpId}`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(patch),
                    }),
                  'Perubahan Titik Kontrol Kualitas disimpan.'
                )
              }
              onDeleteControlPoint={(qcpId) =>
                runAction(
                  `del-qcp-${qcpId}`,
                  () =>
                    apiRequest(`/api/quality/control-points/${qcpId}`, getToken, {
                      method: 'DELETE',
                    }),
                  'Titik Kontrol Kualitas dihapus.'
                )
              }
              onCreateCheck={(payload) =>
                runAction(
                  'create-check',
                  () =>
                    apiRequest('/api/quality/checks', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Pemeriksaan Kualitas baru berhasil dibuat.'
                )
              }
              onSyncChecks={() =>
                runAction(
                  'sync-qc',
                  () =>
                    apiRequest('/api/quality/checks/sync', getToken, {
                      method: 'POST',
                    }),
                  'Antrean pemeriksaan kualitas berhasil disinkronkan dari MO, PO, dan DO.'
                )
              }
              onEvaluateCheck={(checkId, payload) =>
                runAction(
                  `eval-qc-${checkId}`,
                  () =>
                    apiRequest(`/api/quality/checks/${checkId}/evaluate`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  payload.outcome === 'passed'
                    ? 'Pemeriksaan Kualitas dinyatakan LULUS & status lot diperbarui.'
                    : payload.outcome === 'failed'
                      ? 'Pemeriksaan Kualitas dinyatakan GAGAL & lot terkait ditandai.'
                      : 'Pemeriksaan Kualitas direset ke status Perlu Dicek.'
                )
              }
              onCreateAlert={(payload) =>
                runAction(
                  'save-alert',
                  () =>
                    apiRequest('/api/quality/alerts', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Peringatan Kualitas (Quality Alert) berhasil dibuat.'
                )
              }
              onUpdateAlert={(alertId, patch) =>
                runAction(
                  'save-alert',
                  () =>
                    apiRequest(`/api/quality/alerts/${alertId}`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(patch),
                    }),
                  'Peringatan Kualitas diperbarui.'
                )
              }
              onSaveConfig={(config) =>
                runAction(
                  'save-qc-config',
                  () =>
                    apiRequest('/api/quality/config', getToken, {
                      method: 'PUT',
                      body: JSON.stringify(config),
                    }),
                  'Konfigurasi Kualitas berhasil disimpan.'
                )
              }
              onAdjustLot={(lotId, payload) =>
                runAction(
                  `adj-lot-${lotId}`,
                  () =>
                    apiRequest(`/api/stock-lots/${lotId}`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    }),
                  'Status QC Lot berhasil diperbarui.'
                )
              }
              onDecideQcIncoming={(qcId, payload) =>
                runAction(
                  `decide-qc-${qcId}`,
                  () =>
                    apiRequest(`/api/qc-inspections/${qcId}/decide`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  payload.decision === 'conditional_sort'
                    ? 'Instruksi sortir dikirim ke Gudang (stok tetap di Karantina).'
                    : 'Keputusan QC Incoming disimpan & dikunci. Menunggu validasi stok oleh Gudang.'
                )
              }
              onConfirmQcSorting={(sortId, payload) =>
                runAction(
                  `confirm-sort-${sortId}`,
                  () =>
                    apiRequest(`/api/qc-sorting/${sortId}/confirm-qc`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload || {}),
                    }),
                  'Hasil sortir dikonfirmasi & dikunci QC. Gudang kini dapat memvalidasi pindah stok.'
                )
              }
              onJumpToApp={selectApp}
            />
          )}

          {activeApp === 'shopfloor' && (
            <OdooShopFloorView
              data={workspace}
              subMenu={subMenuMap.shopfloor as ShopFloorSubMenu}
              busyId={busyId}
              isLoading={isModuleLoading('shopfloor')}
              onJumpToApp={selectApp}
              onAdvanceStage={(moId, nextStage, qcNotes) =>
                runAction(
                  `advance-mo-${moId}`,
                  () =>
                    apiRequest(`/api/manufacturing-orders/${moId}/stage`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ nextStage, qcNotes }),
                    }),
                  'Tahap Shop Floor diperbarui.',
                  { tables: REFRESH_SETS.mo },
                  { onSuccess: patchManufacturingOrders }
                )
              }
            />
          )}

          {activeApp === 'inventory' && (
            <OdooInventoryView
              data={workspace}
              subMenu={subMenuMap.inventory as InventorySubMenu}
              busyId={busyId}
              isLoading={isModuleLoading('inventory')}
              onChangeSubMenu={(sub) => setAppSubMenu('inventory', sub)}
              onCreateProduct={handleCreateProduct}
              onUpdateProduct={handleUpdateProduct}
              onOpenAddLot={(productId) => setModal({ type: 'add_lot', productId })}
              onOpenReceiveCmr={(receiptId) => setModal({ type: 'receive_cmr', receiptId })}
              onAdjustLot={(lotId, payload) =>
                runAction(
                  `adj-lot-${lotId}`,
                  () =>
                    apiRequest(`/api/stock-lots/${lotId}`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    }),
                  'Penyesuaian stok lot berhasil disimpan.'
                )
              }
              onReceivePo={(poId) =>
                runAction(
                  `receive-po-${poId}`,
                  () =>
                    apiRequest(`/api/purchase-orders/${poId}/receive`, getToken, {
                      method: 'POST',
                    }),
                  'Bahan PO diterima ke gudang pabrik.'
                )
              }
              onDeliverSo={(soId, qtyDelivered) =>
                runAction(
                  `deliver-so-${soId}`,
                  () =>
                    apiRequest(`/api/sales-orders/${soId}/deliver`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(
                        qtyDelivered !== undefined ? { qtyDelivered } : {}
                      ),
                    }),
                  'Delivery Order (DO) berhasil divalidasi Gudang. Tim Marketing kini dapat membuat Faktur.'
                )
              }
              onRunReplenishmentPo={(payload) =>
                runAction(
                  `replenish-${payload.productId}`,
                  () =>
                    apiRequest('/api/purchase-orders', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Penjadwal pengadaan membuat Permintaan Penawaran (RFQ) baru.'
                )
              }
              onCheckComponentPicking={(pickingId) =>
                runAction(
                  `check-pick-${pickingId}`,
                  () =>
                    apiRequest(`/api/component-pickings/${pickingId}/check-availability`, getToken, {
                      method: 'POST',
                    }),
                  'Status ketersediaan stok lot FEFO berhasil diperbarui.',
                  { tables: REFRESH_SETS.moWithPickLines }
                )
              }
              onCancelComponentPicking={(pickingId, reason) =>
                runAction(
                  `cancel-pick-${pickingId}`,
                  () =>
                    apiRequest(`/api/component-pickings/${pickingId}/cancel`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ reason }),
                    }),
                  'Dokumen Internal Transfer Picking dibatalkan & reservasi dilepas.',
                  { tables: REFRESH_SETS.moWithPickLines }
                )
              }
              onConfirmPickingReceipt={(pickingId, notes) =>
                runAction(
                  `confirm-pick-${pickingId}`,
                  () =>
                    apiRequest(`/api/component-pickings/${pickingId}/confirm-receipt`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ notes }),
                    }),
                  'Penerimaan bahan di lantai produksi terkonfirmasi.',
                  { tables: REFRESH_SETS.moWithPickLines }
                )
              }
              onPickComponent={(pickingId, payload) =>
                runAction(
                  `pick-comp-${pickingId}`,
                  () =>
                    apiRequest(`/api/component-pickings/${pickingId}/pick`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload || {}),
                    }),
                  'Komponen berhasil dipicking (FEFO) ke lokasi Produksi (menunggu konfirmasi Produksi).',
                  { tables: REFRESH_SETS.moWithPickLines }
                )
              }
              onReceiveFgTransfer={(transferId, payload) =>
                runAction(
                  `fg-recv-${transferId}`,
                  () =>
                    apiRequest(`/api/fg-transfers/${transferId}/receive`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload || {}),
                    }),
                  'Barang Jadi (FG) diterima di WH-SHI/FG dengan kepemilikan tetap milik Trading (siap kirim).',
                  ['inventory', 'manufacturing', 'sales']
                )
              }
              onReceiveMaterialReturn={(returnId, notes) =>
                runAction(
                  `mat-ret-${returnId}`,
                  () =>
                    apiRequest(`/api/material-returns/${returnId}/receive`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ notes }),
                    }),
                  'Retur material diterima kembali ke gudang & stok lot diperbarui.',
                  ['inventory', 'manufacturing']
                )
              }
              onApprovePr={(prId, notes) =>
                runAction(
                  `approve-pr-${prId}`,
                  () =>
                    apiRequest(`/api/purchase-requests/${prId}/approve`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ notes }),
                    }),
                  'Purchase Request disetujui (siap dikonversi menjadi PO Trading).',
                  ['inventory', 'purchase', 'manufacturing']
                )
              }
              onRejectPr={(prId, notes) =>
                runAction(
                  `reject-pr-${prId}`,
                  () =>
                    apiRequest(`/api/purchase-requests/${prId}/reject`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ notes }),
                    }),
                  'Purchase Request ditolak.',
                  ['inventory', 'purchase', 'manufacturing']
                )
              }
              onConvertPrsToPo={async (payload) => {
                setBusyId('convert-pr-to-po');
                const debugPerf = isDebugPerfEnabled();
                try {
                  const tMut0 = debugPerf ? performance.now() : 0;
                  const created = await apiRequest<{ id: number; poNumber: string }>(
                    '/api/purchase-requests/convert-to-po',
                    getToken,
                    {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }
                  );
                  const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                  setBusyId(null);
                  showToast(
                    'ok',
                    `PO Trading ${created?.poNumber || ''} berhasil diterbitkan (Ship-To Gudang PT SHI).`
                  );
                  refreshAfterMutation({ tables: REFRESH_SETS.purchaseOrder });
                  if (debugPerf) {
                    logDebugPerf('action', {
                      action: 'convert-pr-to-po',
                      mutationMs,
                      refreshScheduled: true,
                      refreshTables: REFRESH_SETS.purchaseOrder,
                    });
                  }
                  return created?.id;
                } catch (err: unknown) {
                  showToast(
                    'err',
                    translateApiError(
                      err,
                      makeTranslator(activePreferences.language),
                      'Gagal mengonversi PR menjadi PO atas nama Trading.'
                    )
                  );
                  return undefined;
                } finally {
                  setBusyId(null);
                }
              }}
              onOpenPurchasePo={(poId) => {
                if (!canAccessApp('purchase')) {
                  showToast('err', 'Akses ke modul Pembelian ditutup untuk akun Anda.');
                  return;
                }
                setJumpPoId(poId);
                setSubMenuMap((prev) => ({ ...prev, purchase: 'rfq' }));
                setActiveApp('purchase');
                setLastApp('purchase');
              }}
              onCreateGoodsReceipt={(payload) =>
                runAction(
                  'create-gr',
                  () =>
                    apiRequest('/api/goods-receipts', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Goods Receipt tercatat ke WH-SHI/Quarantine (Owner: Trading).'
                )
              }
              onCreateQcFromGr={(grId, notes) =>
                runAction(
                  `create-qc-gr-${grId}`,
                  () =>
                    apiRequest(`/api/goods-receipts/${grId}/create-qc`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ notes }),
                    }),
                  'Form QC Incoming berhasil dibuat & dikirim ke antrean QC.'
                )
              }
              onSubmitWarehouseSorting={(sortId, payload) =>
                runAction(
                  `sort-wh-${sortId}`,
                  () =>
                    apiRequest(`/api/qc-sorting/${sortId}/submit-warehouse`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Hasil sortir OK/NG berhasil dikirim ke tim QC untuk konfirmasi.'
                )
              }
              onValidateQcIncomingStock={(qcId, payload) =>
                runAction(
                  `val-qc-stock-${qcId}`,
                  () =>
                    apiRequest(`/api/qc-inspections/${qcId}/validate-stock`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload || {}),
                    }),
                  'Validasi pindah stok selesai (WH-SHI/RM / WH-SHI/Reject) & kesiapan MO diperbarui.'
                )
              }
              onValidateVendorReturnPickup={(returnId, payload) =>
                runAction(
                  `pickup-vr-${returnId}`,
                  () =>
                    apiRequest(`/api/vendor-returns/${returnId}/validate-pickup`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Pickup retur vendor tervalidasi & stok WH-SHI/Reject diperbarui.'
                )
              }
              onCreateRejectManual={(payload) =>
                runAction(
                  'create-manual-reject',
                  () =>
                    apiRequest('/api/reject-records', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Barang reject berhasil dicatat ke WH-SHI/Reject.'
                )
              }
              onCreateDi={(payload) =>
                runAction(
                  'create-di',
                  () =>
                    apiRequest('/api/delivery-instructions', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  payload.autoSend
                    ? 'Delivery Instruction dibuat & dikirim ke Gudang SHI.'
                    : 'Draft Delivery Instruction berhasil disimpan.',
                  ['inventory', 'sales']
                )
              }
              onSendDi={(diId, autoCreateInternalDo) =>
                runAction(
                  `send-di-${diId}`,
                  () =>
                    apiRequest(`/api/delivery-instructions/${diId}/send`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ autoCreateInternalDo: Boolean(autoCreateInternalDo) }),
                    }),
                  'Delivery Instruction dikirim ke Gudang SHI.',
                  ['inventory', 'sales']
                )
              }
              onCreateInternalDo={(payload) =>
                runAction(
                  `create-int-do-di-${payload.deliveryInstructionId || payload.salesOrderId || 'so'}`,
                  () =>
                    apiRequest('/api/internal-dos', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Draft Internal Warehouse DO berhasil dibuat.',
                  ['inventory', 'sales']
                )
              }
              onPickInternalDo={(doId, payload) =>
                runAction(
                  `pick-int-do-${doId}`,
                  () =>
                    apiRequest(`/api/internal-dos/${doId}/pick`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Picking FG (FEFO) selesai & Internal DO siap divalidasi Gudang.',
                  ['inventory']
                )
              }
              onValidateInternalDo={(doId) =>
                runAction(
                  `val-int-do-${doId}`,
                  () =>
                    apiRequest(`/api/internal-dos/${doId}/validate`, getToken, {
                      method: 'POST',
                    }),
                  'Internal DO divalidasi: stok WH-SHI/FG dipotong 1x & siap Surat Jalan Trading.',
                  ['inventory', 'sales']
                )
              }
              onCreateCustomerDo={(payload) =>
                runAction(
                  `create-cust-do-${payload.internalWarehouseDoId}`,
                  () =>
                    apiRequest('/api/customer-dos', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Surat Jalan Customer (Trading) berhasil diterbitkan (stock_impact = none).',
                  ['inventory', 'sales']
                )
              }
              onUpdateCustomerDoTracking={(custDoId, payload) =>
                runAction(
                  `track-cdo-${custDoId}`,
                  () =>
                    apiRequest(`/api/customer-dos/${custDoId}/tracking`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Status pengiriman Surat Jalan diperbarui.',
                  ['inventory']
                )
              }
              onJumpToMo={(moId) => {
                setJumpMoId(moId);
                setSubMenuMap((prev) => ({ ...prev, manufacturing: 'operations' }));
                setActiveApp('manufacturing');
                setLastApp('manufacturing');
              }}
              filterMoId={jumpInventoryMoId}
              onClearFilterMoId={() => setJumpInventoryMoId(null)}
              jumpReceiptSearch={jumpReceiptSearch}
              jumpReceiptBackorder={jumpReceiptBackorder}
              onConsumeJumpReceipt={() => {
                setJumpReceiptSearch(null);
                setJumpReceiptBackorder(false);
              }}
              onCreateStockScrap={(payload) =>
                runAction(
                  `scrap-lot-${payload.lotId}`,
                  () =>
                    apiRequest('/api/stock-scraps', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Pembuangan stok (Scrap) & jurnal stok berhasil dicatat.',
                  ['inventory', 'manufacturing']
                )
              }
              onCreateMoUnbuild={(payload) =>
                runAction(
                  'create-mo-unbuild',
                  () =>
                    apiRequest('/api/mo-unbuilds', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Produk berhasil dibongkar (Unbuild) & komponen dikembalikan ke stok.',
                  ['inventory', 'manufacturing']
                )
              }
              onUpsertReorderRule={(payload) =>
                runAction(
                  `reorder-rule-${payload.productId}`,
                  () =>
                    apiRequest('/api/reorder-rules', getToken, {
                      method: 'PUT',
                      body: JSON.stringify(payload),
                    }),
                  'Aturan reorder produk (min/max/lead time) berhasil disimpan.',
                  ['inventory', 'manufacturing', 'purchase']
                )
              }
              onRunScheduler={async () => {
                setBusyId('run-scheduler');
                const debugPerf = isDebugPerfEnabled();
                try {
                  const tMut0 = debugPerf ? performance.now() : 0;
                  const res = await apiRequest<{
                    checkedRules: number;
                    createdMos: Array<{ moNumber: string }>;
                    createdPrs: Array<{ prNumber: string }>;
                  }>('/api/replenishment/run-scheduler', getToken, {
                    method: 'POST',
                  });
                  const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                  setBusyId(null);
                  showToast(
                    'ok',
                    `Scheduler selesai: ${res.checkedRules} aturan dicek, ${res.createdMos.length} Draft MO & ${res.createdPrs.length} PR dibuat.`
                  );
                  refreshAfterMutation({ tables: REFRESH_SETS.scheduler });
                  if (debugPerf) {
                    logDebugPerf('action', {
                      action: 'run-scheduler',
                      mutationMs,
                      refreshScheduled: true,
                      refreshTables: REFRESH_SETS.scheduler,
                    });
                  }
                } catch (err: unknown) {
                  showToast(
                    'err',
                    translateApiError(
                      err,
                      makeTranslator(activePreferences.language),
                      'Gagal menjalankan scheduler pengadaan.'
                    )
                  );
                } finally {
                  setBusyId(null);
                }
              }}
              onJumpToApp={selectApp}
              canImportData={
                workspace.activeCompany?.role === 'admin' ||
                workspace.user?.role === 'admin' ||
                Boolean(workspace.activeCompany?.allowedActions?.settings?.includes('import_data'))
              }
              onImportComplete={() => {
                refreshAfterMutation({ tables: ['products'] });
              }}
              onToast={showToast}
            />
          )}

          {activeApp === 'purchase' && (
            <OdooPurchaseView
              data={workspace}
              subMenu={subMenuMap.purchase as PurchaseSubMenu}
              busyId={busyId}
              isLoading={isModuleLoading('purchase')}
              onChangeSubMenu={(sub) => setAppSubMenu('purchase', sub)}
              onCreatePo={async (payload) => {
                setBusyId('save-po');
                const debugPerf = isDebugPerfEnabled();
                try {
                  const tMut0 = debugPerf ? performance.now() : 0;
                  const created = await apiRequest<{ id: number }>(
                    '/api/purchase-orders',
                    getToken,
                    {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }
                  );
                  const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                  setBusyId(null);
                  showToast('ok', 'Permintaan Penawaran / Order Pembelian berhasil dibuat.');
                  refreshAfterMutation({ tables: REFRESH_SETS.purchaseOrder });
                  if (debugPerf) {
                    logDebugPerf('action', {
                      action: 'save-po',
                      mutationMs,
                      refreshScheduled: true,
                      refreshTables: REFRESH_SETS.purchaseOrder,
                    });
                  }
                  return created?.id;
                } catch (err: unknown) {
                  showToast(
                    'err',
                    translateApiError(
                      err,
                      makeTranslator(activePreferences.language),
                      'Gagal membuat Order Pembelian.'
                    )
                  );
                  return undefined;
                } finally {
                  setBusyId(null);
                }
              }}
              onUpdatePo={(poId, payload) =>
                runAction(
                  'save-po',
                  () =>
                    apiRequest(`/api/purchase-orders/${poId}`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    }),
                  'Perubahan Order Pembelian tersimpan.'
                )
              }
              onUpdatePoState={(poId, state) =>
                runAction(
                  `order-po-${poId}`,
                  () =>
                    apiRequest(`/api/purchase-orders/${poId}/state`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ state }),
                    }),
                  state === 'ordered'
                    ? 'Order Pembelian (SPB) dikonfirmasi / dibuka kembali.'
                    : state === 'sent'
                      ? 'Permintaan Penawaran (PPw) dikirim ke vendor.'
                      : state === 'locked'
                        ? 'Purchase Order dikunci (Locked).'
                        : state === 'received'
                          ? 'Purchase Order dibuka kembali.'
                          : state === 'cancelled'
                            ? 'Dokumen pembelian dibatalkan.'
                            : 'Status pembelian diperbarui.'
                )
              }
              onTogglePoPriority={(poId, priority) =>
                runAction(
                  `priority-po-${poId}`,
                  () =>
                    apiRequest(`/api/purchase-orders/${poId}/priority`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify({ priority }),
                    }),
                  priority ? 'PO ditandai prioritas.' : 'Tanda prioritas PO dihapus.',
                  { tables: ['purchaseOrders'] },
                  {
                    onSuccess: () => {
                      setWorkspace((prev) =>
                        prev
                          ? {
                              ...prev,
                              purchaseOrders: prev.purchaseOrders.map((po) =>
                                po.id === poId ? { ...po, priority } : po
                              ),
                            }
                          : prev
                      );
                    },
                  }
                )
              }
              onLoadPoMessages={async (poId) => {
                const res = await apiRequest<{ messages: PoMessage[] }>(
                  `/api/purchase-orders/${poId}/messages`,
                  getToken
                );
                return Array.isArray(res?.messages) ? res.messages : [];
              }}
              onCreatePoMessage={async (poId, payload) => {
                const res = await apiRequest<{ message: PoMessage }>(
                  `/api/purchase-orders/${poId}/messages`,
                  getToken,
                  {
                    method: 'POST',
                    body: JSON.stringify(payload),
                  }
                );
                return res?.message ?? null;
              }}
              onTogglePoActivity={async (poId, messageId, done) => {
                const res = await apiRequest<{ message: PoMessage }>(
                  `/api/purchase-orders/${poId}/messages/${messageId}`,
                  getToken,
                  {
                    method: 'PATCH',
                    body: JSON.stringify({ done }),
                  }
                );
                return res?.message ?? null;
              }}
              onBulkCreateVendorBills={async (poIds, state = 'draft') => {
                const res = await apiRequest<{
                  createdCount: number;
                  failedCount: number;
                  results: Array<{
                    poId: number;
                    poNumber: string;
                    ok: boolean;
                    invoiceId?: number;
                    invoiceNumber?: string;
                    message: string;
                  }>;
                }>('/api/purchase-orders/bulk-bills', getToken, {
                  method: 'POST',
                  body: JSON.stringify({ poIds, state }),
                });
                if (res.createdCount > 0) {
                  await loadWorkspace({
                    tables: ['purchaseOrders', 'invoices'],
                    background: true,
                    merge: true,
                    silent: true,
                  });
                }
                return res;
              }}
              onBulkDeletePos={async (poIds) => {
                const res = await apiRequest<{
                  deletedIds: number[];
                  deletedCount: number;
                  failedCount: number;
                  results: Array<{
                    poId: number;
                    poNumber: string;
                    ok: boolean;
                    message: string;
                  }>;
                }>('/api/purchase-orders/bulk-delete', getToken, {
                  method: 'POST',
                  body: JSON.stringify({ poIds }),
                });
                if (res.deletedCount > 0) {
                  setWorkspace((prev) =>
                    prev
                      ? {
                          ...prev,
                          purchaseOrders: prev.purchaseOrders.filter(
                            (po) => !res.deletedIds.includes(po.id)
                          ),
                        }
                      : prev
                  );
                  await loadWorkspace({
                    tables: ['purchaseOrders'],
                    background: true,
                    merge: true,
                    silent: true,
                  });
                }
                return res;
              }}
              onBulkPrintPosPdf={async (poIds, variant, docLang) => {
                const { blob, filename } = await apiDownloadBlob(
                  '/api/purchase-orders/bulk-pdf',
                  getToken,
                  {
                    method: 'POST',
                    body: JSON.stringify({ poIds, variant, ...(docLang ? { docLang } : {}) }),
                  }
                );
                const fallbackName =
                  variant === 'rfq'
                    ? `Request_for_Quotation_${poIds.length}_PO.pdf`
                    : `Purchase_Orders_${poIds.length}_PO.pdf`;
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = filename || fallbackName;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
              onReceivePo={(poId) =>
                runAction(
                  `receive-po-${poId}`,
                  () =>
                    apiRequest(`/api/purchase-orders/${poId}/receive`, getToken, {
                      method: 'POST',
                    }),
                  'Bahan PO diterima ke gudang pabrik & kesiapan MO diperbarui.'
                )
              }
              onOpenReceiveCmr={(receiptId) => setModal({ type: 'receive_cmr', receiptId })}
              onCreateProduct={handleCreateProduct}
              onUpdateProduct={handleUpdateProduct}
              onOpenNewPartner={() => setModal({ type: 'new_partner' })}
              onOpenReceipts={(poNumber, backorderOnly) => {
                if (!canAccessApp('inventory')) {
                  return false;
                }
                setJumpReceiptSearch(poNumber);
                setJumpReceiptBackorder(Boolean(backorderOnly));
                setSubMenuMap((prev) => ({ ...prev, inventory: 'receipts' }));
                setActiveApp('inventory');
                setLastApp('inventory');
                return true;
              }}
              onJumpToApp={selectApp}
              jumpPoId={jumpPoId}
              onConsumeJumpPoId={() => setJumpPoId(null)}
              filterMoId={jumpPurchaseMoId}
              onClearFilterMoId={() => setJumpPurchaseMoId(null)}
              onCreateShiSoFromPo={async (poId) => {
                const busyKey = `shi-so-from-po-${poId}`;
                setBusyId(busyKey);
                const debugPerf = isDebugPerfEnabled();
                try {
                  const tMut0 = debugPerf ? performance.now() : 0;
                  const created = await apiRequest<{ id: number; orderNumber: string }>(
                    `/api/shi/intercompany-pos/${poId}/create-sales-order`,
                    getToken,
                    { method: 'POST' }
                  );
                  const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                  setBusyId(null);
                  showToast(
                    'ok',
                    `Draft Sales Order Jasa Maklon ${created?.orderNumber || ''} berhasil dibuat di PT SHI.`
                  );
                  const targetTables =
                    created?.id && canAccessApp('sales')
                      ? REFRESH_SETS.salesWithPo
                      : REFRESH_SETS.purchaseOrder;
                  refreshAfterMutation({ tables: targetTables });
                  if (debugPerf) {
                    logDebugPerf('action', {
                      action: busyKey,
                      mutationMs,
                      refreshScheduled: true,
                      refreshTables: targetTables,
                    });
                  }
                  if (created?.id && canAccessApp('sales')) {
                    setJumpSoId(created.id);
                    setSubMenuMap((prev) => ({ ...prev, sales: 'quotations' }));
                    setActiveApp('sales');
                    setLastApp('sales');
                  }
                  return created?.id;
                } catch (err: unknown) {
                  showToast(
                    'err',
                    translateApiError(
                      err,
                      makeTranslator(activePreferences.language),
                      'Gagal membuat Sales Order Jasa Maklon SHI.'
                    )
                  );
                  return undefined;
                } finally {
                  setBusyId(null);
                }
              }}
              onOpenSalesOrder={(soId) => {
                if (!canAccessApp('sales')) {
                  showToast('err', 'Akses ke modul Penjualan ditutup untuk akun Anda.');
                  return;
                }
                setJumpSoId(soId);
                setSubMenuMap((prev) => ({ ...prev, sales: 'quotations' }));
                setActiveApp('sales');
                setLastApp('sales');
              }}
              onApprovePr={(prId, notes) =>
                runAction(
                  `approve-pr-${prId}`,
                  () =>
                    apiRequest(`/api/purchase-requests/${prId}/approve`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ notes }),
                    }),
                  'Purchase Request disetujui (siap dibuatkan RFQ/PO).'
                )
              }
              onRejectPr={(prId, notes) =>
                runAction(
                  `reject-pr-${prId}`,
                  () =>
                    apiRequest(`/api/purchase-requests/${prId}/reject`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ notes }),
                    }),
                  'Purchase Request ditolak.'
                )
              }
              onOpenManufacturingOrder={(moId) => {
                setJumpMoId(moId);
                setSubMenuMap((prev) => ({ ...prev, manufacturing: 'operations' }));
                setActiveApp('manufacturing');
                setLastApp('manufacturing');
              }}
              onConvertPrsToPo={async (payload) => {
                setBusyId('convert-pr-to-po');
                const debugPerf = isDebugPerfEnabled();
                try {
                  const tMut0 = debugPerf ? performance.now() : 0;
                  const created = await apiRequest<{ id: number; poNumber: string }>(
                    '/api/purchase-requests/convert-to-po',
                    getToken,
                    {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }
                  );
                  const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                  setBusyId(null);
                  showToast(
                    'ok',
                    `PO Trading ${created?.poNumber || ''} berhasil diterbitkan (Ship-To Gudang PT SHI).`
                  );
                  refreshAfterMutation({ tables: REFRESH_SETS.purchaseOrder });
                  if (debugPerf) {
                    logDebugPerf('action', {
                      action: 'convert-pr-to-po',
                      mutationMs,
                      refreshScheduled: true,
                      refreshTables: REFRESH_SETS.purchaseOrder,
                    });
                  }
                  return created?.id;
                } catch (err: unknown) {
                  showToast(
                    'err',
                    translateApiError(
                      err,
                      makeTranslator(activePreferences.language),
                      'Gagal mengonversi PR menjadi PO atas nama Trading.'
                    )
                  );
                  return undefined;
                } finally {
                  setBusyId(null);
                }
              }}
              onCreateVendorBillFromPo={async (poId, state) => {
                const busyKey = `create-bill-po-${poId}`;
                setBusyId(busyKey);
                const debugPerf = isDebugPerfEnabled();
                try {
                  const tMut0 = debugPerf ? performance.now() : 0;
                  const created = await apiRequest<{ id: number; invoiceNumber: string }>(
                    `/api/purchase-orders/${poId}/create-bill`,
                    getToken,
                    {
                      method: 'POST',
                      body: JSON.stringify({ state: state || 'draft' }),
                    }
                  );
                  const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                  setBusyId(null);
                  showToast(
                    'ok',
                    `Vendor Bill ${created?.invoiceNumber || ''} diterbitkan atas nama Trading (Ship-To Gudang SHI).`
                  );
                  refreshAfterMutation({ tables: REFRESH_SETS.purchaseBill });
                  if (debugPerf) {
                    logDebugPerf('action', {
                      action: busyKey,
                      mutationMs,
                      refreshScheduled: true,
                      refreshTables: REFRESH_SETS.purchaseBill,
                    });
                  }
                  return created?.id;
                } catch (err: unknown) {
                  showToast(
                    'err',
                    translateApiError(
                      err,
                      makeTranslator(activePreferences.language),
                      'Gagal membuat Vendor Bill Trading.'
                    )
                  );
                  return undefined;
                } finally {
                  setBusyId(null);
                }
              }}
              onUpdateVendorReturnStage={(returnId, payload) =>
                runAction(
                  `vr-stage-${returnId}`,
                  () =>
                    apiRequest(`/api/vendor-returns/${returnId}/purchasing-stage`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    }),
                  payload.status === 'waiting_pickup'
                    ? 'Jadwal pickup vendor disimpan & dikirim ke antrean Gudang PT SHI.'
                    : payload.status === 'contacted'
                      ? 'Status retur diperbarui ke Vendor Dihubungi.'
                      : 'Dokumen Retur Vendor dibatalkan.'
                )
              }
              onOpenVendorBills={() => {
                if (!canAccessApp('invoicing')) {
                  showToast('err', 'Akses ke modul Akuntansi ditutup untuk akun Anda.');
                  return;
                }
                setAppSubMenu('invoicing', 'vendor_bills');
                setActiveApp('invoicing');
                setLastApp('invoicing');
              }}
            />
          )}

          {activeApp === 'invoicing' && (
            <OdooAccountingView
              data={workspace}
              subMenu={subMenuMap.invoicing as AccountingSubMenu}
              busyId={busyId}
              isLoading={isModuleLoading('invoicing')}
              onChangeSubMenu={(sub) => setAppSubMenu('invoicing', sub)}
              onCreateInvoice={(payload) =>
                runAction(
                  'create-invoice',
                  () =>
                    apiRequest('/api/invoices', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Dokumen akuntansi berhasil dibuat.'
                )
              }
              onUpdateInvoiceState={(invoiceId, state) =>
                runAction(
                  `inv-${invoiceId}`,
                  () =>
                    apiRequest(`/api/invoices/${invoiceId}/state`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ state }),
                    }),
                  'Status pembayaran berhasil diperbarui.'
                )
              }
              onCreateVendorBillFromPo={(poId, state) =>
                runAction(
                  `create-bill-po-${poId}`,
                  () =>
                    apiRequest(`/api/purchase-orders/${poId}/create-bill`, getToken, {
                      method: 'POST',
                      body: JSON.stringify({ state: state || 'draft' }),
                    }),
                  'Vendor Bill atas nama Trading (Ship-To Gudang SHI) berhasil dibuat.'
                )
              }
              onCreateTradingSalesInvoiceDraft={handleCreateTradingSalesInvoiceDraft}
              onCreateShiServiceInvoiceDraft={handleCreateShiServiceInvoiceDraft}
              onPostStep6Invoice={(invoiceId) =>
                runAction(
                  `post-inv-${invoiceId}`,
                  () =>
                    apiRequest(`/api/invoices/${invoiceId}/post`, getToken, {
                      method: 'POST',
                    }),
                  'Faktur berhasil di-Posting Finance & kuantitas tertagih SO diperbarui.',
                  ['invoicing', 'sales']
                )
              }
              onPayStep6Invoice={(invoiceId, payload) =>
                runAction(
                  `pay-inv-${invoiceId}`,
                  () =>
                    apiRequest(`/api/invoices/${invoiceId}/pay`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload || {}),
                    }),
                  'Pembayaran berhasil dicatat & jurnal pembayaran otomatis terposting.',
                  ['invoicing', 'sales']
                )
              }
              onCreateManualJournal={(payload) =>
                runAction(
                  'create-manual-journal',
                  () =>
                    apiRequest('/api/accounting/journal-entries', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Entri jurnal manual berhasil disimpan.',
                  ['invoicing']
                )
              }
              onPostJournalEntry={(entryId) =>
                runAction(
                  `post-je-${entryId}`,
                  () =>
                    apiRequest(`/api/accounting/journal-entries/${entryId}/post`, getToken, {
                      method: 'POST',
                    }),
                  'Jurnal berhasil diposting ke Buku Besar.',
                  ['invoicing']
                )
              }
              onReverseJournalEntry={(entryId, payload) =>
                runAction(
                  `rev-je-${entryId}`,
                  () =>
                    apiRequest(`/api/accounting/journal-entries/${entryId}/reverse`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload || {}),
                    }),
                  'Jurnal pembalik (reversal) berhasil diterbitkan.',
                  ['invoicing']
                )
              }
              onUpdateAccountingConfig={(payload) =>
                runAction(
                  'save-acc-config',
                  () =>
                    apiRequest('/api/accounting/config', getToken, {
                      method: 'PUT',
                      body: JSON.stringify(payload),
                    }),
                  'Pemetaan akun default perusahaan berhasil diperbarui.',
                  ['invoicing']
                )
              }
              onCreateBankAccount={(payload) =>
                runAction(
                  'create-bank-account',
                  () =>
                    apiRequest('/api/accounting/bank-accounts', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Rekening bank perusahaan berhasil ditambahkan.',
                  ['invoicing']
                )
              }
              onUpdateBankAccount={(bankId, payload) =>
                runAction(
                  `update-bank-${bankId}`,
                  () =>
                    apiRequest(`/api/accounting/bank-accounts/${bankId}`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    }),
                  'Rekening bank perusahaan berhasil diperbarui.',
                  ['invoicing']
                )
              }
              onUpdateTaxConfig={(taxId, payload) =>
                runAction(
                  `update-tax-${taxId}`,
                  () =>
                    apiRequest(`/api/accounting/taxes/${taxId}`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    }),
                  'Konfigurasi pajak perusahaan berhasil diperbarui.',
                  ['invoicing']
                )
              }
              onUpdateFiscalPeriodStatus={(periodId, status) =>
                runAction(
                  `fp-${periodId}`,
                  () =>
                    apiRequest(`/api/accounting/fiscal-periods/${periodId}`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify({ status }),
                    }),
                  status === 'open'
                    ? 'Periode fiskal dibuka kembali.'
                    : `Periode fiskal dikunci (${status}).`,
                  ['invoicing']
                )
              }
              onBackfillJournals={() =>
                runAction(
                  'backfill-journals',
                  () =>
                    apiRequest('/api/accounting/backfill-journals', getToken, {
                      method: 'POST',
                    }),
                  'Jurnal otomatis untuk dokumen historis berhasil dilengkapi.',
                  ['invoicing']
                )
              }
              onFetchAccountingReport={(reportType, params) => {
                const qs = new URLSearchParams({ type: reportType });
                if (params?.dateFrom) qs.set('dateFrom', params.dateFrom);
                if (params?.dateTo) qs.set('dateTo', params.dateTo);
                if (params?.accountId) qs.set('accountId', String(params.accountId));
                return apiRequest<Record<string, unknown>>(
                  `/api/accounting/reports?${qs.toString()}`,
                  getToken
                );
              }}
              onCreateAccount={(payload) =>
                runAction(
                  'create-coa',
                  () =>
                    apiRequest('/api/accounts', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Akun baru berhasil ditambahkan ke Bagan Akun.'
                )
              }
              onUpdateAccount={(accountId, payload) =>
                runAction(
                  `coa-${accountId}`,
                  () =>
                    apiRequest(`/api/accounts/${accountId}`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    }),
                  'Bagan Akun diperbarui.'
                )
              }
              onImportAccounts={(rows) =>
                runAction(
                  'import-coa',
                  () =>
                    apiRequest('/api/accounts/import', getToken, {
                      method: 'POST',
                      body: JSON.stringify({ rows }),
                    }),
                  'Impor Bagan Akun berhasil diproses.'
                )
              }
              onDeleteAccount={(accountId) =>
                runAction(
                  `del-coa-${accountId}`,
                  () =>
                    apiRequest(`/api/accounts/${accountId}`, getToken, {
                      method: 'DELETE',
                    }),
                  'Akun berhasil dihapus.'
                )
              }
              onCreateProduct={handleCreateProduct}
              onUpdateProduct={handleUpdateProduct}
              onOpenNewPartner={() => setModal({ type: 'new_partner' })}
              onJumpToApp={selectApp}
              jumpInvoiceId={jumpInvoiceId}
              onConsumeJumpInvoiceId={() => setJumpInvoiceId(null)}
            />
          )}

          {activeApp === 'expenses' && (
            <OdooExpensesView
              data={workspace}
              subMenu={subMenuMap.expenses as ExpensesSubMenu}
              getToken={getToken}
              onChangeSubMenu={(sub) => setAppSubMenu('expenses', sub)}
              onToast={showToast}
            />
          )}

          {activeApp === 'repair' && (
            <OdooRepairView
              data={workspace}
              subMenu={subMenuMap.repair as RepairSubMenu}
              getToken={getToken}
              onToast={showToast}
              onJumpToSalesOrder={(soId) => {
                if (!canAccessApp('sales')) {
                  showToast('err', translate(activePreferences.language, 'toast.accessDeniedApp'));
                  return;
                }
                setJumpSoId(soId);
                setSubMenuMap((prev) => ({ ...prev, sales: 'orders' }));
                setActiveApp('sales');
                setLastApp('sales');
                setOpenDropdownId(null);
              }}
              onJumpToInvoice={(invoiceId) => {
                if (!canAccessApp('invoicing')) {
                  showToast('err', translate(activePreferences.language, 'toast.accessDeniedApp'));
                  return;
                }
                setJumpInvoiceId(invoiceId);
                setSubMenuMap((prev) => ({ ...prev, invoicing: 'customer_invoices' }));
                setActiveApp('invoicing');
                setLastApp('invoicing');
                setOpenDropdownId(null);
                refreshAfterMutation({ tables: REFRESH_SETS.invoiceDraft });
              }}
              jumpRepairId={jumpRepairId}
              onConsumeJumpRepairId={() => setJumpRepairId(null)}
            />
          )}

          {activeApp === 'contacts' && (
            <OdooContactsView
              data={workspace}
              subMenu={subMenuMap.contacts as ContactsSubMenu}
              isLoading={isModuleLoading('contacts')}
              canImportData={
                workspace.activeCompany?.role === 'admin' ||
                workspace.user?.role === 'admin' ||
                Boolean(workspace.activeCompany?.allowedActions?.settings?.includes('import_data'))
              }
              getToken={getToken}
              onOpenNewPartner={() => setModal({ type: 'new_partner' })}
              onImportComplete={() => {
                refreshAfterMutation({ tables: ['partners'] });
              }}
              onToast={showToast}
            />
          )}

          {activeApp === 'settings' && (
            <OdooSettingsView
              data={workspace}
              subMenu={subMenuMap.settings as SettingsSubMenu}
              busyId={busyId}
              isLoading={isModuleLoading('settings')}
              onChangeSubMenu={(sub) => setAppSubMenu('settings', sub)}
              onToast={showToast}
              onSaveSettings={(payload, opts) =>
                runAction(
                  'save-settings',
                  () =>
                    apiRequest('/api/settings', getToken, {
                      method: 'PUT',
                      body: JSON.stringify(payload),
                    }),
                  translate(activePreferences.language, 'toast.saveSettingsOk'),
                  undefined,
                  opts?.silent
                    ? { rethrow: true, silentSuccess: true, silentError: true }
                    : undefined
                )
              }
              onCreateMember={(payload) =>
                runAction(
                  'create-member',
                  () =>
                    apiRequest('/api/settings/members', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Akun pengguna tim berhasil ditambahkan.'
                )
              }
              onToggleMember={(memberId) =>
                runAction(
                  `toggle-member-${memberId}`,
                  () =>
                    apiRequest(`/api/settings/members/${memberId}/toggle`, getToken, {
                      method: 'POST',
                    }),
                  'Status aktif pengguna diperbarui.'
                )
              }
              onDeleteMember={(memberId) =>
                runAction(
                  `del-member-${memberId}`,
                  () =>
                    apiRequest(`/api/settings/members/${memberId}`, getToken, {
                      method: 'DELETE',
                    }),
                  'Akun pengguna dihapus.'
                )
              }
              onUpdateUserAccess={(targetUserId, payload, opts) =>
                runAction(
                  `user-access-${targetUserId}`,
                  () =>
                    apiRequest(`/api/admin/users/${targetUserId}/access`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    }),
                  payload.approvalStatus === 'approved'
                    ? 'Akses akun karyawan berhasil disetujui & dibuka sesuai job desk.'
                    : 'Akses akun karyawan berhasil dikunci.',
                  undefined,
                  opts?.silent
                    ? { rethrow: true, silentSuccess: true, silentError: true }
                    : undefined
                )
              }
              onDeleteCompanyUser={(targetUserId) =>
                runAction(
                  `del-user-${targetUserId}`,
                  () =>
                    apiRequest(`/api/admin/users/${targetUserId}`, getToken, {
                      method: 'DELETE',
                    }),
                  'Akun karyawan berhasil dihapus dari daftar akses.'
                )
              }
              onCreateIntegration={(payload) =>
                runAction(
                  'create-integration',
                  () =>
                    apiRequest('/api/settings/integrations', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Endpoint API eksternal berhasil didaftarkan.'
                )
              }
              onToggleIntegration={(id) =>
                runAction(
                  `toggle-api-${id}`,
                  () =>
                    apiRequest(`/api/settings/integrations/${id}/toggle`, getToken, {
                      method: 'POST',
                    }),
                  'Status integrasi API diperbarui.'
                )
              }
              onTestIntegration={async (id) => {
                const busyKey = `test-api-${id}`;
                setBusyId(busyKey);
                const debugPerf = isDebugPerfEnabled();
                try {
                  const tMut0 = debugPerf ? performance.now() : 0;
                  const res = await apiRequest<{
                    ok: boolean;
                    statusCode: number;
                    statusText: string;
                  }>(`/api/settings/integrations/${id}/test`, getToken, {
                    method: 'POST',
                  });
                  const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                  setBusyId(null);
                  showToast(res.ok ? 'ok' : 'err', `Hasil Uji API: ${res.statusText}`);
                  refreshAfterMutation({ tables: REFRESH_SETS.integrations });
                  if (debugPerf) {
                    logDebugPerf('action', {
                      action: busyKey,
                      mutationMs,
                      refreshScheduled: true,
                      refreshTables: REFRESH_SETS.integrations,
                    });
                  }
                  return res;
                } catch (err: unknown) {
                  const msg = translateApiError(
                    err,
                    makeTranslator(activePreferences.language),
                    'Gagal menguji API.'
                  );
                  showToast('err', msg);
                  return { ok: false, statusCode: 0, statusText: msg };
                } finally {
                  setBusyId(null);
                }
              }}
              onDeleteIntegration={(id) =>
                runAction(
                  `del-api-${id}`,
                  () =>
                    apiRequest(`/api/settings/integrations/${id}`, getToken, {
                      method: 'DELETE',
                    }),
                  'Integrasi API eksternal dihapus.'
                )
              }
              onCreateCompany={(payload, logoFile) =>
                runAction(
                  'create-company',
                  async () => {
                    const created = await apiRequest<CompanyProfile>('/api/companies', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    });
                    if (logoFile && created?.id) {
                      try {
                        await apiUploadBinary<{ ok: boolean; logoUrl: string }>(
                          `/api/companies/${created.id}/logo`,
                          getToken,
                          logoFile
                        );
                      } catch (uploadErr) {
                        await refreshSession();
                        const detail = translateApiError(
                          uploadErr,
                          makeTranslator(activePreferences.language),
                          'Gagal mengunggah logo.'
                        );
                        throw new Error(
                          `Entitas perusahaan ${created.code} berhasil dibuat, tetapi upload logo gagal: ${detail}`
                        );
                      }
                    }
                    await refreshSession();
                  },
                  'Entitas perusahaan baru berhasil ditambahkan.'
                )
              }
              onUpdateCompanyProfile={(companyId, payload, opts) =>
                runAction(
                  `company-${companyId}`,
                  async () => {
                    await apiRequest(`/api/companies/${companyId}`, getToken, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    });
                    await refreshSession();
                  },
                  'Profil badan hukum perusahaan berhasil diperbarui.',
                  undefined,
                  opts?.silent
                    ? { rethrow: true, silentSuccess: true, silentError: true }
                    : undefined
                )
              }
              onUploadCompanyLogo={(companyId, file) =>
                runAction(
                  `upload-logo-${companyId}`,
                  async () => {
                    await apiUploadBinary<{ ok: boolean; logoUrl: string }>(
                      `/api/companies/${companyId}/logo`,
                      getToken,
                      file
                    );
                    invalidateCompanyFaviconCache(companyId);
                    await refreshSession();
                  },
                  'Logo perusahaan berhasil diunggah.'
                )
              }
              onClearCompanyLogo={(companyId) =>
                runAction(
                  `clear-logo-${companyId}`,
                  async () => {
                    await apiRequest(`/api/companies/${companyId}/logo`, getToken, {
                      method: 'DELETE',
                    });
                    invalidateCompanyFaviconCache(companyId);
                    await refreshSession();
                  },
                  'Logo kustom perusahaan dihapus.'
                )
              }
              onFetchLogoStorageStatus={
                isAdminUser
                  ? () =>
                      apiRequest<{ configured: boolean; bucket: string }>(
                        '/api/storage/company-logos/status',
                        getToken
                      )
                  : undefined
              }
              onDeleteCompany={(companyId) =>
                runAction(
                  `delete-company-${companyId}`,
                  async () => {
                    await apiRequest(`/api/companies/${companyId}`, getToken, {
                      method: 'DELETE',
                    });
                    await refreshSession();
                  },
                  'Entitas perusahaan berhasil dihapus.'
                )
              }
              onUpdateUserCompanies={(targetUserId, assignments, opts) =>
                runAction(
                  `user-companies-${targetUserId}`,
                  async () => {
                    await apiRequest(`/api/admin/users/${targetUserId}/companies`, getToken, {
                      method: 'PUT',
                      body: JSON.stringify({ assignments }),
                    });
                    await refreshSession();
                  },
                  'Matriks akses multi-company pengguna berhasil disimpan.',
                  undefined,
                  opts?.silent
                    ? { rethrow: true, silentSuccess: true, silentError: true }
                    : undefined
                )
              }
              onFetchCompanySequences={
                isAdminUser
                  ? () => apiRequest<CompanySequence[]>('/api/company-sequences', getToken)
                  : undefined
              }
              onUpdateCompanySequence={
                isAdminUser
                  ? (sequenceId, payload, opts) =>
                      runAction(
                        `seq-${sequenceId}`,
                        () =>
                          apiRequest(`/api/company-sequences/${sequenceId}`, getToken, {
                            method: 'PATCH',
                            body: JSON.stringify(payload),
                          }),
                        'Penomoran dokumen perusahaan berhasil diperbarui.',
                        ['settings'],
                        opts?.silent
                          ? { rethrow: true, silentSuccess: true, silentError: true }
                          : undefined
                      )
                  : undefined
              }
              onFetchIntegrityCheck={
                isAdminUser
                  ? () => apiRequest<IntegrityCheckReport>('/api/admin/integrity-check', getToken)
                  : undefined
              }
              onRepairIntegrityCheck={
                isAdminUser
                  ? async () => {
                      const debugPerf = isDebugPerfEnabled();
                      const tMut0 = debugPerf ? performance.now() : 0;
                      const res = await apiRequest<{
                        repaired: {
                          residualsRepaired: number;
                          generatedInvoiceJournals: number;
                          generatedPaymentJournals: number;
                          sosResynced: number;
                        };
                        report: IntegrityCheckReport;
                      }>('/api/admin/integrity-check/repair', getToken, {
                        method: 'POST',
                      });
                      const mutationMs = debugPerf ? Math.round((performance.now() - tMut0) * 10) / 10 : 0;
                      // TODO: persempit daftar tabel untuk integrity-check/repair bila perlu
                      refreshAfterMutation(['invoicing', 'sales']);
                      if (debugPerf) {
                        logDebugPerf('action', {
                          action: 'integrity-check-repair',
                          mutationMs,
                          refreshScheduled: true,
                          refreshModules: ['invoicing', 'sales'],
                        });
                      }
                      return res;
                    }
                  : undefined
              }
              userPreferences={preferences}
              availableLandingPages={availableLandingPages}
              onPreviewPersonalPreferences={(draft) => setPreviewPreferences(draft)}
              onSavePersonalPreferences={async (draft, opts) => {
                setBusyId('save-personal-prefs');
                try {
                  await updateUserPreferences(draft);
                  setPreviewPreferences(null);
                  if (!opts?.silent) {
                    showToast('ok', translate(draft.language, 'toast.personalPrefsSaved'));
                  }
                } catch (err: unknown) {
                  const msg = translateApiError(
                    err,
                    makeTranslator(draft.language),
                    translate(draft.language, 'toast.personalPrefsSaveErr')
                  );
                  if (!opts?.silent) {
                    showToast('err', msg);
                  }
                  throw new Error(msg);
                } finally {
                  setBusyId(null);
                }
              }}
              onResetPersonalPreferences={async () => {
                setBusyId('reset-personal-prefs');
                try {
                  await resetUserPreferences();
                  setPreviewPreferences(null);
                  showToast('ok', translate('id', 'toast.personalPrefsReset'));
                } catch (err: unknown) {
                  showToast(
                    'err',
                    translateApiError(
                      err,
                      makeTranslator(activePreferences.language),
                      translate(activePreferences.language, 'toast.personalPrefsResetErr')
                    )
                  );
                } finally {
                  setBusyId(null);
                }
              }}
              onFetchRepairSettings={() =>
                apiRequest<RepairSettingsPayload>('/api/repair/settings', getToken)
              }
              onSaveRepairSettings={(payload) =>
                apiRequest<RepairSettingsPayload>('/api/repair/settings', getToken, {
                  method: 'PUT',
                  body: JSON.stringify(payload),
                })
              }
              onFetchRepairPricelists={() =>
                apiRequest<RepairPricelistRow[]>('/api/repair/pricelists', getToken)
              }
              onCreateRepairPricelist={(payload) =>
                apiRequest<RepairPricelistRow>('/api/repair/pricelists', getToken, {
                  method: 'POST',
                  body: JSON.stringify(payload),
                })
              }
              onUpdateRepairPricelist={(id, payload) =>
                apiRequest<RepairPricelistRow>(`/api/repair/pricelists/${id}`, getToken, {
                  method: 'PATCH',
                  body: JSON.stringify(payload),
                })
              }
            />
          )}

          {modal && (
            <ErpModals
              modal={modal}
              data={workspace}
              onClose={() => setModal(null)}
              onSubmitSo={(payload) =>
                runAction(
                  'modal-so',
                  () =>
                    apiRequest('/api/sales-orders', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Penawaran Sales Order tersimpan.'
                )
              }
              onSubmitBom={(payload) =>
                runAction(
                  'modal-bom',
                  () =>
                    apiRequest('/api/boms', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Formula BoM tersimpan.'
                )
              }
              onSubmitProduct={(payload) =>
                runAction(
                  'modal-product',
                  () =>
                    apiRequest('/api/products', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Produk/bahan tersimpan.'
                )
              }
              onSubmitLot={(payload) =>
                runAction(
                  'modal-lot',
                  () =>
                    apiRequest('/api/stock-lots', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Lot stok tercatat.'
                )
              }
              onSubmitReceiveCmr={(receiptId, payload) =>
                runAction(
                  `receive-cmr-${receiptId}`,
                  () =>
                    apiRequest(`/api/client-receipts/${receiptId}/receive`, getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Bahan titipan klien masuk gudang konsinyasi & kesiapan MO diperbarui.'
                )
              }
              onSubmitPartner={(payload) =>
                runAction(
                  'modal-partner',
                  () =>
                    apiRequest('/api/partners', getToken, {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  'Kontak mitra tersimpan.'
                )
              }
            />
          )}
          </main>
        </ErpActionsProvider>
      ) : null}
    </div>
    </I18nProvider>
  );
}
