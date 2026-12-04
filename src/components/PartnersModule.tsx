import { ErpWorkspace } from '../types/erp';

interface PartnersModuleProps {
  data: ErpWorkspace;
  onOpenNewPartner: () => void;
}

export function PartnersModule({ data, onOpenNewPartner }: PartnersModuleProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900">
          Daftar Klien Maklon & Supplier Bahan Herbal
        </h3>
        <button
          onClick={onOpenNewPartner}
          className="px-3 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 whitespace-nowrap shrink-0"
        >
          + Tambah Mitra
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
              <th className="py-2.5 px-4">Nama Perusahaan / Brand</th>
              <th className="py-2.5 px-4">Peran</th>
              <th className="py-2.5 px-4">Kota</th>
              <th className="py-2.5 px-4">Kontak</th>
              <th className="py-2.5 px-4">Prefix BPOM</th>
              <th className="py-2.5 px-4">Catatan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {data.partners.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="py-3 px-4 font-medium text-slate-900">{p.name}</td>
                <td className="py-3 px-4">
                  <span
                    className={`font-medium ${
                      p.partnerType === 'client'
                        ? 'text-emerald-700'
                        : p.partnerType === 'supplier'
                          ? 'text-sky-700'
                          : 'text-indigo-700'
                    }`}
                  >
                    {p.partnerType === 'client'
                      ? 'Klien Maklon'
                      : p.partnerType === 'supplier'
                        ? 'Supplier Bahan'
                        : 'Klien & Supplier'}
                  </span>
                </td>
                <td className="py-3 px-4 text-slate-600">{p.city || '-'}</td>
                <td className="py-3 px-4 text-slate-600">
                  <div>{p.phone || '-'}</div>
                  <div className="text-[11px] text-slate-400">{p.email || ''}</div>
                </td>
                <td className="py-3 px-4 font-mono text-slate-700">{p.bpomRegPrefix || '-'}</td>
                <td className="py-3 px-4 text-slate-500 max-w-xs truncate">{p.notes || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
