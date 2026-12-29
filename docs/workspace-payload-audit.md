# Audit Payload `GET /api/workspace` & Sisa `<select>` Entitas (Fase 6 — Langkah 0)

**Status:** Audit saja — **tidak ada perubahan kode**.  
**Tanggal:** 2026-12-29  
**Lingkup:** Memetakan seluruh konsumsi `GET /api/workspace`, menghitung proyeksi ukuran payload pada skala **10.000** & **50.000** produk, merancang pengurangan payload bertahap yang aman dengan *feature flag*, menginventarisasi **25 `<select>` entitas tersisa**, menyusun checklist regresi, dan mengajukan keputusan untuk pemilik sebelum Langkah 1.

> **Temuan Kunci Arsitektur:**
> 1. `GET /api/workspace` (`src/server/createApp.ts:888`) **sudah mendukung** pemuatan per modul (`?modules=`) dan per tabel (`?tables=`) lewat `resolveWorkspaceDataNeeds` (`src/db/erp.ts:202`) dan `MODULE_FIELDS` (`src/App.tsx:542`).
> 2. Namun di dalam `getErpWorkspace` (`src/db/erp.ts:1103–2316`), dari puluhan tabel yang di-query hanya **4 tabel** yang memakai `.limit()`:
>    - `stockMoves`: `.limit(200)` (`src/db/erp.ts:1486`)
>    - `auditLogs`: `.limit(100)` (`src/db/erp.ts:1530`)
>    - `journalEntries`: `.limit(300)` (`src/db/erp.ts:1696`)
>    - `payments`: `.limit(300)` (`src/db/erp.ts:1708`)
> 3. Seluruh tabel besar lain — **`products`, `partners`, `stockLots`, `boms`, `bomLines`, `salesOrders`, `salesOrderLines`, `purchaseOrders`, `purchaseOrderLines`, `manufacturingOrders`, `moMaterialMoves`, `invoices`, `invoiceLines`, `journalItems`, `productionOutputs`, `goodsReceipts`, `goodsReceiptLines`, `qcInspections`, `customerDeliveryOrders`, `internalWarehouseDos`** — dimuat dengan `SELECT *` **tanpa `LIMIT`**.
> 4. Di sisi client, `workspaceCacheRef` (`src/App.tsx:1487`) menggabungkan (*merge*) dan menyimpan seluruh slice modul yang pernah dibuka user di memori browser. Setelah berpindah beberapa modul, semua tabel penuh tadi berada di RAM dan state React secara bersamaan.
> 5. **Quick win terdeteksi:** `MODULE_FIELDS.repair` (`src/App.tsx:735`) masih meminta `['partners', 'products', 'stockLots', 'registeredUsers']` dan `MODULE_FIELDS.expenses` (`src/App.tsx:731`) masih meminta `'partners'`, padahal kedua modul sudah memakai endpoint khusus (`/api/repair/*`, `/api/expense-reports/*`, `/api/lookup/*`).

---

## 1. Pemakaian Data `GET /api/workspace` per Layar / Komponen

