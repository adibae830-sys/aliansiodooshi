# Audit Kesiapan Impor Data Odoo ke HerbaMaklon ERP

> **Status:** Langkah 0 — Audit & Rancangan Saja (tidak ada perubahan kode, migrasi, atau data).  
> **Cakupan:** 15 entitas inti, strategi saldo awal vs riwayat penuh, rancangan UI/API `<OdooImportDialog>`, isu multi-company/ownership/lot/mata uang, serta daftar pertanyaan keputusan pemilik.  
> **Basis verifikasi:** `src/db/schema.ts`, `src/db/migrations/001`–`031`, `src/db/coa.ts`, `src/db/companies.ts`, `src/db/step7.ts`, `src/server/createApp.ts`, `src/server/expenseReports.ts`, `src/server/repair.ts`, `src/middleware/auth.ts`, `src/lib/spreadsheetExport.ts`, `vercel.json`, `package.json`, dan `docs/expenses-migration-plan.md`.

---

## Ringkasan Eksekutif

- **Hanya 2 dari 15 area** (Expenses & Repair) yang sudah memiliki `external_source` + `external_id` + partial unique index + helper impor internal idempotent (`importExpenseReportHistoricalInTx` dan `importRepairOrderHistoricalInTx`).
- **1 area (Chart of Accounts)** memiliki endpoint impor lama (`POST /api/accounts/import`), namun belum memakai `external_id`, memotong diam-diam di 200 baris (`rows.slice(0, 200)`), tanpa dry-run server, tanpa proteksi formula injection, dan tanpa pembatalan batch.
- **2 konsep Odoo (UoM & Kategori Produk)** belum memiliki tabel master — keduanya tersimpan sebagai teks bebas (`products.uom`, `products.category`).
- **Temuan keamanan penting:** tabel `partners` dan `products` belum mengaktifkan Row Level Security (`ENABLE ROW LEVEL SECURITY`) pada migrasi `001`–`031` karena desain awal `is_shared = true` (isolasi masih di layer aplikasi).
- **Temuan tipe data penting:**
  - `purchase_order_lines.tax_rate`, `products.sales_tax_rate`, dan `products.purchase_tax_rate` masih bertipe `INTEGER`, berbeda dari `tax_configurations.rate`, `sales_order_lines.tax_rate`, `invoice_lines.tax_rate`, dan tabel Repair yang sudah `NUMERIC(5,2)`.
  - Seluruh nilai moneter utama di `sales_orders`, `purchase_orders`, `invoices`, `payments`, `journal_entries`, dan `journal_items` bertipe `INTEGER` (Rupiah penuh tanpa desimal) dan belum memiliki kolom kurs (`exchange_rate` / `amount_currency`).
- **Rekomendasi utama:** gunakan strategi **Hibrida — Master Data + Saldo Awal Akuntansi & Stok per Cut-Off Date** untuk go-live awal, bukan riwayat penuh seluruh transaksi Odoo bertahun-tahun.

---

## 1. Status Skema (`external_source` / `external_id` + Unique Index) & Rencana Migrasi `032+`

Konvensi standar mengikuti migrasi `027_expense_reports.sql`, `028_repair.sql`, dan `029_repair_odoo_parity.sql`:
- `external_source TEXT` (nullable) — contoh `'odoo_prod'`, `'odoo_shi'`, atau untuk impor UI `'ui_import:<entitas>:<batch_id>'`.
- `external_id TEXT` (nullable) — ID record sumber dari Odoo (mis. `res.partner.id`) atau kunci natural stabil.
- Partial unique index: `ON <table> (company_id, external_source, external_id) WHERE external_source IS NOT NULL AND external_id IS NOT NULL`.
- Untuk tabel `is_shared = true` (`partners`, `products`, `boms`) bila `company_id` bisa `NULL`, gunakan `COALESCE(company_id, 0)` pada unique index agar baris shared tidak lolos duplikasi (`NULL != NULL` di PostgreSQL).

