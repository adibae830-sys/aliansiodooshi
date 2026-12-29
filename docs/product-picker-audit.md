# Audit Product / Partner / Lot / BoM Picker (`<select>` Native → `<OdooMany2One>`)

**Status:** Langkah 0 — Audit saja (belum ada perubahan kode, migrasi, atau endpoint).  
**Tanggal:** 2026-12-28  
**Migrasi DB terakhir yang ada:** `029_repair_odoo_parity.sql` → migrasi baru berikutnya adalah **`030`**.

---

## Ringkasan Temuan Utama

1. Dari **179** elemen `<select>` di `src/components/`, ditemukan **58** `<select>` native yang memilih entitas **Product (24)**, **Partner (18)**, **Lot / `stock_lots` (10)**, dan **BoM (6)** — ditambah **1 custom client-side combobox** pelanggan di `OdooSalesFormSheet.tsx:1770-1825` yang tetap memfilter memori (`data.partners`).
2. **Akar masalah skalabilitas:**
   - `GET /api/workspace` (`src/server/createApp.ts:886` → `src/db/erp.ts:1138-1220`) memuat **seluruh baris** (`SELECT *` **tanpa `LIMIT`**) dari `partners`, `products`, `stock_lots`, dan `boms` ke browser.
   - `GET /api/repair/lookups` (`src/server/repair.ts:1865`) juga memuat **seluruh baris** `products`, `partners`, dan `stock_lots` sekaligus tanpa `LIMIT` (hanya `reject_records` dan `customer_delivery_orders` yang memakai `.limit(100)`).
   - **Catatan keamanan tambahan (temuan audit):** query `partners` di `GET /api/repair/lookups` (`src/server/repair.ts:1895-1903`) tidak memasang filter `user_id` maupun `company_id`/`is_shared` (berbeda dari `src/db/erp.ts:1143-1154`). Perlu dirapikan bersamaan saat membuat endpoint lookup baru.
   - Belum ada satupun endpoint pencarian server-side (`?q=&limit=&offset=`) maupun komponen `<OdooMany2One>` / combobox bersama di repo.
3. **Kolom `products.barcode` sudah tersedia** di `src/db/schema.ts:243` (`barcode: text('barcode')`) — tidak perlu kolom baru untuk pencarian barcode.
4. **Ekstensi `pg_trgm` dan indeks GIN belum ada** di seluruh `src/db/` dan migrasi `001`–`029`.
5. Pola **`createPortal`** sudah dipakai di repo (`OdooSalesFormSheet.tsx:2137`, `OdooSalesView.tsx:2639`, `TradingMaklonPoQueue.tsx:132`), sehingga aman dipakai ulang agar dropdown tidak terpotong `overflow` tabel.

---

## 1. Inventaris Lengkap `<select>` Entitas (Product / Partner / BoM / Lot)

### Skala Data Realistis (Target Kapasitas)
| Entitas | Volume Awal (Saat Ini) | Volume Realistis (Skala Produksi) | Dampak `<select>` Native |
| :--- | :--- | :--- | :--- |
| `products` (FG, RM, kemasan, jasa) | Puluhan–ratusan | **10.000–50.000+** baris | Kritis: DOM berat, browser hang, tidak bisa dicari |
| `stock_lots` (lot aktif + historis) | Ratusan | **20.000–200.000+** baris | Kritis: makin membesar setiap produksi & penerimaan |
| `partners` (customer, vendor, maklon) | Puluhan–ratusan | **2.000–20.000+** baris | Tinggi: payload besar & sulit dicari tanpa ketik |
| `boms` (formula + versi arsip) | Puluhan | **1.000–10.000+** baris | Sedang–Tinggi: versi lama menumpuk |

> **Status beban browser:** Hampir seluruh picker di bawah **memuat seluruh tabel ke browser** via `GET /api/workspace` (`data.products`, `data.partners`, `data.boms`, `data.stockLots` tanpa `LIMIT`) atau via `GET /api/repair/lookups` (`lookups.products`, `lookups.partners`, `lookups.lots` tanpa `LIMIT`). Beberapa sub-list difilter di browser (`sellableProducts`, `sellableBoms`, `supplierOptions`, `rowProductChoices`, `mainProductLots`, `partLots`, dsb.), tetapi **data mentah satu tabel penuh tetap dikirim ke client**.

### 1A. Product (`products`) — 24 `<select>`
| File:Baris | Modul | Binding / Sumber Data | Muat Semua Tabel? |
| :--- | :--- | :--- | :--- |
| `src/components/odoo/OdooSalesFormSheet.tsx:2270` | Sales (mode trading) | `line.productId` ← `sellableProducts` (filter `data.products`) | Ya (full `products`) |
| `src/components/odoo/OdooPurchaseFormSheet.tsx:1629` | Purchase Order Lines | `row.productId` ← `rowProductChoices` (filter `data.products`) | Ya (full `products`) |
| `src/components/odoo/repair/OdooRepairFormSheet.tsx:982` | Repair (Header: Product to Repair) | `productId` ← `lookups.products` | Ya (full `products`) |
| `src/components/odoo/repair/OdooRepairFormSheet.tsx:1422` | Repair (Tab Parts) | `line.productId` ← `lookups.products` | Ya (full `products`) |
| `src/components/odoo/repair/OdooRepairFormSheet.tsx:1649` | Repair (Tab Operations) | `op.productId` ← `lookups.products` | Ya (full `products`) |
| `src/components/odoo/ManufacturingOrderDetailView.tsx:4458` | MO Detail (Tambah Komponen) | `addLineCompId` ← `candidateAddLineProducts` | Ya (full `products`) |
| `src/components/odoo/ManufacturingOrderDetailView.tsx:5260` | MO Detail (Retur Komponen) | `retComponentId` ← `moMoves` (terbatas baris MO) | Sebagian (terbatas per MO, tapi `products` tetap full) |
| `src/components/odoo/OdooComponentPickingSheet.tsx:517` | MO Component Picking (Alternatif) | `effectiveCompId` ← `altChoices` | Sebagian (alternatif per komponen) |
| `src/components/odoo/OdooManufacturingView.tsx:2203` | Manufacturing (Bulk Replace From) | `bulkFromId` ← `data.products` | Ya (full `products`) |
| `src/components/odoo/OdooManufacturingView.tsx:2219` | Manufacturing (Bulk Replace To) | `bulkToId` ← `data.products` | Ya (full `products`) |
| `src/components/odoo/OdooManufacturingView.tsx:3367` | Manufacturing (By-product / line) | `row.productId` ← `data.products` | Ya (full `products`) |
| `src/components/odoo/OdooProductBomSubView.tsx:353` | BoM Editor (Produk Jadi) | `bomProductId` ← `data.products` | Ya (full `products`) |
| `src/components/odoo/OdooProductBomSubView.tsx:482` | BoM Editor (Baris Komponen) | `line.componentId` ← `data.products` | Ya (full `products`) |
| `src/components/odoo/OdooProductFormSheet.tsx:1629` | Product Master (Optional Products) | `p.id` ← `data.products` | Ya (full `products`) |
| `src/components/odoo/OdooInventoryMfgOpsView.tsx:905` | Inventory (Unbuild FG) | `unbuildProductId` ← filter `data.products` | Ya (full `products`) |
| `src/components/odoo/OdooInventoryReceiptsView.tsx:1739` | Inventory Receipts (Quick PO) | `newPoProductId` ← `data.products` | Ya (full `products`) |
| `src/components/odoo/OdooWarehouseQuarantineRejectView.tsx:1455` | Inventory Quarantine/Reject | `manualRejectProductId` ← `data.products` | Ya (full `products`) |
| `src/components/odoo/OdooQualityView.tsx:904` | Quality (Control Point) | `editingQcp.productId` ← `data.products` | Ya (full `products`) |
| `src/components/odoo/OdooQualityView.tsx:1550` | Quality (New Check) | `newCheckForm.productId` ← `data.products` | Ya (full `products`) |
| `src/components/odoo/OdooQualityView.tsx:2061` | Quality (Alert) | `alertForm.productId` ← `data.products` | Ya (full `products`) |
| `src/components/odoo/OdooAccountingView.tsx:3332` | Accounting (Vendor Bill Expense Product) | `formExpenseProductId` ← `data.products` | Ya (full `products`) |
| `src/components/ErpModals.tsx:440` | Modal Buat BoM (Produk Jadi) | `bomProductId` ← `finishedGoods` (filter `data.products`) | Ya (full `products`) |
| `src/components/ErpModals.tsx:613` | Modal Buat BoM (Komponen) | `line.componentId` ← `components` (filter `data.products`) | Ya (full `products`) |
| `src/components/ErpModals.tsx:1009` | Modal Tambah Stock Lot | `lotProdId` ← `data.products` | Ya (full `products`) |

