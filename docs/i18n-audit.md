# Audit i18n — Teks Bahasa Indonesia Hardcode (`src/**/*.tsx`)

Terakhir diperbarui: `2026-12-22T08:23:33.482Z`
Perintah cek ulang: `npx tsx scripts/find-hardcoded-text.ts --write-report`

## Ringkasan

- Total file `.tsx` dipindai: **55**
- File dengan teks Indonesia di luar `t()` / `tm()`: **42**
- Total temuan: **2989**

## Jumlah Temuan per File

| File | Jumlah | Status Tahap |
|---|---:|---|
| `src/App.tsx` | 371 | Tahap 1 (Umum) |
| `src/components/odoo/OdooPurchaseView.tsx` | 269 | Tahap 3 (Purchase) |
| `src/components/odoo/ManufacturingOrderDetailView.tsx` | 260 | Tahap 4 (Manufacturing) |
| `src/components/odoo/OdooQualityView.tsx` | 223 | Tahap 5 (Inventory/QC/SF) |
| `src/components/odoo/OdooInventoryView.tsx` | 190 | Tahap 5 (Inventory/QC/SF) |
| `src/components/odoo/OdooManufacturingView.tsx` | 161 | Tahap 4 (Manufacturing) |
| `src/components/odoo/OdooSettingsView.tsx` | 151 | Tahap 1 (Umum) |
| `src/components/odoo/OdooProductFormSheet.tsx` | 124 | Tahap 5 (Inventory/QC/SF) |
| `src/components/odoo/OdooInventoryReceiptsView.tsx` | 123 | Tahap 5 (Inventory/QC/SF) |
| `src/components/odoo/OdooInventoryMfgOpsView.tsx` | 119 | Tahap 5 (Inventory/QC/SF) |
| `src/components/odoo/OdooAccountingView.tsx` | 114 | Tahap 6 (Accounting/Contacts/Users) |
| `src/components/odoo/OdooStep6DeliveryPanel.tsx` | 94 | Tahap 5 (Inventory/QC/SF) |
| `src/components/odoo/ManufacturingSubViews.tsx` | 88 | Tahap 4 (Manufacturing) |
| `src/components/odoo/OdooWarehouseQuarantineRejectView.tsx` | 78 | Tahap 5 (Inventory/QC/SF) |
| `src/components/odoo/OdooChartOfAccountsView.tsx` | 61 | Tahap 6 (Accounting/Contacts/Users) |
| `src/components/ErpModals.tsx` | 60 | Tahap 1 (Umum) |
| `src/components/odoo/UserAccessManagementPanel.tsx` | 59 | Tahap 6 (Accounting/Contacts/Users) |
| `src/components/odoo/DocumentPrintTemplatesPanel.tsx` | 39 | Tahap 1 (Umum) |
| `src/components/odoo/OdooProductBomSubView.tsx` | 35 | Tahap 4 (Manufacturing) |
| `src/components/odoo/OdooPurchaseFormSheet.tsx` | 31 | Tahap 3 (Purchase) |
| `src/components/odoo/OdooPurchaseChatter.tsx` | 30 | Tahap 3 (Purchase) |
| `src/components/odoo/OdooProductForecastView.tsx` | 29 | Tahap 5 (Inventory/QC/SF) |
| `src/components/odoo/OdooProductMovesSubView.tsx` | 28 | Tahap 5 (Inventory/QC/SF) |
| `src/components/InventoryModule.tsx` | 26 | Tahap 5 (Inventory/QC/SF) |
| `src/components/OverviewModule.tsx` | 24 | Legacy (tidak diimpor App.tsx) |
| `src/components/ManufacturingModule.tsx` | 21 | Tahap 4 (Manufacturing) |
| `src/components/ShiLoginScreen.tsx` | 20 | Tahap 1 (Umum) |
| `src/components/odoo/OdooContactsView.tsx` | 20 | Tahap 6 (Accounting/Contacts/Users) |
| `src/components/ProcurementModule.tsx` | 19 | Legacy (tidak diimpor App.tsx) |
| `src/components/odoo/OdooComponentPickingSheet.tsx` | 19 | Tahap 5 (Inventory/QC/SF) |
| `src/components/SalesModule.tsx` | 18 | Tahap 2 (Sales) |
| `src/components/odoo/OdooShopFloorView.tsx` | 15 | Tahap 5 (Inventory/QC/SF) |
| `src/context/AuthContext.tsx` | 15 | Legacy (tidak diimpor App.tsx) |
| `src/components/ShiPendingApprovalScreen.tsx` | 14 | Tahap 1 (Umum) |
| `src/components/AccountingModule.tsx` | 12 | Tahap 6 (Accounting/Contacts/Users) |
| `src/components/odoo/OdooExecutiveDashboard.tsx` | 10 | Tahap 1 (Umum) |
| `src/components/PartnersModule.tsx` | 6 | Tahap 6 (Accounting/Contacts/Users) |
| `src/components/BomModule.tsx` | 5 | Tahap 4 (Manufacturing) |
| `src/components/odoo/OdooSalesFormSheet.tsx` | 4 | Tahap 2 (Sales) |
| `src/components/odoo/DocumentPdfActionGroup.tsx` | 2 | Tahap 1 (Umum) |
| `src/components/odoo/OdooAppSwitcher.tsx` | 1 | Tahap 1 (Umum) |
| `src/components/odoo/OdooSalesView.tsx` | 1 | Tahap 2 (Sales) |

