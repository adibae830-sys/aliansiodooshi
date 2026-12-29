import { Fragment, useMemo, useState } from 'react';
import {
  ArrowRight,
  CloudUpload,
  FileText,
  HelpCircle,
  ListTree,
  MoreVertical,
  Paperclip,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Bom, ErpWorkspace, Product } from '../../types/erp';
import { formatIDR, formatQty } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { useErpActions } from '../../context/ErpActionsContext';
import { CustomFilterRule, OdooSearchBar } from './OdooSearchBar';
import {
  OdooMany2One,
  type LookupPartnerItem,
  type LookupProductItem,
} from './OdooMany2One';

interface OdooProductBomSubViewProps {
  data: ErpWorkspace;
  product: Product;
  busyId: string | null;
  onBackToProduct: () => void;
}

interface DraftBomLine {
  id: string;
  componentId: number;
  qtyPerBatch: number;
  supplySource: 'factory_stock' | 'client_provided';
}

export function OdooProductBomSubView({
  data,
  product,
  busyId,
  onBackToProduct,
}: OdooProductBomSubViewProps) {
  const actions = useErpActions();
  const { t } = useI18n();
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const userName = data.user.displayName || data.user.email.split('@')[0] || 'User';
  const userInitial = userName.charAt(0).toUpperCase();

  const productBoms = useMemo(
    () =>
      data.boms.filter(
        (b) =>
          b.productId === product.id ||
          data.bomLines.some((l) => l.bomId === b.id && l.componentId === product.id)
      ),
    [data.boms, data.bomLines, product.id]
  );

  const [mode, setMode] = useState<'list' | 'new' | 'detail'>('list');
  const [selectedBom, setSelectedBom] = useState<Bom | null>(null);
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [customFilters, setCustomFilters] = useState<CustomFilterRule[]>([]);
  const [groupBy, setGroupBy] = useState('');
  const [showOverviewBanner, setShowOverviewBanner] = useState(false);

  // Create BoM Form State matching screenshot 4 (image_a56329b3.png)
  const components = useMemo(
    () => data.products.filter((p) => p.id !== product.id),
    [data.products, product.id]
  );
  const clients = useMemo(
    () => data.partners.filter((p) => p.partnerType === 'client' || p.partnerType === 'both'),
    [data.partners]
  );

  const [bomProductId, setBomProductId] = useState<number>(product.id);
  const [bomQty, setBomQty] = useState<number>(1);
  const [bomCode, setBomCode] = useState<string>(`BOM-${product.sku.slice(0, 6)}`);
  const [bomType, setBomType] = useState<'manufacture' | 'kit' | 'subcontract'>('manufacture');
  const [bomTab, setBomTab] = useState<'components' | 'other'>('components');
  const [lines, setLines] = useState<DraftBomLine[]>([]);
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [dosageForm, setDosageForm] = useState('Kapsul');
  const [bpomStatus, setBpomStatus] = useState('Terdaftar');
  const [clientId, setClientId] = useState<string>('');
  const [maklonFee, setMaklonFee] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [formErr, setFormErr] = useState<string | null>(null);

  // Chatter
  const [chatterMode, setChatterMode] = useState<'closed' | 'message' | 'note'>('closed');
  const [chatterText, setChatterText] = useState('');
  const [chatterLogs, setChatterLogs] = useState<Array<{ author: string; text: string }>>([]);

  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));

  const filteredBoms = productBoms.filter((b) => {
    const pName = productMap.get(b.productId)?.name || '';
    const cName = b.clientId ? partnerMap.get(b.clientId)?.name || '' : '';
    for (const fk of activeFilters) {
      if (fk === 'manufacture' && b.productId !== product.id) return false;
      if (fk === 'bpom_registered' && !/terdaftar|bpom/i.test(b.bpomStatus)) return false;
      if (fk === 'has_client' && !b.clientId) return false;
      if (fk === 'general' && Boolean(b.clientId)) return false;
      if (fk === 'capsule_tablet' && !/kapsul|tablet/i.test(b.dosageForm)) return false;
    }
    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const target =
        cf.field === 'product'
          ? pName
          : cf.field === 'dosageForm'
            ? b.dosageForm
            : cf.field === 'client'
              ? cName
              : b.code;
      if (!target.toLowerCase().includes(needle)) return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      b.code.toLowerCase().includes(q) ||
      pName.toLowerCase().includes(q) ||
      cName.toLowerCase().includes(q)
    );
  });

  const groupedBoms = useMemo(() => {
    if (!groupBy) return [{ label: '', rows: filteredBoms }];
    const map = new Map<string, Bom[]>();
    filteredBoms.forEach((b) => {
      const label =
        groupBy === 'product'
          ? productMap.get(b.productId)?.name || t('manufacturing.bom.fallbackProduct')
          : groupBy === 'client'
            ? b.clientId
              ? partnerMap.get(b.clientId)?.name || t('manufacturing.bom.fallbackClient')
              : t('manufacturing.bom.generalFormula')
            : groupBy === 'dosageForm'
              ? b.dosageForm
              : b.bpomStatus;
      const list = map.get(label) || [];
      list.push(b);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [filteredBoms, groupBy, data.products, data.partners, t]);

  const openNewBomForm = () => {
    setSelectedBom(null);
    setBomProductId(product.id);
    setBomQty(1);
    setBomCode(`BOM-${product.sku.slice(0, 6)}`);
    setBomType('manufacture');
    setBomTab('components');
    setLines([]);
    setFormErr(null);
    setMode('new');
  };

  const openExistingBom = (bom: Bom) => {
    setSelectedBom(bom);
    setBomProductId(bom.productId);
    setBomQty(Number(bom.batchSize));
    setBomCode(bom.code);
    const bt = bom.bomType === 'kit' || bom.bomType === 'subcontract' ? bom.bomType : 'manufacture';
    setBomType(bt);
    setDosageForm(bom.dosageForm);
    setBpomStatus(bom.bpomStatus);
    setClientId(bom.clientId ? String(bom.clientId) : '');
    setMaklonFee(bom.maklonFeePerUnit);
    setNotes(bom.notes || '');
    setLines(
      data.bomLines
        .filter((l) => l.bomId === bom.id)
        .map((l) => ({
          id: `line-${l.id}`,
          componentId: l.componentId,
          qtyPerBatch: Number(l.qtyPerBatch),
          supplySource: l.supplySource as 'factory_stock' | 'client_provided',
        }))
    );
    setFormErr(null);
    setMode('detail');
  };

  const addComponentLine = (compId?: number) => {
    const chosenId = compId || components[0]?.id || product.id;
    const comp = productMap.get(chosenId);
    setLines((prev) => [
      ...prev,
      {
        id: `dl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        componentId: chosenId,
        qtyPerBatch: 1,
        supplySource:
          comp?.ownership === 'client_consigned' ? 'client_provided' : 'factory_stock',
      },
    ]);
  };

  const handleSaveBom = async () => {
    if (!actions) return;
    if (!bomCode.trim()) {
      setFormErr(t('manufacturing.bom.errCodeRequired'));
      return;
    }
    if (lines.length === 0) {
      setFormErr(t('manufacturing.bom.errMinOneComponent'));
      return;
    }
    setFormErr(null);
    await actions.createBom({
      code: bomCode.trim().toUpperCase(),
      productId: bomProductId,
      clientId: clientId ? Number(clientId) : null,
      batchSize: Math.max(1, bomQty),
      dosageForm,
      bpomStatus,
      bomType,
      maklonFeePerUnit: Math.max(0, maklonFee),
      notes: notes || '',
      lines: lines.map((l) => ({
        componentId: l.componentId,
        qtyPerBatch: Math.max(0.001, l.qtyPerBatch),
        supplySource: l.supplySource,
      })),
    });
    setMode('list');
  };

  const totalBomComponentCost = lines.reduce((sum, l) => {
    if (l.supplySource === 'client_provided') return sum;
    const comp = productMap.get(l.componentId);
    return sum + l.qtyPerBatch * (comp?.unitCost || 0);
  }, 0);

  if (mode === 'new' || mode === 'detail') {
    const isReadonly = mode === 'detail' && selectedBom !== null;
    const bomProd = productMap.get(bomProductId) || product;

    return (
      <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
        {/* Top Control Panel matching screenshot 4 (image_a56329b3.png) */}
        <div className="bg-white/92 backdrop-blur-xs border-b border-[#2E7D32]/15 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={openNewBomForm}
              className="px-3 py-1 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded"
            >
              {t('manufacturing.bom.newBtn')}
            </button>

            <div className="leading-tight">
              <div className="flex items-center gap-1 text-[11px]">
                <button
                  type="button"
                  onClick={onBackToProduct}
                  className="text-[#017E84] hover:underline font-medium"
                >
                  ...
                </button>
                <span className="text-slate-400">/</span>
                <button
                  type="button"
                  onClick={() => setMode('list')}
                  className="text-[#017E84] hover:underline font-medium"
                >
                  {t('manufacturing.bom.breadcrumbTitle')}
                </button>
              </div>
              <div className="flex items-center gap-1 text-xs font-medium text-slate-800 uppercase">
                <span>{isReadonly ? selectedBom.code : bomProd.name}</span>
                <MoreVertical className="w-3.5 h-3.5 text-slate-400" />
              </div>
            </div>

            {!isReadonly && (
              <div className="flex items-center gap-1.5 ml-1">
                <button
                  type="button"
                  disabled={busyId === 'create-bom'}
                  onClick={handleSaveBom}
                  className="px-2.5 py-1 rounded text-xs font-semibold text-white flex items-center gap-1.5"
                  style={{ backgroundColor: accentColor }}
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>{busyId === 'create-bom' ? t('common.saving') : t('common.save')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('list')}
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded"
                  title={t('common.close')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowOverviewBanner((p) => !p)}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded inline-flex items-center gap-1.5"
          >
            <ListTree className="w-3.5 h-3.5 text-slate-600" />
            <span>{t('manufacturing.bom.overviewBtn')}</span>
          </button>

          <div className="w-24 hidden lg:block" />
        </div>

        {/* Form + Chatter 2-Column Layout matching screenshot 4 */}
        <div className="p-4 sm:p-5 flex-1">
          <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded p-5 sm:p-7 space-y-5">
              {formErr && (
                <div className="px-3 py-2 text-xs bg-rose-50 border border-rose-200 text-rose-800 rounded">
                  {formErr}
                </div>
              )}

              {showOverviewBanner && (
                <div className="bg-[#E6F2F3] border border-[#017E84]/35 rounded p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-[#017E84]">{t('manufacturing.bom.overviewLabel')}</span>{' '}
                    <span className="text-slate-800">
                      {bomProd.name} · {t('manufacturing.bom.overviewBasis')} {formatQty(bomQty)} {bomProd.uom} · {t('manufacturing.bom.overviewCostLabel')}{' '}
                      <strong className="font-mono">{formatIDR(totalBomComponentCost)}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowOverviewBanner(false)}
                    className="text-slate-500 hover:text-slate-800"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* 2-Column BoM Header Fields */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3 text-xs">
                <div className="space-y-3">
                  <div className="grid grid-cols-3 items-center gap-2">
                    <label className="font-semibold text-slate-800">{t('manufacturing.bom.product')}</label>
                    <div className="col-span-2 flex items-center gap-1.5">
                      <div className="w-full">
                        <OdooMany2One<LookupProductItem>
                          entity="products"
                          source="manufacturing"
                          value={bomProductId || null}
                          selectedLabel={productMap.get(bomProductId)?.name || ''}
                          disabled={isReadonly}
                          onChange={(id) => {
                            if (id) setBomProductId(id);
                          }}
                          getLabel={(p) => p.name}
                          getSublabel={(p) => `${p.sku} · ${p.uom}`}
                          inputClassName="w-full py-1 border-b border-[#017E84]/60 bg-transparent font-medium text-slate-900 focus:outline-none text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={onBackToProduct}
                        className="text-slate-500 hover:text-[#017E84]"
                        title={t('manufacturing.bom.openProductForm')}
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 items-center gap-2">
                    <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                      {t('manufacturing.bom.quantity')} <HelpCircle className="w-3 h-3 text-[#017E84]" />
                    </label>
                    <div className="col-span-2 flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        step="0.01"
                        disabled={isReadonly}
                        value={bomQty}
                        onChange={(e) => setBomQty(Math.max(1, Number(e.target.value)))}
                        className="w-24 py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono tabular-nums focus:outline-none"
                      />
                      <span className="text-slate-500">{bomProd.uom}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-3 items-center gap-2">
                    <label className="font-semibold text-slate-800">{t('manufacturing.bom.reference')}</label>
                    <div className="col-span-2">
                      <input
                        type="text"
                        disabled={isReadonly}
                        value={bomCode}
                        onChange={(e) => setBomCode(e.target.value)}
                        placeholder="BOM-XXX-01"
                        className="w-full py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 items-start gap-2">
                    <label className="font-semibold text-slate-800">{t('manufacturing.bom.bomType')}</label>
                    <div className="col-span-2 space-y-1.5">
                      {[
                        { val: 'manufacture', label: t('manufacturing.bom.typeManufacture') },
                        { val: 'kit', label: t('manufacturing.bom.typeKit') },
                        { val: 'subcontract', label: t('manufacturing.bom.typeSubcontract') },
                      ].map((opt) => (
                        <label key={opt.val} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="bomType"
                            disabled={isReadonly}
                            checked={bomType === opt.val}
                            onChange={() => setBomType(opt.val as typeof bomType)}
                            className="accent-[#017E84]"
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Tabs: Komponen | Lain-lain */}
              <div className="pt-2">
                <div className="flex border-b border-slate-200 gap-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setBomTab('components')}
                    className={`px-4 py-2 rounded-t ${
                      bomTab === 'components'
                        ? 'bg-white border-t-2 border-t-[#714B67] border-x border-slate-200 -mb-px font-medium text-slate-900'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t('manufacturing.bom.tabComponents')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBomTab('other')}
                    className={`px-4 py-2 rounded-t ${
                      bomTab === 'other'
                        ? 'bg-white border-t-2 border-t-[#714B67] border-x border-slate-200 -mb-px font-medium text-slate-900'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t('manufacturing.bom.tabOther')}
                  </button>
                </div>

                {bomTab === 'components' ? (
                  <div className="pt-3 overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-800 font-semibold">
                          <th className="py-2 pr-4">{t('manufacturing.bom.component')}</th>
                          <th className="py-2 px-3">{t('manufacturing.bom.supplySource')}</th>
                          <th className="py-2 px-3 text-right">{t('manufacturing.bom.quantity')}</th>
                          <th className="py-2 pl-2 w-8" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {lines.map((line) => {
                          const comp = productMap.get(line.componentId);
                          return (
                            <tr key={line.id}>
                              <td className="py-2 pr-4">
                                {isReadonly ? (
                                  <span className="font-medium text-slate-900">{comp?.name}</span>
                                ) : (
                                  <OdooMany2One<LookupProductItem>
                                    entity="products"
                                    source="manufacturing"
                                    value={line.componentId || null}
                                    selectedLabel={comp ? `${comp.name} (${comp.uom})` : ''}
                                    onChange={(cid, item) => {
                                      const nextId = cid ?? 0;
                                      const c = nextId ? productMap.get(nextId) : undefined;
                                      const ownership = item?.ownership ?? c?.ownership;
                                      setLines((prev) =>
                                        prev.map((x) =>
                                          x.id === line.id
                                            ? {
                                                ...x,
                                                componentId: nextId,
                                                supplySource:
                                                  ownership === 'client_consigned'
                                                    ? 'client_provided'
                                                    : 'factory_stock',
                                              }
                                            : x
                                        )
                                      );
                                    }}
                                    getLabel={(p) => `${p.name} (${p.uom})`}
                                    getSublabel={(p) => p.sku}
                                    inputClassName="w-full py-0.5 bg-transparent border-b border-slate-200 focus:outline-none text-xs"
                                  />
                                )}
                              </td>
                              <td className="py-2 px-3">
                                {isReadonly ? (
                                  <span>
                                      {line.supplySource === 'client_provided'
                                        ? t('manufacturing.bom.sourceClient')
                                        : t('manufacturing.bom.sourceFactory')}
                                  </span>
                                ) : (
                                  <select
                                    value={line.supplySource}
                                    onChange={(e) =>
                                      setLines((prev) =>
                                        prev.map((x) =>
                                          x.id === line.id
                                            ? {
                                                ...x,
                                                supplySource: e.target.value as
                                                  | 'factory_stock'
                                                  | 'client_provided',
                                              }
                                            : x
                                        )
                                      )
                                    }
                                    className="py-0.5 bg-transparent border-b border-slate-200 focus:outline-none"
                                  >
                                    <option value="factory_stock">{t('manufacturing.bom.sourceFactory')}</option>
                                    <option value="client_provided">{t('manufacturing.bom.sourceClient')}</option>
                                  </select>
                                )}
                              </td>
                              <td className="py-2 px-3 text-right">
                                {isReadonly ? (
                                  <span className="font-mono tabular-nums">
                                    {formatQty(line.qtyPerBatch)} {comp?.uom}
                                  </span>
                                ) : (
                                  <div className="inline-flex items-center gap-1.5">
                                    <input
                                      type="number"
                                      min="0.001"
                                      step="0.001"
                                      value={line.qtyPerBatch}
                                      onChange={(e) =>
                                        setLines((prev) =>
                                          prev.map((x) =>
                                            x.id === line.id
                                              ? {
                                                  ...x,
                                                  qtyPerBatch: Math.max(
                                                    0.001,
                                                    Number(e.target.value)
                                                  ),
                                                }
                                              : x
                                          )
                                        )
                                      }
                                      className="w-20 text-right border-b border-slate-200 py-0.5 font-mono tabular-nums focus:outline-none"
                                    />
                                    <span className="text-slate-500">{comp?.uom}</span>
                                  </div>
                                )}
                              </td>
                              <td className="py-2 pl-2 text-right">
                                {!isReadonly && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setLines((prev) => prev.filter((x) => x.id !== line.id))
                                    }
                                    className="text-slate-400 hover:text-rose-600"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}

                        {!isReadonly && (
                          <tr>
                            <td colSpan={4} className="py-2.5">
                              <div className="flex items-center gap-5">
                                <button
                                  type="button"
                                  onClick={() => addComponentLine()}
                                  className="text-[#017E84] font-medium hover:underline"
                                >
                                  {t('manufacturing.bom.addLine')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setShowCatalogModal(true)}
                                  className="text-[#017E84] font-medium hover:underline"
                                >
                                  {t('manufacturing.bom.catalog')}
                                </button>
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 items-center gap-2">
                        <label className="font-semibold text-slate-700">{t('manufacturing.bom.dosageForm')}</label>
                        <select
                          disabled={isReadonly}
                          value={dosageForm}
                          onChange={(e) => setDosageForm(e.target.value)}
                          className="col-span-2 py-1 border-b border-slate-200 bg-transparent focus:outline-none"
                        >
                          <option value="Kapsul">Kapsul</option>
                          <option value="Sirup">Sirup</option>
                          <option value="Teh Celup">Teh Celup</option>
                          <option value="Serbuk Instan">Serbuk Instan</option>
                          <option value="Minyak Balur">Minyak Balur</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-3 items-center gap-2">
                        <label className="font-semibold text-slate-700">{t('manufacturing.bom.bpomStatus')}</label>
                        <select
                          disabled={isReadonly}
                          value={bpomStatus}
                          onChange={(e) => setBpomStatus(e.target.value)}
                          className="col-span-2 py-1 border-b border-slate-200 bg-transparent focus:outline-none"
                        >
                          <option value="Draft R&D">Draft R&amp;D</option>
                          <option value="Uji Stabilitas">Uji Stabilitas</option>
                          <option value="Terdaftar">Terdaftar</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="grid grid-cols-3 items-center gap-2">
                        <label className="font-semibold text-slate-700">{t('manufacturing.bom.ownerClient')}</label>
                        <div className="col-span-2">
                          <OdooMany2One<LookupPartnerItem>
                            entity="partners"
                            source="manufacturing"
                            value={clientId ? Number(clientId) : null}
                            selectedLabel={
                              clientId ? partnerMap.get(Number(clientId))?.name || '' : ''
                            }
                            disabled={isReadonly}
                            allowClear
                            placeholder={t('manufacturing.bom.generalFormula')}
                            onChange={(id) => setClientId(id ? String(id) : '')}
                            getLabel={(p) => p.name}
                            getSublabel={(p) => p.city || p.partnerType}
                            inputClassName="w-full py-1 border-b border-slate-200 bg-transparent focus:outline-none text-xs"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-3 items-center gap-2">
                        <label className="font-semibold text-slate-700">{t('manufacturing.bom.maklonFeePerUnit')}</label>
                        <input
                          type="number"
                          min={0}
                          disabled={isReadonly}
                          value={maklonFee}
                          onChange={(e) => setMaklonFee(Number(e.target.value))}
                          className="col-span-2 py-1 border-b border-slate-200 font-mono tabular-nums focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Chatter Panel */}
            <div className="lg:col-span-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setChatterMode((m) => (m === 'message' ? 'closed' : 'message'))
                    }
                    className="px-3 py-1.5 font-semibold text-white rounded"
                    style={{ backgroundColor: accentColor }}
                  >
                    {t('manufacturing.bom.sendMessage')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatterMode((m) => (m === 'note' ? 'closed' : 'note'))}
                    className="px-3 py-1.5 font-medium bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
                  >
                    {t('manufacturing.bom.logNote')}
                  </button>
                  <button
                    type="button"
                    className="px-3 py-1.5 font-medium bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
                  >
                    {t('manufacturing.bom.activities')}
                  </button>
                </div>

                <div className="flex items-center gap-2 text-slate-500 text-xs">
                  <Search className="w-3.5 h-3.5" />
                  <Paperclip className="w-3.5 h-3.5" />
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    <span className="font-mono text-[11px]">0</span>
                  </span>
                </div>
              </div>

              {chatterMode !== 'closed' && (
                <div className="bg-white border border-slate-200 rounded p-3 space-y-2 text-xs">
                  <textarea
                    rows={2}
                    value={chatterText}
                    onChange={(e) => setChatterText(e.target.value)}
                    placeholder={t('manufacturing.bom.notePlaceholder')}
                    className="w-full p-2 border border-slate-200 rounded focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!chatterText.trim()) return;
                      setChatterLogs((prev) => [{ author: userName, text: chatterText.trim() }, ...prev]);
                      setChatterText('');
                      setChatterMode('closed');
                    }}
                    className="px-3 py-1 text-white font-semibold rounded"
                    style={{ backgroundColor: accentColor }}
                  >
                    {t('manufacturing.bom.postBtn')}
                  </button>
                </div>
              )}

              <div className="relative flex items-center justify-center py-1">
                <div className="w-full border-t border-slate-200" />
                <span className="px-3 bg-[#F8F9FA] text-[11px] text-slate-400">{t('manufacturing.bom.today')}</span>
                <div className="w-full border-t border-slate-200" />
              </div>

              <div className="space-y-3 text-xs">
                {chatterLogs.map((c, idx) => (
                  <div key={idx} className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded bg-[#7C5A2C] text-white font-semibold flex items-center justify-center shrink-0">
                      {c.author.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="font-semibold text-slate-800">{c.author}</div>
                      <div className="text-slate-600 mt-0.5">{c.text}</div>
                    </div>
                  </div>
                ))}

                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded bg-[#7C5A2C] text-white font-semibold flex items-center justify-center shrink-0">
                    {userInitial}
                  </div>
                  <div>
                    <div className="font-semibold text-slate-800">{userName}</div>
                    <div className="text-slate-600 mt-0.5">
                      {isReadonly
                        ? t('manufacturing.bom.formulaLog', {
                            code: selectedBom.code,
                            form: selectedBom.dosageForm,
                          })
                        : t('manufacturing.bom.creatingRecord')}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Katalog Picker Modal */}
        {showCatalogModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg max-h-[80vh] flex flex-col shadow-xl">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  {t('manufacturing.bom.catalogTitle')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCatalogModal(false)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 overflow-y-auto divide-y divide-slate-100 text-xs">
                {data.products
                  .filter((p) => p.id !== product.id)
                  .map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-medium text-slate-900">{p.name}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {p.sku} ·{' '}
                          {p.ownership === 'client_consigned'
                            ? t('manufacturing.bom.sourceClient')
                            : t('manufacturing.bom.sourceFactoryShort')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          addComponentLine(p.id);
                          setShowCatalogModal(false);
                        }}
                        className="px-3 py-1 bg-[#017E84] text-white font-semibold rounded"
                      >
                        {t('manufacturing.bom.selectBtn')}
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // BoM List View & Empty State matching screenshot 3 (image_e42658ee.png)
  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      {/* Control Panel matching screenshot 3 */}
      <div className="bg-white/92 backdrop-blur-xs border-b border-[#2E7D32]/15 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={openNewBomForm}
            className="px-3.5 py-1.5 text-xs font-semibold text-white rounded flex items-center gap-1 whitespace-nowrap"
            style={{ backgroundColor: accentColor }}
          >
            <Plus className="w-3.5 h-3.5" /> {t('manufacturing.bom.newBtn')}
          </button>

          <div className="leading-tight">
            <div className="flex items-center gap-1 text-[11px]">
              <button
                type="button"
                onClick={onBackToProduct}
                className="text-[#017E84] hover:underline font-medium"
              >
                ...
              </button>
              <span className="text-slate-400">/</span>
              <button
                type="button"
                onClick={onBackToProduct}
                className="text-[#017E84] hover:underline font-medium uppercase"
              >
                {product.name}
              </button>
            </div>
            <div className="flex items-center gap-1 text-xs font-medium text-slate-800">
              <span>{t('manufacturing.bom.breadcrumbTitle')}</span>
              <MoreVertical className="w-3.5 h-3.5 text-slate-400" />
            </div>
          </div>
        </div>

        {/* Centered 3-Column Odoo Search Bar */}
        <OdooSearchBar
          storageKey={`herbamaklon_product_bom_${product.id}`}
          accentColor={accentColor}
          search={search}
          onSearchChange={setSearch}
          filterSections={[
            [
              { key: 'manufacture', label: t('manufacturing.bom.filterManufacture') },
              { key: 'bpom_registered', label: t('manufacturing.bom.filterBpomRegistered') },
              { key: 'capsule_tablet', label: t('manufacturing.bom.filterCapsuleTablet') },
            ],
            [
              { key: 'has_client', label: t('manufacturing.bom.filterHasClient') },
              { key: 'general', label: t('manufacturing.bom.generalFormula') },
            ],
          ]}
          activeFilters={activeFilters}
          onToggleFilter={(k) =>
            setActiveFilters((prev) =>
              prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]
            )
          }
          customFilterFields={[
            { key: 'code', label: t('manufacturing.bom.bomReference') },
            { key: 'product', label: t('manufacturing.bom.product') },
            { key: 'client', label: t('manufacturing.bom.ownerClient') },
            { key: 'dosageForm', label: t('manufacturing.bom.dosageForm') },
          ]}
          customFilters={customFilters}
          onAddCustomFilter={(rule) =>
            setCustomFilters((prev) => [...prev, { id: `cf-${Date.now()}`, ...rule }])
          }
          onRemoveCustomFilter={(id) =>
            setCustomFilters((prev) => prev.filter((item) => item.id !== id))
          }
          groupOptions={[
            { key: 'product', label: t('manufacturing.bom.product') },
            { key: 'client', label: t('manufacturing.bom.ownerClient') },
            { key: 'dosageForm', label: t('manufacturing.bom.dosageForm') },
            { key: 'bpomStatus', label: t('manufacturing.bom.bpomStatus') },
          ]}
          groupBy={groupBy}
          onChangeGroupBy={setGroupBy}
          onApplyAll={({ filters, groupBy: g, query }) => {
            setActiveFilters(filters);
            setGroupBy(g);
            setSearch(query);
          }}
        />

        <div className="w-20 hidden md:block" />
      </div>

      {/* Table + Empty State */}
      <div className="flex-1 bg-white">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-800 font-semibold">
              <th className="py-2.5 px-4 w-10">
                <input type="checkbox" disabled className="rounded" />
              </th>
              <th className="py-2.5 px-4">{t('manufacturing.bom.product')}</th>
              <th className="py-2.5 px-4">{t('manufacturing.bom.reference')}</th>
              <th className="py-2.5 px-4">{t('manufacturing.bom.bomType')}</th>
              <th className="py-2.5 px-4 text-right">
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 inline" />
              </th>
            </tr>
          </thead>
          {filteredBoms.length > 0 && (
            <tbody className="divide-y divide-slate-100">
              {groupedBoms.map((grp) => (
                <Fragment key={grp.label || 'all'}>
                  {groupBy && (
                    <tr className="bg-slate-50/90 font-semibold text-slate-800">
                      <td colSpan={5} className="py-2 px-4">
                        {grp.label} ({grp.rows.length})
                      </td>
                    </tr>
                  )}
                  {grp.rows.map((b) => {
                    const prod = productMap.get(b.productId);
                    const client = b.clientId ? partnerMap.get(b.clientId) : null;
                    return (
                      <tr
                        key={b.id}
                        onClick={() => openExistingBom(b)}
                        className="hover:bg-[#714B67]/5 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-4" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" className="rounded" />
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          {prod?.name}
                          {client ? ` (${client.name})` : ''}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[#017E84] font-semibold">
                          {b.code}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">
                          {b.bomType === 'kit'
                            ? t('manufacturing.bom.typeKit')
                            : b.bomType === 'subcontract'
                              ? t('manufacturing.bom.typeSubcontract')
                              : t('manufacturing.bom.typeManufacture')}{' '}
                          · {b.dosageForm}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-slate-600">
                          {formatQty(b.batchSize)} {prod?.uom}
                        </td>
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          )}
        </table>

        {filteredBoms.length === 0 && (
          <div className="relative py-20 flex flex-col items-center justify-center overflow-hidden">
            {/* Subtle Faded Skeleton Placeholder Rows matching Odoo empty list */}
            <div className="w-full max-w-4xl space-y-4 opacity-25 pointer-events-none select-none px-8">
              {[
                t('manufacturing.bom.typeSubcontract'),
                t('manufacturing.bom.typeKit'),
                t('manufacturing.bom.typeManufacture'),
                t('manufacturing.bom.typeSubcontract'),
              ].map((label, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-3 text-xs text-slate-400 border-b border-slate-100 pb-2"
                >
                  <span>{t('manufacturing.bom.emptySampleTitle')}</span>
                  <span className="font-mono">BOM-REF-0{idx + 1}</span>
                  <span className="text-right">{label}</span>
                </div>
              ))}
            </div>

            <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/60">
              <button
                type="button"
                onClick={openNewBomForm}
                className="group flex flex-col items-center focus:outline-none"
              >
                <div className="w-20 h-20 rounded-full bg-[#714B67]/10 border border-[#714B67]/20 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <FileText className="w-9 h-9 text-[#714B67]" />
                </div>
                <span className="mt-3 text-sm font-bold text-slate-900 group-hover:text-[#714B67]">
                  {t('manufacturing.bom.emptyCreateBtn')}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
