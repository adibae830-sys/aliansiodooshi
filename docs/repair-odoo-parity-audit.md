# Audit Paritas Modul Repair dengan Form Odoo (`RO/2026/00017`)

Dokumen ini adalah **audit desain (Langkah 0)** untuk menyamakan modul **Repair** ERP dengan form Repair Odoo yang dipakai operasional (skenario repack/rework barang jadi dengan konsumsi material kemasan lalu ditagih ke pelanggan).

> **Catatan Ruang Lingkup:** Pada Langkah 0 ini **tidak ada kode, skema, maupun file migrasi yang diubah**. Implementasi baru dimulai setelah pemilik mengonfirmasi pertanyaan keputusan pada Bagian 10.

---

## 1. Tabel Gap Lengkap (Odoo vs Kode ERP Saat Ini)

Referensi file utama:
- Migrasi: `src/db/migrations/028_repair.sql`
- Skema: `src/db/schema.ts:2212-2325`
- Server: `src/server/repair.ts`
- Form UI: `src/components/odoo/repair/OdooRepairFormSheet.tsx`
- Chatter UI: `src/components/odoo/repair/OdooRepairChatter.tsx`
- PDF: `src/lib/pdfDocuments.ts:2614-2760`

### A. Status Pipeline

| Fitur Odoo | Kondisi ERP Saat Ini | Referensi File & Baris | Status Gap |
| --- | --- | --- | --- |
| `Quotation` | Kode DB `draft` (label UI `New` / `Baru`) | `028_repair.sql:67,114`, `repair.ts:40`, `OdooRepairFormSheet.tsx:98` | Beda nama & label |
| `Confirmed` | `confirmed` | `028_repair.sql:114`, `repair.ts:40`, `OdooRepairFormSheet.tsx:98` | Sesuai |
| `Under Repair` | `under_repair` | `028_repair.sql:114`, `repair.ts:40`, `OdooRepairFormSheet.tsx:98` | Sesuai |
| `To be Invoiced` | **Belum ada** | `028_repair.sql:114`, `repair.ts:40,48-54` | **Kurang** |
| `Repaired` | `done` | `028_repair.sql:114`, `repair.ts:40`, `OdooRepairFormSheet.tsx:98` | Sesuai |
| `Cancelled` | `cancel` | `028_repair.sql:114`, `repair.ts:40`, `OdooRepairFormSheet.tsx:98` | Sesuai |

### B. Field Header

| Field Odoo | Kondisi ERP Saat Ini | Referensi File & Baris | Status Gap |
| --- | --- | --- | --- |
| `Repair Description` | **Belum ada** (hanya ada `diagnosis` & `internal_notes` di tab Notes) | `schema.ts:2269-2270`, `OdooRepairFormSheet.tsx:1089-1111` | **Kurang** |
| `Product to Repair` | `product_id` (wajib) | `schema.ts:2227-2229`, `OdooRepairFormSheet.tsx:672-688` | Sesuai |
| `Product Quantity` | `qty` + `uom` | `schema.ts:2233-2234`, `OdooRepairFormSheet.tsx:690-717` | Sesuai |
| `Lot/Serial` (unit utama) | `lot_id`, `lot_number`, `expiry_date` | `schema.ts:2230-2232`, `OdooRepairFormSheet.tsx:719-737` | Sesuai (dipertahankan) |
| `Customer` | `partner_id` | `schema.ts:2224-2226`, `OdooRepairFormSheet.tsx:652-669` | Sesuai |
| `Delivery Address` | **Belum ada** (di `partners` hanya ada 1 kolom `address`) | `schema.ts:205`, `schema.ts:2212-2279` | **Kurang** |
| `Sale Order` | `source_so_id`, `source_so_line_id`, `quotation_so_id` (tampil sebagai smart button saja, belum sebagai field header eksplisit) | `schema.ts:2240-2248`, `OdooRepairFormSheet.tsx:585-595` | **Parsial** |
| `Return` | `source_customer_do_id` (label UI "Surat Jalan") & `source_reject_id` (teks read-only bila ada) | `schema.ts:2249-2255`, `OdooRepairFormSheet.tsx:816-840` | **Parsial** (belum terhubung ke entitas return khusus) |
| `Scheduled Date` | `scheduled_date` | `schema.ts:2259`, `OdooRepairFormSheet.tsx:755-766` | Sesuai |
| `Responsible` | `responsible_user_id` | `schema.ts:2256-2258`, `OdooRepairFormSheet.tsx:783-800` | Sesuai |
| `Location` | 5 kolom lokasi terpisah (`parts_src_location`, `product_src_location`, `product_dest_location`, `removed_location`, `recycle_location`) | `schema.ts:2235-2239`, `OdooRepairFormSheet.tsx:844-871` | Lebih rinci dari Odoo (tetap dipertahankan; bisa diringkas tampilannya bila diminta) |
| `Company` | `company_id` (implisit dari konteks aktif, belum ditampilkan sebagai field header) | `schema.ts:2214-2216`, `OdooRepairFormSheet.tsx:650-842` | **Parsial** |
| `Warranty Expiration` (tanggal) | Hanya boolean `under_warranty` | `schema.ts:2223`, `OdooRepairFormSheet.tsx:739-750` | **Kurang** |
| `Invoice Method` (`None` / `Before Repair` / `After Repair`) | **Belum ada** | `schema.ts:2212-2279` | **Kurang** |
| `Invoicing Address` | **Belum ada** | `schema.ts:205`, `schema.ts:2212-2279` | **Kurang** |
| `Pricelist` | **Belum ada** (tidak ada tabel `pricelists` di ERP; hanya placeholder UI/label ekspor di Sales) | `schema.ts` (tidak ada tabel), `App.tsx:157,351`, `OdooSalesView.tsx:95,1400-1401` | **Kurang** |
| `Tags` | `tags` (input teks bebas) | `schema.ts:2271`, `OdooRepairFormSheet.tsx:802-814` | Sesuai (input teks, belum multi-chip) |

