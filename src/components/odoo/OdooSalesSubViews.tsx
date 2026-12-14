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

const DEFAULT_META: SalesConfigMeta = {
  tags: [
    { id: 't1', name: 'Maklon OEM', color: '#2E7D32' },
    { id: 't2', name: 'Registrasi BPOM Baru', color: '#017E84' },
    { id: 't3', name: 'Prioritas CPOBAB', color: '#D97706' },
    { id: 't4', name: 'Repeat Order', color: '#714B67' },
  ],
  categories: [
    { id: 'c1', name: 'Semua / Produk Jadi Herbal', parent: 'Semua', route: 'Manufacture (MTO)' },
    { id: 'c2', name: 'Semua / Ekstrak & Simplisia', parent: 'Semua', route: 'Buy' },
    { id: 'c3', name: 'Semua / Kemasan & Primer', parent: 'Semua', route: 'Buy / Client Consigned' },
  ],
  attributes: [
    { id: 'a1', name: 'Bentuk Sediaan', displayType: 'Radio', values: ['Kapsul', 'Kapsul Lunak', 'Sirup / Cair', 'Serbuk Sachet', 'Madu Herbal'] },
    { id: 'a2', name: 'Kemasan Primer', displayType: 'Pills', values: ['Botol HDPE 60 Kapsul', 'Blister 10 Strip', 'Botol Kaca 120ml', 'Sachet Aluminium'] },
    { id: 'a3', name: 'Sertifikasi Halal & BPOM', displayType: 'Select', values: ['TR BPOM + Halal MUI', 'MD BPOM + Halal', 'Kosmetik NA'] },
  ],
  uoms: [
    { id: 'u1', name: 'Unit', category: 'Unit', ratio: '1.00' },
    { id: 'u2', name: 'Botol', category: 'Unit', ratio: '1.00' },
    { id: 'u3', name: 'Box', category: 'Unit', ratio: '12.00' },
    { id: 'u4', name: 'Kg', category: 'Berat', ratio: '1.00' },
    { id: 'u5', name: 'Gram', category: 'Berat', ratio: '0.001' },
    { id: 'u6', name: 'Liter', category: 'Volume', ratio: '1.00' },
  ],
  pricelists: [
    { id: 'pl1', name: 'Daftar Harga Standar (IDR)', currency: 'IDR', discountPolicy: 'Diskon termasuk dalam harga', minQty: 500 },
    { id: 'pl2', name: 'Harga Kontrak Mitra Tahunan (IDR)', currency: 'IDR', discountPolicy: 'Tampilkan harga publik & diskon', minQty: 2000 },
  ],
  loyaltyPrograms: [
    { id: 'lp1', name: 'Diskon Volume Batch >= 5.000 Unit (5%)', type: 'Promotions', reward: 'Potongan 5% Kontrak', active: true },
    { id: 'lp2', name: 'Program Prioritas Repeat Order', type: 'Loyalty Cards', reward: 'Prioritas Jadwal Kirim', active: true },
  ],
  activityTypes: [
    { id: 'at1', name: 'Follow-up Penawaran & MOQ', delayDays: 2, defaultUser: 'Tim Penjualan' },
    { id: 'at2', name: 'Konfirmasi Desain Kemasan & BPOM', delayDays: 5, defaultUser: 'Tim Regulasi' },
    { id: 'at3', name: 'Pengingat Pembayaran DP', delayDays: 3, defaultUser: 'Akuntansi' },
    { id: 'at4', name: 'Konfirmasi Jadwal Pengiriman', delayDays: 1, defaultUser: 'Logistik' },
  ],
  shippingMethods: [
    { id: 'sm1', name: 'Armada Pengiriman Internal', provider: 'Fixed Price', marginRate: 'Sesuai Rute', active: true },
    { id: 'sm2', name: 'Cargo Darat / Ekspedisi Lintas Daerah', provider: 'Based on Rules', marginRate: 'Sesuai Berat (Kg)', active: true },
    { id: 'sm3', name: 'Ambil Sendiri di Gudang', provider: 'Fixed Price', marginRate: 'Rp 0', active: true },
  ],
};

