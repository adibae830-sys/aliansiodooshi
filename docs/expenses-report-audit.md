# Audit Tahap 5 Expenses: Expense Report (`hr.expense.sheet`) — LANGKAH 0

Dokumen ini adalah hasil audit read-only sebelum memulai **Langkah 1 (`027_expense_reports.sql`)**. **Tidak ada kode aplikasi yang diubah** pada langkah ini.

---

## 1. Kondisi Saat Ini: Alur Per Baris di `src/server/expenses.ts`

Saat ini seluruh siklus hidup klaim biaya berada langsung pada tabel `expenses` (per baris). Status tampilan **tidak disimpan** di DB, melainkan dihitung oleh `computeExpenseState(row)` (`src/server/expenses.ts:110–122`):

```text
approvalState === 'refused'            -> 'refused'
paymentId && !reversalEntryId          -> 'paid'
journalEntryId && !reversalEntryId     -> 'posted'
approvalState === 'approved'           -> 'approved'
approvalState === 'submitted'          -> 'submitted'
otherwise                              -> 'draft'
```

### Rincian Transisi Workflow Existing

| Aksi | Fungsi & Lokasi | Endpoint & Permission | Perilaku Saat Ini |
| --- | --- | --- | --- |
| **Create** | `createExpenseInTx` (`:484–608`) | `POST /api/expenses` (`create`) | Membuat 1 baris `expenses` (`EXP/YYYY/NNNN` via `getNextExpenseNumber`), `approvalState: 'draft'`, menghitung `untaxed/tax/total` lewat `computeLineAmounts` (tax-exclusive: `qty * unitAmount`, lalu `+ tax`). Mengambil `approverUserId` awal dari `user_companies.expense_approver_user_id`. Mencatat `exp.msg.created`. |
| **Update / Delete** | inline handler (`:2770–2922`) | `PATCH/DELETE /api/expenses/:id` (`create`) | `PATCH` hanya boleh saat `draft`. `DELETE` hanya boleh saat `draft` atau `refused`. |
| **Submit** | `submitExpenseInTx` (`:610–670`) | `POST /api/expenses/:id/submit` (`submit`) | Lock `FOR UPDATE`. Cek pemilik atau akses lihat semua (`canActorSeeAllExpenses`). Wajib `draft`. Resolve approver dari `user_companies.expense_approver_user_id`: jika tidak ada approver atau approver = karyawan itu sendiri → **auto-approve** (`approved`, `exp.msg.autoApproved`); selain itu → `submitted` (`exp.msg.stateChanged`). |
| **Approve** | `approveExpenseInTx` (`:672–754`) | `POST /api/expenses/:id/approve` (`approve_team` / `approve_all`) | Wajib `submitted`. **Self-approve ditolak** kecuali `actor.isAdmin` (`err.expenses.cannotSelfApprove`). Cek `assertTeamOrAllApproverAccess`. Cek duplikat via `findDuplicateExpenses` (same employee, date, totalAmount, non-refused); jika ada duplikat & `confirmDuplicate !== true` → HTTP 409 `err.expenses.duplicateWarning`. Jika lolos → `approved` (`exp.msg.approvedDuplicate` atau `exp.msg.stateChanged`). |
| **Refuse** | `refuseExpenseInTx` (`:756–825`) | `POST /api/expenses/:id/refuse` (`approve_team` / `approve_all`) | Alasan wajib (`err.expenses.refuseReasonRequired`). Boleh dari `submitted` atau `approved`. Cek akses approver. Set `approvalState = 'refused'`, `refuseReason`, `refusedAt`. Mencatat `exp.msg.refused`. |
| **Reset** | `resetExpenseInTx` (`:827–1030`) | `POST /api/expenses/:id/reset` (`ANY_EXPENSE_READ` + guard internal) | Ditolak bila sudah `draft`. Untuk `posted`/`paid`, wajib `isAdmin \| canPost \| canPay` dan lolos `assertFiscalPeriodOrAppError`. Membalik jurnal pembayaran (`payRow.journalEntryId` jika berbeda dari `row.journalEntryId`) lalu menandai `payments.state = 'reversed'`. Membalik `row.journalEntryId` lewat `reverseJournalEntry` dan **mereset semua baris sibling** yang berbagi `journalEntryId` sama ke `draft` (`exp.msg.resetSibling`). |
| **Post** | `postExpensesBulkInTx` (`:1032–1391`) | `POST /api/expenses/post` (`post`) | Wajib `assertFiscalPeriodOrAppError`. Semua baris wajib `approved`. Memisahkan baris menjadi dua alur: **(1) `own_account`**: dikelompokkan per `employeeUserId` → **1 jurnal per karyawan** (Debit akun beban tiap baris + Debit PPN Masukan bila ada, Kredit `21410030 Hutang ke Karyawan`), `sourceDocType: 'expense'`, status jadi `posted`. **(2) `company_account`**: per baris insert `payments` (`PAY`) + `createAndPostJournalEntryInTx` (Debit akun beban + PPN Masukan, Kredit Kas/Bank), `sourceDocType: 'expense_payment'`, status langsung **`paid`**. |
| **Pay** | `payExpensesInTx` (`:1393–1621`) | `POST /api/expenses/pay` (`pay`) | Wajib `assertFiscalPeriodOrAppError`. Tolak `company_account` (`err.expenses.companyAccountPaidDirect`). Wajib `posted`. Dikelompokkan per karyawan → insert `payments` (`PAY`, `outbound`, `invoiceId: null`) + `createAndPostJournalEntryInTx` (Debit `21410030 Hutang ke Karyawan`, Kredit Kas/Bank). Update `expenses.paymentId` → status jadi **`paid`**. |
| **Split** | `splitExpenseInTx` (`:1623–1812`) | `POST /api/expenses/:id/split` | Hanya `draft`/`submitted`. Minimal 2 baris; total hasil split harus sama dengan `orig.totalAmount`. Baris ke-1 menimpa record awal, sisanya dibuat sebagai record `expenses` baru dengan `splitFromExpenseId`. **Sudah memiliki perhitungan tax-inclusive** (`untaxed = round(total / (1 + rate/100))`, `tax = total - untaxed` di baris `:1710–1713`). |
| **Chatter & Lampiran** | `expense_messages`, `expense_attachments` | `GET/POST /:id/messages`, `POST /:id/attachments`, `GET /:id/attachments/:attId/url` | Lampiran disimpan di bucket privat `expense-receipts` (override `SUPABASE_EXPENSE_BUCKET`), akses via signed URL 5 menit (`026_expense_attachments_private.sql`). Pesan tracking memakai kode terstruktur `exp.msg.*` di `tracking_json` dan dirender lewat `t()` di `OdooExpenseChatter.tsx` dengan fallback `msg.body` untuk pesan lama. |
| **KPI Summary** | `GET /api/expenses/summary` (`:2009–2092`) | `ANY_EXPENSE_READ` | Mengembalikan `byState` (counts & totals per state), `pendingApprovalCount`, `toPostCount`, `toPayCount`, `myTotalAmount`, `totalCount`, `byCategory` — semuanya dihitung dari baris `expenses`. |
| **Permission** | `src/db/companies.ts:140–148` | `module: 'expenses'` | Aksi saat ini: `view_own`, `create`, `submit`, `approve_team`, `approve_all`, `post`, `pay`, `configure`. Belum ada aksi `create_report`. |
| **PDF** | `src/lib/pdfDocuments.ts` (`expense_claim`), `src/lib/documentPrint.ts` | `DocumentPdfActionGroup` | Mendukung cetak per klaim atau gabungan (`per_claim` / `by_journal`) dengan header `X-Document-Language`. |

