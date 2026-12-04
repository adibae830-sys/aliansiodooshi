import { ErpWorkspace } from '../types/erp';
import { formatIDR, formatQty } from '../lib/format';

interface BomModuleProps {
  data: ErpWorkspace;
  onOpenNewBom: () => void;
}

export function BomModule({ data, onOpenNewBom }: BomModuleProps) {
  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));

  return (
    <div className="space-y-4">
      {data.boms.map((bom) => {
        const fg = productMap.get(bom.productId);
        const client = bom.clientId ? partnerMap.get(bom.clientId) : null;
        const lines = data.bomLines.filter((l) => l.bomId === bom.id);

        const factoryMaterialCost = lines.reduce((sum, l) => {
          if (l.supplySource !== 'factory_stock') return sum;
          const comp = productMap.get(l.componentId);
          return sum + Number(l.qtyPerBatch) * (comp?.unitCost || 0);
        }, 0);

        const costPerUnit =
          Math.round(factoryMaterialCost / Math.max(1, Number(bom.batchSize))) +
          bom.maklonFeePerUnit;

        return (
          <div
            key={bom.id}
            className="bg-white border border-slate-200 rounded-lg overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-slate-900">{bom.code}</span>
                  <span>·</span>
                  <span>Sediaan: {bom.dosageForm}</span>
                  <span>·</span>
                  <span>BPOM: {bom.bpomStatus}</span>
                </div>
                <h3 className="text-base font-semibold text-slate-900 mt-0.5">{fg?.name}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Klien: {client?.name || 'Formula Umum'} · Basis Batch:{' '}
                  <span className="font-mono tabular-nums">
                    {formatQty(bom.batchSize)} {fg?.uom}
                  </span>
                </p>
              </div>
              <div className="text-left sm:text-right">
                <div className="text-[11px] text-slate-500">
                  Jasa Maklon + Estimasi Bahan Pabrik / Unit
                </div>
                <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatIDR(costPerUnit)} / {fg?.uom}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <th className="py-2 px-5">SKU</th>
                    <th className="py-2 px-5">Komponen Bahan / Kemasan</th>
                    <th className="py-2 px-5">Sumber Penyediaan</th>
                    <th className="py-2 px-5 text-right">Takaran per {formatQty(bom.batchSize)} {fg?.uom}</th>
                    <th className="py-2 px-5 text-right">Estimasi Biaya Pabrik</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {lines.map((line) => {
                    const comp = productMap.get(line.componentId);
                    const isClient = line.supplySource === 'client_provided';
                    const lineCost = isClient
                      ? 0
                      : Math.round(Number(line.qtyPerBatch) * (comp?.unitCost || 0));

                    return (
                      <tr key={line.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-5 font-mono text-slate-600">{comp?.sku}</td>
                        <td className="py-2.5 px-5 font-medium text-slate-900">{comp?.name}</td>
                        <td className="py-2.5 px-5">
                          <span
                            className={`font-medium ${
                              isClient ? 'text-indigo-700' : 'text-emerald-700'
                            }`}
                          >
                            {isClient ? 'Titipan Klien (Konsinyasi)' : 'Disediakan Pabrik'}
                          </span>
                        </td>
                        <td className="py-2.5 px-5 text-right font-mono tabular-nums text-slate-800">
                          {formatQty(line.qtyPerBatch)} {comp?.uom}
                        </td>
                        <td className="py-2.5 px-5 text-right font-mono tabular-nums text-slate-700">
                          {isClient ? 'Rp 0 (Milik Klien)' : formatIDR(lineCost)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}

      {data.boms.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-500">
          Belum ada Formula (BoM).{' '}
          <button
            onClick={onOpenNewBom}
            className="text-emerald-700 font-medium hover:underline"
          >
            Buat Formula Herbal pertama
          </button>
        </div>
      )}
    </div>
  );
}