### 1A. Ringkasan Pemakaian Tabel Besar (`src/`)
| Koleksi `data.*` | Total Hit | Jumlah File | Pemakai Terbanyak (`file:baris awal`) | Limit di DB? |
| :--- | :---: | :---: | :--- | :---: |
| `data.products` | 91 | 26 | `OdooInventoryView.tsx` (10: `:433,:479,:541,:845,...`), `OdooManufacturingView.tsx` (10: `:636,:917,:965,:2186,...`), `OdooPurchaseFormSheet.tsx` (9: `:190,:195,:239,:378,...`), `ErpModals.tsx` (6), `OdooPurchaseView.tsx` (6), `OdooQualityView.tsx` (6), `OdooProductBomSubView.tsx` (5), `OdooSalesFormSheet.tsx` (5) | **Tidak** |
| `data.partners` | 82 | 32 | `OdooAccountingView.tsx` (7: `:434,:530,:834,:992,:3726`), `OdooPurchaseView.tsx` (7: `:483,:955,:1073,:1614,...`), `OdooInventoryView.tsx` (6: `:434,:845,:890,:2242`), `OdooProductFormSheet.tsx` (6), `OdooInventoryMfgOpsView.tsx` (4), `OdooInventoryReceiptsView.tsx` (4), `OdooManufacturingView.tsx` (4), `OdooProductBomSubView.tsx` (4), `OdooProductForecastView.tsx` (4), `OdooPurchaseFormSheet.tsx` (4), `OdooSalesFormSheet.tsx` (4) | **Tidak** |
| `data.manufacturingOrders` | 67 | 18 | `OdooManufacturingView.tsx` (17: `:451,:621,:647,...`), `ManufacturingOrderDetailView.tsx` (10: `:1417,:1424,:1908,...`), `ManufacturingModule.tsx` (6), `OdooInventoryMfgOpsView.tsx` (6), `OdooInventoryReceiptsView.tsx` (4), `OdooInventoryView.tsx` (4) | **Tidak** |
| `data.purchaseOrders` | 53 | 17 | `OdooPurchaseView.tsx` (21: `:486,:630,:631,...`), `OdooProductFormSheet.tsx` (6), `OdooWarehouseQuarantineRejectView.tsx` (4), `ProcurementModule.tsx` (3) | **Tidak** |
| `data.salesOrders` | 52 | 16 | `OdooSalesView.tsx` (20: `:620,:627,:660,...`), `OdooInventoryReceiptsView.tsx` (4), `OdooProductFormSheet.tsx` (4), `OdooPurchaseView.tsx` (4), `OverviewModule.tsx` (3), `OdooPurchaseFormSheet.tsx` (3), `OdooStep6DeliveryPanel.tsx` (3) | **Tidak** |
| `data.invoices` | 51 | 10 | `OdooAccountingView.tsx` (27: `:657,:711,:723,...`), `OdooSalesView.tsx` (8), `OdooPurchaseView.tsx` (5), `AccountingModule.tsx` (4), `src/lib/accountingLedger.ts` (1) | **Tidak** |
| `data.boms` | 39 | 12 | `OdooSalesFormSheet.tsx` (8: `:250,:253,:257,:710,:922,:3011,:3338`), `ManufacturingSubViews.tsx` (5: `:955,:1397,:1456`), `OdooManufacturingView.tsx` (5), `ErpModals.tsx` (4), `OdooInventoryMfgOpsView.tsx` (4) | **Tidak** |
| `data.stockLots` | 35 | 12 | `OdooInventoryView.tsx` (10: `:437,:575,:581,:777,...`), `OdooQualityView.tsx` (6: `:184,:451,:752,:1578`), `InventoryModule.tsx` (3), `OdooComponentPickingSheet.tsx` (3), `ManufacturingOrderDetailView.tsx` (2), `OdooAccountingView.tsx` (2), `OdooProductForecastView.tsx` (2), `OdooStep6DeliveryPanel.tsx` (2), `OdooWarehouseQuarantineRejectView.tsx` (2) | **Tidak** |
| `data.bomLines` | 15 | 7 | `ManufacturingOrderDetailView.tsx` (4: `:1580,:1611,:2173,:5890`), `OdooProductBomSubView.tsx` (3), `OdooComponentPickingSheet.tsx` (2), `OdooProductFormSheet.tsx` (2), `OdooSalesFormSheet.tsx` (2) | **Tidak** |
| `data.salesOrderLines` | 12 | 4 | `OdooSalesFormSheet.tsx` (6), `OdooSalesView.tsx` (4), `OdooPurchaseFormSheet.tsx` (1), `OdooStep6DeliveryPanel.tsx` (1) | **Tidak** |
| `data.internalWarehouseDos` | 4 | 4 | `OdooAccountingView.tsx:535`, `OdooSalesFormSheet.tsx:963`, `OdooSalesView.tsx:709`, `OdooStep6DeliveryPanel.tsx:195` | **Tidak** |
| `data.customerDeliveryOrders` | 3 | 3 | `OdooAccountingView.tsx:537`, `OdooSalesFormSheet.tsx:970`, `OdooStep6DeliveryPanel.tsx:197` | **Tidak** |
| `data.stockMoves` | 3 | 3 | `OdooInventoryView.tsx:558`, `OdooProductMovesSubView.tsx:61`, `OdooPurchaseView.tsx:1202` | Ya (`200`) |
| `data.journalEntries` | 3 | 2 | `OdooAccountingView.tsx:571,574`, `src/lib/accountingLedger.ts:39` | Ya (`300`) *(tapi `journalItems` tanpa limit per baris)* |

