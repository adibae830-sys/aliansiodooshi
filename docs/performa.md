# Audit Performa — HerbaMaklon ERP (Tahap Performa 1)

Dokumen ini adalah hasil **pengukuran saja** (instrumentasi *read-only*, tanpa perubahan logika bisnis, tanpa penambahan cache, dan tanpa mengubah query).

## 1. Instrumentasi yang Ditambahkan

- **Server (`src/server/perfTiming.ts`)**: `AsyncLocalStorage` per-request untuk mencatat durasi query/fase transaksi dalam milidetik dan memformat header HTTP `Server-Timing`.
- **Transaksi (`src/db/index.ts`)**: Mengukur fase di dalam `runWithCompanyDbContext`:
  - `tx_connect` (ambil koneksi dari pool)
  - `tx_begin` (`BEGIN`)
  - `tx_set_config` (`set_config` untuk RLS multi-company)
  - `tx_query` (eksekusi handler endpoint)
  - `tx_commit` / `tx_rollback` (`COMMIT` / `ROLLBACK`)
- **Workspace (`src/db/erp.ts` & `src/middleware/auth.ts`)**:
  - Setiap query di dalam `getErpWorkspace` dibungkus `timeAsync('q_<nama>', ...)`.
  - Total durasi wave (`workspace_wave1` / `workspace_wave1_legacy`, `workspace_wave2`), `workspace_total`, dan `user_preferences` dikirim lewat header `Server-Timing` pada `GET /api/workspace` (serta semua endpoint yang memakai `withCompanyContext`).
  - Log ringkas di konsol server untuk `GET /api/workspace` **hanya** muncul bila total durasi **> 800 ms**.
- **Klien (`src/App.tsx` & `src/lib/api.ts`)**:
  - Mengukur dua hal terpisah per aksi: `mutationMs` (durasi request mutasi) dan `refreshMs` (durasi `refreshAfterMutation`).
  - Juga mencatat `durMs` dan isi header `Server-Timing` dari tiap `apiRequest`.
  - Output **hanya** muncul di konsol browser jika `localStorage.setItem('debugPerf', '1')`. Tidak ada elemen UI yang ditambahkan.

---

## 2. Jumlah Query per Modul di `GET /api/workspace`

Catatan arsitektur penting: di dalam `withCompanyContext`, `runDbTasks` (`src/db/index.ts`) mengeksekusi **semua query secara berurutan (serial)** di atas satu `pg.PoolClient` transaksi agar `node-postgres` tidak menerima query konkuren pada klien yang sama. Akibatnya, total latensi berbanding lurus dengan `jumlah_query × RTT_database`.

### A. Jumlah slot query (batas atas skema Multi-Company / `mcReady = true`)

| Modul (`?modules=...`) | Slot Wave 1 | Slot Wave 2 | Total Slot `getErpWorkspace` | Catatan Tambahan |
|---|---:|---:|---:|---|
| `all` (tanpa filter) | 39 | 22 | **61** | + `q_settings_bundle`, `q_quality_bundle`, `user_preferences` (`registeredUsers`/`userCompanyMatrix` hanya untuk admin) |
| `home` | 2 | 0 | **2** | + `q_settings_bundle`, `user_preferences` |
| `sales` | 15 | 9 | **24** | + `q_settings_bundle`, `user_preferences` |
| `purchase` | 16 | 6 | **22** | + `q_settings_bundle`, `user_preferences` |
| `inventory` | 25 | 20 | **45** | + `q_settings_bundle`, `user_preferences` |
| `manufacturing` | 25 | 20 | **45** | + `q_settings_bundle`, `user_preferences` (mencakup `registeredUsers`, `workspaceMembers`, `auditLogs`) |
| `quality` | 13 | 1 | **14** | + `q_settings_bundle`, `q_quality_bundle`, `user_preferences` |
| `shopfloor` | 8 | 7 | **15** | + `q_settings_bundle`, `user_preferences` |
| `invoicing` | 20 | 4 | **24** | + `q_settings_bundle`, `user_preferences` |
| `contacts` | 2 | 0 | **2** | + `q_settings_bundle`, `user_preferences` |
| `settings` | 6 | 0 | **6** | + `q_settings_bundle`, `user_preferences` |

> Catatan: Query Wave 2 berjenis tabel baris (`*_lines`, `production_outputs`, `mo_workorders`, `bom_operations`, dll.) dilewati otomatis jika daftar ID induknya kosong. `warehouses`, `warehouse_locations`, `allCompanies`, `app_settings`, dan `company_settings` memiliki cache TTL bawaan di memori proses.

