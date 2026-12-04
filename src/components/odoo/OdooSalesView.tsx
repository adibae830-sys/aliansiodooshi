import { useEffect, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  List,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { ErpWorkspace, SalesOrder } from '../../types/erp';
import { formatIDR, formatQty, SO_STATE_LABEL } from '../../lib/format';
import { OdooAppKey } from './OdooAppSwitcher';
import { OdooSalesFormSheet, SalesOrderPayload } from './OdooSalesFormSheet';
import { OdooProductFormSheet, ProductFormPayload } from './OdooProductFormSheet';

export type SalesSubMenu =
  | 'quotations'
  | 'orders'
  | 'customers'
  | 'products'
  | 'report_sales'
  | 'report_salesperson'
  | 'report_product'
  | 'report_customer'
  | 'config_settings'
  | 'config_team'
  | 'config_payment'
  | 'config_template';

interface OdooSalesViewProps {
  data: ErpWorkspace;
  subMenu: SalesSubMenu;
  busyId: string | null;
  onCreateSo: (payload: SalesOrderPayload, confirmAfter?: boolean) => Promise<number | void>;
  onUpdateDraftSo: (soId: number, payload: SalesOrderPayload) => Promise<void>;
  onCancelSo: (soId: number) => Promise<void>;
  onCreateProduct: (payload: ProductFormPayload) => Promise<number | void>;
  onUpdateProduct: (productId: number, payload: ProductFormPayload) => Promise<void>;
  onOpenNewPartner: () => void;
  onConfirmSo: (soId: number) => Promise<void>;
  onDeliverSo: (soId: number) => Promise<void>;
  onJumpToMo: (moId: number) => void;
  onJumpToApp: (app: OdooAppKey) => void;
}

const SO_STEPS = [
  { key: 'draft', label: 'Penawaran' },
  { key: 'in_production', label: 'Sedang Produksi' },
  { key: 'ready', label: 'Siap Kirim' },
  { key: 'delivered', label: 'Terkirim' },
];

export function OdooSalesView({
  data,
  subMenu,
  busyId,
  onCreateSo,
  onUpdateDraftSo,
  onCancelSo,
  onCreateProduct,
  onUpdateProduct,
  onOpenNewPartner,
  onConfirmSo,
  onDeliverSo,
  onJumpToMo,
  onJumpToApp,
}: OdooSalesViewProps) {
  const [viewMode, setViewMode] = useState<'list' | 'kanban' | 'form'>('list');
  const [selectedSoId, setSelectedSoId] = useState<number | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [productFormMode, setProductFormMode] = useState<'list' | 'new' | 'edit'>('list');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState<
    'all' | 'to_confirm' | 'to_deliver' | 'to_invoice'
  >('all');
  const [chipActive, setChipActive] = useState(true);

  // Config local preferences
  const [defaultDp, setDefaultDp] = useState(50);
  const [defaultLeadDays, setDefaultLeadDays] = useState(14);
  const [autoTriggerMto, setAutoTriggerMto] = useState(true);

  useEffect(() => {
    setViewMode('list');
    setSelectedSoId(null);
    setIsCreatingNew(false);
    setProductFormMode('list');
    setSelectedProductId(null);
    setQuickFilter('all');
    setChipActive(true);
  }, [subMenu]);

  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const productMap = new Map(data.products.map((p) => [p.id, p]));

  const selectedSo: SalesOrder | null =
    selectedSoId !== null
      ? data.salesOrders.find((s) => s.id === selectedSoId) || null
      : null;

  // Counters matching the 3 Odoo Sales KPI cards
  const countToConfirm = data.salesOrders.filter((s) => s.state === 'draft').length;
  const countToDeliver = data.salesOrders.filter(
    (s) => s.state === 'in_production' || s.state === 'ready'
  ).length;
  const countToInvoice = data.salesOrders.filter((so) => {
    const invs = data.invoices.filter(
      (i) => i.salesOrderId === so.id && i.moveType === 'out_invoice'
    );
    const paidSum = invs
      .filter((i) => i.state === 'paid')
      .reduce((acc, i) => acc + i.amount, 0);
    return so.totalAmount > paidSum;
  }).length;

  const totalSalesCount = data.salesOrders.length;
  const totalSalesRevenue = data.salesOrders.reduce((s, o) => s + o.totalAmount, 0);

  const getInvoiceStatus = (so: SalesOrder) => {
    const invs = data.invoices.filter(
      (i) => i.salesOrderId === so.id && i.moveType === 'out_invoice'
    );
    if (invs.length === 0) return { label: 'Belum Difakturkan', tone: 'text-slate-500' };
    const allPaid = invs.every((i) => i.state === 'paid');
    const billed = invs.reduce((s, i) => s + i.amount, 0);
    if (allPaid && billed >= so.totalAmount) {
      return { label: 'Sudah Difakturkan', tone: 'text-emerald-700' };
    }
    if (so.state === 'ready' || so.state === 'delivered') {
      return { label: 'Siap Difakturkan', tone: 'text-[#017E84]' };
    }
    return { label: 'DP Ditagih', tone: 'text-amber-700' };
  };

  const filteredOrders = data.salesOrders.filter((so) => {
    if (subMenu === 'quotations' && chipActive && so.state !== 'draft') return false;
    if (subMenu === 'orders' && chipActive && so.state === 'draft') return false;

    if (quickFilter === 'to_confirm' && so.state !== 'draft') return false;
    if (
      quickFilter === 'to_deliver' &&
      so.state !== 'in_production' &&
      so.state !== 'ready'
    ) {
      return false;
    }
    if (quickFilter === 'to_invoice') {
      const invs = data.invoices.filter(
        (i) => i.salesOrderId === so.id && i.moveType === 'out_invoice'
      );
      const paidSum = invs
        .filter((i) => i.state === 'paid')
        .reduce((acc, i) => acc + i.amount, 0);
      if (so.totalAmount <= paidSum) return false;
    }

    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const client = partnerMap.get(so.clientId)?.name.toLowerCase() || '';
    const prod = productMap.get(so.productId)?.name.toLowerCase() || '';
    return (
      so.orderNumber.toLowerCase().includes(q) ||
      client.includes(q) ||
      prod.includes(q)
    );
  });

  const finishedProducts = data.products.filter((p) => {
    if (p.category !== 'finished_good') return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
  });

  const customers = data.partners.filter((p) => {
    if (p.partnerType !== 'client' && p.partnerType !== 'both') return false;
    if (!search.trim()) return true;
    return p.name.toLowerCase().includes(search.toLowerCase());
  });

  const openForm = (so: SalesOrder) => {
    setIsCreatingNew(false);
    setSelectedSoId(so.id);
    setViewMode('form');
  };

  const openNewForm = () => {
    setSelectedSoId(null);
    setIsCreatingNew(true);
    setViewMode('form');
  };

  const subTitleMap: Record<SalesSubMenu, string> = {
    quotations: 'Penawaran',
    orders: 'Order',
    customers: 'Pelanggan',
    products: 'Produk',
    report_sales: 'Analisis Penjualan',
    report_salesperson: 'Laporan per Salesperson',
    report_product: 'Laporan per Produk',
    report_customer: 'Laporan per Pelanggan',
    config_settings: 'Pengaturan Sales',
    config_team: 'Tim Penjualan',
    config_payment: 'Metode Pembayaran & DP',
    config_template: 'Template Penawaran Maklon',
  };

  const isOrderListMenu = subMenu === 'quotations' || subMenu === 'orders';
  const isReportMenu = subMenu.startsWith('report_');
  const isConfigMenu = subMenu.startsWith('config_');

  const handleNewAction = () => {
    if (subMenu === 'products') {
      setSelectedProductId(null);
      setProductFormMode('new');
    } else if (subMenu === 'customers') onOpenNewPartner();
    else openNewForm();
  };

  const currentIdx = selectedSo
    ? data.salesOrders.findIndex((s) => s.id === selectedSo.id)
    : -1;

  if (subMenu === 'products' && productFormMode !== 'list') {
    const selectedProduct =
      selectedProductId !== null ? productMap.get(selectedProductId) || null : null;
    return (
      <OdooProductFormSheet
        data={data}
        selectedProduct={productFormMode === 'edit' ? selectedProduct : null}
        isNew={productFormMode === 'new'}
        busyId={busyId}
        defaultCategory="finished_good"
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
      {/* Odoo Sales Control Panel */}
      <div className="bg-white/92 backdrop-blur-xs border-b border-[#2E7D32]/15 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {!isReportMenu && !isConfigMenu && (
            <button
              onClick={handleNewAction}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'form'
                  ? 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                  : 'bg-[#2E7D32] hover:bg-[#236327] text-white'
              }`}
            >
              {viewMode !== 'form' && <Plus className="w-3.5 h-3.5" />}
              Baru
            </button>
          )}

          {viewMode === 'form' ? (
            <div className="leading-tight">
              <button
                onClick={() => {
                  setViewMode('list');
                  setSelectedSoId(null);
                  setIsCreatingNew(false);
                }}
                className="text-[11px] font-medium text-[#017E84] hover:underline block"
              >
                {subTitleMap[subMenu]}
              </button>
              <div className="text-xs font-semibold text-slate-900 font-mono">
                {isCreatingNew ? 'Baru' : selectedSo?.orderNumber}
              </div>
            </div>
          ) : (
            <div className="text-sm font-semibold text-slate-900">
              {subTitleMap[subMenu]}
            </div>
          )}
        </div>

        {/* Centered Search Bar with Filter Chip like Odoo Screenshot */}
        {viewMode !== 'form' && !isReportMenu && !isConfigMenu && (
          <div className="flex-1 max-w-md mx-auto flex items-center gap-1.5 px-3 py-1 border border-slate-300 rounded-full bg-white focus-within:border-[#2E7D32]">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            {isOrderListMenu && chipActive && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#2E7D32]/12 text-[#2E7D32] rounded whitespace-nowrap shrink-0">
                {subMenu === 'quotations' ? 'Penawaran Saya' : 'Order Konfirmasi'}
                <button
                  onClick={() => setChipActive(false)}
                  className="hover:text-slate-900"
                >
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

        {/* Right: View Switcher OR Pager 1/N < > in Form View */}
        {isOrderListMenu && viewMode !== 'form' && (
          <div className="flex items-center border border-slate-300 rounded overflow-hidden shrink-0">
            <button
              onClick={() => setViewMode('list')}
              title="Daftar"
              className={`p-1.5 ${
                viewMode === 'list'
                  ? 'bg-slate-200 text-slate-900'
                  : 'bg-white text-slate-500 hover:bg-slate-50'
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
                  : 'bg-white text-slate-500 hover:bg-slate-50'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {isOrderListMenu && viewMode === 'form' && !isCreatingNew && selectedSo && (
          <div className="flex items-center gap-2 text-xs text-slate-600 shrink-0">
            <span className="font-mono tabular-nums">
              {currentIdx + 1} / {data.salesOrders.length}
            </span>
            <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white">
              <button
                disabled={currentIdx <= 0}
                onClick={() => {
                  if (currentIdx > 0) setSelectedSoId(data.salesOrders[currentIdx - 1].id);
                }}
                className="p-1.5 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                disabled={currentIdx < 0 || currentIdx >= data.salesOrders.length - 1}
                onClick={() => {
                  if (currentIdx < data.salesOrders.length - 1) {
                    setSelectedSoId(data.salesOrders[currentIdx + 1].id);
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

      {/* Body */}
      <div className="p-4 sm:p-5 flex-1">
        {isOrderListMenu && (
          <>
            {viewMode === 'list' && (
              <div className="space-y-4">
                {/* Odoo Sales Summary Strip matching screenshot (toggled via Pengaturan) */}
                {(data.appSettings?.showSalesSummary ?? true) && (
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        onClick={() => {
                          setChipActive(false);
                          setQuickFilter(
                            quickFilter === 'to_confirm' ? 'all' : 'to_confirm'
                          );
                        }}
                        className={`px-5 py-2 rounded border text-center transition-colors ${
                          quickFilter === 'to_confirm'
                            ? 'bg-orange-100 border-orange-400'
                            : 'bg-[#FDECE2] border-orange-200/80 hover:border-orange-300'
                        }`}
                      >
                        <div className="text-sm font-bold font-mono tabular-nums text-amber-900">
                          {countToConfirm}
                        </div>
                        <div className="text-[11px] font-medium text-amber-950">
                          Untuk Dikonfirmasi
                        </div>
                      </button>

                      <button
                        onClick={() => {
                          setChipActive(false);
                          setQuickFilter(
                            quickFilter === 'to_deliver' ? 'all' : 'to_deliver'
                          );
                        }}
                        className={`px-5 py-2 rounded border text-center transition-colors ${
                          quickFilter === 'to_deliver'
                            ? 'bg-emerald-100 border-emerald-400'
                            : 'bg-[#E9F5EC] border-emerald-200/80 hover:border-emerald-300'
                        }`}
                      >
                        <div className="text-sm font-bold font-mono tabular-nums text-[#2E7D32]">
                          {countToDeliver}
                        </div>
                        <div className="text-[11px] font-medium text-[#1D4722]">
                          Untuk Dikirim
                        </div>
                      </button>

                      <button
                        onClick={() => {
                          setChipActive(false);
                          setQuickFilter(
                            quickFilter === 'to_invoice' ? 'all' : 'to_invoice'
                          );
                        }}
                        className={`px-5 py-2 rounded border text-center transition-colors ${
                          quickFilter === 'to_invoice'
                            ? 'bg-sky-100 border-sky-400'
                            : 'bg-[#E1F3F5] border-teal-200/80 hover:border-teal-300'
                        }`}
                      >
                        <div className="text-sm font-bold font-mono tabular-nums text-[#017E84]">
                          {countToInvoice}
                        </div>
                        <div className="text-[11px] font-medium text-teal-950">
                          Siap Difakturkan
                        </div>
                      </button>
                    </div>

                    {/* Right KPI Box matching screenshot */}
                    <div className="bg-white border border-slate-200 rounded px-4 py-2 flex items-center gap-5 text-xs">
                      <div className="flex items-center gap-1.5 text-slate-700 font-medium border-r border-slate-200 pr-4">
                        <Calendar className="w-3.5 h-3.5 text-slate-500" />
                        <span>7 hari terakhir</span>
                        <ChevronDown className="w-3 h-3 text-slate-400" />
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 font-medium">
                          Order Penjualan
                        </div>
                        <div className="font-mono tabular-nums font-bold text-slate-900">
                          {totalSalesCount}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 font-medium">
                          Pendapatan Penjualan
                        </div>
                        <div className="font-mono tabular-nums font-bold text-slate-900">
                          {formatIDR(totalSalesRevenue)}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Sales Table matching exact screenshot columns */}
                <div className="bg-white border border-slate-200 rounded overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-white text-[11px] font-semibold text-slate-700">
                          <th className="py-2.5 px-4">Nomor</th>
                          <th className="py-2.5 px-4">Tanggal Order</th>
                          <th className="py-2.5 px-4">Janji Pengiriman</th>
                          <th className="py-2.5 px-4">Pelanggan</th>
                          <th className="py-2.5 px-4">Produk Maklon</th>
                          <th className="py-2.5 px-4 text-right">Total</th>
                          <th className="py-2.5 px-4">Status</th>
                          <th className="py-2.5 px-4">Status Faktur</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredOrders.map((so) => {
                          const client = partnerMap.get(so.clientId);
                          const prod = productMap.get(so.productId);
                          const st = SO_STATE_LABEL[so.state] || {
                            label: so.state,
                            tone: '',
                          };
                          const invStatus = getInvoiceStatus(so);
                          const rowPad =
                            data.appSettings?.uiDensity === 'comfortable'
                              ? 'py-3.5 px-4'
                              : 'py-2.5 px-4';

                          return (
                            <tr
                              key={so.id}
                              onClick={() => openForm(so)}
                              className="hover:bg-[#2E7D32]/5 cursor-pointer transition-colors"
                            >
                              <td className={`${rowPad} font-mono font-semibold text-slate-900`}>
                                {so.orderNumber}
                              </td>
                              <td className={`${rowPad} font-mono text-slate-600`}>
                                {so.orderDate}
                              </td>
                              <td className={`${rowPad} font-mono text-slate-600`}>
                                {so.commitmentDate}
                              </td>
                              <td className={`${rowPad} font-medium text-slate-900`}>
                                {client?.name}
                              </td>
                              <td className={`${rowPad} text-slate-700`}>
                                {prod?.name} ({formatQty(so.qtyOrdered)} {prod?.uom})
                              </td>
                              <td className={`${rowPad} text-right font-mono tabular-nums font-semibold text-slate-900`}>
                                {formatIDR(so.totalAmount)}
                              </td>
                              <td className={`${rowPad} font-medium ${st.tone}`}>
                                {st.label}
                              </td>
                              <td className={`${rowPad} font-medium ${invStatus.tone}`}>
                                {invStatus.label}
                              </td>
                            </tr>
                          );
                        })}
                        {filteredOrders.length === 0 && (
                          <tr>
                            <td
                              colSpan={8}
                              className="py-10 text-center text-xs text-slate-500"
                            >
                              Tidak ada penawaran atau order yang sesuai filter.{' '}
                              {chipActive && (
                                <button
                                  onClick={() => setChipActive(false)}
                                  className="text-[#017E84] font-medium hover:underline ml-1"
                                >
                                  Tampilkan semua order
                                </button>
                              )}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {viewMode === 'kanban' && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {SO_STEPS.map((col) => {
                  const items = filteredOrders.filter((s) => s.state === col.key);
                  return (
                    <div key={col.key} className="bg-slate-200/60 rounded p-3 space-y-2.5">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-xs font-semibold text-slate-800">
                          {col.label}
                        </span>
                        <span className="text-xs font-mono text-slate-500">
                          {items.length}
                        </span>
                      </div>
                      {items.map((so) => {
                        const client = partnerMap.get(so.clientId);
                        const prod = productMap.get(so.productId);
                        return (
                          <button
                            key={so.id}
                            onClick={() => openForm(so)}
                            className="w-full text-left bg-white border border-slate-200 hover:border-[#2E7D32] rounded p-3 transition-colors"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono font-semibold text-[#017E84]">
                                {so.orderNumber}
                              </span>
                              <span className="font-mono font-semibold text-slate-900">
                                {formatIDR(so.totalAmount)}
                              </span>
                            </div>
                            <p className="mt-1 text-xs font-medium text-slate-900 truncate">
                              {client?.name}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                              {prod?.name} · {formatQty(so.qtyOrdered)} {prod?.uom}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}

            {viewMode === 'form' && (isCreatingNew || selectedSo) && (
              <OdooSalesFormSheet
                data={data}
                selectedSo={isCreatingNew ? null : selectedSo}
                isNew={isCreatingNew}
                busyId={busyId}
                onSaveNewSo={async (payload, confirmAfter) => {
                  const newId = await onCreateSo(payload, confirmAfter);
                  if (newId) {
                    setIsCreatingNew(false);
                    setSelectedSoId(newId);
                  }
                  return newId;
                }}
                onUpdateDraftSo={onUpdateDraftSo}
                onConfirmSo={onConfirmSo}
                onCancelSo={onCancelSo}
                onDeliverSo={onDeliverSo}
                onJumpToMo={onJumpToMo}
                onJumpToApp={onJumpToApp}
              />
            )}
          </>
        )}

        {subMenu === 'products' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {finishedProducts.map((p) => {
              const owner = p.ownerPartnerId ? partnerMap.get(p.ownerPartnerId) : null;
              return (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => {
                    setSelectedProductId(p.id);
                    setProductFormMode('edit');
                  }}
                  className="text-left bg-white border border-slate-200 hover:border-[#2E7D32] rounded p-4 flex flex-col justify-between transition-colors"
                >
                  <div>
                    <div className="text-[11px] font-mono text-slate-400">{p.sku}</div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900">{p.name}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Klien: {owner?.name || 'Umum'}
                    </p>
                  </div>
                  <div className="mt-4 pt-2 border-t border-slate-100 flex items-center justify-between text-xs w-full">
                    <span className="text-slate-500">Harga Jual</span>
                    <span className="font-mono tabular-nums font-semibold text-[#2E7D32]">
                      {formatIDR(p.salePrice)} / {p.uom}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {subMenu === 'customers' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {customers.map((c) => (
              <div key={c.id} className="bg-white border border-slate-200 rounded p-4">
                <h3 className="text-sm font-semibold text-slate-900">{c.name}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  {c.city || '-'} {c.bpomRegPrefix ? `· BPOM ${c.bpomRegPrefix}` : ''}
                </p>
                <p className="text-xs text-slate-600 mt-2">
                  {c.phone || '-'} · {c.email || '-'}
                </p>
              </div>
            ))}
          </div>
        )}

        {isReportMenu && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded p-5">
                <p className="text-xs text-slate-500">Total Omzet Order Maklon</p>
                <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {formatIDR(totalSalesRevenue)}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded p-5">
                <p className="text-xs text-slate-500">Sedang Produksi</p>
                <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-700">
                  {data.salesOrders.filter((s) => s.state === 'in_production').length}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded p-5">
                <p className="text-xs text-slate-500">Siap Kirim / Terkirim</p>
                <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                  {
                    data.salesOrders.filter(
                      (s) => s.state === 'ready' || s.state === 'delivered'
                    ).length
                  }
                </p>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-700">
                {subMenu === 'report_customer'
                  ? 'Rekap Penjualan per Pelanggan'
                  : subMenu === 'report_product'
                    ? 'Rekap Penjualan per Produk Herbal'
                    : subMenu === 'report_salesperson'
                      ? 'Rekap Penjualan per Tim / PIC'
                      : 'Detail Analisis Order Penjualan'}
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2 px-4">Order</th>
                    <th className="py-2 px-4">Pelanggan</th>
                    <th className="py-2 px-4">Produk</th>
                    <th className="py-2 px-4 text-right">Qty</th>
                    <th className="py-2 px-4 text-right">Nilai Penjualan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.salesOrders.map((so) => (
                    <tr key={so.id}>
                      <td className="py-2.5 px-4 font-mono text-[#017E84]">
                        {so.orderNumber}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {partnerMap.get(so.clientId)?.name}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">
                        {productMap.get(so.productId)?.name}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatQty(so.qtyOrdered)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                        {formatIDR(so.totalAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {isConfigMenu && (
          <div className="max-w-3xl bg-white border border-slate-200 rounded p-6 space-y-5 text-xs">
            <h2 className="text-base font-semibold text-slate-900">
              {subTitleMap[subMenu]}
            </h2>

            {subMenu === 'config_settings' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <div className="font-semibold text-slate-800">
                      Otomatis Buat Manufacturing Order (Make-to-Order)
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      Langsung buat MO & cek stok bahan pabrik/klien saat Sales Order dikonfirmasi.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={autoTriggerMto}
                    onChange={(e) => setAutoTriggerMto(e.target.checked)}
                    className="w-4 h-4 accent-[#714B67]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Default Syarat DP (%)
                    </label>
                    <input
                      type="number"
                      value={defaultDp}
                      onChange={(e) => setDefaultDp(Number(e.target.value))}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Standar Lead Time Produksi (Hari)
                    </label>
                    <input
                      type="number"
                      value={defaultLeadDays}
                      onChange={(e) => setDefaultLeadDays(Number(e.target.value))}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            {subMenu === 'config_team' && (
              <div className="divide-y divide-slate-100">
                <div className="py-3 flex justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">Tim Maklon B2B & OEM</div>
                    <div className="text-slate-500">
                      Penanganan penawaran MOQ, formulasi R&D, dan kontrak BPOM.
                    </div>
                  </div>
                  <span className="font-mono text-[#017E84]">
                    {data.salesOrders.length} Order
                  </span>
                </div>
              </div>
            )}

            {subMenu === 'config_payment' && (
              <div className="space-y-2 text-slate-700">
                <p>
                  <span className="font-semibold">Termin Standar Maklon:</span> DP 50%
                  sebelum produksi, Pelunasan 50% saat batch lolos QC & siap kirim.
                </p>
                <p>
                  <span className="font-semibold">Metode Pembayaran:</span> Transfer Bank
                  Virtual Account / Giro Perusahaan.
                </p>
              </div>
            )}

            {subMenu === 'config_template' && (
              <div className="divide-y divide-slate-100">
                {data.boms.map((b) => (
                  <div key={b.id} className="py-3 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-900">
                        Template Penawaran — {productMap.get(b.productId)?.name}
                      </div>
                      <div className="text-slate-500">
                        {b.dosageForm} · Basis {formatQty(b.batchSize)} unit · {b.bpomStatus}
                      </div>
                    </div>
                    <span className="font-mono text-slate-700">{b.code}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