### 1B. Pemetaan Strategi Penggantian per Layar
| Layar / File | Tabel Besar yang Dipakai | Jenis Pemakaian | Cukup `/api/lookup`? | Kebutuhan Endpoint Khusus |
| :--- | :--- | :--- | :--- | :--- |
| **Home / Dashboard** (`App.tsx`, `OverviewModule.tsx`) | `registeredUsers`, `allCompanies` *(legacy: `salesOrders`, `purchaseOrders`, `manufacturingOrders`, `invoices`, `products`, `partners`)* | Hitungan KPI & daftar ringkas | Tidak relevan (tidak perlu load list) | `GET /api/workspace/summary` (atau `/api/dashboard/metrics` — hanya `COUNT(*)` / `SUM()`) |
| **Sales List** (`OdooSalesView.tsx`) | `salesOrders`, `salesOrderLines`, `invoices`, `internalWarehouseDos`, `products`, `partners`, `boms` | Tabel list SO, filter, search, cetak CSV/PDF, map nama partner/produk | **Sebagian** — nama partner/produk/BoM bisa dari join server atau `/api/lookup?ids=` | `GET /api/sales/orders?q=&state=&limit=&offset=` + `GET /api/sales/orders/:id` |
| **Sales Form** (`OdooSalesFormSheet.tsx`) | `products`, `partners`, `boms`, `bomLines`, `salesOrderLines`, `manufacturingOrders`, `purchaseOrders`, `invoices`, `internalWarehouseDos`, `customerDeliveryOrders` | Order lines & Customer **sudah** pakai `/api/lookup/*`; sisa `templateBomId` (`:3032`), `line.bomId` (`:3395`), `partnerMap` label `bpomRegPrefix`, & preview cost dari `bomLines` | **Ya** untuk picker (`products`, `partners`, `boms`) | `GET /api/sales/orders/:id` (sudah join partner + lines + links) + `GET /api/boms/:id/cost-preview` (opsional) |
| **Purchase List & Form** (`OdooPurchaseView.tsx`, `OdooPurchaseFormSheet.tsx`) | `purchaseOrders`, `purchaseOrderLines`, `purchaseRequests`, `goodsReceipts`, `vendorReturns`, `products`, `partners`, `salesOrders`, `manufacturingOrders`, `invoices`, `stockMoves` | Vendor & Product picker **sudah** pakai `/api/lookup/*`; list tabel & map nama masih dari workspace | **Sebagian** — label dari server join atau `/api/lookup?ids=` | `GET /api/purchase/orders?q=&state=&limit=&offset=` + `GET /api/purchase/orders/:id` |
| **Contacts** (`OdooContactsView.tsx`) | `partners` | Tabel list kontak, search, filter `client`/`supplier`/`both` | **Tidak** (perlu tabel lengkap + kolom `npwp`, `bpomRegPrefix`, `notes`, statistik) | `GET /api/partners?q=&type=&limit=&offset=` + `GET /api/partners/:id` |
| **Product Master** (`OdooInventoryView.tsx` sub produk, `OdooProductFormSheet.tsx`) | `products`, `partners`, `boms`, `bomLines`, `stockLots`, `salesOrders`, `purchaseOrders`, `manufacturingOrders` | Tabel katalog produk, smart buttons (on-hand, SO/PO/MO/BoM count), edit produk + picker `ownerPartnerId`, Optional Products, Vendor List | **Ya** untuk picker (`:1391`, `:1629`, `:1721`) | `GET /api/products?q=&category=&limit=&offset=` + `GET /api/products/:id` (lengkap dengan meta JSON + hitungan smart button) |
| **Inventory Ops / Forecast / Receipts / Step 6 / Quarantine** (`OdooInventoryView.tsx`, `OdooInventoryReceiptsView.tsx`, `OdooProductForecastView.tsx`, `OdooStep6DeliveryPanel.tsx`, `OdooWarehouseQuarantineRejectView.tsx`, `OdooProductMovesSubView.tsx`) | `products`, `partners`, `stockLots`, `stockMoves`, `goodsReceipts`, `deliveryInstructions`, `internalWarehouseDos`, `customerDeliveryOrders`, `rejectRecords`, `vendorReturns`, `reorderRules`, `stockScraps`, `moUnbuilds` | List lot, forecast agregasi stok per produk, move history, receipt, picking, reject | **Ya** untuk picker lot/produk/supplier (`:666`, `:768`, `:1459`, `:1632`, `:1455`, `:1471`, `:2810`) | `GET /api/inventory/lots?q=&productId=&status=&limit=&offset=`, `GET /api/inventory/moves?productId=&limit=&offset=`, `GET /api/inventory/forecast?q=&limit=&offset=`, `GET /api/inventory/receipts` |
| **Manufacturing (MO/BoM/ShopFloor)** (`OdooManufacturingView.tsx`, `ManufacturingOrderDetailView.tsx`, `ManufacturingSubViews.tsx`, `OdooProductBomSubView.tsx`, `OdooComponentPickingSheet.tsx`, `OdooInventoryMfgOpsView.tsx`, `OdooShopFloorView.tsx`) | `manufacturingOrders`, `moMaterialMoves`, `moWorkorders`, `boms`, `bomLines`, `bomOperations`, `bomByproducts`, `bomChangeLogs`, `products`, `partners`, `stockLots`, `componentPickingRequests`, `productionOutputs`, `materialReturns` | Picker entitas **sudah** pakai `/api/lookup/*`; list MO/BoM & ketersediaan bahan masih dari workspace | **Ya** untuk picker (sudah selesai di Fase 4) | `GET /api/manufacturing/orders?q=&stage=&limit=&offset=`, `GET /api/manufacturing/orders/:id`, `GET /api/boms?q=&activeOnly=&limit=&offset=`, `GET /api/boms/:id` |
| **Quality** (`OdooQualityView.tsx`) | `qcInspections`, `qcSortingRecords`, `quality` (QCP/Checks/Alerts), `products`, `partners`, `stockLots`, `boms`, `goodsReceipts`, `manufacturingOrders` | Tabel pemeriksaan QC + 5 `<select>` produk/lot | **Ya** untuk 5 picker (`:904`, `:1550`, `:1570`, `:2061`, `:2082`) | `GET /api/quality/inspections?q=&status=&limit=&offset=` |
| **Accounting / Invoicing** (`OdooAccountingView.tsx`, `accountingLedger.ts`) | `invoices`, `invoiceLines`, `journalEntries`, `journalItems`, `payments`, `accounts`, `journals`, `taxConfigurations`, `fiscalPeriods`, `bankAccounts`, `accountingConfig`, `partners`, `products`, `stockLots`, `salesOrders`, `purchaseOrders`, `customerDeliveryOrders`, `internalWarehouseDos` | Partner & Expense Product **sudah** pakai `/api/lookup/*`; **kalkulasi laporan keuangan (`accountingLedger.ts`) menghitung Neraca/Laba Rugi/Aging/GL di browser** dari seluruh `invoices` & `journalEntries`/`journalItems`! | **Ya** untuk picker (selesai di Fase 5) | `GET /api/accounting/invoices?moveType=&q=&state=&limit=&offset=`, `GET /api/accounting/journal-entries?limit=&offset=`, & pindahkan laporan (GL/TB/BS/PL/Aging) ke endpoint agregasi server |
| **Expenses** (`OdooExpensesView.tsx`, `expenses/*`) | Sudah punya `/api/expense-reports/*`; di workspace masih memuat `accounts`, `journals`, `taxConfigurations`, `partners`, `workspaceMembers`, `registeredUsers` | Vendor **sudah** pakai `/api/lookup/partners?source=expenses`; `partners` di workspace tidak lagi wajib untuk form baru | **Ya** | Hapus `partners` dari `MODULE_FIELDS.expenses` setelah verifikasi label |
| **Repair** (`OdooRepairView.tsx`, `repair/*`) | Sudah punya `/api/repair/*`; di workspace masih memuat `partners`, `products`, `stockLots`, `registeredUsers` | Seluruh picker **sudah** pakai `/api/lookup/*` | **Ya** | Hapus `partners`, `products`, `stockLots` dari `MODULE_FIELDS.repair` |
| **Legacy Modules** (`SalesModule.tsx`, `ProcurementModule.tsx`, `ManufacturingModule.tsx`, `BomModule.tsx`, `InventoryModule.tsx`, `AccountingModule.tsx`, `PartnersModule.tsx`, `ErpModals.tsx`) | `products`, `partners`, `boms`, `bomLines`, `stockLots`, `salesOrders`, `purchaseOrders`, `manufacturingOrders`, `invoices` | Komponen legacy + modal cepat | **Ya** untuk 8 picker `ErpModals.tsx` | Verifikasi apakah komponen `*Module.tsx` masih dirender atau dead code |