### 1B. Partner / Customer / Vendor (`partners`) — 18 `<select>` + 1 Combobox Client-Side
| File:Baris | Modul | Binding / Sumber Data | Muat Semua Tabel? |
| :--- | :--- | :--- | :--- |
| `src/components/odoo/OdooSalesFormSheet.tsx:1770-1825` | Sales (Customer) — **bukan `<select>`**, combobox custom | `clientId` ← `filteredClients` (filter `data.partners` di browser) | Ya (full `partners`, belum server-side) |
| `src/components/odoo/OdooPurchaseFormSheet.tsx:1358` | Purchase Order (Vendor) | `supplierId` ← `supplierOptions` (filter `data.partners`) | Ya (full `partners`) |
| `src/components/odoo/OdooPurchaseView.tsx:3770` | Purchase (Convert PR → PO) | `convertSupplierId` ← `supplierChoices` | Ya (full `partners`) |
| `src/components/odoo/repair/OdooRepairFormSheet.tsx:1050` | Repair (Customer) | `partnerId` ← `lookups.partners` | Ya (full `partners`, tanpa filter company/user!) |
| `src/components/odoo/expenses/OdooExpenseFormSheet.tsx:812` | Expenses (Vendor) | `vendorPartnerId` ← `partners` (dari workspace) | Ya (full `partners`) |
| `src/components/odoo/ManufacturingSubViews.tsx:1570` | Manufacturing (Client) | `clientId` ← `partnerList` | Ya (full `partners`) |
| `src/components/odoo/OdooManufacturingView.tsx:2624` | Manufacturing (Subcontract Vendor) | `selectedBom.subcontractVendorId` ← `data.partners` | Ya (full `partners`) |
| `src/components/odoo/OdooProductBomSubView.tsx:654` | BoM Editor (Client) | `clientId` ← `clients` | Ya (full `partners`) |
| `src/components/odoo/OdooProductFormSheet.tsx:1391` | Product Master (Owner Maklon) | `ownerPartnerId` ← `clients` | Ya (full `partners`) |
| `src/components/odoo/OdooProductFormSheet.tsx:1721` | Product Master (Vendor List) | `line.vendorId` ← `vendors` / `data.partners` | Ya (full `partners`) |
| `src/components/odoo/OdooProductForecastView.tsx:768` | Inventory Forecast (Replenish Vendor) | `repSupplierId` ← `suppliers` / `data.partners` | Ya (full `partners`) |
| `src/components/odoo/OdooInventoryMfgOpsView.tsx:1671` | Inventory (New MO Client) | `newMoClientId` ← `data.partners` | Ya (full `partners`) |
| `src/components/odoo/OdooInventoryReceiptsView.tsx:1722` | Inventory Receipts (Quick PO Vendor) | `newPoSupplierId` ← `data.partners` | Ya (full `partners`) |
| `src/components/odoo/OdooInventoryView.tsx:2810` | Inventory (Convert PR → PO) | `convertSupplierId` ← `supplierChoices` | Ya (full `partners`) |
| `src/components/odoo/OdooAccountingView.tsx:3192` | Accounting (Invoice/Bill Partner) | `formPartnerId` ← `data.partners` | Ya (full `partners`) |
| `src/components/ErpModals.tsx:256` | Modal Buat SO (Customer) | `soClientId` ← `clients` | Ya (full `partners`) |
| `src/components/ErpModals.tsx:498` | Modal Buat BoM (Client) | `bomClientId` ← `clients` | Ya (full `partners`) |
| `src/components/ErpModals.tsx:545` | Modal Buat BoM (Subcontract Vendor) | `bomSubcontractVendorId` ← `data.partners` | Ya (full `partners`) |
| `src/components/ErpModals.tsx:906` | Modal Produk (Owner Maklon) | `prodOwnerId` ← `clients` | Ya (full `partners`) |

### 1C. BoM (`boms`) — 6 `<select>`
| File:Baris | Modul | Binding / Sumber Data | Muat Semua Tabel? |
| :--- | :--- | :--- | :--- |
| `src/components/odoo/OdooSalesFormSheet.tsx:2289` | Sales Order Lines (`sales.form.phSelectBom`) | `line.bomId` ← `sellableBoms` (filter `data.boms`) | Ya (full `boms` & `products`) |
| `src/components/odoo/OdooSalesFormSheet.tsx:2925` | Sales (Quotation Template / BoM) | `templateBomId` ← `data.boms` | Ya (full `boms`) |
| `src/components/odoo/OdooSalesFormSheet.tsx:3288` | Sales (MO Plan Active BoM) | `line.bomId` ← `productBoms` (filter per produk) | Sebagian (di-render dari full `boms`) |
| `src/components/odoo/ManufacturingSubViews.tsx:1549` | Manufacturing (Pilih BoM) | `selectedBom?.id` ← `selectableBoms` | Ya (full `boms`) |
| `src/components/odoo/OdooInventoryMfgOpsView.tsx:1651` | Inventory (New MO BoM) | `newMoBomId` ← `data.boms` | Ya (full `boms`) |
| `src/components/ErpModals.tsx:272` | Modal Buat SO (BoM) | `soBomId` ← `data.boms` | Ya (full `boms`) |

### 1D. Lot / Serial (`stock_lots`) — 10 `<select>`
| File:Baris | Modul | Binding / Sumber Data | Muat Semua Tabel? |
| :--- | :--- | :--- | :--- |
| `src/components/odoo/repair/OdooRepairFormSheet.tsx:1031` | Repair (Header Lot/Serial) | `lotId` ← `mainProductLots` (filter `lookups.lots`) | Ya (full `stock_lots` perusahaan) |
| `src/components/odoo/repair/OdooRepairFormSheet.tsx:1476` | Repair (Tab Parts Lot/Serial) | `line.lotId` ← `partLots` (filter `lookups.lots`) | Ya (full `stock_lots` perusahaan) |
| `src/components/odoo/OdooComponentPickingSheet.tsx:556` | MO Component Picking | `assignedLotId` ← `candidateLots` | Ya (full `stock_lots`) |
| `src/components/odoo/OdooInventoryMfgOpsView.tsx:925` | Inventory (Unbuild Lot) | `unbuildLotId` ← `data.stockLots` | Ya (full `stock_lots`) |
| `src/components/odoo/OdooProductForecastView.tsx:666` | Inventory Forecast (Lot) | `selectedLotId` ← `productLots` | Ya (full `stock_lots`) |
| `src/components/odoo/OdooQualityView.tsx:1570` | Quality (New Check Lot) | `newCheckForm.lotId` ← `data.stockLots` | Ya (full `stock_lots`) |
| `src/components/odoo/OdooQualityView.tsx:2082` | Quality (Alert Lot) | `alertForm.lotId` ← `data.stockLots` | Ya (full `stock_lots`) |
| `src/components/odoo/OdooStep6DeliveryPanel.tsx:1459` | Delivery Step 6 (Preferred Lot) | `row.preferredLotId` ← `productLots` | Ya (full `stock_lots`) |
| `src/components/odoo/OdooStep6DeliveryPanel.tsx:1632` | Delivery Step 6 (Actual Lot) | `row.lotId` ← `availLots` | Ya (full `stock_lots`) |
| `src/components/odoo/OdooWarehouseQuarantineRejectView.tsx:1471` | Quarantine/Reject (Manual Lot) | `manualRejectLotId` ← `data.stockLots` | Ya (full `stock_lots`) |

