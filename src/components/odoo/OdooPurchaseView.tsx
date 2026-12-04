import { useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  FileText,
  LayoutGrid,
  List,
  MoreVertical,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { ErpWorkspace, PurchaseOrder } from '../../types/erp';
import { CMR_STATE_LABEL, formatIDR, formatQty, PO_STATE_LABEL } from '../../lib/format';
import { OdooAppKey } from './OdooAppSwitcher';
import { OdooPurchaseFormSheet, PurchaseOrderPayload } from './OdooPurchaseFormSheet';
import { OdooProductFormSheet, ProductFormPayload } from './OdooProductFormSheet';

export type PurchaseSubMenu =
  | 'rfq'
  | 'po'
  | 'vendors'
  | 'cmr'
  | 'products'
  | 'reporting'
  | 'config_settings'
  | 'config_pricelists'
  | 'config_categories';

interface OdooPurchaseViewProps {
  data: ErpWorkspace;
  subMenu: PurchaseSubMenu;
  busyId: string | null;
  onChangeSubMenu: (sub: PurchaseSubMenu) => void;
  onCreatePo: (payload: PurchaseOrderPayload) => Promise<number | void>;
  onUpdatePo: (poId: number, payload: PurchaseOrderPayload) => Promise<void>;
  onUpdatePoState: (poId: number, state: string) => Promise<void>;
  onReceivePo: (poId: number) => Promise<void>;
  onOpenReceiveCmr: (receiptId: number) => void;
  onCreateProduct: (payload: ProductFormPayload) => Promise<number | void>;
  onUpdateProduct: (productId: number, payload: ProductFormPayload) => Promise<void>;
  onOpenNewPartner: () => void;
  onJumpToApp: (app: OdooAppKey) => void;
}

const PO_COLUMNS = [
  { key: 'rfq', label: 'PPw' },
  { key: 'sent', label: 'PPw Dikirim' },
  { key: 'ordered', label: 'Order Pembelian' },
  { key: 'received', label: 'Diterima' },
];

export function OdooPurchaseView({
  data,
  subMenu,
  busyId,
  onChangeSubMenu,
  onCreatePo,
  onUpdatePo,
  onUpdatePoState,
  onReceivePo,
  onOpenReceiveCmr,
  onCreateProduct,
  onUpdateProduct,
  onOpenNewPartner,
  onJumpToApp,
}: OdooPurchaseViewProps) {
  const [viewMode, setViewMode] = useState<'list' | 'kanban' | 'form'>('list');
  const [selectedPoId, setSelectedPoId] = useState<number | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [productFormMode, setProductFormMode] = useState<'list' | 'new' | 'edit'>('list');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [kpiFilter, setKpiFilter] = useState<
    'all' | 'rfq' | 'sent' | 'late_rfq' | 'unacked' | 'late_receipt'
  >('all');

  // Column configurator
  const [showColMenu, setShowColMenu] = useState(false);
  const [showBuyerCol, setShowBuyerCol] = useState(true);
  const [showDeadlineCol, setShowDeadlineCol] = useState(true);
  const [showActivityCol, setShowActivityCol] = useState(true);

  // Upload RFQ modal
  const [showUploadModal, setShowUploadModal] = useState(false);

  // Config local settings
  const [autoLockOrder, setAutoLockOrder] = useState(false);
  const [threeWayMatch, setThreeWayMatch] = useState(true);

  useEffect(() => {
    setViewMode('list');
    setSelectedPoId(null);
    setIsCreatingNew(false);
    setProductFormMode('list');
    setSelectedProductId(null);
    setKpiFilter('all');
    setSearch('');
  }, [subMenu]);

  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const moMap = new Map(data.manufacturingOrders.map((m) => [m.id, m]));
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const buyerName = data.user.displayName || data.user.email || 'Pembeli';
  const buyerInitial = buyerName.charAt(0).toUpperCase();
  const todayIso = new Date().toISOString().slice(0, 10);

  // KPI Counters matching Odoo Purchase screenshots
  const countBaru = data.purchaseOrders.filter((p) => p.state === 'rfq').length;
  const countSent = data.purchaseOrders.filter((p) => p.state === 'sent').length;
  const countLateRfq = data.purchaseOrders.filter(
    (p) => (p.state === 'rfq' || p.state === 'sent') && p.expectedDate < todayIso
  ).length;
  const countUnacked = data.purchaseOrders.filter((p) => p.state === 'ordered').length;
  const countLateReceipt = data.purchaseOrders.filter(
    (p) => p.state === 'ordered' && p.expectedDate < todayIso
  ).length;

  const totalConfirmedOrDone = data.purchaseOrders.filter(
    (p) => p.state === 'ordered' || p.state === 'received'
  );
  const onTimeCount = totalConfirmedOrDone.filter(
    (p) => p.state === 'received' || p.expectedDate >= todayIso
  ).length;
  const otdPercent =
    totalConfirmedOrDone.length > 0
      ? Math.round((onTimeCount / totalConfirmedOrDone.length) * 100)
      : 100;

  const filteredPos = data.purchaseOrders.filter((po) => {
    if (subMenu === 'po' && po.state !== 'ordered' && po.state !== 'received') {
      return false;
    }

    if (kpiFilter === 'rfq' && po.state !== 'rfq') return false;
    if (kpiFilter === 'sent' && po.state !== 'sent') return false;
    if (
      kpiFilter === 'late_rfq' &&
      !((po.state === 'rfq' || po.state === 'sent') && po.expectedDate < todayIso)
    ) {
      return false;
    }
    if (kpiFilter === 'unacked' && po.state !== 'ordered') return false;
    if (kpiFilter === 'late_receipt' && !(po.state === 'ordered' && po.expectedDate < todayIso)) {
      return false;
    }

    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const vendorName = partnerMap.get(po.supplierId)?.name.toLowerCase() || '';
    const prodName = productMap.get(po.productId)?.name.toLowerCase() || '';
    const moNum = po.sourceMoId ? moMap.get(po.sourceMoId)?.moNumber.toLowerCase() || '' : '';
    return (
      po.poNumber.toLowerCase().includes(q) ||
      vendorName.includes(q) ||
      prodName.includes(q) ||
      moNum.includes(q)
    );
  });

  const vendors = data.partners.filter((p) => {
    if (p.partnerType !== 'supplier' && p.partnerType !== 'both') return false;
    if (!search.trim()) return true;
    return p.name.toLowerCase().includes(search.toLowerCase());
  });

  const purchaseProducts = data.products.filter((p) => {
    if (p.category === 'finished_good') return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
  });

  const selectedPo: PurchaseOrder | null =
    selectedPoId !== null
      ? data.purchaseOrders.find((p) => p.id === selectedPoId) || null
      : null;

  const currentIdx = selectedPo
    ? data.purchaseOrders.findIndex((p) => p.id === selectedPo.id)
    : -1;

  const subTitleMap: Record<PurchaseSubMenu, string> = {
    rfq: 'Permintaan Penawaran',
    po: 'Order Pembelian',
    vendors: 'Vendor',
    cmr: 'Titipan Bahan Klien',
    products: 'Produk Pembelian',
    reporting: 'Analisis Pembelian',
    config_settings: 'Pengaturan Purchase',
    config_pricelists: 'Daftar Harga Vendor',
    config_categories: 'Kategori Produk',
  };

  const isOrderMenu = subMenu === 'rfq' || subMenu === 'po';

  const openFormForPo = (po: PurchaseOrder) => {
    setIsCreatingNew(false);
    setSelectedPoId(po.id);
    setViewMode('form');
  };

  const openNewRfq = () => {
    setSelectedPoId(null);
    setIsCreatingNew(true);
    if (!isOrderMenu) {
      onChangeSubMenu('rfq');
    }
    setViewMode('form');
  };

  const totalSpend = data.purchaseOrders
    .filter((p) => p.state !== 'cancelled')
    .reduce((s, p) => s + p.totalCost, 0);

  if (subMenu === 'products' && productFormMode !== 'list') {
    const selectedProduct =
      selectedProductId !== null ? productMap.get(selectedProductId) || null : null;
    return (
      <OdooProductFormSheet
        data={data}
        selectedProduct={productFormMode === 'edit' ? selectedProduct : null}
        isNew={productFormMode === 'new'}
        busyId={busyId}
        defaultCategory="raw_material"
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
      {/* Control Panel matching Odoo Purchase Screenshots */}
      <div className="bg-white/92 backdrop-blur-xs border-b border-[#2E7D32]/15 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(isOrderMenu || subMenu === 'products' || subMenu === 'vendors') && (
            <button
              onClick={() => {
                if (subMenu === 'products') {
                  setSelectedProductId(null);
                  setProductFormMode('new');
                } else if (subMenu === 'vendors') onOpenNewPartner();
                else openNewRfq();
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'form'
                  ? 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                  : 'text-white'
              }`}
              style={viewMode === 'form' ? undefined : { backgroundColor: accentColor }}
            >
              Baru
            </button>
          )}

          {isOrderMenu && viewMode !== 'form' && (
            <button
              onClick={() => setShowUploadModal(true)}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Unggah
            </button>
          )}

          {viewMode === 'form' && isOrderMenu ? (
            <div className="leading-tight ml-1">
              <button
                onClick={() => {
                  setViewMode('list');
                  setSelectedPoId(null);
                  setIsCreatingNew(false);
                }}
                className="text-[11px] font-medium text-[#017E84] hover:underline block"
              >
                {subTitleMap[subMenu]}
              </button>
              <div className="text-xs font-semibold text-slate-900 font-mono">
                {isCreatingNew ? 'Baru' : selectedPo?.poNumber}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1 ml-1">
              <h1 className="text-sm font-medium text-slate-800 whitespace-nowrap">
                {subTitleMap[subMenu]}
              </h1>
              <MoreVertical className="w-3.5 h-3.5 text-slate-400" />
            </div>
          )}
        </div>

        {/* Centered Search Bar */}
        {viewMode !== 'form' && subMenu !== 'reporting' && !subMenu.startsWith('config_') && (
          <div className="flex-1 max-w-md mx-auto flex items-center gap-2 px-3.5 py-1 border border-slate-300 rounded-full bg-white focus-within:border-[#2E7D32]">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            {kpiFilter !== 'all' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#2E7D32]/12 text-[#2E7D32] rounded whitespace-nowrap shrink-0">
                {kpiFilter === 'rfq'
                  ? 'Baru'
                  : kpiFilter === 'sent'
                    ? 'PPw Dikirim'
                    : kpiFilter === 'late_rfq'
                      ? 'PPw Terlambat'
                      : kpiFilter === 'unacked'
                        ? 'Tidak Diakui'
                        : 'Penerimaan Terlambat'}
                <button onClick={() => setKpiFilter('all')} className="hover:text-slate-900">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ..."
              className="w-full text-xs bg-transparent focus:outline-none"
            />
          </div>
        )}

        {/* Right View Switcher matching Odoo Purchase toolbar */}
        {isOrderMenu && viewMode !== 'form' && (
          <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white shrink-0">
            <button
              onClick={() => setViewMode('list')}
              title="Daftar"
              className={`p-1.5 ${
                viewMode === 'list' ? 'bg-slate-200 text-slate-900' : 'text-slate-500 hover:bg-slate-50'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('kanban')}
              title="Kanban"
              className={`p-1.5 border-l border-slate-300 ${
                viewMode === 'kanban'
                  ? 'bg-slate-200 text-slate-900'
                  : 'text-slate-500 hover:bg-slate-50'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onChangeSubMenu('config_pricelists')}
              title="Daftar Harga Vendor"
              className="p-1.5 border-l border-slate-300 text-slate-500 hover:bg-slate-50"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onChangeSubMenu('reporting')}
              title="Analisis Pembelian"
              className="p-1.5 border-l border-slate-300 text-slate-500 hover:bg-slate-50"
            >
              <BarChart3 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              title="Jadwal Order"
              className="p-1.5 border-l border-slate-300 text-slate-500 hover:bg-slate-50"
            >
              <Calendar className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onChangeSubMenu('cmr')}
              title="Titipan Bahan Klien"
              className="p-1.5 border-l border-slate-300 text-slate-500 hover:bg-slate-50"
            >
              <Clock className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {isOrderMenu && viewMode === 'form' && !isCreatingNew && selectedPo && (
          <div className="flex items-center gap-2 text-xs text-slate-600 shrink-0">
            <span className="font-mono tabular-nums">
              {currentIdx + 1} / {data.purchaseOrders.length}
            </span>
            <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white">
              <button
                disabled={currentIdx <= 0}
                onClick={() => {
                  if (currentIdx > 0) setSelectedPoId(data.purchaseOrders[currentIdx - 1].id);
                }}
                className="p-1.5 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                disabled={currentIdx < 0 || currentIdx >= data.purchaseOrders.length - 1}
                onClick={() => {
                  if (currentIdx < data.purchaseOrders.length - 1) {
                    setSelectedPoId(data.purchaseOrders[currentIdx + 1].id);
                  }
                }}
                className="p-1.5 border-l border-slate-300 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* BODY */}
      <div className="flex-1">
        {/* 1. PERMINTAAN PENAWARAN & ORDER PEMBELIAN */}
        {isOrderMenu && (
          <>
            {viewMode === 'list' && (
              <div className="bg-transparent min-h-[calc(100vh-96px)] flex flex-col">
                {/* 5 Left KPI Cards + 2 Right KPI Cards matching exact Odoo Purchase screenshots */}
                <div className="px-4 sm:px-5 py-3 border-b border-[#2E7D32]/12 flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white/85 backdrop-blur-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 flex-1">
                    <button
                      onClick={() => setKpiFilter(kpiFilter === 'rfq' ? 'all' : 'rfq')}
                      className={`px-4 py-2.5 rounded border text-center transition-colors ${
                        kpiFilter === 'rfq'
                          ? 'bg-[#2E7D32]/15 border-[#2E7D32]'
                          : 'bg-[#E5ECE6]/85 border-[#2E7D32]/15 hover:bg-[#DAE7DC]'
                      }`}
                    >
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-800">
                        {countBaru}
                      </div>
                      <div className="text-[11px] font-medium text-slate-700 mt-0.5">Baru</div>
                    </button>

                    <button
                      onClick={() => setKpiFilter(kpiFilter === 'sent' ? 'all' : 'sent')}
                      className={`px-4 py-2.5 rounded border text-center transition-colors ${
                        kpiFilter === 'sent'
                          ? 'bg-[#2E7D32]/15 border-[#2E7D32]'
                          : 'bg-[#E5ECE6]/85 border-[#2E7D32]/15 hover:bg-[#DAE7DC]'
                      }`}
                    >
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-800">
                        {countSent}
                      </div>
                      <div className="text-[11px] font-medium text-slate-700 mt-0.5">
                        PPw Dikirim
                      </div>
                    </button>

                    <button
                      onClick={() =>
                        setKpiFilter(kpiFilter === 'late_rfq' ? 'all' : 'late_rfq')
                      }
                      className={`px-4 py-2.5 rounded border text-center transition-colors ${
                        kpiFilter === 'late_rfq'
                          ? 'bg-rose-100 border-rose-400'
                          : 'bg-[#E5ECE6]/85 border-[#2E7D32]/15 hover:bg-[#DAE7DC]'
                      }`}
                    >
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-800">
                        {countLateRfq}
                      </div>
                      <div className="text-[11px] font-medium text-slate-700 mt-0.5">
                        PPw Terlambat
                      </div>
                    </button>

                    <button
                      onClick={() => setKpiFilter(kpiFilter === 'unacked' ? 'all' : 'unacked')}
                      className={`px-4 py-2.5 rounded border text-center transition-colors ${
                        kpiFilter === 'unacked'
                          ? 'bg-[#2E7D32]/15 border-[#2E7D32]'
                          : 'bg-[#E5ECE6]/85 border-[#2E7D32]/15 hover:bg-[#DAE7DC]'
                      }`}
                    >
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-800">
                        {countUnacked}
                      </div>
                      <div className="text-[11px] font-medium text-slate-700 mt-0.5">
                        Tidak Diakui
                      </div>
                    </button>

                    <button
                      onClick={() =>
                        setKpiFilter(kpiFilter === 'late_receipt' ? 'all' : 'late_receipt')
                      }
                      className={`px-4 py-2.5 rounded border text-center transition-colors ${
                        kpiFilter === 'late_receipt'
                          ? 'bg-rose-100 border-rose-400'
                          : 'bg-[#D6D9DF]/70 border-slate-300/70 hover:bg-[#D6D9DF]'
                      }`}
                    >
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-800">
                        {countLateReceipt}
                      </div>
                      <div className="text-[11px] font-medium text-slate-700 mt-0.5">
                        Penerimaan Terlambat
                      </div>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 xl:w-72 shrink-0">
                    <div className="px-4 py-2.5 rounded bg-[#EBEDF0] border border-slate-200 text-center">
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-800">
                        {otdPercent} %
                      </div>
                      <div className="text-[11px] font-medium text-slate-600 mt-0.5">OTD</div>
                    </div>
                    <div className="px-4 py-2.5 rounded bg-[#EBEDF0] border border-slate-200 text-center">
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-800">
                        2.00
                      </div>
                      <div className="text-[11px] font-medium text-slate-600 mt-0.5">
                        Hari untuk Memesan
                      </div>
                    </div>
                  </div>
                </div>

                {/* Purchase Table matching exact screenshot columns */}
                <div className="overflow-x-auto flex-1 relative">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-white text-[12px] font-semibold text-slate-800">
                        <th className="w-10 py-2.5 px-3">
                          <input type="checkbox" className="rounded border-slate-300" />
                        </th>
                        <th className="py-2.5 px-3">Referensi</th>
                        <th className="py-2.5 px-3">Vendor</th>
                        {showBuyerCol && <th className="py-2.5 px-3">Pembeli</th>}
                        {showDeadlineCol && <th className="py-2.5 px-3">Deadline Order</th>}
                        {showActivityCol && <th className="py-2.5 px-3">Aktivitas</th>}
                        <th className="py-2.5 px-3 text-right">Total</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="w-10 py-2.5 px-3 text-right relative">
                          <button
                            onClick={() => setShowColMenu((p) => !p)}
                            className="p-1 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
                            title="Atur Kolom"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>

                          {showColMenu && (
                            <div className="absolute right-3 top-full mt-1 w-44 bg-white border border-slate-200 rounded shadow-lg p-2 z-30 text-left font-normal">
                              <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 rounded cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={showBuyerCol}
                                  onChange={(e) => setShowBuyerCol(e.target.checked)}
                                />
                                Pembeli
                              </label>
                              <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 rounded cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={showDeadlineCol}
                                  onChange={(e) => setShowDeadlineCol(e.target.checked)}
                                />
                                Deadline Order
                              </label>
                              <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 rounded cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={showActivityCol}
                                  onChange={(e) => setShowActivityCol(e.target.checked)}
                                />
                                Aktivitas
                              </label>
                            </div>
                          )}
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {filteredPos.map((po) => {
                        const supplier = partnerMap.get(po.supplierId);
                        const prod = productMap.get(po.productId);
                        const mo = po.sourceMoId ? moMap.get(po.sourceMoId) : null;
                        const st = PO_STATE_LABEL[po.state] || { label: po.state, tone: '' };
                        const isLate = po.state !== 'received' && po.expectedDate < todayIso;

                        return (
                          <tr
                            key={po.id}
                            onClick={() => openFormForPo(po)}
                            className="hover:bg-[#E6F2F3]/40 cursor-pointer transition-colors"
                          >
                            <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                              <input type="checkbox" className="rounded border-slate-300" />
                            </td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-[#017E84]">
                              {po.poNumber}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-slate-900">
                              {supplier?.name || '-'}
                            </td>
                            {showBuyerCol && (
                              <td className="py-2.5 px-3">
                                <div className="inline-flex items-center gap-1.5 text-slate-700">
                                  <span className="w-5 h-5 rounded bg-[#6B4423] text-white text-[10px] font-semibold flex items-center justify-center shrink-0">
                                    {buyerInitial}
                                  </span>
                                  <span className="truncate max-w-[140px]">{buyerName}</span>
                                </div>
                              </td>
                            )}
                            {showDeadlineCol && (
                              <td
                                className={`py-2.5 px-3 font-mono ${
                                  isLate ? 'text-rose-600 font-medium' : 'text-slate-600'
                                }`}
                              >
                                {po.expectedDate}
                              </td>
                            )}
                            {showActivityCol && (
                              <td className="py-2.5 px-3 text-slate-700">
                                {prod?.name} ({formatQty(po.qty)} {prod?.uom})
                                {mo ? (
                                  <span className="ml-1.5 font-mono text-[11px] text-[#017E84]">
                                    · {mo.moNumber}
                                  </span>
                                ) : null}
                              </td>
                            )}
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                              {formatIDR(po.totalCost)}
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 ${st.tone}`}
                              >
                                {st.label}
                              </span>
                            </td>
                            <td
                              className="py-2.5 px-3 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {po.state === 'rfq' || po.state === 'sent' ? (
                                <button
                                  disabled={busyId === `order-po-${po.id}`}
                                  onClick={() => onUpdatePoState(po.id, 'ordered')}
                                  className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 rounded bg-white hover:bg-slate-50 text-slate-700"
                                >
                                  Konfirmasi
                                </button>
                              ) : po.state === 'ordered' ? (
                                <button
                                  disabled={busyId === `receive-po-${po.id}`}
                                  onClick={() => onReceivePo(po.id)}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-white rounded"
                                  style={{ backgroundColor: accentColor }}
                                >
                                  Terima
                                </button>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {filteredPos.length === 0 && (
                    <div className="py-16 px-6 text-center max-w-md mx-auto">
                      <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                      <h3 className="text-sm font-bold text-slate-900">
                        Tidak ada permintaan penawaran yang ditemukan. Ayo kita buat!
                      </h3>
                      <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                        Permintaan Penawaran (RFQ) adalah dokumen yang dikirim ke supplier untuk
                        meminta harga bahan baku herbal atau kemasan. Setelah disetujui, dokumen
                        menjadi Order Pembelian (SPB).
                      </p>
                      <button
                        onClick={openNewRfq}
                        className="mt-4 px-4 py-1.5 text-xs font-semibold text-white rounded"
                        style={{ backgroundColor: accentColor }}
                      >
                        Buat Permintaan Penawaran
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {viewMode === 'kanban' && (
              <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-4 gap-4">
                {PO_COLUMNS.map((col) => {
                  const items = filteredPos.filter((p) => p.state === col.key);
                  return (
                    <div key={col.key} className="bg-slate-200/60 rounded p-3 space-y-2.5">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-xs font-semibold text-slate-800">{col.label}</span>
                        <span className="text-xs font-mono text-slate-500">{items.length}</span>
                      </div>
                      {items.map((po) => {
                        const sup = partnerMap.get(po.supplierId);
                        const prod = productMap.get(po.productId);
                        return (
                          <button
                            key={po.id}
                            onClick={() => openFormForPo(po)}
                            className="w-full text-left bg-white border border-slate-200 hover:border-[#2E7D32] rounded p-3 transition-colors"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono font-semibold text-[#017E84]">
                                {po.poNumber}
                              </span>
                              <span className="font-mono font-semibold text-slate-900">
                                {formatIDR(po.totalCost)}
                              </span>
                            </div>
                            <p className="mt-1 text-xs font-medium text-slate-900 truncate">
                              {sup?.name}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                              {prod?.name} · {formatQty(po.qty)} {prod?.uom}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}

            {viewMode === 'form' && (isCreatingNew || selectedPo) && (
              <div className="p-4 sm:p-5">
                <OdooPurchaseFormSheet
                  data={data}
                  selectedPo={isCreatingNew ? null : selectedPo}
                  isNew={isCreatingNew}
                  busyId={busyId}
                  onSaveNewPo={async (payload) => {
                    const newId = await onCreatePo(payload);
                    if (newId) {
                      setIsCreatingNew(false);
                      setSelectedPoId(newId);
                    }
                    return newId;
                  }}
                  onUpdatePo={onUpdatePo}
                  onUpdatePoState={onUpdatePoState}
                  onReceivePo={onReceivePo}
                  onJumpToApp={onJumpToApp}
                />
              </div>
            )}
          </>
        )}

        {/* 2. VENDOR LIST */}
        {subMenu === 'vendors' && (
          <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {vendors.map((v) => (
              <div key={v.id} className="bg-white border border-slate-200 rounded p-4">
                <h3 className="text-sm font-semibold text-slate-900">{v.name}</h3>
                <p className="text-xs text-slate-500 mt-1">{v.city || '-'}</p>
                <p className="text-xs text-slate-600 mt-2">
                  {v.phone || '-'} · {v.email || '-'}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* 3. PRODUK PEMBELIAN */}
        {subMenu === 'products' && (
          <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {purchaseProducts.map((p) => (
              <button
                type="button"
                key={p.id}
                onClick={() => {
                  setSelectedProductId(p.id);
                  setProductFormMode('edit');
                }}
                className="text-left bg-white border border-slate-200 hover:border-[#2E7D32] rounded p-4 transition-colors"
              >
                <div className="text-[11px] font-mono text-slate-400">{p.sku}</div>
                <h3 className="text-sm font-semibold text-slate-900 mt-1">{p.name}</h3>
                <div className="mt-1 text-[11px] text-slate-500">
                  {p.ownership === 'client_consigned' ? 'Bahan Titipan Klien' : 'Bahan Pabrik'}
                </div>
                <div className="mt-3 pt-2 border-t border-slate-100 flex justify-between text-xs">
                  <span className="text-slate-500">Harga Beli</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formatIDR(p.unitCost)} / {p.uom}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* 4. TITIPAN BAHAN KLIEN (CMR) */}
        {subMenu === 'cmr' && (
          <div className="p-4 sm:p-5">
            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-4">No. Tanda Terima</th>
                      <th className="py-2.5 px-4">Klien Pemilik Bahan</th>
                      <th className="py-2.5 px-4">Bahan Titipan</th>
                      <th className="py-2.5 px-4">Ref. MO</th>
                      <th className="py-2.5 px-4 text-right">Qty Diminta</th>
                      <th className="py-2.5 px-4">Lot &amp; Expiry</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {data.clientMaterialReceipts.map((cmr) => {
                      const client = partnerMap.get(cmr.clientId);
                      const prod = productMap.get(cmr.productId);
                      const mo = cmr.sourceMoId ? moMap.get(cmr.sourceMoId) : null;
                      const st = CMR_STATE_LABEL[cmr.state] || { label: cmr.state, tone: '' };
                      return (
                        <tr key={cmr.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                            {cmr.receiptNumber}
                          </td>
                          <td className="py-2.5 px-4 font-medium text-slate-900">
                            {client?.name}
                          </td>
                          <td className="py-2.5 px-4 text-slate-800">{prod?.name}</td>
                          <td className="py-2.5 px-4 font-mono text-slate-600">
                            {mo ? mo.moNumber : '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {formatQty(cmr.qtyExpected)} {prod?.uom}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-600">
                            {cmr.lotNumber
                              ? `${cmr.lotNumber} (${cmr.expiryDate || '-'})`
                              : '-'}
                          </td>
                          <td className={`py-2.5 px-4 font-medium ${st.tone}`}>{st.label}</td>
                          <td className="py-2.5 px-4 text-right">
                            {cmr.state !== 'received' ? (
                              <button
                                onClick={() => onOpenReceiveCmr(cmr.id)}
                                className="px-3 py-1 text-xs font-semibold bg-[#017E84] text-white rounded hover:bg-[#01666b]"
                              >
                                Validasi Terima
                              </button>
                            ) : (
                              <span className="text-[11px] text-emerald-700 font-medium">
                                Masuk Lot
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 5. LAPORAN PURCHASE */}
        {subMenu === 'reporting' && (
          <div className="p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded p-5">
                <div className="text-xs text-slate-500">Total Nilai Pembelian Bahan</div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {formatIDR(totalSpend)}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded p-5">
                <div className="text-xs text-slate-500">Total Order Pembelian</div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#017E84]">
                  {data.purchaseOrders.length} Dokumen
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded p-5">
                <div className="text-xs text-slate-500">On-Time Delivery (OTD)</div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                  {otdPercent} %
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Referensi</th>
                    <th className="py-2.5 px-4">Vendor</th>
                    <th className="py-2.5 px-4">Produk</th>
                    <th className="py-2.5 px-4 text-right">Qty</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.purchaseOrders.map((po) => (
                    <tr key={po.id}>
                      <td className="py-2.5 px-4 font-mono text-[#017E84]">{po.poNumber}</td>
                      <td className="py-2.5 px-4 font-medium">
                        {partnerMap.get(po.supplierId)?.name}
                      </td>
                      <td className="py-2.5 px-4">{productMap.get(po.productId)?.name}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatQty(po.qty)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                        {formatIDR(po.totalCost)}
                      </td>
                      <td className="py-2.5 px-4">
                        {PO_STATE_LABEL[po.state]?.label || po.state}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 6. KONFIGURASI PURCHASE */}
        {subMenu === 'config_settings' && (
          <div className="p-4 sm:p-5">
            <div className="max-w-3xl bg-white border border-slate-200 rounded p-6 space-y-4 text-xs">
              <h2 className="text-base font-semibold text-slate-900">Pengaturan Purchase</h2>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <div className="font-semibold text-slate-800">
                    Kunci Order yang Dikonfirmasi
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    Cegah perubahan harga/kuantitas setelah Order Pembelian (SPB) disetujui.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoLockOrder}
                  onChange={(e) => setAutoLockOrder(e.target.checked)}
                  className="w-4 h-4 accent-[#714B67]"
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-800">
                    3-Way Matching (PO, Penerimaan Gudang, Tagihan Vendor)
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    Otomatis terbitkan tagihan vendor di Akuntansi saat barang diterima di gudang.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={threeWayMatch}
                  onChange={(e) => setThreeWayMatch(e.target.checked)}
                  className="w-4 h-4 accent-[#714B67]"
                />
              </div>
            </div>
          </div>
        )}

        {subMenu === 'config_pricelists' && (
          <div className="p-4 sm:p-5">
            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">SKU</th>
                    <th className="py-2.5 px-4">Produk / Bahan</th>
                    <th className="py-2.5 px-4">Kepemilikan</th>
                    <th className="py-2.5 px-4 text-right">Harga Beli Default</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {purchaseProducts.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 font-mono text-[#017E84]">{p.sku}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{p.name}</td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {p.ownership === 'client_consigned' ? 'Titipan Klien' : 'Beli ke Vendor'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                        {formatIDR(p.unitCost)} / {p.uom}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {subMenu === 'config_categories' && (
          <div className="p-4 sm:p-5">
            <div className="max-w-2xl bg-white border border-slate-200 rounded divide-y divide-slate-100 text-xs">
              <div className="px-4 py-3 flex justify-between font-semibold text-slate-700 bg-slate-50">
                <span>Kategori Produk Pembelian</span>
                <span>Jumlah Item</span>
              </div>
              <div className="px-4 py-3 flex justify-between">
                <span>Bahan Baku Herbal (Simplisia &amp; Ekstrak)</span>
                <span className="font-mono font-semibold">
                  {data.products.filter((p) => p.category === 'raw_material').length}
                </span>
              </div>
              <div className="px-4 py-3 flex justify-between">
                <span>Kemasan, Botol &amp; Segel</span>
                <span className="font-mono font-semibold">
                  {data.products.filter((p) => p.category === 'packaging').length}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* UNGGAH QUOTATION MODAL */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-md shadow-xl overflow-hidden text-xs">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Unggah Penawaran Vendor
              </h3>
              <button
                onClick={() => setShowUploadModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-slate-600">
              <div className="border-2 border-dashed border-slate-300 rounded p-6 text-center space-y-2">
                <Upload className="w-7 h-7 text-[#714B67] mx-auto" />
                <div className="font-medium text-slate-800">
                  Pilih file penawaran supplier (.pdf / .csv) atau buat RFQ manual
                </div>
                <input
                  type="file"
                  accept=".pdf,.csv,.txt,.png,.jpg"
                  onChange={() => {
                    setShowUploadModal(false);
                    openNewRfq();
                  }}
                  className="block mx-auto text-[11px] text-slate-500"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                onClick={() => setShowUploadModal(false)}
                className="px-3.5 py-1.5 border border-slate-300 rounded bg-white text-slate-700"
              >
                Tutup
              </button>
              <button
                onClick={() => {
                  setShowUploadModal(false);
                  openNewRfq();
                }}
                className="px-3.5 py-1.5 text-white font-semibold rounded"
                style={{ backgroundColor: accentColor }}
              >
                Buat RFQ Manual
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
