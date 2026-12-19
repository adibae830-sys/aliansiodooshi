import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  Kanban,
  Layers,
  List,
  MoreVertical,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { ErpWorkspace } from '../../types/erp';
import { formatQty } from '../../lib/format';
import { OdooAppKey } from './OdooAppSwitcher';
import { useErpActions } from '../../context/ErpActionsContext';

interface OdooInventoryMfgOpsViewProps {
  data: ErpWorkspace;
  busyId?: string | null;
  onCreateMoUnbuild?: (payload: {
    moId?: number | null;
    productId: number;
    bomId?: number | null;
    lotId?: number | null;
    qty: number;
    reason?: string | null;
  }) => Promise<void>;
  onJumpToApp: (app: OdooAppKey) => void;
}

type ColumnKey =
  | 'priority'
  | 'start'
  | 'end'
  | 'deadline'
  | 'product'
  | 'lot'
  | 'bom'
  | 'nextActivity'
  | 'source'
  | 'responsible'
  | 'componentStatus'
  | 'moReadiness'
  | 'qty'
  | 'status'
  | `custom:${string}`;

interface ColumnDef {
  key: ColumnKey;
  label: string;
  defaultVisible: boolean;
  isCustom?: boolean;
}

const DEFAULT_COLUMNS: ColumnDef[] = [
  { key: 'priority', label: 'Prioritas', defaultVisible: true },
  { key: 'start', label: 'Mulai', defaultVisible: true },
  { key: 'end', label: 'Akhir', defaultVisible: false },
  { key: 'deadline', label: 'Batas waktu', defaultVisible: false },
  { key: 'product', label: 'Produk', defaultVisible: true },
  { key: 'lot', label: 'Nomor Seri/Lot', defaultVisible: false },
  { key: 'bom', label: 'Daftar Kebutuhan Material (BOM)', defaultVisible: false },
  { key: 'nextActivity', label: 'Aktivitas Berikutnya', defaultVisible: true },
  { key: 'source', label: 'Sumber', defaultVisible: true },
  { key: 'responsible', label: 'Penanggung Jawab', defaultVisible: false },
  { key: 'componentStatus', label: 'Status Komponen', defaultVisible: true },
  { key: 'moReadiness', label: 'Kesiapan MO', defaultVisible: false },
  { key: 'qty', label: 'Kuantitas', defaultVisible: true },
  { key: 'status', label: 'Status', defaultVisible: true },
];

type FilterKey =
  | 'todo'
  | 'unbuild'
  | 'done'
  | 'cancelled'
  | 'starred'
  | 'draft'
  | 'confirmed'
  | 'in_progress'
  | 'mo_pending'
  | 'mo_ready'
  | 'late'
  | 'delayed_prod'
  | 'components_available'
  | 'late_availability'
  | 'my_mo'
  | 'date_yesterday'
  | 'date_today'
  | 'date_tomorrow'
  | 'warnings';

const FILTER_LABELS: Record<FilterKey, string> = {
  todo: 'Todo',
  unbuild: 'Dibongkar',
  done: 'Selesai',
  cancelled: 'Dibatalkan',
  starred: 'Membintangi',
  draft: 'Draf',
  confirmed: 'Konfirmasi',
  in_progress: 'Dalam Proses',
  mo_pending: 'MO Tertunda',
  mo_ready: 'MO Siap',
  late: 'Terlambat',
  delayed_prod: 'Produksi Ditunda',
  components_available: 'Komponen Tersedia',
  late_availability: 'Ketersediaan Terlambat',
  my_mo: 'MO Saya',
  date_yesterday: 'Tanggal: Kemarin',
  date_today: 'Tanggal: Hari Ini',
  date_tomorrow: 'Tanggal: Besok',
  warnings: 'Peringatan',
};

type GroupByKey =
  | ''
  | 'product'
  | 'status'
  | 'materialStatus'
  | 'date_day'
  | 'date_month'
  | 'date_year'
  | 'deadline_day'
  | 'deadline_month'
  | 'deadline_year'
  | `custom:${string}`;

const GROUP_LABELS: Record<string, string> = {
  product: 'Produk',
  status: 'Status',
  materialStatus: 'Ketersediaan Material',
  date_day: 'Tanggal: Hari',
  date_month: 'Tanggal: Bulan',
  date_year: 'Tanggal: Tahun',
  deadline_day: 'Batas waktu: Hari',
  deadline_month: 'Batas waktu: Bulan',
  deadline_year: 'Batas waktu: Tahun',
};

interface CustomFilterRule {
  id: string;
  field: 'reference' | 'product' | 'source' | 'lot' | 'bomCode';
  value: string;
}

interface SavedFavoriteSearch {
  id: string;
  name: string;
  filters: FilterKey[];
  groupBy: GroupByKey;
  query: string;
}

interface UnifiedMfgRow {
  id: string;
  rawId: number;
  reference: string;
  start: string;
  end: string;
  deadline: string;
  product: string;
  lot: string;
  bomCode: string;
  nextActivity: string;
  source: string;
  responsible: string;
  componentStatus: string;
  componentsAvailable: boolean;
  moReadiness: string;
  qty: number;
  uom: string;
  statusKey: 'draft' | 'confirmed' | 'in_progress' | 'to_close' | 'done' | 'cancelled';
  statusLabel: string;
  isWarning: boolean;
}

const STORAGE_COLS_KEY = 'herbamaklon_mfg_ops_cols_v1';
const STORAGE_CUSTOM_FIELDS_KEY = 'herbamaklon_mfg_ops_custom_fields_v1';
const STORAGE_STARS_KEY = 'herbamaklon_mfg_ops_stars_v1';
const STORAGE_FAVS_KEY = 'herbamaklon_mfg_ops_favs_v1';

function isoOffsetDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const GHOST_PLACEHOLDER_ROWS = [
  { ref: 'REF0001', start: '2 bulan yang lalu', prod: 'Ekstrak Kunyit', act: 'Timbang Bahan', qty: '77,69', status: 'Untuk menutup' },
  { ref: 'REF0002', start: 'Lusa', prod: 'Kapsul Temulawak', act: 'Cek Material', qty: '9,04', status: 'Konfirmasi' },
  { ref: 'REF0003', start: 'Besok', prod: 'Madu Herbal', act: 'QC Stabilitas', qty: '72,43', status: 'Untuk menutup' },
  { ref: 'REF0004', start: 'Dalam 7 hari', prod: 'Teh Daun Jati', act: 'Mixing Ekstrak', qty: '39,38', status: 'Dibatalkan' },
  { ref: 'REF0005', start: '5 minggu yang lalu', prod: 'Sirup Jahe Merah', act: 'Filling Botol', qty: '86,45', status: 'Dibatalkan' },
  { ref: 'REF0006', start: 'Dalam 3 minggu', prod: 'Kapsul Sambiloto', act: 'Cek BPOM', qty: '36,36', status: 'Draf' },
  { ref: 'REF0007', start: 'Dalam 12 hari', prod: 'Minyak Telon', act: 'Pengemasan', qty: '79,42', status: 'Dalam Proses' },
  { ref: 'REF0008', start: 'Dalam 5 hari', prod: 'Salep Herbal', act: 'Selesai Batch', qty: '18,09', status: 'Selesai' },
];

