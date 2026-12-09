import { useState } from 'react';
import { Search } from 'lucide-react';
import { ErpWorkspace } from '../types/erp';
import { formatIDR, formatQty, SO_STATE_LABEL } from '../lib/format';

interface SalesModuleProps {
  data: ErpWorkspace;
  busyId: string | null;
  onConfirmSo: (soId: number) => Promise<void>;
  onDeliverSo: (soId: number) => Promise<void>;
  onOpenNewSo: () => void;
}

export function SalesModule({
  data,
  busyId,
  onConfirmSo,
  onDeliverSo,
  onOpenNewSo,
}: SalesModuleProps) {
  const [filter, setFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const bomMap = new Map(data.boms.map((b) => [b.id, b]));
  const moBySo = new Map(
    data.manufacturingOrders
      .filter((m) => m.salesOrderId !== null)
      .map((m) => [m.salesOrderId!, m])
  );

  const filtered = data.salesOrders.filter((so) => {
    if (filter !== 'all' && so.state !== filter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const clientName = partnerMap.get(so.clientId)?.name.toLowerCase() || '';
      const prodName = (so.productId ? productMap.get(so.productId)?.name : undefined)?.toLowerCase() || '';
      if (
        !so.orderNumber.toLowerCase().includes(q) &&
        !clientName.includes(q) &&
        !prodName.includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
          {[
            { key: 'all', label: 'Semua' },
            { key: 'draft', label: 'Draft' },
            { key: 'in_production', label: 'Produksi' },
            { key: 'ready', label: 'Siap Kirim' },
            { key: 'delivered', label: 'Terkirim' },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor SO, klien, produk..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4">No. Order</th>
                <th className="py-2.5 px-4">Klien Maklon</th>
                <th className="py-2.5 px-4">Produk & Formula</th>
                <th className="py-2.5 px-4 text-right">Qty</th>
                <th className="py-2.5 px-4 text-right">Total Nilai</th>
                <th className="py-2.5 px-4">Link Produksi (MO)</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((so) => {
                const client = partnerMap.get(so.clientId);
                const prod = so.productId ? productMap.get(so.productId) : undefined;
                const bom = so.bomId ? bomMap.get(so.bomId) : undefined;
                const linkedMo = moBySo.get(so.id);
                const stateInfo = SO_STATE_LABEL[so.state] || {
                  label: so.state,
                  tone: 'text-slate-700',
                };
                const confirming = busyId === `confirm-so-${so.id}`;
                const delivering = busyId === `deliver-so-${so.id}`;

                return (
                  <tr key={so.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 align-top">
                      <div className="font-mono font-medium text-slate-900">{so.orderNumber}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Kirim: {so.commitmentDate}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="font-medium text-slate-900">{client?.name || '-'}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        DP {so.dpPercent}% · {so.dpPaid ? 'DP Lunas' : 'DP Belum Lunas'}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="font-medium text-slate-800">{prod?.name || '-'}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                        {bom?.code} · {bom?.dosageForm}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top text-right font-mono tabular-nums text-slate-800">
                      {formatQty(so.qtyOrdered)} {prod?.uom}
                    </td>
                    <td className="py-3 px-4 align-top text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatIDR(so.totalAmount)}
                    </td>
                    <td className="py-3 px-4 align-top">
                      {linkedMo ? (
                        <div>
                          <span className="font-mono text-slate-800 font-medium">
                            {linkedMo.moNumber}
                          </span>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {linkedMo.batchLotNumber}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Belum dibuat</span>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <span className={`font-medium ${stateInfo.tone}`}>{stateInfo.label}</span>
                    </td>
                    <td className="py-3 px-4 align-top text-right">
                      {so.state === 'draft' && (
                        <button
                          disabled={confirming}
                          onClick={() => onConfirmSo(so.id)}
                          className="px-3 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {confirming ? 'Memproses...' : 'Konfirmasi & Buat MO'}
                        </button>
                      )}
                      {so.state === 'ready' && (
                        <button
                          disabled={delivering}
                          onClick={() => onDeliverSo(so.id)}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {delivering ? 'Mengirim...' : 'Kirim & Tagih Pelunasan'}
                        </button>
                      )}
                      {so.state === 'in_production' && (
                        <span className="text-[11px] text-slate-500">Proses di Produksi</span>
                      )}
                      {so.state === 'delivered' && (
                        <span className="text-[11px] text-emerald-700 font-medium">Selesai</span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 px-4 text-center text-xs text-slate-500">
                    Tidak ada Sales Order pada filter ini.{' '}
                    <button
                      onClick={onOpenNewSo}
                      className="text-emerald-700 font-medium hover:underline ml-1"
                    >
                      Buat Sales Order baru
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
