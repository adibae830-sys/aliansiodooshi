# Audit Modul Repair (Perbaikan / Servis) — LANGKAH 0

Dokumen ini merupakan hasil audit **read-only** sebelum memulai **Langkah 1 (Database `028_repair.sql`)** untuk modul **Repair** bergaya **Odoo 19 `repair`** di HerbaMaklon ERP. **Tidak ada kode aplikasi yang diubah pada tahap ini.**

---

## 1. Pemetaan Alur Odoo 19 ke ERP

### 1.1 Siklus Status Repair Order (RO)

| Status Odoo 19 (`repair.order`) | Status ERP | Aksi Pemicu | Efek Sistem (Stok, Lot, Dokumen) |
| --- | --- | --- | --- |
| `draft` (New) | `draft` | Buat RO baru / otomatis dari SO jasa / dari retur | Belum memotong stok; lot & expiry produk yang diperbaiki boleh kosong/draft; baris suku cadang bisa diedit bebas. |
| `confirmed` (Confirmed) | `confirmed` | **Confirm Repair** | Validasi produk utama, lokasi, dan kepemilikan lot; reservasi stok (opsional sesuai keputusan suku cadang) untuk baris `add`; kunci perubahan field inti tertentu. |
| `under_repair` (Under Repair) | `under_repair` | **Start Repair** | Catat `started_at` dan teknisi penanggung jawab (`responsible_user_id`); baris `add`/`remove`/`recycle` dapat dilengkapi lot/serial dan kuantitas aktual. |
| `done` (Repaired) | `done` | **End Repair** | Dalam 1 transaksi DB atomik: (1) validasi periode & kuantitas, (2) buat `stock_moves` untuk produk utama (sumber → tujuan) bila berpindah lokasi, (3) proses seluruh baris `add`, `remove`, dan `recycle`, (4) perbarui status kuantitas/lot, (5) catat `completed_at`, (6) buat `qc_inspections` bila QC pasca-perbaikan aktif, (7) tulis chatter `rep.msg.*` + `audit_logs`. |
| `cancel` (Cancelled) | `cancel` | **Cancel Repair** | Hanya dari `draft`/`confirmed`/`under_repair` (bebaskan reservasi). Bila pembatalan dari `done` diperlukan di masa depan, wajib membuat `stock_moves` pembalik atomik (tidak menghapus histori). |

### 1.2 Tipe Baris Suku Cadang (`repair_order_lines.line_type`)

| Tipe | Padanan Odoo 19 | Arah `stock_moves` saat `done` | Dampak Stok & Lot |
| --- | --- | --- | --- |
| `add` | Add (konsumsi suku cadang/material) | `component_location` (default `WH-SHI/RM` atau `WH-SHI/FG` sesuai kategori) → `product_dest_location` / lokasi produksi-repair | Mengurangi `stock_lots.qty_on_hand` komponen yang dipilih (validasi kecukupan & lot/expiry). Bila `under_warranty = true`, harga jual ke pelanggan otomatis `0`. |
| `remove` | Remove (komponen dilepas dari unit utama) | `product_source_location` / lokasi repair → `removed_parts_location` (lokasi baru untuk bagian lepas) | Menambah stok di lokasi bagian lepas dengan `stock_status` terpisah (mis. `available` non-jual atau `conditional_sort` / `quarantine`) dan lot baru/asal. |
| `recycle` | Recycle (komponen dilepas & didaur ulang / dapat dipakai ulang) | `product_source_location` / lokasi repair → `recycle_location` (lokasi baru daur ulang) | Menambah `stock_lots.qty_on_hand` di lokasi daur ulang agar dapat dipindahkan/dipakai ulang atau di-scrap secara terkendali. |

### 1.3 Garansi (`under_warranty`)

- Saat `under_warranty = true` pada header `repair_orders`:
  - Seluruh harga satuan tagihan (`unit_price`) pada baris suku cadang (`add`) dan pembuatan **quotation (SO)** otomatis bernilai **`0`**.
  - `under_warranty` tidak menghapus `unit_cost` internal — biaya suku cadang yang dipakai tetap tercatat untuk pelaporan biaya garansi/pemeliharaan (jika akuntansi diaktifkan).
  - Pembuatan quotation dari RO garansi tetap diperbolehkan (nilai `Rp 0` untuk bukti layanan purna jual) atau disembunyikan/diblokir sesuai keputusan pemilik.