### C. Tab & Kolom Baris

| Elemen Odoo | Kondisi ERP Saat Ini | Referensi File & Baris | Status Gap |
| --- | --- | --- | --- |
| Tab `Parts`: kolom `Type` (`Add`/`Remove`/`Recycle`) | Ada (`line_type`) | `028_repair.sql:160,186`, `OdooRepairFormSheet.tsx:908,939-951` | Sesuai |
| Tab `Parts`: kolom `Product` | Ada (`product_id`) | `028_repair.sql:161`, `OdooRepairFormSheet.tsx:909,953-979` | Sesuai |
| Tab `Parts`: kolom `Description` | **Belum ada** (hanya ada `notes` di DB, tidak tampil di tabel) | `028_repair.sql:173`, `OdooRepairFormSheet.tsx:907-916` | **Kurang** |
| Tab `Parts`: kolom `Lot/Serial` | Ada (`lot_id`, `lot_number`) | `028_repair.sql:162-163`, `OdooRepairFormSheet.tsx:910,980-1002` | Sesuai |
| Tab `Parts`: kolom `Source Location` | Ada di DB (`src_location`), **tidak tampil per baris** di tabel UI | `028_repair.sql:168`, `OdooRepairFormSheet.tsx:907-916` | **Parsial** |
| Tab `Parts`: kolom `Dest. Location` | Ada di DB (`dest_location`), **tidak tampil per baris** di tabel UI | `028_repair.sql:169`, `OdooRepairFormSheet.tsx:907-916` | **Parsial** |
| Tab `Parts`: kolom `Quantity` | Ada (`qty_demand`) | `028_repair.sql:165`, `OdooRepairFormSheet.tsx:911,1003-1013` | Sesuai |
| Tab `Parts`: kolom `UoM` | Ada di DB (`uom`), **tidak tampil sebagai kolom terpisah** di tabel UI | `028_repair.sql:167`, `OdooRepairFormSheet.tsx:907-916` | **Parsial** |
| Tab `Parts`: kolom `Unit Price` | Ada (`unit_price`) | `028_repair.sql:171`, `OdooRepairFormSheet.tsx:913,1031-1042` | Sesuai |
| Tab `Parts`: kolom `Taxes` | **Belum ada** (di `create-quotation` juga di-hardcode `taxRate: 0`) | `028_repair.sql:156-177`, `repair.ts:2226` | **Kurang** |
| Tab `Parts`: kolom `Subtotal` | Dihitung di UI saja tanpa pajak (`qty * unitPrice`), belum disimpan di DB | `OdooRepairFormSheet.tsx:914,1043-1045` | **Parsial** |
| Tab `Operations` (`Product`, `Description`, `Quantity`, `UoM`, `Unit Price`, `Taxes`, `Subtotal`) | **Belum ada** | `OdooRepairFormSheet.tsx:875-900` (hanya tab `parts` & `notes`) | **Kurang** |
| Tab `Repair Notes` | Ada di tab `notes` (dua textarea: `diagnosis` dan `internal_notes`) | `OdooRepairFormSheet.tsx:888-899,1085-1114` | Sesuai secara fungsi (perlu penamaan tab) |
| Tab `Quotation Notes` | **Belum ada** | `schema.ts:2212-2279`, `OdooRepairFormSheet.tsx:1085-1114` | **Kurang** |

### D. Footer Total, Tombol Aksi, Penomoran & Chatter

| Fitur Odoo | Kondisi ERP Saat Ini | Referensi File & Baris | Status Gap |
| --- | --- | --- | --- |
| Footer Total (`Untaxed` / `Taxes` / `Total`) | Hanya 1 baris estimasi total parts (`totalPartsEstimate`) tanpa pajak & tanpa operations | `OdooRepairFormSheet.tsx:1078-1080` | **Kurang** |
| Tombol `Print` | Ada tombol langsung `Print PDF` (bukan dropdown `Print` seperti Odoo) | `OdooRepairFormSheet.tsx:496-506`, `pdfDocuments.ts:2614` | **Parsial** |
| Tombol `Action` (menu dropdown) | Belum ada menu `Action`; tombol `Create Quotation`, `Set to Draft`, `Delete` berjajar langsung di bar atas | `OdooRepairFormSheet.tsx:484-494,520-542` | **Parsial** |
| Tombol `Cancel Repair` | Ada (`repair.action.cancel`) | `OdooRepairFormSheet.tsx:508-518` | Sesuai |
| Tombol `Create Quotation` / `Create Invoice` | Hanya `Create Quotation` (`POST /:id/create-quotation`), belum memicu alur invoice sesuai `invoice_method` | `repair.ts:2099-2255`, `OdooRepairFormSheet.tsx:484-494` | **Parsial** |
| Penomoran `RO/YYYY/NNNNN` | Saat ini memakai `docType = 'REP'` sehingga format menjadi `SHI/REP/YYYY/NNNN` (4 digit + kode perusahaan) | `repair.ts:1097,1221`, `companies.ts:1405-1411,1464` | **Beda format** |
| Chatter: log perubahan status | Ada (`rep.msg.stateChanged`) | `repair.ts:1489,1555,1954,2022,2082`, `OdooRepairChatter.tsx:100-105` | Sesuai (perlu label `quotation` & `to_be_invoiced`) |
| Chatter: log `"Inventory Move"` | **Belum ada** (hanya ada `created`, `createdFromSo`, `createdFromReject`, `updated`, `stateChanged`, `quotationCreated`, `qcCreated`) | `repair.ts:1155,1259,1395,1904,2244`, `OdooRepairChatter.tsx:83-116` | **Kurang** |

