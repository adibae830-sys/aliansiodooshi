# Rencana Migrasi Data Expenses dari Odoo ke HerbaMaklon ERP

Dokumen ini mendefinisikan **pemetaan kolom, urutan impor, strategi idempotensi, penanganan nomor/sequence, aturan COA, serta validasi saldo** untuk memindahkan data historis `hr.expense` / `hr.expense.sheet` dari Odoo ke HerbaMaklon ERP.

> **Catatan:** Sesuai kesepakatan Tahap 5, **skrip impor belum dibuat** pada tahap ini. Migrasi `027_expense_reports.sql` dan helper internal server (`importExpenseReportHistoricalInTx`) hanya menyiapkan struktur tabel dan jalur impor yang aman.

---

## 1. Prasyarat Sebelum Impor

1. **Backup penuh database** (`pg_dump` atau snapshot Supabase) sebelum menjalankan migrasi `027_expense_reports.sql` maupun skrip impor.
2. Pastikan seluruh **periode fiskal historis** yang akan diimpor berstatus **`open`** sementara (fungsi mode impor **tetap menolak** posting ke periode fiskal yang terkunci/tertutup lewat `assertOpenFiscalPeriod`). Tutup kembali periode setelah rekonsiliasi selesai.
3. Pastikan seluruh **akun COA beban, PPN Masukan (`11210030`), Hutang ke Karyawan (`21410030`), dan Kas/Bank** sudah ada di `chart_of_accounts` untuk masing-masing `company_id`. **Sistem impor tidak membuat akun COA secara otomatis** dan akan menghentikan baris terkait dengan laporan error `err.expenses.importMissingCoaAccount`.
4. Pastikan semua pengguna (karyawan & approver) sudah aktif di `user_companies` pada perusahaan tujuan dan memiliki `external_source` + `external_id` yang sesuai.
5. Pastikan bucket privat lampiran (`expense-receipts` atau `SUPABASE_EXPENSE_BUCKET`) sudah dibuat sebagai **private bucket**.

---

## 2. Pemetaan Kolom Odoo → HerbaMaklon ERP

Konvensi nilai `external_source`: gunakan string konsisten per instansi Odoo, misalnya `'odoo_prod'`, `'odoo_shi'`, atau `'odoo_17'`. `external_id` diisi ID numerik/string unik dari Odoo (mis. `hr.expense.sheet.id` sebagai string `'142'`).

### A. Karyawan (`hr.employee` → `user_companies`)
| Odoo Field | ERP Table.Column | Aturan |
| --- | --- | --- |
| `company_id` | `user_companies.company_id` | Wajib cocok dengan perusahaan aktif tujuan |
| `'odoo_*'` | `user_companies.external_source` | Wajib diisi untuk lookup idempotent |
| `id` (`hr.employee.id`) | `user_companies.external_id` | Unique parsial `(company_id, external_source, external_id)` |
| `user_id` / email | `user_companies.user_id` | Dipetakan ke user ERP yang sudah terdaftar aktif |
| `expense_manager_id` | `user_companies.expense_approver_user_id` | Opsional; dipetakan lewat lookup `external_id` karyawan manager |

### B. Kategori Biaya (`product.product` with `can_be_expensed=True` → `expense_categories`)
| Odoo Field | ERP Table.Column | Aturan |
| --- | --- | --- |
| `company_id` | `expense_categories.company_id` | Per company |
| `'odoo_*'` | `expense_categories.external_source` | Wajib diisi |
| `id` (`product.product.id`) | `expense_categories.external_id` | Unique parsial `(company_id, external_source, external_id)` |
| `name` | `expense_categories.name` | Nama kategori (unique case-insensitive per company) |
| `property_account_expense_id.code` | `expense_categories.expense_account_id` | Lookup berdasarkan kode akun di `chart_of_accounts`. **Error jika tidak ditemukan (tidak auto-create).** |
| `supplier_taxes_id[0]` | `expense_categories.default_tax_id` | Opsional; cek `tax_configurations.price_include` sesuai konfigurasi pajak Odoo |

