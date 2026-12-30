# Panduan Lingkungan Staging (Supabase + Vercel Preview)

Panduan ini menjelaskan cara menyiapkan **project staging terpisah** untuk menguji skala **10.000 produk, 5.000 partner, 25.000 stock lot, dan 1.000 BoM** tanpa menyentuh database produksi.

> **Keamanan:** Jangan pernah menyimpan password database, token sesi, atau `SUPABASE_SERVICE_ROLE_KEY` di dalam repositori git. Gunakan placeholder berikut dan isi nilainya hanya di terminal lokal atau dashboard Vercel/Supabase.

---

## 1. Buat Project Supabase Staging

1. Buka [Supabase Dashboard](https://supabase.com/dashboard) → **New project**.
2. Beri nama yang jelas sebagai staging, misalnya **`herbal-erp-staging`**.
3. Pilih region yang sama dengan produksi (mis. `ap-southeast-1` / Singapore).
4. Simpan password database di password manager Anda.
5. Setelah project siap, catat **Project Ref** (kode acak 20 karakter) untuk **kedua** project:
   - **Staging (`STAGING_PROJECT_REF`):** buka project staging di Supabase Dashboard, salin kode di URL `https://supabase.com/dashboard/project/<STAGING_PROJECT_REF>` (atau **Project Settings → General → Reference ID**).
   - **Produksi (`PROD_PROJECT_REF` — WAJIB):** buka project **produksi** di Supabase Dashboard, salin kode di URL `https://supabase.com/dashboard/project/<PROD_PROJECT_REF>` (atau **Project Settings → General → Reference ID**). Jika ada lebih dari satu project produksi, pisahkan dengan koma di `PROD_DB_REFS`.
   
   Pada project **staging**, buka **Connect → Connection string (URI)** dan salin URL Postgres (session pooler atau direct connection):
   ```text
   postgresql://postgres.<STAGING_PROJECT_REF>:<STAGING_DB_PASSWORD>@<STAGING_HOST>:5432/postgres?sslmode=require
   ```
   *(Kode project pada direct connection juga terlihat di host `db.<STAGING_PROJECT_REF>.supabase.co`, sedangkan pada pooler terlihat di username `postgres.<STAGING_PROJECT_REF>`.)*
6. Buat dua bucket Storage (jika belum ada):
   - `company-logos` (sesuai kebutuhan preview logo)
   - `expense-receipts` (**Private** — wajib private, bukan public)

---

## 2. Jalankan Migrasi `001` – `030` Secara Berurutan

Seluruh migrasi berada di folder `src/db/migrations/` dan harus dijalankan **berurutan** dari `001` sampai `030`.

### Opsi A — Menggunakan `psql` (direkomendasikan)
```bash
export DATABASE_URL="postgresql://postgres.<STAGING_PROJECT_REF>:<STAGING_DB_PASSWORD>@<STAGING_HOST>:5432/postgres?sslmode=require"

for f in src/db/migrations/*.sql; do
  echo ">>> Running $f"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"
done
```

### Opsi B — Supabase SQL Editor
Jika tidak memakai `psql`, jalankan file satu per satu di **SQL Editor**:
1. `001_multi_company_v2.sql`
2. `002_multi_company_rls.sql`
3. `003_step2_rls_hardening.sql`
4. `004_step3_intercompany_so_po.sql`
5. `005_step4_manufacturing_inventory.sql`
6. `006_tahap1_so_mo_procurement.sql`
7. `007_step5_gr_qc_reject_return.sql`
8. `008_perf_indexes.sql`
9. `009_step6_delivery_invoice.sql`
10. `010_step7_accounting.sql`
11. `011_step8_reporting_perf.sql`
12. `012_phase2_user_preferences.sql`
13. `013_phase3_localization_preferences.sql`
14. `014_document_print_templates.sql`
15. `015_document_print_templates_v2.sql`
16. `016_mo_backorder.sql`
17. `017_workcenter_routing_workorder.sql`
18. `018_mo_state_consumption_lot_unique.sql`
19. `019_bom_kit_byproduct_subcontract.sql`
20. `020_scrap_unbuild_reorder_scheduler.sql`
21. `021_manual_lot_expiry.sql`
22. `022_mo_split_responsible.sql`
23. `023_purchase_order_priority.sql`
24. `024_po_messages.sql`
25. `025_expenses.sql`
26. `026_expense_attachments_private.sql`
27. `027_expense_reports.sql`
28. `028_repair.sql`
29. `029_repair_odoo_parity.sql`
30. `030_lookup_trgm_indexes.sql`

> **Catatan `030_lookup_trgm_indexes.sql`:** migrasi ini idempotent. Jika `pg_trgm` tersedia di Supabase, indeks GIN trigram otomatis dibuat; jika ekstensi tidak tersedia, migrasi tidak gagal dan menampilkan `NOTICE` sambil membuat indeks `lower(sku) text_pattern_ops`. Disarankan menjalankan `030` **dua kali** untuk membuktikan idempotency.

---

## 3. Isi Data Dummy Staging (10.000 Produk)

Login **sekali** ke aplikasi staging (agar baris awal `users` & `companies` terbentuk), lalu jalankan script seed dengan mengisi kode project dari URL Supabase ke `STAGING_PROJECT_REF` dan `PROD_PROJECT_REF`:

```bash
STAGING_CONFIRM=yes \
STAGING_PROJECT_REF="<STAGING_PROJECT_REF>" \
PROD_PROJECT_REF="<PRODUCTION_PROJECT_REF>" \
DATABASE_URL="postgresql://postgres.<STAGING_PROJECT_REF>:<STAGING_DB_PASSWORD>@<STAGING_HOST>:5432/postgres?sslmode=require" \
npx tsx scripts/seed-staging.ts
```

Contoh jika URL project staging adalah `https://supabase.com/dashboard/project/abcdefghij1234567890` dan URL project produksi adalah `https://supabase.com/dashboard/project/zyxwvutsrq0987654321`, isi `STAGING_PROJECT_REF="abcdefghij1234567890"` dan `PROD_PROJECT_REF="zyxwvutsrq0987654321"`.

Perlindungan bawaan `scripts/seed-staging.ts`:
- Menolak jalan jika `STAGING_CONFIRM` bukan `yes`.
- **Wajib** mengisi `PROD_PROJECT_REF` (atau `PROD_DB_REFS`). Jika kosong, skrip langsung menolak jalan dengan pesan agar kode project produksi diisi terlebih dahulu untuk diblokir.
- Menolak jalan jika `STAGING_PROJECT_REF` sama dengan `PROD_PROJECT_REF` atau ada di `PROD_DB_REFS`.
- Menolak jalan jika `DATABASE_URL` cocok dengan `PROD_PROJECT_REF` / `PROD_DB_REFS` atau mengandung penanda produksi (`prod`, `production`, `live`, `main`).
- Mewajibkan salah satu terpenuhi: host / username pooler di `DATABASE_URL` mengandung `STAGING_PROJECT_REF`, **atau** (alternatif untuk lingkungan lokal/kustom) mengandung kata `staging`, `stg`, `stage`, maupun `localhost`/`127.0.0.1`.
- **Idempotent:** memakai prefix deterministik (`STG-PRD-*`, `[STG-*]`, `STG-LOT-*`, `STG-BOM-*`). Menjalankan ulang script tidak akan menduplikasi data.
- Sekitar **20%** lot stok sengaja dibuat `qty_on_hand = 0` untuk menguji penyembunyian default pada `/api/inventory/lots` (toggle `includeZero=1`).

---

## 4. Deploy Preview Vercel dengan Env Staging

Di **Vercel Dashboard → Project → Settings → Environment Variables**, atur variabel berikut **khusus scope `Preview`** (jangan ubah scope `Production` dulu):

| Variabel | Scope `Preview` (Staging) | Scope `Production` |
| :--- | :--- | :--- |
| `DATABASE_URL` | `<STAGING_POSTGRES_URI>` | *(tetap milik produksi)* |
| `SUPABASE_URL` | `<STAGING_SUPABASE_URL>` | *(tetap milik produksi)* |
| `SUPABASE_SERVICE_ROLE_KEY` | `<STAGING_SERVICE_ROLE_KEY>` | *(tetap milik produksi)* |
| `SUPABASE_STORAGE_BUCKET` | `company-logos` | *(tetap milik produksi)* |
| `SUPABASE_EXPENSE_BUCKET` | `expense-receipts` | *(tetap milik produksi)* |
| `WORKSPACE_LITE_MODE` | `off` dulu untuk baseline, lalu `on` untuk uji shell | **`off`** *(jangan aktifkan dulu)* |

Deploy branch kerja sebagai **Preview Deployment** dan catat URL preview-nya (mis. `https://<preview-host>.vercel.app`).

---

## 5. Jalankan Benchmark Sebelum & Sesudah

Ambil token sesi dari browser DevTools pada aplikasi staging (jangan disimpan ke file repo), lalu jalankan:

### A. Baseline (`WORKSPACE_LITE_MODE=off`)
```bash
BENCH_BASE_URL="https://<preview-host>.vercel.app" \
BENCH_TOKEN="<SESSION_TOKEN_STAGING>" \
BENCH_COMPANY_ID="<COMPANY_ID>" \
BENCH_RUNS="3" \
npx tsx scripts/bench-workspace.ts
```

### B. Mode Shell (`WORKSPACE_LITE_MODE=on` di Vercel Preview)
Ubah `WORKSPACE_LITE_MODE` menjadi `on` di **Preview** env (tanpa perlu mengubah kode), tunggu deployment/config refresh, lalu jalankan perintah benchmark yang sama lagi.

Yang perlu dicatat & dibandingkan dari tabel output:
- **`workspace (full)` vs `workspace?modules=*` vs `workspace?mode=shell`** (ukuran Raw, Gzip, Avg/Max ms, dan `Heaviest Keys`).
- Pastikan tidak ada endpoint baru yang mendekati batas respons Vercel Function **4.5 MB**.
- Endpoint paginasi (`/api/products?limit=30`, `/api/partners?limit=30`, `/api/boms?limit=30`, `/api/inventory/lots?limit=30`) seharusnya stabil di bawah **50 KB** mentah dan < 250 ms.
- Uji juga toggle lot kosong: bandingkan `GET /api/inventory/lots?limit=30` (menyembunyikan `qty_on_hand = 0`) vs `GET /api/inventory/lots?limit=30&includeZero=1`.

---

## 6. Prosedur Rollback Cepat

Jika saat pengujian ditemukan layar bermasalah:
1. Ubah `WORKSPACE_LITE_MODE` kembali ke `off` di dashboard env Vercel.
2. `GET /api/workspace?mode=shell` otomatis kembali mengembalikan payload penuh legacy **tanpa mengubah kode**.
3. `/api/lookup/*` tidak terpengaruh sama sekali oleh flag ini.