| # | Entitas | Tabel ERP | `external_source` / `external_id` | Unique Index Existing | RLS Aktif? | Status Impor Existing | Rencana Migrasi |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **Chart of Accounts** | `chart_of_accounts` | Belum | Non-unik `idx_coa_company_code(company_id, code)` (`010:119`) | Ya (`002`, `003`) | Ada parsial: `POST /api/accounts/import` (`src/db/coa.ts:689`) | **`032`**: tambah kolom + partial unique + unique `(company_id, code)` (setelah deduplikasi). |
| 2 | **Pajak** | `tax_configurations` | Belum | Unik `uniq_tax_configs_code_per_company(company_id, code)` (`010:103`) | Ya (`003:465`) | Belum | **`032`**: tambah kolom + partial unique. |
| 3 | **UoM** | *(tidak ada tabel)* — teks di `products.uom` & baris dokumen | N/A | N/A | N/A | Belum | **Opsi A (disarankan awal):** tabel alias/kamus normalisasi di kode. **Opsi B:** migrasi **`032`** buat `uoms` (+ faktor konversi) jika multi-UoM wajib. |
| 4 | **Kategori Produk** | *(tidak ada tabel)* — teks `products.category` (`finished_good`\|`raw_material`\|`packaging`) | N/A | N/A | N/A | Belum | **Opsi A (disarankan awal):** mapping kategori Odoo → 3 nilai kanonik. **Opsi B:** buat `product_categories` bila hierarki/akun per kategori dibutuhkan. |
| 5 | **Partner** | `partners` | Belum | Tidak ada (hanya PK `id`) | **Belum** *(is_shared)* | Belum | **`033`**: tambah kolom + partial unique `(COALESCE(company_id, 0), external_source, external_id)` + evaluasi RLS. |
| 6 | **Produk** | `products` | Belum | Tidak ada (bahkan `sku` belum unik!) | **Belum** *(is_shared)* | Belum | **`033`**: tambah kolom + partial unique `COALESCE(company_id, 0)` + evaluasi unique `(COALESCE(company_id, 0), upper(btrim(sku)))` + selaraskan `sales_tax_rate`/`purchase_tax_rate` ke `NUMERIC(5,2)`. |
| 7 | **BoM + Komponen** | `boms`, `bom_lines`, `bom_byproducts`, `bom_operations` | Belum (keempat tabel) | Tidak ada pada `(company_id, code, version)` | Ya (`005`, `018`, `019`) | Belum | **`034`**: tambah kolom + partial unique di keempat tabel + cek index `(COALESCE(company_id, 0), code, version)` di `boms`. |
| 8 | **Stok per Lot** | `stock_lots` (+ `stock_moves`) | Belum | **Tidak ada** di `stock_lots` *(index `021:38` hanya di `manufacturing_orders`)* | Ya (`002`, `003`) | Belum | **`034`**: tambah kolom + partial unique di `stock_lots` & `stock_moves` + unique opsional untuk kombinasi `(company_id, product_id, upper(btrim(lot_number)), location_id, ownership_type, COALESCE(owner_partner_id, 0))`. |
| 9 | **Sales Order + baris** | `sales_orders`, `sales_order_lines` | Belum | `uniq_so_number_per_company(company_id, order_number)` (`001:547`) | Ya (`002`, `003`) | Belum | **`035`**: tambah kolom + partial unique di kedua tabel. *(Pajak baris sudah `NUMERIC(5,2)` lewat `031`.)* |
| 10 | **Purchase Order + baris** | `purchase_orders`, `purchase_order_lines` | Belum | **Tidak ada** pada `(company_id, po_number)` | Ya (`002`, `003`, `004`) | Belum | **`035`**: tambah kolom + partial unique di kedua tabel + `uniq_po_number_per_company` + pertimbangkan `purchase_order_lines.tax_rate` → `NUMERIC(5,2)`. |
| 11 | **Invoice / Vendor Bill** | `invoices`, `invoice_lines` | Belum | `uniq_inv_number_per_company(company_id, invoice_number)` (`001:548`) | Ya (`002`, `003`, `009`) | Belum | **`036`**: tambah kolom + partial unique di kedua tabel. *(Pajak baris sudah `NUMERIC(5,2)` lewat `031`.)* |
| 12 | **Pembayaran** | `payments` | Belum | **Tidak ada** *(hanya non-unik `idx_payments_company_inv` `010:128`)* | Ya (`002`, `003`) | Belum | **`036`**: tambah kolom + partial unique + `uniq_payment_number_per_company`. |
| 13 | **Jurnal** | `journal_entries`, `journal_items` | Belum | `uniq_je_number_per_company` & `uniq_je_per_source_doc` (`010:109-117`) | Ya (`002`, `003`) | Belum | **`036`**: tambah kolom + partial unique di kedua tabel. |
| 14 | **Expenses** | `user_companies`, `expense_categories`, `expense_reports`, `expenses`, `expense_attachments` | **Sudah ada** (`027_expense_reports.sql:27-114`) | Partial unique lengkap + `idx_expense_*_company_number_uq` | Ya (`025`, `027`) | **Ada helper internal:** `importExpenseReportHistoricalInTx` (`src/server/expenseReports.ts:1600`) | Tidak perlu migrasi `external_*` baru. Siap dihubungkan ke pipeline bila diperlukan. |
| 15 | **Repair** | `pricelists`, `repair_orders`, `repair_order_lines`, `repair_order_operations` | **Sudah ada** (`028:97-208`, `029:32-207`) | Partial unique lengkap + `idx_repair_orders_company_number_uq` | Ya (`028`, `029`) | **Ada helper internal:** `importRepairOrderHistoricalInTx` (`src/server/repair.ts:1305`) | Tidak perlu migrasi `external_*` baru. Siap dihubungkan ke pipeline bila diperlukan. |

### Rencana Tabel Pendukung Batch Impor (`032_import_infrastructure.sql`)
Untuk mendukung tombol impor UI, pelaporan, dan pembatalan batch secara aman & idempotent:
- **`import_batches`**: `id`, `company_id`, `entity_type`, `batch_code` (dipakai sebagai `external_source = 'ui_import:<entity>:<batch_code>'`), `file_name`, `file_sha256`, `status` (`'previewed' | 'committing' | 'completed' | 'partial' | 'rolled_back' | 'failed'`), `total_rows`, `inserted_count`, `updated_count`, `skipped_count`, `failed_count`, `error_summary_json`, `created_by_user_id`, `committed_at`, `rolled_back_at`, `rolled_back_by_user_id`, `created_at`.
- **`import_batch_rows`** (opsional, atau disimpan ringkas per batch dengan retensi 30 hari): `batch_id`, `row_number`, `external_id`, `action` (`'insert' | 'update' | 'skip' | 'error'`), `target_id`, `error_code`, `error_message`.
- Semua tabel diberi `ENABLE ROW LEVEL SECURITY` dengan policy per `app_active_company_id()` dan `app_user_has_company_access(company_id)`.

---

## 2. Status Fungsi Impor & Rancangan Helper Internal per Entitas

### Audit Fungsi Existing
1. **`importChartAccounts` (`src/db/coa.ts:689`)** via `POST /api/accounts/import` (`src/server/createApp.ts:4450`):
   - **Kelebihan:** memakai `db.transaction`, `requirePermission('invoicing', 'manage_coa')`, `withCompanyContext`, dan menulis `audit_logs` (`manage_coa_import`).
   - **Kekurangan:** `rows.slice(0, 200)` memotong diam-diam tanpa error; tidak ada `external_id`; tidak ada mode dry-run di server; tidak memvalidasi enum `account_type`; tidak menolak formula injection; tidak mengembalikan laporan per baris (`rowErrors[]`); tidak mendukung pembatalan batch.
2. **`importExpenseReportHistoricalInTx` (`src/server/expenseReports.ts:1600`)** — internal-only (tidak diekspos ke HTTP):
   - Idempotent `(company_id, external_source, external_id)`, menolak akun COA yang belum ada (tidak auto-create), menegakkan `assertOpenFiscalPeriod` dan `Debit === Credit`.
   - **Celah:** belum ada fungsi bulk batch / dry-run wrapper atau endpoint UI.
3. **`importRepairOrderHistoricalInTx` (`src/server/repair.ts:1305`)** — internal-only:
   - Idempotent `(company_id, external_source, external_id)`, menjaga nomor asli `RO/YYYY/NNNNN`, **tidak** memotong stok/membuat `stock_moves`, dan menaikkan `company_sequences('RO', year)`.
   - **Celah:** belum ada fungsi bulk batch / dry-run wrapper atau endpoint UI.

### Rancangan Standar Fungsi Impor Internal (untuk semua entitas)
Buat modul terpusat `src/server/import/engine.ts` + adapter per entitas (`partners.ts`, `products.ts`, `boms.ts`, `stockLots.ts`, `coa.ts`, `taxes.ts`, dll.) dengan kontrak seragam:

