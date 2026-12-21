# Audit Seleksi Baris, Aksi Massal, dan Ekspor (7 Modul ERP)

Tanggal audit: 2026-12-21  
Ruang lingkup: Sales, Purchase, Inventory, Manufacturing, Accounting, Contacts, Quality.  
Tujuan: Menyamakan state seleksi baris, toolbar aksi massal (`OdooSelectionBar`), dan dialog ekspor (`OdooExportDialog` + `src/lib/spreadsheetExport.ts`) tanpa mengubah logika bisnis tiap modul.

## Ringkasan Matriks 7 Modul

| Modul | File Utama | State Seleksi Saat Ini | Komponen Toolbar Seleksi | Modal / Fungsi Ekspor Saat Ini | Template `localStorage` Ekspor | Aksi Massal Saat Ini |
| --- | --- | --- | --- | --- | --- | --- |
| **Sales** | `src/components/odoo/OdooSalesView.tsx` | `selectedIds: Record<number, boolean>` | Inline pill `border-[#017E84]/60 bg-[#E6F4F5] text-[#017E84]` (`N dipilih` + `X`), `Buat Faktur`, `Cetak`, dropdown `Tindakan` | `OdooExportModal.tsx` (punya builder ZIP/XLSX buatan sendiri) + ekspor CSV inline `spreadsheet_sales_*.csv` | `shi_sales_export_templates_v1` (format `{ id, name, columns: [{ id, label }] }`) | Buat Faktur, Cetak (`showPrintModal`), Ekspor, Masukkan di spreadsheet (CSV), Gandakan, Confirm/Deliver/Cancel massal, Hapus massal |
| **Purchase** | `src/components/odoo/OdooPurchaseView.tsx` | `selectedPoIds: Set<number>` (tab Orders) & `selectedPrIds: number[]` (tab PR) | Inline emerald badge `N dipilih` + `X`, `Buat Tagihan`, dropdown `Cetak`, dropdown `Aksi` | `OdooPurchaseExportModal.tsx` (sudah memakai `src/lib/spreadsheetExport.ts`) | `shi_po_export_templates_v1` (format `{ id, name, fieldIds: string[] }`) | Buat Tagihan (server `/bulk-bills`), Cetak PDF gabungan (`/bulk-pdf`), Ekspor, Pesan WhatsApp (per vendor), Hapus `rfq`/`cancelled` (`/bulk-delete`), Konversi PR → PO |
| **Inventory** | `src/components/odoo/OdooInventoryView.tsx`, `src/components/odoo/OdooInventoryMfgOpsView.tsx` | `selectedPrIds: number[]` (tab PR di `OdooInventoryView.tsx`); `selectedIds: Record<string, boolean>` (`OdooInventoryMfgOpsView.tsx`) | Tombol inline `Konversi N PR → PO Trading` (PR tab); belum ada bar seleksi seragam | Belum ada modal ekspor maupun fungsi ekspor seragam | Belum ada | Konversi PR → PO Trading (`onConvertPrsToPo`) |
| **Manufacturing** | `src/components/odoo/OdooManufacturingView.tsx` | `selectedMoIds: Record<number, boolean>` | Inline teks `N dipilih · Batal pilih` | Belum ada modal ekspor; hanya `handleExportCsv` (`manufacturing-orders-*.csv`) | Belum ada | Ekspor CSV inline; penggantian komponen BoM massal (`onBulkReplaceBomComponent` di panel BoM terpisah) |
| **Accounting** | `src/components/odoo/OdooAccountingView.tsx`, `src/components/odoo/OdooChartOfAccountsView.tsx` | Belum ada di daftar invoice/bill/payment/journal (`OdooAccountingView.tsx`); `selectedIds: number[]` di `OdooChartOfAccountsView.tsx` | Belum ada bar seleksi seragam | Belum ada modal ekspor; hanya CSV inline `handleExportCurrentAccountingCsv` & `handleExportCsv` (`bagan-akun-herbamaklon.csv`) | Belum ada | Belum ada |
| **Contacts** | `src/components/odoo/OdooContactsView.tsx` | Belum ada (tampilan grid kartu mitra) | Belum ada | Belum ada | Belum ada | Belum ada |
| **Quality** | `src/components/odoo/OdooQualityView.tsx` | Belum ada (hanya seleksi tunggal `selectedCheckId` / `selectedAlertId`) | Belum ada | Belum ada modal ekspor; hanya `exportChecksCsv` (`Laporan-Kualitas-SHI-*.csv`) | Belum ada | Belum ada |

## Temuan Rinci per Modul

### 1. Sales (`OdooSalesView.tsx` + `OdooExportModal.tsx`)
- **State seleksi**: `selectedIds: Record<number, boolean>` (tidak memakai `Set` dan tidak memakai hook bersama).
- **Toolbar seleksi**: gaya pill `#017E84` menjadi acuan desain untuk `OdooSelectionBar.tsx`.
- **Ekspor**: `OdooExportModal.tsx` memiliki implementasi `buildZipStore`, `crc32`, dan `buildXlsxBlob` duplikat yang belum melalui `src/lib/spreadsheetExport.ts` (tidak memakai sanitasi formula injection terpusat).
- **Template `localStorage`**: `shi_sales_export_templates_v1` menyimpan array `{ id, name, columns: [{ id, label }] }`. Harus dimigrasikan otomatis ke `shi_export_templates_sales_v1`.
- **Kunci `localStorage` non-ekspor (tidak diubah)**: `herbamaklon_sales_cols_v3`, `herbamaklon_sales_custom_fields_v2`, `herbamaklon_sales_favs_v2`, `herbamaklon_sales_custom_vals_v2`.

