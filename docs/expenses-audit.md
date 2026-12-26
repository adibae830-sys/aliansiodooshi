# Audit Modul Expenses (Biaya Karyawan) — LANGKAH 0

Dokumen ini merupakan hasil audit read-only sebelum memulai **Tahap 1 (Database `025_expenses.sql`)** untuk modul **Expenses (Biaya Karyawan)** bergaya Odoo 19 `hr_expense` di HerbaMaklon ERP. Tidak ada kode aplikasi yang diubah pada tahap ini.

---

## 1. Helper Jurnal, Pembayaran, & Penomoran yang Dipakai Ulang

**Prinsip:** Jangan menulis ulang logika pembuatan, validasi keseimbangan, periode fiskal, posting, atau reversal jurnal. Semua operasi akuntansi wajib memanggil helper yang sudah ada di `src/db/step7.ts`, `src/db/coa.ts`, dan `src/db/companies.ts`.

| Kebutuhan | Helper Existing | Lokasi | Catatan & Aturan Wajib |
| --- | --- | --- | --- |
| Validasi periode fiskal terbuka | `assertOpenFiscalPeriod(txOrDb, companyId, entryDate)` | `src/db/step7.ts:73` | Menolak posting jika `fiscal_periods.status` adalah `'locked'` atau `'closed'`. Mengembalikan `fiscalPeriodId \| null`. |
| Buat & post jurnal seimbang | `createAndPostJournalEntryInTx(tx, input)` | `src/db/step7.ts:109` | Menerima `companyId`, `journalId`, `entryDate`, `ref`, `sourceDocType`, `sourceDocId`, `intercompanyTxId`, `reversalOfId`, `notes`, `actorUserId`, `autoPost`, `lines[]`. Otomatis: (1) pembulatan integer rupiah `Math.round`, (2) minimal 2 baris, (3) melarang Debit & Credit > 0 di baris yang sama, (4) cek `totalDebit === totalCredit > 0`, (5) verifikasi semua `accountId` milik `companyId` (isolasi GL), (6) cek periode fiskal terbuka bila `autoPost`, (7) generate nomor `JRN` via `getNextCompanySequence`, (8) insert `draft` lalu insert `journal_items` lalu update `posted` agar constraint trigger DB `trg_journal_entry_balanced` (`010_step7_accounting.sql:172`) melihat item lengkap. |
| Posting jurnal draft yang sudah ada | `postJournalEntry(userId, journalEntryId, ctx)` | `src/db/step7.ts:1441` | Lock baris `FOR UPDATE`, cek keseimbangan, cek periode fiskal, ubah ke `posted`, tulis audit log. |
| Reversal / pembatalan jurnal posted | `reverseJournalEntry(userId, journalEntryId, input, ctx)` | `src/db/step7.ts:1503` | Lock baris `FOR UPDATE`, menolak jika sudah `reversed` atau bukan `posted`. Membuat jurnal pembalik otomatis lewat `createAndPostJournalEntryInTx` dengan `reversalOfId: orig.id`, `sourceDocType: '${orig.sourceDocType}_reversal'`, membalik debit↔credit tiap item, menandai jurnal asal `state = 'reversed'`, dan menulis audit log. **Catatan:** bila dipakai saat reset expense yang sudah diposting/dibayar, helper ini sudah siap dipakai langsung. |
| Pembuatan jurnal manual | `createManualJournalEntry(userId, input, ctx)` | `src/db/step7.ts:1374` | Pembungkus transaksi `createAndPostJournalEntryInTx` + `writeAuditLog`. |
| Pola jurnal pembayaran | `createPaymentJournalInTx(tx, userId, input, ctx)` | `src/db/step7.ts:521` | **Catatan penting:** signature saat ini terikat pada `input.invoice` (`invoices.$inferSelect`) dan memilih akun lawan AR/AP. Untuk **expenses** (`company_account` langsung bayar, atau `/pay` atas `own_account` yang mengkredit Bank/Kas dan mendebit `"Hutang ke Karyawan"`), **jangan memodifikasi kontrak `createPaymentJournalInTx` yang dipakai invoice**; insert baris `payments` (dengan `paymentNumber` dari `getNextCompanySequence(tx, companyId, 'PAY', year)`, `paymentType: 'outbound'`, `invoiceId: null`) dan panggil **`createAndPostJournalEntryInTx`** langsung di dalam transaksi yang sama dengan `sourceDocType: 'expense_payment'` / `'expense'`. |
| Penomoran dokumen per company | `getNextCompanySequence(txOrDb, companyId, docType, fiscalYear)` | `src/db/companies.ts:1323` | Format default: `${companyCode}/${docType}/${fiscalYear}/${padded}`. Untuk Expense gunakan `docType = 'EXP'` (bisa custom prefix `EXP` di `company_sequences` atau format `EXP/2026/0001`). **Catatan:** `company_sequences.doc_type` di `schema.ts:125` adalah `text` bebas (bukan enum DB ketat), namun komentar di schema mencantumkan daftar konvensi. |
| Inisialisasi COA & jurnal default | `ensureCompanyAccountingDefaults(tx, userId, companyId, code, role)` | `src/db/coa.ts` | Memastikan jurnal (`SAL`, `PUR`, `BNK1`, `CSH1`, `MISC`, `INV`), pajak, rekening bank, periode fiskal, dan `company_accounting_configs` tersedia untuk setiap perusahaan. |
| Audit log transaksi | `writeAuditLog(txOrDb, input)` | `src/db/companies.ts:1527` | Non-blocking, sudah dipakai di semua operasi akuntansi dan akses user. |