---

## 2. Ukuran Payload Sekarang & Proyeksi 10.000 / 50.000 Produk

> **Catatan Metodologi:** `DATABASE_URL` tidak tersedia di lingkungan container ini sehingga angka di bawah adalah **estimasi analitik berbasis lebar kolom asli** dari `src/types/erp.ts` dan `src/db/schema.ts` (JSON mentah UTF-8 tanpa pretty-print; rasio gzip JSON repetitif ≈ 5–6×). Waktu buka dihitung untuk jaringan kantor normal (~20 Mbps / 2,5 MB/detik) dan perangkat desktop standar (parse + React hydration).

### 2A. Estimasi Rata-Rata Ukuran per Baris JSON
| Tabel | Estimasi Bytes/Baris (JSON Mentah) | Alasan Utama |
| :--- | :---: | :--- |
| `products` (+ extended meta dari `attachProductMeta`) | **~950 B** | 40+ kolom (`name`, `sku`, `barcode`, `notes`, `salesNotes`, `purchaseNotes`, `receiptDescription`, `deliveryDescription`, `incomeAccount`, `expenseAccount`, `routes[]`, `trackingMode`, dll.) |
| `stockLots` | **~320 B** | 13 kolom (`lotNumber`, `warehouseLocation`, `expiryDate`, status, qty) |
| `partners` | **~380 B** | 14 kolom (`name`, `address`, `phone`, `email`, `npwp`, `bpomRegPrefix`, `notes`) |
| `boms` | **~420 B** | 19 kolom + `notes` |
| `bomLines` | **~180 B** | ~8 kolom per baris (asumsi rata-rata ~8 baris/BoM) |
| `salesOrders` + `salesOrderLines` | **~650 B / SO** + **~320 B / line** | Catatan, syarat bayar, status pengiriman/penagihan |
| `invoices` + `invoiceLines` | **~600 B / inv** + **~300 B / line** | Status pajak, alamat, referensi DO/PO |
| `journalItems` (per entry) | **~240 B / item** | Walau `journalEntries` di-limit 300, semua `journalItems` ikut ditarik (~4–8 baris/entry) |

