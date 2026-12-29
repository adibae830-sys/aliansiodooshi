import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  ChevronDown,
  LineChart,
  PieChart,
  X,
} from 'lucide-react';
import { ErpWorkspace, Product } from '../../types/erp';
import { formatDate, formatIDR, formatNumber, formatQty } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { useErpActions } from '../../context/ErpActionsContext';
import {
  OdooMany2One,
  type LookupLotItem,
  type LookupPartnerItem,
} from './OdooMany2One';

const FORECAST_SUPPLIER_PARAMS = { type: 'supplier' } as const;

interface OdooProductForecastViewProps {
  data: ErpWorkspace;
  product: Product;
  busyId: string | null;
  onBackToProduct: () => void;
  onBackToList: () => void;
}

export function OdooProductForecastView({
  data,
  product,
  busyId,
  onBackToProduct,
  onBackToList,
}: OdooProductForecastViewProps) {
  const { dateFormat, language, t } = useI18n();
  const actions = useErpActions();
  const accentColor = data.appSettings?.accentColor || '#2E7D32';

  const [cumulative, setCumulative] = useState(false);
  const [stacked, setStacked] = useState(true);
  const [sortAsc, setSortAsc] = useState(true);
  const [chartType, setChartType] = useState<'bar' | 'line' | 'pie'>('line');
  const [showUpdateQtyModal, setShowUpdateQtyModal] = useState(false);
  const [showReplenishModal, setShowReplenishModal] = useState(false);

  const productLots = useMemo(
    () => data.stockLots.filter((l) => l.productId === product.id),
    [data.stockLots, product.id]
  );
  const qtyOnHand = productLots.reduce((s, l) => s + Number(l.qtyOnHand || 0), 0);

  // Incoming POs and CMRs
  const incomingPos = data.purchaseOrders.filter(
    (p) => p.productId === product.id && (p.state === 'rfq' || p.state === 'sent' || p.state === 'ordered')
  );
  const incomingMos = data.manufacturingOrders.filter(
    (m) => m.productId === product.id && m.stage !== 'done'
  );
  const incomingCmrs = data.clientMaterialReceipts.filter(
    (c) => c.productId === product.id && c.state !== 'received'
  );
  const incomingQty =
    incomingPos.reduce((s, p) => s + Number(p.qty || 0), 0) +
    incomingMos.reduce((s, m) => s + Number(m.qtyToProduce || 0), 0) +
    incomingCmrs.reduce((s, c) => s + Number(c.qtyExpected || 0), 0);

  // Outgoing SOs and MO Material Moves
  const outgoingSos = data.salesOrders.filter(
    (so) =>
      so.productId === product.id &&
      ['draft', 'confirmed', 'locked', 'in_production', 'ready'].includes(so.state)
  );
  const outgoingMoves = data.moMaterialMoves.filter(
    (mv) => mv.componentId === product.id && mv.status !== 'consumed'
  );
  const outgoingQty =
    outgoingSos.reduce((s, so) => s + Number(so.qtyOrdered || 0), 0) +
    outgoingMoves.reduce((s, mv) => s + Number(mv.qtyRequired || 0), 0);

  const forecastedQty = qtyOnHand + incomingQty - outgoingQty;
  const inventoryValue =
    product.ownership === 'client_consigned' ? 0 : Math.round(qtyOnHand * (product.unitCost || 0));

  // Update quantity state
  const [selectedLotId, setSelectedLotId] = useState<string>(
    productLots[0] ? String(productLots[0].id) : 'new'
  );
  const [newLotNum, setNewLotNum] = useState(
    `LOT-${product.sku.slice(0, 4)}-${Date.now().toString().slice(-4)}`
  );
  const [editQty, setEditQty] = useState<number>(qtyOnHand);
  const [newExpiry, setNewExpiry] = useState('2028-12-31');

  // Replenish modal state
  const suppliers = data.partners.filter(
    (p) => p.partnerType === 'supplier' || p.partnerType === 'both'
  );
  const [repSupplierId, setRepSupplierId] = useState<number>(
    suppliers[0]?.id || data.partners[0]?.id || 0
  );
  const [repQty, setRepQty] = useState<number>(
    Math.max(10, Number(product.minStock || 0) * 2 || 25)
  );
  const [repDate, setRepDate] = useState<string>(
    new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
  );

  // Build date axis points (-6 days -> +60 days) matching Odoo step-area graph
  const chartPoints = useMemo(() => {
    const today = new Date();
    const dates: Array<{ label: string; iso: string; val: number }> = [];
    for (let offset = -18; offset <= 18; offset += 2) {
      const d = new Date(today.getTime() + offset * 4 * 86400_000);
      const iso = d.toISOString().slice(0, 10);
      const label = formatDate(iso, { dateFormat, language });
      let val = 0;
      if (offset >= 0) {
        val = cumulative ? forecastedQty + (offset > 6 ? incomingQty : 0) : qtyOnHand;
      }
      if (offset >= 4 && !cumulative) {
        val = forecastedQty;
      }
      dates.push({ label, iso, val: Math.max(0, val) });
    }
    return sortAsc ? dates : [...dates].reverse();
  }, [qtyOnHand, forecastedQty, incomingQty, cumulative, sortAsc, dateFormat, language]);

  const maxChartVal = Math.max(10, qtyOnHand, forecastedQty, ...chartPoints.map((p) => p.val));
  const yTicks = [0, 0.2, 0.4, 0.6, 0.8, 1].map((r) => maxChartVal * r);

  const svgW = 960;
  const svgH = 260;
  const padL = 54;
  const padR = 20;
  const padT = 18;
  const padB = 56;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  // Step polyline points matching screenshot 1
  const coords = chartPoints.map((pt, idx) => {
    const x = padL + (idx / Math.max(1, chartPoints.length - 1)) * plotW;
    const y = padT + plotH - (pt.val / maxChartVal) * plotH;
    return { x, y, ...pt };
  });

  const stepLineD = coords.reduce((acc, pt, idx) => {
    if (idx === 0) return `M ${pt.x} ${pt.y}`;
    const prev = coords[idx - 1];
    return `${acc} L ${pt.x} ${prev.y} L ${pt.x} ${pt.y}`;
  }, '');

  const areaD =
    coords.length > 0
      ? `${stepLineD} L ${coords[coords.length - 1].x} ${padT + plotH} L ${coords[0].x} ${padT + plotH} Z`
      : '';

  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const moMap = new Map(data.manufacturingOrders.map((m) => [m.id, m]));

  const handleDownloadSpreadsheet = () => {
    const rows = [
      [
        t('inventory.forecast.csvProduct'),
        'SKU',
        t('inventory.forecast.csvOnHand'),
        t('inventory.forecast.csvIncoming'),
        t('inventory.forecast.csvOutgoing'),
        t('inventory.forecast.csvForecasted'),
        t('inventory.forecast.csvValue'),
      ],
      [
        product.name,
        product.sku,
        String(qtyOnHand),
        String(incomingQty),
        String(outgoingQty),
        String(forecastedQty),
        String(inventoryValue),
      ],
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${t('inventory.forecast.filePrefix')}-${product.sku}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveQty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actions) return;
    if (selectedLotId === 'new') {
      await actions.createStockLot({
        productId: product.id,
        lotNumber: newLotNum.trim() || `LOT-${Date.now().toString().slice(-4)}`,
        qtyOnHand: Math.max(0, editQty),
        expiryDate: newExpiry,
      });
    } else {
      await actions.adjustStockLot(Number(selectedLotId), { qtyOnHand: Math.max(0, editQty) });
    }
    setShowUpdateQtyModal(false);
  };

  const handleSaveReplenish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actions || !repSupplierId) return;
    await actions.createReplenishmentPo({
      supplierId: repSupplierId,
      productId: product.id,
      qty: Math.max(1, repQty),
      unitCost: product.unitCost || 0,
      expectedDate: repDate,
      state: 'rfq',
    });
    setShowReplenishModal(false);
  };

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      {/* Control Panel matching screenshot 1 */}
      <div className="bg-white/92 backdrop-blur-xs border-b border-[#2E7D32]/15 px-4 sm:px-5 py-2.5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setShowReplenishModal(true)}
          className="px-3.5 py-1.5 text-xs font-semibold text-white rounded whitespace-nowrap"
          style={{ backgroundColor: accentColor }}
        >
          {t('inventory.forecast.btnReplenish')}
        </button>
        <button
          type="button"
          onClick={() => {
            setSelectedLotId(productLots[0] ? String(productLots[0].id) : 'new');
            setEditQty(productLots[0] ? Number(productLots[0].qtyOnHand) : qtyOnHand);
            setShowUpdateQtyModal(true);
          }}
          className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 rounded whitespace-nowrap"
        >
          {t('inventory.forecast.btnUpdateQty')}
        </button>

        <div className="leading-tight ml-1">
          <div className="flex items-center gap-1 text-[11px]">
            <button
              type="button"
              onClick={onBackToList}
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
          <div className="text-xs font-medium text-slate-800">{t('inventory.forecast.title')}</div>
        </div>
      </div>

      {/* Main Forecast Container */}
      <div className="p-4 sm:p-5 flex-1">
        <div className="bg-white border border-slate-200 rounded p-5 sm:p-6 space-y-5">
          {/* Product Header & Formula Summary */}
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <button
                type="button"
                onClick={onBackToProduct}
                className="text-base font-medium text-[#017E84] hover:underline uppercase text-left"
              >
                {product.name}
              </button>
              <div className="mt-1 text-xs text-slate-700">
                {t('inventory.forecast.valueOnHandLabel')}{' '}
                <span className="text-[#017E84] font-mono tabular-nums font-medium">
                  {formatIDR(inventoryValue)}
                </span>
              </div>
            </div>

            <div className="text-right space-y-1.5">
              <div className="flex flex-wrap items-center justify-end gap-4 sm:gap-6">
                <div className="text-center">
                  <div className="text-base font-semibold text-[#017E84] font-mono tabular-nums">
                    {formatQty(qtyOnHand)}
                  </div>
                  <div className="text-[11px] text-slate-500">{t('inventory.forecast.csvOnHand')}</div>
                </div>
                <span className="text-slate-500 font-semibold">+</span>
                <div className="text-center">
                  <div className="text-base font-semibold text-slate-800 font-mono tabular-nums">
                    {formatQty(incomingQty)}
                  </div>
                  <div className="text-[11px] text-slate-500">{t('inventory.forecast.csvIncoming')}</div>
                </div>
                <span className="text-slate-500 font-semibold">-</span>
                <div className="text-center">
                  <div className="text-base font-semibold text-slate-800 font-mono tabular-nums">
                    {formatQty(outgoingQty)}
                  </div>
                  <div className="text-[11px] text-slate-500">{t('inventory.forecast.csvOutgoing')}</div>
                </div>
                <span className="text-slate-500 font-semibold">=</span>
                <div className="text-center">
                  <div className="text-base font-semibold text-slate-900 font-mono tabular-nums">
                    {formatQty(forecastedQty)} {product.uom}
                  </div>
                  <div className="text-[11px] text-slate-500">{t('inventory.forecast.csvForecasted')}</div>
                </div>
              </div>
              <div className="text-[11px] text-slate-700">
                {t('inventory.forecast.leadTimeLabel')}{' '}
                <span className="text-[#017E84] font-mono font-medium">
                  {t('inventory.forecast.daysUnit', { n: product.deliveryLeadDays ?? 0 })}
                </span>
              </div>
            </div>
          </div>

          {/* Chart Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="px-3 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5"
                style={{ backgroundColor: accentColor }}
              >
                {t('inventory.forecast.quantity')} <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleDownloadSpreadsheet}
                className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 rounded"
              >
                {t('inventory.forecast.spreadsheet')}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <button
                  type="button"
                  onClick={() => setCumulative((c) => !c)}
                  className={`w-8 h-4 rounded-full relative transition-colors ${
                    cumulative ? 'bg-[#00A04A]' : 'bg-slate-200 border border-slate-300'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${
                      cumulative ? 'left-4' : 'left-0.5'
                    }`}
                  />
                </button>
                <span className="text-slate-700">{t('inventory.forecast.cumulative')}</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <button
                  type="button"
                  onClick={() => setStacked((s) => !s)}
                  className={`w-8 h-4 rounded-full relative transition-colors ${
                    stacked ? 'bg-[#00A04A]' : 'bg-slate-200 border border-slate-300'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${
                      stacked ? 'left-4' : 'left-0.5'
                    }`}
                  />
                </button>
                <span className="text-slate-700">{t('inventory.forecast.stacked')}</span>
              </label>

              <div className="flex items-center border border-slate-200 rounded overflow-hidden">
                <button
                  type="button"
                  onClick={() => setSortAsc(false)}
                  className={`p-1.5 ${!sortAsc ? 'bg-slate-100 text-slate-900' : 'text-slate-500'}`}
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSortAsc(true)}
                  className={`p-1.5 border-l border-slate-200 ${
                    sortAsc ? 'bg-slate-100 text-slate-900' : 'text-slate-500'
                  }`}
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center border border-slate-200 rounded overflow-hidden">
                <button
                  type="button"
                  onClick={() => setChartType('bar')}
                  className={`p-1.5 ${
                    chartType === 'bar' ? 'bg-slate-100 text-[#017E84]' : 'text-slate-500'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setChartType('line')}
                  className={`p-1.5 border-l border-slate-200 ${
                    chartType === 'line' ? 'bg-slate-100 text-[#017E84]' : 'text-slate-500'
                  }`}
                >
                  <LineChart className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setChartType('pie')}
                  className={`p-1.5 border-l border-slate-200 ${
                    chartType === 'pie' ? 'bg-slate-100 text-[#017E84]' : 'text-slate-500'
                  }`}
                >
                  <PieChart className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Interactive SVG Forecast Chart */}
          <div className="w-full overflow-x-auto">
            {chartType === 'pie' ? (
              <div className="py-8 flex flex-col sm:flex-row items-center justify-center gap-8 text-xs">
                <div className="w-40 h-40 rounded-full border-[18px] border-[#3898EC] flex flex-col items-center justify-center">
                  <span className="font-mono font-bold text-lg text-slate-900 tabular-nums">
                    {formatQty(qtyOnHand)}
                  </span>
                  <span className="text-[11px] text-slate-500">{t('inventory.forecast.csvOnHand')}</span>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-[#3898EC]" />
                    <span>
                      {t('inventory.forecast.csvOnHand')}: <strong className="font-mono">{formatQty(qtyOnHand)}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-emerald-500" />
                    <span>
                      {t('inventory.forecast.csvIncoming')}: <strong className="font-mono">{formatQty(incomingQty)}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-amber-500" />
                    <span>
                      {t('inventory.forecast.csvOutgoing')}: <strong className="font-mono">{formatQty(outgoingQty)}</strong>
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full min-w-[680px] h-auto">
                <defs>
                  <linearGradient id="odooForecastBlue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3898EC" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#3898EC" stopOpacity="0.06" />
                  </linearGradient>
                </defs>

                {/* Horizontal Grid & Y Labels */}
                {yTicks.map((val, idx) => {
                  const y = padT + plotH - (val / maxChartVal) * plotH;
                  return (
                    <g key={idx}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={svgW - padR}
                        y2={y}
                        stroke="#E2E8F0"
                        strokeWidth={1}
                      />
                      <text
                        x={padL - 8}
                        y={y + 3}
                        textAnchor="end"
                        fontSize="10"
                        fill="#64748B"
                      >
                        {formatNumber(val, { minDecimals: 2, maxDecimals: 2 })}
                      </text>
                    </g>
                  );
                })}

                {chartType === 'line' ? (
                  <>
                    {areaD && <path d={areaD} fill="url(#odooForecastBlue)" />}
                    {stepLineD && (
                      <path
                        d={stepLineD}
                        fill="none"
                        stroke="#3898EC"
                        strokeWidth={2}
                      />
                    )}
                    {coords.map((pt, i) => (
                      <circle
                        key={i}
                        cx={pt.x}
                        cy={pt.y}
                        r={3}
                        fill="#3898EC"
                        stroke="#ffffff"
                        strokeWidth={1}
                      />
                    ))}
                  </>
                ) : (
                  coords.map((pt, i) => {
                    const barW = Math.max(10, plotW / coords.length - 8);
                    const barH = Math.max(0, padT + plotH - pt.y);
                    return (
                      <rect
                        key={i}
                        x={pt.x - barW / 2}
                        y={pt.y}
                        width={barW}
                        height={barH}
                        fill="#3898EC"
                        fillOpacity="0.65"
                        rx={2}
                      />
                    );
                  })
                )}

                {/* X-axis dates */}
                {coords.map((pt, i) => (
                  <text
                    key={i}
                    x={pt.x}
                    y={padT + plotH + 14}
                    textAnchor="end"
                    fontSize="9"
                    fill="#64748B"
                    transform={`rotate(-35 ${pt.x} ${padT + plotH + 14})`}
                  >
                    {pt.label}
                  </text>
                ))}
              </svg>
            )}

            <div className="flex items-center justify-center gap-2 mt-1 text-xs text-slate-700">
              <span className="w-5 h-2.5 rounded-full bg-[#3898EC] inline-block" />
              <span className="uppercase font-medium">{product.name}</span>
            </div>
          </div>

          {/* Bottom Forecast Table matching screenshot 1 */}
          <div className="border-t border-slate-200 pt-2 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-800 font-semibold">
                  <th className="py-2.5 px-4">{t('inventory.forecast.colAvailable')}</th>
                  <th className="py-2.5 px-4 text-right">{t('inventory.forecast.csvOutgoing')}</th>
                  <th className="py-2.5 px-4">{t('inventory.forecast.colUsedBy')}</th>
                  <th className="py-2.5 px-4">{t('inventory.forecast.colDeliveryDate')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2.5 px-4 text-slate-700">{t('inventory.forecast.freeStock')}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                    {formatQty(qtyOnHand)} {product.uom}
                  </td>
                  <td className="py-2.5 px-4" />
                  <td className="py-2.5 px-4" />
                </tr>

                {incomingPos.map((po) => (
                  <tr key={`po-${po.id}`} className="bg-emerald-50/30">
                    <td className="py-2 px-4 font-mono text-[#017E84]">
                      + {po.poNumber} ({partnerMap.get(po.supplierId)?.name})
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-emerald-700">
                      +{formatQty(po.qty)} {product.uom}
                    </td>
                    <td className="py-2 px-4 text-slate-600">{t('inventory.forecast.incomingPo')}</td>
                    <td className="py-2 px-4 font-mono text-slate-600">{po.expectedDate}</td>
                  </tr>
                ))}

                {outgoingSos.map((so) => (
                  <tr key={`so-${so.id}`} className="bg-amber-50/30">
                    <td className="py-2 px-4 font-mono text-slate-700">{t('inventory.forecast.orderDemand')}</td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-rose-700">
                      -{formatQty(so.qtyOrdered)} {product.uom}
                    </td>
                    <td className="py-2 px-4 text-[#017E84] font-medium">
                      {so.orderNumber} ({partnerMap.get(so.clientId)?.name})
                    </td>
                    <td className="py-2 px-4 font-mono text-slate-600">{so.commitmentDate}</td>
                  </tr>
                ))}

                {outgoingMoves.map((mv) => {
                  const mo = moMap.get(mv.moId);
                  return (
                    <tr key={`mv-${mv.id}`} className="bg-amber-50/30">
                      <td className="py-2 px-4 font-mono text-slate-700">{t('inventory.forecast.mfgAllocation')}</td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums text-rose-700">
                        -{formatQty(mv.qtyRequired)} {product.uom}
                      </td>
                      <td className="py-2 px-4 text-[#017E84] font-medium">
                        {mo?.moNumber || `MO #${mv.moId}`}
                      </td>
                      <td className="py-2 px-4 font-mono text-slate-600">
                        {mo?.scheduledDate || '-'}
                      </td>
                    </tr>
                  );
                })}

                <tr className="bg-[#E5E7EB]/85 font-semibold">
                  <td className="py-2.5 px-4 text-slate-900">{t('inventory.forecast.forecastedInv')}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                    {formatQty(forecastedQty)} {product.uom}
                  </td>
                  <td colSpan={2} />
                </tr>
                <tr className="bg-[#D1D5DB]/80 font-semibold">
                  <td className="py-2.5 px-4 text-slate-900">{t('inventory.forecast.forecastedPending')}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                    {formatQty(forecastedQty)} {product.uom}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal: Perbarui Kuantitas */}
      {showUpdateQtyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {t('inventory.forecast.updateModalTitle', { name: product.name })}
              </h3>
              <button
                type="button"
                onClick={() => setShowUpdateQtyModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveQty} className="p-5 space-y-4 text-xs">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block font-semibold text-slate-700">
                    {t('inventory.forecast.lotLocationLabel')}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedLotId === 'new') {
                        setSelectedLotId(productLots[0] ? String(productLots[0].id) : '');
                      } else {
                        setSelectedLotId('new');
                      }
                    }}
                    className="text-[11px] font-semibold text-[#017E84] hover:underline"
                  >
                    {selectedLotId === 'new'
                      ? t('inventory.forecast.lotLocationLabel')
                      : t('inventory.forecast.newLotOpt')}
                  </button>
                </div>
                {selectedLotId === 'new' ? (
                  <div className="px-3 py-2 border border-dashed border-[#017E84]/50 rounded bg-teal-50/40 text-teal-800 text-[11px] font-medium">
                    {t('inventory.forecast.newLotOpt')}
                  </div>
                ) : (
                  <OdooMany2One<LookupLotItem>
                    entity="lots"
                    source="inventory"
                    value={selectedLotId ? Number(selectedLotId) || null : null}
                    selectedLabel={(() => {
                      const found = productLots.find((l) => String(l.id) === selectedLotId);
                      return found
                        ? `${found.lotNumber} (${found.warehouseLocation}) — ${t('inventory.forecast.currentQty')} ${formatQty(found.qtyOnHand)} ${product.uom}`
                        : undefined;
                    })()}
                    extraParams={{ productId: product.id }}
                    placeholder={t('inventory.forecast.lotLocationLabel')}
                    getLabel={(l) =>
                      `${l.lotNumber} (${l.warehouseLocation}) — ${t('inventory.forecast.currentQty')} ${formatQty(l.qtyOnHand)} ${product.uom}`
                    }
                    getSublabel={(l) => (l.expiryDate ? `ED ${l.expiryDate}` : undefined)}
                    onChange={(id, item) => {
                      if (id) {
                        setSelectedLotId(String(id));
                        if (item) {
                          setEditQty(Number(item.qtyOnHand));
                        } else {
                          const found = productLots.find((l) => l.id === id);
                          if (found) setEditQty(Number(found.qtyOnHand));
                        }
                      } else {
                        setSelectedLotId('');
                      }
                    }}
                    inputClassName="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                  />
                )}
              </div>

              {selectedLotId === 'new' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{t('inventory.forecast.lotNumberLabel')}</label>
                    <input
                      type="text"
                      required
                      value={newLotNum}
                      onChange={(e) => setNewLotNum(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{t('inventory.forecast.expiryLabel')}</label>
                    <input
                      type="date"
                      value={newExpiry}
                      onChange={(e) => setNewExpiry(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('inventory.forecast.qtyOnHandLabel', { uom: product.uom })}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={editQty}
                  onChange={(e) => setEditQty(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded font-mono tabular-nums"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUpdateQtyModal(false)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded text-slate-700"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={busyId !== null}
                  className="px-4 py-1.5 text-white font-semibold rounded"
                  style={{ backgroundColor: accentColor }}
                >
                  {t('inventory.forecast.btnApplyQty')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Isi Ulang (Replenishment) */}
      {showReplenishModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {t('inventory.forecast.replenishModalTitle', { name: product.name })}
              </h3>
              <button
                type="button"
                onClick={() => setShowReplenishModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveReplenish} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('inventory.forecast.vendorLabel')}</label>
                <OdooMany2One<LookupPartnerItem>
                  entity="partners"
                  source="inventory"
                  value={repSupplierId > 0 ? repSupplierId : null}
                  selectedLabel={
                    (suppliers.length > 0 ? suppliers : data.partners).find(
                      (s) => s.id === repSupplierId
                    )?.name
                  }
                  extraParams={FORECAST_SUPPLIER_PARAMS}
                  placeholder={t('inventory.forecast.vendorLabel')}
                  getLabel={(p) => p.name}
                  getSublabel={(p) => p.city || p.partnerType || undefined}
                  onChange={(id) => setRepSupplierId(id ?? 0)}
                  inputClassName="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('inventory.forecast.qtyLabel', { uom: product.uom })}
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={repQty}
                    onChange={(e) => setRepQty(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('inventory.forecast.expectedDateLabel')}
                  </label>
                  <input
                    type="date"
                    required
                    value={repDate}
                    onChange={(e) => setRepDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReplenishModal(false)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded text-slate-700"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={busyId !== null}
                  className="px-4 py-1.5 text-white font-semibold rounded"
                  style={{ backgroundColor: accentColor }}
                >
                  {t('inventory.forecast.btnCreateReplenish')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