### 1.4 Pemetaan Lokasi Gudang

| Peran Lokasi (Odoo 19) | Kondisi Saat Ini di ERP (`warehouse_locations`) | Pemetaan / Tambahan yang Diperlukan |
| --- | --- | --- |
| Lokasi Komponen (`location_parts_id`) | Sudah ada: `WH-SHI/RM`, `WH-SHI/Packaging`, `WH-SHI/FG` | **Dipakai ulang** (filter lokasi aktif milik `company_id`). |
| Produk Sumber (`product_location_src_id`) | Sudah ada: `WH-SHI/Quarantine`, `WH-SHI/Reject`, `WH-SHI/FG`, `WH-SHI/RM` | **Dipakai ulang**; untuk produk pelanggan/retur biasanya dari `WH-SHI/Quarantine` atau `WH-SHI/Reject`. |
| Produk Tujuan (`product_location_dest_id`) | Sudah ada: `WH-SHI/FG`, `WH-SHI/RM`, `WH-SHI/Quarantine` | **Dipakai ulang** (jika perlu QC ulang setelah repair, arahkan ke `WH-SHI/Quarantine` lalu release ke `WH-SHI/FG`). |
| Bagian Lepas (`parts_location_id` — Remove) | **Belum ada** (hanya ada `WH-SHI/Scrap` dan `WH-SHI/Reject`) | **Baru:** seed `WH-SHI/Repair-Removed` dengan `location_type = 'removed_parts'`. |
| Daur Ulang (`recycle_location_id` — Recycle) | **Belum ada** | **Baru:** seed `WH-SHI/Repair-Recycle` dengan `location_type = 'recycle'`. |
| Area Kerja Perbaikan (Opsional) | **Belum ada** (ada `WH-SHI/Production`) | **Opsional:** seed `WH-SHI/Repair` dengan `location_type = 'repair'` atau pakai ulang `WH-SHI/Production`. |

> **Temuan skema:** `warehouse_locations.location_type` di `src/db/migrations/001_multi_company_v2.sql:121` bertipe `TEXT NOT NULL` **tanpa CHECK constraint**. Sebelumnya `007_step5_gr_qc_reject_return.sql:11` sudah menambah nilai baru `'reject'` tanpa mengubah DDL tabel. Jadi penambahan `'removed_parts'`, `'recycle'`, dan (bila dipilih) `'repair'` aman dan idempotent.

### 1.5 Integrasi Lintas Dokumen

1. **Quotation (Sales Order) dari Repair Order (`Create Quotation`):**
   - Memanggil `createSalesOrder` (`src/db/erp.ts:3832`) untuk membuat `sales_orders` berstatus `draft` dengan `partner_id` dari RO.
   - Baris SO dibuat dari produk/jasa repair (dan baris `add` yang ditandai `to_invoice`/berharga > 0; jika `under_warranty = true`, harga `0`).
   - Tautkan `repair_orders.quotation_so_id` agar smart button dua arah berfungsi dan mencegah pembuatan quotation ganda.
2. **Repair Order dari Baris SO bertipe jasa `"Repair"`:**
   - Field `products.productType` sudah ada (`src/db/schema.ts:228`) dan UI form produk sudah menyediakan opsi `'service'` (`src/components/odoo/OdooProductFormSheet.tsx:1238,1251`).
   - Diperlukan penanda konfigurasi pada produk jasa (mis. kolom boolean `creates_repair_order` / kategori jasa repair, atau pengecekan tag/konfigurasi di pengaturan modul Repair) agar saat `confirmSalesOrder` (`src/db/erp.ts:5088`), baris SO berjenis jasa `"Repair"` otomatis membuat 1 `repair_orders` berstatus `draft` (dengan `source_so_id` dan `source_so_line_id`).