### 2. Purchase (`OdooPurchaseView.tsx` + `OdooPurchaseExportModal.tsx`)
- **State seleksi**: `selectedPoIds: Set<number>` pada tab Orders (sudah memiliki reset manual saat filter/pencarian/halaman berubah) serta `selectedPrIds: number[]` pada tab PR.
- **Toolbar seleksi**: gaya badge emerald sedikit berbeda dari pill Sales; akan disamakan ke `OdooSelectionBar.tsx`.
- **Ekspor**: `OdooPurchaseExportModal.tsx` sudah memakai `src/lib/spreadsheetExport.ts`, tetapi merupakan komponen khusus PO yang terpisah dari `OdooExportModal.tsx`.
- **Template `localStorage`**: `shi_po_export_templates_v1` menyimpan array `{ id, name, fieldIds: string[] }`. Harus dimigrasikan otomatis ke `shi_export_templates_purchase_v1`.
- **Kunci `localStorage` non-ekspor (tidak diubah)**: `shi_purchase_orders_cols_v1`.

### 3. Inventory (`OdooInventoryView.tsx` + `OdooInventoryMfgOpsView.tsx`)
- **State seleksi**: hanya tersedia di tab PR Shortage (`selectedPrIds: number[]`) dan tampilan operasi manufaktur (`selectedIds: Record<string, boolean>`). Belum ada seleksi di tabel inventaris utama.
- **Ekspor**: belum ada dialog ekspor XLSX/CSV.
- **Rencana migrasi**: pasang `useRowSelection`, `OdooSelectionBar`, dan `OdooExportDialog` (`moduleKey="inventory"`) pada tab PR & operasi manufaktur dengan tetap mempertahankan `onConvertPrsToPo`.

### 4. Manufacturing (`OdooManufacturingView.tsx`)
- **State seleksi**: `selectedMoIds: Record<number, boolean>` dengan tombol batal pilih sederhana.
- **Ekspor**: fungsi `handleExportCsv` inline tanpa pilihan kolom, template, atau format XLSX.
- **Rencana migrasi**: migrasikan ke `useRowSelection`, `OdooSelectionBar`, dan `OdooExportDialog` (`moduleKey="manufacturing"`), dengan seluruh field MO dan opsi XLSX/CSV. Panel penggantian komponen BoM massal tidak diubah.

### 5. Accounting (`OdooAccountingView.tsx` + `OdooChartOfAccountsView.tsx`)
- **State seleksi**: daftar invoice/bill/entry di `OdooAccountingView.tsx` belum memiliki checkbox baris; `OdooChartOfAccountsView.tsx` memakai `selectedIds: number[]`.
- **Ekspor**: laporan keuangan sudah memiliki CSV inline; Bagan Akun memiliki `handleExportCsv` inline.
- **Rencana migrasi**: tambahkan seleksi baris & `OdooSelectionBar` + `OdooExportDialog` (`moduleKey="accounting"` untuk daftar invoice/bill/jurnal dan `moduleKey="coa"` untuk Bagan Akun), tanpa mengubah ekspor laporan CSV yang sudah ada.

### 6. Contacts (`OdooContactsView.tsx`)
- **State seleksi**: belum ada karena memakai grid kartu mitra.
- **Ekspor**: belum ada.
- **Rencana migrasi**: tambahkan checkbox pilihan pada setiap kartu mitra memakai `useRowSelection`, tampilkan `OdooSelectionBar` saat ada mitra terpilih, dan sediakan tombol Ekspor yang membuka `OdooExportDialog` (`moduleKey="contacts"`).

### 7. Quality (`OdooQualityView.tsx`)
- **State seleksi**: belum ada seleksi multi-baris.
- **Ekspor**: hanya `exportChecksCsv` inline di tab Reporting.
- **Rencana migrasi**: tambahkan seleksi baris di daftar Quality Checks & Quality Alerts memakai `useRowSelection`, `OdooSelectionBar`, dan `OdooExportDialog` (`moduleKey="quality"`).

## Standar Komponen Bersama yang Dibangun
1. `src/lib/useRowSelection.ts` — Hook generik berbasis `Set<number | string>` dengan `toggle`, `togglePage`, `clear`, `isAllOnPage`, `isSomeOnPage`, `count`, dan reset otomatis ketika dependensi filter/pencarian/halaman berubah.
2. `src/components/odoo/OdooSelectionBar.tsx` — Pill `"N dipilih"` + tombol `X` (mengikuti gaya Sales beserta dukungan dark mode), tombol aksi utama, dropdown `"Cetak"`, dropdown `"Aksi"`, dan helper class sorotan baris terpilih.
3. `src/components/odoo/OdooExportDialog.tsx` — Dialog ekspor tunggal untuk XLSX/CSV berbasis `src/lib/spreadsheetExport.ts`, dual-pane pilih/urutkan kolom, template `localStorage` seragam `shi_export_templates_<modul>_v1`, serta migrasi otomatis dari kunci lama (`shi_sales_export_templates_v1`, `shi_po_export_templates_v1`).
