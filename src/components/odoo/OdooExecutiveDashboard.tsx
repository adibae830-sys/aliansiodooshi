import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Factory,
  GitBranch,
  Landmark,
  Loader2,
  Package,
  Printer,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Wrench,
} from 'lucide-react';
import { ErpWorkspace } from '../../types/erp';
import { formatIDR, formatQty } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { translateApiError } from '../../lib/apiErrors';
import { OdooAppKey } from './OdooAppSwitcher';

export interface DashboardSummaryData {
  company: {
    id: number;
    code: string;
    shortName: string;
    legalName: string;
    companyRole: string;
  };
  period: { dateFrom: string; dateTo: string };
  canViewFinancials: boolean;
  financials: null | {
    cashBalance: number;
    arTotal: number;
    arTrade: number;
    arIntercompany: number;
    apTotal: number;
    apVendor: number;
    apIntercompany: number;
    overdueArCount: number;
    overdueApCount: number;
    revenue: number;
    cogs: number;
    operatingExpense: number;
    netProfit: number;
    postedEntriesCount: number;
    unjournaledPostedCount: number;
  };
  sales: {
    totalOrders: number;
    draftCount: number;
    activeCount: number;
    pendingDeliveryCount: number;
    partialDeliveryCount: number;
    fullDeliveryCount: number;
    toInvoiceCount: number;
    totalOrderValue: number;
    periodOrderValue: number;
  };
  delivery: {
    diOpenCount: number;
    internalDoPendingCount: number;
    internalDoDoneCount: number;
    customerDoPreparingCount: number;
    customerDoTransitCount: number;
    customerDoDeliveredCount: number;
    readyToInvoiceDoCount: number;
  };
  procurement: {
    poOpenCount: number;
    poReceivedCount: number;
    poTotalValue: number;
    prPendingCount: number;
  };
  manufacturing: {
    activeCount: number;
    doneCount: number;
    waitingMaterialCount: number;
    pickingPendingCount: number;
    fgTransferPendingCount: number;
  };
  quality: {
    grQuarantineCount: number;
    qcPendingCount: number;
    qcPassedCount: number;
    qcRejectedCount: number;
    rejectOpenCount: number;
    vendorReturnOpenCount: number;
  };
  inventory: {
    ownedAvailableQty: number;
    ownedValuationIdr: number;
    ownedFgQty: number;
    ownedRmQty: number;
    physicalQuarantineQty: number;
    physicalRejectQty: number;
    nearExpiryLots: number;
    activeLotCount: number;
  };
}

export interface IntegrityCheckReport {
  companyId: number;
  checkedAt: string;
  overallStatus: 'ok' | 'warning' | 'error';
  totalIssues: number;
  repairableIssues: number;
  checks: Array<{
    key: string;
    label: string;
    severity: 'ok' | 'warning' | 'error';
    issueCount: number;
    repairable: boolean;
    sampleRefs: string[];
    detail: string;
  }>;
}

interface OdooExecutiveDashboardProps {
  data: ErpWorkspace;
  onSelectApp: (app: OdooAppKey) => void;
  onJumpToSubMenu?: (app: Exclude<OdooAppKey, 'home'>, subMenu: string) => void;
  onFetchDashboardSummary?: (params: {
    dateFrom: string;
    dateTo: string;
  }) => Promise<DashboardSummaryData>;
  onFetchOperationalReport?: (
    reportType: string,
    params: { dateFrom: string; dateTo: string }
  ) => Promise<Record<string, unknown>>;
  onFetchIntercompanyReport?: (params: {
    dateFrom: string;
    dateTo: string;
  }) => Promise<Record<string, unknown>>;
  onFetchIntegrityCheck?: () => Promise<IntegrityCheckReport>;
  onRepairIntegrityCheck?: () => Promise<{
    repaired: {
      residualsRepaired: number;
      generatedInvoiceJournals: number;
      generatedPaymentJournals: number;
      sosResynced: number;
    };
    report: IntegrityCheckReport;
  }>;
  activeTab?: 'overview' | 'operational' | 'intercompany' | 'integrity';
  onSelectTab?: (tab: 'overview' | 'operational' | 'intercompany' | 'integrity') => void;
}

type OpReportType =
  | 'sales_summary'
  | 'purchase_summary'
  | 'manufacturing_summary'
  | 'inventory_valuation'
  | 'qc_summary'
  | 'delivery_summary';

