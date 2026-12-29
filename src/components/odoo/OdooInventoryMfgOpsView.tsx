import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Kanban,
  Layers,
  List,
  MoreVertical,
  Plus,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import { ErpWorkspace } from '../../types/erp';
import { formatQty } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { OdooAppKey } from './OdooAppSwitcher';
import { useErpActions } from '../../context/ErpActionsContext';
import {
  type CustomFilterRule,
  OdooSearchBar,
  OdooSearchEmptyState,
  type SearchCustomFieldOption,
  type SearchFilterOption,
  type SearchGroupOption,
} from './OdooSearchBar';
import { SkeletonTable } from '../ui/Skeleton';
import { useRowSelection } from '../../lib/useRowSelection';
import { OdooSelectionBar, SELECTED_ROW_CLASS } from './OdooSelectionBar';
import { ExportDialogField, OdooExportDialog } from './OdooExportDialog';
import {
  OdooMany2One,
  type LookupBomItem,
  type LookupLotItem,
  type LookupPartnerItem,
  type LookupProductItem,
} from './OdooMany2One';

interface OdooInventoryMfgOpsViewProps {
  data: ErpWorkspace;
  busyId?: string | null;
  isLoading?: boolean;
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
  labelKey?: string;
  label?: string;
  defaultVisible: boolean;
  isCustom?: boolean;
}

