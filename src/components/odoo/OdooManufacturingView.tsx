import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Columns3,
  List,
  Loader2,
  Lock,
  PackageCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  ShoppingCart,
  Truck,
  XCircle,
} from 'lucide-react';
import { Bom, ErpWorkspace, ManufacturingOrder, Product } from '../../types/erp';
import {
  FG_TRANSFER_STATUS_LABEL,
  formatDate,
  formatIDR,
  formatQty,
  MATERIAL_RETURN_STATUS_LABEL,
  MO_MATERIAL_LABEL,
  MO_STAGE_LABEL,
  PICKING_STATUS_LABEL,
  PR_STATUS_LABEL,
} from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { OdooAppKey } from './OdooAppSwitcher';
import { OdooProductFormSheet, ProductFormPayload } from './OdooProductFormSheet';
import { CustomFilterRule, OdooSearchBar } from './OdooSearchBar';

export type ManufacturingSubMenu = 'operations' | 'bom' | 'products' | 'reporting';

interface OdooManufacturingViewProps {
  data: ErpWorkspace;
  subMenu: ManufacturingSubMenu;
  busyId: string | null;
  initialMoId?: number | null;
  onOpenNewBom: () => void;
  onCreateProduct: (payload: ProductFormPayload) => Promise<number | void>;
  onUpdateProduct: (productId: number, payload: ProductFormPayload) => Promise<void>;
  onAdvanceStage: (moId: number, nextStage: string, qcNotes?: string) => Promise<void>;
  onScheduleMo?: (
    moId: number,
    payload: {
      scheduledDate?: string;
      planningNotes?: string | null;
      batchLotNumber?: string | null;
      confirmSchedule?: boolean;
    }
  ) => Promise<void>;
  onJumpToApp: (app: OdooAppKey) => void;
  onOpenPurchasePr?: () => void;
  onOpenInventoryPicking?: () => void;
  onCreateBomVersion?: (
    bomId: number,
    payload?: {
      version?: string;
      activate?: boolean;
      batchSize?: number;
      maklonFeePerUnit?: number;
      notes?: string;
    }
  ) => Promise<void>;
  onActivateBomVersion?: (bomId: number) => Promise<void>;
  onRecalculateMoMaterials?: (moId: number) => Promise<void>;
  onCreateComponentPicking?: (moId: number) => Promise<void>;
  onConfirmPickingReceipt?: (pickingId: number, notes?: string) => Promise<void>;
  onCancelMo?: (moId: number, reason?: string) => Promise<void>;
  onReportProductionOutput?: (
    moId: number,
    payload: {
      actualQtyProduced: number;
      rejectQty?: number;
      wasteQty?: number;
      batchLotNumber?: string;
      expiryDate?: string;
      notes?: string;
    }
  ) => Promise<void>;
  onValidateMoCompletion?: (
    moId: number,
    payload?: {
      outputId?: number;
      actualQtyProduced?: number;
      rejectQty?: number;
      wasteQty?: number;
      batchLotNumber?: string;
      expiryDate?: string;
      notes?: string;
    }
  ) => Promise<void>;
  onCreateMaterialReturn?: (payload: {
    moId: number;
    pickingRequestId?: number | null;
    notes?: string;
    lines: Array<{
      componentId: number;
      lotId?: number | null;
      lotNumber?: string;
      qtyReturned: number;
      conditionStatus?: 'good' | 'damaged';
      notes?: string;
    }>;
  }) => Promise<void>;
}

const MO_STAGES = [
  { key: 'draft', label: 'Draft (PPIC)' },
  { key: 'material_check', label: 'Cek Bahan' },
  { key: 'weighing_mixing', label: 'Timbang & Ekstraksi' },
  { key: 'filling_packaging', label: 'Filling & Kemas' },
  { key: 'qc_passed', label: 'Lolos QC' },
  { key: 'done', label: 'Selesai' },
];