### 2B. Proyeksi Total Payload per Modul Berat (`inventory` / `manufacturing` / `sales`)
| Skenario | Volume Data (Asumsi Realistis) | JSON Mentah (Est.) | Gzipped (Est.) | Waktu Unduh + Parse + Render (Est.) | Dampak UX |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Saat Ini (Demo/Awal)** | 150 produk, 400 lot, 80 partner, 40 BoM, 300 transaksi | **~0,7 – 1,2 MB** | ~150 – 220 KB | **~0,4 – 0,9 detik** | Lancar |
| **10.000 Produk** | 10.000 produk (~9,5 MB), 40.000 lot (~12,8 MB), 4.000 partner (~1,5 MB), 2.500 BoM + 20.000 line (~4,6 MB), 5.000 SO/PO/Inv (~6,5 MB) | **~35 – 42 MB** | ~6 – 8 MB | **~5 – 12 detik** *(timeout/OOM risiko tinggi di Vercel Serverless & HP)* | Freeze UI saat pindah tab, RAM tab >250 MB |
| **50.000 Produk** | 50.000 produk (~47,5 MB), 200.000 lot (~64 MB), 15.000 partner (~5,7 MB), 10.000 BoM + 80.000 line (~18,6 MB), 20.000 SO/PO/Inv (~26 MB) | **~160 – 190 MB** | ~28 – 35 MB | **Gagal / Crash** *(melebihi batas respons Vercel Function **4,5 MB**, OOM browser tab)* | **Tidak bisa dibuka sama sekali** |

### 2C. Urutan Penyebab Paling Berat (Bottleneck)
1. **`stockLots` (≈35–40% payload):** tumbuh terus setiap batch produksi & penerimaan barang, tanpa `LIMIT` dan tanpa filter `qtyOnHand > 0` default.
2. **`products` (≈25–30% payload):** paling lebar per baris (~950 B karena `attachProductMeta` + kolom catatan panjang).
3. **`salesOrders` / `purchaseOrders` / `invoices` + tabel `*_lines` (≈15–20% payload):** menumpuk historis bertahun-tahun tanpa filter tanggal/paginasi.
4. **`boms` + `bomLines` (≈10–12% payload):** versi lama/arsip ikut dikirim seluruhnya.
5. **Efek ganda di browser:** `workspaceCacheRef` menyimpan seluruh objek JSON mentah dalam JS heap, ditambah `new Map(...)` / `.filter()` di setiap `useMemo` komponen (`OdooInventoryView`, `OdooManufacturingView`, `OdooAccountingView`), memicu jeda *garbage collection* & *main-thread blocking* >2–5 detik.
6. **Batas platform:** Serverless API (Vercel / Cloud Run default) memiliki batas ukuran respons (di Vercel **4,5 MB** hard limit per HTTP response). Pada **~3.000–5.000 produk**, `GET /api/workspace` versi sekarang sudah berisiko melewati batas respons meski terkompresi!

---

## 3. Rancangan Pengurangan Payload Bertahap yang Aman

### Tahap A — Workspace "Shell" Ringan (Hanya Master Kecil & Hitungan)
Tambahkan mode baru pada `GET /api/workspace?mode=shell` (tetap pertahankan perilaku penuh lama jika `mode` tidak dikirim):
- **Tetap dimuat di shell:** `user`, `activeCompany`, `companies`, `selectedCompanyIds`, `userPreferences`, `appSettings`, `allCompanies`, `warehouses`, `warehouseLocations`, `workcenters`, `accounts` (COA), `journals`, `taxConfigurations`, `fiscalPeriods`, `bankAccounts`, `accountingConfig`, `registeredUsers`, `workspaceMembers`, `externalIntegrations`.
- **Hanya hitungan / badge (`summary`):** `counts: { products, partners, boms, stockLots, salesOrdersOpen, purchaseOrdersOpen, manufacturingOrdersActive, invoicesUnpaid, qcPending, repairOpen }`, dihitung lewat `SELECT COUNT(*)` cepat berindeks.
- **Target ukuran shell:** **< 150 KB** JSON mentah (**< 35 KB** gzipped) — konstan baik pada 100 produk maupun 500.000 produk.

### Tahap B — Pemuatan Data Besar per Layar (Paginasi Server-Side)
Ikuti pola yang **sudah terbukti** di modul **Repair** (`src/server/repair.ts`) dan **Expenses** (`src/server/expenseReports.ts`):
1. **Quick win (0 endpoint baru):** Bersihkan `MODULE_FIELDS.repair` (`partners`, `products`, `stockLots`) dan `MODULE_FIELDS.expenses` (`partners`) di `src/App.tsx:727-736`.
2. **Endpoint Master List Berpaginasi:**
   - `GET /api/products?q=&category=&companyScope=&limit=30&offset=0` + `GET /api/products/:id`
   - `GET /api/partners?q=&type=&limit=30&offset=0` + `GET /api/partners/:id`
   - `GET /api/boms?q=&activeOnly=&limit=30&offset=0` + `GET /api/boms/:id`
   - `GET /api/inventory/lots?q=&productId=&stockStatus=&qcStatus=&inStockOnly=&limit=30&offset=0`
   - `GET /api/inventory/moves?productId=&lotId=&limit=50&offset=0`
   - `GET /api/inventory/forecast?q=&category=&limit=30&offset=0`
