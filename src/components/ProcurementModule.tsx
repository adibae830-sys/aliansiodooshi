import { ErpWorkspace } from '../types/erp';
import { CMR_STATE_LABEL, formatIDR, formatQty, PO_STATE_LABEL } from '../lib/format';

interface ProcurementModuleProps {
  data: ErpWorkspace;
  busyId: string | null;
  onOrderPo: (poId: number) => Promise<void>;
  onReceivePo: (poId: number) => Promise<void>;
  onOpenReceiveCmr: (receiptId: number) => void;
}

export function ProcurementModule({
  data,
  busyId,
  onOrderPo,
  onReceivePo,
  onOpenReceiveCmr,
}: ProcurementModuleProps) {
  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const moMap = new Map(data.manufacturingOrders.map((m) => [m.id, m]));

  return (
    <div className="space-y-6">
      {/* Section 1: Purchase Orders ke Supplier (Bahan Pabrik) */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Purchase Order ke Supplier (Bahan Disediakan Pabrik)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Otomatis dibuat saat bahan milik pabrik kurang untuk Manufacturing Order.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">
            {data.purchaseOrders.length} dokumen
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4">No. PO</th>
                <th className="py-2.5 px-4">Supplier</th>
                <th className="py-2.5 px-4">Bahan Baku / Kemasan</th>
                <th className="py-2.5 px-4">Ref. MO</th>
                <th className="py-2.5 px-4 text-right">Qty</th>
                <th className="py-2.5 px-4 text-right">Total Nilai</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {data.purchaseOrders.map((po) => {
                const supplier = partnerMap.get(po.supplierId);
                const prod = po.productId ? productMap.get(po.productId) : undefined;
                const mo = po.sourceMoId ? moMap.get(po.sourceMoId) : null;
                const st = PO_STATE_LABEL[po.state] || { label: po.state, tone: '' };
                const isBusyOrder = busyId === `order-po-${po.id}`;
                const isBusyReceive = busyId === `receive-po-${po.id}`;

                return (
                  <tr key={po.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-medium text-slate-900">
                      {po.poNumber}
                      <div className="text-[11px] text-slate-400 font-sans">
                        Est. {po.expectedDate}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">{supplier?.name}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{prod?.name}</div>
                      <div className="text-[11px] font-mono text-slate-400">{prod?.sku}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {mo ? mo.moNumber : 'Stok Umum'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {formatQty(po.qty)} {prod?.uom}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatIDR(po.totalCost)}
                    </td>
                    <td className={`py-3 px-4 font-medium ${st.tone}`}>{st.label}</td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {po.state === 'rfq' && (
                          <button
                            disabled={isBusyOrder}
                            onClick={() => onOrderPo(po.id)}
                            className="px-2.5 py-1 text-xs font-medium border border-slate-300 text-slate-700 rounded hover:bg-slate-100 whitespace-nowrap shrink-0"
                          >
                            {isBusyOrder ? '...' : 'Kirim PO'}
                          </button>
                        )}
                        {po.state !== 'received' && (
                          <button
                            disabled={isBusyReceive}
                            onClick={() => onReceivePo(po.id)}
                            className="px-3 py-1 text-xs font-medium bg-emerald-700 text-white rounded hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            {isBusyReceive ? 'Menyimpan...' : 'Terima ke Gudang'}
                          </button>
                        )}
                        {po.state === 'received' && (
                          <span className="text-[11px] text-emerald-700 font-medium">
                            Masuk Gudang
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {data.purchaseOrders.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                    Belum ada Purchase Order ke supplier.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: Penerimaan Bahan Titipan Klien */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Penerimaan Bahan Titipan Klien (Konsinyasi Maklon)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Permintaan otomatis ke klien untuk bahan baku atau kemasan yang wajib disuplai klien.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">
            {data.clientMaterialReceipts.length} dokumen
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4">No. Tanda Terima</th>
                <th className="py-2.5 px-4">Klien Pemilik Bahan</th>
                <th className="py-2.5 px-4">Bahan / Kemasan Titipan</th>
                <th className="py-2.5 px-4">Ref. MO</th>
                <th className="py-2.5 px-4 text-right">Qty Diminta</th>
                <th className="py-2.5 px-4">Lot & Expiry Masuk</th>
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
                    <td className="py-3 px-4 font-mono font-medium text-slate-900">
                      {cmr.receiptNumber}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">{client?.name}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{prod?.name}</div>
                      <div className="text-[11px] font-mono text-slate-400">{prod?.sku}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {mo ? mo.moNumber : '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {formatQty(cmr.qtyExpected)} {prod?.uom}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {cmr.lotNumber ? `${cmr.lotNumber} (${cmr.expiryDate || '-'})` : '-'}
                    </td>
                    <td className={`py-3 px-4 font-medium ${st.tone}`}>{st.label}</td>
                    <td className="py-3 px-4 text-right">
                      {cmr.state !== 'received' ? (
                        <button
                          onClick={() => onOpenReceiveCmr(cmr.id)}
                          className="px-3 py-1 text-xs font-medium bg-indigo-700 text-white rounded hover:bg-indigo-800 whitespace-nowrap shrink-0"
                        >
                          Terima Bahan Klien
                        </button>
                      ) : (
                        <span className="text-[11px] text-emerald-700 font-medium">
                          Masuk Lot Titipan
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {data.clientMaterialReceipts.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                    Belum ada penerimaan bahan titipan klien.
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
