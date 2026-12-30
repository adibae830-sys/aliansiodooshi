# Audit Alur Sales Order dari Repair Order

**Tanggal:** 29 Desember 2026  
**Status:** LANGKAH 0 — Audit saja (tidak ada kode yang diubah). Menunggu konfirmasi pemilik sebelum Langkah 1.

---

## 1. Apa yang Terjadi Saat SO Bersumber Repair Dikonfirmasi & Ditampilkan di Sales

### A. Backend — `confirmSalesOrder` & `ensureAutoDraftMosForShiSo`

Saat Repair membuat Quotation (`createQuotationFromRepairInTx` di `src/server/repair.ts:991-1016`), header `sales_orders` dibuat dengan:
- `sourceRepairOrderId: ro.id`
- `soScope: companyRole === 'trading' ? 'trading_customer_so' : 'shi_maklon_service'` (`src/server/repair.ts:904`)
- `planningStatus: 'not_applicable'` (`src/server/repair.ts:1000`)
- `state: 'draft'`
- `customerOrderRef: ro.repairNumber`
- Semua baris `sales_order_lines` diset `requiresManufacturing: false` (`src/server/repair.ts:1033`)

Namun, begitu SO tersebut dikonfirmasi lewat **`confirmSalesOrder` (`src/db/erp.ts:5120-5172`)**, `sourceRepairOrderId` **tidak pernah diperiksa**:

1. **Penimpaan `planningStatus` (`src/db/erp.ts:5120-5123`):**
   ```ts
   const nextPlanningStatus =
     so.soScope === 'trading_customer_so' || ctx?.companyRole === 'trading'
       ? 'not_applicable'
       : 'ready_for_mo';
   ```
   Untuk perusahaan non-trading (PT SHI / maklon), `planningStatus` langsung ditimpa dari `'not_applicable'` menjadi **`'ready_for_mo'`**.

2. **Pemanggilan `ensureAutoDraftMosForShiSo` (`src/db/erp.ts:5163-5172`):**
   ```ts
   const isShiMaklonSo =
     mcReady && so.soScope !== 'trading_customer_so' && ctx?.companyRole !== 'trading';
   const autoDraft = isShiMaklonSo
     ? await ensureAutoDraftMosForShiSo(tx, userId, updatedSo, ctx)
     : ...;
   ```
   Di dalam `ensureAutoDraftMosForShiSo` (`src/db/erp.ts:4663-4723`) terdapat **risiko serius**:
   - Baris `mfgSoLines` difilter dengan `l.lineType === 'product' && l.requiresManufacturing && l.productId` (`src/db/erp.ts:4663-4665`).
   - Karena semua baris SO Repair diset `requiresManufacturing: false`, `mfgSoLines.length === 0`.
   - Bukannya berhenti, fungsi masuk ke cabang fallback **`else if (so.productId)`** (`src/db/erp.ts:4705-4723`) dan memasukkan `so.productId` (yang berisi `firstLine.productId`!) ke daftar `targets`.
   - Jika produk pertama di Repair Order tersebut **memiliki BoM aktif**, `confirmSalesOrder` akan **membuat draft MO otomatis** (`src/db/erp.ts:4761-4772`)! Jika tidak punya BoM aktif, SO dibiarkan berstatus `ready_for_mo`.

3. **Guard Delivery Instruction (`src/db/step6.ts:788-790`):**
   Server-side `createDeliveryInstruction` **sudah benar** menolak SO asal Repair:
   ```ts
   if (so.sourceRepairOrderId) {
     throw new Error(`SO ${so.orderNumber} berasal dari Repair Order dan tidak membuat Delivery Instruction / DO gudang.`);
   }
   ```
   Artinya backend mencegah pembuatan DI/DO gudang, tetapi UI Sales masih menampilkan tombolnya sehingga gagal saat diklik.

### B. Frontend — `OdooSalesFormSheet.tsx` & `OdooSalesView.tsx`

