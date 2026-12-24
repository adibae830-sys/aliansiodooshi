# Audit i18n — Teks Bahasa Indonesia Hardcode (`src/**/*.tsx`)

Terakhir diperbarui: `2026-12-24T01:00:08.063Z`
Perintah cek ulang: `npx tsx scripts/find-hardcoded-text.ts --write-report`

## Ringkasan

- Total file `.tsx` dipindai: **55**
- File dengan teks Indonesia di luar `t()` / `tm()`: **32**
- Total temuan: **885**

## Jumlah Temuan per File

| File | Jumlah | Status Tahap |
|---|---:|---|
| `src/App.tsx` | 371 | Tahap 1 (Umum) |
| `src/components/odoo/OdooSettingsView.tsx` | 151 | Tahap 1 (Umum) |
| `src/components/ErpModals.tsx` | 60 | Tahap 1 (Umum) |
| `src/components/odoo/DocumentPrintTemplatesPanel.tsx` | 39 | Tahap 1 (Umum) |
| `src/components/InventoryModule.tsx` | 26 | Tahap 5 (Inventory/QC/SF) |
| `src/components/OverviewModule.tsx` | 24 | Legacy (tidak diimpor App.tsx) |
| `src/components/ManufacturingModule.tsx` | 21 | Tahap 4 (Manufacturing) |
| `src/components/ShiLoginScreen.tsx` | 20 | Tahap 1 (Umum) |
| `src/components/ProcurementModule.tsx` | 19 | Legacy (tidak diimpor App.tsx) |
| `src/components/SalesModule.tsx` | 18 | Tahap 2 (Sales) |
| `src/components/odoo/OdooAccountingView.tsx` | 17 | Tahap 6 (Accounting/Contacts/Users) |
| `src/components/odoo/OdooChartOfAccountsView.tsx` | 17 | Tahap 6 (Accounting/Contacts/Users) |
| `src/context/AuthContext.tsx` | 15 | Legacy (tidak diimpor App.tsx) |
| `src/components/ShiPendingApprovalScreen.tsx` | 14 | Tahap 1 (Umum) |
| `src/components/AccountingModule.tsx` | 12 | Tahap 6 (Accounting/Contacts/Users) |
| `src/components/odoo/OdooExecutiveDashboard.tsx` | 10 | Tahap 1 (Umum) |
| `src/components/odoo/ManufacturingSubViews.tsx` | 9 | Tahap 4 (Manufacturing) |
| `src/components/PartnersModule.tsx` | 6 | Tahap 6 (Accounting/Contacts/Users) |
| `src/components/odoo/UserAccessManagementPanel.tsx` | 6 | Tahap 6 (Accounting/Contacts/Users) |
| `src/components/BomModule.tsx` | 5 | Tahap 4 (Manufacturing) |
| `src/components/odoo/OdooPurchaseFormSheet.tsx` | 4 | Tahap 3 (Purchase) |
| `src/components/odoo/OdooSalesFormSheet.tsx` | 4 | Tahap 2 (Sales) |
| `src/components/odoo/ManufacturingOrderDetailView.tsx` | 3 | Tahap 4 (Manufacturing) |
| `src/components/odoo/DocumentPdfActionGroup.tsx` | 2 | Tahap 1 (Umum) |
| `src/components/odoo/OdooInventoryView.tsx` | 2 | Tahap 5 (Inventory/QC/SF) |
| `src/components/odoo/OdooPurchaseView.tsx` | 2 | Tahap 3 (Purchase) |
| `src/components/odoo/OdooQualityView.tsx` | 2 | Tahap 5 (Inventory/QC/SF) |
| `src/components/odoo/OdooStep6DeliveryPanel.tsx` | 2 | Tahap 5 (Inventory/QC/SF) |
| `src/components/odoo/OdooAppSwitcher.tsx` | 1 | Tahap 1 (Umum) |
| `src/components/odoo/OdooManufacturingView.tsx` | 1 | Tahap 4 (Manufacturing) |
| `src/components/odoo/OdooProductFormSheet.tsx` | 1 | Tahap 5 (Inventory/QC/SF) |
| `src/components/odoo/OdooSalesView.tsx` | 1 | Tahap 2 (Sales) |

## Pengecualian & Catatan i18n

### Pengecualian Umum
- `src/lib/i18n.tsx`: kamus terjemahan `{ id, en }`.
- `src/components/ui/OrbitLoadingPillDemo.tsx`: komponen demo internal.
- Data pengguna (nama produk, vendor, pelanggan, nomor dokumen, nomor lot, catatan, nama BoM, nama perusahaan) dan nama merek (`PT Sumber Herbal Indonesia`, `PT. Sentra Herbal Internasional`, `TRD`, `SHI`, `CPOBAB`, `BPOM`, `Odoo`, dll.) tidak diterjemahkan.

### Catatan Tahap 2 (Sales)
- `src/components/odoo/OdooSalesView.tsx` (L3309): false positive pemindai akibat teks template literal sebelum komentar/kode DOM (`document.body.appendChild...`).
- `src/components/odoo/OdooSalesFormSheet.tsx` (L316, L323, L421, L452): nilai default DB (`'Penjualan'`, `'Secepatnya, dengan pesanan yang tertunda'`).

### Pengecualian Tahap 3 (Purchase)
- `OdooPurchaseExportModal.tsx`: sudah tidak ada (dikonsolidasikan ke `OdooExportDialog.tsx`, 0 temuan).
- `src/components/ProcurementModule.tsx` (19 temuan): legacy dead code, tidak diimpor di `src/App.tsx`.
- `src/components/odoo/OdooPurchaseChatter.tsx`: 0 temuan; `ACTIVITY_TYPES` (`'To Do'`, `'Call'`, `'Email'`, `'Follow Up'`, `'Vendor Review'`, `'Meeting'`, L48) dipertahankan untuk konsistensi DB.
- `src/components/odoo/OdooPurchaseFormSheet.tsx` (4 temuan skrip — nilai default DB, 0 temuan UI): L170 `'Gudang PT Sentra Herbal Internasional (WH-SHI/RM)'`, L250 `'EXW - Pabrik / Gudang Supplier'`, L586/L642 `'Jasa Maklon Produk Jadi'` (L626 `'Jasa Maklon'`, L230/L294/L308/L376/L682 `'Item PO'`), L249/L1939–L1941 `paymentTerm` values (`'Langsung'`, `'14 Hari'`, `'30 Hari'`), L213/L284/L339/L736/L1151/L1867/L1874 `'WH-SHI/RM'`.
- `src/components/odoo/OdooPurchaseView.tsx` (2 temuan skrip — nilai default DB, 0 temuan UI): L3646/L3649 `'WH-SHI/RM'` & `'Gudang PT Sentra Herbal Internasional'`, L3815 `'Vendor sudah dihubungi Purchasing'`.