3. **Endpoint Transaksi List + Detail:**
   - `GET /api/sales/orders?q=&state=&limit=30&offset=0` + `GET /api/sales/orders/:id`
   - `GET /api/purchase/orders?q=&state=&limit=30&offset=0` + `GET /api/purchase/orders/:id`
   - `GET /api/manufacturing/orders?q=&stage=&limit=30&offset=0` + `GET /api/manufacturing/orders/:id`
   - `GET /api/accounting/invoices?moveType=&q=&state=&limit=30&offset=0` + `GET /api/accounting/invoices/:id`
   - `GET /api/quality/inspections?q=&status=&limit=30&offset=0`
4. **Laporan Keuangan Server-Side:** Pindahkan kalkulasi `accountingLedger.ts` (Trial Balance, Balance Sheet, P&L, Aging, GL) ke endpoint SQL agregasi agar `journalItems` & `invoices` historis tidak pernah ditarik ke browser.
5. **Kolom nama ringan:** Setiap list endpoint mengembalikan `productName`/`productSku`/`partnerName`/`bomCode` hasil `LEFT JOIN` sehingga layar tabel **tidak butuh** `data.products` atau `data.partners` sama sekali. Form detail menggunakan `/api/lookup/*?ids=` untuk hidrasi.

### Tahap C — Strategi Feature Flag & Rollback Aman
Gunakan flag bertingkat (bisa dikembalikan seketika tanpa rewrite):
1. **Flag server (`WORKSPACE_LITE_MODE` di env / `app_settings`):**
   - `off` (default awal): perilaku `GET /api/workspace` saat ini tetap aktif penuh.
   - `shadow`: server mencatat ukuran payload & waktu respons shell vs full di log (tanpa mengubah respons ke user).
   - `on`: modul yang sudah dimigrasi (satu per satu via daftar, mis. `WORKSPACE_LITE_MODULES=repair,expenses,contacts,products`) tidak lagi memuat tabel besar dari `/api/workspace`.
2. **Override darurat client (`?legacyWorkspace=1` atau `localStorage` flag admin):** bila ada layar bermasalah di produksi, pemilik bisa langsung memaksa fallback ke `GET /api/workspace` penuh untuk modul tersebut sambil perbaikan disiapkan.
3. **Batas pengaman sementara (*safety cap*):** pada endpoint legacy `/api/workspace`, siapkan opsi env `WORKSPACE_LEGACY_ROW_CAP` (default nonaktif agar tidak memotong data tanpa izin pemilik) untuk mencegah crash bila tabel meledak sebelum migrasi tuntas.

---

## 4. Sisa 25 `<select>` Entitas — Daftar, Risiko & Urutan Penggantian