### Temuan COA Default (`src/db/coa.ts`)

Pengecekan seluruh `DEFAULT_INDONESIAN_COA` (`src/db/coa.ts:85–148`):
- Akun **`"Hutang ke Karyawan"` belum ada** (yang tersedia saat ini: `21410010 Biaya yang Masih Harus Dibayar` dan `21410020 Utang Gaji & Tunjangan`).
- Akun **`"Biaya Perjalanan/Operasional"` belum ada** (yang tersedia saat ini: `61500010 Beban Pengiriman & Ekspedisi`, `61600010 Beban Perlengkapan Kantor & ATK`).
- **Usulan kode non-bentrok untuk Tahap 2 (`src/db/coa.ts` + `criticalCodes` baris 202–217):**
  - `21410030` — `Hutang ke Karyawan` (`accountType: 'Utang'`, `allowReconcile: true`)
  - `61700010` — `Biaya Perjalanan & Operasional` (`accountType: 'Beban'`, `allowReconcile: false`)
  - Idempotent untuk semua company lewat `ensureDefaultChartOfAccounts` (`src/db/coa.ts:200–230`) dan/atau seed SQL di migrasi `025_expenses.sql`.

---

## 2. Sistem Permission per Modul & Aksi

### Arsitektur Permission Existing

1. **Daftar modul kanonik:** `ALL_ERP_MODULES` di `src/db/users.ts:13–23`:
   ```ts
   ['sales', 'invoicing', 'purchase', 'inventory', 'manufacturing', 'quality', 'shopfloor', 'contacts', 'settings']
   ```
2. **Level & aksi per perusahaan:** tabel `user_companies` (`src/db/schema.ts:83`):
   - `role`: `'admin' | 'sales' | 'purchasing' | 'manufacturing' | 'production_leader' | 'warehouse' | 'accounting' | 'qc' | 'staff'`
   - `approvalLevel`: integer (`0=Staff, 1=Lead, 2=Manager, 3=Finance/Director, 9=Admin`)
   - `allowedModulesJson`: JSON array string modul yang diizinkan di perusahaan tersebut.
   - `allowedActionsJson`: JSON object string `{ [moduleKey]: string[] }` (default `'{}'`). Bila kosong, fallback ke `defaultActionsForRole(access.role, company.companyRole)` (`src/db/companies.ts:463–467`).
3. **Katalog aksi:** `MODULE_ACTION_CATALOG` di `src/db/companies.ts:83–159`.
4. **Default modul/aksi per role:** `defaultModulesForRoleByCompany` (`src/db/companies.ts:161–196`) dan `defaultActionsForRole` (`src/db/companies.ts:198`).
5. **Middleware Express (`src/middleware/auth.ts`):**
   - `requireAuth` (`:179`) → memvalidasi sesi, memuat `req.activeCompany`, `req.allowedCompanies`, `req.allowedCompanyIds`, `req.selectedCompanyIds`.
   - `requireCompanyContext(options?)` (`:280`) → memastikan user `approved`, punya company aktif & aktif di `user_companies`, opsional cek `allowedCompanyRoles`.
   - `requireModule(...allowedModules)` (`:406`) → cek modul di `req.activeCompany.allowedModules` (admin selalu bypass).
   - `requirePermission(moduleKey, actionKey?, minApprovalLevel?, options?)` (`:451`) → cek modul + aksi di `req.activeCompany.allowedActions[moduleKey]` + `approvalLevel` + opsional `requireCrossCompanyFinanceIfHomeShi`. Admin selalu bypass (`:369`).
   - `requireAnyPermission(requirements[])` (`:467`) → OR dari beberapa `PermissionRequirement`.
   - `hasCompanyPermission(req, perm)` (`:504`) → helper sinkron untuk cek permission di dalam handler.

### Cara Menambah Modul `'expenses'` (Tahap 2 & Tahap 3)

