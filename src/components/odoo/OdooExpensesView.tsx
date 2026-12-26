import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenCheck,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Globe,
  Loader2,
  Paperclip,
  Plus,
  Printer,
  Wallet,
  X,
} from 'lucide-react';
import type { ErpWorkspace, PreferenceLanguage } from '../../types/erp';
import { apiRequest, apiUploadBinary } from '../../lib/api';
import { translateApiError } from '../../lib/apiErrors';
import {
  formatDate,
  formatGroupDayLabel,
  formatGroupMonthLabel,
  formatIDR,
} from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import {
  fetchCombinedExpensePdfBlob,
  triggerPdfBlobDownload,
} from '../../lib/documentPrint';
import {
  type GroupDimensionSpec,
  useGroupedRows,
} from '../../lib/useGroupedRows';
import {
  OdooExportDialog,
  type ExportDialogField,
} from './OdooExportDialog';
import {
  OdooGroupExpandControls,
  OdooGroupedRows,
} from './OdooGroupedTable';
import {
  ODOO_LIST_ROW_HOVER_CLASS,
  ODOO_LIST_TBODY_CLASS,
  ODOO_LIST_THEAD_ROW_CLASS,
  OdooListPage,
  getOdooListRowPad,
} from './OdooListPage';
import {
  OdooSearchBar,
  OdooSearchEmptyState,
  type SearchExtraChip,
  type SearchFilterOption,
  type SearchGroupOption,
} from './OdooSearchBar';
import {
  SELECTED_ROW_CLASS,
  type SelectionActionItem,
} from './OdooSelectionBar';
import { SkeletonTable } from '../ui/Skeleton';
import {
  ExpenseApproversView,
  ExpenseCategoriesView,
} from './expenses/ExpenseAdminViews';
import {
  DuplicateConfirmModal,
  PayExpenseModal,
  PostExpenseModal,
  RefuseExpenseModal,
  ResetExpenseModal,
  SplitExpenseModal,
} from './expenses/ExpenseModals';
import {
  type ExpenseFormSavePayload,
  OdooExpenseFormSheet,
} from './expenses/OdooExpenseFormSheet';
import {
  type ExpenseApproverMember,
  type ExpenseAttachmentRow,
  type ExpenseCategoryRow,
  type ExpenseDetailPayload,
  type ExpenseMessageRow,
  type ExpenseRow,
  type ExpenseState,
  type ExpenseSummary,
  type ExpensesSubMenu,
  getExpensePermissions,
  getExpenseStateBadgeClass,
} from './expenses/expenseTypes';

type KpiRange = '7d' | '30d' | 'month' | 'all';

const PAGE_SIZE = 50;

function computeDateCutoff(range: KpiRange): { dateFrom: string; dateTo: string } {
  if (range === 'all') return { dateFrom: '', dateTo: '' };
  const now = new Date();
  const toIso = now.toISOString().slice(0, 10);
  if (range === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { dateFrom: start.toISOString().slice(0, 10), dateTo: toIso };
  }
  const days = range === '7d' ? 6 : 29;
  const from = new Date(now.getTime() - days * 86400000);
  return { dateFrom: from.toISOString().slice(0, 10), dateTo: toIso };
}

export interface OdooExpensesViewProps {
  data: ErpWorkspace;
  subMenu: ExpensesSubMenu;
  getToken: () => Promise<string | null>;
  onChangeSubMenu: (sub: ExpensesSubMenu) => void;
  onToast: (type: 'ok' | 'err', text: string) => void;
}

