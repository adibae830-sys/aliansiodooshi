import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  Factory,
  FileText,
  GripVertical,
  HelpCircle,
  MessageSquare,
  Paperclip,
  Receipt,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ErpWorkspace, SalesOrder } from '../../types/erp';
import { formatIDR, formatQty } from '../../lib/format';
import { OdooAppKey } from './OdooAppSwitcher';

export interface SalesOrderPayload {
  clientId: number;
  bomId: number;
  qtyOrdered: number;
  unitPrice: number;
  dpPercent: number;
  commitmentDate: string;
  notes?: string;
}

interface ColumnVisibility {
  product: boolean;
  variant: boolean;
  leadTime: boolean;
  margin: boolean;
  marginPct: boolean;
  tax: boolean;
  unitCost: boolean;
  subtotalExcl: boolean;
  subtotalIncl: boolean;
}

interface ExtraLine {
  id: string;
  kind: 'section' | 'note' | 'item';
  label: string;
  qty: number;
  unitPrice: number;
}

interface ChatterEntry {
  id: string;
  author: string;
  time: string;
  body: string;
  kind: 'system' | 'message' | 'note';
}

interface OdooSalesFormSheetProps {
  data: ErpWorkspace;
  selectedSo: SalesOrder | null;
  isNew: boolean;
  busyId: string | null;
  onSaveNewSo: (payload: SalesOrderPayload, confirmAfter?: boolean) => Promise<number | void>;
  onUpdateDraftSo: (soId: number, payload: SalesOrderPayload) => Promise<void>;
  onConfirmSo: (soId: number) => Promise<void>;
  onCancelSo: (soId: number) => Promise<void>;
  onDeliverSo: (soId: number) => Promise<void>;
  onJumpToMo: (moId: number) => void;
  onJumpToApp: (app: OdooAppKey) => void;
}

const COLUMN_STORAGE_KEY = 'herbamaklon_so_detail_columns_v1';