function getDefaultMeta(data: ErpWorkspace): SalesConfigMeta {
  const isTrading = data.activeCompany?.companyRole === 'trading';
  const companyLabel = data.activeCompany?.shortName || data.user?.companyName || 'ERP';
  const primaryWh = data.warehouses?.[0];
  const whName = primaryWh ? `${primaryWh.name} (${primaryWh.code})` : `Gudang ${companyLabel}`;
  const whLocation =
    primaryWh?.address || data.activeCompany?.address || data.appSettings?.companyAddress || 'Lokasi Perusahaan';

  return {
    ...DEFAULT_META,
    pricelists: isTrading
      ? [
          { id: 'pl1', name: `Daftar Harga Jual Standar ${companyLabel} (IDR)`, currency: 'IDR', discountPolicy: 'Diskon termasuk dalam harga', minQty: 1 },
          { id: 'pl2', name: `Harga Distributor & Grosir ${companyLabel}`, currency: 'IDR', discountPolicy: 'Tampilkan harga publik & diskon', minQty: 500 },
        ]
      : DEFAULT_META.pricelists,
    shippingMethods: [
      { id: 'sm1', name: `Armada Pengiriman ${companyLabel}`, provider: 'Fixed Price', marginRate: 'Sesuai Rute', active: true },
      { id: 'sm2', name: 'Cargo Darat / Ekspedisi Lintas Daerah', provider: 'Based on Rules', marginRate: 'Sesuai Berat (Kg)', active: true },
      { id: 'sm3', name: `Ambil Sendiri di ${whName} (${whLocation})`, provider: 'Fixed Price', marginRate: 'Rp 0', active: true },
    ],
  };
}