### Pengecualian Tahap 4 (Manufacturing)
- **0 temuan UI** di seluruh 4 file aktif Manufacturing (`OdooProductBomSubView.tsx`: 0, `OdooManufacturingView.tsx`: 1 non-UI, `ManufacturingOrderDetailView.tsx`: 3 non-UI, `ManufacturingSubViews.tsx`: 9 pada konstanta tak terpakai).
- `src/components/ManufacturingModule.tsx` (21 temuan): legacy dead code, tidak direferensikan di aplikasi aktif.
- `src/components/BomModule.tsx` (5 temuan): legacy dead code, tidak direferensikan di aplikasi aktif.
- `src/components/odoo/OdooProductBomSubView.tsx` (0 temuan skrip): nilai default/opsi yang disimpan ke DB (`dosageForm`: `'Kapsul'`, `'Sirup'`, `'Teh Celup'`, `'Serbuk Instan'`, `'Minyak Balur'`; `bpomStatus`: `'Draft R&D'`, `'Uji Stabilitas'`, `'Terdaftar'`) dipertahankan apa adanya.
- `src/components/odoo/OdooManufacturingView.tsx` (1 temuan skrip — nilai default DB, 0 temuan UI): L2760 `'Penimbangan & Ekstraksi Herbal'` (serta teks preset operasi routing lain yang disimpan ke DB: `'Sesuai CPOBAB Ruang Kelas E'`, `'Filling & Kemas Primer'`, `'In-process check berat/segel'`, `'Release Uji Lab QC & COA'`, `'Uji mikrobiologi & kadar air'`, `'Mixing & Ekstraksi'`).
- `src/components/odoo/ManufacturingOrderDetailView.tsx` (3 temuan skrip — nilai default DB, 0 temuan UI):
  - L1868: `` `Limbah / scrap produksi batch ${selectedMo.moNumber}` `` (catatan default yang disimpan ke DB saat membuka form scrap).
  - L3334: `'Dibatalkan pada tahap Draft'` (alasan batal yang disimpan ke DB).
  - L3478: `'Dibatalkan sebelum picking komponen'` (alasan batal yang disimpan ke DB).
  - Fallback nama perusahaan `'PT. Sentra Herbal Internasional'` (L5347) dipertahankan sebagai nama badan hukum.
- `src/components/odoo/ManufacturingSubViews.tsx` (9 temuan skrip — konstanta ekspor tak terpakai, 0 temuan UI): L45–L50 `MR_STAGE_ORDER` tidak diimpor atau dirender di file mana pun di `src/`.

### Pengecualian Tahap 5 (Inventory, Quality, Shop Floor)
- **0 temuan UI** di seluruh 11 file aktif Inventory, Quality, dan Shop Floor:
  - `OdooShopFloorView.tsx`: 0 temuan.
  - `OdooProductMovesSubView.tsx`: 0 temuan.
  - `OdooComponentPickingSheet.tsx`: 0 temuan.
  - `OdooProductForecastView.tsx`: 0 temuan.
  - `OdooWarehouseQuarantineRejectView.tsx`: 0 temuan.
  - `OdooInventoryMfgOpsView.tsx`: 0 temuan.
  - `OdooInventoryReceiptsView.tsx`: 0 temuan.
  - `OdooInventoryView.tsx`: 2 temuan non-UI (nilai default DB).
  - `OdooQualityView.tsx`: 2 temuan non-UI (nilai default DB & haystack pencarian).
  - `OdooStep6DeliveryPanel.tsx`: 2 temuan non-UI (nilai default DB).
  - `OdooProductFormSheet.tsx`: 1 temuan non-UI (filter tipe akun DB).
- `src/components/InventoryModule.tsx` (26 temuan): legacy dead code, tidak diimpor di `src/App.tsx`.
- `src/components/odoo/OdooInventoryView.tsx` (2 temuan skrip — nilai default DB, 0 temuan UI):
  - L1853: `'Pembuangan stok rusak / kedaluwarsa'` (alasan default yang dikirim ke DB saat mencatat scrap).
  - L2643: `'Gudang PT Sentra Herbal Internasional'` (fallback `shippingAddress` DB saat konversi PR ke PO Trading; kode lokasi `WH-SHI/RM` juga dipertahankan).
- `src/components/odoo/OdooQualityView.tsx` (2 temuan skrip — non-UI, 0 temuan UI):
  - L333: `'Deviasi Kualitas'` (alasan default yang disimpan ke form/DB `alertForm.reason` saat membuat Quality Alert; fallback `sourceDoc` `'Internal QA'` serta `teamName`/`responsible` `'Tim QA / QC CPOBAB'` juga dipertahankan untuk konsistensi DB).
  - L370: `'Semua Produk'` (string internal haystack pencarian `filteredQcps`, tidak ditampilkan di UI, agar filter bahasa Indonesia tetap cocok).
- `src/components/odoo/OdooStep6DeliveryPanel.tsx` (2 temuan skrip — nilai default DB, 0 temuan UI):
  - L304: `'Gudang Tujuan Customer'` (nilai default DB untuk lokasi tujuan pengiriman).
  - L372: `'Alamat Customer'` (nilai default DB untuk alamat pengiriman).
- `src/components/odoo/OdooProductFormSheet.tsx` (1 temuan skrip — non-UI, 0 temuan UI):
  - L572: `a.accountType.toLowerCase().includes('biaya')` (filter internal pencocokan `accountType` dari DB, bersama `'penghasilan'`, `'pendapatan'`, `'beban'`).
  - Nilai `<option value="...">` dan default `efakturCode` yang disimpan ke DB (`'000000 - Barang'`, `'010000 - Jasa Maklon Herbal'`, `'020000 - Ekstrak & Bahan Baku'`, `'030000 - Kemasan Produk'`) dipertahankan; hanya label tampilan yang diterjemahkan lewat `inventory.productForm.efaktur0..3`.
- Kode lokasi gudang (`WH-SHI/RM`, `WH-SHI/FG`, `WH-SHI/Quarantine`, `WH-SHI/Reject`, `WH-SHI/Production`, `WH-SHI/FG-Production`, `WH-SHI/Scrap`, `WH/Stock/Factory`, `WH/Stock/Client-Consigned`, `WH/Finished-Goods`), nama merek, nomor lot, dan data pengguna dipertahankan apa adanya.