### B. Hasil Pengukuran Aktual per Modul di Lingkungan Saat Ini

Lingkungan pengukuran:
- Tanggal: 2026-12-19
- Status skema database: `mcReady = false` (jalur fallback single-company aktif; beberapa tabel migrasi multi-company belum tersedia di DB ini dan mengembalikan `42P01`).
- Sampel: user admin `id=1`, `activeCompany = SHI (id=1)`.
- Koneksi pool sudah *warm-up* (`SELECT 1`) sebelum pengukuran.

| Modul | Jumlah Query `q_*` Aktual | `tx_begin` (ms) | `tx_set_config` (ms) | `tx_query` (ms) | `tx_commit` (ms) | Total (ms) |
|---|---:|---:|---:|---:|---:|---:|
| `all` | 18 | 5.2 | 6.1 | 118.4 | 4.4 | **139.6** |
| `home` | 2 | 4.4 | 4.5 | 6.3 | 4.1 | **21.1** |
| `sales` | 12 | 4.2 | 4.2 | 66.8 | 5.8 | **82.6** |
| `purchase` | 11 | 4.5 | 4.6 | 58.0 | 4.5 | **73.7** |
| `inventory` | 13 | 4.8 | 5.6 | 67.8 | 5.4 | **85.7** |
| `manufacturing` | 16 | 4.2 | 4.3 | 80.3 | 4.2 | **94.5** |
| `quality` | 12 | 9.9 | 4.4 | 48.0 | 4.4 | **68.1** |
| `shopfloor` | 8 | 4.4 | 6.1 | 36.3 | 4.1 | **53.3** |
| `invoicing` | 9 | 4.5 | 6.9 | 47.0 | 4.6 | **64.9** |
| `contacts` | 2 | 4.4 | 4.8 | 6.2 | 4.3 | **21.3** |
| `settings` | 4 | 4.4 | 4.7 | 16.8 | 4.3 | **31.9** |

---

## 3. Jumlah Baris per Tabel (`SELECT COUNT(*)`)

Pengukuran langsung terhadap PostgreSQL pada lingkungan saat ini:

| Tabel | Jumlah Baris |
|---|---:|
| `partners` | 4 |
| `products` | 12 |
| `stock_lots` | 11 |
| `boms` | 3 |
| `bom_lines` | 9 |
| `bom_operations` | `ERR(42P01)` — tabel belum ada di DB ini |
| `bom_byproducts` | `ERR(42P01)` — tabel belum ada di DB ini |
| `bom_change_log` | `ERR(42P01)` — tabel belum ada di DB ini |
| `workcenters` | `ERR(42P01)` — tabel belum ada di DB ini |
| `sales_orders` | 3 |
| `sales_order_lines` | 3 |
| `manufacturing_orders` | 2 |
| `mo_material_moves` | 8 |
| `mo_workorders` | `ERR(42P01)` — tabel belum ada di DB ini |
| `production_outputs` | 0 |
| `purchase_orders` | 3 |
| `purchase_order_lines` | `ERR(42P01)` — tabel belum ada di DB ini |
| `purchase_requests` | 0 |
| `client_material_receipts` | 2 |
| `invoices` | 4 |
| `invoice_lines` | `ERR(42P01)` — tabel belum ada di DB ini |
| `chart_of_accounts` | 83 |
| `journals` | 0 |
| `tax_configurations` | 0 |
| `fiscal_periods` | 0 |
| `bank_accounts` | 0 |
| `company_accounting_configs` | `ERR(42P01)` — tabel belum ada di DB ini |
| `journal_entries` | 0 |
| `journal_items` | 0 |
| `payments` | 0 |
| `workspace_members` | 0 |
| `external_integrations` | 2 |
| `users` | 1 |
| `companies` | 2 |
| `user_company_access` | `ERR(42P01)` — tabel belum ada di DB ini |
| `user_preferences` | `ERR(42P01)` — tabel belum ada di DB ini |
| `app_settings` | 1 |
| `company_settings` | 2 |
| `warehouses` | 1 |
| `warehouse_locations` | 4 |
| `delivery_instructions` | 0 |
| `delivery_instruction_lines` | 0 |
| `internal_warehouse_dos` | 0 |
| `internal_warehouse_do_lines` | 0 |
| `customer_delivery_orders` | 0 |
| `customer_delivery_order_lines` | 0 |
| `stock_moves` | 0 |
| `stock_scraps` | `ERR(42P01)` — tabel belum ada di DB ini |
| `mo_unbuilds` | `ERR(42P01)` — tabel belum ada di DB ini |
| `reorder_rules` | `ERR(42P01)` — tabel belum ada di DB ini |
| `fg_receipt_transfers` | 0 |
| `intercompany_transactions` | 0 |
| `audit_logs` | 1 |
| `component_picking_requests` | 0 |
| `component_picking_lines` | 0 |
| `material_returns` | `ERR(42P01)` — tabel belum ada di DB ini |
| `material_return_lines` | `ERR(42P01)` — tabel belum ada di DB ini |
| `goods_receipts` | `ERR(42P01)` — tabel belum ada di DB ini |
| `goods_receipt_lines` | `ERR(42P01)` — tabel belum ada di DB ini |
| `qc_inspections` | 0 |
| `qc_sorting_records` | `ERR(42P01)` — tabel belum ada di DB ini |
| `reject_records` | `ERR(42P01)` — tabel belum ada di DB ini |
| `vendor_returns` | `ERR(42P01)` — tabel belum ada di DB ini |
| `vendor_return_lines` | `ERR(42P01)` — tabel belum ada di DB ini |

