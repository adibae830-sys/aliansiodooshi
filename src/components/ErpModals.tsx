import React, { useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { ErpWorkspace } from '../types/erp';
import { useI18n } from '../lib/i18n';
import { translateApiError } from '../lib/apiErrors';
import {
  OdooMany2One,
  type LookupPartnerItem,
  type LookupProductItem,
} from './odoo/OdooMany2One';

const BOM_FINISHED_GOOD_PARAMS = { type: 'finished_good' } as const;
const BOM_CLIENT_PARAMS = { type: 'customer' } as const;
const BOM_COMPONENT_PARAMS = { excludeCategory: 'finished_good' } as const;

export type ModalKind =
  | null
  | { type: 'new_so' }
  | { type: 'new_bom' }
  | { type: 'new_product' }
  | { type: 'add_lot'; productId?: number }
  | { type: 'receive_cmr'; receiptId: number }
  | { type: 'new_partner' };

interface ErpModalsProps {
  modal: ModalKind;
  data: ErpWorkspace;
  onClose: () => void;
  onSubmitSo: (payload: {
    clientId: number;
    bomId: number;
    qtyOrdered: number;
    unitPrice: number;
    dpPercent: number;
    commitmentDate: string;
    notes: string;
  }) => Promise<void>;
  onSubmitBom: (payload: {
    code: string;
    version?: string;
    productId: number;
    clientId: number | null;
    batchSize: number;
    dosageForm: string;
    bpomStatus: string;
    bomType?: 'manufacture' | 'kit' | 'subcontract';
    subcontractVendorId?: number | null;
    consumption?: 'flexible' | 'warning' | 'strict';
    maklonFeePerUnit: number;
    notes: string;
    lines: Array<{
      componentId: number;
      qtyPerBatch: number;
      allowancePct?: number;
      supplySource: 'factory_stock' | 'client_provided' | 'trading_owned';
      alternativeGroup?: string | null;
    }>;
    operations?: Array<{
      sequence: number;
      name: string;
      workcenterId: number;
      durationExpectedMin: number;
      notes?: string;
    }>;
  }) => Promise<void>;
  onSubmitProduct: (payload: {
    sku: string;
    name: string;
    category: string;
    ownership: string;
    ownerPartnerId: number | null;
    uom: string;
    unitCost: number;
    salePrice: number;
    minStock: number;
    initialQty: number;
    initialLotNumber: string;
  }) => Promise<void>;
  onSubmitLot: (payload: {
    productId: number;
    lotNumber: string;
    qtyOnHand: number;
    expiryDate: string;
  }) => Promise<void>;
  onSubmitReceiveCmr: (
    receiptId: number,
    payload: { lotNumber: string; expiryDate: string }
  ) => Promise<void>;
  onSubmitPartner: (payload: {
    name: string;
    partnerType: string;
    phone: string;
    email: string;
    city: string;
    bpomRegPrefix: string;
    notes: string;
  }) => Promise<void>;
}

export function ErpModals({
  modal,
  data,
  onClose,
  onSubmitSo,
  onSubmitBom,
  onSubmitProduct,
  onSubmitLot,
  onSubmitReceiveCmr,
  onSubmitPartner,
}: ErpModalsProps) {
  const { t } = useI18n();
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const clients = data.partners.filter(
    (p) => p.partnerType === 'client' || p.partnerType === 'both'
  );
  const finishedGoods = data.products.filter((p) => p.category === 'finished_good');
  const components = data.products.filter((p) => p.category !== 'finished_good');

  // SO State
  const [soClientId, setSoClientId] = useState<number>(clients[0]?.id || 0);
  const [soBomId, setSoBomId] = useState<number>(data.boms[0]?.id || 0);
  const [soQty, setSoQty] = useState<number>(300);
  const [soPrice, setSoPrice] = useState<number>(40000);
  const [soDp, setSoDp] = useState<number>(50);
  const [soCommitDate, setSoCommitDate] = useState<string>('2026-12-20');
  const [soNotes, setSoNotes] = useState<string>('');

  // BoM State
  const [bomCode, setBomCode] = useState('BOM-HRB-01');
  const [bomVersion, setBomVersion] = useState('v1.0');
  const [bomProductId, setBomProductId] = useState<number>(finishedGoods[0]?.id || 0);
  const [bomClientId, setBomClientId] = useState<string>('');
  const [bomBatchSize, setBomBatchSize] = useState<number>(100);
  const [bomDosage, setBomDosage] = useState('Kapsul');
  const [bomBpom, setBomBpom] = useState('Terdaftar');
  const [bomType, setBomType] = useState<'manufacture' | 'kit' | 'subcontract'>('manufacture');
  const [bomSubcontractVendorId, setBomSubcontractVendorId] = useState<string>('');
  const [bomConsumption, setBomConsumption] = useState<'flexible' | 'warning' | 'strict'>('flexible');
  const [bomFee, setBomFee] = useState<number>(10000);
  const [bomLines, setBomLines] = useState<
    Array<{
      componentId: number;
      qtyPerBatch: number;
      allowancePct: number;
      supplySource: 'factory_stock' | 'client_provided' | 'trading_owned';
      alternativeGroup?: string;
    }>
  >([
    {
      componentId: components[0]?.id || 0,
      qtyPerBatch: 2,
      allowancePct: 0,
      supplySource: 'trading_owned',
    },
  ]);
  const [bomOps, setBomOps] = useState<
    Array<{
      sequence: number;
      name: string;
      workcenterId: number;
      durationExpectedMin: number;
    }>
  >([]);

  // Product State
  const [prodSku, setProdSku] = useState('');
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('raw_material');
  const [prodOwnership, setProdOwnership] = useState('factory');
  const [prodOwnerId, setProdOwnerId] = useState<string>('');
  const [prodUom, setProdUom] = useState('kg');
  const [prodCost, setProdCost] = useState<number>(0);
  const [prodSalePrice, setProdSalePrice] = useState<number>(0);
  const [prodInitQty, setProdInitQty] = useState<number>(0);
  const [prodInitLot, setProdInitLot] = useState('');

  // Stock Lot State
  const [lotProdId, setLotProdId] = useState<number>(
    modal?.type === 'add_lot' && modal.productId
      ? modal.productId
      : components[0]?.id || data.products[0]?.id || 0
  );
  const [lotNumber, setLotNumber] = useState(`LOT-${Date.now().toString().slice(-5)}`);
  const [lotQty, setLotQty] = useState<number>(10);
  const [lotExpiry, setLotExpiry] = useState('2028-12-31');

  // Receive CMR State
  const [cmrLot, setCmrLot] = useState(`CLI-${Date.now().toString().slice(-5)}`);
  const [cmrExpiry, setCmrExpiry] = useState('2028-06-30');

  // Partner State
  const [pName, setPName] = useState('');
  const [pType, setPType] = useState('client');
  const [pPhone, setPPhone] = useState('');
  const [pEmail, setPEmail] = useState('');
  const [pCity, setPCity] = useState('');
  const [pBpom, setPBpom] = useState('');
  const [pNotes, setPNotes] = useState('');

  if (!modal) return null;

  const handleWrap = async (fn: () => Promise<void>) => {
    setFormError(null);
    setSubmitting(true);
    try {
      await fn();
      onClose();
    } catch (err: unknown) {
      setFormError(translateApiError(err, t, 'Terjadi kesalahan.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-lg">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
          <h3 className="text-sm font-semibold text-slate-900">
            {modal.type === 'new_so' && 'Buat Sales Order Maklon Baru'}
            {modal.type === 'new_bom' && 'Buat Formula Produk (BoM) Baru'}
            {modal.type === 'new_product' && 'Tambah Produk Jadi / Bahan Baku'}
            {modal.type === 'add_lot' && 'Catat Lot Stok Masuk Gudang'}
            {modal.type === 'receive_cmr' && 'Konfirmasi Terima Bahan Titipan Klien'}
            {modal.type === 'new_partner' && 'Tambah Klien Maklon / Supplier'}
          </h3>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          {formError && (
            <div className="mb-4 px-3 py-2 text-xs bg-rose-50 border border-rose-200 text-rose-800 rounded">
              {formError}
            </div>
          )}

          {/* TODO(cleanup): dead modal — tidak ada pemicu new_so di src/, ditandai untuk dihapus nanti */}
          {modal.type === 'new_so' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleWrap(() =>
                  onSubmitSo({
                    clientId: soClientId || clients[0]?.id,
                    bomId: soBomId || data.boms[0]?.id,
                    qtyOrdered: soQty,
                    unitPrice: soPrice,
                    dpPercent: soDp,
                    commitmentDate: soCommitDate,
                    notes: soNotes,
                  })
                );
              }}
              className="space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Klien Maklon</label>
                  <select
                    value={soClientId}
                    onChange={(e) => setSoClientId(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Formula Produk (BoM)
                  </label>
                  <select
                    value={soBomId}
                    onChange={(e) => {
                      const bId = Number(e.target.value);
                      setSoBomId(bId);
                      const b = data.boms.find((x) => x.id === bId);
                      const fg = data.products.find((p) => p.id === b?.productId);
                      if (fg && fg.salePrice > 0) setSoPrice(fg.salePrice);
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                  >
                    {data.boms.map((b) => {
                      const fg = data.products.find((p) => p.id === b.productId);
                      return (
                        <option key={b.id} value={b.id}>
                          {b.code} — {fg?.name}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Jumlah Order</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={soQty}
                    onChange={(e) => setSoQty(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Harga Jual / Unit (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={soPrice}
                    onChange={(e) => setSoPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Syarat DP (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={soDp}
                    onChange={(e) => setSoDp(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Target Tanggal Kirim
                </label>
                <input
                  type="date"
                  required
                  value={soCommitDate}
                  onChange={(e) => setSoCommitDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Catatan Order</label>
                <textarea
                  rows={2}
                  value={soNotes}
                  onChange={(e) => setSoNotes(e.target.value)}
                  placeholder="Catatan kemasan, stiker, atau spesifikasi batch..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-50"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Draft Order'}
                </button>
              </div>
            </form>
          )}

          {modal.type === 'new_bom' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleWrap(() =>
                  onSubmitBom({
                    code: bomCode,
                    version: bomVersion.trim() || 'v1.0',
                    productId: bomProductId || finishedGoods[0]?.id,
                    clientId: bomClientId ? Number(bomClientId) : null,
                    batchSize: bomBatchSize,
                    dosageForm: bomDosage,
                    bpomStatus: bomBpom,
                    bomType,
                    subcontractVendorId:
                      bomType === 'subcontract' && bomSubcontractVendorId
                        ? Number(bomSubcontractVendorId)
                        : null,
                    consumption: bomConsumption,
                    maklonFeePerUnit: bomFee,
                    notes: '',
                    lines: bomLines
                      .filter((l) => l.componentId > 0 && l.qtyPerBatch > 0)
                      .map((l) => ({
                        ...l,
                        alternativeGroup: l.alternativeGroup?.trim() || null,
                      })),
                    operations:
                      bomOps.length > 0
                        ? bomOps.filter(
                            (o) =>
                              o.name.trim() && o.workcenterId > 0 && o.durationExpectedMin > 0
                          )
                        : undefined,
                  })
                );
              }}
              className="space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Kode Formula</label>
                  <input
                    type="text"
                    required
                    value={bomCode}
                    onChange={(e) => setBomCode(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Versi BOM</label>
                  <input
                    type="text"
                    required
                    value={bomVersion}
                    onChange={(e) => setBomVersion(e.target.value)}
                    placeholder="v1.0"
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Produk Jadi</label>
                  <OdooMany2One<LookupProductItem>
                    entity="products"
                    source="manufacturing"
                    value={bomProductId > 0 ? bomProductId : null}
                    selectedLabel={finishedGoods.find((p) => p.id === bomProductId)?.name}
                    extraParams={BOM_FINISHED_GOOD_PARAMS}
                    placeholder="Pilih Produk Jadi..."
                    getLabel={(p) => p.name}
                    getSublabel={(p) => p.sku || undefined}
                    onChange={(id) => setBomProductId(id ?? 0)}
                    inputClassName="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Basis Batch (Unit)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={bomBatchSize}
                    onChange={(e) => setBomBatchSize(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Bentuk Sediaan</label>
                  <select
                    value={bomDosage}
                    onChange={(e) => setBomDosage(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                  >
                    <option value="Kapsul">Kapsul</option>
                    <option value="Sirup">Sirup</option>
                    <option value="Teh Celup">Teh Celup</option>
                    <option value="Serbuk Instan">Serbuk Instan</option>
                    <option value="Minyak Balur">Minyak Balur</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Jasa Maklon / Unit (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={bomFee}
                    onChange={(e) => setBomFee(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Klien Pemilik</label>
                  <OdooMany2One<LookupPartnerItem>
                    entity="partners"
                    source="manufacturing"
                    value={bomClientId ? Number(bomClientId) || null : null}
                    selectedLabel={
                      bomClientId
                        ? clients.find((c) => String(c.id) === bomClientId)?.name
                        : undefined
                    }
                    extraParams={BOM_CLIENT_PARAMS}
                    allowClear
                    placeholder="Formula Umum"
                    getLabel={(p) => p.name}
                    getSublabel={(p) => p.city || p.partnerType || undefined}
                    onChange={(id) => setBomClientId(id ? String(id) : '')}
                    inputClassName="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Status BPOM</label>
                  <select
                    value={bomBpom}
                    onChange={(e) => setBomBpom(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                  >
                    <option value="Draft R&D">Draft R&amp;D</option>
                    <option value="Uji Stabilitas">Uji Stabilitas</option>
                    <option value="Terdaftar">Terdaftar</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tipe BoM</label>
                  <select
                    value={bomType}
                    onChange={(e) =>
                      setBomType(e.target.value as 'manufacture' | 'kit' | 'subcontract')
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                  >
                    <option value="manufacture">Manufacture (Produksi Sendiri)</option>
                    <option value="kit">Kit / Phantom (Ledakkan Komponen)</option>
                    <option value="subcontract">Subcontract (Maklon ke Vendor)</option>
                  </select>
                </div>
                {bomType === 'subcontract' ? (
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Vendor Subkontrak
                    </label>
                    <OdooMany2One<LookupPartnerItem>
                      entity="partners"
                      source="manufacturing"
                      value={bomSubcontractVendorId ? Number(bomSubcontractVendorId) || null : null}
                      selectedLabel={
                        bomSubcontractVendorId
                          ? data.partners.find((p) => String(p.id) === bomSubcontractVendorId)?.name
                          : undefined
                      }
                      allowClear
                      placeholder="— Pilih Vendor —"
                      getLabel={(p) => p.name}
                      getSublabel={(p) => p.city || p.partnerType || undefined}
                      onChange={(id) => setBomSubcontractVendorId(id ? String(id) : '')}
                      inputClassName="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Kontrol Konsumsi Bahan (Saat MO Ditutup)
                    </label>
                    <select
                      value={bomConsumption}
                      onChange={(e) =>
                        setBomConsumption(e.target.value as 'flexible' | 'warning' | 'strict')
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                    >
                      <option value="flexible">Flexible — Lanjut tanpa blokir/peringatan selisih</option>
                      <option value="warning">Warning — Tampilkan dialog selisih untuk konfirmasi</option>
                      <option value="strict">Strict — Blokir selisih kecuali role Manager/Admin</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-slate-700">
                    Komposisi Bahan (Pabrik vs Titipan Klien)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setBomLines([
                        ...bomLines,
                        {
                          componentId: components[0]?.id || 0,
                          qtyPerBatch: 1,
                          allowancePct: 0,
                          supplySource: 'trading_owned',
                        },
                      ])
                    }
                    className="flex items-center gap-1 text-emerald-700 font-medium hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Bahan
                  </button>
                </div>

                <div className="grid grid-cols-12 gap-2 text-[10px] font-semibold text-slate-500 mb-1 px-0.5">
                  <div className="col-span-4">Komponen</div>
                  <div className="col-span-3">Sumber / Owner</div>
                  <div className="col-span-2 text-right">Qty/Batch</div>
                  <div className="col-span-2 text-right">Susut (%)</div>
                  <div className="col-span-1" />
                </div>

                <div className="space-y-2">
                  {bomLines.map((line, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-4 min-w-0">
                        <OdooMany2One<LookupProductItem>
                          entity="products"
                          source="manufacturing"
                          value={line.componentId > 0 ? line.componentId : null}
                          selectedLabel={(() => {
                            const found = components.find((c) => c.id === line.componentId);
                            return found ? `${found.name} (${found.uom})` : undefined;
                          })()}
                          extraParams={BOM_COMPONENT_PARAMS}
                          placeholder="Pilih Komponen..."
                          getLabel={(p) => `${p.name} (${p.uom})`}
                          getSublabel={(p) => p.sku || undefined}
                          onChange={(id, item) => {
                            const compId = id ?? 0;
                            const ownership =
                              item?.ownership ??
                              components.find((c) => c.id === compId)?.ownership;
                            const updated = [...bomLines];
                            updated[idx] = {
                              ...updated[idx],
                              componentId: compId,
                              supplySource:
                                ownership === 'client_consigned'
                                  ? 'client_provided'
                                  : 'trading_owned',
                            };
                            setBomLines(updated);
                          }}
                          inputClassName="w-full px-2 py-1.5 border border-slate-200 rounded bg-white"
                        />
                      </div>

                      <select
                        value={line.supplySource}
                        onChange={(e) => {
                          const updated = [...bomLines];
                          updated[idx].supplySource = e.target.value as
                            | 'factory_stock'
                            | 'client_provided'
                            | 'trading_owned';
                          setBomLines(updated);
                        }}
                        className="col-span-3 px-2 py-1.5 border border-slate-200 rounded bg-white"
                      >
                        <option value="trading_owned">Milik Trading</option>
                        <option value="factory_stock">Stok Pabrik</option>
                        <option value="client_provided">Titipan Klien</option>
                      </select>

                      <input
                        type="number"
                        step="0.001"
                        min="0.001"
                        value={line.qtyPerBatch}
                        onChange={(e) => {
                          const updated = [...bomLines];
                          updated[idx].qtyPerBatch = Number(e.target.value);
                          setBomLines(updated);
                        }}
                        className="col-span-2 px-2 py-1.5 border border-slate-200 rounded font-mono text-right"
                      />

                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="50"
                        value={line.allowancePct}
                        onChange={(e) => {
                          const updated = [...bomLines];
                          updated[idx].allowancePct = Math.max(0, Number(e.target.value));
                          setBomLines(updated);
                        }}
                        className="col-span-2 px-2 py-1.5 border border-slate-200 rounded font-mono text-right"
                        title="Allowance / toleransi susut %"
                      />

                      <button
                        type="button"
                        onClick={() => setBomLines(bomLines.filter((_, i) => i !== idx))}
                        className="col-span-1 p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {(data.workcenters || []).filter((w) => w.isActive !== false).length > 0 && (
                <div className="pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-slate-700">
                      Operasi Routing / Workcenter (Opsional)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const activeWcs = (data.workcenters || []).filter(
                          (w) => w.isActive !== false
                        );
                        setBomOps([
                          ...bomOps,
                          {
                            sequence: (bomOps.length + 1) * 10,
                            name: '',
                            workcenterId: activeWcs[0]?.id || 0,
                            durationExpectedMin: 30,
                          },
                        ]);
                      }}
                      className="flex items-center gap-1 text-emerald-700 font-medium hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Operasi
                    </button>
                  </div>
                  {bomOps.length > 0 && (
                    <div className="space-y-2">
                      {bomOps.map((op, idx) => (
                        <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                          <input
                            type="number"
                            min={1}
                            value={op.sequence}
                            onChange={(e) => {
                              const next = [...bomOps];
                              next[idx].sequence = Number(e.target.value);
                              setBomOps(next);
                            }}
                            className="col-span-2 px-2 py-1.5 border border-slate-200 rounded font-mono text-right"
                            title="Urutan"
                          />
                          <input
                            type="text"
                            value={op.name}
                            placeholder="Nama Operasi..."
                            onChange={(e) => {
                              const next = [...bomOps];
                              next[idx].name = e.target.value;
                              setBomOps(next);
                            }}
                            className="col-span-4 px-2 py-1.5 border border-slate-200 rounded bg-white"
                          />
                          <select
                            value={op.workcenterId}
                            onChange={(e) => {
                              const next = [...bomOps];
                              next[idx].workcenterId = Number(e.target.value);
                              setBomOps(next);
                            }}
                            className="col-span-3 px-2 py-1.5 border border-slate-200 rounded bg-white"
                          >
                            {(data.workcenters || [])
                              .filter((w) => w.isActive !== false)
                              .map((wc) => (
                                <option key={wc.id} value={wc.id}>
                                  {wc.code}
                                </option>
                              ))}
                          </select>
                          <input
                            type="number"
                            min={1}
                            value={op.durationExpectedMin}
                            onChange={(e) => {
                              const next = [...bomOps];
                              next[idx].durationExpectedMin = Number(e.target.value);
                              setBomOps(next);
                            }}
                            className="col-span-2 px-2 py-1.5 border border-slate-200 rounded font-mono text-right"
                            title="Durasi (Menit)"
                          />
                          <button
                            type="button"
                            onClick={() => setBomOps(bomOps.filter((_, i) => i !== idx))}
                            className="col-span-1 p-1.5 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-50"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Formula BoM'}
                </button>
              </div>
            </form>
          )}

          {/* TODO(cleanup): dead modal — tidak ada pemicu new_product di src/, ditandai untuk dihapus nanti */}
          {modal.type === 'new_product' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleWrap(() =>
                  onSubmitProduct({
                    sku: prodSku,
                    name: prodName,
                    category: prodCategory,
                    ownership: prodOwnership,
                    ownerPartnerId: prodOwnerId ? Number(prodOwnerId) : null,
                    uom: prodUom,
                    unitCost: prodCost,
                    salePrice: prodSalePrice,
                    minStock: 0,
                    initialQty: prodInitQty,
                    initialLotNumber: prodInitLot,
                  })
                );
              }}
              className="space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">SKU</label>
                  <input
                    type="text"
                    required
                    value={prodSku}
                    onChange={(e) => setProdSku(e.target.value)}
                    placeholder="RM-FAC-TMW"
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Nama Bahan / Produk
                  </label>
                  <input
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="Ekstrak Temulawak Terstandar"
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Kategori</label>
                  <select
                    value={prodCategory}
                    onChange={(e) => setProdCategory(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                  >
                    <option value="raw_material">Bahan Baku Herbal</option>
                    <option value="packaging">Kemasan / Label</option>
                    <option value="finished_good">Produk Jadi Maklon</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Kepemilikan</label>
                  <select
                    value={prodOwnership}
                    onChange={(e) => setProdOwnership(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                  >
                    <option value="factory">Milik Pabrik</option>
                    <option value="client_consigned">Titipan Klien</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Satuan (UoM)</label>
                  <select
                    value={prodUom}
                    onChange={(e) => setProdUom(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                  >
                    <option value="kg">kg</option>
                    <option value="gram">gram</option>
                    <option value="liter">liter</option>
                    <option value="pcs">pcs</option>
                    <option value="botol">botol</option>
                    <option value="box">box</option>
                  </select>
                </div>
              </div>

              {prodOwnership === 'client_consigned' && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Klien Pemilik Bahan Titipan
                  </label>
                  <select
                    value={prodOwnerId}
                    onChange={(e) => setProdOwnerId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                  >
                    <option value="">Pilih Klien...</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Harga Beli / Unit (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={prodOwnership === 'client_consigned'}
                    value={prodOwnership === 'client_consigned' ? 0 : prodCost}
                    onChange={(e) => setProdCost(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Harga Jual (Jika Produk Jadi)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={prodSalePrice}
                    onChange={(e) => setProdSalePrice(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Stok Awal</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={prodInitQty}
                    onChange={(e) => setProdInitQty(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
              </div>

              {prodInitQty > 0 && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Nomor Lot Awal</label>
                  <input
                    type="text"
                    value={prodInitLot}
                    onChange={(e) => setProdInitLot(e.target.value)}
                    placeholder="LOT-2612-01"
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-50"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Produk / Bahan'}
                </button>
              </div>
            </form>
          )}

          {modal.type === 'add_lot' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleWrap(() =>
                  onSubmitLot({
                    productId: lotProdId,
                    lotNumber,
                    qtyOnHand: lotQty,
                    expiryDate: lotExpiry,
                  })
                );
              }}
              className="space-y-4 text-xs"
            >
              <div>
                <label className="block font-medium text-slate-700 mb-1">Produk / Bahan</label>
                <OdooMany2One<LookupProductItem>
                  entity="products"
                  source="inventory"
                  value={lotProdId > 0 ? lotProdId : null}
                  selectedLabel={(() => {
                    const p = data.products.find((item) => item.id === lotProdId);
                    return p
                      ? `${p.sku} — ${p.name} (${
                          p.ownership === 'client_consigned' ? 'Titipan Klien' : 'Pabrik'
                        })`
                      : undefined;
                  })()}
                  placeholder="Pilih Produk / Bahan..."
                  getLabel={(p) =>
                    `${p.sku} — ${p.name} (${
                      p.ownership === 'client_consigned' ? 'Titipan Klien' : 'Pabrik'
                    })`
                  }
                  getSublabel={(p) => p.uom || undefined}
                  onChange={(id) => setLotProdId(id ?? 0)}
                  inputClassName="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">No. Lot / Batch</label>
                  <input
                    type="text"
                    required
                    value={lotNumber}
                    onChange={(e) => setLotNumber(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Jumlah Masuk</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={lotQty}
                    onChange={(e) => setLotQty(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Kedaluwarsa</label>
                  <input
                    type="date"
                    required
                    value={lotExpiry}
                    onChange={(e) => setLotExpiry(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-50"
                >
                  {submitting ? 'Menyimpan...' : 'Catat Lot Masuk'}
                </button>
              </div>
            </form>
          )}

          {modal.type === 'receive_cmr' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleWrap(() =>
                  onSubmitReceiveCmr(modal.receiptId, {
                    lotNumber: cmrLot,
                    expiryDate: cmrExpiry,
                  })
                );
              }}
              className="space-y-4 text-xs"
            >
              <p className="text-slate-600 leading-relaxed">
                Pencatatan ini akan memasukkan bahan titipan klien ke lokasi{' '}
                <span className="font-mono font-medium text-slate-900">
                  WH/Stock/Client-Consigned
                </span>{' '}
                dan otomatis membuka status kesiapan produksi (MO) terkait.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Nomor Lot Bahan Klien
                  </label>
                  <input
                    type="text"
                    required
                    value={cmrLot}
                    onChange={(e) => setCmrLot(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Tanggal Kedaluwarsa
                  </label>
                  <input
                    type="date"
                    required
                    value={cmrExpiry}
                    onChange={(e) => setCmrExpiry(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium bg-indigo-700 text-white rounded-md hover:bg-indigo-800 disabled:opacity-50"
                >
                  {submitting ? 'Memproses...' : 'Konfirmasi Terima Bahan Klien'}
                </button>
              </div>
            </form>
          )}

          {modal.type === 'new_partner' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleWrap(() =>
                  onSubmitPartner({
                    name: pName,
                    partnerType: pType,
                    phone: pPhone,
                    email: pEmail,
                    city: pCity,
                    bpomRegPrefix: pBpom,
                    notes: pNotes,
                  })
                );
              }}
              className="space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Nama Mitra</label>
                  <input
                    type="text"
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="PT Jamu Sehat Bersama"
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tipe Mitra</label>
                  <select
                    value={pType}
                    onChange={(e) => setPType(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                  >
                    <option value="client">Klien Maklon</option>
                    <option value="supplier">Supplier Bahan</option>
                    <option value="both">Klien & Supplier</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Telepon</label>
                  <input
                    type="text"
                    value={pPhone}
                    onChange={(e) => setPPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={pEmail}
                    onChange={(e) => setPEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Kota</label>
                  <input
                    type="text"
                    value={pCity}
                    onChange={(e) => setPCity(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Prefix Registrasi BPOM (Opsional)
                </label>
                <input
                  type="text"
                  value={pBpom}
                  onChange={(e) => setPBpom(e.target.value)}
                  placeholder="TR253"
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Catatan</label>
                <textarea
                  rows={2}
                  value={pNotes}
                  onChange={(e) => setPNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-50"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Mitra'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
