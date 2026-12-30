# Audit & Rencana Perbaikan Konsumsi Bahan Repair Order (`lineType = 'add'`)

> **Status:** LANGKAH 0 — AUDIT SAJA (belum ada kode atau data produksi yang diubah).
> **Target Bug:** `src/server/repair.ts:3531-3560` (`POST /api/repair/:id/end`, cabang `lineType === 'add'`).

---

## Ringkasan Masalah

Pada saat **End Repair** dijalankan untuk baris Parts bertipe `add`:

1. Stok lot sumber (`stock_lots.qty_on_hand`) **sudah berkurang dengan benar** (`src/server/repair.ts:3525-3529`) dan **tidak ada** baris `stock_lots` baru yang dibuat di gudang barang jadi (`WH-SHI/FG`).
2. Namun entri ledger `stock_moves` (`src/server/repair.ts:3531-3549`) ditulis secara keliru dengan:
   - `toLocation: ro.productDestLocation` (default `WH-SHI/FG`) — **seharusnya** lokasi konsumsi virtual, bukan gudang barang jadi.
   - `stockStatus: 'available'` — **seharusnya** `'consumed'` agar konsisten dengan konsumsi bahan MO.
3. `repair_order_lines.dest_location` juga tidak disetel ulang ke lokasi konsumsi saat `End Repair` (berbeda dengan cabang `remove`/`recycle` di baris `3689` yang menyetel `destLocation: targetLocation`).
4. Di sisi frontend (`src/components/odoo/repair/OdooRepairFormSheet.tsx:486-490` & `1635-1643`), `defaultDestForType('add')` masih mengembalikan `productDestLocation` dan input kolom `Dest. Location` tetap dapat diedit untuk baris `add`.
5. `resolveRepairLineDestination('add', ...)` di `src/server/repair.ts:284-295` juga masih mengembalikan `headerLocations.productDestLocation`.

Akibatnya:
- Pada ledger `stock_moves`, **Pergerakan Stok** (`repair.smart.stockMoves`), dan **Product Moves** (`OdooProductMovesSubView`), bahan yang habis dipakai terlihat seolah **"dipindahkan ke `WH-SHI/FG`"**, bukan **"dikonsumsi / keluar dari stok"**.
- Pada filter `outgoing` di `OdooProductMovesSubView.tsx:179-187`, move bahan Repair ke `WH-SHI/FG` malah tidak terdeteksi sebagai pergerakan keluar (`outgoing`).

---

## 1. Bagaimana Konsumsi Bahan MO Dicatat

Referensi utama: `src/db/erp.ts:11066-11086` (produksi selesai / konsumsi aktual komponen MO) dan `src/db/erp.ts:11135-11154` (scrap).

| Aspek | Konvensi MO Saat Ini |
| :--- | :--- |
| **Sumber (`fromLocation`)** | `'WH-SHI/Production'` |
| **Tujuan (`toLocation`)** | **`'Production/Consumed'`** |
| **Status (`stockStatus`)** | **`'consumed'`** |
| **Jenis dokumen (`sourceDocType`)** | `'mo_consumption'` |
| **Baris `stock_lots` di lokasi tujuan?** | **Tidak ada.** Pengurangan hanya dilakukan pada `stock_lots.qty_on_hand` lot sumber. |
| **Terdaftar di `warehouse_locations`?** | Tidak wajib secara fisik; `'Production/Consumed'` dipakai langsung sebagai teks `to_location` (serupa dengan `'Partner Locations/Customers'` di `src/db/step6.ts:1732, 1805, 1870`). |
| **Apakah dihitung sebagai stok on-hand?** | **Tidak.** Semua laporan stok on-hand & valuasi (`src/db/step8.ts:798-914` dan `OdooInventoryView.tsx:3358-3413`) membaca tabel **`stock_lots` WHERE `qty_on_hand > 0`**, **bukan** menjumlahkan `stock_moves`. |

Catatan tambahan untuk `location_type` di `warehouse_locations` (`src/db/migrations/001_multi_company_v2.sql:115-123` & `src/db/schema.ts:287`):
- Kolom `location_type` bertipe `TEXT NOT NULL` **tanpa** CHECK constraint, sehingga nilai `'virtual'` (atau `'consumption'`) aman digunakan tanpa migrasi DDL destruktif.