---

## 2. Desain Data (Usulan Migrasi `029_repair_odoo_parity.sql`)

Migrasi terbaru di `src/db/migrations/` adalah **`028_repair.sql`**, sehingga migrasi berikutnya adalah **`029_repair_odoo_parity.sql`**.

### A. Kolom Baru di `repair_orders`

| Kolom | Tipe & Default | Keterangan |
| --- | --- | --- |
| `description` | `TEXT` | Repair Description di header (deskripsi pekerjaan repack/rework). |
| `delivery_address` | `TEXT` | Default diambil dari `partners.address` saat pilih pelanggan; bisa diubah per RO. |
| `invoice_address` | `TEXT` | Default diambil dari `partners.address` saat pilih pelanggan; bisa diubah per RO. |
| `warranty_expiry_date` | `TEXT` (`YYYY-MM-DD`) | Tanggal berakhir garansi. Kolom lama `under_warranty BOOLEAN` **dipertahankan sementara** agar data lama & query tidak pecah (lihat catatan kompatibilitas di bawah). |
| `invoice_method` | `TEXT NOT NULL DEFAULT 'none'` | `CHECK (invoice_method IN ('none', 'before_repair', 'after_repair'))`. |
| `pricelist_id` / `pricelist_name` | Nullable (lihat Bagian 5 & 10) | Menunggu keputusan apakah pakai tabel `pricelists` minimal atau `pricelist_name TEXT`. |
| `quotation_notes` | `TEXT` | Isi tab `Quotation Notes` (bisa diteruskan ke `sales_orders.notes` saat membuat quotation). |
| `amount_untaxed` | `NUMERIC(16, 2) NOT NULL DEFAULT 0` | Disimpan ulang di server setiap simpan/perubahan baris (`Parts` + `Operations`). |
| `amount_tax` | `NUMERIC(16, 2) NOT NULL DEFAULT 0` | Total pajak terhitung dari `tax_configurations` (menghormati `price_include`). |
| `amount_total` | `NUMERIC(16, 2) NOT NULL DEFAULT 0` | Total akhir (`amount_untaxed + amount_tax`). |

**Kompatibilitas `under_warranty` vs `warranty_expiry_date`:**
- Aturan efektif garansi: `isUnderWarranty = (warranty_expiry_date != null && warranty_expiry_date >= tanggalReferensiRo) || under_warranty`.
- Untuk data lama yang hanya punya `under_warranty = true` tanpa `warranty_expiry_date`, perilaku harga `0` tetap berjalan tanpa kehilangan informasi.

### B. Kolom Baru di `repair_order_lines` (Tab `Parts`)

| Kolom | Tipe & Default | Keterangan |
| --- | --- | --- |
| `description` | `TEXT` | Deskripsi baris suku cadang/material kemasan (memisahkan dari `notes` internal). |
| `tax_id` | `INTEGER REFERENCES tax_configurations(id) ON DELETE SET NULL` | Referensi pajak penjualan per baris. |
| `tax_rate` | `NUMERIC(5, 2) NOT NULL DEFAULT 0` | Snapshot tarif pajak saat baris disimpan/dikutip. |
| `tax_price_include` | `BOOLEAN NOT NULL DEFAULT false` | Snapshot flag `price_include` dari `tax_configurations` (`027_expense_reports.sql:23`). |
| `price_subtotal` | `NUMERIC(16, 2) NOT NULL DEFAULT 0` | Nilai DPP / sebelum pajak (untaxed). |
| `price_tax` | `NUMERIC(16, 2) NOT NULL DEFAULT 0` | Nilai pajak baris. |
| `price_total` | `NUMERIC(16, 2) NOT NULL DEFAULT 0` | Nilai akhir termasuk pajak. |

### C. Struktur Tab `Operations`: Tabel Baru vs `line_type = 'operation'`