## Daftar Pengecualian

- `src/lib/i18n.tsx`: kamus sumber `ERP_I18N` & `MENU_LABEL_EN`.
- `src/components/ui/OrbitLoadingPillDemo.tsx`: demo internal (bukan bagian runtime ERP).
- Data pengguna (nama produk, vendor, pelanggan, nomor dokumen, catatan, nama perusahaan, nama lot) dan nama merek (`PT Sumber Herbal Indonesia`, `TRD`, `SHI`, `CPOBAB`, `BPOM`, `Odoo`, dsb.).
- **Tahap 2 (Sales):**
  - `OdooExportModal.tsx`: tidak ada lagi di repositori (sudah digabung ke `src/components/odoo/OdooExportDialog.tsx` dan bersih dengan 0 temuan sejak Tahap 1).
  - `src/components/SalesModule.tsx` (18 temuan): kode legacy yang tidak direferensikan / tidak diimpor oleh `App.tsx`.
  - `src/components/odoo/OdooSalesFormSheet.tsx` (4 temuan — L316, L323, L421, L452): nilai default internal/database (`'Penjualan'`, `'Secepatnya, dengan pesanan yang tertunda'`) yang dipertahankan sesuai aturan agar nilai tersimpan di database tidak berubah; seluruh label tampilan UI sudah memakai `t(...)`.
  - `src/components/odoo/OdooSalesView.tsx` (1 temuan — L3309): *false positive* pemindai *template literal* pada baris `a.download = ...` setelah `exportSalesReportCsv`.
  - `src/components/odoo/TradingMaklonPoQueue.tsx` & `src/components/odoo/OdooSalesSubViews.tsx`: **0 temuan**.

## Sampel Temuan (maks. 5 per file)

### `src/App.tsx`
- L74 (`Manufaktur`): `Manufaktur`
- L75 (`Kualitas`): `Kualitas`
- L79 (`Akuntansi`): `Akuntansi`
- L80 (`Kontak`): `Kontak`
- L81 (`Pengaturan`): `Pengaturan`

### `src/components/odoo/OdooPurchaseView.tsx`
- L175 (`Dikirim`): `PPw Dikirim`
- L176 (`Pembelian`): `Order Pembelian`
- L177 (`Diterima`): `Diterima`
- L222 (`Perusahaan`): `Perusahaan`
- L223 (`Pembeli`): `Pembeli`