### 1E. Catatan Tambahan (Di Luar 4 Entitas Utama, Berpotensi Tumbuh Besar)
- `src/components/odoo/repair/OdooRepairFormSheet.tsx:1103` (`sourceCustomerDoId` ← `lookups.customerDos`, sudah `LIMIT 100`)
- `src/components/odoo/OdooPurchaseFormSheet.tsx:1448` (`sourceSalesOrderId` ← `tradingCustomerSos`) dan `:1477` (`sourceMoId` ← `data.manufacturingOrders`)
- `src/components/odoo/repair/OdooRepairFormSheet.tsx:1264` (`pricelistId` ← master kecil per perusahaan — **aman** tetap `<select>`)

---

## 2. Endpoint Pencarian: Yang Sudah Ada vs Yang Perlu Dibuat

### Endpoint Saat Ini
| Endpoint | Lokasi | Masalah |
| :--- | :--- | :--- |
| `GET /api/workspace` | `src/server/createApp.ts:886` | Memuat seluruh `partners`, `products`, `stock_lots`, `boms` tanpa `LIMIT` / filter `q` |
| `GET /api/repair/lookups` | `src/server/repair.ts:1865` | Memuat seluruh `products`, `partners` (tanpa filter company/user), `stock_lots` tanpa `LIMIT` |
| `POST /api/partners`, `POST/PATCH /api/products`, `POST /api/stock-lots`, `POST /api/boms` | `src/server/createApp.ts:987-1143` | Hanya mutasi (tidak ada `GET` pencarian) |

### Rancangan Endpoint Ringan Baru
Direkomendasikan **endpoint bersama** di bawah `/api/lookup/*` (dapat di-mount di `createApp.ts` atau file baru `src/server/lookup.ts`, dengan opsi alias `/api/<modul>/lookup/*` bila diperlukan pembatasan izin khusus per modul):

#### A. `GET /api/lookup/products` (atau `/api/<modul>/lookup/products`)
Query params:
- `q` (string, opsional; `trim()`, maks 100 karakter; kosong → tampilkan top `limit` terbaru/alfabetis)
- `limit` (integer, default **`8`**, maks **`50`** untuk dialog "Cari Lebih Banyak…")
- `offset` (integer, default **`0`**)
- `type` (opsional: `goods` | `service` | `sellable` | `purchasable` | `finished_good` | `raw_material` | `packaging` | `repair_service`)
- `ids` (opsional: daftar ID dipisah koma, maks 50, untuk *hydrate* label item terpilih yang belum ada di halaman hasil saat ini)

**Filter wajib (server-side):**
- Auth: `requireAuth` + `requireCompanyContext()` + `withCompanyContext`
- Izin: `requireAnyPermission` sesuai modul pemakai (`sales`, `purchase`, `repair`, `manufacturing`, `inventory`, `quality`, `invoicing`, `expenses` → `view`)
- Scope workspace & perusahaan (penting karena **`products` tidak memiliki PostgreSQL RLS**):
  ```sql
  user_id = $workspaceUserId
  AND (company_id = ANY($scopeCompanyIds) OR is_shared = TRUE OR company_id IS NULL)
  ```
- Filter `type` opsional (mis. `sellable` → `can_sell = TRUE`, `purchasable` → `can_purchase = TRUE`).