| Aspek | Opsi 1 (Rekomendasi): Tabel baru `repair_order_operations` | Opsi 2: Tambah `line_type = 'operation'` di `repair_order_lines` |
| --- | --- | --- |
| Kesesuaian domain | **Bersih.** Operations adalah jasa (repack/rework labor), tidak punya lot, lokasi sumber/tujuan, maupun `stock_moves`. | Mencampur baris fisik stok dengan baris jasa dalam 1 tabel; banyak kolom (`lot_id`, `src_location`, `dest_location`, `stock_move_id`) menjadi nullable tak terpakai. |
| Risiko bug stok di `POST /:id/end` | **Rendah.** Loop pemrosesan `stock_moves` pada `repair_order_lines` otomatis terisolasi dari baris jasa. | Lebih rawan jika ada query/filter di server atau UI yang lupa mengecualikan `line_type = 'operation'`. |
| Kesiapan migrasi Odoo | **1:1 dengan model Odoo** (`repair.line` → `repair_order_lines`, `repair.fee` → `repair_order_operations`). | Perlu logika pemisahan tipe baris saat impor maupun ekspor. |
| RLS & isolasi perusahaan | Perlu 1 kebijakan RLS baru (`company_id`) + indeks + `external_source`/`external_id`. | Pakai kebijakan RLS yang sudah ada. |

Kolom minimal `repair_order_operations` (jika Opsi 1 dipilih):
`id`, `company_id`, `repair_order_id`, `product_id` (produk jasa), `description`, `qty`, `uom`, `unit_price`, `tax_id`, `tax_rate`, `tax_price_include`, `price_subtotal`, `price_tax`, `price_total`, `external_source`, `external_id`, `created_at`.

*(Catatan: pilihan final dikonfirmasi pada Pertanyaan 1 di Bagian 10.)*

### D. Penanda Tautan di `sales_order_lines` (untuk Keamanan Status SO)

Agar `computeSoDeliveryAndInvoiceStatuses` tahu mana baris SO yang berasal dari Repair (lihat Bagian 4), disarankan menambah kolom opsional nullable:
- `sales_orders.source_repair_order_id INTEGER REFERENCES repair_orders(id) ON DELETE SET NULL` (atau cukup lookup via `repair_orders.quotation_so_id`, namun kolom langsung di `sales_order_lines` lebih eksplisit), **dan/atau**
- `sales_order_lines.source_repair_order_id INTEGER REFERENCES repair_orders(id) ON DELETE SET NULL`.

---

## 3. State Machine Baru & Pemetaan Data Lama

### A. Pemetaan Nilai State Lama → Baru (Non-Destruktif)

Constraint saat ini (`028_repair.sql:114`):
`CHECK (state IN ('draft', 'confirmed', 'under_repair', 'done', 'cancel'))`

Usulan nilai baru:
`CHECK (state IN ('quotation', 'confirmed', 'under_repair', 'to_be_invoiced', 'done', 'cancel'))`

Pemetaan migrasi data eksisting:
- `'draft'` → `'quotation'` (atau tetap menerima alias `'draft'` di API sementara masa transisi — lihat Pertanyaan 10).
- `'confirmed'` → `'confirmed'` (tidak berubah).
- `'under_repair'` → `'under_repair'` (tidak berubah).
- `'done'` → `'done'` (tidak berubah).
- `'cancel'` → `'cancel'` (tidak berubah).

### B. Alur Transisi Berdasarkan `invoice_method`

| `invoice_method` | Kondisi Garansi (`under_warranty` / tanggal berlaku) | Alur State | Kapan `To be Invoiced` Muncul? |
| --- | --- | --- | --- |
| **`none`** | Bebas | `quotation` → `confirmed` → `under_repair` → `done` | **Tidak pernah muncul** (langsung `done` saat `End Repair`). |
| **`before_repair`** | Tidak garansi (`total > 0`) | `quotation` → (buat/konfirmasi SO & Invoice sebelum perbaikan) → `confirmed` → `under_repair` → `done` | **Opsi A (standar Odoo):** RO tidak boleh mulai/selesai sebelum invoice SO dibuat (bisa tetap di `quotation`/`confirmed` dengan indikator belum ditagih, atau masuk `to_be_invoiced` setelah `confirmed`). Lihat Pertanyaan 4. |
| **`after_repair`** | Tidak garansi (`total > 0`) | `quotation` → `confirmed` → `under_repair` → **`to_be_invoiced`** → `done` | **Muncul tepat setelah `End Repair`** (mutasi stok tetap terjadi **sekali** saat `End Repair` selesai!). Status berpindah ke `done` ketika invoice SO terkait dibuat/diposting (atau saat seluruh nilai ditagih). |
| `before_repair` / `after_repair` | **Dalam garansi** (`harga = 0`) | Langsung `quotation` → `confirmed` → `under_repair` → `done` | **Dilewati** jika total tagihan `0` karena garansi penuh (tidak perlu tagihan kosong). |

Pembatalan & reset:
- `cancel`: diizinkan dari `quotation`, `confirmed`, `under_repair` (dan `to_be_invoiced` hanya jika belum ada invoice terposting, agar tidak memutus rekonsiliasi).
- `set_to_quotation` (dulu `set_to_draft`): hanya dari `cancel`.

---

## 4. Alur Penagihan (`Before Repair` / `After Repair`) & Dampak `computeSoDeliveryAndInvoiceStatuses`

### A. Pembentukan SO / Invoice dari `Parts` + `Operations`

