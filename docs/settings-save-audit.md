# Audit Tombol Simpan Modul Pengaturan (Langkah 0)

Dokumen ini memetakan **seluruh tombol simpan, ubah, buat baru, reset, dan aksi langsung** yang ada saat ini pada modul Pengaturan sebelum penerapan sistem simpan terpadu (`usePendingChanges` / `SettingsSaveProvider`). Tidak ada kode aplikasi yang diubah pada tahap ini.

---

## 1. Ringkasan Temuan Utama

Saat ini penyimpanan tersebar di **9 titik tombol Simpan/Submit** (6 mengedit data yang sudah ada, 3 membuat record baru) ditambah beberapa tombol aksi langsung (reset, toggle, hapus, lock, test, upload logo).

Masalah yang ditemukan:
1. **Tidak ada bar simpan tunggal**: control bar atas di `OdooSettingsView.tsx` (baris 1097–1120) **disembunyikan** saat berada di tab `personal` dan `print_templates`, dan tombol `Save` atas hanya menyimpan `companySettings`.
2. **Tidak ada dirty state terpusat**: hampir semua tombol simpan selalu aktif (kecuali tombol simpan `company-sequences` yang membandingkan field lokal dan `DocumentPrintTemplatesPanel` yang memakai boolean `dirty` lokal tanpa deep-equal terhadap snapshot server).
3. **Potensi konflik & kehilangan perubahan**:
   - Mengedit di 2 tab/bagian (mis. General + Access Matrix atau General + Company Profile) lalu hanya mengklik salah satu tombol akan membiarkan perubahan di bagian lain tidak tersimpan tanpa peringatan.
   - Berpindah sub-menu, akun user, perusahaan, atau menutup halaman (`beforeunload`) tidak memunculkan konfirmasi perubahan belum disimpan.
   - `displayName` milik user sendiri berada di **dua state terhubung** (`General` dan header `UserAccessManagementPanel` saat memilih akun sendiri), dan keduanya memanggil `handleSaveAllSettings` (`PUT /api/settings`).
4. **Error handling saat integrasi berurutan (perlu diperhatikan di Langkah 1)**: `onSavePersonalPreferences` (`src/App.tsx:5609–5627`) menangkap error di dalam `try/catch` dan menampilkan toast tanpa `throw` ulang. Runner terpadu nanti harus memastikan setiap fungsi `save()` melempar error (atau mengembalikan `{ ok: false, error }`) agar bagian yang gagal tetap berstatus **dirty** dan tidak dilaporkan sukses.

---

## 2. Daftar Lengkap Tombol Simpan (Edit & Buat Baru)

