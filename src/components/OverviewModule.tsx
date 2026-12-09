import { ArrowRight, CheckCircle2, Factory, PackageCheck, ShoppingCart, Truck } from 'lucide-react';
import { ErpWorkspace, ModuleKey } from '../types/erp';
import { formatIDR, formatQty, MO_MATERIAL_LABEL, MO_STAGE_LABEL, SO_STATE_LABEL } from '../lib/format';

interface OverviewModuleProps {
  data: ErpWorkspace;
  busyId: string | null;
  onNavigate: (mod: ModuleKey) => void;
  onConfirmSo: (soId: number) => Promise<void>;
  onReceivePo: (poId: number) => Promise<void>;
  onOpenReceiveCmr: (receiptId: number) => void;
}

export function OverviewModule({
  data,
  busyId,
  onNavigate,
  onConfirmSo,
  onReceivePo,
  onOpenReceiveCmr,
}: OverviewModuleProps) {
  const draftSos = data.salesOrders.filter((s) => s.state === 'draft');
  const activeMos = data.manufacturingOrders.filter((m) => m.stage !== 'done');
  const pendingPos = data.purchaseOrders.filter((p) => p.state !== 'received');
  const pendingCmrs = data.clientMaterialReceipts.filter((c) => c.state !== 'received');
  const unpaidInvoices = data.invoices.filter(
    (i) => i.moveType === 'out_invoice' && i.state !== 'paid'
  );

  const totalOrderValue = data.salesOrders.reduce((s, o) => s + o.totalAmount, 0);
  const unpaidAmount = unpaidInvoices.reduce((s, i) => s + i.amount, 0);

  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const productMap = new Map(data.products.map((p) => [p.id, p]));

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Nilai Order Maklon</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
            {formatIDR(totalOrderValue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data.salesOrders.length} pesanan · {draftSos.length} menunggu konfirmasi
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Batch Produksi Berjalan</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
            {activeMos.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {activeMos.filter((m) => m.materialStatus === 'ready').length} siap proses ·{' '}
            {activeMos.filter((m) => m.materialStatus !== 'ready').length} tunggu bahan
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Pengadaan & Titipan Klien</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
            {pendingPos.length + pendingCmrs.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {pendingPos.length} PO supplier · {pendingCmrs.length} kiriman bahan klien
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Piutang Invoice Klien</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
            {formatIDR(unpaidAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {unpaidInvoices.length} tagihan DP / pelunasan aktif
          </p>
        </div>
      </div>

      {/* Odoo MTO Maklon Flow Map */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Alur Kerja Make-to-Order Maklon Herbal
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Produksi otomatis berjalan saat Sales Order dikonfirmasi dengan pengecekan bahan pabrik dan titipan klien.
            </p>
          </div>
          <button
            onClick={() => onNavigate('sales')}
            className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Buka Sales Order →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 pt-4">
          {[
            {
              step: '01',
              title: 'Sales Order & DP',
              desc: 'Penawaran maklon & tagihan DP klien.',
              icon: ShoppingCart,
              mod: 'sales' as ModuleKey,
            },
            {
              step: '02',
              title: 'Cek Formula BoM',
              desc: 'Pecah bahan pabrik vs bahan titipan klien.',
              icon: PackageCheck,
              mod: 'bom' as ModuleKey,
            },
            {
              step: '03',
              title: 'Auto-PO & Titipan',
              desc: 'PO supplier atau request bahan ke klien.',
              icon: Truck,
              mod: 'procurement' as ModuleKey,
            },
            {
              step: '04',
              title: 'Produksi Batch & QC',
              desc: 'Timbang, campur, kemas, uji CPOBAB & lot.',
              icon: Factory,
              mod: 'manufacturing' as ModuleKey,
            },
            {
              step: '05',
              title: 'Kirim & Pelunasan',
              desc: 'Pengiriman barang jadi & invoice akhir.',
              icon: CheckCircle2,
              mod: 'accounting' as ModuleKey,
            },
          ].map((item, idx) => {
            const Icon = item.icon;
            return (
              <button
                key={item.step}
                onClick={() => onNavigate(item.mod)}
                className="group text-left p-3.5 rounded-md border border-slate-200 hover:border-emerald-600 hover:bg-emerald-50/30 transition-colors flex flex-col justify-between"
              >
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-mono">{item.step}</span>
                  <Icon className="w-4 h-4 text-slate-400 group-hover:text-emerald-700 transition-colors" />
                </div>
                <div className="mt-3">
                  <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{item.desc}</p>
                </div>
                {idx < 4 && (
                  <div className="mt-2 hidden md:flex items-center text-[11px] font-medium text-emerald-700 opacity-0 group-hover:opacity-100 transition-opacity">
                    Buka modul <ArrowRight className="w-3 h-3 ml-1" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Action Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Draft Sales Orders & Active MOs */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Antrean Order & Produksi Batch
            </h3>
            <button
              onClick={() => onNavigate('manufacturing')}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Semua MO →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {draftSos.map((so) => {
              const client = partnerMap.get(so.clientId);
              const prod = so.productId ? productMap.get(so.productId) : undefined;
              const isBusy = busyId === `confirm-so-${so.id}`;
              return (
                <div
                  key={`draft-${so.id}`}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-medium text-slate-800">{so.orderNumber}</span>
                      <span>·</span>
                      <span className={SO_STATE_LABEL[so.state]?.tone}>
                        {SO_STATE_LABEL[so.state]?.label || so.state}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 truncate mt-0.5">
                      {prod?.name} ({formatQty(so.qtyOrdered)} {prod?.uom})
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {client?.name} · {formatIDR(so.totalAmount)}
                    </p>
                  </div>
                  <button
                    disabled={isBusy}
                    onClick={() => onConfirmSo(so.id)}
                    className="px-3 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {isBusy ? 'Memproses...' : 'Konfirmasi & Buat MO'}
                  </button>
                </div>
              );
            })}

            {activeMos.map((mo) => {
              const client = partnerMap.get(mo.clientId);
              const prod = productMap.get(mo.productId);
              const stageInfo = MO_STAGE_LABEL[mo.stage] || { label: mo.stage, tone: 'text-slate-700' };
              const matInfo = MO_MATERIAL_LABEL[mo.materialStatus] || {
                label: mo.materialStatus,
                tone: 'text-slate-700',
              };
              return (
                <div
                  key={`mo-${mo.id}`}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-medium text-slate-800">{mo.moNumber}</span>
                      <span>·</span>
                      <span className={stageInfo.tone}>{stageInfo.label}</span>
                      <span>·</span>
                      <span className={`font-medium ${matInfo.tone}`}>{matInfo.label}</span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 truncate mt-0.5">
                      {prod?.name} — {formatQty(mo.qtyToProduce)} {prod?.uom}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      Lot: <span className="font-mono">{mo.batchLotNumber}</span> · {client?.name}
                    </p>
                  </div>
                  <button
                    onClick={() => onNavigate('manufacturing')}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-100 whitespace-nowrap shrink-0"
                  >
                    Kelola Batch
                  </button>
                </div>
              );
            })}

            {draftSos.length === 0 && activeMos.length === 0 && (
              <div className="px-5 py-8 text-center text-xs text-slate-500">
                Belum ada order atau produksi aktif. Buat Sales Order baru untuk memulai.
              </div>
            )}
          </div>
        </div>

        {/* Right: Pending Procurement & Client Consigned Material */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Kebutuhan Bahan (PO Supplier & Titipan Klien)
            </h3>
            <button
              onClick={() => onNavigate('procurement')}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Semua Pengadaan →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {pendingPos.map((po) => {
              const supplier = partnerMap.get(po.supplierId);
              const prod = po.productId ? productMap.get(po.productId) : undefined;
              const isBusy = busyId === `receive-po-${po.id}`;
              return (
                <div
                  key={`po-${po.id}`}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-medium text-slate-800">{po.poNumber}</span>
                      <span>·</span>
                      <span className="text-amber-700 font-medium">Pembelian Bahan Pabrik</span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 truncate mt-0.5">
                      {prod?.name} ({formatQty(po.qty)} {prod?.uom})
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      Supplier: {supplier?.name} · Est. {po.expectedDate}
                    </p>
                  </div>
                  <button
                    disabled={isBusy}
                    onClick={() => onReceivePo(po.id)}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {isBusy ? 'Menyimpan...' : 'Terima ke Gudang'}
                  </button>
                </div>
              );
            })}

            {pendingCmrs.map((cmr) => {
              const client = partnerMap.get(cmr.clientId);
              const prod = productMap.get(cmr.productId);
              return (
                <div
                  key={`cmr-${cmr.id}`}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-medium text-slate-800">{cmr.receiptNumber}</span>
                      <span>·</span>
                      <span className="text-rose-700 font-medium">Titipan Bahan Klien</span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 truncate mt-0.5">
                      {prod?.name} ({formatQty(cmr.qtyExpected)} {prod?.uom})
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      Dari Klien: {client?.name}
                    </p>
                  </div>
                  <button
                    onClick={() => onOpenReceiveCmr(cmr.id)}
                    className="px-3 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 whitespace-nowrap shrink-0"
                  >
                    Catat Terima & Lot
                  </button>
                </div>
              );
            })}

            {pendingPos.length === 0 && pendingCmrs.length === 0 && (
              <div className="px-5 py-8 text-center text-xs text-slate-500">
                Semua kebutuhan pembelian bahan pabrik dan titipan bahan klien sudah terpenuhi.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
