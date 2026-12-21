import { Fragment, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  List,
  ListTree,
  MoreVertical,
  Pencil,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ChartAccount } from '../../types/erp';
import { CustomFilterRule, OdooSearchBar } from './OdooSearchBar';
import { SkeletonTable } from '../ui/Skeleton';
import { useRowSelection } from '../../lib/useRowSelection';
import { OdooSelectionBar, SELECTED_ROW_CLASS } from './OdooSelectionBar';
import { ExportDialogField, OdooExportDialog } from './OdooExportDialog';

const ACCOUNT_TYPES = [
  'Bank dan Tunai',
  'Aktiva Lancar',
  'Piutang',
  'Prabayar',
  'Aktiva Tetap',
  'Aset Tidak Lancar',
  'Utang',
  'Kartu Kredit',
  'Kewajiban Lancar',
  'Kewajiban Tidak Lancar',
  'Ekuitas',
  'Penghasilan Tahun Berjalan',
  'Pendapatan',
  'Pendapatan Lainnya',
  'Harga Pokok Penjualan',
  'Beban',
  'Depresiasi',
  'Pengeluaran Lainnya',
] as const;

const STANDARD_PREFIXES = ['1', '2', '3', '4', '5', '6', '8', '9'];
const PAGE_SIZE = 80;

interface OdooChartOfAccountsViewProps {
  accounts: ChartAccount[];
  accentColor: string;
  busyId: string | null;
  isLoading?: boolean;
  onCreateAccount: (payload: {
    code: string;
    name: string;
    accountType: string;
    allowReconcile: boolean;
  }) => Promise<void>;
  onUpdateAccount: (
    accountId: number,
    payload: {
      code?: string;
      name?: string;
      accountType?: string;
      allowReconcile?: boolean;
    }
  ) => Promise<void>;
  onImportAccounts: (
    rows: Array<{
      code: string;
      name: string;
      accountType?: string;
      allowReconcile?: boolean;
    }>
  ) => Promise<void>;
  onDeleteAccount: (accountId: number) => Promise<void>;
}

function parseImportText(
  raw: string
): Array<{ code: string; name: string; accountType: string; allowReconcile: boolean }> {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed: Array<{ code: string; name: string; accountType: string; allowReconcile: boolean }> =
    [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const parts = line.includes('\t')
      ? line.split('\t')
      : line.includes(';')
        ? line.split(';')
        : line.split(',');

    const code = (parts[0] || '').replace(/^"|"$/g, '').trim();
    const name = (parts[1] || '').replace(/^"|"$/g, '').trim();
    const accountType = (parts[2] || 'Aktiva Lancar').replace(/^"|"$/g, '').trim();
    const reconcileRaw = (parts[3] || '').replace(/^"|"$/g, '').trim().toLowerCase();

    if (i === 0 && (code.toLowerCase() === 'kode' || code.toLowerCase() === 'code')) {
      continue;
    }
    if (!code || !name) continue;

    parsed.push({
      code,
      name,
      accountType: accountType || 'Aktiva Lancar',
      allowReconcile: ['true', '1', 'ya', 'yes'].includes(reconcileRaw),
    });
  }

  return parsed;
}

