# Panduan Modul Repair

Modul **Repair** meniru alur *Repair Order* (RO) Odoo untuk mengelola perbaikan produk pelanggan maupun barang retur dari gudang/reject.

---

## 1. Alur Status Repair Order

1. **New (`draft`)**  
   Dokumen baru dibuat secara manual, dari tombol **Buat dari Reject**, atau otomatis dari baris Sales Order (jasa yang ditandai `creates_repair_order`). Nomor otomatis memakai format `REP/...`.
2. **Confirmed (`confirmed`)**  
   Konfirmasi dilakukan oleh staf perusahaan manufaktur. Jika ada baris suku cadang tipe **Add** dengan stok kurang, sistem menampilkan **dialog peringatan kekurangan stok** (tetap bisa dilanjutkan atau dibatalkan).
3. **Under Repair (`under_repair`)**  
   Pengerjaan perbaikan dimulai oleh teknisi / gudang.
4. **Repaired (`done`)**  
   Saat perbaikan selesai, sistem memproses pergerakan stok (`stock_moves`) dan pembaruan `stock_lots` **satu kali dalam satu transaksi atomik**:
   - Baris **Add**: memotong stok suku cadang dari lokasi sumber suku cadang.
   - Baris **Remove**: memindahkan bagian lepas ke lokasi karantina non-jual (`WH-SHI/Repair-Removed`).
   - Baris **Recycle**: memindahkan barang/bagian daur ulang ke lokasi non-jual (`WH-SHI/Repair-Recycle`).
   - Jika pengaturan **Wajibkan QC pasca-perbaikan** aktif, sistem otomatis membuat dokumen inspeksi QC.
5. **Cancelled (`cancel`)**  
   Membatalkan RO. Dari status `Cancelled`, pengguna dengan izin `cancel` dapat mengembalikan RO ke **New** melalui tombol **Set to Draft**.

---

## 2. Peran, Hak Akses & Perusahaan

Pengaturan izin ada di **Pengaturan > User & Akun Tim** pada baris **Repair**.

Daftar aksi:
- `view`: melihat daftar & detail RO.
- `create`: membuat & mengedit draft RO (termasuk dari Reject).
- `confirm`, `start`, `end`: eksekusi fisik perbaikan — **hanya aktif untuk perusahaan manufaktur (`manufacturer_maklon`)**.
- `cancel`: membatalkan RO atau mengembalikan ke `New` (`Set to Draft`).
- `create_quotation`: membuat Sales Order Quotation dari RO (dicegah duplikasi lewat `quotation_so_id`).
- `configure`: membuka tab **Pengaturan > Repair**.

Ringkasan perbedaan perusahaan:
- **Perusahaan Manufaktur (`SHI`)**: dapat melihat, membuat, membuat quotation, serta menjalankan aksi fisik **Confirm / Start / End**.
- **Perusahaan Trading (`TRD`)**: hanya untuk administrasi, monitoring, dan pembuatan quotation. Tombol aksi fisik disembunyikan di UI dan ditolak oleh server.

---

## 3. Garansi & Quotation

- Centang **Dalam Garansi** akan otomatis menjadikan harga suku cadang = **0** pada estimasi dan quotation.
- Tombol **Create Quotation** membuat draft Sales Order baru dari baris suku cadang (`Add`). Jika sudah pernah dibuat, smart button **Sale Order** langsung membuka SO terkait.
- Tombol **Cetak PDF** menghasilkan PDF Repair Order melalui `/api/documents/repair_order/:id/pdf` dengan dukungan bahasa (`X-Document-Language`) dan logo perusahaan aktif.

---

## 4. Lokasi Gudang Default

Migrasi `028_repair.sql` menyiapkan lokasi default untuk setiap gudang yang ada:
- **Sumber Produk**: `WH-SHI/Quarantine`
- **Tujuan Produk**: `WH-SHI/FG`
- **Sumber Suku Cadang**: `WH-SHI/RM`
- **Bagian Dilepas (Non-Jual)**: `WH-SHI/Repair-Removed`
- **Daur Ulang (Non-Jual)**: `WH-SHI/Repair-Recycle`

Bagian lepas dan daur ulang berstatus non-jual / karantina sehingga tidak ikut terpakai oleh produksi.

---

## 5. Pengaturan Repair

Buka **Pengaturan > Repair**:
- **Wajibkan QC pasca-perbaikan** (default: **nonaktif**).
- **Lokasi Gudang Default** untuk sumber produk, tujuan produk, suku cadang, bagian lepas, dan daur ulang.
- Tidak ada tombol simpan terpisah: semua perubahan disimpan melalui tombol **Simpan** terpadu di bilah atas Pengaturan (`SettingsSaveProvider`).

---

## 6. Cara Pengujian

1. **Tanpa Database (statis di repo/container)**:
   ```bash
   npx tsx verify_repair.ts
   npx tsx verify_repair_ui.ts
   npm run check:i18n
   npm run lint
   npm run build
   ```
2. **Dengan Database Aktif**:
   - **Wajib backup database terlebih dahulu** sebelum menjalankan migrasi `028_repair.sql`.
   - Aktifkan izin `repair` pada user uji di **Pengaturan > User & Akun Tim**.
   - Uji pembuatan RO manual (pastikan validasi lot wajib untuk produk ber-lot), buat dari Reject, uji peringatan kekurangan stok saat **Confirm**, jalankan **Start → End**, periksa smart button **Pergerakan Stok**, cetak PDF, dan uji pembuatan **Quotation**.
   - Uji pergantian perusahaan ke Trading untuk memastikan tombol fisik (`Confirm`, `Start`, `End`) tersembunyi.
   - Uji **Pengaturan > Repair** (toggle QC + ubah lokasi → simpan lewat tombol Simpan terpadu di atas).
