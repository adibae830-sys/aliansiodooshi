import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  FileSpreadsheet,
  FileText,
  Landmark,
  List,
  Loader2,
  Lock,
  Plus,
  Settings,
  Upload,
} from 'lucide-react';
import { ErpWorkspace, Invoice } from '../../types/erp';
import { formatIDR, formatQty, INVOICE_STATE_LABEL } from '../../lib/format';
import { OdooAppKey } from './OdooAppSwitcher';
import { OdooChartOfAccountsView } from './OdooChartOfAccountsView';
import { OdooProductFormSheet, ProductFormPayload } from './OdooProductFormSheet';
import { CustomFilterRule, OdooSearchBar } from './OdooSearchBar';

export type AccountingSubMenu =
  | 'dashboard'
  // Pelanggan
  | 'customer_invoices'
  | 'credit_notes'
  | 'customer_payments'
  | 'customer_products'
  | 'customers'
  // Vendor
  | 'vendor_bills'
  | 'vendor_refunds'
  | 'vendor_payments'
  | 'vendor_products'
  | 'vendors'
  // Akuntansi
  | 'journal_entries'
  | 'assets'
  | 'loans'
  | 'reconciliation'
  | 'tax_return'
  | 'lock_dates'
  | 'lock_entries'
  // Tinjauan
  | 'journal_items'
  | 'audit_trail'
  | 'audit_journals'
  | 'workpapers'
  | 'inventory_valuation'
  | 'deferred_revenues'
  | 'deferred_expenses'
  | 'bills_to_receive'
  | 'billed_not_received'
  | 'invoices_to_issue'
  | 'invoiced_not_delivered'
  // Laporan
  | 'balance_sheet'
  | 'profit_loss'
  | 'cash_flow'
  | 'depreciation'
  | 'trial_balance'
  | 'general_ledger'
  | 'partner_ledger'
  | 'aged_receivable_summary'
  | 'aged_receivable'
  | 'aged_payable'
  | 'tax_report'
  | 'fiscal_report'
  | 'invoice_analysis'
  | 'cash_flow_analysis'
  | 'analytic_report'
  | 'executive_summary'
  | 'loan_analysis'
  // Konfigurasi
  | 'config_settings'
  | 'config_online_payments'
  | 'chart_of_accounts'
  | 'taxes'
  | 'journals'
  | 'currencies'
  | 'fiscal_positions'
  | 'multi_ledger'
  | 'tax_groups'
  | 'tax_units'
  | 'rounding'
  | 'account_tags'
  | 'accounting_reports'
  | 'horizontal_groups'
  | 'checks'
  | 'fiscal_categories'
  | 'depreciation_models'
  | 'spt_types'
  | 'invoice_followups'
  | 'budgets'
  | 'online_sync'
  | 'payment_terms'
  | 'incoterms'
  | 'product_categories';

interface CreateInvoicePayload {
  moveType: 'out_invoice' | 'out_refund' | 'in_bill' | 'in_refund' | 'entry';
  partnerId: number;
  description: string;
  amount: number;
  dueDate?: string;
  state?: 'draft' | 'posted';
}

interface OdooAccountingViewProps {
  data: ErpWorkspace;
  subMenu: AccountingSubMenu;
  busyId: string | null;
  onChangeSubMenu: (sub: AccountingSubMenu) => void;
  onCreateInvoice: (payload: CreateInvoicePayload) => Promise<void>;
  onUpdateInvoiceState: (invoiceId: number, state: string) => Promise<void>;
  onCreateVendorBillFromPo?: (poId: number, state?: 'draft' | 'posted') => Promise<void>;
  onCreateTradingSalesInvoiceDraft?: (payload: {
    customerDoId?: number | null;
    internalWarehouseDoId?: number | null;
    salesOrderId?: number | null;
    dueDate?: string;
    paymentTerm?: string;
    notes?: string;
  }) => Promise<number | void>;
  onCreateShiServiceInvoiceDraft?: (payload: {
    internalWarehouseDoId?: number | null;
    salesOrderId?: number | null;
    dueDate?: string;
    paymentTerm?: string;
    notes?: string;
  }) => Promise<number | void>;
  onPostStep6Invoice?: (invoiceId: number) => Promise<void>;
  onPayStep6Invoice?: (
    invoiceId: number,
    payload?: { amount?: number; paymentDate?: string; paymentMethod?: string; notes?: string }
  ) => Promise<void>;
  onCreateAccount: (payload: {
    code: string;
    name: string;
    accountType: string;
    allowReconcile: boolean;
  }) => Promise<void>;
  onUpdateAccount: (
    accountId: number,
    payload: {
      code?: string;
      name?: string;
      accountType?: string;
      allowReconcile?: boolean;
    }
  ) => Promise<void>;
  onImportAccounts: (
    rows: Array<{
      code: string;
      name: string;
      accountType?: string;
      allowReconcile?: boolean;
    }>
  ) => Promise<void>;
  onDeleteAccount: (accountId: number) => Promise<void>;
  onCreateProduct: (payload: ProductFormPayload) => Promise<number | void>;
  onUpdateProduct: (productId: number, payload: ProductFormPayload) => Promise<void>;
  onOpenNewPartner: () => void;
  onJumpToApp: (app: OdooAppKey) => void;
}

const BANK_TILES = [
  { name: 'BCA', color: '#0060AF' },
  { name: 'Mandiri', color: '#003D79' },
  { name: 'BRI', color: '#00529C' },
  { name: 'BNI', color: '#F15A23' },
  { name: 'BSI', color: '#00A39D' },
  { name: 'Danamon', color: '#EA670C' },
  { name: 'UOB', color: '#0B356D' },
  { name: 'Citi', color: '#003B70' },
  { name: 'HSBC', color: '#DB0011' },
  { name: 'CIMB Niaga', color: '#790008' },
  { name: 'OCBC', color: '#ED1C24' },
  { name: 'Permata', color: '#007C5A' },
  { name: 'BTPN / Jenius', color: '#00AEEF' },
  { name: 'Bank Syariah', color: '#15803D' },
  { name: 'OVO / QRIS', color: '#4C3494' },
];

