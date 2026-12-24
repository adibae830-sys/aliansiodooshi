import type { PreferenceLanguage } from '../types/erp';

/**
 * Lightweight, React-free dictionary for server-side PDF templates.
 * Used by `docT(docLang, key, vars)` so static print labels follow the
 * chosen document language without pulling React or the full UI bundle into Node.
 */
export const DOCUMENT_PRINT_I18N: Record<string, { id: string; en: string }> = {
  // Default table column headers (matches standard 12 columns in documentPrintTemplates.ts)
  'col.no': { id: 'No', en: 'No' },
  'col.sku': { id: 'Kode SKU', en: 'SKU Code' },
  'col.description': { id: 'Nama Produk / Deskripsi', en: 'Product / Description' },
  'col.batchNumber': { id: 'No. Batch', en: 'Batch No.' },
  'col.expiredDate': { id: 'Exp. Date', en: 'Exp. Date' },
  'col.qty': { id: 'Qty', en: 'Qty' },
  'col.uom': { id: 'Satuan', en: 'UoM' },
  'col.unitPrice': { id: 'Harga Satuan', en: 'Unit Price' },
  'col.discount': { id: 'Diskon', en: 'Discount' },
  'col.tax': { id: 'Pajak', en: 'Tax' },
  'col.subtotal': { id: 'Subtotal', en: 'Subtotal' },
  'col.notes': { id: 'Keterangan', en: 'Notes' },

  // Default signature labels (translated only when template uses built-in default text)
  'sig.salesApproved': {
    id: 'Disetujui Oleh (Sales / Manajemen)',
    en: 'Approved By (Sales / Management)',
  },
  'sig.customerApproved': {
    id: 'Persetujuan Pelanggan',
    en: 'Customer Approval',
  },
  'sig.poPrepared': {
    id: 'Dibuat Oleh (Purchasing)',
    en: 'Prepared By (Purchasing)',
  },
  'sig.poApproved': {
    id: 'Disetujui (Manajemen)',
    en: 'Approved By (Management)',
  },
  'sig.poVendorConfirm': {
    id: 'Konfirmasi Supplier',
    en: 'Vendor Confirmation',
  },
  'sig.diIssued': {
    id: 'Diterbitkan Oleh (Sales / PPIC)',
    en: 'Issued By (Sales / PPIC)',
  },
  'sig.diReceived': {
    id: 'Diterima Oleh (Gudang FG SHI)',
    en: 'Received By (FG Warehouse)',
  },
  'sig.intDoPicker': {
    id: 'Picker / Admin Gudang FG',
    en: 'Warehouse Picker / Admin',
  },
  'sig.intDoHead': {
    id: 'Kepala Gudang SHI',
    en: 'Warehouse Head',
  },
  'sig.intDoHandover': {
    id: 'Serah Terima / Ekspedisi',
    en: 'Handover / Courier',
  },
  'sig.custDoSender': { id: 'Pengirim', en: 'Shipped By' },
  'sig.custDoDriver': { id: 'Pengemudi / Ekspedisi', en: 'Driver / Carrier' },
  'sig.custDoReceiver': { id: 'Penerima (Customer)', en: 'Received By (Customer)' },
  'sig.invFinance': { id: 'Hormat Kami (Finance)', en: 'Authorized Signature (Finance)' },
  'sig.invCustomer': { id: 'Penerima / Pelanggan', en: 'Customer Acknowledgment' },
  'sig.billPrepared': {
    id: 'Dibuat Oleh (Purchasing / Admin)',
    en: 'Prepared By (Purchasing / Admin)',
  },
  'sig.billApproved': { id: 'Disetujui (Finance)', en: 'Approved By (Finance)' },
  'sig.payParty': { id: 'Diterima / Dibayarkan Oleh', en: 'Received / Paid By' },
  'sig.payCashier': { id: 'Kasir / Finance', en: 'Cashier / Finance' },
  'sig.labelPacker': { id: 'Petugas Packing', en: 'Packing Officer' },
  'sig.labelCourier': { id: 'Kurir / Ekspedisi', en: 'Courier / Carrier' },

  // Default footer / notes / units
  'default.deliveryNote': {
    id: 'Harap periksa kesesuaian jumlah dan nomor batch saat barang diterima.',
    en: 'Please inspect item quantities and batch numbers upon receipt.',
  },
  'default.labelNote': {
    id: 'Barang mudah pecah / simpan di tempat sejuk dan kering.',
    en: 'Fragile / store in a cool, dry place.',
  },
  'default.testFooterNote': {
    id: 'Terima kasih atas kerja sama Anda. Harap periksa kesesuaian batch saat barang diterima.',
    en: 'Thank you for your business. Please verify batch numbers upon receipt.',
  },
  'default.koliUnit': { id: 'Koli / Karton', en: 'Boxes / Cartons' },
  'default.bankName': { id: 'Bank Perusahaan', en: 'Company Bank' },
  'default.notesTitle': { id: 'Catatan', en: 'Notes' },

  // Common labels inside PDF body
  'lbl.productFallback': { id: 'Produk #{id}', en: 'Product #{id}' },
  'lbl.poItemFallback': { id: 'Item PO {num}', en: 'PO Item {num}' },
  'lbl.soItemFallback': { id: 'Item Sales Order {num}', en: 'Sales Order Item {num}' },
  'lbl.plannedQty': { id: 'Rencana {qty}', en: 'Planned {qty}' },
  'lbl.paymentForInvoice': {
    id: 'Pembayaran atas dokumen {num}',
    en: 'Payment for document {num}',
  },
  'lbl.paymentTrx': {
    id: 'Transaksi pembayaran {num}',
    en: 'Payment transaction {num}',
  },
  'lbl.moreItems': { id: '(+{n} lainnya)', en: '(+{n} more)' },
  'lbl.itemCount': { id: '{n} item', en: '{n} item(s)' },
  'lbl.platePrefix': { id: 'Nopol', en: 'Plate' },
  'lbl.driverPrefix': { id: 'Driver', en: 'Driver' },
  'lbl.awbPrefix': { id: 'Resi/AWB', en: 'AWB/Tracking' },
  'lbl.totalKoli': { id: 'TOTAL KOLI', en: 'TOTAL PACKAGES' },
  'lbl.totalPackages': { id: 'Total Kemasan', en: 'Total Packages' },
  'lbl.draft': { id: 'Draft', en: 'Draft' },
  'lbl.reversed': { id: 'Dibatalkan', en: 'Reversed' },
  'lbl.summaryUntaxed': { id: 'Subtotal (DPP)', en: 'Untaxed Amount' },
  'lbl.summaryTax11': { id: 'Pajak (PPN 11%)', en: 'Tax (VAT 11%)' },
  'lbl.summaryTotal': { id: 'Total', en: 'Total' },
  'lbl.testPreviewBadge': { id: 'TEST PRINT PREVIEW', en: 'TEST PRINT PREVIEW' },
  'lbl.combinedPoSubject': { id: '{n} Purchase Orders', en: '{n} Purchase Orders' },
  'lbl.nameAndDate': { id: '( Nama & Tanggal )', en: '( Name & Date )' },
  'lbl.pageOf': { id: 'Halaman {page} dari {total}', en: 'Page {page} of {total}' },
  'lbl.filePrefixPo': { id: 'Purchase_Orders', en: 'Purchase_Orders' },
  'lbl.filePrefixRfq': { id: 'Request_for_Quotation', en: 'Request_for_Quotation' },
};