const DEFAULT_COLUMNS: ColumnVisibility = {
  product: false,
  variant: false,
  leadTime: false,
  margin: false,
  marginPct: false,
  tax: true,
  unitCost: false,
  subtotalExcl: false,
  subtotalIncl: false,
};

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function loadSavedColumns(): ColumnVisibility {
  try {
    const raw = localStorage.getItem(COLUMN_STORAGE_KEY);
    if (!raw) return DEFAULT_COLUMNS;
    return { ...DEFAULT_COLUMNS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_COLUMNS;
  }
}

export function OdooSalesFormSheet({
  data,
  selectedSo,
  isNew,
  busyId,
  onSaveNewSo,
  onUpdateDraftSo,
  onConfirmSo,
  onCancelSo,
  onDeliverSo,
  onJumpToMo,
  onJumpToApp,
}: OdooSalesFormSheetProps) {
  const clients = data.partners.filter(
    (p) => p.partnerType === 'client' || p.partnerType === 'both'
  );
  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const bomMap = new Map(data.boms.map((b) => [b.id, b]));
  const moBySo = new Map(
    data.manufacturingOrders
      .filter((m) => m.salesOrderId !== null)
      .map((m) => [m.salesOrderId!, m])
  );

  const defaultClient = clients[0];
  const defaultBom = data.boms[0];
  const defaultProduct = defaultBom ? productMap.get(defaultBom.productId) : undefined;

  // Editable quotation fields
  const [clientId, setClientId] = useState<number>(
    selectedSo?.clientId || defaultClient?.id || 0
  );
  const [bomId, setBomId] = useState<number>(selectedSo?.bomId || defaultBom?.id || 0);
  const [qtyOrdered, setQtyOrdered] = useState<number>(
    selectedSo ? Number(selectedSo.qtyOrdered) : Number(defaultBom?.batchSize || 1000)
  );
  const [unitPrice, setUnitPrice] = useState<number>(
    selectedSo ? selectedSo.unitPrice : defaultProduct?.salePrice || 45000
  );
  const [dpPercent, setDpPercent] = useState<number>(
    selectedSo?.dpPercent ?? data.appSettings?.defaultDpPercent ?? 50
  );
  const [commitmentDate, setCommitmentDate] = useState<string>(
    selectedSo?.commitmentDate || addDaysIso(data.appSettings?.defaultLeadDays ?? 14)
  );
  const [expiryDate, setExpiryDate] = useState<string>(addDaysIso(30));
  const [paymentTerm, setPaymentTerm] = useState<string>('DP 50% + Pelunasan');
  const [notes, setNotes] = useState<string>(selectedSo?.notes || '');
  const [taxRate, setTaxRate] = useState<number>(data.appSettings?.defaultTaxRate ?? 11);
  const [taxMode, setTaxMode] = useState<'excl' | 'incl'>('excl');
  const [quotationSent, setQuotationSent] = useState<boolean>(false);

  // Notebook & Popovers
  const [activeTab, setActiveTab] = useState<'order_lines' | 'other_info'>('order_lines');
  const [cols, setCols] = useState<ColumnVisibility>(loadSavedColumns);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Additional inline sections / notes / fee lines
  const [extraLines, setExtraLines] = useState<ExtraLine[]>([]);

  // Info Lainnya settings (matching screenshot 2)
  const [onlineSignature, setOnlineSignature] = useState(true);
  const [fiscalPosition, setFiscalPosition] = useState('Reguler PKP (PPN 11%)');
  const [paymentMethod, setPaymentMethod] = useState('Transfer Bank / VA');
  const [sourceDoc, setSourceDoc] = useState('');
  const [campaign, setCampaign] = useState('');
  const [media, setMedia] = useState('');
  const [utmSource, setUtmSource] = useState('');
  const [salesTeam, setSalesTeam] = useState('Penjualan Maklon B2B');
  const [clientRef, setClientRef] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [incoterm, setIncoterm] = useState('');
  const [incotermLoc, setIncotermLoc] = useState('Cikarang, Jawa Barat');
  const [shippingPolicy, setShippingPolicy] = useState(
    'Secepatnya, dengan pesanan yang tertunda'
  );

  // Chatter composer
  const [chatterMode, setChatterMode] = useState<'closed' | 'message' | 'note'>('closed');
  const [chatterInput, setChatterInput] = useState('');
  const [customLogs, setCustomLogs] = useState<ChatterEntry[]>([]);

  const colMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (colMenuRef.current && !colMenuRef.current.contains(e.target as Node)) {
        setColMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Re-sync state when selectedSo or isNew changes
  useEffect(() => {
    if (isNew) {
      setClientId(defaultClient?.id || 0);
      setBomId(defaultBom?.id || 0);
      setQtyOrdered(Number(defaultBom?.batchSize || 1000));
      setUnitPrice(defaultProduct?.salePrice || 45000);
      setDpPercent(data.appSettings?.defaultDpPercent ?? 50);
      setCommitmentDate(addDaysIso(data.appSettings?.defaultLeadDays ?? 14));
      setTaxRate(data.appSettings?.defaultTaxRate ?? 11);
      setExpiryDate(addDaysIso(30));
      setNotes('');
      setExtraLines([]);
      setQuotationSent(false);
      setCustomLogs([]);
    } else if (selectedSo) {
      setClientId(selectedSo.clientId);
      setBomId(selectedSo.bomId);
      setQtyOrdered(Number(selectedSo.qtyOrdered));
      setUnitPrice(selectedSo.unitPrice);
      setDpPercent(selectedSo.dpPercent);
      setCommitmentDate(selectedSo.commitmentDate);
      setNotes(selectedSo.notes || '');
      setExtraLines([]);
      setQuotationSent(false);
    }
  }, [
    isNew,
    selectedSo?.id,
    selectedSo?.clientId,
    selectedSo?.bomId,
    selectedSo?.qtyOrdered,
    selectedSo?.unitPrice,
    selectedSo?.dpPercent,
    selectedSo?.commitmentDate,
    selectedSo?.notes,
    defaultClient?.id,
    defaultBom?.id,
    defaultBom?.batchSize,
    defaultProduct?.salePrice,
  ]);

  const toggleCol = (key: keyof ColumnVisibility) => {
    setCols((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(COLUMN_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const handleBomChange = (nextBomId: number) => {
    setBomId(nextBomId);
    const chosenBom = bomMap.get(nextBomId);
    if (chosenBom) {
      const prod = productMap.get(chosenBom.productId);
      if (prod && prod.salePrice > 0) setUnitPrice(prod.salePrice);
      if (isNew) setQtyOrdered(Number(chosenBom.batchSize));
      if (chosenBom.clientId && isNew) setClientId(chosenBom.clientId);
    }
  };

  const activeBom = bomMap.get(bomId);
  const activeProduct = activeBom ? productMap.get(activeBom.productId) : undefined;
  const activeClient = partnerMap.get(clientId);
  const isEditable = isNew || selectedSo?.state === 'draft';

  // Compute unit cost from BoM lines (factory components + maklon fee)
  const bomUnitCost = (() => {
    if (!activeBom) return 0;
    const batch = Math.max(1, Number(activeBom.batchSize));
    const lines = data.bomLines.filter((l) => l.bomId === activeBom.id);
    const matCostPerBatch = lines.reduce((sum, l) => {
      if (l.supplySource === 'client_provided') return sum;
      const comp = productMap.get(l.componentId);
      return sum + Number(l.qtyPerBatch) * (comp?.unitCost || 0);
    }, 0);
    return Math.round(matCostPerBatch / batch + activeBom.maklonFeePerUnit);
  })();

  const extraItemsTotal = extraLines
    .filter((l) => l.kind === 'item')
    .reduce((sum, l) => sum + Math.round(l.qty * l.unitPrice), 0);

  const rawMainTotal = Math.round(qtyOrdered * unitPrice);
  const untaxedMain =
    taxMode === 'incl' && taxRate > 0
      ? Math.round(rawMainTotal / (1 + taxRate / 100))
      : rawMainTotal;
  const untaxedAmount = untaxedMain + extraItemsTotal;
  const taxAmount = Math.round((untaxedAmount * taxRate) / 100);
  const grandTotal = untaxedAmount + taxAmount;
  const dpNominal = Math.round((grandTotal * dpPercent) / 100);

  const totalCost = Math.round(qtyOrdered * bomUnitCost);
  const marginValue = Math.max(0, untaxedAmount - totalCost);
  const marginPct =
    untaxedAmount > 0 ? Math.round((marginValue / untaxedAmount) * 100) : 0;

  const isDirty =
    !!selectedSo &&
    selectedSo.state === 'draft' &&
    (clientId !== selectedSo.clientId ||
      bomId !== selectedSo.bomId ||
      qtyOrdered !== Number(selectedSo.qtyOrdered) ||
      unitPrice !== selectedSo.unitPrice ||
      dpPercent !== selectedSo.dpPercent ||
      commitmentDate !== selectedSo.commitmentDate ||
      notes !== (selectedSo.notes || ''));

  const buildPayload = (): SalesOrderPayload => ({
    clientId,
    bomId,
    qtyOrdered,
    unitPrice,
    dpPercent,
    commitmentDate,
    notes: notes || undefined,
  });

  const handleSave = async () => {
    if (!clientId || !bomId) return;
    if (isNew) {
      await onSaveNewSo(buildPayload(), false);
    } else if (selectedSo && isDirty) {
      await onUpdateDraftSo(selectedSo.id, buildPayload());
    }
  };

  const handleConfirm = async () => {
    if (isNew) {
      await onSaveNewSo(buildPayload(), true);
      return;
    }
    if (selectedSo) {
      if (isDirty) {
        await onUpdateDraftSo(selectedSo.id, buildPayload());
      }
      await onConfirmSo(selectedSo.id);
    }
  };

  const handleDownloadSummary = () => {
    const docNum = isNew ? 'PENAWARAN-BARU' : selectedSo?.orderNumber || 'SO';
    const text = [
      `PENAWARAN MAKLON HERBAL - ${docNum}`,
      `Pelanggan: ${activeClient?.name || '-'}`,
      `Produk: ${activeProduct?.name || '-'} (${activeBom?.code || '-'})`,
      `Kuantitas: ${formatQty(qtyOrdered)} ${activeProduct?.uom || 'unit'}`,
      `Harga Satuan: ${formatIDR(unitPrice)}`,
      `Subtotal Sebelum Pajak: ${formatIDR(untaxedAmount)}`,
      `PPN (${taxRate}%): ${formatIDR(taxAmount)}`,
      `Total: ${formatIDR(grandTotal)}`,
      `Uang Muka (${dpPercent}%): ${formatIDR(dpNominal)}`,
      `Tanggal Pengiriman: ${commitmentDate}`,
      `Catatan: ${notes || '-'}`,
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${docNum}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const addExtraRow = (kind: 'section' | 'note' | 'item') => {
    setExtraLines((prev) => [
      ...prev,
      {
        id: `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind,
        label:
          kind === 'section'
            ? 'Formulasi & Pengemasan Maklon'
            : kind === 'note'
              ? 'Catatan: Termasuk sertifikasi uji stabilitas & CPOTB'
              : 'Biaya Registrasi / Jasa Tambahan',
        qty: 1,
        unitPrice: 0,
      },
    ]);
  };

  const submitChatter = () => {
    if (!chatterInput.trim() || chatterMode === 'closed') return;
    const author =
      data.user.displayName || data.user.email.split('@')[0] || 'Sales Maklon';
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}.${String(now.getMinutes()).padStart(2, '0')}`;
    setCustomLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        author,
        time: hhmm,
        body: chatterInput.trim(),
        kind: chatterMode,
      },
      ...prev,
    ]);
    setChatterInput('');
    setChatterMode('closed');
  };

  const linkedMo = selectedSo ? moBySo.get(selectedSo.id) : undefined;
  const linkedInvs = selectedSo
    ? data.invoices.filter((i) => i.salesOrderId === selectedSo.id)
    : [];

  // Odoo Statusbar stages
  const currentStageKey = (() => {
    if (isNew) return 'draft';
    if (!selectedSo) return 'draft';
    if (selectedSo.state === 'cancelled') return 'cancelled';
    if (selectedSo.state === 'draft') return quotationSent ? 'sent' : 'draft';
    if (selectedSo.state === 'in_production') return 'in_production';
    if (selectedSo.state === 'ready') return 'ready';
    return 'delivered';
  })();

  const statusSteps = [
    { key: 'draft', label: 'Penawaran' },
    { key: 'sent', label: 'Penawaran Terkirim' },
    { key: 'in_production', label: 'Order Penjualan' },
    { key: 'ready', label: 'Siap Kirim' },
    { key: 'delivered', label: 'Terkirim' },
  ];

  // Auto-generated chatter entries
  const systemEntries: ChatterEntry[] = [];
  const authorName =
    data.user.displayName || data.user.email.split('@')[0] || 'Sales Maklon';
  if (!isNew && selectedSo) {
    if (linkedInvs.length > 0) {
      linkedInvs.forEach((inv) => {
        systemEntries.push({
          id: `inv-${inv.id}`,
          author: authorName,
          time: selectedSo.orderDate,
          body: `Faktur ${inv.invoiceNumber} (${formatIDR(inv.amount)}) dibuat — ${inv.state === 'paid' ? 'Lunas' : 'Menunggu Pembayaran'}`,
          kind: 'system',
        });
      });
    }
    if (linkedMo) {
      systemEntries.push({
        id: `mo-${linkedMo.id}`,
        author: authorName,
        time: selectedSo.orderDate,
        body: `Manufacturing Order ${linkedMo.moNumber} (Lot ${linkedMo.batchLotNumber}) otomatis dipicu`,
        kind: 'system',
      });
    }
    if (quotationSent) {
      systemEntries.push({
        id: 'sent',
        author: authorName,
        time: 'Baru saja',
        body: `Penawaran ${selectedSo.orderNumber} dikirim ke ${activeClient?.name}`,
        kind: 'system',
      });
    }
    systemEntries.push({
      id: 'created',
      author: authorName,
      time: selectedSo.orderDate,
      body: 'Order Penjualan dibuat',
      kind: 'system',
    });
  }

  const columnToggleOptions: Array<{ key: keyof ColumnVisibility; label: string }> = [
    { key: 'product', label: 'Produk' },
    { key: 'variant', label: 'Varian Produk' },
    { key: 'leadTime', label: 'Lama Waktu' },
    { key: 'margin', label: 'Margin' },
    { key: 'marginPct', label: 'Margin (%)' },
    { key: 'tax', label: 'Pajak' },
    { key: 'unitCost', label: 'Biaya Satuan' },
    { key: 'subtotalExcl', label: 'Tidak Termasuk Pajak' },
    { key: 'subtotalIncl', label: 'Termasuk Pajak' },
  ];

  const userInitial = (authorName || 'A').charAt(0).toUpperCase();

  return (
    <div className="max-w-6xl mx-auto space-y-3">
      {/* Action Buttons & Odoo Statusbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {isEditable && (
            <>
              {(isNew || isDirty) && (
                <button
                  disabled={busyId === 'save-so'}
                  onClick={handleSave}
                  className="px-3.5 py-1.5 text-xs font-semibold bg-[#714B67] hover:bg-[#5d3d54] text-white rounded disabled:opacity-50 whitespace-nowrap"
                >
                  {busyId === 'save-so' ? 'Menyimpan...' : 'Simpan'}
                </button>
              )}

              <button
                onClick={() => {
                  setQuotationSent(true);
                }}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded whitespace-nowrap transition-colors ${
                  !isNew && !isDirty
                    ? 'bg-[#714B67] hover:bg-[#5d3d54] text-white'
                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Kirim
              </button>

              <button
                onClick={handleDownloadSummary}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded whitespace-nowrap"
              >
                Unduh
              </button>

              <button
                disabled={
                  busyId === 'save-so' ||
                  (selectedSo ? busyId === `confirm-so-${selectedSo.id}` : false)
                }
                onClick={handleConfirm}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-800 hover:border-[#714B67] hover:text-[#714B67] rounded disabled:opacity-50 whitespace-nowrap"
              >
                {busyId?.startsWith('confirm-so') ? 'Memproses...' : 'Konfirmasi'}
              </button>

              <button
                onClick={() => setPreviewOpen((p) => !p)}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded whitespace-nowrap"
              >
                Pratinjau
              </button>

              {selectedSo && (
                <button
                  disabled={busyId === `cancel-so-${selectedSo.id}`}
                  onClick={() => onCancelSo(selectedSo.id)}
                  className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 rounded whitespace-nowrap"
                >
                  Batal
                </button>
              )}
            </>
          )}

          {!isNew && selectedSo?.state === 'ready' && (
            <button
              disabled={busyId === `deliver-so-${selectedSo.id}`}
              onClick={() => onDeliverSo(selectedSo.id)}
              className="px-3.5 py-1.5 text-xs font-semibold bg-[#017E84] hover:bg-[#01666b] text-white rounded disabled:opacity-50 whitespace-nowrap"
            >
              {busyId === `deliver-so-${selectedSo.id}`
                ? 'Mengirim...'
                : 'Kirim Barang & Buat Faktur Pelunasan'}
            </button>
          )}

          {!isNew && !isEditable && (
            <>
              <button
                onClick={handleDownloadSummary}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded whitespace-nowrap"
              >
                Unduh
              </button>
              <button
                onClick={() => setPreviewOpen((p) => !p)}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded whitespace-nowrap"
              >
                Pratinjau
              </button>
            </>
          )}
        </div>

        {/* Odoo Statusbar */}
        <div className="flex items-center border border-slate-300 bg-white rounded overflow-hidden">
          {selectedSo?.state === 'cancelled' ? (
            <div className="px-3.5 py-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50">
              Dibatalkan
            </div>
          ) : (
            statusSteps.map((st, idx) => {
              const isCurrent = currentStageKey === st.key;
              return (
                <div
                  key={st.key}
                  className={`px-3 py-1.5 text-[11px] whitespace-nowrap ${
                    idx > 0 ? 'border-l border-slate-200' : ''
                  } ${
                    isCurrent
                      ? 'bg-[#714B67]/10 text-[#714B67] font-semibold'
                      : 'text-slate-500 bg-white font-medium'
                  }`}
                >
                  {st.label}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Inline Client Quotation Preview Banner if Pratinjau clicked */}
      {previewOpen && (
        <div className="bg-[#E6F2F3] border border-[#017E84]/40 rounded p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <span className="font-semibold text-[#017E84]">Pratinjau Portal Pelanggan:</span>{' '}
            <span className="text-slate-800">
              {activeClient?.name} — {activeProduct?.name} ({formatQty(qtyOrdered)}{' '}
              {activeProduct?.uom}) · Total {formatIDR(grandTotal)} · Tanda tangan online{' '}
              {onlineSignature ? 'Aktif' : 'Nonaktif'}
            </span>
          </div>
          <button
            onClick={() => setPreviewOpen(false)}
            className="text-slate-500 hover:text-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main White Odoo Form Sheet */}
      <div className="bg-white border border-slate-300 rounded shadow-xs">
        {/* Smart Buttons Bar (when MO or Invoices exist) */}
        {(!isNew && (linkedMo || linkedInvs.length > 0)) && (
          <div className="border-b border-slate-200 px-6 py-2 flex justify-end gap-2 bg-slate-50/50 rounded-t">
            {linkedMo && (
              <button
                onClick={() => onJumpToMo(linkedMo.id)}
                className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded flex items-center gap-2 text-xs"
              >
                <Factory className="w-4 h-4 text-[#714B67]" />
                <div className="text-left">
                  <div className="font-mono font-semibold text-slate-900 leading-none">
                    1
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Manufaktur</div>
                </div>
              </button>
            )}
            <button
              onClick={() => onJumpToApp('invoicing')}
              className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded flex items-center gap-2 text-xs"
            >
              <Receipt className="w-4 h-4 text-[#017E84]" />
              <div className="text-left">
                <div className="font-mono font-semibold text-slate-900 leading-none">
                  {linkedInvs.length}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">Faktur</div>
              </div>
            </button>
          </div>
        )}

        <div className="p-6 sm:p-8">
          {/* Document Number / Title */}
          <h2 className="text-2xl font-bold tracking-tight font-mono text-slate-900">
            {isNew ? 'Baru' : selectedSo?.orderNumber}
          </h2>

          {/* 2-Column Main Header Fields (matching screenshot 1 & 2) */}
          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-2.5 text-xs">
            {/* Left Column */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="font-semibold text-slate-800">Pelanggan</label>
                <div className="col-span-2">
                  {isEditable ? (
                    <select
                      value={clientId}
                      onChange={(e) => setClientId(Number(e.target.value))}
                      className="w-full py-1 border-b border-slate-300 focus:border-[#714B67] focus:outline-none bg-transparent font-medium text-slate-900"
                    >
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="font-medium text-[#017E84]">
                      {activeClient?.name}
                    </span>
                  )}
                </div>
              </div>

              {activeClient?.bpomRegPrefix && (
                <div className="grid grid-cols-3 items-center gap-2">
                  <span className="font-semibold text-slate-600">Prefix BPOM</span>
                  <span className="col-span-2 font-mono text-slate-700">
                    {activeClient.bpomRegPrefix}
                  </span>
                </div>
              )}
            </div>

            {/* Right Column */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                  Kedaluwarsa
                  <HelpCircle className="w-3 h-3 text-[#017E84]" />
                </label>
                <div className="col-span-2">
                  {isEditable ? (
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="py-1 border-b border-slate-300 focus:border-[#714B67] focus:outline-none font-mono text-slate-800 bg-transparent"
                    />
                  ) : (
                    <span className="font-mono text-slate-800">{expiryDate}</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 items-center gap-2">
                <label className="font-semibold text-slate-800">Termin Pembayaran</label>
                <div className="col-span-2">
                  {isEditable ? (
                    <select
                      value={paymentTerm}
                      onChange={(e) => setPaymentTerm(e.target.value)}
                      className="w-full py-1 border-b border-slate-300 focus:border-[#714B67] focus:outline-none bg-transparent text-slate-700"
                    >
                      <option value="DP 50% + Pelunasan">DP 50% + Pelunasan</option>
                      <option value="Langsung">Langsung</option>
                      <option value="Net 14 Hari">Net 14 Hari</option>
                      <option value="Net 30 Hari">Net 30 Hari</option>
                    </select>
                  ) : (
                    <span className="text-slate-600">{paymentTerm}</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 items-center gap-2">
                <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                  Tanggal Pengiriman
                  <HelpCircle className="w-3 h-3 text-[#017E84]" />
                </label>
                <div className="col-span-2">
                  {isEditable ? (
                    <input
                      type="date"
                      value={commitmentDate}
                      onChange={(e) => setCommitmentDate(e.target.value)}
                      className="py-1 border-b border-slate-300 focus:border-[#714B67] focus:outline-none font-mono text-slate-800 bg-transparent"
                    />
                  ) : (
                    <span className="font-mono text-slate-600">{commitmentDate}</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Notebook Tabs + Tax Mode Switcher */}
          <div className="mt-7 flex flex-wrap items-end justify-between border-b border-slate-200 gap-2">
            <div className="flex items-center gap-1 text-xs">
              <button
                onClick={() => setActiveTab('order_lines')}
                className={`px-4 py-2 rounded-t transition-colors ${
                  activeTab === 'order_lines'
                    ? 'bg-white border-t-2 border-t-[#714B67] border-x border-slate-200 -mb-px text-slate-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Detail Order
              </button>
              <button
                onClick={() => setActiveTab('other_info')}
                className={`px-4 py-2 rounded-t transition-colors ${
                  activeTab === 'other_info'
                    ? 'bg-white border-t-2 border-t-[#714B67] border-x border-slate-200 -mb-px text-slate-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Info Lainnya
              </button>
            </div>

            {activeTab === 'order_lines' && (
              <div className="flex items-center border border-slate-300 rounded overflow-hidden mb-1.5 text-[11px]">
                <button
                  onClick={() => setTaxMode('excl')}
                  className={`px-2.5 py-1 transition-colors whitespace-nowrap ${
                    taxMode === 'excl'
                      ? 'bg-[#E6F2F3] text-[#017E84] font-semibold'
                      : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Tidak Termasuk Pajak
                </button>
                <button
                  onClick={() => setTaxMode('incl')}
                  className={`px-2.5 py-1 border-l border-slate-300 transition-colors whitespace-nowrap ${
                    taxMode === 'incl'
                      ? 'bg-[#E6F2F3] text-[#017E84] font-semibold'
                      : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Termasuk Pajak
                </button>
              </div>
            )}
          </div>

          {/* TAB 1: DETAIL ORDER */}
          {activeTab === 'order_lines' && (
            <div className="pt-2">
              <div className="overflow-x-auto relative">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-700 font-semibold">
                      <th className="py-2.5 w-6" />
                      {cols.product && <th className="py-2.5 pr-3">Produk</th>}
                      <th className="py-2.5 pr-3">Deskripsi</th>
                      {cols.variant && <th className="py-2.5 px-3">Varian Produk</th>}
                      {cols.leadTime && (
                        <th className="py-2.5 px-3 text-right">Lama Waktu</th>
                      )}
                      <th className="py-2.5 px-3 text-right">Kuantitas</th>
                      <th className="py-2.5 px-3 text-right">Harga Satuan</th>
                      {cols.unitCost && (
                        <th className="py-2.5 px-3 text-right">Biaya Satuan</th>
                      )}
                      {cols.tax && <th className="py-2.5 px-3">Pajak</th>}
                      {cols.margin && <th className="py-2.5 px-3 text-right">Margin</th>}
                      {cols.marginPct && (
                        <th className="py-2.5 px-3 text-right">Margin (%)</th>
                      )}
                      {cols.subtotalExcl && (
                        <th className="py-2.5 px-3 text-right">Tdk Termasuk Pajak</th>
                      )}
                      {cols.subtotalIncl && (
                        <th className="py-2.5 px-3 text-right">Termasuk Pajak</th>
                      )}
                      <th className="py-2.5 px-3 text-right">Jumlah</th>
                      <th className="py-2.5 pl-2 w-8 text-right">
                        <div ref={colMenuRef} className="relative inline-block">
                          <button
                            type="button"
                            onClick={() => setColMenuOpen((o) => !o)}
                            title="Atur Kolom Tabel Detail Order"
                            className={`p-1 rounded border transition-colors ${
                              colMenuOpen
                                ? 'border-[#017E84] bg-[#E6F2F3] text-[#017E84]'
                                : 'border-transparent text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>

                          {/* Column Visibility Popover matching Screenshot 1 */}
                          {colMenuOpen && (
                            <div className="absolute right-0 top-full mt-1 w-56 bg-white border border-slate-200 rounded-md shadow-xl py-2 z-50 text-left font-normal">
                              <div className="px-3 pb-1.5 mb-1 border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                                Tampilkan Kolom Detail Order
                              </div>
                              {columnToggleOptions.map((opt) => {
                                const checked = cols[opt.key];
                                return (
                                  <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => toggleCol(opt.key)}
                                    className="w-full px-3 py-1.5 flex items-center gap-2.5 text-xs text-slate-700 hover:bg-slate-50"
                                  >
                                    <span
                                      className={`w-3.5 h-3.5 rounded-xs border flex items-center justify-center shrink-0 ${
                                        checked
                                          ? 'bg-[#017E84] border-[#017E84] text-white'
                                          : 'bg-white border-slate-300'
                                      }`}
                                    >
                                      {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                    </span>
                                    <span>{opt.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {/* Primary Maklon Product Line */}
                    <tr className="hover:bg-slate-50/70">
                      <td className="py-2.5 text-slate-300">
                        <GripVertical className="w-3.5 h-3.5" />
                      </td>

                      {cols.product && (
                        <td className="py-2.5 pr-3 font-mono text-slate-700 whitespace-nowrap">
                          {activeProduct?.sku || '-'}
                        </td>
                      )}

                      <td className="py-2.5 pr-3 min-w-[240px]">
                        {isEditable ? (
                          <select
                            value={bomId}
                            onChange={(e) => handleBomChange(Number(e.target.value))}
                            className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#714B67] focus:outline-none bg-transparent font-medium text-slate-900"
                          >
                            {data.boms.map((b) => {
                              const p = productMap.get(b.productId);
                              return (
                                <option key={b.id} value={b.id}>
                                  {p?.name} ({b.code})
                                </option>
                              );
                            })}
                          </select>
                        ) : (
                          <div>
                            <div className="font-medium text-slate-900">
                              {activeProduct?.name}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              BoM {activeBom?.code}
                            </div>
                          </div>
                        )}
                      </td>

                      {cols.variant && (
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                          {activeBom?.dosageForm} · {activeProduct?.uom}
                        </td>
                      )}

                      {cols.leadTime && (
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          14 Hari
                        </td>
                      )}

                      <td className="py-2.5 px-3 text-right">
                        {isEditable ? (
                          <input
                            type="number"
                            min={1}
                            value={qtyOrdered}
                            onChange={(e) => setQtyOrdered(Math.max(1, Number(e.target.value)))}
                            className="w-24 text-right py-0.5 px-1.5 border border-transparent hover:border-slate-300 focus:border-[#714B67] focus:outline-none rounded font-mono tabular-nums"
                          />
                        ) : (
                          <span className="font-mono tabular-nums">
                            {formatQty(qtyOrdered)}
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-right">
                        {isEditable ? (
                          <input
                            type="number"
                            min={0}
                            value={unitPrice}
                            onChange={(e) => setUnitPrice(Math.max(0, Number(e.target.value)))}
                            className="w-28 text-right py-0.5 px-1.5 border border-transparent hover:border-slate-300 focus:border-[#714B67] focus:outline-none rounded font-mono tabular-nums"
                          />
                        ) : (
                          <span className="font-mono tabular-nums">
                            {formatIDR(unitPrice)}
                          </span>
                        )}
                      </td>

                      {cols.unitCost && (
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                          {formatIDR(bomUnitCost)}
                        </td>
                      )}

                      {cols.tax && (
                        <td className="py-2.5 px-3">
                          {isEditable ? (
                            <select
                              value={taxRate}
                              onChange={(e) => setTaxRate(Number(e.target.value))}
                              className="px-2 py-0.5 text-[11px] bg-slate-100 border border-slate-300 rounded text-slate-700 focus:outline-none focus:border-[#017E84]"
                            >
                              <option value={11}>11% (PPN)</option>
                              <option value={12}>12% (Non-Luxury Good)</option>
                              <option value={0}>0% (Bebas Pajak)</option>
                            </select>
                          ) : (
                            <span className="text-[11px] text-slate-600">
                              {taxRate}% {taxRate > 0 ? '(PPN)' : '(Bebas Pajak)'}
                            </span>
                          )}
                        </td>
                      )}

                      {cols.margin && (
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                          {formatIDR(marginValue)}
                        </td>
                      )}

                      {cols.marginPct && (
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                          {marginPct}%
                        </td>
                      )}

                      {cols.subtotalExcl && (
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                          {formatIDR(untaxedMain)}
                        </td>
                      )}

                      {cols.subtotalIncl && (
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                          {formatIDR(
                            Math.round(untaxedMain + (untaxedMain * taxRate) / 100)
                          )}
                        </td>
                      )}

                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatIDR(untaxedMain)}
                      </td>
                      <td className="py-2.5 pl-2" />
                    </tr>

                    {/* Dynamic Added Sections / Notes / Extra Item Rows */}
                    {extraLines.map((line) => (
                      <tr
                        key={line.id}
                        className={line.kind === 'section' ? 'bg-slate-50/90' : ''}
                      >
                        <td className="py-2 text-slate-300">
                          <GripVertical className="w-3.5 h-3.5" />
                        </td>
                        <td
                          colSpan={
                            1 +
                            (cols.product ? 1 : 0) +
                            (cols.variant ? 1 : 0) +
                            (cols.leadTime ? 1 : 0)
                          }
                          className="py-2 pr-3"
                        >
                          <input
                            type="text"
                            value={line.label}
                            onChange={(e) =>
                              setExtraLines((prev) =>
                                prev.map((x) =>
                                  x.id === line.id ? { ...x, label: e.target.value } : x
                                )
                              )
                            }
                            className={`w-full bg-transparent focus:outline-none ${
                              line.kind === 'section'
                                ? 'font-bold text-slate-900'
                                : line.kind === 'note'
                                  ? 'italic text-slate-600'
                                  : 'text-slate-800'
                            }`}
                          />
                        </td>
                        <td className="py-2 px-3 text-right">
                          {line.kind === 'item' && (
                            <input
                              type="number"
                              min={1}
                              value={line.qty}
                              onChange={(e) =>
                                setExtraLines((prev) =>
                                  prev.map((x) =>
                                    x.id === line.id
                                      ? { ...x, qty: Math.max(1, Number(e.target.value)) }
                                      : x
                                  )
                                )
                              }
                              className="w-20 text-right border border-slate-200 rounded px-1 py-0.5 font-mono tabular-nums"
                            />
                          )}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {line.kind === 'item' && (
                            <input
                              type="number"
                              min={0}
                              value={line.unitPrice}
                              onChange={(e) =>
                                setExtraLines((prev) =>
                                  prev.map((x) =>
                                    x.id === line.id
                                      ? {
                                          ...x,
                                          unitPrice: Math.max(0, Number(e.target.value)),
                                        }
                                      : x
                                  )
                                )
                              }
                              className="w-24 text-right border border-slate-200 rounded px-1 py-0.5 font-mono tabular-nums"
                            />
                          )}
                        </td>
                        {cols.unitCost && <td />}
                        {cols.tax && <td />}
                        {cols.margin && <td />}
                        {cols.marginPct && <td />}
                        {cols.subtotalExcl && <td />}
                        {cols.subtotalIncl && <td />}
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                          {line.kind === 'item'
                            ? formatIDR(Math.round(line.qty * line.unitPrice))
                            : ''}
                        </td>
                        <td className="py-2 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setExtraLines((prev) => prev.filter((x) => x.id !== line.id))
                            }
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Action links row matching Screenshot 1 */}
              {isEditable && (
                <div className="py-2.5 pl-6 border-b border-slate-200 flex flex-wrap items-center gap-4 text-xs text-[#017E84] font-medium">
                  <button
                    type="button"
                    onClick={() => addExtraRow('item')}
                    className="hover:underline"
                  >
                    Tambahkan Baris
                  </button>
                  <button
                    type="button"
                    onClick={() => addExtraRow('section')}
                    className="hover:underline"
                  >
                    Tambahkan Bagian
                  </button>
                  <button
                    type="button"
                    onClick={() => addExtraRow('note')}
                    className="hover:underline"
                  >
                    Tambahkan Catatan
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatalogOpen((c) => !c)}
                    className="hover:underline inline-flex items-center gap-1 ml-2"
                  >
                    <BookOpen className="w-3.5 h-3.5" /> Katalog
                  </button>
                </div>
              )}

              {/* Quick Catalog Picker */}
              {catalogOpen && isEditable && (
                <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Pilih Produk & Formula BoM Maklon
                    </span>
                    <button
                      type="button"
                      onClick={() => setCatalogOpen(false)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {data.boms.map((b) => {
                      const prod = productMap.get(b.productId);
                      const isSelected = bomId === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            handleBomChange(b.id);
                            setCatalogOpen(false);
                          }}
                          className={`p-2.5 text-left rounded border text-xs transition-colors ${
                            isSelected
                              ? 'border-[#714B67] bg-[#714B67]/5'
                              : 'border-slate-200 bg-white hover:border-[#017E84]'
                          }`}
                        >
                          <div className="font-semibold text-slate-900">{prod?.name}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {b.code} · {b.dosageForm} · {formatIDR(prod?.salePrice || 0)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Terms + Totals Summary Footer */}
              <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                <div>
                  <textarea
                    rows={3}
                    disabled={!isEditable}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Syarat dan ketentuan..."
                    className="w-full text-xs text-slate-700 placeholder:text-slate-400 border-b border-slate-200 focus:border-[#714B67] focus:outline-none py-1.5 resize-none bg-transparent disabled:opacity-80"
                  />
                </div>

                <div className="flex justify-end">
                  <div className="w-72 space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-700">
                      <span>Jumlah Sebelum Pajak:</span>
                      <span className="font-mono tabular-nums font-medium">
                        {formatIDR(untaxedAmount)}
                      </span>
                    </div>
                    {taxRate > 0 && (
                      <div className="flex justify-between text-slate-700">
                        <span>Pajak Barang ({taxRate}%):</span>
                        <span className="font-mono tabular-nums font-medium">
                          {formatIDR(taxAmount)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                      <span>Total:</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(grandTotal)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600 pt-1">
                      <span>Uang Muka / DP ({dpPercent}%):</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(dpNominal)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>Margin ({marginPct}%):</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(marginValue)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: INFO LAINNYA (matching Screenshot 2) */}
          {activeTab === 'other_info' && (
            <div className="pt-6 grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8 text-xs">
              {/* Left Column: KONFIRMASI, PENAGIHAN, PELACAKAN */}
              <div className="space-y-8">
                {/* KONFIRMASI */}
                <section>
                  <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-800 border-b border-slate-200 pb-1.5 mb-3">
                    KONFIRMASI
                  </h3>
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Tanda tangan online
                        <HelpCircle className="w-3 h-3 text-[#017E84]" />
                      </span>
                      <div className="col-span-2">
                        <button
                          type="button"
                          onClick={() => setOnlineSignature((v) => !v)}
                          aria-pressed={onlineSignature}
                          className={`w-10 h-5 rounded-full transition-colors p-0.5 flex items-center ${
                            onlineSignature ? 'bg-emerald-600 justify-end' : 'bg-slate-300 justify-start'
                          }`}
                        >
                          <span className="w-4 h-4 bg-white rounded-full shadow-xs" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Uang Muka
                        <HelpCircle className="w-3 h-3 text-[#017E84]" />
                      </span>
                      <div className="col-span-2 flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          disabled={!isEditable}
                          value={dpPercent}
                          onChange={(e) =>
                            setDpPercent(Math.min(100, Math.max(0, Number(e.target.value))))
                          }
                          className="w-16 py-0.5 px-1.5 border-b border-slate-300 focus:border-[#714B67] focus:outline-none font-mono tabular-nums text-right bg-transparent"
                        />
                        <span className="text-slate-600">%</span>
                        <span className="font-mono tabular-nums text-slate-500 ml-1">
                          {formatIDR(dpNominal)}
                        </span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* PENAGIHAN */}
                <section>
                  <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-800 border-b border-slate-200 pb-1.5 mb-3">
                    PENAGIHAN
                  </h3>
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Posisi Fiskal
                        <HelpCircle className="w-3 h-3 text-[#017E84]" />
                      </span>
                      <div className="col-span-2">
                        <select
                          value={fiscalPosition}
                          onChange={(e) => {
                            setFiscalPosition(e.target.value);
                            if (e.target.value.includes('Bebas')) setTaxRate(0);
                            else setTaxRate(11);
                          }}
                          className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#714B67] focus:outline-none bg-transparent text-slate-800"
                        >
                          <option value="Reguler PKP (PPN 11%)">Reguler PKP (PPN 11%)</option>
                          <option value="Bebas Pajak / Ekspor">Bebas Pajak / Ekspor (0%)</option>
                          <option value="Non-PKP">Non-PKP</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800">Metode Pembayaran</span>
                      <div className="col-span-2">
                        <select
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value)}
                          className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#714B67] focus:outline-none bg-transparent text-slate-800"
                        >
                          <option value="Transfer Bank / VA">Transfer Bank / VA</option>
                          <option value="Giro Perusahaan">Giro Perusahaan</option>
                          <option value="Tunai">Tunai</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </section>

                {/* PELACAKAN */}
                <section>
                  <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-800 border-b border-slate-200 pb-1.5 mb-3">
                    PELACAKAN
                  </h3>
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Dokumen Sumber
                        <HelpCircle className="w-3 h-3 text-[#017E84]" />
                      </span>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={sourceDoc}
                          onChange={(e) => setSourceDoc(e.target.value)}
                          placeholder="Nomor RFQ / Kontrak Klien"
                          className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#714B67] focus:outline-none bg-transparent text-slate-800 placeholder:text-slate-300"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Kampanye
                        <HelpCircle className="w-3 h-3 text-[#017E84]" />
                      </span>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={campaign}
                          onChange={(e) => setCampaign(e.target.value)}
                          placeholder="-"
                          className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#714B67] focus:outline-none bg-transparent text-slate-800 placeholder:text-slate-300"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-600 inline-flex items-center gap-1">
                        Media
                        <HelpCircle className="w-3 h-3 text-[#017E84]" />
                      </span>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={media}
                          onChange={(e) => setMedia(e.target.value)}
                          placeholder="-"
                          className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#714B67] focus:outline-none bg-transparent text-slate-800 placeholder:text-slate-300"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Sumber
                        <HelpCircle className="w-3 h-3 text-[#017E84]" />
                      </span>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={utmSource}
                          onChange={(e) => setUtmSource(e.target.value)}
                          placeholder="WhatsApp / Website / Referral"
                          className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#714B67] focus:outline-none bg-transparent text-slate-800 placeholder:text-slate-300"
                        />
                      </div>
                    </div>
                  </div>
                </section>
              </div>

              {/* Right Column: SALES, PENGIRIMAN */}
              <div className="space-y-8">
                {/* SALES */}
                <section>
                  <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-800 border-b border-slate-200 pb-1.5 mb-3">
                    SALES
                  </h3>
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800">Penjual</span>
                      <div className="col-span-2 flex items-center gap-2">
                        <span className="w-5 h-5 rounded bg-[#6B4423] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                          {userInitial}
                        </span>
                        <span className="text-slate-800 font-medium">{authorName}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800">Tim Penjualan</span>
                      <div className="col-span-2">
                        <select
                          value={salesTeam}
                          onChange={(e) => setSalesTeam(e.target.value)}
                          className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#714B67] focus:outline-none bg-transparent text-slate-800"
                        >
                          <option value="Penjualan Maklon B2B">Penjualan Maklon B2B</option>
                          <option value="Penjualan OEM Herbal">Penjualan OEM Herbal</option>
                          <option value="R&D Formulasi Khusus">R&D Formulasi Khusus</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800">Template</span>
                      <div className="col-span-2">
                        <select
                          disabled={!isEditable}
                          value={bomId}
                          onChange={(e) => handleBomChange(Number(e.target.value))}
                          className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#714B67] focus:outline-none bg-transparent text-slate-800"
                        >
                          {data.boms.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.code} — {b.dosageForm}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800">Referensi Pelanggan</span>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={clientRef}
                          onChange={(e) => setClientRef(e.target.value)}
                          placeholder="Nomor PO dari Klien"
                          className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#714B67] focus:outline-none bg-transparent text-slate-800 placeholder:text-slate-300"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800">Label</span>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={tagsText}
                          onChange={(e) => setTagsText(e.target.value)}
                          placeholder="Maklon Baru, Repeat Order"
                          className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#714B67] focus:outline-none bg-transparent text-slate-800 placeholder:text-slate-300"
                        />
                      </div>
                    </div>
                  </div>
                </section>

                {/* PENGIRIMAN */}
                <section>
                  <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-800 border-b border-slate-200 pb-1.5 mb-3">
                    PENGIRIMAN
                  </h3>
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Incoterm
                        <HelpCircle className="w-3 h-3 text-[#017E84]" />
                      </span>
                      <div className="col-span-2">
                        <select
                          value={incoterm}
                          onChange={(e) => setIncoterm(e.target.value)}
                          className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#714B67] focus:outline-none bg-transparent text-slate-800"
                        >
                          <option value="">-</option>
                          <option value="EXW">EXW - Ambil di Pabrik</option>
                          <option value="DDP">DDP - Kirim ke Gudang Klien</option>
                          <option value="FOB">FOB</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800">Lokasi Incoterm</span>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={incotermLoc}
                          onChange={(e) => setIncotermLoc(e.target.value)}
                          className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#714B67] focus:outline-none bg-transparent text-slate-800"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800">Gudang</span>
                      <div className="col-span-2 text-slate-700">
                        {data.user.companyName} (WH/Factory & Client-Consigned)
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Kebijakan Pengiriman
                        <HelpCircle className="w-3 h-3 text-[#017E84]" />
                      </span>
                      <div className="col-span-2">
                        <select
                          value={shippingPolicy}
                          onChange={(e) => setShippingPolicy(e.target.value)}
                          className="w-full py-1 border-b border-slate-200 focus:border-[#714B67] focus:outline-none bg-transparent text-slate-800"
                        >
                          <option value="Secepatnya, dengan pesanan yang tertunda">
                            Secepatnya, dengan pesanan yang tertunda
                          </option>
                          <option value="Ketika semua produk siap">
                            Ketika semua produk siap
                          </option>
                        </select>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Chatter Timeline below Form Sheet (matching Screenshot 1 & 2) */}
      <div className="pt-2 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() =>
                setChatterMode((m) => (m === 'message' ? 'closed' : 'message'))
              }
              className="px-3 py-1.5 bg-[#714B67] hover:bg-[#5d3d54] text-white font-semibold rounded transition-colors"
            >
              Kirim pesan
            </button>
            <button
              type="button"
              onClick={() => setChatterMode((m) => (m === 'note' ? 'closed' : 'note'))}
              className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded transition-colors"
            >
              Log catatan
            </button>
            <button
              type="button"
              onClick={() => setChatterMode('note')}
              className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded transition-colors inline-flex items-center gap-1"
            >
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              Aktivitas
            </button>
          </div>

          <div className="flex items-center gap-3 text-slate-500">
            <Search className="w-3.5 h-3.5" />
            <Paperclip className="w-3.5 h-3.5" />
            <span className="inline-flex items-center gap-1 text-xs">
              <Users className="w-3.5 h-3.5" />1
            </span>
          </div>
        </div>

        {chatterMode !== 'closed' && (
          <div
            className={`p-3 rounded border text-xs space-y-2 ${
              chatterMode === 'note'
                ? 'bg-amber-50/70 border-amber-200'
                : 'bg-white border-slate-300'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold text-slate-700">
              {chatterMode === 'note' ? (
                <>
                  <FileText className="w-3.5 h-3.5 text-amber-700" /> Catatan Internal
                </>
              ) : (
                <>
                  <MessageSquare className="w-3.5 h-3.5 text-[#714B67]" /> Kirim Pesan ke{' '}
                  {activeClient?.name}
                </>
              )}
            </div>
            <textarea
              rows={2}
              value={chatterInput}
              onChange={(e) => setChatterInput(e.target.value)}
              placeholder={
                chatterMode === 'note'
                  ? 'Tulis catatan internal tim maklon...'
                  : 'Tulis pesan untuk pelanggan...'
              }
              className="w-full p-2 bg-white border border-slate-300 rounded focus:outline-none focus:border-[#714B67]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setChatterMode('closed')}
                className="px-3 py-1 text-slate-600 hover:text-slate-900"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={submitChatter}
                className="px-3 py-1 bg-[#714B67] text-white font-semibold rounded inline-flex items-center gap-1"
              >
                <Send className="w-3 h-3" /> Kirim
              </button>
            </div>
          </div>
        )}

        {(customLogs.length > 0 || systemEntries.length > 0) && (
          <div>
            <div className="flex items-center gap-3 my-2">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-[11px] font-medium text-slate-400">Hari Ini</span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>

            <div className="space-y-3 mt-3">
              {[...customLogs, ...systemEntries].map((entry) => (
                <div key={entry.id} className="flex items-start gap-2.5 text-xs">
                  <div className="w-7 h-7 rounded bg-[#7A591C] text-white font-bold flex items-center justify-center text-xs shrink-0">
                    {entry.author.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 uppercase text-[11px]">
                        {entry.author}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {entry.time}
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 text-slate-700 ${
                        entry.kind === 'note' ? 'bg-amber-50 px-2 py-1 rounded border border-amber-100' : ''
                      }`}
                    >
                      {entry.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