**Pencarian & urutan relevansi:**
- Kolom pencarian: `name`, `sku`, dan `barcode` (kolom `barcode` sudah ada di `src/db/schema.ts:243`).
- Kondisi: `sku ILIKE '%q%' OR name ILIKE '%q%' OR barcode ILIKE '%q%'` (aman dengan parameterisasi Drizzle `ilike`, *escape* karakter `%`, `_`, `\`).
- Urutan relevansi (`ORDER BY`):
  1. Kecocokan persis kode/barcode: `CASE WHEN lower(sku) = lower($q) OR lower(COALESCE(barcode,'')) = lower($q) THEN 0`
  2. Prefix kode: `WHEN lower(sku) LIKE lower($qPrefix) THEN 1`
  3. Prefix nama: `WHEN lower(name) LIKE lower($qPrefix) THEN 2`
  4. Lainnya (`ILIKE` tengah): `ELSE 3 END`
  5. Tie-breaker stabil: `name ASC, id ASC`

**Kolom minimal yang dikembalikan:**
```json
{
  "items": [
    {
      "id": 123,
      "sku": "FG-001",
      "barcode": "8991234567890",
      "name": "Kapsul Kunyit 60s",
      "uom": "Btl",
      "productType": "goods",
      "category": "finished_good",
      "unitCost": 45000,
      "salePrice": 75000,
      "requiresLot": true,
      "defaultSalesTaxId": 1,
      "createsRepairOrder": false
    }
  ],
  "total": 142,
  "hasMore": true,
  "limit": 8,
  "offset": 0
}
```
> Untuk menjaga performa pada 50.000+ baris, **gunakan `LIMIT (limit + 1)`** untuk menghitung `hasMore` tanpa wajib menjalankan `COUNT(*)` di dropdown 8 baris; jalankan `COUNT(*)` hanya bila dialog "Cari Lebih Banyak…" meminta `includeTotal=1`.

#### B. Endpoint Pendamping (Desain Serupa)
- `GET /api/lookup/partners?q=&limit=8&offset=&type=customer|supplier|all&ids=`
  - Filter wajib: `user_id = $workspaceUserId AND (company_id = ANY($scopeCompanyIds) OR is_shared = TRUE OR company_id IS NULL)` (**perlu karena `partners` juga tidak ber-RLS**).
  - Kolom minimal: `id, name, partnerType, city, phone, email, address`.
- `GET /api/lookup/boms?q=&limit=8&offset=&productId=&activeOnly=1&ids=`
  - Join ringan ke `products` agar bisa dicari dari **nama produk, SKU produk, atau kode BoM** (`boms.code`).
  - Filter wajib: `user_id = $workspaceUserId AND (company_id = ANY($scopeCompanyIds) OR is_shared = TRUE OR company_id IS NULL)`.
  - Kolom minimal: `id, code, version, versionStatus, isActive, productId, productName, productSku, dosageForm, uom, salePrice`.
- `GET /api/lookup/lots?q=&limit=8&offset=&productId=&location=&inStockOnly=1&ids=`
  - Terlindungi **PostgreSQL RLS** (`stock_lots`) + filter eksplisit `company_id = $activeCompanyId` / `scopeIds`.
  - Kolom minimal: `id, productId, lotNumber, expiryDate, warehouseLocation, stockStatus, qtyOnHand, qtyReserved`.

---

## 3. Rencana Indeks Database (Migrasi `030_lookup_trgm_indexes.sql`)

Indeks saat ini di `008_perf_indexes.sql` hanya B-tree pada `(user_id, company_id, is_shared, id DESC)` — **tidak mempercepat** pencarian `ILIKE '%kata%'`.

### Rencana Migrasi `src/db/migrations/030_lookup_trgm_indexes.sql` (Idempotent)
```sql
-- Idempotent & non-destructive.
-- Catatan: pada Cloud SQL / PostgreSQL, user migrasi harus memiliki izin CREATE EXTENSION.
-- Jika dijalankan dalam transaksi, JANGAN pakai CONCURRENTLY (Postgres melarang CREATE INDEX CONCURRENTLY di dalam BEGIN/COMMIT).
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Products: pencarian ILIKE cepat pada nama, SKU, dan barcode
CREATE INDEX IF NOT EXISTS idx_products_name_trgm
  ON products USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_sku_trgm
  ON products USING gin (sku gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_barcode_trgm
  ON products USING gin (barcode gin_trgm_ops)
  WHERE barcode IS NOT NULL AND barcode <> '';

-- Exact-match & prefix lookup case-insensitive untuk ranking ORDER BY
CREATE INDEX IF NOT EXISTS idx_products_sku_lower
  ON products (lower(sku));

-- Partners: nama, kota, email
CREATE INDEX IF NOT EXISTS idx_partners_name_trgm
  ON partners USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_partners_city_trgm
  ON partners USING gin (city gin_trgm_ops)
  WHERE city IS NOT NULL AND city <> '';

-- BoMs: kode formula & filter produk
CREATE INDEX IF NOT EXISTS idx_boms_code_trgm
  ON boms USING gin (code gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_boms_product_active
  ON boms (product_id, is_active);

-- Stock Lots: nomor lot
CREATE INDEX IF NOT EXISTS idx_stock_lots_number_trgm
  ON stock_lots USING gin (lot_number gin_trgm_ops);
```
> **Catatan deployment produksi:**
> - Pada DB dengan tabel besar (>100 ribu baris), menjalankan `CREATE INDEX` biasa akan mengunci penulisan sementara; untuk rilis produksi bertraffic tinggi, eksekusi `CREATE INDEX CONCURRENTLY` dapat dijalankan di luar blok transaksi.
> - Verifikasi terlebih dahulu apakah akun DB produksi di Cloud SQL/Postgres mengizinkan `CREATE EXTENSION pg_trgm` (standar di Cloud SQL PostgreSQL dan Supabase).

---

## 4. Rancangan Komponen Bersama `<OdooMany2One>`

Lokasi yang diusulkan:
- `src/components/odoo/shared/OdooMany2One.tsx` (input autocomplete + popover via `createPortal`)
- `src/components/odoo/shared/OdooMany2OneSearchModal.tsx` (dialog "Cari Lebih Banyak…" berpaginasi)

### Kontrak & Perilaku Wajib
1. **Ketik untuk mencari + debounce 250 ms:** Setiap perubahan `query` menjadwalkan `setTimeout(250)`.
2. **Pembatalan request lama (`AbortController`):** Request baru / unmount selalu memanggil `controller.abort()` agar respons lambat tidak menimpa hasil terbaru (*race condition*).
3. **Batas dropdown 8 hasil (`limit=8`):** Tetap ringkas seperti Odoo; di bagian bawah ada tombol **"Cari Lebih Banyak…"** (`many2one.searchMore`) yang membuka modal pencarian dengan tabel ringkas, filter kolom, dan navigasi halaman (`offset` / `limit=20`).
4. **Navigasi keyboard penuh:** `↑` / `↓` memindahkan sorotan aktif (auto-scroll ke item aktif), `Enter` memilih, `Esc` menutup dropdown dan mengembalikan label item terpilih, `Tab` menutup dropdown normal.
5. **State loading & kosong:** Spinner halus saat fetching, pesan **"Mencari…"** / **"Tidak ada hasil"** (`id/en`), dan pesan error singkat jika fetch gagal (tanpa `window.alert`).
6. **Pertahankan item terpilih di luar halaman hasil:**
   - Props menerima `value: number | null` dan `selectedOption?: T | null` (label/objek hasil *hydration* dari data baris saat ini atau `?ids=...`).
   - Jika user mengetik pencarian lain lalu membatalkan (`Esc`/blur), tampilan kembali ke label `selectedOption` yang tersimpan — tidak pernah berubah menjadi blank atau ID mentah.
7. **Anti-clipping tabel (`createPortal`):**
   - Popover di-render ke `document.body` via `createPortal` (mengikuti pola `OdooSalesFormSheet.tsx:2137`), diposisikan dengan `getBoundingClientRect()` (auto-flip ke atas jika ruang bawah < 260px), dan otomatis diperbarui saat scroll / resize.
8. **Dark mode & i18n (`id`/`en`):**
   - Styling Tailwind mendukung `dark:` secara konsisten (`bg-white dark:bg-slate-900`, `border-slate-200 dark:border-slate-700`, aksen `#017E84` / `#2E7D32`).
   - Semua label memakai `t('many2one.*')` di `src/lib/i18n.tsx`.
9. **Kompatibilitas mode baca (read-only):**
   - Saat `disabled` / form terkunci, tampilkan teks label statis (dan opsional `onOpenRecord` bila suatu saat ingin navigasi ke master record).

### Antarmuka Props (Ringkas)
```ts
export interface OdooMany2OneOption {
  id: number;
  label: string;        // contoh: "[FG-001] Kapsul Kunyit 60s"
  sublabel?: string;    // contoh: "UOM: Btl · Rp 75.000"
  badge?: string;       // contoh: "BoM v2.0" / "Aktif"
}

export interface OdooMany2OneProps<T extends OdooMany2OneOption> {
  value: number | null;
  selectedOption?: T | null;
  onChange: (value: number | null, option: T | null) => void;
  fetchOptions: (params: {
    q: string;
    limit: number;
    offset: number;
    signal: AbortSignal;
  }) => Promise<{ items: T[]; hasMore: boolean; total?: number }>;
  placeholder?: string;
  disabled?: boolean;
  allowClear?: boolean;
  className?: string;
  /** Kolom tambahan untuk modal "Cari Lebih Banyak…" */
  modalColumns?: { key: string; label: string; render: (item: T) => React.ReactNode }[];
  /** Opsional: tombol cepat "+ Buat …" di bagian bawah dropdown */
  onCreateNew?: (query: string) => void;
  createNewLabel?: string;
}
```

---

## 5. Urutan Prioritas Migrasi (Rollout Bertahap)

| Fase | Modul & Target Utama | Alasan Prioritas |
| :--- | :--- | :--- |
| **Fase 1** | **Sales Order Lines** (`OdooSalesFormSheet.tsx:2270, 2289, 2925, 3288` + Customer combobox `:1770`) | Paling sering dipakai, sumber masalah awal (`sales.form.phSelectBom`), langsung memakai `createPortal` di dalam tabel order lines |
| **Fase 2** | **Purchase** (`OdooPurchaseFormSheet.tsx:1358, 1629` + `OdooPurchaseView.tsx:3770`) | Frekuensi tinggi harian, volume produk RM/kemasan & supplier terus tumbuh |
| **Fase 3** | **Repair** (`OdooRepairFormSheet.tsx:982, 1031, 1050, 1422, 1476, 1649`) + refactor `GET /api/repair/lookups` | Sekaligus menutup temuan filter `partners` di `/api/repair/lookups` dan mengurangi payload besar (product + lot + partner) |
| **Fase 4** | **MO / BoM** (`ManufacturingOrderDetailView.tsx`, `OdooManufacturingView.tsx`, `ManufacturingSubViews.tsx`, `OdooProductBomSubView.tsx`, `OdooComponentPickingSheet.tsx`, `ErpModals.tsx`) | Jumlah picker terbanyak (komponen + BoM + lot), krusial setelah produk/lot menembus ribuan |
| **Fase 5** | **Expenses** (`OdooExpenseFormSheet.tsx:812`) | Relatif cepat (1 picker vendor); bisa dikerjakan cepat setelah Fase 1–4 stabil |
| **Fase 6 (Lanjutan)** | Inventory, Quality, Delivery Step 6, Product Master, Accounting (`OdooInventory*`, `OdooQualityView.tsx`, `OdooStep6DeliveryPanel.tsx`, `OdooProductFormSheet.tsx`, `OdooAccountingView.tsx`) | Menuntaskan sisa `<select>` agar `/api/workspace` suatu hari dapat melepas pemuatan penuh tabel master |

---

## 6. Pertanyaan Keputusan untuk Pemilik (Mohon Konfirmasi Sebelum Langkah 1)

1. **Desain Endpoint:** Gunakan **satu endpoint bersama** `GET /api/lookup/{products,partners,boms,lots}` dengan cek izin gabungan (`requireAnyPermission`), atau **endpoint terpisah per modul** (`GET /api/sales/lookup/...`, `GET /api/purchase/lookup/...`, dst.)?
2. **Perilaku saat kotak pencarian kosong (`q=""`):** Langsung menampilkan **8 item pertama** (paling sering/terbaru atau alfabetis), atau **menunggu user mengetik minimal 2 karakter** sebelum request dikirim?
3. **Cakupan `<OdooMany2One>` pada Fase 1:** Langsung dipakai untuk **Products + BoMs + Partners** di Sales Form (termasuk mengganti combobox customer client-side `:1770`), atau fokus **Products/BoMs saja** dulu di Fase 1?
4. **Tombol "Buat Baru" (Quick Create) di dropdown:** Perlu disiapkan tombol opsional `+ Buat "<kata>"` pada Fase 1 (khususnya untuk Customer di Sales), atau cukup pilih data yang sudah ada dulu?
5. **Pengurangan payload `/api/workspace`:** Apakah di tahap ini `<OdooMany2One>` cukup berjalan berdampingan dengan `/api/workspace` yang masih memuat tabel (agar form lama/non-migrasi tidak rusak), dan penghapusan full-load dilakukan nanti setelah Fase 6 selesai?
6. **Ekstensi `pg_trgm` di database produksi:** Apakah lingkungan PostgreSQL / Cloud SQL produksi mengizinkan `CREATE EXTENSION IF NOT EXISTS pg_trgm;`? (Jika tidak, fallback ke indeks B-tree `lower(sku)` / `text_pattern_ops` untuk prefix search.)

---

## 7. Rencana `EXPLAIN` yang Diharapkan (Estimasi Tanpa DB Aktif)

Berikut contoh query aktual yang dihasilkan oleh `src/server/lookup.ts` beserta rencana eksekusi (`EXPLAIN`) yang diharapkan di PostgreSQL / Supabase setelah migrasi `030_lookup_trgm_indexes.sql` diterapkan pada tabel skala puluhan ribu baris.

### 7A. Pencarian Produk dengan Kata Kunci (`GET /api/lookup/products?source=sales&type=sellable&q=kunyit&limit=8`)
```sql
SELECT id, sku, barcode, name, uom, product_type, category, unit_cost,
       sale_price, sales_tax_rate, requires_lot, can_sell, can_purchase,
       default_sales_tax_id, creates_repair_order, is_favorite
FROM products
WHERE user_id = $1
  AND (company_id = ANY($2) OR is_shared = TRUE)
  AND can_sell = TRUE
  AND (name ILIKE '%kunyit%' OR sku ILIKE '%kunyit%' OR barcode ILIKE '%kunyit%')
ORDER BY
  CASE
    WHEN lower(sku) = 'kunyit' OR lower(COALESCE(barcode, '')) = 'kunyit' THEN 0
    WHEN lower(sku) LIKE 'kunyit%' ESCAPE '\' THEN 1
    WHEN lower(COALESCE(barcode, '')) LIKE 'kunyit%' ESCAPE '\' THEN 2
    WHEN lower(name) LIKE 'kunyit%' ESCAPE '\' THEN 3
    ELSE 4
  END ASC,
  name ASC,
  id ASC
LIMIT 9 OFFSET 0;
```
**Rencana `EXPLAIN` yang diharapkan (dengan `pg_trgm` aktif):**
- `Limit (rows=9)`
  - `Sort (top-N heapsort, Sort Key: CASE ..., name, id)`
    - `Bitmap Heap Scan on products` (filter tambahan: `user_id`, `company_id/is_shared`, `can_sell`)
      - `BitmapOr`
        - `Bitmap Index Scan on idx_products_name_trgm` (`name ILIKE '%kunyit%'`)
        - `Bitmap Index Scan on idx_products_sku_trgm` (`sku ILIKE '%kunyit%'`)
        - `Bitmap Index Scan on idx_products_barcode_trgm` (`barcode ILIKE '%kunyit%'`)
- **Catatan:** Kata kunci 1–2 karakter (mis. `q=k`) menghasilkan trigram terbatas sehingga planner bisa memilih `Bitmap Index Scan on idx_perf_products_user_company` (`008_perf_indexes.sql`) lalu filter in-memory; ini normal karena selektivitas 1 huruf sangat luas.

**Rencana fallback (bila `pg_trgm` tidak tersedia):**
- Pencarian substring `%kunyit%` memakai `Bitmap Index Scan` / `Index Scan on idx_perf_products_user_company` lalu filter `ILIKE` di baris workspace/perusahaan aktif saja.
- Pencarian prefix atau exact `lower(sku)` pada kondisi terarah dapat memanfaatkan `idx_products_sku_lower_pat` (`lower(sku) text_pattern_ops`), `idx_products_name_lower_pat`, dan `idx_products_barcode_lower_pat`.

### 7B. Default 8 Produk Kosong (`GET /api/lookup/products?source=sales&type=sellable&limit=8`)
```sql
SELECT id, sku, ... FROM products
WHERE user_id = $1
  AND (company_id = ANY($2) OR is_shared = TRUE)
  AND can_sell = TRUE
ORDER BY is_favorite DESC, id DESC, name ASC
LIMIT 9 OFFSET 0;
```
**Rencana `EXPLAIN` yang diharapkan:**
- `Limit (rows=9)`
  - `Sort (top-N heapsort)` atau `Index Scan on idx_perf_products_user_company` (`(user_id, company_id, is_shared, id DESC)` dari `008_perf_indexes.sql`) dengan filter `can_sell = TRUE` dan `is_favorite`.

### 7C. Pencarian BoM (`GET /api/lookup/boms?source=sales&sellableOnly=1&q=BOM-01&limit=8`)
```sql
SELECT boms.id, boms.code, boms.version, ..., products.name, products.sku, ...
FROM boms
INNER JOIN products ON boms.product_id = products.id
WHERE boms.user_id = $1
  AND (boms.company_id = ANY($2) OR boms.is_shared = TRUE)
  AND products.user_id = $1
  AND (products.company_id = ANY($2) OR products.is_shared = TRUE)
  AND products.can_sell = TRUE
  AND (boms.code ILIKE '%BOM-01%' OR products.name ILIKE '%BOM-01%' OR products.sku ILIKE '%BOM-01%' OR products.barcode ILIKE '%BOM-01%')
ORDER BY CASE ... END ASC, boms.is_active DESC, products.name ASC, boms.id ASC
LIMIT 9 OFFSET 0;
```
**Rencana `EXPLAIN` yang diharapkan:**
- `Limit (rows=9)` → `Sort (top-N heapsort)` → `Nested Loop` atau `Hash Join`:
  - Sisi `boms`: `idx_boms_code_trgm` (dengan `pg_trgm`) atau `idx_perf_boms_user_company_active` (`008_perf_indexes.sql`) + `idx_boms_product_active` (`030`).
  - Sisi `products`: `products_pkey` (join by `id`) atau `idx_products_name_trgm` / `idx_products_sku_trgm` saat query memicu kecocokan di produk.

### 7D. Hydrate Item Terpilih (`GET /api/lookup/products?source=sales&ids=42`)
```sql
SELECT ... FROM products
WHERE user_id = $1
  AND (company_id = ANY($2) OR is_shared = TRUE)
  AND id = ANY($3);
```
**Rencana `EXPLAIN` yang diharapkan:**
- `Index Scan using products_pkey on products` (O(log N), 1 index lookup langsung dengan filter `user_id` + `company_id/is_shared`).

---

## 8. Hasil Migrasi Fase 3 — Modul Purchase (`source="purchase"`)

Seluruh `<select>` entitas **Product / Partner (vendor)** di komponen Purchase & Quick PO Receipts telah diganti dengan `<OdooMany2One>` memakai `/api/lookup/*` dengan `source="purchase"`.

### 8A. `<select>` yang Dimigrasi ke `<OdooMany2One>`
| File:Baris (sebelum migrasi) | Field | Entitas & Filter Lookup | Catatan Perilaku |
| :--- | :--- | :--- | :--- |
| `src/components/odoo/OdooPurchaseFormSheet.tsx:1358` | Vendor PO / RFQ (`supplierId`) | `partners` (`source="purchase"`, `type="supplier"`, atau `type="all"` untuk PO intercompany maklon) | Read-only saat `isLocked` atau intercompany maklon non-draft; hidrasi `?ids=` |
| `src/components/odoo/OdooPurchaseFormSheet.tsx:1629` | Order Lines Product (`row.productId`) | `products` (`source="purchase"`, `type="purchasable"`, atau `type="all"` untuk maklon) | Auto-isi `description`, `uom`, `unitCost` (fallback dari respons lookup); baris baru mulai kosong (`productId: null`) tanpa bergantung pada `data.products[0]` |
| `src/components/odoo/OdooPurchaseView.tsx:3770` | Convert PR → PO modal Vendor (`convertSupplierId`) | `partners` (`source="purchase"`, `type="supplier"`) | Hidrasi `?ids=` |
| `src/components/odoo/OdooInventoryReceiptsView.tsx:1722` | Quick PO modal Vendor (`newPoSupplierId`) | `partners` (`source="purchase"`, `type="supplier"`) | Hidrasi `?ids=` |
| `src/components/odoo/OdooInventoryReceiptsView.tsx:1739` | Quick PO modal Product (`newPoProductId`) | `products` (`source="purchase"`, `type="purchasable"`) | Auto-isi `uom` & `unitCost` dari respons lookup (`newPoProductItem`) |

### 8B. `<select>` Non-Entitas / Lain yang Sengaja Tidak Diubah di Fase 3
- `OdooPurchaseFormSheet.tsx:1286` (`poScope`), `:1330` (`buyerCompanyId`), `:1448` (`sourceSalesOrderId`), `:1477` (`sourceMoId`), `:1764` (`taxRate`), `:1935` (`paymentTerm`)
- `OdooPurchaseView.tsx:3786` (`convertBuyerCompanyId`), `:3814` (`convertState`), `:4486` (`bulkDocLang`)
- `TradingMaklonPoQueue.tsx` & `OdooPurchaseChatter.tsx`: tidak ada `<select>` entitas.
- `OdooAccountingView.tsx:3192, 3332` (Vendor Bill di modul Accounting): dijadwalkan di Fase 6 agar tetap dalam ruang lingkup modul Accounting.

---

## 9. Hasil Migrasi Fase 4 — Modul Repair (`source="repair"`) & Manufaktur/MO/BoM (`source="manufacturing"`)

Seluruh `<select>` entitas **Product / Partner / Lot / BoM** di modul **Repair** dan **Manufaktur (MO/BoM/Picking/MfgOps)** telah diganti dengan `<OdooMany2One>` memakai `/api/lookup/*` dengan izin ketat per modul (`repair:view` untuk `source="repair"` dan `manufacturing:view` untuk `source="manufacturing"`, tanpa fallback "izin apa saja").

### 9A. Modul Repair (`source="repair"`) — `<select>` yang Dimigrasi
| File:Baris (sebelum migrasi) | Field | Entitas & Filter Lookup | Catatan Perilaku |
| :--- | :--- | :--- | :--- |
| `src/components/odoo/repair/OdooRepairFormSheet.tsx:982` | Product to Repair (`productId`) | `products` (`source="repair"`) | Auto-isi UoM & reset lot saat produk berubah; fallback item lookup |
| `src/components/odoo/repair/OdooRepairFormSheet.tsx:1031` | Lot/Serial (`lotId`) | `lots` (`source="repair"`, `productId`, `allowClear`) | Auto-isi `lotNumber` & `expiryDate` dari respons lookup |
| `src/components/odoo/repair/OdooRepairFormSheet.tsx:1050` | Customer (`partnerId`) | `partners` (`source="repair"`, `type="all"`, `allowClear`) | Auto-isi `deliveryAddress` & `invoiceAddress` dari fallback lookup |
| `src/components/odoo/repair/OdooRepairFormSheet.tsx:1422` | Parts Product (`line.productId`) | `products` (`source="repair"`) | Auto-isi UoM, harga, pajak & reset lot; baris baru mulai `productId: 0` (tanpa ketergantungan `lookups.products[0]`) |
| `src/components/odoo/repair/OdooRepairFormSheet.tsx:1476` | Parts Lot/Serial (`line.lotId`) | `lots` (`source="repair"`, `productId: line.productId`, `allowClear`) | Auto-isi `lotNumber` & `expiryDate` per baris Parts |
| `src/components/odoo/repair/OdooRepairFormSheet.tsx:1649` | Operations Product (`op.productId`) | `products` (`source="repair"`) | Auto-isi UoM, harga, pajak; baris baru mulai `productId: 0` (tanpa ketergantungan `lookups.products[0]`) |

### 9B. Modul Manufaktur / MO / BoM (`source="manufacturing"`) — `<select>` yang Dimigrasi
| File:Baris (sebelum migrasi) | Field | Entitas & Filter Lookup | Catatan Perilaku |
| :--- | :--- | :--- | :--- |
| `src/components/odoo/ManufacturingOrderDetailView.tsx:4458` | Add Component Line (`addLineCompId`) | `products` (`source="manufacturing"`) | Menambah baris komponen ke MO |
| `src/components/odoo/ManufacturingSubViews.tsx:1549` | New MO BoM (`selectedBom`) | `boms` (`source="manufacturing"`) | Hidrasi `?ids=` + auto-isi informasi BoM |
| `src/components/odoo/ManufacturingSubViews.tsx:1570` | New MO Client (`clientId`) | `partners` (`source="manufacturing"`) | Hidrasi `?ids=` |
| `src/components/odoo/OdooManufacturingView.tsx:2203` | Bulk Replace Old Component (`bulkFromId`) | `products` (`source="manufacturing"`) | Hidrasi `?ids=` |
| `src/components/odoo/OdooManufacturingView.tsx:2219` | Bulk Replace New Component (`bulkToId`) | `products` (`source="manufacturing"`) | Hidrasi `?ids=` |
| `src/components/odoo/OdooManufacturingView.tsx:2624` | Subcontract Vendor (`selectedBom.subcontractVendorId`) | `partners` (`source="manufacturing"`, `type="supplier"`, `allowClear`) | Tetap hormati `disabled={busyId === ...}` |
| `src/components/odoo/OdooManufacturingView.tsx:3367` | By-Product (`row.productId`) | `products` (`source="manufacturing"`) | Hidrasi `?ids=` |
| `src/components/odoo/OdooProductBomSubView.tsx:353` | BoM Product (`bomProductId`) | `products` (`source="manufacturing"`) | Tetap hormati `disabled={isReadonly}` |
| `src/components/odoo/OdooProductBomSubView.tsx:482` | BoM Component (`line.componentId`) | `products` (`source="manufacturing"`) | Auto-set `supplySource` memakai field `ownership` dari `/api/lookup/products` |
| `src/components/odoo/OdooProductBomSubView.tsx:654` | BoM Owner Client (`clientId`) | `partners` (`source="manufacturing"`, `allowClear`) | Tetap hormati `disabled={isReadonly}` |
| `src/components/odoo/OdooComponentPickingSheet.tsx:556` | Component Picking Lot (`assignedLotId`) | `lots` (`source="manufacturing"`, `productId`, `inStockOnly="1"`, `stockStatus="available"`, `qcStatus="passed"`, `allowClear`) | Mendukung filter `stockStatus` & `qcStatus` baru di `/api/lookup/lots`; tetap dijaga `canWarehousePick` |
| `src/components/odoo/OdooInventoryMfgOpsView.tsx:905` | Unbuild Finished Product (`unbuildProductId`) | `products` (`source="manufacturing"`, `allowClear`) | Reset `unbuildLotId` saat produk berubah |
| `src/components/odoo/OdooInventoryMfgOpsView.tsx:925` | Unbuild Lot (`unbuildLotId`) | `lots` (`source="manufacturing"`, `inStockOnly="1"`, opsional `productId`, `allowClear`) | Filter otomatis mengikuti `unbuildProductId` |
| `src/components/odoo/OdooInventoryMfgOpsView.tsx:1651` | New MO Modal BoM (`newMoBomId`) | `boms` (`source="manufacturing"`) | Fallback `newMoBomItem` memastikan MO dapat dibuat walau BoM di luar payload `/api/workspace` |
| `src/components/odoo/OdooInventoryMfgOpsView.tsx:1671` | New MO Modal Client (`newMoClientId`) | `partners` (`source="manufacturing"`) | Hidrasi `?ids=` |

### 9C. Perubahan Endpoint Lookup Pendukung
- `src/server/lookup.ts`:
  - `GET /api/lookup/products`: menambahkan kolom `ownership` untuk auto-set `supplySource` di BoM (`client_consigned` → `client_provided`).
  - `GET /api/lookup/lots`: mendukung filter opsional `stockStatus` (`quarantine | available | reserved | conditional_sort | rejected`) dan `qcStatus` (`pending | passed | failed | conditional | quarantine`).

### 9D. `<select>` yang Sengaja Dibiarkan
- **Repair (`OdooRepairFormSheet.tsx`)**: `:1103` `sourceCustomerDoId`, `:1146` `priority`, `:1162` `responsibleUserId`, `:1217` `invoiceMethod`, `:1264` `pricelistId` (data master kecil), `:1408` `lineType`, `:1557` `line.taxId`, `:1719` `op.taxId`. (`OdooRepairView.tsx`: 0 `<select>` entitas.)
- **Manufaktur / MO / BoM**:
  - `ManufacturingOrderDetailView.tsx:5260` `retComponentId` (hanya memuat `moMoves` pada 1 MO aktif, bukan seluruh tabel `data.products`).
  - `OdooComponentPickingSheet.tsx:517` `effectiveCompId` (`altChoices` — daftar kecil substitusi BoM 2–3 item per baris).
  - `OdooManufacturingView.tsx:2569` `consumption`, `:2602` `bomType`, `:3126` `workcenterId`.
  - `OdooProductBomSubView.tsx:520` `supplySource`, `:623` `dosageForm`, `:638` `bpomStatus`.
  - `OdooInventoryMfgOpsView.tsx:881` `unbuildMoId` (pemilih MO selesai, bukan 4 entitas lookup).

---

## 10. Hasil Migrasi Fase 5 — Expenses (`source="expenses"`), Sales Customer (`source="sales"`), & Accounting (`source="accounting"`)

### 10A. `<select>` / Combobox yang Dimigrasi ke `<OdooMany2One>`
| File:Baris (sebelum migrasi) | Modul & Field | Entitas & Filter Lookup | Catatan Perilaku |
| :--- | :--- | :--- | :--- |
| `src/components/odoo/expenses/OdooExpenseFormSheet.tsx:812` | Expenses — Vendor (`vendorPartnerId`) | `partners` (`source="expenses"`, `type="all"`, `allowClear`) | Izin ketat `expenses:view_own`; hidrasi label dokumen lama via `?ids=`; tetap hormati `disabled={!isEditable}` |
| `src/components/odoo/OdooSalesFormSheet.tsx:1806` (audit awal `~1770`) | Sales — Customer (`clientId`, sebelumnya combobox client-side) | `partners` (`source="sales"`, `type="customer"`, `allowClear`) | Menghapus state `clientQuery`, `clientDropdownOpen`, `clientBoxRef`, dan `filteredClients`; mempertahankan tombol `+ Tambah Customer Baru` (`onOpenNewPartner`), validasi, `selectedClientItem`, dan fallback `activeClient` |
| `src/components/odoo/OdooAccountingView.tsx:3192` | Accounting — Invoice / Credit Note / Vendor Bill / Refund Partner (`formPartnerId`) | `partners` (`source="accounting"`, `type="customer"` / `type="supplier"` / `type="all"` sesuai `creatingMoveType`) | Izin ketat `invoicing:view` (modul RBAC aplikasi untuk Accounting); hidrasi `?ids=` |
| `src/components/odoo/OdooAccountingView.tsx:3332` | Accounting — Vendor Bill Expense Product (`formExpenseProductId`) | `products` (`source="accounting"`, `allowClear`) | Auto-isi `description`, `unitCost`, dan `expenseAccount` memakai fallback field `expenseAccount` dari `/api/lookup/products` |

### 10B. Perubahan Pendukung di `src/server/lookup.ts`
- Menambahkan source `'accounting'` di `LookupSource` dan `LOOKUP_PERMISSION_MAP` (`products` & `partners`), dipetakan **ketat ke `{ module: 'invoicing', action: 'view' }`** (nama modul RBAC untuk Accounting di aplikasi ini; tanpa fallback "izin apa saja").
- **Perbaikan bug `buildPartnerTypeCondition('customer')`:** kini mencocokkan `['client', 'customer', 'both']` (sebelumnya hanya `['customer', 'both']` padahal schema `partners.partner_type` memakai `'client'`).
- Menambahkan kolom `expenseAccount: products.expenseAccount` pada proyeksi `GET /api/lookup/products` (dan `LookupProductItem`) untuk auto-isi akun beban Vendor Bill.

### 10C. `<select>` yang Sengaja Dibiarkan di Modul Fase 5
- **Expenses**:
  - `OdooExpenseFormSheet.tsx:723` (`categoryId` — tabel `expense_categories` kecil), `:756` (`employeeUserId` — daftar `members` perusahaan), `:849` (`taxId` — konfigurasi pajak kecil).
  - `ExpenseModals.tsx` (`paymentMethod`, `journalId`, `categoryId`, `taxId`) dan `ExpenseAdminViews.tsx` (`accountId`, `taxId`, `expenseApproverUserId` — daftar `members` perusahaan, belum ada endpoint lookup users).
  - `OdooExpensesView.tsx:1577` (`reportPdfPreview.lang` — bahasa PDF `id`/`en`).
- **Sales**:
  - `OdooSalesFormSheet.tsx:1961` (`paymentTerm`), `:2535` (`taxRate`), `:2845` (`salesperson`), `:2867` (`salesTeam`), `:3009` (`fiscalPosition`), `:3095` (`shippingPolicy`), `:3137` (`incoterm`).
- **Accounting (`OdooAccountingView.tsx`)**:
  - Filter/konfigurasi non-entitas: `:3979` `glAccountFilter` (COA), `:5152` `taxAccountId` (COA), `:5359`/`5522` `coaAccountId` (COA), `:5381`/`5544` `journalId` (Journal), `:5707` `configDraft` (COA), `:5806` `payJournalIdInput` (Journal di modal Payment), `:5832` `payMethodInput` (metode bayar), `:5955` `manualJeJournalId` (Journal di modal Manual JE), `:6003` `line.accountId` (COA di modal Manual JE).

### 10D. `<select>` Entitas (Product / Partner / BoM / Lot) yang MASIH Tersisa di Seluruh Aplikasi
| File:Baris | Modul | Field / Entitas | Prioritas / Catatan |
| :--- | :--- | :--- | :--- |
| `src/components/odoo/OdooSalesFormSheet.tsx:3032` | Sales (Tab Info Lain / Template) | `templateBomId` (BoM) | Fase lanjutan Sales |
| `src/components/odoo/OdooSalesFormSheet.tsx:3395` | Sales (MO Plan Active BoM) | `line.bomId` (filter `productBoms` dari `data.boms`) | Fase lanjutan Sales |
| `src/components/odoo/OdooInventoryView.tsx:2810` | Inventory (Convert PR → PO) | `convertSupplierId` (Partner) | Fase 6 Inventory |
| `src/components/odoo/OdooProductForecastView.tsx:666` | Inventory Forecast | `selectedLotId` (Lot) | Fase 6 Inventory |
| `src/components/odoo/OdooProductForecastView.tsx:768` | Inventory Forecast | `repSupplierId` (Partner) | Fase 6 Inventory |
| `src/components/odoo/OdooStep6DeliveryPanel.tsx:1459` | Delivery Step 6 | `row.preferredLotId` (Lot) | Fase 6 Inventory |
| `src/components/odoo/OdooStep6DeliveryPanel.tsx:1632` | Delivery Step 6 | `row.lotId` (Lot) | Fase 6 Inventory |
| `src/components/odoo/OdooWarehouseQuarantineRejectView.tsx:1455` | Quarantine/Reject | `manualRejectProductId` (Product) | Fase 6 Inventory |
| `src/components/odoo/OdooWarehouseQuarantineRejectView.tsx:1471` | Quarantine/Reject | `manualRejectLotId` (Lot) | Fase 6 Inventory |
| `src/components/odoo/OdooProductFormSheet.tsx:1391` | Product Master | `ownerPartnerId` (Partner) | Fase 6 Master Data |
| `src/components/odoo/OdooProductFormSheet.tsx:1629` | Product Master | Optional Products `p.id` (Product) | Fase 6 Master Data |
| `src/components/odoo/OdooProductFormSheet.tsx:1721` | Product Master | Vendor List `line.vendorId` (Partner) | Fase 6 Master Data |
| `src/components/odoo/OdooQualityView.tsx:904` | Quality (QCP) | `editingQcp.productId` (Product) | Fase 6 Quality |
| `src/components/odoo/OdooQualityView.tsx:1550` | Quality (New Check) | `newCheckForm.productId` (Product) | Fase 6 Quality |
| `src/components/odoo/OdooQualityView.tsx:1570` | Quality (New Check) | `newCheckForm.lotId` (Lot) | Fase 6 Quality |
| `src/components/odoo/OdooQualityView.tsx:2061` | Quality (Alert) | `alertForm.productId` (Product) | Fase 6 Quality |
| `src/components/odoo/OdooQualityView.tsx:2082` | Quality (Alert) | `alertForm.lotId` (Lot) | Fase 6 Quality |
| `src/components/ErpModals.tsx:256` | Modal Buat SO | `soClientId` (Partner) | Fase 6 Legacy Modals |
| `src/components/ErpModals.tsx:272` | Modal Buat SO | `soBomId` (BoM) | Fase 6 Legacy Modals |
| `src/components/ErpModals.tsx:440` | Modal Buat BoM | `bomProductId` (Product) | Fase 6 Legacy Modals |
| `src/components/ErpModals.tsx:498` | Modal Buat BoM | `bomClientId` (Partner) | Fase 6 Legacy Modals |
| `src/components/ErpModals.tsx:545` | Modal Buat BoM | `bomSubcontractVendorId` (Partner) | Fase 6 Legacy Modals |
| `src/components/ErpModals.tsx:613` | Modal Buat BoM | `line.componentId` (Product) | Fase 6 Legacy Modals |
| `src/components/ErpModals.tsx:906` | Modal Produk | `prodOwnerId` (Partner) | Fase 6 Legacy Modals |
| `src/components/ErpModals.tsx:1009` | Modal Tambah Stock Lot | `lotProdId` (Product) | Fase 6 Legacy Modals |

*(Catatan: `ManufacturingOrderDetailView.tsx:5260` `retComponentId` dan `OdooComponentPickingSheet.tsx:517` `altChoices` sudah dicatat di Bagian 9D sebagai daftar kecil terikat baris MO/BoM.)*

---

## 11. Fase 6 Langkah 1 — Quick Win `MODULE_FIELDS` & Migrasi 17 `<select>` Aktif + `ErpModals`

### 11A. Quick Win `MODULE_FIELDS` (`src/App.tsx:727-735`)
- `MODULE_FIELDS.expenses`: `'partners'` dihapus (kini `['accounts', 'journals', 'taxConfigurations', 'workspaceMembers', 'registeredUsers']`). `OdooExpenseFormSheet` sudah menggunakan `<OdooMany2One entity="partners" source="expenses">` dengan hidrasi `?ids=`.
- `MODULE_FIELDS.repair`: `'partners'`, `'products'`, `'stockLots'` dihapus (kini `['registeredUsers']`). Seluruh modul Repair sudah menggunakan `/api/lookup/*?source=repair` dan `/api/repair/lookups`.

### 11B. Perluasan Filter Aman pada `src/server/lookup.ts`
Tanpa fallback "izin apa saja" (`requireAnyPermission` tetap nol):
- `GET /api/lookup/products`: dukungan `excludeCategory` (allow-list: `finished_good | raw_material | packaging`) untuk komponen BoM di `ErpModals.tsx#new_bom`.
- `GET /api/lookup/lots`: dukungan `locations` (daftar koma maks 10 lokasi), `excludeLocation` (mis. `WH-SHI/Reject`), dan `sort=fefo` (`expiry_date ASC NULLS LAST, id ASC`) untuk menjaga alokasi FG/FEFO pada Delivery Order Step 6.

### 11C. Daftar 17 `<select>` Aktif yang Dimigrasikan ke `<OdooMany2One>`
| File:Baris (Sebelum) | Entitas / Field | Source Lookup | Filter / Catatan Perilaku |
| :--- | :--- | :--- | :--- |
| `OdooSalesFormSheet.tsx:3032` | BoM (`templateBomId`) | `sales` | `allowClear`, auto-tambah baris pertama bila `orderLines` kosong |
| `OdooSalesFormSheet.tsx:3395` | BoM (`line.bomId` MO Plan) | `sales` | `extraParams={{ productId: line.productId }}` |
| `OdooInventoryView.tsx:2810` | Partner (`convertSupplierId`) | `inventory` | `type: 'supplier'` |
| `OdooProductForecastView.tsx:666` | Lot (`selectedLotId`) | `inventory` | `productId: product.id`, toggle eksplisit ke mode `+ Lot Baru` (`'new'`) |
| `OdooProductForecastView.tsx:768` | Partner (`repSupplierId`) | `inventory` | `type: 'supplier'` |
| `OdooStep6DeliveryPanel.tsx:1459` | Lot (`row.preferredLotId`) | `inventory` | `locations=WH-SHI/FG,WH/Finished-Goods`, `stockStatus=available`, `qcStatus=passed`, `inStockOnly=1`, `sort=fefo` |
| `OdooStep6DeliveryPanel.tsx:1632` | Lot (`row.lotId` pick aktual) | `inventory` | Filter FG/FEFO/QC identik dengan `fgReadyLots` |
| `OdooWarehouseQuarantineRejectView.tsx:1455` | Product (`manualRejectProductId`) | `inventory` | Reset `manualRejectLotId` saat produk berubah |
| `OdooWarehouseQuarantineRejectView.tsx:1471` | Lot (`manualRejectLotId`) | `inventory` | `productId`, `excludeLocation=WH-SHI/Reject`, `inStockOnly=1` |
| `OdooProductFormSheet.tsx:1391` | Partner (`ownerPartnerId`) | `inventory` | `type: 'customer'`, `allowClear` |
| `OdooProductFormSheet.tsx:1629` | Product (Optional Products) | `inventory` | Cache label lokal `optionalProductLabels` agar chip tetap tampil walau di luar `data.products` |
| `OdooProductFormSheet.tsx:1721` | Partner (`line.vendorId`) | `inventory` | `type: 'supplier'` |
| `OdooQualityView.tsx:904` | Product (`editingQcp.productId`) | `quality` | `allowClear` |
| `OdooQualityView.tsx:1550` | Product (`newCheckForm.productId`) | `quality` | Strict `quality:view` |
| `OdooQualityView.tsx:1570` | Lot (`newCheckForm.lotId`) | `quality` | `allowClear` |
| `OdooQualityView.tsx:2061` | Product (`alertForm.productId`) | `quality` | Strict `quality:view` |
| `OdooQualityView.tsx:2082` | Lot (`alertForm.lotId`) | `quality` | `allowClear`, tombol karantina lot tetap aktif |

### 11D. Audit & Migrasi `src/components/ErpModals.tsx`
- **Modal aktif yang dimigrasikan (5 picker entitas)**:
  - `new_bom` (dipicu `src/App.tsx:3328`, `source="manufacturing"`): `bomProductId` (`type: 'finished_good'`), `bomClientId` (`type: 'customer'`), `bomSubcontractVendorId`, `line.componentId` (`excludeCategory: 'finished_good'`, auto-set `supplySource` dari `item.ownership`).
  - `add_lot` (dipicu `src/App.tsx:4204`, `source="inventory"`): `lotProdId`.
  - `receive_cmr` (dipicu `src/App.tsx:4205, 4871`) & `new_partner` (dipicu `src/App.tsx:3003, 3791, 4874, 5322, 5362`): terverifikasi **0** `<select>` entitas (hanya input teks/tanggal & enum tipe mitra).
- **Modal mati (tidak dimigrasikan, tidak dihapus, ditandai `TODO(cleanup)`)**:
  - `new_so` (`:256 soClientId`, `:272 soBomId`) — **0 pemicu** di seluruh `src/`.
  - `new_product` (`:906 prodOwnerId`) — **0 pemicu** di seluruh `src/`.

### 11E. Status File Legacy `*Module.tsx`
Terverifikasi via pencarian impor di seluruh `src/`: `SalesModule`, `ProcurementModule`, `ManufacturingModule`, `BomModule`, `InventoryModule`, `AccountingModule`, dan `PartnersModule` **tidak diimpor di mana pun**. Sesuai keputusan pemilik, file-file tersebut tidak dimigrasikan dan tidak dihapus pada fase ini.

*Fase 6 Langkah 1 selesai. Menunggu konfirmasi pemilik sebelum lanjut ke **Fase 6 Langkah 2** (`GET /api/workspace?mode=shell` di balik `WORKSPACE_LITE_MODE`, `scripts/seed-staging.ts`, `scripts/bench-workspace.ts`, `docs/staging-guide.md`).*
