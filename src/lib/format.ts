export function formatIDR(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatQty(val: string | number): string {
  const num = typeof val === 'string' ? parseFloat(val) : val;
  if (Number.isNaN(num)) return '0';
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 2,
  }).format(num);
}

export const SO_STATE_LABEL: Record<string, { label: string; tone: string }> = {
  draft: { label: 'Quotation', tone: 'text-slate-600' },
  confirmed: { label: 'Sales Order', tone: 'text-sky-700' },
  locked: { label: 'Locked', tone: 'text-emerald-700' },
  in_production: { label: 'Sedang Produksi', tone: 'text-amber-700' },
  ready: { label: 'Siap Kirim', tone: 'text-emerald-700' },
  delivered: { label: 'DO Tervalidasi', tone: 'text-emerald-800' },
  delivered_unlocked: { label: 'DO Tervalidasi', tone: 'text-emerald-800' },
  invoiced: { label: 'Sudah Difakturkan', tone: 'text-slate-800' },
  invoiced_unlocked: { label: 'Sudah Difakturkan', tone: 'text-slate-800' },
  cancelled: { label: 'Dibatalkan', tone: 'text-slate-400' },
};

export const MO_STAGE_LABEL: Record<string, { label: string; tone: string }> = {
  material_check: { label: 'Cek Ketersediaan Bahan', tone: 'text-amber-700' },
  weighing_mixing: { label: 'Penimbangan & Ekstraksi', tone: 'text-sky-700' },
  filling_packaging: { label: 'Filling & Pengemasan', tone: 'text-indigo-700' },
  qc_passed: { label: 'Lolos QC / CPOBAB', tone: 'text-emerald-700' },
  done: { label: 'Selesai Batch', tone: 'text-emerald-800' },
};

export const MO_MATERIAL_LABEL: Record<string, { label: string; tone: string }> = {
  ready: { label: 'Bahan Lengkap', tone: 'text-emerald-700' },
  waiting_po: { label: 'Menunggu PO Supplier', tone: 'text-amber-700' },
  waiting_client_material: { label: 'Menunggu Bahan Klien', tone: 'text-rose-700' },
  waiting_both: { label: 'Menunggu PO & Bahan Klien', tone: 'text-rose-700' },
};

export const PO_STATE_LABEL: Record<string, { label: string; tone: string }> = {
  rfq: { label: 'PPw', tone: 'text-[#017E84]' },
  sent: { label: 'PPw Dikirim', tone: 'text-sky-700' },
  ordered: { label: 'Order Pembelian', tone: 'text-emerald-700' },
  received: { label: 'Diterima', tone: 'text-emerald-800' },
  cancelled: { label: 'Dibatalkan', tone: 'text-slate-400' },
};

export const CMR_STATE_LABEL: Record<string, { label: string; tone: string }> = {
  waiting_client: { label: 'Menunggu Kiriman Klien', tone: 'text-rose-700' },
  qc_checking: { label: 'Pemeriksaan QC', tone: 'text-amber-700' },
  received: { label: 'Diterima & Masuk Lot', tone: 'text-emerald-700' },
};

export const INVOICE_STATE_LABEL: Record<string, { label: string; tone: string }> = {
  draft: { label: 'Draft', tone: 'text-slate-600' },
  posted: { label: 'Menunggu Pembayaran', tone: 'text-amber-700' },
  paid: { label: 'Lunas', tone: 'text-emerald-700' },
};
