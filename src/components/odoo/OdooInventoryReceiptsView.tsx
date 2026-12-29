import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Kanban,
  List,
  Loader2,
  MoreVertical,
  Plus,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import { ErpWorkspace } from '../../types/erp';
import { formatDate, formatQty } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import {
  OdooMany2One,
  type LookupPartnerItem,
  type LookupProductItem,
} from './OdooMany2One';
import { OdooAppKey } from './OdooAppSwitcher';

const RECEIPT_QUICK_PO_VENDOR_PARAMS = { type: 'supplier' } as const;
const RECEIPT_QUICK_PO_PRODUCT_PARAMS = { type: 'purchasable' } as const;
import {
  type CustomFilterRule,
  OdooSearchBar,
  OdooSearchEmptyState,
  type SearchCustomFieldOption,
  type SearchFilterOption,
  type SearchGroupOption,
} from './OdooSearchBar';
import {
  CreateCustomerDoPayload,
  CreateDiPayload,
  OdooStep6DeliveryPanel,
  PickInternalDoPayload,
} from './OdooStep6DeliveryPanel';
import { SkeletonTable } from '../ui/Skeleton';

interface OdooInventoryReceiptsViewProps {
  mode?: 'receipts' | 'deliveries';
  data: ErpWorkspace;
  busyId: string | null;
  isLoading?: boolean;
  onOpenReceiveCmr: (receiptId: number) => void;
  onReceivePo: (poId: number) => Promise<void>;
  onDeliverSo?: (soId: number, qtyDelivered?: number) => Promise<void>;
  onRunReplenishmentPo: (payload: {
    supplierId: number;
    productId: number;
    qty: number;
    unitCost: number;
  }) => Promise<void>;
  onCreateDi?: (payload: CreateDiPayload) => Promise<void>;
  onSendDi?: (diId: number, autoCreateInternalDo?: boolean) => Promise<void>;
  onCreateInternalDo?: (payload: {
    deliveryInstructionId?: number | null;
    salesOrderId?: number | null;
    scheduledDate?: string;
    notes?: string;
  }) => Promise<void>;
  onPickInternalDo?: (doId: number, payload: PickInternalDoPayload) => Promise<void>;
  onValidateInternalDo?: (doId: number) => Promise<void>;
  onCreateCustomerDo?: (payload: CreateCustomerDoPayload) => Promise<void>;
  onUpdateCustomerDoTracking?: (
    custDoId: number,
    payload: {
      trackingStatus?: 'preparing' | 'dispatched' | 'in_transit' | 'delivered_to_customer';
      carrierName?: string;
      driverName?: string;
      vehiclePlate?: string;
      trackingNumber?: string;
      notes?: string;
    }
  ) => Promise<void>;
  initialSearch?: string | null;
  initialFilterBackorder?: boolean;
  onConsumeJumpReceipt?: () => void;
  onJumpToApp: (app: OdooAppKey) => void;
}

type ColumnKey =
  | 'priority'
  | 'contact'
  | 'responsible'
  | 'scheduledDate'
  | 'availability'
  | 'deadline'
  | 'effectiveDate'
  | 'sourceDoc'
  | 'backorderOf'
  | 'operationType'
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
  { key: 'priority', labelKey: 'inventory.receipts.colPriority', defaultVisible: true },
  { key: 'contact', labelKey: 'inventory.receipts.colContact', defaultVisible: true },
  { key: 'responsible', labelKey: 'inventory.receipts.colResponsible', defaultVisible: false },
  { key: 'scheduledDate', labelKey: 'inventory.receipts.colScheduledDate', defaultVisible: true },
  { key: 'availability', labelKey: 'inventory.receipts.colAvailability', defaultVisible: false },
  { key: 'deadline', labelKey: 'inventory.receipts.colDeadline', defaultVisible: false },
  { key: 'effectiveDate', labelKey: 'inventory.receipts.colEffectiveDate', defaultVisible: false },
  { key: 'sourceDoc', labelKey: 'inventory.receipts.colSourceDoc', defaultVisible: true },
  { key: 'backorderOf', labelKey: 'inventory.receipts.colBackorderOf', defaultVisible: false },
  { key: 'operationType', labelKey: 'inventory.receipts.colOperationType', defaultVisible: false },
  { key: 'status', labelKey: 'common.status', defaultVisible: true },
];

type FilterKey =
  | 'todo'
  | 'my_transfers'
  | 'starred'
  | 'draft'
  | 'waiting'
  | 'ready'
  | 'late'
  | 'yesterday'
  | 'today'
  | 'tomorrow'
  | 'late_availability'
  | 'backorder'
  | 'warnings';

const FILTER_LABEL_KEYS: Record<FilterKey, string> = {
  todo: 'inventory.receipts.filterTodo',
  my_transfers: 'inventory.receipts.filterMyTransfers',
  starred: 'inventory.receipts.filterStarred',
  draft: 'inventory.receipts.filterDraft',
  waiting: 'inventory.receipts.filterWaiting',
  ready: 'inventory.receipts.filterReady',
  late: 'inventory.receipts.filterLate',
  yesterday: 'inventory.receipts.filterYesterday',
  today: 'inventory.receipts.filterToday',
  tomorrow: 'inventory.receipts.filterTomorrow',
  late_availability: 'inventory.receipts.filterLateAvail',
  backorder: 'inventory.receipts.filterBackorder',
  warnings: 'inventory.receipts.filterWarnings',
};

type GroupByKey =
  | ''
  | 'status'
  | 'scheduledDate_day'
  | 'scheduledDate_month'
  | 'scheduledDate_year'
  | 'sourceDoc'
  | 'country'
  | 'operationType'
  | 'property'
  | `custom:${string}`;

type ReceiptFilterFieldKey =
  | 'reference'
  | 'contact'
  | 'sourceDoc'
  | 'operationType'
  | 'productName';

interface UnifiedReceiptRow {
  id: string;
  kind: 'cmr' | 'po' | 'so';
  rawId: number;
  reference: string;
  contact: string;
  responsible: string;
  productName: string;
  qtyDisplay: string;
  scheduledDate: string;
  availability: string;
  deadline: string;
  effectiveDate: string;
  sourceDoc: string;
  backorderOf: string;
  operationType: string;
  country: string;
  property: string;
  status: 'draft' | 'waiting' | 'ready' | 'done';
  statusLabel: string;
  canValidate: boolean;
  isWarning: boolean;
}

function isoOffsetDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function OdooInventoryReceiptsView({
  mode = 'receipts',
  data,
  busyId,
  isLoading = false,
  onOpenReceiveCmr,
  onReceivePo,
  onDeliverSo,
  onRunReplenishmentPo,
  onCreateDi,
  onSendDi,
  onCreateInternalDo,
  onPickInternalDo,
  onValidateInternalDo,
  onCreateCustomerDo,
  onUpdateCustomerDoTracking,
  initialSearch,
  initialFilterBackorder,
  onConsumeJumpReceipt,
  onJumpToApp,
}: OdooInventoryReceiptsViewProps) {
  const { t } = useI18n();
  const isDelivery = mode === 'deliveries';

  const receiptFilterSections: SearchFilterOption[][] = useMemo(
    () => [
      [
        { key: 'todo', label: t(FILTER_LABEL_KEYS.todo) },
        { key: 'my_transfers', label: t(FILTER_LABEL_KEYS.my_transfers) },
        { key: 'starred', label: t(FILTER_LABEL_KEYS.starred) },
      ],
      [
        { key: 'draft', label: t(FILTER_LABEL_KEYS.draft) },
        { key: 'waiting', label: t(FILTER_LABEL_KEYS.waiting) },
        { key: 'ready', label: t(FILTER_LABEL_KEYS.ready) },
      ],
      [
        { key: 'late', label: t(FILTER_LABEL_KEYS.late) },
        { key: 'yesterday', label: t(FILTER_LABEL_KEYS.yesterday) },
        { key: 'today', label: t(FILTER_LABEL_KEYS.today) },
        { key: 'tomorrow', label: t(FILTER_LABEL_KEYS.tomorrow) },
      ],
      [{ key: 'late_availability', label: t(FILTER_LABEL_KEYS.late_availability) }],
      [{ key: 'backorder', label: t(FILTER_LABEL_KEYS.backorder) }],
      [{ key: 'warnings', label: t(FILTER_LABEL_KEYS.warnings) }],
    ],
    [t]
  );

  const receiptCustomFilterFields: SearchCustomFieldOption[] = useMemo(
    () => [
      { key: 'contact', label: t('inventory.receipts.colContact') },
      { key: 'reference', label: t('inventory.receipts.colReference') },
      { key: 'sourceDoc', label: t('inventory.receipts.colSourceDoc') },
      { key: 'operationType', label: t('inventory.receipts.colOperationType') },
      { key: 'productName', label: t('inventory.receipts.colProduct') },
    ],
    [t]
  );
  const [showLegacyDeliveries, setShowLegacyDeliveries] = useState(false);
  const storagePrefix = isDelivery ? 'herbamaklon_deliveries' : 'herbamaklon_receipts';
  const STORAGE_COLS_KEY = `${storagePrefix}_cols_v1`;
  const STORAGE_CUSTOM_FIELDS_KEY = `${storagePrefix}_custom_fields_v1`;
  const STORAGE_STARS_KEY = `${storagePrefix}_stars_v1`;

  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const userName = data.user.displayName || data.user.email.split('@')[0] || 'User';

  const productMap = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);
  const partnerMap = useMemo(() => new Map(data.partners.map((p) => [p.id, p])), [data.partners]);
  const moMap = useMemo(
    () => new Map(data.manufacturingOrders.map((m) => [m.id, m])),
    [data.manufacturingOrders]
  );
  const moBySoMap = useMemo(
    () =>
      new Map(
        data.manufacturingOrders
          .filter((m) => m.salesOrderId !== null)
          .map((m) => [m.salesOrderId!, m])
      ),
    [data.manufacturingOrders]
  );

  // Persistent custom column settings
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
      // ignore storage errors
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
  }, [STORAGE_COLS_KEY, visibleCols]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CUSTOM_FIELDS_KEY, JSON.stringify(customFields));
    } catch {
      // ignore
    }
  }, [STORAGE_CUSTOM_FIELDS_KEY, customFields]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_STARS_KEY, JSON.stringify(starredIds));
    } catch {
      // ignore
    }
  }, [STORAGE_STARS_KEY, starredIds]);

  // UI state
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<FilterKey[]>([]);
  const [customFilters, setCustomFilters] = useState<CustomFilterRule[]>([]);
  const [groupBy, setGroupBy] = useState<GroupByKey>('');
  const [viewMode, setViewMode] = useState<'list' | 'kanban' | 'calendar' | 'activity'>('list');
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!isDelivery && (initialSearch || initialFilterBackorder)) {
      if (initialSearch) setSearch(initialSearch);
      if (initialFilterBackorder) {
        setActiveFilters(['backorder']);
      } else {
        setActiveFilters([]);
      }
      setViewMode('list');
      onConsumeJumpReceipt?.();
    }
  }, [isDelivery, initialSearch, initialFilterBackorder]);

  // Popovers
  const [showColMenu, setShowColMenu] = useState(false);
  const [addingCustomCol, setAddingCustomCol] = useState(false);
  const [newCustomColName, setNewCustomColName] = useState('');
  const [showActionsMenu, setShowActionsMenu] = useState(false);

  // Quick create modal for "Baru"
  const [showNewModal, setShowNewModal] = useState(false);
  const [newPoSupplierId, setNewPoSupplierId] = useState<number>(
    data.partners.find((p) => p.partnerType === 'supplier' || p.partnerType === 'both')?.id ||
      data.partners[0]?.id ||
      0
  );
  const [newPoProductId, setNewPoProductId] = useState<number>(
    data.products.find((p) => p.ownership === 'factory')?.id || data.products[0]?.id || 0
  );
  const [newPoProductItem, setNewPoProductItem] = useState<LookupProductItem | null>(null);
  const [newPoQty, setNewPoQty] = useState<number>(25);

  const [deliverModal, setDeliverModal] = useState<{
    soId: number;
    reference: string;
    contact: string;
    productName: string;
    uom: string;
    qtyOrdered: number;
    qtyToDeliver: number;
    moInfo: string;
  } | null>(null);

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

  // Build unified transfer records (Receipts or Deliveries) from PostgreSQL workspace
  const allReceipts: UnifiedReceiptRow[] = useMemo(() => {
    const rows: UnifiedReceiptRow[] = [];

    if (isDelivery) {
      data.salesOrders
        .filter((so) => so.state !== 'draft' && so.state !== 'cancelled')
        .forEach((so) => {
          const client = partnerMap.get(so.clientId);
          const prod = so.productId ? productMap.get(so.productId) : undefined;
          const linkedMo = moBySoMap.get(so.id);
          const sched = so.commitmentDate || todayIso;
          const isDone = [
            'delivered',
            'delivered_unlocked',
            'invoiced',
            'invoiced_unlocked',
          ].includes(so.state);
          const isMoDone = linkedMo?.stage === 'done' || so.state === 'ready';
          const status: UnifiedReceiptRow['status'] = isDone
            ? 'done'
            : isMoDone
              ? 'ready'
              : 'waiting';
          const deliveredNum = Number(so.qtyDelivered || 0) || (isDone ? Number(so.qtyOrdered) : 0);

          rows.push({
            id: `so-${so.id}`,
            kind: 'so',
            rawId: so.id,
            reference: `WH/OUT/${so.orderNumber}`,
            contact: client?.name || t('inventory.receipts.clientFallback'),
            responsible: userName,
            productName: prod?.name || t('inventory.receipts.fgFallback'),
            qtyDisplay: isDone
              ? `${formatQty(deliveredNum)} / ${formatQty(so.qtyOrdered)} ${prod?.uom || 'Unit'}`
              : `${formatQty(so.qtyOrdered)} ${prod?.uom || 'Unit'}`,
            scheduledDate: sched,
            availability: isDone
              ? t('inventory.receipts.availValidated', {
                  qty: `${formatQty(deliveredNum)} ${prod?.uom || 'Unit'}`,
                })
              : isMoDone
                ? t('inventory.receipts.availProdDone')
                : linkedMo
                  ? t('inventory.receipts.availMoReady', {
                      mo: linkedMo.moNumber,
                      stage: linkedMo.stage,
                    })
                  : t('inventory.receipts.availReadyWh'),
            deadline: sched,
            effectiveDate: isDone ? sched : '-',
            sourceDoc: so.orderNumber,
            backorderOf: '-',
            operationType: t('inventory.receipts.opDelivery'),
            country: client?.city || 'Indonesia',
            property:
              prod?.ownership === 'client_consigned'
                ? t('inventory.receipts.propClientFg')
                : t('inventory.receipts.propFactoryFg'),
            status,
            statusLabel:
              status === 'done'
                ? t('inventory.receipts.statusDone')
                : status === 'ready'
                  ? t('inventory.receipts.statusReady')
                  : t('inventory.receipts.statusWaiting'),
            canValidate: !isDone,
            isWarning: !isDone && sched < todayIso,
          });
        });

      return rows;
    }

    data.clientMaterialReceipts.forEach((cmr) => {
      const client = partnerMap.get(cmr.clientId);
      const prod = productMap.get(cmr.productId);
      const mo = cmr.sourceMoId ? moMap.get(cmr.sourceMoId) : null;
      const sched = mo?.scheduledDate || todayIso;

      const status: UnifiedReceiptRow['status'] =
        cmr.state === 'received'
          ? 'done'
          : cmr.state === 'qc_checking'
            ? 'ready'
            : 'waiting';

      rows.push({
        id: `cmr-${cmr.id}`,
        kind: 'cmr',
        rawId: cmr.id,
        reference: cmr.receiptNumber,
        contact: client?.name || t('inventory.receipts.clientFallback'),
        responsible: userName,
        productName: prod?.name || t('inventory.receipts.clientMatFallback'),
        qtyDisplay: `${formatQty(cmr.qtyExpected)} ${prod?.uom || 'Unit'}`,
        scheduledDate: sched,
        availability:
          cmr.state === 'received'
            ? t('inventory.receipts.availAvailable')
            : cmr.state === 'qc_checking'
              ? t('inventory.receipts.availQcProcess')
              : t('inventory.receipts.availWaitingClient'),
        deadline: sched,
        effectiveDate: cmr.state === 'received' ? todayIso : '-',
        sourceDoc: mo?.moNumber || t('inventory.receipts.srcClientConsigned'),
        backorderOf: '-',
        operationType: t('inventory.receipts.opClientReceipt'),
        country: client?.city || 'Indonesia',
        property: t('inventory.receipts.propClientConsigned'),
        status,
        statusLabel:
          status === 'done'
            ? t('inventory.receipts.statusDone')
            : status === 'ready'
              ? t('inventory.receipts.statusReady')
              : t('inventory.receipts.statusWaiting'),
        canValidate: cmr.state !== 'received',
        isWarning: cmr.state === 'waiting_client' && sched < todayIso,
      });
    });

    const grByPoMap = new Map<number, typeof data.goodsReceipts>();
    (data.goodsReceipts || []).forEach((gr) => {
      const list = grByPoMap.get(gr.poId) || [];
      list.push(gr);
      grByPoMap.set(gr.poId, list);
    });
    const grLinesByGrId = new Map<number, NonNullable<typeof data.goodsReceiptLines>>();
    (data.goodsReceiptLines || []).forEach((l) => {
      const list = grLinesByGrId.get(l.goodsReceiptId) || [];
      list.push(l);
      grLinesByGrId.set(l.goodsReceiptId, list);
    });

    data.purchaseOrders
      .filter((po) => po.state !== 'cancelled')
      .forEach((po) => {
        const sup = partnerMap.get(po.supplierId);
        const prod = po.productId ? productMap.get(po.productId) : undefined;
        const sched = po.expectedDate || todayIso;
        const poGrs = (grByPoMap.get(po.id) || []).sort(
          (a, b) => (a.receivedDate || '').localeCompare(b.receivedDate || '') || a.id - b.id
        );

        if (poGrs.length > 0) {
          poGrs.forEach((gr, idx) => {
            const gLines = grLinesByGrId.get(gr.id) || [];
            const qtyOrderedSum = gLines.reduce((s, l) => s + Number(l.qtyOrderedRef || 0), 0);
            const qtyReceivedSum = gLines.reduce((s, l) => s + Number(l.qtyReceived || 0), 0);
            const isBackorder =
              idx > 0 ||
              gr.status === 'rejected' ||
              gr.status === 'quarantined' ||
              (qtyOrderedSum > 0 && qtyReceivedSum < qtyOrderedSum);
            const status: UnifiedReceiptRow['status'] =
              gr.status === 'completed'
                ? 'done'
                : gr.status === 'qc_pending' || gr.status === 'qc_in_progress'
                  ? 'ready'
                  : gr.status === 'draft'
                    ? 'draft'
                    : 'waiting';
            rows.push({
              id: `gr-${gr.id}`,
              kind: 'po',
              rawId: po.id,
              reference: gr.grNumber,
              contact: sup?.name || 'Vendor',
              responsible: userName,
              productName: prod?.name || t('inventory.receipts.rawMatFallback'),
              qtyDisplay: `${formatQty(qtyReceivedSum || Number(po.qty || 0))} ${prod?.uom || 'Unit'}`,
              scheduledDate: gr.receivedDate || sched,
              availability:
                gr.status === 'completed'
                  ? t('inventory.receipts.availAvailable')
                  : gr.status,
              deadline: sched,
              effectiveDate: gr.receivedDate || '-',
              sourceDoc: po.poNumber,
              backorderOf: isBackorder ? po.poNumber : '-',
              operationType: t('inventory.receipts.opFactoryReceipt'),
              country: sup?.city || 'Indonesia',
              property: t('inventory.receipts.propFactoryStock'),
              status,
              statusLabel:
                status === 'done'
                  ? t('inventory.receipts.statusDone')
                  : status === 'ready'
                    ? t('inventory.receipts.statusReady')
                    : status === 'draft'
                      ? t('inventory.receipts.statusDraft')
                      : t('inventory.receipts.statusWaiting'),
              canValidate: gr.status !== 'completed',
              isWarning: status !== 'done' && sched < todayIso,
            });
          });
          return;
        }

        const status: UnifiedReceiptRow['status'] =
          po.state === 'received'
            ? 'done'
            : po.state === 'ordered' || po.state === 'locked'
              ? 'ready'
              : po.state === 'rfq'
                ? 'draft'
                : 'waiting';

        rows.push({
          id: `po-${po.id}`,
          kind: 'po',
          rawId: po.id,
          reference: `WH/IN/${po.poNumber}`,
          contact: sup?.name || 'Vendor',
          responsible: userName,
          productName: prod?.name || t('inventory.receipts.rawMatFallback'),
          qtyDisplay: `${formatQty(po.qty)} ${prod?.uom || 'Unit'}`,
          scheduledDate: sched,
          availability:
            po.state === 'received'
              ? t('inventory.receipts.availAvailable')
              : po.state === 'ordered' || po.state === 'locked'
                ? t('inventory.receipts.availReadyReceive')
                : t('inventory.receipts.availDraftRfq'),
          deadline: sched,
          effectiveDate: po.state === 'received' ? sched : '-',
          sourceDoc: po.poNumber,
          backorderOf: '-',
          operationType: t('inventory.receipts.opFactoryReceipt'),
          country: sup?.city || 'Indonesia',
          property: t('inventory.receipts.propFactoryStock'),
          status,
          statusLabel:
            status === 'done'
              ? t('inventory.receipts.statusDone')
              : status === 'ready'
                ? t('inventory.receipts.statusReady')
                : status === 'draft'
                  ? t('inventory.receipts.statusDraft')
                  : t('inventory.receipts.statusWaiting'),
          canValidate: po.state !== 'received',
          isWarning: status !== 'done' && sched < todayIso,
        });
      });

    return rows;
  }, [
    isDelivery,
    data.salesOrders,
    data.clientMaterialReceipts,
    data.purchaseOrders,
    data.goodsReceipts,
    data.goodsReceiptLines,
    moMap,
    moBySoMap,
    partnerMap,
    productMap,
    todayIso,
    userName,
    t,
  ]);

  // Apply search, preset filters, and custom filters
  const filteredRows = useMemo(() => {
    return allReceipts.filter((row) => {
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${row.reference} ${row.contact} ${row.sourceDoc} ${row.productName} ${row.operationType} ${row.statusLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      for (const f of activeFilters) {
        if (f === 'todo' && row.status === 'done') return false;
        if (f === 'my_transfers' && row.responsible !== userName) return false;
        if (f === 'starred' && !starredIds[row.id]) return false;
        if (f === 'draft' && row.status !== 'draft') return false;
        if (f === 'waiting' && row.status !== 'waiting') return false;
        if (f === 'ready' && row.status !== 'ready') return false;
        if (f === 'late' && !(row.status !== 'done' && row.scheduledDate < todayIso)) return false;
        if (f === 'yesterday' && row.scheduledDate !== yesterdayIso) return false;
        if (f === 'today' && row.scheduledDate !== todayIso) return false;
        if (f === 'tomorrow' && row.scheduledDate !== tomorrowIso) return false;
        if (f === 'late_availability' && !(row.status !== 'done' && row.deadline < todayIso))
          return false;
        if (f === 'backorder' && row.backorderOf === '-') return false;
        if (f === 'warnings' && !row.isWarning) return false;
      }

      for (const cf of customFilters) {
        const needle = cf.value.trim().toLowerCase();
        if (!needle) continue;
        const target = String(row[cf.field as ReceiptFilterFieldKey] || '').toLowerCase();
        if (!target.includes(needle)) return false;
      }

      return true;
    });
  }, [
    allReceipts,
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

  const receiptGroupOptions: SearchGroupOption[] = useMemo(
    () => [
      { key: 'status', label: t('common.status') },
      {
        key: 'scheduledDate',
        label: t('inventory.receipts.colScheduledDate'),
        children: [
          { key: 'scheduledDate_day', label: t('inventory.receipts.groupDay') },
          { key: 'scheduledDate_month', label: t('inventory.receipts.groupMonth') },
          { key: 'scheduledDate_year', label: t('inventory.receipts.groupYear') },
        ],
      },
      { key: 'sourceDoc', label: t('inventory.receipts.colSourceDoc') },
      { key: 'country', label: t('inventory.receipts.groupCountry') },
      { key: 'operationType', label: t('inventory.receipts.colOperationType') },
      {
        key: 'property',
        label: t('inventory.receipts.groupProperty'),
        children: [{ key: 'property', label: t('inventory.receipts.groupOwnership') }],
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
    const map = new Map<string, UnifiedReceiptRow[]>();
    filteredRows.forEach((row) => {
      let label = t('inventory.receipts.groupOther');
      if (groupBy === 'status') label = row.statusLabel;
      else if (groupBy === 'scheduledDate_day') label = row.scheduledDate;
      else if (groupBy === 'scheduledDate_month') label = row.scheduledDate.slice(0, 7);
      else if (groupBy === 'scheduledDate_year') label = row.scheduledDate.slice(0, 4);
      else if (groupBy === 'sourceDoc') label = row.sourceDoc;
      else if (groupBy === 'country') label = row.country;
      else if (groupBy === 'operationType') label = row.operationType;
      else if (groupBy === 'property') label = row.property;
      else if (groupBy.startsWith('custom:')) {
        const fieldName = groupBy.replace('custom:', '');
        label = customValues[row.id]?.[fieldName] || t('inventory.receipts.groupEmpty');
      }
      const list = map.get(label) || [];
      list.push(row);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([groupLabel, rows]) => ({ groupLabel, rows }));
  }, [filteredRows, groupBy, customValues, t]);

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

  const statusBadgeClass = (status: UnifiedReceiptRow['status']) => {
    if (status === 'done') return 'bg-emerald-100 text-emerald-800';
    if (status === 'ready') return 'bg-[#017E84]/15 text-[#017E84]';
    if (status === 'waiting') return 'bg-amber-100 text-amber-800';
    return 'bg-slate-100 text-slate-700';
  };

  const renderRowCells = (row: UnifiedReceiptRow) => (
    <>
      <td className="py-2.5 px-3 w-8" onClick={(e) => e.stopPropagation()}>
        <input
          type="checkbox"
          checked={Boolean(selectedIds[row.id])}
          onChange={() =>
            setSelectedIds((prev) => ({ ...prev, [row.id]: !prev[row.id] }))
          }
          className="rounded border-slate-300 accent-[#714B67]"
        />
      </td>
      {visibleCols.priority && (
        <td className="py-2.5 px-2 w-8" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() =>
              setStarredIds((prev) => ({ ...prev, [row.id]: !prev[row.id] }))
            }
            className="text-slate-300 hover:text-amber-500"
            title={t('inventory.receipts.markPriority')}
          >
            <Star
              className={`w-3.5 h-3.5 ${
                starredIds[row.id] ? 'fill-amber-400 text-amber-500' : ''
              }`}
            />
          </button>
        </td>
      )}
      <td className="py-2.5 px-3 font-mono font-semibold text-[#017E84] whitespace-nowrap">
        <div>{row.reference}</div>
        <div className="text-[10px] font-sans font-normal text-slate-400">
          {row.productName} ({row.qtyDisplay})
        </div>
      </td>
      {visibleCols.contact && (
        <td className="py-2.5 px-3 font-medium text-slate-800">{row.contact}</td>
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
      {visibleCols.scheduledDate && (
        <td
          className={`py-2.5 px-3 font-mono whitespace-nowrap ${
            row.status !== 'done' && row.scheduledDate < todayIso
              ? 'text-rose-600 font-semibold'
              : 'text-slate-600'
          }`}
        >
          {formatDate(row.scheduledDate)}
        </td>
      )}
      {visibleCols.availability && (
        <td className="py-2.5 px-3 text-slate-700">{row.availability}</td>
      )}
      {visibleCols.deadline && (
        <td className="py-2.5 px-3 font-mono text-slate-600">{formatDate(row.deadline)}</td>
      )}
      {visibleCols.effectiveDate && (
        <td className="py-2.5 px-3 font-mono text-slate-600">{formatDate(row.effectiveDate)}</td>
      )}
      {visibleCols.sourceDoc && (
        <td className="py-2.5 px-3 font-mono text-slate-700">{row.sourceDoc}</td>
      )}
      {visibleCols.backorderOf && (
        <td className="py-2.5 px-3 font-mono text-slate-500">{row.backorderOf}</td>
      )}
      {visibleCols.operationType && (
        <td className="py-2.5 px-3 text-slate-600">{row.operationType}</td>
      )}
      {visibleCols.status && (
        <td className="py-2.5 px-3">
          <span
            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${statusBadgeClass(
              row.status
            )}`}
          >
            {row.statusLabel}
          </span>
        </td>
      )}
      {customFields.map((cf) =>
        visibleCols[`custom:${cf}`] ? (
          <td key={cf} className="py-2 px-3">
            <input
              type="text"
              value={customValues[row.id]?.[cf] || ''}
              onChange={(e) =>
                setCustomValues((prev) => ({
                  ...prev,
                  [row.id]: { ...(prev[row.id] || {}), [cf]: e.target.value },
                }))
              }
              placeholder={t('inventory.receipts.customValPlaceholder')}
              className="w-28 text-xs border-b border-transparent hover:border-slate-200 focus:border-[#017E84] bg-transparent focus:outline-none py-0.5"
            />
          </td>
        ) : null
      )}
      <td className="py-2.5 px-3 text-right whitespace-nowrap">
        {row.status !== 'done' ? (
          row.kind === 'so' ? (
            row.canValidate && onDeliverSo ? (
              <button
                type="button"
                disabled={busyId === `deliver-so-${row.rawId}`}
                onClick={() => {
                  const so = data.salesOrders.find((s) => s.id === row.rawId);
                  const prod = so?.productId ? productMap.get(so.productId) : undefined;
                  const linkedMo = moBySoMap.get(row.rawId);
                  const qtyOrd = so ? Number(so.qtyOrdered) : 1;
                  setDeliverModal({
                    soId: row.rawId,
                    reference: row.reference,
                    contact: row.contact,
                    productName: row.productName,
                    uom: prod?.uom || 'Unit',
                    qtyOrdered: qtyOrd,
                    qtyToDeliver: qtyOrd,
                    moInfo: linkedMo
                      ? `${linkedMo.moNumber} (${linkedMo.stage})`
                      : t('inventory.receipts.readyValidation'),
                  });
                }}
                className="px-2.5 py-1 text-[11px] font-semibold text-white rounded inline-flex items-center gap-1 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                style={{ backgroundColor: accentColor }}
              >
                {busyId === `deliver-so-${row.rawId}` && (
                  <Loader2 className="w-3 h-3 animate-spin" />
                )}
                <span>
                  {busyId === `deliver-so-${row.rawId}`
                    ? t('inventory.receipts.validating')
                    : t('inventory.receipts.btnValidateDo')}
                </span>
              </button>
            ) : (
              <span className="text-[11px] text-slate-400">
                {t('inventory.receipts.statusWaiting')}
              </span>
            )
          ) : row.kind === 'cmr' ? (
            <button
              type="button"
              disabled={busyId === `receive-cmr-${row.rawId}`}
              onClick={() => onOpenReceiveCmr(row.rawId)}
              className="px-2.5 py-1 text-[11px] font-semibold bg-[#017E84] text-white rounded hover:bg-[#01666b] inline-flex items-center gap-1 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
            >
              {busyId === `receive-cmr-${row.rawId}` && (
                <Loader2 className="w-3 h-3 animate-spin" />
              )}
              <span>
                {busyId === `receive-cmr-${row.rawId}`
                  ? t('inventory.receipts.validating')
                  : t('inventory.receipts.btnValidate')}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busyId === `receive-po-${row.rawId}`}
              onClick={() => onReceivePo(row.rawId)}
              className="px-2.5 py-1 text-[11px] font-semibold text-white rounded inline-flex items-center gap-1 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
              style={{ backgroundColor: accentColor }}
            >
              {busyId === `receive-po-${row.rawId}` && (
                <Loader2 className="w-3 h-3 animate-spin" />
              )}
              <span>
                {busyId === `receive-po-${row.rawId}`
                  ? t('inventory.receipts.validating')
                  : t('inventory.receipts.btnValidate')}
              </span>
            </button>
          )
        ) : (
          <span className="text-[11px] text-emerald-700 font-medium">
            {isDelivery ? t('inventory.receipts.delivered') : t('inventory.receipts.received')}
          </span>
        )}
      </td>
    </>
  );

  const selectedProductObj =
    (newPoProductItem && newPoProductItem.id === newPoProductId
      ? {
          uom: newPoProductItem.uom,
          unitCost: newPoProductItem.unitCost,
          sku: newPoProductItem.sku,
          name: newPoProductItem.name,
        }
      : undefined) ||
    productMap.get(newPoProductId) ||
    data.products[0];

  if (isDelivery && !showLegacyDeliveries) {
    return (
      <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10 p-4 sm:p-5 space-y-4">
        <OdooStep6DeliveryPanel
          data={data}
          busyId={busyId}
          isLoading={isLoading}
          onCreateDi={onCreateDi}
          onSendDi={onSendDi}
          onCreateInternalDo={onCreateInternalDo}
          onPickInternalDo={onPickInternalDo}
          onValidateInternalDo={onValidateInternalDo}
          onCreateCustomerDo={onCreateCustomerDo}
          onUpdateCustomerDoTracking={onUpdateCustomerDoTracking}
          onJumpToApp={onJumpToApp}
        />
        {allReceipts.length > 0 && (
          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={() => setShowLegacyDeliveries(true)}
              className="text-xs text-slate-500 hover:text-slate-800 underline"
            >
              {t('inventory.receipts.showLegacyBtn', { n: allReceipts.length })}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      {isDelivery && showLegacyDeliveries && (
        <div className="bg-slate-100 border-b border-slate-200 px-4 py-2 flex items-center justify-between text-xs">
          <span className="text-slate-700 font-medium">
            {t('inventory.receipts.legacyBanner')}
          </span>
          <button
            type="button"
            onClick={() => setShowLegacyDeliveries(false)}
            className="px-2.5 py-1 bg-white border border-slate-300 rounded font-medium text-slate-800 hover:bg-slate-50"
          >
            {t('inventory.receipts.backToStep6')}
          </button>
        </div>
      )}
      {/* TOP CONTROL PANEL (Matches image_1a1b3cfb.png & image_c1fb24a0.png) */}
      <div className="erp-sticky-controlbar border-b border-[#2E7D32]/15 dark:border-slate-700 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 relative">
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="px-3.5 py-1.5 text-xs font-semibold text-white rounded whitespace-nowrap"
            style={{ backgroundColor: accentColor }}
          >
            {t('inventory.receipts.btnNew')}
          </button>

          <div className="flex items-center gap-1 relative">
            <h1 className="text-sm font-medium text-slate-800 whitespace-nowrap">
              {isDelivery
                ? t('inventory.receipts.titleDeliveries')
                : t('inventory.receipts.titleReceipts')}
            </h1>
            <button
              type="button"
              onClick={() => setShowActionsMenu((p) => !p)}
              className="p-0.5 text-slate-500 hover:text-slate-900 rounded"
              title={
                isDelivery
                  ? t('inventory.receipts.actionsDeliveries')
                  : t('inventory.receipts.actionsReceipts')
              }
            >
              <MoreVertical className="w-3.5 h-3.5" />
            </button>

            {showActionsMenu && (
              <div className="absolute left-0 top-full mt-1 w-48 bg-white border border-slate-200 rounded shadow-lg py-1 z-40 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setShowActionsMenu(false);
                    onJumpToApp(isDelivery ? 'sales' : 'purchase');
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700"
                >
                  {isDelivery
                    ? t('inventory.receipts.openSales')
                    : t('inventory.receipts.openPurchase')}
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
                  {t('inventory.receipts.resetFilterSearch')}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* CENTER ODOO SEARCH BAR */}
        <OdooSearchBar
          storageKey={storagePrefix}
          accentColor={accentColor}
          search={search}
          onSearchChange={setSearch}
          placeholder={
            isDelivery
              ? t('inventory.receipts.searchDeliveries')
              : t('inventory.receipts.searchReceipts')
          }
          filterSections={receiptFilterSections}
          activeFilters={activeFilters}
          onToggleFilter={handleToggleFilter}
          customFilterFields={receiptCustomFilterFields}
          customFilters={customFilters}
          onAddCustomFilter={handleAddCustomFilter}
          onRemoveCustomFilter={handleRemoveCustomFilter}
          groupOptions={receiptGroupOptions}
          groupBy={groupBy}
          onChangeGroupBy={(k) => setGroupBy(k as GroupByKey)}
          customGroupEmptyHint={t('inventory.receipts.customGroupHint')}
          onApplyAll={(next) => {
            setActiveFilters(next.filters as FilterKey[]);
            setGroupBy(next.groupBy as GroupByKey);
            setSearch(next.query);
          }}
        />

        {/* RIGHT PAGER + 4-VIEW SWITCHER (List, Kanban, Calendar, Activity) */}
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
              { key: 'list', icon: List, title: t('inventory.receipts.viewList') },
              { key: 'kanban', icon: Kanban, title: t('inventory.receipts.viewKanban') },
              { key: 'calendar', icon: Calendar, title: t('inventory.receipts.viewCalendar') },
              { key: 'activity', icon: Clock, title: t('inventory.receipts.viewActivity') },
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
        {viewMode === 'list' && (
          <div className="flex-1 flex flex-col">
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
                    {visibleCols.priority && (
                      <th className="py-2.5 px-2 w-8" title={t('inventory.receipts.colPriority')} />
                    )}
                    <th className="py-2.5 px-3">{t('inventory.receipts.colReference')}</th>
                    {visibleCols.contact && (
                      <th className="py-2.5 px-3">{t('inventory.receipts.colContact')}</th>
                    )}
                    {visibleCols.responsible && (
                      <th className="py-2.5 px-3">{t('inventory.receipts.colResponsible')}</th>
                    )}
                    {visibleCols.scheduledDate && (
                      <th className="py-2.5 px-3">{t('inventory.receipts.colScheduledDate')}</th>
                    )}
                    {visibleCols.availability && (
                      <th className="py-2.5 px-3">{t('inventory.receipts.colAvailability')}</th>
                    )}
                    {visibleCols.deadline && (
                      <th className="py-2.5 px-3">{t('inventory.receipts.colDeadline')}</th>
                    )}
                    {visibleCols.effectiveDate && (
                      <th className="py-2.5 px-3">{t('inventory.receipts.colEffectiveDate')}</th>
                    )}
                    {visibleCols.sourceDoc && (
                      <th className="py-2.5 px-3">{t('inventory.receipts.colSourceDoc')}</th>
                    )}
                    {visibleCols.backorderOf && (
                      <th className="py-2.5 px-3">{t('inventory.receipts.colBackorderOf')}</th>
                    )}
                    {visibleCols.operationType && (
                      <th className="py-2.5 px-3">{t('inventory.receipts.colOperationType')}</th>
                    )}
                    {visibleCols.status && (
                      <th className="py-2.5 px-3">{t('common.status')}</th>
                    )}
                    {customFields.map((cf) =>
                      visibleCols[`custom:${cf}`] ? (
                        <th key={cf} className="py-2.5 px-3">
                          {cf}
                        </th>
                      ) : null
                    )}

                    {/* COLUMN SETTINGS TOGGLE ICON ON FAR RIGHT (Matches image_1a1b3cfb.png) */}
                    <th className="py-2.5 px-3 text-right relative" ref={colMenuRef}>
                      <button
                        type="button"
                        onClick={() => setShowColMenu((s) => !s)}
                        title={t('inventory.receipts.colConfigTitle')}
                        className={`p-1 rounded hover:bg-slate-100 ${
                          showColMenu ? 'bg-slate-100 text-[#017E84]' : 'text-slate-600'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>

                      {showColMenu && (
                        <div className="absolute right-2 top-full mt-1 w-64 bg-white border border-slate-200 rounded-md shadow-xl py-2 z-50 text-left font-normal">
                          <div className="max-h-72 overflow-y-auto px-2 space-y-0.5">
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
                                      title={t('inventory.receipts.removeCustomField')}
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
                                <span>{t('inventory.receipts.addCustomField')}</span>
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
                                  placeholder={t('inventory.receipts.newColPlaceholder')}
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
                                    {t('inventory.receipts.btnAdd')}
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
                    <SkeletonTable bodyOnly rows={6} cols={9} />
                  </tbody>
                ) : filteredRows.length > 0 && (
                  <tbody className="divide-y divide-slate-100">
                    {groupedRows.map((grp) => {
                      const isCollapsed = Boolean(collapsedGroups[grp.groupLabel]);
                      return (
                        <FragmentGroup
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
                          colSpan={16}
                        >
                          {!isCollapsed &&
                            grp.rows.map((row) => (
                              <tr key={row.id} className="hover:bg-slate-50/90 transition-colors">
                                {renderRowCells(row)}
                              </tr>
                            ))}
                        </FragmentGroup>
                      );
                    })}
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
                <div className="flex-1 flex flex-col items-center justify-center py-16 px-4 text-center">
                  {/* Barcode Scanner Illustration SVG */}
                  <svg
                    viewBox="0 0 120 120"
                    className="w-28 h-28 mb-4 text-slate-700"
                    fill="none"
                  >
                    <rect
                      x="44"
                      y="16"
                      width="34"
                      height="56"
                      rx="6"
                      transform="rotate(-18 44 16)"
                      fill="#1E293B"
                    />
                    <rect
                      x="48"
                      y="22"
                      width="26"
                      height="34"
                      rx="3"
                      transform="rotate(-18 48 22)"
                      fill="#F8FAFC"
                    />
                    <rect
                      x="53"
                      y="27"
                      width="14"
                      height="3"
                      rx="1"
                      transform="rotate(-18 53 27)"
                      fill="#CBD5E1"
                    />
                    <rect
                      x="55"
                      y="34"
                      width="16"
                      height="3"
                      rx="1"
                      transform="rotate(-18 55 34)"
                      fill="#CBD5E1"
                    />
                    <path
                      d="M54 66 L48 102 C47 107 52 110 58 109 L64 108 L68 68 Z"
                      fill="#334155"
                    />
                    <rect
                      x="37"
                      y="30"
                      width="4"
                      height="10"
                      rx="1.5"
                      transform="rotate(-18 37 30)"
                      fill="#F59E0B"
                    />
                  </svg>

                  <h2 className="text-base font-semibold text-slate-900">
                    {isDelivery
                      ? t('inventory.receipts.emptyDeliveriesTitle')
                      : t('inventory.receipts.emptyReceiptsTitle')}
                  </h2>
                  <p className="mt-1.5 text-xs text-slate-500 max-w-md leading-relaxed">
                    {isDelivery
                      ? t('inventory.receipts.emptyDeliveriesDesc')
                      : t('inventory.receipts.emptyReceiptsDesc')}
                  </p>
                  <div className="mt-4 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onJumpToApp(isDelivery ? 'sales' : 'purchase')}
                      className="px-4 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded shadow-2xs"
                    >
                      {isDelivery
                        ? t('inventory.receipts.btnSalesOrders')
                        : t('inventory.receipts.btnPurchaseOrders')}
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        )}

        {/* KANBAN VIEW */}
        {viewMode === 'kanban' && (
          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-4 bg-transparent flex-1">
            {(
              [
                { status: 'waiting', title: t('inventory.receipts.statusWaiting') },
                {
                  status: 'ready',
                  title: isDelivery
                    ? t('inventory.receipts.kanbanReadyDelivery')
                    : t('inventory.receipts.kanbanReadyReceipt'),
                },
                { status: 'done', title: t('inventory.receipts.statusDone') },
              ] as const
            ).map((col) => {
              const items = filteredRows.filter((r) =>
                col.status === 'waiting'
                  ? r.status === 'waiting' || r.status === 'draft'
                  : r.status === col.status
              );
              return (
                <div key={col.status} className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 px-1">
                    <span>{col.title}</span>
                    <span className="font-mono text-slate-500">{items.length}</span>
                  </div>
                  <div className="space-y-2">
                    {items.map((r) => (
                      <div
                        key={r.id}
                        className="bg-white border border-slate-200 rounded p-3 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-[#017E84]">
                            {r.reference}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">
                            {formatDate(r.scheduledDate)}
                          </span>
                        </div>
                        <div className="font-medium text-slate-900">{r.contact}</div>
                        <div className="text-slate-600">
                          {r.productName} · <span className="font-mono">{r.qtyDisplay}</span>
                        </div>
                        <div className="pt-1 flex items-center justify-between">
                          <span className="text-[11px] text-slate-400 font-mono">
                            {r.sourceDoc}
                          </span>
                          {r.status !== 'done' && r.canValidate && (
                            <button
                              type="button"
                              onClick={() => {
                                if (r.kind === 'so') {
                                  const so = data.salesOrders.find((s) => s.id === r.rawId);
                                  const prod = so?.productId ? productMap.get(so.productId) : undefined;
                                  const linkedMo = moBySoMap.get(r.rawId);
                                  const qtyOrd = so ? Number(so.qtyOrdered) : 1;
                                  setDeliverModal({
                                    soId: r.rawId,
                                    reference: r.reference,
                                    contact: r.contact,
                                    productName: r.productName,
                                    uom: prod?.uom || 'Unit',
                                    qtyOrdered: qtyOrd,
                                    qtyToDeliver: qtyOrd,
                                    moInfo: linkedMo
                                      ? `${linkedMo.moNumber} (${linkedMo.stage})`
                                      : t('inventory.receipts.readyValidation'),
                                  });
                                } else if (r.kind === 'cmr') {
                                  onOpenReceiveCmr(r.rawId);
                                } else {
                                  onReceivePo(r.rawId);
                                }
                              }}
                              className="px-2.5 py-0.5 text-[11px] font-semibold text-white rounded"
                              style={{ backgroundColor: accentColor }}
                            >
                              {r.kind === 'so'
                                ? t('inventory.receipts.btnValidateDo')
                                : t('inventory.receipts.btnValidate')}
                            </button>
                          )}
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
                  ? isDelivery
                    ? t('inventory.receipts.calDeliveryTitle')
                    : t('inventory.receipts.calReceiptTitle')
                  : isDelivery
                    ? t('inventory.receipts.actDeliveryTitle')
                    : t('inventory.receipts.actReceiptTitle')}
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {filteredRows.map((r) => (
                  <div
                    key={r.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50"
                  >
                    <div>
                      <span className="font-mono font-semibold text-[#017E84] mr-2">
                        {formatDate(r.scheduledDate)}
                      </span>
                      <span className="font-medium text-slate-900">{r.reference}</span>
                      <span className="text-slate-500 ml-2">
                        ({r.contact} — {r.productName} {r.qtyDisplay})
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${statusBadgeClass(
                        r.status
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

      {/* NEW TRANSFER MODAL ("Baru") */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-md shadow-xl border border-slate-200 w-full max-w-md p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="text-sm font-semibold text-slate-900">
                {isDelivery
                  ? t('inventory.receipts.newDeliveryTitle')
                  : t('inventory.receipts.newReceiptTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isDelivery ? (
              <div className="space-y-3">
                <p className="text-slate-600 leading-relaxed">
                  {t('inventory.receipts.newDeliveryDesc')}
                </p>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setShowNewModal(false)}
                    className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded"
                  >
                    {t('common.close')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewModal(false);
                      onJumpToApp('sales');
                    }}
                    className="px-4 py-1.5 font-semibold text-white rounded"
                    style={{ backgroundColor: accentColor }}
                  >
                    {t('inventory.receipts.btnCreateInSales')}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      {t('inventory.receipts.vendorLabel')}
                    </label>
                    <div className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800">
                      <OdooMany2One<LookupPartnerItem>
                        entity="partners"
                        source="purchase"
                        value={newPoSupplierId || null}
                        selectedLabel={
                          data.partners.find((p) => p.id === newPoSupplierId)?.name || ''
                        }
                        extraParams={RECEIPT_QUICK_PO_VENDOR_PARAMS}
                        placeholder={t('inventory.receipts.vendorLabel')}
                        modalTitle={t('inventory.receipts.vendorLabel')}
                        getLabel={(p) => p.name}
                        getSublabel={(p) => p.city || p.email || undefined}
                        onChange={(nextId) => setNewPoSupplierId(nextId || 0)}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      {t('inventory.receipts.productReceivedLabel')}
                    </label>
                    <div className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800">
                      <OdooMany2One<LookupProductItem>
                        entity="products"
                        source="purchase"
                        value={newPoProductId || null}
                        selectedLabel={
                          selectedProductObj
                            ? `[${selectedProductObj.sku}] ${selectedProductObj.name}`
                            : ''
                        }
                        extraParams={RECEIPT_QUICK_PO_PRODUCT_PARAMS}
                        placeholder={t('inventory.receipts.productReceivedLabel')}
                        modalTitle={t('inventory.receipts.productReceivedLabel')}
                        getLabel={(p) => `[${p.sku}] ${p.name}`}
                        getSublabel={(p) => p.uom || undefined}
                        onChange={(nextId, item) => {
                          setNewPoProductId(nextId || 0);
                          setNewPoProductItem(item);
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      {t('inventory.receipts.qtyReceivedLabel', {
                        uom: selectedProductObj?.uom || 'Unit',
                      })}
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={newPoQty}
                      onChange={(e) => setNewPoQty(Math.max(1, Number(e.target.value)))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewModal(false);
                      onJumpToApp('purchase');
                    }}
                    className="text-[#017E84] hover:underline font-medium"
                  >
                    {t('inventory.receipts.openPurchaseModule')}
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewModal(false)}
                      className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded"
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      type="button"
                      disabled={!newPoSupplierId || !newPoProductId}
                      onClick={async () => {
                        await onRunReplenishmentPo({
                          supplierId: newPoSupplierId,
                          productId: newPoProductId,
                          qty: newPoQty,
                          unitCost: selectedProductObj?.unitCost || 0,
                        });
                        setShowNewModal(false);
                      }}
                      className="px-4 py-1.5 font-semibold text-white rounded"
                      style={{ backgroundColor: accentColor }}
                    >
                      {t('inventory.receipts.btnCreateReceiptSched')}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* DELIVERY ORDER (DO) VALIDATION MODAL */}
      {deliverModal && onDeliverSo && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-md shadow-xl border border-slate-200 w-full max-w-md p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {t('inventory.receipts.doModalTitle')}
                </h3>
                <p className="text-[11px] font-mono text-[#017E84] mt-0.5">
                  {deliverModal.reference}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeliverModal(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded p-3 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">{t('inventory.receipts.customerLabel')}</span>
                <span className="font-medium text-slate-900">{deliverModal.contact}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t('inventory.receipts.colProduct')}</span>
                <span className="font-medium text-slate-900">{deliverModal.productName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t('inventory.receipts.orderQtyLabel')}</span>
                <span className="font-mono font-semibold text-slate-900">
                  {formatQty(deliverModal.qtyOrdered)} {deliverModal.uom}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t('inventory.receipts.mfgStatusLabel')}</span>
                <span className="font-mono text-slate-700">{deliverModal.moInfo}</span>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                {t('inventory.receipts.deliveredQtyLabel', { uom: deliverModal.uom })}
              </label>
              <input
                type="number"
                min={1}
                max={deliverModal.qtyOrdered}
                value={deliverModal.qtyToDeliver}
                onChange={(e) => {
                  const val = Math.max(
                    1,
                    Math.min(deliverModal.qtyOrdered, Number(e.target.value) || 1)
                  );
                  setDeliverModal((prev) => (prev ? { ...prev, qtyToDeliver: val } : null));
                }}
                className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono tabular-nums text-slate-900 focus:outline-none focus:border-[#2E7D32]"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                {t('inventory.receipts.doModalHint')}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setDeliverModal(null)}
                className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={busyId === `deliver-so-${deliverModal.soId}`}
                onClick={async () => {
                  await onDeliverSo(deliverModal.soId, deliverModal.qtyToDeliver);
                  setDeliverModal(null);
                }}
                className="px-4 py-1.5 font-semibold text-white rounded disabled:opacity-50"
                style={{ backgroundColor: accentColor }}
              >
                {busyId === `deliver-so-${deliverModal.soId}`
                  ? t('inventory.receipts.validating')
                  : t('inventory.receipts.btnValidateDo')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FragmentGroup({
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
