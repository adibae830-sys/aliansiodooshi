import { useState } from 'react';
import {
  Award,
  Check,
  Package,
  Plus,
  Save,
  Tag,
  Truck,
  Users,
} from 'lucide-react';
import { ErpWorkspace } from '../../types/erp';
import { formatIDR, formatQty } from '../../lib/format';
import { useI18n } from '../../lib/i18n';

interface SalesSubViewsProps {
  subMenu: string;
  data: ErpWorkspace;
  accentColor: string;
  busyId: string | null;
  defaultDp: number;
  defaultLeadDays: number;
  autoTriggerMto: boolean;
  onChangeDefaultDp: (v: number) => void;
  onChangeDefaultLeadDays: (v: number) => void;
  onChangeAutoTriggerMto: (v: boolean) => void;
  onSaveSalesConfig?: () => Promise<void>;
  onSelectOrder?: (soId: number) => void;
  onOpenProduct?: (productId: number) => void;
  onOpenQuotationList?: () => void;
  onNotify?: (type: 'ok' | 'err', text: string) => void;
}

const STORAGE_SALES_META_KEY = 'shi_sales_odoo_meta_v1';

interface SalesConfigMeta {
  tags: Array<{ id: string; name: string; color: string }>;
  categories: Array<{ id: string; name: string; parent: string; route: string }>;
  attributes: Array<{ id: string; name: string; displayType: string; values: string[] }>;
  uoms: Array<{ id: string; name: string; category: string; ratio: string }>;
  pricelists: Array<{ id: string; name: string; currency: string; discountPolicy: string; minQty: number }>;
  loyaltyPrograms: Array<{ id: string; name: string; type: string; reward: string; active: boolean }>;
  activityTypes: Array<{ id: string; name: string; delayDays: number; defaultUser: string }>;
  shippingMethods: Array<{ id: string; name: string; provider: string; marginRate: string; active: boolean }>;
}

