import { useMemo, useState } from 'react';
import { ChevronDown, Download, Plus, Upload } from 'lucide-react';
import { ErpWorkspace, Partner } from '../../types/erp';
import { CustomFilterRule, OdooSearchBar } from './OdooSearchBar';
import { SkeletonCards } from '../ui/Skeleton';
import { useRowSelection } from '../../lib/useRowSelection';
import { OdooSelectionBar } from './OdooSelectionBar';
import { ExportDialogField, OdooExportDialog } from './OdooExportDialog';
import { OdooImportDialog } from './OdooImportDialog';
import { useI18n } from '../../lib/i18n';

export type ContactsSubMenu = 'all' | 'clients' | 'suppliers';

interface OdooContactsViewProps {
  data: ErpWorkspace;
  subMenu: ContactsSubMenu;
  isLoading?: boolean;
  canImportData?: boolean;
  getToken?: () => Promise<string | null>;
  onOpenNewPartner: () => void;
  onImportComplete?: () => void;
  onToast?: (type: 'ok' | 'err', text: string) => void;
}

export function OdooContactsView({
  data,
  subMenu,
  isLoading = false,
  canImportData = false,
  getToken,
  onOpenNewPartner,
  onImportComplete,
  onToast,
}: OdooContactsViewProps) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [customFilters, setCustomFilters] = useState<CustomFilterRule[]>([]);
  const [groupBy, setGroupBy] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [showExportModal, setShowExportModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const accentColor = data.appSettings?.accentColor || '#2E7D32';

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
        const typeRaw = p.partnerType;
        const typeLabel =
          p.partnerType === 'client'
            ? t('contacts.type.client')
            : p.partnerType === 'supplier'
              ? t('contacts.type.supplier')
              : t('contacts.type.both');
        const hay = `${p.name} ${p.city || ''} ${p.email || ''} ${p.phone || ''} ${
          p.bpomRegPrefix || ''
        } ${typeRaw} ${typeLabel}`.toLowerCase();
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
  }, [data.partners, subMenu, search, activeFilters, customFilters, t]);

  const pagePartnerIds = useMemo(() => filtered.map((p) => p.id), [filtered]);
  const contactSelection = useRowSelection<number>(pagePartnerIds, [
    subMenu,
    search,
    activeFilters,
    customFilters,
    groupBy,
  ]);
  const selectedPartners = useMemo(
    () => filtered.filter((p) => contactSelection.selectedIds.has(p.id)),
    [filtered, contactSelection.selectedIds]
  );

  const contactExportFields = useMemo<Array<ExportDialogField<Partner>>>(
    () => [
      { id: 'name', label: t('contacts.export.name'), defaultSelected: true, getter: (p) => p.name },
      {
        id: 'partnerType',
        label: t('contacts.export.partnerType'),
        defaultSelected: true,
        getter: (p) =>
          p.partnerType === 'client'
            ? t('contacts.type.client')
            : p.partnerType === 'supplier'
              ? t('contacts.type.supplier')
              : t('contacts.type.both'),
      },
      { id: 'city', label: t('contacts.export.city'), defaultSelected: true, getter: (p) => p.city || '' },
      { id: 'phone', label: t('contacts.export.phone'), defaultSelected: true, getter: (p) => p.phone || '' },
      { id: 'email', label: t('contacts.export.email'), defaultSelected: true, getter: (p) => p.email || '' },
      { id: 'bpom', label: t('contacts.export.bpom'), defaultSelected: true, getter: (p) => p.bpomRegPrefix || '' },
      { id: 'address', label: t('contacts.export.address'), getter: (p) => p.address || '' },
      { id: 'notes', label: t('common.notes'), getter: (p) => p.notes || '' },
    ],
    [t]
  );

  const grouped = useMemo(() => {
    if (!groupBy) return [{ label: '', rows: filtered }];
    const map = new Map<string, Partner[]>();
    filtered.forEach((p) => {
      let key = t('contacts.group.other');
      if (groupBy === 'partnerType') {
        key =
          p.partnerType === 'client'
            ? t('contacts.title.clients')
            : p.partnerType === 'supplier'
              ? t('contacts.title.suppliers')
              : t('contacts.type.both');
      } else if (groupBy === 'city') {
        key = p.city || t('contacts.group.cityEmpty');
      } else if (groupBy === 'bpom') {
        key = p.bpomRegPrefix ? t('contacts.group.hasBpom') : t('contacts.group.noBpom');
      }
      const list = map.get(key) || [];
      list.push(p);
      map.set(key, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [filtered, groupBy, t]);

  const subTitleMap: Record<ContactsSubMenu, string> = {
    all: t('contacts.title.all'),
    clients: t('contacts.title.clients'),
    suppliers: t('contacts.title.suppliers'),
  };

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      <div className="erp-sticky-controlbar border-b border-[#2E7D32]/15 dark:border-slate-700 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {contactSelection.count > 0 ? (
            <OdooSelectionBar
              count={contactSelection.count}
              onClear={contactSelection.clear}
              menuActions={[
                {
                  id: 'export',
                  label: t('contacts.toolbar.export'),
                  icon: <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />,
                  onClick: () => setShowExportModal(true),
                },
              ]}
            />
          ) : (
            <>
              <button
                type="button"
                onClick={onOpenNewPartner}
                disabled={isLoading}
                className="px-3.5 py-1.5 text-xs font-semibold bg-[#2E7D32] hover:bg-[#236327] text-white rounded flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" /> {t('contacts.toolbar.new')}
              </button>
              <button
                type="button"
                disabled={isLoading || filtered.length === 0}
                onClick={() => setShowExportModal(true)}
                className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('contacts.toolbar.export')}</span>
              </button>
              {canImportData && getToken && (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => setShowImportModal(true)}
                  className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t('contacts.toolbar.import')}</span>
                </button>
              )}
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {subTitleMap[subMenu]}
              </span>
            </>
          )}
        </div>

        <OdooSearchBar
          storageKey={`herbamaklon_contacts_${subMenu}`}
          search={search}
          onSearchChange={setSearch}
          filterSections={[
            [
              { key: 'individuals', label: t('contacts.filter.individuals') },
              { key: 'companies', label: t('contacts.filter.companies') },
            ],
            [
              { key: 'clients', label: t('contacts.filter.clients') },
              { key: 'suppliers', label: t('contacts.filter.suppliers') },
            ],
            [
              { key: 'has_bpom', label: t('contacts.filter.hasBpom') },
              { key: 'has_email', label: t('contacts.filter.hasEmail') },
            ],
          ]}
          activeFilters={activeFilters}
          onToggleFilter={toggleFilter}
          customFilterFields={[
            { key: 'name', label: t('contacts.export.name') },
            { key: 'city', label: t('contacts.export.city') },
            { key: 'email', label: t('contacts.export.email') },
            { key: 'bpom', label: t('contacts.export.bpom') },
          ]}
          customFilters={customFilters}
          onAddCustomFilter={(rule) =>
            setCustomFilters((prev) => [...prev, { id: `cf-${Date.now()}`, ...rule }])
          }
          onRemoveCustomFilter={(id) =>
            setCustomFilters((prev) => prev.filter((item) => item.id !== id))
          }
          groupOptions={[
            { key: 'partnerType', label: t('contacts.export.partnerType') },
            { key: 'city', label: t('contacts.group.cityCountry') },
            { key: 'bpom', label: t('contacts.group.bpomStatus'), section: 'custom' },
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
                      {grp.rows.map((p) => {
                        const isSelected = contactSelection.isSelected(p.id);
                        return (
                          <div
                            key={p.id}
                            onClick={() => contactSelection.toggle(p.id)}
                            className={`cursor-pointer rounded p-4 flex flex-col justify-between border transition-colors ${
                              isSelected
                                ? 'bg-[#E6F4F5]/75 dark:bg-teal-950/45 border-[#017E84]/60 dark:border-teal-400/50'
                                : 'bg-white dark:bg-slate-900/80 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => contactSelection.toggle(p.id)}
                                    onClick={(e) => e.stopPropagation()}
                                    aria-label={t('contacts.aria.select', { name: p.name })}
                                    className="rounded border-slate-300 dark:border-slate-600 accent-[#017E84] shrink-0"
                                  />
                                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                    {p.name}
                                  </h3>
                                </div>
                                <span className="text-[11px] font-medium text-[#017E84] dark:text-teal-300 shrink-0">
                                  {p.partnerType === 'client'
                                    ? t('contacts.type.client')
                                    : p.partnerType === 'supplier'
                                      ? t('contacts.type.supplier')
                                      : t('contacts.type.both')}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                {p.city || '-'}{' '}
                                {p.bpomRegPrefix ? `· BPOM ${p.bpomRegPrefix}` : ''}
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-300 mt-2">
                                {p.phone || '-'} · {p.email || '-'}
                              </p>
                            </div>
                            {p.notes && (
                              <p className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                                {p.notes}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {filtered.length === 0 && (
              <div className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                {t('contacts.empty')}
              </div>
            )}
          </>
        )}
      </div>

      {exportNotice && (
        <div className="fixed bottom-4 right-4 z-40 px-4 py-2.5 rounded-md border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-200 text-xs shadow-lg flex items-center gap-3">
          <span>{exportNotice}</span>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            className="text-emerald-700 dark:text-emerald-300 font-semibold"
          >
            {t('common.close')}
          </button>
        </div>
      )}

      <OdooExportDialog<Partner>
        isOpen={showExportModal}
        moduleKey="contacts"
        moduleLabel={t('contacts.title.all')}
        filePrefix={t('contacts.export.filePrefix')}
        sheetName={t('contacts.export.sheetName')}
        fields={contactExportFields}
        rows={filtered}
        selectedRows={selectedPartners}
        accentColor={accentColor}
        onClose={() => setShowExportModal(false)}
        onExported={(msg) => setExportNotice(msg)}
      />

      {canImportData && getToken && (
        <OdooImportDialog
          isOpen={showImportModal}
          entity="partners"
          entityLabel={t('contacts.title.all')}
          activeCompanyCode={data.activeCompany?.code || '-'}
          accentColor={accentColor}
          getToken={getToken}
          onClose={() => setShowImportModal(false)}
          onImportComplete={() => {
            onImportComplete?.();
          }}
          onToast={onToast}
        />
      )}
    </div>
  );
}