3. **Repair Order dari Transfer Retur:**
   - **Temuan penting:** Saat ini ERP **belum memiliki tabel/alur *customer return transfer*** terpisah. Yang tersedia baru:
     - `material_returns` (`005_step4_manufacturing_inventory.sql:157`) — retur sisa bahan dari `WH-SHI/Production` → `WH-SHI/RM` (bukan retur pelanggan).
     - `vendor_returns` (`007_step5_gr_qc_reject_return.sql:160`) — retur barang reject dari `WH-SHI/Reject` → Vendor.
     - `customer_delivery_orders` (`001_multi_company_v2.sql:262`) — Surat Jalan keluar dengan `stock_impact = 'none'`.
   - Artinya, integrasi "Buat RO dari transfer retur" **membutuhkan keputusan dulu**: apakah akan (a) dibuat fitur/dokumen *Customer Return* (penerimaan retur ke `WH-SHI/Quarantine`/`WH-SHI/Reject`) terlebih dahulu, (b) memicu RO dari `reject_records` / `qc_inspections` yang sudah ada, atau (c) hanya input manual RO dengan referensi nomor SJ/DO asal (`source_customer_do_id`) untuk tahap pertama.

---

## 2. Bagian ERP yang Dipakai Ulang

| Kebutuhan | Aset Existing di Repo | Lokasi File | Catatan Pemakaian Ulang |
| --- | --- | --- | --- |
| Gudang & lokasi fisik | `warehouses`, `warehouse_locations` | `src/db/schema.ts:257-281` | Tidak perlu ubah skema; cukup seed baris lokasi baru per gudang. |
| Pergerakan stok & audit trail | `stock_moves`, `stock_lots` | `src/db/schema.ts:283-343` | Pakai `source_doc_type = 'repair_order'`, `source_doc_id`, `source_doc_number`; ikuti pola `stock_scraps` (`020_scrap_unbuild_reorder_scheduler.sql`) dan `mo_unbuilds`. |
| Lot/Serial & Expiry Manual | `normalizeBatchLot`, `validateBatchLotFormat`, `checkLotProductUniqueness`, `checkLotExpiryConsistency` | `src/db/erp.ts:563-703`, `021_manual_lot_expiry.sql` | Validasi unik per `(company_id, product_id, lot_number)` dan konsistensi expiry tetap berlaku; draft boleh tanpa lot jika belum diproses. |
| Sales Order & Invoice | `sales_orders`, `sales_order_lines`, `invoices`, `invoice_lines`, `createSalesOrder`, `createTradingSalesInvoiceDraft`, `createShiServiceInvoiceDraft`, `postStep6Invoice`, `payStep6Invoice` | `src/db/schema.ts:585-648,1660-1710`, `src/db/erp.ts:3832`, `src/db/step6.ts:2130-2840` | Jangan buat sistem tagihan baru; quotation dan invoice mengalir lewat SO → Invoice existing. |
| Jurnal & Akuntansi | `assertOpenFiscalPeriod`, `createAndPostJournalEntryInTx`, `reverseJournalEntry` | `src/db/step7.ts:73,109,1503` | Dipakai **hanya jika ada biaya/jurnal khusus** (mis. pemakaian suku cadang garansi/internal atau jasa repair). COA existing sudah memiliki `61300010 Beban Pemeliharaan Mesin & CPOBAB`, `51100010`/`51100020`, `41100010`–`41100030` (`src/db/coa.ts:110-134`). |
| Chatter & Tracking i18n | Pola `po_messages` / `expense_report_messages` & UI `OdooExpenseChatter` / `OdooPurchaseChatter` | `024_po_messages.sql`, `027_expense_reports.sql`, `src/components/odoo/expenses/OdooExpenseChatter.tsx` | Simpan kode pesan terstruktur di `tracking_json` (mis. `{ code: 'rep.msg.stateChanged', from, to }`) dan render via `t()` di UI. |
| Penomoran Dokumen | `company_sequences` + `getNextCompanySequence(tx, companyId, 'REP', year)` | `src/db/schema.ts:131`, `src/db/companies.ts:1363` | `doc_type` adalah `TEXT` bebas. Format otomatis `${companyCode}/REP/${YYYY}/${0001}`. |
| Permission Modul & RBAC | `ALL_ERP_MODULES`, `MODULE_ACTION_CATALOG`, `defaultModulesForRoleByCompany`, `defaultActionsForRole`, `requirePermission`, `withCompanyContext`, `MATRIX_MODULES_ORDER` | `src/db/users.ts:13`, `src/db/companies.ts:83-210`, `src/middleware/auth.ts`, `src/components/odoo/UserAccessManagementPanel.tsx:49` | Tambahkan `'repair'` ke katalog aksi (mis. `view`, `create`, `edit`, `confirm`, `start`, `complete`, `cancel`, `create_quotation`, `configure`) dan matriks akses. |
| Pengaturan Terpadu | `SettingsSaveProvider`, `useRegisterSettingsSection`, `deepEqualSettings` | `src/components/odoo/SettingsSaveContext.tsx` | Pengaturan default Repair (lokasi default, flag QC pasca-repair, kebijakan penomoran/garansi) wajib didaftarkan ke `SettingsSaveProvider` di `OdooSettingsView.tsx` agar memakai satu tombol **Simpan**. |
| Komponen UI Bersama | `OdooListPage`, `OdooSearchBar`, `OdooSelectionBar`, `OdooExportDialog`, `DocumentPdfActionGroup`, `useGroupedRows` | `src/components/odoo/` | Tidak membuat tabel/toolbar baru; cetak PDF Bukti Perbaikan mengikuti `DocumentPdfActionGroup` + `X-Document-Language`. |
| QC Existing (bila dipilih) | `qc_inspections` | `src/db/schema.ts:1312` | Sudah punya `qc_stage` (`TEXT` bebas: `'incoming' | 'ipc'`). Jika QC pasca-repair aktif, tambah stage `'repair_final'` dan kolom nullable `repair_order_id`. |