### `src/components/odoo/ManufacturingOrderDetailView.tsx`
- L300 (`baru`): `baru saja`
- L306 (`baru`): `baru saja`
- L317 (`Riwayat`): `Riwayat`
- L332 (`Hari Ini`): `Hari Ini (Today)`
- L998 (`Produksi`): `Tim Produksi`

### `src/components/odoo/OdooQualityView.tsx`
- L122 (`Penerimaan`): `Penerimaan`
- L123 (`Manufaktur`): `Manufaktur`
- L124 (`Pengiriman`): `Pengiriman`
- L128 (`Gagal`): `Lulus - Gagal`
- L134 (`Perlu`): `Perlu Dicek`

### `src/components/odoo/OdooInventoryView.tsx`
- L210 (`Umum`): `Gambaran Umum Inventaris`
- L211 (`Terima`): `Antrean Picking & Terima FG`
- L212 (`Gudang`): `Karantina QC, Sortir & Gudang Reject`
- L213 (`Penerimaan`): `Penerimaan`
- L214 (`Pengiriman`): `Order Pengiriman`

### `src/components/odoo/OdooManufacturingView.tsx`
- L313 (`Bahan`): `Cek Bahan`
- L316 (`Lolos`): `Lolos QC`
- L317 (`Selesai`): `Selesai`
- L338 (`Mulai`): `Mulai`
- L339 (`Produk`): `Produk`

### `src/components/odoo/OdooSettingsView.tsx`
- L161 (`Akuntansi`): `Akuntansi`
- L164 (`Manufaktur`): `Manufaktur`
- L165 (`Kualitas`): `Kualitas`
- L167 (`Kontak`): `Kontak`
- L172 (`Pengaturan`): `Pengaturan`

### `src/components/odoo/OdooProductFormSheet.tsx`
- L88 (`Terima`): `Terima BB/BK dari CV ke SHI Stock`
- L89 (`Terima`): `Terima BB/BK dari CV ke GSF Stock`
- L551 (`Simpan`): `Simpan produk terlebih dahulu sebelum membuka Prakiraan, BOM, atau Riwayat Pergerakan.`
- L579 (`biaya`): `biaya`
- L644 (`Produk`): `Produk ini belum memiliki Formula (BoM) terdaftar.`

### `src/components/odoo/OdooInventoryReceiptsView.tsx`
- L101 (`Kontak`): `Kontak`
- L102 (`Penanggung Jawab`): `Penanggung Jawab`
- L103 (`Tanggal`): `Tanggal Terjadwal`
- L104 (`Produk`): `Ketersediaan Produk`
- L105 (`waktu`): `Batas waktu`

### `src/components/odoo/OdooInventoryMfgOpsView.tsx`
- L75 (`Mulai`): `Mulai`
- L77 (`waktu`): `Batas waktu`
- L78 (`Produk`): `Produk`
- L79 (`Nomor`): `Nomor Seri/Lot`
- L80 (`Daftar`): `Daftar Kebutuhan Material (BOM)`

### `src/components/odoo/OdooAccountingView.tsx`
- L283 (`Pelanggan`): `Faktur Pelanggan`
- L284 (`Nota Kredit`): `Nota Kredit`
- L285 (`Pelanggan`): `Pembayaran Pelanggan`
- L286 (`Penjualan`): `Produk Penjualan`
- L287 (`Pelanggan`): `Pelanggan`

### `src/components/odoo/OdooStep6DeliveryPanel.tsx`
- L99 (`ke Gudang`): `Dikirim ke Gudang`
- L101 (`Selesai`): `Selesai Dikirim`
- L102 (`Dibatalkan`): `Dibatalkan`
- L108 (`Gudang`): `Siap Validasi Gudang`
- L109 (`Stok`): `Tervalidasi (Stok Dipotong 1x)`

### `src/components/odoo/ManufacturingSubViews.tsx`
- L36 (`Dikonfirmasi`): `Dikonfirmasi`
- L36 (`Bahan`): `Cek Bahan`
- L37 (`Dalam Proses`): `Dalam Proses`
- L38 (`Dalam Proses`): `Dalam Proses`
- L39 (`Lolos`): `Lolos QC`