### C. Expense Report (`hr.expense.sheet` → `expense_reports`)
| Odoo Field | ERP Table.Column | Aturan |
| --- | --- | --- |
| `company_id` | `expense_reports.company_id` | Wajib; terisolasi RLS |
| `id` | `expense_reports.external_id` | Unique parsial `(company_id, external_source, external_id)` |
| `'odoo_*'` | `expense_reports.external_source` | Sumber data |
| `name` / sequence ref | `expense_reports.report_number` | Boleh diisi nomor asli Odoo; sequence `EXR/YYYY/NNNN` otomatis hanya jika kosong & tidak boleh bentrok |
| `name` | `expense_reports.name` | Nama laporan |
| `employee_id` | `expense_reports.employee_user_id` | Lookup via `user_companies.(company_id, external_source, external_id)` |
| `accounting_date` | `expense_reports.accounting_date` | Format `YYYY-MM-DD`, nilai historis dipertahankan |
| `user_id` (approver) | `expense_reports.approver_user_id` | Opsional; lookup ke `users` |
| `state` | `approval_state` + `journal_entry_id` + `payment_id` | Mapping: `draft`→`draft`, `submit`→`submitted`, `approve`→`approved`, `post`→`approved`+JE (`posted`), `done`→`approved`+JE+payments (`done`), `cancel`→`refused` |
| `create_date` | `expense_reports.created_at` | Nilai historis dipertahankan |
| `create_date` / tracking | `submitted_at`, `approved_at`, `refused_at` | Nilai historis dipertahankan |
| `account_move_id` | `expense_reports.journal_entry_id` | Dibuat ulang secara seimbang lewat `createAndPostJournalEntryInTx` |
| `payment_state` | Derived (`payment_status`) | Dihitung otomatis dari `SUM(payments.amount WHERE state='posted')` vs total report (`not_paid` / `partial` / `paid`) |

### D. Baris Biaya (`hr.expense` → `expenses`)
| Odoo Field | ERP Table.Column | Aturan |
| --- | --- | --- |
| `company_id` | `expenses.company_id` | Wajib |
| `id` | `expenses.external_id` | Unique parsial `(company_id, external_source, external_id)` |
| `'odoo_*'` | `expenses.external_source` | Sumber data |
| `sheet_id` | `expenses.report_id` | Lookup ke `expense_reports` via `external_id` (`NULL` untuk biaya *To Submit*) |
| `reference` / nomor | `expenses.expense_number` | Boleh diisi nomor asli; sequence `EXP/YYYY/NNNN` hanya bila kosong & melewati nomor yang sudah terpakai |
| `name` | `expenses.description` | Deskripsi biaya |
| `product_id` | `expenses.category_id` | Lookup via `expense_categories.(company_id, external_source, external_id)` |
| `employee_id` | `expenses.employee_user_id` | Wajib sama dengan karyawan pada `report_id` |
| `date` | `expenses.expense_date` | Format `YYYY-MM-DD`, nilai historis dipertahankan |
| `quantity` | `expenses.quantity` | Default `1` bila mode total langsung |
| `price_unit` / `total_amount` | `unit_amount`, `tax_amount`, `total_amount` | Integer rupiah. Untuk pajak dengan `price_include = true`: `untaxed = round(total / (1 + rate/100))`, `tax = total - untaxed` sehingga `untaxed + tax == total` |
| `payment_mode` | `expenses.payment_mode` | `'own_account'` atau `'company_account'`. **Satu report wajib 1 metode bayar.** |
| `tax_ids[0]` | `expenses.tax_id` | Opsional; pastikan flag `price_include` cocok |
| `reference` | `expenses.reference` | Nomor nota/struk vendor |
| `description` | `expenses.notes` | Catatan tambahan |
| `create_date` | `expenses.created_at` | Nilai historis dipertahankan |

### E. Lampiran Struk (`ir.attachment` → `expense_attachments`)
| Odoo Field | ERP Table.Column | Aturan |
| --- | --- | --- |
| `company_id` | `expense_attachments.company_id` | Wajib |
| `id` | `expense_attachments.external_id` | Unique parsial `(company_id, external_source, external_id)` |
| `res_id` (`hr.expense`) | `expense_attachments.expense_id` | Lookup via `expenses.(company_id, external_source, external_id)` |
| `name`, `mimetype`, `file_size` | `file_name`, `mime_type`, `file_size` | Validasi PDF/PNG/JPG/WEBP maks 5 MB + cek magic bytes |
| file binary | `storage_bucket`, `storage_path` | Unggah ke bucket privat (`expense-receipts`). **Jangan mengisi `public_url`.** |