```ts
interface ImportEntityAdapter<TParsed> {
  entityType: string;
  permission: { module: string; action: string };
  allowUiCommit: boolean; // false untuk jurnal / saldo awal terkunci tanpa gate tambahan
  columns: ImportColumnSpec[]; // untuk validasi + generate template CSV/XLSX
  parseAndValidateRow(raw: Record<string, unknown>, ctx: ImportCtx): RowValidationResult<TParsed>;
  resolveReferences(rows: TParsed[], tx: DbTx, ctx: ImportCtx): Promise<ResolvedRows<TParsed>>;
  upsertBatchInTx(rows: TParsed[], tx: DbTx, ctx: ImportCtx): Promise<BatchCommitResult>;
  rollbackBatchInTx(batch: ImportBatch, tx: DbTx, ctx: ImportCtx): Promise<RollbackResult>;
}
```

Prinsip wajib setiap adapter:
1. **Validasi 2 tahap:**
   - *Tahap statis (per baris):* wajib diisi, tipe data (angka/boolean/tanggal ISO `YYYY-MM-DD`), panjang maks, enum valid, format NPWP/email/SKU, **tolak nilai teks berawalan `=`, `+`, `-`, `@`, `\t`, `\r`** (kecuali angka negatif sah pada kolom numerik).
   - *Tahap referensial (per batch, query `IN (...)` terparameterisasi):* pastikan semua `external_id` / kode referensi (partner, produk, lokasi, akun COA, pajak) sudah ada di `company_id` aktif (atau shared).
2. **Dry-run sejati (`preview`):** menjalankan validasi penuh + cek insert vs update vs konflik nomor dokumen **tanpa menulis data bisnis** (atau dalam `BEGIN ... ROLLBACK` / savepoint) dan mengembalikan `{ batchToken, summary: { total, willInsert, willUpdate, willSkip, failed }, rows[] }` dengan alasan error spesifik per baris.
3. **Idempotent via `external_id`:** upsert berdasarkan `(company_id, external_source, external_id)`. Jika `external_id` kosong pada data Odoo tertentu, server wajib **menolak baris tersebut** (bukan menebak duplikat diam-diam) kecuali adapter memiliki kebijakan kunci natural eksplisit (mis. `code` untuk COA/Pajak, `sku` untuk Produk — harus dipilih eksplisit oleh user di UI).
4. **Transaksi per batch (±500 baris):** setiap batch HTTP dijalankan dalam **satu transaksi PostgreSQL** dengan `withCompanyContext` (RLS aktif). Untuk kegagalan parsial, gunakan **savepoint per baris** atau mode **all-or-nothing per batch** (rekomendasi: default *skip invalid & report* untuk master data; *all-or-nothing* untuk dokumen berbaris & jurnal).
5. **Laporan baris sukses/gagal:** setiap commit mengembalikan & menyimpan ringkasan `{ batchCode, inserted, updated, skipped, failed, errors: [{ row, externalId, field, code, message }] }` yang dapat diunduh sebagai CSV.
6. **Penjagaan Sequence:** khusus entitas bernomor (`SO`, `PO`, `INV`, `BILL`, `PAY`, `JRN`, `EXP`, `EXR`, `RO`), panggil `bumpCompanySequenceAtLeastInTx` (`src/db/companies.ts:1418`) setelah commit agar nomor otomatis baru tidak bentrok dengan nomor historis.

### Ringkasan Rancangan Spesifik Entitas yang Belum Punya Impor
- **Pajak (`tax_configurations`):** validasi `tax_scope` (`sales`/`purchase`), `rate` `NUMERIC(5,2)` `[0..100]`, `price_include`, lookup `tax_account_id` via kode COA (jangan auto-create COA).
- **Partner (`partners`):** normalisasi `partner_type`, `npwp` (strip titik/dash opsional, simpan format konsisten), `is_shared`, tolak duplikasi nama+NPWP bila tanpa `external_id`; `linked_company_id` dipetakan hanya ke kode perusahaan aktif/valid.
- **Produk (`products`):** normalisasi `sku` (trim, opsional uppercase), `category` ke `'finished_good' | 'raw_material' | 'packaging'`, `ownership` ke `'factory' | 'client_consigned' | 'trading_owned'`, validasi `owner_partner_id` wajib jika `client_consigned`, `owner_company_id` jika `trading_owned`, `uom` melalui kamus normalisasi.
- **BoM + Komponen (`boms`, `bom_lines`, `bom_byproducts`, `bom_operations`):** impor 2-pass atau pengelompokan per `bom_external_id`. Validasi anti-circular reference (komponen ≠ produk jadi pada level yang sama), `qty_per_batch > 0`, `allowance_pct` `[0..100]`, `bom_type` (`manufacture`/`kit`/`subcontract`), `subcontract_vendor_id` wajib jika `subcontract`.
- **Stok Awal per Lot (`stock_lots` + `stock_moves`):** normalisasi `lot_number` (`trim`, konsistensi kapitalisasi), validasi `location_code` terhadap `warehouse_locations` aktif milik perusahaan, validasi `ownership_type` + `owner_partner_id`/`owner_company_id`, `expiry_date` (`YYYY-MM-DD`, wajib bila produk `useExpirationDate` dan `requires_lot = true`), `qty_on_hand >= 0`. Setiap baris membuat `stock_moves` penyeimbang `source_doc_type = 'opening_balance'` dari `'Virtual Locations/Inventory adjustment'` → lokasi tujuan.
- **SO / PO + Baris:** impor terkelompok per header `external_id`; validasi seluruh baris punya `product_id` (kecuali `section`/`note`), hitung ulang `subtotal`/`tax_amount`/`total_amount` di server (pakai konvensi `sales_order_lines.subtotal` inclusive; `invoice_lines.subtotal` pre-tax DPP), pertahankan nomor dokumen asli, `state` historis hanya boleh `draft`/`confirmed`/`done`/`cancel` tanpa memicu side-effect auto-MO / auto-invoice / intercompany!
- **Invoice / Vendor Bill + Pembayaran + Jurnal:** lihat Bagian 4 (strategi saldo awal vs riwayat penuh). **Tidak** memicu posting ulang jurnal ganda saat impor riwayat.

---

## 3. Ketergantungan, Urutan Impor & Validasi Referensi

