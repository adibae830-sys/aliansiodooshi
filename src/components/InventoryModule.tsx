import { useState } from 'react';
import { ErpWorkspace } from '../types/erp';
import { formatIDR, formatQty } from '../lib/format';

interface InventoryModuleProps {
  data: ErpWorkspace;
  onOpenNewProduct: () => void;
  onOpenAddLot: (productId?: number) => void;
}

export function InventoryModule({
  data,
  onOpenNewProduct,
  onOpenAddLot,
}: InventoryModuleProps) {
  const [locFilter, setLocFilter] = useState<string>('all');
  const [tab, setTab] = useState<'lots' | 'products'>('lots');

  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));

  const filteredLots = data.stockLots.filter((lot) => {
    if (locFilter !== 'all' && lot.warehouseLocation !== locFilter) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          <button
            onClick={() => setTab('lots')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              tab === 'lots'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Stok per Lot & Lokasi ({data.stockLots.length})
          </button>
          <button
            onClick={() => setTab('products')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              tab === 'products'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Master Bahan & Produk ({data.products.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onOpenAddLot()}
            className="px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            + Terima / Sesuaikan Lot
          </button>
          <button
            onClick={onOpenNewProduct}
            className="px-3 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 whitespace-nowrap shrink-0"
          >
            + Tambah Produk / Bahan
          </button>
        </div>
      </div>

      {tab === 'lots' ? (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              { key: 'all', label: 'Semua Lokasi' },
              { key: 'WH/Stock/Factory', label: 'Gudang Bahan Pabrik' },
              { key: 'WH/Stock/Client-Consigned', label: 'Gudang Titipan Klien' },
              { key: 'WH/Finished-Goods', label: 'Gudang Barang Jadi' },
            ].map((loc) => (
              <button
                key={loc.key}
                onClick={() => setLocFilter(loc.key)}
                className={`px-3 py-1 text-xs rounded border transition-colors whitespace-nowrap shrink-0 ${
                  locFilter === loc.key
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-800 font-medium'
                    : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                }`}
              >
                {loc.label}
              </button>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 px-4">No. Lot / Batch</th>
                    <th className="py-2.5 px-4">Produk / Bahan</th>
                    <th className="py-2.5 px-4">Lokasi Gudang</th>
                    <th className="py-2.5 px-4">Pemilik</th>
                    <th className="py-2.5 px-4 text-right">Stok Fisik</th>
                    <th className="py-2.5 px-4 text-right">Terbooking MO</th>
                    <th className="py-2.5 px-4">Kedaluwarsa</th>
                    <th className="py-2.5 px-4">Status QC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredLots.map((lot) => {
                    const prod = productMap.get(lot.productId);
                    const owner = lot.ownerPartnerId
                      ? partnerMap.get(lot.ownerPartnerId)
                      : null;
                    const locLabel =
                      lot.warehouseLocation === 'WH/Stock/Client-Consigned'
                        ? 'Titipan Klien'
                        : lot.warehouseLocation === 'WH/Finished-Goods'
                          ? 'Barang Jadi'
                          : 'Bahan Pabrik';

                    return (
                      <tr key={lot.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono font-medium text-slate-900">
                          {lot.lotNumber}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900">{prod?.name}</div>
                          <div className="text-[11px] font-mono text-slate-400">{prod?.sku}</div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">{locLabel}</td>
                        <td className="py-2.5 px-4 text-slate-600">
                          {owner ? owner.name : 'Milik Pabrik'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                          {formatQty(lot.qtyOnHand)} {prod?.uom}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700">
                          {formatQty(lot.qtyReserved)} {prod?.uom}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-600">
                          {lot.expiryDate || '-'}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`font-medium ${
                              lot.qcStatus === 'passed'
                                ? 'text-emerald-700'
                                : lot.qcStatus === 'rejected'
                                  ? 'text-rose-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {lot.qcStatus === 'passed'
                              ? 'Lolos QC'
                              : lot.qcStatus === 'rejected'
                                ? 'Ditolak'
                                : 'Karantina'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredLots.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                        Belum ada data lot di lokasi gudang ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">SKU</th>
                  <th className="py-2.5 px-4">Nama Produk / Bahan</th>
                  <th className="py-2.5 px-4">Kategori</th>
                  <th className="py-2.5 px-4">Kepemilikan</th>
                  <th className="py-2.5 px-4 text-right">Total Stok</th>
                  <th className="py-2.5 px-4 text-right">Harga Beli / Unit</th>
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {data.products.map((prod) => {
                  const totalStock = data.stockLots
                    .filter((l) => l.productId === prod.id)
                    .reduce((s, l) => s + Number(l.qtyOnHand), 0);
                  const owner = prod.ownerPartnerId
                    ? partnerMap.get(prod.ownerPartnerId)
                    : null;
                  const catLabel =
                    prod.category === 'finished_good'
                      ? 'Produk Jadi'
                      : prod.category === 'packaging'
                        ? 'Kemasan'
                        : 'Bahan Baku';

                  return (
                    <tr key={prod.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono text-slate-700">{prod.sku}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{prod.name}</td>
                      <td className="py-2.5 px-4 text-slate-600">{catLabel}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={
                            prod.ownership === 'client_consigned'
                              ? 'text-indigo-700 font-medium'
                              : 'text-slate-700'
                          }
                        >
                          {prod.ownership === 'client_consigned'
                            ? `Titipan (${owner?.name || 'Klien'})`
                            : 'Stok Pabrik'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                        {formatQty(totalStock)} {prod.uom}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {prod.ownership === 'client_consigned'
                          ? 'Rp 0 (Titipan)'
                          : formatIDR(prod.unitCost)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          onClick={() => onOpenAddLot(prod.id)}
                          className="text-emerald-700 font-medium hover:underline whitespace-nowrap shrink-0"
                        >
                          + Tambah Lot
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