Saat `POST /:id/create-quotation` dijalankan (`src/server/repair.ts:2099-2255`):
1. Saat ini hanya menyalin baris `repair_order_lines` bertipe `add` (`repair.ts:2130-2143`) dan memaksa `taxRate: 0` (`repair.ts:2226`).
2. **Setelah paritas:**
   - Baris `Parts` bertipe **`add`** (konsumsi material kemasan/suku cadang) → disalin ke `sales_order_lines` dengan `qty`, `uom`, `description`, `unitPrice` (wajib **`0`** jika dalam garansi), serta `taxRate` dari `tax_configurations`.
   - Baris `Parts` bertipe `remove` / `recycle` → **tidak ditagihkan** ke SO/Invoice (hanya tercatat sebagai mutasi stok non-jual/karantina saat `End Repair`).
   - Baris **`Operations`** (jasa repack/rework) → disalin ke `sales_order_lines` sebagai baris jasa dengan `unitPrice` (**`0`** jika dalam garansi) dan `taxRate` terkait.
   - `quotation_notes` disalin ke `sales_orders.notes`.
   - Cek ganda tetap memakai `repair_orders.quotation_so_id` (dan tidak membuat sistem invoice baru — tetap lewat **SO → Invoice** yang sudah ada).

### B. Dampak Kritis pada `computeSoDeliveryAndInvoiceStatuses` (`src/db/step6.ts:211-262`)

Kondisi kode saat ini:
- `src/db/step6.ts:222-223`:
  ```ts
  const physicalLines = lines.filter((l) => !l.isRepairService);
  const deliveryBasisLines = physicalLines.length > 0 ? physicalLines : lines;
  ```
- `src/db/step6.ts:238-248`: `invoiceStatus` dihitung dari **semua baris** (`lines`). Jika ada baris fisik (`!isRepairService`) dan `totalDelivered <= 0.001 && totalInvoiced <= 0.001`, maka `invoiceStatus` terkunci di **`'no'`**.

**Masalah yang akan terjadi jika dibiarkan:**
- Pada skenario repack/rework, tab `Parts` (`add`) berisi **produk fisik** (mis. kardus, segel, botol, stiker).
- Ketika `create-quotation` membuat SO dari RO tersebut, baris `Parts` masuk ke `sales_order_lines` sebagai `lineType: 'product'` dengan `requiresManufacturing: false` (`repair.ts:2216-2218`).
- **Tidak ada Surat Jalan (DO)** yang diterbitkan untuk material kemasan tersebut karena stok fisiknya **sudah dipotong oleh RO saat `End Repair`** (`repair.ts:1789-1820`).
- Akibatnya:
  1. `physicalLines.length > 0` bernilai `true`.
  2. `totalDelivered` tetap `0` → `deliveryStatus` macet di `'nothing'`.
  3. `invoiceStatus` macet di `'no'`, sehingga **SO hasil Repair tidak bisa terdeteksi sebagai siap ditagih (`to_invoice`)!**
  4. Sebaliknya, pada `before_repair`, pengguna juga perlu bisa menagih SO sebelum RO masuk `under_repair`/`done`.

**Desain aman (tanpa merusak SO fisik reguler):**
- SO reguler (tidak tertaut RO) **tidak berubah sama sekali** — `computeSoDeliveryAndInvoiceStatuses` tetap menghitung `physicalLines` dari DO gudang seperti biasa.
- Untuk baris yang memiliki penanda asal Repair (`isRepairFulfilledLine`, mis. dari `sales_order_lines.source_repair_order_id IS NOT NULL` atau `repair_orders.quotation_so_id`):
  1. Baris tersebut **tidak masuk antrean DO gudang** (stok fisik dipotong oleh RO saat `End Repair`, bukan DO).
  2. Pada **`after_repair`**: saat RO menyelesaikan `End Repair` (masuk `to_be_invoiced`), server memperbarui `qty_delivered = qty_ordered` pada baris SO terkait RO tersebut lalu memanggil `syncSalesOrderDeliveryAndInvoiceStatuses(tx, ro.quotationSoId)` sehingga `deliveryStatus = 'full'` dan `invoiceStatus = 'to_invoice'`.
  3. Pada **`before_repair`**: baris SO Repair tetap boleh ditagih sebelum `End Repair` (memperlakukan `invoiceStatus = 'to_invoice'` meski `totalDelivered = 0`, atau menandai `qty_delivered` tidak menjadi penghambat invoice pada SO Repair).
  4. Ketika **Invoice SO** selesai dibuat/diposting, callback sync yang sama memperbarui status RO dari `to_be_invoiced` → `done`.

### C. Jaminan Harga Garansi

- Helper `computeRepairLinePrice(unitPrice, isUnderWarranty)` (`repair.ts:68-73`) **tetap wajib dipakai di sisi server** untuk kedua jenis baris (`Parts` maupun `Operations`), sehingga walaupun UI mengirim harga > 0 pada kondisi garansi, nilai yang tersimpan dan masuk ke SO/Invoice tetap **`0`**.

---

## 5. Pajak (`tax_configurations`) & Pricelist

### A. Pajak — Pakai Ulang Tabel yang Sudah Ada

ERP sudah memiliki tabel `tax_configurations` (`src/db/schema.ts:1509-1523`) dengan kolom:
- `company_id`, `code`, `name`, `tax_scope` (`'sales' | 'purchase'`), `rate` (`numeric(5,2)`), `tax_account_id`, `is_active`
- `price_include` (`boolean DEFAULT false`, ditambahkan di `src/db/migrations/027_expense_reports.sql:23`)