```text
FASE A — Fondasi Konfigurasi (per company_id)
  1. Companies (SHI, TRD, HCS, BBA) — sudah ada / diverifikasi manual
  2. Chart of Accounts (chart_of_accounts)
  3. Jurnal (journals) & Konfigurasi Akunting (company_accounting_configs)
  4. Pajak (tax_configurations)  ← butuh kode COA tax_account_id
  5. Periode Fiskal (fiscal_periods) — dibuka sementara untuk cut-off
  6. Gudang & Lokasi (warehouses, warehouse_locations) — seed per company
  7. UoM (kamus normalisasi) & Mapping User (user_companies.external_id)

FASE B — Master Data Utama
  8. Partner (partners — customer, vendor, klien maklon)
  9. Kategori Produk (mapping → finished_good | raw_material | packaging)
 10. Produk (products)  ← butuh Partner (owner_partner_id untuk client_consigned) & Pajak
 11. Pricelist (pricelists) — opsional, sudah punya external_id
 12. BoM + Komponen + Byproduct + Operasi (boms, bom_lines, ...)  ← butuh Produk & Partner (klien/subkontrak)

FASE C — Cut-Off Saldo Awal (DISARANKAN untuk Go-Live)
 13. Stok Awal per Lot (stock_lots + stock_moves opening_balance)  ← butuh Produk, Partner (titipan), Lokasi
 14. Saldo Awal Akuntansi (1+ jurnal pembuka seimbang + AR/AP terbuka)  ← butuh COA, Partner, Periode Fiskal

FASE D — Dokumen Operasional / Historis (opsional, bertahap per modul)
 15. Sales Order + baris  ← butuh Partner, Produk, BoM
 16. Purchase Order + baris  ← butuh Partner, Produk
 17. Repair Order + baris + operasi  ← helper internal tersedia; butuh Produk, Partner, Lot, Pricelist, Pajak
 18. Expense Category + Report + Baris + Lampiran  ← helper internal tersedia; butuh User, COA, Pajak, Partner
 19. Invoice / Vendor Bill + baris  ← butuh Partner, Produk, SO/PO, Pajak, COA
 20. Pembayaran  ← butuh Invoice/Bill atau Expense Report, Partner, Jurnal, COA Kas/Bank
 21. Jurnal Historis (bila pilih riwayat penuh)  ← butuh COA, Partner, Jurnal, Periode Fiskal

FASE E — Rekonsiliasi & Penguncian
 22. Sinkronisasi company_sequences (next_number > MAX historis)
 23. Rekonsiliasi Trial Balance, AR/AP Aging, dan Nilai Stok per Gudang/Lot
 24. Kunci kembali periode fiskal historis
```

### Aturan Validasi Referensi Lintas Entitas
- Referensi **harus** diselesaikan dalam lingkup `company_id` aktif (atau `is_shared = true` untuk `partners`/`products`/`boms`).
- **Jangan pernah** auto-create record induk yang hilang (khususnya COA, Pajak, Partner, Produk, Lokasi) — lempar error jelas per baris agar pemilik memperbaiki data sumber.
- Untuk dokumen bersarang (SO/PO/Invoice/BoM/RO/Expense), **semua baris anak dalam satu header wajib lolos validasi**; jika 1 baris gagal, seluruh header ditolak agar tidak muncul dokumen setengah jadi.

---

## 4. Keuangan & Stok: Saldo Awal vs Riwayat Penuh

| Aspek | Strategi A: Saldo Awal (Cut-Off) *(Direkomendasikan)* | Strategi B: Riwayat Penuh (Full History) |
| --- | --- | --- |
| **Cakupan Akuntansi** | 1 jurnal pembuka seimbang (`total_debit = total_credit`) per perusahaan per tanggal cut-off + daftar **open AR/AP** (invoice/bill yang masih punya saldo sisa). | Seluruh `account.move`, `account.move.line`, `account.payment`, dan rekonsiliasi dari awal berdirinya entitas. |
| **Cakupan Stok** | Saldo akhir fisik hasil stock opname per cut-off ke `stock_lots` (produk, lot, lokasi, ownership, `expiry_date`, `qc_status`) + `stock_moves` `opening_balance`. | Seluruh `stock.picking` / `stock.move` / produksi historis sejak hari pertama. |
| **Akurasi Laporan & Trial Balance** | Neraca & Aging AR/AP langsung cocok di tanggal cut-off; laporan laba rugi tahun berjalan sebelumnya tetap disimpan di arsip Odoo (read-only). | Laporan multi-tahun ada di ERP, **namun sangat rawan selisih** akibat pembulatan IDR, perubahan tarif PPN (11% ↔ 12% / DPP nilai lain), dan jurnal koreksi manual. |
| **Risiko Periode Fiskal** | **Rendah:** hanya butuh 1 periode pembuka (`open`) pada tanggal cut-off, lalu langsung dikunci. | **Tinggi:** harus membuka ulang seluruh periode historis (`assertOpenFiscalPeriod` di `src/db/step7.ts`), rawan salah posting atau perubahan laporan pajak lalu. |
| **Risiko Penomoran & Sequence** | **Rendah:** dokumen baru dimulai rapi dari cut-off (atau meneruskan nomor terakhir + 1 lewat `bumpCompanySequenceAtLeastInTx`). | **Tinggi:** risiko bentrok `uniq_so_number_per_company`, `uniq_inv_number_per_company`, `uniq_je_number_per_company`, dan duplikasi `company_sequences` lintas tahun fiskal. |
| **Risiko Double-Counting / Efek Samping** | **Rendah:** `opening_balance` stok dan jurnal pembuka bersifat terisolasi (saldo persediaan disinkronkan sekali ke akun Persediaan). | **Sangat Tinggi:** posting ulang invoice dapat men-trigger jurnal ganda jika `source_doc_id` tidak sinkron; konfirmasi SO bisa memicu auto-MO; PO intercompany bisa memicu SO SHI ganda. |
| **Tipe Data & Pembulatan** | Mudah direkonsiliasi karena 1 baris saldo akhir per akun / open invoice (total selisih Rp 0). | Rawan drift karena kolom uang ERP bertipe `INTEGER` (Rupiah penuh) sedangkan Odoo menyimpan desimal (`float`/sen). |
| **Effort & Waktu** | **1–2 minggu** (siap go-live cepat, audit bersih). | **6–12+ minggu** (re-implementasi aturan historis, rekonsiliasi ratusan–ribuan jurnal & perpindahan stok). |