### `src/components/odoo/OdooWarehouseQuarantineRejectView.tsx`
- L208 (`Produk`): `Produk #{expr}`
- L225 (`Produk`): `Produk #{expr}`
- L360 (`Lokasi`): `Lokasi WH-SHI/Quarantine (Belum Available)`
- L365 (`Gudang`): `Antrean Sortir Gudang`
- L369 (`Keputusan`): `Keputusan QC Lulus Bersyarat (Input OK / NG)`

### `src/components/odoo/OdooChartOfAccountsView.tsx`
- L26 (`Piutang`): `Piutang`
- L29 (`Tidak`): `Aset Tidak Lancar`
- L30 (`Utang`): `Utang`
- L33 (`Tidak`): `Kewajiban Tidak Lancar`
- L35 (`Tahun`): `Penghasilan Tahun Berjalan`

### `src/components/ErpModals.tsx`
- L199 (`Terjadi kesalahan`): `Terjadi kesalahan.`
- L210 (`Baru`): `Buat Sales Order Maklon Baru`
- L211 (`Produk`): `Buat Formula Produk (BoM) Baru`
- L212 (`Bahan Baku`): `Tambah Produk Jadi / Bahan Baku`
- L213 (`Gudang`): `Catat Lot Stok Masuk Gudang`

### `src/components/odoo/UserAccessManagementPanel.tsx`
- L37 (`Tambah`): `Tambah`
- L39 (`Hapus`): `Hapus`
- L49 (`Gudang`): `Inventaris & Gudang`
- L50 (`Manufaktur`): `Manufaktur & Produksi`
- L51 (`Akuntansi`): `Akuntansi`

### `src/components/odoo/DocumentPrintTemplatesPanel.tsx`
- L73 (`Catatan`): `Catatan`
- L75 (`Tanda Tangan`): `Tanda Tangan`
- L134 (`Simpan`): `Batch FG129 · Simpan sejuk`
- L154 (`PENJUALAN`): `FAKTUR PENJUALAN`
- L156 (`PENJUALAN`): `FAKTUR PENJUALAN`

### `src/components/odoo/OdooProductBomSubView.tsx`
- L135 (`Produk`): `Produk`
- L139 (`Umum`): `Formula Umum`
- L206 (`wajib diisi`): `Referensi BoM wajib diisi.`
- L210 (`Tambahkan`): `Tambahkan minimal 1 baris komponen bahan di tab Komponen.`
- L252 (`Baru`): `Baru`

### `src/components/odoo/OdooPurchaseFormSheet.tsx`
- L173 (`Gudang`): `Gudang PT Sentra Herbal Internasional (WH-SHI/RM)`
- L253 (`Gudang`): `EXW - Pabrik / Gudang Supplier`
- L566 (`Pembeli`): `Pembeli`
- L589 (`Produk Jadi`): `Jasa Maklon Produk Jadi`
- L645 (`Produk Jadi`): `Jasa Maklon Produk Jadi`

### `src/components/odoo/OdooPurchaseChatter.tsx`
- L89 (`Hari ini`): `Hari ini, {expr}:{expr}`
- L156 (`Gagal memuat`): `Gagal memuat riwayat chatter PO.`
- L208 (`pesan`): `Tulis pesan terlebih dahulu.`
- L208 (`catatan`): `Tulis catatan terlebih dahulu.`
- L215 (`wajib diisi`): `Ringkasan aktivitas wajib diisi.`

### `src/components/odoo/OdooProductForecastView.tsx`
- L159 (`Produk`): `Produk`
- L159 (`Masuk`): `Barang Masuk`
- L159 (`Keluar`): `Keluar`
- L175 (`Laporan`): `Laporan-Prakiraan-{expr}.csv`
- L230 (`Perbarui`): `Perbarui Kuantitas`