Rencana pemakaian di Repair:
- Dropdown `Taxes` pada tab `Parts` dan `Operations` memuat `tax_configurations` aktif dengan `tax_scope = 'sales'` pada `company_id` aktif.
- Rumus perhitungan (server-side, dipakai ulang juga di preview UI):
  - Jika `price_include = false` (eksklusif): `untaxed = qty * unitPrice`, `tax = untaxed * rate / 100`, `total = untaxed + tax`.
  - Jika `price_include = true` (inklusif): `total = qty * unitPrice`, `untaxed = total / (1 + rate / 100)`, `tax = total - untaxed`.
  - Jika kondisi garansi aktif: `unitPrice = 0`, sehingga `untaxed = 0`, `tax = 0`, `total = 0`.
- Total header `amount_untaxed`, `amount_tax`, `amount_total` adalah penjumlahan seluruh baris `Parts` (`add` saja) + `Operations`.

### B. Pricelist — Belum Ada di ERP

Hasil audit menyeluruh pada `src/db/schema.ts` dan seluruh codebase:
- **Tidak ada tabel `pricelists`** di database.
- Kemunculan kata `pricelist` saat ini hanya berupa placeholder menu/export di `src/App.tsx:157,351` dan string statis di `src/components/odoo/OdooSalesView.tsx:95,1400-1401` (mengembalikan nama Trading/Maklon dan `'IDR'`).
- Tabel `sales_orders` (`src/db/schema.ts:582-624`) juga belum punya kolom `pricelist_id`.

Dua opsi minimal yang direkomendasikan (tanpa membangun engine aturan harga diskon bertingkat):
1. **Opsi A (Paling Ringan):** Kolom `repair_orders.pricelist_label TEXT` nullable (diisi nama pricelist dari Odoo saat impor, mis. `"Default IDR"`, `"Maklon"`, atau pilihan preset/teks di UI). Tidak menambah tabel baru.
2. **Opsi B (Master Ringkas):** Buat tabel minimal `pricelists` (`id`, `company_id`, `name`, `currency_code DEFAULT 'IDR'`, `is_active`, `external_source`, `external_id`) + FK `repair_orders.pricelist_id` (dan opsional `sales_orders.pricelist_id` nanti). Tanpa tabel aturan diskon/kuantitas dulu.

*(Pilihan A vs B dikonfirmasi pada Pertanyaan 3 di Bagian 10.)*

---

## 6. Penomoran `RO/YYYY/NNNNN`

Kondisi `getNextCompanySequence` saat ini (`src/db/companies.ts:1393-1483`):
- Format keluaran: `${prefix}/${fiscalYear}/${String(usedNum).padStart(padding, '0')}` (`companies.ts:1469,1482`).
- Jika baris `company_sequences` belum ada, fungsi otomatis membuat baris baru dengan:
  - `defaultPrefix = ${companyCode}/${docType}` (`companies.ts:1406-1411`)
  - `padding = 4` (`companies.ts:1464`)
- Pemanggilan saat ini di `src/server/repair.ts:1097,1221` memakai `docType = 'REP'`, sehingga menghasilkan `SHI/REP/2026/0001`.

Cara beralih ke `RO/YYYY/NNNNN` **tanpa bentrok dengan nomor `REP` lama**:
1. Gunakan `docType = 'RO'` (biarkan baris `docType = 'REP'` lama dan seluruh `repair_orders.repair_number` eksisting tetap utuh di DB).
2. Di migrasi `029_repair_odoo_parity.sql`, seed baris `company_sequences` untuk setiap perusahaan dengan:
   - `doc_type = 'RO'`
   - `prefix = 'RO'` (menghasilkan `RO/2026/00001`) **atau** `${companyCode}/RO` (menghasilkan `SHI/RO/2026/00001` — lihat Pertanyaan 2)
   - `padding = 5`
   - `next_number = 1` (atau `max(imported_seq) + 1` setelah migrasi 59 RO Odoo selesai).
3. Tambahkan fallback default di `getNextCompanySequence` (`companies.ts:1406-1411,1464`) khusus untuk `docType === 'RO'` (jika suatu perusahaan baru dibuat di tahun fiskal baru dan belum punya baris `RO`) agar default `prefix` dan `padding = 5` tetap konsisten.
4. **Catatan Multi-Perusahaan:** Jika lebih dari 1 perusahaan memakai prefix persis `RO` tanpa kode perusahaan (`RO/2026/00001`), pastikan indeks unik `repair_number` bersifat **per `company_id`** (bukan global), dan saat memindahkan/impor 59 RO dari Odoo, periksa apakah 59 RO tersebut semuanya milik satu perusahaan (mis. SHI) atau tersebar ke beberapa perusahaan.

---

## 7. Kesiapan Migrasi Data Odoo (59 Repair Orders)