export function OdooChartOfAccountsView({
  accounts,
  accentColor,
  busyId,
  isLoading = false,
  onCreateAccount,
  onUpdateAccount,
  onImportAccounts,
  onDeleteAccount,
}: OdooChartOfAccountsViewProps) {
  const [search, setSearch] = useState('');
  const [selectedPrefix, setSelectedPrefix] = useState<string>('all');
  const [expandedPrefix, setExpandedPrefix] = useState<string | null>(null);
  const [coaFilters, setCoaFilters] = useState<string[]>([]);
  const [customFilters, setCustomFilters] = useState<CustomFilterRule[]>([]);
  const [groupBy, setGroupBy] = useState('');
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<'list' | 'form'>('list');

  // Selection & inline editing
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editCode, setEditCode] = useState('');
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState('Aktiva Lancar');
  const [editReconcile, setEditReconcile] = useState(false);

  // Inline create state
  const [isCreatingInline, setIsCreatingInline] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('Aktiva Lancar');
  const [newReconcile, setNewReconcile] = useState(false);

  // Form view selected account
  const [formAccountId, setFormAccountId] = useState<number | null>(null);

  // Popovers & import dialog
  const [showColMenu, setShowColMenu] = useState(false);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [showJenisCol, setShowJenisCol] = useState(true);
  const [showReconcileCol, setShowReconcileCol] = useState(true);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState(
    'Kode,Nama Akun,Jenis,Rekonsiliasi\n11210060,Piutang Lain-Lain,Piutang,Ya\n61700010,Beban R&D Formula Herbal,Beban,Tidak'
  );

  // Compute available 1-digit prefixes (always include Odoo standard 1,2,3,4,5,6,8,9 + any extra)
  const prefixDigits = useMemo(() => {
    const set = new Set<string>(STANDARD_PREFIXES);
    for (const acc of accounts) {
      const first = acc.code.trim().charAt(0);
      if (first) set.add(first);
    }
    return Array.from(set).sort();
  }, [accounts]);

  // 2-digit sub-prefixes for an expanded 1-digit group
  const subPrefixesForExpanded = useMemo(() => {
    if (!expandedPrefix) return [];
    const set = new Set<string>();
    for (const acc of accounts) {
      if (acc.code.startsWith(expandedPrefix) && acc.code.length >= 2) {
        set.add(acc.code.slice(0, 2));
      }
    }
    return Array.from(set).sort();
  }, [accounts, expandedPrefix]);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (selectedPrefix !== 'all' && !acc.code.startsWith(selectedPrefix)) {
        return false;
      }
      for (const fk of coaFilters) {
        if (fk === 'reconcile_yes' && !acc.allowReconcile) return false;
        if (fk === 'reconcile_no' && acc.allowReconcile) return false;
        if (fk === 'bank_cash' && acc.accountType !== 'Bank dan Tunai') return false;
        if (
          fk === 'receivable_payable' &&
          acc.accountType !== 'Piutang' &&
          acc.accountType !== 'Utang'
        ) {
          return false;
        }
      }
      for (const cf of customFilters) {
        const needle = cf.value.trim().toLowerCase();
        if (!needle) continue;
        const target =
          cf.field === 'code'
            ? acc.code
            : cf.field === 'accountType'
              ? acc.accountType
              : acc.name;
        if (!target.toLowerCase().includes(needle)) return false;
      }
      if (!q) return true;
      return (
        acc.code.toLowerCase().includes(q) ||
        acc.name.toLowerCase().includes(q) ||
        acc.accountType.toLowerCase().includes(q)
      );
    });
  }, [accounts, selectedPrefix, coaFilters, customFilters, search]);

  const totalCount = filteredAccounts.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageAccounts = filteredAccounts.slice(startIdx, startIdx + PAGE_SIZE);
  const displayFrom = totalCount === 0 ? 0 : startIdx + 1;
  const displayTo = Math.min(totalCount, startIdx + pageAccounts.length);

  const groupedPageAccounts = useMemo(() => {
    if (!groupBy) return [{ label: '', rows: pageAccounts }];
    const map = new Map<string, ChartAccount[]>();
    pageAccounts.forEach((acc) => {
      const label =
        groupBy === 'accountType'
          ? acc.accountType
          : groupBy === 'prefix'
            ? `Golongan ${acc.code.trim().charAt(0) || '-'}`
            : acc.allowReconcile
              ? 'Izinkan Rekonsiliasi'
              : 'Tanpa Rekonsiliasi';
      const list = map.get(label) || [];
      list.push(acc);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [pageAccounts, groupBy]);

  const startCreateInline = () => {
    const prefix = selectedPrefix !== 'all' ? selectedPrefix.charAt(0) : '1';
    const defaultTypeByPrefix: Record<string, string> = {
      '1': 'Aktiva Lancar',
      '2': 'Kewajiban Lancar',
      '3': 'Ekuitas',
      '4': 'Pendapatan',
      '5': 'Harga Pokok Penjualan',
      '6': 'Beban',
      '8': 'Pendapatan Lainnya',
      '9': 'Ekuitas',
    };
    setNewCode(`${prefix}1000010`);
    setNewName('');
    setNewType(defaultTypeByPrefix[prefix] || 'Aktiva Lancar');
    setNewReconcile(false);
    setEditingId(null);
    setIsCreatingInline(true);
    setViewMode('list');
  };

  const beginEditRow = (acc: ChartAccount) => {
    setIsCreatingInline(false);
    setEditingId(acc.id);
    setEditCode(acc.code);
    setEditName(acc.name);
    setEditType(acc.accountType);
    setEditReconcile(acc.allowReconcile);
  };

  const openFormForAccount = (acc: ChartAccount) => {
    setFormAccountId(acc.id);
    setEditCode(acc.code);
    setEditName(acc.name);
    setEditType(acc.accountType);
    setEditReconcile(acc.allowReconcile);
    setViewMode('form');
  };

  const pageAccountIds = useMemo(() => pageAccounts.map((a) => a.id), [pageAccounts]);
  const coaSelection = useRowSelection<number>(pageAccountIds, [
    search,
    selectedPrefix,
    coaFilters,
    customFilters,
    groupBy,
    page,
  ]);
  const selectedAccounts = useMemo(
    () => filteredAccounts.filter((a) => coaSelection.selectedIds.has(a.id)),
    [filteredAccounts, coaSelection.selectedIds]
  );

  const coaExportFields = useMemo<Array<ExportDialogField<ChartAccount>>>(
    () => [
      { id: 'code', label: 'Kode', defaultSelected: true, getter: (a) => a.code },
      { id: 'name', label: 'Nama Akun', defaultSelected: true, getter: (a) => a.name },
      { id: 'accountType', label: 'Jenis', defaultSelected: true, getter: (a) => a.accountType },
      {
        id: 'allowReconcile',
        label: 'Rekonsiliasi Pembayaran',
        defaultSelected: true,
        getter: (a) => (a.allowReconcile ? 'Ya' : 'Tidak'),
      },
    ],
    []
  );

  const toggleSelectAll = coaSelection.togglePage;
  const toggleRowCheck = coaSelection.toggle;

  const parsedImportPreview = useMemo(() => parseImportText(importText), [importText]);

  const activeFormAccount =
    formAccountId !== null ? accounts.find((a) => a.id === formAccountId) || null : null;

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      {/* Control Panel matching Odoo Bagan Akun screenshot */}
      <div className="erp-sticky-controlbar border-b border-[#2E7D32]/15 dark:border-slate-700 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 relative">
          {viewMode === 'list' && coaSelection.count > 0 ? (
            <OdooSelectionBar
              count={coaSelection.count}
              onClear={coaSelection.clear}
              menuActions={[
                {
                  id: 'export',
                  label: 'Ekspor (XLSX / CSV)',
                  icon: <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />,
                  onClick: () => setShowExportModal(true),
                },
              ]}
            />
          ) : (
            <>
              <button
                onClick={startCreateInline}
                className="px-3 py-1.5 text-xs font-semibold text-white rounded whitespace-nowrap shrink-0"
                style={{ backgroundColor: accentColor }}
              >
                Baru
              </button>

              {viewMode === 'list' && (
                <button
                  onClick={() => setShowImportModal(true)}
                  className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 rounded hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                >
                  Impor
                </button>
              )}
            </>
          )}

          {viewMode === 'form' ? (
            <div className="leading-tight ml-1">
              <button
                onClick={() => setViewMode('list')}
                className="text-[11px] font-medium text-[#017E84] hover:underline block"
              >
                Bagan Akun
              </button>
              <div className="text-xs font-semibold text-slate-900 font-mono">
                {activeFormAccount ? `${activeFormAccount.code} ${activeFormAccount.name}` : 'Akun Baru'}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1 ml-1">
              <h1 className="text-sm font-medium text-slate-800 whitespace-nowrap">Bagan Akun</h1>
              <button
                onClick={() => setShowActionMenu((p) => !p)}
                className="p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded"
                title="Opsi Bagan Akun"
              >
                <MoreVertical className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {showActionMenu && (
            <div className="absolute left-0 top-full mt-1 w-48 bg-white border border-slate-200 rounded shadow-lg py-1 z-40 text-xs">
              <button
                onClick={() => {
                  setShowActionMenu(false);
                  setShowExportModal(true);
                }}
                className="w-full px-3 py-1.5 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
              >
                <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                Ekspor Data ({coaSelection.count > 0 ? `${coaSelection.count} dipilih` : `${filteredAccounts.length} akun`})
              </button>
              <button
                onClick={() => {
                  setShowActionMenu(false);
                  setShowImportModal(true);
                }}
                className="w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 flex items-center gap-2"
              >
                <Upload className="w-3.5 h-3.5 text-slate-500" />
                Impor Data Akun
              </button>
            </div>
          )}
        </div>

        {/* Centered 3-Column Odoo Search Bar synced with left prefix sidebar */}
        {viewMode === 'list' && (
          <OdooSearchBar
            storageKey="herbamaklon_coa"
            accentColor={accentColor}
            search={search}
            onSearchChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            filterSections={[
              [
                ...(selectedPrefix !== 'all' &&
                !['1', '2', '3', '4', '5', '6'].includes(selectedPrefix)
                  ? [{ key: `prefix:${selectedPrefix}`, label: `Awalan ${selectedPrefix}` }]
                  : []),
                { key: 'prefix:1', label: 'Aktiva (Awalan 1)' },
                { key: 'prefix:2', label: 'Kewajiban (Awalan 2)' },
                { key: 'prefix:3', label: 'Ekuitas (Awalan 3)' },
                { key: 'prefix:4', label: 'Pendapatan (Awalan 4)' },
                { key: 'prefix:5', label: 'HPP (Awalan 5)' },
                { key: 'prefix:6', label: 'Beban (Awalan 6)' },
              ],
              [
                { key: 'reconcile_yes', label: 'Izinkan Rekonsiliasi' },
                { key: 'reconcile_no', label: 'Tanpa Rekonsiliasi' },
                { key: 'bank_cash', label: 'Bank dan Tunai' },
                { key: 'receivable_payable', label: 'Piutang & Utang' },
              ],
            ]}
            activeFilters={
              selectedPrefix !== 'all' ? [`prefix:${selectedPrefix}`, ...coaFilters] : coaFilters
            }
            onToggleFilter={(k) => {
              setPage(1);
              if (k.startsWith('prefix:')) {
                const px = k.slice('prefix:'.length);
                if (selectedPrefix === px) {
                  setSelectedPrefix('all');
                  setExpandedPrefix(null);
                } else {
                  setSelectedPrefix(px);
                  setExpandedPrefix(px.charAt(0));
                }
                return;
              }
              setCoaFilters((prev) =>
                prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]
              );
            }}
            customFilterFields={[
              { key: 'code', label: 'Kode Akun' },
              { key: 'name', label: 'Nama Akun' },
              { key: 'accountType', label: 'Jenis Akun' },
            ]}
            customFilters={customFilters}
            onAddCustomFilter={(rule) => {
              setPage(1);
              setCustomFilters((prev) => [...prev, { id: `cf-${Date.now()}`, ...rule }]);
            }}
            onRemoveCustomFilter={(id) => {
              setPage(1);
              setCustomFilters((prev) => prev.filter((item) => item.id !== id));
            }}
            groupOptions={[
              { key: 'accountType', label: 'Jenis Akun' },
              { key: 'prefix', label: 'Golongan Kode (1 Digit)' },
              { key: 'allowReconcile', label: 'Rekonsiliasi Pembayaran' },
            ]}
            groupBy={groupBy}
            onChangeGroupBy={setGroupBy}
            onApplyAll={({ filters, groupBy: g, query }) => {
              const pxFilter = filters.find((f) => f.startsWith('prefix:'));
              setSelectedPrefix(pxFilter ? pxFilter.slice('prefix:'.length) : 'all');
              setCoaFilters(filters.filter((f) => !f.startsWith('prefix:')));
              setGroupBy(g);
              setSearch(query);
              setPage(1);
            }}
          />
        )}

        {/* Right Pagination + View Switcher */}
        <div className="flex items-center gap-2.5 shrink-0">
          {viewMode === 'list' && (
            <>
              <span className="text-xs font-mono tabular-nums text-slate-700">
                {displayFrom}-{displayTo} / {totalCount}
              </span>
              <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white">
                <button
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 hover:bg-slate-100 disabled:opacity-40 text-slate-700"
                  title="Halaman Sebelumnya"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 border-l border-slate-300 hover:bg-slate-100 disabled:opacity-40 text-slate-700"
                  title="Halaman Berikutnya"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}

          <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white">
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 ${
                viewMode === 'list' ? 'bg-slate-200 text-slate-900' : 'bg-white text-slate-500'
              }`}
              title="Tampilan Daftar"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                const target = activeFormAccount || filteredAccounts[0] || accounts[0] || null;
                if (target) {
                  openFormForAccount(target);
                } else {
                  setViewMode('form');
                }
              }}
              className={`p-1.5 border-l border-slate-300 ${
                viewMode === 'form' ? 'bg-slate-200 text-slate-900' : 'bg-white text-slate-500'
              }`}
              title="Tampilan Form"
            >
              <Columns3 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* LIST VIEW WITH LEFT DIGIT FILTER SIDEBAR */}
      {viewMode === 'list' ? (
        <div className="flex flex-1 min-h-0 bg-transparent">
          {/* Left Narrow Prefix Sidebar matching Odoo Screenshot */}
          <aside className="w-24 sm:w-28 shrink-0 border-r border-[#2E7D32]/15 bg-white/88 backdrop-blur-xs py-2.5 px-1.5 select-none">
            <div className="flex justify-center mb-2 text-slate-500">
              <ListTree className="w-4 h-4" />
            </div>

            <button
              onClick={() => {
                setSelectedPrefix('all');
                setExpandedPrefix(null);
                setPage(1);
              }}
              className={`w-full text-left px-2.5 py-1.5 rounded text-xs transition-colors ${
                selectedPrefix === 'all'
                  ? 'bg-[#E6F2F3] font-semibold text-slate-900'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              Semua
            </button>

            <div className="mt-1 space-y-0.5">
              {prefixDigits.map((digit) => {
                const isSelectedMain = selectedPrefix === digit;
                const isExpanded = expandedPrefix === digit;
                return (
                  <div key={digit}>
                    <button
                      onClick={() => {
                        setSelectedPrefix(digit);
                        setExpandedPrefix((prev) => (prev === digit ? null : digit));
                        setPage(1);
                      }}
                      className={`w-full text-left px-1.5 py-1 rounded text-xs flex items-center gap-1 transition-colors ${
                        isSelectedMain
                          ? 'bg-[#E6F2F3] font-semibold text-slate-900'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span
                        className={`text-[10px] text-slate-400 transition-transform inline-block ${
                          isExpanded ? 'rotate-90' : ''
                        }`}
                      >
                        ▸
                      </span>
                      <span className="font-mono tabular-nums">{digit}</span>
                    </button>

                    {isExpanded && subPrefixesForExpanded.length > 0 && (
                      <div className="ml-3 pl-1.5 border-l border-slate-200 my-0.5 space-y-0.5">
                        {subPrefixesForExpanded.map((sub) => (
                          <button
                            key={sub}
                            onClick={() => {
                              setSelectedPrefix(sub);
                              setPage(1);
                            }}
                            className={`w-full text-left px-2 py-0.5 rounded text-[11px] font-mono tabular-nums transition-colors ${
                              selectedPrefix === sub
                                ? 'bg-[#E6F2F3] font-semibold text-slate-900'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {sub}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Right Chart of Accounts Table */}
          <div className="flex-1 overflow-x-auto bg-transparent relative">
            <table className="w-full text-left border-collapse text-xs bg-white/92">
              <thead>
                <tr className="border-b border-slate-200 bg-white/95 text-[12px] font-semibold text-slate-800">
                  <th className="w-10 py-2.5 px-3">
                    <input
                      type="checkbox"
                      checked={coaSelection.isAllOnPage}
                      onChange={toggleSelectAll}
                      className="rounded border-slate-300 dark:border-slate-600 accent-[#017E84] focus:ring-0"
                    />
                  </th>
                  <th className="w-36 py-2.5 px-3">Kode</th>
                  <th className="py-2.5 px-3">Nama Akun</th>
                  {showJenisCol && <th className="w-56 py-2.5 px-3">Jenis</th>}
                  {showReconcileCol && (
                    <th className="w-52 py-2.5 px-3">Rekonsiliasi Pembayaran</th>
                  )}
                  <th className="w-14 py-2.5 px-3 text-right relative">
                    <button
                      onClick={() => setShowColMenu((p) => !p)}
                      className="p-1 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
                      title="Atur Kolom"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </button>

                    {showColMenu && (
                      <div className="absolute right-3 top-full mt-1 w-48 bg-white border border-slate-200 rounded shadow-lg p-2 z-30 text-left font-normal">
                        <label className="flex items-center gap-2 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 rounded cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showJenisCol}
                            onChange={(e) => setShowJenisCol(e.target.checked)}
                          />
                          Jenis
                        </label>
                        <label className="flex items-center gap-2 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 rounded cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showReconcileCol}
                            onChange={(e) => setShowReconcileCol(e.target.checked)}
                          />
                          Rekonsiliasi Pembayaran
                        </label>
                      </div>
                    )}
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200/75">
                {isLoading ? (
                  <SkeletonTable bodyOnly rows={8} cols={6} />
                ) : (
                  <>
                {isCreatingInline && (
                  <tr className="bg-[#E6F2F3]/50">
                    <td className="py-2 px-3" />
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        value={newCode}
                        onChange={(e) => setNewCode(e.target.value)}
                        placeholder="11210099"
                        className="w-28 px-2 py-1 text-xs font-mono border border-[#017E84] rounded bg-white focus:outline-none"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="Nama akun baru..."
                        autoFocus
                        className="w-full px-2 py-1 text-xs border border-[#017E84] rounded bg-white focus:outline-none"
                      />
                    </td>
                    {showJenisCol && (
                      <td className="py-2 px-3">
                        <select
                          value={newType}
                          onChange={(e) => setNewType(e.target.value)}
                          className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white focus:outline-none"
                        >
                          {ACCOUNT_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </td>
                    )}
                    {showReconcileCol && (
                      <td className="py-2 px-3">
                        {newType !== 'Bank dan Tunai' && (
                          <button
                            type="button"
                            role="switch"
                            aria-checked={newReconcile}
                            onClick={() => setNewReconcile((r) => !r)}
                            className={`relative inline-flex h-[18px] w-8 items-center rounded-full transition-colors ${
                              newReconcile
                                ? 'bg-[#00A04A]'
                                : 'bg-white border border-slate-400'
                            }`}
                          >
                            <span
                              className={`inline-block h-3 w-3 transform rounded-full transition-transform ${
                                newReconcile
                                  ? 'translate-x-[17px] bg-white'
                                  : 'translate-x-[2px] bg-slate-400'
                              }`}
                            />
                          </button>
                        )}
                      </td>
                    )}
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          disabled={busyId === 'create-coa' || !newCode.trim() || !newName.trim()}
                          onClick={async () => {
                            await onCreateAccount({
                              code: newCode,
                              name: newName,
                              accountType: newType,
                              allowReconcile: newReconcile,
                            });
                            setIsCreatingInline(false);
                          }}
                          className="px-2 py-1 text-[11px] font-semibold text-white rounded disabled:opacity-50"
                          style={{ backgroundColor: accentColor }}
                        >
                          Simpan
                        </button>
                        <button
                          onClick={() => setIsCreatingInline(false)}
                          className="px-2 py-1 text-[11px] border border-slate-300 rounded bg-white text-slate-600 hover:bg-slate-50"
                        >
                          Batal
                        </button>
                      </div>
                    </td>
                  </tr>
                )}

                {groupedPageAccounts.map((grp) => (
                  <Fragment key={grp.label || 'all'}>
                    {groupBy && (
                      <tr className="bg-slate-50/95 font-semibold text-slate-800">
                        <td colSpan={6} className="py-2 px-3">
                          {grp.label} ({grp.rows.length})
                        </td>
                      </tr>
                    )}
                    {grp.rows.map((acc) => {
                      const isEditing = editingId === acc.id;
                      const isChecked = coaSelection.isSelected(acc.id);
                      const isBankOrCash =
                        (isEditing ? editType : acc.accountType) === 'Bank dan Tunai';

                      return (
                        <tr
                          key={acc.id}
                          className={`group transition-colors ${
                            isChecked || isEditing
                              ? SELECTED_ROW_CLASS
                              : 'hover:bg-[#E6F2F3]/40 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <td className="py-2 px-3">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleRowCheck(acc.id)}
                              className="rounded border-slate-300 text-[#714B67] focus:ring-0"
                            />
                          </td>

                          <td
                            className="py-2 px-3 font-mono tabular-nums text-slate-800 cursor-pointer"
                            onDoubleClick={() => beginEditRow(acc)}
                          >
                            {isEditing ? (
                              <input
                                type="text"
                                value={editCode}
                                onChange={(e) => setEditCode(e.target.value)}
                                className="w-28 px-2 py-0.5 text-xs font-mono border border-[#017E84] rounded bg-white focus:outline-none"
                              />
                            ) : (
                              acc.code
                            )}
                          </td>

                          <td
                            className="py-2 px-3 text-slate-900 cursor-pointer"
                            onDoubleClick={() => beginEditRow(acc)}
                          >
                            {isEditing ? (
                              <input
                                type="text"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="w-full px-2 py-0.5 text-xs border border-[#017E84] rounded bg-white focus:outline-none"
                              />
                            ) : (
                              acc.name
                            )}
                          </td>

                          {showJenisCol && (
                            <td className="py-2 px-3 text-slate-700">
                              {isEditing ? (
                                <select
                                  value={editType}
                                  onChange={(e) => setEditType(e.target.value)}
                                  className="w-full px-2 py-0.5 text-xs border border-slate-300 rounded bg-white focus:outline-none"
                                >
                                  {ACCOUNT_TYPES.map((t) => (
                                    <option key={t} value={t}>
                                      {t}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                acc.accountType
                              )}
                            </td>
                          )}

                          {showReconcileCol && (
                            <td className="py-2 px-3">
                              {!isBankOrCash && (
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={isEditing ? editReconcile : acc.allowReconcile}
                                  disabled={busyId === `coa-${acc.id}`}
                                  onClick={() => {
                                    if (isEditing) {
                                      setEditReconcile((r) => !r);
                                    } else {
                                      onUpdateAccount(acc.id, {
                                        allowReconcile: !acc.allowReconcile,
                                      });
                                    }
                                  }}
                                  className={`relative inline-flex h-[18px] w-8 items-center rounded-full transition-colors ${
                                    (isEditing ? editReconcile : acc.allowReconcile)
                                      ? 'bg-[#00A04A]'
                                      : 'bg-white border border-slate-400'
                                  }`}
                                  title={
                                    acc.allowReconcile
                                      ? 'Rekonsiliasi Pembayaran Aktif'
                                      : 'Rekonsiliasi Pembayaran Nonaktif'
                                  }
                                >
                                  <span
                                    className={`inline-block h-3 w-3 transform rounded-full transition-transform ${
                                      (isEditing ? editReconcile : acc.allowReconcile)
                                        ? 'translate-x-[17px] bg-white'
                                        : 'translate-x-[2px] bg-slate-400'
                                    }`}
                                  />
                                </button>
                              )}
                            </td>
                          )}

                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            {isEditing ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  disabled={busyId === `coa-${acc.id}`}
                                  onClick={async () => {
                                    await onUpdateAccount(acc.id, {
                                      code: editCode,
                                      name: editName,
                                      accountType: editType,
                                      allowReconcile: editReconcile,
                                    });
                                    setEditingId(null);
                                  }}
                                  className="px-2 py-0.5 text-[11px] font-semibold text-white rounded"
                                  style={{ backgroundColor: accentColor }}
                                >
                                  Simpan
                                </button>
                                <button
                                  onClick={() => setEditingId(null)}
                                  className="px-2 py-0.5 text-[11px] border border-slate-300 rounded bg-white text-slate-600"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button
                                  onClick={() => beginEditRow(acc)}
                                  className="p-1 text-slate-400 hover:text-[#017E84] rounded"
                                  title="Edit Baris"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  disabled={busyId === `del-coa-${acc.id}`}
                                  onClick={() => onDeleteAccount(acc.id)}
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                  title="Hapus Akun"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}

                {pageAccounts.length === 0 && !isCreatingInline && (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-xs text-slate-500"
                    >
                      Tidak ada akun yang cocok dengan filter atau pencarian.
                    </td>
                  </tr>
                )}
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* FORM VIEW FOR EDITING SELECTED ACCOUNT */
        <div className="p-5 bg-transparent flex-1">
          <div className="max-w-3xl mx-auto bg-white border border-slate-300 rounded p-6 shadow-xs space-y-5 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <div className="text-[11px] text-slate-500 uppercase tracking-wider font-semibold">
                  Detail Akun Akuntansi
                </div>
                <h2 className="text-xl font-bold text-slate-900 mt-0.5 font-mono">
                  {editCode || '-'} · {editName || 'Akun'}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {activeFormAccount && (
                  <button
                    disabled={busyId === `del-coa-${activeFormAccount.id}`}
                    onClick={async () => {
                      await onDeleteAccount(activeFormAccount.id);
                      setFormAccountId(null);
                      setViewMode('list');
                    }}
                    className="px-3 py-1.5 border border-rose-300 text-rose-700 rounded hover:bg-rose-50 font-medium"
                  >
                    Hapus
                  </button>
                )}
                <button
                  disabled={!activeFormAccount || busyId === `coa-${activeFormAccount?.id}`}
                  onClick={async () => {
                    if (!activeFormAccount) return;
                    await onUpdateAccount(activeFormAccount.id, {
                      code: editCode,
                      name: editName,
                      accountType: editType,
                      allowReconcile: editReconcile,
                    });
                    setViewMode('list');
                  }}
                  className="px-4 py-1.5 text-white font-semibold rounded disabled:opacity-50"
                  style={{ backgroundColor: accentColor }}
                >
                  Simpan Perubahan
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kode Akun</label>
                <input
                  type="text"
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono focus:outline-none focus:border-[#017E84]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Jenis Akun</label>
                <select
                  value={editType}
                  onChange={(e) => setEditType(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white focus:outline-none focus:border-[#017E84]"
                >
                  {ACCOUNT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Nama Akun</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded focus:outline-none focus:border-[#017E84]"
                />
              </div>
              {editType !== 'Bank dan Tunai' && (
                <div className="sm:col-span-2 flex items-center justify-between pt-2 border-t border-slate-100">
                  <div>
                    <div className="font-semibold text-slate-800">Izinkan Rekonsiliasi Pembayaran</div>
                    <div className="text-[11px] text-slate-500">
                      Aktifkan agar akun ini bisa dicocokkan dengan faktur dan mutasi bank.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editReconcile}
                    onClick={() => setEditReconcile((r) => !r)}
                    className={`relative inline-flex h-[20px] w-9 items-center rounded-full transition-colors ${
                      editReconcile ? 'bg-[#00A04A]' : 'bg-white border border-slate-400'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                        editReconcile
                          ? 'translate-x-[19px] bg-white'
                          : 'translate-x-[2px] bg-slate-400'
                      }`}
                    />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* IMPORT CSV MODAL */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-md shadow-xl overflow-hidden text-xs">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Impor Bagan Akun (CSV)</h3>
              <button
                onClick={() => setShowImportModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-slate-600">
                Tempel baris CSV atau unggah file CSV dengan format:{' '}
                <span className="font-mono font-semibold text-slate-800">
                  Kode,Nama Akun,Jenis,Rekonsiliasi (Ya/Tidak)
                </span>
              </p>

              <input
                type="file"
                accept=".csv,.txt"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  file.text().then((txt) => setImportText(txt));
                }}
                className="block w-full text-xs text-slate-600 file:mr-3 file:py-1 file:px-3 file:rounded file:border file:border-slate-300 file:bg-slate-50 file:text-slate-700"
              />

              <textarea
                rows={7}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded font-mono text-[11px] focus:outline-none focus:border-[#017E84]"
              />

              <div className="text-[11px] text-slate-500">
                Terdeteksi{' '}
                <span className="font-semibold text-slate-800">
                  {parsedImportPreview.length}
                </span>{' '}
                akun siap diimpor / diperbarui.
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                onClick={() => setShowImportModal(false)}
                className="px-3.5 py-1.5 border border-slate-300 rounded bg-white text-slate-700 font-medium"
              >
                Batal
              </button>
              <button
                disabled={busyId === 'import-coa' || parsedImportPreview.length === 0}
                onClick={async () => {
                  await onImportAccounts(parsedImportPreview);
                  setShowImportModal(false);
                }}
                className="px-4 py-1.5 text-white font-semibold rounded disabled:opacity-50"
                style={{ backgroundColor: accentColor }}
              >
                Impor {parsedImportPreview.length} Akun
              </button>
            </div>
          </div>
        </div>
      )}

      {exportNotice && (
        <div className="fixed bottom-4 right-4 z-40 px-4 py-2.5 rounded-md border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-200 text-xs shadow-lg flex items-center gap-3">
          <span>{exportNotice}</span>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            className="text-emerald-700 dark:text-emerald-300 font-semibold"
          >
            Tutup
          </button>
        </div>
      )}

      <OdooExportDialog<ChartAccount>
        isOpen={showExportModal}
        moduleKey="coa"
        moduleLabel="Bagan Akun"
        filePrefix="bagan_akun"
        sheetName="Bagan Akun"
        fields={coaExportFields}
        rows={filteredAccounts}
        selectedRows={selectedAccounts}
        accentColor={accentColor}
        onClose={() => setShowExportModal(false)}
        onExported={(msg) => setExportNotice(msg)}
      />
    </div>
  );
}