export function OdooInventoryMfgOpsView({
  data,
  busyId,
  onCreateMoUnbuild,
  onJumpToApp,
}: OdooInventoryMfgOpsViewProps) {
  const actions = useErpActions();
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const userName = data.user.displayName || data.user.email.split('@')[0] || 'User';

  const productMap = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);
  const partnerMap = useMemo(() => new Map(data.partners.map((p) => [p.id, p])), [data.partners]);
  const bomMap = useMemo(() => new Map(data.boms.map((b) => [b.id, b])), [data.boms]);
  const soMap = useMemo(() => new Map(data.salesOrders.map((s) => [s.id, s])), [data.salesOrders]);
  const isTradingCompany = data.activeCompany?.companyRole === 'trading';
  const [unbuildMoId, setUnbuildMoId] = useState<string>('');
  const [unbuildProductId, setUnbuildProductId] = useState<string>('');
  const [unbuildLotId, setUnbuildLotId] = useState<string>('');
  const [unbuildQty, setUnbuildQty] = useState<string>('1');
  const [unbuildReason, setUnbuildReason] = useState<string>('');
  const [showUnbuildForm, setShowUnbuildForm] = useState(false);

  const [customFields, setCustomFields] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CUSTOM_FIELDS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [visibleCols, setVisibleCols] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    DEFAULT_COLUMNS.forEach((c) => {
      initial[c.key] = c.defaultVisible;
    });
    try {
      const raw = localStorage.getItem(STORAGE_COLS_KEY);
      if (raw) {
        return { ...initial, ...(JSON.parse(raw) as Record<string, boolean>) };
      }
    } catch {
      // ignore
    }
    return initial;
  });

  const [starredIds, setStarredIds] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_STARS_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const [favorites, setFavorites] = useState<SavedFavoriteSearch[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_FAVS_KEY);
      return raw ? (JSON.parse(raw) as SavedFavoriteSearch[]) : [];
    } catch {
      return [];
    }
  });

  const [customValues, setCustomValues] = useState<Record<string, Record<string, string>>>({});

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_COLS_KEY, JSON.stringify(visibleCols));
    } catch {
      // ignore
    }
  }, [visibleCols]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CUSTOM_FIELDS_KEY, JSON.stringify(customFields));
    } catch {
      // ignore
    }
  }, [customFields]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_STARS_KEY, JSON.stringify(starredIds));
    } catch {
      // ignore
    }
  }, [starredIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FAVS_KEY, JSON.stringify(favorites));
    } catch {
      // ignore
    }
  }, [favorites]);

  // UI state
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<FilterKey[]>([]);
  const [customFilters, setCustomFilters] = useState<CustomFilterRule[]>([]);
  const [groupBy, setGroupBy] = useState<GroupByKey>('');
  const [viewMode, setViewMode] = useState<'list' | 'kanban' | 'calendar' | 'activity'>('list');
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Popovers
  const [showColMenu, setShowColMenu] = useState(false);
  const [addingCustomCol, setAddingCustomCol] = useState(false);
  const [newCustomColName, setNewCustomColName] = useState('');

  const [showSearchMenu, setShowSearchMenu] = useState(false);
  const [showFilterDateSub, setShowFilterDateSub] = useState(false);
  const [showGroupDateSub, setShowGroupDateSub] = useState(false);
  const [showGroupDeadlineSub, setShowGroupDeadlineSub] = useState(false);
  const [showCustomGroupSub, setShowCustomGroupSub] = useState(false);
  const [showCustomFilterForm, setShowCustomFilterForm] = useState(false);
  const [customFilterField, setCustomFilterField] = useState<CustomFilterRule['field']>('product');
  const [customFilterVal, setCustomFilterVal] = useState('');
  const [showSaveFavForm, setShowSaveFavForm] = useState(false);
  const [favNameInput, setFavNameInput] = useState('');
  const [showActionsMenu, setShowActionsMenu] = useState(false);

  // Create New MO modal
  const [showNewMoModal, setShowNewMoModal] = useState(false);
  const clients = useMemo(
    () => data.partners.filter((p) => p.partnerType === 'client' || p.partnerType === 'both'),
    [data.partners]
  );
  const [newMoClientId, setNewMoClientId] = useState<number>(clients[0]?.id || data.partners[0]?.id || 0);
  const [newMoBomId, setNewMoBomId] = useState<number>(data.boms[0]?.id || 0);
  const [newMoQty, setNewMoQty] = useState<number>(100);
  const [newMoDate, setNewMoDate] = useState<string>(isoOffsetDays(7));
  const [newMoNotes, setNewMoNotes] = useState('');
  const [submittingMo, setSubmittingMo] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const colMenuRef = useRef<HTMLTableHeaderCellElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setShowSearchMenu(false);
      }
      if (colMenuRef.current && !colMenuRef.current.contains(e.target as Node)) {
        setShowColMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const todayIso = isoOffsetDays(0);
  const yesterdayIso = isoOffsetDays(-1);
  const tomorrowIso = isoOffsetDays(1);

  const allMfgRows: UnifiedMfgRow[] = useMemo(() => {
    return data.manufacturingOrders.map((mo) => {
      const prod = productMap.get(mo.productId);
      const bom = bomMap.get(mo.bomId);
      const so = mo.salesOrderId ? soMap.get(mo.salesOrderId) : null;
      const start = mo.scheduledDate || todayIso;
      const deadline = so?.commitmentDate || start;

      const statusKey: UnifiedMfgRow['statusKey'] =
        mo.stage === 'done'
          ? 'done'
          : mo.stage === 'qc_passed'
            ? 'to_close'
            : mo.stage === 'weighing_mixing' || mo.stage === 'filling_packaging'
              ? 'in_progress'
              : 'confirmed';

      const statusLabel =
        statusKey === 'done'
          ? 'Selesai'
          : statusKey === 'to_close'
            ? 'Untuk menutup'
            : statusKey === 'in_progress'
              ? 'Dalam Proses'
              : 'Konfirmasi';

      const nextActivity =
        mo.stage === 'material_check'
          ? 'Timbang & Ekstraksi'
          : mo.stage === 'weighing_mixing'
            ? 'Filling & Pengemasan'
            : mo.stage === 'filling_packaging'
              ? 'Uji Mutu QC'
              : mo.stage === 'qc_passed'
                ? 'Validasi Tutup Batch'
                : 'Batch Selesai';

      const componentStatus =
        mo.materialStatus === 'ready'
          ? 'Tersedia'
          : mo.materialStatus === 'waiting_po'
            ? 'Menunggu PO'
            : mo.materialStatus === 'waiting_client_material'
              ? 'Menunggu Bahan Klien'
              : 'Menunggu Bahan & PO';

      return {
        id: `mo-${mo.id}`,
        rawId: mo.id,
        reference: mo.moNumber,
        start,
        end: mo.stage === 'done' ? todayIso : deadline,
        deadline,
        product: prod?.name || 'Produk Herbal',
        lot: mo.batchLotNumber,
        bomCode: bom?.code || '-',
        nextActivity,
        source: so?.orderNumber || partnerMap.get(mo.clientId)?.name || '-',
        responsible: userName,
        componentStatus,
        componentsAvailable: mo.materialStatus === 'ready',
        moReadiness: mo.materialStatus === 'ready' ? 'MO Siap' : 'MO Tertunda',
        qty: Number(mo.qtyToProduce || 0),
        uom: prod?.uom || 'Unit',
        statusKey,
        statusLabel,
        isWarning: statusKey !== 'done' && (mo.materialStatus !== 'ready' || start < todayIso),
      };
    });
  }, [bomMap, data.manufacturingOrders, partnerMap, productMap, soMap, todayIso, userName]);

  const filteredRows = useMemo(() => {
    return allMfgRows.filter((row) => {
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${row.reference} ${row.product} ${row.source} ${row.lot} ${row.bomCode} ${row.statusLabel} ${row.componentStatus}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      for (const f of activeFilters) {
        if (f === 'todo' && row.statusKey === 'done') return false;
        if (f === 'unbuild') return false;
        if (f === 'done' && row.statusKey !== 'done') return false;
        if (f === 'cancelled' && row.statusKey !== 'cancelled') return false;
        if (f === 'starred' && !starredIds[row.id]) return false;
        if (f === 'draft' && row.statusKey !== 'draft') return false;
        if (f === 'confirmed' && row.statusKey !== 'confirmed') return false;
        if (f === 'in_progress' && row.statusKey !== 'in_progress') return false;
        if (f === 'mo_pending' && row.componentsAvailable) return false;
        if (f === 'mo_ready' && !row.componentsAvailable) return false;
        if (f === 'late' && !(row.statusKey !== 'done' && row.start < todayIso)) return false;
        if (f === 'delayed_prod' && !(!row.componentsAvailable && row.statusKey !== 'done'))
          return false;
        if (f === 'components_available' && !row.componentsAvailable) return false;
        if (f === 'late_availability' && !(row.statusKey !== 'done' && row.deadline < todayIso))
          return false;
        if (f === 'my_mo' && row.responsible !== userName) return false;
        if (f === 'date_yesterday' && row.start !== yesterdayIso) return false;
        if (f === 'date_today' && row.start !== todayIso) return false;
        if (f === 'date_tomorrow' && row.start !== tomorrowIso) return false;
        if (f === 'warnings' && !row.isWarning) return false;
      }

      for (const cf of customFilters) {
        const needle = cf.value.trim().toLowerCase();
        if (!needle) continue;
        const target = String(row[cf.field] || '').toLowerCase();
        if (!target.includes(needle)) return false;
      }

      return true;
    });
  }, [
    allMfgRows,
    search,
    activeFilters,
    customFilters,
    starredIds,
    todayIso,
    yesterdayIso,
    tomorrowIso,
    userName,
  ]);

  const allColumnDefs: ColumnDef[] = useMemo(() => {
    const extras: ColumnDef[] = customFields.map((name) => ({
      key: `custom:${name}` as ColumnKey,
      label: name,
      defaultVisible: true,
      isCustom: true,
    }));
    return [...DEFAULT_COLUMNS, ...extras];
  }, [customFields]);

  const toggleColumn = (key: ColumnKey) => {
    setVisibleCols((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleAddCustomField = () => {
    const clean = newCustomColName.trim();
    if (!clean) return;
    if (!customFields.includes(clean)) {
      setCustomFields((prev) => [...prev, clean]);
    }
    setVisibleCols((prev) => ({ ...prev, [`custom:${clean}`]: true }));
    setNewCustomColName('');
    setAddingCustomCol(false);
  };

  const handleRemoveCustomField = (fieldName: string) => {
    setCustomFields((prev) => prev.filter((f) => f !== fieldName));
    setVisibleCols((prev) => {
      const next = { ...prev };
      delete next[`custom:${fieldName}`];
      return next;
    });
  };

  const toggleFilter = (f: FilterKey) => {
    setActiveFilters((prev) =>
      prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]
    );
  };

  const addCustomFilter = () => {
    if (!customFilterVal.trim()) return;
    setCustomFilters((prev) => [
      ...prev,
      {
        id: `cf-${Date.now()}`,
        field: customFilterField,
        value: customFilterVal.trim(),
      },
    ]);
    setCustomFilterVal('');
    setShowCustomFilterForm(false);
  };

  const saveFavoriteSearch = () => {
    const name = favNameInput.trim();
    if (!name) return;
    setFavorites((prev) => [
      ...prev,
      {
        id: `fav-${Date.now()}`,
        name,
        filters: [...activeFilters],
        groupBy,
        query: search,
      },
    ]);
    setFavNameInput('');
    setShowSaveFavForm(false);
  };

  const applyFavorite = (fav: SavedFavoriteSearch) => {
    setActiveFilters(fav.filters);
    setGroupBy(fav.groupBy);
    setSearch(fav.query);
    setShowSearchMenu(false);
  };

  const groupedRows = useMemo(() => {
    if (!groupBy) {
      return [{ groupLabel: '', rows: filteredRows }];
    }
    const map = new Map<string, UnifiedMfgRow[]>();
    filteredRows.forEach((row) => {
      let label = 'Lainnya';
      if (groupBy === 'product') label = row.product;
      else if (groupBy === 'status') label = row.statusLabel;
      else if (groupBy === 'materialStatus') label = row.componentStatus;
      else if (groupBy === 'date_day') label = row.start;
      else if (groupBy === 'date_month') label = row.start.slice(0, 7);
      else if (groupBy === 'date_year') label = row.start.slice(0, 4);
      else if (groupBy === 'deadline_day') label = row.deadline;
      else if (groupBy === 'deadline_month') label = row.deadline.slice(0, 7);
      else if (groupBy === 'deadline_year') label = row.deadline.slice(0, 4);
      else if (groupBy.startsWith('custom:')) {
        const fieldName = groupBy.replace('custom:', '');
        label = customValues[row.id]?.[fieldName] || '(Kosong)';
      }
      const list = map.get(label) || [];
      list.push(row);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([groupLabel, rows]) => ({ groupLabel, rows }));
  }, [filteredRows, groupBy, customValues]);

  const totalQty = useMemo(
    () => filteredRows.reduce((sum, r) => sum + r.qty, 0),
    [filteredRows]
  );

  const allChecked =
    filteredRows.length > 0 && filteredRows.every((r) => selectedIds[r.id]);

  const toggleAllRows = () => {
    if (allChecked) {
      setSelectedIds({});
    } else {
      const next: Record<string, boolean> = {};
      filteredRows.forEach((r) => {
        next[r.id] = true;
      });
      setSelectedIds(next);
    }
  };

  const statusBadgeClass = (s: UnifiedMfgRow['statusKey']) => {
    if (s === 'done') return 'bg-emerald-100 text-emerald-800';
    if (s === 'to_close') return 'bg-[#017E84]/15 text-[#017E84]';
    if (s === 'in_progress') return 'bg-amber-100 text-amber-800';
    if (s === 'confirmed') return 'bg-sky-100 text-sky-800';
    return 'bg-slate-100 text-slate-700';
  };

  const selectedBomObj = data.boms.find((b) => b.id === newMoBomId) || data.boms[0];
  const selectedBomProduct = selectedBomObj ? productMap.get(selectedBomObj.productId) : null;

  const handleCreateNewMo = async () => {
    if (!actions?.createManufacturingOrder || !selectedBomObj || !newMoClientId) return;
    setSubmittingMo(true);
    try {
      await actions.createManufacturingOrder({
        clientId: newMoClientId,
        productId: selectedBomObj.productId,
        bomId: selectedBomObj.id,
        qtyOrdered: Math.max(1, newMoQty),
        unitPrice:
          selectedBomProduct?.salePrice || selectedBomObj.maklonFeePerUnit || 10000,
        dpPercent: data.appSettings?.defaultDpPercent ?? 50,
        commitmentDate: newMoDate,
        notes: newMoNotes.trim() || undefined,
      });
      setShowNewMoModal(false);
    } finally {
      setSubmittingMo(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      {/* TOP CONTROL PANEL (Matches image__2__65cefe69.png & image__1__fb4cf62d.png) */}
      <div className="bg-white/92 backdrop-blur-xs border-b border-[#2E7D32]/15 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 relative">
          <button
            type="button"
            onClick={() => setShowNewMoModal(true)}
            className="px-3.5 py-1.5 text-xs font-semibold text-white rounded whitespace-nowrap"
            style={{ backgroundColor: accentColor }}
          >
            Baru
          </button>

          <div className="flex items-center gap-1 relative">
            <h1 className="text-sm font-medium text-slate-800 whitespace-nowrap">
              Manufaktur
            </h1>
            <button
              type="button"
              onClick={() => setShowActionsMenu((p) => !p)}
              className="p-0.5 text-slate-500 hover:text-slate-900 rounded"
              title="Aksi Manufaktur"
            >
              <MoreVertical className="w-3.5 h-3.5" />
            </button>

            {showActionsMenu && (
              <div className="absolute left-0 top-full mt-1 w-52 bg-white border border-slate-200 rounded shadow-lg py-1 z-40 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setShowActionsMenu(false);
                    onJumpToApp('manufacturing');
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700"
                >
                  Buka Modul Manufaktur
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowActionsMenu(false);
                    setActiveFilters([]);
                    setCustomFilters([]);
                    setGroupBy('');
                    setSearch('');
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700"
                >
                  Reset Filter &amp; Pencarian
                </button>
              </div>
            )}
          </div>
        </div>

        {/* CENTER ODOO SEARCH BAR (Double-click opens 3-column Filter / Group By / Favorit) */}
        <div ref={searchContainerRef} className="relative flex-1 max-w-xl mx-auto">
          <div
            onDoubleClick={() => setShowSearchMenu(true)}
            title="Klik 2x untuk membuka menu Filter, Pengelompokan & Favorit"
            className={`w-full min-h-[32px] flex flex-wrap items-center gap-1.5 px-3 py-1 border rounded-full bg-white transition-colors ${
              showSearchMenu
                ? 'border-[#017E84] ring-1 ring-[#017E84]/30'
                : 'border-[#017E84]/45 hover:border-[#017E84]'
            }`}
          >
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />

            {activeFilters.map((fk) => (
              <span
                key={fk}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#714B67]/12 text-[#714B67] text-[11px] font-medium"
              >
                <Filter className="w-2.5 h-2.5" />
                {FILTER_LABELS[fk]}
                <button
                  type="button"
                  onClick={() => toggleFilter(fk)}
                  className="hover:text-rose-700"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}

            {customFilters.map((cf) => (
              <span
                key={cf.id}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#714B67]/12 text-[#714B67] text-[11px] font-medium"
              >
                <Filter className="w-2.5 h-2.5" />
                {cf.field}: &quot;{cf.value}&quot;
                <button
                  type="button"
                  onClick={() =>
                    setCustomFilters((prev) => prev.filter((item) => item.id !== cf.id))
                  }
                  className="hover:text-rose-700"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}

            {groupBy && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#017E84]/12 text-[#017E84] text-[11px] font-medium">
                <Layers className="w-2.5 h-2.5" />
                {GROUP_LABELS[groupBy] || groupBy.replace('custom:', '')}
                <button
                  type="button"
                  onClick={() => setGroupBy('')}
                  className="hover:text-rose-700"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onDoubleClick={() => setShowSearchMenu(true)}
              placeholder="Cari ..."
              className="flex-1 min-w-[110px] text-xs bg-transparent focus:outline-none text-slate-800 placeholder:text-slate-400"
            />

            <button
              type="button"
              onClick={() => setShowSearchMenu((o) => !o)}
              title="Buka Filter & Pengelompokan (atau klik 2x kotak pencarian)"
              className="p-0.5 text-slate-400 hover:text-[#017E84] rounded"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 3-COLUMN ODOO SEARCH PANEL (Matches image__1__fb4cf62d.png) */}
          {showSearchMenu && (
            <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 w-[min(94vw,660px)] bg-white border border-slate-200 rounded-md shadow-xl z-50 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-xs">
              {/* COLUMN 1: FILTER */}
              <div className="py-2.5 max-h-[75vh] overflow-y-auto">
                <div className="px-3.5 pb-2 font-semibold text-slate-800 flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-[#714B67]" />
                  <span>Filter</span>
                </div>

                {(['todo', 'unbuild', 'done', 'cancelled'] as FilterKey[]).map((fk) => (
                  <button
                    key={fk}
                    type="button"
                    onClick={() => toggleFilter(fk)}
                    className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                  >
                    <span>{FILTER_LABELS[fk]}</span>
                    {activeFilters.includes(fk) && (
                      <Check className="w-3.5 h-3.5 text-[#714B67]" />
                    )}
                  </button>
                ))}

                <div className="my-1.5 border-t border-slate-100" />

                <button
                  type="button"
                  onClick={() => toggleFilter('starred')}
                  className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                >
                  <span>Membintangi</span>
                  {activeFilters.includes('starred') && (
                    <Check className="w-3.5 h-3.5 text-[#714B67]" />
                  )}
                </button>

                <div className="my-1.5 border-t border-slate-100" />

                {(['draft', 'confirmed', 'in_progress'] as FilterKey[]).map((fk) => (
                  <button
                    key={fk}
                    type="button"
                    onClick={() => toggleFilter(fk)}
                    className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                  >
                    <span>{FILTER_LABELS[fk]}</span>
                    {activeFilters.includes(fk) && (
                      <Check className="w-3.5 h-3.5 text-[#714B67]" />
                    )}
                  </button>
                ))}

                <div className="my-1.5 border-t border-slate-100" />

                {(['mo_pending', 'mo_ready'] as FilterKey[]).map((fk) => (
                  <button
                    key={fk}
                    type="button"
                    onClick={() => toggleFilter(fk)}
                    className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                  >
                    <span>{FILTER_LABELS[fk]}</span>
                    {activeFilters.includes(fk) && (
                      <Check className="w-3.5 h-3.5 text-[#714B67]" />
                    )}
                  </button>
                ))}

                <div className="my-1.5 border-t border-slate-100" />

                {(
                  [
                    'late',
                    'delayed_prod',
                    'components_available',
                    'late_availability',
                  ] as FilterKey[]
                ).map((fk) => (
                  <button
                    key={fk}
                    type="button"
                    onClick={() => toggleFilter(fk)}
                    className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                  >
                    <span>{FILTER_LABELS[fk]}</span>
                    {activeFilters.includes(fk) && (
                      <Check className="w-3.5 h-3.5 text-[#714B67]" />
                    )}
                  </button>
                ))}

                <div className="my-1.5 border-t border-slate-100" />

                <button
                  type="button"
                  onClick={() => toggleFilter('my_mo')}
                  className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                >
                  <span>MO Saya</span>
                  {activeFilters.includes('my_mo') && (
                    <Check className="w-3.5 h-3.5 text-[#714B67]" />
                  )}
                </button>

                <div className="my-1.5 border-t border-slate-100" />

                <div>
                  <button
                    type="button"
                    onClick={() => setShowFilterDateSub((s) => !s)}
                    className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                  >
                    <span>Tanggal</span>
                    <span className="text-[10px] text-slate-500">▾</span>
                  </button>
                  {showFilterDateSub && (
                    <div className="pl-6 pr-3 py-1 space-y-0.5 bg-slate-50/70">
                      {(
                        [
                          { k: 'date_yesterday', label: 'Kemarin' },
                          { k: 'date_today', label: 'Hari Ini' },
                          { k: 'date_tomorrow', label: 'Besok' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.k}
                          type="button"
                          onClick={() => toggleFilter(opt.k)}
                          className="w-full py-0.5 text-left hover:text-[#714B67] flex items-center justify-between text-slate-600"
                        >
                          <span>{opt.label}</span>
                          {activeFilters.includes(opt.k) && (
                            <Check className="w-3 h-3 text-[#714B67]" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="my-1.5 border-t border-slate-100" />

                <button
                  type="button"
                  onClick={() => toggleFilter('warnings')}
                  className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                >
                  <span>Peringatan</span>
                  {activeFilters.includes('warnings') && (
                    <Check className="w-3.5 h-3.5 text-[#714B67]" />
                  )}
                </button>

                <div className="my-1.5 border-t border-slate-100" />

                <button
                  type="button"
                  onClick={() => setShowCustomFilterForm((v) => !v)}
                  className="w-full px-3.5 py-1 text-left hover:bg-slate-100 font-medium text-slate-700"
                >
                  Filter Kustom...
                </button>

                {showCustomFilterForm && (
                  <div className="px-3.5 pt-2 pb-1 space-y-1.5 bg-slate-50 border-t border-slate-100 mt-1">
                    <select
                      value={customFilterField}
                      onChange={(e) =>
                        setCustomFilterField(e.target.value as CustomFilterRule['field'])
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                    >
                      <option value="product">Produk</option>
                      <option value="reference">Referensi</option>
                      <option value="source">Sumber</option>
                      <option value="lot">Nomor Seri/Lot</option>
                      <option value="bomCode">Kode BOM</option>
                    </select>
                    <input
                      type="text"
                      value={customFilterVal}
                      onChange={(e) => setCustomFilterVal(e.target.value)}
                      placeholder="Mengandung teks..."
                      className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={addCustomFilter}
                      className="w-full py-1 rounded text-[11px] font-semibold text-white"
                      style={{ backgroundColor: accentColor }}
                    >
                      Terapkan Filter
                    </button>
                  </div>
                )}
              </div>

              {/* COLUMN 2: DIKELOMPOKKAN BERDASARKAN */}
              <div className="py-2.5">
                <div className="px-3.5 pb-2 font-semibold text-slate-800 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#017E84]" />
                  <span>Dikelompokkan berdasarkan</span>
                </div>

                <button
                  type="button"
                  onClick={() => setGroupBy((g) => (g === 'product' ? '' : 'product'))}
                  className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                >
                  <span>Produk</span>
                  {groupBy === 'product' && <Check className="w-3.5 h-3.5 text-[#017E84]" />}
                </button>

                <button
                  type="button"
                  onClick={() => setGroupBy((g) => (g === 'status' ? '' : 'status'))}
                  className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                >
                  <span>Status</span>
                  {groupBy === 'status' && <Check className="w-3.5 h-3.5 text-[#017E84]" />}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setGroupBy((g) => (g === 'materialStatus' ? '' : 'materialStatus'))
                  }
                  className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                >
                  <span>Ketersediaan Material</span>
                  {groupBy === 'materialStatus' && (
                    <Check className="w-3.5 h-3.5 text-[#017E84]" />
                  )}
                </button>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowGroupDateSub((s) => !s)}
                    className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                  >
                    <span>Tanggal</span>
                    <span className="text-[10px] text-slate-500">▾</span>
                  </button>
                  {showGroupDateSub && (
                    <div className="pl-6 pr-3 py-1 space-y-0.5 bg-slate-50/70">
                      {(
                        [
                          { k: 'date_day', label: 'Hari' },
                          { k: 'date_month', label: 'Bulan' },
                          { k: 'date_year', label: 'Tahun' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.k}
                          type="button"
                          onClick={() => setGroupBy((g) => (g === opt.k ? '' : opt.k))}
                          className="w-full py-0.5 text-left hover:text-[#017E84] flex items-center justify-between text-slate-600"
                        >
                          <span>{opt.label}</span>
                          {groupBy === opt.k && (
                            <Check className="w-3 h-3 text-[#017E84]" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowGroupDeadlineSub((s) => !s)}
                    className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                  >
                    <span>Batas waktu</span>
                    <span className="text-[10px] text-slate-500">▾</span>
                  </button>
                  {showGroupDeadlineSub && (
                    <div className="pl-6 pr-3 py-1 space-y-0.5 bg-slate-50/70">
                      {(
                        [
                          { k: 'deadline_day', label: 'Hari' },
                          { k: 'deadline_month', label: 'Bulan' },
                          { k: 'deadline_year', label: 'Tahun' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.k}
                          type="button"
                          onClick={() => setGroupBy((g) => (g === opt.k ? '' : opt.k))}
                          className="w-full py-0.5 text-left hover:text-[#017E84] flex items-center justify-between text-slate-600"
                        >
                          <span>{opt.label}</span>
                          {groupBy === opt.k && (
                            <Check className="w-3 h-3 text-[#017E84]" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="my-1.5 border-t border-slate-100" />

                <div>
                  <button
                    type="button"
                    onClick={() => setShowCustomGroupSub((s) => !s)}
                    className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                  >
                    <span>Kelompok Kustom</span>
                    <span className="text-[10px] text-slate-500">▾</span>
                  </button>
                  {showCustomGroupSub && (
                    <div className="pl-6 pr-3 py-1 space-y-0.5 bg-slate-50/70">
                      {customFields.length === 0 ? (
                        <div className="text-[11px] text-slate-400">
                          Tambahkan bidang kustom di tabel terlebih dahulu
                        </div>
                      ) : (
                        customFields.map((cf) => {
                          const gk: GroupByKey = `custom:${cf}`;
                          return (
                            <button
                              key={cf}
                              type="button"
                              onClick={() => setGroupBy((g) => (g === gk ? '' : gk))}
                              className="w-full py-0.5 text-left hover:text-[#017E84] flex items-center justify-between text-slate-600"
                            >
                              <span>{cf}</span>
                              {groupBy === gk && (
                                <Check className="w-3 h-3 text-[#017E84]" />
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* COLUMN 3: FAVORIT */}
              <div className="py-2.5">
                <div className="px-3.5 pb-2 font-semibold text-slate-800 flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  <span>Favorit</span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowSaveFavForm((s) => !s)}
                  className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                >
                  <span>Simpan pencarian</span>
                  <span className="text-[10px] text-slate-500">▾</span>
                </button>

                {showSaveFavForm && (
                  <div className="px-3.5 pt-2 pb-1 space-y-1.5 bg-slate-50 border-y border-slate-100 mt-1">
                    <input
                      type="text"
                      value={favNameInput}
                      onChange={(e) => setFavNameInput(e.target.value)}
                      placeholder="Nama pencarian favorit..."
                      className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={saveFavoriteSearch}
                      className="w-full py-1 rounded text-[11px] font-semibold text-white"
                      style={{ backgroundColor: accentColor }}
                    >
                      Simpan
                    </button>
                  </div>
                )}

                {favorites.length > 0 && (
                  <div className="mt-2 pt-1.5 border-t border-slate-100 space-y-0.5">
                    {favorites.map((fav) => (
                      <div
                        key={fav.id}
                        className="px-3.5 py-1 hover:bg-slate-100 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => applyFavorite(fav)}
                          className="text-left text-slate-700 hover:text-[#017E84] truncate flex-1"
                        >
                          {fav.name}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setFavorites((prev) => prev.filter((x) => x.id !== fav.id))
                          }
                          className="text-slate-400 hover:text-rose-600"
                          title="Hapus favorit"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT PAGER + 4-VIEW SWITCHER */}
        <div className="flex items-center gap-2 shrink-0">
          {filteredRows.length > 0 && (
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-600">
              <span className="font-mono tabular-nums">
                1-{filteredRows.length} / {filteredRows.length}
              </span>
              <div className="flex items-center border border-slate-200 rounded overflow-hidden">
                <button type="button" disabled className="p-1 text-slate-300 bg-slate-50">
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled
                  className="p-1 border-l border-slate-200 text-slate-300 bg-slate-50"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center border border-slate-200 rounded overflow-hidden bg-white">
            {[
              { key: 'list', icon: List, title: 'Tampilan Daftar' },
              { key: 'kanban', icon: Kanban, title: 'Tampilan Kanban' },
              { key: 'calendar', icon: Calendar, title: 'Tampilan Kalender' },
              { key: 'activity', icon: Clock, title: 'Tampilan Aktivitas' },
            ].map((v, idx) => {
              const Icon = v.icon;
              const active = viewMode === v.key;
              return (
                <button
                  key={v.key}
                  type="button"
                  title={v.title}
                  onClick={() => setViewMode(v.key as typeof viewMode)}
                  className={`p-1.5 ${idx > 0 ? 'border-l border-slate-200' : ''} ${
                    active ? 'bg-slate-100 text-[#017E84]' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* MAIN BODY */}
      <div className="flex-1 flex flex-col">
        {activeFilters.includes('unbuild') && (
          <div className="bg-white border border-slate-200 rounded m-3 overflow-hidden text-xs">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-slate-800 flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#017E84]" />
                <span>Dibongkar / Unbuild Orders ({(data.moUnbuilds || []).length})</span>
              </div>
              {!isTradingCompany && onCreateMoUnbuild && (
                <button
                  type="button"
                  onClick={() => setShowUnbuildForm((v) => !v)}
                  className="px-3 py-1 rounded text-white text-xs font-semibold inline-flex items-center gap-1"
                  style={{ backgroundColor: accentColor }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showUnbuildForm ? 'Tutup Form' : 'Bongkar Produk (Unbuild)'}
                </button>
              )}
            </div>

            {showUnbuildForm && !isTradingCompany && onCreateMoUnbuild && (
              <form
                className="p-4 border-b border-slate-200 bg-slate-50/60 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const mo = unbuildMoId
                    ? data.manufacturingOrders.find((m) => m.id === Number(unbuildMoId))
                    : undefined;
                  const pid = mo?.productId ?? Number(unbuildProductId);
                  const qty = Number(unbuildQty);
                  if (!pid || !Number.isFinite(qty) || qty <= 0) return;
                  await onCreateMoUnbuild({
                    moId: mo ? mo.id : null,
                    productId: pid,
                    bomId: mo?.bomId ?? null,
                    lotId: unbuildLotId ? Number(unbuildLotId) : null,
                    qty,
                    reason: unbuildReason.trim() || null,
                  });
                  setUnbuildQty('1');
                  setUnbuildReason('');
                  setUnbuildLotId('');
                  setShowUnbuildForm(false);
                }}
              >
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    MO Asal (Opsional)
                  </label>
                  <select
                    value={unbuildMoId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setUnbuildMoId(val);
                      const mo = data.manufacturingOrders.find((m) => m.id === Number(val));
                      if (mo) setUnbuildProductId(String(mo.productId));
                    }}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                  >
                    <option value="">-- Pilih Produk Langsung --</option>
                    {data.manufacturingOrders
                      .filter((m) => m.stage === 'done')
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.moNumber} ({m.batchLotNumber})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Produk Jadi
                  </label>
                  <select
                    value={unbuildProductId}
                    onChange={(e) => setUnbuildProductId(e.target.value)}
                    required={!unbuildMoId}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                  >
                    <option value="">-- Pilih Produk --</option>
                    {data.products
                      .filter((p) => p.category === 'finished_good' || data.boms.some((b) => b.productId === p.id))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Lot FG (Opsional)
                  </label>
                  <select
                    value={unbuildLotId}
                    onChange={(e) => setUnbuildLotId(e.target.value)}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                  >
                    <option value="">-- Lot Terbesar Otomatis --</option>
                    {data.stockLots
                      .filter(
                        (l) =>
                          Number(l.qtyOnHand) > 0 &&
                          (!unbuildProductId || l.productId === Number(unbuildProductId))
                      )
                      .map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.lotNumber} ({formatQty(l.qtyOnHand)})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Qty Bongkar
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    required
                    value={unbuildQty}
                    onChange={(e) => setUnbuildQty(e.target.value)}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Alasan unbuild..."
                    value={unbuildReason}
                    onChange={(e) => setUnbuildReason(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-1.5 border border-slate-300 rounded bg-white"
                  />
                  <button
                    type="submit"
                    disabled={busyId === 'create-mo-unbuild'}
                    className="px-3 py-1.5 rounded bg-[#017E84] text-white font-semibold disabled:opacity-50"
                  >
                    {busyId === 'create-mo-unbuild' ? '...' : 'Simpan'}
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 px-4">No. Unbuild</th>
                    <th className="py-2.5 px-4">MO Asal</th>
                    <th className="py-2.5 px-4">Produk</th>
                    <th className="py-2.5 px-4">Lot FG</th>
                    <th className="py-2.5 px-4 text-right">Qty</th>
                    <th className="py-2.5 px-4">Alasan</th>
                    <th className="py-2.5 px-4">Oleh</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data.moUnbuilds || []).length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-6 px-4 text-center text-slate-500">
                        Belum ada dokumen unbuild (dibongkar). Klik &quot;Bongkar Produk (Unbuild)&quot; untuk mengembalikan produk jadi ke komponen BoM.
                      </td>
                    </tr>
                  ) : (
                    (data.moUnbuilds || []).map((u) => {
                      const prod = productMap.get(u.productId);
                      const mo = u.moId ? data.manufacturingOrders.find((m) => m.id === u.moId) : null;
                      return (
                        <tr key={u.id}>
                          <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                            {u.unbuildNumber}
                          </td>
                          <td className="py-2.5 px-4 font-mono">{mo?.moNumber || '-'}</td>
                          <td className="py-2.5 px-4 font-medium">{prod?.name || `#${u.productId}`}</td>
                          <td className="py-2.5 px-4 font-mono">{u.lotNumber || '-'}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                            {formatQty(u.qty)} {prod?.uom || ''}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">{u.reason || '-'}</td>
                          <td className="py-2.5 px-4 text-slate-600">{u.createdByName || '-'}</td>
                          <td className="py-2.5 px-4">
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[11px]">
                              {u.status === 'done' ? 'Selesai' : u.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {viewMode === 'list' && !activeFilters.includes('unbuild') && (
          <div className="flex-1 flex flex-col relative">
            <div className="overflow-visible bg-white/92">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-white/95 text-[12px] font-semibold text-slate-700">
                    <th className="py-2.5 px-3 w-8">
                      <input
                        type="checkbox"
                        checked={allChecked}
                        onChange={toggleAllRows}
                        className="rounded border-slate-300 accent-[#2E7D32]"
                      />
                    </th>
                    {visibleCols.priority && <th className="py-2.5 px-2 w-8" title="Prioritas" />}
                    <th className="py-2.5 px-3">Referensi</th>
                    {visibleCols.start && <th className="py-2.5 px-3">Mulai</th>}
                    {visibleCols.end && <th className="py-2.5 px-3">Akhir</th>}
                    {visibleCols.deadline && <th className="py-2.5 px-3">Batas waktu</th>}
                    {visibleCols.product && <th className="py-2.5 px-3">Produk</th>}
                    {visibleCols.lot && <th className="py-2.5 px-3">Nomor Seri/Lot</th>}
                    {visibleCols.bom && (
                      <th className="py-2.5 px-3">Daftar Kebutuhan Material (BOM)</th>
                    )}
                    {visibleCols.nextActivity && (
                      <th className="py-2.5 px-3">Aktivitas Berikutnya</th>
                    )}
                    {visibleCols.source && <th className="py-2.5 px-3">Sumber</th>}
                    {visibleCols.responsible && (
                      <th className="py-2.5 px-3">Penanggung Jawab</th>
                    )}
                    {visibleCols.componentStatus && (
                      <th className="py-2.5 px-3">Status Komponen</th>
                    )}
                    {visibleCols.moReadiness && <th className="py-2.5 px-3">Kesiapan MO</th>}
                    {visibleCols.qty && <th className="py-2.5 px-3 text-right">Kuantitas</th>}
                    {visibleCols.status && <th className="py-2.5 px-3">Status</th>}
                    {customFields.map((cf) =>
                      visibleCols[`custom:${cf}`] ? (
                        <th key={cf} className="py-2.5 px-3">
                          {cf}
                        </th>
                      ) : null
                    )}

                    {/* COLUMN SETTINGS TOGGLE ON FAR RIGHT (Matches image__2__65cefe69.png) */}
                    <th className="py-2.5 px-3 text-right relative" ref={colMenuRef}>
                      <button
                        type="button"
                        onClick={() => setShowColMenu((s) => !s)}
                        title="Atur kolom tabel yang ditampilkan"
                        className={`p-1 rounded hover:bg-slate-100 ${
                          showColMenu ? 'bg-slate-100 text-[#017E84]' : 'text-slate-600'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>

                      {showColMenu && (
                        <div className="absolute right-2 top-full mt-1 w-72 bg-white border border-slate-200 rounded-md shadow-xl py-2 z-50 text-left font-normal">
                          <div className="max-h-80 overflow-y-auto px-2 space-y-0.5">
                            {allColumnDefs.map((col) => {
                              const checked = Boolean(visibleCols[col.key]);
                              return (
                                <div
                                  key={col.key}
                                  className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-slate-50"
                                >
                                  <label className="flex items-center gap-2.5 cursor-pointer flex-1 select-none text-xs text-slate-700">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleColumn(col.key)}
                                      className="w-3.5 h-3.5 rounded accent-[#017E84]"
                                    />
                                    <span>{col.label}</span>
                                  </label>
                                  {col.isCustom && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRemoveCustomField(
                                          col.key.replace('custom:', '')
                                        )
                                      }
                                      className="text-slate-400 hover:text-rose-600 p-0.5"
                                      title="Hapus bidang kustom"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          <div className="mt-1.5 pt-1.5 border-t border-slate-200 px-3">
                            {!addingCustomCol ? (
                              <button
                                type="button"
                                onClick={() => setAddingCustomCol(true)}
                                className="w-full py-1 text-left text-xs font-medium text-slate-700 hover:text-[#017E84] flex items-center gap-2"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Tambahkan Bidang Kustom</span>
                              </button>
                            ) : (
                              <div className="space-y-1.5 py-1">
                                <input
                                  type="text"
                                  value={newCustomColName}
                                  onChange={(e) => setNewCustomColName(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleAddCustomField();
                                  }}
                                  placeholder="Nama kolom baru (mis. Line Mesin)"
                                  className="w-full px-2 py-1 text-xs border border-slate-300 rounded focus:outline-none focus:border-[#017E84]"
                                  autoFocus
                                />
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAddingCustomCol(false);
                                      setNewCustomColName('');
                                    }}
                                    className="px-2 py-0.5 text-[11px] text-slate-600 hover:text-slate-900"
                                  >
                                    Batal
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleAddCustomField}
                                    className="px-2.5 py-0.5 text-[11px] font-semibold text-white rounded"
                                    style={{ backgroundColor: accentColor }}
                                  >
                                    Tambah
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </th>
                  </tr>
                </thead>

                {filteredRows.length > 0 && (
                  <tbody className="divide-y divide-slate-100">
                    {groupedRows.map((grp) => {
                      const isCollapsed = Boolean(collapsedGroups[grp.groupLabel]);
                      return (
                        <MfgGroupSection
                          key={grp.groupLabel || 'all'}
                          groupLabel={grp.groupLabel}
                          count={grp.rows.length}
                          isCollapsed={isCollapsed}
                          onToggle={() =>
                            setCollapsedGroups((prev) => ({
                              ...prev,
                              [grp.groupLabel]: !prev[grp.groupLabel],
                            }))
                          }
                          colSpan={18}
                        >
                          {!isCollapsed &&
                            grp.rows.map((row) => (
                              <tr
                                key={row.id}
                                onClick={() => onJumpToApp('manufacturing')}
                                className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                              >
                                <td
                                  className="py-2.5 px-3 w-8"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <input
                                    type="checkbox"
                                    checked={Boolean(selectedIds[row.id])}
                                    onChange={() =>
                                      setSelectedIds((prev) => ({
                                        ...prev,
                                        [row.id]: !prev[row.id],
                                      }))
                                    }
                                    className="rounded border-slate-300 accent-[#714B67]"
                                  />
                                </td>
                                {visibleCols.priority && (
                                  <td
                                    className="py-2.5 px-2 w-8"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setStarredIds((prev) => ({
                                          ...prev,
                                          [row.id]: !prev[row.id],
                                        }))
                                      }
                                      className="text-slate-300 hover:text-amber-500"
                                    >
                                      <Star
                                        className={`w-3.5 h-3.5 ${
                                          starredIds[row.id]
                                            ? 'fill-amber-400 text-amber-500'
                                            : ''
                                        }`}
                                      />
                                    </button>
                                  </td>
                                )}
                                <td className="py-2.5 px-3 font-mono font-semibold text-[#017E84] whitespace-nowrap">
                                  {row.reference}
                                </td>
                                {visibleCols.start && (
                                  <td
                                    className={`py-2.5 px-3 font-mono whitespace-nowrap ${
                                      row.statusKey !== 'done' && row.start < todayIso
                                        ? 'text-rose-600 font-semibold'
                                        : 'text-slate-600'
                                    }`}
                                  >
                                    {row.start}
                                  </td>
                                )}
                                {visibleCols.end && (
                                  <td className="py-2.5 px-3 font-mono text-slate-600">
                                    {row.end}
                                  </td>
                                )}
                                {visibleCols.deadline && (
                                  <td className="py-2.5 px-3 font-mono text-slate-600">
                                    {row.deadline}
                                  </td>
                                )}
                                {visibleCols.product && (
                                  <td className="py-2.5 px-3 font-medium text-slate-900">
                                    {row.product}
                                  </td>
                                )}
                                {visibleCols.lot && (
                                  <td className="py-2.5 px-3 font-mono text-slate-600">
                                    {row.lot}
                                  </td>
                                )}
                                {visibleCols.bom && (
                                  <td className="py-2.5 px-3 font-mono text-slate-600">
                                    {row.bomCode}
                                  </td>
                                )}
                                {visibleCols.nextActivity && (
                                  <td className="py-2.5 px-3 text-slate-600">
                                    {row.nextActivity}
                                  </td>
                                )}
                                {visibleCols.source && (
                                  <td className="py-2.5 px-3 font-mono text-slate-600">
                                    {row.source}
                                  </td>
                                )}
                                {visibleCols.responsible && (
                                  <td className="py-2.5 px-3 text-slate-700">
                                    <span className="inline-flex items-center gap-1.5">
                                      <span className="w-5 h-5 rounded-xs bg-[#714B67] text-white text-[10px] font-semibold flex items-center justify-center">
                                        {row.responsible.charAt(0).toUpperCase()}
                                      </span>
                                      {row.responsible}
                                    </span>
                                  </td>
                                )}
                                {visibleCols.componentStatus && (
                                  <td
                                    className={`py-2.5 px-3 font-medium ${
                                      row.componentsAvailable
                                        ? 'text-emerald-700'
                                        : 'text-amber-700'
                                    }`}
                                  >
                                    {row.componentStatus}
                                  </td>
                                )}
                                {visibleCols.moReadiness && (
                                  <td className="py-2.5 px-3 text-slate-700">
                                    {row.moReadiness}
                                  </td>
                                )}
                                {visibleCols.qty && (
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                                    {formatQty(row.qty)}
                                  </td>
                                )}
                                {visibleCols.status && (
                                  <td className="py-2.5 px-3">
                                    <span
                                      className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${statusBadgeClass(
                                        row.statusKey
                                      )}`}
                                    >
                                      {row.statusLabel}
                                    </span>
                                  </td>
                                )}
                                {customFields.map((cf) =>
                                  visibleCols[`custom:${cf}`] ? (
                                    <td
                                      key={cf}
                                      className="py-2 px-3"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <input
                                        type="text"
                                        value={customValues[row.id]?.[cf] || ''}
                                        onChange={(e) =>
                                          setCustomValues((prev) => ({
                                            ...prev,
                                            [row.id]: {
                                              ...(prev[row.id] || {}),
                                              [cf]: e.target.value,
                                            },
                                          }))
                                        }
                                        placeholder="Isi..."
                                        className="w-24 text-xs border-b border-transparent hover:border-slate-200 focus:border-[#017E84] bg-transparent focus:outline-none py-0.5"
                                      />
                                    </td>
                                  ) : null
                                )}
                                <td className="py-2.5 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onJumpToApp('manufacturing');
                                    }}
                                    className="text-[11px] text-[#017E84] hover:underline font-medium"
                                  >
                                    Buka
                                  </button>
                                </td>
                              </tr>
                            ))}
                        </MfgGroupSection>
                      );
                    })}
                    {/* Footer Sum Row matching Odoo screenshot bottom total */}
                    <tr className="bg-slate-50/70 font-mono text-xs font-semibold text-slate-700 border-t border-slate-200">
                      <td colSpan={1} />
                      {visibleCols.priority && <td />}
                      <td />
                      {visibleCols.start && <td />}
                      {visibleCols.end && <td />}
                      {visibleCols.deadline && <td />}
                      {visibleCols.product && <td />}
                      {visibleCols.lot && <td />}
                      {visibleCols.bom && <td />}
                      {visibleCols.nextActivity && <td />}
                      {visibleCols.source && <td />}
                      {visibleCols.responsible && <td />}
                      {visibleCols.componentStatus && <td />}
                      {visibleCols.moReadiness && <td />}
                      {visibleCols.qty && (
                        <td className="py-2 px-3 text-right tabular-nums">
                          {formatQty(totalQty)}
                        </td>
                      )}
                      {visibleCols.status && <td />}
                      {customFields.map((cf) => (visibleCols[`custom:${cf}`] ? <td key={cf} /> : null))}
                      <td />
                    </tr>
                  </tbody>
                )}
              </table>
            </div>

            {/* EMPTY STATE MATCHING image__2__65cefe69.png (Faded placeholder rows + smiling doc + "Buat pesanan manufaktur baru") */}
            {filteredRows.length === 0 && (
              <div className="relative flex-1 min-h-[420px] overflow-hidden">
                <div className="pointer-events-none select-none opacity-25 divide-y divide-slate-100">
                  {GHOST_PLACEHOLDER_ROWS.map((g) => (
                    <div
                      key={g.ref}
                      className="grid grid-cols-9 gap-3 px-3 py-2.5 text-xs text-slate-400 items-center"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 border border-slate-200 rounded-xs inline-block" />
                        <Star className="w-3.5 h-3.5 text-slate-200" />
                        <span className="font-mono text-sky-400">{g.ref}</span>
                      </div>
                      <div className="text-rose-300">{g.start}</div>
                      <div>{g.prod}</div>
                      <div>{g.act}</div>
                      <div>-</div>
                      <div>Tersedia</div>
                      <div className="text-right font-mono">{g.qty}</div>
                      <div>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px]">
                          {g.status}
                        </span>
                      </div>
                      <div />
                    </div>
                  ))}
                </div>

                <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center bg-white/40">
                  <button
                    type="button"
                    onClick={() => setShowNewMoModal(true)}
                    className="group flex flex-col items-center focus:outline-none"
                  >
                    <svg
                      viewBox="0 0 96 96"
                      className="w-24 h-24 mb-3 transition-transform group-hover:scale-105"
                      fill="none"
                    >
                      <circle cx="48" cy="52" r="32" fill="#714B67" opacity="0.16" />
                      <path
                        d="M32 22h22l12 12v38a4 4 0 0 1-4 4H32a4 4 0 0 1-4-4V26a4 4 0 0 1 4-4z"
                        fill="#FFFFFF"
                        stroke="#94A3B8"
                        strokeWidth="2"
                      />
                      <path
                        d="M54 22v12h12"
                        stroke="#94A3B8"
                        strokeWidth="2"
                        strokeLinejoin="round"
                      />
                      <circle cx="42" cy="44" r="2" fill="#475569" />
                      <circle cx="52" cy="44" r="2" fill="#475569" />
                      <path
                        d="M42 51c2.5 2.5 7.5 2.5 10 0"
                        stroke="#475569"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <line
                        x1="36"
                        y1="60"
                        x2="58"
                        y2="60"
                        stroke="#CBD5E1"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      <line
                        x1="36"
                        y1="66"
                        x2="52"
                        y2="66"
                        stroke="#CBD5E1"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="text-sm font-semibold text-slate-900 group-hover:text-[#714B67]">
                      Buat pesanan manufaktur baru
                    </span>
                  </button>

                  {(activeFilters.length > 0 || customFilters.length > 0 || search.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFilters([]);
                        setCustomFilters([]);
                        setGroupBy('');
                        setSearch('');
                      }}
                      className="mt-3 px-3.5 py-1 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded"
                    >
                      Reset Filter
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* KANBAN VIEW */}
        {viewMode === 'kanban' && (
          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-4 gap-4 bg-transparent flex-1">
            {(
              [
                { key: 'confirmed', title: 'Konfirmasi' },
                { key: 'in_progress', title: 'Dalam Proses' },
                { key: 'to_close', title: 'Untuk menutup' },
                { key: 'done', title: 'Selesai' },
              ] as const
            ).map((col) => {
              const items = filteredRows.filter((r) => r.statusKey === col.key);
              return (
                <div key={col.key} className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 px-1">
                    <span>{col.title}</span>
                    <span className="font-mono text-slate-500">{items.length}</span>
                  </div>
                  <div className="space-y-2">
                    {items.map((r) => (
                      <div
                        key={r.id}
                        onClick={() => onJumpToApp('manufacturing')}
                        className="bg-white border border-slate-200 rounded p-3 space-y-1.5 text-xs cursor-pointer hover:border-[#017E84]"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-[#017E84]">
                            {r.reference}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">{r.start}</span>
                        </div>
                        <div className="font-medium text-slate-900">{r.product}</div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>{r.componentStatus}</span>
                          <span className="font-mono font-semibold text-slate-800">
                            {formatQty(r.qty)} {r.uom}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* CALENDAR / ACTIVITY VIEWS */}
        {(viewMode === 'calendar' || viewMode === 'activity') && (
          <div className="p-4 sm:p-5 bg-transparent flex-1">
            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-800">
                {viewMode === 'calendar'
                  ? 'Jadwal Produksi Manufaktur'
                  : 'Aktivitas Berikutnya Pesanan Manufaktur'}
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {filteredRows.map((r) => (
                  <div
                    key={r.id}
                    onClick={() => onJumpToApp('manufacturing')}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50 cursor-pointer"
                  >
                    <div>
                      <span className="font-mono font-semibold text-[#017E84] mr-2">
                        {r.start}
                      </span>
                      <span className="font-medium text-slate-900">{r.reference}</span>
                      <span className="text-slate-500 ml-2">
                        ({r.product} — {formatQty(r.qty)} {r.uom} · {r.nextActivity})
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${statusBadgeClass(
                        r.statusKey
                      )}`}
                    >
                      {r.statusLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* NEW MANUFACTURING ORDER MODAL ("Baru" / "Buat pesanan manufaktur baru") */}
      {showNewMoModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-md shadow-xl border border-slate-200 w-full max-w-md p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Buat Pesanan Manufaktur Baru
              </h3>
              <button
                type="button"
                onClick={() => setShowNewMoModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {data.boms.length === 0 ? (
              <div className="space-y-3">
                <p className="text-slate-600 leading-relaxed">
                  Belum ada Daftar Kebutuhan Material (BOM). Buat formula BOM produk herbal
                  terlebih dahulu sebelum menjadwalkan Manufacturing Order.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewMoModal(false)}
                    className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewMoModal(false);
                      onJumpToApp('manufacturing');
                    }}
                    className="px-4 py-1.5 font-semibold text-white rounded"
                    style={{ backgroundColor: accentColor }}
                  >
                    Buka Modul Manufaktur
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Formula BoM &amp; Produk Jadi
                    </label>
                    <select
                      value={newMoBomId}
                      onChange={(e) => setNewMoBomId(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      {data.boms.map((b) => {
                        const prod = productMap.get(b.productId);
                        return (
                          <option key={b.id} value={b.id}>
                            [{b.code}] {prod?.name || `Produk #${b.productId}`}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Klien / Pemilik Batch Maklon
                    </label>
                    <select
                      value={newMoClientId}
                      onChange={(e) => setNewMoClientId(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      {data.partners.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Kuantitas Produksi ({selectedBomProduct?.uom || 'Unit'})
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={newMoQty}
                        onChange={(e) => setNewMoQty(Math.max(1, Number(e.target.value)))}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Jadwal Mulai / Target
                      </label>
                      <input
                        type="date"
                        value={newMoDate}
                        onChange={(e) => setNewMoDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Catatan Produksi
                    </label>
                    <input
                      type="text"
                      value={newMoNotes}
                      onChange={(e) => setNewMoNotes(e.target.value)}
                      placeholder="Opsional..."
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewMoModal(false);
                      onJumpToApp('manufacturing');
                    }}
                    className="text-[#017E84] hover:underline font-medium"
                  >
                    Buka Modul Manufaktur
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewMoModal(false)}
                      className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={submittingMo || !newMoBomId || !newMoClientId}
                      onClick={handleCreateNewMo}
                      className="px-4 py-1.5 font-semibold text-white rounded disabled:opacity-50"
                      style={{ backgroundColor: accentColor }}
                    >
                      {submittingMo ? 'Membuat...' : 'Konfirmasi & Buat MO'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function MfgGroupSection({
  groupLabel,
  count,
  isCollapsed,
  onToggle,
  colSpan,
  children,
}: {
  groupLabel: string;
  count: number;
  isCollapsed: boolean;
  onToggle: () => void;
  colSpan: number;
  children: ReactNode;
}) {
  return (
    <>
      {groupLabel && (
        <tr
          onClick={onToggle}
          className="bg-slate-100/80 hover:bg-slate-200/70 cursor-pointer border-y border-slate-200"
        >
          <td colSpan={colSpan} className="py-2 px-3 font-semibold text-slate-800 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <span>{isCollapsed ? '▸' : '▾'}</span>
              <span>{groupLabel}</span>
              <span className="font-mono text-slate-500">({count})</span>
            </span>
          </td>
        </tr>
      )}
      {children}
    </>
  );
}