---

## 2. Desain Lokasi Konsumsi Virtual untuk Repair

### Pilihan Penamaan (perlu konfirmasi pemilik)

| Opsi | Kode Lokasi | Catatan |
| :--- | :--- | :--- |
| **A (Direkomendasikan — selaras MO)** | **`Repair/Consumed`** | Konsisten langsung dengan konvensi MO (`Production/Consumed`). Pendek, jelas di UI & PDF, langsung terbaca sebagai konsumsi (keluar dari stok). |
| **B (Gaya Odoo Virtual Locations)** | **`Virtual Locations/Repair`** | Selaras dengan konvensi `Partner Locations/Customers` di `src/db/step6.ts`. |

> Audit ini menggunakan `Repair/Consumed` sebagai rekomendasi utama; **konfirmasi Opsi A atau B** sebelum Langkah 1 dijalankan.

### Aturan Per Perusahaan & Idempotent
- **Kode lokasi per perusahaan:** cukup satu lokasi virtual standar per perusahaan aktif (atau `Repair/Consumed` / `Virtual Locations/Repair`) dengan:
  - `location_type = 'virtual'` (bukan lokasi penyimpanan fisik).
  - `is_active = true`.
- **Pembuatan otomatis & idempotent:** saat bootstrap / `resolveCompanyRepairDefaults` (atau helper `ensureRepairConsumptionLocation(tx, companyId, whId)`), cek apakah baris `warehouse_locations` dengan `(company_id, code)` sudah ada; jika belum ada dan perusahaan memiliki warehouse aktif, sisipkan dengan guard `WHERE NOT EXISTS`.
  - Karena `stock_lots` **tidak pernah** dibuat pada lokasi ini (hanya pengurangan `qty_on_hand` di lot sumber + pencatatan `stock_moves`), lokasi ini **tidak pernah** dihitung sebagai stok on-hand maupun masuk valuasi inventaris.
- **Konvensi `stock_moves` untuk baris `add`:**
  - `fromLocation`: `line.srcLocation || srcLot.warehouseLocation`
  - `toLocation`: **`'Repair/Consumed'`** (atau opsi yang dipilih pemilik)
  - `stockStatus`: **`'consumed'`**
  - `sourceDocType`: `'repair_order'` (tidak berubah agar smart button & `DELETE` guard tetap kompatibel).
- **Baris `remove` & `recycle`:** **tidak berubah** — tetap membuat/menambah lot non-sellable (`stock_status = 'quarantine'`, `qc_status = 'quarantine'`) di `ro.removedLocation` (`WH-SHI/Repair-Removed`) dan `ro.recycleLocation` (`WH-SHI/Repair-Recycle`).

---

## 3. Daftar Semua Tempat yang Membaca `stock_moves` / Lokasi

