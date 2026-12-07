import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Loader2,
  Mail,
  PackageCheck,
  SlidersHorizontal,
  Truck,
} from 'lucide-react';
import { ErpWorkspace, PurchaseOrder } from '../../types/erp';
import { formatIDR, formatQty } from '../../lib/format';
import { OdooAppKey } from './OdooAppSwitcher';

export interface PurchaseOrderPayload {
  supplierId: number;
  productId: number;
  qty: number;
  unitCost: number;
  expectedDate: string;
  sourceMoId?: number | null;
  state?: 'rfq' | 'sent' | 'ordered';
}

interface OdooPurchaseFormSheetProps {
  data: ErpWorkspace;
  selectedPo: PurchaseOrder | null;
  isNew: boolean;
  busyId: string | null;
  onSaveNewPo: (payload: PurchaseOrderPayload) => Promise<number | void>;
  onUpdatePo: (poId: number, payload: PurchaseOrderPayload) => Promise<void>;
  onUpdatePoState: (poId: number, state: string) => Promise<void>;
  onReceivePo: (poId: number) => Promise<void>;
  onJumpToApp: (app: OdooAppKey) => void;
}

const PO_STEPS = [
  { key: 'rfq', label: 'PPw' },
  { key: 'sent', label: 'PPw Dikirim' },
  { key: 'ordered', label: 'Order Pembelian' },
  { key: 'received', label: 'Diterima' },
];

function defaultDeadlineIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function OdooPurchaseFormSheet({
  data,
  selectedPo,
  isNew,
  busyId,
  onSaveNewPo,
  onUpdatePo,
  onUpdatePoState,
  onReceivePo,
  onJumpToApp,
}: OdooPurchaseFormSheetProps) {
  const suppliers = data.partners.filter(
    (p) => p.partnerType === 'supplier' || p.partnerType === 'both'
  );
  const purchasableProducts = data.products.filter(
    (p) =>
      p.canPurchase !== false &&
      (p.category !== 'finished_good' || (p.routes || []).includes('buy'))
  );
  const productOptions = purchasableProducts.length > 0 ? purchasableProducts : data.products;
  const supplierOptions = suppliers.length > 0 ? suppliers : data.partners;

  const [supplierId, setSupplierId] = useState<number>(
    selectedPo?.supplierId || supplierOptions[0]?.id || 0
  );
  const [productId, setProductId] = useState<number>(
    selectedPo?.productId || productOptions[0]?.id || 0
  );
  const [qty, setQty] = useState<number>(selectedPo ? Number(selectedPo.qty) : 10);
  const [unitCost, setUnitCost] = useState<number>(
    selectedPo ? selectedPo.unitCost : productOptions[0]?.unitCost || 0
  );
  const [expectedDate, setExpectedDate] = useState<string>(
    selectedPo?.expectedDate || defaultDeadlineIso(5)
  );
  const [sourceMoId, setSourceMoId] = useState<number | null>(selectedPo?.sourceMoId || null);
  const [vendorRef, setVendorRef] = useState<string>('');
  const [paymentTerm, setPaymentTerm] = useState<string>('14 Hari');
  const [incoterm, setIncoterm] = useState<string>('EXW - Pabrik / Gudang Supplier');
  const [taxRate, setTaxRate] = useState<number>(data.appSettings?.defaultTaxRate ?? 11);

  const [tab, setTab] = useState<'products' | 'other'>('products');
  const [showColMenu, setShowColMenu] = useState(false);
  const [showRefMoCol, setShowRefMoCol] = useState(true);
  const [showTaxCol, setShowTaxCol] = useState(true);
  const [showUomCol, setShowUomCol] = useState(true);

  const [chatterMode, setChatterMode] = useState<'msg' | 'note' | null>(null);
  const [chatterInput, setChatterInput] = useState('');
  const [chatterLogs, setChatterLogs] = useState<Array<{ author: string; text: string }>>([]);

  useEffect(() => {
    if (isNew) {
      const defSup = supplierOptions[0]?.id || 0;
      const defProd = productOptions[0];
      setSupplierId(defSup);
      setProductId(defProd?.id || 0);
      setQty(10);
      setUnitCost(defProd?.unitCost || 0);
      setExpectedDate(defaultDeadlineIso(5));
      setSourceMoId(null);
      setVendorRef('');
      setChatterLogs([]);
    } else if (selectedPo) {
      setSupplierId(selectedPo.supplierId);
      setProductId(selectedPo.productId);
      setQty(Number(selectedPo.qty));
      setUnitCost(selectedPo.unitCost);
      setExpectedDate(selectedPo.expectedDate);
      setSourceMoId(selectedPo.sourceMoId);
    }
    setTab('products');
  }, [isNew, selectedPo?.id]);

  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const moMap = new Map(data.manufacturingOrders.map((m) => [m.id, m]));

  const currentProduct = productMap.get(productId);
  const subtotal = Math.round((qty || 0) * (unitCost || 0));
  const taxAmount = Math.round((subtotal * taxRate) / 100);
  const grandTotal = subtotal + taxAmount;

  const isLocked = !isNew && (selectedPo?.state === 'received' || selectedPo?.state === 'cancelled');
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const buyerName = data.user.displayName || data.user.email || 'Pembeli';

  const handleProductChange = (newProdId: number) => {
    setProductId(newProdId);
    const prod = productMap.get(newProdId);
    if (prod) {
      setUnitCost(prod.unitCost || 0);
    }
  };

  const buildPayload = (stateOverride?: 'rfq' | 'sent' | 'ordered'): PurchaseOrderPayload => ({
    supplierId,
    productId,
    qty,
    unitCost,
    expectedDate,
    sourceMoId,
    ...(stateOverride ? { state: stateOverride } : {}),
  });

  const activeState = isNew ? 'rfq' : selectedPo?.state || 'rfq';

  return (
    <div className="max-w-6xl mx-auto space-y-3">
      {/* Action Bar + Status Pipeline */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {isNew ? (
            <>
              <button
                disabled={busyId === 'save-po' || !supplierId || !productId || qty <= 0}
                onClick={() => onSaveNewPo(buildPayload('rfq'))}
                className="px-3.5 py-1.5 text-xs font-semibold text-white rounded disabled:opacity-50"
                style={{ backgroundColor: accentColor }}
              >
                Simpan PPw
              </button>
              <button
                disabled={busyId === 'save-po' || !supplierId || !productId || qty <= 0}
                onClick={() => onSaveNewPo(buildPayload('sent'))}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5" /> Kirim via Email
              </button>
              <button
                disabled={busyId === 'save-po' || !supplierId || !productId || qty <= 0}
                onClick={() => onSaveNewPo(buildPayload('ordered'))}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
              >
                {busyId === 'save-po' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{busyId === 'save-po' ? 'Memproses...' : 'Konfirmasi Order'}</span>
              </button>
            </>
          ) : selectedPo ? (
            <>
              {!isLocked && (
                <button
                  disabled={busyId === 'save-po'}
                  onClick={() => onUpdatePo(selectedPo.id, buildPayload())}
                  className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                >
                  {busyId === 'save-po' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{busyId === 'save-po' ? 'Menyimpan...' : 'Simpan'}</span>
                </button>
              )}

              {(selectedPo.state === 'rfq' || selectedPo.state === 'sent') && (
                <>
                  {selectedPo.state === 'rfq' && (
                    <button
                      disabled={busyId === `order-po-${selectedPo.id}`}
                      onClick={() => onUpdatePoState(selectedPo.id, 'sent')}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                      style={{ backgroundColor: accentColor }}
                    >
                      {busyId === `order-po-${selectedPo.id}` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Mail className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {busyId === `order-po-${selectedPo.id}`
                          ? 'Memproses...'
                          : 'Kirim via Email'}
                      </span>
                    </button>
                  )}
                  <button
                    disabled={busyId === `order-po-${selectedPo.id}`}
                    onClick={() => onUpdatePoState(selectedPo.id, 'ordered')}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                    style={{ backgroundColor: selectedPo.state === 'sent' ? accentColor : '#017E84' }}
                  >
                    {busyId === `order-po-${selectedPo.id}` && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>
                      {busyId === `order-po-${selectedPo.id}`
                        ? 'Mengonfirmasi...'
                        : 'Konfirmasi Order'}
                    </span>
                  </button>
                </>
              )}

              {selectedPo.state === 'ordered' && (
                <button
                  disabled={busyId === `receive-po-${selectedPo.id}`}
                  onClick={() => onReceivePo(selectedPo.id)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                  style={{ backgroundColor: accentColor }}
                >
                  {busyId === `receive-po-${selectedPo.id}` ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <PackageCheck className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {busyId === `receive-po-${selectedPo.id}`
                      ? 'Menerima ke Gudang...'
                      : 'Terima Produk ke Gudang'}
                  </span>
                </button>
              )}

              {selectedPo.state !== 'received' && selectedPo.state !== 'cancelled' && (
                <button
                  disabled={busyId === `order-po-${selectedPo.id}`}
                  onClick={() => onUpdatePoState(selectedPo.id, 'cancelled')}
                  className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-rose-50 hover:text-rose-700 rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                >
                  {busyId === `order-po-${selectedPo.id}` ? 'Memproses...' : 'Batal'}
                </button>
              )}

              {selectedPo.state === 'received' && (
                <button
                  onClick={() => onJumpToApp('invoicing')}
                  className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-[#017E84] hover:bg-slate-50 rounded inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Lihat Tagihan Vendor
                </button>
              )}
            </>
          ) : null}
        </div>

        {/* Status Pipeline */}
        <div className="flex items-center border border-slate-300 bg-white rounded overflow-hidden text-[11px]">
          {PO_STEPS.map((st, idx) => {
            const isActive = activeState === st.key;
            return (
              <div
                key={st.key}
                className={`px-3 py-1.5 ${idx > 0 ? 'border-l border-slate-200' : ''} ${
                  isActive
                    ? 'bg-[#714B67]/10 text-[#714B67] font-semibold'
                    : 'text-slate-500'
                }`}
              >
                {st.label}
              </div>
            );
          })}
        </div>
      </div>

      {/* Main White Form Sheet */}
      <div className="bg-white border border-slate-300 rounded shadow-xs p-5 sm:p-7 relative">
        {!isNew && selectedPo?.state === 'received' && (
          <div className="mb-4 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Bahan sudah diterima ke WH/Stock/Factory &amp; Tagihan Vendor diterbitkan di Akuntansi.
            </span>
            <span className="font-mono font-semibold">1 Penerimaan</span>
          </div>
        )}

        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500 font-medium">
              {activeState === 'ordered' || activeState === 'received'
                ? 'Order Pembelian (SPB)'
                : 'Permintaan Penawaran (PPw)'}
            </div>
            <h2 className="text-2xl font-bold font-mono text-slate-900 mt-0.5">
              {isNew ? 'Baru' : selectedPo?.poNumber}
            </h2>
          </div>

          {!isNew && selectedPo?.sourceMoId && (
            <button
              onClick={() => onJumpToApp('manufacturing')}
              className="px-3 py-1.5 border border-slate-200 rounded hover:bg-slate-50 text-xs flex items-center gap-2 text-slate-700"
            >
              <ClipboardList className="w-4 h-4 text-[#017E84]" />
              <div className="text-left leading-tight">
                <div className="font-mono font-semibold">
                  {moMap.get(selectedPo.sourceMoId)?.moNumber || `MO #${selectedPo.sourceMoId}`}
                </div>
                <div className="text-[11px] text-slate-500">Kebutuhan MTO</div>
              </div>
            </button>
          )}
        </div>

        {/* Two-column Header Fields */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-3 text-xs">
          <div className="space-y-2.5">
            <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-1.5">
              <label className="font-semibold text-slate-700">Vendor</label>
              <div className="col-span-2">
                {isLocked ? (
                  <span className="font-medium text-[#017E84]">
                    {partnerMap.get(supplierId)?.name || '-'}
                  </span>
                ) : (
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(Number(e.target.value))}
                    className="w-full py-1 bg-transparent border-b border-slate-200 focus:border-[#017E84] focus:outline-none text-slate-900 font-medium"
                  >
                    {supplierOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-1.5">
              <label className="font-semibold text-slate-700">Referensi Vendor</label>
              <div className="col-span-2">
                <input
                  type="text"
                  disabled={isLocked}
                  value={vendorRef}
                  onChange={(e) => setVendorRef(e.target.value)}
                  placeholder="No. penawaran supplier..."
                  className="w-full py-1 bg-transparent border-b border-slate-200 focus:border-[#017E84] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-1.5">
              <label className="font-semibold text-slate-700">Deadline Order</label>
              <div className="col-span-2">
                {isLocked ? (
                  <span className="font-mono text-slate-800">{expectedDate}</span>
                ) : (
                  <input
                    type="date"
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                    className="py-1 bg-transparent border-b border-slate-200 font-mono focus:border-[#017E84] focus:outline-none"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-1.5">
              <label className="font-semibold text-slate-700">Terkait MO Maklon</label>
              <div className="col-span-2">
                {isLocked ? (
                  <span className="font-mono text-slate-600">
                    {sourceMoId ? moMap.get(sourceMoId)?.moNumber || '-' : 'Pembelian Stok Reguler'}
                  </span>
                ) : (
                  <select
                    value={sourceMoId || ''}
                    onChange={(e) => setSourceMoId(e.target.value ? Number(e.target.value) : null)}
                    className="w-full py-1 bg-transparent border-b border-slate-200 focus:border-[#017E84] focus:outline-none"
                  >
                    <option value="">Stok Gudang Pabrik (Tanpa MO)</option>
                    {data.manufacturingOrders.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.moNumber} ({m.batchLotNumber})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Notebook Tabs */}
        <div className="mt-7 flex border-b border-slate-200 gap-1 text-xs">
          <button
            onClick={() => setTab('products')}
            className={`px-4 py-2 rounded-t ${
              tab === 'products'
                ? 'bg-white border-t-2 border-t-[#714B67] border-x border-slate-200 -mb-px font-semibold text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Produk
          </button>
          <button
            onClick={() => setTab('other')}
            className={`px-4 py-2 rounded-t ${
              tab === 'other'
                ? 'bg-white border-t-2 border-t-[#714B67] border-x border-slate-200 -mb-px font-semibold text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Info Lainnya
          </button>
        </div>

        {tab === 'products' ? (
          <div className="pt-3 relative">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-700 font-semibold">
                    <th className="py-2 pr-4">Produk / Bahan Baku</th>
                    {showRefMoCol && <th className="py-2 px-3">Ref. MO</th>}
                    <th className="py-2 px-3 text-right">Kuantitas</th>
                    {showUomCol && <th className="py-2 px-3">Satuan</th>}
                    <th className="py-2 px-3 text-right">Harga Satuan</th>
                    {showTaxCol && <th className="py-2 px-3">Pajak</th>}
                    <th className="py-2 pl-3 text-right">Subtotal</th>
                    <th className="py-2 pl-2 text-right w-8 relative">
                      <button
                        onClick={() => setShowColMenu((p) => !p)}
                        className="p-1 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                        title="Atur Kolom Produk"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>

                      {showColMenu && (
                        <div className="absolute right-0 top-full mt-1 w-44 bg-white border border-slate-200 rounded shadow-lg p-2 z-30 text-left font-normal">
                          <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showRefMoCol}
                              onChange={(e) => setShowRefMoCol(e.target.checked)}
                            />
                            Ref. MO
                          </label>
                          <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showUomCol}
                              onChange={(e) => setShowUomCol(e.target.checked)}
                            />
                            Satuan
                          </label>
                          <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showTaxCol}
                              onChange={(e) => setShowTaxCol(e.target.checked)}
                            />
                            Pajak
                          </label>
                        </div>
                      )}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-slate-100">
                    <td className="py-3 pr-4">
                      {isLocked ? (
                        <span className="font-medium text-slate-900">
                          {currentProduct?.name || '-'}
                        </span>
                      ) : (
                        <select
                          value={productId}
                          onChange={(e) => handleProductChange(Number(e.target.value))}
                          className="w-full py-1 border-b border-slate-300 bg-transparent focus:outline-none focus:border-[#017E84]"
                        >
                          {productOptions.map((p) => (
                            <option key={p.id} value={p.id}>
                              [{p.sku}] {p.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>

                    {showRefMoCol && (
                      <td className="py-3 px-3 font-mono text-slate-600">
                        {sourceMoId ? moMap.get(sourceMoId)?.moNumber || '-' : '-'}
                      </td>
                    )}

                    <td className="py-3 px-3 text-right">
                      {isLocked ? (
                        <span className="font-mono tabular-nums">{formatQty(qty)}</span>
                      ) : (
                        <input
                          type="number"
                          min={0.01}
                          step="0.01"
                          value={qty}
                          onChange={(e) => setQty(Number(e.target.value))}
                          className="w-24 text-right border-b border-slate-300 py-1 font-mono tabular-nums focus:outline-none focus:border-[#017E84]"
                        />
                      )}
                    </td>

                    {showUomCol && (
                      <td className="py-3 px-3 text-slate-600">{currentProduct?.uom || 'kg'}</td>
                    )}

                    <td className="py-3 px-3 text-right">
                      {isLocked ? (
                        <span className="font-mono tabular-nums">{formatIDR(unitCost)}</span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          value={unitCost}
                          onChange={(e) => setUnitCost(Number(e.target.value))}
                          className="w-32 text-right border-b border-slate-300 py-1 font-mono tabular-nums focus:outline-none focus:border-[#017E84]"
                        />
                      )}
                    </td>

                    {showTaxCol && (
                      <td className="py-3 px-3">
                        <span className="inline-block px-2 py-0.5 text-[11px] bg-slate-100 border border-slate-200 rounded text-slate-700">
                          PPN {taxRate}%
                        </span>
                      </td>
                    )}

                    <td className="py-3 pl-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatIDR(subtotal)}
                    </td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="mt-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="text-[11px] text-slate-500 max-w-md">
                Catatan syarat &amp; ketentuan pembelian bahan baku pabrik (Standar CPOBAB &amp; COA
                wajib disertakan saat pengiriman).
              </div>

              <div className="w-full sm:w-72 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Jumlah Sebelum Pajak:</span>
                  <span className="font-mono tabular-nums">{formatIDR(subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>PPN ({taxRate}%):</span>
                  <span className="font-mono tabular-nums">{formatIDR(taxAmount)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                  <span>Total:</span>
                  <span className="font-mono tabular-nums">{formatIDR(grandTotal)}</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            <div className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1">
                PENGIRIMAN
              </div>
              <div className="grid grid-cols-3 items-center">
                <span className="font-semibold text-slate-700">Dikirim ke</span>
                <span className="col-span-2 font-mono text-slate-800 inline-flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-[#017E84]" /> WH/Stock/Factory (Gudang Pabrik)
                </span>
              </div>
              <div className="grid grid-cols-3 items-center">
                <span className="font-semibold text-slate-700">Incoterm</span>
                <input
                  type="text"
                  value={incoterm}
                  onChange={(e) => setIncoterm(e.target.value)}
                  className="col-span-2 py-1 border-b border-slate-200 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1">
                INFORMASI LAINNYA
              </div>
              <div className="grid grid-cols-3 items-center">
                <span className="font-semibold text-slate-700">Pembeli</span>
                <span className="col-span-2 text-slate-800 font-medium">{buyerName}</span>
              </div>
              <div className="grid grid-cols-3 items-center">
                <span className="font-semibold text-slate-700">Syarat Pembayaran</span>
                <select
                  value={paymentTerm}
                  onChange={(e) => setPaymentTerm(e.target.value)}
                  className="col-span-2 py-1 border-b border-slate-200 bg-transparent focus:outline-none"
                >
                  <option value="Langsung">Langsung</option>
                  <option value="14 Hari">14 Hari</option>
                  <option value="30 Hari">30 Hari</option>
                </select>
              </div>
              <div className="grid grid-cols-3 items-center">
                <span className="font-semibold text-slate-700">Tarif PPN (%)</span>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={taxRate}
                  onChange={(e) => setTaxRate(Number(e.target.value))}
                  className="col-span-2 w-24 py-1 border-b border-slate-200 font-mono focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Chatter Section matching Odoo */}
      <div className="pt-2 space-y-3">
        <div className="flex items-center gap-2 text-xs">
          <button
            onClick={() => setChatterMode(chatterMode === 'msg' ? null : 'msg')}
            className="px-3 py-1.5 font-semibold text-white rounded"
            style={{ backgroundColor: accentColor }}
          >
            Kirim pesan
          </button>
          <button
            onClick={() => setChatterMode(chatterMode === 'note' ? null : 'note')}
            className="px-3 py-1.5 font-medium bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
          >
            Log catatan
          </button>
        </div>

        {chatterMode && (
          <div className="bg-white border border-slate-200 rounded p-3 space-y-2 text-xs">
            <textarea
              rows={2}
              value={chatterInput}
              onChange={(e) => setChatterInput(e.target.value)}
              placeholder={
                chatterMode === 'msg'
                  ? 'Tulis pesan untuk supplier...'
                  : 'Catat log internal tim pengadaan...'
              }
              className="w-full p-2 border border-slate-300 rounded focus:outline-none"
            />
            <button
              onClick={() => {
                if (!chatterInput.trim()) return;
                setChatterLogs((prev) => [{ author: buyerName, text: chatterInput.trim() }, ...prev]);
                setChatterInput('');
                setChatterMode(null);
              }}
              className="px-3 py-1 text-white font-semibold rounded"
              style={{ backgroundColor: accentColor }}
            >
              Posting
            </button>
          </div>
        )}

        <div className="space-y-2 text-xs text-slate-600">
          {chatterLogs.map((log, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded px-4 py-2.5">
              <span className="font-semibold text-slate-900">{log.author}: </span>
              <span>{log.text}</span>
            </div>
          ))}
          <div className="px-1 text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700">{buyerName}</span> ·{' '}
            {isNew
              ? 'Membuat Permintaan Penawaran baru'
              : `Dokumen ${selectedPo?.poNumber} (${selectedPo?.state})`}
          </div>
        </div>
      </div>
    </div>
  );
}