Hasil pencarian di seluruh `OdooSalesFormSheet.tsx` dan `OdooSalesView.tsx`: **nol referensi** ke `sourceRepairOrderId`. Akibatnya:

| Elemen UI | File:Baris | Perilaku Sekarang | Risiko |
| --- | --- | --- | --- |
| Badge scope dokumen | `OdooSalesFormSheet.tsx:1716-1726` | Menampilkan `sales.form.scopeMaklon` (`Maklon`) atau `scopeTrading` | User mengira ini pesanan produksi maklon biasa |
| Badge status perencanaan | `OdooSalesFormSheet.tsx:1727-1747` | Menampilkan `sales.form.planReadyMo` (`Ready for MO`) karena `planningStatus` tertimpa | Menyesatkan tim produksi |
| Tombol **Create MO / Schedule Batch** | `OdooSalesFormSheet.tsx:1318-1342` | Tampil bila `!isTradingRole && onCreateMoFromSo && ['confirmed','locked','in_production'].includes(selectedSo.state) && totalRemainingForMo > 0.001` | Bisa memicu pembuatan MO untuk SO Repair |
| Tombol **Delivery Instruction & Internal DO** | `OdooSalesFormSheet.tsx:1344-1353` | Tampil bila `!isTradingRole && onOpenDelivery` | Muncul tetapi pasti gagal karena ditolak backend (`step6.ts:788`) |
| Smart button **Delivery** | `OdooSalesFormSheet.tsx:1610-1644` | Tampil bila `hasDeliveryOrder` bernilai true | Tidak relevan untuk SO Repair |

### C. Perilaku yang Diusulkan

Untuk SO dengan `sourceRepairOrderId != null`:
1. **Backend (`src/db/erp.ts`):**
   - Pada `confirmSalesOrder`, jika `so.sourceRepairOrderId` terisi:
     - `nextPlanningStatus = 'not_applicable'` (tidak pernah `'ready_for_mo'`).
     - `isShiMaklonSo = false` (jangan panggil `ensureAutoDraftMosForShiSo`).
   - Tambah guard defensif di awal `ensureAutoDraftMosForShiSo` (`src/db/erp.ts:4638`): bila `so.sourceRepairOrderId` terisi, langsung return kosong.
   - Tambah guard defensif di endpoint manual pembuatan MO dari SO (jika ada jalur selain `ensureAutoDraftMosForShiSo`) agar menolak SO dengan `sourceRepairOrderId`.
2. **Frontend (`OdooSalesFormSheet.tsx` & `App.tsx`):**
   - Tampilkan badge **`"Dari Repair RO/…"`** (menggantikan badge `Maklon` atau di sampingnya) yang dapat diklik untuk membuka form Repair Order terkait (`onJumpToRepairOrder?.(selectedSo.sourceRepairOrderId)`).
   - Sembunyikan badge `planningStatus` (`Ready for MO` / `Partial MO` / `MO Created`).
   - Sembunyikan tombol **Create MO / Schedule Batch**, **Delivery Instruction & Internal DO**, serta smart button **Delivery** (termasuk **Customer DO** untuk perusahaan trading).
   - Di daftar `OdooSalesView.tsx`, tampilkan indikator kecil asal Repair (mis. tag/label `RO/…` atau ikon) bila `so.sourceRepairOrderId` terisi, agar mudah dibedakan dari SO maklon/reguler.

---

## 2. Auto-Confirm SO Saat `Create Invoice` vs Quotation Tersembunyi

### Perilaku Sekarang
- `POST /api/repair/:id/create-invoice` (`src/server/repair.ts:4096-4263`):
  - Jika `ro.quotationSoId` kosong, otomatis memanggil `createQuotationFromRepairInTx` (`src/server/repair.ts:4128`).
  - **Tidak** mengonfirmasi SO — SO tetap di `state: 'draft'`.
  - Membuat `invoices` (`state: 'draft'`, `salesOrderId: soId`) dan `invoice_lines` (`soLineId: sl.id`).
  - Mengembalikan `{ repairOrder: activeRo, invoice: inv }` (`src/server/repair.ts:4255`).