| # | Sub-menu | Label Tombol Saat Ini | File & Baris | Fungsi Handler | Endpoint & Method | Data yang Disimpan | Jenis | Risiko & Catatan |
|---|---|---|---|---|---|---|---|---|
| 1 | General / Appearance / Users / Integrations (bar atas) | `t('settings.saveAll')` ("Save Settings" / "Simpan Pengaturan") | `src/components/odoo/OdooSettingsView.tsx:1102–1110` | `handleSaveAllSettings` (baris 950–969) → `onSaveSettings` (`src/App.tsx:5313`) | `PUT /api/settings` | `displayName`, `companyName`, `companyPhone`, `companyEmail`, `companyAddress`, `bpomFacilityCode`, `defaultTaxRate`, `defaultDpPercent`, `defaultLeadDays`, `autoTriggerMto`, `invoiceFooterNote`, `accentColor`, `uiDensity`, `showSalesSummary`, `visibleApps`, `appLabels` | **Edit** | Selalu aktif tanpa dirty check; tidak menyimpan tab lain (`companyProfiles`, `sequences`, `accessMatrix`, `personal`, `printTemplates`). Juga ikut dipanggil oleh `onSaveSelfProfile` dari `UserAccessManagementPanel`. |
| 2 | General (kartu tiap perusahaan) | `Simpan Profil {code}` | `src/components/odoo/OdooSettingsView.tsx:2082–2097` | `onUpdateCompanyProfile(c.id, draft)` (`src/App.tsx:5475–5487`) | `PATCH /api/companies/:companyId` | `code`, `legalName`, `shortName`, `companyRole`, `npwp`, `phone`, `email`, `address`, `bpomFacilityCode`, `isActive` | **Edit** | Selalu aktif walau tidak ada perubahan; tiap kartu perusahaan menyimpan terpisah sehingga mudah terlewat jika mengedit >1 perusahaan. Di Langkah 1 harus melacak dirty per `companyId`. |
| 3 | General (tabel Penomoran Dokumen) | `Simpan` | `src/components/odoo/OdooSettingsView.tsx:2225–2250` | Inline `onClick` → `onUpdateCompanySequence(seq.id, payload)` (`src/App.tsx:5555–5568`) + `loadCompanySequences()` | `PATCH /api/company-sequences/:sequenceId` | `prefix`, `padding`, `nextNumber` | **Edit** | Sudah punya cek `changed` lokal per baris, tetapi terpisah per baris sehingga mengedit beberapa sequence memerlukan klik satu per satu. Validasi `nextNumber >= seq.nextNumber` wajib tetap dipertahankan. |
| 4 | Users & Companies (footer panel akses) | `t('access.footer.saveChanges')` / `t('access.footer.approveAndSave')` (untuk akun `pending`) | `src/components/odoo/UserAccessManagementPanel.tsx:1763–1784` | `handleSaveAllChanges` (baris 779–847) → `onSaveSelfProfile` (jika `isSelf`), `onUpdateUserAccess`, `onUpdateUserCompanies` | `PUT /api/settings` (bila `isSelf` & `displayName` berubah), `PATCH /api/admin/users/:targetUserId/access`, `PUT /api/admin/users/:targetUserId/companies` | `approvalStatus`, `role`, `department`, `allowedModules`, array `assignments` multi-company (`isActive`, `role`, `department`, `approvalLevel`, `allowedModules`, `allowedActions`, `canCrossCompanyFinance`, `isDefault`) | **Edit** | Tidak ada dirty check; saat berpindah akun di daftar kiri atau perusahaan di tab, perubahan sementara tidak diperingatkan. Bila `PATCH .../access` berhasil lalu `PUT .../companies` gagal, state menjadi parsial. Label dinamis **"Setujui & Simpan"** untuk akun `pending` wajib dipertahankan. |
| 5 | Personal Settings | `tt('personal.savePreferences')` ("Save Preferences") | `src/components/odoo/PersonalSettingsPanel.tsx:288–299` | Inline `onClick` → `onSavePreferences(draft)` (`src/App.tsx:5609–5627`) | `PUT /api/preferences` | `theme`, `fontFamily`, `fontSize`, `defaultLandingPage`, `tableDensity`, `language`, `numberFormat`, `dateFormat` | **Edit** | Preview tema/font/bahasa langsung aktif, tetapi tombol Save tetap aktif walau tidak dirty; kontrol bar atas disembunyikan. `onSavePersonalPreferences` saat ini menelan error (tidak re-throw) dan memakai `draft.language` untuk toast. |
| 6 | Document Print Templates | `Save Template` / `Simpan Template` | `src/components/odoo/DocumentPrintTemplatesPanel.tsx:2290–2303` | `handleSave` (baris 479–528) | `PUT /api/document-print-templates/:documentType` | `paperSize`, `orientation`, `marginTopMm`, `marginRightMm`, `marginBottomMm`, `marginLeftMm`, `headerConfig`, `footerConfig`, `tableConfig`, `signatureConfig` | **Edit** | Menggunakan flag boolean `dirty` (bukan deep-equal, jadi mengembalikan nilai manual tetap dianggap dirty). Berpindah `selectedDocType` tidak memperingatkan perubahan belum disimpan. Tombol `Save Template` tetap bisa diklik saat `!dirty`. |
| 7 | General (form tambah perusahaan) | `Simpan Perusahaan Baru` | `src/components/odoo/OdooSettingsView.tsx:1702–1742` | Inline `onClick` → `onCreateCompany(payload, newCoLogoFile)` (`src/App.tsx:5443–5474`) | `POST /api/companies` (+ opsional `POST /api/companies/:id/logo`) | Data perusahaan baru (`code`, `legalName`, `shortName`, `companyRole`, `npwp`, `phone`, `email`, `address`, `bpomFacilityCode`) + file logo | **Buat Baru** | Form pembuatan entitas baru. **Direkomendasikan tetap di dalam form** (sesuai arahan tidak menghapus tombol pembuatan dialog). Jika upload logo gagal, entitas perusahaan sudah terlanjur dibuat (`refreshSession` tetap dijalankan). |
| 8 | Users & Companies (form tambah anggota internal) | `Simpan User` | `src/components/odoo/OdooSettingsView.tsx:2490–2497` | `handleCreateMemberSubmit` (baris 980–993) → `onCreateMember` (`src/App.tsx:5324`) | `POST /api/settings/members` | `fullName`, `email`, `role`, `department`, `allowedModules` (tabel `workspace_members` lama) | **Buat Baru** | Form inline `showNewMember` yang **membuat** record anggota baru (bukan mengedit data yang ada). **Perlu konfirmasi:** apakah tombol ini ikut dihapus (disatukan) atau dipertahankan di form pembuatan karena merupakan aksi *create* (seperti `Simpan Perusahaan Baru`). |
| 9 | Integrations (form tambah endpoint API) | `Simpan Endpoint API` | `src/components/odoo/OdooSettingsView.tsx:3012–3019` | `handleCreateApiSubmit` (baris 995–1013) → `onCreateIntegration` (`src/App.tsx:5378`) | `POST /api/settings/integrations` | `name`, `category`, `baseUrl`, `httpMethod`, `authType`, `envVarName`, `customHeaderName`, `customHeaderValue`, `triggerEvent` | **Buat Baru** | Form inline `showNewApi` yang **membuat** record baru (saat ini belum ada form edit untuk endpoint yang sudah dibuat). **Perlu konfirmasi:** apakah tetap dipertahankan sebagai tombol form pembuatan atau didaftarkan ke bar atas saat form terbuka dan terisi. |

---