| File & Baris | Fungsi / Layar | Cara Membaca Data | Dampak Perubahan |
| :--- | :--- | :--- | :--- |
| `src/db/step8.ts:798-914` | Laporan **Inventory Valuation** & stok per lokasi | Agregasi `FROM stock_lots WHERE qty_on_hand > 0 GROUP BY warehouse_location, ownership_type, stock_status`. **Tidak** membaca `stock_moves`. | **Aman.** Lokasi konsumsi tidak punya `stock_lots` sehingga tidak pernah muncul sebagai stok on-hand/valuasi. |
| `src/db/step8.ts:268-278` | Ringkasan KPI stok (owned FG/RM/quarantine/reject) | `SUM(stock_lots.qty_on_hand)` filter `stock_status`. | **Aman.** Tidak terpengaruh `stock_moves`. |
| `src/components/odoo/OdooInventoryView.tsx:3160-3242` | **Laporan → Pergerakan Stok** (`report_moves` / `report_move_analysis`) | Menampilkan tabel `data.stockMoves` apa adanya (`fromLocation`, `toLocation`, `qty`, `stockStatus`). | **Membaik.** Kini tampil `WH-SHI/RM → Repair/Consumed` dengan status `consumed`. |
| `src/components/odoo/OdooInventoryView.tsx:3357-3414` | **Laporan → Stok / Lokasi / Valuasi** (`report_stock`, `report_locations`, `report_valuation`) | Menampilkan `groupedLots` dari `stock_lots`. | **Aman.** Tidak ada lot di lokasi virtual. |
| `src/components/odoo/OdooProductMovesSubView.tsx:60-74, 170-187` | **Product → Pergerakan (Moves)** & filter `incoming`/`outgoing` | Menampilkan `data.stockMoves` per `productId`. Filter `outgoing` saat ini hanya mengecek `'Production'`, `'Scrap'`, dan `isOutgoingCustomer`. | **Perlu penyesuaian kecil di Langkah 1:** tambahkan kondisi `row.toLoc.includes('Consumed')` (atau `row.toLoc.includes('Repair')`) agar move konsumsi Repair ikut masuk filter `outgoing`. |
| `src/components/odoo/OdooPurchaseView.tsx:1202` | Kalkulasi terkait PO / penerimaan | Memakai `data.stockMoves` (hanya referensi memo/po receipt). | **Aman.** Tidak memproses `sourceDocType = 'repair_order'`. |
| `src/components/odoo/ManufacturingSubViews.tsx:1368-1380` | Ringkasan lokasi gudang di MO (`.slice(0, 6)`) | Menampilkan `data.warehouseLocations`. | **Catatan:** jika `Repair/Consumed` disimpan di `warehouse_locations` dengan `location_type = 'virtual'`, pastikan tidak menggeser urutan lokasi fisik utama (tambahkan ke `warehouse_locations` hanya bila diurutkan/difilter `location_type != 'virtual'`, atau biarkan sebagai lokasi virtual murni di ledger seperti `Production/Consumed`). |
| `src/server/createApp.ts:2947-2981` | `GET /api/stock-moves` | Mengembalikan 200 baris terbaru `stock_moves` per scope company. | **Aman.** Tidak ada filter/asumsi pada `toLocation`. |
| `src/db/erp.ts:1471-1488` | Payload `/api/workspace` (`stockMoves`) | Mengambil `stock_moves` per scope company. | **Aman.** |
| `src/server/repair.ts:2182-2190, 3210-3217` | Detail RO (`stockMoves`) & guard `DELETE` RO | Filter berdasarkan `source_doc_type = 'repair_order'` & `source_doc_id`. | **Aman.** `sourceDocType` tetap `'repair_order'`. |
| `src/components/odoo/repair/OdooRepairFormSheet.tsx:486-490, 1635-1643, 2058-2090` | Form Repair (kolom `Dest. Location` Parts & modal smart button `Stock Moves`) | Menampilkan `line.destLocation` & `detail.stockMoves`. | **Diperbarui di Langkah 1:** `defaultDestForType('add')` mengembalikan lokasi konsumsi Repair dan input `Dest. Location` menjadi read-only untuk baris `add`. |
| `verify_repair.ts:320-326` | Unit test `resolveRepairLineDestination` | Saat ini menguji `resolveRepairLineDestination('add', locs) === 'WH-SHI/FG'`. | **Diperbarui di Langkah 1:** ubah ekspektasi menjadi lokasi konsumsi Repair. |

---

## 4. Dampak ke RO yang Sudah Ada (`RO/2026/00002`) & Usulan SQL Koreksi

### Kondisi Data Saat Ini
Pada `RO/2026/00002` (yang sudah berstatus `done` / `to_be_invoiced`):
- `stock_lots.qty_on_hand` lot bahan sumber **SUDAH berkurang dengan benar satu kali** (tidak perlu diubah!).
- `stock_lots` di `WH-SHI/FG` **TIDAK PERNAH bertambah** dari baris `add` (tidak perlu diubah!).
- **Yang salah hanya metadata tujuan** pada dua tabel:
  1. `stock_moves`: baris dengan `source_doc_type = 'repair_order'` dan `source_doc_number = 'RO/2026/00002'` yang berasal dari baris `repair_order_lines` bertipe **`add`** memiliki `to_location = 'WH-SHI/FG'` dan `stock_status = 'available'`.
  2. `repair_order_lines`: baris dengan `line_type = 'add'` pada `RO/2026/00002` memiliki `dest_location = 'WH-SHI/FG'`.
