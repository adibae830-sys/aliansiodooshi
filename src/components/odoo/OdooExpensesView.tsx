import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FolderPlus,
  Globe,
  Loader2,
  Paperclip,
  Plus,
  Printer,
  Upload,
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
  fetchDocumentPdfBlob,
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
  CreateReportModal,
  DuplicateConfirmModal,
  DuplicateReportConfirmModal,
  PayExpenseModal,
  PayReportModal,
  PostExpenseModal,
  PostReportModal,
  RefuseExpenseModal,
  RefuseReportModal,
  ResetExpenseModal,
  ResetReportModal,
  SplitExpenseModal,
} from './expenses/ExpenseModals';
import { ExpenseReportsListView } from './expenses/ExpenseReportsListView';
import {
  type ExpenseFormSavePayload,
  OdooExpenseFormSheet,
} from './expenses/OdooExpenseFormSheet';
import { OdooExpenseReportFormSheet } from './expenses/OdooExpenseReportFormSheet';
import {
  ALLOWED_RECEIPT_MIME,
  type ExpenseApproverMember,
  type ExpenseAttachmentRow,
  type ExpenseCategoryRow,
  type ExpenseDetailPayload,
  type ExpenseMessageRow,
  type ExpenseReportDetailPayload,
  type ExpenseReportKpi,
  type ExpenseReportListResponse,
  type ExpenseReportRow,
  type ExpenseReportState,
  type ExpenseRow,
  type ExpenseState,
  type ExpensesSubMenu,
  MAX_RECEIPT_FILE_BYTES,
  getExpensePermissions,
  getExpenseStateBadgeClass,
} from './expenses/expenseTypes';

const PAGE_SIZE = 50;

const EMPTY_STATUS_COUNTS: Record<ExpenseReportState, number> = {
  draft: 0,
  submitted: 0,
  approved: 0,
  posted: 0,
  done: 0,
  refused: 0,
};