export function OdooExpensesView({
  data,
  subMenu,
  getToken,
  onChangeSubMenu,
  onToast,
}: OdooExpensesViewProps) {
  const { t, language } = useI18n();
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const uiDensity = data.userPreferences?.tableDensity;
  const cellPad = getOdooListRowPad(uiDensity);

  const permissions = useMemo(
    () => getExpensePermissions(data.user, data.activeCompany),
    [data.user, data.activeCompany]
  );

  // Enforce menu access rules: regular employee sees only "my"
  const effectiveSubMenu: ExpensesSubMenu = useMemo(() => {
    if (subMenu === 'to_approve' && !permissions.canAccessToApprove) return 'my';
    if (subMenu === 'to_post' && !permissions.canAccessToPost) return 'my';
    if (subMenu === 'all' && !permissions.canAccessAll) return 'my';
    if (subMenu === 'categories' && !permissions.canConfigure) return 'my';
    if (subMenu === 'config' && !permissions.canConfigure) return 'my';
    return subMenu;
  }, [subMenu, permissions]);

  useEffect(() => {
    if (effectiveSubMenu !== subMenu) {
      onChangeSubMenu(effectiveSubMenu);
    }
  }, [effectiveSubMenu, subMenu, onChangeSubMenu]);

  const activeCompanyId = data.activeCompany?.id ?? null;

  // Data states
  const [rows, setRows] = useState<ExpenseRow[]>([]);
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [categories, setCategories] = useState<ExpenseCategoryRow[]>([]);
  const [approvers, setApprovers] = useState<ExpenseApproverMember[]>([]);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [loadingApprovers, setLoadingApprovers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [savingApproverUserId, setSavingApproverUserId] = useState<number | null>(null);

  // Form / detail state
  const [mode, setMode] = useState<'list' | 'new' | 'detail'>('list');
  const [selectedDetailId, setSelectedDetailId] = useState<number | null>(null);
  const [detail, setDetail] = useState<ExpenseDetailPayload | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Search, filter, grouping, pagination
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [groupByKeys, setGroupByKeys] = useState<string[]>([]);
  const [kpiRange, setKpiRange] = useState<KpiRange>('all');
  const [showKpiRangeMenu, setShowKpiRangeMenu] = useState(false);
  const kpiMenuRef = useRef<HTMLDivElement | null>(null);
  const [kpiStateChip, setKpiStateChip] = useState<ExpenseState | null>(null);
  const [page, setPage] = useState(1);

  // Selection & modals
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [printingCombined, setPrintingCombined] = useState(false);
  const [combinedPdfPreview, setCombinedPdfPreview] = useState<{
    blobUrl: string;
    blob: Blob;
    filename: string;
    mode: 'per_claim' | 'by_journal';
    lang: PreferenceLanguage;
    expenseIds: number[];
  } | null>(null);
  const combinedIframeRef = useRef<HTMLIFrameElement | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    return () => {
      if (combinedPdfPreview?.blobUrl) {
        URL.revokeObjectURL(combinedPdfPreview.blobUrl);
      }
    };
  }, [combinedPdfPreview]);
  const [refuseOpen, setRefuseOpen] = useState(false);
  const [dupConfirmOpen, setDupConfirmOpen] = useState(false);
  const [postModalRows, setPostModalRows] = useState<ExpenseRow[] | null>(null);
  const [payModalRows, setPayModalRows] = useState<ExpenseRow[] | null>(null);
  const [splitOpen, setSplitOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (kpiMenuRef.current && !kpiMenuRef.current.contains(e.target as Node)) {
        setShowKpiRangeMenu(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  // Reset form/selection when switching submenu or company
  useEffect(() => {
    setMode('list');
    setSelectedDetailId(null);
    setDetail(null);
    setSelectedIds([]);
    setKpiStateChip(null);
    setPage(1);
  }, [effectiveSubMenu, activeCompanyId]);

  const listScopeParam = useMemo(() => {
    if (effectiveSubMenu === 'my') return 'my';
    if (effectiveSubMenu === 'to_approve') return 'to_approve';
    if (effectiveSubMenu === 'to_post') return 'to_post';
    return 'all';
  }, [effectiveSubMenu]);

  const loadListAndSummary = useCallback(async () => {
    if (effectiveSubMenu === 'categories' || effectiveSubMenu === 'config') return;
    setLoadingList(true);
    try {
      const qs = new URLSearchParams({ scope: listScopeParam, limit: '500', offset: '0' });
      const [listRes, sumRes] = await Promise.all([
        apiRequest<{ items: ExpenseRow[]; total: number }>(`/api/expenses?${qs}`, getToken),
        apiRequest<ExpenseSummary>('/api/expenses/summary', getToken),
      ]);
      setRows(Array.isArray(listRes.items) ? listRes.items : []);
      setSummary(sumRes ?? null);
    } catch (err) {
      onToast('err', translateApiError(err, t, t('expenses.toast.loadErr')));
    } finally {
      setLoadingList(false);
    }
  }, [effectiveSubMenu, listScopeParam, getToken, onToast, t]);

  const loadCategories = useCallback(async (includeInactive = false) => {
    setLoadingCategories(true);
    try {
      const res = await apiRequest<{ categories: ExpenseCategoryRow[] }>(
        `/api/expenses/categories${includeInactive ? '?includeInactive=true' : ''}`,
        getToken
      );
      setCategories(Array.isArray(res.categories) ? res.categories : []);
    } catch (err) {
      onToast('err', translateApiError(err, t, t('expenses.toast.loadErr')));
    } finally {
      setLoadingCategories(false);
    }
  }, [getToken, onToast, t]);

  const loadApprovers = useCallback(async () => {
    if (!permissions.canConfigure) return;
    setLoadingApprovers(true);
    try {
      const res = await apiRequest<{ members: ExpenseApproverMember[] }>(
        '/api/expenses/approvers',
        getToken
      );
      setApprovers(Array.isArray(res.members) ? res.members : []);
    } catch (err) {
      onToast('err', translateApiError(err, t, t('expenses.toast.loadErr')));
    } finally {
      setLoadingApprovers(false);
    }
  }, [permissions.canConfigure, getToken, onToast, t]);

  const loadDetail = useCallback(
    async (id: number) => {
      setLoadingDetail(true);
      try {
        const res = await apiRequest<ExpenseDetailPayload>(`/api/expenses/${id}`, getToken);
        setDetail(res);
      } catch (err) {
        onToast('err', translateApiError(err, t, t('expenses.toast.loadErr')));
        setMode('list');
        setSelectedDetailId(null);
      } finally {
        setLoadingDetail(false);
      }
    },
    [getToken, onToast, t]
  );

  useEffect(() => {
    if (effectiveSubMenu === 'categories') {
      void loadCategories(true);
      return;
    }
    if (effectiveSubMenu === 'config') {
      void loadApprovers();
      return;
    }
    void loadListAndSummary();
    void loadCategories(false);
  }, [effectiveSubMenu, activeCompanyId, loadListAndSummary, loadCategories, loadApprovers]);

  // Filtering (client-side AND combination so KPI, period, search, and chips stay responsive)
  const filteredRows = useMemo(() => {
    const { dateFrom, dateTo } = computeDateCutoff(kpiRange);
    const q = search.trim().toLowerCase();
    const stateFilters = activeFilters
      .filter((k) => k.startsWith('state:'))
      .map((k) => k.slice(6));
    const modeFilters = activeFilters
      .filter((k) => k.startsWith('mode:'))
      .map((k) => k.slice(5));

    return rows.filter((r) => {
      if (dateFrom && r.expenseDate < dateFrom) return false;
      if (dateTo && r.expenseDate > dateTo) return false;
      if (kpiStateChip && r.state !== kpiStateChip) return false;
      if (stateFilters.length > 0 && !stateFilters.includes(r.state)) return false;
      if (modeFilters.length > 0 && !modeFilters.includes(r.paymentMode)) return false;
      if (q) {
        const hit =
          r.expenseNumber.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          (r.categoryName || '').toLowerCase().includes(q) ||
          (r.employeeName || '').toLowerCase().includes(q) ||
          (r.reference || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [rows, kpiRange, kpiStateChip, activeFilters, search]);

  // KPI metrics scoped by period range
  const periodStats = useMemo(() => {
    const { dateFrom, dateTo } = computeDateCutoff(kpiRange);
    const scoped = rows.filter((r) => {
      if (dateFrom && r.expenseDate < dateFrom) return false;
      if (dateTo && r.expenseDate > dateTo) return false;
      return true;
    });
    const totalAmount = scoped.reduce((s, r) => s + r.totalAmount, 0);
    const submittedCount = scoped.filter((r) => r.state === 'submitted').length;
    const approvedCount = scoped.filter((r) => r.state === 'approved').length;
    const postedCount = scoped.filter(
      (r) => r.state === 'posted' && r.paymentMode === 'own_account'
    ).length;
    return { totalAmount, count: scoped.length, submittedCount, approvedCount, postedCount };
  }, [rows, kpiRange]);

  const totalFilteredAmount = useMemo(
    () => filteredRows.reduce((s, r) => s + r.totalAmount, 0),
    [filteredRows]
  );

  // Clear selection when period range changes
  const handleSelectKpiRange = (next: KpiRange) => {
    setKpiRange(next);
    setSelectedIds([]);
    setPage(1);
    setShowKpiRangeMenu(false);
  };

  // Grouping dimensions (up to 3 levels via useGroupedRows)
  const groupDimensions = useMemo<Record<string, GroupDimensionSpec<ExpenseRow>>>(
    () => ({
      date_day: {
        key: 'date_day',
        isDate: true,
        getValue: (r) =>
          r.expenseDate
            ? {
                key: r.expenseDate.slice(0, 10),
                label: formatGroupDayLabel(r.expenseDate, language),
                sortKey: r.expenseDate.slice(0, 10),
                hasValue: true,
              }
            : { key: '__no_date__', label: t('expenses.search.noDate'), hasValue: false },
      },
      date_month: {
        key: 'date_month',
        isDate: true,
        getValue: (r) =>
          r.expenseDate
            ? {
                key: r.expenseDate.slice(0, 7),
                label: formatGroupMonthLabel(r.expenseDate, language),
                sortKey: r.expenseDate.slice(0, 7),
                hasValue: true,
              }
            : { key: '__no_date__', label: t('expenses.search.noDate'), hasValue: false },
      },
      date_year: {
        key: 'date_year',
        isDate: true,
        getValue: (r) =>
          r.expenseDate
            ? {
                key: r.expenseDate.slice(0, 4),
                label: r.expenseDate.slice(0, 4),
                sortKey: r.expenseDate.slice(0, 4),
                hasValue: true,
              }
            : { key: '__no_date__', label: t('expenses.search.noDate'), hasValue: false },
      },
      category: {
        key: 'category',
        getValue: (r) =>
          r.categoryName
            ? { key: String(r.categoryId), label: r.categoryName, hasValue: true }
            : { key: '__no_cat__', label: t('expenses.search.noCategory'), hasValue: false },
      },
      employee: {
        key: 'employee',
        getValue: (r) => ({
          key: String(r.employeeUserId),
          label: r.employeeName || `User #${r.employeeUserId}`,
          hasValue: Boolean(r.employeeName),
        }),
      },
      state: {
        key: 'state',
        getValue: (r) => ({
          key: r.state,
          label: t(`expenses.state.${r.state}`),
          hasValue: true,
        }),
      },
      payment_mode: {
        key: 'payment_mode',
        getValue: (r) => ({
          key: r.paymentMode,
          label: t(`expenses.mode.${r.paymentMode}`),
          hasValue: true,
        }),
      },
    }),
    [language, t]
  );

  const getRowId = useCallback((r: ExpenseRow) => r.id, []);
  const getRowSubtotal = useCallback((r: ExpenseRow) => r.totalAmount, []);

  const grouping = useGroupedRows<ExpenseRow, number>({
    items: filteredRows,
    groupByKeys,
    dimensions: groupDimensions,
    getId: getRowId,
    getSubtotal: getRowSubtotal,
    language,
    maxLevels: 3,
  });

  // Pagination (toolbar-only)
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageEnd = Math.min(filteredRows.length, pageStart + PAGE_SIZE);
  const pagedRows = useMemo(
    () => (grouping.isGrouped ? filteredRows : filteredRows.slice(pageStart, pageEnd)),
    [grouping.isGrouped, filteredRows, pageStart, pageEnd]
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedRows = useMemo(
    () => filteredRows.filter((r) => selectedSet.has(r.id)),
    [filteredRows, selectedSet]
  );

  const toggleRowSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleManySelect = useCallback((ids: readonly number[]) => {
    setSelectedIds((prev) => {
      const prevSet = new Set(prev);
      const allIn = ids.length > 0 && ids.every((id) => prevSet.has(id));
      if (allIn) {
        const drop = new Set(ids);
        return prev.filter((id) => !drop.has(id));
      }
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      return Array.from(next);
    });
  }, []);

  const visibleRowIds = useMemo(() => pagedRows.map((r) => r.id), [pagedRows]);
  const allVisibleSelected =
    visibleRowIds.length > 0 && visibleRowIds.every((id) => selectedSet.has(id));
  const someVisibleSelected =
    visibleRowIds.some((id) => selectedSet.has(id)) && !allVisibleSelected;

  // SearchBar config
  const filterSections = useMemo<SearchFilterOption[][]>(
    () => [
      [
        { key: 'state:draft', label: t('expenses.state.draft') },
        { key: 'state:submitted', label: t('expenses.state.submitted') },
        { key: 'state:approved', label: t('expenses.state.approved') },
        { key: 'state:posted', label: t('expenses.state.posted') },
        { key: 'state:paid', label: t('expenses.state.paid') },
        { key: 'state:refused', label: t('expenses.state.refused') },
      ],
      [
        { key: 'mode:own_account', label: t('expenses.mode.own_account') },
        { key: 'mode:company_account', label: t('expenses.mode.company_account') },
      ],
    ],
    [t]
  );

  const groupOptions = useMemo<SearchGroupOption[]>(
    () => [
      {
        key: 'date',
        label: t('expenses.search.groupDate'),
        children: [
          { key: 'date_day', label: t('expenses.search.groupDay') },
          { key: 'date_month', label: t('expenses.search.groupMonth') },
          { key: 'date_year', label: t('expenses.search.groupYear') },
        ],
      },
      { key: 'category', label: t('expenses.search.groupCategory') },
      { key: 'employee', label: t('expenses.search.groupEmployee') },
      { key: 'state', label: t('expenses.search.groupStatus') },
      { key: 'payment_mode', label: t('expenses.search.groupMode') },
    ],
    [t]
  );

  const kpiRangeLabel = useMemo(() => {
    if (kpiRange === '7d') return t('expenses.kpi.range7d');
    if (kpiRange === '30d') return t('expenses.kpi.range30d');
    if (kpiRange === 'month') return t('expenses.kpi.rangeMonth');
    return t('expenses.kpi.rangeAll');
  }, [kpiRange, t]);

  const extraChips = useMemo<SearchExtraChip[]>(() => {
    const chips: SearchExtraChip[] = [];
    if (kpiRange !== 'all') {
      chips.push({
        key: `kpi-range-${kpiRange}`,
        label: kpiRangeLabel,
        onRemove: () => handleSelectKpiRange('all'),
      });
    }
    if (kpiStateChip) {
      chips.push({
        key: `kpi-state-${kpiStateChip}`,
        label: t('expenses.kpi.chipState', {
          state: t(`expenses.state.${kpiStateChip}`),
        }),
        onRemove: () => {
          setKpiStateChip(null);
          setPage(1);
        },
      });
    }
    return chips;
  }, [kpiRange, kpiRangeLabel, kpiStateChip, t]);

  const exportFields = useMemo<Array<ExportDialogField<ExpenseRow>>>(
    () => [
      { id: 'expenseNumber', label: t('expenses.col.number'), getter: (r) => r.expenseNumber, group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'expenseDate', label: t('expenses.col.date'), getter: (r) => r.expenseDate, group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'description', label: t('expenses.col.description'), getter: (r) => r.description, group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'categoryName', label: t('expenses.col.category'), getter: (r) => r.categoryName || '', group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'employeeName', label: t('expenses.col.employee'), getter: (r) => r.employeeName || '', group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'approverName', label: t('expenses.export.approver'), getter: (r) => r.approverName || '', group: t('expenses.export.grpMain') },
      { id: 'approvedAt', label: t('expenses.export.approvedAt'), getter: (r) => (r.approvedAt ? formatDate(r.approvedAt) : ''), group: t('expenses.export.grpMain') },
      { id: 'state', label: t('expenses.col.state'), getter: (r) => t(`expenses.state.${r.state}`), group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'paymentMode', label: t('expenses.col.paymentMode'), getter: (r) => t(`expenses.mode.${r.paymentMode}`), group: t('expenses.export.grpAmount'), defaultSelected: true },
      { id: 'quantity', label: t('expenses.export.quantity'), getter: (r) => Number(r.quantity) || 1, group: t('expenses.export.grpAmount') },
      { id: 'unitAmount', label: t('expenses.export.unitAmount'), getter: (r) => r.unitAmount, group: t('expenses.export.grpAmount') },
      { id: 'untaxedAmount', label: t('expenses.export.untaxedAmount'), getter: (r) => r.totalAmount - r.taxAmount, group: t('expenses.export.grpAmount') },
      { id: 'taxAmount', label: t('expenses.export.taxAmount'), getter: (r) => r.taxAmount, group: t('expenses.export.grpAmount') },
      { id: 'totalAmount', label: t('expenses.col.total'), getter: (r) => r.totalAmount, group: t('expenses.export.grpAmount'), defaultSelected: true },
      { id: 'reference', label: t('expenses.export.reference'), getter: (r) => r.reference || '', group: t('expenses.export.grpAmount') },
      { id: 'journalEntryId', label: t('expenses.export.journalRef'), getter: (r) => (r.journalEntryId ? `#${r.journalEntryId}` : ''), group: t('expenses.export.grpAmount') },
      { id: 'paymentId', label: t('expenses.export.paymentRef'), getter: (r) => (r.paymentId ? `#${r.paymentId}` : ''), group: t('expenses.export.grpAmount') },
      { id: 'refuseReason', label: t('expenses.export.refuseReason'), getter: (r) => r.refuseReason || '', group: t('expenses.export.grpMain') },
    ],
    [t]
  );

  // Actions
  const uploadFilesToExpense = useCallback(
    async (expenseId: number, files: File[]) => {
      for (const file of files) {
        try {
          await apiUploadBinary<{ attachment: ExpenseAttachmentRow }>(
            `/api/expenses/${expenseId}/attachments?fileName=${encodeURIComponent(file.name)}`,
            getToken,
            file
          );
          onToast('ok', t('expenses.toast.receiptUploaded', { name: file.name }));
        } catch (err) {
          onToast('err', translateApiError(err, t, t('err.expenses.attachmentUploadFailed')));
        }
      }
      await loadDetail(expenseId);
      await loadListAndSummary();
    },
    [getToken, onToast, t, loadDetail, loadListAndSummary]
  );

  const handleOpenDetail = (id: number) => {
    setSelectedDetailId(id);
    setMode('detail');
    void loadDetail(id);
  };

  const handleSaveForm = async (payload: ExpenseFormSavePayload, pendingFiles: File[]) => {
    setBusy(true);
    try {
      if (mode === 'new') {
        const res = await apiRequest<{ expense: ExpenseRow }>('/api/expenses', getToken, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        const newId = res.expense.id;
        onToast('ok', t('expenses.toast.created'));
        if (pendingFiles.length > 0) {
          await uploadFilesToExpense(newId, pendingFiles);
        }
        setSelectedDetailId(newId);
        setMode('detail');
        await loadDetail(newId);
        await loadListAndSummary();
      } else if (selectedDetailId) {
        await apiRequest(`/api/expenses/${selectedDetailId}`, getToken, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onToast('ok', t('expenses.toast.updated'));
        await loadDetail(selectedDetailId);
        await loadListAndSummary();
      }
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitExpense = async () => {
    if (!selectedDetailId) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ autoApproved?: boolean }>(
        `/api/expenses/${selectedDetailId}/submit`,
        getToken,
        { method: 'POST' }
      );
      onToast(
        'ok',
        res.autoApproved ? t('expenses.toast.autoApproved') : t('expenses.toast.submitted')
      );
      await loadDetail(selectedDetailId);
      await loadListAndSummary();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleApproveExpense = async (confirmDuplicate = false) => {
    if (!selectedDetailId) return;
    setBusy(true);
    try {
      await apiRequest(`/api/expenses/${selectedDetailId}/approve`, getToken, {
        method: 'POST',
        body: JSON.stringify({ confirmDuplicate }),
      });
      setDupConfirmOpen(false);
      onToast('ok', t('expenses.toast.approved'));
      await loadDetail(selectedDetailId);
      await loadListAndSummary();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleRefuseExpense = async (reason: string) => {
    if (!selectedDetailId) return;
    setBusy(true);
    try {
      await apiRequest(`/api/expenses/${selectedDetailId}/refuse`, getToken, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setRefuseOpen(false);
      onToast('ok', t('expenses.toast.refused'));
      await loadDetail(selectedDetailId);
      await loadListAndSummary();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleResetExpense = async (payload: { entryDate: string; reason: string }) => {
    if (!selectedDetailId) return;
    setBusy(true);
    try {
      await apiRequest(`/api/expenses/${selectedDetailId}/reset`, getToken, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setResetOpen(false);
      onToast('ok', t('expenses.toast.reset'));
      await loadDetail(selectedDetailId);
      await loadListAndSummary();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleSplitExpense = async (
    lines: Array<{
      description: string;
      categoryId: number;
      quantity: number;
      unitAmount: number;
      taxId: number | null;
    }>
  ) => {
    if (!selectedDetailId) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ created?: ExpenseRow[] }>(
        `/api/expenses/${selectedDetailId}/split`,
        getToken,
        {
          method: 'POST',
          body: JSON.stringify({ lines }),
        }
      );
      setSplitOpen(false);
      onToast('ok', t('expenses.toast.split', { count: res.created?.length ?? lines.length }));
      setMode('list');
      setSelectedDetailId(null);
      setDetail(null);
      await loadListAndSummary();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteExpense = async () => {
    if (!selectedDetailId) return;
    setBusy(true);
    try {
      await apiRequest(`/api/expenses/${selectedDetailId}`, getToken, {
        method: 'DELETE',
      });
      onToast('ok', t('expenses.toast.deleted'));
      setMode('list');
      setSelectedDetailId(null);
      setDetail(null);
      await loadListAndSummary();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAttachment = async (expenseId: number, att: ExpenseAttachmentRow) => {
    try {
      await apiRequest(`/api/expenses/${expenseId}/attachments/${att.id}`, getToken, {
        method: 'DELETE',
      });
      onToast('ok', t('expenses.toast.receiptDeleted'));
      await loadDetail(expenseId);
      await loadListAndSummary();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    }
  };

  const handleGetAttachmentUrl = useCallback(
    async (expenseId: number, attachmentId: number): Promise<string | null> => {
      try {
        const res = await apiRequest<{ url: string; expiresIn: number }>(
          `/api/expenses/${expenseId}/attachments/${attachmentId}/url`,
          getToken
        );
        return res?.url ?? null;
      } catch (err) {
        onToast('err', translateApiError(err, t, t('err.expenses.signedUrlFailed')));
        return null;
      }
    },
    [getToken, onToast, t]
  );

  const handlePostConfirm = async (payload: {
    entryDate: string;
    paymentMethod: 'bank' | 'cash' | 'transfer' | 'giro';
    journalId: number | null;
  }) => {
    if (!postModalRows || postModalRows.length === 0) return;
    setBusy(true);
    try {
      const res = await apiRequest<{
        postedCount?: number;
        journalEntries?: unknown[];
        results?: unknown[];
      }>('/api/expenses/post', getToken, {
        method: 'POST',
        body: JSON.stringify({
          expenseIds: postModalRows.map((r) => r.id),
          ...payload,
        }),
      });
      const count = res.postedCount ?? postModalRows.length;
      const journals = res.journalEntries?.length ?? res.results?.length ?? 1;
      onToast('ok', t('expenses.toast.posted', { count, journals }));
      setPostModalRows(null);
      setSelectedIds([]);
      if (mode === 'detail' && selectedDetailId) {
        await loadDetail(selectedDetailId);
      }
      await loadListAndSummary();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.postFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handlePayConfirm = async (payload: {
    paymentDate: string;
    paymentMethod: 'bank' | 'cash' | 'transfer' | 'giro';
    journalId: number | null;
    reference: string;
    notes: string;
  }) => {
    if (!payModalRows || payModalRows.length === 0) return;
    setBusy(true);
    try {
      await apiRequest('/api/expenses/pay', getToken, {
        method: 'POST',
        body: JSON.stringify({
          expenseIds: payModalRows.map((r) => r.id),
          ...payload,
        }),
      });
      onToast('ok', t('expenses.toast.paid', { count: payModalRows.length }));
      setPayModalRows(null);
      setSelectedIds([]);
      if (mode === 'detail' && selectedDetailId) {
        await loadDetail(selectedDetailId);
      }
      await loadListAndSummary();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.payFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleBulkApprove = async () => {
    const eligible = selectedRows.filter(
      (r) =>
        r.state === 'submitted' &&
        (permissions.isAdmin || r.employeeUserId !== data.user.id)
    );
    if (eligible.length === 0) {
      onToast('err', t('expenses.toast.noEligibleBulk'));
      return;
    }
    setBusy(true);
    let ok = 0;
    let skip = 0;
    for (const row of eligible) {
      try {
        await apiRequest(`/api/expenses/${row.id}/approve`, getToken, {
          method: 'POST',
          body: JSON.stringify({ confirmDuplicate: false }),
        });
        ok += 1;
      } catch {
        skip += 1;
      }
    }
    setBusy(false);
    setSelectedIds([]);
    onToast('ok', t('expenses.toast.bulkApproved', { ok, skip }));
    await loadListAndSummary();
  };

  const handleLoadMessages = useCallback(
    async (expenseId: number): Promise<ExpenseMessageRow[]> => {
      const res = await apiRequest<{ messages: ExpenseMessageRow[] }>(
        `/api/expenses/${expenseId}/messages`,
        getToken
      );
      return Array.isArray(res.messages) ? res.messages : [];
    },
    [getToken]
  );

  const handleCreateMessage = useCallback(
    async (
      expenseId: number,
      payload: { type: 'message' | 'note' | 'activity'; body: string }
    ): Promise<ExpenseMessageRow | null> => {
      const res = await apiRequest<{ message: ExpenseMessageRow }>(
        `/api/expenses/${expenseId}/messages`,
        getToken,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      return res.message ?? null;
    },
    [getToken]
  );

  // Admin sub-views
  if (effectiveSubMenu === 'categories') {
    return (
      <ExpenseCategoriesView
        categories={categories}
        accounts={data.accounts || []}
        taxes={data.taxConfigurations || []}
        loading={loadingCategories}
        busy={busy}
        accentColor={accentColor}
        onSaveCategory={async (editingId, payload) => {
          setBusy(true);
          try {
            if (editingId) {
              await apiRequest(`/api/expenses/categories/${editingId}`, getToken, {
                method: 'PATCH',
                body: JSON.stringify(payload),
              });
            } else {
              await apiRequest('/api/expenses/categories', getToken, {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            }
            onToast('ok', t('expenses.cat.saved'));
            await loadCategories(true);
            return true;
          } catch (err) {
            onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
            return false;
          } finally {
            setBusy(false);
          }
        }}
        onDeleteCategory={async (id) => {
          setBusy(true);
          try {
            await apiRequest(`/api/expenses/categories/${id}`, getToken, {
              method: 'DELETE',
            });
            onToast('ok', t('expenses.cat.deleted'));
            await loadCategories(true);
          } catch (err) {
            onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
          } finally {
            setBusy(false);
          }
        }}
      />
    );
  }

  if (effectiveSubMenu === 'config') {
    return (
      <ExpenseApproversView
        members={approvers}
        loading={loadingApprovers}
        savingUserId={savingApproverUserId}
        accentColor={accentColor}
        onUpdateApprover={async (userId, approverUserId) => {
          setSavingApproverUserId(userId);
          try {
            await apiRequest(`/api/expenses/approvers/${userId}`, getToken, {
              method: 'PATCH',
              body: JSON.stringify({ expenseApproverUserId: approverUserId }),
            });
            const member = approvers.find((m) => m.userId === userId);
            onToast('ok', t('expenses.cfg.saved', { name: member?.displayName || `#${userId}` }));
            await loadApprovers();
          } catch (err) {
            onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
          } finally {
            setSavingApproverUserId(null);
          }
        }}
      />
    );
  }

  // Form / detail mode
  if (mode === 'new' || mode === 'detail') {
    return (
      <>
        <OdooExpenseFormSheet
          isNew={mode === 'new'}
          loading={loadingDetail}
          busy={busy}
          detail={mode === 'new' ? null : detail}
          categories={categories}
          taxes={data.taxConfigurations || []}
          partners={data.partners || []}
          accounts={data.accounts || []}
          members={data.workspaceMembers || []}
          currentUserId={data.user.id}
          currentAuthorName={data.user.displayName || data.user.email}
          permissions={permissions}
          accentColor={accentColor}
          onBack={() => {
            setMode('list');
            setSelectedDetailId(null);
            setDetail(null);
          }}
          onSave={handleSaveForm}
          onSubmit={handleSubmitExpense}
          onApprove={() => handleApproveExpense(false)}
          onOpenRefuse={() => setRefuseOpen(true)}
          onOpenDuplicateApprove={() => setDupConfirmOpen(true)}
          onOpenPost={() => {
            if (detail?.expense) setPostModalRows([detail.expense]);
          }}
          onOpenPay={() => {
            if (detail?.expense) setPayModalRows([detail.expense]);
          }}
          onOpenReset={() => setResetOpen(true)}
          onOpenSplit={() => setSplitOpen(true)}
          onDelete={handleDeleteExpense}
          onUploadFiles={uploadFilesToExpense}
          onDeleteAttachment={handleDeleteAttachment}
          onGetAttachmentUrl={handleGetAttachmentUrl}
          onLoadMessages={handleLoadMessages}
          onCreateMessage={handleCreateMessage}
          onNotifyError={(msg) => onToast('err', msg)}
        />

        {refuseOpen && detail?.expense && (
          <RefuseExpenseModal
            expense={detail.expense}
            busy={busy}
            onClose={() => setRefuseOpen(false)}
            onConfirm={handleRefuseExpense}
          />
        )}
        {dupConfirmOpen && detail?.expense && (
          <DuplicateConfirmModal
            expense={detail.expense}
            duplicates={detail.duplicates}
            busy={busy}
            onClose={() => setDupConfirmOpen(false)}
            onConfirm={() => handleApproveExpense(true)}
          />
        )}
        {postModalRows && (
          <PostExpenseModal
            expenses={postModalRows}
            journals={data.journals || []}
            accentColor={accentColor}
            busy={busy}
            onClose={() => setPostModalRows(null)}
            onConfirm={handlePostConfirm}
          />
        )}
        {payModalRows && (
          <PayExpenseModal
            expenses={payModalRows}
            journals={data.journals || []}
            accentColor={accentColor}
            busy={busy}
            onClose={() => setPayModalRows(null)}
            onConfirm={handlePayConfirm}
          />
        )}
        {splitOpen && detail?.expense && (
          <SplitExpenseModal
            expense={detail.expense}
            categories={categories}
            taxes={data.taxConfigurations || []}
            accentColor={accentColor}
            busy={busy}
            onClose={() => setSplitOpen(false)}
            onConfirm={handleSplitExpense}
          />
        )}
        {resetOpen && detail?.expense && (
          <ResetExpenseModal
            expense={detail.expense}
            busy={busy}
            onClose={() => setResetOpen(false)}
            onConfirm={handleResetExpense}
          />
        )}
      </>
    );
  }

  // Selection bar actions
  const primarySelectionActions: SelectionActionItem[] = [];
  if (permissions.canApproveAny && selectedRows.some((r) => r.state === 'submitted')) {
    primarySelectionActions.push({
      id: 'bulk-approve',
      label: t('expenses.btn.approve'),
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
      onClick: () => void handleBulkApprove(),
    });
  }
  if (permissions.canPost && selectedRows.some((r) => r.state === 'approved')) {
    primarySelectionActions.push({
      id: 'bulk-post',
      label: t('expenses.btn.post'),
      icon: <BookOpenCheck className="w-3.5 h-3.5" />,
      onClick: () => {
        const eligible = selectedRows.filter((r) => r.state === 'approved');
        if (eligible.length === 0) {
          onToast('err', t('expenses.toast.noEligibleBulk'));
          return;
        }
        setPostModalRows(eligible);
      },
    });
  }
  if (
    permissions.canPay &&
    selectedRows.some((r) => r.state === 'posted' && r.paymentMode === 'own_account')
  ) {
    primarySelectionActions.push({
      id: 'bulk-pay',
      label: t('expenses.btn.pay'),
      icon: <Wallet className="w-3.5 h-3.5" />,
      onClick: () => {
        const eligible = selectedRows.filter(
          (r) => r.state === 'posted' && r.paymentMode === 'own_account'
        );
        if (eligible.length === 0) {
          onToast('err', t('expenses.toast.noEligibleBulk'));
          return;
        }
        setPayModalRows(eligible);
      },
    });
  }

  const handlePrintSelectedExpenses = async (
    printMode: 'per_claim' | 'by_journal',
    langOverride?: PreferenceLanguage,
    idsOverride?: number[]
  ) => {
    const targetIds = idsOverride ?? selectedIds;
    if (targetIds.length === 0) return;
    const targetLang: PreferenceLanguage = langOverride ?? (language === 'en' ? 'en' : 'id');
    setPrintingCombined(true);
    try {
      const { blob, filename, docLang } = await fetchCombinedExpensePdfBlob(
        targetIds,
        printMode,
        getToken,
        { lang: targetLang }
      );
      const blobUrl = URL.createObjectURL(blob);
      setCombinedPdfPreview((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return {
          blobUrl,
          blob,
          filename,
          mode: printMode,
          lang: docLang,
          expenseIds: targetIds,
        };
      });
    } catch (err) {
      onToast('err', translateApiError(err, t, t('print.errPreparePdf')));
    } finally {
      setPrintingCombined(false);
    }
  };

  const closeCombinedPdfPreview = () => {
    setCombinedPdfPreview((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });
  };

  const menuSelectionActions: SelectionActionItem[] = [
    {
      id: 'print-per-claim',
      label: t('expenses.btn.printPerClaim'),
      icon: <Printer className="w-3.5 h-3.5" />,
      disabled: printingCombined,
      onClick: () => void handlePrintSelectedExpenses('per_claim'),
    },
    {
      id: 'print-by-journal',
      label: t('expenses.btn.printByJournal'),
      icon: <Printer className="w-3.5 h-3.5" />,
      disabled: printingCombined,
      onClick: () => void handlePrintSelectedExpenses('by_journal'),
    },
    {
      id: 'export',
      label: t('expenses.btn.export'),
      icon: <Download className="w-3.5 h-3.5" />,
      onClick: () => setExportOpen(true),
    },
  ];

  const renderExpenseRow = (row: ExpenseRow) => {
    const isSelected = selectedSet.has(row.id);
    return (
      <tr
        key={row.id}
        onClick={() => handleOpenDetail(row.id)}
        className={`cursor-pointer transition-colors ${
          isSelected ? SELECTED_ROW_CLASS : ODOO_LIST_ROW_HOVER_CLASS
        }`}
      >
        <td
          className={`${cellPad} w-10`}
          onClick={(e) => {
            e.stopPropagation();
            toggleRowSelect(row.id);
          }}
        >
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => {}}
            aria-label={t('expenses.col.selectRowAria', { number: row.expenseNumber })}
            className="rounded border-slate-300 dark:border-slate-600 accent-emerald-600 cursor-pointer"
          />
        </td>
        <td className={`${cellPad} font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap`}>
          {row.expenseNumber}
        </td>
        <td className={`${cellPad} text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums`}>
          {formatDate(row.expenseDate)}
        </td>
        <td
          className={`${cellPad} text-slate-900 dark:text-slate-100 max-w-[260px] truncate`}
          title={row.description}
        >
          {row.description}
        </td>
        <td className={`${cellPad} text-slate-700 dark:text-slate-300 whitespace-nowrap`}>
          {row.categoryName || '-'}
        </td>
        <td className={`${cellPad} text-slate-700 dark:text-slate-300 whitespace-nowrap`}>
          {row.employeeName}
        </td>
        <td className={`${cellPad} text-slate-600 dark:text-slate-300 whitespace-nowrap`}>
          {row.paymentMode === 'own_account'
            ? t('expenses.mode.ownShort')
            : t('expenses.mode.companyShort')}
        </td>
        <td className={`${cellPad} text-center whitespace-nowrap text-slate-500 dark:text-slate-400`}>
          {(row.attachmentCount ?? 0) > 0 ? (
            <span className="inline-flex items-center gap-0.5 tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
              <Paperclip className="w-3 h-3" />
              {row.attachmentCount}
            </span>
          ) : (
            '-'
          )}
        </td>
        <td className={`${cellPad} text-right font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap`}>
          {formatIDR(row.totalAmount)}
        </td>
        <td className={`${cellPad} whitespace-nowrap`}>
          <span
            className={`px-2 py-0.5 text-[11px] font-medium rounded border ${getExpenseStateBadgeClass(row.state)}`}
          >
            {t(`expenses.state.${row.state}`)}
          </span>
        </td>
      </tr>
    );
  };

  const hasActiveFilter = Boolean(
    search.trim() || activeFilters.length > 0 || kpiRange !== 'all' || kpiStateChip
  );

  const kpiStrip = (
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setKpiStateChip((prev) => (prev === 'submitted' ? null : 'submitted'))}
          className={`px-3 py-1.5 rounded border text-left transition-colors ${
            kpiStateChip === 'submitted'
              ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-100'
              : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
          }`}
        >
          <div className="text-[10px] text-slate-500 dark:text-slate-400">
            {t('expenses.kpi.pendingApproval')}
          </div>
          <div className="text-sm font-bold tabular-nums">
            {summary && effectiveSubMenu === 'all'
              ? summary.pendingApprovalCount
              : periodStats.submittedCount}
          </div>
        </button>

        {permissions.canPost && (
          <button
            type="button"
            onClick={() => setKpiStateChip((prev) => (prev === 'approved' ? null : 'approved'))}
            className={`px-3 py-1.5 rounded border text-left transition-colors ${
              kpiStateChip === 'approved'
                ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-100'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              {t('expenses.kpi.toPost')}
            </div>
            <div className="text-sm font-bold tabular-nums">{periodStats.approvedCount}</div>
          </button>
        )}

        {permissions.canPay && (
          <button
            type="button"
            onClick={() => setKpiStateChip((prev) => (prev === 'posted' ? null : 'posted'))}
            className={`px-3 py-1.5 rounded border text-left transition-colors ${
              kpiStateChip === 'posted'
                ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-100'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              {t('expenses.kpi.toPay')}
            </div>
            <div className="text-sm font-bold tabular-nums">{periodStats.postedCount}</div>
          </button>
        )}
      </div>

      {/* Period selector & total */}
      <div className="border border-slate-200 dark:border-slate-700 rounded bg-slate-50/70 dark:bg-slate-800/60 px-3.5 py-1.5 flex flex-wrap items-center gap-4">
        <div ref={kpiMenuRef} className="relative border-r border-slate-200 dark:border-slate-700 pr-3.5">
          <button
            type="button"
            onClick={() => setShowKpiRangeMenu((o) => !o)}
            className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium hover:text-[#2E7D32] dark:hover:text-emerald-300 whitespace-nowrap"
          >
            <Calendar className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>{kpiRangeLabel}</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>
          {showKpiRangeMenu && (
            <div className="absolute right-0 sm:left-0 sm:right-auto top-full mt-2 w-40 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded shadow-lg py-1 z-40">
              {(
                [
                  { id: '7d', label: t('expenses.kpi.range7d') },
                  { id: '30d', label: t('expenses.kpi.range30d') },
                  { id: 'month', label: t('expenses.kpi.rangeMonth') },
                  { id: 'all', label: t('expenses.kpi.rangeAll') },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectKpiRange(opt.id)}
                  className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-700/70 flex items-center justify-between ${
                    kpiRange === opt.id
                      ? 'text-[#2E7D32] dark:text-emerald-300 font-semibold'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span>{opt.label}</span>
                  {kpiRange === opt.id && <Check className="w-3 h-3" />}
                </button>
              ))}
            </div>
          )}
        </div>
        <div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400">
            {t('expenses.kpi.totalAmount')}
          </div>
          <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {formatIDR(periodStats.totalAmount)}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <OdooListPage
      toolbar={{
        leftContent: (
          <div className="flex items-center gap-2">
            {permissions.canCreate && (
              <button
                type="button"
                onClick={() => {
                  setSelectedDetailId(null);
                  setDetail(null);
                  setMode('new');
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 shadow-xs"
                style={{ backgroundColor: accentColor }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('expenses.btn.new')}</span>
              </button>
            )}
            <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {t(`expenses.title.${effectiveSubMenu}`)}
            </h1>
          </div>
        ),
        selection: {
          count: selectedIds.length,
          onClear: () => setSelectedIds([]),
          primaryActions: primarySelectionActions,
          menuActions: menuSelectionActions,
          disabled: busy,
        },
        searchBar: (
          <OdooSearchBar
            storageKey={`expenses_${effectiveSubMenu}`}
            accentColor={accentColor}
            search={search}
            onSearchChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            placeholder={t('expenses.search.placeholder')}
            filterSections={filterSections}
            activeFilters={activeFilters}
            onToggleFilter={(key) => {
              setActiveFilters((prev) =>
                prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
              );
              setPage(1);
            }}
            showCustomFilters={false}
            groupOptions={groupOptions}
            groupByKeys={groupByKeys}
            onChangeGroupByKeys={(keys) => {
              setGroupByKeys(keys);
              setPage(1);
            }}
            maxGroupLevels={3}
            extraChips={extraChips}
          />
        ),
        rightContent: (
          <div className="flex items-center gap-2">
            {grouping.isGrouped && (
              <OdooGroupExpandControls
                expandLabel={t('expenses.btn.expandAll')}
                collapseLabel={t('expenses.btn.collapseAll')}
                onExpandAll={grouping.expandAll}
                onCollapseAll={grouping.collapseAll}
              />
            )}
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              title={t('expenses.btn.export')}
              className="p-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
              <span>
                {filteredRows.length === 0
                  ? '0 / 0'
                  : grouping.isGrouped
                    ? `1-${filteredRows.length} / ${filteredRows.length}`
                    : `${pageStart + 1}-${pageEnd} / ${filteredRows.length}`}
              </span>
              {!grouping.isGrouped && totalPages > 1 && (
                <div className="inline-flex border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35"
                    aria-label={t('common.previous')}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1 border-l border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35"
                    aria-label={t('common.next')}
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ),
      }}
      kpiStrip={kpiStrip}
      afterTable={
        <>
          <OdooExportDialog<ExpenseRow>
            isOpen={exportOpen}
            moduleKey="expenses"
            moduleLabel={t('expenses.export.moduleLabel')}
            fields={exportFields}
            rows={filteredRows}
            selectedRows={selectedRows}
            filePrefix={t('expenses.export.filePrefix')}
            sheetName={t('expenses.export.sheetName')}
            accentColor={accentColor}
            onClose={() => setExportOpen(false)}
            onExported={(msg) => onToast('ok', msg)}
          />
          {postModalRows && (
            <PostExpenseModal
              expenses={postModalRows}
              journals={data.journals || []}
              accentColor={accentColor}
              busy={busy}
              onClose={() => setPostModalRows(null)}
              onConfirm={handlePostConfirm}
            />
          )}
          {payModalRows && (
            <PayExpenseModal
              expenses={payModalRows}
              journals={data.journals || []}
              accentColor={accentColor}
              busy={busy}
              onClose={() => setPayModalRows(null)}
              onConfirm={handlePayConfirm}
            />
          )}
          {combinedPdfPreview && (
            <div
              className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-5"
              onClick={closeCombinedPdfPreview}
            >
              <div
                className="bg-white dark:bg-slate-900 rounded-md shadow-2xl border border-slate-200 dark:border-slate-700 w-full max-w-4xl h-[88vh] flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/70">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {combinedPdfPreview.mode === 'by_journal'
                        ? t('expenses.print.previewByJournal')
                        : t('expenses.print.previewPerClaim')}
                    </h3>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {combinedPdfPreview.filename}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <label
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-700 dark:text-slate-200"
                      title={t('print.docLangHint')}
                    >
                      <Globe className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                      <select
                        value={combinedPdfPreview.lang}
                        disabled={printingCombined}
                        onChange={(e) =>
                          void handlePrintSelectedExpenses(
                            combinedPdfPreview.mode,
                            e.target.value === 'en' ? 'en' : 'id',
                            combinedPdfPreview.expenseIds
                          )
                        }
                        aria-label={t('print.docLangLabel')}
                        className="bg-transparent text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer"
                      >
                        <option value="id">{t('print.docLangId')}</option>
                        <option value="en">{t('print.docLangEn')}</option>
                      </select>
                      {printingCombined && (
                        <Loader2 className="w-3 h-3 animate-spin text-slate-500" />
                      )}
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        triggerPdfBlobDownload(
                          combinedPdfPreview.blob,
                          combinedPdfPreview.filename
                        )
                      }
                      className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t('print.downloadPdf')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          const win = combinedIframeRef.current?.contentWindow;
                          if (win) {
                            win.focus();
                            win.print();
                          }
                        } catch {
                          triggerPdfBlobDownload(
                            combinedPdfPreview.blob,
                            combinedPdfPreview.filename
                          );
                        }
                      }}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5"
                      style={{ backgroundColor: accentColor }}
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{t('print.printNow')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={closeCombinedPdfPreview}
                      aria-label={t('common.close')}
                      className="p-1.5 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="flex-1 bg-slate-200/70 dark:bg-slate-950 p-2 sm:p-3 overflow-hidden">
                  <iframe
                    ref={combinedIframeRef}
                    src={combinedPdfPreview.blobUrl}
                    title={combinedPdfPreview.filename}
                    className="w-full h-full bg-white rounded border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>
            </div>
          )}
        </>
      }
    >
      <table className="w-full text-left border-collapse">
        <thead className="sticky top-0 z-10">
          <tr className={ODOO_LIST_THEAD_ROW_CLASS}>
            <th className="py-2.5 px-3.5 w-10">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                ref={(el) => {
                  if (el) el.indeterminate = someVisibleSelected;
                }}
                onChange={() => toggleManySelect(visibleRowIds)}
                aria-label={t('expenses.col.selectAllAria')}
                className="rounded border-slate-300 dark:border-slate-600 accent-emerald-600 cursor-pointer"
              />
            </th>
            <th className="py-2.5 px-3.5 whitespace-nowrap">{t('expenses.col.number')}</th>
            <th className="py-2.5 px-3.5 whitespace-nowrap">{t('expenses.col.date')}</th>
            <th className="py-2.5 px-3.5 min-w-[200px]">{t('expenses.col.description')}</th>
            <th className="py-2.5 px-3.5 whitespace-nowrap">{t('expenses.col.category')}</th>
            <th className="py-2.5 px-3.5 whitespace-nowrap">{t('expenses.col.employee')}</th>
            <th className="py-2.5 px-3.5 whitespace-nowrap">{t('expenses.col.paymentMode')}</th>
            <th className="py-2.5 px-3.5 text-center whitespace-nowrap">{t('expenses.col.receipts')}</th>
            <th className="py-2.5 px-3.5 text-right whitespace-nowrap">{t('expenses.col.total')}</th>
            <th className="py-2.5 px-3.5 whitespace-nowrap">{t('expenses.col.state')}</th>
          </tr>
        </thead>
        <tbody className={ODOO_LIST_TBODY_CLASS}>
          {loadingList ? (
            <SkeletonTable bodyOnly rows={7} cols={10} />
          ) : filteredRows.length === 0 ? (
            <tr>
              <td colSpan={10}>
                <OdooSearchEmptyState
                  title={hasActiveFilter ? undefined : t('expenses.empty.title')}
                  description={hasActiveFilter ? undefined : t('expenses.empty.desc')}
                  hasActiveFilter={hasActiveFilter}
                  onReset={() => {
                    setSearch('');
                    setActiveFilters([]);
                    setKpiRange('all');
                    setKpiStateChip(null);
                    setGroupByKeys([]);
                    setPage(1);
                  }}
                />
              </td>
            </tr>
          ) : grouping.isGrouped ? (
            <OdooGroupedRows<ExpenseRow, number>
              nodes={grouping.tree}
              colSpan={10}
              isExpanded={grouping.isExpanded}
              onToggleGroup={grouping.toggleGroup}
              isSelected={(id) => selectedSet.has(id)}
              onToggleMany={toggleManySelect}
              selectGroupAriaLabel={(label) =>
                t('expenses.search.selectGroupAria', { label })
              }
              renderRow={renderExpenseRow}
              formatSubtotal={formatIDR}
            />
          ) : (
            pagedRows.map(renderExpenseRow)
          )}
        </tbody>
        {!loadingList && filteredRows.length > 0 && (
          <tfoot className="sticky bottom-0 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100">
            <tr>
              <td colSpan={8} className="py-2.5 px-3.5 text-right text-slate-600 dark:text-slate-400">
                {t('expenses.footer.total', { count: filteredRows.length })}
              </td>
              <td className="py-2.5 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                {formatIDR(totalFilteredAmount)}
              </td>
              <td />
            </tr>
          </tfoot>
        )}
      </table>
    </OdooListPage>
  );
}
