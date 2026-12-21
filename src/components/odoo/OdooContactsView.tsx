import { useMemo, useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { ErpWorkspace, Partner } from '../../types/erp';
import { CustomFilterRule, OdooSearchBar } from './OdooSearchBar';
import { SkeletonCards } from '../ui/Skeleton';

export type ContactsSubMenu = 'all' | 'clients' | 'suppliers';

interface OdooContactsViewProps {
  data: ErpWorkspace;
  subMenu: ContactsSubMenu;
  isLoading?: boolean;
  onOpenNewPartner: () => void;
}

export function OdooContactsView({
  data,
  subMenu,
  isLoading = false,
  onOpenNewPartner,
}: OdooContactsViewProps) {
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [customFilters, setCustomFilters] = useState<CustomFilterRule[]>([]);
  const [groupBy, setGroupBy] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const toggleFilter = (key: string) => {
    setActiveFilters((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
    );
  };

  const filtered = useMemo(() => {
    return data.partners.filter((p) => {
      if (subMenu === 'clients' && p.partnerType !== 'client' && p.partnerType !== 'both') {
        return false;
      }
      if (
        subMenu === 'suppliers' &&
        p.partnerType !== 'supplier' &&
        p.partnerType !== 'both'
      ) {
        return false;
      }

      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${p.name} ${p.city || ''} ${p.email || ''} ${p.phone || ''} ${
          p.bpomRegPrefix || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      for (const fk of activeFilters) {
        if (fk === 'companies' && !/pt|cv|ud|herbal|maklon|farma/i.test(p.name)) {
          return false;
        }
        if (fk === 'individuals' && /pt|cv|ud|herbal|maklon|farma/i.test(p.name)) {
          return false;
        }
        if (fk === 'clients' && p.partnerType !== 'client' && p.partnerType !== 'both') {
          return false;
        }
        if (
          fk === 'suppliers' &&
          p.partnerType !== 'supplier' &&
          p.partnerType !== 'both'
        ) {
          return false;
        }
        if (fk === 'has_bpom' && !p.bpomRegPrefix) return false;
        if (fk === 'has_email' && !p.email) return false;
      }

      for (const cf of customFilters) {
        const needle = cf.value.trim().toLowerCase();
        if (!needle) continue;
        const val =
          cf.field === 'name'
            ? p.name
            : cf.field === 'city'
              ? p.city || ''
              : cf.field === 'email'
                ? p.email || ''
                : p.bpomRegPrefix || '';
        if (!val.toLowerCase().includes(needle)) return false;
      }

      return true;
    });
  }, [data.partners, subMenu, search, activeFilters, customFilters]);

  const grouped = useMemo(() => {
    if (!groupBy) return [{ label: '', rows: filtered }];
    const map = new Map<string, Partner[]>();
    filtered.forEach((p) => {
      let key = 'Lainnya';
      if (groupBy === 'partnerType') {
        key =
          p.partnerType === 'client'
            ? 'Klien Maklon'
            : p.partnerType === 'supplier'
              ? 'Supplier Bahan'
              : 'Klien & Supplier';
      } else if (groupBy === 'city') {
        key = p.city || '(Kota Belum Diisi)';
      } else if (groupBy === 'bpom') {
        key = p.bpomRegPrefix ? 'Memiliki Prefix BPOM' : 'Tanpa Prefix BPOM';
      }
      const list = map.get(key) || [];
      list.push(p);
      map.set(key, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [filtered, groupBy]);

  const subTitleMap: Record<ContactsSubMenu, string> = {
    all: 'Kontak',
    clients: 'Klien Maklon',
    suppliers: 'Supplier Bahan',
  };

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      <div className="erp-sticky-controlbar border-b border-[#2E7D32]/15 dark:border-slate-700 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenNewPartner}
            disabled={isLoading}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[#2E7D32] hover:bg-[#236327] text-white rounded flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" /> Baru
          </button>
          <span className="text-sm font-medium text-slate-900">
            {subTitleMap[subMenu]}
          </span>
        </div>

        <OdooSearchBar
          storageKey={`herbamaklon_contacts_${subMenu}`}
          search={search}
          onSearchChange={setSearch}
          filterSections={[
            [
              { key: 'individuals', label: 'Perorangan' },
              { key: 'companies', label: 'Perusahaan' },
            ],
            [
              { key: 'clients', label: 'Klien / Pelanggan' },
              { key: 'suppliers', label: 'Vendor / Supplier' },
            ],
            [
              { key: 'has_bpom', label: 'Terdaftar BPOM' },
              { key: 'has_email', label: 'Memiliki Email' },
            ],
          ]}
          activeFilters={activeFilters}
          onToggleFilter={toggleFilter}
          customFilterFields={[
            { key: 'name', label: 'Nama Kontak' },
            { key: 'city', label: 'Kota' },
            { key: 'email', label: 'Email' },
            { key: 'bpom', label: 'Prefix BPOM' },
          ]}
          customFilters={customFilters}
          onAddCustomFilter={(rule) =>
            setCustomFilters((prev) => [...prev, { id: `cf-${Date.now()}`, ...rule }])
          }
          onRemoveCustomFilter={(id) =>
            setCustomFilters((prev) => prev.filter((item) => item.id !== id))
          }
          groupOptions={[
            { key: 'partnerType', label: 'Tipe Mitra' },
            { key: 'city', label: 'Kota / Negara' },
            { key: 'bpom', label: 'Status BPOM', section: 'custom' },
          ]}
          groupBy={groupBy}
          onChangeGroupBy={setGroupBy}
          onApplyAll={({ filters, groupBy: g, query }) => {
            setActiveFilters(filters);
            setGroupBy(g);
            setSearch(query);
          }}
        />

        <div className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
          {filtered.length > 0 ? `1-${filtered.length} / ${filtered.length}` : '0 / 0'}
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {isLoading ? (
          <SkeletonCards count={6} columnsClassName="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" />
        ) : (
          <>
            {grouped.map((grp) => {
              const isCollapsed = Boolean(collapsedGroups[grp.label]);
              return (
                <div key={grp.label || 'all'} className="space-y-3">
                  {groupBy && (
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedGroups((prev) => ({
                          ...prev,
                          [grp.label]: !prev[grp.label],
                        }))
                      }
                      className="flex items-center gap-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded px-3 py-1.5"
                    >
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          isCollapsed ? '-rotate-90' : ''
                        }`}
                      />
                      <span>
                        {grp.label} ({grp.rows.length})
                      </span>
                    </button>
                  )}

                  {!isCollapsed && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {grp.rows.map((p) => (
                        <div
                          key={p.id}
                          className="bg-white border border-slate-200 rounded p-4 flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-sm font-semibold text-slate-900 truncate">
                                {p.name}
                              </h3>
                              <span className="text-[11px] font-medium text-[#017E84] shrink-0">
                                {p.partnerType === 'client'
                                  ? 'Klien'
                                  : p.partnerType === 'supplier'
                                    ? 'Supplier'
                                    : 'Klien & Supplier'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-1">
                              {p.city || '-'}{' '}
                              {p.bpomRegPrefix ? `· BPOM ${p.bpomRegPrefix}` : ''}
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
                  )}
                </div>
              );
            })}

            {filtered.length === 0 && (
              <div className="bg-white border border-slate-200 rounded py-10 text-center text-xs text-slate-500">
                Tidak ada kontak yang sesuai filter pencarian.
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