function csvDownload(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body =
    '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([body], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function OdooExecutiveDashboard({
  data,
  onSelectApp,
  onJumpToSubMenu,
  onFetchDashboardSummary,
  onFetchOperationalReport,
  onFetchIntercompanyReport,
  onFetchIntegrityCheck,
  onRepairIntegrityCheck,
  activeTab: controlledTab,
  onSelectTab,
}: OdooExecutiveDashboardProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const monthStartIso = `${todayIso.slice(0, 7)}-01`;
  const yearStartIso = `${todayIso.slice(0, 4)}-01-01`;
  const quarterStartIso = (() => {
    const now = new Date();
    const qMonth = Math.floor(now.getUTCMonth() / 3) * 3 + 1;
    return `${todayIso.slice(0, 4)}-${String(qMonth).padStart(2, '0')}-01`;
  })();

  const [dateFrom, setDateFrom] = useState(yearStartIso);
  const [dateTo, setDateTo] = useState(todayIso);
  const [internalTab, setInternalTab] = useState<'overview' | 'operational' | 'intercompany' | 'integrity'>('overview');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: 'overview' | 'operational' | 'intercompany' | 'integrity') => {
    setInternalTab(tab);
    onSelectTab?.(tab);
  };

  const [summary, setSummary] = useState<DashboardSummaryData | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summaryErr, setSummaryErr] = useState<string | null>(null);

  const [opReportType, setOpReportType] = useState<OpReportType>('sales_summary');
  const [opReportData, setOpReportData] = useState<Record<string, unknown> | null>(null);
  const [loadingOp, setLoadingOp] = useState(false);
  const [opErr, setOpErr] = useState<string | null>(null);

  const [icData, setIcData] = useState<Record<string, unknown> | null>(null);
  const [loadingIc, setLoadingIc] = useState(false);
  const [icErr, setIcErr] = useState<string | null>(null);

  const [integrityReport, setIntegrityReport] = useState<IntegrityCheckReport | null>(null);
  const [loadingIntegrity, setLoadingIntegrity] = useState(false);
  const [repairingIntegrity, setRepairingIntegrity] = useState(false);
  const [integrityMsg, setIntegrityMsg] = useState<string | null>(null);

  const activeCompany = data.activeCompany;
  const activeCompanyId = activeCompany?.id ?? 0;
  const isTrading = activeCompany?.companyRole === 'trading';
  const isAdmin =
    data.user?.role === 'admin' && data.user?.approvalStatus === 'approved';
  const effectiveCompanyRole = activeCompany?.role || data.user?.role;
  const isCompanyAdmin = isAdmin || effectiveCompanyRole === 'admin';
  const allowedMods = new Set<string>(
    activeCompany?.allowedModules?.length
      ? activeCompany.allowedModules
      : data.user?.allowedModules || []
  );
  const canAccessMod = (mod: string) => isCompanyAdmin || allowedMods.has(mod);
  const canViewIntercompany = Boolean(
    isCompanyAdmin || allowedMods.has('invoicing') || activeCompany?.canCrossCompanyFinance
  );

  const { t, language, formatDate, formatPercent } = useI18n();
  const availableOpReports: Array<{ key: OpReportType; label: string }> = [
    ...(canAccessMod('sales') ? [{ key: 'sales_summary' as const, label: t('dash.op.salesSummary') }] : []),
    ...(canAccessMod('purchase') ? [{ key: 'purchase_summary' as const, label: t('dash.op.purchaseSummary') }] : []),
    ...(!isTrading && canAccessMod('manufacturing')
      ? [{ key: 'manufacturing_summary' as const, label: t('dash.op.mfgSummary') }]
      : []),
    ...(canAccessMod('inventory') ? [{ key: 'inventory_valuation' as const, label: t('dash.op.invValuation') }] : []),
    ...(!isTrading && canAccessMod('quality')
      ? [{ key: 'qc_summary' as const, label: t('dash.op.qcSummary') }]
      : []),
    ...(canAccessMod('inventory') || canAccessMod('sales')
      ? [{ key: 'delivery_summary' as const, label: t('dash.op.deliverySummary') }]
      : []),
  ];

  useEffect(() => {
    if (
      availableOpReports.length > 0 &&
      !availableOpReports.some((r) => r.key === opReportType)
    ) {
      setOpReportType(availableOpReports[0].key);
    }
  }, [activeCompanyId, isTrading]);

  const loadSummary = useCallback(async () => {
    if (!onFetchDashboardSummary) return;
    setLoadingSummary(true);
    setSummaryErr(null);
    try {
      const res = await onFetchDashboardSummary({ dateFrom, dateTo });
      setSummary(res);
    } catch (e: unknown) {
      setSummaryErr(translateApiError(e, t, 'Gagal memuat ringkasan dashboard.'));
    } finally {
      setLoadingSummary(false);
    }
  }, [onFetchDashboardSummary, dateFrom, dateTo, t]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary, activeCompanyId]);

  const loadOperational = useCallback(async () => {
    if (!onFetchOperationalReport || activeTab !== 'operational') return;
    setLoadingOp(true);
    setOpErr(null);
    try {
      const res = await onFetchOperationalReport(opReportType, { dateFrom, dateTo });
      setOpReportData(res);
    } catch (e: unknown) {
      setOpErr(translateApiError(e, t, 'Gagal memuat laporan operasional.'));
    } finally {
      setLoadingOp(false);
    }
  }, [onFetchOperationalReport, activeTab, opReportType, dateFrom, dateTo, t]);

  useEffect(() => {
    loadOperational();
  }, [loadOperational, activeCompanyId]);

  const loadIntercompany = useCallback(async () => {
    if (!onFetchIntercompanyReport || activeTab !== 'intercompany') return;
    setLoadingIc(true);
    setIcErr(null);
    try {
      const res = await onFetchIntercompanyReport({ dateFrom, dateTo });
      setIcData(res);
    } catch (e: unknown) {
      setIcErr(translateApiError(e, t, 'Gagal memuat laporan intercompany.'));
    } finally {
      setLoadingIc(false);
    }
  }, [onFetchIntercompanyReport, activeTab, dateFrom, dateTo, t]);

  useEffect(() => {
    loadIntercompany();
  }, [loadIntercompany, activeCompanyId]);

  const loadIntegrity = useCallback(async () => {
    if (!onFetchIntegrityCheck || !isAdmin) return;
    setLoadingIntegrity(true);
    try {
      const res = await onFetchIntegrityCheck();
      setIntegrityReport(res);
    } catch (e: unknown) {
      setIntegrityMsg(translateApiError(e, t, 'Gagal memeriksa integritas data.'));
    } finally {
      setLoadingIntegrity(false);
    }
  }, [onFetchIntegrityCheck, isAdmin, t]);

  useEffect(() => {
    if (activeTab === 'integrity') {
      loadIntegrity();
    }
  }, [activeTab, loadIntegrity, activeCompanyId]);

  const handleRepairIntegrity = async () => {
    if (!onRepairIntegrityCheck) return;
    setRepairingIntegrity(true);
    setIntegrityMsg(null);
    try {
      const res = await onRepairIntegrityCheck();
      setIntegrityReport(res.report);
      setIntegrityMsg(
        `Perbaikan non-destruktif selesai: ${res.repaired.residualsRepaired} residual, ${res.repaired.generatedInvoiceJournals} jurnal faktur, ${res.repaired.generatedPaymentJournals} jurnal pembayaran, ${res.repaired.sosResynced} SO disinkronkan.`
      );
      await loadSummary();
    } catch (e: unknown) {
      setIntegrityMsg(translateApiError(e, t, 'Gagal menjalankan perbaikan integritas.'));
    } finally {
      setRepairingIntegrity(false);
    }
  };

  const handleExportOperationalCsv = () => {
    if (!opReportData) return;
    const isEn = language === 'en';
    const code = (activeCompany?.code || 'ERP').toLowerCase();
    const stamp = `${dateFrom}_${dateTo}`;
    const rows = Array.isArray(opReportData.rows)
      ? (opReportData.rows as Array<Record<string, unknown>>)
      : [];
    if (opReportType === 'sales_summary') {
      csvDownload(
        `${code}_${isEn ? 'sales_report' : 'laporan_penjualan'}_${stamp}.csv`,
        isEn
          ? ['SO No.', 'Date', 'Customer', 'Scope', 'Status', 'Delivery', 'Billing', 'Qty Ordered', 'Qty Delivered', 'Qty Invoiced', 'Order Value']
          : ['No. SO', 'Tanggal', 'Customer', 'Lingkup', 'Status', 'Pengiriman', 'Penagihan', 'Qty Order', 'Qty Terkirim', 'Qty Ditagih', 'Nilai Order'],
        rows.map((r) => [
          String(r.orderNumber || ''),
          String(r.orderDate || ''),
          String(r.customerName || ''),
          String(r.soScope || ''),
          String(r.state || ''),
          String(r.deliveryStatus || ''),
          String(r.invoiceStatus || ''),
          Number(r.qtyOrdered || 0),
          Number(r.qtyDelivered || 0),
          Number(r.qtyInvoiced || 0),
          Number(r.totalAmount || 0),
        ])
      );
      return;
    }
    if (opReportType === 'purchase_summary') {
      csvDownload(
        `${code}_${isEn ? 'purchase_report' : 'laporan_pembelian'}_${stamp}.csv`,
        isEn
          ? ['PO No.', 'Scope', 'Supplier', 'Date', 'Status', 'Qty', 'Total Cost', 'GR Count']
          : ['No. PO', 'Lingkup', 'Supplier', 'Tanggal', 'Status', 'Qty', 'Total Biaya', 'GR Count'],
        rows.map((r) => [
          String(r.poNumber || ''),
          String(r.poScope || ''),
          String(r.supplierName || ''),
          String(r.expectedDate || ''),
          String(r.state || ''),
          Number(r.qty || 0),
          Number(r.totalCost || 0),
          Number(r.grCount || 0),
        ])
      );
      return;
    }
    if (opReportType === 'manufacturing_summary') {
      csvDownload(
        `${code}_${isEn ? 'production_report' : 'laporan_produksi'}_${stamp}.csv`,
        isEn
          ? ['MO No.', 'Lot', 'Product', 'Stage', 'Material Status', 'Target', 'Produced', 'Reject', 'Waste', 'Yield %']
          : ['No. MO', 'Lot', 'Produk', 'Tahap', 'Status Bahan', 'Target', 'Produksi', 'Reject', 'Waste', 'Yield %'],
        rows.map((r) => [
          String(r.moNumber || ''),
          String(r.batchLotNumber || ''),
          String(r.productName || ''),
          String(r.stage || ''),
          String(r.materialStatus || ''),
          Number(r.qtyToProduce || 0),
          Number(r.qtyProduced || 0),
          Number(r.rejectQty || 0),
          Number(r.wasteQty || 0),
          Number(r.yieldPercent || 0),
        ])
      );
      return;
    }
    if (opReportType === 'inventory_valuation') {
      csvDownload(
        `${code}_${isEn ? 'stock_valuation' : 'valuasi_stok'}_${todayIso}.csv`,
        isEn
          ? ['Lot No.', 'SKU', 'Product', 'Category', 'Owner', 'Location', 'Status', 'On Hand', 'Reserved', 'Unit Cost', 'Valuation IDR', 'Expiry']
          : ['No. Lot', 'SKU', 'Produk', 'Kategori', 'Pemilik', 'Lokasi', 'Status', 'On Hand', 'Reserved', 'Harga Satuan', 'Valuasi IDR', 'Kadaluwarsa'],
        rows.map((r) => [
          String(r.lotNumber || ''),
          String(r.sku || ''),
          String(r.productName || ''),
          String(r.category || ''),
          String(r.ownerCompanyCode || ''),
          String(r.warehouseLocation || ''),
          String(r.stockStatus || ''),
          Number(r.qtyOnHand || 0),
          Number(r.qtyReserved || 0),
          Number(r.unitCost || 0),
          Number(r.valuationIdr || 0),
          String(r.expiryDate || '-'),
        ])
      );
      return;
    }
    if (opReportType === 'qc_summary') {
      const rejects = Array.isArray(opReportData.rejects)
        ? (opReportData.rejects as Array<Record<string, unknown>>)
        : [];
      csvDownload(
        `${code}_${isEn ? 'qc_reject_report' : 'laporan_qc_reject'}_${stamp}.csv`,
        isEn
          ? ['Reject No.', 'Source', 'Product', 'Qty Rejected', 'Qty Returned', 'Remaining', 'Status', 'Reason']
          : ['No. Reject', 'Sumber', 'Produk', 'Qty Reject', 'Qty Retur', 'Sisa', 'Status', 'Alasan'],
        rejects.map((r) => [
          String(r.rejectNumber || ''),
          String(r.rejectSource || ''),
          String(r.productName || ''),
          Number(r.qtyRejected || 0),
          Number(r.qtyReturned || 0),
          Number(r.qtyRemaining || 0),
          String(r.status || ''),
          String(r.reason || '-'),
        ])
      );
      return;
    }
    csvDownload(
      `${code}_${isEn ? '2layer_delivery_report' : 'laporan_pengiriman_2layer'}_${stamp}.csv`,
      isEn
        ? ['Internal DO', 'DO Status', 'Stock Deducted', 'SO', 'Customer', 'Planned Qty', 'Actual Qty', 'Customer DO', 'DN Status', 'DN Stock Impact']
        : ['Internal DO', 'Status DO', 'Stok Terpotong', 'SO', 'Customer', 'Qty Rencana', 'Qty Aktual', 'Customer DO', 'Status SJ', 'Dampak Stok SJ'],
      rows.map((r) => [
        String(r.doNumber || ''),
        String(r.doStatus || ''),
        r.stockDeducted ? (isEn ? 'Yes (1x)' : 'Ya (1x)') : isEn ? 'No' : 'Belum',
        String(r.soNumber || ''),
        String(r.customerName || ''),
        Number(r.totalQtyPlanned || 0),
        Number(r.totalQtyIssued || 0),
        String(r.customerDoNumber || '-'),
        String(r.customerDoStatus || '-'),
        String(r.customerDoStockImpact || 'none'),
      ])
    );
  };

  const jumpSub = (app: Exclude<OdooAppKey, 'home'>, sub: string) => {
    if (onJumpToSubMenu) onJumpToSubMenu(app, sub);
    else onSelectApp(app);
  };

  return (
    <div className="w-full max-w-[1200px] space-y-4 text-xs">
      {/* Header & Controls */}
      <div className="bg-white/95 backdrop-blur-xs border border-[#2E7D32]/20 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#2E7D32]" />
              <h2 className="text-sm font-bold text-slate-900">
                {t('dash.headerTitle')} — {activeCompany?.shortName || 'ERP'} ({activeCompany?.code || 'CO'})
              </h2>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {isTrading
                ? t('dash.headerDescTrading')
                : t('dash.headerDescMaklon')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 print:hidden">
            <button
              type="button"
              onClick={() => {
                setDateFrom(monthStartIso);
                setDateTo(todayIso);
              }}
              className={`px-2.5 py-1 rounded border text-[11px] font-medium ${
                dateFrom === monthStartIso && dateTo === todayIso
                  ? 'bg-[#2E7D32] text-white border-[#2E7D32]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {t('dash.preset.month')}
            </button>
            <button
              type="button"
              onClick={() => {
                setDateFrom(quarterStartIso);
                setDateTo(todayIso);
              }}
              className={`px-2.5 py-1 rounded border text-[11px] font-medium ${
                dateFrom === quarterStartIso && dateTo === todayIso
                  ? 'bg-[#2E7D32] text-white border-[#2E7D32]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {t('dash.preset.quarter')}
            </button>
            <button
              type="button"
              onClick={() => {
                setDateFrom(yearStartIso);
                setDateTo(todayIso);
              }}
              className={`px-2.5 py-1 rounded border text-[11px] font-medium ${
                dateFrom === yearStartIso && dateTo === todayIso
                  ? 'bg-[#2E7D32] text-white border-[#2E7D32]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {t('dash.preset.year')}
            </button>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-2 py-1 border border-slate-300 rounded font-mono text-[11px] bg-white"
            />
            <span className="text-slate-400">{t('common.to')}</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-2 py-1 border border-slate-300 rounded font-mono text-[11px] bg-white"
            />
            <button
              type="button"
              onClick={() => {
                loadSummary();
                if (activeTab === 'operational') loadOperational();
                if (activeTab === 'intercompany') loadIntercompany();
              }}
              className="p-1.5 border border-slate-300 rounded bg-white hover:bg-slate-50 text-slate-700"
              title={t('dash.reloadTooltip')}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSummary ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-2 print:hidden">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-3 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 ${
              activeTab === 'overview'
                ? 'bg-[#2E7D32] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>{t('dash.tab.overview')}</span>
          </button>
          {availableOpReports.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('operational')}
              className={`px-3 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 ${
                activeTab === 'operational'
                  ? 'bg-[#2E7D32] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>{t('dash.tab.operational')}</span>
            </button>
          )}
          {canViewIntercompany && (
            <button
              type="button"
              onClick={() => setActiveTab('intercompany')}
              className={`px-3 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 ${
                activeTab === 'intercompany'
                  ? 'bg-[#017E84] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>{t('dash.tab.intercompany')}</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('integrity')}
              className={`px-3 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 ${
                activeTab === 'integrity'
                  ? 'bg-slate-800 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t('dash.tab.integrity')}</span>
            </button>
          )}
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-4">
            {summaryErr && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded">
                {summaryErr}
              </div>
            )}

            {loadingSummary && !summary ? (
              <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t('dash.loadingSummary', { code: activeCompany?.code || 'ERP' })}</span>
              </div>
            ) : summary ? (
              <>
                {/* Financial KPIs (only shown when user can view financials) */}
                {summary.canViewFinancials && summary.financials && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <button
                      type="button"
                      onClick={() => jumpSub('invoicing', 'cash_flow')}
                      className="text-left border border-slate-200 hover:border-[#2E7D32] rounded-lg p-3.5 bg-slate-50/70 transition-colors"
                    >
                      <div className="flex items-center justify-between text-[11px] text-slate-600">
                        <span>{t('dash.kpi.cash')}</span>
                        <Landmark className="w-3.5 h-3.5 text-[#2E7D32]" />
                      </div>
                      <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
                        {formatIDR(summary.financials.cashBalance)}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {t('dash.kpi.postedEntries', { count: summary.financials.postedEntriesCount })}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => jumpSub('invoicing', 'aged_receivable')}
                      className="text-left border border-slate-200 hover:border-[#2E7D32] rounded-lg p-3.5 bg-slate-50/70 transition-colors"
                    >
                      <div className="text-[11px] text-slate-600">{t('dash.kpi.ar')}</div>
                      <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
                        {formatIDR(summary.financials.arTotal)}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {summary.financials.arIntercompany > 0
                          ? t('dash.kpi.icAmount', { val: formatIDR(summary.financials.arIntercompany) })
                          : t('dash.kpi.overdue', { count: summary.financials.overdueArCount })}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => jumpSub('invoicing', 'aged_payable')}
                      className="text-left border border-slate-200 hover:border-[#2E7D32] rounded-lg p-3.5 bg-slate-50/70 transition-colors"
                    >
                      <div className="text-[11px] text-slate-600">{t('dash.kpi.ap')}</div>
                      <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
                        {formatIDR(summary.financials.apTotal)}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {summary.financials.apIntercompany > 0
                          ? t('dash.kpi.maklonIcAmount', { val: formatIDR(summary.financials.apIntercompany) })
                          : t('dash.kpi.overdue', { count: summary.financials.overdueApCount })}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => jumpSub('invoicing', 'profit_loss')}
                      className="text-left border border-slate-200 hover:border-[#2E7D32] rounded-lg p-3.5 bg-slate-50/70 transition-colors"
                    >
                      <div className="text-[11px] text-slate-600">{t('dash.kpi.netProfit')}</div>
                      <div
                        className={`text-base font-bold font-mono tabular-nums mt-1 ${
                          summary.financials.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatIDR(summary.financials.netProfit)}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {t('dash.kpi.revenue', { val: formatIDR(summary.financials.revenue) })}
                      </div>
                    </button>
                  </div>
                )}

                {/* Operational Domain Cards (Company-Role Aware) */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Sales & 2-Layer Delivery */}
                  <div className="border border-slate-200 rounded-lg p-4 space-y-2.5 bg-white">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                        <ShoppingCart className="w-3.5 h-3.5 text-[#2E7D32]" />
                        {isTrading ? t('dash.card.salesTrading') : t('dash.card.salesMaklon')}
                      </span>
                      {canAccessMod('sales') && (
                        <button
                          type="button"
                          onClick={() => onSelectApp('sales')}
                          className="text-[11px] text-[#017E84] hover:underline inline-flex items-center gap-0.5"
                        >
                          {t('common.open')} <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <div className="space-y-1 text-[11px] text-slate-600">
                      <div className="flex justify-between">
                        <span>{t('dash.card.soActiveDraft')}</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {t('dash.card.activeDraftVal', {
                            active: summary.sales.activeCount,
                            draft: summary.sales.draftCount,
                          })}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>{t('dash.card.periodSoVal')}</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {formatIDR(summary.sales.periodOrderValue)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>{t('dash.card.deliveryStatus')}</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {summary.sales.pendingDeliveryCount} / {summary.sales.partialDeliveryCount} / {summary.sales.fullDeliveryCount}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>
                          {isTrading ? t('dash.card.sjReadyInv') : t('dash.card.internalDoReadySvc')}
                        </span>
                        <span className="font-mono font-bold text-[#714B67]">
                          {summary.delivery.readyToInvoiceDoCount} DO
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Manufacturing/QC for SHI vs Procurement/Delivery for Trading */}
                  {!isTrading ? (
                    <div className="border border-slate-200 rounded-lg p-4 space-y-2.5 bg-white">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                          <Factory className="w-3.5 h-3.5 text-[#0F766E]" />
                          {t('dash.card.mfgMaklon')}
                        </span>
                        {canAccessMod('manufacturing') && (
                          <button
                            type="button"
                            onClick={() => onSelectApp('manufacturing')}
                            className="text-[11px] text-[#017E84] hover:underline inline-flex items-center gap-0.5"
                          >
                            {t('common.open')} <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="space-y-1 text-[11px] text-slate-600">
                        <div className="flex justify-between">
                          <span>{t('dash.card.moRunningWait')}</span>
                          <span className="font-mono font-semibold text-slate-900">
                            {t('dash.card.moShortageVal', {
                              active: summary.manufacturing.activeCount,
                              wait: summary.manufacturing.waitingMaterialCount,
                            })}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>{t('dash.card.pickingFgQueue')}</span>
                          <span className="font-mono font-semibold text-slate-900">
                            {summary.manufacturing.pickingPendingCount} / {summary.manufacturing.fgTransferPendingCount}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>{t('dash.card.qcWaitGrQuarantine')}</span>
                          <span className="font-mono font-semibold text-amber-700">
                            {summary.quality.qcPendingCount} QC · {summary.quality.grQuarantineCount} GR
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>{t('dash.card.rejectVendorReturn')}</span>
                          <span className="font-mono font-semibold text-rose-700">
                            {summary.quality.rejectOpenCount} / {summary.quality.vendorReturnOpenCount}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-lg p-4 space-y-2.5 bg-white">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 text-[#0F766E]" />
                          {t('dash.card.procTrading')}
                        </span>
                        {canAccessMod('purchase') && (
                          <button
                            type="button"
                            onClick={() => onSelectApp('purchase')}
                            className="text-[11px] text-[#017E84] hover:underline inline-flex items-center gap-0.5"
                          >
                            {t('common.open')} <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="space-y-1 text-[11px] text-slate-600">
                        <div className="flex justify-between">
                          <span>{t('dash.card.poPrShortage')}</span>
                          <span className="font-mono font-semibold text-slate-900">
                            {summary.procurement.poOpenCount} PO · {summary.procurement.prPendingCount} PR
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>{t('dash.card.totalPoVal')}</span>
                          <span className="font-mono font-semibold text-slate-900">
                            {formatIDR(summary.procurement.poTotalValue)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>{t('dash.card.intDoDone')}</span>
                          <span className="font-mono font-semibold text-slate-900">
                            {summary.delivery.internalDoDoneCount} (pending {summary.delivery.internalDoPendingCount})
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>{t('dash.card.sjStages')}</span>
                          <span className="font-mono font-semibold text-emerald-700">
                            {summary.delivery.customerDoPreparingCount} / {summary.delivery.customerDoTransitCount} / {summary.delivery.customerDoDeliveredCount}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Inventory & Valuation (Owner vs Physical) */}
                  <div className="border border-slate-200 rounded-lg p-4 space-y-2.5 bg-white">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-amber-600" />
                        {t('dash.card.inventory', { code: activeCompany?.code || 'ERP' })}
                      </span>
                      {canAccessMod('inventory') && (
                        <button
                          type="button"
                          onClick={() => onSelectApp('inventory')}
                          className="text-[11px] text-[#017E84] hover:underline inline-flex items-center gap-0.5"
                        >
                          {t('common.open')} <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <div className="space-y-1 text-[11px] text-slate-600">
                      <div className="flex justify-between">
                        <span>{t('dash.card.ownedFgRm')}</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {formatQty(summary.inventory.ownedFgQty)} / {formatQty(summary.inventory.ownedRmQty)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>{t('dash.card.ownedValuation')}</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {formatIDR(summary.inventory.ownedValuationIdr)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>{t('dash.card.quarantineReject')}</span>
                        <span className="font-mono font-semibold text-amber-700">
                          {formatQty(summary.inventory.physicalQuarantineQty)} / {formatQty(summary.inventory.physicalRejectQty)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>{t('dash.card.activeLotsExpiry')}</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {summary.inventory.activeLotCount} ({summary.inventory.nearExpiryLots} H-60)
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Action Queue Bar */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[11px] font-semibold text-slate-600 mr-1">{t('dash.op.quickQueue')}</span>
                  {summary.delivery.readyToInvoiceDoCount > 0 && canAccessMod('invoicing') && (
                    <button
                      type="button"
                      onClick={() => jumpSub('invoicing', 'customer_invoices')}
                      className="px-2.5 py-1 rounded bg-purple-50 hover:bg-purple-100 text-[#714B67] border border-purple-200 font-semibold"
                    >
                      {t('dash.op.doReadyInv', { count: summary.delivery.readyToInvoiceDoCount })}
                    </button>
                  )}
                  {!isTrading && summary.quality.qcPendingCount > 0 && canAccessMod('quality') && (
                    <button
                      type="button"
                      onClick={() => jumpSub('quality', 'incoming_qc')}
                      className="px-2.5 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-semibold"
                    >
                      {t('dash.op.qcWait', { count: summary.quality.qcPendingCount })}
                    </button>
                  )}
                  {!isTrading && summary.manufacturing.pickingPendingCount > 0 && canAccessMod('inventory') && (
                    <button
                      type="button"
                      onClick={() => jumpSub('inventory', 'picking_fg')}
                      className="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold"
                    >
                      {t('dash.op.pickingWait', { count: summary.manufacturing.pickingPendingCount })}
                    </button>
                  )}
                  {summary.procurement.prPendingCount > 0 && canAccessMod('purchase') && (
                    <button
                      type="button"
                      onClick={() => jumpSub('purchase', 'pr_shortage')}
                      className="px-2.5 py-1 rounded bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 font-semibold"
                    >
                      {t('dash.op.prWait', { count: summary.procurement.prPendingCount })}
                    </button>
                  )}
                  {summary.financials && summary.financials.unjournaledPostedCount > 0 && canAccessMod('invoicing') && (
                    <button
                      type="button"
                      onClick={() => jumpSub('invoicing', 'dashboard')}
                      className="px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-semibold"
                    >
                      {t('dash.op.glWait', { count: summary.financials.unjournaledPostedCount })}
                    </button>
                  )}
                </div>
              </>
            ) : null}
          </div>
        )}

        {/* TAB 2: OPERATIONAL REPORT HUB */}
        {activeTab === 'operational' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
              <div className="flex flex-wrap items-center gap-1.5">
                {availableOpReports.map((rep) => (
                  <button
                    key={rep.key}
                    type="button"
                    onClick={() => setOpReportType(rep.key)}
                    className={`px-2.5 py-1 rounded border text-[11px] font-semibold ${
                      opReportType === rep.key
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {rep.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!opReportData}
                  onClick={handleExportOperationalCsv}
                  className="px-2.5 py-1 border border-slate-300 rounded bg-white hover:bg-slate-50 font-medium inline-flex items-center gap-1 text-slate-700 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('common.exportCsv')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-2.5 py-1 border border-slate-300 rounded bg-white hover:bg-slate-50 font-medium inline-flex items-center gap-1 text-slate-700"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t('dash.op.printPdf')}</span>
                </button>
              </div>
            </div>

            {opErr && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded">
                {opErr}
              </div>
            )}

            {loadingOp ? (
              <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t('dash.op.compiling', { code: activeCompany?.code || 'ERP' })}</span>
              </div>
            ) : opReportData ? (
              <div className="overflow-x-auto border border-slate-200 rounded">
                {opReportType === 'sales_summary' && (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-3">No. SO</th>
                        <th className="py-2 px-3">{t('common.date')}</th>
                        <th className="py-2 px-3">{t('menu.acc.customers')}</th>
                        <th className="py-2 px-3">{t('common.status')}</th>
                        <th className="py-2 px-3 text-right">Order</th>
                        <th className="py-2 px-3 text-right">Delivered</th>
                        <th className="py-2 px-3 text-right">Invoiced</th>
                        <th className="py-2 px-3 text-right">{t('common.total')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {((opReportData.rows as Array<Record<string, unknown>>) || []).map((r) => (
                        <tr key={String(r.id)}>
                          <td className="py-2 px-3 font-mono font-semibold text-[#017E84]">
                            {String(r.orderNumber)}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600">{formatDate(String(r.orderDate || ''))}</td>
                          <td className="py-2 px-3 text-slate-900">{String(r.customerName)}</td>
                          <td className="py-2 px-3 text-[11px]">
                            {String(r.state)} · {String(r.deliveryStatus)} / {String(r.invoiceStatus)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">{formatQty(Number(r.qtyOrdered || 0))}</td>
                          <td className="py-2 px-3 text-right font-mono">{formatQty(Number(r.qtyDelivered || 0))}</td>
                          <td className="py-2 px-3 text-right font-mono">{formatQty(Number(r.qtyInvoiced || 0))}</td>
                          <td className="py-2 px-3 text-right font-mono font-semibold">
                            {formatIDR(Number(r.totalAmount || 0))}
                          </td>
                        </tr>
                      ))}
                      {((opReportData.rows as unknown[]) || []).length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-500">
                            Belum ada Sales Order pada periode ini.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}

                {opReportType === 'purchase_summary' && (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-3">No. PO</th>
                        <th className="py-2 px-3">Lingkup</th>
                        <th className="py-2 px-3">Supplier</th>
                        <th className="py-2 px-3">Tanggal</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3 text-right">Qty</th>
                        <th className="py-2 px-3 text-right">Total Nilai</th>
                        <th className="py-2 px-3 text-right">GR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {((opReportData.rows as Array<Record<string, unknown>>) || []).map((r) => (
                        <tr key={String(r.id)}>
                          <td className="py-2 px-3 font-mono font-semibold text-[#017E84]">
                            {String(r.poNumber)}
                          </td>
                          <td className="py-2 px-3 text-[11px] text-slate-600">{String(r.poScope)}</td>
                          <td className="py-2 px-3 text-slate-900">{String(r.supplierName)}</td>
                          <td className="py-2 px-3 font-mono text-slate-600">{formatDate(String(r.expectedDate || ''))}</td>
                          <td className="py-2 px-3 uppercase font-mono">{String(r.state)}</td>
                          <td className="py-2 px-3 text-right font-mono">{formatQty(Number(r.qty || 0))}</td>
                          <td className="py-2 px-3 text-right font-mono font-semibold">
                            {formatIDR(Number(r.totalCost || 0))}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">{Number(r.grCount || 0)}</td>
                        </tr>
                      ))}
                      {((opReportData.rows as unknown[]) || []).length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-500">
                            Belum ada Purchase Order pada periode ini.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}

                {opReportType === 'manufacturing_summary' && (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-3">No. MO / Batch</th>
                        <th className="py-2 px-3">{t('menu.sales.products')}</th>
                        <th className="py-2 px-3">{t('common.status')}</th>
                        <th className="py-2 px-3 text-right">Target</th>
                        <th className="py-2 px-3 text-right">Aktual</th>
                        <th className="py-2 px-3 text-right">Reject / Waste</th>
                        <th className="py-2 px-3 text-right">Yield</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {((opReportData.rows as Array<Record<string, unknown>>) || []).map((r) => (
                        <tr key={String(r.id)}>
                          <td className="py-2 px-3 font-mono font-semibold text-[#017E84]">
                            {String(r.moNumber)} · {String(r.batchLotNumber)}
                          </td>
                          <td className="py-2 px-3 text-slate-900">{String(r.productName)}</td>
                          <td className="py-2 px-3 text-[11px]">
                            {String(r.stage)} ({String(r.materialStatus)})
                          </td>
                          <td className="py-2 px-3 text-right font-mono">{formatQty(Number(r.qtyToProduce || 0))}</td>
                          <td className="py-2 px-3 text-right font-mono">{formatQty(Number(r.qtyProduced || 0))}</td>
                          <td className="py-2 px-3 text-right font-mono text-rose-700">
                            {formatQty(Number(r.rejectQty || 0))} / {formatQty(Number(r.wasteQty || 0))}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-semibold">
                            {formatPercent(Number(r.yieldPercent || 0), 1)}
                          </td>
                        </tr>
                      ))}
                      {((opReportData.rows as unknown[]) || []).length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-500">
                            Belum ada Manufacturing Order pada periode ini.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}

                {opReportType === 'inventory_valuation' && (
                  <div className="space-y-2">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex justify-between items-center font-semibold">
                      <span>Valuasi Lot Persediaan Pemilik ({activeCompany?.code}) — Titipan Klien Rp 0</span>
                      <span className="font-mono text-slate-900">
                        Total: {formatIDR(Number(opReportData.totalValuationIdr || 0))}
                      </span>
                    </div>
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                          <th className="py-2 px-3">Lot</th>
                          <th className="py-2 px-3">Produk</th>
                          <th className="py-2 px-3">Lokasi &amp; Status</th>
                          <th className="py-2 px-3">Pemilik</th>
                          <th className="py-2 px-3 text-right">On Hand</th>
                          <th className="py-2 px-3 text-right">Reserved</th>
                          <th className="py-2 px-3 text-right">Valuasi IDR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {((opReportData.rows as Array<Record<string, unknown>>) || []).map((r) => (
                          <tr key={String(r.id)}>
                            <td className="py-2 px-3 font-mono text-[#017E84]">{String(r.lotNumber)}</td>
                            <td className="py-2 px-3 text-slate-900">{String(r.productName)}</td>
                            <td className="py-2 px-3 font-mono text-[11px]">
                              {String(r.warehouseLocation)} ({String(r.stockStatus)})
                            </td>
                            <td className="py-2 px-3 text-[11px]">
                              {String(r.ownership) === 'client_consigned'
                                ? 'Titipan Klien (Rp 0)'
                                : String(r.ownerCompanyCode || '-')}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">
                              {formatQty(Number(r.qtyOnHand || 0))} {String(r.uom || '')}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">
                              {formatQty(Number(r.qtyReserved || 0))}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-semibold">
                              {formatIDR(Number(r.valuationIdr || 0))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {opReportType === 'qc_summary' && (
                  <div className="p-4 space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {((opReportData.byDecision as Array<Record<string, unknown>>) || []).map((d) => (
                        <div key={String(d.decision)} className="border border-slate-200 rounded p-3 bg-slate-50">
                          <div className="text-[11px] font-semibold uppercase text-slate-600">
                            {String(d.decision)}
                          </div>
                          <div className="text-sm font-bold font-mono text-slate-900 mt-1">
                            {Number(d.inspectionCount || 0)} inspeksi
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Pass {formatQty(Number(d.qtyPassed || 0))} · Reject {formatQty(Number(d.qtyRejected || 0))}
                          </div>
                        </div>
                      ))}
                    </div>
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                          <th className="py-2 px-3">No. Reject</th>
                          <th className="py-2 px-3">Produk</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3 text-right">Reject</th>
                          <th className="py-2 px-3 text-right">Retur</th>
                          <th className="py-2 px-3 text-right">Sisa</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {((opReportData.rejects as Array<Record<string, unknown>>) || []).map((r) => (
                          <tr key={String(r.id)}>
                            <td className="py-2 px-3 font-mono font-semibold text-rose-700">
                              {String(r.rejectNumber)}
                            </td>
                            <td className="py-2 px-3 text-slate-900">{String(r.productName)}</td>
                            <td className="py-2 px-3 text-[11px]">{String(r.status)}</td>
                            <td className="py-2 px-3 text-right font-mono">{formatQty(Number(r.qtyRejected || 0))}</td>
                            <td className="py-2 px-3 text-right font-mono">{formatQty(Number(r.qtyReturned || 0))}</td>
                            <td className="py-2 px-3 text-right font-mono font-semibold">{formatQty(Number(r.qtyRemaining || 0))}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {opReportType === 'delivery_summary' && (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-3">Internal Warehouse DO (SHI)</th>
                        <th className="py-2 px-3">SO &amp; Customer</th>
                        <th className="py-2 px-3 text-right">Qty Rencana / Aktual</th>
                        <th className="py-2 px-3">Stok FG</th>
                        <th className="py-2 px-3">Surat Jalan Trading (Customer DO)</th>
                        <th className="py-2 px-3">Dampak Stok SJ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {((opReportData.rows as Array<Record<string, unknown>>) || []).map((r) => (
                        <tr key={String(r.internalDoId)}>
                          <td className="py-2 px-3 font-mono font-semibold text-[#017E84]">
                            {String(r.doNumber)} ({String(r.doStatus)})
                          </td>
                          <td className="py-2 px-3">
                            <span className="font-mono">{String(r.soNumber)}</span> · {String(r.customerName)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            {formatQty(Number(r.totalQtyPlanned || 0))} / {formatQty(Number(r.totalQtyIssued || 0))}
                          </td>
                          <td className="py-2 px-3">
                            {r.stockDeducted ? (
                              <span className="text-emerald-700 font-semibold">Potong 1x</span>
                            ) : (
                              <span className="text-amber-700">Belum</span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono">
                            {r.customerDoNumber
                              ? `${String(r.customerDoNumber)} (${String(r.customerDoStatus)})`
                              : 'Belum terbit'}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-600">
                            {String(r.customerDoStockImpact || 'none')}
                          </td>
                        </tr>
                      ))}
                      {((opReportData.rows as unknown[]) || []).length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-500">
                            Belum ada dokumen DO 2-Layer pada periode ini.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            ) : null}
          </div>
        )}

        {/* TAB 3: INTERCOMPANY REPORT */}
        {activeTab === 'intercompany' && (
          <div className="space-y-4">
            {icErr && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded">
                {icErr}
              </div>
            )}
            {loadingIc ? (
              <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t('dash.ic.loading')}</span>
              </div>
            ) : icData ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded px-3.5 py-2.5">
                  <span className="text-[11px] text-slate-700">
                    {icData.crossCompanyAuthorized
                      ? t('dash.ic.crossAuth')
                      : t('dash.ic.isolated')}
                  </span>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-2.5 py-1 border border-slate-300 rounded bg-white hover:bg-slate-50 font-medium inline-flex items-center gap-1 text-slate-700 print:hidden"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t('common.print')}</span>
                  </button>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-3">{t('dash.col.internalDo1x')}</th>
                        <th className="py-2 px-3">{t('dash.col.soShiTrd')}</th>
                        <th className="py-2 px-3">{t('dash.col.custDoTrd')}</th>
                        <th className="py-2 px-3">{t('dash.col.shiSvcInv')}</th>
                        <th className="py-2 px-3">{t('dash.col.trdSalesInv')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {((icData.chainTraces as Array<Record<string, unknown>>) || []).map((tRow) => (
                        <tr key={String(tRow.internalDoId)}>
                          <td className="py-2 px-3 font-mono font-semibold text-[#017E84]">
                            {String(tRow.doNumber)}
                            <div className="text-[10px] text-slate-500">
                              {String(tRow.doStatus)} ·{' '}
                              {tRow.stockDeducted ? t('dash.ic.stockDeducted') : t('dash.ic.pending')}
                            </div>
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px]">
                            <div>SHI: {String(tRow.shiSoNumber || '[Tersamar]')}</div>
                            <div className="text-slate-500">
                              TRD: {String(tRow.tradingSoNumber || tRow.tradingPoRef || '-')}
                            </div>
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px]">
                            {tRow.customerDoNumber
                              ? `${String(tRow.customerDoNumber)} (${String(tRow.customerDoStatus)})`
                              : '-'}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px]">
                            {tRow.shiServiceInvNumber ? (
                              <>
                                <div className="font-semibold text-emerald-700">
                                  {String(tRow.shiServiceInvNumber)} ({String(tRow.shiServiceInvState)})
                                </div>
                                <div>
                                  {formatIDR(Number(tRow.shiServiceInvAmount || 0))} ·{' '}
                                  {t('dash.ic.residual')}{' '}
                                  {formatIDR(Number(tRow.shiServiceInvResidual || 0))}
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-400">
                                {tRow.counterpartyRedacted && isTrading
                                  ? '[Internal SHI]'
                                  : t('dash.ic.notIssued')}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px]">
                            {tRow.tradingSalesInvNumber ? (
                              <>
                                <div className="font-semibold text-[#714B67]">
                                  {String(tRow.tradingSalesInvNumber)} ({String(tRow.tradingSalesInvState)})
                                </div>
                                <div>
                                  {formatIDR(Number(tRow.tradingSalesInvAmount || 0))} ·{' '}
                                  {t('dash.ic.residual')}{' '}
                                  {formatIDR(Number(tRow.tradingSalesInvResidual || 0))}
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-400">
                                {tRow.counterpartyRedacted && !isTrading
                                  ? '[Internal Trading]'
                                  : t('dash.ic.notIssued')}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {((icData.chainTraces as unknown[]) || []).length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-500">
                            {t('dash.ic.empty')}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* TAB 4: ADMIN DATA INTEGRITY CHECK */}
        {activeTab === 'integrity' && isAdmin && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded p-3.5">
              <div>
                <div className="font-bold text-slate-900">
                  {t('dash.integrity.title', { code: activeCompany?.code || 'ERP' })}
                </div>
                <div className="text-[11px] text-slate-500">
                  {t('dash.integrity.subtitle')}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={loadingIntegrity}
                  onClick={loadIntegrity}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded font-medium inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingIntegrity ? 'animate-spin' : ''}`} />
                  <span>{t('dash.integrity.recheck')}</span>
                </button>
                {integrityReport && integrityReport.repairableIssues > 0 && onRepairIntegrityCheck && (
                  <button
                    type="button"
                    disabled={repairingIntegrity}
                    onClick={handleRepairIntegrity}
                    className="px-3 py-1.5 bg-[#2E7D32] hover:bg-[#236327] text-white rounded font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {repairingIntegrity ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wrench className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {t('dash.integrity.repair', { count: integrityReport.repairableIssues })}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {integrityMsg && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 rounded">
                {integrityMsg}
              </div>
            )}

            {loadingIntegrity && !integrityReport ? (
              <div className="py-8 flex items-center justify-center gap-2 text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t('dash.integrity.running')}</span>
              </div>
            ) : integrityReport ? (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded">
                {integrityReport.checks.map((chk) => (
                  <div key={chk.key} className="p-3.5 flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      {chk.severity === 'ok' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      ) : (
                        <AlertTriangle
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            chk.severity === 'error' ? 'text-rose-600' : 'text-amber-600'
                          }`}
                        />
                      )}
                      <div>
                        <div className="font-semibold text-slate-900">{chk.label}</div>
                        <div className="text-[11px] text-slate-600 mt-0.5">{chk.detail}</div>
                        {chk.sampleRefs.length > 0 && (
                          <div className="text-[11px] font-mono text-slate-500 mt-1">
                            {t('dash.integrity.sample')} {chk.sampleRefs.join(', ')}
                          </div>
                        )}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${
                        chk.severity === 'ok'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : chk.severity === 'error'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {chk.issueCount === 0
                        ? 'OK'
                        : t('dash.integrity.issuesFound', { count: chk.issueCount })}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