function loadMeta(data: ErpWorkspace): SalesConfigMeta {
  const fallback = getDefaultMeta(data);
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
  const [meta, setMeta] = useState<SalesConfigMeta>(() => loadMeta(data));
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
          return `Penjualan Customer (${activeCompanyLabel})`;
        case 'maklon_jasa_only':
          return 'Tim Jasa Maklon Murni (Toll Manufacturing)';
        case 'maklon_internal':
          return 'Tim Order Internal & Intercompany';
        case 'maklon_jasa_and_material':
        default:
          return isTradingCompany
            ? `Tim Penjualan & Distribusi ${activeCompanyLabel}`
            : `Tim Maklon B2B & OEM (${activeCompanyLabel})`;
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
        leader: data.user.displayName || data.user.email || 'PIC Penjualan',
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
        ? `Tim Penjualan & Distribusi ${activeCompanyLabel}`
        : `Tim Maklon B2B & OEM (${activeCompanyLabel})`;
      teamGroups.set(defaultTeamName, {
        name: defaultTeamName,
        leader: data.user.displayName || data.user.email || 'PIC Penjualan',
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
        {teams.map((t) => {
          const pct = Math.min(100, Math.round((t.monthlyRevenue / Math.max(1, t.target)) * 100));
          return (
            <div
              key={t.name}
              className="bg-white border border-slate-200 rounded p-5 space-y-4 hover:border-[#2E7D32]/50 transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{t.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> PIC: {t.leader}
                  </p>
                </div>
                {onOpenQuotationList && (
                  <button
                    type="button"
                    onClick={onOpenQuotationList}
                    className="px-3 py-1.5 text-xs font-semibold text-white rounded"
                    style={{ backgroundColor: accentColor }}
                  >
                    Buka Pipeline
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <div className="text-slate-500 text-[11px]">Penawaran</div>
                  <div className="font-mono font-bold text-slate-900 text-sm">
                    {t.openQuotations}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 text-[11px]">Siap Difakturkan</div>
                  <div className="font-mono font-bold text-[#017E84] text-sm">
                    {t.ordersToInvoice}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 text-[11px]">Omzet Tercapai</div>
                  <div className="font-mono font-bold text-[#2E7D32] text-sm">
                    {formatIDR(t.monthlyRevenue)}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                  <span>Target Penjualan</span>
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
            Daftar Varian Produk Jadi &amp; Sediaan Maklon
          </span>
          <span className="text-slate-500">{finished.length} Varian Aktif</span>
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <th className="py-2.5 px-4">SKU Varian</th>
              <th className="py-2.5 px-4">Nama Produk</th>
              <th className="py-2.5 px-4">Klien Pemilik Merek</th>
              <th className="py-2.5 px-4">Atribut Sediaan</th>
              <th className="py-2.5 px-4 text-right">Harga Jual</th>
              <th className="py-2.5 px-4 text-right">Satuan</th>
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
                  <td className="py-2.5 px-4 text-slate-600">{owner?.name || 'Produk Umum'}</td>
                  <td className="py-2.5 px-4 text-slate-600">
                    {bom?.dosageForm || 'Sediaan Herbal'}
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
            <span className="font-semibold text-slate-800">Daftar Harga (Pricelists)</span>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                placeholder="Nama daftar harga baru..."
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
                        discountPolicy: 'Diskon termasuk dalam harga',
                        minQty: 100,
                      },
                    ],
                  });
                  setNewItemText('');
                  onNotify?.('ok', 'Daftar Harga baru ditambahkan.');
                }}
                className="px-3 py-1 text-white font-semibold rounded flex items-center gap-1"
                style={{ backgroundColor: accentColor }}
              >
                <Plus className="w-3.5 h-3.5" /> Tambah
              </button>
            </div>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Nama Daftar Harga</th>
                <th className="py-2.5 px-4">Mata Uang</th>
                <th className="py-2.5 px-4">Kebijakan Diskon</th>
                <th className="py-2.5 px-4 text-right">Min. MOQ</th>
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
            Program Diskon &amp; Loyalitas Klien Maklon
          </span>
          <span className="text-slate-500">{meta.loyaltyPrograms.length} Program</span>
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <th className="py-2.5 px-4">Nama Program</th>
              <th className="py-2.5 px-4">Jenis Program</th>
              <th className="py-2.5 px-4">Benefit / Hadiah</th>
              <th className="py-2.5 px-4">Status</th>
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
                    {lp.active ? 'Aktif' : 'Nonaktif'}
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
            <h2 className="text-base font-semibold text-slate-900">Pengaturan Sales</h2>
            {onSaveSalesConfig && (
              <button
                type="button"
                disabled={busyId === 'save-settings'}
                onClick={onSaveSalesConfig}
                className="px-3.5 py-1.5 text-white font-semibold rounded flex items-center gap-1.5 disabled:opacity-50"
                style={{ backgroundColor: accentColor }}
              >
                <Save className="w-3.5 h-3.5" />
                {busyId === 'save-settings' ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
            )}
          </div>
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <div className="font-semibold text-slate-800">
                Otomatis Buat Manufacturing Order (Make-to-Order)
              </div>
              <div className="text-slate-500 mt-0.5">
                Langsung buat MO &amp; cek stok bahan pabrik/klien saat Sales Order dikonfirmasi.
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
                Default Syarat DP (%)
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
                Standar Lead Time Produksi (Hari)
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
          <h2 className="text-base font-semibold text-slate-900">Tim Penjualan — {activeCompanyLabel}</h2>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded">
            <div className="p-3.5 flex justify-between items-center">
              <div>
                <div className="font-semibold text-slate-900">
                  {isTradingCompany
                    ? `Tim Penjualan & Distribusi (${activeCompanyLabel})`
                    : `Tim Maklon B2B & OEM (${activeCompanyLabel})`}
                </div>
                <div className="text-slate-500">
                  {isTradingCompany
                    ? 'Penanganan order penjualan customer, surat jalan, dan penagihan faktur.'
                    : 'Penanganan penawaran maklon, kontrak OEM/toll manufacturing, dan jadwal produksi.'}
                </div>
              </div>
              <span className="font-mono text-[#017E84] font-semibold">
                {data.salesOrders.filter((s) => s.state !== 'cancelled').length} Order Aktif
              </span>
            </div>
          </div>
        </div>
      )}

      {subMenu === 'config_tags' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#2E7D32]" /> Tag Penjualan
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                placeholder="Nama tag baru..."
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
                Tambah Tag
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {meta.tags.map((t) => (
              <span
                key={t.id}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-800 font-medium"
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.color }} />
                {t.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {subMenu === 'config_template' && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Template Penawaran Maklon</h2>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded">
            {data.boms.map((b) => (
              <div key={b.id} className="p-3.5 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">
                    Template Penawaran — {productMap.get(b.productId)?.name}
                  </div>
                  <div className="text-slate-500">
                    {b.dosageForm} · Basis {formatQty(b.batchSize)} unit · {b.bpomStatus}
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
            <h2 className="text-base font-semibold text-slate-900">Kategori Produk</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                placeholder="Nama kategori..."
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
                      { id: `c-${Date.now()}`, name: `Semua / ${newItemText.trim()}`, parent: 'Semua', route: 'Manufacture (MTO)' },
                    ],
                  });
                  setNewItemText('');
                }}
                className="px-3 py-1 text-white font-semibold rounded"
                style={{ backgroundColor: accentColor }}
              >
                Tambah
              </button>
            </div>
          </div>
          <table className="w-full text-left border border-slate-200">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <th className="py-2 px-3">Kategori</th>
                <th className="py-2 px-3">Induk</th>
                <th className="py-2 px-3">Rute Produksi</th>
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
          <h2 className="text-base font-semibold text-slate-900">Atribut Produk &amp; Sediaan</h2>
          <div className="divide-y divide-slate-200 border border-slate-200 rounded">
            {meta.attributes.map((attr) => (
              <div key={attr.id} className="p-3.5 space-y-1.5">
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-900">{attr.name}</span>
                  <span className="text-slate-500">Tipe Tampilan: {attr.displayType}</span>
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
            <h2 className="text-base font-semibold text-slate-900">Satuan Ukuran (UoM)</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                placeholder="Nama satuan (misal: Strip)"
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
                Tambah UoM
              </button>
            </div>
          </div>
          <table className="w-full text-left border border-slate-200">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <th className="py-2 px-3">Satuan</th>
                <th className="py-2 px-3">Kategori</th>
                <th className="py-2 px-3 text-right">Rasio</th>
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
          <h2 className="text-base font-semibold text-slate-900">Termin Pembayaran</h2>
          <p>
            <span className="font-semibold">Termin Standar Maklon:</span> DP {defaultDp}% sebelum
            produksi, Pelunasan {100 - defaultDp}% saat batch lolos QC &amp; siap kirim.
          </p>
          <p>
            <span className="font-semibold">Metode Pembayaran:</span> Transfer Bank Virtual Account /
            Giro Perusahaan.
          </p>
        </div>
      )}

      {subMenu === 'config_activity_types' && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Tipe Aktivitas Penjualan</h2>
          <table className="w-full text-left border border-slate-200">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <th className="py-2 px-3">Nama Aktivitas</th>
                <th className="py-2 px-3">Batas Waktu</th>
                <th className="py-2 px-3">Penanggung Jawab Default</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {meta.activityTypes.map((at) => (
                <tr key={at.id}>
                  <td className="py-2 px-3 font-medium text-slate-900">{at.name}</td>
                  <td className="py-2 px-3 font-mono">{at.delayDays} hari</td>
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
              <Truck className="w-4 h-4 text-[#2E7D32]" /> Metode Pengiriman
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={newItemExtra}
                onChange={(e) => setNewItemExtra(e.target.value)}
                placeholder="Nama ekspedisi baru..."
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
                      { id: `sm-${Date.now()}`, name: newItemExtra.trim(), provider: 'Based on Rules', marginRate: 'Sesuai Tarif', active: true },
                    ],
                  });
                  setNewItemExtra('');
                }}
                className="px-3 py-1 text-white font-semibold rounded"
                style={{ backgroundColor: accentColor }}
              >
                Tambah
              </button>
            </div>
          </div>
          <table className="w-full text-left border border-slate-200">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <th className="py-2 px-3">Metode Pengiriman</th>
                <th className="py-2 px-3">Provider</th>
                <th className="py-2 px-3">Tarif</th>
                <th className="py-2 px-3">Status</th>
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
                      <Check className="w-3.5 h-3.5" /> Aktif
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
