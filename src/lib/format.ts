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
  draft: { label: 'Draft (Jadwal PPIC)', tone: 'text-slate-600' },
  material_check: { label: 'Cek Ketersediaan Bahan', tone: 'text-amber-700' },
  weighing_mixing: { label: 'Penimbangan & Ekstraksi', tone: 'text-sky-700' },
  filling_packaging: { label: 'Filling & Pengemasan', tone: 'text-indigo-700' },
  qc_passed: { label: 'Lolos QC / Tervalidasi Leader', tone: 'text-emerald-700' },
  done: { label: 'Selesai Batch (FG Diterima)', tone: 'text-emerald-800' },
  cancelled: { label: 'Dibatalkan', tone: 'text-slate-400' },
};

export const MO_MATERIAL_LABEL: Record<string, { label: string; tone: string }> = {
  checking: { label: 'Mengecek Stok', tone: 'text-slate-600' },
  ready: { label: 'Bahan Tersedia (Siap Picking)', tone: 'text-emerald-700' },
  waiting_pr: { label: 'Menunggu PR Shortage', tone: 'text-amber-700' },
  waiting_po: { label: 'Menunggu PO Supplier', tone: 'text-amber-700' },
  waiting_client_material: { label: 'Menunggu Bahan Klien', tone: 'text-rose-700' },
  waiting_both: { label: 'Menunggu PR & Bahan Klien', tone: 'text-rose-700' },
  waiting_picking: { label: 'Menunggu Picking Gudang', tone: 'text-sky-700' },
  picked_waiting_production: { label: 'Sudah Dipick (Tunggu Konfirmasi Produksi)', tone: 'text-indigo-700' },
  issued_to_production: { label: 'Bahan Diterima Produksi', tone: 'text-emerald-700' },
};

export const PR_STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  draft: { label: 'Draft', tone: 'text-slate-600' },
  pending_approval: { label: 'Menunggu Persetujuan', tone: 'text-amber-700' },
  approved: { label: 'Disetujui (Siap PO)', tone: 'text-emerald-700' },
  rejected: { label: 'Ditolak', tone: 'text-rose-700' },
  converted_to_po: { label: 'Sudah Jadi PO', tone: 'text-sky-700' },
  cancelled: { label: 'Dibatalkan', tone: 'text-slate-400' },
};

export const PICKING_STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  waiting_warehouse: { label: 'Menunggu Picking Gudang', tone: 'text-amber-700' },
  partially_picked: { label: 'Dipick Sebagian', tone: 'text-sky-700' },
  picked_by_warehouse: { label: 'Sudah Dipick (Tunggu Produksi)', tone: 'text-indigo-700' },
  received_by_production: { label: 'Diterima Produksi', tone: 'text-emerald-700' },
  done: { label: 'Selesai Konsumsi', tone: 'text-emerald-800' },
  cancelled: { label: 'Dibatalkan', tone: 'text-slate-400' },
};

export const FG_TRANSFER_STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  pending_warehouse: { label: 'Menunggu Terima Gudang FG', tone: 'text-amber-700' },
  received: { label: 'Diterima di WH-SHI/FG', tone: 'text-emerald-700' },
};

export const MATERIAL_RETURN_STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  requested: { label: 'Menunggu Terima Gudang RM', tone: 'text-amber-700' },
  received_by_warehouse: { label: 'Diterima Kembali di WH-SHI/RM', tone: 'text-emerald-700' },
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

export const GR_STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  draft: { label: 'Draft', tone: 'text-slate-600' },
  quarantined: { label: 'Di Karantina QC', tone: 'text-amber-700' },
  qc_pending: { label: 'Menunggu Inspeksi QC', tone: 'text-sky-700' },
  qc_in_progress: { label: 'Sedang Diperiksa QC', tone: 'text-indigo-700' },
  completed: { label: 'Selesai Validasi Gudang', tone: 'text-emerald-700' },
  rejected: { label: 'Ditolak (Masuk Reject)', tone: 'text-rose-700' },
};

export const QC_INCOMING_DECISION_LABEL: Record<string, { label: string; tone: string }> = {
  pending: { label: 'Menunggu Keputusan QC', tone: 'text-amber-700' },
  passed_full: { label: 'Lulus 100%', tone: 'text-emerald-700' },
  passed_partial: { label: 'Lulus Sebagian', tone: 'text-sky-700' },
  conditional_sort: { label: 'Lulus Bersyarat (Perlu Sortir)', tone: 'text-indigo-700' },
  rejected_full: { label: 'Reject 100%', tone: 'text-rose-700' },
};

export const QC_WORKFLOW_STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  pending: { label: 'Antrean QC', tone: 'text-amber-700' },
  sorting_requested: { label: 'Menunggu Sortir Gudang', tone: 'text-indigo-700' },
  sorted_by_warehouse: { label: 'Menunggu Konfirmasi QC', tone: 'text-sky-700' },
  finalized: { label: 'Siap Validasi Stok Gudang', tone: 'text-emerald-700' },
  stock_validated: { label: 'Stok Tervalidasi Gudang', tone: 'text-emerald-800' },
};

export const REJECT_SOURCE_LABEL: Record<string, { label: string; tone: string }> = {
  incoming: { label: 'Reject Incoming (Vendor)', tone: 'text-rose-700' },
  production: { label: 'Reject Produksi', tone: 'text-amber-700' },
  internal: { label: 'Reject Internal Gudang', tone: 'text-slate-700' },
};

export const VENDOR_RETURN_STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  waiting_purchasing: { label: 'Menunggu Purchasing', tone: 'text-rose-700' },
  contacted: { label: 'Vendor Dihubungi', tone: 'text-amber-700' },
  waiting_pickup: { label: 'Menunggu Pickup Vendor', tone: 'text-sky-700' },
  partially_returned: { label: 'Retur Parsial', tone: 'text-indigo-700' },
  completed: { label: 'Retur Selesai', tone: 'text-emerald-700' },
  cancelled: { label: 'Dibatalkan', tone: 'text-slate-400' },
};