const SUB_TITLES: Record<AccountingSubMenu, string> = {
  dashboard: 'Dashboard',
  customer_invoices: 'Faktur Pelanggan',
  credit_notes: 'Nota Kredit',
  customer_payments: 'Pembayaran Pelanggan',
  customer_products: 'Produk Penjualan',
  customers: 'Pelanggan',
  vendor_bills: 'Tagihan Vendor',
  vendor_refunds: 'Pengembalian Vendor',
  vendor_payments: 'Pembayaran Vendor',
  vendor_products: 'Produk Pembelian',
  vendors: 'Vendor',
  journal_entries: 'Entri Jurnal',
  assets: 'Aktiva Tetap',
  loans: 'Pinjaman & Pembiayaan',
  reconciliation: 'Rekonsiliasi Bank & Faktur',
  tax_return: 'SPT Masa PPN',
  lock_dates: 'Kunci Tanggal Akuntansi',
  lock_entries: 'Amankan Entri Jurnal',
  journal_items: 'Item Jurnal (Debit / Kredit)',
  audit_trail: 'Audit Trail',
  audit_journals: 'Audit Jurnal',
  workpapers: 'File Kerja Audit',
  inventory_valuation: 'Inventory Valuation',
  deferred_revenues: 'Deferred Revenues',
  deferred_expenses: 'Deferred Expenses',
  bills_to_receive: 'Bills To Receive (PO Belum Ditagih)',
  billed_not_received: 'Ditagih Belum Diterima',
  invoices_to_issue: 'Faktur Untuk Diterbitkan',
  invoiced_not_delivered: 'Difaktur Belum Dikirim',
  balance_sheet: 'Neraca Keuangan',
  profit_loss: 'Laba dan Rugi',
  cash_flow: 'Laporan Alur Kas',
  depreciation: 'Jadwal Depresiasi',
  trial_balance: 'Neraca Saldo',
  general_ledger: 'Buku Besar Umum',
  partner_ledger: 'Buku Besar Mitra',
  aged_receivable_summary: 'Laporan Pelanggan',
  aged_receivable: 'Umur Piutang',
  aged_payable: 'Umur Utang Dagang',
  tax_report: 'Laporan Pajak (PPN)',
  fiscal_report: 'Laporan Fiskal',
  invoice_analysis: 'Analisis Faktur',
  cash_flow_analysis: 'Analisis Arus Kas',
  analytic_report: 'Laporan Analitik',
  executive_summary: 'Ringkasan Eksekutif',
  loan_analysis: 'Analisis Pinjaman',
  config_settings: 'Pengaturan Akuntansi',
  config_online_payments: 'Online Payments',
  chart_of_accounts: 'Bagan Akun (CoA)',
  taxes: 'Pajak',
  journals: 'Jurnal Akuntansi',
  currencies: 'Mata Uang',
  fiscal_positions: 'Posisi Fiskal',
  multi_ledger: 'Multi-Ledger',
  tax_groups: 'Tax Groups',
  tax_units: 'Unit-Unit Pajak',
  rounding: 'Metode Pembulatan',
  account_tags: 'Tanda Akun',
  accounting_reports: 'Konfigurasi Laporan Akuntansi',
  horizontal_groups: 'Grup Horizontal',
  checks: 'Pemeriksaan',
  fiscal_categories: 'Kategori Fiskal',
  depreciation_models: 'Model Penyusutan',
  spt_types: 'Tipe SPT',
  invoice_followups: 'Pengingat Faktur',
  budgets: 'Budget Keuangan',
  online_sync: 'Sinkronisasi Bank Online',
  payment_terms: 'Termin Pembayaran',
  incoterms: 'Incoterm',
  product_categories: 'Kategori Produk',
};

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function OdooAccountingView({
  data,
  subMenu,
  busyId,
  onChangeSubMenu,
  onCreateInvoice,
  onUpdateInvoiceState,
  onCreateVendorBillFromPo,
  onCreateTradingSalesInvoiceDraft,
  onCreateShiServiceInvoiceDraft,
  onPostStep6Invoice,
  onPayStep6Invoice,
  onCreateAccount,
  onUpdateAccount,
  onImportAccounts,
  onDeleteAccount,
  onCreateProduct,
  onUpdateProduct,
  onOpenNewPartner,
  onJumpToApp,
}: OdooAccountingViewProps) {
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>(
    subMenu === 'dashboard' ? ['favorite'] : []
  );
  const [customFilters, setCustomFilters] = useState<CustomFilterRule[]>([]);
  const [groupBy, setGroupBy] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [viewMode, setViewMode] = useState<'list' | 'form'>('list');
  const [selectedInvId, setSelectedInvId] = useState<number | null>(null);
  const [creatingMoveType, setCreatingMoveType] = useState<
    'out_invoice' | 'out_refund' | 'in_bill' | 'in_refund' | 'entry' | null
  >(null);
  const [productFormMode, setProductFormMode] = useState<'list' | 'new' | 'edit'>('list');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);

  // Create form fields
  const [formPartnerId, setFormPartnerId] = useState<number>(data.partners[0]?.id || 0);
  const [formDesc, setFormDesc] = useState('');
  const [formAmount, setFormAmount] = useState<number>(0);
  const [formDueDate, setFormDueDate] = useState<string>(addDaysIso(14));
  const [formExpenseProductId, setFormExpenseProductId] = useState<number>(0);
  const [formExpenseAccount, setFormExpenseAccount] = useState<string>(
    '51100010 Harga Pokok Penjualan Bahan Baku'
  );
  const [formTab, setFormTab] = useState<'lines' | 'journal'>('lines');

  // Lock dates local UI state
  const [taxLockDate, setTaxLockDate] = useState('2026-11-30');
  const [periodLockDate, setPeriodLockDate] = useState('2026-11-30');
  const [lockSavedMsg, setLockSavedMsg] = useState(false);

  useEffect(() => {
    setViewMode('list');
    setSelectedInvId(null);
    setCreatingMoveType(null);
    setProductFormMode('list');
    setSelectedProductId(null);
    setSearch('');
    setActiveFilters(subMenu === 'dashboard' ? ['favorite'] : []);
    setCustomFilters([]);
    setGroupBy('');
    setCollapsedGroups({});
  }, [subMenu]);

  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const isTradingRole = data.activeCompany?.companyRole === 'trading';
  const todayIso = new Date().toISOString().slice(0, 10);
  const monthPrefix = todayIso.slice(0, 7);
  const yearPrefix = todayIso.slice(0, 4);

  const soMap = useMemo(() => new Map(data.salesOrders.map((s) => [s.id, s])), [data.salesOrders]);
  const poMap = useMemo(() => new Map(data.purchaseOrders.map((p) => [p.id, p])), [data.purchaseOrders]);
  const internalDos = data.internalWarehouseDos || [];
  const internalDoMap = useMemo(() => new Map(internalDos.map((d) => [d.id, d])), [internalDos]);
  const customerDos = data.customerDeliveryOrders || [];
  const customerDoMap = useMemo(() => new Map(customerDos.map((c) => [c.id, c])), [customerDos]);
  const allInvoiceLines = data.invoiceLines || [];

  const handleInvoicePostOrPay = async (inv: Invoice, nextState: 'posted' | 'paid') => {
    if (nextState === 'posted' && inv.moveType === 'out_invoice' && onPostStep6Invoice) {
      await onPostStep6Invoice(inv.id);
      return;
    }
    if (nextState === 'paid' && inv.moveType === 'out_invoice' && onPayStep6Invoice) {
      await onPayStep6Invoice(inv.id);
      return;
    }
    await onUpdateInvoiceState(inv.id, nextState);
  };

  // Step 6: Ready DOs waiting for Draft Invoice (strictly separated by company role)
  const tradingReadyForCustomerInvoice = useMemo(() => {
    if (!isTradingRole) return [];
    const activeSalesInvoices = data.invoices.filter(
      (i) => i.moveType === 'out_invoice' && i.state !== 'cancelled' && i.invoiceScope !== 'shi_maklon_service'
    );
    const invoicedCustDoIds = new Set(
      activeSalesInvoices.filter((i) => i.customerDoId).map((i) => i.customerDoId!)
    );
    const invoicedIntDoIds = new Set(
      activeSalesInvoices.filter((i) => i.internalWarehouseDoId).map((i) => i.internalWarehouseDoId!)
    );

    const custRows = customerDos
      .filter((c) => c.trackingStatus !== 'cancelled' && !invoicedCustDoIds.has(c.id))
      .map((c) => ({
        key: `cdo-${c.id}`,
        customerDoId: c.id as number | null,
        internalWarehouseDoId: c.internalWarehouseDoId as number | null,
        salesOrderId: c.tradingSalesOrderId ?? null,
        docNumber: c.suratJalanNumber,
        refText: internalDoMap.get(c.internalWarehouseDoId)?.doNumber || '-',
        partnerName: c.customerId ? partnerMap.get(c.customerId)?.name || 'Customer' : 'Customer',
        soNumber: c.tradingSalesOrderId ? soMap.get(c.tradingSalesOrderId)?.orderNumber || '-' : '-',
        dateText: c.issuedAt ? String(c.issuedAt).slice(0, 10) : todayIso,
      }));

    const intFallbackRows = internalDos
      .filter(
        (d) =>
          d.status === 'done' &&
          d.stockDeducted &&
          !invoicedIntDoIds.has(d.id) &&
          !customerDos.some((c) => c.internalWarehouseDoId === d.id && c.trackingStatus !== 'cancelled')
      )
      .map((d) => ({
        key: `ido-${d.id}`,
        customerDoId: null as number | null,
        internalWarehouseDoId: d.id as number | null,
        salesOrderId: d.tradingSalesOrderId ?? null,
        docNumber: d.doNumber,
        refText: 'Validated SHI Internal DO (Belum Surat Jalan)',
        partnerName: d.customerId ? partnerMap.get(d.customerId)?.name || 'Customer' : 'Customer',
        soNumber: d.tradingSalesOrderId ? soMap.get(d.tradingSalesOrderId)?.orderNumber || '-' : '-',
        dateText: d.validatedAt ? String(d.validatedAt).slice(0, 10) : d.scheduledDate,
      }));

    return [...custRows, ...intFallbackRows];
  }, [isTradingRole, data.invoices, customerDos, internalDos, internalDoMap, partnerMap, soMap, todayIso]);

  const shiReadyForServiceInvoice = useMemo(() => {
    if (isTradingRole) return [];
    const activeServiceInvoices = data.invoices.filter(
      (i) => i.moveType === 'out_invoice' && i.state !== 'cancelled' && i.invoiceScope !== 'trading_customer_sales'
    );
    const invoicedIntDoIds = new Set(
      activeServiceInvoices.filter((i) => i.internalWarehouseDoId).map((i) => i.internalWarehouseDoId!)
    );
    return internalDos
      .filter((d) => d.status === 'done' && d.stockDeducted && !invoicedIntDoIds.has(d.id))
      .map((d) => {
        const so = soMap.get(d.salesOrderId);
        return {
          key: `shi-ido-${d.id}`,
          internalWarehouseDoId: d.id,
          salesOrderId: d.salesOrderId,
          doNumber: d.doNumber,
          soNumber: so?.orderNumber || `SO #${d.salesOrderId}`,
          tradingPoRef: so?.tradingPoRef || '-',
          partnerName: so ? partnerMap.get(so.clientId)?.name || 'Trading Company' : 'Trading Company',
          dateText: d.validatedAt ? String(d.validatedAt).slice(0, 10) : d.scheduledDate,
        };
      });
  }, [isTradingRole, data.invoices, internalDos, soMap, partnerMap]);

  // Core Financial Computations from Live PostgreSQL Data
  const customerInvoices = data.invoices.filter((i) => i.moveType === 'out_invoice');
  const creditNotes = data.invoices.filter((i) => i.moveType === 'out_refund');
  const vendorBills = data.invoices.filter((i) => i.moveType === 'in_bill');
  const vendorRefunds = data.invoices.filter((i) => i.moveType === 'in_refund');
  const manualEntries = data.invoices.filter((i) => i.moveType === 'entry');

  const totalCustomerInvoiced = customerInvoices.reduce((s, i) => s + i.amount, 0);
  const totalVendorBilled = vendorBills.reduce((s, i) => s + i.amount, 0);
  const collectedCash = customerInvoices
    .filter((i) => i.state === 'paid')
    .reduce((s, i) => s + i.amount, 0);
  const paidBills = vendorBills
    .filter((i) => i.state === 'paid')
    .reduce((s, i) => s + i.amount, 0);
  const netCash = collectedCash - paidBills;

  const receivableTotal = customerInvoices
    .filter((i) => i.state !== 'paid')
    .reduce((s, i) => s + i.amount, 0);
  const payableTotal = vendorBills
    .filter((i) => i.state !== 'paid')
    .reduce((s, i) => s + i.amount, 0);

  const inventoryValue = data.stockLots.reduce((sum, lot) => {
    const prod = productMap.get(lot.productId);
    if (!prod || prod.ownership === 'client_consigned') return sum;
    return sum + Number(lot.qtyOnHand) * (prod.unitCost || 0);
  }, 0);

  const ppnKeluaran = Math.round(totalCustomerInvoiced * 0.11);
  const ppnMasukan = Math.round(totalVendorBilled * 0.11);
  const ppnKurangBayar = Math.max(0, ppnKeluaran - ppnMasukan);

  const openCreateForm = (
    moveType: 'out_invoice' | 'out_refund' | 'in_bill' | 'in_refund' | 'entry'
  ) => {
    const preferredPartner =
      moveType === 'in_bill' || moveType === 'in_refund'
        ? data.partners.find((p) => p.partnerType === 'supplier' || p.partnerType === 'both')
        : data.partners.find((p) => p.partnerType === 'client' || p.partnerType === 'both');

    setFormPartnerId(preferredPartner?.id || data.partners[0]?.id || 0);
    setFormDesc(
      moveType === 'out_invoice'
        ? 'Jasa Maklon Obat Herbal'
        : moveType === 'in_bill'
          ? 'Pembelian Bahan Baku Herbal'
          : moveType === 'out_refund'
            ? 'Retur / Nota Kredit Pelanggan'
            : moveType === 'in_refund'
              ? 'Retur / Pengembalian Vendor'
              : 'Penyesuaian Jurnal Akuntansi'
    );
    setFormAmount(0);
    setFormDueDate(addDaysIso(14));
    setFormExpenseProductId(0);
    setFormExpenseAccount(
      moveType === 'in_bill'
        ? '51100010 Harga Pokok Penjualan Bahan Baku'
        : '41100010 Penjualan Jasa Maklon Herbal'
    );
    setSelectedInvId(null);
    setCreatingMoveType(moveType);
    setViewMode('form');
  };

  const openExistingForm = (inv: Invoice) => {
    setCreatingMoveType(null);
    setSelectedInvId(inv.id);
    setViewMode('form');
  };

  const selectedInv =
    selectedInvId !== null
      ? data.invoices.find((i) => i.id === selectedInvId) || null
      : null;

  // Determine which invoice list matches the current submenu
  const getMoveListForMenu = (): Invoice[] => {
    let base: Invoice[] = data.invoices;
    if (subMenu === 'customer_invoices') base = customerInvoices;
    else if (subMenu === 'credit_notes') base = creditNotes;
    else if (subMenu === 'customer_payments')
      base = customerInvoices.filter((i) => i.state === 'paid');
    else if (subMenu === 'vendor_bills') base = vendorBills;
    else if (subMenu === 'vendor_refunds') base = vendorRefunds;
    else if (subMenu === 'vendor_payments')
      base = vendorBills.filter((i) => i.state === 'paid');
    else if (subMenu === 'journal_entries') base = data.invoices;
    else if (subMenu === 'audit_trail' || subMenu === 'audit_journals') base = data.invoices;

    return base.filter((inv) => {
      const partnerName = partnerMap.get(inv.partnerId)?.name || '';
      for (const fk of activeFilters) {
        if (fk === 'draft' && inv.state !== 'draft') return false;
        if (fk === 'posted' && inv.state !== 'posted') return false;
        if (fk === 'paid' && inv.state !== 'paid') return false;
        if (fk === 'to_pay' && inv.state === 'paid') return false;
        if (fk === 'overdue' && !(inv.state !== 'paid' && inv.dueDate < todayIso)) return false;
        if (fk === 'due_today' && inv.dueDate !== todayIso) return false;
        if (fk === 'due_month' && !inv.dueDate.startsWith(monthPrefix)) return false;
        if (fk === 'due_year' && !inv.dueDate.startsWith(yearPrefix)) return false;
      }
      for (const cf of customFilters) {
        const needle = cf.value.trim().toLowerCase();
        if (!needle) continue;
        const target =
          cf.field === 'partner'
            ? partnerName
            : cf.field === 'description'
              ? inv.description
              : inv.invoiceNumber;
        if (!target.toLowerCase().includes(needle)) return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.description.toLowerCase().includes(q) ||
        partnerName.toLowerCase().includes(q)
      );
    });
  };

  const isInvoiceListMenu = [
    'customer_invoices',
    'credit_notes',
    'customer_payments',
    'vendor_bills',
    'vendor_refunds',
    'vendor_payments',
    'journal_entries',
  ].includes(subMenu);

  const groupedMoves = useMemo(() => {
    const list = getMoveListForMenu();
    if (!groupBy) return [{ label: '', rows: list }];
    const map = new Map<string, Invoice[]>();
    list.forEach((inv) => {
      let label = 'Lainnya';
      if (groupBy === 'partner') label = partnerMap.get(inv.partnerId)?.name || 'Mitra';
      else if (groupBy === 'status') label = INVOICE_STATE_LABEL[inv.state]?.label || inv.state;
      else if (groupBy === 'due_year') label = inv.dueDate.slice(0, 4);
      else if (groupBy === 'due_month') label = inv.dueDate.slice(0, 7);
      else if (groupBy === 'due_day') label = inv.dueDate;
      else if (groupBy === 'moveType') {
        label =
          inv.moveType === 'out_invoice'
            ? 'Faktur Pelanggan'
            : inv.moveType === 'in_bill'
              ? 'Tagihan Vendor'
              : inv.moveType === 'out_refund'
                ? 'Nota Kredit'
                : inv.moveType === 'in_refund'
                  ? 'Retur Vendor'
                  : 'Entri Jurnal';
      }
      const rows = map.get(label) || [];
      rows.push(inv);
      map.set(label, rows);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [data.invoices, data.partners, subMenu, activeFilters, customFilters, search, groupBy]);

  const dashboardCardVisible = (cardKey: 'sale' | 'purchase' | 'bank' | 'cash' | 'tax', title: string) => {
    for (const fk of activeFilters) {
      if (fk === 'type_sale' && cardKey !== 'sale') return false;
      if (fk === 'type_purchase' && cardKey !== 'purchase') return false;
      if (fk === 'type_bank' && cardKey !== 'bank' && cardKey !== 'cash') return false;
      if (fk === 'type_tax' && cardKey !== 'tax') return false;
    }
    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (needle && !title.toLowerCase().includes(needle)) return false;
    }
    if (search.trim() && !title.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  };

  const defaultMoveTypeForMenu = ():
    | 'out_invoice'
    | 'out_refund'
    | 'in_bill'
    | 'in_refund'
    | 'entry' => {
    if (subMenu === 'credit_notes') return 'out_refund';
    if (subMenu === 'vendor_bills' || subMenu === 'vendor_payments') return 'in_bill';
    if (subMenu === 'vendor_refunds') return 'in_refund';
    if (subMenu === 'journal_entries') return 'entry';
    return 'out_invoice';
  };

  // Double-entry Journal Items derived from invoices
  const journalItemLines = data.invoices
    .flatMap((inv) => {
      const partnerName = partnerMap.get(inv.partnerId)?.name || '-';
      const isOutbound = inv.moveType === 'out_invoice' || inv.moveType === 'in_refund';
      const accDebit = isOutbound
        ? '11210010 Piutang Dagang'
        : '51100010 Harga Pokok Penjualan Bahan Baku';
      const accCredit = isOutbound
        ? '41100010 Penjualan Jasa Maklon Herbal'
        : '21110010 Utang Usaha';
      return [
        {
          id: `${inv.id}-dr`,
          date: inv.dueDate,
          move: inv.invoiceNumber,
          partner: partnerName,
          account: accDebit,
          label: inv.description,
          debit: inv.amount,
          credit: 0,
          state: inv.state,
        },
        {
          id: `${inv.id}-cr`,
          date: inv.dueDate,
          move: inv.invoiceNumber,
          partner: partnerName,
          account: accCredit,
          label: inv.description,
          debit: 0,
          credit: inv.amount,
          state: inv.state,
        },
      ];
    })
    .filter((row) => {
      for (const fk of activeFilters) {
        if (fk === 'draft' && row.state !== 'draft') return false;
        if (fk === 'posted' && row.state !== 'posted') return false;
        if (fk === 'paid' && row.state !== 'paid') return false;
      }
      for (const cf of customFilters) {
        const needle = cf.value.trim().toLowerCase();
        if (!needle) continue;
        const target =
          cf.field === 'partner'
            ? row.partner
            : cf.field === 'description'
              ? row.label
              : row.move;
        if (!target.toLowerCase().includes(needle)) return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        row.move.toLowerCase().includes(q) ||
        row.account.toLowerCase().includes(q) ||
        row.partner.toLowerCase().includes(q) ||
        row.label.toLowerCase().includes(q)
      );
    });

  if (subMenu === 'chart_of_accounts') {
    return (
      <OdooChartOfAccountsView
        accounts={data.accounts}
        accentColor={accentColor}
        busyId={busyId}
        onCreateAccount={onCreateAccount}
        onUpdateAccount={onUpdateAccount}
        onImportAccounts={onImportAccounts}
        onDeleteAccount={onDeleteAccount}
      />
    );
  }

  if (
    (subMenu === 'customer_products' || subMenu === 'vendor_products') &&
    productFormMode !== 'list'
  ) {
    const selectedProduct =
      selectedProductId !== null ? productMap.get(selectedProductId) || null : null;
    return (
      <OdooProductFormSheet
        data={data}
        selectedProduct={productFormMode === 'edit' ? selectedProduct : null}
        isNew={productFormMode === 'new'}
        busyId={busyId}
        defaultCategory={subMenu === 'customer_products' ? 'finished_good' : 'raw_material'}
        onSaveNewProduct={async (payload) => {
          const newId = await onCreateProduct(payload);
          if (newId) {
            setSelectedProductId(newId);
            setProductFormMode('edit');
          } else {
            setProductFormMode('list');
          }
          return newId;
        }}
        onUpdateProduct={onUpdateProduct}
        onBackToList={() => {
          setProductFormMode('list');
          setSelectedProductId(null);
        }}
        onResetToNew={() => {
          setSelectedProductId(null);
          setProductFormMode('new');
        }}
        onJumpToApp={onJumpToApp}
      />
    );
  }

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      {/* Control Panel */}
      <div className="bg-white/92 backdrop-blur-xs border-b border-[#2E7D32]/15 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {isInvoiceListMenu && viewMode === 'list' && (
            <button
              onClick={() => openCreateForm(defaultMoveTypeForMenu())}
              className="px-3.5 py-1.5 text-xs font-semibold text-white rounded flex items-center gap-1.5 whitespace-nowrap shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              <Plus className="w-3.5 h-3.5" /> Baru
            </button>
          )}

          {(subMenu === 'customer_products' || subMenu === 'vendor_products') && (
            <button
              onClick={() => {
                setSelectedProductId(null);
                setProductFormMode('new');
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white rounded flex items-center gap-1.5 whitespace-nowrap shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              <Plus className="w-3.5 h-3.5" /> Baru
            </button>
          )}

          {(subMenu === 'customers' || subMenu === 'vendors') && (
            <button
              onClick={onOpenNewPartner}
              className="px-3.5 py-1.5 text-xs font-semibold text-white rounded flex items-center gap-1.5 whitespace-nowrap shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              <Plus className="w-3.5 h-3.5" /> Baru
            </button>
          )}

          {viewMode === 'form' ? (
            <div className="leading-tight">
              <button
                onClick={() => {
                  setViewMode('list');
                  setSelectedInvId(null);
                  setCreatingMoveType(null);
                }}
                className="text-[11px] font-medium text-[#017E84] hover:underline block"
              >
                {SUB_TITLES[subMenu]}
              </button>
              <div className="text-xs font-semibold text-slate-900 font-mono">
                {creatingMoveType ? 'Baru' : selectedInv?.invoiceNumber}
              </div>
            </div>
          ) : (
            <div className="text-sm font-semibold text-slate-900">
              {SUB_TITLES[subMenu]}
            </div>
          )}
        </div>

        {/* Centered 3-Column Odoo Search Bar */}
        {viewMode === 'list' && (
          <OdooSearchBar
            storageKey={`herbamaklon_accounting_${subMenu}`}
            accentColor={accentColor}
            search={search}
            onSearchChange={setSearch}
            filterSections={
              subMenu === 'dashboard'
                ? [
                    [{ key: 'favorite', label: 'Favorit' }],
                    [
                      { key: 'type_sale', label: 'Penjualan (Faktur)' },
                      { key: 'type_purchase', label: 'Pembelian (Tagihan)' },
                      { key: 'type_bank', label: 'Bank & Tunai' },
                      { key: 'type_tax', label: 'Pajak / SPT' },
                    ],
                  ]
                : subMenu === 'customer_products' || subMenu === 'vendor_products'
                  ? [
                      [
                        { key: 'factory', label: 'Milik Pabrik' },
                        { key: 'client_consigned', label: 'Titipan Klien' },
                      ],
                    ]
                  : subMenu === 'customers' || subMenu === 'vendors'
                    ? [
                        [
                          { key: 'has_bpom', label: 'Terdaftar BPOM' },
                          { key: 'has_email', label: 'Memiliki Email' },
                        ],
                      ]
                    : [
                        [{ key: 'my_invoices', label: 'Dokumen Saya' }],
                        [
                          { key: 'draft', label: 'Draft' },
                          { key: 'posted', label: 'Posted (Terbuka)' },
                          { key: 'paid', label: 'Lunas' },
                        ],
                        [
                          { key: 'to_pay', label: 'Belum Lunas' },
                          { key: 'overdue', label: 'Jatuh Tempo Terlewat' },
                        ],
                        [
                          {
                            key: 'due_date',
                            label: 'Tanggal Jatuh Tempo',
                            children: [
                              { key: 'due_today', label: 'Hari Ini' },
                              { key: 'due_month', label: 'Bulan Ini' },
                              { key: 'due_year', label: 'Tahun Ini' },
                            ],
                          },
                        ],
                      ]
            }
            activeFilters={activeFilters}
            onToggleFilter={(k) =>
              setActiveFilters((prev) =>
                prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]
              )
            }
            customFilterFields={
              subMenu === 'dashboard'
                ? [{ key: 'title', label: 'Nama Jurnal' }]
                : subMenu === 'customer_products' || subMenu === 'vendor_products'
                  ? [
                      { key: 'name', label: 'Nama Produk' },
                      { key: 'sku', label: 'SKU' },
                    ]
                  : subMenu === 'customers' || subMenu === 'vendors'
                    ? [
                        { key: 'name', label: 'Nama Mitra' },
                        { key: 'city', label: 'Kota' },
                      ]
                    : [
                        { key: 'invoiceNumber', label: 'Nomor Dokumen' },
                        { key: 'partner', label: 'Mitra' },
                        { key: 'description', label: 'Keterangan' },
                      ]
            }
            customFilters={customFilters}
            onAddCustomFilter={(rule) =>
              setCustomFilters((prev) => [...prev, { id: `cf-${Date.now()}`, ...rule }])
            }
            onRemoveCustomFilter={(id) =>
              setCustomFilters((prev) => prev.filter((item) => item.id !== id))
            }
            groupOptions={
              subMenu === 'dashboard'
                ? [{ key: 'journalType', label: 'Tipe Jurnal' }]
                : subMenu === 'customer_products' || subMenu === 'vendor_products'
                  ? [
                      { key: 'ownership', label: 'Kepemilikan' },
                      { key: 'uom', label: 'Satuan' },
                    ]
                  : subMenu === 'customers' || subMenu === 'vendors'
                    ? [{ key: 'city', label: 'Kota' }]
                    : [
                        { key: 'partner', label: 'Mitra' },
                        { key: 'status', label: 'Status' },
                        {
                          key: 'due_grp',
                          label: 'Tanggal Jatuh Tempo',
                          children: [
                            { key: 'due_year', label: 'Tahun' },
                            { key: 'due_month', label: 'Bulan' },
                            { key: 'due_day', label: 'Hari' },
                          ],
                        },
                        { key: 'moveType', label: 'Tipe Dokumen', section: 'custom' },
                      ]
            }
            groupBy={groupBy}
            onChangeGroupBy={setGroupBy}
            onApplyAll={({ filters, groupBy: g, query }) => {
              setActiveFilters(filters);
              setGroupBy(g);
              setSearch(query);
            }}
          />
        )}

        {/* Right Controls */}
        {subMenu === 'dashboard' ? (
          <div className="flex items-center gap-2 text-xs text-slate-600 shrink-0">
            <span className="font-mono tabular-nums">1-5 / 5</span>
            <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white">
              <button
                onClick={() => onChangeSubMenu('customer_invoices')}
                className="p-1.5 hover:bg-slate-100"
                title="Faktur Pelanggan"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onChangeSubMenu('vendor_bills')}
                className="p-1.5 border-l border-slate-300 hover:bg-slate-100"
                title="Tagihan Vendor"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : isInvoiceListMenu ? (
          <div className="flex items-center border border-slate-300 rounded overflow-hidden shrink-0">
            <button
              onClick={() => {
                setViewMode('list');
                setCreatingMoveType(null);
              }}
              className={`p-1.5 ${
                viewMode === 'list' ? 'bg-slate-200 text-slate-900' : 'bg-white text-slate-500'
              }`}
              title="Daftar"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                if (!selectedInv && !creatingMoveType && data.invoices[0]) {
                  setSelectedInvId(data.invoices[0].id);
                }
                setViewMode('form');
              }}
              className={`p-1.5 border-l border-slate-300 ${
                viewMode === 'form' ? 'bg-slate-200 text-slate-900' : 'bg-white text-slate-500'
              }`}
              title="Form"
            >
              <Columns3 className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}
      </div>

      {/* BODY */}
      <div className="p-4 sm:p-5 flex-1">
        {/* 1. ODOO ACCOUNTING DASHBOARD (Matching Screenshots 1-6) */}
        {subMenu === 'dashboard' && (
          <div className="space-y-4">
            {/* Top 5 KPI Cards + Atur Layout Faktur Anda */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <button
                onClick={() => onChangeSubMenu('customer_invoices')}
                className="bg-white border border-slate-200 hover:border-[#714B67] rounded px-4 py-3 text-left transition-colors"
              >
                <div className="text-xs text-slate-600 font-medium">Faktur</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatIDR(totalCustomerInvoiced)}
                </div>
              </button>

              <button
                onClick={() => onChangeSubMenu('vendor_bills')}
                className="bg-white border border-slate-200 hover:border-[#714B67] rounded px-4 py-3 text-left transition-colors"
              >
                <div className="text-xs text-slate-600 font-medium">Pengeluaran</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatIDR(totalVendorBilled)}
                </div>
              </button>

              <button
                onClick={() => onChangeSubMenu('cash_flow')}
                className="bg-white border border-slate-200 hover:border-[#714B67] rounded px-4 py-3 text-left transition-colors"
              >
                <div className="text-xs text-slate-600 font-medium">Kas</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatIDR(netCash)}
                </div>
              </button>

              <button
                onClick={() => onChangeSubMenu('aged_receivable')}
                className="bg-white border border-slate-200 hover:border-[#714B67] rounded px-4 py-3 text-left transition-colors"
              >
                <div className="text-xs text-slate-600 font-medium">Piutang</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatIDR(receivableTotal)}
                </div>
              </button>

              <button
                onClick={() => onChangeSubMenu('aged_payable')}
                className="bg-white border border-slate-200 hover:border-[#714B67] rounded px-4 py-3 text-left transition-colors"
              >
                <div className="text-xs text-slate-600 font-medium">Utang</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatIDR(payableTotal)}
                </div>
              </button>

              <button
                onClick={() => onJumpToApp('settings')}
                className="bg-slate-100/70 hover:bg-slate-100 border border-dashed border-slate-300 rounded px-4 py-3 flex items-center justify-between text-left transition-colors"
              >
                <span className="text-xs font-semibold text-slate-700">
                  Atur Layout Faktur Anda
                </span>
                <FileText className="w-5 h-5 text-[#714B67] shrink-0" />
              </button>
            </div>

            {/* 2-Column Journal Kanban Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Penjualan Card */}
              {dashboardCardVisible('sale', 'Penjualan') && (
              <div className="bg-white border border-slate-200 rounded p-5 flex flex-col justify-between min-h-[210px]">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <button
                      onClick={() => onChangeSubMenu('customer_invoices')}
                      className="text-sm font-bold text-[#017E84] hover:underline"
                    >
                      Penjualan
                    </button>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Dapatkan Bayar online. Kirim faktur elektronik.
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <div className="font-mono tabular-nums font-semibold text-slate-800">
                      {customerInvoices.filter((i) => i.state !== 'paid').length} Faktur Terbuka
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      {formatIDR(receivableTotal)}
                    </div>
                  </div>
                </div>

                <div className="my-4 flex items-center justify-between gap-4">
                  <button
                    onClick={() => {
                      onChangeSubMenu('customer_invoices');
                      openCreateForm('out_invoice');
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white rounded shrink-0"
                    style={{ backgroundColor: accentColor }}
                  >
                    Baru
                  </button>

                  <div className="flex-1 flex items-center justify-center gap-6 text-xs">
                    <button
                      onClick={() => onJumpToApp('settings')}
                      className="flex flex-col items-center gap-1.5 text-[#017E84] hover:underline"
                    >
                      <Building2 className="w-7 h-7 text-slate-400" />
                      <span>Tetapkan Data Perusahaan</span>
                    </button>
                    <span className="text-slate-400">dan</span>
                    <button
                      onClick={() => onChangeSubMenu('taxes')}
                      className="flex flex-col items-center gap-1.5 text-[#017E84] hover:underline"
                    >
                      <FileSpreadsheet className="w-7 h-7 text-slate-400" />
                      <span>Aktifkan Faktur Elektronik</span>
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Total Faktur Terbit: {customerInvoices.length}</span>
                  <button
                    onClick={() => onChangeSubMenu('customer_invoices')}
                    className="text-[#017E84] font-medium hover:underline"
                  >
                    Lihat Semua Faktur
                  </button>
                </div>
              </div>
              )}

              {/* Pembelian Card */}
              {dashboardCardVisible('purchase', 'Pembelian') && (
              <div className="bg-white border border-slate-200 rounded p-5 flex flex-col justify-between min-h-[210px]">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <button
                      onClick={() => onChangeSubMenu('vendor_bills')}
                      className="text-sm font-bold text-[#017E84] hover:underline"
                    >
                      Pembelian
                    </button>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Catat tagihan pembelian bahan baku & kemasan supplier.
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <div className="font-mono tabular-nums font-semibold text-slate-800">
                      {vendorBills.filter((i) => i.state !== 'paid').length} Tagihan Terbuka
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      {formatIDR(payableTotal)}
                    </div>
                  </div>
                </div>

                <div className="my-4 flex items-center justify-between gap-4">
                  <button
                    onClick={() => {
                      onChangeSubMenu('vendor_bills');
                      openCreateForm('in_bill');
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 shrink-0"
                    style={{ backgroundColor: accentColor }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Unggah
                  </button>

                  <div className="flex-1 flex items-center justify-center gap-6 text-xs">
                    <button
                      onClick={() => {
                        onChangeSubMenu('vendor_bills');
                        openCreateForm('in_bill');
                      }}
                      className="flex flex-col items-center gap-1.5"
                    >
                      <FileText className="w-7 h-7 text-slate-400" />
                      <span className="px-2.5 py-0.5 border border-dashed border-[#714B67] text-slate-700 rounded text-[11px] font-medium">
                        Tarik &amp; lepas
                      </span>
                    </button>
                    <span className="text-slate-400">atau</span>
                    <button
                      onClick={() => {
                        onChangeSubMenu('vendor_bills');
                        openCreateForm('in_bill');
                      }}
                      className="flex flex-col items-center gap-1.5 text-[#017E84] hover:underline"
                    >
                      <FileSpreadsheet className="w-7 h-7 text-slate-400" />
                      <span>Buat tagihan secara manual</span>
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Total Tagihan Supplier: {vendorBills.length}</span>
                  <button
                    onClick={() => onChangeSubMenu('vendor_bills')}
                    className="text-[#017E84] font-medium hover:underline"
                  >
                    Lihat Semua Tagihan
                  </button>
                </div>
              </div>
              )}

              {/* Bank Card */}
              {dashboardCardVisible('bank', 'Bank') && (
              <div className="bg-white border border-slate-200 rounded p-5 flex flex-col justify-between">
                <div>
                  <button
                    onClick={() => onChangeSubMenu('reconciliation')}
                    className="text-sm font-bold text-[#017E84] hover:underline"
                  >
                    Bank
                  </button>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hubungkan bank Anda. Cocokkan faktur secara otomatis.
                  </p>
                </div>

                <div className="mt-4 grid grid-cols-4 sm:grid-cols-8 gap-2">
                  <button
                    onClick={() => onChangeSubMenu('reconciliation')}
                    className="aspect-square rounded p-2 text-white text-[11px] font-semibold flex items-center justify-center text-center leading-tight"
                    style={{ backgroundColor: accentColor }}
                  >
                    Cari bank Indonesia
                  </button>
                  {BANK_TILES.map((bank) => (
                    <button
                      key={bank.name}
                      onClick={() => onChangeSubMenu('reconciliation')}
                      className="aspect-square rounded border border-slate-200 bg-slate-50/70 hover:border-[#017E84] hover:bg-white p-1.5 flex items-center justify-center transition-colors"
                    >
                      <span
                        className="text-[11px] font-bold tracking-tight text-center leading-tight"
                        style={{ color: bank.color }}
                      >
                        {bank.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              )}

              {/* Tunai Card */}
              {dashboardCardVisible('cash', 'Tunai') && (
              <div className="bg-white border border-slate-200 rounded p-5 flex flex-col justify-between relative overflow-hidden">
                <div className="flex items-start justify-between">
                  <div>
                    <button
                      onClick={() => onChangeSubMenu('customer_payments')}
                      className="text-sm font-bold text-[#017E84] hover:underline"
                    >
                      Tunai
                    </button>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Catatan kas masuk &amp; pembayaran tunai maklon.
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">Saldo Kas Bersih</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                      {formatIDR(netCash)}
                    </div>
                  </div>
                </div>

                <div className="mt-4 z-10">
                  <button
                    onClick={() => onChangeSubMenu('customer_payments')}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white rounded"
                    style={{ backgroundColor: accentColor }}
                  >
                    Transaksi
                  </button>
                </div>

                {/* Subtle Sparkline Wave matching Odoo Tunai Card */}
                <svg
                  viewBox="0 0 400 80"
                  className="w-full h-16 mt-4 -mb-2 text-slate-200"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M0,65 C80,60 120,25 200,45 C280,65 330,15 400,25 L400,80 L0,80 Z"
                    fill="currentColor"
                    fillOpacity="0.4"
                  />
                  <path
                    d="M0,65 C80,60 120,25 200,45 C280,65 330,15 400,25"
                    fill="none"
                    stroke="#CBD5E1"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              )}

              {/* SPT Card */}
              {dashboardCardVisible('tax', 'SPT') && (
              <div className="bg-white border border-slate-200 rounded p-5 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <button
                      onClick={() => onChangeSubMenu('tax_return')}
                      className="text-sm font-bold text-[#017E84] hover:underline"
                    >
                      SPT
                    </button>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Sederhanakan pelaporan pajak. Otomatisasi persiapan SPT.
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <button
                      onClick={() => onChangeSubMenu('tax_report')}
                      className="text-[#017E84] font-medium hover:underline"
                    >
                      Laporan PPN
                    </button>
                    <div className="text-[11px] font-mono text-amber-700 mt-0.5">
                      Kurang Bayar: {formatIDR(ppnKurangBayar)}
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  <button
                    onClick={() => onChangeSubMenu('tax_return')}
                    className="px-3.5 py-1.5 text-xs font-bold bg-[#E5A00D] hover:bg-[#cc8e0b] text-slate-900 rounded"
                  >
                    SPT
                  </button>
                  <div className="pt-1 space-y-1 text-xs">
                    <button
                      onClick={() => onChangeSubMenu('lock_dates')}
                      className="flex items-center gap-2 text-[#017E84] hover:underline"
                    >
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-200 inline-block" />
                      Tetapkan Periode
                    </button>
                    <button
                      onClick={() => onChangeSubMenu('chart_of_accounts')}
                      className="flex items-center gap-2 text-[#017E84] hover:underline"
                    >
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-200 inline-block" />
                      Tinjau Bagan Akun
                    </button>
                  </div>
                </div>
              </div>
              )}
            </div>
          </div>
        )}

        {/* 2. INVOICE / BILL / CREDIT NOTE / JOURNAL LIST & FORM */}
        {isInvoiceListMenu && viewMode === 'list' && (
          <div className="space-y-4">
            {subMenu === 'customer_invoices' &&
              isTradingRole &&
              onCreateTradingSalesInvoiceDraft &&
              tradingReadyForCustomerInvoice.length > 0 && (
                <div className="bg-white border border-slate-200 rounded overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        Siap Dibuatkan Draft Faktur Penjualan Customer (Trading Company)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Berdasarkan Surat Jalan / DO terkirim · Dibuat sebagai Draft lalu di-Posting oleh Finance
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-600">
                      {tradingReadyForCustomerInvoice.length} DO Siap Tagih
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {tradingReadyForCustomerInvoice.map((row) => (
                      <div
                        key={row.key}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-slate-50"
                      >
                        <div className="space-y-0.5">
                          <div className="font-mono font-semibold text-[#017E84]">
                            {row.docNumber} · {row.soNumber}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {row.partnerName} · {row.refText} · {row.dateText}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === `draft-trd-inv-${row.customerDoId || row.internalWarehouseDoId || row.salesOrderId}`}
                          onClick={async () => {
                            const createdId = await onCreateTradingSalesInvoiceDraft({
                              customerDoId: row.customerDoId,
                              internalWarehouseDoId: row.internalWarehouseDoId,
                              salesOrderId: row.salesOrderId,
                            });
                            if (createdId) {
                              setSelectedInvId(createdId);
                              setCreatingMoveType(null);
                              setViewMode('form');
                            }
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
                          style={{ backgroundColor: accentColor }}
                        >
                          {busyId === `draft-trd-inv-${row.customerDoId || row.internalWarehouseDoId || row.salesOrderId}` && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          <span>Buat Draft Faktur Customer</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {subMenu === 'customer_invoices' &&
              !isTradingRole &&
              onCreateShiServiceInvoiceDraft &&
              shiReadyForServiceInvoice.length > 0 && (
                <div className="bg-white border border-slate-200 rounded overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        Siap Dibuatkan Draft Invoice Jasa Maklon (PT SHI → Trading)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Berdasarkan Internal Warehouse DO yang sudah divalidasi Gudang SHI · Terpisah dari Faktur Customer
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-600">
                      {shiReadyForServiceInvoice.length} Internal DO Siap Tagih
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {shiReadyForServiceInvoice.map((row) => (
                      <div
                        key={row.key}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-slate-50"
                      >
                        <div className="space-y-0.5">
                          <div className="font-mono font-semibold text-[#2E7D32]">
                            {row.doNumber} · {row.soNumber}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            Ditagihkan ke {row.partnerName} · Ref PO Maklon: {row.tradingPoRef} · {row.dateText}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === `draft-shi-inv-${row.internalWarehouseDoId || row.salesOrderId}`}
                          onClick={async () => {
                            const createdId = await onCreateShiServiceInvoiceDraft({
                              internalWarehouseDoId: row.internalWarehouseDoId,
                              salesOrderId: row.salesOrderId,
                            });
                            if (createdId) {
                              setSelectedInvId(createdId);
                              setCreatingMoveType(null);
                              setViewMode('form');
                            }
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
                          style={{ backgroundColor: accentColor }}
                        >
                          {busyId === `draft-shi-inv-${row.internalWarehouseDoId || row.salesOrderId}` && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          <span>Buat Draft Invoice Jasa Maklon</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            <div className="bg-white border border-slate-200 rounded overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Nomor</th>
                    <th className="py-2.5 px-4">Mitra</th>
                    <th className="py-2.5 px-4">Keterangan</th>
                    <th className="py-2.5 px-4">Jatuh Tempo</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {groupedMoves.map((grp) => {
                    const isCollapsed = Boolean(collapsedGroups[grp.label]);
                    const grpSum = grp.rows.reduce((s, x) => s + x.amount, 0);
                    return (
                      <Fragment key={grp.label || 'all'}>
                        {groupBy && (
                          <tr className="bg-slate-50/90 font-semibold text-slate-800">
                            <td colSpan={7} className="py-2 px-4">
                              <div className="flex items-center justify-between">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCollapsedGroups((prev) => ({
                                      ...prev,
                                      [grp.label]: !prev[grp.label],
                                    }))
                                  }
                                  className="flex items-center gap-2 hover:text-[#2E7D32]"
                                >
                                  <ChevronDown
                                    className={`w-3.5 h-3.5 transition-transform ${
                                      isCollapsed ? '-rotate-90' : ''
                                    }`}
                                  />
                                  <span>
                                    {grp.label} ({grp.rows.length})
                                  </span>
                                </button>
                                <span className="font-mono tabular-nums text-slate-700">
                                  {formatIDR(grpSum)}
                                </span>
                              </div>
                            </td>
                          </tr>
                        )}
                        {!isCollapsed &&
                          grp.rows.map((inv) => {
                            const partner = partnerMap.get(inv.partnerId);
                            const st = INVOICE_STATE_LABEL[inv.state] || {
                              label: inv.state,
                              tone: '',
                            };
                            return (
                              <tr
                                key={inv.id}
                                onClick={() => openExistingForm(inv)}
                                className="hover:bg-slate-50 cursor-pointer"
                              >
                                <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                                  <div>{inv.invoiceNumber}</div>
                                  {inv.invoiceScope === 'shi_maklon_service' && (
                                    <div className="text-[10px] font-sans font-normal text-emerald-700">
                                      Jasa Maklon (Intercompany)
                                    </div>
                                  )}
                                  {inv.invoiceScope === 'trading_customer_sales' && (
                                    <div className="text-[10px] font-sans font-normal text-slate-500">
                                      Faktur Customer (Trading)
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-4 font-medium text-slate-900">
                                  {partner?.name}
                                </td>
                                <td className="py-2.5 px-4 text-slate-700">{inv.description}</td>
                                <td className="py-2.5 px-4 font-mono text-slate-600">
                                  {inv.dueDate}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                                  {formatIDR(inv.amount)}
                                </td>
                                <td className={`py-2.5 px-4 font-medium ${st.tone}`}>{st.label}</td>
                                <td
                                  className="py-2.5 px-4 text-right"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {inv.state === 'draft' ? (
                                    <button
                                      disabled={busyId === `inv-${inv.id}` || busyId === `post-inv-${inv.id}`}
                                      onClick={() => handleInvoicePostOrPay(inv, 'posted')}
                                      className="px-3 py-1 text-xs font-semibold bg-[#017E84] text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                                    >
                                      {(busyId === `inv-${inv.id}` || busyId === `post-inv-${inv.id}`) && (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      )}
                                      <span>
                                        {busyId === `inv-${inv.id}` || busyId === `post-inv-${inv.id}`
                                          ? 'Memposting...'
                                          : 'Posting'}
                                      </span>
                                    </button>
                                  ) : inv.state !== 'paid' ? (
                                    <button
                                      disabled={busyId === `inv-${inv.id}` || busyId === `pay-inv-${inv.id}`}
                                      onClick={() => handleInvoicePostOrPay(inv, 'paid')}
                                      className="px-3 py-1 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                                      style={{ backgroundColor: accentColor }}
                                    >
                                      {(busyId === `inv-${inv.id}` || busyId === `pay-inv-${inv.id}`) && (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      )}
                                      <span>
                                        {busyId === `inv-${inv.id}` || busyId === `pay-inv-${inv.id}`
                                          ? 'Memproses...'
                                          : 'Catat Pembayaran'}
                                      </span>
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-emerald-700 font-medium">
                                      Lunas
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                      </Fragment>
                    );
                  })}
                  {getMoveListForMenu().length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                        Belum ada dokumen pada kategori ini. Klik &quot;Baru&quot; untuk membuat dokumen.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          </div>
        )}

        {/* INLINE ODOO INVOICE / BILL FORM SHEET */}
        {isInvoiceListMenu && viewMode === 'form' && (
          <div className="max-w-5xl mx-auto space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {creatingMoveType ? (
                  <>
                    <button
                      disabled={busyId === 'create-invoice' || !formDesc.trim() || formAmount <= 0}
                      onClick={async () => {
                        await onCreateInvoice({
                          moveType: creatingMoveType,
                          partnerId: formPartnerId,
                          description: formDesc,
                          amount: formAmount,
                          dueDate: formDueDate,
                          state: 'posted',
                        });
                        setCreatingMoveType(null);
                        setViewMode('list');
                      }}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 transition-transform"
                      style={{ backgroundColor: accentColor }}
                    >
                      {busyId === 'create-invoice' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>
                        {busyId === 'create-invoice' ? 'Memproses...' : 'Konfirmasi & Posting'}
                      </span>
                    </button>
                    <button
                      disabled={busyId === 'create-invoice' || !formDesc.trim() || formAmount <= 0}
                      onClick={async () => {
                        await onCreateInvoice({
                          moveType: creatingMoveType,
                          partnerId: formPartnerId,
                          description: formDesc,
                          amount: formAmount,
                          dueDate: formDueDate,
                          state: 'draft',
                        });
                        setCreatingMoveType(null);
                        setViewMode('list');
                      }}
                      className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50 inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {busyId === 'create-invoice' ? 'Menyimpan...' : 'Simpan Draft'}
                    </button>
                  </>
                ) : selectedInv ? (
                  <>
                    {selectedInv.state === 'draft' && (
                      <button
                        disabled={busyId === `inv-${selectedInv.id}` || busyId === `post-inv-${selectedInv.id}`}
                        onClick={() => handleInvoicePostOrPay(selectedInv, 'posted')}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                        style={{ backgroundColor: accentColor }}
                      >
                        {(busyId === `inv-${selectedInv.id}` || busyId === `post-inv-${selectedInv.id}`) && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>
                          {busyId === `inv-${selectedInv.id}` || busyId === `post-inv-${selectedInv.id}`
                            ? 'Memposting...'
                            : 'Konfirmasi / Posting'}
                        </span>
                      </button>
                    )}
                    {selectedInv.state === 'posted' && (
                      <button
                        disabled={busyId === `inv-${selectedInv.id}` || busyId === `pay-inv-${selectedInv.id}`}
                        onClick={() => handleInvoicePostOrPay(selectedInv, 'paid')}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                        style={{ backgroundColor: accentColor }}
                      >
                        {(busyId === `inv-${selectedInv.id}` || busyId === `pay-inv-${selectedInv.id}`) && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>
                          {busyId === `inv-${selectedInv.id}` || busyId === `pay-inv-${selectedInv.id}`
                            ? 'Memproses...'
                            : 'Catat Pembayaran'}
                        </span>
                      </button>
                    )}
                    {selectedInv.moveType === 'out_invoice' && (
                      <button
                        onClick={() => openCreateForm('out_refund')}
                        className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
                      >
                        Buat Nota Kredit
                      </button>
                    )}
                  </>
                ) : null}
              </div>

              <div className="flex items-center border border-slate-300 bg-white rounded overflow-hidden text-[11px]">
                {(['draft', 'posted', 'paid'] as const).map((st, idx) => {
                  const activeSt = creatingMoveType ? 'draft' : selectedInv?.state;
                  return (
                    <div
                      key={st}
                      className={`px-3 py-1.5 ${idx > 0 ? 'border-l border-slate-200' : ''} ${
                        activeSt === st
                          ? 'bg-[#714B67]/10 text-[#714B67] font-semibold'
                          : 'text-slate-500'
                      }`}
                    >
                      {st === 'draft' ? 'Draft' : st === 'posted' ? 'Posted' : 'Lunas'}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-slate-300 rounded p-6 sm:p-8 shadow-xs">
              <div className="text-xs text-slate-500 font-medium">
                {creatingMoveType === 'in_bill' || selectedInv?.moveType === 'in_bill'
                  ? 'Tagihan Vendor'
                  : creatingMoveType === 'out_refund' || selectedInv?.moveType === 'out_refund'
                    ? 'Nota Kredit'
                    : creatingMoveType === 'entry' || selectedInv?.moveType === 'entry'
                      ? 'Entri Jurnal'
                      : selectedInv?.invoiceScope === 'shi_maklon_service'
                        ? 'Invoice Jasa Maklon (PT SHI → Trading)'
                        : selectedInv?.invoiceScope === 'trading_customer_sales'
                          ? 'Faktur Penjualan Customer (Trading Company)'
                          : 'Faktur Pelanggan'}
              </div>
              <h2 className="text-2xl font-bold font-mono text-slate-900 mt-0.5">
                {creatingMoveType ? 'Draft Baru' : selectedInv?.invoiceNumber}
              </h2>

              <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-3 text-xs">
                <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                  <span className="font-semibold text-slate-700">Mitra</span>
                  <div className="col-span-2">
                    {creatingMoveType ? (
                      <select
                        value={formPartnerId}
                        onChange={(e) => setFormPartnerId(Number(e.target.value))}
                        className="w-full py-1 bg-transparent border-b border-slate-300 focus:outline-none"
                      >
                        {data.partners.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="font-medium text-[#017E84]">
                        {selectedInv ? partnerMap.get(selectedInv.partnerId)?.name : '-'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                  <span className="font-semibold text-slate-700">Jatuh Tempo</span>
                  <div className="col-span-2">
                    {creatingMoveType ? (
                      <input
                        type="date"
                        value={formDueDate}
                        onChange={(e) => setFormDueDate(e.target.value)}
                        className="py-1 bg-transparent border-b border-slate-300 font-mono focus:outline-none"
                      />
                    ) : (
                      <span className="font-mono text-slate-800">{selectedInv?.dueDate}</span>
                    )}
                  </div>
                </div>

                {!creatingMoveType &&
                  selectedInv?.moveType === 'out_invoice' &&
                  (selectedInv.internalWarehouseDoId ||
                    selectedInv.customerDoId ||
                    selectedInv.purchaseOrderId ||
                    selectedInv.tradingPoRef ||
                    selectedInv.paymentTerm ||
                    selectedInv.postedAt) && (
                    <>
                      {selectedInv.customerDoId && (
                        <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                          <span className="font-semibold text-slate-700">Surat Jalan Customer</span>
                          <span className="col-span-2 font-mono text-slate-800">
                            {customerDoMap.get(selectedInv.customerDoId)?.suratJalanNumber ||
                              `DO #${selectedInv.customerDoId}`}
                          </span>
                        </div>
                      )}
                      {selectedInv.internalWarehouseDoId && (
                        <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                          <span className="font-semibold text-slate-700">Internal Warehouse DO</span>
                          <span className="col-span-2 font-mono text-slate-800">
                            {internalDoMap.get(selectedInv.internalWarehouseDoId)?.doNumber ||
                              `DO-INT #${selectedInv.internalWarehouseDoId}`}
                          </span>
                        </div>
                      )}
                      {(selectedInv.purchaseOrderId || selectedInv.tradingPoRef) && (
                        <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                          <span className="font-semibold text-slate-700">Ref. PO Maklon</span>
                          <span className="col-span-2 font-mono text-slate-800">
                            {selectedInv.tradingPoRef ||
                              (selectedInv.purchaseOrderId
                                ? poMap.get(selectedInv.purchaseOrderId)?.poNumber
                                : '-')}
                          </span>
                        </div>
                      )}
                      {selectedInv.paymentTerm && (
                        <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                          <span className="font-semibold text-slate-700">Termin Pembayaran</span>
                          <span className="col-span-2 text-slate-800">{selectedInv.paymentTerm}</span>
                        </div>
                      )}
                      {selectedInv.postedAt && (
                        <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                          <span className="font-semibold text-slate-700">Waktu Posting</span>
                          <span className="col-span-2 font-mono text-slate-700">
                            {String(selectedInv.postedAt).slice(0, 16).replace('T', ' ')}
                          </span>
                        </div>
                      )}
                    </>
                  )}

                {!creatingMoveType &&
                  selectedInv?.moveType === 'in_bill' &&
                  (selectedInv.buyerCompanyId || selectedInv.shippingAddress) && (
                    <>
                      <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                        <span className="font-semibold text-slate-700">Pembeli Resmi</span>
                        <span className="col-span-2 font-medium text-teal-800">
                          {(() => {
                            const buyerCo = [...(data.allCompanies || []), ...(data.companies || [])].find(
                              (c) => c.id === (selectedInv.buyerCompanyId ?? selectedInv.companyId)
                            );
                            return buyerCo?.legalName || buyerCo?.shortName || 'Trading Company';
                          })()}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                        <span className="font-semibold text-slate-700">Tujuan Ship-To</span>
                        <span className="col-span-2 text-slate-700">
                          {selectedInv.shippingAddress || 'Gudang PT SHI'}
                        </span>
                      </div>
                    </>
                  )}

                {creatingMoveType === 'in_bill' && (
                  <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2 md:col-span-2">
                    <span className="font-semibold text-slate-700">
                      Produk Biaya (Can be Expensed)
                    </span>
                    <div className="col-span-2 flex flex-wrap items-center gap-2">
                      <select
                        value={formExpenseProductId}
                        onChange={(e) => {
                          const pid = Number(e.target.value);
                          setFormExpenseProductId(pid);
                          const chosen = productMap.get(pid);
                          if (chosen) {
                            setFormDesc(`[${chosen.sku}] ${chosen.name}`);
                            setFormAmount(chosen.unitCost || 0);
                            setFormExpenseAccount(
                              chosen.expenseAccount || '61100010 Beban Operasional & Bahan'
                            );
                          }
                        }}
                        className="w-full max-w-md py-1 bg-transparent border-b border-slate-300 focus:outline-none text-slate-800"
                      >
                        <option value={0}>
                          -- Pilih produk dengan status Can be Expensed (opsional) --
                        </option>
                        {data.products
                          .filter((p) => p.canExpense)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              [{p.sku}] {p.name} ({formatIDR(p.unitCost)}) ·{' '}
                              {p.expenseAccount || '61100010 Beban'}
                            </option>
                          ))}
                      </select>
                      {data.products.filter((p) => p.canExpense).length === 0 && (
                        <span className="text-[11px] text-amber-700">
                          Aktifkan centang &quot;Can be Expensed&quot; di master produk untuk memilih item biaya di sini.
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Notebook Tabs */}
              <div className="mt-7 flex border-b border-slate-200 gap-1 text-xs">
                <button
                  onClick={() => setFormTab('lines')}
                  className={`px-4 py-2 rounded-t ${
                    formTab === 'lines'
                      ? 'bg-white border-t-2 border-t-[#714B67] border-x border-slate-200 -mb-px font-semibold text-slate-900'
                      : 'text-slate-600'
                  }`}
                >
                  Baris Faktur
                </button>
                <button
                  onClick={() => setFormTab('journal')}
                  className={`px-4 py-2 rounded-t ${
                    formTab === 'journal'
                      ? 'bg-white border-t-2 border-t-[#714B67] border-x border-slate-200 -mb-px font-semibold text-slate-900'
                      : 'text-slate-600'
                  }`}
                >
                  Item Jurnal
                </button>
              </div>

              {formTab === 'lines' ? (
                <div className="pt-3">
                  {(() => {
                    const invLines = !creatingMoveType && selectedInv
                      ? allInvoiceLines.filter((l) => l.invoiceId === selectedInv.id)
                      : [];
                    if (invLines.length > 0) {
                      return (
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                              <th className="py-2 pr-3">Deskripsi Item</th>
                              <th className="py-2 px-3 text-right">Qty</th>
                              <th className="py-2 px-3 text-right">Harga Satuan</th>
                              <th className="py-2 px-3 text-right">Pajak</th>
                              <th className="py-2 pl-3 text-right">Subtotal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {invLines.map((il) => (
                              <tr key={il.id}>
                                <td className="py-2.5 pr-3 text-slate-900 font-medium">
                                  {il.description}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                                  {formatQty(il.qty)} {il.uom}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                                  {formatIDR(il.unitPrice)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                                  {formatIDR(il.taxAmount)} ({il.taxRate}%)
                                </td>
                                <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                                  {formatIDR(il.subtotal)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      );
                    }
                    return (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-2 pr-4">Label / Keterangan</th>
                            <th className="py-2 px-4">Akun</th>
                            <th className="py-2 pl-4 text-right">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="border-b border-slate-100">
                            <td className="py-3 pr-4">
                              {creatingMoveType ? (
                                <input
                                  type="text"
                                  value={formDesc}
                                  onChange={(e) => setFormDesc(e.target.value)}
                                  className="w-full border-b border-slate-300 py-1 focus:outline-none"
                                />
                              ) : (
                                <span className="text-slate-900 font-medium">
                                  {selectedInv?.description}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-600">
                              {creatingMoveType === 'in_bill'
                                ? formExpenseAccount
                                : selectedInv?.moveType === 'in_bill'
                                  ? '51100010 Harga Pokok Penjualan Bahan Baku'
                                  : selectedInv?.invoiceScope === 'shi_maklon_service'
                                    ? '41100010 Pendapatan Jasa Maklon Herbal'
                                    : '41100020 Penjualan Produk Jadi Trading'}
                            </td>
                            <td className="py-3 pl-4 text-right">
                              {creatingMoveType ? (
                                <input
                                  type="number"
                                  min={0}
                                  value={formAmount}
                                  onChange={(e) => setFormAmount(Number(e.target.value))}
                                  className="w-36 text-right border-b border-slate-300 py-1 font-mono tabular-nums focus:outline-none"
                                />
                              ) : (
                                <span className="font-mono tabular-nums font-semibold">
                                  {formatIDR(selectedInv?.amount || 0)}
                                </span>
                              )}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    );
                  })()}

                  <div className="mt-4 flex flex-col items-end gap-1 text-xs text-slate-700">
                    {!creatingMoveType && Number(selectedInv?.taxAmount || 0) > 0 && (
                      <div className="w-64 flex justify-between text-slate-600">
                        <span>Pajak (PPN):</span>
                        <span className="font-mono tabular-nums">
                          {formatIDR(selectedInv?.taxAmount || 0)}
                        </span>
                      </div>
                    )}
                    <div className="w-64 flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                      <span>Total:</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(creatingMoveType ? formAmount : selectedInv?.amount || 0)}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="pt-3">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                        <th className="py-2 pr-4">Akun</th>
                        <th className="py-2 px-4 text-right">Debit</th>
                        <th className="py-2 pl-4 text-right">Kredit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="py-2.5 pr-4 font-mono">
                          {creatingMoveType === 'in_bill'
                            ? formExpenseAccount
                            : selectedInv?.moveType === 'in_bill'
                              ? '51100010 Harga Pokok Penjualan Bahan Baku'
                              : '11210010 Piutang Dagang'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {formatIDR(creatingMoveType ? formAmount : selectedInv?.amount || 0)}
                        </td>
                        <td className="py-2.5 pl-4 text-right font-mono tabular-nums">
                          {formatIDR(0)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-4 font-mono">
                          {creatingMoveType === 'in_bill' || selectedInv?.moveType === 'in_bill'
                            ? '21110010 Utang Usaha'
                            : '41100010 Penjualan Jasa Maklon Herbal'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {formatIDR(0)}
                        </td>
                        <td className="py-2.5 pl-4 text-right font-mono tabular-nums">
                          {formatIDR(creatingMoveType ? formAmount : selectedInv?.amount || 0)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3. PRODUCTS & PARTNERS VIEWS */}
        {(subMenu === 'customer_products' || subMenu === 'vendor_products') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.products
              .filter((p) => {
                if (subMenu === 'customer_products') {
                  if (p.canSell === false) return false;
                  if (p.category !== 'finished_good' && !(p.salePrice > 0)) return false;
                } else {
                  const isVendorOrExpense =
                    Boolean(p.canExpense) ||
                    (p.canPurchase !== false &&
                      (p.category !== 'finished_good' || (p.routes || []).includes('buy')));
                  if (!isVendorOrExpense) return false;
                }
                for (const fk of activeFilters) {
                  if (fk === 'factory' && p.ownership !== 'factory') return false;
                  if (fk === 'client_consigned' && p.ownership !== 'client_consigned') return false;
                }
                for (const cf of customFilters) {
                  const needle = cf.value.trim().toLowerCase();
                  if (!needle) continue;
                  const target = cf.field === 'sku' ? p.sku : p.name;
                  if (!target.toLowerCase().includes(needle)) return false;
                }
                if (!search.trim()) return true;
                const q = search.toLowerCase();
                return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
              })
              .map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => {
                    setSelectedProductId(p.id);
                    setProductFormMode('edit');
                  }}
                  className="text-left bg-white border border-slate-200 hover:border-[#714B67] rounded p-4 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-mono text-slate-400">{p.sku}</div>
                    {subMenu === 'vendor_products' && p.canExpense && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                        Expense Akunting
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 mt-1">{p.name}</div>
                  {subMenu === 'vendor_products' && p.canExpense && p.expenseAccount && (
                    <div className="text-[11px] font-mono text-slate-500 mt-1 truncate">
                      {p.expenseAccount}
                    </div>
                  )}
                  <div className="mt-3 pt-2 border-t border-slate-100 flex justify-between text-xs">
                    <span className="text-slate-500">
                      {subMenu === 'customer_products' ? 'Harga Jual' : 'Biaya Beli'}
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatIDR(
                        subMenu === 'customer_products' ? p.salePrice : p.unitCost
                      )}{' '}
                      / {p.uom}
                    </span>
                  </div>
                </button>
              ))}
          </div>
        )}

        {(subMenu === 'customers' || subMenu === 'vendors') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.partners
              .filter((p) => {
                if (
                  subMenu === 'customers'
                    ? p.partnerType !== 'client' && p.partnerType !== 'both'
                    : p.partnerType !== 'supplier' && p.partnerType !== 'both'
                ) {
                  return false;
                }
                for (const fk of activeFilters) {
                  if (fk === 'has_bpom' && !p.bpomRegPrefix) return false;
                  if (fk === 'has_email' && !p.email) return false;
                }
                for (const cf of customFilters) {
                  const needle = cf.value.trim().toLowerCase();
                  if (!needle) continue;
                  const target = cf.field === 'city' ? p.city || '' : p.name;
                  if (!target.toLowerCase().includes(needle)) return false;
                }
                if (!search.trim()) return true;
                const q = search.toLowerCase();
                return (
                  p.name.toLowerCase().includes(q) ||
                  (p.city || '').toLowerCase().includes(q) ||
                  (p.email || '').toLowerCase().includes(q)
                );
              })
              .map((p) => (
                <div key={p.id} className="bg-white border border-slate-200 rounded p-4">
                  <div className="text-sm font-semibold text-slate-900">{p.name}</div>
                  <div className="text-xs text-slate-500 mt-1">
                    {p.city || '-'} {p.bpomRegPrefix ? `· BPOM ${p.bpomRegPrefix}` : ''}
                  </div>
                  <div className="text-xs text-slate-600 mt-2">
                    {p.phone || '-'} · {p.email || '-'}
                  </div>
                </div>
              ))}
          </div>
        )}

        {/* 4. RECONCILIATION */}
        {subMenu === 'reconciliation' && (
          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Landmark className="w-4 h-4 text-[#017E84]" />
                Rekonsiliasi Mutasi Bank dengan Faktur &amp; Tagihan Terbuka
              </div>
              <span className="text-xs text-slate-500">
                {data.invoices.filter((i) => i.state !== 'paid').length} item belum lunas
              </span>
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Dokumen</th>
                  <th className="py-2.5 px-4">Mitra</th>
                  <th className="py-2.5 px-4">Keterangan</th>
                  <th className="py-2.5 px-4 text-right">Nominal</th>
                  <th className="py-2.5 px-4 text-right">Cocokkan Bank</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.invoices
                  .filter((i) => i.state !== 'paid')
                  .map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-2.5 px-4 font-medium">
                        {partnerMap.get(inv.partnerId)?.name}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{inv.description}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                        {formatIDR(inv.amount)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          disabled={busyId === `inv-${inv.id}`}
                          onClick={() => onUpdateInvoiceState(inv.id, 'paid')}
                          className="px-3 py-1 bg-[#017E84] text-white text-xs font-semibold rounded"
                        >
                          Rekonsiliasi &amp; Lunasi
                        </button>
                      </td>
                    </tr>
                  ))}
                {data.invoices.filter((i) => i.state !== 'paid').length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      Semua faktur dan tagihan sudah direkonsiliasi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 5. SPT / TAX RETURN & TAX REPORT */}
        {(subMenu === 'tax_return' || subMenu === 'tax_report' || subMenu === 'fiscal_report') && (
          <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded p-6 space-y-5 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {SUB_TITLES[subMenu]} — PPN 11%
                </h2>
                <p className="text-slate-500 mt-0.5">
                  Ringkasan pajak keluaran dan pajak masukan dari transaksi maklon.
                </p>
              </div>
              <span className="font-mono font-semibold text-[#017E84]">Periode 2026</span>
            </div>

            <div className="divide-y divide-slate-100">
              <div className="py-3 flex justify-between">
                <span>DPP Penjualan Maklon ({customerInvoices.length} Faktur)</span>
                <span className="font-mono tabular-nums font-semibold">
                  {formatIDR(totalCustomerInvoiced)}
                </span>
              </div>
              <div className="py-3 flex justify-between text-slate-800">
                <span>PPN Keluaran (11%)</span>
                <span className="font-mono tabular-nums font-semibold">
                  {formatIDR(ppnKeluaran)}
                </span>
              </div>
              <div className="py-3 flex justify-between">
                <span>DPP Pembelian Bahan Baku ({vendorBills.length} Tagihan)</span>
                <span className="font-mono tabular-nums font-semibold">
                  {formatIDR(totalVendorBilled)}
                </span>
              </div>
              <div className="py-3 flex justify-between text-slate-800">
                <span>PPN Masukan (11%)</span>
                <span className="font-mono tabular-nums font-semibold">
                  {formatIDR(ppnMasukan)}
                </span>
              </div>
              <div className="py-3 flex justify-between text-sm font-bold text-slate-900">
                <span>PPN Kurang / (Lebih) Bayar</span>
                <span className="font-mono tabular-nums text-[#714B67]">
                  {formatIDR(ppnKurangBayar)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* 6. LOCK DATES */}
        {(subMenu === 'lock_dates' || subMenu === 'lock_entries') && (
          <div className="max-w-xl bg-white border border-slate-200 rounded p-6 space-y-4 text-xs">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
              <Lock className="w-4 h-4 text-[#714B67]" />
              {SUB_TITLES[subMenu]}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Kunci Tanggal Pajak (SPT)
                </label>
                <input
                  type="date"
                  value={taxLockDate}
                  onChange={(e) => setTaxLockDate(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Kunci Tanggal Tutup Buku
                </label>
                <input
                  type="date"
                  value={periodLockDate}
                  onChange={(e) => setPeriodLockDate(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                />
              </div>
            </div>
            <button
              onClick={() => setLockSavedMsg(true)}
              className="px-4 py-1.5 text-white font-semibold rounded"
              style={{ backgroundColor: accentColor }}
            >
              Terapkan Kunci Tanggal
            </button>
            {lockSavedMsg && (
              <div className="text-emerald-700 font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Kunci tanggal periode berhasil diterapkan.
              </div>
            )}
          </div>
        )}

        {/* 7. JOURNAL ITEMS / AUDIT TRAIL */}
        {(subMenu === 'journal_items' ||
          subMenu === 'audit_trail' ||
          subMenu === 'audit_journals' ||
          subMenu === 'general_ledger' ||
          subMenu === 'partner_ledger') && (
          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Tanggal</th>
                  <th className="py-2.5 px-4">Entri Jurnal</th>
                  <th className="py-2.5 px-4">Akun</th>
                  <th className="py-2.5 px-4">Mitra</th>
                  <th className="py-2.5 px-4">Label</th>
                  <th className="py-2.5 px-4 text-right">Debit</th>
                  <th className="py-2.5 px-4 text-right">Kredit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {journalItemLines.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2 px-4 font-mono text-slate-600">{row.date}</td>
                    <td className="py-2 px-4 font-mono font-semibold text-[#017E84]">
                      {row.move}
                    </td>
                    <td className="py-2 px-4 font-mono text-slate-800">{row.account}</td>
                    <td className="py-2 px-4 text-slate-800">{row.partner}</td>
                    <td className="py-2 px-4 text-slate-600">{row.label}</td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums">
                      {formatIDR(row.debit)}
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums">
                      {formatIDR(row.credit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 8. INVENTORY VALUATION */}
        {subMenu === 'inventory_valuation' && (
          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex justify-between items-center text-xs">
              <span className="font-semibold text-slate-800">
                Valuasi Persediaan Gudang Pabrik vs Konsinyasi Klien
              </span>
              <span className="font-mono font-bold text-slate-900">
                Total Nilai Aset Pabrik: {formatIDR(inventoryValue)}
              </span>
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Lot</th>
                  <th className="py-2.5 px-4">Produk / Bahan</th>
                  <th className="py-2.5 px-4">Kepemilikan</th>
                  <th className="py-2.5 px-4 text-right">Qty On Hand</th>
                  <th className="py-2.5 px-4 text-right">Nilai Valuasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.stockLots.map((lot) => {
                  const prod = productMap.get(lot.productId);
                  const isClient = prod?.ownership === 'client_consigned';
                  const val = isClient ? 0 : Number(lot.qtyOnHand) * (prod?.unitCost || 0);
                  return (
                    <tr key={lot.id}>
                      <td className="py-2.5 px-4 font-mono text-[#017E84]">{lot.lotNumber}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{prod?.name}</td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {isClient ? 'Titipan Klien (Rp 0)' : 'Milik Pabrik'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatQty(lot.qtyOnHand)} {prod?.uom}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                        {formatIDR(val)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* 9. BILLS TO RECEIVE / INVOICES TO ISSUE */}
        {(subMenu === 'bills_to_receive' || subMenu === 'billed_not_received') && (
          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">PO Number</th>
                  <th className="py-2.5 px-4">Supplier</th>
                  <th className="py-2.5 px-4">Bahan</th>
                  <th className="py-2.5 px-4">Ship-To Fisik</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-4">Status PO</th>
                  <th className="py-2.5 px-4 text-right">Vendor Bill</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.purchaseOrders
                  .filter((po) => po.poScope !== 'intercompany_maklon')
                  .map((po) => {
                    const existingBill = data.invoices.find(
                      (i) => i.purchaseOrderId === po.id && i.moveType === 'in_bill' && i.state !== 'cancelled'
                    );
                    const canCreateBill =
                      data.activeCompany?.companyRole === 'trading' &&
                      (po.state === 'ordered' || po.state === 'received') &&
                      !existingBill &&
                      Boolean(onCreateVendorBillFromPo);
                    return (
                      <tr key={po.id}>
                        <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                          {po.poNumber}
                        </td>
                        <td className="py-2.5 px-4">{partnerMap.get(po.supplierId)?.name}</td>
                        <td className="py-2.5 px-4">
                          {po.productId ? productMap.get(po.productId)?.name || '-' : '-'}
                        </td>
                        <td className="py-2.5 px-4 text-[11px] text-slate-600">
                          {po.deliveryLocationCode || 'WH-SHI/RM'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                          {formatIDR(po.totalCost)}
                        </td>
                        <td className="py-2.5 px-4 uppercase font-mono text-slate-600">
                          {po.state}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {existingBill ? (
                            <button
                              type="button"
                              onClick={() => openExistingForm(existingBill)}
                              className="text-xs font-mono font-semibold text-[#017E84] hover:underline"
                            >
                              {existingBill.invoiceNumber}
                            </button>
                          ) : canCreateBill && onCreateVendorBillFromPo ? (
                            <button
                              type="button"
                              disabled={busyId === `create-bill-po-${po.id}`}
                              onClick={() => onCreateVendorBillFromPo(po.id, 'draft')}
                              className="px-2.5 py-1 text-[11px] font-semibold text-white rounded disabled:opacity-60"
                              style={{ backgroundColor: '#714B67' }}
                            >
                              {busyId === `create-bill-po-${po.id}`
                                ? 'Memproses...'
                                : 'Buat Vendor Bill'}
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}

        {(subMenu === 'invoices_to_issue' || subMenu === 'invoiced_not_delivered') && (
          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Sales Order</th>
                  <th className="py-2.5 px-4">Pelanggan</th>
                  <th className="py-2.5 px-4 text-right">Nilai Order</th>
                  <th className="py-2.5 px-4 text-right">Sudah Difakturkan</th>
                  <th className="py-2.5 px-4 text-right">Sisa Belum Difaktur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.salesOrders.map((so) => {
                  const billed = data.invoices
                    .filter((i) => i.salesOrderId === so.id)
                    .reduce((s, i) => s + i.amount, 0);
                  const unbilled = Math.max(0, so.totalAmount - billed);
                  return (
                    <tr key={so.id}>
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                        {so.orderNumber}
                      </td>
                      <td className="py-2.5 px-4">{partnerMap.get(so.clientId)?.name}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatIDR(so.totalAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatIDR(billed)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#714B67]">
                        {formatIDR(unbilled)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* 10. FINANCIAL STATEMENTS (NERACA, LABA RUGI, ALUR KAS, UMUR PIUTANG/UTANG) */}
        {(subMenu === 'balance_sheet' ||
          subMenu === 'profit_loss' ||
          subMenu === 'cash_flow' ||
          subMenu === 'trial_balance' ||
          subMenu === 'aged_receivable' ||
          subMenu === 'aged_receivable_summary' ||
          subMenu === 'aged_payable' ||
          subMenu === 'invoice_analysis' ||
          subMenu === 'cash_flow_analysis' ||
          subMenu === 'analytic_report' ||
          subMenu === 'executive_summary') && (
          <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded p-6 sm:p-8 space-y-5 text-xs">
            <div className="border-b border-slate-200 pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{SUB_TITLES[subMenu]}</h2>
                <p className="text-slate-500">{data.user.companyName}</p>
              </div>
              <span className="font-mono text-slate-500">Tahun Buku 2026 (IDR)</span>
            </div>

            {subMenu === 'balance_sheet' && (
              <div className="space-y-4">
                <div className="font-bold text-slate-800 uppercase tracking-wider">ASET</div>
                <div className="pl-3 space-y-2">
                  <div className="flex justify-between">
                    <span>Kas &amp; Bank Bersih</span>
                    <span className="font-mono tabular-nums">{formatIDR(netCash)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Piutang Usaha Maklon</span>
                    <span className="font-mono tabular-nums">{formatIDR(receivableTotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Persediaan Bahan &amp; Barang Jadi Pabrik</span>
                    <span className="font-mono tabular-nums">{formatIDR(inventoryValue)}</span>
                  </div>
                  <div className="flex justify-between font-bold pt-2 border-t border-slate-200">
                    <span>Total Aset</span>
                    <span className="font-mono tabular-nums">
                      {formatIDR(netCash + receivableTotal + inventoryValue)}
                    </span>
                  </div>
                </div>

                <div className="font-bold text-slate-800 uppercase tracking-wider pt-3">
                  KEWAJIBAN &amp; EKUITAS
                </div>
                <div className="pl-3 space-y-2">
                  <div className="flex justify-between">
                    <span>Utang Usaha Supplier</span>
                    <span className="font-mono tabular-nums">{formatIDR(payableTotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Laba Tahun Berjalan</span>
                    <span className="font-mono tabular-nums">
                      {formatIDR(totalCustomerInvoiced - totalVendorBilled)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {subMenu !== 'balance_sheet' && (
              <div className="space-y-3">
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span>Pendapatan Penjualan Maklon</span>
                  <span className="font-mono tabular-nums font-semibold text-emerald-700">
                    {formatIDR(totalCustomerInvoiced)}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span>Beban Pembelian Bahan Baku</span>
                  <span className="font-mono tabular-nums font-semibold text-rose-700">
                    ({formatIDR(totalVendorBilled)})
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span>Kas Masuk Diterima</span>
                  <span className="font-mono tabular-nums">{formatIDR(collectedCash)}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span>Piutang Belum Tertagih</span>
                  <span className="font-mono tabular-nums">{formatIDR(receivableTotal)}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span>Utang Supplier Berjalan</span>
                  <span className="font-mono tabular-nums">{formatIDR(payableTotal)}</span>
                </div>
                <div className="flex justify-between pt-2 text-sm font-bold text-slate-900">
                  <span>Laba Kotor Operasional</span>
                  <span className="font-mono tabular-nums">
                    {formatIDR(totalCustomerInvoiced - totalVendorBilled)}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 11. REMAINING CONFIG / SCHEDULE VIEWS */}
        {(subMenu === 'config_settings' ||
          subMenu === 'config_online_payments' ||
          subMenu === 'taxes' ||
          subMenu === 'journals' ||
          subMenu === 'currencies' ||
          subMenu === 'fiscal_positions' ||
          subMenu === 'multi_ledger' ||
          subMenu === 'tax_groups' ||
          subMenu === 'tax_units' ||
          subMenu === 'rounding' ||
          subMenu === 'account_tags' ||
          subMenu === 'accounting_reports' ||
          subMenu === 'horizontal_groups' ||
          subMenu === 'checks' ||
          subMenu === 'fiscal_categories' ||
          subMenu === 'depreciation_models' ||
          subMenu === 'spt_types' ||
          subMenu === 'invoice_followups' ||
          subMenu === 'budgets' ||
          subMenu === 'online_sync' ||
          subMenu === 'payment_terms' ||
          subMenu === 'incoterms' ||
          subMenu === 'product_categories' ||
          subMenu === 'assets' ||
          subMenu === 'loans' ||
          subMenu === 'workpapers' ||
          subMenu === 'deferred_revenues' ||
          subMenu === 'deferred_expenses' ||
          subMenu === 'depreciation' ||
          subMenu === 'loan_analysis') && (
          <div className="max-w-3xl bg-white border border-slate-200 rounded p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                <Settings className="w-4 h-4 text-[#714B67]" />
                {SUB_TITLES[subMenu]}
              </div>
              <button
                onClick={() => onJumpToApp('settings')}
                className="text-[#017E84] font-medium hover:underline"
              >
                Buka Pengaturan Global
              </button>
            </div>

            {subMenu === 'taxes' && (
              <div className="divide-y divide-slate-100">
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">PPN 11% (Penjualan Maklon)</span>
                  <span className="font-mono text-emerald-700">Aktif · Default</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">PPN 12% (Non-Luxury Good)</span>
                  <span className="font-mono text-slate-600">Aktif</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">0% (Bebas Pajak / Ekspor)</span>
                  <span className="font-mono text-slate-600">Aktif</span>
                </div>
              </div>
            )}

            {subMenu === 'journals' && (
              <div className="divide-y divide-slate-100">
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">Faktur Pelanggan (INV)</span>
                  <span className="font-mono text-slate-500">Penjualan</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">Tagihan Vendor (BILL)</span>
                  <span className="font-mono text-slate-500">Pembelian</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">Bank Operasional (BNK1)</span>
                  <span className="font-mono text-slate-500">Bank</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">Kas Tunai (CSH1)</span>
                  <span className="font-mono text-slate-500">Kas</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">Operasi Lainnya (MISC)</span>
                  <span className="font-mono text-slate-500">Jurnal Umum</span>
                </div>
              </div>
            )}

            {subMenu !== 'taxes' && subMenu !== 'journals' && (
              <div className="text-slate-600 space-y-2">
                <p>
                  Konfigurasi <span className="font-semibold text-slate-800">{SUB_TITLES[subMenu]}</span> siap digunakan untuk pembukuan <span className="font-semibold">{data.user.companyName}</span>.
                </p>
                <p>
                  Mata uang dasar: <span className="font-mono font-semibold">IDR (Rupiah Indonesia)</span> · Termin default:{' '}
                  <span className="font-mono font-semibold">
                    DP {data.appSettings?.defaultDpPercent ?? 50}% + Pelunasan
                  </span>{' '}
                  · Total Entri Jurnal aktif:{' '}
                  <span className="font-mono font-semibold">{manualEntries.length + data.invoices.length}</span>.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
