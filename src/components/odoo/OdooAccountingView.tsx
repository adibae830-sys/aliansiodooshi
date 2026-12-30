import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  Landmark,
  List,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { CompanyAccountingConfig, ErpWorkspace, Invoice } from '../../types/erp';
import { formatDate, formatDateTime, formatIDR, formatQty, formatTime, getStateLabel, INVOICE_STATE_LABEL } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { translateApiError } from '../../lib/apiErrors';
import { useRowSelection } from '../../lib/useRowSelection';
import { OdooSelectionBar, SELECTED_ROW_CLASS } from './OdooSelectionBar';
import { ExportDialogField, OdooExportDialog } from './OdooExportDialog';
import {
  computeAgingFromWorkspace,
  computeBalanceSheetFromWorkspace,
  computeCashFlowFromWorkspace,
  computeLedgerCashAndLiquidity,
  computeProfitAndLossFromWorkspace,
  computeTaxSummaryFromLedger,
  computeTrialBalanceFromWorkspace,
} from '../../lib/accountingLedger';
import { OdooAppKey } from './OdooAppSwitcher';
import { OdooChartOfAccountsView } from './OdooChartOfAccountsView';
import { OdooProductFormSheet, ProductFormPayload } from './OdooProductFormSheet';
import { DocumentPdfActionGroup } from './DocumentPdfActionGroup';
import { CustomFilterRule, OdooSearchBar } from './OdooSearchBar';
import { SkeletonTable } from '../ui/Skeleton';
import {
  OdooMany2One,
  type LookupPartnerItem,
  type LookupProductItem,
} from './OdooMany2One';

const ACCT_CUSTOMER_PARAMS = { type: 'customer' } as const;
const ACCT_SUPPLIER_PARAMS = { type: 'supplier' } as const;
const ACCT_ALL_PARTNER_PARAMS = { type: 'all' } as const;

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
  isLoading?: boolean;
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
    payload?: {
      amount?: number;
      paymentDate?: string;
      paymentMethod?: string;
      journalId?: number | null;
      reference?: string;
      notes?: string;
    }
  ) => Promise<void>;
  onCreateManualJournal?: (payload: {
    journalId?: number | null;
    entryDate?: string;
    ref?: string;
    notes?: string;
    autoPost?: boolean;
    lines: Array<{
      accountId: number;
      partnerId?: number | null;
      label: string;
      debit: number;
      credit: number;
    }>;
  }) => Promise<void>;
  onPostJournalEntry?: (entryId: number) => Promise<void>;
  onReverseJournalEntry?: (
    entryId: number,
    payload?: { entryDate?: string; reason?: string }
  ) => Promise<void>;
  onUpdateAccountingConfig?: (payload: Partial<CompanyAccountingConfig>) => Promise<void>;
  onCreateBankAccount?: (payload: {
    bankName: string;
    accountNumber: string;
    accountName: string;
    coaAccountId?: number | null;
    journalId?: number | null;
    isActive?: boolean;
  }) => Promise<void>;
  onUpdateBankAccount?: (
    bankId: number,
    payload: {
      bankName?: string;
      accountNumber?: string;
      accountName?: string;
      coaAccountId?: number | null;
      journalId?: number | null;
      isActive?: boolean;
    }
  ) => Promise<void>;
  onUpdateTaxConfig?: (
    taxId: number,
    payload: {
      name?: string;
      rate?: number;
      taxAccountId?: number | null;
      isActive?: boolean;
    }
  ) => Promise<void>;
  onUpdateFiscalPeriodStatus?: (
    periodId: number,
    status: 'open' | 'locked' | 'closed'
  ) => Promise<void>;
  onBackfillJournals?: () => Promise<void>;
  onFetchAccountingReport?: (
    reportType: string,
    params?: { dateFrom?: string; dateTo?: string; accountId?: number | null }
  ) => Promise<Record<string, unknown>>;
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
  ) => Promise<boolean | void>;
  onDeleteAccount: (accountId: number) => Promise<void>;
  onCreateProduct: (payload: ProductFormPayload) => Promise<number | void>;
  onUpdateProduct: (productId: number, payload: ProductFormPayload) => Promise<void>;
  onOpenNewPartner: () => void;
  onJumpToApp: (app: OdooAppKey) => void;
  jumpInvoiceId?: number | null;
  onConsumeJumpInvoiceId?: () => void;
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

const SUB_TITLE_KEYS: Record<AccountingSubMenu, string> = {
  dashboard: 'accounting.subtitle.dashboard',
  customer_invoices: 'accounting.subtitle.customer_invoices',
  credit_notes: 'accounting.subtitle.credit_notes',
  customer_payments: 'accounting.subtitle.customer_payments',
  customer_products: 'accounting.subtitle.customer_products',
  customers: 'accounting.subtitle.customers',
  vendor_bills: 'accounting.subtitle.vendor_bills',
  vendor_refunds: 'accounting.subtitle.vendor_refunds',
  vendor_payments: 'accounting.subtitle.vendor_payments',
  vendor_products: 'accounting.subtitle.vendor_products',
  vendors: 'accounting.subtitle.vendors',
  journal_entries: 'accounting.subtitle.journal_entries',
  assets: 'accounting.subtitle.assets',
  loans: 'accounting.subtitle.loans',
  reconciliation: 'accounting.subtitle.reconciliation',
  tax_return: 'accounting.subtitle.tax_return',
  lock_dates: 'accounting.subtitle.lock_dates',
  lock_entries: 'accounting.subtitle.lock_entries',
  journal_items: 'accounting.subtitle.journal_items',
  audit_trail: 'accounting.subtitle.audit_trail',
  audit_journals: 'accounting.subtitle.audit_journals',
  workpapers: 'accounting.subtitle.workpapers',
  inventory_valuation: 'accounting.subtitle.inventory_valuation',
  deferred_revenues: 'accounting.subtitle.deferred_revenues',
  deferred_expenses: 'accounting.subtitle.deferred_expenses',
  bills_to_receive: 'accounting.subtitle.bills_to_receive',
  billed_not_received: 'accounting.subtitle.billed_not_received',
  invoices_to_issue: 'accounting.subtitle.invoices_to_issue',
  invoiced_not_delivered: 'accounting.subtitle.invoiced_not_delivered',
  balance_sheet: 'accounting.subtitle.balance_sheet',
  profit_loss: 'accounting.subtitle.profit_loss',
  cash_flow: 'accounting.subtitle.cash_flow',
  depreciation: 'accounting.subtitle.depreciation',
  trial_balance: 'accounting.subtitle.trial_balance',
  general_ledger: 'accounting.subtitle.general_ledger',
  partner_ledger: 'accounting.subtitle.partner_ledger',
  aged_receivable_summary: 'accounting.subtitle.aged_receivable_summary',
  aged_receivable: 'accounting.subtitle.aged_receivable',
  aged_payable: 'accounting.subtitle.aged_payable',
  tax_report: 'accounting.subtitle.tax_report',
  fiscal_report: 'accounting.subtitle.fiscal_report',
  invoice_analysis: 'accounting.subtitle.invoice_analysis',
  cash_flow_analysis: 'accounting.subtitle.cash_flow_analysis',
  analytic_report: 'accounting.subtitle.analytic_report',
  executive_summary: 'accounting.subtitle.executive_summary',
  loan_analysis: 'accounting.subtitle.loan_analysis',
  config_settings: 'accounting.subtitle.config_settings',
  config_online_payments: 'accounting.subtitle.config_online_payments',
  chart_of_accounts: 'accounting.subtitle.chart_of_accounts',
  taxes: 'accounting.subtitle.taxes',
  journals: 'accounting.subtitle.journals',
  currencies: 'accounting.subtitle.currencies',
  fiscal_positions: 'accounting.subtitle.fiscal_positions',
  multi_ledger: 'accounting.subtitle.multi_ledger',
  tax_groups: 'accounting.subtitle.tax_groups',
  tax_units: 'accounting.subtitle.tax_units',
  rounding: 'accounting.subtitle.rounding',
  account_tags: 'accounting.subtitle.account_tags',
  accounting_reports: 'accounting.subtitle.accounting_reports',
  horizontal_groups: 'accounting.subtitle.horizontal_groups',
  checks: 'accounting.subtitle.checks',
  fiscal_categories: 'accounting.subtitle.fiscal_categories',
  depreciation_models: 'accounting.subtitle.depreciation_models',
  spt_types: 'accounting.subtitle.spt_types',
  invoice_followups: 'accounting.subtitle.invoice_followups',
  budgets: 'accounting.subtitle.budgets',
  online_sync: 'accounting.subtitle.online_sync',
  payment_terms: 'accounting.subtitle.payment_terms',
  incoterms: 'accounting.subtitle.incoterms',
  product_categories: 'accounting.subtitle.product_categories',
};

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function getInvoiceResidual(inv: Invoice): number {
  if (inv.state === 'paid' || inv.state === 'cancelled') return 0;
  if (inv.residualAmount !== null && inv.residualAmount !== undefined) {
    return Math.max(0, Number(inv.residualAmount));
  }
  return Math.max(0, Number(inv.amount || 0) - Number(inv.amountPaid || 0));
}

