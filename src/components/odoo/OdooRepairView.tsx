import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Plus,
  RotateCcw,
  Star,
  Wrench,
  X,
} from 'lucide-react';
import type { ErpWorkspace } from '../../types/erp';
import { ApiError, apiRequest } from '../../lib/api';
import { translateApiError } from '../../lib/apiErrors';
import { fetchDocumentPdfBlob, triggerPdfBlobDownload } from '../../lib/documentPrint';
import { formatDate, formatGroupMonthLabel, formatIDR, formatQty } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { type GroupDimensionSpec, useGroupedRows } from '../../lib/useGroupedRows';
import { OdooExportDialog, type ExportDialogField } from './OdooExportDialog';
import { OdooGroupExpandControls, OdooGroupedRows } from './OdooGroupedTable';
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
import { SELECTED_ROW_CLASS, type SelectionActionItem } from './OdooSelectionBar';
import { SkeletonTable } from '../ui/Skeleton';
import {
  OdooRepairFormSheet,
  type RepairFormSavePayload,
  type RepairWorkflowAction,
} from './repair/OdooRepairFormSheet';
import {
  type RepairLookupsPayload,
  type RepairMessageRow,
  type RepairOrderDetail,
  type RepairOrderRow,
  type RepairSettingsPayload,
  type RepairSubMenu,
  getRepairPermissions,
  getRepairStateBadgeClass,
  getRepairStateLabelKey,
  normalizeRepairUiState,
} from './repair/repairTypes';

const PAGE_SIZE = 50;

const EMPTY_LOOKUPS: RepairLookupsPayload = {
  products: [],
  partners: [],
  lots: [],
  rejects: [],
  customerDos: [],
  users: [],
  taxes: [],
  pricelists: [],
};

export interface OdooRepairViewProps {
  data: ErpWorkspace;
  subMenu?: RepairSubMenu;
  getToken: () => Promise<string | null>;
  onToast: (type: 'ok' | 'err', text: string) => void;
  onJumpToSalesOrder?: (soId: number) => void;
  onJumpToInvoice?: (invoiceId: number) => void;
  jumpRepairId?: number | null;
  onConsumeJumpRepairId?: () => void;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function OdooRepairView({
  data,
  getToken,
  onToast,
  onJumpToSalesOrder,
  onJumpToInvoice,
  jumpRepairId,
  onConsumeJumpRepairId,
}: OdooRepairViewProps) {
  const { t, language } = useI18n();
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const rowPad = getOdooListRowPad(data.appSettings?.uiDensity);
  const permissions = useMemo(
    () => getRepairPermissions(data.user, data.activeCompany),
    [data.user, data.activeCompany]
  );
  const activeCompanyId = data.activeCompany?.id ?? null;

  const [rows, setRows] = useState<RepairOrderRow[]>([]);
  const [lookups, setLookups] = useState<RepairLookupsPayload>(EMPTY_LOOKUPS);
  const [settings, setSettings] = useState<RepairSettingsPayload | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [groupByKeys, setGroupByKeys] = useState<string[]>([]);
  const [kpiFilter, setKpiFilter] = useState<'confirmed' | 'under_repair' | 'late' | null>(null);
  const [period] = useState<'all'>('all');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showExport, setShowExport] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [creatingFromReject, setCreatingFromReject] = useState<number | null>(null);

  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [isNewForm, setIsNewForm] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<RepairOrderDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Keep volatile callbacks in refs so loadList/loadDetail identities stay stable across toast renders
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;
  const tRef = useRef(t);
  tRef.current = t;

  const loadList = useCallback(async () => {
    if (!activeCompanyId) return;
    setLoadingList(true);
    try {
      const [listRes, lookupRes, settingsRes] = await Promise.all([
        apiRequest<RepairOrderRow[]>('/api/repair', getTokenRef.current),
        apiRequest<RepairLookupsPayload>('/api/repair/lookups', getTokenRef.current),
        apiRequest<RepairSettingsPayload>('/api/repair/settings', getTokenRef.current),
      ]);
      setRows(Array.isArray(listRes) ? listRes : []);
      setLookups(lookupRes || EMPTY_LOOKUPS);
      setSettings(settingsRes || null);
    } catch (err) {
      onToastRef.current('err', translateApiError(err, tRef.current, tRef.current('repair.toast.loadErr')));
    } finally {
      setLoadingList(false);
    }
  }, [activeCompanyId]);