function getLineStateLabelKey(state: ExpenseState): string {
  if (state === 'draft') return 'expenses.lineState.to_submit';
  if (state === 'paid') return 'expenses.report.state.done';
  return `expenses.state.${state}`;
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
  const companyName = data.activeCompany?.legalName || data.activeCompany?.shortName || '-';

  const permissions = useMemo(
    () => getExpensePermissions(data.user, data.activeCompany),
    [data.user, data.activeCompany]
  );

  // Enforce menu access rules strictly based on permissions
  const effectiveSubMenu: ExpensesSubMenu = useMemo(() => {
    if (subMenu === 'reports' && !permissions.canAccessReports) return 'my';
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
  const isReportsMenu = effectiveSubMenu === 'my_reports' || effectiveSubMenu === 'reports';

  // Data states
  const [rows, setRows] = useState<ExpenseRow[]>([]);
  const [kpi, setKpi] = useState<ExpenseReportKpi | null>(null);
  const [reportRows, setReportRows] = useState<ExpenseReportRow[]>([]);
  const [reportStatusCounts, setReportStatusCounts] = useState<Record<ExpenseReportState, number>>(
    EMPTY_STATUS_COUNTS
  );
  const [categories, setCategories] = useState<ExpenseCategoryRow[]>([]);
  const [approvers, setApprovers] = useState<ExpenseApproverMember[]>([]);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingReports, setLoadingReports] = useState(false);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [loadingApprovers, setLoadingApprovers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [savingApproverUserId, setSavingApproverUserId] = useState<number | null>(null);

  // Active view mode: list | new_expense | expense_detail | report_detail
  const [mode, setMode] = useState<'list' | 'new' | 'detail' | 'report_detail'>('list');
  const [selectedDetailId, setSelectedDetailId] = useState<number | null>(null);
  const [detail, setDetail] = useState<ExpenseDetailPayload | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [selectedReportId, setSelectedReportId] = useState<number | null>(null);
  const [reportDetail, setReportDetail] = useState<ExpenseReportDetailPayload | null>(null);
  const [loadingReportDetail, setLoadingReportDetail] = useState(false);

  // Search, filter, grouping, pagination (for Expenses list)
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [groupByKeys, setGroupByKeys] = useState<string[]>([]);
  const [kpiBoxFilter, setKpiBoxFilter] = useState<'to_report' | 'under_validation' | 'to_reimburse' | null>(null);
  const [page, setPage] = useState(1);

  // Selection & modals
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [exportOpen, setExportOpen] = useState(false);
  const [createReportLines, setCreateReportLines] = useState<ExpenseRow[] | null>(null);
  const quickUploadRef = useRef<HTMLInputElement | null>(null);

  // Expense line modals
  const [refuseOpen, setRefuseOpen] = useState(false);
  const [dupConfirmOpen, setDupConfirmOpen] = useState(false);
  const [postModalRows, setPostModalRows] = useState<ExpenseRow[] | null>(null);
  const [payModalRows, setPayModalRows] = useState<ExpenseRow[] | null>(null);
  const [splitOpen, setSplitOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  // Report modals
  const [refuseReportOpen, setRefuseReportOpen] = useState(false);
  const [dupReportConfirmOpen, setDupReportConfirmOpen] = useState(false);
  const [postReportOpen, setPostReportOpen] = useState(false);
  const [payReportOpen, setPayReportOpen] = useState(false);
  const [resetReportOpen, setResetReportOpen] = useState(false);

  // Report PDF preview modal (list selection action)
  const [printingReportPdf, setPrintingReportPdf] = useState(false);
  const [reportPdfPreview, setReportPdfPreview] = useState<{
    blobUrl: string;
    blob: Blob;
    filename: string;
    reportId: number;
    reportNumber: string;
    lang: PreferenceLanguage;
  } | null>(null);
  const reportIframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    return () => {
      if (reportPdfPreview?.blobUrl) URL.revokeObjectURL(reportPdfPreview.blobUrl);
    };
  }, [reportPdfPreview]);

  // Reset form/selection when switching submenu or company
  useEffect(() => {
    setMode('list');
    setSelectedDetailId(null);
    setDetail(null);
    setSelectedReportId(null);
    setReportDetail(null);
    setSelectedIds([]);
    setKpiBoxFilter(null);
    setPage(1);
  }, [effectiveSubMenu, activeCompanyId]);

  const listScopeParam = useMemo(() => {
    if (effectiveSubMenu === 'my') return 'my';
    if (effectiveSubMenu === 'to_approve') return 'to_approve';
    if (effectiveSubMenu === 'to_post') return 'to_post';
    return 'all';
  }, [effectiveSubMenu]);

  const reportScopeParam = effectiveSubMenu === 'my_reports' ? 'my' : 'all';

  // Keep volatile callbacks in refs so loader identities stay stable across toast renders
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;
  const tRef = useRef(t);
  tRef.current = t;

  const loadListAndKpi = useCallback(async () => {
    if (
      effectiveSubMenu === 'categories' ||
      effectiveSubMenu === 'config' ||
      isReportsMenu
    ) {
      return;
    }
    setLoadingList(true);
    try {
      const qs = new URLSearchParams({ scope: listScopeParam, limit: '500', offset: '0' });
      const kpiScope = listScopeParam === 'my' ? 'my' : 'all';
      const [listRes, kpiRes] = await Promise.all([
        apiRequest<{ items: ExpenseRow[]; total: number }>(`/api/expenses?${qs}`, getToken),
        apiRequest<ExpenseReportKpi>(`/api/expense-reports/kpi?scope=${kpiScope}`, getToken),
      ]);
      setRows(Array.isArray(listRes.items) ? listRes.items : []);
      setKpi(kpiRes ?? null);
    } catch (err) {
      onToastRef.current('err', translateApiError(err, tRef.current, tRef.current('expenses.toast.loadErr')));
    } finally {
      setLoadingList(false);
    }
  }, [effectiveSubMenu, isReportsMenu, listScopeParam, getToken]);

  const loadReportsList = useCallback(async () => {
    if (!isReportsMenu) return;
    setLoadingReports(true);
    try {
      const qs = new URLSearchParams({ scope: reportScopeParam, limit: '500', offset: '0' });
      const res = await apiRequest<ExpenseReportListResponse>(
        `/api/expense-reports?${qs}`,
        getToken
      );
      setReportRows(Array.isArray(res.items) ? res.items : []);
      setReportStatusCounts(res.statusCounts ?? EMPTY_STATUS_COUNTS);
    } catch (err) {
      onToastRef.current('err', translateApiError(err, tRef.current, tRef.current('expenses.toast.loadErr')));
    } finally {
      setLoadingReports(false);
    }
  }, [isReportsMenu, reportScopeParam, getToken]);

  const loadCategories = useCallback(
    async (includeInactive = false) => {
      setLoadingCategories(true);
      try {
        const res = await apiRequest<{ categories: ExpenseCategoryRow[] }>(
          `/api/expenses/categories${includeInactive ? '?includeInactive=true' : ''}`,
          getToken
        );
        setCategories(Array.isArray(res.categories) ? res.categories : []);
      } catch (err) {
        onToastRef.current('err', translateApiError(err, tRef.current, tRef.current('expenses.toast.loadErr')));
      } finally {
        setLoadingCategories(false);
      }
    },
    [getToken]
  );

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
      onToastRef.current('err', translateApiError(err, tRef.current, tRef.current('expenses.toast.loadErr')));
    } finally {
      setLoadingApprovers(false);
    }
  }, [permissions.canConfigure, getToken]);

  const loadDetail = useCallback(
    async (id: number) => {
      setLoadingDetail(true);
      try {
        const res = await apiRequest<ExpenseDetailPayload>(`/api/expenses/${id}`, getToken);
        setDetail(res);
      } catch (err) {
        onToastRef.current('err', translateApiError(err, tRef.current, tRef.current('expenses.toast.loadErr')));
        setMode('list');
        setSelectedDetailId(null);
      } finally {
        setLoadingDetail(false);
      }
    },
    [getToken]
  );

  const loadReportDetail = useCallback(
    async (id: number) => {
      setLoadingReportDetail(true);
      try {
        const res = await apiRequest<ExpenseReportDetailPayload>(
          `/api/expense-reports/${id}`,
          getToken
        );
        setReportDetail(res);
      } catch (err) {
        onToastRef.current('err', translateApiError(err, tRef.current, tRef.current('expenses.toast.loadErr')));
        setMode('list');
        setSelectedReportId(null);
      } finally {
        setLoadingReportDetail(false);
      }
    },
    [getToken]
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
    if (isReportsMenu) {
      void loadReportsList();
      void loadCategories(false);
      return;
    }
    void loadListAndKpi();
    void loadCategories(false);
  }, [
    effectiveSubMenu,
    isReportsMenu,
    activeCompanyId,
    loadListAndKpi,
    loadReportsList,
    loadCategories,
    loadApprovers,
  ]);

  // Filtering for My Expenses / line list
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const stateFilters = activeFilters
      .filter((k) => k.startsWith('state:'))
      .map((k) => k.slice(6));
    const modeFilters = activeFilters
      .filter((k) => k.startsWith('mode:'))
      .map((k) => k.slice(5));

    return rows.filter((r) => {
      if (kpiBoxFilter === 'to_report' && !(r.state === 'draft' && r.reportId === null)) {
        return false;
      }
      if (kpiBoxFilter === 'under_validation' && r.state !== 'submitted' && r.state !== 'approved') {
        return false;
      }
      if (kpiBoxFilter === 'to_reimburse' && !(r.state === 'posted' && r.paymentMode === 'own_account')) {
        return false;
      }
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
  }, [rows, kpiBoxFilter, activeFilters, search]);

  const totalFilteredAmount = useMemo(
    () => filteredRows.reduce((s, r) => s + r.totalAmount, 0),
    [filteredRows]
  );

  // Grouping dimensions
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
          label: t(getLineStateLabelKey(r.state)),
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

  const eligibleDraftLinesForReport = useMemo(
    () => filteredRows.filter((r) => r.state === 'draft' && r.reportId === null && r.employeeUserId === data.user.id),
    [filteredRows, data.user.id]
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

  const filterSections = useMemo<SearchFilterOption[][]>(
    () => [
      [
        { key: 'state:draft', label: t('expenses.lineState.to_submit') },
        { key: 'state:submitted', label: t('expenses.state.submitted') },
        { key: 'state:approved', label: t('expenses.state.approved') },
        { key: 'state:posted', label: t('expenses.state.posted') },
        { key: 'state:paid', label: t('expenses.report.state.done') },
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
        ],
      },
      { key: 'category', label: t('expenses.search.groupCategory') },
      { key: 'employee', label: t('expenses.search.groupEmployee') },
      { key: 'state', label: t('expenses.search.groupStatus') },
      { key: 'payment_mode', label: t('expenses.search.groupMode') },
    ],
    [t]
  );

  const extraChips = useMemo<SearchExtraChip[]>(() => {
    if (!kpiBoxFilter) return [];
    const labelMap = {
      to_report: t('expenses.kpi.toReport'),
      under_validation: t('expenses.kpi.underValidation'),
      to_reimburse: t('expenses.kpi.toBeReimbursed'),
    };
    return [
      {
        key: `kpi-${kpiBoxFilter}`,
        label: labelMap[kpiBoxFilter],
        onRemove: () => {
          setKpiBoxFilter(null);
          setPage(1);
        },
      },
    ];
  }, [kpiBoxFilter, t]);

  const exportFields = useMemo<Array<ExportDialogField<ExpenseRow>>>(
    () => [
      { id: 'expenseNumber', label: t('expenses.col.number'), getter: (r) => r.expenseNumber, group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'expenseDate', label: t('expenses.col.date'), getter: (r) => r.expenseDate, group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'description', label: t('expenses.col.description'), getter: (r) => r.description, group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'categoryName', label: t('expenses.col.category'), getter: (r) => r.categoryName || '', group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'employeeName', label: t('expenses.col.employee'), getter: (r) => r.employeeName || '', group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'paymentMode', label: t('expenses.col.paymentMode'), getter: (r) => t(`expenses.mode.${r.paymentMode}`), group: t('expenses.export.grpAmount'), defaultSelected: true },
      { id: 'untaxedAmount', label: t('expenses.export.untaxedAmount'), getter: (r) => r.totalAmount - r.taxAmount, group: t('expenses.export.grpAmount') },
      { id: 'taxAmount', label: t('expenses.export.taxAmount'), getter: (r) => r.taxAmount, group: t('expenses.export.grpAmount') },
      { id: 'totalAmount', label: t('expenses.col.total'), getter: (r) => r.totalAmount, group: t('expenses.export.grpAmount'), defaultSelected: true },
      { id: 'state', label: t('expenses.col.state'), getter: (r) => t(getLineStateLabelKey(r.state)), group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'reference', label: t('expenses.export.reference'), getter: (r) => r.reference || '', group: t('expenses.export.grpAmount') },
      { id: 'reportId', label: t('expenses.report.colReport'), getter: (r) => (r.reportId ? `#${r.reportId}` : ''), group: t('expenses.export.grpMain') },
    ],
    [t]
  );

  // Handlers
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
      await loadListAndKpi();
    },
    [getToken, onToast, t, loadDetail, loadListAndKpi]
  );

  const handleQuickUploadReceipt = async (file: File) => {
    const mimeOk = ALLOWED_RECEIPT_MIME.has(file.type) || /\.(pdf|png|jpe?g|webp)$/i.test(file.name);
    if (!mimeOk) {
      onToast('err', t('expenses.receipt.typeInvalid', { name: file.name }));
      return;
    }
    if (file.size > MAX_RECEIPT_FILE_BYTES) {
      onToast('err', t('expenses.receipt.tooLarge', { name: file.name }));
      return;
    }
    const firstCat = categories.find((c) => c.isActive);
    if (!firstCat) {
      onToast('err', t('expenses.toast.validationCat'));
      return;
    }
    setBusy(true);
    try {
      const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || t('expenses.form.newTitle');
      const res = await apiRequest<{ expense: ExpenseRow }>('/api/expenses', getToken, {
        method: 'POST',
        body: JSON.stringify({
          description: cleanName,
          categoryId: firstCat.id,
          expenseDate: new Date().toISOString().slice(0, 10),
          quantity: 1,
          unitAmount: 1,
          totalAmount: 1,
          taxId: firstCat.defaultTaxId ?? null,
          paymentMode: 'own_account',
        }),
      });
      const newId = res.expense.id;
      await apiUploadBinary<{ attachment: ExpenseAttachmentRow }>(
        `/api/expenses/${newId}/attachments?fileName=${encodeURIComponent(file.name)}`,
        getToken,
        file
      );
      onToast('ok', t('expenses.toast.receiptUploaded', { name: file.name }));
      setSelectedDetailId(newId);
      setMode('detail');
      await loadDetail(newId);
      await loadListAndKpi();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleOpenDetail = (id: number) => {
    setSelectedDetailId(id);
    setMode('detail');
    void loadDetail(id);
  };

  const handleOpenReport = (reportId: number) => {
    setSelectedReportId(reportId);
    setMode('report_detail');
    void loadReportDetail(reportId);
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
        await loadListAndKpi();
      } else if (selectedDetailId) {
        await apiRequest(`/api/expenses/${selectedDetailId}`, getToken, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onToast('ok', t('expenses.toast.updated'));
        await loadDetail(selectedDetailId);
        await loadListAndKpi();
      }
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateReportConfirm = async (payload: {
    name: string;
    accountingDate: string;
    expenseIds: number[];
  }) => {
    setBusy(true);
    try {
      const res = await apiRequest<{ report: ExpenseReportRow }>(
        '/api/expense-reports',
        getToken,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      setCreateReportLines(null);
      setSelectedIds([]);
      onToast('ok', t('expenses.report.toastCreated', { number: res.report.reportNumber }));
      setSelectedReportId(res.report.id);
      setMode('report_detail');
      await loadReportDetail(res.report.id);
      await loadListAndKpi();
      await loadReportsList();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  // Expense line action handlers
  const handleSubmitExpense = async () => {
    if (!selectedDetailId) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ autoApproved?: boolean }>(
        `/api/expenses/${selectedDetailId}/submit`,
        getToken,
        { method: 'POST' }
      );
      onToast('ok', res.autoApproved ? t('expenses.toast.autoApproved') : t('expenses.toast.submitted'));
      await loadDetail(selectedDetailId);
      await loadListAndKpi();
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
      await loadListAndKpi();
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
      await loadListAndKpi();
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
      await loadListAndKpi();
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
        { method: 'POST', body: JSON.stringify({ lines }) }
      );
      setSplitOpen(false);
      onToast('ok', t('expenses.toast.split', { count: res.created?.length ?? lines.length }));
      setMode('list');
      setSelectedDetailId(null);
      setDetail(null);
      await loadListAndKpi();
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
      await apiRequest(`/api/expenses/${selectedDetailId}`, getToken, { method: 'DELETE' });
      onToast('ok', t('expenses.toast.deleted'));
      setMode('list');
      setSelectedDetailId(null);
      setDetail(null);
      await loadListAndKpi();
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
      await loadListAndKpi();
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
      const res = await apiRequest<{ postedCount?: number; journalEntries?: unknown[] }>(
        '/api/expenses/post',
        getToken,
        {
          method: 'POST',
          body: JSON.stringify({ expenseIds: postModalRows.map((r) => r.id), ...payload }),
        }
      );
      onToast(
        'ok',
        t('expenses.toast.posted', {
          count: res.postedCount ?? postModalRows.length,
          journals: res.journalEntries?.length ?? 1,
        })
      );
      setPostModalRows(null);
      setSelectedIds([]);
      if (mode === 'detail' && selectedDetailId) await loadDetail(selectedDetailId);
      await loadListAndKpi();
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
        body: JSON.stringify({ expenseIds: payModalRows.map((r) => r.id), ...payload }),
      });
      onToast('ok', t('expenses.toast.paid', { count: payModalRows.length }));
      setPayModalRows(null);
      setSelectedIds([]);
      if (mode === 'detail' && selectedDetailId) await loadDetail(selectedDetailId);
      await loadListAndKpi();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.payFailed')));
    } finally {
      setBusy(false);
    }
  };

  // Report action handlers
  const handleSaveReportMeta = async (payload: { name: string; accountingDate: string }) => {
    if (!selectedReportId) return;
    setBusy(true);
    try {
      await apiRequest(`/api/expense-reports/${selectedReportId}`, getToken, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      onToast('ok', t('expenses.report.toastUpdated'));
      await loadReportDetail(selectedReportId);
      await loadReportsList();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReport = async () => {
    if (!selectedReportId) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ autoApproved?: boolean }>(
        `/api/expense-reports/${selectedReportId}/submit`,
        getToken,
        { method: 'POST' }
      );
      onToast('ok', res.autoApproved ? t('expenses.toast.autoApproved') : t('expenses.toast.submitted'));
      await loadReportDetail(selectedReportId);
      await loadReportsList();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleApproveReport = async (confirmDuplicate = false) => {
    if (!selectedReportId) return;
    setBusy(true);
    try {
      await apiRequest(`/api/expense-reports/${selectedReportId}/approve`, getToken, {
        method: 'POST',
        body: JSON.stringify({ confirmDuplicate }),
      });
      setDupReportConfirmOpen(false);
      onToast('ok', t('expenses.toast.approved'));
      await loadReportDetail(selectedReportId);
      await loadReportsList();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleRefuseReport = async (reason: string) => {
    if (!selectedReportId) return;
    setBusy(true);
    try {
      await apiRequest(`/api/expense-reports/${selectedReportId}/refuse`, getToken, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setRefuseReportOpen(false);
      onToast('ok', t('expenses.toast.refused'));
      await loadReportDetail(selectedReportId);
      await loadReportsList();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handlePostReport = async (payload: {
    entryDate: string;
    paymentMethod: 'bank' | 'cash' | 'transfer' | 'giro';
    journalId: number | null;
  }) => {
    if (!selectedReportId) return;
    setBusy(true);
    try {
      await apiRequest(`/api/expense-reports/${selectedReportId}/post`, getToken, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setPostReportOpen(false);
      onToast('ok', t('expenses.report.toastPosted'));
      await loadReportDetail(selectedReportId);
      await loadReportsList();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.postFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handlePayReport = async (payload: {
    amount: number;
    paymentDate: string;
    paymentMethod: 'bank' | 'cash' | 'transfer' | 'giro';
    journalId: number | null;
    reference: string;
    notes: string;
  }) => {
    if (!selectedReportId) return;
    setBusy(true);
    try {
      await apiRequest(`/api/expense-reports/${selectedReportId}/pay`, getToken, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setPayReportOpen(false);
      onToast('ok', t('expenses.report.toastPaid'));
      await loadReportDetail(selectedReportId);
      await loadReportsList();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.payFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleResetReport = async (payload: { entryDate: string; reason: string }) => {
    if (!selectedReportId) return;
    setBusy(true);
    try {
      await apiRequest(`/api/expense-reports/${selectedReportId}/reset`, getToken, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setResetReportOpen(false);
      onToast('ok', t('expenses.toast.reset'));
      await loadReportDetail(selectedReportId);
      await loadReportsList();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteReport = async () => {
    if (!selectedReportId) return;
    setBusy(true);
    try {
      await apiRequest(`/api/expense-reports/${selectedReportId}`, getToken, { method: 'DELETE' });
      onToast('ok', t('expenses.report.toastDeleted'));
      setMode('list');
      setSelectedReportId(null);
      setReportDetail(null);
      await loadReportsList();
      await loadListAndKpi();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('err.expenses.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handlePrintReportPdf = async (
    reportId: number,
    reportNumber: string,
    langOverride?: PreferenceLanguage
  ) => {
    const targetLang: PreferenceLanguage = langOverride ?? (language === 'en' ? 'en' : 'id');
    setPrintingReportPdf(true);
    try {
      const { blob, filename } = await fetchDocumentPdfBlob(
        'expense_report',
        reportId,
        getToken,
        { fallbackDocNumber: reportNumber, lang: targetLang }
      );
      const blobUrl = URL.createObjectURL(blob);
      setReportPdfPreview((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return { blobUrl, blob, filename, reportId, reportNumber, lang: targetLang };
      });
    } catch (err) {
      onToast('err', translateApiError(err, t, t('print.errPreparePdf')));
    } finally {
      setPrintingReportPdf(false);
    }
  };

  const closeReportPdfPreview = () => {
    setReportPdfPreview((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });
  };

  // Messages loaders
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
        { method: 'POST', body: JSON.stringify(payload) }
      );
      return res.message ?? null;
    },
    [getToken]
  );

  const handleLoadReportMessages = useCallback(
    async (reportId: number): Promise<ExpenseMessageRow[]> => {
      const res = await apiRequest<{ messages: ExpenseMessageRow[] }>(
        `/api/expense-reports/${reportId}/messages`,
        getToken
      );
      return Array.isArray(res.messages) ? res.messages : [];
    },
    [getToken]
  );

  const handleCreateReportMessage = useCallback(
    async (
      reportId: number,
      payload: { type: 'message' | 'note' | 'activity'; body: string }
    ): Promise<ExpenseMessageRow | null> => {
      const res = await apiRequest<{ message: ExpenseMessageRow }>(
        `/api/expense-reports/${reportId}/messages`,
        getToken,
        { method: 'POST', body: JSON.stringify(payload) }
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
            await apiRequest(`/api/expenses/categories/${id}`, getToken, { method: 'DELETE' });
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

  // Report Detail Mode
  if (mode === 'report_detail') {
    return (
      <>
        <OdooExpenseReportFormSheet
          loading={loadingReportDetail}
          busy={busy}
          detail={reportDetail}
          accounts={data.accounts || []}
          currentUserId={data.user.id}
          currentAuthorName={data.user.displayName || data.user.email}
          companyName={companyName}
          permissions={permissions}
          accentColor={accentColor}
          onBack={() => {
            setMode('list');
            setSelectedReportId(null);
            setReportDetail(null);
          }}
          onSaveMeta={handleSaveReportMeta}
          onSubmit={handleSubmitReport}
          onApprove={() => handleApproveReport(false)}
          onOpenDuplicateApprove={() => setDupReportConfirmOpen(true)}
          onOpenRefuse={() => setRefuseReportOpen(true)}
          onOpenPost={() => setPostReportOpen(true)}
          onOpenPay={() => setPayReportOpen(true)}
          onOpenReset={() => setResetReportOpen(true)}
          onDelete={handleDeleteReport}
          onOpenLineDetail={(expenseId) => handleOpenDetail(expenseId)}
          onLoadMessages={handleLoadReportMessages}
          onCreateMessage={handleCreateReportMessage}
        />

        {refuseReportOpen && reportDetail?.report && (
          <RefuseReportModal
            report={reportDetail.report}
            busy={busy}
            onClose={() => setRefuseReportOpen(false)}
            onConfirm={handleRefuseReport}
          />
        )}
        {dupReportConfirmOpen && reportDetail?.report && (
          <DuplicateReportConfirmModal
            report={reportDetail.report}
            duplicatesByLine={reportDetail.duplicatesByLine}
            busy={busy}
            onClose={() => setDupReportConfirmOpen(false)}
            onConfirm={() => handleApproveReport(true)}
          />
        )}
        {postReportOpen && reportDetail?.report && (
          <PostReportModal
            report={reportDetail.report}
            journals={data.journals || []}
            accentColor={accentColor}
            busy={busy}
            onClose={() => setPostReportOpen(false)}
            onConfirm={handlePostReport}
          />
        )}
        {payReportOpen && reportDetail?.report && (
          <PayReportModal
            report={reportDetail.report}
            journals={data.journals || []}
            accentColor={accentColor}
            busy={busy}
            onClose={() => setPayReportOpen(false)}
            onConfirm={handlePayReport}
          />
        )}
        {resetReportOpen && reportDetail?.report && (
          <ResetReportModal
            report={reportDetail.report}
            busy={busy}
            onClose={() => setResetReportOpen(false)}
            onConfirm={handleResetReport}
          />
        )}
      </>
    );
  }

  // Expense Form / Detail Mode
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
          companyName={companyName}
          permissions={permissions}
          accentColor={accentColor}
          onBack={() => {
            if (selectedReportId && reportDetail) {
              setMode('report_detail');
              setSelectedDetailId(null);
              setDetail(null);
              void loadReportDetail(selectedReportId);
              return;
            }
            setMode('list');
            setSelectedDetailId(null);
            setDetail(null);
          }}
          onSave={handleSaveForm}
          onCreateReport={(exp) => setCreateReportLines([exp])}
          onOpenParentReport={(rptId) => handleOpenReport(rptId)}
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

        {createReportLines && (
          <CreateReportModal
            selectedExpenses={createReportLines}
            accentColor={accentColor}
            busy={busy}
            onClose={() => setCreateReportLines(null)}
            onConfirm={handleCreateReportConfirm}
          />
        )}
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

  // Reports List View (My Reports / Expense Reports)
  if (isReportsMenu) {
    return (
      <>
        <ExpenseReportsListView
          title={
            effectiveSubMenu === 'my_reports'
              ? t('expenses.title.my_reports')
              : t('expenses.title.reports')
          }
          scope={reportScopeParam}
          companyName={companyName}
          rows={reportRows}
          statusCounts={reportStatusCounts}
          loading={loadingReports}
          busy={busy || printingReportPdf}
          accentColor={accentColor}
          uiDensity={uiDensity}
          onOpenReport={handleOpenReport}
          onPrintReportPdf={(id, num) => handlePrintReportPdf(id, num)}
          onToast={onToast}
        />

        {reportPdfPreview && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-5"
            onClick={closeReportPdfPreview}
          >
            <div
              className="bg-white dark:bg-slate-900 rounded-md shadow-2xl border border-slate-200 dark:border-slate-700 w-full max-w-4xl h-[88vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/70">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    {t('expenses.report.printPreviewTitle', { number: reportPdfPreview.reportNumber })}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    {reportPdfPreview.filename}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <label
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-700 dark:text-slate-200"
                    title={t('print.docLangHint')}
                  >
                    <Globe className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                    <select
                      value={reportPdfPreview.lang}
                      disabled={printingReportPdf}
                      onChange={(e) =>
                        void handlePrintReportPdf(
                          reportPdfPreview.reportId,
                          reportPdfPreview.reportNumber,
                          e.target.value === 'en' ? 'en' : 'id'
                        )
                      }
                      aria-label={t('print.docLangLabel')}
                      className="bg-transparent text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer"
                    >
                      <option value="id">{t('print.docLangId')}</option>
                      <option value="en">{t('print.docLangEn')}</option>
                    </select>
                    {printingReportPdf && (
                      <Loader2 className="w-3 h-3 animate-spin text-slate-500" />
                    )}
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      triggerPdfBlobDownload(reportPdfPreview.blob, reportPdfPreview.filename)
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
                        const win = reportIframeRef.current?.contentWindow;
                        if (win) {
                          win.focus();
                          win.print();
                        }
                      } catch {
                        triggerPdfBlobDownload(reportPdfPreview.blob, reportPdfPreview.filename);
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
                    onClick={closeReportPdfPreview}
                    aria-label={t('common.close')}
                    className="p-1.5 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 bg-slate-200/70 dark:bg-slate-950 p-2 sm:p-3 overflow-hidden">
                <iframe
                  ref={reportIframeRef}
                  src={reportPdfPreview.blobUrl}
                  title={reportPdfPreview.filename}
                  className="w-full h-full bg-white rounded border border-slate-300 dark:border-slate-700"
                />
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // Selection bar actions on My Expenses list
  const primarySelectionActions: SelectionActionItem[] = [];
  if (permissions.canCreateReport && selectedRows.length > 0) {
    primarySelectionActions.push({
      id: 'create-report',
      label: t('expenses.report.btnCreate'),
      icon: <FolderPlus className="w-3.5 h-3.5" />,
      onClick: () => setCreateReportLines(selectedRows),
    });
  }
  if (permissions.canApproveAny && selectedRows.some((r) => r.state === 'submitted' && r.reportId === null)) {
    primarySelectionActions.push({
      id: 'bulk-approve',
      label: t('expenses.btn.approve'),
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
      onClick: async () => {
        const eligible = selectedRows.filter(
          (r) => r.state === 'submitted' && r.reportId === null && (permissions.isAdmin || r.employeeUserId !== data.user.id)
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
        await loadListAndKpi();
      },
    });
  }
  if (permissions.canPost && selectedRows.some((r) => r.state === 'approved' && r.reportId === null)) {
    primarySelectionActions.push({
      id: 'bulk-post',
      label: t('expenses.btn.post'),
      icon: <BookOpenCheck className="w-3.5 h-3.5" />,
      onClick: () => setPostModalRows(selectedRows.filter((r) => r.state === 'approved' && r.reportId === null)),
    });
  }
  if (
    permissions.canPay &&
    selectedRows.some((r) => r.state === 'posted' && r.reportId === null && r.paymentMode === 'own_account')
  ) {
    primarySelectionActions.push({
      id: 'bulk-pay',
      label: t('expenses.btn.pay'),
      icon: <Wallet className="w-3.5 h-3.5" />,
      onClick: () =>
        setPayModalRows(
          selectedRows.filter((r) => r.state === 'posted' && r.reportId === null && r.paymentMode === 'own_account')
        ),
    });
  }

  const menuSelectionActions: SelectionActionItem[] = [
    {
      id: 'export',
      label: t('expenses.btn.export'),
      icon: <Download className="w-3.5 h-3.5" />,
      onClick: () => setExportOpen(true),
    },
  ];

  const renderExpenseRow = (row: ExpenseRow) => {
    const isSelected = selectedSet.has(row.id);
    const hasActivity = row.state === 'submitted' || row.state === 'approved';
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
        <td className={`${cellPad} text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums`}>
          {formatDate(row.expenseDate)}
        </td>
        <td className={`${cellPad} text-slate-900 dark:text-slate-100 max-w-[260px]`}>
          <div className="font-medium truncate" title={row.description}>
            {row.description}
          </div>
          <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
            {row.expenseNumber}
            {row.categoryName ? ` · ${row.categoryName}` : ''}
          </div>
        </td>
        <td className={`${cellPad} text-slate-700 dark:text-slate-300 whitespace-nowrap`}>
          {row.employeeName}
        </td>
        <td className={`${cellPad} text-slate-600 dark:text-slate-300 whitespace-nowrap`}>
          {row.paymentMode === 'own_account'
            ? t('expenses.mode.ownShort')
            : t('expenses.mode.companyShort')}
        </td>
        <td className={`${cellPad} text-center whitespace-nowrap`}>
          {hasActivity ? (
            <span
              className="inline-flex items-center justify-center text-amber-600 dark:text-amber-400"
              title={t('expenses.report.activityPending')}
            >
              <Clock className="w-3.5 h-3.5" />
            </span>
          ) : (
            <span className="text-slate-300 dark:text-slate-600">-</span>
          )}
        </td>
        <td className={`${cellPad} text-slate-600 dark:text-slate-300 whitespace-nowrap`}>
          {companyName}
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
        <td className={`${cellPad} text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap`}>
          {formatIDR(row.totalAmount)}
        </td>
        <td className={`${cellPad} whitespace-nowrap`}>
          <span
            className={`px-2 py-0.5 text-[11px] font-medium rounded border ${getExpenseStateBadgeClass(row.state)}`}
          >
            {t(getLineStateLabelKey(row.state))}
          </span>
        </td>
      </tr>
    );
  };

  const hasActiveFilter = Boolean(search.trim() || activeFilters.length > 0 || kpiBoxFilter);

  // 3-Box Odoo KPI Strip: To Report -> Under Validation -> To Be Reimbursed
  const kpiStrip = (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
      <button
        type="button"
        onClick={() => setKpiBoxFilter((prev) => (prev === 'to_report' ? null : 'to_report'))}
        className={`px-3.5 py-2 rounded-md border text-left transition-colors flex items-center justify-between gap-3 ${
          kpiBoxFilter === 'to_report'
            ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/50'
            : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            {t('expenses.kpi.toReport')}
          </div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {formatIDR(kpi?.toReport.totalAmount ?? 0)}
          </div>
        </div>
        <span className="px-2 py-0.5 rounded text-[11px] font-semibold tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
          {kpi?.toReport.count ?? 0}
        </span>
      </button>

      <button
        type="button"
        onClick={() =>
          setKpiBoxFilter((prev) => (prev === 'under_validation' ? null : 'under_validation'))
        }
        className={`px-3.5 py-2 rounded-md border text-left transition-colors flex items-center justify-between gap-3 ${
          kpiBoxFilter === 'under_validation'
            ? 'border-amber-500 bg-amber-50/80 dark:bg-amber-950/50'
            : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            {t('expenses.kpi.underValidation')}
          </div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {formatIDR(kpi?.underValidation.totalAmount ?? 0)}
          </div>
        </div>
        <span className="px-2 py-0.5 rounded text-[11px] font-semibold tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
          {kpi?.underValidation.count ?? 0}
        </span>
      </button>

      <button
        type="button"
        onClick={() => setKpiBoxFilter((prev) => (prev === 'to_reimburse' ? null : 'to_reimburse'))}
        className={`px-3.5 py-2 rounded-md border text-left transition-colors flex items-center justify-between gap-3 ${
          kpiBoxFilter === 'to_reimburse'
            ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/50'
            : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            {t('expenses.kpi.toBeReimbursed')}
          </div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {formatIDR(kpi?.toBeReimbursed.totalAmount ?? 0)}
          </div>
        </div>
        <span className="px-2 py-0.5 rounded text-[11px] font-semibold tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
          {kpi?.toBeReimbursed.count ?? 0}
        </span>
      </button>
    </div>
  );

  return (
    <OdooListPage
      toolbar={{
        leftContent: (
          <div className="flex items-center gap-1.5 flex-wrap">
            {permissions.canCreate && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDetailId(null);
                    setDetail(null);
                    setMode('new');
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1 shadow-xs"
                  style={{ backgroundColor: accentColor }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('expenses.btn.new')}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => quickUploadRef.current?.click()}
                  className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1 disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t('expenses.btn.upload')}</span>
                </button>
                <input
                  ref={quickUploadRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleQuickUploadReceipt(f);
                    e.target.value = '';
                  }}
                />
              </>
            )}
            {permissions.canCreateReport && (
              <button
                type="button"
                disabled={busy || (selectedRows.length === 0 && eligibleDraftLinesForReport.length === 0)}
                onClick={() =>
                  setCreateReportLines(
                    selectedRows.length > 0 ? selectedRows : eligibleDraftLinesForReport
                  )
                }
                className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1 disabled:opacity-50"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>{t('expenses.report.btnCreate')}</span>
              </button>
            )}
            <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap ml-1">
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
          {createReportLines && (
            <CreateReportModal
              selectedExpenses={createReportLines}
              accentColor={accentColor}
              busy={busy}
              onClose={() => setCreateReportLines(null)}
              onConfirm={handleCreateReportConfirm}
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
            <th className="py-2.5 px-3.5 whitespace-nowrap">{t('expenses.col.date')}</th>
            <th className="py-2.5 px-3.5 min-w-[200px]">{t('expenses.col.description')}</th>
            <th className="py-2.5 px-3.5 whitespace-nowrap">{t('expenses.col.employee')}</th>
            <th className="py-2.5 px-3.5 whitespace-nowrap">{t('expenses.col.paymentMode')}</th>
            <th className="py-2.5 px-3.5 text-center whitespace-nowrap">{t('expenses.col.activities')}</th>
            <th className="py-2.5 px-3.5 whitespace-nowrap">{t('expenses.report.colCompany')}</th>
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
                    setKpiBoxFilter(null);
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