---

## 2. Pemetaan: Apa yang Berpindah ke Level Laporan (`expense_reports`) vs Tetap di Baris (`expenses`)

### Tetap di Level Baris (`expenses`)
- Identitas & detail bukti transaksi: `expense_number` (`EXP/YYYY/NNNN`), `description`, `category_id` (dan akun COA beban), `expense_date`, `tax_id`, `tax_amount`, `total_amount`, `quantity` (default `1`), `unit_amount`, `payment_mode`, `vendor_partner_id`, `reference` (Bill Reference), `notes`, `split_from_expense_id`.
- Lampiran struk (`expense_attachments`) & diskusi per struk (`expense_messages`).
- Deteksi duplikat (`findDuplicateExpenses`) tetap dijalankan di level baris biaya.
- Pemisahan biaya (`splitExpenseInTx`) tetap di level baris (sebelum masuk report atau saat report masih `draft`).
- Kolom workflow lama (`approval_state`, `refuse_reason`, `approver_user_id`, `submitted_at`, `approved_at`, `refused_at`, `journal_entry_id`, `reversal_entry_id`, `payment_id`) **dipertahankan (tidak dihapus)** untuk kompatibilitas endpoint lama dan riwayat data.
- Relasi baru: `expenses.report_id` (nullable FK ke `expense_reports.id ON DELETE SET NULL`).
  - `report_id IS NULL` = status tampilan **`To Submit`**.
  - `report_id IS NOT NULL` = status tampilan mengikuti status report induknya (`draft` → `To Submit` / `Draft`, `submitted` → `Submitted`, `approved` → `Approved`, `posted` → `Posted` / `Done` sesuai UI, `done` → `Done`, `refused` → `Refused`).