---

## 3. Bagian yang Harus Baru (Rencana Migrasi `028_repair.sql`)

Migrasi terakhir saat ini adalah `027_expense_reports.sql` (`src/db/bootstrap.ts:719`). Maka migrasi berikutnya adalah **`src/db/migrations/028_repair.sql`** (idempotent, non-destruktif, dilengkapi RLS per company dan registrasi di `bootstrap.ts`).

### 3.1 Tabel Baru

1. **`repair_orders`** (header):
   - Identitas & relasi company: `id`, `company_id` (FK `companies`), `owner_company_id` (nullable FK `companies`), `repair_number` (unik per `company_id`, sequence `REP`).
   - Produk / objek yang diperbaiki: `product_id` (FK `products`, nullable jika mode mesin internal non-produk), `lot_id` (nullable FK `stock_lots`), `lot_number`, `expiry_date`, `qty` (`NUMERIC(12,3)`), `uom`.
   - Konteks pelanggan & sumber: `partner_id` (nullable FK `partners`), `source_so_id` (nullable FK `sales_orders`), `source_so_line_id` (nullable FK `sales_order_lines`), `quotation_so_id` (nullable FK `sales_orders`), `source_customer_do_id` (nullable FK `customer_delivery_orders`), `source_reject_id` (nullable FK `reject_records`).
   - Lokasi: `product_src_location`, `product_dest_location`, `parts_src_location`, `removed_location`, `recycle_location`.
   - Penanggung jawab & jadwal: `responsible_user_id` (nullable FK `users`), `scheduled_date`, `started_at`, `completed_at`.
   - Status & garansi: `state` (`CHECK IN ('draft', 'confirmed', 'under_repair', 'done', 'cancel')`), `under_warranty` (`BOOLEAN DEFAULT false`), `priority` (`'normal' | 'urgent'`), `internal_notes`, `diagnosis`.
   - Kesiapan migrasi Odoo & audit: `external_source`, `external_id` (unique index parsial), `created_by_user_id`, `created_at`, `updated_at`.
2. **`repair_order_lines`** (baris suku cadang):
   - `id`, `company_id`, `repair_order_id` (FK `repair_orders ON DELETE CASCADE`).
   - `line_type` (`CHECK IN ('add', 'remove', 'recycle')`).
   - `product_id` (FK `products`), `lot_id` (nullable FK `stock_lots`), `lot_number`, `expiry_date`.
   - `qty_demand` (`NUMERIC(12,3)`), `qty_done` (`NUMERIC(12,3)`), `uom`.
   - `src_location`, `dest_location` (override lokasi baris jika berbeda dari default header).
   - `unit_cost` (`INTEGER DEFAULT 0`), `unit_price` (`INTEGER DEFAULT 0`, otomatis `0` saat `under_warranty = true`).
   - `stock_move_id` (nullable FK `stock_moves`), `notes`, `external_source`, `external_id`, `created_at`.