function getDefaultMeta(
  data: ErpWorkspace,
  t: ReturnType<typeof useI18n>['t']
): SalesConfigMeta {
  const isTrading = data.activeCompany?.companyRole === 'trading';
  const companyLabel = data.activeCompany?.shortName || data.user?.companyName || 'ERP';
  const primaryWh = data.warehouses?.[0];
  const whName = primaryWh
    ? `${primaryWh.name} (${primaryWh.code})`
    : t('sales.sub.whFallback', { company: companyLabel });
  const whLocation =
    primaryWh?.address ||
    data.activeCompany?.address ||
    data.appSettings?.companyAddress ||
    t('sales.sub.companyLocFallback');

  return {
    tags: [
      { id: 't1', name: 'Maklon OEM', color: '#2E7D32' },
      { id: 't2', name: t('sales.sub.tagBpomNew'), color: '#017E84' },
      { id: 't3', name: t('sales.sub.tagPriorityCpobab'), color: '#D97706' },
      { id: 't4', name: 'Repeat Order', color: '#714B67' },
    ],
    categories: [
      { id: 'c1', name: t('sales.sub.catFinishedHerbal'), parent: t('common.all'), route: 'Manufacture (MTO)' },
      { id: 'c2', name: t('sales.sub.catExtract'), parent: t('common.all'), route: 'Buy' },
      { id: 'c3', name: t('sales.sub.catPackaging'), parent: t('common.all'), route: 'Buy / Client Consigned' },
    ],
    attributes: [
      { id: 'a1', name: t('sales.sub.attrDosage'), displayType: 'Radio', values: ['Kapsul', 'Kapsul Lunak', 'Sirup / Cair', 'Serbuk Sachet', 'Madu Herbal'] },
      { id: 'a2', name: t('sales.sub.attrPackaging'), displayType: 'Pills', values: ['Botol HDPE 60 Kapsul', 'Blister 10 Strip', 'Botol Kaca 120ml', 'Sachet Aluminium'] },
      { id: 'a3', name: t('sales.sub.attrCert'), displayType: 'Select', values: ['TR BPOM + Halal MUI', 'MD BPOM + Halal', 'Kosmetik NA'] },
    ],
    uoms: [
      { id: 'u1', name: 'Unit', category: 'Unit', ratio: '1.00' },
      { id: 'u2', name: 'Botol', category: 'Unit', ratio: '1.00' },
      { id: 'u3', name: 'Box', category: 'Unit', ratio: '12.00' },
      { id: 'u4', name: 'Kg', category: t('sales.sub.uomCatWeight'), ratio: '1.00' },
      { id: 'u5', name: 'Gram', category: t('sales.sub.uomCatWeight'), ratio: '0.001' },
      { id: 'u6', name: 'Liter', category: t('sales.sub.uomCatVolume'), ratio: '1.00' },
    ],
    pricelists: isTrading
      ? [
          { id: 'pl1', name: t('sales.sub.plTradingStd', { company: companyLabel }), currency: 'IDR', discountPolicy: t('sales.sub.discountIncluded'), minQty: 1 },
          { id: 'pl2', name: t('sales.sub.plTradingWholesale', { company: companyLabel }), currency: 'IDR', discountPolicy: t('sales.sub.discountPublic'), minQty: 500 },
        ]
      : [
          { id: 'pl1', name: t('sales.sub.plStandard'), currency: 'IDR', discountPolicy: t('sales.sub.discountIncluded'), minQty: 500 },
          { id: 'pl2', name: t('sales.sub.plAnnual'), currency: 'IDR', discountPolicy: t('sales.sub.discountPublic'), minQty: 2000 },
        ],
    loyaltyPrograms: [
      { id: 'lp1', name: t('sales.sub.loyaltyVol'), type: 'Promotions', reward: t('sales.sub.loyaltyVolReward'), active: true },
      { id: 'lp2', name: t('sales.sub.loyaltyRepeat'), type: 'Loyalty Cards', reward: t('sales.sub.loyaltyRepeatReward'), active: true },
    ],
    activityTypes: [
      { id: 'at1', name: t('sales.sub.actFollowup'), delayDays: 2, defaultUser: t('sales.sub.teamSalesDefault') },
      { id: 'at2', name: t('sales.sub.actPackaging'), delayDays: 5, defaultUser: t('sales.sub.teamRegulatory') },
      { id: 'at3', name: t('sales.sub.actDpReminder'), delayDays: 3, defaultUser: t('app.invoicing') },
      { id: 'at4', name: t('sales.sub.actDeliverySched'), delayDays: 1, defaultUser: t('sales.sub.teamLogistics') },
    ],
    shippingMethods: [
      { id: 'sm1', name: t('sales.sub.shipInternalCompany', { company: companyLabel }), provider: 'Fixed Price', marginRate: t('sales.sub.rateByRoute'), active: true },
      { id: 'sm2', name: t('sales.sub.shipCargo'), provider: 'Based on Rules', marginRate: t('sales.sub.rateByWeight'), active: true },
      { id: 'sm3', name: t('sales.sub.shipPickupWh', { wh: whName, loc: whLocation }), provider: 'Fixed Price', marginRate: 'Rp 0', active: true },
    ],
  };
}