### Berpindah ke Level Laporan (`expense_reports` — meniru `hr.expense.sheet`)
- Identitas laporan: `report_number` (`EXR/YYYY/NNNN`, sequence `doc_type = 'EXR'`), `name` (default `"<karyawan>: <tgl awal> - <tgl akhir>"`, boleh diedit saat `draft`), `employee_user_id`, `accounting_date`.
- Alur persetujuan & penolakan: `approver_user_id`, `approval_state` (`'draft' | 'submitted' | 'approved' | 'refused'`), `refuse_reason`, `submitted_at`, `approved_at`, `refused_at` (opsional/disarankan untuk konsistensi).
- Akuntansi & pembayaran gabungan:
  - `journal_entry_id`: **satu jurnal** untuk seluruh baris dalam report (Debit akun beban tiap baris + Debit PPN Masukan, Kredit `21410030 Hutang ke Karyawan` untuk `own_account`, atau Kredit Kas/Bank untuk `company_account`).
  - `reversal_entry_id`: jurnal pembalik saat report direset dari `posted`/`done`.
  - `payment_id`: referensi pembayaran terakhir/utama (untuk `company_account`, diisi langsung saat `post` sehingga state langsung `done`).
- Status report & pembayaran (dihitung di layer aplikasi, tidak disimpan mentah sebagai kolom status):
  - **State report:** `refused` → `posted` / `done` (jika `journal_entry_id` ada & `!reversal_entry_id`: `done` bila `payment_status === 'paid'`, `posted` bila belum lunas) → `approved` → `submitted` → `draft`.
  - **`payment_status`:** `not_paid` | `partial` | `paid`.
    - Catatan audit: `payments` saat ini hanya memiliki 1 FK `expense_reports.payment_id`. Untuk mendukung `partial` secara nyata, kita dapat menautkan satu atau lebih pembayaran ke report (misalnya lewat `reference`/kolom opsional `expense_report_id` nullable pada `payments` atau menghitung total pembayaran aktif `payments.state = 'posted'` yang mengarah ke report tersebut dibandingkan `SUM(expenses.total_amount)`). Tanpa itu, `payment_status` hanya bisa bernilai `not_paid` atau `paid`.