1. **`src/db/users.ts`**: tambahkan `'expenses'` ke `ALL_ERP_MODULES`.
2. **`src/db/companies.ts`**:
   - Tambahkan entri `expenses` ke `MODULE_ACTION_CATALOG` dengan 8 aksi:
     `view_own`, `create`, `submit`, `approve_team`, `approve_all`, `post`, `pay`, `configure`.
   - Tambahkan `'expenses'` pada `defaultModulesForRoleByCompany` (tersedia untuk semua perusahaan, **termasuk `trading`**, berbeda dengan `manufacturing`/`quality`/`shopfloor` yang difilter di trading).
   - Tambahkan mapping aksi `expenses` di `defaultActionsForRole`:
     - Employee (`staff`, `sales`, `purchasing`, `manufacturing`, `warehouse`, `qc`): `['view_own', 'create', 'submit']`
     - Team Approver (`production_leader` / `approvalLevel >= 1`): tambah `'approve_team'`
     - Accounting (`accounting`): `['view_own', 'create', 'submit', 'approve_all', 'post', 'pay']`
     - Admin (`admin`): semua 8 aksi + `'configure'`
3. **`src/server/createApp.ts`**:
   - Pasang route `/api/expenses/*` dengan rantai middleware:
     `requireAuth, requireCompanyContext(), requirePermission('expenses', '<aksi>'), withCompanyContext(async (req, res) => { ... })`
   - Untuk endpoint yang boleh diakses lebih dari satu peran aksi (mis. list/detail), gunakan `requireAnyPermission` atau cek `hasCompanyPermission(req, { module: 'expenses', action: 'approve_all' })` / `'post'` di handler untuk menentukan scope data (`own` vs `team` vs `all`).
4. **UI (`src/App.tsx`, `src/components/odoo/OdooAppSwitcher.tsx`, `src/components/odoo/OdooSettingsView.tsx`)**:
   - Tambahkan `'expenses'` pada tipe `OdooAppKey`, daftar ikon & label di `OdooAppSwitcher.tsx`, sub-menu & state di `App.tsx`, serta matriks akses di `OdooSettingsView.tsx` (modul & katalog aksi).
   - **Penting:** pastikan `'expenses'` **tidak** dimasukkan ke array filter khusus non-trading `['manufacturing', 'quality', 'shopfloor']`.

---

## 3. Cara RLS & `withCompanyContext` Bekerja

### Alur Transaksi & GUC Transaction-Local

1. `withCompanyContext(handler)` (`src/middleware/auth.ts:519`) membungkus seluruh eksekusi handler Express dalam `runWithCompanyDbContext(...)` (`src/db/index.ts`), lalu menunda pengiriman respons (`bufferedRes`) sampai transaksi PostgreSQL commit dengan bersih.
2. `runWithCompanyDbContext` membuka satu `db.transaction` dan mengeksekusi `set_config(..., true)` (transaction-local):
   - `app.current_user_id`
   - `app.active_company_id`
   - `app.allowed_company_ids` (CSV)
   - `app.selected_company_ids` (CSV)
3. Objek `db` (`src/db/index.ts`) adalah `Proxy` yang otomatis mengarah ke transaksi aktif `tx` saat berada di dalam `withCompanyContext`.
4. `runDbTasks(tasks)` menjalankan query secara sekuensial saat di dalam transaksi (satu `PoolClient`), atau paralel di luar transaksi.
5. Note tambahan: `src/db/companies.ts:1557` juga mengekspor helper raw-`PoolClient` bernama `withCompanyDbContext` untuk kebutuhan query `pg` langsung.

### Fungsi SQL Helper RLS (`src/db/migrations/003_step2_rls_hardening.sql:11–56`)

- `app_current_user_id() RETURNS INTEGER`
- `app_active_company_id() RETURNS INTEGER`
- `app_user_has_company_access(target_company_id INTEGER) RETURNS BOOLEAN` (memeriksa `user_companies.is_active = true`)
- `app_active_company_role() RETURNS TEXT`
- `app_selected_company_ids() RETURNS INTEGER[]` (tervalidasi via `app_user_has_company_access`)

### Pola Policy RLS untuk `025_expenses.sql`

Mengikuti pola tabel strict single-company (`010_step7_accounting.sql:179–184`) untuk data transaksi biaya & kategori, dan pola `024_po_messages.sql:39–81` untuk tabel anak (`expense_attachments`, `expense_messages`):

- **`expense_categories`, `expenses`**:
  ```sql
  ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS rls_expenses_select ON expenses;
  CREATE POLICY rls_expenses_select ON expenses FOR SELECT
    USING (company_id = ANY(app_selected_company_ids()));
  DROP POLICY IF EXISTS rls_expenses_write ON expenses;
  -- split INSERT / UPDATE / DELETE dengan:
  -- company_id = app_active_company_id() AND app_user_has_company_access(company_id)
  ```