function loadMeta(data: ErpWorkspace, t: ReturnType<typeof useI18n>['t']): SalesConfigMeta {
  const fallback = getDefaultMeta(data, t);
  try {
    const raw = localStorage.getItem(STORAGE_SALES_META_KEY);
    if (raw) return { ...fallback, ...(JSON.parse(raw) as Partial<SalesConfigMeta>) };
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function OdooSalesSubViews({
  subMenu,
  data,
  accentColor,
  busyId,
  defaultDp,
  defaultLeadDays,
  autoTriggerMto,
  onChangeDefaultDp,
  onChangeDefaultLeadDays,
  onChangeAutoTriggerMto,
  onSaveSalesConfig,
  onOpenProduct,
  onOpenQuotationList,
  onNotify,
}: SalesSubViewsProps) {
  const { t } = useI18n();
  const [meta, setMeta] = useState<SalesConfigMeta>(() => loadMeta(data, t));
  const [newItemText, setNewItemText] = useState('');
  const [newItemExtra, setNewItemExtra] = useState('');

  const persistMeta = (next: SalesConfigMeta) => {
    setMeta(next);
    try {
      localStorage.setItem(STORAGE_SALES_META_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const isTradingCompany = data.activeCompany?.companyRole === 'trading';
  const activeCompanyLabel =
    data.activeCompany?.shortName || data.activeCompany?.code || data.user?.companyName || 'ERP';

  if (subMenu === 'sales_teams') {
    const scopeLabel = (scope?: string | null) => {
      switch (scope) {
        case 'trading_customer':
          return t('sales.sub.teamCustScope', { company: activeCompanyLabel });
        case 'maklon_jasa_only':
          return t('sales.sub.teamMaklonOnly');
        case 'maklon_internal':
          return t('sales.sub.teamIntercompany');
        case 'maklon_jasa_and_material':
        default:
          return isTradingCompany
            ? t('sales.sub.teamTradingDist', { company: activeCompanyLabel })
            : t('sales.sub.teamMaklonB2b', { company: activeCompanyLabel });
      }
    };

    const invoiceSoIdsReady = new Set(
      data.invoices
        .filter((inv) => inv.moveType === 'out_invoice' && inv.state === 'draft' && inv.salesOrderId)
        .map((inv) => inv.salesOrderId as number)
    );

    const teamGroups = new Map<
      string,
      {
        name: string;
        leader: string;
        openQuotations: number;
        ordersToInvoice: number;
        monthlyRevenue: number;
        orderCount: number;
      }
    >();

    for (const so of data.salesOrders) {
      const bucketName = scopeLabel(so.soScope);
      const existing = teamGroups.get(bucketName) ?? {
        name: bucketName,
        leader: data.user.displayName || data.user.email || t('sales.sub.salesPic'),
        openQuotations: 0,
        ordersToInvoice: 0,
        monthlyRevenue: 0,
        orderCount: 0,
      };
      if (so.state === 'draft') {
        existing.openQuotations += 1;
      } else if (so.state !== 'cancelled') {
        existing.monthlyRevenue += Number(so.totalAmount || 0);
        existing.orderCount += 1;
        if (
          so.invoiceStatus === 'to_invoice' ||
          invoiceSoIdsReady.has(so.id) ||
          (!so.dpPaid && Number(so.dpPercent || 0) > 0)
        ) {
          existing.ordersToInvoice += 1;
        }
      }
      teamGroups.set(bucketName, existing);
    }

    if (teamGroups.size === 0) {
      const defaultTeamName = isTradingCompany
        ? t('sales.sub.teamTradingDist', { company: activeCompanyLabel })
        : t('sales.sub.teamMaklonB2b', { company: activeCompanyLabel });
      teamGroups.set(defaultTeamName, {
        name: defaultTeamName,
        leader: data.user.displayName || data.user.email || t('sales.sub.salesPic'),
        openQuotations: 0,
        ordersToInvoice: 0,
        monthlyRevenue: 0,
        orderCount: 0,
      });
    }

    const teams = Array.from(teamGroups.values()).map((t) => ({
      ...t,
      target: t.monthlyRevenue > 0 ? Math.round(t.monthlyRevenue * 1.2) : 0,
    }));

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {teams.map((team) => {
          const pct = Math.min(100, Math.round((team.monthlyRevenue / Math.max(1, team.target)) * 100));
          return (
            <div
              key={team.name}
              className="bg-white border border-slate-200 rounded p-5 space-y-4 hover:border-[#2E7D32]/50 transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{team.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> PIC: {team.leader}
                  </p>
                </div>
                {onOpenQuotationList && (
                  <button
                    type="button"
                    onClick={onOpenQuotationList}
                    className="px-3 py-1.5 text-xs font-semibold text-white rounded"
                    style={{ backgroundColor: accentColor }}
                  >
                    {t('sales.sub.openPipeline')}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <div className="text-slate-500 text-[11px]">{t('sales.sub.quotations')}</div>
                  <div className="font-mono font-bold text-slate-900 text-sm">
                    {team.openQuotations}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 text-[11px]">{t('sales.sub.toInvoice')}</div>
                  <div className="font-mono font-bold text-[#017E84] text-sm">
                    {team.ordersToInvoice}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 text-[11px]">{t('sales.sub.revenueAchieved')}</div>
                  <div className="font-mono font-bold text-[#2E7D32] text-sm">
                    {formatIDR(team.monthlyRevenue)}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                  <span>{t('sales.sub.salesTarget')}</span>
                  <span className="font-mono">{pct}%</span>
                </div>
                <div className="h-2 bg-slate-100 rounded overflow-hidden">
                  <div
                    className="h-full rounded transition-all"
                    style={{ width: `${pct}%`, backgroundColor: accentColor }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (subMenu === 'product_variants') {
    const finished = data.products.filter(
      (p) => p.canSell !== false && (p.category === 'finished_good' || p.salePrice > 0)
    );
    return (
      <div className="bg-white border border-slate-200 rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-800 flex items-center gap-2">
            <Package className="w-4 h-4 text-[#2E7D32]" />
            {t('sales.sub.variantsTitle')}
          </span>
          <span className="text-slate-500">
            {t('sales.sub.activeVariants', { n: finished.length })}
          </span>
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <th className="py-2.5 px-4">{t('sales.sub.colVariantSku')}</th>
              <th className="py-2.5 px-4">{t('sales.sub.colProductName')}</th>
              <th className="py-2.5 px-4">{t('sales.sub.colBrandOwner')}</th>
              <th className="py-2.5 px-4">{t('sales.sub.colDosageAttr')}</th>
              <th className="py-2.5 px-4 text-right">{t('sales.sub.colSalePrice')}</th>
              <th className="py-2.5 px-4 text-right">{t('sales.sub.colUom')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {finished.map((p) => {
              const owner = p.ownerPartnerId ? partnerMap.get(p.ownerPartnerId) : null;
              const bom = data.boms.find((b) => b.productId === p.id);
              return (
                <tr
                  key={p.id}
                  onClick={() => onOpenProduct?.(p.id)}
                  className="hover:bg-[#2E7D32]/5 cursor-pointer"
                >
                  <td className="py-2.5 px-4 font-mono text-[#017E84] font-semibold">
                    {p.sku}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{p.name}</td>
                  <td className="py-2.5 px-4 text-slate-600">
                    {owner?.name || t('sales.sub.generalProduct')}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">
                    {bom?.dosageForm || t('sales.sub.herbalDosage')}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                    {formatIDR(p.salePrice)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-500">{p.uom}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  if (subMenu === 'pricelists') {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800">{t('sales.sub.pricelistsTitle')}</span>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                placeholder={t('sales.sub.newPricelistPlaceholder')}
                className="px-2.5 py-1 border border-slate-300 rounded text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newItemText.trim()) return;
                  persistMeta({
                    ...meta,
                    pricelists: [
                      ...meta.pricelists,
                      {
                        id: `pl-${Date.now()}`,
                        name: newItemText.trim(),
                        currency: 'IDR',
                        discountPolicy: t('sales.sub.discountIncluded'),
                        minQty: 100,
                      },
                    ],
                  });
                  setNewItemText('');
                  onNotify?.('ok', t('sales.sub.pricelistAdded'));
                }}
                className="px-3 py-1 text-white font-semibold rounded flex items-center gap-1"
                style={{ backgroundColor: accentColor }}
              >
                <Plus className="w-3.5 h-3.5" /> {t('common.add')}
              </button>
            </div>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">{t('sales.sub.colPricelistName')}</th>
                <th className="py-2.5 px-4">{t('sales.sub.colCurrency')}</th>
                <th className="py-2.5 px-4">{t('sales.sub.colDiscountPolicy')}</th>
                <th className="py-2.5 px-4 text-right">{t('sales.sub.colMinMoq')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {meta.pricelists.map((pl) => (
                <tr key={pl.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{pl.name}</td>
                  <td className="py-2.5 px-4 font-mono">{pl.currency}</td>
                  <td className="py-2.5 px-4 text-slate-600">{pl.discountPolicy}</td>
                  <td className="py-2.5 px-4 text-right font-mono">{pl.minQty} unit</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (subMenu === 'loyalty') {
    return (
      <div className="bg-white border border-slate-200 rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-800 flex items-center gap-2">
            <Award className="w-4 h-4 text-[#2E7D32]" />
            {t('sales.sub.loyaltyTitle')}
          </span>
          <span className="text-slate-500">
            {t('sales.sub.programCount', { n: meta.loyaltyPrograms.length })}
          </span>
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <th className="py-2.5 px-4">{t('sales.sub.colProgramName')}</th>
              <th className="py-2.5 px-4">{t('sales.sub.colProgramType')}</th>
              <th className="py-2.5 px-4">{t('sales.sub.colReward')}</th>
              <th className="py-2.5 px-4">{t('common.status')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {meta.loyaltyPrograms.map((lp) => (
              <tr key={lp.id}>
                <td className="py-2.5 px-4 font-semibold text-slate-900">{lp.name}</td>
                <td className="py-2.5 px-4 text-slate-600">{lp.type}</td>
                <td className="py-2.5 px-4 text-slate-700">{lp.reward}</td>
                <td className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => {
                      persistMeta({
                        ...meta,
                        loyaltyPrograms: meta.loyaltyPrograms.map((item) =>
                          item.id === lp.id ? { ...item, active: !item.active } : item
                        ),
                      });
                    }}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                      lp.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {lp.active ? t('common.active') : t('sales.sub.inactive')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  // Configuration Menus
  return (
    <div className="max-w-4xl bg-white border border-slate-200 rounded p-6 space-y-5 text-xs">
      {subMenu === 'config_settings' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">{t('sales.sub.settingsTitle')}</h2>
            {onSaveSalesConfig && (
              <button
                type="button"
                disabled={busyId === 'save-settings'}
                onClick={onSaveSalesConfig}
                className="px-3.5 py-1.5 text-white font-semibold rounded flex items-center gap-1.5 disabled:opacity-50"
                style={{ backgroundColor: accentColor }}
              >
                <Save className="w-3.5 h-3.5" />
                {busyId === 'save-settings' ? t('common.saving') : t('sales.sub.saveSettings')}
              </button>
            )}
          </div>
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <div className="font-semibold text-slate-800">
                {t('sales.sub.autoMtoTitle')}
              </div>
              <div className="text-slate-500 mt-0.5">
                {t('sales.sub.autoMtoDesc')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoTriggerMto}
              onChange={(e) => onChangeAutoTriggerMto(e.target.checked)}
              className="w-4 h-4 accent-[#2E7D32]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('sales.sub.defaultDpLabel')}
              </label>
              <input
                type="number"
                value={defaultDp}
                onChange={(e) => onChangeDefaultDp(Number(e.target.value))}
                className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('sales.sub.defaultLeadDaysLabel')}
              </label>
              <input
                type="number"
                value={defaultLeadDays}
                onChange={(e) => onChangeDefaultLeadDays(Number(e.target.value))}
                className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
              />
            </div>
          </div>
        </div>
      )}

      {subMenu === 'config_team' && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            {t('sales.sub.teamConfigTitle', { company: activeCompanyLabel })}
          </h2>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded">
            <div className="p-3.5 flex justify-between items-center">
              <div>
                <div className="font-semibold text-slate-900">
                  {isTradingCompany
                    ? t('sales.sub.teamTradingDist', { company: activeCompanyLabel })
                    : t('sales.sub.teamMaklonB2b', { company: activeCompanyLabel })}
                </div>
                <div className="text-slate-500">
                  {isTradingCompany
                    ? t('sales.sub.teamTradingDesc')
                    : t('sales.sub.teamMaklonDesc')}
                </div>
              </div>
              <span className="font-mono text-[#017E84] font-semibold">
                {t('sales.sub.activeOrdersCount', {
                  n: data.salesOrders.filter((s) => s.state !== 'cancelled').length,
                })}
              </span>
            </div>
          </div>
        </div>
      )}

      {subMenu === 'config_tags' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#2E7D32]" /> {t('sales.sub.tagsTitle')}
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                placeholder={t('sales.sub.newTagPlaceholder')}
                className="px-2.5 py-1 border border-slate-300 rounded"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newItemText.trim()) return;
                  persistMeta({
                    ...meta,
                    tags: [...meta.tags, { id: `t-${Date.now()}`, name: newItemText.trim(), color: '#2E7D32' }],
                  });
                  setNewItemText('');
                }}
                className="px-3 py-1 text-white font-semibold rounded"
                style={{ backgroundColor: accentColor }}
              >
                {t('sales.sub.addTag')}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {meta.tags.map((tag) => (
              <span
                key={tag.id}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-800 font-medium"
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: tag.color }} />
                {tag.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {subMenu === 'config_template' && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">{t('sales.sub.quoteTemplateTitle')}</h2>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded">
            {data.boms.map((b) => (
              <div key={b.id} className="p-3.5 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">
                    {t('sales.sub.quoteTemplateItem', {
                      name: productMap.get(b.productId)?.name || '-',
                    })}
                  </div>
                  <div className="text-slate-500">
                    {t('sales.sub.quoteTemplateMeta', {
                      form: b.dosageForm,
                      qty: formatQty(b.batchSize),
                      bpom: b.bpomStatus,
                    })}
                  </div>
                </div>
                <span className="font-mono text-slate-700 font-semibold">{b.code}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {subMenu === 'config_categories' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">{t('sales.sub.categoriesTitle')}</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                placeholder={t('sales.sub.newCategoryPlaceholder')}
                className="px-2.5 py-1 border border-slate-300 rounded"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newItemText.trim()) return;
                  persistMeta({
                    ...meta,
                    categories: [
                      ...meta.categories,
                      {
                        id: `c-${Date.now()}`,
                        name: t('sales.sub.catAllPrefix', { name: newItemText.trim() }),
                        parent: t('common.all'),
                        route: 'Manufacture (MTO)',
                      },
                    ],
                  });
                  setNewItemText('');
                }}
                className="px-3 py-1 text-white font-semibold rounded"
                style={{ backgroundColor: accentColor }}
              >
                {t('common.add')}
              </button>
            </div>
          </div>
          <table className="w-full text-left border border-slate-200">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <th className="py-2 px-3">{t('sales.sub.colCategory')}</th>
                <th className="py-2 px-3">{t('sales.sub.colParent')}</th>
                <th className="py-2 px-3">{t('sales.sub.colProdRoute')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {meta.categories.map((c) => (
                <tr key={c.id}>
                  <td className="py-2 px-3 font-medium text-slate-900">{c.name}</td>
                  <td className="py-2 px-3 text-slate-600">{c.parent}</td>
                  <td className="py-2 px-3 font-mono text-[#017E84]">{c.route}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subMenu === 'config_attributes' && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">{t('sales.sub.attributesTitle')}</h2>
          <div className="divide-y divide-slate-200 border border-slate-200 rounded">
            {meta.attributes.map((attr) => (
              <div key={attr.id} className="p-3.5 space-y-1.5">
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-900">{attr.name}</span>
                  <span className="text-slate-500">
                    {t('sales.sub.displayType', { type: attr.displayType })}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {attr.values.map((v) => (
                    <span key={v} className="px-2 py-0.5 bg-slate-100 rounded text-[11px] text-slate-700">
                      {v}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subMenu === 'config_uom' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">{t('sales.sub.uomTitle')}</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                placeholder={t('sales.sub.newUomPlaceholder')}
                className="px-2.5 py-1 border border-slate-300 rounded"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newItemText.trim()) return;
                  persistMeta({
                    ...meta,
                    uoms: [
                      ...meta.uoms,
                      { id: `u-${Date.now()}`, name: newItemText.trim(), category: 'Unit', ratio: '1.00' },
                    ],
                  });
                  setNewItemText('');
                }}
                className="px-3 py-1 text-white font-semibold rounded"
                style={{ backgroundColor: accentColor }}
              >
                {t('sales.sub.addUom')}
              </button>
            </div>
          </div>
          <table className="w-full text-left border border-slate-200">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <th className="py-2 px-3">{t('sales.sub.colUom')}</th>
                <th className="py-2 px-3">{t('sales.sub.colCategoryLabel')}</th>
                <th className="py-2 px-3 text-right">{t('sales.sub.colRatio')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {meta.uoms.map((u) => (
                <tr key={u.id}>
                  <td className="py-2 px-3 font-medium text-slate-900">{u.name}</td>
                  <td className="py-2 px-3 text-slate-600">{u.category}</td>
                  <td className="py-2 px-3 text-right font-mono">{u.ratio}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subMenu === 'config_payment' && (
        <div className="space-y-3 text-slate-700">
          <h2 className="text-base font-semibold text-slate-900">{t('sales.sub.paymentTermsTitle')}</h2>
          <p>
            <span className="font-semibold">{t('sales.sub.paymentTermsStdLabel')}</span>{' '}
            {t('sales.sub.paymentTermsStdDesc', { dp: defaultDp, bal: 100 - defaultDp })}
          </p>
          <p>
            <span className="font-semibold">{t('sales.sub.paymentMethodLabel')}</span>{' '}
            {t('sales.sub.paymentMethodDesc')}
          </p>
        </div>
      )}

      {subMenu === 'config_activity_types' && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">{t('sales.sub.activityTypesTitle')}</h2>
          <table className="w-full text-left border border-slate-200">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <th className="py-2 px-3">{t('sales.sub.colActivityName')}</th>
                <th className="py-2 px-3">{t('sales.sub.colDeadline')}</th>
                <th className="py-2 px-3">{t('sales.sub.colDefaultOwner')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {meta.activityTypes.map((at) => (
                <tr key={at.id}>
                  <td className="py-2 px-3 font-medium text-slate-900">{at.name}</td>
                  <td className="py-2 px-3 font-mono">{t('sales.sub.daysCount', { n: at.delayDays })}</td>
                  <td className="py-2 px-3 text-slate-600">{at.defaultUser}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subMenu === 'config_shipping' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#2E7D32]" /> {t('sales.sub.shippingTitle')}
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={newItemExtra}
                onChange={(e) => setNewItemExtra(e.target.value)}
                placeholder={t('sales.sub.newCarrierPlaceholder')}
                className="px-2.5 py-1 border border-slate-300 rounded"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newItemExtra.trim()) return;
                  persistMeta({
                    ...meta,
                    shippingMethods: [
                      ...meta.shippingMethods,
                      { id: `sm-${Date.now()}`, name: newItemExtra.trim(), provider: 'Based on Rules', marginRate: t('sales.sub.rateStandard'), active: true },
                    ],
                  });
                  setNewItemExtra('');
                }}
                className="px-3 py-1 text-white font-semibold rounded"
                style={{ backgroundColor: accentColor }}
              >
                {t('common.add')}
              </button>
            </div>
          </div>
          <table className="w-full text-left border border-slate-200">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <th className="py-2 px-3">{t('sales.sub.shippingTitle')}</th>
                <th className="py-2 px-3">{t('sales.sub.colProvider')}</th>
                <th className="py-2 px-3">{t('sales.sub.colRate')}</th>
                <th className="py-2 px-3">{t('common.status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {meta.shippingMethods.map((sm) => (
                <tr key={sm.id}>
                  <td className="py-2 px-3 font-medium text-slate-900">{sm.name}</td>
                  <td className="py-2 px-3 text-slate-600">{sm.provider}</td>
                  <td className="py-2 px-3 text-slate-600">{sm.marginRate}</td>
                  <td className="py-2 px-3">
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <Check className="w-3.5 h-3.5" /> {t('common.active')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