**Rekomendasi:**
1. Gunakan **Strategi A (Saldo Awal)** untuk Keuangan (jurnal pembuka seimbang + open AR/AP) dan Stok (opname per lot/lokasi/expiry/ownership).
2. Jika pemilik membutuhkan jejak historis **operasional** (mis. 59 Repair Order aktif/selesai atau Expense Report berjalan), impor terbatas hanya untuk **dokumen referensi** tanpa memicu mutasi stok ulang (persis seperti desain `importRepairOrderHistoricalInTx`) dan tetap biarkan Odoo lama dalam mode **arsip read-only** untuk audit pajak multi-tahun.
3. **Waspadai jebakan dobel hitung Persediaan:** jika stok awal (`stock_lots`) sudah dinilai dan masuk ke jurnal pembuka akun Persediaan, maka `stock_moves` bertipe `opening_balance` **tidak boleh** membentuk jurnal akuntansi otomatis kedua.

---

## 5. Format Berkas Ekspor Odoo, Pemetaan Kolom & Lokasi Template

### Konvensi Berkas
- **Format didukung:** `.csv` (UTF-8, delimiter `,` atau `;`, quote `"`) dan `.xlsx` (lembar pertama saja, **tanpa formula/macro**).
- **Encoding & format standar:**
  - Tanggal: `YYYY-MM-DD` (ekspor Odoo default ISO).
  - Angka: titik `.` sebagai desimal (atau parse sesuai pilihan lokal pengguna di dialog `id-ID` vs `en-US`, **jangan menebak diam-diam** jika ambigu seperti `1.250`).
  - Boolean: `true`/`false`, `1`/`0`, `yes`/`no`, `ya`/`tidak`.
- **Lokasi template CSV (rencana saat implementasi):** `public/templates/import/<entitas>_template.csv` (mis. `partners_template.csv`, `products_template.csv`, `boms_template.csv`, `stock_lots_template.csv`, dst.), **atau** digenerate dinamis dari `adapter.columns` melalui `GET /api/import/<entitas>/template` agar header selalu sinkron dengan validasi server (rekomendasi: **endpoint dinamis**, tanpa file statis basi).

### Pemetaan Kolom Odoo → ERP per Entitas

| Entitas | Model Odoo | Kolom Wajib | Pemetaan Nama Kolom Odoo → Kolom ERP |
| --- | --- | --- | --- |
| **Chart of Accounts** | `account.account` | `id`, `code`, `name`, `account_type` | `id`→`external_id`, `code`→`code`, `name`→`name`, `account_type`→`account_type` (mapping enum Odoo ke tipe COA ID), `reconcile`→`allow_reconcile` |
| **Pajak** | `account.tax` | `id`, `name`, `type_tax_use`, `amount` | `id`→`external_id`, `name`→`code`/`name`, `type_tax_use` (`sale`/`purchase`)→`tax_scope` (`sales`/`purchase`), `amount`→`rate` (`NUMERIC(5,2)`), `price_include`→`price_include`, `invoice_repartition_line_ids/account_id/code`→`tax_account_id` |
| **UoM** | `uom.uom` | `name` | `name`→normalisasi teks `uom` (mis. `Pcs`/`Units`→`Unit`, `kg`/`KG`→`Kg`, `gram`/`g`→`Gram`) |
| **Kategori Produk** | `product.category` | `name` | `complete_name` / `name`→mapping ke `finished_good` \| `raw_material` \| `packaging` |
| **Partner** | `res.partner` | `id`, `name`, `partner_type` | `id`→`external_id`, `name`→`name`, `customer_rank`/`supplier_rank`→`partner_type` (`client`/`supplier`/`both`/`customer`), `phone`/`mobile`→`phone`, `email`→`email`, `city`→`city`, `street`+`street2`→`address`, `vat`→`npwp`, `comment`→`notes`, *(opsional)* `bpom_reg_prefix`, `is_shared` |
| **Produk** | `product.template` / `product.product` | `id`, `default_code`, `name`, `category`, `uom_id` | `id`→`external_id`, `default_code`→`sku`, `name`→`name`, `categ_id`→`category`, `uom_id`→`uom`, `uom_po_id`→metadata `purchaseUom`, `standard_price`→`unit_cost`, `list_price`→`sale_price`, `type` (`consu`/`product`/`service`)→`product_type`, `tracking` (`lot`/`serial`/`none`)→`requires_lot`, `barcode`→`barcode`, `sale_ok`→`can_sell`, `purchase_ok`→`can_purchase`, `taxes_id`→`sales_tax_rate`/`default_sales_tax_id`, `supplier_taxes_id`→`purchase_tax_rate`, `ownership`+`owner_partner_external_id`→`ownership`/`owner_partner_id` |
| **BoM + Komponen** | `mrp.bom` + `mrp.bom.line` | `bom_id`, `product_tmpl_id/default_code`, `product_qty`, `bom_line_ids/product_id/default_code`, `bom_line_ids/product_qty` | Format datar (1 baris per komponen, diulang header) atau 2 file/sheet. `bom.id`→`boms.external_id`, `code`→`code`, `version`→`version`, `type` (`normal`/`phantom`/`subcontract`)→`bom_type` (`manufacture`/`kit`/`subcontract`), `consumption`→`consumption`, `product_id`→`product_id`, `product_qty`→`batch_size`; baris: `line.id`→`bom_lines.external_id`, `line.product_id`→`component_id`, `line.product_qty`→`qty_per_batch`, `allowance_pct`, `supply_source` |
| **Stok per Lot** | `stock.quant` + `stock.lot` | `product_sku`, `lot_number`, `location_code`, `quantity`, `ownership_type` | `quant.id`→`stock_lots.external_id`, `product_id/default_code`→`product_id`, `lot_id/name`→`lot_number`, `lot_id/expiration_date`→`expiry_date` (`YYYY-MM-DD`), `location_id/complete_name`→`location_id` & `warehouse_location`, `quantity`→`qty_on_hand`, `reserved_quantity`→`qty_reserved`, `owner_id`→`owner_partner_id`, `ownership_type` (`shi_owned`/`trading_owned`/`customer_owned`), `qc_status` (default `passed`) |
| **Sales Order + baris** | `sale.order` + `sale.order.line` | `order_external_id`, `name`, `partner_external_id`, `date_order`, `line_external_id`, `product_sku`, `qty`, `price_unit` | `name`→`order_number`, `partner_id`→`client_id`, `date_order`→`order_date`, `commitment_date`→`commitment_date`, `validity_date`→`expiry_date`, `client_order_ref`→`customer_order_ref`, `state`→`state`, `note`→`notes`; baris: `product_id`→`product_id`, `name`→`description`, `product_uom`→`uom`, `product_uom_qty`→`qty_ordered`, `price_unit`→`unit_price`, `tax_id/amount`→`tax_rate` |
| **Purchase Order + baris** | `purchase.order` + `purchase.order.line` | `po_external_id`, `name`, `vendor_external_id`, `date_planned`, `line_external_id`, `product_sku`, `qty`, `price_unit` | `name`→`po_number`, `partner_id`→`supplier_id`, `partner_ref`→`vendor_ref`, `date_planned`→`expected_date`, `state`→`state`, `notes`→`notes`; baris: `product_id`→`product_id`, `name`→`description`, `product_uom`→`uom`, `product_qty`→`qty_ordered`, `price_unit`→`unit_cost`, `taxes_id/amount`→`tax_rate` |
| **Invoice / Vendor Bill** | `account.move` + `account.move.line` | `inv_external_id`, `name`, `move_type`, `partner_external_id`, `invoice_date_due`, `line_external_id`, `quantity`, `price_unit` | `name`→`invoice_number`, `move_type`→`move_type` (`out_invoice`/`in_bill`/`out_refund`/`in_refund`), `partner_id`→`partner_id`, `invoice_date_due`→`due_date`, `invoice_payment_term_id`→`payment_term`, `ref`→`description`; baris: `product_id`→`product_id`, `name`→`description`, `quantity`→`qty`, `price_unit`→`unit_price`, `tax_ids/amount`→`tax_rate`, `price_subtotal`→`subtotal` (**pre-tax DPP**) |
| **Pembayaran** | `account.payment` | `id`, `name`, `payment_type`, `amount`, `date`, `journal_code` | `id`→`external_id`, `name`→`payment_number`, `payment_type`→`payment_type` (`inbound`/`outbound`), `partner_id`→`partner_id`, `journal_id/code`→`journal_id`, `amount`→`amount`, `date`→`payment_date`, `ref`→`reference`, `invoice_external_id`→`invoice_id` |
| **Jurnal** | `account.move` + `account.move.line` | `entry_external_id`, `name`, `date`, `journal_code`, `account_code`, `debit`, `credit` | `name`→`entry_number`, `date`→`entry_date`, `ref`→`ref`, `journal_id/code`→`journal_id`; item: `account_id/code`→`account_id`, `partner_id`→`partner_id`, `name`→`label`, `debit`→`debit`, `credit`→`credit`, `currency_id`→`currency` *(wajib seimbang)* |
| **Expenses** | `hr.expense.sheet` + `hr.expense` | Lihat `docs/expenses-migration-plan.md` Bagian 2 | Sudah terdokumentasi penuh (`user_companies`, `expense_categories`, `expense_reports`, `expenses`, `expense_attachments`, `payments`). |
| **Repair** | `repair.order` + `repair.line` | `id`, `name`, `product_sku`, `qty`, `state` | `id`→`external_id`, `name`→`repair_number`, `partner_id`→`partner_id`, `product_id`→`product_id`, `lot_id/name`→`lot_number`, `product_qty`→`qty`, `under_warranty`, `invoice_method`, `schedule_date`→`scheduled_date`, `operations` (`line_type`: `add`/`remove`/`recycle`), `fees_lines`→`repair_order_operations`. |