### Pengecualian Tahap 6 (Accounting, Contacts, Manajemen Akses)
- **0 temuan UI** di seluruh 4 file aktif Tahap 6:
  - `src/components/odoo/OdooContactsView.tsx`: 0 temuan.
  - `src/components/odoo/UserAccessManagementPanel.tsx`: 6 temuan non-UI (key/nilai default `department` di DB).
  - `src/components/odoo/OdooChartOfAccountsView.tsx`: 17 temuan non-UI (nilai `accountType` DB, mapping `ACCOUNT_TYPE_KEYS`, dan contoh CSV impor).
  - `src/components/odoo/OdooAccountingView.tsx`: 17 temuan non-UI (nilai default DB dan false positive template literal pemindai).
- Legacy dead code (tidak diubah, tidak diimpor aplikasi aktif):
  - `src/components/AccountingModule.tsx` (12 temuan).
  - `src/components/PartnersModule.tsx` (6 temuan).
- `src/components/odoo/UserAccessManagementPanel.tsx` (6 temuan skrip — non-UI, 0 temuan UI):
  - L136–L143: key kanonik `DEPARTMENT_LABEL_KEYS` (`'Produksi & Shop Floor'`, `'Produksi (Leader)'`, `'Gudang Fisik SHI'`, `'Keuangan & Pajak'`, `'Menunggu Penempatan'`) yang disimpan ke DB; label UI diterjemahkan melalui `access.dept.*`.
  - L431: fallback nilai DB `department` `'Menunggu Penempatan'` (dan L449 `'Operasional'`).
- `src/components/odoo/OdooChartOfAccountsView.tsx` (17 temuan skrip — non-UI, 0 temuan UI):
  - L27–L42 (`ACCOUNT_TYPES`) & L51–L63 (`ACCOUNT_TYPE_KEYS`): nilai `accountType` kanonik di DB (`'Piutang'`, `'Aset Tidak Lancar'`, `'Utang'`, `'Kewajiban Tidak Lancar'`, `'Penghasilan Tahun Berjalan'`, `'Pendapatan Lainnya'`, `'Harga Pokok Penjualan'`, `'Pengeluaran Lainnya'`, dst.) dipertahankan apa adanya; tampilan UI menggunakan `getAccountTypeLabel()` → `accounting.coa.type.*`.
  - L190: contoh CSV default pada textarea impor (`'Kode,Nama Akun,Jenis,Rekonsiliasi\n11210060,Piutang Lain-Lain,Piutang,Ya\n61700010,Beban R&D Formula Herbal,Beban,Tidak'`) dipertahankan agar cocok dengan `parseImportText()`.
  - L289–L291: pemetaan default `accountType` DB berdasarkan awalan kode akun saat membuat akun baru (`'Harga Pokok Penjualan'`, `'Pendapatan Lainnya'`, dsb.).
- `src/components/odoo/OdooAccountingView.tsx` (17 temuan skrip — non-UI, 0 temuan UI):
  - L430 & L3339: default `formExpenseAccount` `'61600010 Beban Operasional & Bahan'` (serta L3353 fallback preview `'61600010 Beban'`).
  - L638–L639: label baris awal Jurnal Manual yang disimpan ke DB (`'Debit penyesuaian'`, `'Kredit penyesuaian'`).
  - L831–L839: deskripsi default dokumen (`formDesc`) yang disimpan ke DB (`'Penjualan Produk Herbal'`, `'Jasa Maklon Obat Herbal'`, `'Pembelian Bahan Baku Herbal'`, `'Retur / Nota Kredit Pelanggan'`, `'Retur / Pengembalian Vendor'`, `'Penyesuaian Jurnal Akuntansi'`).
  - L846–L849 (serta fallback preview L3465–L3574): default label akun COA `'11300210 Persediaan Bahan Clearing / Pembelian'`, `'41100020 Penjualan Produk Jadi Trading'`, `'41100010 Penjualan Jasa Maklon Herbal'`.
  - L2939: alasan pembalikan jurnal yang dikirim ke server/DB (`` `Pembalikan manual ${je.entryNumber}` ``).
  - L3317: fallback alamat pengiriman `'Gudang PT SHI'`.
  - L6088, L6139, L6145: default baris/referensi Jurnal Manual yang disimpan ke DB (`'Baris tambahan'`, `'Jurnal Manual'`, `'Baris Jurnal'`).
  - L1914, L3264, L3336, L3385, L5916, L6120: false positive pemindai pada template literal lintas baris JSX yang tidak berisi teks UI Indonesia di luar `t()`.
- **Filter tipe akun berbasis kata Indonesia (dipertahankan — usulan migrasi ke kode tipe akun)**:
  - `src/lib/accountingLedger.ts`: L16 (`'pendapatan lainnya'`), L17 (`'pendapatan'`), L20 (`'beban'`, `'depresiasi'`), L30 (`'ekuitas'`, `'penghasilan tahun berjalan'`), serta L366 default `accountType: 'Penghasilan Tahun Berjalan'`.
  - `src/components/odoo/OdooProductFormSheet.tsx`: L566–L567 (`'penghasilan'`, `'pendapatan'`), L572–L573 (`'biaya'`, `'beban'`).
  - **Usulan tindak lanjut**: migrasikan kolom `accountType` di skema database (beserta normalisasi di `accountingLedger.ts`, `OdooChartOfAccountsView.tsx`, dan `OdooProductFormSheet.tsx`) ke kode tipe akun kanonik independen bahasa (mis. `asset_receivable`, `asset_current`, `asset_non_current`, `liability_payable`, `liability_current`, `liability_non_current`, `equity`, `equity_unaffected`, `income`, `income_other`, `expense_direct_cost`, `expense`, `expense_depreciation`, `expense_other` seperti standar Odoo), sehingga logika pelaporan dan filter tidak lagi bergantung pada string bahasa Indonesia dan label dapat sepenuhnya diambil dari kamus i18n.
- Nama akun Chart of Accounts di DB, nama kontak, nomor dokumen, catatan, kode pajak, `efakturCode`, dan kode akun tidak diterjemahkan. Haystack pencarian mencakup teks asli dan teks terjemahan agar pencarian berfungsi di Bahasa Indonesia maupun English.

## Tahap 7 — Migrasi Pesan Error Server

- Infrastruktur dua bahasa selesai:
  - `src/server/errors.ts`: `AppError`, `appError(code, params, fallbackMessageId, options)`, `ERROR_CODES` (**198 kode**), `formatErrorBody()`, `sendErrorResponse()`, `apiErrorMiddleware`.
  - `src/server/createApp.ts`: middleware & endpoint Kelompok (a) dan (b) mengembalikan `{ error: <pesan Indonesia lama>, code, params, ...meta }` untuk kompatibilitas mundur.
  - `src/lib/api.ts`: class `ApiError` menyimpan `status`, `code`, `params`, dan `meta`.
  - `src/lib/apiErrors.ts`: helper `translateApiError(error, t, fallback)` menerjemahkan via `code` + `params` bila tersedia di `ERP_I18N`, atau fallback ke `error.message` apa adanya.
  - `scripts/check-i18n-keys.ts`: memvalidasi secara dinamis bahwa semua `ERROR_CODES` di `src/server/errors.ts` memiliki entri `err.*` di `ERP_I18N`.