export function OdooManufacturingView({
  data,
  subMenu,
  busyId,
  initialMoId,
  onOpenNewBom,
  onCreateProduct,
  onUpdateProduct,
  onAdvanceStage,
  onScheduleMo,
  onJumpToApp,
  onOpenPurchasePr,
  onOpenInventoryPicking,
  onCreateBomVersion,
  onActivateBomVersion,
  onRecalculateMoMaterials,
  onCreateComponentPicking,
  onConfirmPickingReceipt,
  onCancelMo,
  onReportProductionOutput,
  onValidateMoCompletion,
  onCreateMaterialReturn,
}: OdooManufacturingViewProps) {
  useI18n();
  const [viewMode, setViewMode] = useState<'list' | 'kanban' | 'form'>(
    initialMoId ? 'form' : 'list'
  );
  const [selectedMoId, setSelectedMoId] = useState<number | null>(initialMoId ?? null);
  const [selectedBomId, setSelectedBomId] = useState<number | null>(null);
  const [productFormMode, setProductFormMode] = useState<'list' | 'new' | 'edit'>('list');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [customFilters, setCustomFilters] = useState<CustomFilterRule[]>([]);
  const [groupBy, setGroupBy] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<'components' | 'output' | 'qc'>('components');
  const [qcInput, setQcInput] = useState('');

  // Step 4: Output form & Return form & BOM New Version state
  const [outActual, setOutActual] = useState<number>(0);
  const [outReject, setOutReject] = useState<number>(0);
  const [outWaste, setOutWaste] = useState<number>(0);
  const [outBatchLot, setOutBatchLot] = useState<string>('');
  const [outExpiry, setOutExpiry] = useState<string>('');
  const [outNotes, setOutNotes] = useState<string>('');

  const [retOpen, setRetOpen] = useState(false);
  const [retComponentId, setRetComponentId] = useState<number>(0);
  const [retLotId, setRetLotId] = useState<number | null>(null);
  const [retQty, setRetQty] = useState<number>(0);
  const [retCondition, setRetCondition] = useState<'good' | 'damaged'>('good');
  const [retNotes, setRetNotes] = useState<string>('');

  const [bomVerOpen, setBomVerOpen] = useState(false);
  const [bomVerName, setBomVerName] = useState('');
  const [bomVerBatchSize, setBomVerBatchSize] = useState<number>(100);
  const [bomVerFee, setBomVerFee] = useState<number>(0);
  const [bomVerActivate, setBomVerActivate] = useState<boolean>(true);
  const [bomVerNotes, setBomVerNotes] = useState('');

  // Tahap 1: PPIC Schedule form state
  const [schedDate, setSchedDate] = useState('');
  const [schedBatchLot, setSchedBatchLot] = useState('');
  const [schedNotes, setSchedNotes] = useState('');

  const isTradingCompany = data.activeCompany?.companyRole === 'trading';
  const companyMap = useMemo(
    () => new Map([...(data.allCompanies || []), ...(data.companies || [])].map((c) => [c.id, c])),
    [data.allCompanies, data.companies]
  );

  useEffect(() => {
    if (initialMoId) {
      setSelectedMoId(initialMoId);
      setViewMode('form');
    }
  }, [initialMoId]);

  useEffect(() => {
    if (!initialMoId) {
      setViewMode('list');
      setSelectedMoId(null);
      setSelectedBomId(null);
      setProductFormMode('list');
      setSelectedProductId(null);
    }
    setActiveFilters([]);
    setCustomFilters([]);
    setGroupBy('');
    setCollapsedGroups({});
    setSearch('');
  }, [subMenu, initialMoId]);

  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const bomMap = new Map(data.boms.map((b) => [b.id, b]));
  const soMap = new Map(data.salesOrders.map((s) => [s.id, s]));
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const todayIso = new Date().toISOString().slice(0, 10);
  const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const monthPrefix = todayIso.slice(0, 7);
  const yearPrefix = todayIso.slice(0, 4);

  const selectedMo: ManufacturingOrder | null =
    selectedMoId !== null
      ? data.manufacturingOrders.find((m) => m.id === selectedMoId) || null
      : null;

  const selectedBom: Bom | null =
    selectedBomId !== null
      ? data.boms.find((b) => b.id === selectedBomId) || null
      : null;

  useEffect(() => {
    if (selectedMo) {
      setOutActual(Number(selectedMo.qtyProduced ?? selectedMo.qtyToProduce ?? 0));
      setOutReject(Number(selectedMo.rejectQty ?? 0));
      setOutWaste(Number(selectedMo.wasteQty ?? 0));
      setOutBatchLot(selectedMo.batchLotNumber || '');
      const exp = new Date();
      exp.setFullYear(exp.getFullYear() + 2);
      setOutExpiry(exp.toISOString().slice(0, 10));
      setOutNotes('');
      setSchedDate(selectedMo.scheduledDate || todayIso);
      setSchedBatchLot(selectedMo.batchLotNumber || '');
      setSchedNotes(selectedMo.planningNotes || '');
    }
  }, [selectedMo?.id, selectedMo?.scheduledDate, selectedMo?.planningNotes, selectedMo?.batchLotNumber]);

  useEffect(() => {
    if (selectedBom) {
      setBomVerName('');
      setBomVerBatchSize(Number(selectedBom.batchSize || 100));
      setBomVerFee(Number(selectedBom.maklonFeePerUnit || 0));
      setBomVerActivate(true);
      setBomVerNotes(selectedBom.notes || '');
      setBomVerOpen(false);
    }
  }, [selectedBom?.id]);

  const filteredMos = data.manufacturingOrders.filter((mo) => {
    const prod = productMap.get(mo.productId)?.name || '';
    const client = partnerMap.get(mo.clientId)?.name || '';
    for (const fk of activeFilters) {
      if (fk === 'todo' && mo.stage === 'done') return false;
      if (
        ['draft', 'material_check', 'weighing_mixing', 'filling_packaging', 'qc_passed', 'done'].includes(
          fk
        ) &&
        mo.stage !== fk
      ) {
        return false;
      }
      if (fk === 'material_ready' && mo.materialStatus !== 'ready') return false;
      if (fk === 'waiting_material' && mo.materialStatus === 'ready') return false;
      if (fk === 'late' && !(mo.stage !== 'done' && mo.scheduledDate < todayIso)) return false;
      if (fk === 'date_today' && mo.scheduledDate !== todayIso) return false;
      if (fk === 'date_7d' && mo.scheduledDate < sevenDaysAgo) return false;
      if (fk === 'date_month' && !mo.scheduledDate.startsWith(monthPrefix)) return false;
      if (fk === 'date_year' && !mo.scheduledDate.startsWith(yearPrefix)) return false;
    }
    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const target =
        cf.field === 'product'
          ? prod
          : cf.field === 'client'
            ? client
            : cf.field === 'batchLot'
              ? mo.batchLotNumber
              : mo.moNumber;
      if (!target.toLowerCase().includes(needle)) return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      mo.moNumber.toLowerCase().includes(q) ||
      mo.batchLotNumber.toLowerCase().includes(q) ||
      prod.toLowerCase().includes(q) ||
      client.toLowerCase().includes(q)
    );
  });

  const groupedMos = useMemo(() => {
    if (!groupBy) return [{ label: '', rows: filteredMos }];
    const map = new Map<string, ManufacturingOrder[]>();
    filteredMos.forEach((mo) => {
      let label = 'Lainnya';
      if (groupBy === 'product') {
        label = productMap.get(mo.productId)?.name || 'Produk';
      } else if (groupBy === 'client') {
        label = partnerMap.get(mo.clientId)?.name || 'Klien';
      } else if (groupBy === 'stage') {
        label = MO_STAGE_LABEL[mo.stage]?.label || mo.stage;
      } else if (groupBy === 'materialStatus') {
        label = MO_MATERIAL_LABEL[mo.materialStatus]?.label || mo.materialStatus;
      } else if (groupBy === 'bom') {
        label = bomMap.get(mo.bomId)?.code || 'Formula BoM';
      } else if (groupBy === 'date_year') {
        label = mo.scheduledDate.slice(0, 4);
      } else if (groupBy === 'date_month') {
        label = mo.scheduledDate.slice(0, 7);
      } else if (groupBy === 'date_day') {
        label = mo.scheduledDate;
      }
      const list = map.get(label) || [];
      list.push(mo);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [filteredMos, groupBy, data.products, data.partners, data.boms]);

  const filteredBoms = data.boms.filter((b) => {
    const fg = productMap.get(b.productId)?.name || '';
    const client = b.clientId ? partnerMap.get(b.clientId)?.name || '' : '';
    for (const fk of activeFilters) {
      if (fk === 'has_client' && !b.clientId) return false;
      if (fk === 'general' && Boolean(b.clientId)) return false;
      if (fk === 'bpom_ok' && !/terdaftar|bpom/i.test(b.bpomStatus)) return false;
      if (fk === 'capsule_tablet' && !/kapsul|tablet/i.test(b.dosageForm)) return false;
    }
    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const target =
        cf.field === 'product'
          ? fg
          : cf.field === 'client'
            ? client
            : cf.field === 'dosageForm'
              ? b.dosageForm
              : b.code;
      if (!target.toLowerCase().includes(needle)) return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      b.code.toLowerCase().includes(q) ||
      fg.toLowerCase().includes(q) ||
      client.toLowerCase().includes(q)
    );
  });

  const groupedBoms = useMemo(() => {
    if (!groupBy) return [{ label: '', rows: filteredBoms }];
    const map = new Map<string, Bom[]>();
    filteredBoms.forEach((b) => {
      let label = 'Lainnya';
      if (groupBy === 'product') label = productMap.get(b.productId)?.name || 'Produk';
      else if (groupBy === 'client')
        label = b.clientId ? partnerMap.get(b.clientId)?.name || 'Klien' : 'Formula Umum';
      else if (groupBy === 'dosageForm') label = b.dosageForm || 'Lainnya';
      else if (groupBy === 'bpomStatus') label = b.bpomStatus || 'Belum Terdaftar';
      const list = map.get(label) || [];
      list.push(b);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [filteredBoms, groupBy, data.products, data.partners]);

  const filteredProducts = data.products.filter((p) => {
    for (const fk of activeFilters) {
      if (fk === 'finished_good' && p.category !== 'finished_good') return false;
      if (fk === 'raw_material' && p.category !== 'raw_material') return false;
      if (fk === 'packaging' && p.category !== 'packaging') return false;
      if (fk === 'factory' && p.ownership !== 'factory') return false;
      if (fk === 'client_consigned' && p.ownership !== 'client_consigned') return false;
    }
    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const target =
        cf.field === 'sku' ? p.sku : cf.field === 'uom' ? p.uom : p.name;
      if (!target.toLowerCase().includes(needle)) return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q)
    );
  });

  const groupedProducts = useMemo(() => {
    if (!groupBy) return [{ label: '', rows: filteredProducts }];
    const map = new Map<string, Product[]>();
    filteredProducts.forEach((p) => {
      const label =
        groupBy === 'category'
          ? p.category
          : groupBy === 'ownership'
            ? p.ownership === 'client_consigned'
              ? 'Titipan Klien'
              : 'Stok Pabrik'
            : p.uom;
      const list = map.get(label) || [];
      list.push(p);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [filteredProducts, groupBy]);

  const openMoForm = (mo: ManufacturingOrder) => {
    setSelectedMoId(mo.id);
    setQcInput(mo.qcNotes || '');
    setViewMode('form');
  };

  const getNextStage = (stage: string): string | null => {
    if (stage === 'material_check') return 'weighing_mixing';
    if (stage === 'weighing_mixing') return 'filling_packaging';
    return null; // qc_passed via Leader Validation, done via Warehouse Receive FG
  };

  const subTitleMap: Record<ManufacturingSubMenu, string> = {
    operations: 'Manufacturing Orders',
    bom: 'Bills of Materials (Formula Herbal)',
    products: 'Produk & Bahan Baku',
    reporting: 'Laporan Produksi',
  };

  if (subMenu === 'products' && productFormMode !== 'list') {
    const selectedProduct =
      selectedProductId !== null ? productMap.get(selectedProductId) || null : null;
    return (
      <OdooProductFormSheet
        data={data}
        selectedProduct={productFormMode === 'edit' ? selectedProduct : null}
        isNew={productFormMode === 'new'}
        busyId={busyId}
        defaultCategory="finished_good"
        onSaveNewProduct={async (payload) => {
          const newId = await onCreateProduct(payload);
          if (newId) {
            setSelectedProductId(newId);
            setProductFormMode('edit');
          } else {
            setProductFormMode('list');
          }
          return newId;
        }}
        onUpdateProduct={onUpdateProduct}
        onBackToList={() => {
          setProductFormMode('list');
          setSelectedProductId(null);
        }}
        onResetToNew={() => {
          setSelectedProductId(null);
          setProductFormMode('new');
        }}
        onJumpToApp={onJumpToApp}
      />
    );
  }

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      {/* Control Panel */}
      <div className="bg-white/92 backdrop-blur-xs border-b border-[#2E7D32]/15 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {!isTradingCompany && subMenu === 'bom' && (
            <button
              onClick={onOpenNewBom}
              className="px-3.5 py-1.5 text-xs font-semibold bg-[#2E7D32] hover:bg-[#236327] text-white rounded flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> Baru
            </button>
          )}
          {!isTradingCompany && subMenu === 'products' && (
            <button
              onClick={() => {
                setSelectedProductId(null);
                setProductFormMode('new');
              }}
              className="px-3.5 py-1.5 text-xs font-semibold bg-[#2E7D32] hover:bg-[#236327] text-white rounded flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> Baru
            </button>
          )}
          {isTradingCompany && (
            <span className="px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold inline-flex items-center gap-1.5">
              <Lock className="w-3 h-3" /> Read-Only Trading (Dikelola PT SHI)
            </span>
          )}
          <div className="flex items-center gap-1.5 text-sm">
            <button
              onClick={() => {
                setViewMode('list');
                setSelectedMoId(null);
                setSelectedBomId(null);
              }}
              className={`font-medium ${
                viewMode === 'form' ? 'text-[#017E84] hover:underline' : 'text-slate-900'
              }`}
            >
              {subTitleMap[subMenu]}
            </button>
            {viewMode === 'form' && subMenu === 'operations' && selectedMo && (
              <>
                <span className="text-slate-400">/</span>
                <span className="font-mono font-semibold text-slate-900">
                  {selectedMo.moNumber}
                </span>
              </>
            )}
            {viewMode === 'form' && subMenu === 'bom' && selectedBom && (
              <>
                <span className="text-slate-400">/</span>
                <span className="font-mono font-semibold text-slate-900">
                  {selectedBom.code}
                </span>
              </>
            )}
          </div>
        </div>

        {viewMode !== 'form' && subMenu !== 'reporting' && (
          <OdooSearchBar
            storageKey={`herbamaklon_mrp_${subMenu}`}
            accentColor={accentColor}
            search={search}
            onSearchChange={setSearch}
            filterSections={
              subMenu === 'operations'
                ? [
                    [
                      { key: 'todo', label: 'Untuk Dilakukan' },
                      { key: 'my_mo', label: 'Order Produksi Saya' },
                    ],
                    [
                      { key: 'draft', label: 'Draft (PPIC)' },
                      { key: 'material_check', label: 'Cek Bahan' },
                      { key: 'weighing_mixing', label: 'Timbang & Ekstraksi' },
                      { key: 'filling_packaging', label: 'Filling & Kemas' },
                      { key: 'qc_passed', label: 'Lolos QC' },
                      { key: 'done', label: 'Selesai' },
                    ],
                    [
                      { key: 'material_ready', label: 'Bahan Tersedia' },
                      { key: 'waiting_material', label: 'Menunggu Bahan' },
                      { key: 'late', label: 'Terlambat' },
                    ],
                    [
                      {
                        key: 'scheduled_date',
                        label: 'Tanggal Terjadwal',
                        children: [
                          { key: 'date_today', label: 'Hari Ini' },
                          { key: 'date_7d', label: '7 Hari Terakhir' },
                          { key: 'date_month', label: 'Bulan Ini' },
                          { key: 'date_year', label: 'Tahun Ini' },
                        ],
                      },
                    ],
                  ]
                : subMenu === 'bom'
                  ? [
                      [
                        { key: 'has_client', label: 'Formula Khusus Klien' },
                        { key: 'general', label: 'Formula Umum' },
                      ],
                      [
                        { key: 'bpom_ok', label: 'Terdaftar BPOM' },
                        { key: 'capsule_tablet', label: 'Kapsul / Tablet' },
                      ],
                    ]
                  : [
                      [
                        { key: 'finished_good', label: 'Produk Jadi' },
                        { key: 'raw_material', label: 'Bahan Baku Herbal' },
                        { key: 'packaging', label: 'Kemasan & Botol' },
                      ],
                      [
                        { key: 'factory', label: 'Milik Pabrik' },
                        { key: 'client_consigned', label: 'Titipan Klien' },
                      ],
                    ]
            }
            activeFilters={activeFilters}
            onToggleFilter={(k) =>
              setActiveFilters((prev) =>
                prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]
              )
            }
            customFilterFields={
              subMenu === 'operations'
                ? [
                    { key: 'moNumber', label: 'Referensi MO' },
                    { key: 'product', label: 'Produk Jadi' },
                    { key: 'client', label: 'Klien Maklon' },
                    { key: 'batchLot', label: 'Nomor Lot Batch' },
                  ]
                : subMenu === 'bom'
                  ? [
                      { key: 'code', label: 'Kode BoM' },
                      { key: 'product', label: 'Produk Jadi' },
                      { key: 'client', label: 'Klien Pemilik' },
                      { key: 'dosageForm', label: 'Bentuk Sediaan' },
                    ]
                  : [
                      { key: 'name', label: 'Nama Produk / Bahan' },
                      { key: 'sku', label: 'SKU' },
                      { key: 'uom', label: 'Satuan' },
                    ]
            }
            customFilters={customFilters}
            onAddCustomFilter={(rule) =>
              setCustomFilters((prev) => [...prev, { id: `cf-${Date.now()}`, ...rule }])
            }
            onRemoveCustomFilter={(id) =>
              setCustomFilters((prev) => prev.filter((item) => item.id !== id))
            }
            groupOptions={
              subMenu === 'operations'
                ? [
                    { key: 'product', label: 'Produk' },
                    { key: 'client', label: 'Klien Maklon' },
                    { key: 'stage', label: 'Tahap Produksi' },
                    { key: 'materialStatus', label: 'Kesiapan Bahan' },
                    {
                      key: 'scheduled_grp',
                      label: 'Tanggal Terjadwal',
                      children: [
                        { key: 'date_year', label: 'Tahun' },
                        { key: 'date_month', label: 'Bulan' },
                        { key: 'date_day', label: 'Hari' },
                      ],
                    },
                    { key: 'bom', label: 'Formula BoM', section: 'custom' },
                  ]
                : subMenu === 'bom'
                  ? [
                      { key: 'product', label: 'Produk Jadi' },
                      { key: 'client', label: 'Klien Pemilik' },
                      { key: 'dosageForm', label: 'Bentuk Sediaan' },
                      { key: 'bpomStatus', label: 'Status BPOM' },
                    ]
                  : [
                      { key: 'category', label: 'Kategori' },
                      { key: 'ownership', label: 'Kepemilikan Stok' },
                      { key: 'uom', label: 'Satuan' },
                    ]
            }
            groupBy={groupBy}
            onChangeGroupBy={setGroupBy}
            onApplyAll={({ filters, groupBy: g, query }) => {
              setActiveFilters(filters);
              setGroupBy(g);
              setSearch(query);
            }}
          />
        )}

        <div className="flex items-center gap-3">
          {subMenu === 'operations' && (
            <div className="flex items-center border border-slate-300 rounded overflow-hidden">
              <button
                onClick={() => setViewMode('list')}
                className={`p-1.5 ${
                  viewMode === 'list'
                    ? 'bg-slate-200 text-slate-900'
                    : 'bg-white text-slate-500 hover:bg-slate-50'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewMode('kanban')}
                className={`p-1.5 border-l border-slate-300 ${
                  viewMode === 'kanban'
                    ? 'bg-slate-200 text-slate-900'
                    : 'bg-white text-slate-500 hover:bg-slate-50'
                }`}
              >
                <Columns3 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-4 sm:p-6 flex-1">
        {subMenu === 'operations' && (
          <>
            {viewMode === 'list' && (
              <div className="bg-white border border-slate-200 rounded overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2.5 px-4">Referensi</th>
                        <th className="py-2.5 px-4">Jadwal</th>
                        <th className="py-2.5 px-4">Produk</th>
                        <th className="py-2.5 px-4">Lot / Batch</th>
                        <th className="py-2.5 px-4">Klien</th>
                        <th className="py-2.5 px-4">Kesiapan Bahan</th>
                        <th className="py-2.5 px-4 text-right">Kuantitas</th>
                        <th className="py-2.5 px-4">Tahap</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {groupedMos.map((grp) => {
                        const isCollapsed = Boolean(collapsedGroups[grp.label]);
                        return (
                          <Fragment key={grp.label || 'all'}>
                            {groupBy && (
                              <tr className="bg-slate-50/90 border-b border-slate-200 font-semibold text-slate-800">
                                <td colSpan={8} className="py-2 px-4">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCollapsedGroups((prev) => ({
                                        ...prev,
                                        [grp.label]: !prev[grp.label],
                                      }))
                                    }
                                    className="flex items-center gap-2 hover:text-[#2E7D32]"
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
                                </td>
                              </tr>
                            )}
                            {!isCollapsed &&
                              grp.rows.map((mo) => {
                                const prod = productMap.get(mo.productId);
                                const client = partnerMap.get(mo.clientId);
                                const mat = MO_MATERIAL_LABEL[mo.materialStatus] || {
                                  label: mo.materialStatus,
                                  tone: '',
                                };
                                const st = MO_STAGE_LABEL[mo.stage] || {
                                  label: mo.stage,
                                  tone: '',
                                };
                                return (
                                  <tr
                                    key={mo.id}
                                    onClick={() => openMoForm(mo)}
                                    className="hover:bg-[#2E7D32]/5 cursor-pointer transition-colors"
                                  >
                                    <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                                      {mo.moNumber}
                                    </td>
                                    <td className="py-2.5 px-4 font-mono text-slate-600">
                                      {formatDate(mo.scheduledDate)}
                                    </td>
                                    <td className="py-2.5 px-4 font-medium text-slate-900">
                                      {prod?.name}
                                    </td>
                                    <td className="py-2.5 px-4 font-mono text-slate-600">
                                      {mo.batchLotNumber}
                                    </td>
                                    <td className="py-2.5 px-4 text-slate-700">{client?.name}</td>
                                    <td className={`py-2.5 px-4 font-medium ${mat.tone}`}>
                                      {mat.label}
                                    </td>
                                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                                      {formatQty(mo.qtyToProduce)} {prod?.uom}
                                    </td>
                                    <td className={`py-2.5 px-4 font-medium ${st.tone}`}>
                                      {st.label}
                                    </td>
                                  </tr>
                                );
                              })}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {viewMode === 'kanban' && (
              <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3">
                {MO_STAGES.map((col) => {
                  const items = filteredMos.filter((m) => m.stage === col.key);
                  return (
                    <div key={col.key} className="bg-slate-200/60 rounded p-2.5 space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[11px] font-semibold text-slate-800 truncate">
                          {col.label}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {items.length}
                        </span>
                      </div>
                      {items.map((mo) => {
                        const prod = productMap.get(mo.productId);
                        const mat = MO_MATERIAL_LABEL[mo.materialStatus] || {
                          label: mo.materialStatus,
                          tone: '',
                        };
                        return (
                          <button
                            key={mo.id}
                            onClick={() => openMoForm(mo)}
                            className="w-full text-left bg-white border border-slate-200 hover:border-[#2E7D32] rounded p-3 transition-colors"
                          >
                            <div className="text-xs font-mono font-semibold text-[#017E84]">
                              {mo.moNumber}
                            </div>
                            <div className="mt-1 text-xs font-medium text-slate-900 truncate">
                              {prod?.name}
                            </div>
                            <div className="mt-1 text-[11px] font-mono text-slate-500">
                              {formatQty(mo.qtyToProduce)} {prod?.uom} · {mo.batchLotNumber}
                            </div>
                            <div className={`mt-1.5 text-[11px] font-medium ${mat.tone}`}>
                              {mat.label}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}

            {viewMode === 'form' && selectedMo && (() => {
              const moMoves = data.moMaterialMoves.filter((mv) => mv.moId === selectedMo.id);
              const moPickings = (data.componentPickingRequests || []).filter(
                (p) => p.moId === selectedMo.id && p.status !== 'cancelled'
              );
              const moPrs = (data.purchaseRequests || []).filter((pr) => pr.sourceMoId === selectedMo.id);
              const moOutputs = (data.productionOutputs || []).filter((o) => o.moId === selectedMo.id);
              const moFgTransfers = (data.fgReceiptTransfers || []).filter((f) => f.moId === selectedMo.id);
              const moReturns = (data.materialReturns || []).filter((r) => r.moId === selectedMo.id);

              const hasShortage = moMoves.some(
                (m) =>
                  m.status === 'shortage_pr' ||
                  m.status === 'shortage_po' ||
                  m.status === 'shortage_client'
              );
              const hasConfirmedPicking = moPickings.some(
                (p) => p.status === 'received_by_production' || p.status === 'done'
              );
              const hasPendingPicking = moPickings.some(
                (p) =>
                  p.status === 'waiting_warehouse' ||
                  p.status === 'partially_picked' ||
                  p.status === 'picked_by_warehouse'
              );
              const canCancelMo =
                !isTradingCompany &&
                (selectedMo.stage === 'draft' || selectedMo.stage === 'material_check') &&
                !moPickings.some(
                  (p) =>
                    p.status === 'picked_by_warehouse' ||
                    p.status === 'received_by_production' ||
                    p.status === 'done'
                );
              const ownerCo = selectedMo.ownerCompanyId ? companyMap.get(selectedMo.ownerCompanyId) : null;
              const linkedPos = data.purchaseOrders.filter((p) => p.sourceMoId === selectedMo.id);
              const linkedCmrs = data.clientMaterialReceipts.filter(
                (c) => c.sourceMoId === selectedMo.id
              );

              return (
              <div className="max-w-5xl mx-auto space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {!isTradingCompany && selectedMo.stage === 'draft' && onScheduleMo && (
                      <button
                        type="button"
                        disabled={busyId === `schedule-mo-${selectedMo.id}`}
                        onClick={() =>
                          onScheduleMo(selectedMo.id, {
                            scheduledDate: schedDate || selectedMo.scheduledDate,
                            batchLotNumber: schedBatchLot || selectedMo.batchLotNumber,
                            planningNotes: schedNotes,
                            confirmSchedule: true,
                          })
                        }
                        className="px-3.5 py-1.5 text-xs font-semibold bg-[#2E7D32] hover:bg-[#236327] text-white rounded inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                      >
                        {busyId === `schedule-mo-${selectedMo.id}` && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>
                          {busyId === `schedule-mo-${selectedMo.id}`
                            ? 'Menjadwalkan...'
                            : 'Konfirmasi Jadwal PPIC → Cek Bahan'}
                        </span>
                      </button>
                    )}

                    {!isTradingCompany && selectedMo.stage !== 'done' && selectedMo.stage !== 'cancelled' && (() => {
                      const next = getNextStage(selectedMo.stage);
                      if (!next) return null;
                      const blocked =
                        selectedMo.stage === 'material_check' &&
                        (hasShortage ||
                          (moMoves.length > 0 && (!hasConfirmedPicking || hasPendingPicking)));
                      const isBusy = busyId === `advance-mo-${selectedMo.id}`;
                      const labelMap: Record<string, string> = {
                        weighing_mixing: 'Mulai Produksi (Bahan Sudah Diterima)',
                        filling_packaging: 'Lanjut Filling & Pengemasan',
                      };

                      return (
                        <button
                          disabled={isBusy || blocked}
                          onClick={() =>
                            onAdvanceStage(
                              selectedMo.id,
                              next,
                              qcInput || selectedMo.qcNotes || undefined
                            )
                          }
                          className="px-3.5 py-1.5 text-xs font-semibold bg-[#2E7D32] hover:bg-[#236327] text-white rounded inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 transition-transform whitespace-nowrap"
                        >
                          {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>{isBusy ? 'Memproses...' : labelMap[next] || next}</span>
                        </button>
                      );
                    })()}

                    {!isTradingCompany &&
                      selectedMo.stage === 'filling_packaging' &&
                      onValidateMoCompletion && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('output')}
                          className="px-3.5 py-1.5 text-xs font-semibold bg-[#017E84] text-white rounded hover:bg-[#01666b] inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Input Output &amp; Validasi Selesai MO</span>
                        </button>
                      )}

                    {!isTradingCompany &&
                      (selectedMo.stage === 'draft' || selectedMo.stage === 'material_check') &&
                      onRecalculateMoMaterials && (
                        <button
                          type="button"
                          disabled={busyId === `recalc-mo-${selectedMo.id}`}
                          onClick={() => onRecalculateMoMaterials(selectedMo.id)}
                          className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>
                            {busyId === `recalc-mo-${selectedMo.id}` ? 'Menghitung...' : 'Cek Ulang Bahan'}
                          </span>
                        </button>
                      )}

                    {!isTradingCompany &&
                      selectedMo.stage === 'material_check' &&
                      !hasShortage &&
                      moPickings.length === 0 &&
                      onCreateComponentPicking && (
                        <button
                          type="button"
                          disabled={busyId === `create-pick-${selectedMo.id}`}
                          onClick={() => onCreateComponentPicking(selectedMo.id)}
                          className="px-3 py-1.5 text-xs font-semibold bg-[#017E84] text-white rounded hover:bg-[#01666b] inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          <span>Buat Picking Komponen</span>
                        </button>
                      )}

                    {moPrs.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenPurchasePr ? onOpenPurchasePr() : onJumpToApp('purchase')
                        }
                        className="px-3 py-1.5 text-xs font-semibold bg-amber-600 text-white rounded hover:bg-amber-700 whitespace-nowrap"
                      >
                        PR Shortage ({moPrs.length})
                      </button>
                    )}

                    {(moPickings.length > 0 || moFgTransfers.length > 0) && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenInventoryPicking ? onOpenInventoryPicking() : onJumpToApp('inventory')
                        }
                        className="px-3 py-1.5 text-xs font-medium bg-white border border-[#017E84] text-[#017E84] hover:bg-[#E6F2F3] rounded whitespace-nowrap"
                      >
                        Buka Picking / Terima FG Gudang
                      </button>
                    )}

                    {canCancelMo && onCancelMo && (
                      <button
                        type="button"
                        disabled={busyId === `cancel-mo-${selectedMo.id}`}
                        onClick={() => onCancelMo(selectedMo.id, 'Dibatalkan sebelum picking komponen')}
                        className="px-3 py-1.5 text-xs font-medium bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 rounded inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-60"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>
                          {busyId === `cancel-mo-${selectedMo.id}` ? 'Membatalkan...' : 'Batalkan MO'}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center border border-slate-300 bg-white rounded overflow-hidden">
                    {selectedMo.stage === 'cancelled' ? (
                      <div className="px-3 py-1.5 text-[11px] font-semibold bg-rose-600 text-white">
                        Dibatalkan
                      </div>
                    ) : (
                      MO_STAGES.map((st, idx) => {
                        const isCurrent = selectedMo.stage === st.key;
                        return (
                          <div
                            key={st.key}
                            className={`px-2.5 py-1.5 text-[11px] font-medium ${
                              idx > 0 ? 'border-l border-slate-200' : ''
                            } ${
                              isCurrent
                                ? 'bg-[#2E7D32] text-white font-semibold'
                                : 'text-slate-500 bg-white'
                            }`}
                          >
                            {st.label}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="bg-white border border-slate-300 rounded shadow-xs overflow-hidden">
                  <div className="border-b border-slate-200 px-6 py-2 flex flex-wrap justify-between items-center gap-2 bg-slate-50/50">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      {ownerCo && (
                        <span className="px-2.5 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-800 font-semibold">
                          Kepemilikan Stok &amp; FG: {ownerCo.shortName || ownerCo.code} ({ownerCo.legalName})
                        </span>
                      )}
                      {selectedMo.bomVersionSnapshot && (
                        <span className="px-2.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-mono">
                          BoM Snapshot: {selectedMo.bomVersionSnapshot}
                        </span>
                      )}
                      {selectedMo.splitSequence && selectedMo.splitSequence > 1 && (
                        <span className="px-2.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 font-mono">
                          Split Batch #{selectedMo.splitSequence}
                        </span>
                      )}
                    </div>
                    <div className="flex gap-2">
                      {selectedMo.salesOrderId && (
                        <button
                          onClick={() => onJumpToApp('sales')}
                          className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded flex items-center gap-2 text-xs"
                        >
                          <ShoppingCart className="w-4 h-4 text-[#EA580C]" />
                          <div className="text-left">
                            <div className="font-mono font-semibold text-slate-900 leading-none">
                              1
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">Sales Order</div>
                          </div>
                        </button>
                      )}
                      <button
                        onClick={() => onJumpToApp('purchase')}
                        className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded flex items-center gap-2 text-xs"
                      >
                        <Truck className="w-4 h-4 text-[#0284C7]" />
                        <div className="text-left">
                          <div className="font-mono font-semibold text-slate-900 leading-none">
                            {linkedPos.length + linkedCmrs.length + moPrs.length}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            PO / PR / Titipan
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>

                  <div className="p-6 sm:p-8">
                    <div className="text-xs text-slate-500 font-medium">
                      Manufacturing Order
                    </div>
                    <h2 className="text-2xl font-bold font-mono text-slate-900 mt-0.5">
                      {selectedMo.moNumber}
                    </h2>

                    <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3 text-xs">
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                        <span className="font-semibold text-slate-700">Produk</span>
                        <span className="col-span-2 font-medium text-[#017E84]">
                          {productMap.get(selectedMo.productId)?.name}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                        <span className="font-semibold text-slate-700">Kuantitas Rencana</span>
                        <span className="col-span-2 font-mono tabular-nums text-slate-900">
                          {formatQty(selectedMo.qtyToProduce)}{' '}
                          {productMap.get(selectedMo.productId)?.uom}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                        <span className="font-semibold text-slate-700">Formula BoM</span>
                        <span className="col-span-2 font-mono text-slate-800">
                          {bomMap.get(selectedMo.bomId)?.code} ({selectedMo.bomVersionSnapshot || bomMap.get(selectedMo.bomId)?.version || 'v1.0'})
                        </span>
                      </div>
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                        <span className="font-semibold text-slate-700">Nomor Lot Batch</span>
                        <span className="col-span-2 font-mono font-semibold text-slate-900">
                          {selectedMo.batchLotNumber}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                        <span className="font-semibold text-slate-700">Klien Maklon</span>
                        <span className="col-span-2 text-slate-800">
                          {partnerMap.get(selectedMo.clientId)?.name}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                        <span className="font-semibold text-slate-700">Dokumen Sumber</span>
                        <span className="col-span-2 font-mono text-slate-800">
                          {selectedMo.salesOrderId
                            ? soMap.get(selectedMo.salesOrderId)?.orderNumber
                            : '-'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                        <span className="font-semibold text-slate-700">Aktual / Yield</span>
                        <span className="col-span-2 font-mono text-slate-800">
                          {Number(selectedMo.qtyProduced || 0) > 0 || moOutputs.length > 0
                            ? `${formatQty(selectedMo.qtyProduced || 0)} (Reject ${formatQty(selectedMo.rejectQty || 0)}, Waste ${formatQty(selectedMo.wasteQty || 0)}) · Yield ${selectedMo.yieldPercent ?? 0}%`
                            : 'Belum divalidasi'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                        <span className="font-semibold text-slate-700">Kesiapan Bahan</span>
                        <span
                          className={`col-span-2 font-semibold ${
                            MO_MATERIAL_LABEL[selectedMo.materialStatus]?.tone || ''
                          }`}
                        >
                          {MO_MATERIAL_LABEL[selectedMo.materialStatus]?.label || selectedMo.materialStatus}
                        </span>
                      </div>
                    </div>

                    {!isTradingCompany &&
                      (selectedMo.stage === 'draft' || selectedMo.stage === 'material_check') &&
                      onScheduleMo && (
                        <div className="mt-5 border border-[#017E84]/30 bg-[#E6F2F3]/50 rounded p-4 space-y-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="font-semibold text-slate-900">
                                Penjadwalan Produksi PPIC
                                {selectedMo.autoCreatedFromSo ? ' (Auto Draft dari SO SHI)' : ''}
                              </div>
                              <div className="text-[11px] text-slate-600 mt-0.5">
                                {hasShortage
                                  ? 'Bahan baku saat ini kurang (PR Shortage diterbitkan untuk Trading). PPIC tetap dapat menjadwalkan dan mengonfirmasi jadwal produksi lebih awal.'
                                  : 'Atur tanggal produksi, lot batch, dan catatan PPIC sebelum memulai proses timbang/ekstraksi.'}
                              </div>
                            </div>
                            {selectedMo.planningNotes && (
                              <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] text-slate-700">
                                Jadwal tersimpan: {formatDate(selectedMo.scheduledDate)}
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                Tanggal Terjadwal Produksi
                              </label>
                              <input
                                type="date"
                                value={schedDate}
                                onChange={(e) => setSchedDate(e.target.value)}
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                Nomor Lot Batch
                              </label>
                              <input
                                type="text"
                                value={schedBatchLot}
                                onChange={(e) => setSchedBatchLot(e.target.value)}
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                Catatan PPIC
                              </label>
                              <input
                                type="text"
                                value={schedNotes}
                                onChange={(e) => setSchedNotes(e.target.value)}
                                placeholder="Contoh: Jalankan line ekstraksi #2 sambil tunggu PO Trading..."
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                              />
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={busyId === `schedule-mo-${selectedMo.id}`}
                              onClick={() =>
                                onScheduleMo(selectedMo.id, {
                                  scheduledDate: schedDate || selectedMo.scheduledDate,
                                  batchLotNumber: schedBatchLot || selectedMo.batchLotNumber,
                                  planningNotes: schedNotes,
                                  confirmSchedule: false,
                                })
                              }
                              className="px-3 py-1.5 rounded bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 font-semibold disabled:opacity-60"
                            >
                              {busyId === `schedule-mo-${selectedMo.id}`
                                ? 'Menyimpan...'
                                : 'Simpan Jadwal PPIC'}
                            </button>
                            {selectedMo.stage === 'draft' && (
                              <button
                                type="button"
                                disabled={busyId === `schedule-mo-${selectedMo.id}`}
                                onClick={() =>
                                  onScheduleMo(selectedMo.id, {
                                    scheduledDate: schedDate || selectedMo.scheduledDate,
                                    batchLotNumber: schedBatchLot || selectedMo.batchLotNumber,
                                    planningNotes: schedNotes,
                                    confirmSchedule: true,
                                  })
                                }
                                className="px-3 py-1.5 rounded bg-[#2E7D32] hover:bg-[#236327] text-white font-semibold disabled:opacity-60"
                              >
                                Konfirmasi Jadwal → Cek Bahan
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                    <div className="mt-8">
                      <div className="flex border-b border-slate-200 gap-4 text-xs">
                        <button
                          onClick={() => setActiveTab('components')}
                          className={`pb-2 px-1 font-semibold border-b-2 transition-colors ${
                            activeTab === 'components'
                              ? 'border-[#2E7D32] text-[#2E7D32]'
                              : 'border-transparent text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          Komponen, Picking &amp; PR ({moMoves.length})
                        </button>
                        <button
                          onClick={() => setActiveTab('output')}
                          className={`pb-2 px-1 font-semibold border-b-2 transition-colors ${
                            activeTab === 'output'
                              ? 'border-[#2E7D32] text-[#2E7D32]'
                              : 'border-transparent text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          Output Produksi, Validasi FG &amp; Retur ({moOutputs.length})
                        </button>
                        <button
                          onClick={() => setActiveTab('qc')}
                          className={`pb-2 px-1 font-semibold border-b-2 transition-colors ${
                            activeTab === 'qc'
                              ? 'border-[#2E7D32] text-[#2E7D32]'
                              : 'border-transparent text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          Quality Control (CPOBAB)
                        </button>
                      </div>

                      {activeTab === 'components' ? (
                        <div className="mt-3 space-y-5">
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                                  <th className="py-2 pr-3">Komponen</th>
                                  <th className="py-2 px-3">Sumber</th>
                                  <th className="py-2 px-3 text-right">Butuh</th>
                                  <th className="py-2 px-3 text-right">Tersedia</th>
                                  <th className="py-2 px-3 text-right">Picked</th>
                                  <th className="py-2 px-3 text-right">Retur</th>
                                  <th className="py-2 px-3 text-right">Konsumsi</th>
                                  <th className="py-2 pl-3">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {moMoves.map((mv) => {
                                  const comp = productMap.get(mv.componentId);
                                  const isClient = mv.supplySource === 'client_provided';
                                  const isTrading = mv.supplySource === 'trading_owned';
                                  return (
                                    <tr key={mv.id}>
                                      <td className="py-2.5 pr-3 font-medium text-slate-900">
                                        {comp?.name}
                                      </td>
                                      <td className="py-2.5 px-3">
                                        <span
                                          className={
                                            isClient
                                              ? 'text-indigo-700 font-medium'
                                              : isTrading
                                                ? 'text-teal-700 font-medium'
                                                : 'text-slate-700'
                                          }
                                        >
                                          {isClient
                                            ? 'Titipan Klien'
                                            : isTrading
                                              ? 'Milik Trading'
                                              : 'Stok Pabrik'}
                                        </span>
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                        {formatQty(mv.qtyRequired)} {comp?.uom}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                                        {formatQty(mv.qtyAvailable)} {comp?.uom}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#017E84]">
                                        {formatQty(mv.qtyPicked || 0)} {comp?.uom}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700">
                                        {formatQty(mv.qtyReturned || 0)} {comp?.uom}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                                        {formatQty(mv.qtyConsumed)} {comp?.uom}
                                      </td>
                                      <td className="py-2.5 pl-3 font-medium">
                                        {mv.status === 'ready' && (
                                          <span className="text-emerald-700">Siap / Terreservasi</span>
                                        )}
                                        {mv.status === 'picked' && (
                                          <span className="text-[#017E84]">Sudah Dipick</span>
                                        )}
                                        {mv.status === 'consumed' && (
                                          <span className="text-slate-700">Terkonsumsi</span>
                                        )}
                                        {mv.status === 'shortage_pr' && (
                                          <span className="text-rose-700">Shortage → PR</span>
                                        )}
                                        {mv.status === 'shortage_po' && (
                                          <span className="text-amber-700">Menunggu PO</span>
                                        )}
                                        {mv.status === 'shortage_client' && (
                                          <span className="text-rose-700">Menunggu Bahan Klien</span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>

                          {/* Component Picking Requests */}
                          <div className="border border-slate-200 rounded p-4 space-y-2.5 bg-slate-50/70">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-semibold text-slate-800 text-xs">
                                Component Picking Request (Gudang → Produksi)
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenInventoryPicking
                                    ? onOpenInventoryPicking()
                                    : onJumpToApp('inventory')
                                }
                                className="text-[11px] font-semibold text-[#017E84] hover:underline"
                              >
                                Kelola Antrean Picking di Inventaris →
                              </button>
                            </div>
                            {moPickings.length === 0 ? (
                              <div className="text-[11px] text-slate-500">
                                Belum ada picking request (akan dibuat saat semua stok tersedia/siap).
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {moPickings.map((pk) => {
                                  const st = PICKING_STATUS_LABEL[pk.status] || {
                                    label: pk.status,
                                    tone: 'text-slate-700',
                                  };
                                  const firstPickLine = (data.componentPickingLines || []).find(
                                    (pl) => pl.pickingRequestId === pk.id
                                  );
                                  return (
                                    <div
                                      key={pk.id}
                                      className="bg-white border border-slate-200 rounded px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                                    >
                                      <div>
                                        <span className="font-mono font-semibold text-[#017E84]">
                                          {pk.pickNumber}
                                        </span>
                                        <span className="mx-2 text-slate-300">|</span>
                                        <span className={`font-semibold ${st.tone}`}>{st.label}</span>
                                        <span className="ml-2 text-[11px] text-slate-500 font-mono">
                                          ({firstPickLine?.fromLocation || 'WH-SHI/RM'} →{' '}
                                          {firstPickLine?.toLocation || 'WH-SHI/Production'})
                                        </span>
                                      </div>
                                      {!isTradingCompany &&
                                        pk.status === 'picked_by_warehouse' &&
                                        onConfirmPickingReceipt && (
                                          <button
                                            type="button"
                                            disabled={busyId === `confirm-pick-${pk.id}`}
                                            onClick={() => onConfirmPickingReceipt(pk.id)}
                                            className="px-3 py-1 rounded bg-[#2E7D32] hover:bg-[#236327] text-white text-[11px] font-semibold disabled:opacity-60"
                                          >
                                            {busyId === `confirm-pick-${pk.id}`
                                              ? 'Mengonfirmasi...'
                                              : 'Konfirmasi Terima Bahan di Produksi'}
                                          </button>
                                        )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {/* Linked Purchase Requests */}
                          {moPrs.length > 0 && (
                            <div className="border border-amber-200 rounded p-4 space-y-2 bg-amber-50/50">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-amber-900 text-xs">
                                  Purchase Request Shortage Bahan Baku ({moPrs.length})
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenPurchasePr ? onOpenPurchasePr() : onJumpToApp('purchase')
                                  }
                                  className="text-[11px] font-semibold text-[#017E84] hover:underline"
                                >
                                  Buka Persetujuan PR di Pembelian →
                                </button>
                              </div>
                              <div className="space-y-1.5 text-xs">
                                {moPrs.map((pr) => {
                                  const comp = productMap.get(pr.componentId);
                                  const buyerCo = companyMap.get(
                                    pr.buyerCompanyId ?? pr.tradingOwnerId ?? 0
                                  );
                                  const prSt = PR_STATUS_LABEL[pr.approvalStatus] || {
                                    label: pr.approvalStatus,
                                    tone: 'text-slate-700',
                                  };
                                  return (
                                    <div
                                      key={pr.id}
                                      className="bg-white border border-amber-200 rounded px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                                    >
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="font-mono font-semibold text-slate-900">
                                          {pr.prNumber}
                                        </span>
                                        <span>— {comp?.name} ·</span>
                                        <span className="font-mono font-semibold text-rose-700">
                                          Shortage: {formatQty(pr.shortageQty)} {comp?.uom || ''}
                                        </span>
                                        {buyerCo && (
                                          <span className="px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-semibold">
                                            Buyer: {buyerCo.shortName || buyerCo.code}
                                          </span>
                                        )}
                                      </div>
                                      <span className={`font-semibold text-[11px] ${prSt.tone}`}>
                                        {prSt.label}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : activeTab === 'output' ? (
                        <div className="mt-4 space-y-5 text-xs">
                          {/* Output & Leader Validation Form */}
                          {!isTradingCompany &&
                            selectedMo.stage !== 'done' &&
                            selectedMo.stage !== 'cancelled' && (
                              <div className="border border-slate-200 rounded p-4 space-y-3 bg-slate-50/70">
                                <div className="font-semibold text-slate-900">
                                  Catat Output Produksi Aktual &amp; Validasi Selesai MO (Leader)
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                      Qty Aktual
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      value={outActual}
                                      onChange={(e) => setOutActual(Number(e.target.value))}
                                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-right bg-white"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                      Reject
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      value={outReject}
                                      onChange={(e) => setOutReject(Number(e.target.value))}
                                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-right bg-white"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                      Waste / Susut
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      value={outWaste}
                                      onChange={(e) => setOutWaste(Number(e.target.value))}
                                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-right bg-white"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                      No. Lot Batch FG
                                    </label>
                                    <input
                                      type="text"
                                      value={outBatchLot}
                                      onChange={(e) => setOutBatchLot(e.target.value)}
                                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono bg-white"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                      Kedaluwarsa
                                    </label>
                                    <input
                                      type="date"
                                      value={outExpiry}
                                      onChange={(e) => setOutExpiry(e.target.value)}
                                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono bg-white"
                                    />
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="text-[11px] font-mono text-slate-600">
                                    Estimasi Yield:{' '}
                                    <span className="font-bold text-[#2E7D32]">
                                      {Number(selectedMo.qtyToProduce) > 0
                                        ? ((outActual / Number(selectedMo.qtyToProduce)) * 100).toFixed(2)
                                        : '0.00'}
                                      %
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    {onReportProductionOutput && (
                                      <button
                                        type="button"
                                        disabled={busyId === `output-mo-${selectedMo.id}`}
                                        onClick={() =>
                                          onReportProductionOutput(selectedMo.id, {
                                            actualQtyProduced: outActual,
                                            rejectQty: outReject,
                                            wasteQty: outWaste,
                                            batchLotNumber: outBatchLot || undefined,
                                            expiryDate: outExpiry || undefined,
                                            notes: outNotes || undefined,
                                          })
                                        }
                                        className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold rounded disabled:opacity-60"
                                      >
                                        {busyId === `output-mo-${selectedMo.id}`
                                          ? 'Menyimpan...'
                                          : 'Laporkan Output Operator'}
                                      </button>
                                    )}
                                    {onValidateMoCompletion && (
                                      <button
                                        type="button"
                                        disabled={busyId === `validate-mo-${selectedMo.id}`}
                                        onClick={() =>
                                          onValidateMoCompletion(selectedMo.id, {
                                            actualQtyProduced: outActual,
                                            rejectQty: outReject,
                                            wasteQty: outWaste,
                                            batchLotNumber: outBatchLot || undefined,
                                            expiryDate: outExpiry || undefined,
                                            notes: outNotes || undefined,
                                          })
                                        }
                                        className="px-3.5 py-1.5 bg-[#2E7D32] hover:bg-[#236327] text-white font-semibold rounded disabled:opacity-60"
                                      >
                                        {busyId === `validate-mo-${selectedMo.id}`
                                          ? 'Memvalidasi...'
                                          : 'Leader Validasi Selesai MO → Buat Transfer FG'}
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <input
                                  type="text"
                                  placeholder="Catatan produksi / deviasi batch..."
                                  value={outNotes}
                                  onChange={(e) => setOutNotes(e.target.value)}
                                  className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                                />
                              </div>
                            )}

                          {/* Production Outputs History */}
                          {moOutputs.length > 0 && (
                            <div className="border border-slate-200 rounded overflow-hidden">
                              <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 font-semibold text-slate-700">
                                Riwayat Output Produksi ({moOutputs.length})
                              </div>
                              <table className="w-full text-left border-collapse">
                                <thead>
                                  <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                                    <th className="py-2 px-3">Lot</th>
                                    <th className="py-2 px-3 text-right">Aktual</th>
                                    <th className="py-2 px-3 text-right">Reject</th>
                                    <th className="py-2 px-3 text-right">Waste</th>
                                    <th className="py-2 px-3 text-right">Yield</th>
                                    <th className="py-2 px-3">Status</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {moOutputs.map((out) => (
                                    <tr key={out.id}>
                                      <td className="py-2 px-3 font-mono">{out.batchLotNumber}</td>
                                      <td className="py-2 px-3 text-right font-mono">
                                        {formatQty(out.actualQtyProduced)}
                                      </td>
                                      <td className="py-2 px-3 text-right font-mono text-rose-700">
                                        {formatQty(out.rejectQty)}
                                      </td>
                                      <td className="py-2 px-3 text-right font-mono text-amber-700">
                                        {formatQty(out.wasteQty ?? 0)}
                                      </td>
                                      <td className="py-2 px-3 text-right font-mono font-semibold">
                                        {out.yieldPercent ?? 0}%
                                      </td>
                                      <td className="py-2 px-3 font-semibold text-emerald-700">
                                        {out.status === 'validated' ? 'Tervalidasi Leader' : 'Dilaporkan'}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}

                          {/* Linked FG Receipt Transfers */}
                          {moFgTransfers.length > 0 && (
                            <div className="border border-emerald-200 rounded p-4 bg-emerald-50/50 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-emerald-900">
                                  Transfer Barang Jadi (FG) ke Gudang (WH-SHI/FG)
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenInventoryPicking
                                      ? onOpenInventoryPicking()
                                      : onJumpToApp('inventory')
                                  }
                                  className="text-[11px] font-semibold text-[#017E84] hover:underline"
                                >
                                  Terima FG di Modul Inventaris →
                                </button>
                              </div>
                              {moFgTransfers.map((fgt) => {
                                const fSt = FG_TRANSFER_STATUS_LABEL[fgt.status] || {
                                  label: fgt.status,
                                  tone: 'text-slate-700',
                                };
                                return (
                                  <div
                                    key={fgt.id}
                                    className="bg-white border border-emerald-200 rounded px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                                  >
                                    <div>
                                      <span className="font-mono font-semibold text-[#017E84]">
                                        {fgt.transferNumber}
                                      </span>{' '}
                                      · Lot <span className="font-mono">{fgt.lotNumber}</span> · Qty
                                      Transfer:{' '}
                                      <strong>
                                        {formatQty(
                                          fgt.status === 'received'
                                            ? fgt.actualQtyReceived
                                            : fgt.qtyExpected
                                        )}
                                      </strong>{' '}
                                      · Lokasi: <span className="font-mono">{fgt.toLocation}</span>
                                    </div>
                                    <span className={`font-semibold text-[11px] ${fSt.tone}`}>
                                      {fSt.label}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Material Return Request & History */}
                          <div className="border border-slate-200 rounded p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                                <RotateCcw className="w-3.5 h-3.5 text-[#017E84]" />
                                Retur Sisa Material ke Gudang ({moReturns.length})
                              </div>
                              {!isTradingCompany && onCreateMaterialReturn && moMoves.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const firstMv = moMoves[0];
                                    setRetComponentId(firstMv.componentId);
                                    setRetLotId(null);
                                    setRetQty(1);
                                    setRetCondition('good');
                                    setRetNotes('');
                                    setRetOpen((prev) => !prev);
                                  }}
                                  className="px-2.5 py-1 rounded border border-[#017E84] text-[#017E84] hover:bg-[#E6F2F3] font-semibold text-[11px]"
                                >
                                  {retOpen ? 'Tutup Form Retur' : '+ Ajukan Retur Material'}
                                </button>
                              )}
                            </div>

                            {retOpen && onCreateMaterialReturn && (
                              <div className="p-3 rounded bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
                                <div className="sm:col-span-2">
                                  <label className="block text-[11px] text-slate-600 mb-1">
                                    Komponen Sisa
                                  </label>
                                  <select
                                    value={retComponentId}
                                    onChange={(e) => setRetComponentId(Number(e.target.value))}
                                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                                  >
                                    {moMoves.map((mv) => (
                                      <option key={mv.id} value={mv.componentId}>
                                        {productMap.get(mv.componentId)?.name} (Picked:{' '}
                                        {formatQty(mv.qtyPicked || 0)})
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] text-slate-600 mb-1">
                                    Qty Retur
                                  </label>
                                  <input
                                    type="number"
                                    min={0.01}
                                    step="any"
                                    value={retQty}
                                    onChange={(e) => setRetQty(Number(e.target.value))}
                                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-right bg-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] text-slate-600 mb-1">
                                    Kondisi
                                  </label>
                                  <select
                                    value={retCondition}
                                    onChange={(e) =>
                                      setRetCondition(e.target.value as 'good' | 'damaged')
                                    }
                                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                                  >
                                    <option value="good">Baik (WH-SHI/RM)</option>
                                    <option value="damaged">Rusak (WH-SHI/Scrap)</option>
                                  </select>
                                </div>
                                <button
                                  type="button"
                                  disabled={busyId === `return-mo-${selectedMo.id}` || retQty <= 0}
                                  onClick={async () => {
                                    await onCreateMaterialReturn({
                                      moId: selectedMo.id,
                                      pickingRequestId: moPickings[0]?.id ?? null,
                                      notes: retNotes || undefined,
                                      lines: [
                                        {
                                          componentId: retComponentId,
                                          lotId: retLotId,
                                          qtyReturned: retQty,
                                          conditionStatus: retCondition,
                                        },
                                      ],
                                    });
                                    setRetOpen(false);
                                  }}
                                  className="px-3 py-1.5 bg-[#017E84] text-white font-semibold rounded hover:bg-[#01666b] disabled:opacity-60"
                                >
                                  Kirim Retur
                                </button>
                              </div>
                            )}

                            {moReturns.map((mr) => {
                              const rSt = MATERIAL_RETURN_STATUS_LABEL[mr.status] || {
                                label: mr.status,
                                tone: 'text-slate-700',
                              };
                              return (
                                <div
                                  key={mr.id}
                                  className="bg-slate-50 border border-slate-200 rounded px-3 py-2 flex items-center justify-between"
                                >
                                  <div>
                                    <span className="font-mono font-semibold">{mr.returnNumber}</span>{' '}
                                    · {mr.notes || 'Retur sisa produksi'}
                                  </div>
                                  <span className={`font-semibold text-[11px] ${rSt.tone}`}>
                                    {rSt.label}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-4">
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Catatan Uji QC / CPOBAB
                          </label>
                          <textarea
                            rows={3}
                            disabled={isTradingCompany}
                            value={qcInput || selectedMo.qcNotes || ''}
                            onChange={(e) => setQcInput(e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded focus:outline-none focus:border-[#714B67] disabled:bg-slate-50"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              );
            })()}
          </>
        )}

        {subMenu === 'bom' && (
          <>
            {viewMode === 'list' && (
              <div className="bg-white border border-slate-200 rounded overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2.5 px-4">Kode BoM</th>
                        <th className="py-2.5 px-4">Versi &amp; Status</th>
                        <th className="py-2.5 px-4">Produk Jadi</th>
                        <th className="py-2.5 px-4">Klien</th>
                        <th className="py-2.5 px-4">Sediaan</th>
                        <th className="py-2.5 px-4">Status BPOM</th>
                        <th className="py-2.5 px-4 text-right">Basis Batch</th>
                        <th className="py-2.5 px-4 text-right">Jasa Maklon / Unit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {groupedBoms.map((grp) => (
                        <Fragment key={grp.label || 'all'}>
                          {groupBy && (
                            <tr className="bg-slate-50/90 font-semibold text-slate-800">
                              <td colSpan={8} className="py-2 px-4">
                                {grp.label} ({grp.rows.length})
                              </td>
                            </tr>
                          )}
                          {grp.rows.map((b) => {
                            const fg = productMap.get(b.productId);
                            const client = b.clientId ? partnerMap.get(b.clientId) : null;
                            const isActiveVer = b.isActive !== false && b.versionStatus !== 'archived';
                            return (
                              <tr
                                key={b.id}
                                onClick={() => {
                                  setSelectedBomId(b.id);
                                  setViewMode('form');
                                }}
                                className="hover:bg-[#714B67]/5 cursor-pointer transition-colors"
                              >
                                <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                                  {b.code}
                                </td>
                                <td className="py-2.5 px-4">
                                  <span className="font-mono font-semibold text-slate-800">
                                    {b.version || 'v1.0'}
                                  </span>{' '}
                                  <span
                                    className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                      isActiveVer
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                                    }`}
                                  >
                                    {isActiveVer ? 'Aktif' : b.versionStatus || 'Arsip'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 font-medium text-slate-900">
                                  {fg?.name}
                                </td>
                                <td className="py-2.5 px-4 text-slate-700">
                                  {client?.name || 'Formula Umum'}
                                </td>
                                <td className="py-2.5 px-4 text-slate-600">{b.dosageForm}</td>
                                <td className="py-2.5 px-4 text-slate-700">{b.bpomStatus}</td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                                  {formatQty(b.batchSize)} {fg?.uom}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">
                                  {formatIDR(b.maklonFeePerUnit)}
                                </td>
                              </tr>
                            );
                          })}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {viewMode === 'form' && selectedBom && (
              <div className="max-w-5xl mx-auto space-y-3">
                {!isTradingCompany && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {onCreateBomVersion && (
                        <button
                          type="button"
                          onClick={() => setBomVerOpen((p) => !p)}
                          className="px-3.5 py-1.5 text-xs font-semibold bg-[#017E84] text-white rounded hover:bg-[#01666b]"
                        >
                          {bomVerOpen ? 'Tutup Form Versi Baru' : '+ Buat Versi Baru BoM'}
                        </button>
                      )}
                      {onActivateBomVersion && selectedBom.isActive === false && (
                        <button
                          type="button"
                          disabled={busyId === `bom-act-${selectedBom.id}`}
                          onClick={() => onActivateBomVersion(selectedBom.id)}
                          className="px-3.5 py-1.5 text-xs font-semibold bg-[#2E7D32] text-white rounded hover:bg-[#236327] disabled:opacity-60"
                        >
                          {busyId === `bom-act-${selectedBom.id}`
                            ? 'Mengaktifkan...'
                            : 'Aktifkan Versi Ini'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {bomVerOpen && onCreateBomVersion && (
                  <div className="bg-white border border-[#017E84]/40 rounded p-4 space-y-3 text-xs">
                    <div className="font-semibold text-slate-900">
                      Buat Versi Baru dari {selectedBom.code} ({selectedBom.version || 'v1.0'})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          Nomor Versi (Opsional)
                        </label>
                        <input
                          type="text"
                          placeholder="Auto (mis. v2.0)"
                          value={bomVerName}
                          onChange={(e) => setBomVerName(e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">Basis Batch</label>
                        <input
                          type="number"
                          min={1}
                          value={bomVerBatchSize}
                          onChange={(e) => setBomVerBatchSize(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-right"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          Jasa Maklon / Unit
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={bomVerFee}
                          onChange={(e) => setBomVerFee(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-right"
                        />
                      </div>
                      <div className="flex items-end pb-1">
                        <label className="inline-flex items-center gap-2 text-slate-700 font-medium">
                          <input
                            type="checkbox"
                            checked={bomVerActivate}
                            onChange={(e) => setBomVerActivate(e.target.checked)}
                            className="w-4 h-4 accent-[#2E7D32]"
                          />
                          Langsung Aktifkan Versi Ini
                        </label>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        placeholder="Catatan perubahan formula..."
                        value={bomVerNotes}
                        onChange={(e) => setBomVerNotes(e.target.value)}
                        className="flex-1 min-w-[220px] px-3 py-1.5 border border-slate-300 rounded"
                      />
                      <button
                        type="button"
                        disabled={busyId === `bom-ver-${selectedBom.id}`}
                        onClick={async () => {
                          await onCreateBomVersion(selectedBom.id, {
                            version: bomVerName.trim() || undefined,
                            batchSize: bomVerBatchSize,
                            maklonFeePerUnit: bomVerFee,
                            activate: bomVerActivate,
                            notes: bomVerNotes.trim() || undefined,
                          });
                          setBomVerOpen(false);
                        }}
                        className="px-4 py-1.5 bg-[#017E84] text-white font-semibold rounded hover:bg-[#01666b] disabled:opacity-60"
                      >
                        {busyId === `bom-ver-${selectedBom.id}`
                          ? 'Menyimpan...'
                          : 'Simpan Versi Baru'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="bg-white border border-slate-300 rounded shadow-xs p-6 sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs text-slate-500 font-medium">Bill of Materials</div>
                      <h2 className="text-2xl font-bold font-mono text-slate-900 mt-0.5">
                        {selectedBom.code} — {productMap.get(selectedBom.productId)?.name}
                      </h2>
                    </div>
                    <span
                      className={`px-3 py-1 rounded text-xs font-semibold border ${
                        selectedBom.isActive !== false
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-slate-100 border-slate-200 text-slate-600'
                      }`}
                    >
                      {selectedBom.version || 'v1.0'} ·{' '}
                      {selectedBom.isActive !== false ? 'Versi Aktif' : selectedBom.versionStatus || 'Arsip'}
                    </span>
                  </div>
                  <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3 text-xs">
                    <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                      <span className="font-semibold text-slate-700">Produk</span>
                      <span className="col-span-2 text-[#017E84] font-medium">
                        {productMap.get(selectedBom.productId)?.name}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                      <span className="font-semibold text-slate-700">Basis Batch</span>
                      <span className="col-span-2 font-mono tabular-nums">
                        {formatQty(selectedBom.batchSize)}{' '}
                        {productMap.get(selectedBom.productId)?.uom}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                      <span className="font-semibold text-slate-700">Klien Pemilik</span>
                      <span className="col-span-2">
                        {selectedBom.clientId
                          ? partnerMap.get(selectedBom.clientId)?.name
                          : 'Formula Umum'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                      <span className="font-semibold text-slate-700">Sediaan &amp; BPOM</span>
                      <span className="col-span-2">
                        {selectedBom.dosageForm} · {selectedBom.bpomStatus}
                      </span>
                    </div>
                  </div>

                  <div className="mt-8">
                    <div className="border-b border-slate-200 pb-2 text-xs font-semibold text-[#714B67]">
                      Komposisi Bahan (dengan Allowance / Susut)
                    </div>
                    <table className="w-full text-left border-collapse text-xs mt-3">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                          <th className="py-2 pr-4">Komponen</th>
                          <th className="py-2 px-4">Sumber Penyediaan</th>
                          <th className="py-2 px-4 text-right">Takaran</th>
                          <th className="py-2 px-4 text-right">Allowance (%)</th>
                          <th className="py-2 pl-4 text-right">Biaya Bahan Pabrik</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.bomLines
                          .filter((l) => l.bomId === selectedBom.id)
                          .map((line) => {
                            const comp = productMap.get(line.componentId);
                            const isClient = line.supplySource === 'client_provided';
                            const isTradingOwned = line.supplySource === 'trading_owned';
                            const cost =
                              isClient || isTradingOwned
                                ? 0
                                : Math.round(Number(line.qtyPerBatch) * (comp?.unitCost || 0));
                            return (
                              <tr key={line.id}>
                                <td className="py-2.5 pr-4 font-medium text-slate-900">
                                  {comp?.name}
                                </td>
                                <td className="py-2.5 px-4">
                                  <span
                                    className={
                                      isClient
                                        ? 'text-indigo-700 font-medium'
                                        : isTradingOwned
                                          ? 'text-teal-700 font-medium'
                                          : 'text-emerald-700 font-medium'
                                    }
                                  >
                                    {isClient
                                      ? 'Titipan Klien'
                                      : isTradingOwned
                                        ? 'Stok Milik Trading'
                                        : 'Stok Pabrik'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                                  {formatQty(line.qtyPerBatch)} {comp?.uom}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700">
                                  {Number(line.allowancePct || 0).toFixed(2)}%
                                </td>
                                <td className="py-2.5 pl-4 text-right font-mono tabular-nums">
                                  {isClient
                                    ? 'Rp 0 (Milik Klien)'
                                    : isTradingOwned
                                      ? 'Rp 0 (Milik Trading)'
                                      : formatIDR(cost)}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {subMenu === 'products' && (
          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">SKU</th>
                    <th className="py-2.5 px-4">Nama Produk / Bahan</th>
                    <th className="py-2.5 px-4">Kategori</th>
                    <th className="py-2.5 px-4">Kepemilikan</th>
                    <th className="py-2.5 px-4 text-right">Satuan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {groupedProducts.map((grp) => (
                    <Fragment key={grp.label || 'all'}>
                      {groupBy && (
                        <tr className="bg-slate-50/90 font-semibold text-slate-800">
                          <td colSpan={5} className="py-2 px-4">
                            {grp.label} ({grp.rows.length})
                          </td>
                        </tr>
                      )}
                      {grp.rows.map((p) => (
                        <tr
                          key={p.id}
                          onClick={() => {
                            setSelectedProductId(p.id);
                            setProductFormMode('edit');
                          }}
                          className="hover:bg-[#714B67]/5 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-4 font-mono text-slate-700">{p.sku}</td>
                          <td className="py-2.5 px-4 font-medium text-slate-900">{p.name}</td>
                          <td className="py-2.5 px-4 text-slate-600">{p.category}</td>
                          <td className="py-2.5 px-4">
                            <span
                              className={
                                p.ownership === 'client_consigned'
                                  ? 'text-indigo-700 font-medium'
                                  : 'text-slate-700'
                              }
                            >
                              {p.ownership === 'client_consigned' ? 'Titipan Klien' : 'Stok Pabrik'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono">{p.uom}</td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {subMenu === 'reporting' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded p-5">
              <p className="text-xs text-slate-500">Total Manufacturing Orders</p>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {data.manufacturingOrders.length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded p-5">
              <p className="text-xs text-slate-500">Batch Selesai Produksi</p>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                {data.manufacturingOrders.filter((m) => m.stage === 'done').length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded p-5">
              <p className="text-xs text-slate-500">Menunggu Bahan (PO / Klien)</p>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-700">
                {
                  data.manufacturingOrders.filter(
                    (m) => m.stage !== 'done' && m.materialStatus !== 'ready'
                  ).length
                }
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
