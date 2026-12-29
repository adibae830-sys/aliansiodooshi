import { useMemo, useState } from 'react';
import { useRowSelection } from '../../lib/useRowSelection';
import { OdooSelectionBar, SELECTED_ROW_CLASS } from './OdooSelectionBar';
import { ExportDialogField, OdooExportDialog } from './OdooExportDialog';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FlaskConical,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  ErpWorkspace,
  QcInspectionRecord,
  QualityAlert,
  QualityCheck,
  QualityConfig,
  QualityControlPoint,
  StockLot,
} from '../../types/erp';
import {
  formatDate,
  formatQty,
  getStateLabel,
  QC_INCOMING_DECISION_LABEL,
  QC_WORKFLOW_STATUS_LABEL,
} from '../../lib/format';
import { SkeletonTable } from '../ui/Skeleton';
import { useI18n } from '../../lib/i18n';
import { OdooAppKey } from './OdooAppSwitcher';
import { CustomFilterRule, OdooSearchBar } from './OdooSearchBar';
import {
  OdooMany2One,
  type LookupLotItem,
  type LookupProductItem,
} from './OdooMany2One';

export type QualitySubMenu =
  | 'overview'
  | 'incoming_qc'
  | 'control_points'
  | 'checks'
  | 'alerts'
  | 'lot_qc'
  | 'report_checks'
  | 'report_alerts'
  | 'config_teams'
  | 'config_tags'
  | 'config_reasons';

interface OdooQualityViewProps {
  data: ErpWorkspace;
  subMenu: QualitySubMenu;
  busyId: string | null;
  isLoading?: boolean;
  onChangeSubMenu: (sub: QualitySubMenu) => void;
  onCreateControlPoint: (payload: Partial<QualityControlPoint>) => Promise<void>;
  onUpdateControlPoint: (qcpId: number, patch: Partial<QualityControlPoint>) => Promise<void>;
  onDeleteControlPoint: (qcpId: number) => Promise<void>;
  onCreateCheck: (payload: {
    title: string;
    controlPointId?: number | null;
    productId: number;
    lotId?: number | null;
    moId?: number | null;
    poId?: number | null;
    soId?: number | null;
    sourceDoc?: string;
    operationType: string;
    testType: string;
    teamName?: string;
    toleranceMin?: number | null;
    toleranceMax?: number | null;
    uom?: string;
    notes?: string;
  }) => Promise<void>;
  onSyncChecks: () => Promise<void>;
  onEvaluateCheck: (
    checkId: number,
    payload: { outcome: 'passed' | 'failed' | 'todo'; measureValue?: number | null; notes?: string }
  ) => Promise<void>;
  onCreateAlert: (payload: {
    title: string;
    checkId?: number | null;
    productId: number;
    lotId?: number | null;
    sourceDoc?: string;
    teamName?: string;
    reason?: string;
    priority?: 1 | 2 | 3;
    tags?: string[];
    rootCause?: string;
    correctiveAction?: string;
  }) => Promise<void>;
  onUpdateAlert: (alertId: number, patch: Partial<QualityAlert>) => Promise<void>;
  onSaveConfig: (config: QualityConfig) => Promise<void>;
  onAdjustLot: (lotId: number, payload: { qcStatus: string }) => Promise<void>;
  onDecideQcIncoming?: (
    qcId: number,
    payload: {
      decision: 'passed_full' | 'passed_partial' | 'conditional_sort' | 'rejected_full';
      qtyPassed?: number;
      qtyRejected?: number;
      notes?: string;
      conditionalNotes?: string;
    }
  ) => Promise<void>;
  onConfirmQcSorting?: (
    sortId: number,
    payload?: { qtyOk?: number; qtyNg?: number; notes?: string }
  ) => Promise<void>;
  onJumpToApp: (app: OdooAppKey) => void;
}

const OP_LABEL_KEYS: Record<string, string> = {
  receipts: 'quality.op.receipts',
  manufacturing: 'quality.op.manufacturing',
  deliveries: 'quality.op.deliveries',
};

const TEST_LABEL_KEYS: Record<string, string> = {
  pass_fail: 'quality.test.pass_fail',
  measure: 'quality.test.measure',
  instructions: 'quality.test.instructions',
};