- Ringkasan progres error backend (`throw new Error` / `.json({ error:` di `src/db`, `src/server`, `src/middleware`):
  - Baseline awal: **912** kemunculan (`erp.ts`: 442, `createApp.ts`: 290, `step6.ts`: 87, `step7.ts`: 42, `settings.ts`: 26, `auth.ts`: 9, `coa.ts`: 7, `quality.ts`: 4, `step8.ts`: 2, `seed.ts`: 1, `drizzle.config.ts`: 1, `companies.ts`: 1).
  - Sisa setelah Kelompok (a) + (b): **664** kemunculan (`erp.ts`: 271, `createApp.ts`: 217, `step6.ts`: 87, `step7.ts`: 42, `settings.ts`: 26, `auth.ts`: 9, `coa.ts`: 7, `step8.ts`: 2, `seed.ts`: 1, `drizzle.config.ts`: 1, `companies.ts`: 1; **`quality.ts`: 0**).
- Tidak ada pencocokan string pesan error di kode klien (`SHORTAGE_CONFIRMATION_REQUIRED`, `CONSUMPTION_VARIANCE_CONFIRMATION_REQUIRED`, `CONSUMPTION_STRICT_BLOCKED` hanya ada di server dan kini menggunakan `code` `err.mo.*` dengan status HTTP `409`/`403` dan `meta` tetap sama).

### Sudah Dimigrasi — Kelompok (a) (42 kode `err.*`)
Lokasi: `src/db/erp.ts` (`validateByproductsCostShare`, `validateBatchLotFormat`, `validateExpiryDate`, `assertUniqueBatchLot`, `assertConsistentLotExpiry`, `reportProductionOutput`, `validateMoCompletion`, `updateMoConsumption`, `updateMoQtyToProduce`, `validateMoSplitLines`, `splitManufacturingOrder`) dan `src/server/createApp.ts` (`PATCH /api/manufacturing-orders/:id/qty-to-produce`, `POST /api/manufacturing-orders/:id/split`, `POST /api/manufacturing-orders/:id/outputs`, `POST /api/manufacturing-orders/:id/validate-completion`, `PATCH /api/manufacturing-orders/:id/consumption`).

- Umum (1 kode): `err.common.multiCompanyRequired`
- Lot & kedaluwarsa (8 kode):
  - `err.lot.required`
  - `err.lot.tooLong`
  - `err.lot.invalidFormat`
  - `err.lot.expiryRequired`
  - `err.lot.expiryInvalidFormat`
  - `err.lot.expiryBeforeProduction`
  - `err.lot.duplicateDifferentProduct`
  - `err.lot.expiryConflict`
- MO consume/produce, penyelesaian, qty, split, byproduct cost share (33 kode):
  - `err.mo.invalidId`
  - `err.mo.notFound`
  - `err.mo.alreadyClosed`
  - `err.mo.outputBlockedByStage`
  - `err.mo.receiptRequiredBeforeOutput`
  - `err.mo.outputQtyRequired`
  - `err.mo.outputReportFailed`
  - `err.mo.shortageConfirmationRequired` (HTTP 409, `meta: { shortageItems }`)
  - `err.mo.consumptionStrictBlocked` (HTTP 403, `meta: { consumptionMode, varianceItems }`)
  - `err.mo.consumptionVarianceConfirmRequired` (HTTP 409, `meta: { consumptionMode, varianceItems }`)
  - `err.mo.backorderQtyInvalid`
  - `err.mo.validateFailed`
  - `err.mo.consumptionBlockedByStage`
  - `err.mo.consumptionUpdateFailed`
  - `err.mo.byproductShareNegative`
  - `err.mo.byproductShareOver100`
  - `err.mo.qtyChangeOnlyShi`
  - `err.mo.qtyInvalid`
  - `err.mo.qtyInvalidNumber`
  - `err.mo.qtyChangeBlockedByState`
  - `err.mo.qtyChangeBlockedByPicking`
  - `err.mo.qtyChangeBlockedByConsumption`
  - `err.mo.qtyUpdateFailed`
  - `err.mo.splitOnlyShi`
  - `err.mo.splitBlockedByState`
  - `err.mo.splitBlockedByActivity`
  - `err.mo.splitMinLines`
  - `err.mo.splitOriginalQtyInvalid`
  - `err.mo.splitLineQtyInvalid`
  - `err.mo.splitLineDateInvalid`
  - `err.mo.splitExpiryMismatch`
  - `err.mo.splitTotalMismatch`
  - `err.mo.splitFailed`

### Sudah Dimigrasi — Kelompok (b) (156 kode `err.*` baru)
Lokasi:
- `src/db/quality.ts` (selesai 100%, 4 error): `err.qc.qcpNotFound` (×2), `err.qc.checkNotFound`, `err.qc.alertNotFound`.
- `src/db/erp.ts`: `addStockLot`, `receiveClientMaterial`, `updateStockLotAdjustment`, `createComponentPickingForMo`, `pickComponentRequest`, `recheckComponentPickingAvailability`, `cancelComponentPicking`, `confirmProductionComponentReceipt`, `receiveFgTransfer`, `createMaterialReturn`, `receiveMaterialReturn`, `createGoodsReceipt`, `createQcIncomingFromGoodsReceipt`, `decideQcIncoming`, `submitWarehouseSorting`, `confirmQcSorting`, `validateQcIncomingStockMove`, `updateVendorReturnPurchasingStage`, `validateVendorReturnPickup`, `createRejectRecordManual`, `receiveSubcontractPo`, `createStockScrap`, `createMoUnbuild`. (Blok `catch` pada `addStockLot`, `receiveClientMaterial`, dan `updateStockLotAdjustment` meneruskan ulang `AppError` agar kode validasi spesifik tidak tertelan.)
- `src/server/createApp.ts` (29 endpoint): `POST /api/stock-lots`, `PATCH /api/stock-lots/:id`, `POST /api/purchase-orders/:id/subcontract-receive`, `POST /api/stock-scraps`, `POST /api/mo-unbuilds`, `POST /api/manufacturing-orders/:id/create-picking`, `POST /api/component-pickings/:id/pick`, `POST /api/component-pickings/:id/check-availability`, `POST /api/component-pickings/:id/cancel`, `POST /api/component-pickings/:id/confirm-receipt`, `POST /api/fg-transfers/:id/receive`, `POST /api/material-returns`, `POST /api/material-returns/:id/receive`, `POST /api/purchase-orders/:id/receive`, `POST /api/goods-receipts`, `POST /api/goods-receipts/:id/create-qc`, `POST /api/qc-inspections/:id/decide`, `POST /api/qc-sorting/:id/submit-warehouse`, `POST /api/qc-sorting/:id/confirm-qc`, `POST /api/qc-inspections/:id/validate-stock`, `PATCH /api/vendor-returns/:id/purchasing-stage`, `POST /api/vendor-returns/:id/validate-pickup`, `POST /api/reject-records`, `POST /api/client-receipts/:id/receive`, `POST/PATCH/DELETE /api/quality/control-points`, `POST /api/quality/checks`, `POST /api/quality/checks/sync`, `POST /api/quality/checks/:id/evaluate`, `POST/PATCH /api/quality/alerts`, `PUT /api/quality/config`.