  // Reset form/selection strictly when switching company (never on toast or loader churn)
  useEffect(() => {
    setMode('list');
    setSelectedDetail(null);
    setSelectedIds(new Set());
  }, [activeCompanyId]);

  // Load repair list separately only when company changes
  useEffect(() => {
    void loadList();
  }, [activeCompanyId, loadList]);

  const loadDetail = useCallback(async (id: number) => {
    setLoadingDetail(true);
    try {
      const detail = await apiRequest<RepairOrderDetail>(`/api/repair/${id}`, getTokenRef.current);
      setSelectedDetail(detail);
    } catch (err) {
      onToastRef.current('err', translateApiError(err, tRef.current, tRef.current('repair.toast.loadErr')));
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const openNewForm = () => {
    setIsNewForm(true);
    setSelectedDetail(null);
    setMode('form');
  };

  const openExistingForm = (id: number) => {
    setIsNewForm(false);
    setMode('form');
    void loadDetail(id);
  };

  useEffect(() => {
    if (!jumpRepairId) return;
    setIsNewForm(false);
    setMode('form');
    void loadDetail(jumpRepairId);
    onConsumeJumpRepairId?.();
  }, [jumpRepairId, loadDetail, onConsumeJumpRepairId]);

  const handleSaveForm = async (payload: RepairFormSavePayload): Promise<boolean> => {
    setBusyAction('save');
    try {
      if (isNewForm) {
        const created = await apiRequest<{ id: number }>('/api/repair', getTokenRef.current, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onToastRef.current('ok', tRef.current('repair.toast.saved'));
        setIsNewForm(false);
        await Promise.all([loadList(), loadDetail(created.id)]);
      } else if (selectedDetail) {
        await apiRequest(`/api/repair/${selectedDetail.id}`, getTokenRef.current, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onToastRef.current('ok', tRef.current('repair.toast.saved'));
        await Promise.all([loadList(), loadDetail(selectedDetail.id)]);
      }
      return true;
    } catch (err) {
      onToastRef.current('err', translateApiError(err, tRef.current, tRef.current('repair.toast.saveErr')));
      return false;
    } finally {
      setBusyAction(null);
    }
  };

  const handleWorkflowAction = async (
    action: RepairWorkflowAction,
    options?: { confirmEmpty?: boolean }
  ): Promise<{ ok: boolean; code?: string; message?: string; invoiceId?: number }> => {
    if (!selectedDetail) return { ok: false };
    setBusyAction(action);
    const pathMap: Record<RepairWorkflowAction, string> = {
      confirm: 'confirm',
      start: 'start',
      end: 'end',
      cancel: 'cancel',
      set_to_quotation: 'set-to-quotation',
      create_quotation: 'create-quotation',
      create_invoice: 'create-invoice',
    };
    try {
      const bodyPayload =
        action === 'end' && options?.confirmEmpty
          ? JSON.stringify({ confirmEmpty: true })
          : undefined;
      const res = await apiRequest<{ invoice?: { id: number } }>(
        `/api/repair/${selectedDetail.id}/${pathMap[action]}`,
        getTokenRef.current,
        {
          method: 'POST',
          ...(bodyPayload ? { body: bodyPayload } : {}),
        }
      );
      onToastRef.current('ok', tRef.current(`repair.toast.action_${action}`));
      await Promise.all([loadList(), loadDetail(selectedDetail.id)]);
      if (action === 'create_invoice' && res?.invoice?.id && onJumpToInvoice) {
        onJumpToInvoice(res.invoice.id);
      }
      return { ok: true, invoiceId: res?.invoice?.id };
    } catch (err) {
      const msg = translateApiError(err, tRef.current, tRef.current('repair.toast.saveErr'));
      onToastRef.current('err', msg);
      return {
        ok: false,
        code: err instanceof ApiError ? err.code : undefined,
        message: msg,
      };
    } finally {
      setBusyAction(null);
    }
  };

  const handleDelete = async () => {
    if (!selectedDetail) return;
    setBusyAction('delete');
    try {
      await apiRequest(`/api/repair/${selectedDetail.id}`, getToken, {
        method: 'DELETE',
      });
      onToast('ok', t('repair.toast.deleted'));
      setMode('list');
      setSelectedDetail(null);
      await loadList();
    } catch (err) {
      onToast('err', translateApiError(err, t, t('repair.toast.saveErr')));
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrintPdf = async () => {
    if (!selectedDetail) return;
    setBusyAction('pdf');
    try {
      const { blob, filename } = await fetchDocumentPdfBlob(
        'repair_order',
        selectedDetail.id,
        getToken,
        {
          fallbackDocNumber: selectedDetail.repairNumber,
          lang: language === 'en' ? 'en' : 'id',
        }
      );
      triggerPdfBlobDownload(blob, filename || `Repair_Order_${selectedDetail.repairNumber}.pdf`);
    } catch (err) {
      onToast('err', translateApiError(err, t, t('repair.toast.pdfErr')));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateFromReject = async (rejectId: number) => {
    setCreatingFromReject(rejectId);
    try {
      const created = await apiRequest<{ id: number }>(
        `/api/repair/from-reject/${rejectId}`,
        getToken,
        { method: 'POST' }
      );
      setShowRejectModal(false);
      onToast('ok', t('repair.toast.createdFromReject'));
      await loadList();
      openExistingForm(created.id);
    } catch (err) {
      onToast('err', translateApiError(err, t, t('repair.toast.saveErr')));
    } finally {
      setCreatingFromReject(null);
    }
  };

  const handleLoadMessages = useCallback(
    async (repairId: number): Promise<RepairMessageRow[]> => {
      const detail = await apiRequest<RepairOrderDetail>(`/api/repair/${repairId}`, getToken);
      return detail?.messages ?? [];
    },
    [getToken]
  );

  const handleCreateMessage = useCallback(
    async (
      repairId: number,
      payload: { type: 'message' | 'note' | 'activity'; body: string }
    ): Promise<RepairMessageRow | null> => {
      return apiRequest<RepairMessageRow>(`/api/repair/${repairId}/messages`, getToken, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    [getToken]
  );

  const today = todayIso();
  const kpi = useMemo(() => {
    let confirmed = 0;
    let underRepair = 0;
    let late = 0;
    for (const r of rows) {
      if (r.state === 'confirmed') confirmed += 1;
      if (r.state === 'under_repair') underRepair += 1;
      if (
        r.scheduledDate &&
        r.scheduledDate < today &&
        !['done', 'cancel'].includes(r.state)
      ) {
        late += 1;
      }
    }
    return { confirmed, underRepair, late };
  }, [rows, today]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (period === 'all') {
        // default 'all' — keep all dates
      }
      if (kpiFilter === 'confirmed' && r.state !== 'confirmed') return false;
      if (kpiFilter === 'under_repair' && r.state !== 'under_repair') return false;
      if (
        kpiFilter === 'late' &&
        (!r.scheduledDate || r.scheduledDate >= today || ['done', 'cancel'].includes(r.state))
      ) {
        return false;
      }
      if (activeFilters.length > 0) {
        const stateFilters = activeFilters.filter((f) => f.startsWith('state:'));
        const rowState = normalizeRepairUiState(r.state);
        if (stateFilters.length > 0 && !stateFilters.includes(`state:${rowState}`)) return false;
        if (activeFilters.includes('warranty') && !(r.effectiveUnderWarranty ?? r.underWarranty)) return false;
        if (activeFilters.includes('urgent') && r.priority !== 'urgent') return false;
      }
      if (q) {
        const hay = [
          r.repairNumber,
          r.description,
          r.partnerName,
          r.productName,
          r.productSku,
          r.lotNumber,
          r.responsibleName,
          r.tags,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, search, activeFilters, kpiFilter, period, today]);

  useEffect(() => {
    setPage(1);
  }, [search, activeFilters, kpiFilter, groupByKeys]);

  const filterSections = useMemo<SearchFilterOption[][]>(
    () => [
      [
        { key: 'state:quotation', label: t('repair.state.quotation') },
        { key: 'state:confirmed', label: t('repair.state.confirmed') },
        { key: 'state:under_repair', label: t('repair.state.under_repair') },
        { key: 'state:to_be_invoiced', label: t('repair.state.to_be_invoiced') },
        { key: 'state:done', label: t('repair.state.done') },
        { key: 'state:cancel', label: t('repair.state.cancel') },
      ],
      [
        { key: 'warranty', label: t('repair.field.warrantyBadge') },
        { key: 'urgent', label: t('repair.priority.urgent') },
      ],
    ],
    [t]
  );

  const groupOptions = useMemo<SearchGroupOption[]>(
    () => [
      { key: 'state', label: t('repair.col.status') },
      { key: 'partner', label: t('repair.col.partner') },
      { key: 'product', label: t('repair.col.product') },
      { key: 'month', label: t('repair.group.month') },
    ],
    [t]
  );

  const groupDimensions = useMemo<Record<string, GroupDimensionSpec<RepairOrderRow>>>(
    () => ({
      state: {
        key: 'state',
        getValue: (r) => ({
          key: r.state,
          label: t(getRepairStateLabelKey(r.state)),
          sortKey: r.state,
          hasValue: true,
        }),
      },
      partner: {
        key: 'partner',
        getValue: (r) => ({
          key: r.partnerId ? String(r.partnerId) : 'none',
          label: r.partnerName || t('repair.ph.noPartner'),
          sortKey: r.partnerName || '',
          hasValue: Boolean(r.partnerName),
        }),
      },
      product: {
        key: 'product',
        getValue: (r) => ({
          key: String(r.productId),
          label: r.productName || `#${r.productId}`,
          sortKey: r.productName || '',
          hasValue: Boolean(r.productName),
        }),
      },
      month: {
        key: 'month',
        isDate: true,
        getValue: (r) => {
          const ym = (r.scheduledDate || '').slice(0, 7);
          return {
            key: ym || 'none',
            label: ym ? formatGroupMonthLabel(r.scheduledDate || '', language) : t('repair.group.noDate'),
            sortKey: ym,
            hasValue: Boolean(ym),
          };
        },
      },
    }),
    [language, t]
  );

  const grouping = useGroupedRows<RepairOrderRow>({
    items: filteredRows,
    groupByKeys,
    dimensions: groupDimensions,
    getId: (r) => r.id,
    getSubtotal: (r) => Number(r.amountTotal ?? r.totalPartsAmount ?? 0),
    language,
  });

  const extraChips = useMemo<SearchExtraChip[]>(() => {
    const chips: SearchExtraChip[] = [];
    if (kpiFilter) {
      const labelMap = {
        confirmed: t('repair.kpi.confirmed'),
        under_repair: t('repair.kpi.underRepair'),
        late: t('repair.kpi.late'),
      };
      chips.push({
        key: `kpi:${kpiFilter}`,
        label: labelMap[kpiFilter],
        onRemove: () => setKpiFilter(null),
      });
    }
    return chips;
  }, [kpiFilter, t]);

  const totalCount = filteredRows.length;
  const startIdx = (page - 1) * PAGE_SIZE;
  const pageRows = useMemo(
    () => (grouping.isGrouped ? filteredRows : filteredRows.slice(startIdx, startIdx + PAGE_SIZE)),
    [filteredRows, grouping.isGrouped, startIdx]
  );

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectMany = (ids: readonly number[]) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allSelected = ids.every((id) => next.has(id));
      for (const id of ids) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const toggleAllVisible = () => toggleSelectMany(pageRows.map((r) => r.id));

  const selectedRows = useMemo(
    () => filteredRows.filter((r) => selectedIds.has(r.id)),
    [filteredRows, selectedIds]
  );

  const selectionMenuActions = useMemo<SelectionActionItem[]>(
    () => [
      {
        id: 'export',
        label: t('common.exportXlsxCsv'),
        icon: <Download className="w-3.5 h-3.5" />,
        onClick: () => setShowExport(true),
      },
    ],
    [t]
  );

  const exportFields = useMemo<Array<ExportDialogField<RepairOrderRow>>>(
    () => [
      { id: 'repairNumber', label: t('repair.col.ref'), getter: (r) => r.repairNumber, defaultSelected: true },
      { id: 'description', label: t('repair.field.description'), getter: (r) => r.description || '', defaultSelected: false },
      { id: 'productName', label: t('repair.col.product'), getter: (r) => r.productName || '', defaultSelected: true },
      { id: 'partnerName', label: t('repair.col.partner'), getter: (r) => r.partnerName || '', defaultSelected: true },
      { id: 'scheduledDate', label: t('repair.col.scheduledDate'), getter: (r) => r.scheduledDate || '', defaultSelected: true },
      { id: 'responsibleName', label: t('repair.col.responsible'), getter: (r) => r.responsibleName || '', defaultSelected: true },
      { id: 'state', label: t('repair.col.status'), getter: (r) => t(getRepairStateLabelKey(r.state)), defaultSelected: true },
      { id: 'amountTotal', label: t('repair.col.total'), getter: (r) => Number(r.amountTotal ?? r.totalPartsAmount ?? 0), defaultSelected: true },
      { id: 'lotNumber', label: t('repair.col.lot'), getter: (r) => r.lotNumber || '' },
      { id: 'qty', label: t('repair.field.qty'), getter: (r) => Number(r.qty || 0) },
      { id: 'priority', label: t('repair.col.priority'), getter: (r) => t(`repair.priority.${r.priority}`) },
      { id: 'partsAvailability', label: t('repair.col.availability'), getter: (r) => t(`repair.avail.${r.partsAvailability}`) },
    ],
    [t]
  );

  if (mode === 'form') {
    return (
      <OdooRepairFormSheet
        detail={selectedDetail}
        isNew={isNewForm}
        loading={loadingDetail}
        busyAction={busyAction}
        accentColor={accentColor}
        companyName={data.activeCompany?.legalName || ''}
        currentAuthorName={data.user?.displayName || data.user?.email || 'User'}
        currentUserId={data.user?.id ?? null}
        permissions={permissions}
        lookups={lookups}
        settings={settings}
        onBack={() => {
          setMode('list');
          setSelectedDetail(null);
        }}
        onSave={handleSaveForm}
        onAction={handleWorkflowAction}
        onPrintPdf={handlePrintPdf}
        onDelete={handleDelete}
        onLoadMessages={handleLoadMessages}
        onCreateMessage={handleCreateMessage}
        onJumpToSalesOrder={onJumpToSalesOrder}
        onJumpToInvoice={onJumpToInvoice}
      />
    );
  }

  const renderRow = (r: RepairOrderRow) => {
    const isSel = selectedIds.has(r.id);
    const isLate =
      Boolean(r.scheduledDate) &&
      (r.scheduledDate || '') < today &&
      !['done', 'cancel'].includes(r.state);
    const rowTotal = Number(r.amountTotal ?? r.totalPartsAmount ?? 0);
    return (
      <tr
        key={r.id}
        onClick={() => openExistingForm(r.id)}
        className={`cursor-pointer transition-colors ${isSel ? SELECTED_ROW_CLASS : ODOO_LIST_ROW_HOVER_CLASS}`}
      >
        <td className={`${rowPad} w-9`} onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={isSel}
            onChange={() => toggleSelect(r.id)}
            aria-label={r.repairNumber}
            className="rounded border-slate-300 dark:border-slate-600 accent-emerald-600 cursor-pointer"
          />
        </td>
        <td className={`${rowPad} font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap`}>
          <div className="inline-flex items-center gap-1.5">
            {r.priority === 'urgent' && (
              <Star className="w-3 h-3 text-amber-500 shrink-0" fill="currentColor" />
            )}
            <span>{r.repairNumber}</span>
          </div>
        </td>
        <td className={`${rowPad} text-slate-800 dark:text-slate-200 max-w-[240px] truncate`}>
          {r.productName || `#${r.productId}`}
        </td>
        <td className={`${rowPad} text-slate-800 dark:text-slate-200 max-w-[200px] truncate`}>
          {r.partnerName || '-'}
        </td>
        <td
          className={`${rowPad} font-mono whitespace-nowrap ${
            isLate ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {r.scheduledDate ? formatDate(r.scheduledDate) : '-'}
        </td>
        <td className={`${rowPad} text-slate-700 dark:text-slate-300 whitespace-nowrap`}>
          {r.responsibleName || '-'}
        </td>
        <td className={`${rowPad} whitespace-nowrap`}>
          <span
            className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border ${getRepairStateBadgeClass(r.state)}`}
          >
            {t(getRepairStateLabelKey(r.state))}
          </span>
        </td>
        <td className={`${rowPad} text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap`}>
          {formatIDR(rowTotal)}
        </td>
      </tr>
    );
  };

  return (
    <OdooListPage
      toolbar={{
        leftContent: (
          <div className="flex items-center gap-2 flex-wrap">
            {permissions.canCreate && (
              <button
                type="button"
                onClick={openNewForm}
                className="px-3 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5"
                style={{ backgroundColor: accentColor }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('repair.action.new')}</span>
              </button>
            )}
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {t('app.repair')}
            </span>
            {permissions.canCreate && (
              <button
                type="button"
                onClick={() => setShowRejectModal(true)}
                className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('repair.action.fromReject')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowExport(true)}
              className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1"
              title={t('common.exportXlsxCsv')}
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>
        ),
        selection:
          selectedIds.size > 0
            ? {
                count: selectedIds.size,
                onClear: () => setSelectedIds(new Set()),
                menuActions: selectionMenuActions,
              }
            : undefined,
        searchBar: (
          <OdooSearchBar
            storageKey="repair_orders"
            accentColor={accentColor}
            search={search}
            onSearchChange={setSearch}
            placeholder={t('repair.searchPh')}
            filterSections={filterSections}
            activeFilters={activeFilters}
            onToggleFilter={(key) =>
              setActiveFilters((prev) =>
                prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
              )
            }
            groupOptions={groupOptions}
            groupByKeys={groupByKeys}
            onChangeGroupByKeys={setGroupByKeys}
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
            <div className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <span>
                {totalCount === 0
                  ? '0'
                  : `${(page - 1) * PAGE_SIZE + 1}-${Math.min(page * PAGE_SIZE, totalCount)}`}{' '}
                / {totalCount}
              </span>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-1.5 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 disabled:opacity-40"
                aria-label="Prev"
              >
                ‹
              </button>
              <button
                type="button"
                disabled={page * PAGE_SIZE >= totalCount}
                onClick={() => setPage((p) => p + 1)}
                className="px-1.5 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 disabled:opacity-40"
                aria-label="Next"
              >
                ›
              </button>
            </div>
          </div>
        ),
      }}
      kpiStrip={
        <div className="grid grid-cols-3 gap-3 max-w-2xl">
          {[
            {
              key: 'confirmed' as const,
              label: t('repair.kpi.confirmed'),
              count: kpi.confirmed,
              icon: CheckCircle2,
              tone: 'text-sky-700 dark:text-sky-300',
              ring: 'border-sky-400 bg-sky-50/70 dark:bg-sky-950/40',
            },
            {
              key: 'under_repair' as const,
              label: t('repair.kpi.underRepair'),
              count: kpi.underRepair,
              icon: Wrench,
              tone: 'text-amber-700 dark:text-amber-300',
              ring: 'border-amber-400 bg-amber-50/70 dark:bg-amber-950/40',
            },
            {
              key: 'late' as const,
              label: t('repair.kpi.late'),
              count: kpi.late,
              icon: AlertCircle,
              tone: 'text-rose-700 dark:text-rose-300',
              ring: 'border-rose-400 bg-rose-50/70 dark:bg-rose-950/40',
            },
          ].map((card) => {
            const Icon = card.icon;
            const active = kpiFilter === card.key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => setKpiFilter((prev) => (prev === card.key ? null : card.key))}
                className={`text-left px-3 py-2 rounded border transition-colors flex items-center justify-between gap-2 ${
                  active
                    ? card.ring
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {card.label}
                  </div>
                  <div className={`text-lg font-bold font-mono tabular-nums ${card.tone}`}>
                    {card.count}
                  </div>
                </div>
                <Icon className={`w-4 h-4 shrink-0 ${card.tone}`} />
              </button>
            );
          })}
        </div>
      }
      afterTable={
        <>
          <OdooExportDialog<RepairOrderRow>
            isOpen={showExport}
            moduleKey="repair_orders"
            moduleLabel={t('app.repair')}
            fields={exportFields}
            rows={filteredRows}
            selectedRows={selectedRows}
            filePrefix="Repair_Orders"
            sheetName="RepairOrders"
            accentColor={accentColor}
            onClose={() => setShowExport(false)}
            onExported={(msg) => onToast('ok', msg)}
          />

          {showRejectModal && (
            <div
              className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
              onClick={() => setShowRejectModal(false)}
            >
              <div
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl w-full max-w-xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {t('repair.modal.fromRejectTitle')}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowRejectModal(false)}
                    aria-label={t('common.close')}
                  >
                    <X className="w-4 h-4 text-slate-500" />
                  </button>
                </div>
                <div className="p-4 max-h-[60vh] overflow-y-auto space-y-2 text-xs">
                  {lookups.rejects.length === 0 ? (
                    <div className="py-8 text-center text-slate-500 dark:text-slate-400">
                      <Clock className="w-5 h-5 mx-auto mb-1 opacity-60" />
                      <p>{t('repair.modal.noRejects')}</p>
                    </div>
                  ) : (
                    lookups.rejects.map((rej) => {
                      const prod = lookups.products.find((p) => p.id === rej.productId);
                      return (
                        <div
                          key={rej.id}
                          className="p-3 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {rej.rejectNumber}
                            </div>
                            <div className="text-slate-600 dark:text-slate-300 truncate">
                              {prod?.name || `#${rej.productId}`} · {formatQty(Number(rej.qtyRemaining || 0))} · {rej.locationCode}
                            </div>
                            {rej.reason && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {rej.reason}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={creatingFromReject === rej.id}
                            onClick={() => void handleCreateFromReject(rej.id)}
                            className="px-3 py-1.5 rounded text-white text-xs font-semibold shrink-0 disabled:opacity-60"
                            style={{ backgroundColor: accentColor }}
                          >
                            {t('repair.action.create')}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      }
    >
      {loadingList ? (
        <div className="p-4">
          <SkeletonTable rows={8} cols={8} />
        </div>
      ) : filteredRows.length === 0 ? (
        <OdooSearchEmptyState
          onReset={() => {
            setSearch('');
            setActiveFilters([]);
            setKpiFilter(null);
          }}
        />
      ) : (
        <table className="w-full border-collapse text-left">
          <thead className="sticky top-0 z-10">
            <tr className={ODOO_LIST_THEAD_ROW_CLASS}>
              <th className={`${rowPad} w-9`}>
                <input
                  type="checkbox"
                  checked={pageRows.length > 0 && pageRows.every((r) => selectedIds.has(r.id))}
                  onChange={toggleAllVisible}
                  aria-label={t('expenses.col.selectAllAria')}
                  className="rounded border-slate-300 dark:border-slate-600 accent-emerald-600 cursor-pointer"
                />
              </th>
              <th className={rowPad}>{t('repair.col.ref')}</th>
              <th className={rowPad}>{t('repair.col.product')}</th>
              <th className={rowPad}>{t('repair.col.partner')}</th>
              <th className={rowPad}>{t('repair.col.scheduledDate')}</th>
              <th className={rowPad}>{t('repair.col.responsible')}</th>
              <th className={rowPad}>{t('repair.col.status')}</th>
              <th className={`${rowPad} text-right`}>{t('repair.col.total')}</th>
            </tr>
          </thead>
          <tbody className={ODOO_LIST_TBODY_CLASS}>
            {grouping.isGrouped ? (
              <OdooGroupedRows<RepairOrderRow>
                nodes={grouping.tree}
                colSpan={8}
                isExpanded={grouping.isExpanded}
                onToggleGroup={grouping.toggleGroup}
                isSelected={(id) => selectedIds.has(id)}
                onToggleMany={toggleSelectMany}
                selectGroupAriaLabel={(label) => t('expenses.search.selectGroupAria', { label })}
                renderRow={renderRow}
                formatSubtotal={formatIDR}
              />
            ) : (
              pageRows.map(renderRow)
            )}
          </tbody>
        </table>
      )}
    </OdooListPage>
  );
}