### `src/components/odoo/OdooProductMovesSubView.tsx`
- L78 (`Hari Ini`): `Hari Ini`
- L79 (`Produk`): `Kuantitas Produk Diupdate ({expr}) — {expr}`
- L81 (`Penyesuaian`): `Penyesuaian inventaris`
- L113 (`Bahan`): `Titipan Bahan Klien`
- L150 (`Pelanggan`): `Partner Locations/Pelanggan`

### `src/components/InventoryModule.tsx`
- L38 (`Lokasi`): `Stok per Lot & Lokasi (`
- L48 (`Bahan`): `Master Bahan & Produk (`
- L57 (`Terima`): `+ Terima / Sesuaikan Lot`
- L63 (`Tambah`): `+ Tambah Produk / Bahan`
- L73 (`Semua`): `Semua Lokasi`

### `src/components/OverviewModule.tsx`
- L50 (`Produksi`): `Batch Produksi Berjalan`
- L60 (`Pengadaan`): `Pengadaan & Titipan Klien`
- L69 (`Piutang`): `Piutang Invoice Klien`
- L86 (`dikonfirmasi`): `Produksi otomatis berjalan saat Sales Order dikonfirmasi dengan pengecekan bahan pabrik...`
- L93 (`Buka`): `Buka Sales Order →`

### `src/components/ManufacturingModule.tsx`
- L13 (`Bahan`): `1. Cek Bahan`
- L16 (`Lolos`): `4. Lolos QC`
- L17 (`Selesai`): `5. Selesai Batch`
- L63 (`Daftar`): `Daftar Manufacturing Order (`
- L109 (`Belum ada`): `Belum ada perintah produksi. Konfirmasi Sales Order untuk membuat MO otomatis.`

### `src/components/ShiLoginScreen.tsx`
- L114 (`Produksi`): `Produksi`
- L204 (`Masuk`): `Masuk`
- L215 (`Daftar`): `Daftar Akun`
- L223 (`Kembali`): `Selamat Datang Kembali, Silahkan Log In Untuk Membuka Sistem`
- L224 (`karyawan`): `Buat akun karyawan SHI`

### `src/components/odoo/OdooContactsView.tsx`
- L115 (`Kontak`): `Nama Kontak`
- L128 (`Telepon`): `Telepon`
- L131 (`Alamat`): `Alamat`
- L132 (`Catatan`): `Catatan`
- L147 (`Bahan`): `Supplier Bahan`

### `src/components/ProcurementModule.tsx`
- L29 (`Bahan`): `Purchase Order ke Supplier (Bahan Disediakan Pabrik)`
- L32 (`bahan`): `Otomatis dibuat saat bahan milik pabrik kurang untuk Manufacturing Order.`
- L47 (`Bahan Baku`): `Bahan Baku / Kemasan`
- L52 (`Aksi`): `Aksi`
- L78 (`Stok`): `Stok Umum`

### `src/components/odoo/OdooComponentPickingSheet.tsx`
- L236 (`Kembali`): `Kembali`
- L327 (`Konfirmasi`): `Konfirmasi Terima di Produksi`
- L391 (`Bahan`): `Owner Bahan:`
- L446 (`Gudang`): `Dipick Gudang`
- L454 (`Diterima`): `Diterima Produksi`

### `src/components/SalesModule.tsx`
- L56 (`Semua`): `Semua`
- L58 (`Produksi`): `Produksi`
- L59 (`Siap Kirim`): `Siap Kirim`
- L60 (`Terkirim`): `Terkirim`
- L82 (`Cari`): `Cari nomor SO, klien, produk...`

### `src/components/odoo/OdooShopFloorView.tsx`
- L27 (`Bahan`): `1. Cek Bahan`
- L29 (`Mulai`): `Mulai Timbang & Ekstraksi`
- L35 (`Lanjut`): `Lanjut Filling & Kemas`
- L41 (`Kirim`): `Kirim ke Validasi & QC`
- L45 (`Masuk`): `4. Lolos QC (Siap Masuk FG)`

