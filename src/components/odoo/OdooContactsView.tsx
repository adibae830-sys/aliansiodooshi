import { Plus } from 'lucide-react';
import { ErpWorkspace } from '../../types/erp';

export type ContactsSubMenu = 'all' | 'clients' | 'suppliers';

interface OdooContactsViewProps {
  data: ErpWorkspace;
  subMenu: ContactsSubMenu;
  onOpenNewPartner: () => void;
}

export function OdooContactsView({
  data,
  subMenu,
  onOpenNewPartner,
}: OdooContactsViewProps) {
  const filtered = data.partners.filter((p) => {
    if (subMenu === 'clients') {
      return p.partnerType === 'client' || p.partnerType === 'both';
    }
    if (subMenu === 'suppliers') {
      return p.partnerType === 'supplier' || p.partnerType === 'both';
    }
    return true;
  });

  const subTitleMap: Record<ContactsSubMenu, string> = {
    all: 'Semua Kontak',
    clients: 'Klien Maklon',
    suppliers: 'Supplier Bahan',
  };

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      <div className="bg-white/92 backdrop-blur-xs border-b border-[#2E7D32]/15 px-5 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenNewPartner}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[#2E7D32] hover:bg-[#236327] text-white rounded flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Baru
          </button>
          <span className="text-sm font-medium text-slate-900">
            {subTitleMap[subMenu]}
          </span>
        </div>
      </div>

      <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((p) => (
          <div
            key={p.id}
            className="bg-white border border-slate-200 rounded p-4 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 truncate">{p.name}</h3>
                <span className="text-[11px] font-medium text-[#017E84] shrink-0">
                  {p.partnerType === 'client'
                    ? 'Klien'
                    : p.partnerType === 'supplier'
                      ? 'Supplier'
                      : 'Klien & Supplier'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {p.city || '-'} {p.bpomRegPrefix ? `· BPOM ${p.bpomRegPrefix}` : ''}
              </p>
              <p className="text-xs text-slate-600 mt-2">
                {p.phone || '-'} · {p.email || '-'}
              </p>
            </div>
            {p.notes && (
              <p className="mt-3 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                {p.notes}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