| Urutan Gelombang | File:Baris | Entitas / Field | Risiko Migrasi | Catatan |
| :---: | :--- | :--- | :---: | :--- |
| **1 — Sales BoM** | `src/components/odoo/OdooSalesFormSheet.tsx:3032` | BoM (`templateBomId`) | Rendah | Ganti ke `<OdooMany2One entity="boms" source="sales">` |
| **1 — Sales BoM** | `src/components/odoo/OdooSalesFormSheet.tsx:3395` | BoM (`line.bomId` — filter per produk MO plan) | Rendah–Sedang | Pass `extraParams={{ productId: line.productId, activeOnly: '1' }}` |
| **2 — Inventory** | `src/components/odoo/OdooInventoryView.tsx:2810` | Partner (`convertSupplierId`, Convert PR → PO) | Rendah | `source="inventory"`, `type="supplier"` (pola sama dgn `OdooPurchaseView.tsx`) |
| **2 — Inventory** | `src/components/odoo/OdooProductForecastView.tsx:666` | Lot (`selectedLotId`) | Rendah | `source="inventory"`, `productId` |
| **2 — Inventory** | `src/components/odoo/OdooProductForecastView.tsx:768` | Partner (`repSupplierId`) | Rendah | `source="inventory"`, `type="supplier"` |
| **2 — Inventory** | `src/components/odoo/OdooStep6DeliveryPanel.tsx:1459` | Lot (`row.preferredLotId`) | **Tinggi** | Terkait alokasi FIFO/FEFO & validasi kuota DO — wajib tes alokasi penuh/parsial |
| **2 — Inventory** | `src/components/odoo/OdooStep6DeliveryPanel.tsx:1632` | Lot (`row.lotId` aktual) | **Tinggi** | Terkait pengurangan stok & surat jalan — cek `stockStatus`/`qcStatus` & `inStockOnly` |
| **2 — Inventory** | `src/components/odoo/OdooWarehouseQuarantineRejectView.tsx:1455` | Product (`manualRejectProductId`) | Sedang | Reset lot saat produk berubah |
| **2 — Inventory** | `src/components/odoo/OdooWarehouseQuarantineRejectView.tsx:1471` | Lot (`manualRejectLotId`) | Sedang | Filter `productId` |
| **3 — Product Master** | `src/components/odoo/OdooProductFormSheet.tsx:1391` | Partner (`ownerPartnerId`) | Rendah | `source="inventory"`, `allowClear` |
| **3 — Product Master** | `src/components/odoo/OdooProductFormSheet.tsx:1629` | Product (Optional Products `p.id`) | Sedang | Multi-add list — pakai `<OdooMany2One>` untuk tambah item baru |
| **3 — Product Master** | `src/components/odoo/OdooProductFormSheet.tsx:1721` | Partner (Vendor List `line.vendorId`) | Sedang | Per baris tabel vendor (perlu `createPortal`, sudah built-in) |
| **4 — Quality** | `src/components/odoo/OdooQualityView.tsx:904` | Product (`editingQcp.productId`) | Rendah | `source="quality"`, `allowClear` |
| **4 — Quality** | `src/components/odoo/OdooQualityView.tsx:1550` | Product (`newCheckForm.productId`) | Sedang | Reset `lotId` saat produk berubah |
| **4 — Quality** | `src/components/odoo/OdooQualityView.tsx:1570` | Lot (`newCheckForm.lotId`) | Sedang | Filter `productId` |
| **4 — Quality** | `src/components/odoo/OdooQualityView.tsx:2061` | Product (`alertForm.productId`) | Sedang | Reset `lotId` saat produk berubah |
| **4 — Quality** | `src/components/odoo/OdooQualityView.tsx:2082` | Lot (`alertForm.lotId`) | Sedang | Filter `productId` |
| **5 — Legacy Modals** | `src/components/ErpModals.tsx:256` | Partner (`soClientId`) | Rendah | Cek dulu apakah modal masih dipanggil dari UI aktif |
| **5 — Legacy Modals** | `src/components/ErpModals.tsx:272` | BoM (`soBomId`) | Rendah | Sama — bila dead code, lebih aman didepresiasi/dihapus |
| **5 — Legacy Modals** | `src/components/ErpModals.tsx:440` | Product (`bomProductId`) | Rendah | Sama |
| **5 — Legacy Modals** | `src/components/ErpModals.tsx:498` | Partner (`bomClientId`) | Rendah | Sama |
| **5 — Legacy Modals** | `src/components/ErpModals.tsx:545` | Partner (`bomSubcontractVendorId`) | Rendah | Sama |
| **5 — Legacy Modals** | `src/components/ErpModals.tsx:613` | Product (`line.componentId`) | Rendah | Sama |
| **5 — Legacy Modals** | `src/components/ErpModals.tsx:906` | Partner (`prodOwnerId`) | Rendah | Sama |
| **5 — Legacy Modals** | `src/components/ErpModals.tsx:1009` | Product (`lotProdId`) | Rendah | Sama |

*(Catatan: `ManufacturingOrderDetailView.tsx:5260` `retComponentId` dan `OdooComponentPickingSheet.tsx:517` `altChoices` **sengaja dipertahankan** karena hanya berisi item pada 1 MO/baris aktif.)*

---

## 5. Daftar Tes Regresi Wajib per Layar & Batasan Tanpa DB Nyata

### 5A. Checklist Regresi per Layar (Setelah Migrasi Picker & Pengurangan Payload)
- **Sales:** Cari Customer (`partnerType='client'` dan `'both'`), buat SO baru, tambah baris Produk & BoM, cek auto-isi harga/pajak/lead time, pilih Template BoM & BoM MO Plan, konfirmasi SO, cetak PDF.
- **Purchase:** Buat RFQ/PO, cari Vendor & Produk, konversi PR → PO, cek Quick PO di Receipts, validasi harga beli & pajak.
- **Inventory & Delivery:** Konversi PR → PO dari Inventory, cek Forecast lot & replenishment vendor, alokasi **preferred lot** & **actual lot** di Step 6 DO (parsial & penuh), buat Reject manual (produk + lot), pastikan stok berkurang tepat.
- **Product Master:** Edit produk maklon (`ownerPartnerId`), tambah Optional Product, tambah/hapus baris Vendor List, simpan & reload.
- **Quality:** Edit QCP produk, buat Quality Check baru (produk → lot), buat Quality Alert (produk → lot), pastikan hasil simpan tampil dengan label nama (bukan ID).
- **Manufacturing (MO/BoM):** Buat MO dari BoM di luar halaman pertama, picking komponen dengan lot `available` + `passed`, unbuild produk + lot, bulk replace komponen, subcontract vendor, by-product.
- **Repair:** Buat RO, pilih Product/Lot/Customer/Parts/Operations, Pricelist tetap `<select>`, verifikasi auto-done invoice & garansi.
- **Expenses:** Buat expense, pilih Vendor di luar cache, simpan & verifikasi label tetap tampil saat form dibuka ulang.
- **Accounting:** Buat Customer Invoice (`out_invoice`), Vendor Bill (`in_bill` + expense product auto-fill `expenseAccount`), cek laporan Neraca/Laba Rugi/Aging/GL tetap cocok 100% sampai rupiah.
- **Multi-Company & RBAC:** User Company A tidak pernah melihat data private Company B di `/api/lookup/*` maupun endpoint list berpaginasi; user tanpa izin modul menerima HTTP `403`.