const CHECK_STATE_META: Record<string, { labelKey: string; cls: string }> = {
  todo: { labelKey: 'quality.state.todo', cls: 'text-amber-700 bg-amber-50 border-amber-200' },
  passed: { labelKey: 'quality.state.passed', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  failed: { labelKey: 'quality.state.failed', cls: 'text-rose-700 bg-rose-50 border-rose-200' },
};

const ALERT_STAGES: Array<{ key: 'new' | 'confirmed' | 'progress' | 'solved'; labelKey: string }> = [
  { key: 'new', labelKey: 'quality.alertStage.new' },
  { key: 'confirmed', labelKey: 'quality.alertStage.confirmed' },
  { key: 'progress', labelKey: 'quality.alertStage.progress' },
  { key: 'solved', labelKey: 'quality.alertStage.solved' },
];

const LOT_QC_META: Record<string, { labelKey: string; cls: string }> = {
  passed: { labelKey: 'quality.lotQc.passed', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  quarantine: { labelKey: 'quality.lotQc.quarantine', cls: 'text-amber-700 bg-amber-50 border-amber-200' },
  rejected: { labelKey: 'quality.lotQc.rejected', cls: 'text-rose-700 bg-rose-50 border-rose-200' },
  pending: { labelKey: 'quality.lotQc.pending', cls: 'text-slate-700 bg-slate-100 border-slate-200' },
};

export function OdooQualityView({
  data,
  subMenu,
  busyId,
  isLoading = false,
  onChangeSubMenu,
  onCreateControlPoint,
  onUpdateControlPoint,
  onDeleteControlPoint,
  onCreateCheck,
  onSyncChecks,
  onEvaluateCheck,
  onCreateAlert,
  onUpdateAlert,
  onSaveConfig,
  onAdjustLot,
  onDecideQcIncoming,
  onConfirmQcSorting,
  onJumpToApp,
}: OdooQualityViewProps) {
  const { t, language } = useI18n();
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const quality = data.quality || {
    controlPoints: [],
    checks: [],
    alerts: [],
    config: { teams: [], tags: [], reasons: [] },
  };

  const productMap = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);
  const lotMap = useMemo(() => new Map(data.stockLots.map((l) => [l.id, l])), [data.stockLots]);
  const partnerMap = useMemo(() => new Map(data.partners.map((p) => [p.id, p])), [data.partners]);

  // Search/Filter state for Checks, QCPs, Alerts, Lot QC
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [customFilters, setCustomFilters] = useState<CustomFilterRule[]>([]);
  const [groupBy, setGroupBy] = useState('');
  const [checkViewMode, setCheckViewMode] = useState<'list' | 'kanban'>('list');
  const [alertViewMode, setAlertViewMode] = useState<'kanban' | 'list'>('kanban');

  // Form Sheet states
  const [editingQcp, setEditingQcp] = useState<Partial<QualityControlPoint> | null>(null);
  const [confirmDeleteQcpId, setConfirmDeleteQcpId] = useState<number | null>(null);

  const [selectedCheckId, setSelectedCheckId] = useState<number | null>(null);
  const [creatingCheck, setCreatingCheck] = useState(false);
  const [newCheckForm, setNewCheckForm] = useState({
    title: '',
    controlPointId: '',
    productId: String(data.products[0]?.id || ''),
    lotId: '',
    sourceDoc: '',
    operationType: 'manufacturing',
    testType: 'pass_fail',
    teamName: quality.config.teams[0]?.name || 'Tim QA / QC CPOBAB',
    toleranceMin: '',
    toleranceMax: '',
    uom: '%',
    notes: '',
  });
  const [evalMeasureInput, setEvalMeasureInput] = useState<string>('');
  const [evalNotesInput, setEvalNotesInput] = useState<string>('');

  const [selectedAlertId, setSelectedAlertId] = useState<number | null>(null);
  const [creatingAlert, setCreatingAlert] = useState(false);
  const [alertForm, setAlertForm] = useState<{
    title: string;
    checkId: number | null;
    productId: number;
    lotId: number | null;
    sourceDoc: string;
    teamName: string;
    responsible: string;
    reason: string;
    priority: 1 | 2 | 3;
    stage: string;
    tags: string[];
    rootCause: string;
    correctiveAction: string;
  } | null>(null);

  // Config inline draft inputs
  const [newTeam, setNewTeam] = useState({ name: '', email: '' });
  const [newTag, setNewTag] = useState({ name: '', color: '#2E7D32' });
  const [newReason, setNewReason] = useState({ name: '', category: 'Proses & Lab' });

  // Step 5 QC Incoming & Sorting decision modal state
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [decidingQc, setDecidingQc] = useState<QcInspectionRecord | null>(null);
  const [incomingDecision, setIncomingDecision] = useState<
    'passed_full' | 'passed_partial' | 'conditional_sort' | 'rejected_full'
  >('passed_full');
  const [partialPassedInput, setPartialPassedInput] = useState('');
  const [partialRejectedInput, setPartialRejectedInput] = useState('');
  const [incomingNotesInput, setIncomingNotesInput] = useState('');
  const [sortConfirmOverrides, setSortConfirmOverrides] = useState<
    Record<number, { qtyOk: string; qtyNg: string; notes: string }>
  >({});

  const toggleFilter = (key: string) =>
    setActiveFilters((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );

  const addCustomFilter = (rule: { field: string; fieldLabel: string; value: string }) =>
    setCustomFilters((prev) => [...prev, { id: `cf-${Date.now()}`, ...rule }]);

  const removeCustomFilter = (id: string) =>
    setCustomFilters((prev) => prev.filter((c) => c.id !== id));

  const resetForms = () => {
    setEditingQcp(null);
    setConfirmDeleteQcpId(null);
    setSelectedCheckId(null);
    setCreatingCheck(false);
    setSelectedAlertId(null);
    setCreatingAlert(false);
    setAlertForm(null);
  };

  const navigateSub = (next: QualitySubMenu, presetFilters: string[] = []) => {
    resetForms();
    setSearch('');
    setActiveFilters(presetFilters);
    setCustomFilters([]);
    setGroupBy('');
    onChangeSubMenu(next);
  };

  // Summary metrics
  const receiptTodo = quality.checks.filter(
    (c) => c.operationType === 'receipts' && c.state === 'todo'
  ).length;
  const mfgTodo = quality.checks.filter(
    (c) => c.operationType === 'manufacturing' && c.state === 'todo'
  ).length;
  const deliveryTodo = quality.checks.filter(
    (c) => c.operationType === 'deliveries' && c.state === 'todo'
  ).length;
  const openAlertsCount = quality.alerts.filter((a) => a.stage !== 'solved').length;
  const incomingQcList = useMemo(
    () => (data.qcInspections || []).filter((q) => q.qcStage === 'incoming'),
    [data.qcInspections]
  );
  const incomingQcTodoCount = incomingQcList.filter(
    (q) => q.workflowStatus === 'pending' || q.workflowStatus === 'sorted_by_warehouse'
  ).length;
  const poMap = useMemo(
    () => new Map(data.purchaseOrders.map((p) => [p.id, p])),
    [data.purchaseOrders]
  );
  const grMap = useMemo(
    () => new Map((data.goodsReceipts || []).map((g) => [g.id, g])),
    [data.goodsReceipts]
  );
  const companyMap = useMemo(
    () => new Map((data.allCompanies || data.companies || []).map((c) => [c.id, c])),
    [data.allCompanies, data.companies]
  );

  const openCheckSheet = (chk: QualityCheck) => {
    setSelectedCheckId(chk.id);
    setCreatingCheck(false);
    setEvalMeasureInput(chk.measureValue !== null ? String(chk.measureValue) : '');
    setEvalNotesInput(chk.notes || '');
  };

  const openCreateAlertFromCheck = (chk?: QualityCheck) => {
    const defaultProdId = chk?.productId || data.products[0]?.id || 0;
    setAlertForm({
      title: chk ? `Deviasi QC: ${chk.title}` : '',
      checkId: chk?.id ?? null,
      productId: defaultProdId,
      lotId: chk?.lotId ?? null,
      sourceDoc: chk?.sourceDoc || 'Internal QA',
      teamName: chk?.teamName || quality.config.teams[0]?.name || 'Tim QA / QC CPOBAB',
      responsible: chk?.responsible || data.user.displayName || 'Tim QA / QC CPOBAB',
      reason: quality.config.reasons[0]?.name || 'Deviasi Kualitas',
      priority: 2,
      stage: 'new',
      tags: [],
      rootCause: '',
      correctiveAction: chk?.notes || '',
    });
    setSelectedAlertId(null);
    setCreatingAlert(true);
    setSelectedCheckId(null);
    onChangeSubMenu('alerts');
  };

  const openAlertSheet = (alert: QualityAlert) => {
    setSelectedAlertId(alert.id);
    setCreatingAlert(false);
    setAlertForm({
      title: alert.title,
      checkId: alert.checkId,
      productId: alert.productId,
      lotId: alert.lotId,
      sourceDoc: alert.sourceDoc,
      teamName: alert.teamName,
      responsible: alert.responsible,
      reason: alert.reason,
      priority: alert.priority,
      stage: alert.stage,
      tags: [...alert.tags],
      rootCause: alert.rootCause,
      correctiveAction: alert.correctiveAction,
    });
  };

  // Filtered collections
  const filteredQcps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quality.controlPoints.filter((qcp) => {
      const prodName = qcp.productId ? productMap.get(qcp.productId)?.name || '' : 'Semua Produk';
      if (q) {
        const hay = `${qcp.code} ${qcp.title} ${prodName} ${qcp.teamName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (activeFilters.length > 0) {
        const opFilters = activeFilters.filter((f) =>
          ['receipts', 'manufacturing', 'deliveries'].includes(f)
        );
        if (opFilters.length > 0 && !opFilters.includes(qcp.operationType)) return false;
        const typeFilters = activeFilters.filter((f) =>
          ['pass_fail', 'measure', 'instructions'].includes(f)
        );
        if (typeFilters.length > 0 && !typeFilters.includes(qcp.testType)) return false;
        if (activeFilters.includes('active') && !qcp.isActive) return false;
        if (activeFilters.includes('inactive') && qcp.isActive) return false;
      }
      for (const cf of customFilters) {
        const val = cf.value.toLowerCase();
        if (cf.field === 'title' && !qcp.title.toLowerCase().includes(val)) return false;
        if (cf.field === 'team' && !qcp.teamName.toLowerCase().includes(val)) return false;
        if (cf.field === 'product' && !prodName.toLowerCase().includes(val)) return false;
      }
      return true;
    });
  }, [quality.controlPoints, search, activeFilters, customFilters, productMap]);

  const filteredChecks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quality.checks.filter((chk) => {
      const prodName = productMap.get(chk.productId)?.name || '';
      const lotNum = chk.lotId ? lotMap.get(chk.lotId)?.lotNumber || '' : '';
      if (q) {
        const hay = `${chk.reference} ${chk.title} ${prodName} ${lotNum} ${chk.sourceDoc} ${chk.teamName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (activeFilters.length > 0) {
        const stateFilters = activeFilters.filter((f) => ['todo', 'passed', 'failed'].includes(f));
        if (stateFilters.length > 0 && !stateFilters.includes(chk.state)) return false;
        const opFilters = activeFilters.filter((f) =>
          ['receipts', 'manufacturing', 'deliveries'].includes(f)
        );
        if (opFilters.length > 0 && !opFilters.includes(chk.operationType)) return false;
        if (activeFilters.includes('measure') && chk.testType !== 'measure') return false;
      }
      for (const cf of customFilters) {
        const val = cf.value.toLowerCase();
        if (cf.field === 'sourceDoc' && !chk.sourceDoc.toLowerCase().includes(val)) return false;
        if (cf.field === 'product' && !prodName.toLowerCase().includes(val)) return false;
        if (cf.field === 'team' && !chk.teamName.toLowerCase().includes(val)) return false;
      }
      return true;
    });
  }, [quality.checks, search, activeFilters, customFilters, productMap, lotMap]);

  const filteredAlerts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quality.alerts.filter((al) => {
      const prodName = productMap.get(al.productId)?.name || '';
      if (q) {
        const hay = `${al.reference} ${al.title} ${prodName} ${al.sourceDoc} ${al.reason} ${al.teamName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (activeFilters.length > 0) {
        const stageFilters = activeFilters.filter((f) =>
          ['new', 'confirmed', 'progress', 'solved'].includes(f)
        );
        if (stageFilters.length > 0 && !stageFilters.includes(al.stage)) return false;
        if (activeFilters.includes('high_priority') && al.priority < 3) return false;
      }
      for (const cf of customFilters) {
        const val = cf.value.toLowerCase();
        if (cf.field === 'reason' && !al.reason.toLowerCase().includes(val)) return false;
        if (cf.field === 'product' && !prodName.toLowerCase().includes(val)) return false;
      }
      return true;
    });
  }, [quality.alerts, search, activeFilters, customFilters, productMap]);

  const filteredLots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.stockLots.filter((lot) => {
      const prod = productMap.get(lot.productId);
      const owner = lot.ownerPartnerId ? partnerMap.get(lot.ownerPartnerId)?.name || '' : 'Pabrik SHI';
      if (q) {
        const hay = `${lot.lotNumber} ${prod?.name || ''} ${prod?.sku || ''} ${lot.warehouseLocation} ${owner}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (activeFilters.length > 0) {
        const statusFilters = activeFilters.filter((f) =>
          ['passed', 'quarantine', 'rejected', 'pending'].includes(f)
        );
        if (statusFilters.length > 0 && !statusFilters.includes(lot.qcStatus)) return false;
      }
      return true;
    });
  }, [data.stockLots, search, activeFilters, productMap, partnerMap]);

  const selectedCheck = quality.checks.find((c) => c.id === selectedCheckId) || null;
  const selectedAlert = quality.alerts.find((a) => a.id === selectedAlertId) || null;

  const checkPageIds = useMemo(() => filteredChecks.map((c) => c.id), [filteredChecks]);
  const checkSelection = useRowSelection<number>(checkPageIds, [
    subMenu,
    search,
    activeFilters,
    customFilters,
    groupBy,
  ]);
  const selectedChecks = useMemo(
    () => filteredChecks.filter((c) => checkSelection.selectedIds.has(c.id)),
    [filteredChecks, checkSelection.selectedIds]
  );

  const checkExportFields = useMemo<Array<ExportDialogField<QualityCheck>>>(
    () => [
      { id: 'reference', label: t('quality.common.reference'), defaultSelected: true, getter: (c) => c.reference },
      { id: 'title', label: t('quality.alerts.colTitle'), defaultSelected: true, getter: (c) => c.title },
      { id: 'product', label: t('quality.common.product'), defaultSelected: true, getter: (c) => productMap.get(c.productId)?.name || '' },
      { id: 'lot', label: 'Lot', defaultSelected: true, getter: (c) => (c.lotId ? lotMap.get(c.lotId)?.lotNumber || '' : '') },
      { id: 'sourceDoc', label: t('quality.common.document'), defaultSelected: true, getter: (c) => c.sourceDoc },
      { id: 'operationType', label: t('quality.common.operation'), defaultSelected: true, getter: (c) => (OP_LABEL_KEYS[c.operationType] ? t(OP_LABEL_KEYS[c.operationType]) : c.operationType) },
      { id: 'testType', label: t('quality.common.testType'), defaultSelected: true, getter: (c) => (TEST_LABEL_KEYS[c.testType] ? t(TEST_LABEL_KEYS[c.testType]) : c.testType) },
      { id: 'measureValue', label: t('common.value'), defaultSelected: true, getter: (c) => c.measureValue ?? '' },
      { id: 'uom', label: t('quality.common.uom'), defaultSelected: true, getter: (c) => c.uom },
      { id: 'state', label: t('common.status'), defaultSelected: true, getter: (c) => (CHECK_STATE_META[c.state] ? t(CHECK_STATE_META[c.state].labelKey) : c.state) },
      { id: 'date', label: t('common.date'), defaultSelected: true, getter: (c) => c.checkedAt || c.createdAt },
    ],
    [productMap, lotMap, t]
  );

  return (
    <div className="min-h-[calc(100vh-48px)] relative z-10 flex flex-col">
      {/* ===================================================================== */}
      {/* 1. OVERVIEW (Odoo Quality Control Cards & Active Queue)                */}
      {/* ===================================================================== */}
      {subMenu === 'overview' && (
        <div className="flex-1 flex flex-col">
          <div className="erp-sticky-controlbar border-b border-slate-200 dark:border-slate-700 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h1 className="text-sm font-semibold text-slate-900">{t('quality.overview.title')}</h1>
              <button
                type="button"
                onClick={() => {
                  onChangeSubMenu('checks');
                  setCreatingCheck(true);
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white rounded flex items-center gap-1.5"
                style={{ backgroundColor: accentColor }}
              >
                <Plus className="w-3.5 h-3.5" /> {t('quality.overview.btnNewCheck')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeSubMenu('control_points');
                  setEditingQcp({
                    title: '',
                    operationType: 'manufacturing',
                    testType: 'pass_fail',
                    teamName: quality.config.teams[0]?.name || 'Tim QA / QC CPOBAB',
                    uom: '%',
                    frequencyType: 'all',
                    frequencyPct: 100,
                    instructions: '',
                    isActive: true,
                  });
                }}
                className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded"
              >
                {t('quality.overview.btnNewQcp')}
              </button>
            </div>

            <button
              type="button"
              disabled={busyId === 'sync-qc'}
              onClick={onSyncChecks}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyId === 'sync-qc' ? 'animate-spin' : ''}`} />
              {busyId === 'sync-qc' ? t('common.syncing') : t('quality.overview.btnSync')}
            </button>
          </div>

          <div className="p-6 max-w-6xl w-full mx-auto space-y-6">
            {/* 5 Operation Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <button
                type="button"
                onClick={() => navigateSub('incoming_qc')}
                className="text-left bg-white border border-slate-200 hover:border-[#2E7D32] rounded-lg p-5 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{t('quality.overview.cardIncomingTitle')}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{t('quality.overview.cardIncomingSub')}</div>
                  </div>
                  <ClipboardCheck className="w-4 h-4 text-indigo-700" />
                </div>
                <div className="flex items-baseline justify-between border-t border-slate-100 pt-3">
                  <span className="text-2xl font-bold tabular-nums text-indigo-700">
                    {incomingQcTodoCount}
                  </span>
                  <span className="text-xs text-slate-500">{t('quality.overview.cardIncomingBadge')}</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => navigateSub('checks', ['receipts', 'todo'])}
                className="text-left bg-white border border-slate-200 hover:border-[#2E7D32] rounded-lg p-5 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{t('quality.overview.cardReceiptsTitle')}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{t('quality.overview.cardReceiptsSub')}</div>
                  </div>
                  <ClipboardCheck className="w-4 h-4 text-[#017E84]" />
                </div>
                <div className="flex items-baseline justify-between border-t border-slate-100 pt-3">
                  <span className="text-2xl font-bold tabular-nums text-slate-900">{receiptTodo}</span>
                  <span className="text-xs text-slate-500">{t('quality.overview.cardReceiptsBadge')}</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => navigateSub('checks', ['manufacturing', 'todo'])}
                className="text-left bg-white border border-slate-200 hover:border-[#2E7D32] rounded-lg p-5 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{t('quality.overview.cardMfgTitle')}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{t('quality.overview.cardMfgSub')}</div>
                  </div>
                  <FlaskConical className="w-4 h-4 text-[#2E7D32]" />
                </div>
                <div className="flex items-baseline justify-between border-t border-slate-100 pt-3">
                  <span className="text-2xl font-bold tabular-nums text-slate-900">{mfgTodo}</span>
                  <span className="text-xs text-slate-500">{t('quality.overview.cardMfgBadge')}</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => navigateSub('checks', ['deliveries', 'todo'])}
                className="text-left bg-white border border-slate-200 hover:border-[#2E7D32] rounded-lg p-5 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{t('quality.overview.cardDeliveryTitle')}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{t('quality.overview.cardDeliverySub')}</div>
                  </div>
                  <ShieldCheck className="w-4 h-4 text-[#017E84]" />
                </div>
                <div className="flex items-baseline justify-between border-t border-slate-100 pt-3">
                  <span className="text-2xl font-bold tabular-nums text-slate-900">{deliveryTodo}</span>
                  <span className="text-xs text-slate-500">{t('quality.overview.cardDeliveryBadge')}</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => navigateSub('alerts')}
                className="text-left bg-white border border-slate-200 hover:border-amber-500 rounded-lg p-5 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{t('quality.overview.cardAlertsTitle')}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{t('quality.overview.cardAlertsSub')}</div>
                  </div>
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                </div>
                <div className="flex items-baseline justify-between border-t border-slate-100 pt-3">
                  <span className="text-2xl font-bold tabular-nums text-amber-700">{openAlertsCount}</span>
                  <span className="text-xs text-slate-500">{t('quality.overview.cardAlertsBadge')}</span>
                </div>
              </button>
            </div>

            {/* Active Checks & Lot Quarantine Shortcut */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                      {t('quality.overview.recentTitle')}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateSub('checks')}
                    className="text-xs font-semibold hover:underline"
                    style={{ color: accentColor }}
                  >
                    {t('quality.overview.viewAll', { n: quality.checks.length })} &rarr;
                  </button>
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-4">{t('quality.common.reference')}</th>
                      <th className="py-2.5 px-4">{t('quality.overview.colProductDoc')}</th>
                      <th className="py-2.5 px-4">{t('quality.common.operation')}</th>
                      <th className="py-2.5 px-4">{t('common.status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={5} cols={4} />
                    ) : quality.checks.slice(0, 6).map((chk) => {
                      const prod = productMap.get(chk.productId);
                      const st = CHECK_STATE_META[chk.state] || CHECK_STATE_META.todo;
                      return (
                        <tr
                          key={chk.id}
                          onClick={() => {
                            onChangeSubMenu('checks');
                            openCheckSheet(chk);
                          }}
                          className="hover:bg-slate-50 cursor-pointer"
                        >
                          <td className="py-2.5 px-4 font-semibold text-slate-900 tabular-nums">
                            {chk.reference}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-800">{prod?.name || '-'}</div>
                            <div className="text-[11px] text-slate-500">
                              {chk.sourceDoc} · {chk.title}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">
                            {OP_LABEL_KEYS[chk.operationType] ? t(OP_LABEL_KEYS[chk.operationType]) : chk.operationType}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className={`px-2 py-0.5 text-[11px] font-semibold border rounded ${st.cls}`}>
                              {t(st.labelKey)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {quality.checks.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-500">
                          {t('quality.overview.emptyChecks')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between space-y-4">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700 mb-3">
                    {t('quality.overview.summaryTitle')}
                  </h2>
                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                      <span className="text-slate-600">{t('quality.overview.sumActiveQcp')}</span>
                      <span className="font-bold tabular-nums text-slate-900">
                        {quality.controlPoints.filter((q) => q.isActive).length}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                      <span className="text-slate-600">{t('quality.overview.sumPassed')}</span>
                      <span className="font-bold tabular-nums text-emerald-700">
                        {quality.checks.filter((c) => c.state === 'passed').length}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                      <span className="text-slate-600">{t('quality.overview.sumFailed')}</span>
                      <span className="font-bold tabular-nums text-rose-700">
                        {quality.checks.filter((c) => c.state === 'failed').length}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <span className="text-slate-600">{t('quality.overview.sumQuarantineLots')}</span>
                      <span className="font-bold tabular-nums text-amber-700">
                        {
                          data.stockLots.filter(
                            (l) => l.qcStatus === 'quarantine' || l.qcStatus === 'rejected'
                          ).length
                        }
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-2 space-y-2">
                  <button
                    type="button"
                    onClick={() => navigateSub('lot_qc')}
                    className="w-full py-2 px-3 border border-slate-300 bg-white hover:bg-slate-50 rounded text-xs font-semibold text-slate-700"
                  >
                    {t('quality.overview.btnManageLots')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onJumpToApp('manufacturing')}
                    className="w-full py-2 px-3 bg-slate-100 hover:bg-slate-200 rounded text-xs font-medium text-slate-700"
                  >
                    {t('quality.overview.btnOpenMfg')} &rarr;
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2. CONTROL POINTS (QCP List & Form Sheet)                             */}
      {/* ===================================================================== */}
      {subMenu === 'control_points' && (
        <div className="flex-1 flex flex-col">
          {editingQcp ? (
            <div className="flex-1 flex flex-col">
              <div className="bg-white border-b border-slate-200 px-6 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingQcp(null);
                      setConfirmDeleteQcpId(null);
                    }}
                    className="font-semibold hover:underline inline-flex items-center gap-1"
                    style={{ color: accentColor }}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> {t('quality.qcp.title')}
                  </button>
                  <span className="text-slate-400">/</span>
                  <span className="font-semibold text-slate-800">
                    {editingQcp.code || t('quality.common.new')}
                  </span>
                </div>

                {editingQcp.id && (
                  <div className="flex items-center gap-2">
                    {confirmDeleteQcpId === editingQcp.id ? (
                      <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded text-xs">
                        <span className="text-rose-800 font-medium">{t('quality.qcp.confirmDelete')}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteControlPoint(editingQcp.id!);
                            setEditingQcp(null);
                            setConfirmDeleteQcpId(null);
                          }}
                          className="px-2 py-0.5 bg-rose-700 text-white rounded font-semibold"
                        >
                          {t('common.yes')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteQcpId(null)}
                          className="px-2 py-0.5 bg-white border border-slate-300 rounded text-slate-700"
                        >
                          {t('common.cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteQcpId(editingQcp.id!)}
                        className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-rose-50 text-rose-700 rounded text-xs font-medium inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> {t('common.delete')}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="p-6 max-w-4xl w-full mx-auto">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (editingQcp.id) {
                      await onUpdateControlPoint(editingQcp.id, editingQcp);
                    } else {
                      await onCreateControlPoint(editingQcp);
                    }
                    setEditingQcp(null);
                  }}
                  className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                    <div className="flex-1 min-w-[260px]">
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                        {t('quality.qcp.fieldTitle')}
                      </label>
                      <input
                        required
                        type="text"
                        value={editingQcp.title || ''}
                        onChange={(e) => setEditingQcp({ ...editingQcp, title: e.target.value })}
                        placeholder={t('quality.qcp.titlePlaceholder')}
                        className="w-full text-base font-bold text-slate-900 border-b border-slate-300 focus:border-[#2E7D32] focus:outline-none pb-1"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer pt-4">
                      <input
                        type="checkbox"
                        checked={editingQcp.isActive ?? true}
                        onChange={(e) =>
                          setEditingQcp({ ...editingQcp, isActive: e.target.checked })
                        }
                        className="accent-[#2E7D32]"
                      />
                      <span className="font-semibold text-slate-700">{t('quality.qcp.activeLabel')}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">{t('quality.common.operation')}</label>
                      <select
                        value={editingQcp.operationType || 'manufacturing'}
                        onChange={(e) =>
                          setEditingQcp({ ...editingQcp, operationType: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                      >
                        <option value="receipts">{t('quality.qcp.opReceiptsOpt')}</option>
                        <option value="manufacturing">{t('quality.qcp.opMfgOpt')}</option>
                        <option value="deliveries">{t('quality.qcp.opDeliveryOpt')}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">{t('quality.common.product')}</label>
                      <OdooMany2One<LookupProductItem>
                        entity="products"
                        source="quality"
                        value={editingQcp.productId ?? null}
                        selectedLabel={(() => {
                          if (!editingQcp.productId) return undefined;
                          const p = productMap.get(editingQcp.productId);
                          return p ? `[${p.sku}] ${p.name}` : undefined;
                        })()}
                        allowClear
                        placeholder={t('quality.qcp.allProductsOpt')}
                        getLabel={(p) => `[${p.sku}] ${p.name}`}
                        getSublabel={(p) => p.uom || undefined}
                        onChange={(id) =>
                          setEditingQcp({
                            ...editingQcp,
                            productId: id ?? null,
                          })
                        }
                        inputClassName="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {t('quality.qcp.fieldTestType')}
                      </label>
                      <select
                        value={editingQcp.testType || 'pass_fail'}
                        onChange={(e) =>
                          setEditingQcp({ ...editingQcp, testType: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                      >
                        <option value="pass_fail">{t('quality.qcp.testPassFailOpt')}</option>
                        <option value="measure">{t('quality.qcp.testMeasureOpt')}</option>
                        <option value="instructions">{t('quality.qcp.testInstrOpt')}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {t('quality.common.qualityTeam')}
                      </label>
                      <select
                        value={editingQcp.teamName || ''}
                        onChange={(e) =>
                          setEditingQcp({ ...editingQcp, teamName: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                      >
                        {quality.config.teams.map((tm) => (
                          <option key={tm.id} value={tm.name}>
                            {tm.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {editingQcp.testType === 'measure' && (
                    <div className="bg-slate-50 border border-slate-200 rounded p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {t('quality.qcp.toleranceMin')}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={editingQcp.toleranceMin ?? ''}
                          onChange={(e) =>
                            setEditingQcp({
                              ...editingQcp,
                              toleranceMin: e.target.value === '' ? null : Number(e.target.value),
                            })
                          }
                          placeholder="3.0"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {t('quality.qcp.toleranceMax')}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={editingQcp.toleranceMax ?? ''}
                          onChange={(e) =>
                            setEditingQcp({
                              ...editingQcp,
                              toleranceMax: e.target.value === '' ? null : Number(e.target.value),
                            })
                          }
                          placeholder="10.0"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">{t('quality.common.uom')}</label>
                        <input
                          type="text"
                          value={editingQcp.uom || '%'}
                          onChange={(e) => setEditingQcp({ ...editingQcp, uom: e.target.value })}
                          placeholder="%, pH, gram, mg/kg"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t('quality.qcp.fieldInstructions')}
                    </label>
                    <textarea
                      rows={4}
                      value={editingQcp.instructions || ''}
                      onChange={(e) =>
                        setEditingQcp({ ...editingQcp, instructions: e.target.value })
                      }
                      placeholder={t('quality.qcp.instructionsPlaceholder')}
                      className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setEditingQcp(null)}
                      className="px-4 py-2 border border-slate-300 rounded text-slate-700 bg-white"
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={busyId === 'save-qcp'}
                      className="px-4 py-2 rounded text-white font-semibold"
                      style={{ backgroundColor: accentColor }}
                    >
                      {busyId === 'save-qcp' ? t('common.saving') : t('quality.qcp.btnSave')}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col">
              <div className="erp-sticky-controlbar border-b border-slate-200 dark:border-slate-700 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingQcp({
                        title: '',
                        operationType: 'manufacturing',
                        testType: 'pass_fail',
                        teamName: quality.config.teams[0]?.name || 'Tim QA / QC CPOBAB',
                        uom: '%',
                        frequencyType: 'all',
                        frequencyPct: 100,
                        instructions: '',
                        isActive: true,
                      })
                    }
                    className="px-3 py-1.5 text-xs font-semibold text-white rounded flex items-center gap-1.5"
                    style={{ backgroundColor: accentColor }}
                  >
                    <Plus className="w-3.5 h-3.5" /> {t('quality.common.new')}
                  </button>
                  <span className="text-sm font-semibold text-slate-800">
                    {t('quality.qcp.listTitle')}
                  </span>
                </div>

                <OdooSearchBar
                  storageKey="shi_quality_qcp"
                  accentColor={accentColor}
                  search={search}
                  onSearchChange={setSearch}
                  placeholder={t('quality.qcp.searchPlaceholder')}
                  filterSections={[
                    [
                      { key: 'receipts', label: t('quality.qcp.filterOpReceipts') },
                      { key: 'manufacturing', label: t('quality.qcp.filterOpMfg') },
                      { key: 'deliveries', label: t('quality.qcp.filterOpDeliveries') },
                    ],
                    [
                      { key: 'pass_fail', label: t('quality.qcp.filterTypePassFail') },
                      { key: 'measure', label: t('quality.qcp.filterTypeMeasure') },
                      { key: 'instructions', label: t('quality.qcp.filterTypeInstr') },
                    ],
                    [
                      { key: 'active', label: t('common.active') },
                      { key: 'inactive', label: t('quality.qcp.inactive') },
                    ],
                  ]}
                  activeFilters={activeFilters}
                  onToggleFilter={toggleFilter}
                  customFilterFields={[
                    { key: 'title', label: t('quality.qcp.customTitle') },
                    { key: 'product', label: t('quality.common.product') },
                    { key: 'team', label: t('quality.common.qualityTeam') },
                  ]}
                  customFilters={customFilters}
                  onAddCustomFilter={addCustomFilter}
                  onRemoveCustomFilter={removeCustomFilter}
                  groupOptions={[
                    { key: 'operationType', label: t('quality.common.opType') },
                    { key: 'testType', label: t('quality.common.testType') },
                    { key: 'teamName', label: t('quality.common.qualityTeam') },
                  ]}
                  groupBy={groupBy}
                  onChangeGroupBy={setGroupBy}
                  onApplyAll={(n) => {
                    setActiveFilters(n.filters);
                    setGroupBy(n.groupBy);
                    setSearch(n.query);
                  }}
                />
              </div>

              <div className="bg-white dark:bg-slate-900/80 flex-1 erp-table-scroll max-h-[calc(100vh-195px)]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="erp-sticky-thead">
                    <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      <th className="py-2.5 px-4">{t('quality.common.reference')}</th>
                      <th className="py-2.5 px-4">{t('quality.qcp.colTitle')}</th>
                      <th className="py-2.5 px-4">{t('quality.common.product')}</th>
                      <th className="py-2.5 px-4">{t('quality.common.operation')}</th>
                      <th className="py-2.5 px-4">{t('quality.common.testType')}</th>
                      <th className="py-2.5 px-4">{t('quality.common.team')}</th>
                      <th className="py-2.5 px-4">{t('common.status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={5} cols={7} />
                    ) : (
                    <>
                    {filteredQcps.map((qcp) => {
                      const prod = qcp.productId ? productMap.get(qcp.productId) : null;
                      return (
                        <tr
                          key={qcp.id}
                          onClick={() => setEditingQcp(qcp)}
                          className="hover:bg-slate-50 cursor-pointer"
                        >
                          <td className="py-3 px-4 font-semibold text-slate-900 tabular-nums">
                            {qcp.code}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-800">{qcp.title}</td>
                          <td className="py-3 px-4 text-slate-600">
                            {prod ? prod.name : t('quality.qcp.allProducts')}
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            {OP_LABEL_KEYS[qcp.operationType] ? t(OP_LABEL_KEYS[qcp.operationType]) : qcp.operationType}
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            {TEST_LABEL_KEYS[qcp.testType] ? t(TEST_LABEL_KEYS[qcp.testType]) : qcp.testType}
                            {qcp.testType === 'measure' &&
                              qcp.toleranceMin !== null &&
                              qcp.toleranceMax !== null && (
                                <span className="text-slate-500 ml-1 tabular-nums">
                                  ({qcp.toleranceMin}–{qcp.toleranceMax} {qcp.uom})
                                </span>
                              )}
                          </td>
                          <td className="py-3 px-4 text-slate-600">{qcp.teamName}</td>
                          <td className="py-3 px-4">
                            <span
                              className={`text-[11px] font-semibold ${
                                qcp.isActive ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {qcp.isActive ? t('common.active') : t('quality.qcp.inactive')}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {!isLoading && filteredQcps.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500">
                          {t('quality.qcp.empty')}
                        </td>
                      </tr>
                    )}
                    </>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 3. QUALITY CHECKS (List + Kanban + Inspection Form Sheet)             */}
      {/* ===================================================================== */}
      {subMenu === 'checks' && (
        <div className="flex-1 flex flex-col">
          {selectedCheck ? (
            <div className="flex-1 flex flex-col">
              <div className="bg-white border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedCheckId(null)}
                    className="font-semibold hover:underline inline-flex items-center gap-1"
                    style={{ color: accentColor }}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> {t('quality.checks.title')}
                  </button>
                  <span className="text-slate-400">/</span>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {selectedCheck.reference}
                  </span>
                </div>

                {/* Odoo Statusbar */}
                <div className="flex items-center text-[11px] font-semibold">
                  {(['todo', 'passed', 'failed'] as const).map((stKey) => {
                    const active = selectedCheck.state === stKey;
                    const label = t(CHECK_STATE_META[stKey].labelKey);
                    return (
                      <span
                        key={stKey}
                        className={`px-3 py-1 border -ml-px first:ml-0 first:rounded-l last:rounded-r ${
                          active
                            ? stKey === 'passed'
                              ? 'bg-emerald-700 text-white border-emerald-700 z-10'
                              : stKey === 'failed'
                                ? 'bg-rose-700 text-white border-rose-700 z-10'
                                : 'bg-amber-600 text-white border-amber-600 z-10'
                            : 'bg-slate-50 text-slate-500 border-slate-200'
                        }`}
                      >
                        {label}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons Bar */}
              <div className="bg-slate-50 border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === `eval-qc-${selectedCheck.id}`}
                    onClick={() =>
                      onEvaluateCheck(selectedCheck.id, {
                        outcome: 'passed',
                        measureValue:
                          selectedCheck.testType === 'measure' && evalMeasureInput !== ''
                            ? Number(evalMeasureInput)
                            : undefined,
                        notes: evalNotesInput,
                      })
                    }
                    className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                  >
                    {busyId === `eval-qc-${selectedCheck.id}` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {busyId === `eval-qc-${selectedCheck.id}` ? t('common.processing') : t('quality.checks.btnPass')}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busyId === `eval-qc-${selectedCheck.id}`}
                    onClick={() =>
                      onEvaluateCheck(selectedCheck.id, {
                        outcome: 'failed',
                        measureValue:
                          selectedCheck.testType === 'measure' && evalMeasureInput !== ''
                            ? Number(evalMeasureInput)
                            : undefined,
                        notes: evalNotesInput,
                      })
                    }
                    className="px-3.5 py-1.5 bg-rose-700 hover:bg-rose-800 text-white font-semibold rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                  >
                    {busyId === `eval-qc-${selectedCheck.id}` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {busyId === `eval-qc-${selectedCheck.id}` ? t('common.processing') : t('quality.checks.btnFail')}
                    </span>
                  </button>

                  {selectedCheck.state !== 'todo' && (
                    <button
                      type="button"
                      disabled={busyId === `eval-qc-${selectedCheck.id}`}
                      onClick={() =>
                        onEvaluateCheck(selectedCheck.id, {
                          outcome: 'todo',
                          notes: evalNotesInput,
                        })
                      }
                      className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-medium rounded inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      {busyId === `eval-qc-${selectedCheck.id}` && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      <span>{t('quality.checks.btnResetTodo')}</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openCreateAlertFromCheck(selectedCheck)}
                  className="px-3 py-1.5 bg-white border border-amber-300 text-amber-800 hover:bg-amber-50 font-semibold rounded inline-flex items-center gap-1.5"
                >
                  <AlertTriangle className="w-3.5 h-3.5" /> {t('quality.checks.btnCreateAlert')}
                </button>
              </div>

              <div className="p-6 max-w-4xl w-full mx-auto">
                <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 text-xs">
                  <div className="border-b border-slate-100 pb-4">
                    <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">
                      {selectedCheck.reference} ·{' '}
                      {OP_LABEL_KEYS[selectedCheck.operationType]
                        ? t(OP_LABEL_KEYS[selectedCheck.operationType])
                        : selectedCheck.operationType}
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                      {selectedCheck.title}
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2.5">
                      <div className="flex justify-between border-b border-slate-100 pb-1.5">
                        <span className="text-slate-500">{t('quality.common.product')}</span>
                        <span className="font-semibold text-slate-900">
                          {productMap.get(selectedCheck.productId)?.name || '-'}
                        </span>
                      </div>
                      <div className="flex justify-between border-b border-slate-100 pb-1.5">
                        <span className="text-slate-500">{t('quality.checks.fieldLot')}</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {selectedCheck.lotId
                            ? lotMap.get(selectedCheck.lotId)?.lotNumber || '-'
                            : '-'}
                        </span>
                      </div>
                      <div className="flex justify-between border-b border-slate-100 pb-1.5">
                        <span className="text-slate-500">{t('quality.checks.fieldSourceDoc')}</span>
                        <span className="font-mono font-semibold text-[#017E84]">
                          {selectedCheck.sourceDoc}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex justify-between border-b border-slate-100 pb-1.5">
                        <span className="text-slate-500">{t('quality.common.qualityTeam')}</span>
                        <span className="font-medium text-slate-800">{selectedCheck.teamName}</span>
                      </div>
                      <div className="flex justify-between border-b border-slate-100 pb-1.5">
                        <span className="text-slate-500">{t('quality.checks.fieldResponsible')}</span>
                        <span className="font-medium text-slate-800">
                          {selectedCheck.responsible}
                        </span>
                      </div>
                      <div className="flex justify-between border-b border-slate-100 pb-1.5">
                        <span className="text-slate-500">{t('quality.checks.fieldCheckedAt')}</span>
                        <span className="tabular-nums text-slate-800">
                          {selectedCheck.checkedAt || t('quality.checks.notCheckedYet')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {selectedCheck.testType === 'measure' && (
                    <div className="bg-slate-50 border border-slate-200 rounded p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">
                          {t('quality.checks.measureHeading', { uom: selectedCheck.uom })}
                        </span>
                        {selectedCheck.toleranceMin !== null &&
                          selectedCheck.toleranceMax !== null && (
                            <span className="text-[11px] text-slate-600 tabular-nums">
                              {t('quality.checks.toleranceRange', {
                                min: selectedCheck.toleranceMin,
                                max: selectedCheck.toleranceMax,
                                uom: selectedCheck.uom,
                              })}
                            </span>
                          )}
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="number"
                          step="0.01"
                          value={evalMeasureInput}
                          onChange={(e) => setEvalMeasureInput(e.target.value)}
                          placeholder={t('quality.checks.measurePlaceholder')}
                          className="w-48 px-3 py-1.5 border border-slate-300 rounded bg-white tabular-nums font-semibold"
                        />
                        <span className="text-slate-600 font-medium">{selectedCheck.uom}</span>
                        {evalMeasureInput !== '' &&
                          selectedCheck.toleranceMin !== null &&
                          selectedCheck.toleranceMax !== null && (
                            <span
                              className={`text-[11px] font-semibold ${
                                Number(evalMeasureInput) >= selectedCheck.toleranceMin &&
                                Number(evalMeasureInput) <= selectedCheck.toleranceMax
                                  ? 'text-emerald-700'
                                  : 'text-rose-700'
                              }`}
                            >
                              {Number(evalMeasureInput) >= selectedCheck.toleranceMin &&
                              Number(evalMeasureInput) <= selectedCheck.toleranceMax
                                ? t('quality.checks.inTolerance')
                                : t('quality.checks.outOfTolerance')}
                            </span>
                          )}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t('quality.checks.fieldNotes')}
                    </label>
                    <textarea
                      rows={3}
                      value={evalNotesInput}
                      onChange={(e) => setEvalNotesInput(e.target.value)}
                      placeholder={t('quality.checks.notesPlaceholder')}
                      className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : creatingCheck ? (
            <div className="flex-1 flex flex-col">
              <div className="bg-white border-b border-slate-200 px-6 py-2.5 flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setCreatingCheck(false)}
                  className="font-semibold hover:underline inline-flex items-center gap-1"
                  style={{ color: accentColor }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> {t('quality.checks.title')}
                </button>
                <span className="text-slate-400">/</span>
                <span className="font-semibold text-slate-800">{t('quality.common.new')}</span>
              </div>

              <div className="p-6 max-w-3xl w-full mx-auto">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await onCreateCheck({
                      title: newCheckForm.title,
                      controlPointId: newCheckForm.controlPointId
                        ? Number(newCheckForm.controlPointId)
                        : null,
                      productId: Number(newCheckForm.productId),
                      lotId: newCheckForm.lotId ? Number(newCheckForm.lotId) : null,
                      sourceDoc: newCheckForm.sourceDoc || 'Manual QC',
                      operationType: newCheckForm.operationType,
                      testType: newCheckForm.testType,
                      teamName: newCheckForm.teamName,
                      toleranceMin:
                        newCheckForm.toleranceMin !== ''
                          ? Number(newCheckForm.toleranceMin)
                          : null,
                      toleranceMax:
                        newCheckForm.toleranceMax !== ''
                          ? Number(newCheckForm.toleranceMax)
                          : null,
                      uom: newCheckForm.uom,
                      notes: newCheckForm.notes,
                    });
                    setCreatingCheck(false);
                  }}
                  className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 text-xs"
                >
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t('quality.checks.createTitle')}
                    </label>
                    <input
                      required
                      type="text"
                      value={newCheckForm.title}
                      onChange={(e) => setNewCheckForm({ ...newCheckForm, title: e.target.value })}
                      placeholder={t('quality.checks.createTitlePlaceholder')}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {t('quality.checks.createQcp')}
                      </label>
                      <select
                        value={newCheckForm.controlPointId}
                        onChange={(e) => {
                          const qcp = quality.controlPoints.find(
                            (q) => String(q.id) === e.target.value
                          );
                          setNewCheckForm({
                            ...newCheckForm,
                            controlPointId: e.target.value,
                            ...(qcp
                              ? {
                                  title: newCheckForm.title || qcp.title,
                                  operationType: qcp.operationType,
                                  testType: qcp.testType,
                                  teamName: qcp.teamName,
                                  toleranceMin:
                                    qcp.toleranceMin !== null ? String(qcp.toleranceMin) : '',
                                  toleranceMax:
                                    qcp.toleranceMax !== null ? String(qcp.toleranceMax) : '',
                                  uom: qcp.uom,
                                }
                              : {}),
                          });
                        }}
                        className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                      >
                        <option value="">{t('quality.checks.manualNoQcp')}</option>
                        {quality.controlPoints.map((q) => (
                          <option key={q.id} value={q.id}>
                            {q.code} — {q.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">{t('quality.common.product')}</label>
                      <OdooMany2One<LookupProductItem>
                        entity="products"
                        source="quality"
                        value={newCheckForm.productId ? Number(newCheckForm.productId) || null : null}
                        selectedLabel={(() => {
                          if (!newCheckForm.productId) return undefined;
                          const p = productMap.get(Number(newCheckForm.productId));
                          return p ? `[${p.sku}] ${p.name}` : undefined;
                        })()}
                        placeholder={t('quality.common.product')}
                        getLabel={(p) => `[${p.sku}] ${p.name}`}
                        getSublabel={(p) => p.uom || undefined}
                        onChange={(id) =>
                          setNewCheckForm({
                            ...newCheckForm,
                            productId: id ? String(id) : '',
                          })
                        }
                        inputClassName="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {t('quality.checks.createLotOpt')}
                      </label>
                      <OdooMany2One<LookupLotItem>
                        entity="lots"
                        source="quality"
                        value={newCheckForm.lotId ? Number(newCheckForm.lotId) || null : null}
                        selectedLabel={(() => {
                          if (!newCheckForm.lotId) return undefined;
                          const l = data.stockLots.find(
                            (item) => item.id === Number(newCheckForm.lotId)
                          );
                          return l
                            ? `${l.lotNumber} (${productMap.get(l.productId)?.name || ''})`
                            : undefined;
                        })()}
                        allowClear
                        placeholder={t('quality.checks.notSelected')}
                        getLabel={(l) =>
                          `${l.lotNumber} (${productMap.get(l.productId)?.name || l.warehouseLocation})`
                        }
                        getSublabel={(l) => l.warehouseLocation}
                        onChange={(id) =>
                          setNewCheckForm({
                            ...newCheckForm,
                            lotId: id ? String(id) : '',
                          })
                        }
                        inputClassName="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {t('quality.checks.createSourceDoc')}
                      </label>
                      <input
                        type="text"
                        value={newCheckForm.sourceDoc}
                        onChange={(e) =>
                          setNewCheckForm({ ...newCheckForm, sourceDoc: e.target.value })
                        }
                        placeholder={t('quality.checks.sourceDocPlaceholder')}
                        className="w-full px-3 py-2 border border-slate-300 rounded"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">{t('quality.common.operation')}</label>
                      <select
                        value={newCheckForm.operationType}
                        onChange={(e) =>
                          setNewCheckForm({ ...newCheckForm, operationType: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                      >
                        <option value="receipts">{t('quality.op.receipts')}</option>
                        <option value="manufacturing">{t('quality.op.manufacturing')}</option>
                        <option value="deliveries">{t('quality.op.deliveries')}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">{t('quality.common.testType')}</label>
                      <select
                        value={newCheckForm.testType}
                        onChange={(e) =>
                          setNewCheckForm({ ...newCheckForm, testType: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                      >
                        <option value="pass_fail">{t('quality.test.pass_fail')}</option>
                        <option value="measure">{t('quality.test.measure')}</option>
                        <option value="instructions">{t('quality.test.instructions')}</option>
                      </select>
                    </div>
                  </div>

                  {newCheckForm.testType === 'measure' && (
                    <div className="grid grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded p-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {t('quality.qcp.toleranceMin')}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={newCheckForm.toleranceMin}
                          onChange={(e) =>
                            setNewCheckForm({ ...newCheckForm, toleranceMin: e.target.value })
                          }
                          className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {t('quality.qcp.toleranceMax')}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={newCheckForm.toleranceMax}
                          onChange={(e) =>
                            setNewCheckForm({ ...newCheckForm, toleranceMax: e.target.value })
                          }
                          className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">{t('quality.common.uom')}</label>
                        <input
                          type="text"
                          value={newCheckForm.uom}
                          onChange={(e) => setNewCheckForm({ ...newCheckForm, uom: e.target.value })}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setCreatingCheck(false)}
                      className="px-4 py-2 border border-slate-300 rounded bg-white text-slate-700"
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={busyId === 'create-check'}
                      className="px-4 py-2 rounded text-white font-semibold"
                      style={{ backgroundColor: accentColor }}
                    >
                      {busyId === 'create-check' ? t('common.saving') : t('quality.checks.btnCreate')}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col">
              <div className="bg-white border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  {checkViewMode === 'list' && checkSelection.count > 0 ? (
                    <OdooSelectionBar
                      count={checkSelection.count}
                      onClear={checkSelection.clear}
                      menuActions={[
                        {
                          id: 'export',
                          label: t('quality.common.exportXlsxCsv'),
                          icon: <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />,
                          onClick: () => setShowExportModal(true),
                        },
                      ]}
                    />
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setCreatingCheck(true)}
                        className="px-3 py-1.5 text-xs font-semibold text-white rounded flex items-center gap-1.5"
                        style={{ backgroundColor: accentColor }}
                      >
                        <Plus className="w-3.5 h-3.5" /> {t('quality.common.new')}
                      </button>
                      <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t('quality.checks.title')}</span>
                      <button
                        type="button"
                        disabled={busyId === 'sync-qc'}
                        onClick={onSyncChecks}
                        className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                      >
                        <RefreshCw className={`w-3 h-3 ${busyId === 'sync-qc' ? 'animate-spin' : ''}`} />
                        {t('quality.checks.btnSyncShort')}
                      </button>
                    </>
                  )}
                </div>

                <OdooSearchBar
                  storageKey="shi_quality_checks"
                  accentColor={accentColor}
                  search={search}
                  onSearchChange={setSearch}
                  placeholder={t('quality.checks.searchPlaceholder')}
                  filterSections={[
                    [
                      { key: 'todo', label: t('quality.state.todo') },
                      { key: 'passed', label: t('quality.state.passed') },
                      { key: 'failed', label: t('quality.state.failed') },
                    ],
                    [
                      { key: 'receipts', label: t('quality.qcp.filterOpReceipts') },
                      { key: 'manufacturing', label: t('quality.qcp.filterOpMfg') },
                      { key: 'deliveries', label: t('quality.qcp.filterOpDeliveries') },
                    ],
                    [{ key: 'measure', label: t('quality.checks.filterMeasure') }],
                  ]}
                  activeFilters={activeFilters}
                  onToggleFilter={toggleFilter}
                  customFilterFields={[
                    { key: 'sourceDoc', label: t('quality.checks.fieldSourceDoc') },
                    { key: 'product', label: t('quality.common.product') },
                    { key: 'team', label: t('quality.common.qualityTeam') },
                  ]}
                  customFilters={customFilters}
                  onAddCustomFilter={addCustomFilter}
                  onRemoveCustomFilter={removeCustomFilter}
                  groupOptions={[
                    { key: 'state', label: t('common.status') },
                    { key: 'operationType', label: t('quality.common.opType') },
                    { key: 'teamName', label: t('quality.common.qualityTeam') },
                  ]}
                  groupBy={groupBy}
                  onChangeGroupBy={setGroupBy}
                  onApplyAll={(n) => {
                    setActiveFilters(n.filters);
                    setGroupBy(n.groupBy);
                    setSearch(n.query);
                  }}
                />

                <div className="flex items-center border border-slate-300 rounded overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setCheckViewMode('list')}
                    className={`p-1.5 ${checkViewMode === 'list' ? 'bg-slate-100 text-slate-900' : 'bg-white text-slate-500'}`}
                    title={t('quality.common.viewList')}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheckViewMode('kanban')}
                    className={`p-1.5 border-l border-slate-300 ${checkViewMode === 'kanban' ? 'bg-slate-100 text-slate-900' : 'bg-white text-slate-500'}`}
                    title={t('quality.common.viewKanban')}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {checkViewMode === 'list' ? (
                <div className="bg-white dark:bg-slate-900/80 flex-1 erp-table-scroll max-h-[calc(100vh-195px)]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="erp-sticky-thead">
                      <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        <th className="py-2.5 px-3 w-9">
                          <input
                            type="checkbox"
                            checked={checkSelection.isAllOnPage}
                            onChange={checkSelection.togglePage}
                            aria-label={t('quality.checks.selectAllAria')}
                            className="rounded border-slate-300 dark:border-slate-600 accent-[#017E84]"
                          />
                        </th>
                        <th className="py-2.5 px-4">{t('quality.common.reference')}</th>
                        <th className="py-2.5 px-4">{t('quality.checks.colTitleQcp')}</th>
                        <th className="py-2.5 px-4">{t('quality.common.product')}</th>
                        <th className="py-2.5 px-4">{t('quality.checks.colLotBatch')}</th>
                        <th className="py-2.5 px-4">{t('quality.common.document')}</th>
                        <th className="py-2.5 px-4">{t('quality.common.operation')}</th>
                        <th className="py-2.5 px-4">{t('quality.checks.colMeasureResult')}</th>
                        <th className="py-2.5 px-4">{t('common.status')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {isLoading ? (
                        <SkeletonTable bodyOnly rows={6} cols={9} />
                      ) : (
                      <>
                      {filteredChecks.map((chk) => {
                        const prod = productMap.get(chk.productId);
                        const lot = chk.lotId ? lotMap.get(chk.lotId) : null;
                        const st = CHECK_STATE_META[chk.state] || CHECK_STATE_META.todo;
                        const isSelected = checkSelection.isSelected(chk.id);
                        return (
                          <tr
                            key={chk.id}
                            onClick={() => openCheckSheet(chk)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? SELECTED_ROW_CLASS
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => checkSelection.toggle(chk.id)}
                                aria-label={t('quality.checks.selectOneAria', { ref: chk.reference })}
                                className="rounded border-slate-300 dark:border-slate-600 accent-[#017E84]"
                              />
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                              {chk.reference}
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-800">{chk.title}</td>
                            <td className="py-3 px-4 text-slate-700">{prod?.name || '-'}</td>
                            <td className="py-3 px-4 font-mono text-slate-600">
                              {lot ? lot.lotNumber : '-'}
                            </td>
                            <td className="py-3 px-4 font-mono text-[#017E84]">{chk.sourceDoc}</td>
                            <td className="py-3 px-4 text-slate-600">
                              {OP_LABEL_KEYS[chk.operationType]
                                ? t(OP_LABEL_KEYS[chk.operationType])
                                : chk.operationType}
                            </td>
                            <td className="py-3 px-4 tabular-nums text-slate-700">
                              {chk.measureValue !== null ? `${chk.measureValue} ${chk.uom}` : '-'}
                            </td>
                            <td className="py-3 px-4">
                              <span className={`px-2 py-0.5 text-[11px] font-semibold border rounded ${st.cls}`}>
                                {t(st.labelKey)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      {!isLoading && filteredChecks.length === 0 && (
                        <tr>
                          <td colSpan={9} className="py-10 text-center text-slate-500">
                            {t('quality.checks.empty')}
                          </td>
                        </tr>
                      )}
                      </>
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-4 flex-1">
                  {(['todo', 'passed', 'failed'] as const).map((colKey) => {
                    const colChecks = filteredChecks.filter((c) => c.state === colKey);
                    return (
                      <div key={colKey} className="bg-slate-50/90 border border-slate-200 rounded-lg p-3 space-y-2.5">
                        <div className="flex items-center justify-between px-1 pb-1 border-b border-slate-200">
                          <span className="text-xs font-bold text-slate-800">
                            {t(CHECK_STATE_META[colKey].labelKey)}
                          </span>
                          <span className="text-xs font-semibold text-slate-500 tabular-nums">
                            {colChecks.length}
                          </span>
                        </div>
                        {colChecks.map((chk) => (
                          <div
                            key={chk.id}
                            onClick={() => openCheckSheet(chk)}
                            className="bg-white border border-slate-200 hover:border-[#2E7D32] rounded p-3 cursor-pointer space-y-1.5 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900 tabular-nums">
                                {chk.reference}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {OP_LABEL_KEYS[chk.operationType]
                                  ? t(OP_LABEL_KEYS[chk.operationType])
                                  : chk.operationType}
                              </span>
                            </div>
                            <div className="font-semibold text-slate-800 line-clamp-2">
                              {chk.title}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {productMap.get(chk.productId)?.name || '-'} · {chk.sourceDoc}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 4. QUALITY ALERTS (Kanban + List + CAPA Form Sheet)                   */}
      {/* ===================================================================== */}
      {subMenu === 'alerts' && (
        <div className="flex-1 flex flex-col">
          {alertForm && (creatingAlert || selectedAlert) ? (
            <div className="flex-1 flex flex-col">
              <div className="bg-white border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setAlertForm(null);
                      setSelectedAlertId(null);
                      setCreatingAlert(false);
                    }}
                    className="font-semibold hover:underline inline-flex items-center gap-1"
                    style={{ color: accentColor }}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> {t('quality.alerts.title')}
                  </button>
                  <span className="text-slate-400">/</span>
                  <span className="font-semibold text-slate-800">
                    {selectedAlert ? selectedAlert.reference : t('quality.common.new')}
                  </span>
                </div>

                {/* Stage Statusbar */}
                <div className="flex items-center text-[11px] font-semibold">
                  {ALERT_STAGES.map((st) => {
                    const active = alertForm.stage === st.key;
                    return (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => setAlertForm({ ...alertForm, stage: st.key })}
                        className={`px-3 py-1 border -ml-px first:ml-0 first:rounded-l last:rounded-r transition-colors ${
                          active
                            ? 'text-white z-10'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                        style={
                          active
                            ? { backgroundColor: accentColor, borderColor: accentColor }
                            : undefined
                        }
                      >
                        {t(st.labelKey)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-6 max-w-4xl w-full mx-auto">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (selectedAlert) {
                      await onUpdateAlert(selectedAlert.id, alertForm);
                    } else {
                      await onCreateAlert({
                        title: alertForm.title,
                        checkId: alertForm.checkId,
                        productId: alertForm.productId,
                        lotId: alertForm.lotId,
                        sourceDoc: alertForm.sourceDoc,
                        teamName: alertForm.teamName,
                        reason: alertForm.reason,
                        priority: alertForm.priority,
                        tags: alertForm.tags,
                        rootCause: alertForm.rootCause,
                        correctiveAction: alertForm.correctiveAction,
                      });
                    }
                    setAlertForm(null);
                    setSelectedAlertId(null);
                    setCreatingAlert(false);
                  }}
                  className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                    <div className="flex-1 min-w-[260px]">
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                        {t('quality.alerts.fieldTitle')}
                      </label>
                      <input
                        required
                        type="text"
                        value={alertForm.title}
                        onChange={(e) => setAlertForm({ ...alertForm, title: e.target.value })}
                        placeholder={t('quality.alerts.titlePlaceholder')}
                        className="w-full text-base font-bold text-slate-900 border-b border-slate-300 focus:border-[#2E7D32] focus:outline-none pb-1"
                      />
                    </div>

                    <div>
                      <div className="text-[11px] font-semibold text-slate-500 mb-1">{t('quality.alerts.priority')}</div>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3].map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() =>
                              setAlertForm({ ...alertForm, priority: p as 1 | 2 | 3 })
                            }
                            className="p-0.5"
                            title={t('quality.alerts.priorityTitle', { n: p })}
                          >
                            <Star
                              className={`w-4 h-4 ${
                                alertForm.priority >= p
                                  ? 'text-amber-500 fill-amber-400'
                                  : 'text-slate-300'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">{t('quality.common.product')}</label>
                      <OdooMany2One<LookupProductItem>
                        entity="products"
                        source="quality"
                        value={alertForm.productId > 0 ? alertForm.productId : null}
                        selectedLabel={(() => {
                          const p = productMap.get(alertForm.productId);
                          return p ? `[${p.sku}] ${p.name}` : undefined;
                        })()}
                        placeholder={t('quality.common.product')}
                        getLabel={(p) => `[${p.sku}] ${p.name}`}
                        getSublabel={(p) => p.uom || undefined}
                        onChange={(id) =>
                          setAlertForm({ ...alertForm, productId: id ?? 0 })
                        }
                        inputClassName="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {t('quality.alerts.fieldLot')}
                      </label>
                      <div className="flex gap-2">
                        <div className="flex-1 min-w-0">
                          <OdooMany2One<LookupLotItem>
                            entity="lots"
                            source="quality"
                            value={alertForm.lotId ?? null}
                            selectedLabel={(() => {
                              if (!alertForm.lotId) return undefined;
                              const l = data.stockLots.find((item) => item.id === alertForm.lotId);
                              return l
                                ? `${l.lotNumber} (${productMap.get(l.productId)?.name || ''})`
                                : undefined;
                            })()}
                            allowClear
                            placeholder={t('quality.alerts.noLot')}
                            getLabel={(l) =>
                              `${l.lotNumber} (${productMap.get(l.productId)?.name || l.warehouseLocation})`
                            }
                            getSublabel={(l) => l.warehouseLocation}
                            onChange={(id) =>
                              setAlertForm({
                                ...alertForm,
                                lotId: id ?? null,
                              })
                            }
                            inputClassName="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                          />
                        </div>
                        {alertForm.lotId && (
                          <button
                            type="button"
                            onClick={() =>
                              onAdjustLot(alertForm.lotId!, { qcStatus: 'quarantine' })
                            }
                            className="px-2.5 py-1.5 border border-amber-300 bg-amber-50 text-amber-800 rounded font-semibold whitespace-nowrap"
                          >
                            {t('quality.alerts.btnQuarantineLot')}
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {t('quality.common.failureReason')}
                      </label>
                      <select
                        value={alertForm.reason}
                        onChange={(e) => setAlertForm({ ...alertForm, reason: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                      >
                        {quality.config.reasons.map((r) => (
                          <option key={r.id} value={r.name}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {t('quality.alerts.fieldTeam')}
                      </label>
                      <select
                        value={alertForm.teamName}
                        onChange={(e) => setAlertForm({ ...alertForm, teamName: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                      >
                        {quality.config.teams.map((t) => (
                          <option key={t.id} value={t.name}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="font-semibold text-slate-700 mb-1.5">{t('quality.alerts.fieldTags')}</div>
                    <div className="flex flex-wrap gap-2">
                      {quality.config.tags.map((tg) => {
                        const active = alertForm.tags.includes(tg.name);
                        return (
                          <button
                            key={tg.id}
                            type="button"
                            onClick={() =>
                              setAlertForm({
                                ...alertForm,
                                tags: active
                                  ? alertForm.tags.filter((x) => x !== tg.name)
                                  : [...alertForm.tags, tg.name],
                              })
                            }
                            className={`px-2.5 py-1 rounded border text-[11px] font-medium transition-colors ${
                              active
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {tg.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {t('quality.alerts.fieldRootCause')}
                      </label>
                      <textarea
                        rows={4}
                        value={alertForm.rootCause}
                        onChange={(e) =>
                          setAlertForm({ ...alertForm, rootCause: e.target.value })
                        }
                        placeholder={t('quality.alerts.rootCausePlaceholder')}
                        className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {t('quality.alerts.fieldCapa')}
                      </label>
                      <textarea
                        rows={4}
                        value={alertForm.correctiveAction}
                        onChange={(e) =>
                          setAlertForm({ ...alertForm, correctiveAction: e.target.value })
                        }
                        placeholder={t('quality.alerts.capaPlaceholder')}
                        className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setAlertForm(null);
                        setSelectedAlertId(null);
                        setCreatingAlert(false);
                      }}
                      className="px-4 py-2 border border-slate-300 rounded bg-white text-slate-700"
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={busyId === 'save-alert'}
                      className="px-4 py-2 rounded text-white font-semibold"
                      style={{ backgroundColor: accentColor }}
                    >
                      {busyId === 'save-alert' ? t('common.saving') : t('quality.alerts.btnSave')}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col">
              <div className="bg-white border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openCreateAlertFromCheck(undefined)}
                    className="px-3 py-1.5 text-xs font-semibold text-white rounded flex items-center gap-1.5"
                    style={{ backgroundColor: accentColor }}
                  >
                    <Plus className="w-3.5 h-3.5" /> {t('quality.common.new')}
                  </button>
                  <span className="text-sm font-semibold text-slate-800">
                    {t('quality.alerts.titleCapa')}
                  </span>
                </div>

                <OdooSearchBar
                  storageKey="shi_quality_alerts"
                  accentColor={accentColor}
                  search={search}
                  onSearchChange={setSearch}
                  placeholder={t('quality.alerts.searchPlaceholder')}
                  filterSections={[
                    [
                      { key: 'new', label: t('quality.alertStage.new') },
                      { key: 'confirmed', label: t('quality.alertStage.confirmed') },
                      { key: 'progress', label: t('quality.alertStage.progress') },
                      { key: 'solved', label: t('quality.alertStage.solved') },
                    ],
                    [{ key: 'high_priority', label: t('quality.alerts.filterHighPriority') }],
                  ]}
                  activeFilters={activeFilters}
                  onToggleFilter={toggleFilter}
                  customFilterFields={[
                    { key: 'reason', label: t('quality.common.failureReason') },
                    { key: 'product', label: t('quality.common.product') },
                  ]}
                  customFilters={customFilters}
                  onAddCustomFilter={addCustomFilter}
                  onRemoveCustomFilter={removeCustomFilter}
                  groupOptions={[
                    { key: 'stage', label: t('quality.alerts.groupStage') },
                    { key: 'priority', label: t('quality.alerts.priority') },
                    { key: 'teamName', label: t('quality.common.team') },
                  ]}
                  groupBy={groupBy}
                  onChangeGroupBy={setGroupBy}
                  onApplyAll={(n) => {
                    setActiveFilters(n.filters);
                    setGroupBy(n.groupBy);
                    setSearch(n.query);
                  }}
                />

                <div className="flex items-center border border-slate-300 rounded overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setAlertViewMode('kanban')}
                    className={`p-1.5 ${alertViewMode === 'kanban' ? 'bg-slate-100 text-slate-900' : 'bg-white text-slate-500'}`}
                    title="Kanban"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlertViewMode('list')}
                    className={`p-1.5 border-l border-slate-300 ${alertViewMode === 'list' ? 'bg-slate-100 text-slate-900' : 'bg-white text-slate-500'}`}
                    title={t('quality.common.list')}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {alertViewMode === 'kanban' ? (
                <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 flex-1">
                  {ALERT_STAGES.map((st, stIdx) => {
                    const colAlerts = filteredAlerts.filter((a) => a.stage === st.key);
                    const nextStage = ALERT_STAGES[stIdx + 1];
                    return (
                      <div
                        key={st.key}
                        className="bg-slate-50/90 border border-slate-200 rounded-lg p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between px-1 pb-1.5 border-b border-slate-200">
                          <span className="text-xs font-bold text-slate-800">{t(st.labelKey)}</span>
                          <span className="text-xs font-semibold text-slate-500 tabular-nums">
                            {colAlerts.length}
                          </span>
                        </div>
                        {colAlerts.map((al) => (
                          <div
                            key={al.id}
                            onClick={() => openAlertSheet(al)}
                            className="bg-white border border-slate-200 hover:border-[#2E7D32] rounded p-3 cursor-pointer space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900 tabular-nums">
                                {al.reference}
                              </span>
                              <div className="flex items-center gap-0.5">
                                {[1, 2, 3].map((s) => (
                                  <Star
                                    key={s}
                                    className={`w-3 h-3 ${
                                      al.priority >= s
                                        ? 'text-amber-500 fill-amber-400'
                                        : 'text-slate-200'
                                    }`}
                                  />
                                ))}
                              </div>
                            </div>
                            <div className="font-semibold text-slate-800">{al.title}</div>
                            <div className="text-[11px] text-slate-500">
                              {productMap.get(al.productId)?.name || '-'} · {al.sourceDoc}
                            </div>
                            {al.tags.length > 0 && (
                              <div className="text-[11px] text-slate-600">
                                {al.tags.join(' · ')}
                              </div>
                            )}
                            {nextStage && (
                              <div className="pt-1 border-t border-slate-100 flex justify-end">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onUpdateAlert(al.id, { stage: nextStage.key });
                                  }}
                                  className="text-[11px] font-semibold hover:underline"
                                  style={{ color: accentColor }}
                                >
                                  &rarr; {t(nextStage.labelKey)}
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                        {colAlerts.length === 0 && (
                          <div className="py-6 text-center text-[11px] text-slate-400">
                            {t('quality.alerts.emptyCol')}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-900/80 flex-1 erp-table-scroll max-h-[calc(100vh-195px)]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="erp-sticky-thead">
                      <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        <th className="py-2.5 px-4">{t('quality.common.reference')}</th>
                        <th className="py-2.5 px-4">{t('quality.alerts.colTitle')}</th>
                        <th className="py-2.5 px-4">{t('quality.common.product')}</th>
                        <th className="py-2.5 px-4">{t('quality.common.reason')}</th>
                        <th className="py-2.5 px-4">{t('quality.common.team')}</th>
                        <th className="py-2.5 px-4">{t('quality.alerts.groupStage')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {isLoading ? (
                        <SkeletonTable bodyOnly rows={5} cols={6} />
                      ) : filteredAlerts.map((al) => (
                        <tr
                          key={al.id}
                          onClick={() => openAlertSheet(al)}
                          className="hover:bg-slate-50 cursor-pointer"
                        >
                          <td className="py-3 px-4 font-semibold text-slate-900 tabular-nums">
                            {al.reference}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-800">{al.title}</td>
                          <td className="py-3 px-4 text-slate-700">
                            {productMap.get(al.productId)?.name || '-'}
                          </td>
                          <td className="py-3 px-4 text-slate-600">{al.reason}</td>
                          <td className="py-3 px-4 text-slate-600">{al.teamName}</td>
                          <td className="py-3 px-4 font-semibold text-slate-800">
                            {(() => {
                              const found = ALERT_STAGES.find((s) => s.key === al.stage);
                              return found ? t(found.labelKey) : al.stage;
                            })()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 5. LOT QC & KARANTINA                                                 */}
      {/* ===================================================================== */}
      {subMenu === 'lot_qc' && (
        <div className="flex-1 flex flex-col">
          <div className="erp-sticky-controlbar border-b border-slate-200 dark:border-slate-700 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#2E7D32]" />
              <span className="text-sm font-semibold text-slate-800">
                {t('quality.lotQc.title')}
              </span>
            </div>

            <OdooSearchBar
              storageKey="shi_quality_lots"
              accentColor={accentColor}
              search={search}
              onSearchChange={setSearch}
              placeholder={t('quality.lotQc.searchPlaceholder')}
              filterSections={[
                [
                  { key: 'passed', label: t('quality.lotQc.passed') },
                  { key: 'quarantine', label: t('quality.lotQc.quarantine') },
                  { key: 'rejected', label: t('quality.lotQc.rejected') },
                  { key: 'pending', label: t('quality.lotQc.pending') },
                ],
              ]}
              activeFilters={activeFilters}
              onToggleFilter={toggleFilter}
              customFilterFields={[]}
              customFilters={customFilters}
              onAddCustomFilter={addCustomFilter}
              onRemoveCustomFilter={removeCustomFilter}
              groupOptions={[]}
              groupBy=""
              onChangeGroupBy={() => {}}
            />
          </div>

          <div className="bg-white dark:bg-slate-900/80 flex-1 erp-table-scroll max-h-[calc(100vh-195px)]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="erp-sticky-thead">
                <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  <th className="py-2.5 px-4">{t('quality.lotQc.colLotNumber')}</th>
                  <th className="py-2.5 px-4">{t('quality.common.product')}</th>
                  <th className="py-2.5 px-4">{t('quality.lotQc.colOwnership')}</th>
                  <th className="py-2.5 px-4">{t('quality.lotQc.colLocation')}</th>
                  <th className="py-2.5 px-4 text-right">{t('quality.lotQc.colStock')}</th>
                  <th className="py-2.5 px-4">{t('quality.lotQc.colExpiry')}</th>
                  <th className="py-2.5 px-4">{t('quality.lotQc.colQcStatus')}</th>
                  <th className="py-2.5 px-4 text-right">{t('quality.lotQc.colDecision')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <SkeletonTable bodyOnly rows={6} cols={8} />
                ) : (
                <>
                {filteredLots.map((lot: StockLot) => {
                  const prod = productMap.get(lot.productId);
                  const owner = lot.ownerPartnerId
                    ? partnerMap.get(lot.ownerPartnerId)?.name || t('quality.common.client')
                    : t('quality.common.factoryShi');
                  const qcMeta = LOT_QC_META[lot.qcStatus] || LOT_QC_META.pending;
                  return (
                    <tr key={lot.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                        {lot.lotNumber}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">
                        {prod?.name || '-'}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{owner}</td>
                      <td className="py-3 px-4 text-slate-600">{lot.warehouseLocation}</td>
                      <td className="py-3 px-4 text-right tabular-nums font-medium text-slate-800">
                        {formatQty(lot.qtyOnHand)} {prod?.uom || ''}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-slate-600">
                        {lot.expiryDate ? formatDate(lot.expiryDate) : '-'}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 text-[11px] font-semibold border rounded ${qcMeta.cls}`}>
                          {t(qcMeta.labelKey)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busyId === `adj-lot-${lot.id}` || lot.qcStatus === 'passed'}
                          onClick={() => onAdjustLot(lot.id, { qcStatus: 'passed' })}
                          className="px-2 py-1 border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-40 active:scale-95 transition-transform"
                        >
                          {busyId === `adj-lot-${lot.id}` && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          <span>{t('quality.lotQc.btnPass')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === `adj-lot-${lot.id}` || lot.qcStatus === 'quarantine'}
                          onClick={() => onAdjustLot(lot.id, { qcStatus: 'quarantine' })}
                          className="px-2 py-1 border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-40 active:scale-95 transition-transform"
                        >
                          {busyId === `adj-lot-${lot.id}` && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          <span>{t('quality.lotQc.btnQuarantine')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === `adj-lot-${lot.id}` || lot.qcStatus === 'rejected'}
                          onClick={() => onAdjustLot(lot.id, { qcStatus: 'rejected' })}
                          className="px-2 py-1 border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 rounded text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-40 active:scale-95 transition-transform"
                        >
                          {busyId === `adj-lot-${lot.id}` && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          <span>{t('quality.lotQc.btnReject')}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {!isLoading && filteredLots.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500">
                      {t('quality.lotQc.empty')}
                    </td>
                  </tr>
                )}
                </>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 6. REPORTING (Checks & Alerts Analytics + CSV Export)                 */}
      {/* ===================================================================== */}
      {(subMenu === 'report_checks' || subMenu === 'report_alerts') && (
        <div className="p-6 max-w-6xl w-full mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-base font-bold text-slate-900">
                {subMenu === 'report_checks'
                  ? t('quality.report.checksTitle')
                  : t('quality.report.alertsTitle')}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {t('quality.report.subtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowExportModal(true)}
              className="px-3 py-1.5 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 rounded text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> {t('quality.common.exportXlsxCsv')}
            </button>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">
                {t('quality.report.kpiTotalChecks')}
              </div>
              <div className="text-2xl font-bold tabular-nums text-slate-900 mt-1">
                {quality.checks.length}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">
                {t('quality.report.kpiPassRate')}
              </div>
              <div className="text-2xl font-bold tabular-nums text-emerald-700 mt-1">
                {(() => {
                  const done = quality.checks.filter((c) => c.state !== 'todo');
                  if (done.length === 0) return '0%';
                  const passed = done.filter((c) => c.state === 'passed').length;
                  return `${Math.round((passed / done.length) * 100)}%`;
                })()}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">
                {t('quality.report.kpiFailed')}
              </div>
              <div className="text-2xl font-bold tabular-nums text-rose-700 mt-1">
                {quality.checks.filter((c) => c.state === 'failed').length}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">
                {t('quality.report.kpiAlerts')}
              </div>
              <div className="text-2xl font-bold tabular-nums text-amber-700 mt-1">
                {quality.alerts.length}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 text-xs font-bold text-slate-800">
              {subMenu === 'report_checks'
                ? t('quality.report.checksByOp')
                : t('quality.report.alertsByReason')}
            </div>
            {subMenu === 'report_checks' ? (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">{t('quality.common.operation')}</th>
                    <th className="py-2.5 px-4 text-right">{t('quality.state.todo')}</th>
                    <th className="py-2.5 px-4 text-right">{t('quality.state.passed')}</th>
                    <th className="py-2.5 px-4 text-right">{t('quality.state.failed')}</th>
                    <th className="py-2.5 px-4 text-right">{t('common.total')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(['receipts', 'manufacturing', 'deliveries'] as const).map((op) => {
                    const list = quality.checks.filter((c) => c.operationType === op);
                    return (
                      <tr key={op}>
                        <td className="py-3 px-4 font-semibold text-slate-800">{t(OP_LABEL_KEYS[op])}</td>
                        <td className="py-3 px-4 text-right tabular-nums text-amber-700">
                          {list.filter((c) => c.state === 'todo').length}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-emerald-700 font-semibold">
                          {list.filter((c) => c.state === 'passed').length}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-rose-700 font-semibold">
                          {list.filter((c) => c.state === 'failed').length}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-bold text-slate-900">
                          {list.length}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">{t('quality.common.failureReason')}</th>
                    <th className="py-2.5 px-4 text-right">{t('quality.report.colOpen')}</th>
                    <th className="py-2.5 px-4 text-right">{t('quality.alertStage.solved')}</th>
                    <th className="py-2.5 px-4 text-right">{t('common.total')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {Array.from(new Set(quality.alerts.map((a) => a.reason))).map((reason) => {
                    const list = quality.alerts.filter((a) => a.reason === reason);
                    return (
                      <tr key={reason}>
                        <td className="py-3 px-4 font-medium text-slate-800">{reason}</td>
                        <td className="py-3 px-4 text-right tabular-nums text-amber-700 font-semibold">
                          {list.filter((a) => a.stage !== 'solved').length}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-emerald-700">
                          {list.filter((a) => a.stage === 'solved').length}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-bold text-slate-900">
                          {list.length}
                        </td>
                      </tr>
                    );
                  })}
                  {quality.alerts.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-500">
                        {t('quality.report.emptyAlerts')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 7. CONFIGURATION (Teams, Tags, Failure Reasons)                       */}
      {/* ===================================================================== */}
      {(subMenu === 'config_teams' ||
        subMenu === 'config_tags' ||
        subMenu === 'config_reasons') && (
        <div className="p-6 max-w-4xl w-full mx-auto space-y-5 text-xs">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            {[
              { key: 'config_teams', label: t('quality.config.tabTeams') },
              { key: 'config_tags', label: t('quality.config.tabTags') },
              { key: 'config_reasons', label: t('quality.config.tabReasons') },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => onChangeSubMenu(tab.key as QualitySubMenu)}
                className={`px-3 py-1.5 rounded font-semibold ${
                  subMenu === tab.key
                    ? 'text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
                style={subMenu === tab.key ? { backgroundColor: accentColor } : undefined}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {subMenu === 'config_teams' && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newTeam.name.trim()) return;
                  await onSaveConfig({
                    ...quality.config,
                    teams: [
                      ...quality.config.teams,
                      {
                        id: `team-${Date.now()}`,
                        name: newTeam.name.trim(),
                        email: newTeam.email.trim() || 'qc@sentraherbal.co.id',
                        active: true,
                      },
                    ],
                  });
                  setNewTeam({ name: '', email: '' });
                }}
                className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-2"
              >
                <input
                  required
                  type="text"
                  value={newTeam.name}
                  onChange={(e) => setNewTeam({ ...newTeam, name: e.target.value })}
                  placeholder={t('quality.config.newTeamPlaceholder')}
                  className="flex-1 min-w-[200px] px-3 py-1.5 border border-slate-300 rounded bg-white"
                />
                <input
                  type="email"
                  value={newTeam.email}
                  onChange={(e) => setNewTeam({ ...newTeam, email: e.target.value })}
                  placeholder={t('quality.config.emailPlaceholder')}
                  className="w-56 px-3 py-1.5 border border-slate-300 rounded bg-white"
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-white font-semibold rounded inline-flex items-center gap-1"
                  style={{ backgroundColor: accentColor }}
                >
                  <Plus className="w-3.5 h-3.5" /> {t('quality.config.btnAddTeam')}
                </button>
              </form>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">{t('quality.config.colTeamName')}</th>
                    <th className="py-2.5 px-4">Email</th>
                    <th className="py-2.5 px-4 text-right">{t('quality.common.action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {quality.config.teams.map((tm) => (
                    <tr key={tm.id}>
                      <td className="py-2.5 px-4 font-semibold text-slate-800">{tm.name}</td>
                      <td className="py-2.5 px-4 text-slate-600 font-mono">{tm.email}</td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onSaveConfig({
                              ...quality.config,
                              teams: quality.config.teams.filter((t) => t.id !== tm.id),
                            })
                          }
                          className="text-slate-400 hover:text-rose-600"
                          title={t('common.delete')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {subMenu === 'config_tags' && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newTag.name.trim()) return;
                  await onSaveConfig({
                    ...quality.config,
                    tags: [
                      ...quality.config.tags,
                      { id: `tag-${Date.now()}`, name: newTag.name.trim(), color: newTag.color },
                    ],
                  });
                  setNewTag({ name: '', color: '#2E7D32' });
                }}
                className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-2"
              >
                <input
                  required
                  type="text"
                  value={newTag.name}
                  onChange={(e) => setNewTag({ ...newTag, name: e.target.value })}
                  placeholder={t('quality.config.newTagPlaceholder')}
                  className="flex-1 min-w-[200px] px-3 py-1.5 border border-slate-300 rounded bg-white"
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-white font-semibold rounded inline-flex items-center gap-1"
                  style={{ backgroundColor: accentColor }}
                >
                  <Plus className="w-3.5 h-3.5" /> {t('quality.config.btnAddTag')}
                </button>
              </form>
              <div className="divide-y divide-slate-100">
                {quality.config.tags.map((tg) => (
                  <div key={tg.id} className="px-4 py-2.5 flex items-center justify-between">
                    <span className="font-semibold text-slate-800">{tg.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveConfig({
                          ...quality.config,
                          tags: quality.config.tags.filter((x) => x.id !== tg.id),
                        })
                      }
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {subMenu === 'config_reasons' && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newReason.name.trim()) return;
                  await onSaveConfig({
                    ...quality.config,
                    reasons: [
                      ...quality.config.reasons,
                      {
                        id: `rsn-${Date.now()}`,
                        name: newReason.name.trim(),
                        category: newReason.category,
                      },
                    ],
                  });
                  setNewReason({ name: '', category: 'Proses & Lab' });
                }}
                className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-2"
              >
                <input
                  required
                  type="text"
                  value={newReason.name}
                  onChange={(e) => setNewReason({ ...newReason, name: e.target.value })}
                  placeholder={t('quality.config.newReasonPlaceholder')}
                  className="flex-1 min-w-[220px] px-3 py-1.5 border border-slate-300 rounded bg-white"
                />
                <input
                  type="text"
                  value={newReason.category}
                  onChange={(e) => setNewReason({ ...newReason, category: e.target.value })}
                  placeholder={t('quality.common.category')}
                  className="w-44 px-3 py-1.5 border border-slate-300 rounded bg-white"
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-white font-semibold rounded inline-flex items-center gap-1"
                  style={{ backgroundColor: accentColor }}
                >
                  <Check className="w-3.5 h-3.5" /> {t('quality.config.btnAddReason')}
                </button>
              </form>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">{t('quality.common.failureReason')}</th>
                    <th className="py-2.5 px-4">{t('quality.common.category')}</th>
                    <th className="py-2.5 px-4 text-right">{t('quality.common.action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {quality.config.reasons.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-4 font-medium text-slate-800">{r.name}</td>
                      <td className="py-2.5 px-4 text-slate-600">{r.category}</td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onSaveConfig({
                              ...quality.config,
                              reasons: quality.config.reasons.filter((x) => x.id !== r.id),
                            })
                          }
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 8. STEP 5: QC INCOMING (4 KEPUTUSAN) & KONFIRMASI SORTIR GUDANG       */}
      {/* ===================================================================== */}
      {subMenu === 'incoming_qc' && (
        <div className="p-6 max-w-6xl w-full mx-auto space-y-5 text-xs">
          <div className="bg-white border border-slate-200 rounded-lg px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-sm font-bold text-slate-900">
                {t('quality.incoming.title')}
              </h1>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {t('quality.incoming.desc')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onJumpToApp('inventory')}
              className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold"
            >
              {t('quality.incoming.btnViewQuarantine')}
            </button>
          </div>

          {/* Table 1: QC Incoming Inspections */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 font-semibold text-slate-800 flex items-center justify-between">
              <span>{t('quality.incoming.panel1Title', { n: incomingQcList.length })}</span>
              <span className="text-[11px] font-normal text-slate-500">
                {t('quality.incoming.panel1Pending', {
                  n: incomingQcList.filter((q) => q.workflowStatus === 'pending').length,
                })}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">{t('quality.incoming.colQcNo')}</th>
                    <th className="py-2.5 px-4">{t('quality.incoming.colGrPo')}</th>
                    <th className="py-2.5 px-4">{t('quality.incoming.colProductLot')}</th>
                    <th className="py-2.5 px-4">{t('quality.common.owner')}</th>
                    <th className="py-2.5 px-4 text-right">{t('quality.incoming.colQtyInspected')}</th>
                    <th className="py-2.5 px-4">{t('quality.lotQc.colDecision')}</th>
                    <th className="py-2.5 px-4">{t('quality.incoming.colWorkflowStatus')}</th>
                    <th className="py-2.5 px-4 text-right">{t('quality.incoming.colQcAction')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <SkeletonTable bodyOnly rows={5} cols={8} />
                  ) : incomingQcList.map((qc) => {
                    const prod = productMap.get(qc.productId);
                    const gr = qc.grId ? grMap.get(qc.grId) : null;
                    const po = qc.poId ? poMap.get(qc.poId) : null;
                    const lot = qc.lotId ? lotMap.get(qc.lotId) : null;
                    const ownerCo = qc.ownerCompanyId ? companyMap.get(qc.ownerCompanyId) : null;
                    const decMeta = getStateLabel(QC_INCOMING_DECISION_LABEL, qc.decision, language);
                    const wfMeta = getStateLabel(QC_WORKFLOW_STATUS_LABEL, qc.workflowStatus, language);
                    return (
                      <tr key={qc.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                          {qc.inspectionNumber}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-700">
                          <div>{gr?.grNumber || '-'}</div>
                          <div className="text-[11px] text-slate-500">{po?.poNumber || '-'}</div>
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900">
                            {prod?.name || `#${qc.productId}`}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {lot?.lotNumber || '-'} ({lot?.warehouseLocation || 'WH-SHI/Quarantine'})
                          </div>
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 text-[11px] font-medium">
                            {ownerCo?.shortName || 'Trading'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                          {formatQty(qc.qtyInspected)} {prod?.uom}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className={`font-semibold text-[11px] ${decMeta.tone}`}>
                            {decMeta.label}
                          </div>
                          {qc.workflowStatus === 'finalized' ||
                          qc.workflowStatus === 'stock_validated' ? (
                            <div className="text-[11px] text-slate-500 font-mono">
                              OK: {formatQty(qc.qtyPassed)} · NG: {formatQty(qc.qtyRejected)}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-4">
                          <span className={`font-semibold text-[11px] ${wfMeta.tone}`}>
                            {wfMeta.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          {qc.workflowStatus === 'pending' && onDecideQcIncoming ? (
                            <button
                              type="button"
                              onClick={() => {
                                const total = Number(qc.qtyInspected || 0);
                                const half = Number((total / 2).toFixed(2));
                                setDecidingQc(qc);
                                setIncomingDecision('passed_full');
                                setPartialPassedInput(String(half));
                                setPartialRejectedInput(String(Number((total - half).toFixed(2))));
                                setIncomingNotesInput('');
                              }}
                              className="px-3 py-1 rounded text-white text-[11px] font-semibold"
                              style={{ backgroundColor: accentColor }}
                            >
                              {t('quality.incoming.btnDecide')}
                            </button>
                          ) : qc.workflowStatus === 'finalized' ? (
                            <span className="text-[11px] text-emerald-700 font-medium">
                              {t('quality.incoming.awaitingWhVal')}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-500">
                              {wfMeta.label}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {incomingQcList.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        {t('quality.incoming.empty')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Table 2: Sorting Confirmation Queue */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 font-semibold text-slate-800 flex items-center justify-between">
              <span>{t('quality.incoming.panel2Title')}</span>
              <span className="text-[11px] font-normal text-slate-500">
                {t('quality.incoming.panel2Ready', {
                  n: (data.qcSortingRecords || []).filter((s) => s.status === 'sorted_by_warehouse')
                    .length,
                })}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">{t('quality.incoming.colSortNo')}</th>
                    <th className="py-2.5 px-4">{t('quality.common.product')}</th>
                    <th className="py-2.5 px-4 text-right">{t('quality.incoming.colSortQty')}</th>
                    <th className="py-2.5 px-4 text-right">{t('quality.incoming.colResultOk')}</th>
                    <th className="py-2.5 px-4 text-right">{t('quality.incoming.colResultNg')}</th>
                    <th className="py-2.5 px-4">{t('common.status')}</th>
                    <th className="py-2.5 px-4 text-right">{t('quality.incoming.colConfirmQc')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <SkeletonTable bodyOnly rows={5} cols={7} />
                  ) : (data.qcSortingRecords || []).map((sr) => {
                    const prod = productMap.get(sr.productId);
                    const totalSort = Number(sr.qtyToSort || 0);
                    const ov = sortConfirmOverrides[sr.id] || {
                      qtyOk: String(Number(sr.qtyOk || 0)),
                      qtyNg: String(Number(sr.qtyNg || 0)),
                      notes: sr.notes || '',
                    };
                    const validSum =
                      Math.abs(Number(ov.qtyOk || 0) + Number(ov.qtyNg || 0) - totalSort) <= 0.01;
                    return (
                      <tr key={sr.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                          {sr.sortNumber}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          {prod?.name || `#${sr.productId}`}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono">
                          {formatQty(totalSort)} {prod?.uom}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {sr.status === 'sorted_by_warehouse' ? (
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={ov.qtyOk}
                              onChange={(e) => {
                                const okVal = e.target.value;
                                const ngAuto = Math.max(0, totalSort - Number(okVal || 0));
                                setSortConfirmOverrides((prev) => ({
                                  ...prev,
                                  [sr.id]: {
                                    ...ov,
                                    qtyOk: okVal,
                                    qtyNg: Number.isFinite(ngAuto)
                                      ? String(Number(ngAuto.toFixed(3)))
                                      : '0',
                                  },
                                }));
                              }}
                              className="w-24 text-right px-2 py-1 border border-slate-300 rounded font-mono"
                            />
                          ) : (
                            <span className="font-mono font-semibold text-emerald-700">
                              {formatQty(sr.qtyOk)}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {sr.status === 'sorted_by_warehouse' ? (
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={ov.qtyNg}
                              onChange={(e) =>
                                setSortConfirmOverrides((prev) => ({
                                  ...prev,
                                  [sr.id]: { ...ov, qtyNg: e.target.value },
                                }))
                              }
                              className="w-24 text-right px-2 py-1 border border-slate-300 rounded font-mono"
                            />
                          ) : (
                            <span className="font-mono font-semibold text-rose-700">
                              {formatQty(sr.qtyNg)}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-[11px]">
                          {sr.status === 'requested'
                            ? t('quality.incoming.sortRequested')
                            : sr.status === 'sorted_by_warehouse'
                              ? t('quality.incoming.sortReady')
                              : t('quality.incoming.sortLocked')}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {sr.status === 'sorted_by_warehouse' && onConfirmQcSorting ? (
                            <button
                              type="button"
                              disabled={!validSum || busyId === `confirm-sort-${sr.id}`}
                              onClick={() =>
                                onConfirmQcSorting(sr.id, {
                                  qtyOk: Number(ov.qtyOk || 0),
                                  qtyNg: Number(ov.qtyNg || 0),
                                  notes: ov.notes,
                                })
                              }
                              className="px-3 py-1 rounded text-white text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                              style={{ backgroundColor: accentColor }}
                            >
                              {busyId === `confirm-sort-${sr.id}` && (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              )}
                              <span>{t('quality.incoming.btnConfirmSort')}</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {(data.qcSortingRecords || []).length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-400">
                        {t('quality.incoming.emptySort')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Modal: 4 Decisions for QC Incoming */}
          {decidingQc && onDecideQcIncoming && (
            <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
              <div className="bg-white rounded-md shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden text-xs">
                <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {t('quality.incoming.modalTitle', { num: decidingQc.inspectionNumber })}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {productMap.get(decidingQc.productId)?.name} · {t('quality.incoming.modalTotal')}{' '}
                      <strong>
                        {formatQty(decidingQc.qtyInspected)}{' '}
                        {productMap.get(decidingQc.productId)?.uom}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDecidingQc(null)}
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      [
                        {
                          key: 'passed_full',
                          label: t('quality.incoming.decPassFull'),
                          desc: t('quality.incoming.decPassFullDesc'),
                        },
                        {
                          key: 'passed_partial',
                          label: t('quality.incoming.decPassPart'),
                          desc: t('quality.incoming.decPassPartDesc'),
                        },
                        {
                          key: 'conditional_sort',
                          label: t('quality.incoming.decCondSort'),
                          desc: t('quality.incoming.decCondSortDesc'),
                        },
                        {
                          key: 'rejected_full',
                          label: t('quality.incoming.decRejFull'),
                          desc: t('quality.incoming.decRejFullDesc'),
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setIncomingDecision(opt.key)}
                        className={`text-left p-3 rounded border transition-colors ${
                          incomingDecision === opt.key
                            ? 'border-[#2E7D32] bg-emerald-50/70'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="font-bold text-slate-900">{opt.label}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</div>
                      </button>
                    ))}
                  </div>

                  {incomingDecision === 'passed_partial' && (
                    <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded p-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {t('quality.incoming.partialPassLabel')}
                        </label>
                        <input
                          type="number"
                          min={0.01}
                          step="0.01"
                          value={partialPassedInput}
                          onChange={(e) => {
                            const val = e.target.value;
                            const total = Number(decidingQc.qtyInspected || 0);
                            const rem = Math.max(0, total - Number(val || 0));
                            setPartialPassedInput(val);
                            setPartialRejectedInput(
                              Number.isFinite(rem) ? String(Number(rem.toFixed(2))) : '0'
                            );
                          }}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {t('quality.incoming.partialRejLabel')}
                        </label>
                        <input
                          type="number"
                          min={0.01}
                          step="0.01"
                          value={partialRejectedInput}
                          onChange={(e) => setPartialRejectedInput(e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono bg-white"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {incomingDecision === 'conditional_sort'
                        ? t('quality.incoming.sortInstrLabel')
                        : t('quality.incoming.qcNotesLabel')}
                    </label>
                    <textarea
                      rows={3}
                      value={incomingNotesInput}
                      onChange={(e) => setIncomingNotesInput(e.target.value)}
                      placeholder={
                        incomingDecision === 'conditional_sort'
                          ? t('quality.incoming.sortInstrPlaceholder')
                          : t('quality.incoming.qcNotesPlaceholder')
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                    />
                  </div>
                </div>

                <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDecidingQc(null)}
                    className="px-3.5 py-1.5 border border-slate-300 rounded bg-white text-slate-700"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    disabled={
                      busyId === `decide-qc-${decidingQc.id}` ||
                      (incomingDecision === 'passed_partial' &&
                        (Number(partialPassedInput || 0) <= 0 ||
                          Number(partialRejectedInput || 0) <= 0 ||
                          Math.abs(
                            Number(partialPassedInput || 0) +
                              Number(partialRejectedInput || 0) -
                              Number(decidingQc.qtyInspected || 0)
                          ) > 0.01))
                    }
                    onClick={async () => {
                      await onDecideQcIncoming(decidingQc.id, {
                        decision: incomingDecision,
                        ...(incomingDecision === 'passed_partial'
                          ? {
                              qtyPassed: Number(partialPassedInput),
                              qtyRejected: Number(partialRejectedInput),
                            }
                          : {}),
                        ...(incomingDecision === 'conditional_sort'
                          ? { conditionalNotes: incomingNotesInput }
                          : {}),
                        notes: incomingNotesInput || undefined,
                      });
                      setDecidingQc(null);
                    }}
                    className="px-4 py-1.5 rounded text-white font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
                    style={{ backgroundColor: accentColor }}
                  >
                    {busyId === `decide-qc-${decidingQc.id}` && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>
                      {incomingDecision === 'conditional_sort'
                        ? t('quality.incoming.btnSendSort')
                        : t('quality.incoming.btnLockDecision')}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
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

      <OdooExportDialog<QualityCheck>
        isOpen={showExportModal}
        moduleKey="quality"
        moduleLabel={t('quality.checks.exportModuleLabel')}
        filePrefix={t('quality.checks.exportFilePrefix')}
        sheetName={t('quality.checks.exportSheetName')}
        fields={checkExportFields}
        rows={filteredChecks}
        selectedRows={selectedChecks}
        accentColor={accentColor}
        onClose={() => setShowExportModal(false)}
        onExported={(msg) => setExportNotice(msg)}
      />
    </div>
  );
}