- **`expense_attachments`, `expense_messages`**:
  - `SELECT`: `company_id = ANY(app_selected_company_ids())`
  - `INSERT/UPDATE/DELETE`: `app_user_has_company_access(app_active_company_id()) AND company_id = app_active_company_id()`
- **Migrasi otomatis (`src/db/bootstrap.ts`)**:
  - `bootstrap.ts` memiliki pengecekan skema dan eksekusi file migrasi berurutan (terakhir `024_po_messages.sql` di baris 462 & 654). Saat Tahap 1 dibuat, registrasikan pemeriksaan & eksekusi idempotent `025_expenses.sql` di `src/db/bootstrap.ts` agar konsisten dengan migrasi sebelumnya.

---

## 4. Status Tabel Karyawan (`employees`)

Hasil pemeriksaan seluruh **67 definisi `pgTable(...)`** di `src/db/schema.ts`:
- **Tidak ada tabel `employees`** di database saat ini.
- Identitas pengguna & keanggotaan perusahaan sudah dikelola oleh:
  - `users` (`src/db/schema.ts:18`) — `id`, `uid`, `email`, `displayName`, `role`, `department`, `approvalStatus`, `allowedModulesJson`, `workspaceOwnerId`, `createdAt`.
  - `user_companies` (`src/db/schema.ts:83`) — relasi many-to-many user ↔ company beserta `role`, `department`, `approvalLevel`, `allowedModulesJson`, `allowedActionsJson`, `isDefault`, `isActive`.
  - `partners` (`src/db/schema.ts:177`) — entitas mitra/kontak eksternal & internal (`partnerType`, `email`, `phone`, dll.), tersedia jika suatu saat perlu menautkan `partner_id` pada `journal_items`.

**Rekomendasi Tahap 1 (tanpa tabel `employees` baru):**
- Gunakan `employee_user_id INTEGER NOT NULL REFERENCES users(id)` pada tabel `expenses`.
- Tambahkan kolom nullable **`expense_approver_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL`** pada tabel **`user_companies`** (bukan hanya `users`), sehingga satu pengguna bisa memiliki approver biaya berbeda di tiap entitas hukum (mis. SHI vs Trading).
- Saat memposting jurnal `own_account`, kolom `journal_items.partner_id` boleh `NULL` atau opsional tertaut ke `partners.id` karyawan bila sudah tersedia; identitas karyawan tetap akurat lewat `expenses.employee_user_id`.

---

## 5. Temuan Pendukung untuk Tahap 1–5

1. **Nomor migrasi berikutnya:** Migrasi terakhir di `src/db/migrations/` adalah **`024_po_messages.sql`** → migrasi baru adalah **`025_expenses.sql`**.
2. **Upload struk / lampiran:** Helper existing `src/lib/supabaseStorage.ts` (`resolveSupabaseStorageConfig`, `StorageUploadError`) dan client `apiUploadBinary` (`src/lib/api.ts:119`) dapat dipakai ulang. Namun `detectAllowedLogoImage` (`src/lib/supabaseStorage.ts:68`) hanya menerima PNG/JPG/WEBP maks 2MB untuk logo; untuk `expense_attachments` tambahkan helper khusus (mis. `uploadExpenseReceiptToSupabase`) dengan path `expenses/{companyId}/{expenseId}/{uuid}.{ext}` dan dukungan MIME PDF + gambar.
3. **Chatter:** Gunakan pola `po_messages` (`src/db/schema.ts:1217`, `024_po_messages.sql`) dan komponen `OdooPurchaseChatter` untuk `expense_messages`.
4. **Error handling & i18n:** Gunakan `AppError` / `appError` / `sendErrorResponse` (`src/server/errors.ts`) dengan kode `err.expense.*` terdaftar di `ERROR_CODES` dan `src/lib/i18n.tsx` (`id`/`en`), lalu verifikasi dengan `npm run check:i18n`.
5. **Keterbatasan environment Git:** Direktori `/app/applet` saat ini **bukan repository Git** (`git status` mengembalikan `fatal: not a git repository`). Oleh karena itu, langkah **`git commit` dan `git push` tidak dapat dijalankan dari shell container ini**; sinkronisasi/commit ke GitHub perlu dilakukan melalui panel GitHub AI Studio.

---

## Kesiapan Tahap 1

Audit selesai dan seluruh titik integrasi (jurnal, sequence, COA, permission, RLS, strategi tanpa tabel `employees`, storage, chatter, error/i18n, migrasi `025_expenses.sql`) sudah terpetakan. Menunggu konfirmasi sebelum mulai **Tahap 1: Database (`025_expenses.sql`)**.