### Perbandingan Dua Opsi

| Aspek | Opsi A: Auto-confirm internal (`state: 'confirmed'`, `planningStatus: 'not_applicable'`) saat `Create Invoice` | Opsi B: Tetap `state: 'draft'` (quotation tersembunyi) |
| --- | --- | --- |
| Konsistensi status akuntansi | Konsisten: SO sudah punya tagihan sehingga berstatus Order (`confirmed`), bukan `draft` quotation | Aneh: ada Invoice yang ditautkan ke SO yang masih `draft` |
| Risiko klik manual `Confirm` di Sales | Tidak ada (SO sudah `confirmed`, tidak pernah memicu `ready_for_mo` atau auto-draft MO) | Tetap ada jika user menemukan SO di daftar Quotations (sebelum guard backend aktif) |
| Dampak `computeSoDeliveryAndInvoiceStatuses` (`src/db/step6.ts:215-270`) | Aman. `regularPhysicalLines` kosong → `hasRepairOnly = true`. Ketika `invoiceStatus === 'invoiced'`, `nextState` tetap menjadi `'invoiced_unlocked'` (atau `'invoiced'` bila terkunci). | Sama saat invoice diposting (`nextState` langsung lompat dari `'draft'` ke `'invoiced_unlocked'`). |
| Dampak hook invoice → RO `done` (`src/db/step6.ts:2942-3005`) | Aman. Hook hanya mengecek `repairOrders.quotationSoId = posted.salesOrderId`, `state = 'to_be_invoiced'`, dan `isRepairOrderFullyInvoiced(soLineRowsForRo, ro.id)`. Tidak bergantung pada `so.state === 'draft'`. | Sama. |
| Tampilan di menu Sales | Muncul di Orders dengan badge `"Dari Repair RO/…"`, atau bisa difilter tersembunyi via toggle filter | Muncul di Quotations (lebih membingungkan jika sudah terbit invoice) |

### Rekomendasi
**Pilih Opsi A (auto-confirm internal)** pada `POST /api/repair/:id/create-invoice`:
- Ketika `create-invoice` membuat SO baru (atau mendapati SO masih `draft`), langsung update `sales_orders` ke `state: 'confirmed'`, `planningStatus: 'not_applicable'` di dalam transaksi yang sama — **tanpa** memanggil `ensureAutoDraftMosForShiSo` dan **tanpa** mengarahkan pengguna ke layar Quotation.
- Untuk `POST /api/repair/:id/create-quotation`, SO boleh tetap `draft` (karena memang penawaran untuk disetujui pelanggan), dan saat dikonfirmasi manual nanti tetap aman karena guard `sourceRepairOrderId` di `confirmSalesOrder`.
- Perlu diperhatikan: cek `invoiceStatus` di `computeSoDeliveryAndInvoiceStatuses` baris `252-255`:
  ```ts
  : !hasRepairOnly && totalDelivered <= 0.001
    ? 'no'
    : hasRepairOnly && totalDelivered <= 0.001
      ? 'no'
      : 'to_invoice';
  ```
  Untuk `invoiceMethod === 'before_repair'`, `createQuotationFromRepairInTx` (`line 1009`) mengeset `invoiceStatus: 'to_invoice'`, tetapi `syncSalesOrderDeliveryAndInvoiceStatuses(tx, so.id)` (`line 1048`) langsung memanggil ulang `computeSoDeliveryAndInvoiceStatuses`. Pastikan `allowInvoiceBeforeDelivery` diset `true` untuk baris RO dengan `invoiceMethod === 'before_repair'` (atau saat `ro.state === 'to_be_invoiced'`), agar `invoiceStatus` tidak tertimpa balik ke `'no'` sebelum invoice dibuat. (Hal ini layak dicek/dirapikan sekaligus di Langkah 1.)

---

## 3. Alur UI Repair Setelah `Create Invoice`