export function OdooAccountingView({
  data,
  subMenu,
  busyId,
  isLoading = false,
  onChangeSubMenu,
  onCreateInvoice,
  onUpdateInvoiceState,
  onCreateVendorBillFromPo,
  onCreateTradingSalesInvoiceDraft,
  onCreateShiServiceInvoiceDraft,
  onPostStep6Invoice,
  onPayStep6Invoice,
  onCreateManualJournal,
  onPostJournalEntry,
  onReverseJournalEntry,
  onUpdateAccountingConfig,
  onCreateBankAccount,
  onUpdateBankAccount,
  onUpdateTaxConfig,
  onUpdateFiscalPeriodStatus,
  onBackfillJournals,
  onFetchAccountingReport,
  onCreateAccount,
  onUpdateAccount,
  onImportAccounts,
  onDeleteAccount,
  onCreateProduct,
  onUpdateProduct,
  onOpenNewPartner,
  onJumpToApp,
  jumpInvoiceId,
  onConsumeJumpInvoiceId,
}: OdooAccountingViewProps) {
  const { t, language } = useI18n();
  const todayIso = new Date().toISOString().slice(0, 10);
  const yearStartIso = `${todayIso.slice(0, 4)}-01-01`;
  const monthPrefix = todayIso.slice(0, 7);
  const yearPrefix = todayIso.slice(0, 4);

  const [search, setSearch] = useState('');
  const [showMoveExportModal, setShowMoveExportModal] = useState(false);
  const [moveExportNotice, setMoveExportNotice] = useState<string | null>(null);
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
    '61600010 Beban Operasional & Bahan'
  );
  const [formTab, setFormTab] = useState<'lines' | 'journal'>('lines');

  // Step 7 Payment Register modal state
  const [paymentModalInv, setPaymentModalInv] = useState<Invoice | null>(null);
  const [payAmountInput, setPayAmountInput] = useState<number>(0);
  const [payMethodInput, setPayMethodInput] = useState<'bank' | 'cash' | 'transfer' | 'giro'>('bank');
  const [payJournalIdInput, setPayJournalIdInput] = useState<number>(0);
  const [payDateInput, setPayDateInput] = useState<string>(todayIso);
  const [payRefInput, setPayRefInput] = useState<string>('');
  const [payNotesInput, setPayNotesInput] = useState<string>('');

  // Step 7 Manual Journal Entry modal + expanded row state
  const [expandedJeId, setExpandedJeId] = useState<number | null>(null);
  const [showManualJournalModal, setShowManualJournalModal] = useState(false);
  const [manualJeJournalId, setManualJeJournalId] = useState<number>(0);
  const [manualJeDate, setManualJeDate] = useState<string>(todayIso);
  const [manualJeRef, setManualJeRef] = useState<string>('');
  const [manualJeNotes, setManualJeNotes] = useState<string>('');
  const [manualJeAutoPost, setManualJeAutoPost] = useState<boolean>(true);
  const [manualJeLines, setManualJeLines] = useState<
    Array<{ accountId: number; partnerId: number; label: string; debit: number; credit: number }>
  >([]);

  // Step 7 Report date filters + server sync timestamp
  const [reportDateFrom, setReportDateFrom] = useState<string>(yearStartIso);
  const [reportDateTo, setReportDateTo] = useState<string>(todayIso);
  const [glAccountFilter, setGlAccountFilter] = useState<number>(0);
  const [serverReportNote, setServerReportNote] = useState<string | null>(null);
  const [loadingServerReport, setLoadingServerReport] = useState(false);
  const [serverReportState, setServerReportState] = useState<{
    key: string;
    payload: Record<string, unknown>;
  } | null>(null);

  // Step 7 Accounting Config local edit state
  const [configDraft, setConfigDraft] = useState<Partial<CompanyAccountingConfig>>({});

  // Bank Accounts & Tax Configurations edit state
  const [showNewBank, setShowNewBank] = useState(false);
  const [newBankForm, setNewBankForm] = useState({
    bankName: '',
    accountNumber: '',
    accountName: '',
    coaAccountId: 0,
    journalId: 0,
    isActive: true,
  });
  const [editingBankId, setEditingBankId] = useState<number | null>(null);
  const [editBankForm, setEditBankForm] = useState({
    bankName: '',
    accountNumber: '',
    accountName: '',
    coaAccountId: 0,
    journalId: 0,
    isActive: true,
  });
  const [editingTaxId, setEditingTaxId] = useState<number | null>(null);
  const [editTaxForm, setEditTaxForm] = useState({
    name: '',
    rate: '11',
    taxAccountId: 0,
    isActive: true,
  });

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
    setServerReportNote(null);
    setShowNewBank(false);
    setEditingBankId(null);
    setEditingTaxId(null);
  }, [subMenu, data.activeCompany?.id]);

  useEffect(() => {
    if (!jumpInvoiceId) return;
    const match = (data.invoices || []).find((inv) => inv.id === jumpInvoiceId);
    if (match) {
      setCreatingMoveType(null);
      setSelectedInvId(match.id);
      setViewMode('form');
      setFormTab('lines');
      onConsumeJumpInvoiceId?.();
    }
  }, [jumpInvoiceId, data.invoices, onConsumeJumpInvoiceId]);

  useEffect(() => {
    if (data.accountingConfig) {
      setConfigDraft({ ...data.accountingConfig });
    }
  }, [data.accountingConfig]);

  const activeCompanyId = data.activeCompany?.id ?? null;
  const partnerMap = useMemo(() => new Map(data.partners.map((p) => [p.id, p])), [data.partners]);
  const productMap = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);
  const accountMap = useMemo(() => new Map(data.accounts.map((a) => [a.id, a])), [data.accounts]);
  const soMap = useMemo(() => new Map(data.salesOrders.map((s) => [s.id, s])), [data.salesOrders]);
  const poMap = useMemo(() => new Map(data.purchaseOrders.map((p) => [p.id, p])), [data.purchaseOrders]);
  const internalDos = data.internalWarehouseDos || [];
  const internalDoMap = useMemo(() => new Map(internalDos.map((d) => [d.id, d])), [internalDos]);
  const customerDos = data.customerDeliveryOrders || [];
  const customerDoMap = useMemo(() => new Map(customerDos.map((c) => [c.id, c])), [customerDos]);
  const allInvoiceLines = data.invoiceLines || [];

  const companyJournals = useMemo(
    () => (data.journals || []).filter((j) => !activeCompanyId || j.companyId === activeCompanyId),
    [data.journals, activeCompanyId]
  );
  const journalMap = useMemo(() => new Map(companyJournals.map((j) => [j.id, j])), [companyJournals]);

  const companyTaxConfigs = useMemo(
    () =>
      (data.taxConfigurations || []).filter(
        (t) => !activeCompanyId || t.companyId === activeCompanyId
      ),
    [data.taxConfigurations, activeCompanyId]
  );
  const companyFiscalPeriods = useMemo(
    () =>
      (data.fiscalPeriods || []).filter(
        (p) => !activeCompanyId || p.companyId === activeCompanyId
      ),
    [data.fiscalPeriods, activeCompanyId]
  );
  const companyBankAccounts = useMemo(
    () =>
      (data.bankAccounts || []).filter(
        (b) => !activeCompanyId || b.companyId === activeCompanyId
      ),
    [data.bankAccounts, activeCompanyId]
  );

  const companyJournalEntries = useMemo(
    () =>
      (data.journalEntries || []).filter(
        (je) => !activeCompanyId || je.companyId === activeCompanyId
      ),
    [data.journalEntries, activeCompanyId]
  );
  const jeMap = useMemo(
    () => new Map(companyJournalEntries.map((je) => [je.id, je])),
    [companyJournalEntries]
  );
  const companyJournalItems = useMemo(
    () =>
      (data.journalItems || []).filter(
        (ji) => !activeCompanyId || ji.companyId === activeCompanyId
      ),
    [data.journalItems, activeCompanyId]
  );
  const companyPayments = useMemo(
    () =>
      (data.payments || []).filter((p) => !activeCompanyId || p.companyId === activeCompanyId),
    [data.payments, activeCompanyId]
  );

  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const isTradingRole = data.activeCompany?.companyRole === 'trading';

  const handleInvoicePost = async (inv: Invoice) => {
    if (inv.moveType === 'out_invoice' && onPostStep6Invoice) {
      await onPostStep6Invoice(inv.id);
      return;
    }
    await onUpdateInvoiceState(inv.id, 'posted');
  };

  const openPaymentModal = (inv: Invoice) => {
    const residual = getInvoiceResidual(inv);
    const defaultBankJournal =
      companyJournals.find((j) => j.code === 'BNK1' || j.journalType === 'bank') ||
      companyJournals.find((j) => j.journalType === 'cash') ||
      companyJournals[0];
    setPaymentModalInv(inv);
    setPayAmountInput(residual);
    setPayMethodInput(defaultBankJournal?.journalType === 'cash' ? 'cash' : 'bank');
    setPayJournalIdInput(defaultBankJournal?.id || 0);
    setPayDateInput(todayIso);
    setPayRefInput(inv.invoiceNumber);
    setPayNotesInput('');
  };

  const submitPaymentModal = async () => {
    if (!paymentModalInv) return;
    if (onPayStep6Invoice) {
      await onPayStep6Invoice(paymentModalInv.id, {
        amount: payAmountInput,
        paymentDate: payDateInput,
        paymentMethod: payMethodInput,
        journalId: payJournalIdInput || null,
        reference: payRefInput,
        notes: payNotesInput,
      });
    } else {
      await onUpdateInvoiceState(paymentModalInv.id, 'paid');
    }
    setPaymentModalInv(null);
  };

  const openManualJournalModal = () => {
    const miscJournal =
      companyJournals.find((j) => j.code === 'MISC' || j.journalType === 'general') ||
      companyJournals[0];
    const firstAcct = data.accounts[0]?.id || 0;
    const secondAcct = data.accounts[1]?.id || firstAcct;
    setManualJeJournalId(miscJournal?.id || 0);
    setManualJeDate(todayIso);
    setManualJeRef('');
    setManualJeNotes('');
    setManualJeAutoPost(true);
    setManualJeLines([
      { accountId: firstAcct, partnerId: 0, label: 'Debit penyesuaian', debit: 0, credit: 0 },
      { accountId: secondAcct, partnerId: 0, label: 'Kredit penyesuaian', debit: 0, credit: 0 },
    ]);
    setShowManualJournalModal(true);
  };

  // Step 6: Ready DOs waiting for Draft Invoice (strictly separated by company role)
  const tradingReadyForCustomerInvoice = useMemo(() => {
    if (!isTradingRole) return [];
    const activeSalesInvoices = data.invoices.filter(
      (i) =>
        i.moveType === 'out_invoice' &&
        i.state !== 'cancelled' &&
        i.invoiceScope !== 'shi_maklon_service'
    );
    const invoicedCustDoIds = new Set(
      activeSalesInvoices.filter((i) => i.customerDoId).map((i) => i.customerDoId!)
    );
    const invoicedIntDoIds = new Set(
      activeSalesInvoices
        .filter((i) => i.internalWarehouseDoId)
        .map((i) => i.internalWarehouseDoId!)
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
          !customerDos.some(
            (c) => c.internalWarehouseDoId === d.id && c.trackingStatus !== 'cancelled'
          )
      )
      .map((d) => ({
        key: `ido-${d.id}`,
        customerDoId: null as number | null,
        internalWarehouseDoId: d.id as number | null,
        salesOrderId: d.tradingSalesOrderId ?? null,
        docNumber: d.doNumber,
        refText: t('accounting.invoices.validatedNoSj'),
        partnerName: d.customerId ? partnerMap.get(d.customerId)?.name || 'Customer' : 'Customer',
        soNumber: d.tradingSalesOrderId ? soMap.get(d.tradingSalesOrderId)?.orderNumber || '-' : '-',
        dateText: d.validatedAt ? String(d.validatedAt).slice(0, 10) : d.scheduledDate,
      }));

    return [...custRows, ...intFallbackRows];
  }, [
    isTradingRole,
    data.invoices,
    customerDos,
    internalDos,
    internalDoMap,
    partnerMap,
    soMap,
    todayIso,
    t,
  ]);

  const shiReadyForServiceInvoice = useMemo(() => {
    if (isTradingRole) return [];
    const activeServiceInvoices = data.invoices.filter(
      (i) =>
        i.moveType === 'out_invoice' &&
        i.state !== 'cancelled' &&
        i.invoiceScope !== 'trading_customer_sales'
    );
    const invoicedIntDoIds = new Set(
      activeServiceInvoices
        .filter((i) => i.internalWarehouseDoId)
        .map((i) => i.internalWarehouseDoId!)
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
          partnerName: so
            ? partnerMap.get(so.clientId)?.name || 'Trading Company'
            : 'Trading Company',
          dateText: d.validatedAt ? String(d.validatedAt).slice(0, 10) : d.scheduledDate,
        };
      });
  }, [isTradingRole, data.invoices, internalDos, soMap, partnerMap]);

  // Core Financial Computations from Real Multi-Company Ledger (PostgreSQL)
  const customerInvoices = data.invoices.filter((i) => i.moveType === 'out_invoice');
  const creditNotes = data.invoices.filter((i) => i.moveType === 'out_refund');
  const vendorBills = data.invoices.filter((i) => i.moveType === 'in_bill');
  const vendorRefunds = data.invoices.filter((i) => i.moveType === 'in_refund');

  const unjournaledPostedCount = useMemo(
    () =>
      data.invoices.filter(
        (i) => (i.state === 'posted' || i.state === 'paid') && i.amount > 0 && !i.journalEntryId
      ).length,
    [data.invoices]
  );

  const totalCustomerInvoiced = customerInvoices
    .filter((i) => i.state !== 'cancelled')
    .reduce((s, i) => s + i.amount, 0);
  const totalVendorBilled = vendorBills
    .filter((i) => i.state !== 'cancelled')
    .reduce((s, i) => s + i.amount, 0);

  const liquidityInfo = useMemo(() => computeLedgerCashAndLiquidity(data), [data]);
  const netCash = liquidityInfo.balance;

  const openCustomerReceivables = customerInvoices.filter((i) => i.state === 'posted');
  const receivableTotal = openCustomerReceivables.reduce((s, i) => s + getInvoiceResidual(i), 0);
  const intercompanyReceivableTotal = openCustomerReceivables
    .filter((i) => i.invoiceScope === 'shi_maklon_service')
    .reduce((s, i) => s + getInvoiceResidual(i), 0);
  const tradeReceivableTotal = Math.max(0, receivableTotal - intercompanyReceivableTotal);

  const payableTotal = vendorBills
    .filter((i) => i.state === 'posted')
    .reduce((s, i) => s + getInvoiceResidual(i), 0);

  const inventoryValue = data.stockLots.reduce((sum, lot) => {
    const prod = productMap.get(lot.productId);
    if (!prod || prod.ownership === 'client_consigned') return sum;
    return sum + Number(lot.qtyOnHand) * (prod.unitCost || 0);
  }, 0);

  const taxSummary = useMemo(() => computeTaxSummaryFromLedger(data), [data]);
  const ppnKeluaran = taxSummary.ppnKeluaran;
  const ppnMasukan = taxSummary.ppnMasukan;
  const ppnKurangBayar = Math.max(0, taxSummary.ppnNet);

  // Real ledger statements
  const trialBalance = useMemo(
    () => computeTrialBalanceFromWorkspace(data, reportDateFrom, reportDateTo),
    [data, reportDateFrom, reportDateTo]
  );
  const profitAndLoss = useMemo(
    () => computeProfitAndLossFromWorkspace(data, reportDateFrom, reportDateTo),
    [data, reportDateFrom, reportDateTo]
  );
  const balanceSheet = useMemo(
    () => computeBalanceSheetFromWorkspace(data, reportDateTo),
    [data, reportDateTo]
  );
  const arAging = useMemo(
    () => computeAgingFromWorkspace(data, 'ar_aging', reportDateTo),
    [data, reportDateTo]
  );
  const apAging = useMemo(
    () => computeAgingFromWorkspace(data, 'ap_aging', reportDateTo),
    [data, reportDateTo]
  );
  const cashFlow = useMemo(
    () => computeCashFlowFromWorkspace(data, reportDateFrom, reportDateTo),
    [data, reportDateFrom, reportDateTo]
  );

  const openCreateForm = (
    moveType: 'out_invoice' | 'out_refund' | 'in_bill' | 'in_refund' | 'entry'
  ) => {
    if (moveType === 'entry' && onCreateManualJournal) {
      openManualJournalModal();
      return;
    }
    const preferredPartner =
      moveType === 'in_bill' || moveType === 'in_refund'
        ? data.partners.find((p) => p.partnerType === 'supplier' || p.partnerType === 'both')
        : data.partners.find((p) => p.partnerType === 'client' || p.partnerType === 'both');

    setFormPartnerId(preferredPartner?.id || data.partners[0]?.id || 0);
    setFormDesc(
      moveType === 'out_invoice'
        ? isTradingRole
          ? 'Penjualan Produk Herbal'
          : 'Jasa Maklon Obat Herbal'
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
        ? '11300210 Persediaan Bahan Clearing / Pembelian'
        : isTradingRole
          ? '41100020 Penjualan Produk Jadi Trading'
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
    selectedInvId !== null ? data.invoices.find((i) => i.id === selectedInvId) || null : null;

  // Determine which invoice list matches the current submenu
  const getMoveListForMenu = (): Invoice[] => {
    let base: Invoice[] = data.invoices;
    if (subMenu === 'customer_invoices') base = customerInvoices;
    else if (subMenu === 'credit_notes') base = creditNotes;
    else if (subMenu === 'vendor_bills') base = vendorBills;
    else if (subMenu === 'vendor_refunds') base = vendorRefunds;

    return base.filter((inv) => {
      const partnerName = partnerMap.get(inv.partnerId)?.name || '';
      for (const fk of activeFilters) {
        if (fk === 'draft' && inv.state !== 'draft') return false;
        if (fk === 'posted' && inv.state !== 'posted') return false;
        if (fk === 'paid' && inv.state !== 'paid') return false;
        if (fk === 'to_pay' && (inv.state === 'paid' || inv.state === 'cancelled')) return false;
        if (
          fk === 'overdue' &&
          !(inv.state === 'posted' && getInvoiceResidual(inv) > 0 && inv.dueDate < todayIso)
        )
          return false;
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
      const stateLabel = getStateLabel(INVOICE_STATE_LABEL, inv.state, language).label;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.description.toLowerCase().includes(q) ||
        partnerName.toLowerCase().includes(q) ||
        inv.state.toLowerCase().includes(q) ||
        stateLabel.toLowerCase().includes(q)
      );
    });
  };

  const isInvoiceListMenu = [
    'customer_invoices',
    'credit_notes',
    'vendor_bills',
    'vendor_refunds',
  ].includes(subMenu);

  const isPaymentMenu = subMenu === 'customer_payments' || subMenu === 'vendor_payments';
  const isJournalEntriesMenu = subMenu === 'journal_entries';

  const moveListForMenu = useMemo(
    () => getMoveListForMenu(),
    [data.invoices, subMenu, search, activeFilters, customFilters, partnerMap, jeMap, language]
  );
  const movePageIds = useMemo(() => moveListForMenu.map((m) => m.id), [moveListForMenu]);
  const accSelection = useRowSelection<number>(movePageIds, [
    subMenu,
    search,
    activeFilters,
    customFilters,
    groupBy,
  ]);
  const selectedMoves = useMemo(
    () => moveListForMenu.filter((m) => accSelection.selectedIds.has(m.id)),
    [moveListForMenu, accSelection.selectedIds]
  );
  const accountingExportFields = useMemo<Array<ExportDialogField<Invoice>>>(
    () => [
      { id: 'number', label: t('accounting.export.number'), defaultSelected: true, getter: (i) => i.invoiceNumber },
      { id: 'partner', label: t('accounting.export.partner'), defaultSelected: true, getter: (i) => partnerMap.get(i.partnerId)?.name || '-' },
      { id: 'dueDate', label: t('accounting.export.dueDate'), defaultSelected: true, getter: (i) => i.dueDate || '' },
      { id: 'description', label: t('accounting.export.description'), defaultSelected: true, getter: (i) => i.description || '' },
      { id: 'amount', label: t('common.total'), defaultSelected: true, getter: (i) => Number(i.amount || 0) },
      { id: 'residual', label: t('accounting.export.residual'), defaultSelected: true, getter: (i) => Number(getInvoiceResidual(i) || 0) },
      { id: 'state', label: t('common.status'), defaultSelected: true, getter: (i) => getStateLabel(INVOICE_STATE_LABEL, i.state, language).label },
      { id: 'journal', label: t('accounting.export.journalGl'), getter: (i) => (i.journalEntryId ? jeMap.get(i.journalEntryId)?.entryNumber || '' : '') },
      { id: 'tradingPoRef', label: t('accounting.export.tradingPoRef'), getter: (i) => i.tradingPoRef || '' },
    ],
    [partnerMap, jeMap, language, t]
  );

  const groupedMoves = useMemo(() => {
    const list = moveListForMenu;
    if (!groupBy) return [{ label: '', rows: list }];
    const map = new Map<string, Invoice[]>();
    list.forEach((inv) => {
      let label = t('accounting.group.other');
      if (groupBy === 'partner') label = partnerMap.get(inv.partnerId)?.name || t('accounting.export.partner');
      else if (groupBy === 'status') label = getStateLabel(INVOICE_STATE_LABEL, inv.state, language).label;
      else if (groupBy === 'due_year') label = inv.dueDate.slice(0, 4);
      else if (groupBy === 'due_month') label = inv.dueDate.slice(0, 7);
      else if (groupBy === 'due_day') label = inv.dueDate;
      else if (groupBy === 'moveType') {
        label =
          inv.moveType === 'out_invoice'
            ? t('accounting.subtitle.customer_invoices')
            : inv.moveType === 'in_bill'
              ? t('accounting.subtitle.vendor_bills')
              : inv.moveType === 'out_refund'
                ? t('accounting.subtitle.credit_notes')
                : inv.moveType === 'in_refund'
                  ? t('accounting.subtitle.vendor_refunds')
                  : t('accounting.group.entry');
      }
      const rows = map.get(label) || [];
      rows.push(inv);
      map.set(label, rows);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [data.invoices, data.partners, subMenu, activeFilters, customFilters, search, groupBy, language, t]);

  const dashboardCardVisible = (
    cardKey: 'sale' | 'purchase' | 'bank' | 'cash' | 'tax',
    title: string
  ) => {
    const bilingualHaystack = `${title} ${
      cardKey === 'sale'
        ? `${t('accounting.dashboard.searchSale')} Penjualan Sales`
        : cardKey === 'purchase'
          ? `${t('accounting.dashboard.searchPurchase')} Pembelian Purchases`
          : cardKey === 'bank'
            ? `${t('accounting.dashboard.searchBank')} Bank`
            : cardKey === 'cash'
              ? `${t('accounting.dashboard.searchCash')} Tunai Kas Cash`
              : `${t('accounting.dashboard.searchTax')} SPT PPN Tax VAT`
    }`.toLowerCase();
    for (const fk of activeFilters) {
      if (fk === 'type_sale' && cardKey !== 'sale') return false;
      if (fk === 'type_purchase' && cardKey !== 'purchase') return false;
      if (fk === 'type_bank' && cardKey !== 'bank' && cardKey !== 'cash') return false;
      if (fk === 'type_tax' && cardKey !== 'tax') return false;
    }
    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (needle && !bilingualHaystack.includes(needle)) return false;
    }
    if (search.trim() && !bilingualHaystack.includes(search.toLowerCase())) return false;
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

  // REAL Double-entry Journal Items from PostgreSQL (strictly active company)
  const realJournalItemRows = useMemo(() => {
    return companyJournalItems
      .map((ji) => {
        const je = jeMap.get(ji.journalEntryId);
        const acc = accountMap.get(ji.accountId);
        const partnerName = ji.partnerId ? partnerMap.get(ji.partnerId)?.name || '-' : '-';
        return {
          id: ji.id,
          journalEntryId: ji.journalEntryId,
          date: ji.entryDate || je?.entryDate || '',
          move: je?.entryNumber || `JRN #${ji.journalEntryId}`,
          ref: je?.ref || '',
          state: je?.state || 'posted',
          accountId: ji.accountId,
          account: acc ? `${acc.code} ${acc.name}` : t('accounting.journals.accountFallback', { id: ji.accountId }),
          partner: partnerName,
          label: ji.label,
          debit: Number(ji.debit || 0),
          credit: Number(ji.credit || 0),
          reconciled: Boolean(ji.reconciled),
          reconcileRef: ji.reconcileRef || null,
        };
      })
      .filter((row) => {
        if (subMenu === 'general_ledger' && glAccountFilter > 0 && row.accountId !== glAccountFilter) {
          return false;
        }
        if (subMenu === 'general_ledger' || subMenu === 'partner_ledger') {
          if (row.state !== 'posted') return false;
          if (row.date && (row.date < reportDateFrom || row.date > reportDateTo)) return false;
        }
        for (const fk of activeFilters) {
          if (fk === 'draft' && row.state !== 'draft') return false;
          if (fk === 'posted' && row.state !== 'posted') return false;
          if (fk === 'paid' && !row.reconciled) return false;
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
          row.label.toLowerCase().includes(q) ||
          row.ref.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  }, [
    companyJournalItems,
    jeMap,
    accountMap,
    partnerMap,
    subMenu,
    glAccountFilter,
    reportDateFrom,
    reportDateTo,
    activeFilters,
    customFilters,
    search,
  ]);

  // Filtered Journal Entries list
  const filteredJournalEntries = useMemo(() => {
    return [...companyJournalEntries]
      .filter((je) => {
        for (const fk of activeFilters) {
          if (fk === 'draft' && je.state !== 'draft') return false;
          if (fk === 'posted' && je.state !== 'posted') return false;
        }
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        const jName = je.journalId ? journalMap.get(je.journalId)?.name || '' : '';
        return (
          je.entryNumber.toLowerCase().includes(q) ||
          (je.ref || '').toLowerCase().includes(q) ||
          (je.notes || '').toLowerCase().includes(q) ||
          jName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.id - a.id);
  }, [companyJournalEntries, journalMap, activeFilters, search]);

  // Filtered Payments list
  const filteredPayments = useMemo(() => {
    const targetType = subMenu === 'customer_payments' ? 'inbound' : 'outbound';
    const invMap = new Map(data.invoices.map((i) => [i.id, i]));
    return [...companyPayments]
      .filter((p) => p.paymentType === targetType)
      .filter((p) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        const partnerName = p.partnerId ? partnerMap.get(p.partnerId)?.name || '' : '';
        const invNo = p.invoiceId ? invMap.get(p.invoiceId)?.invoiceNumber || '' : '';
        return (
          p.paymentNumber.toLowerCase().includes(q) ||
          partnerName.toLowerCase().includes(q) ||
          invNo.toLowerCase().includes(q) ||
          (p.reference || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate) || b.id - a.id);
  }, [companyPayments, subMenu, data.invoices, partnerMap, search]);

  // Selected Invoice's real journal items (plus payment journals)
  const selectedInvJournalData = useMemo(() => {
    if (!selectedInv) return { invoiceEntry: null, rows: [] as typeof realJournalItemRows, payments: [] as typeof companyPayments };
    const invoiceEntry =
      (selectedInv.journalEntryId ? jeMap.get(selectedInv.journalEntryId) : undefined) ||
      companyJournalEntries.find(
        (je) => je.sourceDocType === 'invoice' && je.sourceDocId === selectedInv.id && je.state !== 'reversed'
      ) ||
      null;
    const relPayments = companyPayments.filter((p) => p.invoiceId === selectedInv.id);
    const jeIds = new Set<number>(
      [
        invoiceEntry?.id,
        selectedInv.reversalEntryId,
        ...relPayments.map((p) => p.journalEntryId),
      ].filter((id): id is number => typeof id === 'number' && id > 0)
    );
    const rows = realJournalItemRows
      .filter((r) => jeIds.has(r.journalEntryId))
      .sort((a, b) => a.id - b.id);
    return { invoiceEntry, rows, payments: relPayments };
  }, [selectedInv, jeMap, companyJournalEntries, companyPayments, realJournalItemRows]);

  if (subMenu === 'chart_of_accounts') {
    return (
      <OdooChartOfAccountsView
        accounts={data.accounts}
        accentColor={accentColor}
        busyId={busyId}
        isLoading={isLoading}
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

  const isFinancialReportMenu = [
    'balance_sheet',
    'profit_loss',
    'cash_flow',
    'trial_balance',
    'aged_receivable',
    'aged_receivable_summary',
    'aged_payable',
    'invoice_analysis',
    'cash_flow_analysis',
    'analytic_report',
    'executive_summary',
  ].includes(subMenu);

  const serverReportKeyForSubMenu = (): string | null => {
    if (subMenu === 'trial_balance') return 'trial_balance';
    if (subMenu === 'profit_loss' || subMenu === 'analytic_report' || subMenu === 'executive_summary')
      return 'profit_loss';
    if (subMenu === 'balance_sheet') return 'balance_sheet';
    if (subMenu === 'aged_receivable' || subMenu === 'aged_receivable_summary') return 'ar_aging';
    if (subMenu === 'aged_payable') return 'ap_aging';
    if (subMenu === 'general_ledger') return 'general_ledger';
    if (subMenu === 'cash_flow' || subMenu === 'cash_flow_analysis') return 'cash_flow';
    return null;
  };

  const activeServerReportType = serverReportKeyForSubMenu();
  const activeServerRequestKey = activeServerReportType
    ? `${activeCompanyId ?? 0}:${activeServerReportType}:${reportDateFrom}:${reportDateTo}:${
        activeServerReportType === 'general_ledger' ? glAccountFilter : 0
      }`
    : null;

  useEffect(() => {
    if (!activeServerReportType || !activeServerRequestKey || !onFetchAccountingReport) return;
    let cancelled = false;
    setLoadingServerReport(true);
    onFetchAccountingReport(activeServerReportType, {
      dateFrom: reportDateFrom,
      dateTo: reportDateTo,
      accountId: activeServerReportType === 'general_ledger' ? glAccountFilter || null : null,
    })
      .then((res) => {
        if (cancelled || !res) return;
        setServerReportState({ key: activeServerRequestKey, payload: res });
        setServerReportNote(
          t('accounting.sync.syncedAt', { time: formatTime() })
        );
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setServerReportNote(
          e instanceof Error
            ? t('accounting.sync.failedWithMsg', { msg: translateApiError(e, t) })
            : t('accounting.sync.failed')
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingServerReport(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeServerReportType,
    activeServerRequestKey,
    onFetchAccountingReport,
    reportDateFrom,
    reportDateTo,
    glAccountFilter,
    companyJournalEntries.length,
    companyPayments.length,
    data.invoices.length,
  ]);

  const triggerServerReportRefresh = async () => {
    const rType = serverReportKeyForSubMenu();
    if (!rType || !activeServerRequestKey || !onFetchAccountingReport) return;
    setLoadingServerReport(true);
    try {
      const res = await onFetchAccountingReport(rType, {
        dateFrom: reportDateFrom,
        dateTo: reportDateTo,
        accountId: rType === 'general_ledger' ? glAccountFilter || null : null,
      });
      if (res) {
        setServerReportState({ key: activeServerRequestKey, payload: res });
      }
      setServerReportNote(
        t('accounting.sync.verifiedAt', { time: formatTime() })
      );
    } catch (e: unknown) {
      setServerReportNote(
        e instanceof Error
          ? t('accounting.sync.verifyFailedWithMsg', { msg: translateApiError(e, t) })
          : t('accounting.sync.verifyFailed')
      );
    } finally {
      setLoadingServerReport(false);
    }
  };

  const matchedServerPayload =
    serverReportState && activeServerRequestKey && serverReportState.key === activeServerRequestKey
      ? serverReportState.payload
      : null;

  const effectiveTrialBalance =
    subMenu === 'trial_balance' &&
    matchedServerPayload &&
    Array.isArray(matchedServerPayload.rows) &&
    matchedServerPayload.totals
      ? {
          postedEntryCount: Number(
            matchedServerPayload.postedEntryCount ?? trialBalance.postedEntryCount
          ),
          rows: matchedServerPayload.rows as typeof trialBalance.rows,
          totals: matchedServerPayload.totals as typeof trialBalance.totals,
          isBalanced: Boolean(matchedServerPayload.isBalanced),
        }
      : trialBalance;

  const effectiveProfitAndLoss =
    (subMenu === 'profit_loss' || subMenu === 'analytic_report' || subMenu === 'executive_summary') &&
    matchedServerPayload &&
    Array.isArray(matchedServerPayload.revenueRows)
      ? (matchedServerPayload as unknown as typeof profitAndLoss)
      : profitAndLoss;

  const effectiveBalanceSheet =
    subMenu === 'balance_sheet' &&
    matchedServerPayload &&
    Array.isArray(matchedServerPayload.assetRows)
      ? (matchedServerPayload as unknown as typeof balanceSheet)
      : balanceSheet;

  const normalizeAgingPayload = (
    raw: Record<string, unknown>,
    fallback: typeof arAging
  ): typeof arAging => {
    if (!Array.isArray(raw.rows) || !raw.totals) return fallback;
    const rows = (raw.rows as Array<Record<string, unknown>>).map((r) => {
      const docs = Array.isArray(r.documents)
        ? (r.documents as Array<Record<string, unknown>>)
        : [];
      return {
        ...(r as unknown as (typeof arAging.rows)[number]),
        hasIntercompany: Boolean(
          r.hasIntercompany || docs.some((d) => Boolean(d.isIntercompany))
        ),
      };
    });
    return {
      rows,
      totals: raw.totals as typeof arAging.totals,
    };
  };

  const effectiveArAging =
    (subMenu === 'aged_receivable' || subMenu === 'aged_receivable_summary') &&
    matchedServerPayload
      ? normalizeAgingPayload(matchedServerPayload, arAging)
      : arAging;

  const effectiveApAging =
    subMenu === 'aged_payable' && matchedServerPayload
      ? normalizeAgingPayload(matchedServerPayload, apAging)
      : apAging;

  const effectiveCashFlow =
    (subMenu === 'cash_flow' || subMenu === 'cash_flow_analysis') &&
    matchedServerPayload &&
    Array.isArray(matchedServerPayload.rows)
      ? (matchedServerPayload as unknown as typeof cashFlow)
      : cashFlow;

  const effectiveGlRows = useMemo(() => {
    if (
      subMenu === 'general_ledger' &&
      matchedServerPayload &&
      Array.isArray(matchedServerPayload.rows)
    ) {
      const rawRows = matchedServerPayload.rows as Array<{
        id: number;
        accountId: number;
        accountCode: string;
        accountName: string;
        entryId: number;
        entryNumber: string;
        entryDate: string;
        ref: string | null;
        partnerName: string | null;
        label: string;
        debit: number;
        credit: number;
        reconciled: boolean;
      }>;
      return rawRows
        .map((r) => ({
          id: r.id,
          journalEntryId: r.entryId,
          date: r.entryDate || '',
          move: r.entryNumber || `JRN #${r.entryId}`,
          ref: r.ref || '',
          state: 'posted',
          accountId: r.accountId,
          account: `${r.accountCode} ${r.accountName}`.trim(),
          partner: r.partnerName || '-',
          label: r.label,
          debit: Number(r.debit || 0),
          credit: Number(r.credit || 0),
          reconciled: Boolean(r.reconciled),
          reconcileRef: null as string | null,
        }))
        .filter((row) => {
          if (glAccountFilter > 0 && row.accountId !== glAccountFilter) return false;
          for (const fk of activeFilters) {
            if (fk === 'draft') return false;
            if (fk === 'paid' && !row.reconciled) return false;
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
            row.label.toLowerCase().includes(q) ||
            row.ref.toLowerCase().includes(q)
          );
        });
    }
    return realJournalItemRows;
  }, [
    subMenu,
    matchedServerPayload,
    realJournalItemRows,
    glAccountFilter,
    activeFilters,
    customFilters,
    search,
  ]);

  const downloadCsvFile = (
    filename: string,
    headers: string[],
    rows: Array<Array<string | number>>
  ) => {
    const esc = (v: string | number) => {
      const s = String(v ?? '');
      return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csvContent =
      '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportCurrentAccountingCsv = () => {
    const compCode = (data.activeCompany?.code || 'ERP').toLowerCase();
    const stamp = `${reportDateFrom}_${reportDateTo}`;
    if (subMenu === 'general_ledger' || subMenu === 'journal_items' || subMenu === 'partner_ledger') {
      downloadCsvFile(
        `${compCode}_${t('accounting.export.fileGl')}_${stamp}.csv`,
        [
          t('common.date'),
          t('accounting.export.csvGl.journalNo'),
          t('accounting.export.csvGl.account'),
          t('accounting.export.partner'),
          t('accounting.export.csvGl.label'),
          t('accounting.export.csvGl.debit'),
          t('accounting.export.csvGl.credit'),
          t('common.status'),
        ],
        effectiveGlRows.map((r) => [
          r.date,
          r.move,
          r.account,
          r.partner,
          r.label,
          r.debit,
          r.credit,
          r.reconciled ? t('accounting.export.csvGl.matched') : r.state,
        ])
      );
      return;
    }
    if (subMenu === 'trial_balance') {
      downloadCsvFile(
        `${compCode}_${t('accounting.export.fileTb')}_${stamp}.csv`,
        [
          t('accounting.coa.field.code'),
          t('accounting.coa.col.name'),
          t('accounting.export.csvTb.openDr'),
          t('accounting.export.csvTb.openCr'),
          t('accounting.export.csvTb.mutDr'),
          t('accounting.export.csvTb.mutCr'),
          t('accounting.export.csvTb.endDr'),
          t('accounting.export.csvTb.endCr'),
        ],
        effectiveTrialBalance.rows.map((r) => [
          r.code,
          r.name,
          r.openingDebit,
          r.openingCredit,
          r.periodDebit,
          r.periodCredit,
          r.endingDebit,
          r.endingCredit,
        ])
      );
      return;
    }
    if (subMenu === 'balance_sheet') {
      const bsRows: Array<Array<string | number>> = [
        ...effectiveBalanceSheet.assetRows.map((r) => [t('accounting.export.csvBs.assets'), r.code, r.name, r.balance]),
        ...effectiveBalanceSheet.liabilityRows.map((r) => [t('accounting.export.csvBs.liabilities'), r.code, r.name, r.balance]),
        ...effectiveBalanceSheet.equityRows.map((r) => [t('accounting.export.csvBs.equity'), r.code, r.name, r.balance]),
      ];
      downloadCsvFile(
        `${compCode}_${t('accounting.export.fileBs')}_${reportDateTo}.csv`,
        [
          t('accounting.export.csvBs.category'),
          t('accounting.coa.col.code'),
          t('accounting.export.csvGl.account'),
          t('accounting.export.csvBs.balance'),
        ],
        bsRows
      );
      return;
    }
    if (
      subMenu === 'aged_receivable' ||
      subMenu === 'aged_receivable_summary' ||
      subMenu === 'aged_payable'
    ) {
      const aging = subMenu === 'aged_payable' ? effectiveApAging : effectiveArAging;
      downloadCsvFile(
        `${compCode}_${subMenu === 'aged_payable' ? t('accounting.export.fileApAging') : t('accounting.export.fileArAging')}_${reportDateTo}.csv`,
        [
          t('accounting.export.partner'),
          t('accounting.export.csvAging.intercompany'),
          t('accounting.export.csvAging.current'),
          t('accounting.export.csvAging.d1_30'),
          t('accounting.export.csvAging.d31_60'),
          t('accounting.export.csvAging.d61_90'),
          t('accounting.export.csvAging.over90'),
          t('accounting.export.csvAging.totalResidual'),
        ],
        aging.rows.map((r) => [
          r.partnerName,
          r.hasIntercompany ? t('common.yes') : t('common.no'),
          r.current,
          r.days1_30,
          r.days31_60,
          r.days61_90,
          r.over90,
          r.total,
        ])
      );
      return;
    }
    if (subMenu === 'cash_flow' || subMenu === 'cash_flow_analysis') {
      downloadCsvFile(
        `${compCode}_${t('accounting.export.fileCf')}_${stamp}.csv`,
        [
          t('common.date'),
          t('accounting.export.csvCf.journal'),
          t('accounting.export.csvCf.cashAccount'),
          t('accounting.export.partner'),
          t('accounting.export.description'),
          t('accounting.export.csvBs.category'),
          t('accounting.export.csvCf.inflow'),
          t('accounting.export.csvCf.outflow'),
          t('accounting.export.csvCf.netChange'),
        ],
        effectiveCashFlow.rows.map((r) => [
          r.entryDate,
          r.entryNumber,
          `${r.accountCode} ${r.accountName}`.trim(),
          r.partnerName || '-',
          r.label,
          r.category,
          r.inflow,
          r.outflow,
          r.netChange,
        ])
      );
      return;
    }
    const pnlRows: Array<Array<string | number>> = [
      ...effectiveProfitAndLoss.revenueRows.map((r) => [t('accounting.export.csvPnl.revenue'), r.code, r.name, r.amount]),
      ...effectiveProfitAndLoss.cogsRows.map((r) => [t('accounting.export.csvPnl.cogs'), r.code, r.name, -r.amount]),
      ...effectiveProfitAndLoss.expenseRows.map((r) => [t('accounting.export.csvPnl.opex'), r.code, r.name, -r.amount]),
      ...effectiveProfitAndLoss.otherIncomeRows.map((r) => [t('accounting.export.csvPnl.otherIncome'), r.code, r.name, r.amount]),
      ...effectiveProfitAndLoss.otherExpenseRows.map((r) => [t('accounting.export.csvPnl.otherExpense'), r.code, r.name, -r.amount]),
      [t('accounting.export.csvPnl.summary'), '', t('accounting.export.csvPnl.netProfit'), effectiveProfitAndLoss.netProfit],
    ];
    downloadCsvFile(
      `${compCode}_${t('accounting.export.filePnl')}_${stamp}.csv`,
      [
        t('accounting.export.csvPnl.group'),
        t('accounting.coa.col.code'),
        t('accounting.export.csvGl.account'),
        t('accounting.export.csvPnl.amount'),
      ],
      pnlRows
    );
  };

  const openPostableInvoicesForPayment = data.invoices.filter((inv) => {
    if (inv.state !== 'posted' || getInvoiceResidual(inv) <= 0) return false;
    if (subMenu === 'customer_payments') return inv.moveType === 'out_invoice' || inv.moveType === 'in_refund';
    if (subMenu === 'vendor_payments') return inv.moveType === 'in_bill' || inv.moveType === 'out_refund';
    return true;
  });

  const manualJeTotalDebit = manualJeLines.reduce((s, l) => s + Number(l.debit || 0), 0);
  const manualJeTotalCredit = manualJeLines.reduce((s, l) => s + Number(l.credit || 0), 0);
  const manualJeBalanced =
    manualJeTotalDebit > 0 && manualJeTotalDebit === manualJeTotalCredit && manualJeLines.length >= 2;

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      {/* Control Panel */}
      <div className="erp-sticky-controlbar border-b border-[#2E7D32]/15 dark:border-slate-700 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {isInvoiceListMenu && viewMode === 'list' && (
            <button
              onClick={() => openCreateForm(defaultMoveTypeForMenu())}
              className="px-3.5 py-1.5 text-xs font-semibold text-white rounded flex items-center gap-1.5 whitespace-nowrap shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              <Plus className="w-3.5 h-3.5" /> {t('accounting.toolbar.new')}
            </button>
          )}

          {isJournalEntriesMenu && (
            <button
              onClick={openManualJournalModal}
              className="px-3.5 py-1.5 text-xs font-semibold text-white rounded flex items-center gap-1.5 whitespace-nowrap shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              <Plus className="w-3.5 h-3.5" /> {t('accounting.toolbar.manualJournal')}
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
              <Plus className="w-3.5 h-3.5" /> {t('accounting.toolbar.new')}
            </button>
          )}

          {(subMenu === 'customers' || subMenu === 'vendors') && (
            <button
              onClick={onOpenNewPartner}
              className="px-3.5 py-1.5 text-xs font-semibold text-white rounded flex items-center gap-1.5 whitespace-nowrap shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              <Plus className="w-3.5 h-3.5" /> {t('accounting.toolbar.new')}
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
                {t(SUB_TITLE_KEYS[subMenu])}
              </button>
              <div className="text-xs font-semibold text-slate-900 font-mono">
                {creatingMoveType ? t('accounting.toolbar.new') : selectedInv?.invoiceNumber}
              </div>
            </div>
          ) : (
            <div>
              <div className="text-sm font-semibold text-slate-900">{t(SUB_TITLE_KEYS[subMenu])}</div>
              {data.activeCompany && (
                <div className="text-[10px] text-slate-500">
                  {t('accounting.toolbar.isolatedLedger')} <span className="font-semibold">{data.activeCompany.shortName}</span> ({data.activeCompany.code})
                </div>
              )}
            </div>
          )}
          {viewMode === 'list' && isInvoiceListMenu && accSelection.count > 0 && (
            <OdooSelectionBar
              count={accSelection.count}
              onClear={accSelection.clear}
              menuActions={[
                {
                  id: 'export',
                  label: t('accounting.coa.exportXlsx'),
                  icon: <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />,
                  onClick: () => setShowMoveExportModal(true),
                },
              ]}
            />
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
                    [{ key: 'favorite', label: t('accounting.filter.favorite') }],
                    [
                      { key: 'type_sale', label: t('accounting.filter.typeSale') },
                      { key: 'type_purchase', label: t('accounting.filter.typePurchase') },
                      { key: 'type_bank', label: t('accounting.filter.typeBank') },
                      { key: 'type_tax', label: t('accounting.filter.typeTax') },
                    ],
                  ]
                : subMenu === 'customer_products' || subMenu === 'vendor_products'
                  ? [
                      [
                        { key: 'factory', label: t('accounting.filter.factory') },
                        { key: 'client_consigned', label: t('accounting.filter.clientConsigned') },
                      ],
                    ]
                  : subMenu === 'customers' || subMenu === 'vendors'
                    ? [
                        [
                          { key: 'has_bpom', label: t('contacts.filter.hasBpom') },
                          { key: 'has_email', label: t('contacts.filter.hasEmail') },
                        ],
                      ]
                    : [
                        [{ key: 'my_invoices', label: t('accounting.filter.myInvoices') }],
                        [
                          { key: 'draft', label: t('accounting.filter.draft') },
                          { key: 'posted', label: t('accounting.filter.posted') },
                          { key: 'paid', label: t('accounting.filter.paid') },
                        ],
                        [
                          { key: 'to_pay', label: t('accounting.filter.toPay') },
                          { key: 'overdue', label: t('accounting.filter.overdue') },
                        ],
                        [
                          {
                            key: 'due_date',
                            label: t('accounting.filter.dueDate'),
                            children: [
                              { key: 'due_today', label: t('accounting.filter.dueToday') },
                              { key: 'due_month', label: t('accounting.filter.dueMonth') },
                              { key: 'due_year', label: t('accounting.filter.dueYear') },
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
                ? [{ key: 'title', label: t('accounting.field.journalName') }]
                : subMenu === 'customer_products' || subMenu === 'vendor_products'
                  ? [
                      { key: 'name', label: t('accounting.field.productName') },
                      { key: 'sku', label: 'SKU' },
                    ]
                  : subMenu === 'customers' || subMenu === 'vendors'
                    ? [
                        { key: 'name', label: t('accounting.field.partnerName') },
                        { key: 'city', label: t('contacts.export.city') },
                      ]
                    : [
                        { key: 'invoiceNumber', label: t('accounting.export.number') },
                        { key: 'partner', label: t('accounting.export.partner') },
                        { key: 'description', label: t('accounting.export.description') },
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
                ? [{ key: 'journalType', label: t('accounting.group.journalType') }]
                : subMenu === 'customer_products' || subMenu === 'vendor_products'
                  ? [
                      { key: 'ownership', label: t('accounting.group.ownership') },
                      { key: 'uom', label: t('accounting.group.uom') },
                    ]
                  : subMenu === 'customers' || subMenu === 'vendors'
                    ? [{ key: 'city', label: t('contacts.export.city') }]
                    : [
                        { key: 'partner', label: t('accounting.export.partner') },
                        { key: 'status', label: t('common.status') },
                        {
                          key: 'due_grp',
                          label: t('accounting.filter.dueDate'),
                          children: [
                            { key: 'due_year', label: t('accounting.group.year') },
                            { key: 'due_month', label: t('accounting.group.month') },
                            { key: 'due_day', label: t('accounting.group.day') },
                          ],
                        },
                        { key: 'moveType', label: t('accounting.group.moveType'), section: 'custom' },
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
            <span className="font-mono tabular-nums">
              {t('accounting.toolbar.activeJournals', { count: companyJournals.length || 5 })}
            </span>
            <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white">
              <button
                onClick={() => onChangeSubMenu('customer_invoices')}
                className="p-1.5 hover:bg-slate-100"
                title={t('accounting.subtitle.customer_invoices')}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onChangeSubMenu('vendor_bills')}
                className="p-1.5 border-l border-slate-300 hover:bg-slate-100"
                title={t('accounting.subtitle.vendor_bills')}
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
              title={t('accounting.toolbar.listView')}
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
              title={t('accounting.toolbar.formView')}
            >
              <Columns3 className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}
      </div>

      {/* BODY */}
      <div className="p-4 sm:p-5 flex-1">
        {/* 1. ODOO ACCOUNTING DASHBOARD */}
        {subMenu === 'dashboard' && (
          <div className="space-y-4">
            {unjournaledPostedCount > 0 && onBackfillJournals && (
              <div className="bg-amber-50 border border-amber-200 rounded px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-amber-900">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    {t('accounting.dashboard.backfillNoticePre')}{' '}
                    <span className="font-bold">{unjournaledPostedCount}</span>{' '}
                    {t('accounting.dashboard.backfillNoticePost', {
                      company: data.activeCompany?.shortName || '',
                    })}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busyId === 'backfill-journals'}
                  onClick={() => onBackfillJournals()}
                  className="px-3 py-1 bg-amber-700 hover:bg-amber-800 text-white font-semibold rounded inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {busyId === 'backfill-journals' && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>{t('accounting.dashboard.backfillBtn')}</span>
                </button>
              </div>
            )}

            {/* Top KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <button
                onClick={() => onChangeSubMenu('customer_invoices')}
                className="bg-white border border-slate-200 hover:border-[#714B67] rounded px-4 py-3 text-left transition-colors"
              >
                <div className="text-xs text-slate-600 font-medium">{t('accounting.dashboard.kpiInvoiced')}</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatIDR(totalCustomerInvoiced)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {t('accounting.dashboard.docCount', { count: customerInvoices.length })}
                </div>
              </button>

              <button
                onClick={() => onChangeSubMenu('vendor_bills')}
                className="bg-white border border-slate-200 hover:border-[#714B67] rounded px-4 py-3 text-left transition-colors"
              >
                <div className="text-xs text-slate-600 font-medium">{t('accounting.subtitle.vendor_bills')}</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatIDR(totalVendorBilled)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {t('accounting.dashboard.billCount', { count: vendorBills.length })}
                </div>
              </button>

              <button
                onClick={() => onChangeSubMenu('trial_balance')}
                className="bg-white border border-slate-200 hover:border-[#714B67] rounded px-4 py-3 text-left transition-colors"
              >
                <div className="text-xs text-slate-600 font-medium">{t('accounting.dashboard.kpiCashBank')}</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatIDR(netCash)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {liquidityInfo.fromLedger
                    ? t('accounting.dashboard.fromLedger')
                    : t('accounting.dashboard.fromPayments')}
                </div>
              </button>

              <button
                onClick={() => onChangeSubMenu('aged_receivable')}
                className="bg-white border border-slate-200 hover:border-[#714B67] rounded px-4 py-3 text-left transition-colors"
              >
                <div className="text-xs text-slate-600 font-medium">{t('accounting.dashboard.kpiAr')}</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatIDR(receivableTotal)}
                </div>
                {intercompanyReceivableTotal > 0 ? (
                  <div className="text-[10px] text-emerald-700 mt-0.5">
                    {t('accounting.dashboard.intercompanyAmt', { amt: formatIDR(intercompanyReceivableTotal) })}
                  </div>
                ) : (
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {t('accounting.dashboard.tradeAmt', { amt: formatIDR(tradeReceivableTotal) })}
                  </div>
                )}
              </button>

              <button
                onClick={() => onChangeSubMenu('aged_payable')}
                className="bg-white border border-slate-200 hover:border-[#714B67] rounded px-4 py-3 text-left transition-colors"
              >
                <div className="text-xs text-slate-600 font-medium">{t('accounting.dashboard.kpiAp')}</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatIDR(payableTotal)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {t('accounting.dashboard.postedJournalCount', {
                    count: companyJournalEntries.filter((e) => e.state === 'posted').length,
                  })}
                </div>
              </button>

              <button
                onClick={() => onChangeSubMenu('journal_entries')}
                className="bg-slate-100/70 hover:bg-slate-100 border border-dashed border-slate-300 rounded px-4 py-3 flex items-center justify-between text-left transition-colors"
              >
                <div>
                  <span className="text-xs font-semibold text-slate-700 block">
                    {t('accounting.dashboard.glTitle')}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {t('accounting.dashboard.glStats', {
                      je: companyJournalEntries.length,
                      pay: companyPayments.length,
                    })}
                  </span>
                </div>
                <BookOpen className="w-5 h-5 text-[#714B67] shrink-0" />
              </button>
            </div>

            {/* 2-Column Journal Kanban Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Penjualan Card */}
              {dashboardCardVisible('sale', t('accounting.dashboard.searchSale')) && (
                <div className="bg-white border border-slate-200 rounded p-5 flex flex-col justify-between min-h-[210px]">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <button
                        onClick={() => onChangeSubMenu('customer_invoices')}
                        className="text-sm font-bold text-[#017E84] hover:underline"
                      >
                        {isTradingRole
                          ? t('accounting.dashboard.saleTradingTitle')
                          : t('accounting.dashboard.saleMaklonTitle')}
                      </button>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {isTradingRole
                          ? t('accounting.dashboard.saleTradingDesc')
                          : t('accounting.dashboard.saleMaklonDesc')}
                      </p>
                    </div>
                    <div className="text-right text-xs">
                      <div className="font-mono tabular-nums font-semibold text-slate-800">
                        {t('accounting.dashboard.openInvoicesCount', { count: openCustomerReceivables.length })}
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
                      {t('accounting.toolbar.new')}
                    </button>

                    <div className="flex-1 flex items-center justify-center gap-6 text-xs">
                      <button
                        onClick={() => onChangeSubMenu('config_settings')}
                        className="flex flex-col items-center gap-1.5 text-[#017E84] hover:underline"
                      >
                        <Building2 className="w-7 h-7 text-slate-400" />
                        <span>{t('accounting.dashboard.coaMapping')}</span>
                      </button>
                      <span className="text-slate-400">{t('accounting.dashboard.and')}</span>
                      <button
                        onClick={() => onChangeSubMenu('trial_balance')}
                        className="flex flex-col items-center gap-1.5 text-[#017E84] hover:underline"
                      >
                        <FileSpreadsheet className="w-7 h-7 text-slate-400" />
                        <span>{t('accounting.subtitle.trial_balance')}</span>
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{t('accounting.dashboard.totalIssuedInvoices', { count: customerInvoices.length })}</span>
                    <button
                      onClick={() => onChangeSubMenu('customer_invoices')}
                      className="text-[#017E84] font-medium hover:underline"
                    >
                      {t('accounting.dashboard.viewAllInvoices')}
                    </button>
                  </div>
                </div>
              )}

              {/* Pembelian Card */}
              {dashboardCardVisible('purchase', t('accounting.dashboard.searchPurchase')) && (
                <div className="bg-white border border-slate-200 rounded p-5 flex flex-col justify-between min-h-[210px]">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <button
                        onClick={() => onChangeSubMenu('vendor_bills')}
                        className="text-sm font-bold text-[#017E84] hover:underline"
                      >
                        {t('accounting.dashboard.purchaseTitle')}
                      </button>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {t('accounting.dashboard.purchaseDesc')}
                      </p>
                    </div>
                    <div className="text-right text-xs">
                      <div className="font-mono tabular-nums font-semibold text-slate-800">
                        {t('accounting.dashboard.openBillsCount', {
                          count: vendorBills.filter((i) => i.state === 'posted').length,
                        })}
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
                      {t('accounting.dashboard.createBill')}
                    </button>

                    <div className="flex-1 flex items-center justify-center gap-6 text-xs">
                      <button
                        onClick={() => onChangeSubMenu('bills_to_receive')}
                        className="flex flex-col items-center gap-1.5 text-[#017E84] hover:underline"
                      >
                        <FileText className="w-7 h-7 text-slate-400" />
                        <span>{t('accounting.dashboard.poToBill')}</span>
                      </button>
                      <span className="text-slate-400">{t('accounting.dashboard.or')}</span>
                      <button
                        onClick={() => onChangeSubMenu('vendor_payments')}
                        className="flex flex-col items-center gap-1.5 text-[#017E84] hover:underline"
                      >
                        <CreditCard className="w-7 h-7 text-slate-400" />
                        <span>{t('accounting.subtitle.vendor_payments')}</span>
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{t('accounting.dashboard.totalSupplierBills', { count: vendorBills.length })}</span>
                    <button
                      onClick={() => onChangeSubMenu('vendor_bills')}
                      className="text-[#017E84] font-medium hover:underline"
                    >
                      {t('accounting.dashboard.viewAllBills')}
                    </button>
                  </div>
                </div>
              )}

              {/* Bank Card */}
              {dashboardCardVisible('bank', t('accounting.dashboard.searchBank')) && (
                <div className="bg-white border border-slate-200 rounded p-5 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <button
                        onClick={() => onChangeSubMenu('reconciliation')}
                        className="text-sm font-bold text-[#017E84] hover:underline"
                      >
                        {t('accounting.dashboard.bankTitle')}
                      </button>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {companyBankAccounts[0]
                          ? `${companyBankAccounts[0].bankName} (${companyBankAccounts[0].accountNumber})`
                          : t('accounting.dashboard.bankActiveFallback')}
                      </p>
                    </div>
                    <button
                      onClick={() => onChangeSubMenu('journals')}
                      className="text-[11px] text-[#017E84] hover:underline font-medium"
                    >
                      {t('accounting.dashboard.journalCount', { count: companyJournals.length })}
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-4 sm:grid-cols-8 gap-2">
                    <button
                      onClick={() => onChangeSubMenu('reconciliation')}
                      className="aspect-square rounded p-2 text-white text-[11px] font-semibold flex items-center justify-center text-center leading-tight"
                      style={{ backgroundColor: accentColor }}
                    >
                      {t('accounting.dashboard.reconcileBtn')}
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
              {dashboardCardVisible('cash', t('accounting.dashboard.searchCash')) && (
                <div className="bg-white border border-slate-200 rounded p-5 flex flex-col justify-between relative overflow-hidden">
                  <div className="flex items-start justify-between">
                    <div>
                      <button
                        onClick={() => onChangeSubMenu('customer_payments')}
                        className="text-sm font-bold text-[#017E84] hover:underline"
                      >
                        {t('accounting.dashboard.cashTitle')}
                      </button>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {t('accounting.dashboard.cashDesc', { count: companyPayments.length })}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-500">{t('accounting.dashboard.cashBalanceLabel')}</div>
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                        {formatIDR(netCash)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 z-10 flex items-center gap-2">
                    <button
                      onClick={() => onChangeSubMenu('customer_payments')}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white rounded"
                      style={{ backgroundColor: accentColor }}
                    >
                      {t('accounting.dashboard.receiptsBtn')}
                    </button>
                    <button
                      onClick={() => onChangeSubMenu('vendor_payments')}
                      className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
                    >
                      {t('accounting.dashboard.disbursementsBtn')}
                    </button>
                  </div>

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
              {dashboardCardVisible('tax', t('accounting.dashboard.searchTax')) && (
                <div className="bg-white border border-slate-200 rounded p-5 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <button
                        onClick={() => onChangeSubMenu('tax_return')}
                        className="text-sm font-bold text-[#017E84] hover:underline"
                      >
                        {t('accounting.dashboard.taxTitle')}
                      </button>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {t('accounting.dashboard.taxDesc')}
                      </p>
                    </div>
                    <div className="text-right text-xs">
                      <button
                        onClick={() => onChangeSubMenu('tax_report')}
                        className="text-[#017E84] font-medium hover:underline"
                      >
                        {t('accounting.dashboard.vatReport')}
                      </button>
                      <div className="text-[11px] font-mono text-amber-700 mt-0.5">
                        {t('accounting.dashboard.vatPayable', { amt: formatIDR(ppnKurangBayar) })}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    <button
                      onClick={() => onChangeSubMenu('tax_return')}
                      className="px-3.5 py-1.5 text-xs font-bold bg-[#E5A00D] hover:bg-[#cc8e0b] text-slate-900 rounded"
                    >
                      {t('accounting.subtitle.tax_return')}
                    </button>
                    <div className="pt-1 space-y-1 text-xs">
                      <button
                        onClick={() => onChangeSubMenu('lock_dates')}
                        className="flex items-center gap-2 text-[#017E84] hover:underline"
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-slate-200 inline-block" />
                        {t('accounting.dashboard.lockFiscalPeriod')}
                      </button>
                      <button
                        onClick={() => onChangeSubMenu('chart_of_accounts')}
                        className="flex items-center gap-2 text-[#017E84] hover:underline"
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-slate-200 inline-block" />
                        {t('accounting.dashboard.reviewCoa')}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2. INVOICE / BILL / CREDIT NOTE LIST */}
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
                        {t('accounting.invoices.readyTradingTitle')}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {t('accounting.invoices.readyTradingDesc')}
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-600">
                      {t('accounting.invoices.readyTradingCount', {
                        count: tradingReadyForCustomerInvoice.length,
                      })}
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
                          disabled={
                            busyId ===
                            `draft-trd-inv-${row.customerDoId || row.internalWarehouseDoId || row.salesOrderId}`
                          }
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
                          {busyId ===
                            `draft-trd-inv-${row.customerDoId || row.internalWarehouseDoId || row.salesOrderId}` && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          <span>{t('accounting.invoices.createDraftCustomerInv')}</span>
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
                        {t('accounting.invoices.readyShiTitle')}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {t('accounting.invoices.readyShiDesc')}
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-600">
                      {t('accounting.invoices.readyShiCount', {
                        count: shiReadyForServiceInvoice.length,
                      })}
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
                            {t('accounting.invoices.billedTo', {
                              partner: row.partnerName,
                              poRef: row.tradingPoRef,
                              date: row.dateText,
                            })}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={
                            busyId ===
                            `draft-shi-inv-${row.internalWarehouseDoId || row.salesOrderId}`
                          }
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
                          {busyId ===
                            `draft-shi-inv-${row.internalWarehouseDoId || row.salesOrderId}` && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          <span>{t('accounting.invoices.createDraftShiInv')}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            <div className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded overflow-hidden">
              <div className="erp-table-scroll max-h-[calc(100vh-205px)]">
                <table className="w-full text-left border-collapse">
                  <thead className="erp-sticky-thead">
                    <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      <th className="py-2.5 px-3 w-9">
                        <input
                          type="checkbox"
                          checked={accSelection.isAllOnPage}
                          onChange={accSelection.togglePage}
                          aria-label={t('accounting.invoices.selectAllAria')}
                          className="rounded border-slate-300 dark:border-slate-600 accent-[#017E84]"
                        />
                      </th>
                      <th className="py-2.5 px-4">{t('accounting.invoices.colNumJournal')}</th>
                      <th className="py-2.5 px-4">{t('accounting.export.partner')}</th>
                      <th className="py-2.5 px-4">{t('accounting.export.description')}</th>
                      <th className="py-2.5 px-4">{t('accounting.export.dueDate')}</th>
                      <th className="py-2.5 px-4 text-right">{t('common.total')}</th>
                      <th className="py-2.5 px-4 text-right">{t('accounting.export.residual')}</th>
                      <th className="py-2.5 px-4">{t('common.status')}</th>
                      <th className="py-2.5 px-4 text-right">{t('accounting.invoices.colAction')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={6} cols={9} />
                    ) : (
                      <>
                    {groupedMoves.map((grp) => {
                      const isCollapsed = Boolean(collapsedGroups[grp.label]);
                      const grpSum = grp.rows.reduce((s, x) => s + x.amount, 0);
                      return (
                        <Fragment key={grp.label || 'all'}>
                          {groupBy && (
                            <tr className="bg-slate-50/90 font-semibold text-slate-800">
                              <td colSpan={9} className="py-2 px-4">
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
                              const st = getStateLabel(INVOICE_STATE_LABEL, inv.state, language);
                              const residual = getInvoiceResidual(inv);
                              const linkedJe = inv.journalEntryId
                                ? jeMap.get(inv.journalEntryId)
                                : undefined;
                              const isSelected = accSelection.isSelected(inv.id);
                              return (
                                <tr
                                  key={inv.id}
                                  onClick={() => openExistingForm(inv)}
                                  className={`cursor-pointer transition-colors ${
                                    isSelected
                                      ? SELECTED_ROW_CLASS
                                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                                  }`}
                                >
                                  <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={() => accSelection.toggle(inv.id)}
                                      aria-label={t('accounting.invoices.selectRowAria', { num: inv.invoiceNumber })}
                                      className="rounded border-slate-300 dark:border-slate-600 accent-[#017E84]"
                                    />
                                  </td>
                                  <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84] dark:text-teal-300">
                                    <div>{inv.invoiceNumber}</div>
                                    {inv.invoiceScope === 'shi_maklon_service' && (
                                      <div className="text-[10px] font-sans font-normal text-emerald-700">
                                        {t('accounting.invoices.scopeShi')}
                                      </div>
                                    )}
                                    {inv.invoiceScope === 'trading_customer_sales' && (
                                      <div className="text-[10px] font-sans font-normal text-slate-500">
                                        {t('accounting.invoices.scopeTrading')}
                                      </div>
                                    )}
                                    {linkedJe && (
                                      <div className="text-[10px] font-mono font-normal text-slate-500">
                                        GL: {linkedJe.entryNumber}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-4 font-medium text-slate-900">
                                    {partner?.name}
                                  </td>
                                  <td className="py-2.5 px-4 text-slate-700">{inv.description}</td>
                                  <td className="py-2.5 px-4 font-mono text-slate-600">
                                    {formatDate(inv.dueDate)}
                                  </td>
                                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                                    {formatIDR(inv.amount)}
                                  </td>
                                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                                    {formatIDR(residual)}
                                  </td>
                                  <td className={`py-2.5 px-4 font-medium ${st.tone}`}>{st.label}</td>
                                  <td
                                    className="py-2.5 px-4 text-right"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {inv.state === 'draft' ? (
                                      <button
                                        disabled={
                                          busyId === `inv-${inv.id}` ||
                                          busyId === `post-inv-${inv.id}`
                                        }
                                        onClick={() => handleInvoicePost(inv)}
                                        className="px-3 py-1 text-xs font-semibold bg-[#017E84] text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                                      >
                                        {(busyId === `inv-${inv.id}` ||
                                          busyId === `post-inv-${inv.id}`) && (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        )}
                                        <span>
                                          {busyId === `inv-${inv.id}` ||
                                          busyId === `post-inv-${inv.id}`
                                            ? t('accounting.invoices.posting')
                                            : t('accounting.invoices.postBtn')}
                                        </span>
                                      </button>
                                    ) : inv.state === 'posted' && residual > 0 ? (
                                      <button
                                        disabled={
                                          busyId === `inv-${inv.id}` ||
                                          busyId === `pay-inv-${inv.id}`
                                        }
                                        onClick={() => openPaymentModal(inv)}
                                        className="px-3 py-1 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                                        style={{ backgroundColor: accentColor }}
                                      >
                                        {(busyId === `inv-${inv.id}` ||
                                          busyId === `pay-inv-${inv.id}`) && (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        )}
                                        <span>{t('accounting.invoices.registerPayment')}</span>
                                      </button>
                                    ) : inv.state === 'paid' ? (
                                      <span className="text-[11px] text-emerald-700 font-medium">
                                        {t('accounting.invoices.paidLabel')}
                                      </span>
                                    ) : (
                                      <span className="text-[11px] text-slate-400">
                                        {t('accounting.invoices.cancelledLabel')}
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
                        <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                          {t('accounting.invoices.empty')}
                        </td>
                      </tr>
                    )}
                      </>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 2B. CUSTOMER / VENDOR PAYMENTS REGISTER (REAL PAYMENTS TABLE) */}
        {isPaymentMenu && (
          <div className="space-y-4">
            {openPostableInvoicesForPayment.length > 0 && (
              <div className="bg-white border border-slate-200 rounded p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">
                    {t('accounting.payments.openTitle', { count: openPostableInvoicesForPayment.length })}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {t('accounting.payments.openDesc')}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {openPostableInvoicesForPayment.slice(0, 5).map((inv) => (
                    <button
                      key={inv.id}
                      type="button"
                      onClick={() => openPaymentModal(inv)}
                      className="px-3 py-1.5 rounded text-white font-semibold inline-flex items-center gap-1.5"
                      style={{ backgroundColor: accentColor }}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>
                        {t('accounting.payments.payBtn', {
                          num: inv.invoiceNumber,
                          amt: formatIDR(getInvoiceResidual(inv)),
                        })}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-4">{t('accounting.payments.colNumber')}</th>
                      <th className="py-2.5 px-4">{t('common.date')}</th>
                      <th className="py-2.5 px-4">{t('accounting.export.partner')}</th>
                      <th className="py-2.5 px-4">{t('accounting.payments.colDoc')}</th>
                      <th className="py-2.5 px-4">{t('accounting.payments.colJournalMethod')}</th>
                      <th className="py-2.5 px-4">{t('accounting.export.journalGl')}</th>
                      <th className="py-2.5 px-4 text-right">{t('accounting.export.csvPnl.amount')}</th>
                      <th className="py-2.5 px-4">{t('common.status')}</th>
                      <th className="py-2.5 px-4 text-right">{t('accounting.payments.colReceipt')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={6} cols={9} />
                    ) : (
                      <>
                    {filteredPayments.map((pay) => {
                      const partner = pay.partnerId ? partnerMap.get(pay.partnerId) : undefined;
                      const inv = pay.invoiceId
                        ? data.invoices.find((i) => i.id === pay.invoiceId)
                        : undefined;
                      const journal = pay.journalId ? journalMap.get(pay.journalId) : undefined;
                      const je = pay.journalEntryId ? jeMap.get(pay.journalEntryId) : undefined;
                      return (
                        <tr key={pay.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                            {pay.paymentNumber}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-600">
                            {formatDate(pay.paymentDate)}
                          </td>
                          <td className="py-2.5 px-4 font-medium text-slate-900">
                            {partner?.name || '-'}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-700">
                            {inv ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onChangeSubMenu(
                                    inv.moveType === 'in_bill' ? 'vendor_bills' : 'customer_invoices'
                                  );
                                  openExistingForm(inv);
                                }}
                                className="text-[#017E84] hover:underline"
                              >
                                {inv.invoiceNumber}
                              </button>
                            ) : (
                              pay.reference || '-'
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-slate-700">
                            {journal ? `${journal.code} · ${journal.name}` : pay.paymentMethod.toUpperCase()}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-600">
                            {je?.entryNumber || '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {formatIDR(pay.amount)}
                          </td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`font-medium ${
                                pay.state === 'posted' ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {pay.state === 'posted'
                                ? t('accounting.payments.statePosted')
                                : t('accounting.payments.stateReversed')}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <DocumentPdfActionGroup
                              docType="payment_receipt"
                              docId={pay.id}
                              docNumber={pay.paymentNumber}
                              partnerId={pay.partnerId}
                              variant="compact"
                              accentColor={accentColor}
                              hideDownloadButton
                            />
                          </td>
                        </tr>
                      );
                    })}
                    {filteredPayments.length === 0 && (
                      <tr>
                        <td colSpan={9} className="py-10 text-center text-slate-500">
                          {t('accounting.payments.empty')}
                        </td>
                      </tr>
                    )}
                      </>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 2C. REAL JOURNAL ENTRIES LIST & EXPANDABLE GL LINES */}
        {isJournalEntriesMenu && (
          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">{t('accounting.journals.colNumber')}</th>
                    <th className="py-2.5 px-4">{t('common.date')}</th>
                    <th className="py-2.5 px-4">{t('accounting.journals.colJournal')}</th>
                    <th className="py-2.5 px-4">{t('accounting.journals.colRefSource')}</th>
                    <th className="py-2.5 px-4 text-right">{t('accounting.journals.colTotalDebit')}</th>
                    <th className="py-2.5 px-4 text-right">{t('accounting.journals.colTotalCredit')}</th>
                    <th className="py-2.5 px-4">{t('common.status')}</th>
                    <th className="py-2.5 px-4 text-right">{t('accounting.invoices.colAction')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <SkeletonTable bodyOnly rows={6} cols={8} />
                  ) : (
                    <>
                  {filteredJournalEntries.map((je) => {
                    const j = je.journalId ? journalMap.get(je.journalId) : undefined;
                    const isExpanded = expandedJeId === je.id;
                    const jeItems = companyJournalItems.filter((ji) => ji.journalEntryId === je.id);
                    return (
                      <Fragment key={je.id}>
                        <tr
                          onClick={() => setExpandedJeId(isExpanded ? null : je.id)}
                          className="hover:bg-slate-50 cursor-pointer"
                        >
                          <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                            <div className="flex items-center gap-1.5">
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform ${
                                  isExpanded ? '' : '-rotate-90'
                                }`}
                              />
                              <span>{je.entryNumber}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-600">{formatDate(je.entryDate)}</td>
                          <td className="py-2.5 px-4 text-slate-700">
                            {j ? `${j.code} · ${j.name}` : t('accounting.journals.generalFallback')}
                          </td>
                          <td className="py-2.5 px-4 text-slate-700">
                            <div>{je.ref || je.notes || '-'}</div>
                            {je.sourceDocType && (
                              <div className="text-[10px] text-slate-400 font-mono">
                                {je.sourceDocType}
                                {je.sourceDocId ? ` #${je.sourceDocId}` : ''}
                                {je.intercompanyTxId ? ` · IC#${je.intercompanyTxId}` : ''}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                            {formatIDR(je.totalDebit)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                            {formatIDR(je.totalCredit)}
                          </td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`font-semibold ${
                                je.state === 'posted'
                                  ? 'text-emerald-700'
                                  : je.state === 'reversed'
                                    ? 'text-amber-700'
                                    : 'text-slate-600'
                              }`}
                            >
                              {je.state === 'posted'
                                ? 'Posted'
                                : je.state === 'reversed'
                                  ? 'Reversed'
                                  : 'Draft'}
                            </span>
                          </td>
                          <td
                            className="py-2.5 px-4 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {je.state === 'draft' && onPostJournalEntry && (
                              <button
                                type="button"
                                disabled={busyId === `post-je-${je.id}`}
                                onClick={() => onPostJournalEntry(je.id)}
                                className="px-2.5 py-1 bg-[#017E84] text-white rounded text-[11px] font-semibold"
                              >
                                {t('accounting.invoices.postBtn')}
                              </button>
                            )}
                            {je.state === 'posted' &&
                              !je.reversalOfId &&
                              onReverseJournalEntry && (
                                <button
                                  type="button"
                                  disabled={busyId === `rev-je-${je.id}`}
                                  onClick={() =>
                                    onReverseJournalEntry(je.id, {
                                      reason: `Pembalikan manual ${je.entryNumber}`,
                                    })
                                  }
                                  className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded text-[11px] font-medium inline-flex items-center gap-1"
                                >
                                  <RotateCcw className="w-3 h-3" /> {t('accounting.journals.reverseBtn')}
                                </button>
                              )}
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-slate-50/70">
                            <td colSpan={8} className="px-8 py-3">
                              <table className="w-full text-left border-collapse text-[11px] bg-white border border-slate-200 rounded">
                                <thead>
                                  <tr className="border-b border-slate-200 bg-slate-100/70 text-slate-600">
                                    <th className="py-1.5 px-3">{t('accounting.journals.colCoa')}</th>
                                    <th className="py-1.5 px-3">{t('accounting.export.partner')}</th>
                                    <th className="py-1.5 px-3">{t('accounting.journals.colLineDesc')}</th>
                                    <th className="py-1.5 px-3 text-right">{t('accounting.export.csvGl.debit')}</th>
                                    <th className="py-1.5 px-3 text-right">{t('accounting.export.csvGl.credit')}</th>
                                    <th className="py-1.5 px-3">{t('accounting.journals.colReconcile')}</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {jeItems.map((it) => {
                                    const acc = accountMap.get(it.accountId);
                                    const p = it.partnerId ? partnerMap.get(it.partnerId) : undefined;
                                    return (
                                      <tr key={it.id}>
                                        <td className="py-1.5 px-3 font-mono text-slate-800">
                                          {acc ? `${acc.code} ${acc.name}` : t('accounting.journals.accountFallback', { id: it.accountId })}
                                        </td>
                                        <td className="py-1.5 px-3 text-slate-700">
                                          {p?.name || '-'}
                                        </td>
                                        <td className="py-1.5 px-3 text-slate-600">{it.label}</td>
                                        <td className="py-1.5 px-3 text-right font-mono tabular-nums">
                                          {formatIDR(it.debit)}
                                        </td>
                                        <td className="py-1.5 px-3 text-right font-mono tabular-nums">
                                          {formatIDR(it.credit)}
                                        </td>
                                        <td className="py-1.5 px-3 font-mono text-[10px] text-emerald-700">
                                          {it.reconciled
                                            ? t('accounting.journals.matchedPrefix', { ref: it.reconcileRef || '' })
                                            : '-'}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                  {filteredJournalEntries.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-500">
                        {t('accounting.journals.empty')}
                      </td>
                    </tr>
                  )}
                    </>
                  )}
                </tbody>
              </table>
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
                        {busyId === 'create-invoice'
                          ? t('accounting.form.processing')
                          : t('accounting.form.confirmPost')}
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
                      {busyId === 'create-invoice'
                        ? t('common.saving')
                        : t('accounting.form.saveDraft')}
                    </button>
                  </>
                ) : selectedInv ? (
                  <>
                    {selectedInv.state === 'draft' && (
                      <button
                        disabled={
                          busyId === `inv-${selectedInv.id}` ||
                          busyId === `post-inv-${selectedInv.id}`
                        }
                        onClick={() => handleInvoicePost(selectedInv)}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                        style={{ backgroundColor: accentColor }}
                      >
                        {(busyId === `inv-${selectedInv.id}` ||
                          busyId === `post-inv-${selectedInv.id}`) && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>
                          {busyId === `inv-${selectedInv.id}` ||
                          busyId === `post-inv-${selectedInv.id}`
                            ? t('accounting.invoices.posting')
                            : t('accounting.form.confirmOrPost')}
                        </span>
                      </button>
                    )}
                    {selectedInv.state === 'posted' && getInvoiceResidual(selectedInv) > 0 && (
                      <button
                        disabled={
                          busyId === `inv-${selectedInv.id}` ||
                          busyId === `pay-inv-${selectedInv.id}`
                        }
                        onClick={() => openPaymentModal(selectedInv)}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                        style={{ backgroundColor: accentColor }}
                      >
                        {(busyId === `inv-${selectedInv.id}` ||
                          busyId === `pay-inv-${selectedInv.id}`) && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>{t('accounting.invoices.registerPayment')}</span>
                      </button>
                    )}
                    {selectedInv.moveType === 'out_invoice' && (
                      <button
                        onClick={() => openCreateForm('out_refund')}
                        className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
                      >
                        {t('accounting.form.createCreditNote')}
                      </button>
                    )}
                    {selectedInv.moveType !== 'entry' && (
                      <DocumentPdfActionGroup
                        docType="invoice"
                        docId={selectedInv.id}
                        docNumber={selectedInv.invoiceNumber}
                        partnerId={selectedInv.partnerId}
                        isBill={
                          selectedInv.moveType === 'in_bill' ||
                          selectedInv.moveType === 'in_refund'
                        }
                        variant="toolbar"
                        accentColor={accentColor}
                      />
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
                      {st === 'draft'
                        ? t('accounting.filter.draft')
                        : st === 'posted'
                          ? t('accounting.payments.statePosted')
                          : t('accounting.invoices.paidLabel')}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-slate-300 rounded p-6 sm:p-8 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-500 font-medium">
                    {creatingMoveType === 'in_bill' || selectedInv?.moveType === 'in_bill'
                      ? t('accounting.subtitle.vendor_bills')
                      : creatingMoveType === 'out_refund' || selectedInv?.moveType === 'out_refund'
                        ? t('accounting.subtitle.credit_notes')
                        : creatingMoveType === 'entry' || selectedInv?.moveType === 'entry'
                          ? t('accounting.group.entry')
                          : selectedInv?.invoiceScope === 'shi_maklon_service'
                            ? t('accounting.form.docShiService')
                            : selectedInv?.invoiceScope === 'trading_customer_sales'
                              ? t('accounting.form.docTradingSales')
                              : t('accounting.subtitle.customer_invoices')}
                  </div>
                  <h2 className="text-2xl font-bold font-mono text-slate-900 mt-0.5">
                    {creatingMoveType ? t('accounting.form.newDraft') : selectedInv?.invoiceNumber}
                  </h2>
                </div>
                {!creatingMoveType && selectedInvJournalData.invoiceEntry && (
                  <div className="text-right text-xs">
                    <div className="text-slate-500">{t('accounting.form.glEntryNo')}</div>
                    <div className="font-mono font-bold text-[#017E84]">
                      {selectedInvJournalData.invoiceEntry.entryNumber}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-3 text-xs">
                <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                  <span className="font-semibold text-slate-700">{t('accounting.export.partner')}</span>
                  <div className="col-span-2">
                    {creatingMoveType ? (
                      <OdooMany2One<LookupPartnerItem>
                        entity="partners"
                        source="accounting"
                        value={formPartnerId || null}
                        selectedLabel={
                          formPartnerId ? partnerMap.get(formPartnerId)?.name || '' : ''
                        }
                        extraParams={
                          creatingMoveType === 'in_bill' || creatingMoveType === 'in_refund'
                            ? ACCT_SUPPLIER_PARAMS
                            : creatingMoveType === 'out_invoice' ||
                                creatingMoveType === 'out_refund'
                              ? ACCT_CUSTOMER_PARAMS
                              : ACCT_ALL_PARTNER_PARAMS
                        }
                        onChange={(id) => setFormPartnerId(id ?? 0)}
                        getLabel={(p) => p.name}
                        getSublabel={(p) => p.city || p.partnerType}
                        inputClassName="w-full py-1 bg-transparent border-b border-slate-300 focus:outline-none text-xs"
                      />
                    ) : (
                      <span className="font-medium text-[#017E84]">
                        {selectedInv ? partnerMap.get(selectedInv.partnerId)?.name : '-'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                  <span className="font-semibold text-slate-700">{t('accounting.export.dueDate')}</span>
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

                {!creatingMoveType && selectedInv && (
                  <>
                    <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                      <span className="font-semibold text-slate-700">{t('accounting.form.amountPaid')}</span>
                      <span className="col-span-2 font-mono text-emerald-700 font-semibold">
                        {formatIDR(Number(selectedInv.amountPaid || 0))}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                      <span className="font-semibold text-slate-700">{t('accounting.export.residual')}</span>
                      <span className="col-span-2 font-mono text-slate-900 font-semibold">
                        {formatIDR(getInvoiceResidual(selectedInv))}
                      </span>
                    </div>
                  </>
                )}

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
                          <span className="font-semibold text-slate-700">{t('accounting.form.customerDo')}</span>
                          <span className="col-span-2 font-mono text-slate-800">
                            {customerDoMap.get(selectedInv.customerDoId)?.suratJalanNumber ||
                              `DO #${selectedInv.customerDoId}`}
                          </span>
                        </div>
                      )}
                      {selectedInv.internalWarehouseDoId && (
                        <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                          <span className="font-semibold text-slate-700">{t('accounting.form.internalDo')}</span>
                          <span className="col-span-2 font-mono text-slate-800">
                            {internalDoMap.get(selectedInv.internalWarehouseDoId)?.doNumber ||
                              `DO-INT #${selectedInv.internalWarehouseDoId}`}
                          </span>
                        </div>
                      )}
                      {(selectedInv.purchaseOrderId || selectedInv.tradingPoRef) && (
                        <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                          <span className="font-semibold text-slate-700">{t('accounting.form.poMaklonRef')}</span>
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
                          <span className="font-semibold text-slate-700">{t('accounting.form.paymentTerm')}</span>
                          <span className="col-span-2 text-slate-800">{selectedInv.paymentTerm}</span>
                        </div>
                      )}
                      {selectedInv.postedAt && (
                        <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                          <span className="font-semibold text-slate-700">{t('accounting.form.postedAt')}</span>
                          <span className="col-span-2 font-mono text-slate-700">
                            {formatDateTime(selectedInv.postedAt)}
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
                        <span className="font-semibold text-slate-700">{t('accounting.form.officialBuyer')}</span>
                        <span className="col-span-2 font-medium text-teal-800">
                          {(() => {
                            const buyerCo = [
                              ...(data.allCompanies || []),
                              ...(data.companies || []),
                            ].find(
                              (c) => c.id === (selectedInv.buyerCompanyId ?? selectedInv.companyId)
                            );
                            return buyerCo?.legalName || buyerCo?.shortName || 'Trading Company';
                          })()}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2">
                        <span className="font-semibold text-slate-700">{t('accounting.form.shipTo')}</span>
                        <span className="col-span-2 text-slate-700">
                          {selectedInv.shippingAddress || 'Gudang PT SHI'}
                        </span>
                      </div>
                    </>
                  )}

                {creatingMoveType === 'in_bill' && (
                  <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-2 md:col-span-2">
                    <span className="font-semibold text-slate-700">
                      {t('accounting.form.expenseProduct')}
                    </span>
                    <div className="col-span-2 flex flex-wrap items-center gap-2">
                      <div className="w-full max-w-md">
                        <OdooMany2One<LookupProductItem>
                          entity="products"
                          source="accounting"
                          value={formExpenseProductId || null}
                          selectedLabel={(() => {
                            if (!formExpenseProductId) return '';
                            const p = productMap.get(formExpenseProductId);
                            return p
                              ? `[${p.sku}] ${p.name} (${formatIDR(p.unitCost)})`
                              : '';
                          })()}
                          allowClear
                          placeholder={t('accounting.form.expenseProductNone')}
                          onChange={(id, item) => {
                            const pid = id ?? 0;
                            setFormExpenseProductId(pid);
                            const chosen = pid ? productMap.get(pid) : undefined;
                            const sku = item?.sku ?? chosen?.sku;
                            const name = item?.name ?? chosen?.name;
                            const unitCost = item?.unitCost ?? chosen?.unitCost;
                            const expenseAccount = item?.expenseAccount ?? chosen?.expenseAccount;
                            if (pid && name) {
                              setFormDesc(sku ? `[${sku}] ${name}` : name);
                              setFormAmount(Number(unitCost || 0));
                              setFormExpenseAccount(
                                expenseAccount || '61600010 Beban Operasional & Bahan'
                              );
                            }
                          }}
                          getLabel={(p) => `[${p.sku}] ${p.name} (${formatIDR(p.unitCost || 0)})`}
                          getSublabel={(p) => p.expenseAccount || '61600010 Beban'}
                          inputClassName="w-full py-1 bg-transparent border-b border-slate-300 focus:outline-none text-xs text-slate-800"
                        />
                      </div>
                      {data.products.filter((p) => p.canExpense).length === 0 && (
                        <span className="text-[11px] text-amber-700">
                          {t('accounting.form.expenseProductHint')}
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
                  {t('accounting.form.tabLines')}
                </button>
                <button
                  onClick={() => setFormTab('journal')}
                  className={`px-4 py-2 rounded-t ${
                    formTab === 'journal'
                      ? 'bg-white border-t-2 border-t-[#714B67] border-x border-slate-200 -mb-px font-semibold text-slate-900'
                      : 'text-slate-600'
                  }`}
                >
                  {t('accounting.form.tabJournal', {
                    count: selectedInvJournalData.rows.length || t('accounting.form.preview'),
                  })}
                </button>
              </div>

              {formTab === 'lines' ? (
                <div className="pt-3">
                  {(() => {
                    const invLines =
                      !creatingMoveType && selectedInv
                        ? allInvoiceLines.filter((l) => l.invoiceId === selectedInv.id)
                        : [];
                    if (invLines.length > 0) {
                      return (
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                              <th className="py-2 pr-3">{t('accounting.form.colItemDesc')}</th>
                              <th className="py-2 px-3 text-right">{t('accounting.form.colQty')}</th>
                              <th className="py-2 px-3 text-right">{t('accounting.form.colUnitPrice')}</th>
                              <th className="py-2 px-3 text-right">{t('accounting.form.colTax')}</th>
                              <th className="py-2 pl-3 text-right">{t('accounting.form.colSubtotal')}</th>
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
                            <th className="py-2 pr-4">{t('accounting.form.colLabelDesc')}</th>
                            <th className="py-2 px-4">{t('accounting.export.csvGl.account')}</th>
                            <th className="py-2 pl-4 text-right">{t('accounting.form.colSubtotal')}</th>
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
                                  ? '11300210 Persediaan Bahan Clearing / Pembelian'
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
                        <span>{t('accounting.form.vatLabel')}</span>
                        <span className="font-mono tabular-nums">
                          {formatIDR(selectedInv?.taxAmount || 0)}
                        </span>
                      </div>
                    )}
                    <div className="w-64 flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                      <span>{t('common.total')}:</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(creatingMoveType ? formAmount : selectedInv?.amount || 0)}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="pt-3 space-y-4">
                  {!creatingMoveType && selectedInvJournalData.rows.length > 0 ? (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                          <th className="py-2 pr-3">{t('accounting.group.entry')}</th>
                          <th className="py-2 px-3">{t('accounting.journals.colCoa')}</th>
                          <th className="py-2 px-3">{t('accounting.export.csvGl.label')}</th>
                          <th className="py-2 px-3 text-right">{t('accounting.export.csvGl.debit')}</th>
                          <th className="py-2 pl-3 text-right">{t('accounting.export.csvGl.credit')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedInvJournalData.rows.map((jr) => (
                          <tr key={jr.id}>
                            <td className="py-2 pr-3 font-mono text-[#017E84]">{jr.move}</td>
                            <td className="py-2 px-3 font-mono text-slate-800">{jr.account}</td>
                            <td className="py-2 px-3 text-slate-600">{jr.label}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {formatIDR(jr.debit)}
                            </td>
                            <td className="py-2 pl-3 text-right font-mono tabular-nums">
                              {formatIDR(jr.credit)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-1.5">
                        {t('accounting.form.autoPreviewNote', { company: data.activeCompany?.shortName || '' })}
                      </div>
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-2 pr-4">{t('accounting.export.csvGl.account')}</th>
                            <th className="py-2 px-4 text-right">{t('accounting.export.csvGl.debit')}</th>
                            <th className="py-2 pl-4 text-right">{t('accounting.export.csvGl.credit')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          <tr>
                            <td className="py-2.5 pr-4 font-mono">
                              {creatingMoveType === 'in_bill'
                                ? formExpenseAccount
                                : selectedInv?.moveType === 'in_bill'
                                  ? '11300210 Persediaan Bahan Clearing / Pembelian'
                                  : selectedInv?.invoiceScope === 'shi_maklon_service'
                                    ? '11210015 Piutang Intercompany Jasa Maklon'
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
                                : selectedInv?.invoiceScope === 'shi_maklon_service'
                                  ? '41100010 Penjualan Jasa Maklon Herbal'
                                  : '41100020 Penjualan Produk Jadi Trading'}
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

                  {!creatingMoveType && selectedInvJournalData.payments.length > 0 && (
                    <div className="pt-3 border-t border-slate-200">
                      <div className="text-xs font-semibold text-slate-800 mb-2">
                        {t('accounting.form.linkedPayments', { count: selectedInvJournalData.payments.length })}
                      </div>
                      <div className="space-y-1.5">
                        {selectedInvJournalData.payments.map((p) => (
                          <div
                            key={p.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs bg-emerald-50/60 border border-emerald-200 rounded px-3 py-1.5"
                          >
                            <span className="font-mono font-semibold text-emerald-900">
                              {p.paymentNumber} · {p.paymentDate} ({p.paymentMethod.toUpperCase()})
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-emerald-800">
                                {formatIDR(p.amount)}
                              </span>
                              <DocumentPdfActionGroup
                                docType="payment_receipt"
                                docId={p.id}
                                docNumber={p.paymentNumber}
                                partnerId={p.partnerId}
                                variant="compact"
                                accentColor={accentColor}
                                hideDownloadButton
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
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
                        {t('accounting.products.expenseBadge')}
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
                      {subMenu === 'customer_products'
                        ? t('accounting.products.salePrice')
                        : t('accounting.products.buyCost')}
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatIDR(subMenu === 'customer_products' ? p.salePrice : p.unitCost)} /{' '}
                      {p.uom}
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
                {t('accounting.reconcile.title')}
              </div>
              <span className="text-xs text-slate-500">
                {t('accounting.reconcile.openCount', {
                  count: data.invoices.filter((i) => i.state === 'posted' && getInvoiceResidual(i) > 0).length,
                })}
              </span>
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">{t('accounting.reconcile.colDoc')}</th>
                  <th className="py-2.5 px-4">{t('accounting.export.partner')}</th>
                  <th className="py-2.5 px-4">{t('accounting.export.description')}</th>
                  <th className="py-2.5 px-4 text-right">{t('accounting.export.residual')}</th>
                  <th className="py-2.5 px-4 text-right">{t('accounting.reconcile.colMatch')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.invoices
                  .filter((i) => i.state === 'posted' && getInvoiceResidual(i) > 0)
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
                        {formatIDR(getInvoiceResidual(inv))}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          disabled={busyId === `inv-${inv.id}` || busyId === `pay-inv-${inv.id}`}
                          onClick={() => openPaymentModal(inv)}
                          className="px-3 py-1 bg-[#017E84] text-white text-xs font-semibold rounded"
                        >
                          {t('accounting.reconcile.btn')}
                        </button>
                      </td>
                    </tr>
                  ))}
                {data.invoices.filter((i) => i.state === 'posted' && getInvoiceResidual(i) > 0).length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      {t('accounting.reconcile.empty')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 5. SPT / TAX RETURN & TAX REPORT (FROM REAL LEDGER) */}
        {(subMenu === 'tax_return' || subMenu === 'tax_report' || subMenu === 'fiscal_report') && (
          <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded p-6 space-y-5 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {t('accounting.tax.header', {
                    title: t(SUB_TITLE_KEYS[subMenu]),
                    company: data.activeCompany?.shortName || '',
                  })}
                </h2>
                <p className="text-slate-500 mt-0.5">
                  {t('accounting.tax.descPrefix', {
                    source: taxSummary.fromLedger
                      ? t('accounting.tax.sourceLedger')
                      : t('accounting.tax.sourceDocs'),
                  })}
                </p>
              </div>
              <span className="font-mono font-semibold text-[#017E84]">
                {t('accounting.tax.fiscalYear', { year: yearPrefix })}
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              <div className="py-3 flex justify-between">
                <span>{t('accounting.tax.dppSales', { count: taxSummary.salesCount })}</span>
                <span className="font-mono tabular-nums font-semibold">
                  {formatIDR(taxSummary.dppSales)}
                </span>
              </div>
              <div className="py-3 flex justify-between text-slate-800">
                <span>{t('accounting.tax.ppnOut')}</span>
                <span className="font-mono tabular-nums font-semibold">
                  {formatIDR(ppnKeluaran)}
                </span>
              </div>
              <div className="py-3 flex justify-between">
                <span>{t('accounting.tax.dppBills', { count: taxSummary.billsCount })}</span>
                <span className="font-mono tabular-nums font-semibold">
                  {formatIDR(taxSummary.dppBills)}
                </span>
              </div>
              <div className="py-3 flex justify-between text-slate-800">
                <span>{t('accounting.tax.ppnIn')}</span>
                <span className="font-mono tabular-nums font-semibold">
                  {formatIDR(ppnMasukan)}
                </span>
              </div>
              <div className="py-3 flex justify-between text-sm font-bold text-slate-900">
                <span>{t('accounting.tax.ppnNet')}</span>
                <span className="font-mono tabular-nums text-[#714B67]">
                  {formatIDR(taxSummary.ppnNet)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* 6. REAL FISCAL PERIODS / LOCK DATES */}
        {(subMenu === 'lock_dates' || subMenu === 'lock_entries') && (
          <div className="max-w-4xl bg-white border border-slate-200 rounded p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                <Lock className="w-4 h-4 text-[#714B67]" />
                {t(SUB_TITLE_KEYS[subMenu])} — {data.activeCompany?.shortName}
              </div>
              <span className="text-[11px] text-slate-500">
                {t('accounting.lock.note')}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2 px-3">{t('accounting.lock.colPeriod')}</th>
                    <th className="py-2 px-3">{t('accounting.lock.colStart')}</th>
                    <th className="py-2 px-3">{t('accounting.lock.colEnd')}</th>
                    <th className="py-2 px-3">{t('common.status')}</th>
                    <th className="py-2 px-3 text-right">{t('accounting.invoices.colAction')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {companyFiscalPeriods.map((fp) => (
                    <tr key={fp.id}>
                      <td className="py-2 px-3 font-semibold text-slate-800">{fp.name}</td>
                      <td className="py-2 px-3 font-mono text-slate-600">{fp.startDate}</td>
                      <td className="py-2 px-3 font-mono text-slate-600">{fp.endDate}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`font-semibold uppercase text-[11px] ${
                            fp.status === 'open'
                              ? 'text-emerald-700'
                              : fp.status === 'locked'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {fp.status}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right">
                        {onUpdateFiscalPeriodStatus && (
                          <button
                            type="button"
                            disabled={busyId === `fp-${fp.id}`}
                            onClick={() =>
                              onUpdateFiscalPeriodStatus(
                                fp.id,
                                fp.status === 'open' ? 'locked' : 'open'
                              )
                            }
                            className={`px-2.5 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 ${
                              fp.status === 'open'
                                ? 'bg-amber-600 text-white hover:bg-amber-700'
                                : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                            }`}
                          >
                            {fp.status === 'open' ? (
                              <>
                                <Lock className="w-3 h-3" /> {t('accounting.lock.lockBtn')}
                              </>
                            ) : (
                              <>
                                <Unlock className="w-3 h-3" /> {t('accounting.lock.unlockBtn')}
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {companyFiscalPeriods.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        {t('accounting.lock.empty')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 7. REAL JOURNAL ITEMS / GENERAL LEDGER / AUDIT TRAIL */}
        {(subMenu === 'journal_items' ||
          subMenu === 'audit_trail' ||
          subMenu === 'audit_journals' ||
          subMenu === 'general_ledger' ||
          subMenu === 'partner_ledger') && (
          <div className="space-y-3">
            {(subMenu === 'general_ledger' || subMenu === 'partner_ledger') && (
              <div className="bg-white border border-slate-200 rounded px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs print:hidden">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-600 font-medium">{t('accounting.gl.from')}</span>
                    <input
                      type="date"
                      value={reportDateFrom}
                      onChange={(e) => setReportDateFrom(e.target.value)}
                      className="px-2 py-1 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-600 font-medium">{t('accounting.gl.to')}</span>
                    <input
                      type="date"
                      value={reportDateTo}
                      onChange={(e) => setReportDateTo(e.target.value)}
                      className="px-2 py-1 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  {subMenu === 'general_ledger' && (
                    <select
                      value={glAccountFilter}
                      onChange={(e) => setGlAccountFilter(Number(e.target.value))}
                      className="px-2 py-1 border border-slate-300 rounded max-w-xs"
                    >
                      <option value={0}>{t('accounting.gl.allCoa')}</option>
                      {data.accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} — {a.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportCurrentAccountingCsv}
                    className="px-2.5 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 rounded font-medium inline-flex items-center gap-1 text-slate-700"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t('common.exportCsv')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-2.5 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 rounded font-medium inline-flex items-center gap-1 text-slate-700"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t('accounting.toolbar.printPdf')}</span>
                  </button>
                  {onFetchAccountingReport && serverReportKeyForSubMenu() && (
                    <button
                      type="button"
                      disabled={loadingServerReport}
                      onClick={triggerServerReportRefresh}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded font-medium inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingServerReport ? 'animate-spin' : ''}`} />
                      <span>{t('accounting.toolbar.verifyServerGl')}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {subMenu === 'general_ledger' && serverReportNote && (
              <div className="text-[11px] text-emerald-700 font-medium px-1">
                {serverReportNote}
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-4">{t('common.date')}</th>
                      <th className="py-2.5 px-4">{t('accounting.group.entry')}</th>
                      <th className="py-2.5 px-4">{t('accounting.export.csvGl.account')}</th>
                      <th className="py-2.5 px-4">{t('accounting.export.partner')}</th>
                      <th className="py-2.5 px-4">{t('accounting.export.csvGl.label')}</th>
                      <th className="py-2.5 px-4 text-right">{t('accounting.export.csvGl.debit')}</th>
                      <th className="py-2.5 px-4 text-right">{t('accounting.export.csvGl.credit')}</th>
                      <th className="py-2.5 px-4">{t('common.status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {effectiveGlRows.map((row) => (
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
                        <td className="py-2 px-4 text-[11px]">
                          {row.reconciled ? (
                            <span className="text-emerald-700 font-semibold">
                              {t('accounting.journals.matchedPrefix', { ref: row.reconcileRef || '' })}
                            </span>
                          ) : (
                            <span className="text-slate-500 capitalize">{row.state}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {effectiveGlRows.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-500">
                          {t('accounting.gl.empty')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {effectiveGlRows.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                        <td colSpan={5} className="py-2.5 px-4 text-right">
                          {t('accounting.gl.totalRows', { count: effectiveGlRows.length })}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {formatIDR(effectiveGlRows.reduce((s, r) => s + r.debit, 0))}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {formatIDR(effectiveGlRows.reduce((s, r) => s + r.credit, 0))}
                        </td>
                        <td className="py-2.5 px-4" />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 8. INVENTORY VALUATION */}
        {subMenu === 'inventory_valuation' && (
          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex justify-between items-center text-xs">
              <span className="font-semibold text-slate-800">
                {t('accounting.invVal.title')}
              </span>
              <span className="font-mono font-bold text-slate-900">
                {t('accounting.invVal.totalFactory', { amt: formatIDR(inventoryValue) })}
              </span>
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">{t('accounting.invVal.colLot')}</th>
                  <th className="py-2.5 px-4">{t('accounting.invVal.colProduct')}</th>
                  <th className="py-2.5 px-4">{t('accounting.invVal.colOwnership')}</th>
                  <th className="py-2.5 px-4 text-right">{t('accounting.invVal.colQty')}</th>
                  <th className="py-2.5 px-4 text-right">{t('accounting.invVal.colValue')}</th>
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
                        {isClient
                          ? t('accounting.invVal.clientConsigned')
                          : t('accounting.invVal.companyOwned')}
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
                  <th className="py-2.5 px-4">{t('accounting.btr.colPo')}</th>
                  <th className="py-2.5 px-4">{t('accounting.btr.colSupplier')}</th>
                  <th className="py-2.5 px-4">{t('accounting.btr.colMaterial')}</th>
                  <th className="py-2.5 px-4">{t('accounting.btr.colShipTo')}</th>
                  <th className="py-2.5 px-4 text-right">{t('common.total')}</th>
                  <th className="py-2.5 px-4">{t('accounting.btr.colPoStatus')}</th>
                  <th className="py-2.5 px-4 text-right">{t('accounting.btr.colBill')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.purchaseOrders
                  .filter((po) => po.poScope !== 'intercompany_maklon')
                  .map((po) => {
                    const existingBill = data.invoices.find(
                      (i) =>
                        i.purchaseOrderId === po.id &&
                        i.moveType === 'in_bill' &&
                        i.state !== 'cancelled'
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
                              onClick={() => {
                                onChangeSubMenu('vendor_bills');
                                openExistingForm(existingBill);
                              }}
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
                                ? t('accounting.form.processing')
                                : t('accounting.btr.createBill')}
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
                  <th className="py-2.5 px-4">{t('accounting.iti.colSo')}</th>
                  <th className="py-2.5 px-4">{t('accounting.iti.colCustomer')}</th>
                  <th className="py-2.5 px-4 text-right">{t('accounting.iti.colOrderValue')}</th>
                  <th className="py-2.5 px-4 text-right">{t('accounting.iti.colBilled')}</th>
                  <th className="py-2.5 px-4 text-right">{t('accounting.iti.colUnbilled')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.salesOrders.map((so) => {
                  const billed = data.invoices
                    .filter((i) => i.salesOrderId === so.id && i.state !== 'cancelled')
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

        {/* 10. REAL LEDGER FINANCIAL STATEMENTS */}
        {isFinancialReportMenu && (
          <div className="max-w-5xl mx-auto bg-white border border-slate-200 rounded p-6 sm:p-8 space-y-5 text-xs print:border-0 print:p-0">
            <div className="border-b border-slate-200 pb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{t(SUB_TITLE_KEYS[subMenu])}</h2>
                <p className="text-slate-500">
                  {data.activeCompany?.legalName || data.user.companyName} ({data.activeCompany?.code || 'ERP'})
                  {data.activeCompany?.npwp ? ` · NPWP: ${data.activeCompany.npwp}` : ''}
                </p>
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                  {t('accounting.reports.period', { from: reportDateFrom, to: reportDateTo })}
                </p>
                {serverReportNote && (
                  <p className="text-[11px] text-emerald-700 font-medium mt-1 print:hidden">{serverReportNote}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <input
                  type="date"
                  value={reportDateFrom}
                  onChange={(e) => setReportDateFrom(e.target.value)}
                  className="px-2 py-1 border border-slate-300 rounded font-mono text-[11px]"
                />
                <span className="text-slate-400">{t('common.to')}</span>
                <input
                  type="date"
                  value={reportDateTo}
                  onChange={(e) => setReportDateTo(e.target.value)}
                  className="px-2 py-1 border border-slate-300 rounded font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={handleExportCurrentAccountingCsv}
                  className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-300 rounded font-medium inline-flex items-center gap-1 text-slate-700"
                >
                  <Download className="w-3 h-3" />
                  <span>{t('common.exportCsv')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-300 rounded font-medium inline-flex items-center gap-1 text-slate-700"
                >
                  <Printer className="w-3 h-3" />
                  <span>{t('accounting.toolbar.printPdf')}</span>
                </button>
                {onFetchAccountingReport && serverReportKeyForSubMenu() && (
                  <button
                    type="button"
                    disabled={loadingServerReport}
                    onClick={triggerServerReportRefresh}
                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded font-medium inline-flex items-center gap-1"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${loadingServerReport ? 'animate-spin' : ''}`}
                    />
                    <span>{t('accounting.toolbar.verifyGl')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* 10A. TRIAL BALANCE */}
            {subMenu === 'trial_balance' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">
                    {t('accounting.tb.subtitle', {
                      count: effectiveTrialBalance.postedEntryCount,
                      date: reportDateTo,
                    })}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded font-semibold ${
                      effectiveTrialBalance.isBalanced
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {effectiveTrialBalance.isBalanced
                      ? t('accounting.tb.balanced')
                      : t('accounting.tb.unbalanced')}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-3">{t('accounting.coa.col.code')}</th>
                        <th className="py-2 px-3">{t('accounting.coa.col.name')}</th>
                        <th className="py-2 px-3 text-right">{t('accounting.export.csvTb.openDr')}</th>
                        <th className="py-2 px-3 text-right">{t('accounting.export.csvTb.openCr')}</th>
                        <th className="py-2 px-3 text-right">{t('accounting.export.csvTb.mutDr')}</th>
                        <th className="py-2 px-3 text-right">{t('accounting.export.csvTb.mutCr')}</th>
                        <th className="py-2 px-3 text-right">{t('accounting.tb.colEndDr')}</th>
                        <th className="py-2 px-3 text-right">{t('accounting.tb.colEndCr')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {effectiveTrialBalance.rows.map((r) => (
                        <tr key={r.accountId}>
                          <td className="py-2 px-3 font-mono text-slate-700">{r.code}</td>
                          <td className="py-2 px-3 font-medium text-slate-900">{r.name}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {formatIDR(r.openingDebit)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {formatIDR(r.openingCredit)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {formatIDR(r.periodDebit)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {formatIDR(r.periodCredit)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                            {formatIDR(r.endingDebit)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                            {formatIDR(r.endingCredit)}
                          </td>
                        </tr>
                      ))}
                      {effectiveTrialBalance.rows.length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-500">
                            {t('accounting.tb.empty')}
                          </td>
                        </tr>
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                        <td colSpan={2} className="py-2.5 px-3">
                          {t('accounting.tb.totalLabel')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatIDR(effectiveTrialBalance.totals.openingDebit)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatIDR(effectiveTrialBalance.totals.openingCredit)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatIDR(effectiveTrialBalance.totals.periodDebit)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatIDR(effectiveTrialBalance.totals.periodCredit)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatIDR(effectiveTrialBalance.totals.endingDebit)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatIDR(effectiveTrialBalance.totals.endingCredit)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            {/* 10B. BALANCE SHEET */}
            {subMenu === 'balance_sheet' && (
              <div className="space-y-5">
                <div className="flex justify-end">
                  <span
                    className={`px-2.5 py-0.5 rounded font-semibold ${
                      effectiveBalanceSheet.isBalanced
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {effectiveBalanceSheet.isBalanced
                      ? t('accounting.bs.balanced')
                      : t('accounting.bs.unbalanced')}
                  </span>
                </div>

                <div>
                  <div className="font-bold text-slate-800 uppercase tracking-wider pb-1 border-b border-slate-200">
                    {t('accounting.export.csvBs.assets')}
                  </div>
                  <div className="pl-2 divide-y divide-slate-100">
                    {effectiveBalanceSheet.assetRows.map((r) => (
                      <div key={r.accountId} className="py-2 flex justify-between">
                        <span>
                          <span className="font-mono text-slate-500 mr-2">{r.code}</span>
                          {r.name}
                        </span>
                        <span className="font-mono tabular-nums">{formatIDR(r.balance)}</span>
                      </div>
                    ))}
                    {effectiveBalanceSheet.assetRows.length === 0 && (
                      <div className="py-3 text-slate-400">{t('accounting.bs.emptyAssets')}</div>
                    )}
                    <div className="flex justify-between font-bold py-2.5 border-t border-slate-300 text-slate-900">
                      <span>{t('accounting.bs.totalAssets')}</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(effectiveBalanceSheet.totalAssets)}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="font-bold text-slate-800 uppercase tracking-wider pb-1 border-b border-slate-200">
                    {t('accounting.export.csvBs.liabilities')}
                  </div>
                  <div className="pl-2 divide-y divide-slate-100">
                    {effectiveBalanceSheet.liabilityRows.map((r) => (
                      <div key={r.accountId} className="py-2 flex justify-between">
                        <span>
                          <span className="font-mono text-slate-500 mr-2">{r.code}</span>
                          {r.name}
                        </span>
                        <span className="font-mono tabular-nums">{formatIDR(r.balance)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between font-semibold py-2 border-t border-slate-200">
                      <span>{t('accounting.bs.totalLiabilities')}</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(effectiveBalanceSheet.totalLiabilities)}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="font-bold text-slate-800 uppercase tracking-wider pb-1 border-b border-slate-200">
                    {t('accounting.export.csvBs.equity')}
                  </div>
                  <div className="pl-2 divide-y divide-slate-100">
                    {effectiveBalanceSheet.equityRows.map((r) => (
                      <div key={r.accountId} className="py-2 flex justify-between">
                        <span>
                          <span className="font-mono text-slate-500 mr-2">{r.code}</span>
                          {r.name}
                        </span>
                        <span className="font-mono tabular-nums">{formatIDR(r.balance)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between font-bold py-2.5 border-t border-slate-300 text-slate-900">
                      <span>{t('accounting.bs.totalLiabEq')}</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(effectiveBalanceSheet.totalLiabilitiesAndEquity)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 10C. AR AGING & AP AGING */}
            {(subMenu === 'aged_receivable' ||
              subMenu === 'aged_receivable_summary' ||
              subMenu === 'aged_payable') && (
              <div className="space-y-3">
                {(() => {
                  const aging = subMenu === 'aged_payable' ? effectiveApAging : effectiveArAging;
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                            <th className="py-2 px-3">{t('accounting.export.partner')}</th>
                            <th className="py-2 px-3 text-right">{t('accounting.export.csvAging.current')}</th>
                            <th className="py-2 px-3 text-right">{t('accounting.export.csvAging.d1_30')}</th>
                            <th className="py-2 px-3 text-right">{t('accounting.export.csvAging.d31_60')}</th>
                            <th className="py-2 px-3 text-right">{t('accounting.export.csvAging.d61_90')}</th>
                            <th className="py-2 px-3 text-right">{t('accounting.export.csvAging.over90')}</th>
                            <th className="py-2 px-3 text-right">{t('accounting.export.csvAging.totalResidual')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {isLoading ? (
                            <SkeletonTable bodyOnly rows={5} cols={7} />
                          ) : (
                            <>
                          {aging.rows.map((r) => (
                            <Fragment key={r.partnerId}>
                              <tr className="font-medium bg-slate-50/40">
                                <td className="py-2 px-3 text-slate-900">
                                  <span>{r.partnerName}</span>
                                  {r.hasIntercompany && (
                                    <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      Intercompany
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatIDR(r.current)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatIDR(r.days1_30)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatIDR(r.days31_60)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatIDR(r.days61_90)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatIDR(r.over90)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">
                                  {formatIDR(r.total)}
                                </td>
                              </tr>
                              {r.documents.map((doc) => (
                                <tr key={doc.invoiceId} className="text-[11px] text-slate-600">
                                  <td className="py-1.5 pl-8 pr-3 font-mono">
                                    {t('accounting.aging.docMeta', {
                                      num: doc.invoiceNumber,
                                      due: doc.dueDate,
                                      overdue:
                                        doc.daysOverdue > 0
                                          ? t('accounting.aging.overdueDays', { days: doc.daysOverdue })
                                          : '',
                                    })}
                                  </td>
                                  <td colSpan={5} className="py-1.5 px-3 text-right">
                                    {t('accounting.aging.docSummary', {
                                      total: formatIDR(doc.totalAmount),
                                      paid: formatIDR(doc.amountPaid),
                                    })}
                                  </td>
                                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-slate-800">
                                    {formatIDR(doc.residualAmount)}
                                  </td>
                                </tr>
                              ))}
                            </Fragment>
                          ))}
                          {aging.rows.length === 0 && (
                            <tr>
                              <td colSpan={7} className="py-8 text-center text-slate-500">
                                {t('accounting.aging.empty', { date: reportDateTo })}
                              </td>
                            </tr>
                          )}
                            </>
                          )}
                        </tbody>
                        <tfoot>
                          <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                            <td className="py-2.5 px-3">{t('accounting.aging.totalUpper')}</td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {formatIDR(aging.totals.current)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {formatIDR(aging.totals.days1_30)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {formatIDR(aging.totals.days31_60)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {formatIDR(aging.totals.days61_90)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {formatIDR(aging.totals.over90)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {formatIDR(aging.totals.total)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* 10D. CASH FLOW STATEMENT */}
            {(subMenu === 'cash_flow' || subMenu === 'cash_flow_analysis') && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div className="border border-slate-200 rounded p-3 bg-slate-50">
                    <div className="text-[11px] text-slate-500">{t('accounting.cf.openingCash')}</div>
                    <div className="font-mono font-bold text-sm text-slate-900 mt-0.5 tabular-nums">
                      {formatIDR(effectiveCashFlow.openingCash)}
                    </div>
                  </div>
                  <div className="border border-emerald-200 rounded p-3 bg-emerald-50/50">
                    <div className="text-[11px] text-emerald-700">{t('accounting.cf.inflow')}</div>
                    <div className="font-mono font-bold text-sm text-emerald-700 mt-0.5 tabular-nums">
                      +{formatIDR(effectiveCashFlow.totalInflow)}
                    </div>
                  </div>
                  <div className="border border-rose-200 rounded p-3 bg-rose-50/50">
                    <div className="text-[11px] text-rose-700">{t('accounting.cf.outflow')}</div>
                    <div className="font-mono font-bold text-sm text-rose-700 mt-0.5 tabular-nums">
                      -{formatIDR(effectiveCashFlow.totalOutflow)}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded p-3 bg-white">
                    <div className="text-[11px] text-slate-500">{t('accounting.cf.netChange')}</div>
                    <div
                      className={`font-mono font-bold text-sm mt-0.5 tabular-nums ${
                        effectiveCashFlow.netCashChange >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatIDR(effectiveCashFlow.netCashChange)}
                    </div>
                  </div>
                  <div className="border border-slate-300 rounded p-3 bg-slate-900 text-white">
                    <div className="text-[11px] text-slate-300">{t('accounting.cf.endingCash')}</div>
                    <div className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                      {formatIDR(effectiveCashFlow.endingCash)}
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-3">{t('common.date')}</th>
                        <th className="py-2 px-3">{t('accounting.export.csvCf.journal')}</th>
                        <th className="py-2 px-3">{t('accounting.export.csvCf.cashAccount')}</th>
                        <th className="py-2 px-3">{t('accounting.cf.colPartnerDesc')}</th>
                        <th className="py-2 px-3">{t('accounting.export.csvBs.category')}</th>
                        <th className="py-2 px-3 text-right">{t('accounting.export.csvCf.inflow')}</th>
                        <th className="py-2 px-3 text-right">{t('accounting.export.csvCf.outflow')}</th>
                        <th className="py-2 px-3 text-right">{t('accounting.cf.colNet')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {effectiveCashFlow.rows.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2 px-3 font-mono text-slate-600">{r.entryDate}</td>
                          <td className="py-2 px-3 font-mono font-semibold text-[#017E84]">
                            {r.entryNumber}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-700">
                            {r.accountCode} {r.accountName}
                          </td>
                          <td className="py-2 px-3 text-slate-800">
                            <div className="font-medium">{r.partnerName || '-'}</div>
                            <div className="text-[11px] text-slate-500">{r.label}</div>
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                r.category === 'intercompany'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {r.category}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                            {r.inflow > 0 ? formatIDR(r.inflow) : '-'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-rose-700">
                            {r.outflow > 0 ? formatIDR(r.outflow) : '-'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                            {formatIDR(r.netChange)}
                          </td>
                        </tr>
                      ))}
                      {effectiveCashFlow.rows.length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-500">
                            {t('accounting.cf.empty')}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 10E. EXECUTIVE SUMMARY */}
            {subMenu === 'executive_summary' && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="border border-slate-200 rounded p-3.5 bg-slate-50">
                    <div className="text-[11px] text-slate-500">{t('accounting.dashboard.kpiCashBank')}</div>
                    <div className="font-mono font-bold text-base text-slate-900 mt-1 tabular-nums">
                      {formatIDR(netCash)}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded p-3.5 bg-slate-50">
                    <div className="text-[11px] text-slate-500">{t('accounting.exec.periodRevenue')}</div>
                    <div className="font-mono font-bold text-base text-emerald-700 mt-1 tabular-nums">
                      {formatIDR(effectiveProfitAndLoss.totalRevenue)}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded p-3.5 bg-slate-50">
                    <div className="text-[11px] text-slate-500">{t('accounting.export.csvPnl.netProfit')}</div>
                    <div
                      className={`font-mono font-bold text-base mt-1 tabular-nums ${
                        effectiveProfitAndLoss.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatIDR(effectiveProfitAndLoss.netProfit)}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded p-3.5 bg-slate-50">
                    <div className="text-[11px] text-slate-500">{t('accounting.exec.ownedInventory')}</div>
                    <div className="font-mono font-bold text-base text-slate-900 mt-1 tabular-nums">
                      {formatIDR(inventoryValue)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="border border-slate-200 rounded p-4 space-y-2">
                    <div className="font-bold text-slate-800 border-b border-slate-100 pb-1.5">
                      {t('accounting.exec.openArApTitle')}
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">{t('accounting.exec.extAr')}</span>
                      <span className="font-mono tabular-nums font-semibold">{formatIDR(tradeReceivableTotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">{t('accounting.exec.icAr')}</span>
                      <span className="font-mono tabular-nums font-semibold text-emerald-700">
                        {formatIDR(intercompanyReceivableTotal)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-slate-100 pt-1.5">
                      <span className="font-semibold text-slate-800">{t('accounting.exec.totalAr')}</span>
                      <span className="font-mono tabular-nums font-bold">{formatIDR(receivableTotal)}</span>
                    </div>
                    <div className="flex justify-between pt-1">
                      <span className="font-semibold text-slate-800">{t('accounting.exec.totalAp')}</span>
                      <span className="font-mono tabular-nums font-bold text-rose-700">{formatIDR(payableTotal)}</span>
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded p-4 space-y-2">
                    <div className="font-bold text-slate-800 border-b border-slate-100 pb-1.5">
                      {t('accounting.exec.bsVatTitle')}
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">{t('accounting.bs.totalAssets')}</span>
                      <span className="font-mono tabular-nums font-semibold">{formatIDR(balanceSheet.totalAssets)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">{t('accounting.bs.totalLiabilities')}</span>
                      <span className="font-mono tabular-nums font-semibold">{formatIDR(balanceSheet.totalLiabilities)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">{t('accounting.exec.totalEquity')}</span>
                      <span className="font-mono tabular-nums font-semibold">{formatIDR(balanceSheet.totalEquity)}</span>
                    </div>
                    <div className="flex justify-between border-t border-slate-100 pt-1.5">
                      <span className="text-slate-600">{t('accounting.exec.vatDiff')}</span>
                      <span className="font-mono tabular-nums font-bold">{formatIDR(ppnKurangBayar)}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 10F. INVOICE ANALYSIS */}
            {subMenu === 'invoice_analysis' && (
              <div className="space-y-4">
                {(() => {
                  const invActive = data.invoices.filter((i) => i.state !== 'cancelled');
                  const groups = new Map<
                    string,
                    { label: string; count: number; dpp: number; tax: number; total: number; paid: number; residual: number }
                  >();
                  for (const inv of invActive) {
                    const key = `${inv.moveType}:${inv.invoiceScope || 'standard'}`;
                    const label =
                      inv.invoiceScope === 'shi_maklon_service'
                        ? t('accounting.ia.shiService')
                        : inv.invoiceScope === 'trading_customer_sales'
                          ? t('accounting.ia.tradingSales')
                          : inv.moveType === 'in_bill'
                            ? t('accounting.ia.vendorBill')
                            : inv.moveType === 'out_invoice'
                              ? t('accounting.ia.standardInvoice')
                              : inv.moveType;
                    const row = groups.get(key) || {
                      label,
                      count: 0,
                      dpp: 0,
                      tax: 0,
                      total: 0,
                      paid: 0,
                      residual: 0,
                    };
                    const amt = Number(inv.amount || 0);
                    const tax = Number(inv.taxAmount || 0);
                    const paid = Number(inv.amountPaid || 0);
                    const res =
                      inv.residualAmount !== null && inv.residualAmount !== undefined
                        ? Number(inv.residualAmount)
                        : Math.max(0, amt - paid);
                    row.count += 1;
                    row.dpp += Math.max(0, amt - tax);
                    row.tax += tax;
                    row.total += amt;
                    row.paid += paid;
                    row.residual += inv.state === 'posted' ? res : 0;
                    groups.set(key, row);
                  }
                  const summaryRows = Array.from(groups.values());
                  return (
                    <div className="overflow-x-auto border border-slate-200 rounded">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                            <th className="py-2 px-3">{t('accounting.ia.colCategory')}</th>
                            <th className="py-2 px-3 text-right">{t('accounting.ia.colDocCount')}</th>
                            <th className="py-2 px-3 text-right">{t('accounting.ia.colDpp')}</th>
                            <th className="py-2 px-3 text-right">{t('accounting.ia.colVat')}</th>
                            <th className="py-2 px-3 text-right">{t('accounting.ia.colTotal')}</th>
                            <th className="py-2 px-3 text-right">{t('accounting.ia.colPaid')}</th>
                            <th className="py-2 px-3 text-right">{t('accounting.ia.colOpen')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {summaryRows.map((g) => (
                            <tr key={g.label}>
                              <td className="py-2 px-3 font-medium text-slate-900">{g.label}</td>
                              <td className="py-2 px-3 text-right font-mono">{g.count}</td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums">{formatIDR(g.dpp)}</td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums">{formatIDR(g.tax)}</td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                                {formatIDR(g.total)}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                                {formatIDR(g.paid)}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-[#714B67]">
                                {formatIDR(g.residual)}
                              </td>
                            </tr>
                          ))}
                          {summaryRows.length === 0 && (
                            <tr>
                              <td colSpan={7} className="py-8 text-center text-slate-500">
                                {t('accounting.ia.empty')}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* 10G. PROFIT & LOSS & ANALYTIC REPORT */}
            {(subMenu === 'profit_loss' ||
              subMenu === 'analytic_report' ||
              subMenu === 'tax_report' ||
              subMenu === 'fiscal_report' ||
              subMenu === 'depreciation') && (
              <div className="space-y-4">
                <div>
                  <div className="font-bold text-slate-800 uppercase tracking-wider pb-1 border-b border-slate-200">
                    {t('accounting.pnl.revenueHeader')}
                  </div>
                  <div className="pl-2 divide-y divide-slate-100">
                    {effectiveProfitAndLoss.revenueRows.map((r) => (
                      <div key={r.accountId} className="py-2 flex justify-between">
                        <span>
                          <span className="font-mono text-slate-500 mr-2">{r.code}</span>
                          {r.name}
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-emerald-700">
                          {formatIDR(r.amount)}
                        </span>
                      </div>
                    ))}
                    {effectiveProfitAndLoss.revenueRows.length === 0 && (
                      <div className="py-2 text-slate-400">{t('accounting.pnl.emptyRevenue')}</div>
                    )}
                    <div className="py-2 flex justify-between font-bold text-slate-900 border-t border-slate-200">
                      <span>{t('accounting.pnl.totalRevenue')}</span>
                      <span className="font-mono tabular-nums text-emerald-700">
                        {formatIDR(effectiveProfitAndLoss.totalRevenue)}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="font-bold text-slate-800 uppercase tracking-wider pb-1 border-b border-slate-200">
                    {t('accounting.pnl.cogsHeader')}
                  </div>
                  <div className="pl-2 divide-y divide-slate-100">
                    {effectiveProfitAndLoss.cogsRows.map((r) => (
                      <div key={r.accountId} className="py-2 flex justify-between">
                        <span>
                          <span className="font-mono text-slate-500 mr-2">{r.code}</span>
                          {r.name}
                        </span>
                        <span className="font-mono tabular-nums text-rose-700">
                          ({formatIDR(r.amount)})
                        </span>
                      </div>
                    ))}
                    <div className="py-2 flex justify-between font-bold text-slate-900 border-t border-slate-200">
                      <span>{t('accounting.pnl.grossProfit')}</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(effectiveProfitAndLoss.grossProfit)}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="font-bold text-slate-800 uppercase tracking-wider pb-1 border-b border-slate-200">
                    {t('accounting.pnl.opexHeader')}
                  </div>
                  <div className="pl-2 divide-y divide-slate-100">
                    {effectiveProfitAndLoss.expenseRows.map((r) => (
                      <div key={r.accountId} className="py-2 flex justify-between">
                        <span>
                          <span className="font-mono text-slate-500 mr-2">{r.code}</span>
                          {r.name}
                        </span>
                        <span className="font-mono tabular-nums text-rose-700">
                          ({formatIDR(r.amount)})
                        </span>
                      </div>
                    ))}
                    {effectiveProfitAndLoss.otherIncomeRows.map((r) => (
                      <div key={r.accountId} className="py-2 flex justify-between">
                        <span>
                          <span className="font-mono text-slate-500 mr-2">{r.code}</span>
                          {r.name}
                        </span>
                        <span className="font-mono tabular-nums text-emerald-700">
                          {formatIDR(r.amount)}
                        </span>
                      </div>
                    ))}
                    {effectiveProfitAndLoss.otherExpenseRows.map((r) => (
                      <div key={r.accountId} className="py-2 flex justify-between">
                        <span>
                          <span className="font-mono text-slate-500 mr-2">{r.code}</span>
                          {r.name}
                        </span>
                        <span className="font-mono tabular-nums text-rose-700">
                          ({formatIDR(r.amount)})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-between pt-3 border-t-2 border-slate-300 text-sm font-bold text-slate-900">
                  <span>{t('accounting.export.csvPnl.netProfit')}</span>
                  <span
                    className={`font-mono tabular-nums ${
                      effectiveProfitAndLoss.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {formatIDR(effectiveProfitAndLoss.netProfit)}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 11. REAL CONFIG VIEWS (JOURNALS, TAXES, ACCOUNTING CONFIG, SCHEDULES) */}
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
          <div className="max-w-4xl bg-white border border-slate-200 rounded p-6 space-y-5 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                <Settings className="w-4 h-4 text-[#714B67]" />
                {t(SUB_TITLE_KEYS[subMenu])} — {data.activeCompany?.shortName}
              </div>
              <button
                onClick={() => onJumpToApp('settings')}
                className="text-[#017E84] font-medium hover:underline"
              >
                {t('accounting.toolbar.openGlobalSettings')}
              </button>
            </div>

            {subMenu === 'taxes' && (
              <div className="divide-y divide-slate-100">
                {companyTaxConfigs.map((tc) => {
                  const taxAcc = tc.taxAccountId ? accountMap.get(tc.taxAccountId) : undefined;
                  const isEditing = editingTaxId === tc.id;
                  const isBusyTax = busyId === `update-tax-${tc.id}`;

                  if (isEditing) {
                    return (
                      <div key={tc.id} className="py-3 bg-slate-50/70 px-3 rounded space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-slate-800">
                            {t('accounting.taxCfg.scope', { code: tc.code, scope: tc.taxScope })}
                          </span>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editTaxForm.isActive}
                              onChange={(e) =>
                                setEditTaxForm((prev) => ({ ...prev, isActive: e.target.checked }))
                              }
                              className="accent-[#2E7D32]"
                            />
                            <span className="font-semibold text-slate-700">{t('common.active')}</span>
                          </label>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              {t('accounting.taxCfg.name')}
                            </label>
                            <input
                              type="text"
                              value={editTaxForm.name}
                              onChange={(e) =>
                                setEditTaxForm((prev) => ({ ...prev, name: e.target.value }))
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              {t('accounting.taxCfg.rate')}
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={30}
                              step="0.01"
                              value={editTaxForm.rate}
                              onChange={(e) =>
                                setEditTaxForm((prev) => ({ ...prev, rate: e.target.value }))
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              {t('accounting.taxCfg.coa')}
                            </label>
                            <select
                              value={editTaxForm.taxAccountId}
                              onChange={(e) =>
                                setEditTaxForm((prev) => ({
                                  ...prev,
                                  taxAccountId: Number(e.target.value),
                                }))
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono text-[11px]"
                            >
                              <option value={0}>{t('accounting.taxCfg.unlinked')}</option>
                              {data.accounts.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.code} — {a.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingTaxId(null)}
                            className="px-3 py-1 bg-white border border-slate-300 text-slate-700 rounded"
                          >
                            {t('common.cancel')}
                          </button>
                          {onUpdateTaxConfig && (
                            <button
                              type="button"
                              disabled={isBusyTax || !editTaxForm.name.trim()}
                              onClick={async () => {
                                await onUpdateTaxConfig(tc.id, {
                                  name: editTaxForm.name.trim(),
                                  rate: Number(editTaxForm.rate),
                                  taxAccountId: editTaxForm.taxAccountId || null,
                                  isActive: editTaxForm.isActive,
                                });
                                setEditingTaxId(null);
                              }}
                              className="px-3 py-1 text-white font-semibold rounded inline-flex items-center gap-1 disabled:opacity-50"
                              style={{ backgroundColor: accentColor }}
                            >
                              {isBusyTax ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Save className="w-3 h-3" />
                              )}
                              {t('accounting.taxCfg.save')}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={tc.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-900">{tc.name}</span>
                        <span className="ml-2 font-mono text-[11px] text-slate-500">
                          {t('accounting.taxCfg.scope', { code: tc.code, scope: tc.taxScope })}
                        </span>
                        <span
                          className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            tc.isActive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {tc.isActive ? t('common.active') : t('accounting.taxCfg.inactive')}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="font-mono text-right">
                          <span className="text-emerald-700 font-semibold">{tc.rate}%</span>
                          {taxAcc && (
                            <span className="ml-2 text-slate-500">
                              → {taxAcc.code} {taxAcc.name}
                            </span>
                          )}
                        </div>
                        {onUpdateTaxConfig && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTaxId(tc.id);
                              setEditTaxForm({
                                name: tc.name,
                                rate: String(tc.rate),
                                taxAccountId: tc.taxAccountId ?? 0,
                                isActive: tc.isActive,
                              });
                            }}
                            className="px-2 py-1 border border-slate-200 hover:bg-slate-50 rounded text-slate-700 inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3" />
                            {t('common.edit')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {companyTaxConfigs.length === 0 && (
                  <div className="py-6 text-center text-slate-500">
                    {t('accounting.taxCfg.empty')}
                  </div>
                )}
              </div>
            )}

            {subMenu === 'journals' && (
              <div className="space-y-5">
                <div className="divide-y divide-slate-100">
                  {companyJournals.map((j) => {
                    const defAcc = j.defaultAccountId ? accountMap.get(j.defaultAccountId) : undefined;
                    return (
                      <div key={j.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                        <div>
                          <span className="font-semibold text-slate-900">
                            {j.name} ({j.code})
                          </span>
                          {defAcc && (
                            <div className="text-[11px] font-mono text-slate-500">
                              {t('accounting.bank.defaultAccount', { code: defAcc.code, name: defAcc.name })}
                            </div>
                          )}
                        </div>
                        <span className="font-mono uppercase text-slate-600">{j.journalType}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900 text-xs">
                        {t('accounting.bank.sectionTitle', { code: data.activeCompany?.code || 'ERP' })}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {t('accounting.bank.sectionDesc')}
                      </div>
                    </div>
                    {onCreateBankAccount && (
                      <button
                        type="button"
                        onClick={() => setShowNewBank((v) => !v)}
                        className="px-3 py-1.5 text-white font-semibold rounded inline-flex items-center gap-1"
                        style={{ backgroundColor: accentColor }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {showNewBank ? t('accounting.bank.closeForm') : t('accounting.bank.addBtn')}
                      </button>
                    )}
                  </div>

                  {showNewBank && onCreateBankAccount && (
                    <div className="border border-emerald-200 bg-emerald-50/40 rounded p-3.5 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            {t('accounting.bank.nameLabel')}
                          </label>
                          <input
                            type="text"
                            value={newBankForm.bankName}
                            onChange={(e) =>
                              setNewBankForm((p) => ({ ...p, bankName: e.target.value }))
                            }
                            placeholder={t('accounting.bank.namePlaceholder')}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            {t('accounting.bank.numberLabel')}
                          </label>
                          <input
                            type="text"
                            value={newBankForm.accountNumber}
                            onChange={(e) =>
                              setNewBankForm((p) => ({ ...p, accountNumber: e.target.value }))
                            }
                            placeholder="123-456-7890"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            {t('accounting.bank.holderLabel')}
                          </label>
                          <input
                            type="text"
                            value={newBankForm.accountName}
                            onChange={(e) =>
                              setNewBankForm((p) => ({ ...p, accountName: e.target.value }))
                            }
                            placeholder={data.activeCompany?.legalName || t('accounting.bank.holderPlaceholder')}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            {t('accounting.bank.coaLink')}
                          </label>
                          <select
                            value={newBankForm.coaAccountId}
                            onChange={(e) =>
                              setNewBankForm((p) => ({
                                ...p,
                                coaAccountId: Number(e.target.value),
                              }))
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono text-[11px]"
                          >
                            <option value={0}>{t('accounting.bank.defaultCompanyBank')}</option>
                            {data.accounts.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.code} — {a.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            {t('accounting.bank.journalLink')}
                          </label>
                          <select
                            value={newBankForm.journalId}
                            onChange={(e) =>
                              setNewBankForm((p) => ({
                                ...p,
                                journalId: Number(e.target.value),
                              }))
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono text-[11px]"
                          >
                            <option value={0}>{t('accounting.bank.selectJournal')}</option>
                            {companyJournals.map((j) => (
                              <option key={j.id} value={j.id}>
                                {j.code} — {j.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="flex items-end pb-1.5">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={newBankForm.isActive}
                              onChange={(e) =>
                                setNewBankForm((p) => ({ ...p, isActive: e.target.checked }))
                              }
                              className="accent-[#2E7D32]"
                            />
                            <span className="font-semibold text-slate-700">{t('accounting.bank.activeLabel')}</span>
                          </label>
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowNewBank(false)}
                          className="px-3 py-1 bg-white border border-slate-300 text-slate-700 rounded"
                        >
                          {t('common.cancel')}
                        </button>
                        <button
                          type="button"
                          disabled={
                            busyId === 'create-bank-account' ||
                            !newBankForm.bankName.trim() ||
                            !newBankForm.accountNumber.trim() ||
                            !newBankForm.accountName.trim()
                          }
                          onClick={async () => {
                            await onCreateBankAccount({
                              bankName: newBankForm.bankName.trim(),
                              accountNumber: newBankForm.accountNumber.trim(),
                              accountName: newBankForm.accountName.trim(),
                              coaAccountId: newBankForm.coaAccountId || null,
                              journalId: newBankForm.journalId || null,
                              isActive: newBankForm.isActive,
                            });
                            setNewBankForm({
                              bankName: '',
                              accountNumber: '',
                              accountName: '',
                              coaAccountId: 0,
                              journalId: 0,
                              isActive: true,
                            });
                            setShowNewBank(false);
                          }}
                          className="px-3 py-1 text-white font-semibold rounded inline-flex items-center gap-1 disabled:opacity-50"
                          style={{ backgroundColor: accentColor }}
                        >
                          {busyId === 'create-bank-account' ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Save className="w-3 h-3" />
                          )}
                          {t('accounting.bank.saveAccount')}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded">
                    {companyBankAccounts.map((ba) => {
                      const linkedCoa = ba.coaAccountId ? accountMap.get(ba.coaAccountId) : undefined;
                      const linkedJournal = ba.journalId ? journalMap.get(ba.journalId) : undefined;
                      const isEditing = editingBankId === ba.id;
                      const isBusyBank = busyId === `update-bank-${ba.id}`;

                      if (isEditing) {
                        return (
                          <div key={ba.id} className="p-3 bg-slate-50 space-y-2.5">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div>
                                <label className="block font-semibold text-slate-600 mb-1">
                                  {t('accounting.bank.nameLabel')}
                                </label>
                                <input
                                  type="text"
                                  value={editBankForm.bankName}
                                  onChange={(e) =>
                                    setEditBankForm((p) => ({ ...p, bankName: e.target.value }))
                                  }
                                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-600 mb-1">
                                  {t('accounting.bank.numberLabel')}
                                </label>
                                <input
                                  type="text"
                                  value={editBankForm.accountNumber}
                                  onChange={(e) =>
                                    setEditBankForm((p) => ({
                                      ...p,
                                      accountNumber: e.target.value,
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-600 mb-1">
                                  {t('accounting.bank.holderShort')}
                                </label>
                                <input
                                  type="text"
                                  value={editBankForm.accountName}
                                  onChange={(e) =>
                                    setEditBankForm((p) => ({
                                      ...p,
                                      accountName: e.target.value,
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-600 mb-1">
                                  {t('accounting.journals.colCoa')}
                                </label>
                                <select
                                  value={editBankForm.coaAccountId}
                                  onChange={(e) =>
                                    setEditBankForm((p) => ({
                                      ...p,
                                      coaAccountId: Number(e.target.value),
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono text-[11px]"
                                >
                                  <option value={0}>{t('accounting.taxCfg.unlinked')}</option>
                                  {data.accounts.map((a) => (
                                    <option key={a.id} value={a.id}>
                                      {a.code} — {a.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-600 mb-1">
                                  {t('accounting.journals.colJournal')}
                                </label>
                                <select
                                  value={editBankForm.journalId}
                                  onChange={(e) =>
                                    setEditBankForm((p) => ({
                                      ...p,
                                      journalId: Number(e.target.value),
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono text-[11px]"
                                >
                                  <option value={0}>{t('accounting.taxCfg.unlinked')}</option>
                                  {companyJournals.map((j) => (
                                    <option key={j.id} value={j.id}>
                                      {j.code} — {j.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="flex items-end pb-1.5">
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={editBankForm.isActive}
                                    onChange={(e) =>
                                      setEditBankForm((p) => ({
                                        ...p,
                                        isActive: e.target.checked,
                                      }))
                                    }
                                    className="accent-[#2E7D32]"
                                  />
                                  <span className="font-semibold text-slate-700">{t('common.active')}</span>
                                </label>
                              </div>
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingBankId(null)}
                                className="px-3 py-1 bg-white border border-slate-300 text-slate-700 rounded"
                              >
                                {t('common.cancel')}
                              </button>
                              {onUpdateBankAccount && (
                                <button
                                  type="button"
                                  disabled={
                                    isBusyBank ||
                                    !editBankForm.bankName.trim() ||
                                    !editBankForm.accountNumber.trim() ||
                                    !editBankForm.accountName.trim()
                                  }
                                  onClick={async () => {
                                    await onUpdateBankAccount(ba.id, {
                                      bankName: editBankForm.bankName.trim(),
                                      accountNumber: editBankForm.accountNumber.trim(),
                                      accountName: editBankForm.accountName.trim(),
                                      coaAccountId: editBankForm.coaAccountId || null,
                                      journalId: editBankForm.journalId || null,
                                      isActive: editBankForm.isActive,
                                    });
                                    setEditingBankId(null);
                                  }}
                                  className="px-3 py-1 text-white font-semibold rounded inline-flex items-center gap-1 disabled:opacity-50"
                                  style={{ backgroundColor: accentColor }}
                                >
                                  {isBusyBank ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Save className="w-3 h-3" />
                                  )}
                                  {t('common.save')}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={ba.id}
                          className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-slate-700"
                        >
                          <div>
                            <div className="font-semibold text-slate-900">
                              {ba.bankName} — {ba.accountName}
                              <span
                                className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                  ba.isActive
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {ba.isActive ? t('common.active') : t('accounting.taxCfg.inactive')}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {t('accounting.bank.accNoMeta', { num: ba.accountNumber })}
                              {linkedCoa ? ` · COA: ${linkedCoa.code} ${linkedCoa.name}` : ''}
                              {linkedJournal ? t('accounting.bank.journalMeta', { code: linkedJournal.code }) : ''}
                            </div>
                          </div>
                          {onUpdateBankAccount && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBankId(ba.id);
                                setEditBankForm({
                                  bankName: ba.bankName,
                                  accountNumber: ba.accountNumber,
                                  accountName: ba.accountName,
                                  coaAccountId: ba.coaAccountId ?? 0,
                                  journalId: ba.journalId ?? 0,
                                  isActive: ba.isActive,
                                });
                              }}
                              className="px-2 py-1 border border-slate-200 hover:bg-slate-50 rounded text-slate-700 inline-flex items-center gap-1"
                            >
                              <Pencil className="w-3 h-3" />
                              {t('common.edit')}
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {companyBankAccounts.length === 0 && (
                      <div className="py-5 text-center text-slate-500">
                        {t('accounting.bank.empty')}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {subMenu === 'config_settings' && (
              <div className="space-y-4">
                <p className="text-slate-600">
                  {t('accounting.config.descPre')}{' '}
                  <span className="font-semibold text-slate-900">{data.activeCompany?.legalName}</span>.{' '}
                  {t('accounting.config.descPost')}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(
                    [
                      ['arAccountId', t('accounting.config.arAccountId')],
                      ['arIntercompanyAccountId', t('accounting.config.arIntercompanyAccountId')],
                      ['apAccountId', t('accounting.config.apAccountId')],
                      ['apIntercompanyAccountId', t('accounting.config.apIntercompanyAccountId')],
                      ['salesRevenueAccountId', t('accounting.config.salesRevenueAccountId')],
                      ['maklonRevenueAccountId', t('accounting.config.maklonRevenueAccountId')],
                      ['inventoryClearingAccountId', t('accounting.config.inventoryClearingAccountId')],
                      ['cogsAccountId', t('accounting.config.cogsAccountId')],
                      ['expenseDefaultAccountId', t('accounting.config.expenseDefaultAccountId')],
                      ['ppnOutAccountId', t('accounting.config.ppnOutAccountId')],
                      ['ppnInAccountId', t('accounting.config.ppnInAccountId')],
                      ['bankDefaultAccountId', t('accounting.config.bankDefaultAccountId')],
                      ['cashDefaultAccountId', t('accounting.config.cashDefaultAccountId')],
                    ] as Array<[keyof CompanyAccountingConfig, string]>
                  ).map(([field, label]) => (
                    <div key={field} className="space-y-1">
                      <label className="block font-semibold text-slate-700">{label}</label>
                      <select
                        value={Number(configDraft[field] || 0)}
                        onChange={(e) =>
                          setConfigDraft((prev) => ({
                            ...prev,
                            [field]: e.target.value ? Number(e.target.value) : null,
                          }))
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-[11px] bg-white"
                      >
                        <option value={0}>{t('accounting.config.selectCoa')}</option>
                        {data.accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.code} — {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {onUpdateAccountingConfig && (
                    <button
                      type="button"
                      disabled={busyId === 'save-acc-config'}
                      onClick={() => onUpdateAccountingConfig(configDraft)}
                      className="px-4 py-1.5 text-white font-semibold rounded inline-flex items-center gap-1.5 disabled:opacity-60"
                      style={{ backgroundColor: accentColor }}
                    >
                      {busyId === 'save-acc-config' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{t('accounting.config.saveMapping')}</span>
                    </button>
                  )}
                  {onBackfillJournals && (
                    <button
                      type="button"
                      disabled={busyId === 'backfill-journals'}
                      onClick={() => onBackfillJournals()}
                      className="px-4 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded inline-flex items-center gap-1.5"
                    >
                      {busyId === 'backfill-journals' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{t('accounting.dashboard.backfillBtn')}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {subMenu !== 'taxes' && subMenu !== 'journals' && subMenu !== 'config_settings' && (
              <div className="text-slate-600 space-y-2">
                <p>
                  {t('accounting.config.genericPre')}{' '}
                  <span className="font-semibold text-slate-800">{t(SUB_TITLE_KEYS[subMenu])}</span>{' '}
                  {t('accounting.config.genericMid')}{' '}
                  <span className="font-semibold">{data.activeCompany?.legalName || data.user.companyName}</span>.
                </p>
                <p>
                  {t('accounting.config.baseCurrency')}{' '}
                  <span className="font-mono font-semibold">{t('accounting.config.idrLabel')}</span>
                  {t('accounting.config.defaultTerm')}{' '}
                  <span className="font-mono font-semibold">
                    {t('accounting.config.dpSettlement', { pct: data.appSettings?.defaultDpPercent ?? 50 })}
                  </span>
                  {t('accounting.config.activeJeCount')}{' '}
                  <span className="font-mono font-semibold">{companyJournalEntries.length}</span>
                  {t('accounting.config.recordedPayments')}{' '}
                  <span className="font-mono font-semibold">{companyPayments.length}</span>.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* PAYMENT REGISTER MODAL (PARTIAL / FULL) */}
      {paymentModalInv && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl max-w-md w-full p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{t('accounting.paymentModal.title')}</h3>
                <p className="text-[11px] text-slate-500 font-mono">
                  {t('accounting.paymentModal.dueMeta', { num: paymentModalInv.invoiceNumber, amt: formatIDR(getInvoiceResidual(paymentModalInv)) })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalInv(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('accounting.paymentModal.cashBankJournal')}
                </label>
                <select
                  value={payJournalIdInput}
                  onChange={(e) => {
                    const jId = Number(e.target.value);
                    setPayJournalIdInput(jId);
                    const j = journalMap.get(jId);
                    if (j?.journalType === 'cash') setPayMethodInput('cash');
                    else if (j?.journalType === 'bank') setPayMethodInput('bank');
                  }}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                >
                  {companyJournals
                    .filter((j) => j.journalType === 'bank' || j.journalType === 'cash')
                    .map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.code} — {j.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('accounting.paymentModal.method')}
                  </label>
                  <select
                    value={payMethodInput}
                    onChange={(e) =>
                      setPayMethodInput(e.target.value as 'bank' | 'cash' | 'transfer' | 'giro')
                    }
                    className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                  >
                    <option value="bank">{t('accounting.paymentModal.methodBank')}</option>
                    <option value="transfer">{t('accounting.paymentModal.methodTransfer')}</option>
                    <option value="cash">{t('accounting.paymentModal.methodCash')}</option>
                    <option value="giro">{t('accounting.paymentModal.methodGiro')}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('accounting.paymentModal.date')}
                  </label>
                  <input
                    type="date"
                    value={payDateInput}
                    onChange={(e) => setPayDateInput(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">{t('accounting.paymentModal.amountLabel')}</label>
                  <button
                    type="button"
                    onClick={() => setPayAmountInput(getInvoiceResidual(paymentModalInv))}
                    className="text-[11px] text-[#017E84] hover:underline"
                  >
                    {t('accounting.paymentModal.payFull', { amt: formatIDR(getInvoiceResidual(paymentModalInv)) })}
                  </button>
                </div>
                <input
                  type="number"
                  min={1}
                  max={getInvoiceResidual(paymentModalInv)}
                  value={payAmountInput}
                  onChange={(e) => setPayAmountInput(Number(e.target.value))}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono font-semibold text-right"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('accounting.paymentModal.reference')}</label>
                <input
                  type="text"
                  value={payRefInput}
                  onChange={(e) => setPayRefInput(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('accounting.paymentModal.notesOptional')}</label>
                <input
                  type="text"
                  value={payNotesInput}
                  onChange={(e) => setPayNotesInput(e.target.value)}
                  placeholder={t('accounting.paymentModal.notesPlaceholder')}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPaymentModalInv(null)}
                className="px-3.5 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={
                  payAmountInput <= 0 ||
                  payAmountInput > getInvoiceResidual(paymentModalInv) ||
                  busyId === `pay-inv-${paymentModalInv.id}`
                }
                onClick={submitPaymentModal}
                className="px-4 py-1.5 text-white font-semibold rounded inline-flex items-center gap-1.5 disabled:opacity-50"
                style={{ backgroundColor: accentColor }}
              >
                {busyId === `pay-inv-${paymentModalInv.id}` && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>{t('accounting.paymentModal.validateBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MANUAL JOURNAL ENTRY MODAL */}
      {showManualJournalModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl max-w-3xl w-full p-5 space-y-4 text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {t('accounting.manualJe.title', { company: data.activeCompany?.shortName || '' })}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {t('accounting.manualJe.subtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowManualJournalModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('accounting.journals.colJournal')}</label>
                <select
                  value={manualJeJournalId}
                  onChange={(e) => setManualJeJournalId(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                >
                  {companyJournals.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.code} — {j.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('accounting.manualJe.entryDate')}</label>
                <input
                  type="date"
                  value={manualJeDate}
                  onChange={(e) => setManualJeDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('accounting.manualJe.reference')}</label>
                <input
                  type="text"
                  value={manualJeRef}
                  onChange={(e) => setManualJeRef(e.target.value)}
                  placeholder={t('accounting.manualJe.refPlaceholder')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                />
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2 px-2">{t('accounting.journals.colCoa')}</th>
                    <th className="py-2 px-2">{t('accounting.export.csvGl.label')}</th>
                    <th className="py-2 px-2 text-right">{t('accounting.export.csvGl.debit')}</th>
                    <th className="py-2 px-2 text-right">{t('accounting.export.csvGl.credit')}</th>
                    <th className="py-2 px-2 w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {manualJeLines.map((line, idx) => (
                    <tr key={idx}>
                      <td className="py-1.5 px-2">
                        <select
                          value={line.accountId}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setManualJeLines((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, accountId: val } : row))
                            );
                          }}
                          className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px]"
                        >
                          {data.accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.code} — {a.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="text"
                          value={line.label}
                          onChange={(e) => {
                            const val = e.target.value;
                            setManualJeLines((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, label: val } : row))
                            );
                          }}
                          className="w-full px-2 py-1 border border-slate-300 rounded"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="number"
                          min={0}
                          value={line.debit}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value || 0));
                            setManualJeLines((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, debit: val, credit: val > 0 ? 0 : row.credit } : row
                              )
                            );
                          }}
                          className="w-28 text-right px-2 py-1 border border-slate-300 rounded font-mono"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="number"
                          min={0}
                          value={line.credit}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value || 0));
                            setManualJeLines((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, credit: val, debit: val > 0 ? 0 : row.debit } : row
                              )
                            );
                          }}
                          className="w-28 text-right px-2 py-1 border border-slate-300 rounded font-mono"
                        />
                      </td>
                      <td className="py-1.5 px-2 text-center">
                        {manualJeLines.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setManualJeLines((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 border-t border-slate-200 font-bold">
                    <td colSpan={2} className="py-2 px-2">
                      <button
                        type="button"
                        onClick={() =>
                          setManualJeLines((prev) => [
                            ...prev,
                            {
                              accountId: data.accounts[0]?.id || 0,
                              partnerId: 0,
                              label: 'Baris tambahan',
                              debit: 0,
                              credit: 0,
                            },
                          ])
                        }
                        className="text-[#017E84] font-semibold hover:underline"
                      >
                        {t('accounting.manualJe.addLine')}
                      </button>
                    </td>
                    <td className="py-2 px-2 text-right font-mono">{formatIDR(manualJeTotalDebit)}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatIDR(manualJeTotalCredit)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
              <label className="inline-flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={manualJeAutoPost}
                  onChange={(e) => setManualJeAutoPost(e.target.checked)}
                />
                <span>{t('accounting.manualJe.autoPost')}</span>
              </label>
              <div className="flex items-center gap-2">
                <span
                  className={`font-semibold ${
                    manualJeBalanced ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {manualJeBalanced ? t('accounting.manualJe.balanced') : t('accounting.manualJe.unbalanced')}
                </span>
                <button
                  type="button"
                  onClick={() => setShowManualJournalModal(false)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded text-slate-700"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  disabled={!manualJeBalanced || !onCreateManualJournal || busyId === 'create-manual-journal'}
                  onClick={async () => {
                    if (!onCreateManualJournal) return;
                    await onCreateManualJournal({
                      journalId: manualJeJournalId || null,
                      entryDate: manualJeDate,
                      ref: manualJeRef || 'Jurnal Manual',
                      notes: manualJeNotes || undefined,
                      autoPost: manualJeAutoPost,
                      lines: manualJeLines.map((l) => ({
                        accountId: l.accountId,
                        partnerId: l.partnerId || null,
                        label: l.label || 'Baris Jurnal',
                        debit: l.debit,
                        credit: l.credit,
                      })),
                    });
                    setShowManualJournalModal(false);
                  }}
                  className="px-4 py-1.5 text-white font-semibold rounded disabled:opacity-50"
                  style={{ backgroundColor: accentColor }}
                >
                  {manualJeAutoPost ? t('accounting.manualJe.saveAndPost') : t('accounting.form.saveDraft')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {moveExportNotice && (
        <div className="fixed bottom-4 right-4 z-40 px-4 py-2.5 rounded-md border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-200 text-xs shadow-lg flex items-center gap-3">
          <span>{moveExportNotice}</span>
          <button
            type="button"
            onClick={() => setMoveExportNotice(null)}
            className="text-emerald-700 dark:text-emerald-300 font-semibold"
          >
            {t('common.close')}
          </button>
        </div>
      )}

      <OdooExportDialog<Invoice>
        isOpen={showMoveExportModal}
        moduleKey="accounting"
        moduleLabel={t('accounting.export.moduleLabel')}
        filePrefix={t('accounting.export.filePrefix')}
        sheetName={t('accounting.export.sheetName')}
        fields={accountingExportFields}
        rows={moveListForMenu}
        selectedRows={selectedMoves}
        accentColor={accentColor}
        onClose={() => setShowMoveExportModal(false)}
        onExported={(msg) => setMoveExportNotice(msg)}
      />
    </div>
  );
}