---

## 6. Rancangan Tombol Impor di Aplikasi (`<OdooImportDialog>`)

### A. Komponen Bersama `src/components/odoo/OdooImportDialog.tsx`
Meniru pola visual dan UX `OdooExportDialog.tsx` agar konsisten di seluruh modul:
1. **Unduh Template** — tombol memanggil `GET /api/import/<entitas>/template` (CSV UTF-8 dengan header kanonik + 1 baris contoh komentar/dummy).
2. **Unggah Berkas (CSV / XLSX)** — drag-and-drop atau file picker.
   - **Catatan dependensi parser:** `package.json` saat ini hanya memiliki *writer* (`src/lib/spreadsheetExport.ts`), belum memiliki *parser* XLSX (`exceljs`, dll.). Untuk keamanan dan ukuran bundle:
     - **Disarankan:** parse CSV dengan parser pure-TS ketat di browser/server; untuk XLSX tambahkan `exceljs` (hindari paket `xlsx` versi lama di registry npm karena isu keamanan CVE prototype pollution/ReDoS).
     - File dipotong menjadi **chunk ±500 baris** di klien sebelum dikirim ke server sehingga aman terhadap `express.json({ limit: '2mb' })` (`src/server/createApp.ts:261`) dan timeout fungsi serverless Vercel (`vercel.json` belum mengatur `maxDuration`).
3. **Opsi Mode Impor** — `upsert` via `external_id` (default), checkbox opsional `"Izinkan cocokkan berdasarkan kode/SKU jika external_id kosong"` (eksplisit per entitas), dan format angka (`id-ID` vs `en-US`).
4. **Pratinjau Dry-Run** — menampilkan:
   - Ringkasan kartu: Total Baris, Baru (`insert`), Perbarui (`update`), Lewati (`skip`), Gagal (`error`).
   - Tabel pratinjau paginated (halaman 1–N) dengan filter *"Semua"* / *"Hanya Gagal"* dan pesan alasan per baris & nama kolom.
   - Tombol **"Unduh Laporan Error (CSV)"** bahkan saat masih di tahap preview.
5. **Konfirmasi & Eksekusi Bertahap** — memanggil `POST /api/import/<entitas>/commit` per chunk 500 baris sambil menampilkan progress bar (`Batch 2 dari 6 — 1000/2840 baris`). Jika user menekan batal, batch yang sudah commit dapat dibatalkan lewat fitur rollback.
6. **Laporan Hasil Akhir** — jumlah sukses/update/skip/gagal, kode `batch_code`, tombol **Unduh Laporan Hasil (CSV)** (seluruh sel disanitasi memakai `sanitizeSpreadsheetCell` dari `src/lib/spreadsheetExport.ts:27`).
7. **Pembatalan Satu Batch (Rollback)** — tab/riwayat *"Riwayat Impor"* di dialog yang sama: menampilkan daftar `import_batches` perusahaan aktif + tombol **"Batalkan Batch"** (khusus izin admin/importer) yang memanggil `POST /api/import/<entitas>/batches/:batchCode/rollback`. Menghapus hanya record dengan `external_source = 'ui_import:<entitas>:<batch_code>'` milik `company_id` aktif; **menolak rollback** jika record sudah direferensikan oleh dokumen downstream (SO/PO/MO/Invoice/Jurnal/Stock Move non-opening).