### F. Pembayaran (`account.payment` → `payments`)
| Odoo Field | ERP Table.Column | Aturan |
| --- | --- | --- |
| `company_id` | `payments.company_id` | Wajib |
| `sheet_id` | `payments.expense_report_id` | Wajib diisi agar `payment_status` (`partial`/`paid`) akurat |
| `name` | `payments.payment_number` | Nomor pembayaran (sequence `PAY` jika kosong) |
| `amount` | `payments.amount` | Integer rupiah positif |
| `date` | `payments.payment_date` | Format `YYYY-MM-DD` historis |
| `payment_method` | `payments.payment_method` | `'bank' \| 'cash' \| 'transfer' \| 'giro'` |

---

## 3. Urutan Impor yang Disarankan

Jalankan secara bertahap per `company_id` (selalu menggunakan dry-run lebih dulu):

1. **Verifikasi COA & Pajak** — cocokkan semua kode akun beban, PPN Masukan, `21410030`, Kas/Bank, serta flag `tax_configurations.price_include`. Catat kode yang belum ada; jangan auto-create.
2. **Pemetaan User (`user_companies.external_source` / `external_id`)** — termasuk `expense_approver_user_id`.
3. **Kategori Biaya (`expense_categories`)** — isi `external_source`, `external_id`, dan `expense_account_id`.
4. **Biaya Lepas (*To Submit*)** — `hr.expense` tanpa `sheet_id` (`report_id = NULL`, `approval_state = 'draft'`).
5. **Expense Report + Baris + Jurnal + Pembayaran** — panggil helper server internal **`importExpenseReportHistoricalInTx(tx, input)`** (bukan endpoint HTTP publik):
   - Melewati cek self-approve dan peringatan duplikat.
   - Tetap mewajibkan `Debit === Credit` via `createAndPostJournalEntryInTx`.
   - Tetap mewajibkan periode fiskal terbuka via `assertOpenFiscalPeriod` (gagal dengan pesan jelas jika periode terkunci/tutup).
   - Idempotent bila dijalankan ulang untuk `(company_id, external_source, external_id)` yang sama.
6. **Lampiran Struk (`expense_attachments`)** — unggah file ke bucket privat dengan path terisolasi per perusahaan.
7. **Sinkronisasi Sequence (`company_sequences`)** — pastikan `next_number` untuk `EXP`, `EXR`, dan `PAY` lebih besar dari nomor maksimum yang diimpor.

---

## 4. Cara Validasi Total & Rekonsiliasi Pasca-Impor

1. **Jumlah Record per Status:** bandingkan `COUNT(*)` Odoo vs ERP per `(company_id, state)` untuk `draft`, `submitted`, `approved`, `posted`, `done`, dan `refused`.
2. **Total Nominal per Karyawan & per Bulan:**
   - `SUM(expenses.total_amount)` per `(employee_user_id, YYYY-MM)` harus sama persis dengan `hr.expense` di Odoo (selisih pembulatan rupiah = `0`).
3. **Validasi Pajak Inklusif:** untuk setiap baris pajak inklusif, cek `untaxed + tax_amount == total_amount`.
4. **Keseimbangan Jurnal (Trial Balance):**
   - Setiap `journal_entry_id` yang tertaut ke `expense_reports` wajib memiliki `total_debit = total_credit > 0` dan `state = 'posted'`.
   - Saldo akun **`21410030 Hutang ke Karyawan`** di ERP setelah impor harus cocok dengan sisa hutang reimbursement Odoo (total report `own_account` yang belum dibayar / `partial`).
5. **Status Pembayaran Parsial:** untuk report dengan total `payments` aktif `< total_amount`, pastikan `payment_status = 'partial'` dan state report tetap `'posted'` (belum `'done'`).
6. **Uji Idempotensi:** jalankan ulang batch impor yang sama pada staging; jumlah baris di `expense_reports`, `expenses`, `expense_attachments`, `payments`, dan `journal_entries` tidak boleh bertambah.
7. **Kunci Periode Fiskal:** setelah semua angka cocok dan ditandatangani tim keuangan, kunci kembali periode fiskal historis yang sudah ditutup.
