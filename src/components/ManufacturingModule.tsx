import { useState } from 'react';
import { ErpWorkspace, ModuleKey } from '../types/erp';
import { formatQty, MO_MATERIAL_LABEL, MO_STAGE_LABEL } from '../lib/format';

interface ManufacturingModuleProps {
  data: ErpWorkspace;
  busyId: string | null;
  onAdvanceStage: (moId: number, nextStage: string, qcNotes?: string) => Promise<void>;
  onNavigate: (mod: ModuleKey) => void;
}

const STAGES = [
  { key: 'material_check', label: '1. Cek Bahan' },
  { key: 'weighing_mixing', label: '2. Timbang & Ekstraksi' },
  { key: 'filling_packaging', label: '3. Filling & Kemas' },
  { key: 'qc_passed', label: '4. Lolos QC' },
  { key: 'done', label: '5. Selesai Batch' },
];

export function ManufacturingModule({
  data,
  busyId,
  onAdvanceStage,
  onNavigate,
}: ManufacturingModuleProps) {
  const [selectedId, setSelectedId] = useState<number | null>(
    data.manufacturingOrders[0]?.id ?? null
  );
  const [qcNoteInput, setQcNoteInput] = useState('');

  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const soMap = new Map(data.salesOrders.map((s) => [s.id, s]));

  const selectedMo =
    data.manufacturingOrders.find((m) => m.id === selectedId) ||
    data.manufacturingOrders[0] ||
    null;

  const moves = selectedMo
    ? data.moMaterialMoves.filter((mv) => mv.moId === selectedMo.id)
    : [];

  const linkedPos = selectedMo
    ? data.purchaseOrders.filter((p) => p.sourceMoId === selectedMo.id)
    : [];

  const linkedCmrs = selectedMo
    ? data.clientMaterialReceipts.filter((c) => c.sourceMoId === selectedMo.id)
    : [];

  const getNextStage = (stage: string): string | null => {
    const idx = STAGES.findIndex((s) => s.key === stage);
    if (idx === -1 || idx >= STAGES.length - 1) return null;
    return STAGES[idx + 1].key;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: MO List */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden self-start">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h3 className="text-xs font-semibold text-slate-700">
            Daftar Manufacturing Order ({data.manufacturingOrders.length})
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {data.manufacturingOrders.map((mo) => {
            const prod = productMap.get(mo.productId);
            const client = partnerMap.get(mo.clientId);
            const isActive = selectedMo?.id === mo.id;
            const stageInfo = MO_STAGE_LABEL[mo.stage] || { label: mo.stage, tone: '' };
            const matInfo = MO_MATERIAL_LABEL[mo.materialStatus] || {
              label: mo.materialStatus,
              tone: '',
            };

            return (
              <button
                key={mo.id}
                onClick={() => {
                  setSelectedId(mo.id);
                  setQcNoteInput(mo.qcNotes || '');
                }}
                className={`w-full text-left px-4 py-3.5 transition-colors ${
                  isActive ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-slate-900">{mo.moNumber}</span>
                  <span className={`font-medium ${stageInfo.tone}`}>{stageInfo.label}</span>
                </div>
                <p className="text-sm font-medium text-slate-900 mt-1 truncate">{prod?.name}</p>
                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                  <span>{client?.name}</span>
                  <span>·</span>
                  <span className="font-mono tabular-nums">
                    {formatQty(mo.qtyToProduce)} {prod?.uom}
                  </span>
                </div>
                <div className={`mt-1 text-[11px] font-medium ${matInfo.tone}`}>
                  {matInfo.label}
                </div>
              </button>
            );
          })}

          {data.manufacturingOrders.length === 0 && (
            <div className="p-6 text-center text-xs text-slate-500">
              Belum ada perintah produksi. Konfirmasi Sales Order untuk membuat MO otomatis.
            </div>
          )}
        </div>
      </div>

      {/* Right: MO Detail Console */}
      <div className="lg:col-span-8">
        {selectedMo ? (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {/* Header */}
            <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-slate-900">
                    {selectedMo.moNumber}
                  </span>
                  <span>·</span>
                  <span>Lot Batch:</span>
                  <span className="font-mono text-slate-800 font-medium">
                    {selectedMo.batchLotNumber}
                  </span>
                  {selectedMo.salesOrderId && (
                    <>
                      <span>·</span>
                      <span className="font-mono">
                        Ref: {soMap.get(selectedMo.salesOrderId)?.orderNumber}
                      </span>
                    </>
                  )}
                </div>
                <h2 className="text-lg font-semibold text-slate-900 mt-1">
                  {productMap.get(selectedMo.productId)?.name} —{' '}
                  <span className="font-mono tabular-nums">
                    {formatQty(selectedMo.qtyToProduce)}{' '}
                    {productMap.get(selectedMo.productId)?.uom}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Klien: {partnerMap.get(selectedMo.clientId)?.name} · Jadwal:{' '}
                  {selectedMo.scheduledDate}
                </p>
              </div>

              {(() => {
                const next = getNextStage(selectedMo.stage);
                if (!next) {
                  return (
                    <span className="text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                      Batch Selesai & Masuk Gudang Jadi
                    </span>
                  );
                }
                const nextLabel = STAGES.find((s) => s.key === next)?.label || next;
                const blockedByMaterial =
                  selectedMo.stage === 'material_check' && selectedMo.materialStatus !== 'ready';
                const isBusy = busyId === `advance-mo-${selectedMo.id}`;

                return (
                  <button
                    disabled={isBusy || blockedByMaterial}
                    onClick={() =>
                      onAdvanceStage(
                        selectedMo.id,
                        next,
                        qcNoteInput || selectedMo.qcNotes || undefined
                      )
                    }
                    className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                  >
                    {isBusy ? 'Memproses...' : `Lanjut ke ${nextLabel}`}
                  </button>
                );
              })()}
            </div>

            {/* Stage Progress Strip */}
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-5 gap-2">
              {STAGES.map((st) => {
                const currentIdx = STAGES.findIndex((s) => s.key === selectedMo.stage);
                const idx = STAGES.findIndex((s) => s.key === st.key);
                const isDone = idx < currentIdx || selectedMo.stage === 'done';
                const isCurrent = st.key === selectedMo.stage && selectedMo.stage !== 'done';

                return (
                  <div
                    key={st.key}
                    className={`px-2.5 py-1.5 rounded text-[11px] font-medium border ${
                      isCurrent
                        ? 'border-emerald-700 bg-white text-emerald-800'
                        : isDone
                          ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700'
                          : 'border-slate-200 bg-white text-slate-400'
                    }`}
                  >
                    {st.label}
                  </div>
                );
              })}
            </div>

            {/* Warning Banner if Waiting Material */}
            {selectedMo.stage === 'material_check' && selectedMo.materialStatus !== 'ready' && (
              <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-amber-900">
                  <span className="font-semibold">Produksi menunggu kelengkapan bahan:</span>{' '}
                  {MO_MATERIAL_LABEL[selectedMo.materialStatus]?.label}.{' '}
                  {linkedPos.length > 0 && `(${linkedPos.length} PO supplier) `}
                  {linkedCmrs.length > 0 && `(${linkedCmrs.length} kiriman bahan titipan klien)`}
                </div>
                <button
                  onClick={() => onNavigate('procurement')}
                  className="px-3 py-1.5 text-xs font-medium bg-amber-800 text-white rounded-md hover:bg-amber-900 whitespace-nowrap shrink-0"
                >
                  Proses di Pembelian & Titipan →
                </button>
              </div>
            )}

            {/* Material Moves Table */}
            <div className="p-5">
              <h3 className="text-xs font-semibold text-slate-700 mb-3">
                Komponen Bahan Baku & Kemasan (Pabrik vs Titipan Klien)
              </h3>
              <div className="border border-slate-200 rounded-md overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                      <th className="py-2 px-3">Komponen Bahan</th>
                      <th className="py-2 px-3">Sumber Bahan</th>
                      <th className="py-2 px-3 text-right">Dibutuhkan</th>
                      <th className="py-2 px-3 text-right">Tersedia</th>
                      <th className="py-2 px-3 text-right">Terkonsumsi</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {moves.map((mv) => {
                      const comp = productMap.get(mv.componentId);
                      const isClient = mv.supplySource === 'client_provided';
                      const statusMap: Record<string, { label: string; tone: string }> = {
                        ready: { label: 'Siap / Terbooking', tone: 'text-emerald-700' },
                        consumed: { label: 'Sudah Dipakai', tone: 'text-slate-700' },
                        shortage_po: { label: 'Kurang — Auto PO Dibuat', tone: 'text-amber-700' },
                        shortage_client: {
                          label: 'Kurang — Menunggu Klien',
                          tone: 'text-rose-700',
                        },
                      };
                      const st = statusMap[mv.status] || { label: mv.status, tone: 'text-slate-600' };

                      return (
                        <tr key={mv.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-slate-900">{comp?.name}</div>
                            <div className="text-[11px] font-mono text-slate-400">{comp?.sku}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`font-medium ${
                                isClient ? 'text-indigo-700' : 'text-slate-700'
                              }`}
                            >
                              {isClient ? 'Titipan Klien' : 'Stok Pabrik'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                            {formatQty(mv.qtyRequired)} {comp?.uom}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                            {formatQty(mv.qtyAvailable)} {comp?.uom}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                            {formatQty(mv.qtyConsumed)} {comp?.uom}
                          </td>
                          <td className={`py-2.5 px-3 font-medium ${st.tone}`}>{st.label}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* QC Notes */}
              <div className="mt-5 pt-4 border-t border-slate-100">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Catatan Quality Control (CPOBAB / Organoleptik / Uji Mikrobiologi)
                </label>
                <textarea
                  rows={2}
                  value={qcNoteInput || selectedMo.qcNotes || ''}
                  onChange={(e) => setQcNoteInput(e.target.value)}
                  placeholder="Catat hasil uji kadar air, bobot rata-rata kapsul, atau pemeriksaan segel botol..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-xs text-slate-500">
            Pilih salah satu Manufacturing Order untuk melihat detail batch dan konsumsi bahan.
          </div>
        )}
      </div>
    </div>
  );
}