### B. Kontrak Endpoint Server
Semua endpoint dipasang di bawah router baru `src/server/import/routes.ts` (di-mount di `createApp.ts`):
- `GET  /api/import/:entity/template` — unduh template CSV.
- `POST /api/import/:entity/preview` — dry-run validasi + deteksi konflik. Body JSON `{ rows: Record<string, unknown>[], options: { numberFormat, matchByNaturalKey, batchCode? } }` (maks 500 baris / ~1.5 MB).
- `POST /api/import/:entity/commit` — commit satu batch (±500 baris) secara transaksional. Wajib mengirim `batchCode` + `chunkIndex` + `totalChunks` untuk idempotensi & pelacakan progres.
- `GET  /api/import/:entity/batches` — daftar riwayat batch impor perusahaan aktif.
- `POST /api/import/:entity/batches/:batchCode/rollback` — batalkan satu batch berdasarkan `external_source` (tolak jika sudah dipakai transaksi lain).

### C. Kontrol Keamanan Wajib
1. **Autentikasi & Konteks Perusahaan:** `requireAuth`, `requireCompanyContext()`, `withCompanyContext(...)` (`src/middleware/auth.ts:519`) agar transaksi PostgreSQL menjalankan RLS aktif dan seluruh data terikat `req.activeCompanyId`.
2. **Izin Khusus (`MODULE_ACTION_CATALOG` di `src/db/companies.ts:83`):** tambahkan action **`import_data`** (dan **`rollback_import`** untuk pembatalan batch) — default hanya untuk role `admin` (atau Finance Director untuk COA/Pajak/Opening Balance). Jangan pernah menumpang izin `view`/`create` biasa.
3. **Query Terparameterisasi:** 100% Drizzle ORM / bound parameters; dilarang string concatenation SQL dari isi file.
4. **Batas Ukuran & Anti-DoS:** maks 5 MB ukuran file di klien, maks 500 baris per HTTP request, maks 50.000 baris per `batchCode`, maks 256 karakter untuk teks pendek / 2.000 karakter untuk catatan, rate-limit per user.
5. **Anti Formula Injection (Input & Output):**
   - *Saat impor (input):* **tolak baris** bila nilai string sel berawalan `=`, `+`, `-`, `@`, `\t`, atau `\r` (pengecualian ketat: nilai negatif numerik murni `/^-?\d+([.,]\d+)?$/` hanya pada kolom bertipe angka, dan nomor telepon berawalan `+` bila dinormalisasi eksplisit — diputuskan pemilik).
   - *Saat ekspor laporan hasil/error (output):* bungkus seluruh sel melalui `sanitizeSpreadsheetCell()`.
6. **Audit Log:** setiap `commit` dan `rollback` wajib menulis baris ke `audit_logs` (`action: 'import_data_commit' | 'import_data_rollback'`, `entity_type`, `company_id`, `user_id`, `summary`, `after_json` berisi `batchCode`, `fileSha256`, jumlah insert/update/skip/failed).

### D. Urutan Pengerjaan UI & Batasan Entitas yang Tidak Boleh Lewat UI

| Tahap | Entitas | Titik Pasang UI | Boleh Lewat UI? |
| --- | --- | --- | --- |
| **Tahap 1** | **Partner** | `OdooContactsView.tsx` | **Ya** (izin `contacts.import_data` / `settings.import_data`) |
| **Tahap 2** | **Produk** | `OdooInventoryView.tsx` (daftar Produk) | **Ya** (izin `inventory.import_data`) |
| **Tahap 3** | **BoM + komponen** | `OdooProductBomSubView.tsx` / `OdooManufacturingView.tsx` | **Ya** (izin `manufacturing.import_data`) |
| **Tahap 4** | **Stok awal per lot** | `OdooInventoryView.tsx` (daftar Lots) | **Ya, dengan konfirmasi 2 langkah** + hanya `admin` / `inventory.adjust_stock` + `import_data` (mencetak `stock_moves` `opening_balance`) |
| **Tahap 5** | **COA & Pajak** | `OdooChartOfAccountsView.tsx` *(ganti modal lama)* | **Ya, dengan konfirmasi tambahan** (`manage_coa` + `import_data`, cross-company finance check untuk SHI) |
| **Tahap 6** | **SO / PO / Repair (opsional)** | `OdooSalesView.tsx`, `OdooPurchaseView.tsx`, `OdooRepairView.tsx` | **Perlu konfirmasi tambahan** — hanya `draft` atau mode arsip tanpa memicu MO/stok/jurnal otomatis |
| **Diblokir dari UI** | **Jurnal (`journal_entries` + `journal_items`), Saldo Awal Keuangan, Pembayaran historis, Invoice/Bill historis *posted*** | *(tidak ada tombol impor publik)* | **Tidak** — wajib lewat skrip terkontrol di staging + sign-off Finance Director + backup DB, karena risiko rusaknya Trial Balance, periode fiskal, dan double-counting |

---

## 7. Isu Data Khusus

### A. Multi-Company (`SHI`, `HCS`, `BBA`, `TRD`)
- Di kode seed `src/db/companies.ts`, baru **`SHI`** (induk manufaktur maklon) dan **`TRD`** (trading) yang tertanam sebagai default; **`HCS`** dan **`BBA`** dicontohkan sebagai kode badan hukum tambahan (`src/db/companies.ts:808,991`).
- Risiko:
  - Di Odoo, satu database multi-company sering mengekspor data campuran 4 perusahaan dalam 1 CSV tanpa memisahkan file.
  - Tabel `partners`, `products`, dan `boms` memiliki `is_shared = true`. Jika `SHI` dan `HCS` sama-sama mengimpor produk/partner dengan `external_id` Odoo yang sama sebagai data shared, dapat terjadi bentrok atau penimpaan data lintas PT.
  - `sales_orders`, `purchase_orders`, `invoices`, `payments`, `journal_entries`, `stock_lots` **selalu** terisolasi per `company_id`.
- Mitigasi:
  - Kolom `company_code` wajib divalidasi cocok dengan `req.activeCompanyId` (jika file berisi `HCS` saat user aktif di `SHI`, **tolak baris tersebut**).
  - Pisahkan file impor **per badan hukum** (1 batch = 1 perusahaan).
  - Tentukan dengan tegas apakah master Partner & Produk diimpor sebagai `is_shared = true` (1x di level grup) atau terpisah per `company_id` (`is_shared = false`).