### Kondisi Sekarang
- Di `OdooRepairView.tsx:221-226`:
  ```ts
  await apiRequest(`/api/repair/${selectedDetail.id}/${pathMap[action]}`, getTokenRef.current, {
    method: 'POST',
  });
  onToastRef.current('ok', tRef.current(`repair.toast.action_${action}`));
  await Promise.all([loadList(), loadDetail(selectedDetail.id)]);
  ```
  Response `{ repairOrder, invoice }` dari `POST /api/repair/:id/create-invoice` **diabaikan**.
- Di `OdooRepairFormSheet.tsx:949-959`, smart button **Invoices** saat ini hanya membuka modal daftar (`setShowInvoicesModal(true)`), tidak langsung membuka form invoice di modul Akuntansi.
- Di `App.tsx:5337-5354`, `OdooRepairView` sudah diberi prop `onJumpToSalesOrder`, tetapi **belum ada `onJumpToInvoice`**. Di `OdooAccountingView.tsx` juga **belum ada** prop `jumpInvoiceId` / `initialInvoiceId` (hasil grep `jumpInvoice|selectedInv|initialInvoice|onJumpToInvoice` di `App.tsx` kosong).

### Usulan Alur Setelah `Create Invoice`
1. Tambah prop `jumpInvoiceId?: number | null` (+ callback reset `onClearJumpInvoice`) pada `OdooAccountingView.tsx` agar dapat membuka langsung form draft invoice (`customer_invoices`) berdasarkan ID.
2. Tambah prop `onJumpToInvoice?: (invoiceId: number) => void` pada `OdooRepairView.tsx` dan `OdooRepairFormSheet.tsx`, dihubungkan di `App.tsx`.
3. Pada `handleWorkflowAction('create_invoice')`:
   - Tangkap response `{ repairOrder, invoice }`.
   - Reload list/detail, tampilkan toast sukses.
   - **Navigasi langsung ke draft invoice** (`onJumpToInvoice?.(res.invoice.id)`) — atau jika `onJumpToInvoice` tidak tersedia (mis. user tanpa izin accounting), tetap di Repair dan tampilkan smart button **"Invoice"** yang menautkan ke invoice tersebut.
4. Pada smart button **Invoices** di `OdooRepairFormSheet.tsx:949-959`:
   - Jika `linkedInvoices.length === 1`, klik langsung membuka invoice tersebut lewat `onJumpToInvoice`.
   - Jika `linkedInvoices.length > 1`, tetap buka modal daftar dengan tombol **Buka** di tiap baris yang memanggil `onJumpToInvoice(inv.id)`.
   - Smart button `Sales Order` tetap tersedia untuk transparansi jejak dokumen bila `linkedSoId` ada (namun jangan melompat otomatis ke Quotation saat `Create Invoice`).

---

## 4. Verifikasi: Mengapa SO dari `RO/2026/00003` Hanya Memuat 1 Baris Rp 5.000?

### Temuan di `createQuotationFromRepairInTx` (`src/server/repair.ts:860-1046`)
Logika kode **sudah memuat seluruh baris `add` Parts DAN seluruh baris `Operations`**:
1. Baris `add` (`repair_order_lines WHERE repair_order_id = ro.id AND line_type = 'add'`, `lines 860-876`): **semua dimasukkan** dengan `computeRepairLineAmounts`. Baris `remove` dan `recycle` **sengaja dikecualikan**.
2. Baris `operations` (`repair_order_operations WHERE repair_order_id = ro.id`, `lines 878-893`): **semua dimasukkan** dengan `computeRepairLineAmounts`.
3. **Garansi aktif (`underWarranty: effectiveWarranty`)**: di `computeRepairLineAmounts` (`src/server/repair.ts:164-173`), seluruh `unitPrice`, `priceSubtotal`, `priceTax`, dan `priceTotal` diset **0**.
4. **Fallback 1 baris (`src/server/repair.ts:966-986`)**: **hanya** dijalankan jika `lineDrafts.length === 0 && mainProd`. Saat fallback terpicu, kode membuat **1 baris** untuk produk utama `ro.productId` memakai `mainProd.salePrice ?? 0` dan `taxRate: 0`.
5. **Header `sales_orders` hanya mencerminkan baris pertama (`src/server/repair.ts:1001-1006`):**
   ```ts
   productId: firstLine?.productId ?? ro.productId,
   qtyOrdered: (firstLine?.qty ?? mainQty).toFixed(2),
   unitPrice: firstLine?.unitPrice ?? 0,
   totalAmount, // jumlah dari SEMUA lineDrafts
   ```
   Di daftar `OdooSalesView.tsx:2891,2911` (dan ekspor `OdooSalesView.tsx:1379-1386`), tampilan hanya membaca kolom header `so.productId`, `so.qtyOrdered`, `so.unitPrice` (sementara total memakai `so.totalAmount`).