3. **`repair_messages`** (chatter & tracking):
   - Struktur identik dengan `po_messages` (`024_po_messages.sql`) / `expense_report_messages` (`027_expense_reports.sql`):
     `id`, `company_id`, `repair_order_id` (FK `repair_orders ON DELETE CASCADE`), `user_id`, `type` (`'message' | 'note' | 'activity' | 'tracking' | 'attachment'`), `body`, `tracking_json`, `created_at`.

### 3.2 Jenis Lokasi Baru di `warehouse_locations` (Seed Idempotent)

Per gudang manufaktur / aktif sesuai keputusan cakupan company:
- `WH-SHI/Repair-Removed` — `location_type = 'removed_parts'` (Bagian Lepas dari Repair)
- `WH-SHI/Repair-Recycle` — `location_type = 'recycle'` (Hasil Daur Ulang dari Repair)
- *(Opsional)* `WH-SHI/Repair` — `location_type = 'repair'` (Area Kerja / Staging Perbaikan)

### 3.3 Perubahan Minimal pada Tabel Existing (Opsional, Additive)

- `products`: kolom nullable/default `creates_repair_order BOOLEAN NOT NULL DEFAULT false` (hanya jika otomasi dari SO jasa `"Repair"` diaktifkan).
- `qc_inspections`: kolom nullable `repair_order_id INTEGER REFERENCES repair_orders(id) ON DELETE SET NULL` (hanya jika QC pasca-repair diaktifkan).
- `company_settings`: kolom pengaturan default Repair (lokasi default, `repair_require_qc BOOLEAN DEFAULT false`) — terintegrasi ke `SettingsSaveProvider`.

---

## 4. Risiko Utama & Rencana Mitigasi

| Area Risiko | Risiko Spesifik | Mitigasi yang Direncanakan |
| --- | --- | --- |
| **Stok & Lot** | 1) Pemotongan stok ganda jika `add` dipotong saat `confirmed` dan dipotong lagi saat `done`.<br>2) Lot milik `trading_owned` atau `customer_owned` tercampur dengan `shi_owned`.<br>3) Barang lepas (`remove`) atau `recycle` masuk ke stok bebas `WH-SHI/RM` dan ikut terpakai produksi.<br>4) Mismatch lot & `expiry_date` manual terhadap aturan `021_manual_lot_expiry.sql`. | Lakukan pemotongan/penambahan `stock_lots` & `stock_moves` **hanya satu kali saat transisi ke `done`** (di dalam transaksi DB dengan `FOR UPDATE`); salin `ownership_type`, `owner_company_id`, dan `owner_partner_id` secara ketat; pisahkan lokasi `removed_parts` & `recycle`; wajibkan helper `validateBatchLotFormat`, `checkLotProductUniqueness`, dan `checkLotExpiryConsistency`. |
| **Penomoran Dokumen** | 1) Nomor `REP` bentrok lintas company.<br>2) Nomor melompat jika pembuatan quotation SO atau validasi stok gagal setelah sequence diambil.<br>3) Sequence `REP` belum muncul di UI Pengaturan Penomoran. | Pasang unique index `(company_id, repair_number)`; panggil `getNextCompanySequence` di dalam transaksi DB yang sama setelah seluruh validasi lolos; otomatis tampil di tabel `company_sequences` pada `OdooSettingsView.tsx` (sudah memakai `SettingsSaveProvider`). |
| **Status Sales Order** | `syncSalesOrderDeliveryAndInvoiceStatuses` (`src/db/step6.ts:204-258`) saat ini menghitung **semua** `sales_order_lines` dengan `line_type = 'product'` **tanpa** mengecualikan `products.productType = 'service'`. Jika baris jasa `"Repair"` ikut dihitung, `delivery_status` SO bisa tertahan di `partial` atau tidak pernah `delivered`/`to_invoice`. | Saat RO dari baris SO jasa `"Repair"` selesai (`done`), sinkronkan `qty_delivered` pada `source_so_line_id` secara eksplisit (atau ubah `syncSalesOrderDeliveryAndInvoiceStatuses` agar mengenali baris jasa repair) dan tambahkan unit test khusus sebelum mengubah perilaku SO existing. |
| **RLS & Multi-Company** | Kebocoran data RO antar perusahaan (`trading` vs `manufacturer_maklon`), atau user `trading` menulis langsung ke lokasi fisik `WH-SHI/...`. | Terapkan RLS ketat pada `repair_orders`, `repair_order_lines`, dan `repair_messages` (`SELECT` dengan `app_selected_company_ids()`; `INSERT/UPDATE/DELETE` dengan `company_id = app_active_company_id() AND app_user_has_company_access(company_id)`). Kunci aksi gudang fisik sesuai `company_role` bila disepakati. |
| **Retur Pelanggan Belum Ada** | Prompt menyebut pembuatan RO dari transfer retur, tetapi ERP belum punya tabel *customer return transfer* (baru `material_returns` dan `vendor_returns`). | Jangan menempelkan RO secara paksa ke `material_returns`/`vendor_returns` yang berbeda fungsi. Tentukan dulu sumber retur di keputusan pemilik sebelum membangun Langkah 1–2. |
| **Akuntansi Ganda** | Jika biaya suku cadang `add` sudah dijurnal melalui invoice/HPP penjualan lalu dijurnal ulang saat RO `done`, beban tercatat dua kali. | Tentukan sejak awal satu titik pengakuan jurnal: baik lewat SO/Invoice (untuk repair berbayar) atau jurnal beban pemeliharaan/garansi (untuk repair internal/garansi saja). |