- Pergerakan **unit utama** (`repair_orders.product_stock_move_id`) **tidak boleh disentuh** karena unit utama yang selesai diperbaiki memang berpindah ke `WH-SHI/FG` (atau `Quarantine` bila `require_qc = true`).

### Rencana Koreksi Data (Aman, Idempotent, Tanpa Mengubah Stok)

> **PERINGATAN:** Skrip berikut **BELUM dijalankan**. Jalankan langkah **SELECT (dry-run)** terlebih dahulu di Supabase SQL Editor dan verifikasi baris yang akan berubah sebelum menjalankan **UPDATE**.

```sql
-- ============================================================================
-- KOREKSI DATA (DRY-RUN DULU) — RO/2026/00002 (dan cek RO lain jika ada)
-- Catatan: Ganti 'Repair/Consumed' jika pemilik memilih 'Virtual Locations/Repair'.
-- Skrip ini TIDAK mengubah stock_lots.qty_on_hand sama sekali.
-- ============================================================================

-- 1. PREVIEW: pastikan hanya baris Parts line_type = 'add' yang terkena
SELECT
  ro.repair_number,
  rol.id AS line_id,
  rol.line_type,
  p.name AS product_name,
  rol.qty_done,
  rol.dest_location AS line_dest_now,
  sm.id AS move_id,
  sm.from_location,
  sm.to_location AS move_to_now,
  sm.stock_status AS move_status_now
FROM repair_orders ro
JOIN repair_order_lines rol ON rol.repair_order_id = ro.id
JOIN products p ON p.id = rol.product_id
LEFT JOIN stock_moves sm ON sm.id = rol.stock_move_id
WHERE rol.line_type = 'add'
  AND ro.repair_number = 'RO/2026/00002'
  AND (
    rol.dest_location IS DISTINCT FROM 'Repair/Consumed'
    OR (sm.id IS NOT NULL AND (sm.to_location IS DISTINCT FROM 'Repair/Consumed' OR sm.stock_status IS DISTINCT FROM 'consumed'))
  )
ORDER BY rol.id;

-- 2. (OPSIONAL — cek apakah ada RO lain yang juga terdampak bug yang sama)
SELECT ro.repair_number, COUNT(*) AS affected_add_lines
FROM repair_orders ro
JOIN repair_order_lines rol ON rol.repair_order_id = ro.id
LEFT JOIN stock_moves sm ON sm.id = rol.stock_move_id
WHERE rol.line_type = 'add'
  AND rol.stock_move_id IS NOT NULL
  AND (
    sm.to_location IS DISTINCT FROM 'Repair/Consumed'
    OR sm.stock_status IS DISTINCT FROM 'consumed'
  )
GROUP BY ro.repair_number
ORDER BY ro.repair_number;

-- 3. EKSEKUSI KOREKSI (IDEMPOTENT — jalankan hanya setelah preview sesuai)
BEGIN;

UPDATE stock_moves sm
SET
  to_location = 'Repair/Consumed',
  stock_status = 'consumed',
  notes = CASE
    WHEN COALESCE(sm.notes, '') LIKE '%[koreksi lokasi konsumsi]%' THEN sm.notes
    ELSE COALESCE(sm.notes, '') || ' [koreksi lokasi konsumsi]'
  END
FROM repair_order_lines rol
JOIN repair_orders ro ON ro.id = rol.repair_order_id
WHERE sm.id = rol.stock_move_id
  AND rol.line_type = 'add'
  AND ro.repair_number = 'RO/2026/00002'
  AND sm.id IS DISTINCT FROM ro.product_stock_move_id
  AND (sm.to_location IS DISTINCT FROM 'Repair/Consumed' OR sm.stock_status IS DISTINCT FROM 'consumed');

UPDATE repair_order_lines rol
SET dest_location = 'Repair/Consumed'
FROM repair_orders ro
WHERE rol.repair_order_id = ro.id
  AND rol.line_type = 'add'
  AND ro.repair_number = 'RO/2026/00002'
  AND rol.dest_location IS DISTINCT FROM 'Repair/Consumed';

-- Verifikasi hasil sebelum COMMIT (atau ganti COMMIT menjadi ROLLBACK jika ragu)
SELECT
  ro.repair_number,
  rol.id AS line_id,
  rol.dest_location,
  sm.to_location,
  sm.stock_status
FROM repair_orders ro
JOIN repair_order_lines rol ON rol.repair_order_id = ro.id
LEFT JOIN stock_moves sm ON sm.id = rol.stock_move_id
WHERE ro.repair_number = 'RO/2026/00002'
  AND rol.line_type = 'add'
ORDER BY rol.id;

COMMIT;
```