## 3. Daftar Tombol Aksi Langsung (Bukan "Simpan Pengaturan" — Tetap Dipertahankan)

Tombol-tombol berikut adalah aksi instan/destruktif/diagnostik dan **tidak** disatukan ke tombol Simpan terpadu:

| Sub-menu | Tombol | File & Baris | Endpoint & Method | Keterangan |
|---|---|---|---|---|
| General | `Hapus` perusahaan (konfirmasi inline) | `OdooSettingsView.tsx:2050–2079` | `DELETE /api/companies/:companyId` | Aksi destruktif |
| General | Upload / Hapus Logo perusahaan | `OdooSettingsView.tsx` (sekitar kartu perusahaan) | `POST` / `DELETE /api/companies/:companyId/logo` | Aksi unggah biner langsung |
| Users & Companies | `Add Account` | `UserAccessManagementPanel.tsx:1105`, `:1797` | (membuka form `showNewMember`) | Pembuka dialog/form tambah |
| Users & Companies | `Lock Access` | `UserAccessManagementPanel.tsx:1753–1761` | `PATCH /api/admin/users/:targetUserId/access` | Aksi cepat kunci akun (`rejected`) |
| Users & Companies | `Delete Account` (konfirmasi inline) | `UserAccessManagementPanel.tsx:1720–1748` | `DELETE /api/admin/users/:targetUserId` | Aksi destruktif |
| Users & Companies | Toggle / Hapus `workspaceMembers` | `OdooSettingsView.tsx:2584–2602` | `POST /api/settings/members/:id/toggle`, `DELETE /api/settings/members/:id` | Aksi instan baris |
| Personal Settings | `Reset Default` | `PersonalSettingsPanel.tsx:277–287` | `POST /api/preferences/reset` | Aksi reset langsung |
| Print Templates | `Cancel` / `Batal` | `DocumentPrintTemplatesPanel.tsx:2269–2276` | (lokal: `handleCancelChanges`) | Membuang draft lokal template |
| Print Templates | `Reset Default` | `DocumentPrintTemplatesPanel.tsx:2277–2289` | `POST /api/document-print-templates/:docType/reset` | Aksi reset langsung |
| Print Templates | `Test PDF` | `DocumentPrintTemplatesPanel.tsx:1742` | (endpoint cetak PDF uji) | Pratinjau PDF |
| Integrations | Toggle / Test / Hapus endpoint | `OdooSettingsView.tsx:3065–3102` | `POST .../toggle`, `POST .../test`, `DELETE /api/settings/integrations/:id` | Aksi instan baris |
| General (Admin) | Cek / Perbaiki Integritas Data | `OdooSettingsView.tsx` (panel Integrity Check) | `GET /api/admin/integrity-check`, `POST /api/admin/integrity-check/repair` | Aksi diagnostik |

---

## 4. Rencana Pendaftaran Bagian untuk Langkah 1 (`SettingsSaveProvider`)

Setelah audit ini disetujui, arsitektur Langkah 1 akan mendaftarkan bagian berikut ke hook `usePendingChanges` / `SettingsSaveProvider`:

1. `companySettings` (`General` + `Appearance` → `PUT /api/settings`) — termasuk `displayName` agar tidak dobel simpan.
2. `companyProfiles` (per `companyId` → `PATCH /api/companies/:companyId`) — dirty dibandingkan deep-equal per perusahaan.
3. `companySequences` (per `sequenceId` → `PATCH /api/company-sequences/:sequenceId`) — menyimpan hanya baris sequence yang berubah (validasi `nextNumber >= serverNextNumber` tetap terjaga).
4. `accessMatrix` (akun terpilih → `PATCH /api/admin/users/:id/access` + `PUT /api/admin/users/:id/companies`) — label tombol utama otomatis **"Setujui & Simpan"** bila akun terpilih berstatus `pending`.
5. `personal` (`PUT /api/preferences`) — preview langsung tetap aktif, persistensi lewat tombol Simpan tunggal.
6. `printTemplates` (per `documentType` → `PUT /api/document-print-templates/:docType`) — diganti ke perbandingan deep-equal terhadap snapshot server; konfirmasi sebelum pindah `documentType` saat dirty.
7. `integrations` / `userProfiles` (opsional sesuai konfirmasi poin di bawah).

---

## 5. Poin Konfirmasi Sebelum Langkah 1

Mohon konfirmasi dua hal singkat sebelum saya mengubah kode:
1. **`Simpan User` (`POST /api/settings/members`) dan `Simpan Endpoint API` (`POST /api/settings/integrations`)**: karena keduanya adalah form **buat baru** (bukan edit data lama), apakah tetap dipertahankan di dalam form pembuatannya (sama seperti `Simpan Perusahaan Baru`), atau ingin ikut dipicu dari tombol Simpan terpadu saat form sedang terbuka dan terisi?
2. **`Simpan` per baris pada tabel Penomoran Dokumen (`company-sequences`)**: ikut disatukan ke tombol Simpan terpadu (direkomendasikan agar konsisten), atau tetap per baris?

Setelah Anda konfirmasi, saya akan langsung lanjut ke **Langkah 1** dan **Langkah 2**.