6. **Temuan kecil pembulatan pajak (`src/server/repair.ts:937-939, 960-962` dan `4195-4198`):**
   - `taxRate: Math.round(amt.taxRate)` membulatkan tarif desimal (mis. 1,1% → 1%).
   - `sales_order_lines.subtotal` dan `invoice_lines.subtotal` menyimpan `Math.round(amt.priceTotal)` (**sudah termasuk pajak** / tax-inclusive total), sedangkan `taxAmount` menyimpan `Math.round(amt.priceTax)`.

### 4 Kemungkinan Penyebab pada `RO/2026/00003`
1. **Fallback 1 baris terpicu (paling mungkin):** tidak ada baris `add` dan tidak ada baris `operations` tersimpan di DB (atau semua baris Parts bertipe `remove`/`recycle`), sehingga hanya 1 baris produk utama dengan `salePrice = 5000` yang masuk ke SO.
2. **Klik `Create Quotation` / `Create Invoice` sebelum klik `Save`:** di `OdooRepairFormSheet.tsx:831` dan `844`, `onAction('create_quotation')` / `onAction('create_invoice')` dipanggil langsung **tanpa auto-save** perubahan form yang belum tersimpan. Baris Parts/Operations yang baru ditambahkan di UI belum ada di DB saat endpoint dijalankan.
3. **Hanya 1 baris yang benar-benar tersimpan di DB** (mis. 1 baris `add` atau 1 baris `operation` senilai Rp 5.000).
4. **Tampilan daftar Sales hanya menampilkan header `firstLine`:** jika yang dilihat user adalah tabel/kartu daftar SO (bukan tab Order Lines di form), maka SO yang punya banyak baris tetap terlihat seperti 1 produk dengan `unitPrice` baris pertama — periksa apakah `totalAmount` sebenarnya lebih dari Rp 5.000.

### Query SQL Diagnostik untuk `RO/2026/00003` (Jalankan Read-Only di DB)
```sql
SELECT r.id, r.repair_number, r.state, r.under_warranty, r.product_id, p.sale_price, r.quotation_so_id
FROM repair_orders r
LEFT JOIN products p ON p.id = r.product_id
WHERE r.repair_number = 'RO/2026/00003';

SELECT id, line_type, product_id, qty_demand, unit_price, tax_rate, tax_price_include
FROM repair_order_lines
WHERE repair_order_id = (SELECT id FROM repair_orders WHERE repair_number = 'RO/2026/00003')
ORDER BY id;

SELECT id, product_id, description, qty, unit_price, tax_rate, tax_price_include
FROM repair_order_operations
WHERE repair_order_id = (SELECT id FROM repair_orders WHERE repair_number = 'RO/2026/00003')
ORDER BY id;

SELECT so.id, so.order_number, so.state, so.planning_status, so.source_repair_order_id,
       so.product_id AS header_product_id, so.qty_ordered AS header_qty,
       so.unit_price AS header_unit_price, so.total_amount
FROM sales_orders so
WHERE so.source_repair_order_id = (SELECT id FROM repair_orders WHERE repair_number = 'RO/2026/00003');

SELECT id, line_order, product_id, source_repair_line_id, source_repair_operation_id,
       description, qty_ordered, unit_price, tax_rate, subtotal
FROM sales_order_lines
WHERE sales_order_id = (
  SELECT quotation_so_id FROM repair_orders WHERE repair_number = 'RO/2026/00003'
)
ORDER BY line_order;
```