- **Operasi yang berpindah ke `/api/expense-reports` (`src/server/expenseReports.ts`):**
  - `POST /api/expense-reports` (`create_report`) — buat report dari daftar `expense_ids` (karyawan sama, `report_id IS NULL`, state `draft`).
  - `GET /api/expense-reports` & `GET /api/expense-reports/:id` — daftar + filter kiri (Status + jumlah, Employee, Company) + detail baris + chatter.
  - `POST /api/expense-reports/:id/submit` (`submit`) — resolve approver dari `user_companies.expense_approver_user_id`; auto-approve bila kosong/sama dengan karyawan.
  - `POST /api/expense-reports/:id/approve` (`approve_team` / `approve_all`) — tolak self-approve kecuali admin; jalankan `findDuplicateExpenses` untuk setiap baris dalam report; wajib `confirmDuplicate: true` bila ada duplikat.
  - `POST /api/expense-reports/:id/refuse` (`approve_team` / `approve_all`) — alasan wajib.
  - `POST /api/expense-reports/:id/reset` — balik jurnal pembayaran & jurnal report via `reverseJournalEntry` + `assertOpenFiscalPeriod`.
  - `POST /api/expense-reports/:id/post` (`post`) — **1 jurnal per report** memakai ulang `ensureExpenseCoaAccounts`, `createAndPostJournalEntryInTx`, `assertFiscalPeriodOrAppError`. Untuk `company_account`: insert `payments` + jurnal langsung `done`.
  - `POST /api/expense-reports/:id/pay` (`pay`) — insert `payments` + jurnal pelunasan (Debit `21410030`, Kredit Kas/Bank); hitung ulang `payment_status` (`partial` / `paid`).
  - `GET /api/expense-reports/kpi` — rekap 3 kartu KPI per karyawan aktif: **To Report** (biaya tanpa report), **Under Validation** (report `submitted`/`approved`), **To Be Reimbursed** (report `posted` belum lunas).
  - **Chatter report:** kode terstruktur di `tracking_json` (mis. `exp.rpt.msg.*`) dan dirender lewat `t()`, dengan fallback `msg.body` untuk pesan lama.
- **Endpoint lama (`/api/expenses/:id/submit|approve|refuse|reset`, `/post`, `/pay`)** tetap dipertahankan agar data lama dan skrip verifikasi Tahap 2–4 tetap berfungsi; UI baru akan mengarahkan pengguna ke alur report.

### Helper yang Dipakai Ulang (Tanpa Menulis Ulang)
- `src/db/step7.ts`: `assertOpenFiscalPeriod`, `createAndPostJournalEntryInTx`, `reverseJournalEntry`.
- `src/db/companies.ts`: `getNextCompanySequence` (tambahan `docType = 'EXR'`), `writeAuditLog`.
- `src/server/expenses.ts`: diekspor ulang untuk dipakai `expenseReports.ts` → `computeExpenseState`, `assertFiscalPeriodOrAppError`, `ensureExpenseCoaAccounts`, `resolveAssignedApproverId`, `findDuplicateExpenses`, `getTeamEmployeeIdsForApprover`, `buildActor`, `handleExpenseError`, `parseValidDate`, `parsePositiveInt`.
- `src/lib/pdfDocuments.ts` & `src/lib/documentPrint.ts`: diperluas agar PDF Bukti Klaim merender level **report** (header report, daftar baris biaya, total, approver, jurnal, tanda tangan).

---

## 3. Rencana Migrasi Data Lama (`027_expense_reports.sql`)

Migrasi dirancang **idempotent**, **non-destruktif**, dengan **RLS per company** identik pola `025_expenses.sql`:

1. **Backup sebelum eksekusi:** Ambil snapshot database / `pg_dump` minimal untuk tabel `expenses`, `expense_messages`, `payments`, `journal_entries`, dan `company_sequences` sebelum menerapkan `027_expense_reports.sql` di lingkungan produksi.
2. **Skema baru (tanpa menghapus kolom lama):**
   - `CREATE TABLE IF NOT EXISTS expense_reports (...)` dengan CHECK constraint `approval_state IN ('draft','submitted','approved','refused')` dan unique index `(company_id, report_number)`.
   - `ALTER TABLE expenses ADD COLUMN IF NOT EXISTS report_id INTEGER REFERENCES expense_reports(id) ON DELETE SET NULL;` + index `(company_id, report_id)`.
   - Kolom `payments.expense_report_id` nullable (bila opsi pembayaran parsial disetujui) **atau** tabel chatter `expense_report_messages` (dengan RLS per company yang sama seperti `expense_messages`).
   - Enable RLS pada `expense_reports` (dan tabel chatter report): `SELECT` via `company_id = ANY(app_selected_company_ids())`, `INSERT/UPDATE/DELETE` via `app_user_has_company_access(app_active_company_id()) AND company_id = app_active_company_id()`.
