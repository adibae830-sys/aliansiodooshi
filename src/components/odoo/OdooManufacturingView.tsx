import { Fragment, useEffect, useMemo, useState } from 'react';
import { ChevronDown, Columns3, List, Loader2, Plus, ShoppingCart, Truck } from 'lucide-react';
import { Bom, ErpWorkspace, ManufacturingOrder, Product } from '../../types/erp';
import { formatIDR, formatQty, MO_MATERIAL_LABEL, MO_STAGE_LABEL } from '../../lib/format';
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
  onJumpToApp: (app: OdooAppKey) => void;
}

const MO_STAGES = [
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
  onJumpToApp,
}: OdooManufacturingViewProps) {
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
  const [activeTab, setActiveTab] = useState<'components' | 'qc'>('components');
  const [qcInput, setQcInput] = useState('');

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

  const filteredMos = data.manufacturingOrders.filter((mo) => {
    const prod = productMap.get(mo.productId)?.name || '';
    const client = partnerMap.get(mo.clientId)?.name || '';
    for (const fk of activeFilters) {
      if (fk === 'todo' && mo.stage === 'done') return false;
      if (
        ['material_check', 'weighing_mixing', 'filling_packaging', 'qc_passed', 'done'].includes(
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
    const idx = MO_STAGES.findIndex((s) => s.key === stage);
    if (idx === -1 || idx >= MO_STAGES.length - 1) return null;
    return MO_STAGES[idx + 1].key;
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
          {subMenu === 'bom' && (
            <button
              onClick={onOpenNewBom}
              className="px-3.5 py-1.5 text-xs font-semibold bg-[#2E7D32] hover:bg-[#236327] text-white rounded flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> Baru
            </button>
          )}
          {subMenu === 'products' && (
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
                                      {mo.scheduledDate}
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
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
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

            {viewMode === 'form' && selectedMo && (
              <div className="max-w-5xl mx-auto space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {(() => {
                      const next = getNextStage(selectedMo.stage);
                      if (!next) return null;
                      const blocked =
                        selectedMo.stage === 'material_check' &&
                        selectedMo.materialStatus !== 'ready';
                      const isBusy = busyId === `advance-mo-${selectedMo.id}`;
                      const labelMap: Record<string, string> = {
                        weighing_mixing: 'Mulai Produksi (Pakai Bahan)',
                        filling_packaging: 'Lanjut Filling & Pengemasan',
                        qc_passed: 'Lolos QC / CPOBAB',
                        done: 'Tandai Selesai (Hasilkan Batch)',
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

                    {selectedMo.stage === 'material_check' &&
                      selectedMo.materialStatus !== 'ready' && (
                        <button
                          onClick={() => onJumpToApp('purchase')}
                          className="px-3 py-1.5 text-xs font-semibold bg-[#017E84] text-white rounded hover:bg-[#01666b] whitespace-nowrap"
                        >
                          Cek PO / Bahan Klien
                        </button>
                      )}
                  </div>

                  <div className="flex items-center border border-slate-300 bg-white rounded overflow-hidden">
                    {MO_STAGES.map((st, idx) => {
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
                    })}
                  </div>
                </div>

                <div className="bg-white border border-slate-300 rounded shadow-xs overflow-hidden">
                  {(() => {
                    const linkedPos = data.purchaseOrders.filter(
                      (p) => p.sourceMoId === selectedMo.id
                    );
                    const linkedCmrs = data.clientMaterialReceipts.filter(
                      (c) => c.sourceMoId === selectedMo.id
                    );
                    return (
                      <div className="border-b border-slate-200 px-6 py-2 flex justify-end gap-2 bg-slate-50/50">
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
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                Sales Order
                              </div>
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
                              {linkedPos.length + linkedCmrs.length}
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              PO / Titipan
                            </div>
                          </div>
                        </button>
                      </div>
                    );
                  })()}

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
                        <span className="font-semibold text-slate-700">Kuantitas</span>
                        <span className="col-span-2 font-mono tabular-nums text-slate-900">
                          {formatQty(selectedMo.qtyToProduce)}{' '}
                          {productMap.get(selectedMo.productId)?.uom}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                        <span className="font-semibold text-slate-700">Formula BoM</span>
                        <span className="col-span-2 font-mono text-slate-800">
                          {bomMap.get(selectedMo.bomId)?.code}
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
                    </div>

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
                          Komponen Bahan (Pabrik & Titipan Klien)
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
                        <div className="mt-3 overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                                <th className="py-2 pr-4">Komponen</th>
                                <th className="py-2 px-4">Sumber Bahan</th>
                                <th className="py-2 px-4 text-right">Dibutuhkan</th>
                                <th className="py-2 px-4 text-right">Tersedia</th>
                                <th className="py-2 px-4 text-right">Terkonsumsi</th>
                                <th className="py-2 pl-4">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {data.moMaterialMoves
                                .filter((mv) => mv.moId === selectedMo.id)
                                .map((mv) => {
                                  const comp = productMap.get(mv.componentId);
                                  const isClient = mv.supplySource === 'client_provided';
                                  return (
                                    <tr key={mv.id}>
                                      <td className="py-2.5 pr-4 font-medium text-slate-900">
                                        {comp?.name}
                                      </td>
                                      <td className="py-2.5 px-4">
                                        <span
                                          className={
                                            isClient
                                              ? 'text-indigo-700 font-medium'
                                              : 'text-slate-700'
                                          }
                                        >
                                          {isClient ? 'Titipan Klien' : 'Stok Pabrik'}
                                        </span>
                                      </td>
                                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                                        {formatQty(mv.qtyRequired)} {comp?.uom}
                                      </td>
                                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                                        {formatQty(mv.qtyAvailable)} {comp?.uom}
                                      </td>
                                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                                        {formatQty(mv.qtyConsumed)} {comp?.uom}
                                      </td>
                                      <td className="py-2.5 pl-4 font-medium">
                                        {mv.status === 'ready' && (
                                          <span className="text-emerald-700">Tersedia</span>
                                        )}
                                        {mv.status === 'consumed' && (
                                          <span className="text-slate-700">Terkonsumsi</span>
                                        )}
                                        {mv.status === 'shortage_po' && (
                                          <span className="text-amber-700">Menunggu PO</span>
                                        )}
                                        {mv.status === 'shortage_client' && (
                                          <span className="text-rose-700">
                                            Menunggu Bahan Klien
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="mt-4">
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Catatan Uji QC / CPOBAB
                          </label>
                          <textarea
                            rows={3}
                            value={qcInput || selectedMo.qcNotes || ''}
                            onChange={(e) => setQcInput(e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded focus:outline-none focus:border-[#714B67]"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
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
                              <td colSpan={7} className="py-2 px-4">
                                {grp.label} ({grp.rows.length})
                              </td>
                            </tr>
                          )}
                          {grp.rows.map((b) => {
                            const fg = productMap.get(b.productId);
                            const client = b.clientId ? partnerMap.get(b.clientId) : null;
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
              <div className="max-w-5xl mx-auto bg-white border border-slate-300 rounded shadow-xs p-6 sm:p-8">
                <div className="text-xs text-slate-500 font-medium">Bill of Materials</div>
                <h2 className="text-2xl font-bold font-mono text-slate-900 mt-0.5">
                  {selectedBom.code} — {productMap.get(selectedBom.productId)?.name}
                </h2>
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
                    <span className="font-semibold text-slate-700">Sediaan & BPOM</span>
                    <span className="col-span-2">
                      {selectedBom.dosageForm} · {selectedBom.bpomStatus}
                    </span>
                  </div>
                </div>

                <div className="mt-8">
                  <div className="border-b border-slate-200 pb-2 text-xs font-semibold text-[#714B67]">
                    Komposisi Bahan
                  </div>
                  <table className="w-full text-left border-collapse text-xs mt-3">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                        <th className="py-2 pr-4">Komponen</th>
                        <th className="py-2 px-4">Sumber Penyediaan</th>
                        <th className="py-2 px-4 text-right">Takaran</th>
                        <th className="py-2 pl-4 text-right">Biaya Bahan Pabrik</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.bomLines
                        .filter((l) => l.bomId === selectedBom.id)
                        .map((line) => {
                          const comp = productMap.get(line.componentId);
                          const isClient = line.supplySource === 'client_provided';
                          const cost = isClient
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
                                      : 'text-emerald-700 font-medium'
                                  }
                                >
                                  {isClient ? 'Titipan Klien' : 'Stok Pabrik'}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                                {formatQty(line.qtyPerBatch)} {comp?.uom}
                              </td>
                              <td className="py-2.5 pl-4 text-right font-mono tabular-nums">
                                {isClient ? 'Rp 0 (Milik Klien)' : formatIDR(cost)}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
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