Rincian kode baru Kelompok (b) (daftar kanonik lengkap ada di `ERROR_CODES` pada `src/server/errors.ts`):
- Umum (3 kode): `err.common.activeCompanyRequired`, `err.common.shiContextRequired`, `err.common.shiMultiCompanyRequired`
- Stok, penyesuaian, scrap, unbuild, subcontract receive (29 kode):
  - `err.stock.productNotFound`, `err.stock.productAndLotRequired`, `err.stock.invalidLotId`, `err.stock.lotNotFound`, `err.stock.invalidQcStatus`, `err.stock.addLotFailed`, `err.stock.adjustFailed`
  - `err.stock.scrapOnlyShi`, `err.stock.scrapLotRequired`, `err.stock.scrapQtyInvalid`, `err.stock.scrapInsufficientStock`, `err.stock.scrapFailed`
  - `err.stock.unbuildOnlyShi`, `err.stock.unbuildQtyInvalid`, `err.stock.unbuildMoNotFound`, `err.stock.unbuildProductRequired`, `err.stock.unbuildBomNotFound`, `err.stock.unbuildFgLotNotFound`, `err.stock.unbuildFgLotMismatch`, `err.stock.unbuildNoAvailableFgLot`, `err.stock.unbuildInsufficientStock`, `err.stock.unbuildFailed`
  - `err.stock.subcontractOnlyShi`, `err.stock.subcontractPoInvalidId`, `err.stock.subcontractPoNotFound`, `err.stock.subcontractPoNotSubcontract`, `err.stock.subcontractPoAlreadyReceived`, `err.stock.subcontractProductInvalid`, `err.stock.subcontractReceiveFailed`
- Picking komponen dua pihak (22 kode):
  - `err.picking.invalidId`, `err.picking.notFound`, `err.picking.moBlockedState`, `err.picking.allAlreadyCreated`, `err.picking.createFailed`, `err.picking.cannotPickState`, `err.picking.relatedMoNotFound`, `err.picking.noLines`, `err.picking.invalidSubstituteGroup`, `err.picking.sourceLotRequired`, `err.picking.sourceLotNotFound`, `err.picking.sourceLotComponentMismatch`, `err.picking.sourceLotNotAvailable`, `err.picking.sourceLotOwnerMismatch`, `err.picking.insufficientLotStock`, `err.picking.pickFailed`, `err.picking.cannotRecheckState`, `err.picking.recheckFailed`, `err.picking.cannotCancelState`, `err.picking.cancelFailed`, `err.picking.mustPickFirst`, `err.picking.confirmReceiptFailed`
- Penerimaan barang — CMR, PO/GR, FG transfer (18 kode):
  - `err.receipt.cmrNotFound`, `err.receipt.cmrReceiveFailed`, `err.receipt.poReceiveFailed`
  - `err.receipt.grOnlyShi`, `err.receipt.grPoRequired`, `err.receipt.grInvalidId`, `err.receipt.grPoNotFound`, `err.receipt.grIntercompanyBlocked`, `err.receipt.grPoStateBlocked`, `err.receipt.grPoNoLines`, `err.receipt.grProductNotInPo`, `err.receipt.grQtyExceedsRemaining`, `err.receipt.grAllAlreadyReceived`, `err.receipt.grCreateFailed`
  - `err.receipt.fgTransferInvalidId`, `err.receipt.fgTransferNotFound`, `err.receipt.fgTransferAlreadyReceived`, `err.receipt.fgTransferReceiveFailed`
- Retur material, retur vendor, reject manual (32 kode):
  - `err.return.materialInvalidId`, `err.return.materialLinesRequired`, `err.return.materialMinOneLine`, `err.return.materialQtyExceedsPicked`, `err.return.materialNotFound`, `err.return.materialInvalidState`, `err.return.materialCreateFailed`, `err.return.materialReceiveFailed`
  - `err.return.vendorInvalidId`, `err.return.vendorNotFound`, `err.return.vendorNotFoundShi`, `err.return.vendorClosedState`, `err.return.vendorAlreadyDone`, `err.return.vendorInvalidNextStatus`, `err.return.vendorCancelPartialBlocked`, `err.return.vendorUpdateFailed`
  - `err.return.vendorPickupOnlyShi`, `err.return.vendorPickupWrongState`, `err.return.vendorPickupLinesRequired`, `err.return.vendorPickupLineNotFound`, `err.return.vendorPickupQtyExceedsLine`, `err.return.vendorPickupRejectNotFound`, `err.return.vendorPickupQtyExceedsReject`, `err.return.vendorPickupMinOneQty`, `err.return.vendorPickupFailed`
  - `err.return.rejectOnlyShi`, `err.return.rejectProductQtyRequired`, `err.return.rejectInvalidSource`, `err.return.rejectQtyInvalid`, `err.return.rejectSourceLotNotFound`, `err.return.rejectInsufficientLotStock`, `err.return.rejectCreateFailed`