Referensi pola yang sudah disepakati pada `docs/expenses-migration-plan.md`:
- Gunakan `external_source` konsisten (mis. `'odoo_prod'`) dan `external_id` unik (ID numerik Odoo sebagai teks).
- Buat **unique index parsial** `(company_id, external_source, external_id)` pada tabel baru (`repair_order_operations`, dan jika dipilih `pricelists`). `repair_orders` dan `repair_order_lines` sudah memiliki kolom `external_source` dan `external_id` (`028_repair.sql:97-98,174-175`).
- **Nomor & tanggal historis:** saat impor historis, `repair_number` asli Odoo (`RO/2026/00017`, dll.) **dipertahankan** langsung, termasuk `created_at`, `scheduled_date`, `started_at`, `completed_at`, dan `cancelled_at`. Setelah batch 59 RO selesai, sinkronkan `company_sequences.next_number` untuk `(company_id, 'RO', fiscal_year)` ke `MAX(nomor_urut) + 1`.
- **Mode impor aman:** sama seperti modul Expenses (`docs/expenses-migration-plan.md:5`), helper impor historis **tidak memotong stok ulang** untuk RO historis yang stok awalnya sudah masuk lewat cutover stok awal.
- **Dokumentasi:** karena ruang lingkup Repair cukup berbeda dari Expenses (tidak menyentuh `hr.employee`/`coa` beban), disarankan membuat dokumen khusus **`docs/repair-migration-plan.md`** (atau menambahkan adendum singkat di `docs/expenses-migration-plan.md` jika ingin satu arsip migrasi Odoo). Pemetaan field Odoo siap ditambahkan setelah desain data migrasi `029` dikunci.

---

## 8. Keputusan Lama yang Tetap Dipertahankan

Seluruh keputusan pemilik dari tahap sebelumnya **tidak diubah**:
1. **Stok atomik satu kali saat `End Repair`:** baris `add`/`remove`/`recycle` memotong/menambah `stock_lots` dan `stock_moves` dalam satu transaksi DB atomik saat transisi `under_repair →` selesai (baik langsung `done` maupun `to_be_invoiced`). **Tidak ada potong ganda** saat `confirmed` maupun saat `to_be_invoiced → done`. Lokasi `removed_parts` & `recycle` tetap berstatus non-jual/karantina.
2. **QC pasca-perbaikan opsional:** tetap dikendalikan lewat Pengaturan Repair (`SettingsSaveProvider`), default **nonaktif** (`repairRequireQc = false`).
3. **Tanpa jurnal baru untuk biaya garansi:** perbaikan dalam garansi tetap memakai harga jual `0` tanpa membuat sistem akuntansi/jurnal baru di luar alur SO → Invoice yang sudah ada.
4. **Pembatasan perusahaan fisik:** aksi gudang fisik (`confirm`, `start`, `end`) tetap dibatasi hanya untuk perusahaan manufaktur (`manufacturer_maklon`).

---

## 9. Rencana Implementasi Bertahap & Risiko

### Tahap Implementasi (Setelah Konfirmasi)
1. **Langkah 1 — Database & Migrasi (`029_repair_odoo_parity.sql` + `src/db/schema.ts`):**
   - Tambah kolom baru di `repair_orders` dan `repair_order_lines`.
   - Buat tabel `repair_order_operations` (jika Opsi 1 disetujui) + RLS + indeks unik `(company_id, external_source, external_id)`.
   - Opsional tabel `pricelists` minimal (sesuai keputusan).
   - Tambah penanda asal Repair pada `sales_order_lines` (atau `sales_orders`).
   - Perbarui CHECK constraint state (migrasi `draft` → `quotation`, tambah `to_be_invoiced`).
   - Seed `company_sequences` `doc_type = 'RO'` (`padding = 5`).
2. **Langkah 2 — Server & Logika Inti (`src/server/repair.ts`, `src/db/step6.ts`, `src/db/companies.ts`):**
   - Perbarui default `getNextCompanySequence` untuk `docType === 'RO'` dan ganti `'REP'` → `'RO'` pada pembuatan RO baru.
   - Tambah perhitungan pajak (`tax_configurations` + `price_include`), simpan subtotal & total header di server, paksa harga `0` saat dalam garansi.
   - Perbarui state machine sesuai `invoice_method` (`none` / `before_repair` / `after_repair`) & transisi `to_be_invoiced → done`.
   - Perbarui `POST /:id/create-quotation` agar menyalin `Parts (add)` + `Operations` + pajak + `quotation_notes`, serta melindungi status SO di `computeSoDeliveryAndInvoiceStatuses`.
   - Tambah tracking chatter `rep.msg.inventoryMove` saat `End Repair` membuat `stock_moves`.
3. **Langkah 3 — UI (`OdooRepairFormSheet.tsx`, `OdooRepairView.tsx`, `OdooRepairChatter.tsx`, `repairTypes.ts`):**
   - Perbarui status bar (`Quotation › Confirmed › Under Repair › To be Invoiced › Repaired`), sembunyikan `To be Invoiced` jika `invoice_method = 'none'` atau garansi penuh bila diinginkan.
   - Lengkapi field header (Repair Description, Delivery Address, Invoicing Address, Sale Order, Return, Company, Warranty Expiration date, Invoice Method, Pricelist).
   - Lengkapi kolom tab `Parts`, tambah tab `Operations` dan tab `Quotation Notes`, ubah label `Repair Notes`.
   - Ganti footer estimasi dengan blok `Untaxed` / `Taxes` / `Total`.
   - Rapikan tombol bar atas menjadi dropdown `Print`, dropdown `Action`, dan tombol `Cancel Repair`.
   - Tambah renderer `rep.msg.inventoryMove` & label state baru di `OdooRepairChatter.tsx`.