### Contoh Perhitungan Kerja (`computeRepairLineAmounts`, `src/server/repair.ts:146-211`)

**Kasus A — Non-garansi dengan 2 Part `add` + 1 `Operation` + 1 Part `remove`:**

| Sumber Baris | Masuk SO? | Qty | Harga Satuan | PPN | Mode | `priceSubtotal` | `priceTax` | `priceTotal` (disimpan di `subtotal`) |
| --- | --- | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| Part `add` #1 (Seal) | Ya | 2 | 10.000 | 11% | Eksklusif | 20.000 | 2.200 | **22.200** |
| Part `add` #2 (Filter) | Ya | 1 | 111.000 | 11% | Inklusif | 100.000 | 11.000 | **111.000** |
| Operation (Jasa Servis) | Ya | 1 | 50.000 | 0% | - | 50.000 | 0 | **50.000** |
| Part `remove` (Part Lama) | **Tidak** | 1 | 10.000 | 0% | - | - | - | - |
| **Total `sales_orders.total_amount`** | | | | | | **170.000** | **13.200** | **183.200** |

*Catatan:* `sales_orders.product_id` = Seal, `sales_orders.qty_ordered` = `2.00`, `sales_orders.unit_price` = `10000`, sedangkan `sales_orders.total_amount` = **`183200`**.

**Kasus B — Garansi Aktif (`effectiveWarranty = true`):**
Seluruh baris `add` dan `operations` tetap masuk ke `sales_order_lines` untuk jejak audit, tetapi `unitPrice = 0`, `priceSubtotal = 0`, `priceTax = 0`, `priceTotal = 0` → `total_amount = 0`.

**Kasus C — Fallback (0 baris `add`, 0 baris `operations`, `mainProd.salePrice = 5000`, qty = 1):**
Masuk 1 baris produk utama: `unitPrice = 5000`, `taxRate = 0`, `taxAmount = 0`, `subtotal = 5000` → `total_amount = 5000`.

---

## 5. Daftar Tes Regresi Wajib & Titik yang Butuh PostgreSQL Nyata

### Tes Statis / Unit / Fungsi Murni (bisa dijalankan tanpa DB)
1. **`verify_repair.ts`:**
   - Kalkulasi `createQuotationFromRepairInTx` (cek dengan mock/fungsi ekstraksi): 2 `add` + 1 `operation` + 1 `remove`/`recycle` menghasilkan tepat 3 baris (bukan 1, `remove`/`recycle` dikecualikan), pajak eksklusif & inklusif akurat, garansi menghasilkan 0.
   - Kasus fallback 0 `add` & 0 `op` menghasilkan 1 baris dari `mainProd.salePrice`.
   - `computeSoDeliveryAndInvoiceStatuses` dengan `hasRepairOnly: true`:
     - `allowInvoiceBeforeDelivery: true` (metode `before_repair`) → `invoiceStatus = 'to_invoice'`.
     - `qtyInvoiced >= qtyOrdered` → `invoiceStatus = 'invoiced'`, `nextState = 'invoiced_unlocked'`.
   - Guard `confirmSalesOrder` / `ensureAutoDraftMosForShiSo`: jika `sourceRepairOrderId` terisi → `planningStatus === 'not_applicable'` dan 0 MO dibuat.
2. **`verify_repair_ui.ts`:**
   - `OdooSalesFormSheet.tsx`: SO dengan `sourceRepairOrderId` menampilkan badge `"Dari Repair RO/…"`, menyembunyikan `Create MO / Schedule Batch`, menyembunyikan `Delivery Instruction & Internal DO`, menyembunyikan smart Delivery, dan menyembunyikan badge `Ready for MO`.
   - `OdooSalesFormSheet.tsx`: SO reguler / maklon (`sourceRepairOrderId == null`) **tetap** menampilkan seluruh tombol & badge seperti semula (tidak regresi).
   - `OdooRepairFormSheet.tsx` & `OdooRepairView.tsx`: tombol `Create Quotation` / `Create Invoice` memperingatkan atau auto-save jika ada perubahan belum disimpan (sesuai keputusan pemilik); response `create_invoice` meneruskan `invoice.id` ke `onJumpToInvoice`; smart button `Invoices` menautkan ke invoice draft.