### `src/context/AuthContext.tsx`
- L112 (`selesai`): `Jendela masuk Google ditutup sebelum proses selesai.`
- L114 (`atau`): `Pop-up Google diblokir oleh browser. Izinkan pop-up atau masuk menggunakan Email & Kata...`
- L116 (`belum`): `Domain situs ini belum didaftarkan di Firebase Authorized domains. Anda tetap dapat mas...`
- L279 (`Gagal memuat`): `Gagal memuat preferensi personal.`
- L302 (`Gagal menyimpan`): `Gagal menyimpan preferensi personal.`

### `src/components/ShiPendingApprovalScreen.tsx`
- L27 (`tidak ditemukan`): `Sesi Anda tidak ditemukan. Silakan masuk kembali.`
- L29 (`menunggu persetujuan`): `Status akun masih menunggu persetujuan Administrator.`
- L33 (`disetujui`): `Akun disetujui, namun modul kerja belum dibuka oleh Administrator.`
- L98 (`Menunggu`): `Menunggu Penugasan Modul Kerja`
- L99 (`Menunggu Persetujuan`): `Menunggu Persetujuan Administrator`

### `src/components/AccountingModule.tsx`
- L41 (`Lunas`): `Pendapatan Klien (Lunas)`
- L47 (`Piutang`): `Piutang Klien (Belum Dibayar)`
- L53 (`Bahan Baku`): `Hutang Supplier Bahan Baku`
- L62 (`Semua`): `Semua Jurnal`
- L64 (`Tagihan`): `Tagihan Supplier (Vendor Bill)`

### `src/components/odoo/OdooExecutiveDashboard.tsx`
- L197 (`Gagal memuat`): `; })(); const [dateFrom, setDateFrom] = useState(yearStartIso); const [dateTo, setDateT...`
- L350 (`Gagal`): `); await loadSummary(); } catch (e: unknown) { setIntegrityMsg(e instanceof Error ? e.m...`
- L370 (`Tanggal`): `, isEn ? ['SO No.', 'Date', 'Customer', 'Scope', 'Status', 'Delivery', 'Billing', 'Qty ...`
- L392 (`Tanggal`): `, isEn ? ['PO No.', 'Scope', 'Supplier', 'Date', 'Status', 'Qty', 'Total Cost', 'GR Cou...`
- L411 (`Bahan`): `, isEn ? ['MO No.', 'Lot', 'Product', 'Stage', 'Material Status', 'Target', 'Produced',...`

### `src/components/PartnersModule.tsx`
- L12 (`Bahan`): `Daftar Klien Maklon & Supplier Bahan Herbal`
- L18 (`Tambah`): `+ Tambah Mitra`
- L26 (`Nama Perusahaan`): `Nama Perusahaan / Brand`
- L29 (`Kontak`): `Kontak`
- L31 (`Catatan`): `Catatan`

### `src/components/BomModule.tsx`
- L46 (`Umum`): `Formula Umum`
- L53 (`Bahan`): `Jasa Maklon + Estimasi Bahan Pabrik / Unit`
- L67 (`Bahan`): `Komponen Bahan / Kemasan`
- L70 (`Biaya`): `Estimasi Biaya Pabrik`
- L111 (`Belum ada`): `Belum ada Formula (BoM).`

### `src/components/odoo/OdooSalesFormSheet.tsx`
- L316 (`Penjualan`): `Penjualan`
- L323 (`pesanan`): `Secepatnya, dengan pesanan yang tertunda`
- L421 (`Penjualan`): `Penjualan`
- L452 (`pesanan`): `Secepatnya, dengan pesanan yang tertunda`

### `src/components/odoo/DocumentPdfActionGroup.tsx`
- L91 (`Gagal`): `Gagal mengunduh PDF.`
- L117 (`Gagal`): `Gagal menyiapkan dokumen PDF.`

### `src/components/odoo/OdooAppSwitcher.tsx`
- L227 (`nama`): `lengkapi nama badan hukum`

### `src/components/odoo/OdooSalesView.tsx`
- L3309 (`Ekspor`): `; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObje...`
