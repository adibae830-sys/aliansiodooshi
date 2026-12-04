import { useState } from 'react';
import { ErpWorkspace } from '../types/erp';
import { formatIDR, INVOICE_STATE_LABEL } from '../lib/format';

interface AccountingModuleProps {
  data: ErpWorkspace;
  busyId: string | null;
  onUpdateInvoiceState: (invoiceId: number, state: string) => Promise<void>;
}

export function AccountingModule({
  data,
  busyId,
  onUpdateInvoiceState,
}: AccountingModuleProps) {
  const [filter, setFilter] = useState<'all' | 'out_invoice' | 'in_bill'>('all');

  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));

  const totalReceivable = data.invoices
    .filter((i) => i.moveType === 'out_invoice' && i.state !== 'paid')
    .reduce((s, i) => s + i.amount, 0);

  const totalCollected = data.invoices
    .filter((i) => i.moveType === 'out_invoice' && i.state === 'paid')
    .reduce((s, i) => s + i.amount, 0);

  const totalPayable = data.invoices
    .filter((i) => i.moveType === 'in_bill' && i.state !== 'paid')
    .reduce((s, i) => s + i.amount, 0);

  const filtered = data.invoices.filter((inv) => {
    if (filter !== 'all' && inv.moveType !== filter) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 border border-slate-200 bg-white rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4">
          <p className="text-xs text-slate-500">Pendapatan Klien (Lunas)</p>
          <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-emerald-700">
            {formatIDR(totalCollected)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Piutang Klien (Belum Dibayar)</p>
          <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-amber-700">
            {formatIDR(totalReceivable)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Hutang Supplier Bahan Baku</p>
          <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900">
            {formatIDR(totalPayable)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md w-fit">
        {[
          { key: 'all', label: 'Semua Jurnal' },
          { key: 'out_invoice', label: 'Invoice Klien (DP & Pelunasan)' },
          { key: 'in_bill', label: 'Tagihan Supplier (Vendor Bill)' },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key as 'all' | 'out_invoice' | 'in_bill')}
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

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4">No. Dokumen</th>
                <th className="py-2.5 px-4">Tipe</th>
                <th className="py-2.5 px-4">Klien / Supplier</th>
                <th className="py-2.5 px-4">Keterangan</th>
                <th className="py-2.5 px-4">Jatuh Tempo</th>
                <th className="py-2.5 px-4 text-right">Nominal</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((inv) => {
                const partner = partnerMap.get(inv.partnerId);
                const st = INVOICE_STATE_LABEL[inv.state] || { label: inv.state, tone: '' };
                const isBusy = busyId === `inv-${inv.id}`;

                return (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-medium text-slate-900">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={
                          inv.moveType === 'out_invoice'
                            ? 'text-emerald-700 font-medium'
                            : 'text-slate-700 font-medium'
                        }
                      >
                        {inv.moveType === 'out_invoice' ? 'Invoice Klien' : 'Tagihan Supplier'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">{partner?.name}</td>
                    <td className="py-3 px-4 text-slate-600">{inv.description}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">{inv.dueDate}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatIDR(inv.amount)}
                    </td>
                    <td className={`py-3 px-4 font-medium ${st.tone}`}>{st.label}</td>
                    <td className="py-3 px-4 text-right">
                      {inv.state !== 'paid' ? (
                        <button
                          disabled={isBusy}
                          onClick={() => onUpdateInvoiceState(inv.id, 'paid')}
                          className="px-3 py-1 text-xs font-medium bg-emerald-700 text-white rounded hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {isBusy ? '...' : 'Tandai Lunas'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-emerald-700 font-medium">Terbayar</span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                    Belum ada transaksi invoice atau tagihan supplier.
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