---

## 5. Daftar Pertanyaan Keputusan untuk Pemilik (Satu Halaman)

Mohon konfirmasi 5 keputusan berikut sebelum kami memulai **Langkah 1 (Database `028_repair.sql`)**:

1. **Objek yang diperbaiki:**
   Apa fokus utama modul Repair ini?
   - [ ] Produk pelanggan / barang retur (eksternal, terkait `partner_id`, SO, dan stok `FG`/`Reject`).
   - [ ] Mesin / peralatan internal pabrik (internal, terkait pemeliharaan & `61300010`).
   - [ ] Keduanya (header mendukung mode eksternal & internal).

2. **Pemakaian suku cadang dari stok:**
   Apakah baris `add` / `remove` / `recycle` langsung memotong/menambah stok fisik (`stock_lots` & `stock_moves`) di gudang ERP saat RO `done`?
   - [ ] Ya, penuh (real `stock_moves` + validasi lot/expiry; termasuk seed lokasi `removed_parts` & `recycle`).
   - [ ] Hanya pencatatan dokumen dulu (tanpa mutasi stok otomatis di tahap awal).

3. **Kebutuhan Quotation / Invoice ke pelanggan:**
   Apakah hasil perbaikan perlu dapat dibuatkan Quotation (`sales_orders` draft) dan ditagihkan ke pelanggan via Invoice (kecuali garansi = Rp 0)?
   - [ ] Ya, termasuk tombol **Create Quotation**, otomatis RO dari baris SO jasa `"Repair"`, dan harga `0` saat `under_warranty = true`.
   - [ ] Ya untuk garansi/quotation saja, tanpa otomasi dari SO dulu.
   - [ ] Tidak perlu quotation/invoice ke pelanggan (cukup biaya internal/operasional).

4. **Hak akses: siapa yang boleh `confirm` / `start` / `end`:**
   Bagaimana pembagian peran yang diinginkan di matriks akses `repair`?
   - [ ] Standar bertingkat: `staff`/`sales` boleh buat & ajukan draft; `warehouse`/`manufacturing` boleh `confirm` & `start`; `production_leader`/`admin` boleh `end` & `cancel`; `accounting` boleh buat quotation/invoice.
   - [ ] Fleksibel: satu peran teknisi/gudang boleh `confirm`, `start`, dan `end`; `admin` memegang `configure` & `cancel`.
   - [ ] Khusus perusahaan manufaktur (`SHI`) saja, atau aktif di semua company termasuk `trading`?