---

## 4. 5 Query Terlambat dari Pengukuran Contoh (`modules=all`)

Dari sampel `GET /api/workspace` (`modules=all`, total **139.6 ms**, `tx_connect=0.2ms`, `tx_begin=5.2ms`, `tx_set_config=6.1ms`, `tx_query=118.4ms`, `tx_commit=4.4ms`, `workspace_wave1_legacy=101.5ms`, `workspace_wave2=14.1ms`):

| Peringkat | Nama Query | Durasi (ms) | Jumlah Baris Tabel |
|---:|---|---:|---:|
| 1 | `q_invoices_legacy` | **11.6** | 4 |
| 2 | `q_partners_legacy` | **11.0** | 4 |
| 3 | `q_products_legacy` | **8.7** | 12 |
| 4 | `q_accounts_legacy` | **7.6** | 83 |
| 5 | `q_sales_orders_legacy` | **7.2** | 3 |

---

## 5. Temuan Utama Awal (Tanpa Optimasi di Tahap Ini)

1. **Overhead round-trip per query (~4.2–6.0 ms/query)** mendominasi waktu muat meski jumlah baris tabel masih sangat kecil (0–83 baris).
2. **Overhead transaksi per request (`tx_begin` + `tx_set_config` + `tx_commit`)** rata-rata **~13–16 ms** di setiap request mutasi maupun `GET /api/workspace`.
3. **Eksekusi serial di `runDbTasks`** saat berada di dalam transaksi `withCompanyContext` menyebabkan latensi terakumulasi linier terhadap jumlah query (mis. `all`: 18 query → 139.6 ms pada DB legacy ini; bila skema multi-company aktif dengan 45–61 slot query dan RTT lebih tinggi, totalnya dapat melampaui 800 ms dengan sangat mudah).
4. **Refresh pasca-mutasi di klien**: Beberapa aksi seperti validasi MO selesai me-refresh 4 modul sekaligus (`['manufacturing', 'inventory', 'sales', 'purchase']`), yang di skema multi-company memicu hampir seluruh query workspace dalam satu transaksi serial.

---

## 6. Cara Mengambil Data Langsung di Browser

1. Buka DevTools → Console, jalankan:
   ```js
   localStorage.setItem('debugPerf', '1');
   ```
2. Lakukan aksi di aplikasi. Konsol akan menampilkan:
   - `[perf] api <METHOD> <path>` beserta `durMs` dan header `Server-Timing` lengkap.
   - `[perf] refreshAfterMutation` beserta `modules` dan `refreshMs`.
   - `[perf] action` beserta `action`, `mutationMs`, dan `refreshMs` secara terpisah.
3. Matikan kembali dengan:
   ```js
   localStorage.removeItem('debugPerf');
   ```

---

## 7. Tahap Performa 2 — Sebelum & Sesudah (Narrow Reload `?tables=`, `?skipPrefs=1`, Non-Blocking Refresh)

Perubahan tanpa mengubah logika bisnis, validasi, RLS, skema DB, maupun hasil perhitungan:

1. **`GET /api/workspace?tables=...&skipPrefs=1`**: whitelist ketat (`VALID_WORKSPACE_TABLES`, 63 field), menolak nama kosong/tidak valid dengan HTTP `400` (`INVALID_WORKSPACE_TABLES`), melewatkan `getUserPreferences` pada refresh rutin, dan tidak pernah *fallback* ke `full = true`.
2. **`REFRESH_SETS` di `src/App.tsx`**: setiap aksi MO/BoM/Workcenter/Picking/SO/PO/Invoice/Scheduler/Integrasi hanya me-refresh tabel yang relevan.
3. **Refresh non-blocking + koalesensi 300 ms**: `setBusyId(null)` dan toast langsung dijalankan begitu mutasi sukses; refresh berjalan di latar belakang tanpa `await`, digabung dalam jendela `300 ms`, dilindungi `fetchSeqRef`, dan menampilkan indikator `"Menyinkronkan..."` (atau banner `"Data belum tersinkron, klik untuk muat ulang"` bila gagal tanpa menghapus data lokal).
4. **Patching hasil MO seketika**: `patchManufacturingOrders` langsung memperbarui `workspace.manufacturingOrders` dari respons endpoint MO (termasuk `backorderMo`, `originalMo`, `createdMos`, `mo`/`mos`, dan `pauseMoWorkorder` yang kini ikut mengembalikan `manufacturingOrder`).

### Perbandingan Jumlah Query per Aksi MO (Sebelum vs Sesudah)

Pengukuran dilakukan pada `getErpWorkspace` terhadap DB lingkungan saat ini (`mcReady = false`, pool *warm-up*, 2026-12-19) sekaligus batas atas slot skema Multi-Company (`mcReady = true`):

| Jenis Aksi | Parameter Lama (`?modules=`) | Slot MC Lama | Query DB Aktual Lama | Durasi Lama (ms) | Parameter Baru (`REFRESH_SETS` / `?tables=`) | Slot MC Baru | Query DB Aktual Baru | Durasi Baru (ms) | Tambahan (`allCompanies`/`settingsBundle`) |
|---|---|---:|---:|---:|---|---:|---:|---:|---|
| Konfirmasi, Stage, Jadwal, Cancel, Start/Pause/Done WO, Output, Konsumsi | `manufacturing` | 43 | 15 | 144.8* | `mo` (7 tabel) | **7** | **3** | **8.5** | Dihapus (`[]` vs `allCompanies, settingsBundle`) |
| Hitung Ulang Material MO | `manufacturing` | 43 | 15 | 21.5 | `moWithPr` (8 tabel) | **8** | **3** | **6.6** | Dihapus (`[]`) |
| Picking Komponen MO (create/check/pick/confirm/cancel) | `manufacturing,inventory` | 49 | 15 | 23.7 | `moWithPickLines` (8 tabel) | **8** | **3** | **6.8** | Dihapus (`[]`) |
| Validasi Selesai MO (+ Backorder) | `manufacturing,inventory,sales,purchase` | 49 | 15 | 25.1 | `moValidate` (8 tabel) | **8** | **3** | **7.5** | Dihapus (`[]`) |
| Ubah Qty / Reset Draft / Split MO | `manufacturing,shopfloor,inventory` | 49 | 15 | 22.8 | `mo` (7 tabel) | **7** | **3** | **6.6** | Dihapus (`[]`) |
| Buat MO dari SO | `sales,manufacturing` | 43 | 15 | 25.4 | `moFromSo` (8 tabel) | **8** | **4** | **7.9** | Dihapus (`[]`) |
| Aksi BoM (versi, aktif, operasi, konsumsi, tipe, byproduct, alternatif, mass-replace) | `manufacturing,shopfloor` | 43 | 15 | 27.3 | `bom` (5 tabel) | **5** | **2** | **10.5** | Dihapus (`[]`) |
| Aksi Workcenter (create/update) | `manufacturing,shopfloor` | 43 | 15 | 21.4 | `workcenter` (1 tabel) | **1** | **0**† | **0.2** | `allCompanies` (cached) |

\* Sampel pertama (berjalan tepat setelah warm-up query pertama); pengukuran berikutnya stabil di ~21–27 ms untuk jalur `?modules=`.  
† Tabel `workcenters` belum ada di DB legacy lingkungan ini (`mcReady = false`), sehingga jalur fallback tidak menjalankan query `q_workcenters`.

- **Pengurangan slot query MC**: dari **43–49 slot** turun menjadi **1–8 slot** (**-81% hingga -98%**).
- **Pengurangan query DB aktual (legacy)**: dari **15 query** turun menjadi **0–4 query** (**-73% hingga -100%**), ditambah penghapusan `getUserPreferences` lewat `?skipPrefs=1` di setiap refresh latar belakang.
- **Waktu tunggu UX setelah klik aksi**: turun menjadi **0 ms untuk refresh** (langsung tidak terblokir karena tidak ada `await refreshAfterMutation` di jalur tombol aksi).