### 5B. Titik yang TIDAK Bisa Dites Tanpa Database PostgreSQL Nyata
1. **Eksekusi migrasi `030_lookup_trgm_indexes.sql`** (idempotensi & fallback `pg_trgm` / `NOTICE` pada Cloud SQL atau Supabase).
2. **`EXPLAIN (ANALYZE, BUFFERS)` nyata** pada 10k–50k produk & 200k lot untuk memverifikasi indeks GIN trigram benar-benar dipakai (bukan Sequential Scan).
3. **Ukuran payload HTTP & waktu respons aktual** (`Content-Length` mentah vs gzipped) pada data produksi.
4. **PostgreSQL RLS & isolasi tenant end-to-end** via HTTP nyata (Company A vs Company B, `is_shared = true`, `ownerCompanyId` vs `physicalCompanyId`).
5. **Konsistensi total laporan akuntansi** (Trial Balance, BS, P&L, Aging) setelah memindahkan kalkulasi dari `accountingLedger.ts` ke SQL agregasi.
6. **Batas respons Vercel/Cloud Run** dan perilaku paginasi saat data berubah (*concurrent insert/delete* di tengah scrolling).

---

## 6. Pertanyaan Keputusan untuk Pemilik (Sebelum Langkah 1)

Mohon konfirmasi keputusan berikut agar Langkah 1 bisa langsung dieksekusi sesuai prioritas Anda:

1. **Sisa 25 `<select>` entitas — `ErpModals.tsx` (8 `<select>`):** Apakah modal legacy (`ErpModals.tsx`) masih dipakai di alur harian (sehingga perlu dimigrasi ke `<OdooMany2One>`), atau boleh dipastikan dulu mana yang *dead code* lalu dilewati/dihapus?
2. **Urutan eksekusi Fase 6:** Setuju urutan berikut?
   - **Langkah 1:** Quick win `MODULE_FIELDS` (`repair` & `expenses`) + migrasi sisa **17 `<select>` aktif** (Sales BoM, Inventory/Step 6/Quarantine, Product Master, Quality) ke `<OdooMany2One>`.
   - **Langkah 2:** Tambah `GET /api/workspace?mode=shell` + feature flag (`WORKSPACE_LITE_MODE`) + endpoint paginasi master utama (`products`, `partners`, `boms`, `stock_lots`).
   - **Langkah 3:** Paginasi transaksi (`salesOrders`, `purchaseOrders`, `manufacturingOrders`, `invoices`) + laporan keuangan server-side.
3. **Batas default ukuran halaman:** Apakah **30 baris/halaman** (dengan opsi 50/100) cocok untuk tampilan list utama (Products, Contacts, SO, PO, MO, Invoices)?
4. **Filter default `stockLots`:** Untuk layar inventaris umum, apakah lot dengan `qtyOnHand = 0` disembunyikan secara default (dengan toggle *"Tampilkan Stok Kosong"*) agar tidak memenuhi halaman?
5. **Data `ErpWorkspace` legacy (`*Module.tsx`):** Apakah tampilan lama (`SalesModule.tsx`, `ProcurementModule.tsx`, `ManufacturingModule.tsx`, `BomModule.tsx`, `InventoryModule.tsx`, `AccountingModule.tsx`, `PartnersModule.tsx`) masih digunakan di mana pun, atau sudah sepenuhnya digantikan oleh `Odoo*View.tsx`?
6. **Pengujian `DATABASE_URL`:** Apakah Anda akan menjalankan skrip verifikasi/SQL `EXPLAIN` di environment staging dengan PostgreSQL nyata setelah Langkah 2, sehingga kami perlu menyiapkan skrip benchmark/seed opsional (mis. 10k produk dummy untuk staging)?

---

*Audit Fase 6 Langkah 0 selesai — tidak ada kode aplikasi yang diubah. Menunggu konfirmasi keputusan pemilik sebelum memulai Langkah 1.*