### Mengapa Skrip Ini Aman & Idempotent?
1. **Tidak menyentuh `stock_lots`:** kuantitas on-hand tetap persis sama.
2. **Menjaga move unit utama:** guard `sm.id IS DISTINCT FROM ro.product_stock_move_id` memastikan perpindahan unit jadi ke `WH-SHI/FG` tidak ikut diubah.
3. **Menjaga `remove`/`recycle`:** filter `rol.line_type = 'add'` hanya mengenai bahan yang dikonsumsi.
4. **Idempotent:** memakai `IS DISTINCT FROM` dan cek `[koreksi lokasi konsumsi]` sehingga aman bila dijalankan ulang.

---

## 5. Rencana Langkah 1 (Menunggu Konfirmasi)

Setelah pemilik mengonfirmasi nama lokasi konsumsi (`Repair/Consumed` vs `Virtual Locations/Repair`) dan apakah ingin menyisipkan entri virtual ke `warehouse_locations`:

1. **`src/server/repair.ts`**
   - Tambahkan konstanta `REPAIR_CONSUMPTION_LOCATION` (`'Repair/Consumed'` atau pilihan pemilik) dan pastikan helper idempotent `ensureRepairConsumptionLocation` bila disimpan di `warehouse_locations`.
   - Ubah `resolveRepairLineDestination('add', ...)` agar selalu mengembalikan lokasi konsumsi Repair.
   - Pada `normalizeRepairLines` & `POST /:id/end` cabang `lineType === 'add'`:
     - Set `toLocation = REPAIR_CONSUMPTION_LOCATION`
     - Set `stockStatus = 'consumed'`
     - Perbarui `repair_order_lines.dest_location = REPAIR_CONSUMPTION_LOCATION`.
   - Cabang `remove`/`recycle` tidak diubah.
2. **`src/components/odoo/repair/OdooRepairFormSheet.tsx`**
   - `defaultDestForType('add')` mengembalikan lokasi konsumsi Repair.
   - Kolom `Dest. Location` pada tabel Parts menjadi **read-only** (`disabled={true}` / tampilan teks terkunci) bila `line.lineType === 'add'`.
   - Baris `remove`/`recycle` tetap bisa diedit seperti sekarang.
3. **`src/components/odoo/OdooProductMovesSubView.tsx`**
   - Perluas filter `outgoing` agar mengenali `row.toLoc.includes('Consumed')` sehingga konsumsi Repair terhitung sebagai barang keluar.
4. **Tes regresi (`verify_repair.ts` & `verify_repair_ui.ts`)**
   - `resolveRepairLineDestination('add', ...)` mengembalikan lokasi konsumsi (bukan `WH-SHI/FG`).
   - `remove`/`recycle` tetap ke `Repair-Removed`/`Repair-Recycle`.
   - Static/logic check: stok lot sumber turun tepat satu kali, total stok produk turun, tidak ada stok bahan muncul di `FG`, `stock_moves` baris `add` bertatus `'consumed'`, UI Parts mengunci `Dest. Location` untuk baris `add`.

---

## Pertanyaan Konfirmasi

1. Gunakan nama lokasi konsumsi **`Repair/Consumed`** (selaras `Production/Consumed` milik MO) atau **`Virtual Locations/Repair`**?
2. Apakah lokasi konsumsi perlu ikut disimpan sebagai baris `warehouse_locations` (`location_type = 'virtual'`), atau cukup teks standar di `stock_moves` seperti `Production/Consumed` dan `Partner Locations/Customers`?
3. Setelah preview SQL dijalankan di Supabase, apakah koreksi data cukup untuk **`RO/2026/00002`** atau juga semua RO lama yang ditemukan pada query #2?
