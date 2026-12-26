# Panduan Modul Expenses (Biaya Karyawan)

Modul **Expenses** mengelola klaim biaya operasional dan reimburse karyawan mengikuti alur `hr_expense` Odoo 19 dengan isolasi multi-perusahaan (RLS PostgreSQL), posting jurnal terintegrasi, dan penyimpanan struk privat.

## 1. Alur Status & Jurnal

Status klaim **diturunkan otomatis** dari kolom `approval_state`, `journal_entry_id`, `reversal_entry_id`, dan `payment_id`:

`Draft` → `Diajukan` (`submitted`) → `Disetujui` (`approved`) → `Diposting` (`posted`) → `Dibayar` (`paid`)  
*(Cabang penolakan: `Diajukan` → `Ditolak` / `refused`, wajib alasan. Reset dari `Diposting`/`Dibayar` otomatis membuat jurnal balik / reversal.)*

- **Reimburse Karyawan (`own_account`)**:
  - **Posting**: dikelompokkan **1 jurnal per karyawan** (Debit biaya `61700010` / akun kategori + pajak jika ada, Kredit Hutang ke Karyawan `21410030`).
  - **Pembayaran**: membuat dokumen `payments` (sequence `PAY`) dan jurnal pelunasan (Debit `21410030`, Kredit Kas/Bank).
- **Kas / Kartu Perusahaan (`company_account`)**:
  - Saat **Posting**, langsung dianggap `paid` dan menerbitkan dokumen pembayaran keluar (Debit biaya, Kredit Kas/Bank).
- **Auto-Approve**: bila karyawan tidak memiliki approver pada `user_companies.expense_approver_user_id`, pengajuan langsung berpindah ke `Disetujui`.
- **Anti Self-Approve**: pengguna non-admin tidak dapat menyetujui klaim miliknya sendiri.
- **Deteksi Duplikat**: klaim dengan tanggal, nominal, kategori, dan karyawan serupa memunculkan banner peringatan dan membutuhkan `confirmDuplicate: true`.
- **Periode Fiskal**: seluruh posting dan reversal melewati validasi `assertOpenFiscalPeriod`.

## 2. Peran & Hak Akses (`expenses`)

| Aksi | Fungsi |
| :--- | :--- |
| `view_own` | Melihat klaim milik sendiri (**Biaya Saya**) |
| `create` | Membuat, mengubah (saat `Draft`), split, upload struk, menghapus `Draft`/`Ditolak` |
| `submit` | Mengajukan klaim `Draft` untuk persetujuan |
| `approve_team` | Menyetujui/menolak klaim karyawan yang menunjuknya sebagai approver |
| `approve_all` | Menyetujui/menolak dan melihat semua klaim perusahaan |
| `post` | Memposting jurnal klaim yang sudah disetujui (**Menunggu Posting**) |
| `pay` | Memproses pembayaran reimburse karyawan (`own_account`) |
| `configure` | Mengelola **Kategori Biaya** dan **Konfigurasi Approver** per perusahaan |

Karyawan biasa hanya melihat menu **Biaya Saya**. Admin perusahaan selalu memiliki seluruh aksi.

## 3. Akun COA Default

Disediakan otomatis untuk perusahaan baru (`src/db/coa.ts`) dan perusahaan lama (`025_expenses.sql`):
- **`21410030`** — Hutang ke Karyawan (kredit saat posting reimburse `own_account`).
- **`61700010`** — Biaya Perjalanan / Operasional (akun default kategori biaya).

## 4. Lampiran Struk Privat (Supabase Storage)

Struk **tidak** disimpan di bucket publik `company-logos`. Migrasi `026_expense_attachments_private.sql` menjadikan `expense_attachments.public_url` nullable; server hanya menyimpan `storage_bucket` dan `storage_path` (`expenses/{companyId}/{expenseId}/{uuid}.{ext}`).

- **Bucket privat**: default **`expense-receipts`** (harus `public: false`; helper server otomatis mencoba membuat bucket privat jika belum ada, dan menolak upload ke bucket publik).
- **Environment variable server** (jangan diberi prefix `VITE_` atau `NEXT_PUBLIC_` untuk secret key):
  - `SUPABASE_URL` *(atau fallback `NEXT_PUBLIC_SUPABASE_URL`)*
  - `SUPABASE_SERVICE_ROLE_KEY` *(atau fallback `SUPABASE_SECRET_KEY`)*
  - `SUPABASE_EXPENSE_BUCKET` *(opsional, default `expense-receipts`)*
- **Validasi file**: PDF, PNG, JPG/JPEG, WEBP, maksimal **5 MB** per file, divalidasi dengan *magic bytes* di server (terpisah dari validasi logo).
- **Akses file**: browser membuka/mempratinjau struk lewat `GET /api/expenses/:id/attachments/:attachmentId/url` (`Cache-Control: no-store`), yang memverifikasi kepemilikan/peran/perusahaan lalu mengembalikan **signed URL 5 menit**.

## 5. Cetak PDF & Ekspor

- **Bukti Klaim Biaya (PDF)**:
  - Per klaim melalui `DocumentPdfActionGroup` (`docType="expense_claim"`, endpoint `GET /api/documents/expense_claim/:id/pdf`).
  - Gabungan dari daftar terpilih (`Aksi → Cetak Bukti Klaim (per Klaim)` atau `Cetak Gabungan per Jurnal`) lewat `POST /api/expenses/print-combined`.
  - Mendukung bahasa ID/EN (header `X-Document-Language`), logo & nama perusahaan aktif, detail klaim, approver + tanggal approve, nomor jurnal, serta 3 kolom tanda tangan (**Karyawan / Approver / Akuntan**).
- **Ekspor Daftar**: `OdooExportDialog` mencakup nomor klaim, tanggal, deskripsi, kategori, karyawan, approver, tanggal approve, status, cara bayar, qty, harga satuan, subtotal, pajak, total, referensi, ID jurnal/pembayaran, dan alasan penolakan.

## 6. Cara Menguji

```bash
# Audit i18n dan teks hardcoded
npm run check:i18n
npx tsx scripts/find-hardcoded-text.ts

# Uji statis, validasi magic bytes, RBAC signed URL, dan (bila DATABASE_URL tersedia) skenario DB live
npx tsx verify_expenses.ts

# Typecheck & build frontend + server bundle (api/_server.cjs)
npm run lint
npm run build
```

Skenario uji manual singkat:
1. Buat draft klaim sebagai karyawan, lampirkan PDF/PNG, verifikasi pratinjau lewat modal signed URL.
2. Ajukan klaim → pastikan muncul di **Menunggu Approval** bagi approver (atau auto-approve jika approver kosong).
3. Coba approve klaim sendiri sebagai non-admin → harus ditolak (`err.expenses.cannotSelfApprove`).
4. Coba tolak tanpa alasan → harus ditolak (`err.expenses.refuseReasonRequired`).
5. Posting 2 klaim `own_account` dari karyawan yang sama → verifikasi hanya 1 jurnal terbentuk dengan Debit = Kredit, lalu bayar dan cetak **Bukti Klaim Biaya** (per klaim & gabungan per jurnal).
6. Reset klaim yang sudah diposting/dibayar → verifikasi jurnal reversal terbuat dan status kembali ke `Draft`.
7. Pindah ke perusahaan lain → pastikan klaim & signed URL perusahaan sebelumnya tidak dapat diakses.