3. **Pemeriksaan standar:** `tsc --noEmit`, `check:i18n`, `npm run build` (rebuild `api/_server.cjs`).

### Titik yang Wajib Dites di PostgreSQL Nyata (Staging)
1. Konfirmasi manual SO asal Repair yang produk pertamanya **memiliki BoM aktif**: pastikan `planning_status` tetap `'not_applicable'`, **0 baris baru** di `manufacturing_orders`, dan tombol MO/DI tidak tampil.
2. End-to-end `RO → Save (2 add + 1 op + 1 remove) → Create Invoice`:
   - `sales_orders.state` langsung `'confirmed'` (bila Opsi A dipilih), `planning_status = 'not_applicable'`.
   - `sales_order_lines` berisi tepat 3 baris dengan harga & pajak benar.
   - `invoices` + `invoice_lines` draft terbuat dan UI langsung membuka draft invoice tersebut.
3. Posting invoice → verifikasi `recomputeSoInvoicedAndSyncStatus` memindahkan SO ke `'invoiced_unlocked'` dan hook `repair_invoiced_done` memindahkan RO dari `'to_be_invoiced'` ke `'done'`.
4. Kasus garansi aktif: RO garansi → Quotation/Invoice bernilai Rp 0 tanpa gagal validasi jurnal/invoice.
5. Kasus `invoiceMethod === 'before_repair'`: cek `invoice_status` di DB setelah `syncSalesOrderDeliveryAndInvoiceStatuses`.
6. Kasus klik `Create Invoice` setelah menambah Parts/Operations tanpa klik `Save` lebih dulu.
7. Verifikasi data `RO/2026/00003` dengan query diagnostik di Bagian 4.

---

## 6. Pertanyaan Keputusan untuk Pemilik

Mohon konfirmasi sebelum kami mulai Langkah 1 (perubahan kode):

1. **Auto-confirm SO pada `Create Invoice`:** Setuju menggunakan **Opsi A** (saat `Create Invoice`, SO otomatis `state: 'confirmed'` dengan `planningStatus: 'not_applicable'`, tanpa memicu MO/DI)? Atau ingin SO tetap `draft` (Opsi B)?
2. **Perilaku tombol `Create Quotation` / `Create Invoice` saat form kotor (ada edit belum di-Save):** Apakah sebaiknya **auto-save** form dulu sebelum memanggil endpoint, atau **blokir dengan pesan** "Simpan perubahan terlebih dahulu"?
3. **Navigasi setelah `Create Invoice`:** Apakah langsung membuka halaman form draft Invoice di Akuntansi (`onJumpToInvoice`), atau tetap berada di form Repair dengan smart button **"Invoice"** yang bisa diklik?
4. **Pembulatan `taxRate` di `sales_order_lines` / `invoice_lines`:** Apakah tarif pajak desimal (seperti PPN 1,1% / PMK khusus) pernah dipakai? Jika iya, perlu dicatat di fase terpisah karena `Math.round(amt.taxRate)` saat ini membulatkan ke bilangan bulat.
5. **Hasil query `RO/2026/00003`:** Jika berkenan, jalankan query diagnostik Bagian 4 pada DB Anda dan bagikan hasilnya agar kami bisa memastikan apakah kasus `RO/2026/00003` disebabkan fallback, belum di-Save, atau tampilan header di daftar Sales.
6. **Sembunyikan SO asal Repair di daftar Sales default atau tetap tampil?** Tetap tampil dengan badge `"Dari Repair RO/…"` (disarankan agar mudah diaudit), atau disembunyikan lewat filter default?