### B. Kepemilikan Stok Titipan (`ownership`)
- Pada `stock_lots` (`src/db/schema.ts:303`), terdapat 3 tipe kepemilikan:
  - `'shi_owned'` (milik pabrik PT SHI)
  - `'trading_owned'` (milik PT trading seperti TRD/HCS/BBA yang dititipkan secara fisik di gudang SHI — wajib isi `owner_company_id`)
  - `'customer_owned'` (bahan/kemasan titipan klien maklon — wajib isi `owner_partner_id`)
- Di `products` (`src/db/schema.ts:225`), nilainya memakai kosakata sedikit berbeda: `'factory' | 'client_consigned' | 'trading_owned'`. Adapter impor wajib memetakan keduanya secara konsisten!
- Risiko: stok titipan klien tidak boleh dinilai sebagai aset Persediaan SHI pada jurnal pembuka.

### C. Lot yang Diisi Manual
- `stock_lots.lot_number` adalah teks bebas tanpa unique index di database, dan `expiry_date` bertipe `TEXT` (bukan `DATE`).
- Di Odoo maupun gudang manual, lot sering mengalami inkonsistensi: spasi di depan/belakang (`"LOT-001 "`), beda huruf besar/kecil (`"lot-001"` vs `"LOT-001"`), format tanggal campur (`"31/12/2027"` vs `"2027-12-31"`), atau lot kosong `""` pada produk yang `requires_lot = true`.
- Mitigasi: normalisasi `trim()` + konfirmasi aturan uppercase, validasi strict `YYYY-MM-DD` pada `expiry_date`, tolak lot kosong bila produk `requires_lot = true`, dan tambahkan unique index terkomposit pada `stock_lots` (migrasi `034`) setelah audit duplikasi data existing.

### D. Kode Mata Uang
- Seluruh skema saat ini hanya memiliki **3 kolom** mata uang (`intercompany_transactions.currency`, `journal_items.currency`, `pricelists.currency_code`), semuanya default `'IDR'`.
- **Tidak ada** tabel kurs, **tidak ada** kolom `amount_currency`, dan semua nominal uang di transaksi/jurnal bertipe `INTEGER` (Rupiah penuh).
- Mitigasi: jika ekspor Odoo berisi baris non-IDR (USD/SGD/EUR/CNY), **tolak secara default** pada impor UI kecuali pemilik menyediakan nilai sudah terkonversi dalam IDR penuh (plus catatan kurs di kolom `notes`), atau menyetujui pengembangan fitur multi-currency terlebih dahulu.

---

## 8. Pertanyaan Keputusan untuk Pemilik

Mohon konfirmasi keputusan berikut sebelum masuk ke implementasi migrasi `032+` dan `<OdooImportDialog>`:

1. **Strategi Go-Live Keuangan & Stok:** Apakah disetujui memakai **Saldo Awal per tanggal cut-off** (1 jurnal pembuka seimbang + open AR/AP + opname stok awal per lot), sementara riwayat transaksi lama tetap di Odoo sebagai arsip read-only? Kapan tanggal cut-off targetnya?
2. **UoM & Kategori Produk:** Untuk tahap awal, cukup **kamus normalisasi / mapping** ke kolom teks existing (`products.uom`, `products.category`: `finished_good`/`raw_material`/`packaging`), atau diperlukan **tabel master baru** `uoms` (dengan faktor konversi rasio) dan `product_categories` (hierarki)?
3. **Berbagi Master Data Lintas Perusahaan (`SHI`, `HCS`, `BBA`, `TRD`):** Apakah Partner dan Produk diimpor sebagai **shared (`is_shared = true`)** untuk semua PT atau **terpisah per PT (`is_shared = false`)**? Dan apakah `partners` & `products` sekaligus perlu diaktifkan RLS di migrasi `033`?
4. **Kunci Duplikat Tanpa `external_id`:** Jika ada file dari tim operasional/Excel lama tanpa `external_id` Odoo, apakah boleh fallback mencocokkan berdasarkan **SKU** (Produk), **Kode** (COA/Pajak), dan **NPWP / Nama** (Partner), atau `external_id` wajib untuk semua file?
5. **Tipe Kolom `tax_rate` & Mata Uang Asing:**
   - Apakah `products.sales_tax_rate`, `products.purchase_tax_rate`, dan `purchase_order_lines.tax_rate` diselaraskan ke `NUMERIC(5,2)` sekalian di migrasi `032`/`035` (mengikuti migrasi `031`)?
   - Apakah seluruh data impor **pasti dalam IDR penuh**, atau ada vendor/customer dengan transaksi mata uang asing (USD/EUR/SGD)?
6. **Aturan Sanitasi Formula Injection pada Nomor Telepon:** Untuk penolakan nilai berawalan `= + - @`, apakah nomor telepon berawalan `+` (mis. `+628123456789`) diberi pengecualian khusus pada kolom `phone` (format `/^\+\d{6,15}$/`), sementara semua kolom teks lain tetap menolak `+`?
7. **Library Parser XLSX:** Apakah disetujui menambah dependensi `exceljs` untuk membaca unggahan `.xlsx` di `<OdooImportDialog>` (dengan tetap mendukung `.csv` pure-TS tanpa dependensi), atau cukup **`.csv` dulu** untuk menghemat ukuran bundle?
8. **Izin Akses (`MODULE_ACTION_CATALOG`):** Apakah izin `import_data` dan `rollback_import` ditaruh **per modul** (mis. `contacts.import_data`, `inventory.import_data`) atau **1 izin global** di `settings.import_data` yang hanya dipegang `admin`?
9. **Normalisasi Lot & Tanggal Kedaluwarsa:** Setujukah semua `lot_number` dipaksa `UPPERCASE` + `trim()` saat impor, dan bagaimana kebijakan jika stok awal memiliki produk `requires_lot = true` tanpa `expiry_date` di Odoo (ditolak atau diisi `NULL` sementara)?
10. **Cakupan Tahap 1 Impor UI:** Setujukah urutan pengerjaan dimulai dari **migrasi `032` (`import_batches` + COA/Pajak) + `033` (Partner/Produk) + `<OdooImportDialog>` untuk Partner → Produk → BoM → Stok Awal per Lot**, sementara **Jurnal & Saldo Awal Keuangan** tetap lewat jalur terkontrol (bukan UI)?