const DEFAULT_COLUMNS: ColumnDef[] = [
  { key: 'priority', labelKey: 'inventory.mfgOps.colPriority', defaultVisible: true },
  { key: 'start', labelKey: 'inventory.mfgOps.colStart', defaultVisible: true },
  { key: 'end', labelKey: 'inventory.mfgOps.colEnd', defaultVisible: false },
  { key: 'deadline', labelKey: 'inventory.mfgOps.colDeadline', defaultVisible: false },
  { key: 'product', labelKey: 'inventory.mfgOps.colProduct', defaultVisible: true },
  { key: 'lot', labelKey: 'inventory.mfgOps.colLot', defaultVisible: false },
  { key: 'bom', labelKey: 'inventory.mfgOps.colBom', defaultVisible: false },
  { key: 'nextActivity', labelKey: 'inventory.mfgOps.colNextActivity', defaultVisible: true },
  { key: 'source', labelKey: 'inventory.mfgOps.colSource', defaultVisible: true },
  { key: 'responsible', labelKey: 'inventory.mfgOps.colResponsible', defaultVisible: false },
  { key: 'componentStatus', labelKey: 'inventory.mfgOps.colComponentStatus', defaultVisible: true },
  { key: 'moReadiness', labelKey: 'inventory.mfgOps.colMoReadiness', defaultVisible: false },
  { key: 'qty', labelKey: 'inventory.mfgOps.colQty', defaultVisible: true },
  { key: 'status', labelKey: 'inventory.mfgOps.colStatus', defaultVisible: true },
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

const FILTER_LABEL_KEYS: Record<FilterKey, string> = {
  todo: 'inventory.mfgOps.filterTodo',
  unbuild: 'inventory.mfgOps.filterUnbuild',
  done: 'inventory.mfgOps.filterDone',
  cancelled: 'inventory.mfgOps.filterCancelled',
  starred: 'inventory.mfgOps.filterStarred',
  draft: 'inventory.mfgOps.filterDraft',
  confirmed: 'inventory.mfgOps.filterConfirmed',
  in_progress: 'inventory.mfgOps.filterInProgress',
  mo_pending: 'inventory.mfgOps.filterMoPending',
  mo_ready: 'inventory.mfgOps.filterMoReady',
  late: 'inventory.mfgOps.filterLate',
  delayed_prod: 'inventory.mfgOps.filterDelayedProd',
  components_available: 'inventory.mfgOps.filterComponentsAvail',
  late_availability: 'inventory.mfgOps.filterLateAvail',
  my_mo: 'inventory.mfgOps.filterMyMo',
  date_yesterday: 'inventory.mfgOps.filterDateYesterday',
  date_today: 'inventory.mfgOps.filterDateToday',
  date_tomorrow: 'inventory.mfgOps.filterDateTomorrow',
  warnings: 'inventory.mfgOps.filterWarnings',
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

type MfgFilterFieldKey = 'reference' | 'product' | 'source' | 'lot' | 'bomCode';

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

function isoOffsetDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const GHOST_PLACEHOLDER_ROWS = [
  { ref: 'REF0001', startKey: 'inventory.mfgOps.ghostStart1', prod: 'Ekstrak Kunyit', actKey: 'inventory.mfgOps.ghostAct1', qty: '77,69', statusKey: 'inventory.mfgOps.statusToClose' },
  { ref: 'REF0002', startKey: 'inventory.mfgOps.ghostStart2', prod: 'Kapsul Temulawak', actKey: 'inventory.mfgOps.ghostAct2', qty: '9,04', statusKey: 'inventory.mfgOps.statusConfirmed' },
  { ref: 'REF0003', startKey: 'inventory.mfgOps.ghostStart3', prod: 'Madu Herbal', actKey: 'inventory.mfgOps.ghostAct3', qty: '72,43', statusKey: 'inventory.mfgOps.statusToClose' },
  { ref: 'REF0004', startKey: 'inventory.mfgOps.ghostStart4', prod: 'Teh Daun Jati', actKey: 'inventory.mfgOps.ghostAct4', qty: '39,38', statusKey: 'inventory.mfgOps.statusCancelled' },
  { ref: 'REF0005', startKey: 'inventory.mfgOps.ghostStart5', prod: 'Sirup Jahe Merah', actKey: 'inventory.mfgOps.ghostAct5', qty: '86,45', statusKey: 'inventory.mfgOps.statusCancelled' },
  { ref: 'REF0006', startKey: 'inventory.mfgOps.ghostStart6', prod: 'Kapsul Sambiloto', actKey: 'inventory.mfgOps.ghostAct6', qty: '36,36', statusKey: 'inventory.mfgOps.statusDraft' },
  { ref: 'REF0007', startKey: 'inventory.mfgOps.ghostStart7', prod: 'Minyak Telon', actKey: 'inventory.mfgOps.ghostAct7', qty: '79,42', statusKey: 'inventory.mfgOps.statusInProgress' },
  { ref: 'REF0008', startKey: 'inventory.mfgOps.ghostStart8', prod: 'Salep Herbal', actKey: 'inventory.mfgOps.ghostAct8', qty: '18,09', statusKey: 'inventory.mfgOps.statusDone' },
];

export function OdooInventoryMfgOpsView({
  data,
  busyId,
  onCreateMoUnbuild,
  onJumpToApp,
  isLoading = false,
}: OdooInventoryMfgOpsViewProps) {
  const { t } = useI18n();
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
  const unbuildLotParams = useMemo(
    () => ({
      inStockOnly: '1',
      ...(unbuildProductId ? { productId: Number(unbuildProductId) } : {}),
    }),
    [unbuildProductId]
  );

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

  // UI state
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<FilterKey[]>([]);
  const [customFilters, setCustomFilters] = useState<CustomFilterRule[]>([]);
  const [groupBy, setGroupBy] = useState<GroupByKey>('');
  const [viewMode, setViewMode] = useState<'list' | 'kanban' | 'calendar' | 'activity'>('list');
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Popovers
  const [showColMenu, setShowColMenu] = useState(false);
  const [addingCustomCol, setAddingCustomCol] = useState(false);
  const [newCustomColName, setNewCustomColName] = useState('');
  const [showActionsMenu, setShowActionsMenu] = useState(false);

  // Create New MO modal
  const [showNewMoModal, setShowNewMoModal] = useState(false);
  const clients = useMemo(
    () => data.partners.filter((p) => p.partnerType === 'client' || p.partnerType === 'both'),
    [data.partners]
  );
  const [newMoClientId, setNewMoClientId] = useState<number>(clients[0]?.id || data.partners[0]?.id || 0);
  const [newMoBomId, setNewMoBomId] = useState<number>(data.boms[0]?.id || 0);
  const [newMoBomItem, setNewMoBomItem] = useState<LookupBomItem | null>(null);
  const [newMoQty, setNewMoQty] = useState<number>(100);
  const [newMoDate, setNewMoDate] = useState<string>(isoOffsetDays(7));
  const [newMoNotes, setNewMoNotes] = useState('');
  const [submittingMo, setSubmittingMo] = useState(false);

  const colMenuRef = useRef<HTMLTableHeaderCellElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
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
          ? t('inventory.mfgOps.statusDone')
          : statusKey === 'to_close'
            ? t('inventory.mfgOps.statusToClose')
            : statusKey === 'in_progress'
              ? t('inventory.mfgOps.statusInProgress')
              : t('inventory.mfgOps.statusConfirmed');

      const nextActivity =
        mo.stage === 'material_check'
          ? t('inventory.mfgOps.actWeighExtract')
          : mo.stage === 'weighing_mixing'
            ? t('inventory.mfgOps.actFillPack')
            : mo.stage === 'filling_packaging'
              ? t('inventory.mfgOps.actQcTest')
              : mo.stage === 'qc_passed'
                ? t('inventory.mfgOps.actCloseBatch')
                : t('inventory.mfgOps.actBatchDone');

      const componentStatus =
        mo.materialStatus === 'ready'
          ? t('inventory.mfgOps.compAvailable')
          : mo.materialStatus === 'waiting_po'
            ? t('inventory.mfgOps.compWaitingPo')
            : mo.materialStatus === 'waiting_client_material'
              ? t('inventory.mfgOps.compWaitingClient')
              : t('inventory.mfgOps.compWaitingMatPo');

      return {
        id: `mo-${mo.id}`,
        rawId: mo.id,
        reference: mo.moNumber,
        start,
        end: mo.stage === 'done' ? todayIso : deadline,
        deadline,
        product: prod?.name || t('inventory.mfgOps.fallbackProduct'),
        lot: mo.batchLotNumber,
        bomCode: bom?.code || '-',
        nextActivity,
        source: so?.orderNumber || partnerMap.get(mo.clientId)?.name || '-',
        responsible: userName,
        componentStatus,
        componentsAvailable: mo.materialStatus === 'ready',
        moReadiness: mo.materialStatus === 'ready' ? t('inventory.mfgOps.filterMoReady') : t('inventory.mfgOps.filterMoPending'),
        qty: Number(mo.qtyToProduce || 0),
        uom: prod?.uom || 'Unit',
        statusKey,
        statusLabel,
        isWarning: statusKey !== 'done' && (mo.materialStatus !== 'ready' || start < todayIso),
      };
    });
  }, [bomMap, data.manufacturingOrders, partnerMap, productMap, soMap, t, todayIso, userName]);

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
        const target = String(row[cf.field as MfgFilterFieldKey] || '').toLowerCase();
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

  const mfgFilterSections: SearchFilterOption[][] = useMemo(
    () => [
      [
        { key: 'todo', label: t(FILTER_LABEL_KEYS.todo) },
        { key: 'unbuild', label: t(FILTER_LABEL_KEYS.unbuild) },
        { key: 'done', label: t(FILTER_LABEL_KEYS.done) },
        { key: 'cancelled', label: t(FILTER_LABEL_KEYS.cancelled) },
      ],
      [{ key: 'starred', label: t(FILTER_LABEL_KEYS.starred) }],
      [
        { key: 'draft', label: t(FILTER_LABEL_KEYS.draft) },
        { key: 'confirmed', label: t(FILTER_LABEL_KEYS.confirmed) },
        { key: 'in_progress', label: t(FILTER_LABEL_KEYS.in_progress) },
      ],
      [
        { key: 'mo_pending', label: t(FILTER_LABEL_KEYS.mo_pending) },
        { key: 'mo_ready', label: t(FILTER_LABEL_KEYS.mo_ready) },
      ],
      [
        { key: 'late', label: t(FILTER_LABEL_KEYS.late) },
        { key: 'delayed_prod', label: t(FILTER_LABEL_KEYS.delayed_prod) },
        { key: 'components_available', label: t(FILTER_LABEL_KEYS.components_available) },
        { key: 'late_availability', label: t(FILTER_LABEL_KEYS.late_availability) },
      ],
      [{ key: 'my_mo', label: t(FILTER_LABEL_KEYS.my_mo) }],
      [
        {
          key: 'date',
          label: t('inventory.mfgOps.filterDate'),
          children: [
            { key: 'date_yesterday', label: t('inventory.mfgOps.filterYesterday') },
            { key: 'date_today', label: t('inventory.mfgOps.filterToday') },
            { key: 'date_tomorrow', label: t('inventory.mfgOps.filterTomorrow') },
          ],
        },
      ],
      [{ key: 'warnings', label: t(FILTER_LABEL_KEYS.warnings) }],
    ],
    [t]
  );

  const mfgCustomFilterFields: SearchCustomFieldOption[] = useMemo(
    () => [
      { key: 'product', label: t('inventory.mfgOps.colProduct') },
      { key: 'reference', label: t('inventory.mfgOps.colReference') },
      { key: 'source', label: t('inventory.mfgOps.colSource') },
      { key: 'lot', label: t('inventory.mfgOps.colLot') },
      { key: 'bomCode', label: t('inventory.mfgOps.fieldBomCode') },
    ],
    [t]
  );

  const mfgGroupOptions: SearchGroupOption[] = useMemo(
    () => [
      { key: 'product', label: t('inventory.mfgOps.colProduct') },
      { key: 'status', label: t('inventory.mfgOps.colStatus') },
      { key: 'materialStatus', label: t('inventory.mfgOps.groupMaterial') },
      {
        key: 'date',
        label: t('inventory.mfgOps.filterDate'),
        children: [
          { key: 'date_day', label: t('inventory.mfgOps.groupDay') },
          { key: 'date_month', label: t('inventory.mfgOps.groupMonth') },
          { key: 'date_year', label: t('inventory.mfgOps.groupYear') },
        ],
      },
      {
        key: 'deadline',
        label: t('inventory.mfgOps.colDeadline'),
        children: [
          { key: 'deadline_day', label: t('inventory.mfgOps.groupDay') },
          { key: 'deadline_month', label: t('inventory.mfgOps.groupMonth') },
          { key: 'deadline_year', label: t('inventory.mfgOps.groupYear') },
        ],
      },
      ...customFields.map((cf) => ({
        key: `custom:${cf}`,
        label: cf,
        section: 'custom' as const,
      })),
    ],
    [customFields, t]
  );

  const handleToggleFilter = (key: string) => {
    const f = key as FilterKey;
    setActiveFilters((prev) =>
      prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]
    );
  };

  const handleAddCustomFilter = (rule: {
    field: string;
    fieldLabel: string;
    value: string;
  }) => {
    setCustomFilters((prev) => [
      ...prev,
      {
        id: `cf-${Date.now()}`,
        field: rule.field,
        fieldLabel: rule.fieldLabel,
        value: rule.value,
      },
    ]);
  };

  const handleRemoveCustomFilter = (id: string) => {
    setCustomFilters((prev) => prev.filter((item) => item.id !== id));
  };

  const groupedRows = useMemo(() => {
    if (!groupBy) {
      return [{ groupLabel: '', rows: filteredRows }];
    }
    const map = new Map<string, UnifiedMfgRow[]>();
    filteredRows.forEach((row) => {
      let label = t('inventory.mfgOps.groupOther');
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
        label = customValues[row.id]?.[fieldName] || t('inventory.mfgOps.groupEmpty');
      }
      const list = map.get(label) || [];
      list.push(row);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([groupLabel, rows]) => ({ groupLabel, rows }));
  }, [filteredRows, groupBy, customValues, t]);

  const totalQty = useMemo(
    () => filteredRows.reduce((sum, r) => sum + r.qty, 0),
    [filteredRows]
  );

  const pageRowIds = useMemo(() => filteredRows.map((r) => r.id), [filteredRows]);
  const mfgOpsSelection = useRowSelection<string>(pageRowIds, [
    search,
    activeFilters,
    customFilters,
    groupBy,
  ]);
  const allChecked = mfgOpsSelection.isAllOnPage;
  const toggleAllRows = mfgOpsSelection.togglePage;
  const selectedMfgRows = useMemo(
    () => filteredRows.filter((r) => mfgOpsSelection.selectedIds.has(r.id)),
    [filteredRows, mfgOpsSelection.selectedIds]
  );

  const mfgOpsExportFields = useMemo<Array<ExportDialogField<UnifiedMfgRow>>>(
    () => [
      { id: 'reference', label: t('inventory.mfgOps.colReference'), defaultSelected: true, getter: (r) => r.reference },
      { id: 'startDate', label: t('inventory.mfgOps.colStart'), defaultSelected: true, getter: (r) => r.start || '' },
      { id: 'endDate', label: t('inventory.mfgOps.colEnd'), defaultSelected: true, getter: (r) => r.end || '' },
      { id: 'product', label: t('inventory.mfgOps.colProduct'), defaultSelected: true, getter: (r) => r.product },
      { id: 'lot', label: t('inventory.mfgOps.exportLot'), defaultSelected: true, getter: (r) => r.lot || '' },
      { id: 'bom', label: 'BoM', defaultSelected: true, getter: (r) => r.bomCode || '' },
      { id: 'qty', label: t('inventory.mfgOps.exportQty'), defaultSelected: true, getter: (r) => Number(r.qty || 0) },
      { id: 'status', label: t('inventory.mfgOps.colStatus'), defaultSelected: true, getter: (r) => r.statusLabel },
    ],
    [t]
  );

  const statusBadgeClass = (s: UnifiedMfgRow['statusKey']) => {
    if (s === 'done') return 'bg-emerald-100 text-emerald-800';
    if (s === 'to_close') return 'bg-[#017E84]/15 text-[#017E84]';
    if (s === 'in_progress') return 'bg-amber-100 text-amber-800';
    if (s === 'confirmed') return 'bg-sky-100 text-sky-800';
    return 'bg-slate-100 text-slate-700';
  };

  const selectedBomObj = data.boms.find((b) => b.id === newMoBomId) || (newMoBomItem ? null : data.boms[0]);
  const selectedBomProductId = selectedBomObj?.productId ?? newMoBomItem?.productId ?? null;
  const selectedBomProduct = selectedBomProductId ? productMap.get(selectedBomProductId) : null;

  const handleCreateNewMo = async () => {
    const resolvedBomId = selectedBomObj?.id ?? newMoBomItem?.id ?? 0;
    const resolvedProductId = selectedBomObj?.productId ?? newMoBomItem?.productId ?? 0;
    if (!actions?.createManufacturingOrder || !resolvedBomId || !resolvedProductId || !newMoClientId) return;
    setSubmittingMo(true);
    try {
      await actions.createManufacturingOrder({
        clientId: newMoClientId,
        productId: resolvedProductId,
        bomId: resolvedBomId,
        qtyOrdered: Math.max(1, newMoQty),
        unitPrice:
          selectedBomProduct?.salePrice ||
          newMoBomItem?.salePrice ||
          selectedBomObj?.maklonFeePerUnit ||
          newMoBomItem?.maklonFeePerUnit ||
          10000,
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
      <div className="erp-sticky-controlbar border-b border-[#2E7D32]/15 dark:border-slate-700 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 relative">
          {viewMode === 'list' && mfgOpsSelection.count > 0 ? (
            <OdooSelectionBar
              count={mfgOpsSelection.count}
              onClear={mfgOpsSelection.clear}
              menuActions={[
                {
                  id: 'export',
                  label: t('common.exportXlsxCsv'),
                  icon: <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />,
                  onClick: () => setShowExportModal(true),
                },
              ]}
            />
          ) : (
            <button
              type="button"
              onClick={() => setShowNewMoModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white rounded whitespace-nowrap"
              style={{ backgroundColor: accentColor }}
            >
              {t('common.new')}
            </button>
          )}

          <div className="flex items-center gap-1 relative">
            <h1 className="text-sm font-medium text-slate-800 whitespace-nowrap">
              {t('inventory.mfgOps.title')}
            </h1>
            <button
              type="button"
              onClick={() => setShowActionsMenu((p) => !p)}
              className="p-0.5 text-slate-500 hover:text-slate-900 rounded"
              title={t('inventory.mfgOps.actionsTitle')}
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
                  {t('inventory.mfgOps.openMfgModule')}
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
                  {t('inventory.mfgOps.resetFilterSearch')}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* CENTER ODOO SEARCH BAR */}
        <OdooSearchBar
          storageKey="herbamaklon_mfg_ops"
          accentColor={accentColor}
          search={search}
          onSearchChange={setSearch}
          placeholder={t('inventory.mfgOps.searchPlaceholder')}
          filterSections={mfgFilterSections}
          activeFilters={activeFilters}
          onToggleFilter={handleToggleFilter}
          customFilterFields={mfgCustomFilterFields}
          customFilters={customFilters}
          onAddCustomFilter={handleAddCustomFilter}
          onRemoveCustomFilter={handleRemoveCustomFilter}
          groupOptions={mfgGroupOptions}
          groupBy={groupBy}
          onChangeGroupBy={(k) => setGroupBy(k as GroupByKey)}
          customGroupEmptyHint={t('inventory.mfgOps.customGroupHint')}
          onApplyAll={(next) => {
            setActiveFilters(next.filters as FilterKey[]);
            setGroupBy(next.groupBy as GroupByKey);
            setSearch(next.query);
          }}
        />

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
              { key: 'list', icon: List, title: t('inventory.mfgOps.viewList') },
              { key: 'kanban', icon: Kanban, title: t('inventory.mfgOps.viewKanban') },
              { key: 'calendar', icon: Calendar, title: t('inventory.mfgOps.viewCalendar') },
              { key: 'activity', icon: Clock, title: t('inventory.mfgOps.viewActivity') },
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
                <span>{t('inventory.mfgOps.unbuildTitle', { n: (data.moUnbuilds || []).length })}</span>
              </div>
              {!isTradingCompany && onCreateMoUnbuild && (
                <button
                  type="button"
                  onClick={() => setShowUnbuildForm((v) => !v)}
                  className="px-3 py-1 rounded text-white text-xs font-semibold inline-flex items-center gap-1"
                  style={{ backgroundColor: accentColor }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showUnbuildForm ? t('inventory.mfgOps.btnCloseForm') : t('inventory.mfgOps.btnUnbuildProduct')}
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
                    {t('inventory.mfgOps.unbuildMoLabel')}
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
                    <option value="">{t('inventory.mfgOps.unbuildDirectProduct')}</option>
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
                    {t('inventory.mfgOps.unbuildFgLabel')}
                  </label>
                  <OdooMany2One<LookupProductItem>
                    entity="products"
                    source="manufacturing"
                    value={unbuildProductId ? Number(unbuildProductId) : null}
                    selectedLabel={
                      unbuildProductId
                        ? productMap.get(Number(unbuildProductId))?.name || ''
                        : ''
                    }
                    allowClear
                    placeholder={t('inventory.mfgOps.unbuildSelectProduct')}
                    onChange={(id) => {
                      setUnbuildProductId(id ? String(id) : '');
                      setUnbuildLotId('');
                    }}
                    getLabel={(p) => p.name}
                    getSublabel={(p) => `${p.sku} · ${p.uom}`}
                    inputClassName="w-full px-2 py-1.5 border border-slate-300 rounded bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {t('inventory.mfgOps.unbuildLotLabel')}
                  </label>
                  <OdooMany2One<LookupLotItem>
                    entity="lots"
                    source="manufacturing"
                    value={unbuildLotId ? Number(unbuildLotId) : null}
                    selectedLabel={(() => {
                      if (!unbuildLotId) return '';
                      const lot = data.stockLots.find((l) => l.id === Number(unbuildLotId));
                      return lot ? `${lot.lotNumber} (${formatQty(lot.qtyOnHand)})` : '';
                    })()}
                    allowClear
                    extraParams={unbuildLotParams}
                    placeholder={t('inventory.mfgOps.unbuildAutoLot')}
                    onChange={(id) => setUnbuildLotId(id ? String(id) : '')}
                    getLabel={(l) => `${l.lotNumber} (${formatQty(l.qtyOnHand)})`}
                    getSublabel={(l) => l.warehouseLocation || undefined}
                    inputClassName="w-full px-2 py-1.5 border border-slate-300 rounded bg-white text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {t('inventory.mfgOps.unbuildQtyLabel')}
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
                    placeholder={t('inventory.mfgOps.unbuildReasonPlaceholder')}
                    value={unbuildReason}
                    onChange={(e) => setUnbuildReason(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-1.5 border border-slate-300 rounded bg-white"
                  />
                  <button
                    type="submit"
                    disabled={busyId === 'create-mo-unbuild'}
                    className="px-3 py-1.5 rounded bg-[#017E84] text-white font-semibold disabled:opacity-50"
                  >
                    {busyId === 'create-mo-unbuild' ? '...' : t('common.save')}
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 px-4">{t('inventory.mfgOps.colUnbuildNo')}</th>
                    <th className="py-2.5 px-4">{t('inventory.mfgOps.colSourceMo')}</th>
                    <th className="py-2.5 px-4">{t('inventory.mfgOps.colProduct')}</th>
                    <th className="py-2.5 px-4">{t('inventory.mfgOps.colLotFg')}</th>
                    <th className="py-2.5 px-4 text-right">{t('inventory.mfgOps.exportQty')}</th>
                    <th className="py-2.5 px-4">{t('inventory.mfgOps.colReason')}</th>
                    <th className="py-2.5 px-4">{t('inventory.mfgOps.colBy')}</th>
                    <th className="py-2.5 px-4">{t('common.status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data.moUnbuilds || []).length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-6 px-4 text-center text-slate-500">
                        {t('inventory.mfgOps.unbuildEmpty')}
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
                              {u.status === 'done' ? t('inventory.mfgOps.statusDone') : u.status}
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
                    {visibleCols.priority && <th className="py-2.5 px-2 w-8" title={t('inventory.mfgOps.colPriority')} />}
                    <th className="py-2.5 px-3">{t('inventory.mfgOps.colReference')}</th>
                    {visibleCols.start && <th className="py-2.5 px-3">{t('inventory.mfgOps.colStart')}</th>}
                    {visibleCols.end && <th className="py-2.5 px-3">{t('inventory.mfgOps.colEnd')}</th>}
                    {visibleCols.deadline && <th className="py-2.5 px-3">{t('inventory.mfgOps.colDeadline')}</th>}
                    {visibleCols.product && <th className="py-2.5 px-3">{t('inventory.mfgOps.colProduct')}</th>}
                    {visibleCols.lot && <th className="py-2.5 px-3">{t('inventory.mfgOps.colLot')}</th>}
                    {visibleCols.bom && (
                      <th className="py-2.5 px-3">{t('inventory.mfgOps.colBom')}</th>
                    )}
                    {visibleCols.nextActivity && (
                      <th className="py-2.5 px-3">{t('inventory.mfgOps.colNextActivity')}</th>
                    )}
                    {visibleCols.source && <th className="py-2.5 px-3">{t('inventory.mfgOps.colSource')}</th>}
                    {visibleCols.responsible && (
                      <th className="py-2.5 px-3">{t('inventory.mfgOps.colResponsible')}</th>
                    )}
                    {visibleCols.componentStatus && (
                      <th className="py-2.5 px-3">{t('inventory.mfgOps.colComponentStatus')}</th>
                    )}
                    {visibleCols.moReadiness && <th className="py-2.5 px-3">{t('inventory.mfgOps.colMoReadiness')}</th>}
                    {visibleCols.qty && <th className="py-2.5 px-3 text-right">{t('inventory.mfgOps.colQty')}</th>}
                    {visibleCols.status && <th className="py-2.5 px-3">{t('inventory.mfgOps.colStatus')}</th>}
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
                        title={t('inventory.mfgOps.colConfigTitle')}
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
                                    <span>{col.labelKey ? t(col.labelKey) : col.label}</span>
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
                                      title={t('inventory.mfgOps.removeCustomField')}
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
                                <span>{t('inventory.mfgOps.addCustomField')}</span>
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
                                  placeholder={t('inventory.mfgOps.newColPlaceholder')}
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
                                    {t('common.cancel')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleAddCustomField}
                                    className="px-2.5 py-0.5 text-[11px] font-semibold text-white rounded"
                                    style={{ backgroundColor: accentColor }}
                                  >
                                    {t('common.add')}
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

                {isLoading ? (
                  <tbody className="divide-y divide-slate-100">
                    <SkeletonTable bodyOnly rows={6} cols={10} />
                  </tbody>
                ) : filteredRows.length > 0 && (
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
                                className={`cursor-pointer transition-colors ${
                                  mfgOpsSelection.isSelected(row.id)
                                    ? SELECTED_ROW_CLASS
                                    : 'hover:bg-slate-50/90 dark:hover:bg-slate-800/70'
                                }`}
                              >
                                <td
                                  className="py-2.5 px-3 w-8"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <input
                                    type="checkbox"
                                    checked={mfgOpsSelection.isSelected(row.id)}
                                    onChange={() => mfgOpsSelection.toggle(row.id)}
                                    className="rounded border-slate-300 dark:border-slate-600 accent-[#017E84]"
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
                                        placeholder={t('inventory.mfgOps.customValPlaceholder')}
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
                                    {t('inventory.mfgOps.btnOpen')}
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

            {/* EMPTY STATE */}
            {!isLoading && filteredRows.length === 0 && (
              activeFilters.length > 0 || customFilters.length > 0 || search.trim() ? (
                <div className="flex-1 flex items-center justify-center py-14">
                  <OdooSearchEmptyState
                    hasActiveFilter
                    onReset={() => {
                      setActiveFilters([]);
                      setCustomFilters([]);
                      setGroupBy('');
                      setSearch('');
                    }}
                  />
                </div>
              ) : (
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
                        <div className="text-rose-300">{t(g.startKey)}</div>
                        <div>{g.prod}</div>
                        <div>{t(g.actKey)}</div>
                        <div>-</div>
                        <div>{t('inventory.mfgOps.compAvailable')}</div>
                        <div className="text-right font-mono">{g.qty}</div>
                        <div>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px]">
                            {t(g.statusKey)}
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
                        {t('inventory.mfgOps.emptyCreateMo')}
                      </span>
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        )}

        {/* KANBAN VIEW */}
        {viewMode === 'kanban' && (
          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-4 gap-4 bg-transparent flex-1">
            {(
              [
                { key: 'confirmed', title: t('inventory.mfgOps.statusConfirmed') },
                { key: 'in_progress', title: t('inventory.mfgOps.statusInProgress') },
                { key: 'to_close', title: t('inventory.mfgOps.statusToClose') },
                { key: 'done', title: t('inventory.mfgOps.statusDone') },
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
                  ? t('inventory.mfgOps.calTitle')
                  : t('inventory.mfgOps.actTitle')}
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
                {t('inventory.mfgOps.newMoModalTitle')}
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
                  {t('inventory.mfgOps.noBomDesc')}
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewMoModal(false)}
                    className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded"
                  >
                    {t('common.close')}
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
                    {t('inventory.mfgOps.openMfgModule')}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      {t('inventory.mfgOps.bomSelectLabel')}
                    </label>
                    <OdooMany2One<LookupBomItem>
                      entity="boms"
                      source="manufacturing"
                      value={newMoBomId || null}
                      selectedItem={newMoBomItem}
                      selectedLabel={(() => {
                        const b = bomMap.get(newMoBomId);
                        if (!b) return '';
                        const prod = productMap.get(b.productId);
                        return `[${b.code}] ${prod?.name || t('inventory.quarantine.productFallback', { id: b.productId })}`;
                      })()}
                      onChange={(id, item) => {
                        setNewMoBomId(id ?? 0);
                        setNewMoBomItem(item);
                      }}
                      getLabel={(b) => `[${b.code}] ${b.productName || t('inventory.quarantine.productFallback', { id: b.productId })}`}
                      getSublabel={(b) => b.productSku || undefined}
                      inputClassName="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      {t('inventory.mfgOps.clientLabel')}
                    </label>
                    <OdooMany2One<LookupPartnerItem>
                      entity="partners"
                      source="manufacturing"
                      value={newMoClientId || null}
                      selectedLabel={
                        newMoClientId ? partnerMap.get(newMoClientId)?.name || '' : ''
                      }
                      onChange={(id) => setNewMoClientId(id ?? 0)}
                      getLabel={(p) => p.name}
                      getSublabel={(p) => p.city || p.partnerType}
                      inputClassName="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        {t('inventory.mfgOps.qtyProdLabel', {
                          uom: selectedBomProduct?.uom || newMoBomItem?.uom || 'Unit',
                        })}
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
                        {t('inventory.mfgOps.scheduleLabel')}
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
                      {t('inventory.mfgOps.notesLabel')}
                    </label>
                    <input
                      type="text"
                      value={newMoNotes}
                      onChange={(e) => setNewMoNotes(e.target.value)}
                      placeholder={t('inventory.mfgOps.notesPlaceholder')}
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
                    {t('inventory.mfgOps.openMfgModule')}
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewMoModal(false)}
                      className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded"
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      type="button"
                      disabled={submittingMo || !newMoBomId || !newMoClientId}
                      onClick={handleCreateNewMo}
                      className="px-4 py-1.5 font-semibold text-white rounded disabled:opacity-50"
                      style={{ backgroundColor: accentColor }}
                    >
                      {submittingMo ? t('inventory.mfgOps.creating') : t('inventory.mfgOps.confirmCreateMo')}
                    </button>
                  </div>
                </div>
              </>
            )}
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
            {t('common.close')}
          </button>
        </div>
      )}

      <OdooExportDialog<UnifiedMfgRow>
        isOpen={showExportModal}
        moduleKey="inventory"
        moduleLabel={t('inventory.mfgOps.exportLabel')}
        filePrefix={t('inventory.mfgOps.exportFilePrefix')}
        sheetName={t('inventory.mfgOps.exportSheet')}
        fields={mfgOpsExportFields}
        rows={filteredRows}
        selectedRows={selectedMfgRows}
        accentColor={accentColor}
        onClose={() => setShowExportModal(false)}
        onExported={(msg) => setExportNotice(msg)}
      />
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