- QC Incoming, sorting, pindah karantina & modul Quality (52 kode):
  - `err.qc.createFromGrOnlyShi`, `err.qc.grNotFound`, `err.qc.grNoLines`, `err.qc.alreadyCreatedForGr`, `err.qc.createFromGrFailed`
  - `err.qc.decideOnlyShi`, `err.qc.invalidId`, `err.qc.notFound`, `err.qc.stageMustBeIncoming`, `err.qc.decisionLocked`, `err.qc.inSortingFlow`, `err.qc.qtyInspectedInvalid`, `err.qc.invalidDecision`, `err.qc.partialQtyPositive`, `err.qc.partialQtyMismatch`, `err.qc.decideFailed`
  - `err.qc.sortOnlyShi`, `err.qc.sortConfirmOnlyShi`, `err.qc.sortInvalidId`, `err.qc.sortNotFound`, `err.qc.sortAlreadySubmitted`, `err.qc.sortQtyNegative`, `err.qc.sortQtyMismatch`, `err.qc.sortNotSubmittedByWarehouse`, `err.qc.sortSubmitFailed`, `err.qc.sortConfirmFailed`
  - `err.qc.validateStockOnlyShi`, `err.qc.stockAlreadyValidated`, `err.qc.decisionNotFinal`, `err.qc.resultQtyMismatch`, `err.qc.quarantineLotUnlinked`, `err.qc.quarantineLotNotFound`, `err.qc.lotAlreadyMovedFromQuarantine`, `err.qc.validateStockFailed`
  - `err.qc.qcpTitleRequired`, `err.qc.qcpInvalidId`, `err.qc.qcpNotFound`, `err.qc.qcpCreateFailed`, `err.qc.qcpUpdateFailed`, `err.qc.qcpDeleteFailed`
  - `err.qc.checkTitleProductRequired`, `err.qc.checkNotFound`, `err.qc.checkCreateFailed`, `err.qc.checkSyncFailed`, `err.qc.checkInvalidOutcome`, `err.qc.checkEvaluateFailed`
  - `err.qc.alertTitleProductRequired`, `err.qc.alertInvalidId`, `err.qc.alertNotFound`, `err.qc.alertCreateFailed`, `err.qc.alertUpdateFailed`, `err.qc.configSaveFailed`

Catatan: transfer internal di `src/db/erp.ts` yang ada adalah `receiveFgTransfer` (sudah dimigrasi); alur Delivery Instruction / Internal Warehouse DO / Customer DO berada di `src/db/step6.ts` (87 kemunculan, masuk sisa Kelompok c/d).

### Belum Dimigrasi — Kelompok (c)–(e) (664 kemunculan tersisa)
- **Kelompok (c)** — Sales, Purchase, intercompany PO/SO, Delivery Instruction/DO (`src/db/erp.ts`, `src/db/step6.ts`, `src/db/step7.ts`, `src/server/createApp.ts`): belum dimigrasi.
- **Kelompok (d)** — Akuntansi (posting, pembayaran, faktur), auth, dan akses perusahaan (`src/db/erp.ts`, `src/db/step6.ts`, `src/db/coa.ts`, `src/db/companies.ts`, `src/middleware/auth.ts`, `src/server/createApp.ts`): belum dimigrasi.
- **Kelompok (e)** — Error umum (400 token, origin, ID perusahaan, pengaturan, seed/config, dsb. di `src/db/settings.ts`, `src/db/step8.ts`, `src/db/seed.ts`, `src/db/drizzle.config.ts`, `src/server/createApp.ts`): belum dimigrasi.

## Cetak & Ekspor (Tahap 8)

### Kebijakan Bahasa Dokumen
- **Dokumen eksternal** (dikirim ke vendor/pelanggan): menggunakan **"bahasa dokumen"** (`'id' | 'en'`), **terpisah dari bahasa UI**, **default: Bahasa Indonesia (`'id'`)**. Pilihan bahasa tersedia di:
  - `DocumentPdfActionGroup.tsx` (tombol toolbar kompak untuk dokumen eksternal dan dropdown di header modal Pratinjau Cetak yang langsung memuat ulang PDF saat diganti).
  - `OdooPurchaseView.tsx` (modal Kirim Email PO/RFQ & cetak gabungan PO/RFQ).
  - `DocumentPrintTemplatesPanel.tsx` (pemilih bahasa `ID`/`EN` di samping tombol **Cetak Test PDF** dan di header modal pratinjau Test PDF).
  - Preferensi per partner diingat di `localStorage` (`shi_partner_doc_lang_v1`) melalui `src/lib/documentLanguage.ts` — catatan: tabel `partners` di `src/db/schema.ts` belum memiliki kolom `document_language`; disarankan menambahkannya bila kelak perlu sinkronisasi lintas perangkat.
- **Dokumen internal** (`delivery_instruction`, `internal_do`, laporan operasional/akuntansi, serta seluruh ekspor XLSX/CSV): mengikuti **bahasa antarmuka (UI)** aktif (`id` / `en`).
- **Data pengguna tidak diterjemahkan**: nama produk, nama partner, alamat, nomor dokumen, nomor lot, catatan custom, dan label kustom yang ditulis admin di template cetak tidak diterjemahkan. Label bawaan template berbahasa Indonesia otomatis diterjemahkan ke Inggris via `translateDefaultTemplateText()` (`src/lib/documentI18n.ts`) tanpa menimpa kustomisasi admin.

### Aturan Format Tanggal & Angka Dokumen
Diatur oleh `getDocumentFormattingConfig()` dan `formatDocumentCurrency()` pada `src/lib/format.ts` (tidak mengubah `formatIDR()` tampilan UI):
- **Bahasa dokumen `id`**: tanggal `21 Des 2026` (`DD MMM YYYY`, locale `id-ID`), mata uang `Rp 1.000.000` (negatif: `-Rp 1.000.000`).
- **Bahasa dokumen `en`**: tanggal `21 Dec 2026` (`DD MMM YYYY`, locale `en-US`), mata uang `IDR 1,000,000` (negatif: `-IDR 1,000,000`).

### Daftar Template Cetak / PDF Server (`src/lib/pdfDocuments.ts`)
Semua endpoint (`GET /api/documents/:type/:id/pdf`, `POST /api/purchase-orders/bulk-pdf`, `POST /api/document-print-templates/:documentType/test-pdf`) menerima parameter `lang` / `docLang` dan mengembalikan header `X-Document-Language`. Kamus statis berada di `src/lib/documentI18n.ts` (`DOCUMENT_PRINT_I18N`, bebas impor React agar `api/_server.cjs` tetap ringan).

| Jenis Dokumen | Kode | Kategori Bahasa | Pemilih Bahasa |
|---|---|---|---|
| Purchase Order / RFQ (satuan & gabungan) | `purchase_order` / `rfq` | Eksternal (default `id`, ingat per supplier) | `DocumentPdfActionGroup`, modal Email/Bulk PO |
| Quotation / Sales Order | `sales_order` | Eksternal (default `id`, ingat per customer) | `DocumentPdfActionGroup` (`OdooSalesFormSheet`) |
| Faktur Penjualan / Maklon & Nota Kredit | `invoice` | Eksternal (default `id`, ingat per partner) | `DocumentPdfActionGroup` (`OdooAccountingView`) |
| Tagihan Vendor (Vendor Bill) | `invoice` (`isBill`) | Eksternal (default `id`, ingat per supplier) | `DocumentPdfActionGroup` (`OdooPurchaseFormSheet`, `OdooAccountingView`) |
| Tanda Terima Pembayaran / Kwitansi | `payment_receipt` | Eksternal (default `id`, ingat per partner) | `DocumentPdfActionGroup` (`OdooAccountingView`) |
| Surat Jalan Pelanggan (Customer DO) | `customer_do` | Eksternal (default `id`, ingat per customer) | `DocumentPdfActionGroup` (`OdooStep6DeliveryPanel`) |
| Label Alamat Pengiriman 100×100mm | `shipping_label` | Eksternal (default `id`, ingat per customer) | `DocumentPdfActionGroup` (`OdooStep6DeliveryPanel`) |
| Surat Jalan Internal (Internal DO) | `internal_do` | Internal (ikuti bahasa UI) | Modal Pratinjau Cetak |
| Instruksi Pengiriman (Delivery Instruction) | `delivery_instruction` | Internal (ikuti bahasa UI) | Modal Pratinjau Cetak |
| Cetak Test PDF Template | semua tipe di atas | Dipilih manual (default `id`) | `DocumentPrintTemplatesPanel` |