3. **Backfill data lama (idempotent — hanya memproses baris dengan `report_id IS NULL`):**
   - **Grup A (sudah memiliki `journal_entry_id IS NOT NULL`):**
     Kelompokkan berdasarkan `(company_id, employee_user_id, journal_entry_id)`. Buat **1 `expense_reports`** per grup (nomor urut `EXR/YYYY/NNNN` disinkronkan ke `company_sequences`), isi `accounting_date` dari tanggal jurnal/expense terbaru, salin `journal_entry_id`, `reversal_entry_id`, `payment_id`, `approval_state`, `approver_user_id`, `submitted_at`, `approved_at`, `refuse_reason`, `name = "<karyawan>: <min tgl> - <max tgl>"`. Lalu `UPDATE expenses SET report_id = <new_id>` untuk seluruh baris dalam grup tersebut.
     *Hasil:* biaya yang tadinya digabung dalam 1 jurnal karyawan tetap tergabung dalam 1 report dan status `posted`/`paid` tidak berubah.
   - **Grup B (`journal_entry_id IS NULL` dan `approval_state IN ('submitted', 'approved', 'refused')` atau `reversal_entry_id IS NOT NULL`):**
     Buat **1 `expense_reports` per baris biaya**, salin status & metadata approval/penolakan/reversal, lalu isi `expenses.report_id`.
     *Hasil:* seluruh biaya lama yang sedang menunggu approval / sudah disetujui / ditolak tetap memiliki status yang persis sama di UI baru.
   - **Grup C (`approval_state = 'draft'`, `journal_entry_id IS NULL`, `payment_id IS NULL`, `reversal_entry_id IS NULL`):**
     Biarkan `expenses.report_id = NULL` sehingga muncul sebagai **"To Submit"** di daftar *My Expenses*.
4. **Registrasi bootstrap:** Daftarkan `027_expense_reports.sql` di `src/db/bootstrap.ts` dan `runFastSchemaProbe` mengikuti pola `025_expenses.sql` dan `026_expense_attachments_private.sql`.
5. **Verifikasi pasca-migrasi (di `verify_expense_reports.ts`):** Bandingkan jumlah & status efektif seluruh baris `expenses` sebelum vs sesudah migrasi agar 0 baris berubah status.

---

## 4. Poin Keputusan untuk Dikonfirmasi Sebelum Langkah 1

Mohon konfirmasi 4 hal singkat berikut agar Langkah 1–3 sesuai ekspektasi:

1. **Campuran `payment_mode` dalam 1 report:** Rekomendasi Odoo adalah **1 report hanya berisi 1 metode bayar** (`own_account` *atau* `company_account`) agar posting menghasilkan 1 jurnal yang bersih (ke Hutang Karyawan *atau* langsung Kas/Bank). Setuju ditolak jika campur?
2. **Pembayaran parsial (`partial`):** Untuk menghitung `payment_status: 'not_paid' | 'partial' | 'paid'` secara akurat, boleh kita tambahkan kolom nullable `payments.expense_report_id` (tanpa mengubah data pembayaran lama)?
3. **Chatter level report:** Boleh membuat tabel `expense_report_messages` (dengan RLS sama seperti `expense_messages` dan kode `exp.rpt.msg.*` di `tracking_json`) daripada mengubah `expense_messages.expense_id` menjadi nullable?
4. **Input Total langsung (UI Langkah 3):** Saat pengguna mengetik `Total` langsung dengan pajak termasuk (*included taxes*), server akan menyimpan `quantity = 1`, `unit_amount = total`, dan menghitung pajak inklusif (`untaxed = round(total / (1 + rate/100))`, `tax = total - untaxed`) — seperti `splitExpenseInTx`. Setuju?

---

## 5. Catatan Sinkronisasi Git

Container `/app/applet` saat ini **tidak memiliki direktori `.git`**, sehingga `git commit`/`git push` dan pembacaan hash commit tidak dapat dilakukan dari shell. Gunakan tombol GitHub AI Studio untuk menyinkronkan `docs/expenses-report-audit.md`.

**Status: Menunggu konfirmasi sebelum melanjutkan ke Langkah 1 (`027_expense_reports.sql`).**