const BUILTIN_ID_TO_KEY = new Map<string, string>();
for (const [k, v] of Object.entries(DOCUMENT_PRINT_I18N)) {
  if (k.startsWith('col.') || k.startsWith('sig.') || k.startsWith('default.')) {
    BUILTIN_ID_TO_KEY.set(v.id.trim().toLowerCase(), k);
  }
}

export function docT(
  lang: PreferenceLanguage,
  key: string,
  vars?: Record<string, string | number>
): string {
  const entry = DOCUMENT_PRINT_I18N[key];
  let text = entry ? (lang === 'en' ? entry.en : entry.id) : key;
  if (vars) {
    for (const [k, val] of Object.entries(vars)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(val));
    }
  }
  return text;
}

/**
 * Translates a built-in default template label (column header, signature label,
 * default custom note, or koli unit) into the selected document language.
 * Custom labels entered by admins are returned untouched.
 */
export function translateDefaultTemplateText(
  rawText: string | null | undefined,
  lang: PreferenceLanguage,
  fallbackKey?: string
): string {
  const trimmed = (rawText ?? '').trim();
  if (!trimmed) {
    return fallbackKey ? docT(lang, fallbackKey) : '';
  }
  const matchedKey = BUILTIN_ID_TO_KEY.get(trimmed.toLowerCase());
  if (matchedKey) {
    return docT(lang, matchedKey);
  }
  return trimmed;
}