Catatan: **Laporan Produksi** belum memiliki generator PDF server tersendiri — cetak laporan produksi tersedia melalui ekspor XLSX/CSV di `OdooManufacturingView.tsx` dan tampilan cetak browser.

### Daftar Tampilan Cetak Browser (`window.print()`)
Semua tampilan berikut sudah mengikuti bahasa UI aktif melalui `t()` / `isEn`:
1. `src/components/odoo/OdooComponentPickingSheet.tsx` (L706) — Slip transfer/picking komponen.
2. `src/components/odoo/OdooSalesView.tsx` (L3949) — Pratinjau cetak laporan penjualan.
3. `src/components/odoo/OdooExecutiveDashboard.tsx` (L1015, L1341) — Laporan eksekutif & intercompany.
4. `src/components/odoo/OdooAccountingView.tsx` (L4004, L4318) — Laporan keuangan (GL, Neraca Saldo, Laba Rugi, Neraca, Umur Piutang/Hutang, Arus Kas).

### Daftar Ekspor XLSX/CSV (`OdooExportDialog` & Ekspor Langsung)
Seluruh **header kolom, nama sheet, dan nama file** mengikuti bahasa UI aktif (`id` / `en`). Default `sheetName` di `src/lib/spreadsheetExport.ts` diubah dari `'Purchase Orders'` menjadi `'Sheet1'`.

**9 Instance `OdooExportDialog`:**
| Modul / File | `filePrefix` (`id` / `en`) | `sheetName` (`id` / `en`) |
|---|---|---|
| Sales (`OdooSalesView.tsx`) | `pesanan_penjualan` / `sales_orders` | `Pesanan Penjualan` / `Sales Orders` |
| Purchase (`OdooPurchaseView.tsx`) | `pesanan_pembelian` / `purchase_orders` | `Pesanan Pembelian` / `Purchase Orders` |
| Manufacturing (`OdooManufacturingView.tsx`) | `perintah_produksi` / `manufacturing_orders` | `Perintah Produksi` / `Manufacturing Orders` |
| Inventory PR (`OdooInventoryView.tsx`) | `kekurangan_pr_inventaris` / `inventory_pr_shortage` | `Kekurangan PR` / `PR Shortage` |
| Inventory Mfg Ops (`OdooInventoryMfgOpsView.tsx`) | `operasi_manufaktur_gudang` / `inventory_mfg_ops` | `Operasi Gudang` / `Warehouse Operations` |
| Quality (`OdooQualityView.tsx`) | `laporan_kualitas` / `quality_checks` | `Pemeriksaan QC` / `Quality Checks` |
| Contacts (`OdooContactsView.tsx`) | `kontak` / `contacts` | `contacts.export.sheetName` |
| Chart of Accounts (`OdooChartOfAccountsView.tsx`) | `bagan_akun` / `chart_of_accounts` | `accounting.coa.exportSheetName` |
| Accounting Moves (`OdooAccountingView.tsx`) | `jurnal_faktur_akuntansi` / `accounting_moves` | `accounting.export.sheetName` |

**5 Ekspor CSV Langsung:**
1. `OdooSalesView.tsx` — Quick spreadsheet (`spreadsheet_penjualan_*.csv` / `spreadsheet_sales_*.csv`) dan laporan penjualan/pelanggan/produk/tim (`laporan_*` / `*_report`).
2. `OdooPurchaseView.tsx` — Quick spreadsheet (`spreadsheet_pembelian_*.csv` / `spreadsheet_purchase_*.csv`).
3. `OdooAccountingView.tsx` — Buku Besar (`buku_besar` / `general_ledger`, status `Cocok` / `Matched`), Neraca Saldo (`neraca_saldo` / `trial_balance`), Neraca (`neraca` / `balance_sheet`), Umur Hutang/Piutang (`umur_hutang`/`umur_piutang` vs `ap_aging`/`ar_aging`), Arus Kas (`arus_kas` / `cash_flow`), Laba Rugi (`laba_rugi` / `profit_and_loss`).
4. `OdooExecutiveDashboard.tsx` — Laporan operasional (sudah berganti nama file & header dengan `isEn`).
5. `OdooProductForecastView.tsx` — Perkiraan stok produk (sudah menggunakan `t('inventory.forecast.*')`).

### Pengecualian & Catatan Tahap 8
- `src/components/odoo/OdooAccountingView.tsx` — Nilai `r.state` mentah pada kolom status ekspor Buku Besar (`'posted'`, `'draft'`) dan kode akun/partner dipertahankan sesuai data DB; label `reconciled` (`'Cocok'` / `'Matched'`) diterjemahkan.
- `src/components/odoo/DocumentPrintTemplatesPanel.tsx` — Live preview statis di kolom kanan masih memiliki beberapa label contoh berbahasa Indonesia/Inggris (seperti tercatat di tabel temuan awal Tahap 1); hasil **Cetak Test PDF** server-side sudah penuh mengikuti pemilih bahasa dokumen `ID`/`EN`.
- Preferensi bahasa dokumen per partner saat ini disimpan di `localStorage` browser (`shi_partner_doc_lang_v1`) karena belum ada kolom `document_language` pada tabel `partners`.



## Sampel Temuan (maks. 5 per file)

### `src/App.tsx`
- L74 (`Manufaktur`): `Manufaktur`
- L75 (`Kualitas`): `Kualitas`
- L79 (`Akuntansi`): `Akuntansi`
- L80 (`Kontak`): `Kontak`
- L81 (`Pengaturan`): `Pengaturan`

### `src/components/odoo/OdooSettingsView.tsx`
- L161 (`Akuntansi`): `Akuntansi`
- L164 (`Manufaktur`): `Manufaktur`
- L165 (`Kualitas`): `Kualitas`
- L167 (`Kontak`): `Kontak`
- L172 (`Pengaturan`): `Pengaturan`