4. **Langkah 4 — PDF, i18n & Verifikasi:**
   - Perbarui `buildRepairOrderPayload` (`src/lib/pdfDocuments.ts:2614`) agar memuat `Operations`, `Warranty Expiration`, `Invoice Method`, `Untaxed/Taxes/Total`, dan label status baru.
   - Lengkapi key `id`/`en` di `src/lib/i18n.tsx` (`check:i18n` wajib 0 error).
   - Perbarui `verify_repair.ts`, `verify_repair_ui.ts`, dan tambah **tes regresi SO fisik** untuk memastikan `computeSoDeliveryAndInvoiceStatuses` tidak berubah untuk SO manufaktur/trading reguler tanpa Repair.

### Risiko Utama & Mitigasi
| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Regresi `computeSoDeliveryAndInvoiceStatuses` | SO fisik reguler salah status `delivery_status`/`invoice_status` | Isolasi penuh dengan flag asal Repair; wajib jalankan tes regresi SO fisik + Repair (`none`, `before_repair`, `after_repair`, campuran). |
| Mutasi stok ganda / hilang saat ada `to_be_invoiced` | Stok lot rusak | Mutasi stok **hanya** dipicu sekali di `POST /:id/end` dengan kunci baris `FOR UPDATE` dan cek `stock_move_id IS NULL`. |
| Bentrok nomor `RO/YYYY/NNNNN` antar perusahaan | Duplicate key atau urutan salah | Unique constraint `(company_id, repair_number)` dan pastikan aturan prefix sebelum migrasi 59 RO. |
| Salah hitung PPN inklusif vs eksklusif | Selisih Rp dengan faktur Odoo | Gunakan 1 fungsi bersama server-side yang menghormati `tax_configurations.price_include`, dan uji dengan skenario 11% eksklusif & inklusif. |

---

## 10. Pertanyaan Keputusan untuk Pemilik (Mohon Dikonfirmasi Sebelum Langkah 1)

1. **Struktur Tab `Operations`:** Apakah setuju memakai **tabel baru `repair_order_operations`** (bersih, tidak bercampur dengan logika stok `repair_order_lines`, 1:1 dengan Odoo), atau tetap menggabungkan ke `repair_order_lines` dengan `line_type = 'operation'`?
2. **Format Prefix Nomor RO:** Apakah memakai **`RO/YYYY/NNNNN`** persis tanpa kode perusahaan (mis. `RO/2026/00001`, unik per perusahaan), atau **`{COMPANY}/RO/YYYY/NNNNN`** (mis. `SHI/RO/2026/00001`)?
3. **Pricelist:** Karena belum ada tabel `pricelists` di ERP, mana yang diinginkan sekarang: **(A)** cukup field teks/preset `pricelist_label` (paling ringan, siap untuk impor Odoo), atau **(B)** buat tabel master minimal `pricelists` (`name`, `currency_code`) tanpa engine aturan diskon?
4. **Perilaku `To be Invoiced` pada `Before Repair` vs `After Repair`:**
   - Pada `After Repair` (non-garansi): RO masuk `to_be_invoiced` setelah `End Repair`, lalu otomatis `done` saat invoice SO dibuat/diposting — setuju?
   - Pada `Before Repair` (non-garansi): apakah wajib blokir tombol `Confirm`/`Start Repair` sebelum invoice SO ada (atau cukup tampilkan tombol/peringatan `To be Invoiced`)?
   - Jika kondisi garansi aktif (total = `0`): apakah langsung melewati `to_be_invoiced` ke `done`?
5. **Status Garansi (`Warranty Expiration`):** Apakah `under_warranty` boolean lama tetap disimpan sebagai fallback kompatibilitas untuk RO lama tanpa tanggal, sementara RO baru dikendalikan oleh tanggal `warranty_expiry_date`? (Untuk RO baru: dianggap garansi jika `warranty_expiry_date >= scheduled_date` atau tanggal hari ini?)
6. **Field `Return` di Header:** Apakah cukup menautkan ke `source_customer_do_id` (Surat Jalan) dan `source_reject_id` (Record Reject) yang sudah ada, atau dibutuhkan tabel Customer Return baru?
7. **Status Pengiriman SO dari Repair (`computeSoDeliveryAndInvoiceStatuses`):** Setuju bahwa baris `Parts (add)` yang disalin ke SO dari RO **tidak** membuat DO gudang lagi (karena stok dipotong oleh `End Repair`), dan `qty_delivered` pada SO Repair diset penuh otomatis saat RO selesai (`after_repair`) atau diizinkan ditagih lebih dulu (`before_repair`)?
8. **Isi Dropdown `Print` dan `Action`:**
   - `Print`: cukup **Repair Order (PDF)** atau ada cetakan kedua (mis. Quotation PDF / Label)?
   - `Action`: tombol apa saja yang dipindah ke dalam menu `Action` (mis. `Create Quotation`, `Create Invoice`, `Set to Quotation`, `Delete`)?
9. **Default Pajak & Perilaku Harga Inklusif:** Apakah ada pajak default (mis. PPN 11% eksklusif) saat menambah baris `Parts`/`Operations`, atau default kosong (0%) dan pengguna memilih dari `tax_configurations`?
10. **Kode State Internal `draft` → `quotation`:** Apakah setuju mengganti nilai DB `'draft'` menjadi `'quotation'` lewat migrasi `029` (dengan alias input `'draft'` diterima sementara di API), atau tetap menyimpan `'draft'` di DB dan hanya mengubah label UI menjadi `"Quotation"`?
