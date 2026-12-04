import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Filter,
  LayoutGrid,
  List,
  MoreVertical,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ErpWorkspace, Product } from '../../types/erp';
import { formatQty } from '../../lib/format';

interface OdooProductMovesSubViewProps {
  data: ErpWorkspace;
  product: Product;
  onBackToProduct: () => void;
  onBackToList: () => void;
}

interface StockMoveRow {
  id: string;
  date: string;
  reference: string;
  productName: string;
  fromLoc: string;
  toLoc: string;
  qty: number;
  state: 'done' | 'waiting';
}

export function OdooProductMovesSubView({
  data,
  product,
  onBackToProduct,
  onBackToList,
}: OdooProductMovesSubViewProps) {
  const [onlyDoneFilter, setOnlyDoneFilter] = useState(true);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'kanban' | 'pivot'>('list');

  const userName = data.user.displayName || data.user.email.split('@')[0] || 'User';
  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const moMap = new Map(data.manufacturingOrders.map((m) => [m.id, m]));

  const moves = useMemo(() => {
    const list: StockMoveRow[] = [];

    // 1. Stock Lots / Inventory Adjustments
    data.stockLots
      .filter((l) => l.productId === product.id)
      .forEach((lot) => {
        list.push({
          id: `lot-${lot.id}`,
          date: 'Hari Ini',
          reference: `Kuantitas Produk Diupdate (${userName}) — ${lot.lotNumber}`,
          productName: product.name,
          fromLoc: 'Penyesuaian inventaris',
          toLoc: lot.warehouseLocation,
          qty: Number(lot.qtyOnHand || 0),
          state: 'done',
        });
      });

    // 2. Purchase Orders (Incoming)
    data.purchaseOrders
      .filter((po) => po.productId === product.id && po.state !== 'cancelled')
      .forEach((po) => {
        list.push({
          id: `po-${po.id}`,
          date: po.expectedDate,
          reference: `${po.poNumber} (${partnerMap.get(po.supplierId)?.name || 'Vendor'})`,
          productName: product.name,
          fromLoc: 'Partner Locations/Vendor',
          toLoc: 'WH/Stock/Factory',
          qty: Number(po.qty || 0),
          state: po.state === 'received' ? 'done' : 'waiting',
        });
      });

    // 3. Client Consigned Material Receipts
    data.clientMaterialReceipts
      .filter((c) => c.productId === product.id)
      .forEach((cmr) => {
        list.push({
          id: `cmr-${cmr.id}`,
          date: cmr.expiryDate || 'Jadwal Klien',
          reference: `${cmr.receiptNumber} (${partnerMap.get(cmr.clientId)?.name || 'Klien'})`,
          productName: product.name,
          fromLoc: 'Titipan Bahan Klien',
          toLoc: 'WH/Stock/Client-Consigned',
          qty: Number(cmr.state === 'received' ? cmr.qtyReceived : cmr.qtyExpected),
          state: cmr.state === 'received' ? 'done' : 'waiting',
        });
      });

    // 4. MO Component Consumptions
    data.moMaterialMoves
      .filter((mv) => mv.componentId === product.id)
      .forEach((mv) => {
        const mo = moMap.get(mv.moId);
        list.push({
          id: `mv-${mv.id}`,
          date: mo?.scheduledDate || '-',
          reference: `${mo?.moNumber || `MO #${mv.moId}`} (${mo?.batchLotNumber || ''})`,
          productName: product.name,
          fromLoc:
            mv.supplySource === 'client_provided'
              ? 'WH/Stock/Client-Consigned'
              : 'WH/Stock/Factory',
          toLoc: 'Production',
          qty: Number(mv.status === 'consumed' ? mv.qtyConsumed : mv.qtyRequired),
          state: mv.status === 'consumed' ? 'done' : 'waiting',
        });
      });

    // 5. Sales Order Deliveries
    data.salesOrders
      .filter((so) => so.productId === product.id && so.state !== 'cancelled')
      .forEach((so) => {
        list.push({
          id: `so-${so.id}`,
          date: so.commitmentDate,
          reference: `${so.orderNumber} (${partnerMap.get(so.clientId)?.name || 'Pelanggan'})`,
          productName: product.name,
          fromLoc: 'WH/Finished-Goods',
          toLoc: 'Partner Locations/Pelanggan',
          qty: Number(so.qtyOrdered || 0),
          state: so.state === 'delivered' || so.state === 'invoiced' ? 'done' : 'waiting',
        });
      });

    return list.filter((row) => {
      if (onlyDoneFilter && row.state !== 'done') return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        row.reference.toLowerCase().includes(q) ||
        row.fromLoc.toLowerCase().includes(q) ||
        row.toLoc.toLowerCase().includes(q)
      );
    });
  }, [data, product, onlyDoneFilter, search, userName]);

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      {/* Control Panel matching screenshot 5 (image_ba14b8e6.png) */}
      <div className="bg-white/92 backdrop-blur-xs border-b border-[#2E7D32]/15 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="leading-tight">
          <div className="flex items-center gap-1 text-[11px]">
            <button
              type="button"
              onClick={onBackToList}
              className="text-[#017E84] hover:underline font-medium"
            >
              ...
            </button>
            <span className="text-slate-400">/</span>
            <button
              type="button"
              onClick={onBackToProduct}
              className="text-[#017E84] hover:underline font-medium uppercase"
            >
              {product.name}
            </button>
          </div>
          <div className="flex items-center gap-1 text-xs font-medium text-slate-800">
            <span>Riwayat Pergerakan</span>
            <MoreVertical className="w-3.5 h-3.5 text-slate-400" />
          </div>
        </div>

        {/* Centered Search Pill with removable 'Selesai' chip */}
        <div className="flex-1 max-w-lg mx-auto flex items-center gap-2 px-3 py-1 border border-[#017E84]/45 rounded-full bg-white focus-within:border-[#017E84]">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          {onlyDoneFilter && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-[11px] font-medium text-slate-700 shrink-0">
              <Filter className="w-2.5 h-2.5 text-[#714B67]" />
              <span>Selesai</span>
              <button
                type="button"
                onClick={() => setOnlyDoneFilter(false)}
                className="text-slate-500 hover:text-slate-900"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {!onlyDoneFilter && (
            <button
              type="button"
              onClick={() => setOnlyDoneFilter(true)}
              className="text-[11px] text-[#017E84] hover:underline shrink-0"
            >
              + Filter Selesai
            </button>
          )}
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari ..."
            className="w-full text-xs bg-transparent focus:outline-none"
          />
        </div>

        {/* Pager & View Switcher */}
        <div className="flex items-center gap-2 text-xs text-slate-600 shrink-0">
          <span className="font-mono tabular-nums">
            {moves.length > 0 ? `1-${moves.length} / ${moves.length}` : '0 / 0'}
          </span>
          <div className="flex items-center border border-slate-200 rounded overflow-hidden">
            <button type="button" className="p-1.5 hover:bg-slate-50">
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button type="button" className="p-1.5 border-l border-slate-200 hover:bg-slate-50">
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center border border-slate-200 rounded overflow-hidden">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-1.5 ${viewMode === 'list' ? 'bg-slate-100 text-[#017E84]' : ''}`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`p-1.5 border-l border-slate-200 ${
                viewMode === 'kanban' ? 'bg-slate-100 text-[#017E84]' : ''
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('pivot')}
              className={`p-1.5 border-l border-slate-200 ${
                viewMode === 'pivot' ? 'bg-slate-100 text-[#017E84]' : ''
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Table matching screenshot 5 */}
      <div className="flex-1 bg-white">
        {viewMode === 'list' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-800 font-semibold">
                  <th className="py-2.5 px-4 w-10">
                    <input type="checkbox" className="rounded" />
                  </th>
                  <th className="py-2.5 px-4">
                    <span className="inline-flex items-center gap-1">
                      Tanggal <ArrowDown className="w-3 h-3 text-slate-500" />
                    </span>
                  </th>
                  <th className="py-2.5 px-4">Referensi</th>
                  <th className="py-2.5 px-4">Produk</th>
                  <th className="py-2.5 px-4">Dari</th>
                  <th className="py-2.5 px-4">Ke</th>
                  <th className="py-2.5 px-4 text-right">Kuantitas</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right w-10">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 inline" />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {moves.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      Belum ada pergerakan stok untuk filter ini.
                    </td>
                  </tr>
                ) : (
                  moves.map((mv) => (
                    <tr key={mv.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4">
                        <input type="checkbox" className="rounded" />
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {mv.date}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-[#8B6300]">
                        {mv.reference}
                      </td>
                      <td className="py-2.5 px-4 text-slate-900 uppercase">{mv.productName}</td>
                      <td className="py-2.5 px-4 text-slate-500">{mv.fromLoc}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-700">{mv.toLoc}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        {formatQty(mv.qty)}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            mv.state === 'done'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {mv.state === 'done' ? 'Selesai' : 'Menunggu'}
                        </span>
                      </td>
                      <td />
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {viewMode !== 'list' && (
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            {moves.map((mv) => (
              <div key={mv.id} className="border border-slate-200 rounded p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-slate-500">{mv.date}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      mv.state === 'done'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {mv.state === 'done' ? 'Selesai' : 'Menunggu'}
                  </span>
                </div>
                <div className="font-semibold text-[#8B6300]">{mv.reference}</div>
                <div className="text-slate-600">
                  {mv.fromLoc} → <span className="font-mono text-slate-900">{mv.toLoc}</span>
                </div>
                <div className="font-mono tabular-nums font-bold text-emerald-700">
                  {formatQty(mv.qty)} {product.uom}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