### `src/components/ErpModals.tsx`
- L199 (`Terjadi kesalahan`): `Terjadi kesalahan.`
- L210 (`Baru`): `Buat Sales Order Maklon Baru`
- L211 (`Produk`): `Buat Formula Produk (BoM) Baru`
- L212 (`Bahan Baku`): `Tambah Produk Jadi / Bahan Baku`
- L213 (`Gudang`): `Catat Lot Stok Masuk Gudang`

### `src/components/odoo/DocumentPrintTemplatesPanel.tsx`
- L73 (`Catatan`): `Catatan`
- L75 (`Tanda Tangan`): `Tanda Tangan`
- L134 (`Simpan`): `Batch FG129 · Simpan sejuk`
- L154 (`PENJUALAN`): `FAKTUR PENJUALAN`
- L156 (`PENJUALAN`): `FAKTUR PENJUALAN`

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

### `src/components/ProcurementModule.tsx`
- L29 (`Bahan`): `Purchase Order ke Supplier (Bahan Disediakan Pabrik)`
- L32 (`bahan`): `Otomatis dibuat saat bahan milik pabrik kurang untuk Manufacturing Order.`
- L47 (`Bahan Baku`): `Bahan Baku / Kemasan`
- L52 (`Aksi`): `Aksi`
- L78 (`Stok`): `Stok Umum`

### `src/components/SalesModule.tsx`
- L56 (`Semua`): `Semua`
- L58 (`Produksi`): `Produksi`
- L59 (`Siap Kirim`): `Siap Kirim`
- L60 (`Terkirim`): `Terkirim`
- L82 (`Cari`): `Cari nomor SO, klien, produk...`

### `src/components/odoo/OdooAccountingView.tsx`
- L430 (`Bahan`): `61600010 Beban Operasional & Bahan`
- L638 (`penyesuaian`): `Debit penyesuaian`
- L639 (`penyesuaian`): `Kredit penyesuaian`
- L831 (`Penjualan`): `Penjualan Produk Herbal`
- L834 (`Bahan Baku`): `Pembelian Bahan Baku Herbal`

### `src/components/odoo/OdooChartOfAccountsView.tsx`
- L27 (`Piutang`): `Piutang`
- L30 (`Tidak`): `Aset Tidak Lancar`
- L31 (`Utang`): `Utang`
- L34 (`Tidak`): `Kewajiban Tidak Lancar`
- L36 (`Tahun`): `Penghasilan Tahun Berjalan`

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

### `src/components/odoo/ManufacturingSubViews.tsx`
- L46 (`Dikonfirmasi`): `Dikonfirmasi`
- L46 (`Bahan`): `Cek Bahan`
- L47 (`Dalam Proses`): `Dalam Proses`
- L48 (`Dalam Proses`): `Dalam Proses`
- L49 (`Lolos`): `Lolos QC`

### `src/components/PartnersModule.tsx`
- L12 (`Bahan`): `Daftar Klien Maklon & Supplier Bahan Herbal`
- L18 (`Tambah`): `+ Tambah Mitra`
- L26 (`Nama Perusahaan`): `Nama Perusahaan / Brand`
- L29 (`Kontak`): `Kontak`
- L31 (`Catatan`): `Catatan`

### `src/components/odoo/UserAccessManagementPanel.tsx`
- L136 (`Produksi`): `Produksi & Shop Floor`
- L137 (`Produksi`): `Produksi (Leader)`
- L139 (`Gudang`): `Gudang Fisik SHI`
- L140 (`Pajak`): `Keuangan & Pajak`
- L143 (`Menunggu`): `Menunggu Penempatan`

### `src/components/BomModule.tsx`
- L46 (`Umum`): `Formula Umum`
- L53 (`Bahan`): `Jasa Maklon + Estimasi Bahan Pabrik / Unit`
- L67 (`Bahan`): `Komponen Bahan / Kemasan`
- L70 (`Biaya`): `Estimasi Biaya Pabrik`
- L111 (`Belum ada`): `Belum ada Formula (BoM).`

### `src/components/odoo/OdooPurchaseFormSheet.tsx`
- L170 (`Gudang`): `Gudang PT Sentra Herbal Internasional (WH-SHI/RM)`
- L250 (`Gudang`): `EXW - Pabrik / Gudang Supplier`
- L586 (`Produk Jadi`): `Jasa Maklon Produk Jadi`
- L642 (`Produk Jadi`): `Jasa Maklon Produk Jadi`

### `src/components/odoo/OdooSalesFormSheet.tsx`
- L316 (`Penjualan`): `Penjualan`
- L323 (`pesanan`): `Secepatnya, dengan pesanan yang tertunda`
- L421 (`Penjualan`): `Penjualan`
- L452 (`pesanan`): `Secepatnya, dengan pesanan yang tertunda`

### `src/components/odoo/ManufacturingOrderDetailView.tsx`
- L1868 (`produksi`): `Limbah / scrap produksi batch {expr}`
- L3334 (`Dibatalkan`): `Dibatalkan pada tahap Draft`
- L3478 (`Dibatalkan`): `Dibatalkan sebelum picking komponen`

### `src/components/odoo/DocumentPdfActionGroup.tsx`
- L91 (`Gagal`): `Gagal mengunduh PDF.`
- L117 (`Gagal`): `Gagal menyiapkan dokumen PDF.`

### `src/components/odoo/OdooInventoryView.tsx`
- L1853 (`stok`): `Pembuangan stok rusak / kedaluwarsa`
- L2643 (`Gudang`): `Gudang PT Sentra Herbal Internasional`

### `src/components/odoo/OdooPurchaseView.tsx`
- L3649 (`Gudang`): `Gudang PT Sentra Herbal Internasional`
- L3815 (`sudah`): `Vendor sudah dihubungi Purchasing`

### `src/components/odoo/OdooQualityView.tsx`
- L333 (`Kualitas`): `Deviasi Kualitas`
- L370 (`Semua`): `Semua Produk`

### `src/components/odoo/OdooStep6DeliveryPanel.tsx`
- L304 (`Gudang`): `Gudang Tujuan Customer`
- L372 (`Alamat`): `Alamat Customer`

### `src/components/odoo/OdooAppSwitcher.tsx`
- L227 (`nama`): `lengkapi nama badan hukum`

### `src/components/odoo/OdooManufacturingView.tsx`
- L2760 (`Penimbangan`): `Penimbangan & Ekstraksi Herbal`

### `src/components/odoo/OdooProductFormSheet.tsx`
- L572 (`biaya`): `biaya`

### `src/components/odoo/OdooSalesView.tsx`
- L3309 (`Ekspor`): `; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObje...`