5. **Kebutuhan QC setelah perbaikan:**
   Apakah unit yang selesai diperbaiki (`done`) wajib melewati inspeksi QC (`qc_inspections`) sebelum kembali ke lokasi `WH-SHI/FG`?
   - [ ] Ya, wajib masuk `WH-SHI/Quarantine` + buat `qc_inspections` (stage `'repair_final'`) sebelum release ke `WH-SHI/FG`.
   - [ ] Opsional (toggle di Pengaturan Repair lewat `SettingsSaveProvider`, default **tidak aktif**).
   - [ ] Tidak perlu QC setelah perbaikan.

*(Tambahan singkat terkait transfer retur:)* Karena ERP saat ini belum memiliki *Customer Return Transfer*, untuk tahap awal apakah cukup pembuatan RO manual dengan referensi nomor SJ/DO (`source_customer_do_id`) dan/atau dari `reject_records`, atau perlu dibuat alur *Customer Return* baru juga?

---

**Status:** Seluruh keputusan pemilik telah dikonfirmasi. **Langkah 1 (`028_repair.sql`) dan Langkah 2 (backend `/api/repair`)** telah diimplementasikan.

---

## 6. Keputusan Pemilik yang Dikonfirmasi & Tindak Lanjut Tertunda

1. **Objek:** Produk pelanggan / barang retur (eksternal: `partner_id`, SO, stok `FG`/`Reject`). Mode mesin internal tidak dibuat sekarang.
2. **Stok penuh (atomik 1x saat `done`):** Baris `add`/`remove`/`recycle` memotong/menambah `stock_lots` & `stock_moves` hanya satu kali dalam transaksi DB `FOR UPDATE` saat `done` (tanpa mutasi stok saat `confirmed`). Lokasi `<warehouse>/Repair-Removed` (`removed_parts`) dan `<warehouse>/Repair-Recycle` (`recycle`) di-seed untuk semua gudang dan output selalu berstatus non-jual (`stock_status = 'quarantine'`).
3. **Quotation / Invoice:** Endpoint `POST /api/repair/:id/create-quotation` (cek ganda via `quotation_so_id`), RO draft otomatis dari baris SO jasa dengan `creates_repair_order = true` saat `confirmSalesOrder`, harga `0` saat `under_warranty = true`. Penagihan tetap memakai alur SO → Invoice existing.
4. **QC pasca-perbaikan:** Opsional lewat `company_settings.repair_require_qc` (default `false`). Saat aktif dan RO `done`, unit masuk `<warehouse>/Quarantine` (`stock_status = 'quarantine'`) dan dibuatkan `qc_inspections` (`qc_stage = 'repair_final'`, `repair_order_id`).
5. **Hak akses modul `'repair'`:** Aksi `view`, `create`, `confirm`, `start`, `end`, `cancel`, `create_quotation`, `configure`. Aksi gudang fisik (`confirm`, `start`, `end`) dikunci ke `company_role === 'manufacturer_maklon'` di server dan default matriks peran (`trading` hanya `view` & `create` dengan referensi).
6. **Sumber retur:** RO manual dengan referensi `source_customer_do_id` dan endpoint `POST /api/repair/from-reject/:rejectId` (`source_reject_id`). Tidak ada tabel *Customer Return Transfer* baru.
7. **Akuntansi (penundaan tercatat):** Titik pengakuan tunggal tetap lewat SO → Invoice. **Tidak ada pembuatan jurnal baru di Langkah 1–2**, termasuk **biaya garansi (jurnal beban garansi / pemakaian suku cadang saat `under_warranty = true`)** yang ditunda ke tahap akuntansi lanjutan agar tidak terjadi pencatatan ganda.
8. **Status SO (`src/db/step6.ts`):** `computeSoDeliveryAndInvoiceStatuses` mengecualikan baris jasa Repair (`product_type = 'service' AND creates_repair_order = true`) dari penyebut pengiriman fisik saat baris fisik ada, dan RO `done` memperbarui `qty_delivered` baris jasa terkait lalu menyinkronkan status SO.

