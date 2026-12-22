import React, { createContext, useContext, useMemo } from 'react';
import type {
  PreferenceDateFormat,
  PreferenceLanguage,
  PreferenceNumberFormat,
} from '../types/erp';
import {
  formatDate,
  formatDateTime,
  formatIDR,
  formatNumber,
  formatPercent,
  formatQty,
  formatShortDateLabel,
  formatTime,
  getActiveFormattingConfig,
} from './format';

export type I18nDictionary = Record<string, { id: string; en: string }>;

export const ERP_I18N: I18nDictionary = {
  // Common actions & states
  'common.save': { id: 'Simpan', en: 'Save' },
  'common.saving': { id: 'Menyimpan...', en: 'Saving...' },
  'common.cancel': { id: 'Batal', en: 'Cancel' },
  'common.reset': { id: 'Reset', en: 'Reset' },
  'common.refresh': { id: 'Muat Ulang', en: 'Refresh' },
  'common.print': { id: 'Cetak', en: 'Print' },
  'common.exportCsv': { id: 'Ekspor CSV', en: 'Export CSV' },
  'common.open': { id: 'Buka', en: 'Open' },
  'common.close': { id: 'Tutup', en: 'Close' },
  'common.loading': { id: 'Memuat data...', en: 'Loading data...' },
  'common.loadingSystem': { id: 'Memuat sistem ERP...', en: 'Loading ERP system...' },
  'common.processing': { id: 'Memproses permintaan...', en: 'Processing request...' },
  'common.active': { id: 'Aktif', en: 'Active' },
  'common.all': { id: 'Semua', en: 'All' },
  'common.to': { id: 's/d', en: 'to' },
  'common.logout': { id: 'Keluar', en: 'Sign Out' },
  'common.status': { id: 'Status', en: 'Status' },
  'common.total': { id: 'Total', en: 'Total' },
  'common.notes': { id: 'Catatan', en: 'Notes' },
  'common.date': { id: 'Tanggal', en: 'Date' },
  'common.documentNo': { id: 'No. Dokumen', en: 'Document No.' },
  'common.value': { id: 'Nilai', en: 'Value' },
  'common.errorGeneric': { id: 'Terjadi kesalahan.', en: 'An error occurred.' },

  // App names & Launcher
  'app.home': { id: 'Aplikasi', en: 'Apps' },
  'app.dashboard': { id: 'Dashboard', en: 'Dashboard' },
  'app.sales': { id: 'Sales', en: 'Sales' },
  'app.manufacturing': { id: 'Manufaktur', en: 'Manufacturing' },
  'app.quality': { id: 'Kualitas', en: 'Quality' },
  'app.shopfloor': { id: 'Shop Floor', en: 'Shop Floor' },
  'app.inventory': { id: 'Inventaris', en: 'Inventory' },
  'app.purchase': { id: 'Purchase', en: 'Purchase' },
  'app.invoicing': { id: 'Akuntansi', en: 'Accounting' },
  'app.contacts': { id: 'Kontak', en: 'Contacts' },
  'app.settings': { id: 'Pengaturan', en: 'Settings' },
  'app.personalSettings': { id: 'Personal Settings', en: 'Personal Settings' },
  'app.homeLandingOption': {
    id: 'Beranda / App Launcher (Home)',
    en: 'Home / App Launcher',
  },

  // Navbar & Company Switcher
  'nav.mainMenu': { id: 'Menu Utama Aplikasi', en: 'Main Application Menu' },
  'nav.backToApp': { id: 'Kembali ke {app}', en: 'Back to {app}' },
  'nav.openPersonalSettings': { id: 'Buka Personal Settings', en: 'Open Personal Settings' },
  'nav.multiCompanyTitle': { id: 'Multi-Company ({selected}/{total})', en: 'Multi-Company ({selected}/{total})' },
  'nav.multiCompanyHint': {
    id: 'Centang kotak untuk tampilkan gabungan data',
    en: 'Check boxes to show combined company data',
  },
  'nav.allCount': { id: 'Semua ({count})', en: 'All ({count})' },
  'nav.singleActive': { id: '1 Aktif', en: '1 Active' },
  'nav.tradingRoleDesc': {
    id: 'Trading Company (Penjualan & Pengadaan)',
    en: 'Trading Company (Sales & Procurement)',
  },
  'nav.maklonRoleDesc': {
    id: 'Pabrik Manufaktur & Jasa Maklon Herbal',
    en: 'Manufacturing Plant & Herbal Maklon Service',
  },
  'nav.switchCompanyFooter': {
    id: 'Klik nama perusahaan untuk menjadikannya perusahaan kerja aktif saat membuat transaksi baru.',
    en: 'Click a company name to set it as the active working company for new transactions.',
  },
  'nav.roleTradingBadge': { id: 'Trading', en: 'Trading' },
  'nav.roleMaklonBadge': { id: 'Manufaktur & Maklon', en: 'Manufacturing & Maklon' },

  // Navbar Dropdown Top Menu Groups
  'menu.dash.overview': { id: 'Ringkasan Eksekutif', en: 'Executive Summary' },
  'menu.dash.operational': { id: 'Laporan Operasional', en: 'Operational Reports' },
  'menu.dash.intercompany': { id: 'Laporan Intercompany', en: 'Intercompany Report' },
  'menu.dash.integrity': { id: 'Audit Integritas Data', en: 'Data Integrity Audit' },
  'menu.sales.order': { id: 'Order', en: 'Orders' },
  'menu.sales.toInvoice': { id: 'Untuk Difakturkan', en: 'To Invoice' },
  'menu.sales.products': { id: 'Produk', en: 'Products' },
  'menu.sales.reporting': { id: 'Laporan', en: 'Reporting' },
  'menu.sales.config': { id: 'Konfigurasi', en: 'Configuration' },
  'menu.mfg.operations': { id: 'Operasi', en: 'Operations' },
  'menu.mfg.products': { id: 'Produk', en: 'Products' },
  'menu.mfg.reporting': { id: 'Laporan', en: 'Reporting' },
  'menu.qc.overview': { id: 'Overview', en: 'Overview' },
  'menu.qc.control': { id: 'Quality Control', en: 'Quality Control' },
  'menu.qc.reporting': { id: 'Laporan', en: 'Reporting' },
  'menu.qc.config': { id: 'Konfigurasi', en: 'Configuration' },
  'menu.sf.workcenter': { id: 'Workcenter', en: 'Workcenters' },
  'menu.inv.overview': { id: 'Overview', en: 'Overview' },
  'menu.inv.operations': { id: 'Operasi', en: 'Operations' },
  'menu.inv.products': { id: 'Produk', en: 'Products' },
  'menu.inv.reporting': { id: 'Laporan', en: 'Reporting' },
  'menu.inv.config': { id: 'Konfigurasi', en: 'Configuration' },
  'menu.po.order': { id: 'Order', en: 'Orders' },
  'menu.po.products': { id: 'Produk', en: 'Products' },
  'menu.po.reporting': { id: 'Laporan', en: 'Reporting' },
  'menu.po.config': { id: 'Konfigurasi', en: 'Configuration' },
  'menu.acc.dashboard': { id: 'Dashboard', en: 'Dashboard' },
  'menu.acc.customers': { id: 'Pelanggan', en: 'Customers' },
  'menu.acc.vendors': { id: 'Vendor', en: 'Vendors' },
  'menu.acc.accounting': { id: 'Akuntansi', en: 'Accounting' },
  'menu.acc.review': { id: 'Tinjauan', en: 'Review' },
  'menu.acc.reporting': { id: 'Laporan', en: 'Reporting' },
  'menu.acc.config': { id: 'Konfigurasi', en: 'Configuration' },
  'menu.contacts.all': { id: 'Kontak', en: 'Contacts' },
  'menu.settings.main': { id: 'Pengaturan', en: 'Settings' },
  'menu.settings.personal': { id: 'Personal Settings', en: 'Personal Settings' },
  'menu.settings.users': { id: 'Pengguna & Perusahaan', en: 'Users & Companies' },
  'menu.settings.integrations': { id: 'Integrasi', en: 'Integrations' },

  // App Switcher
  'switcher.subtitleTrading': {
    id: 'Sistem Enterprise Resource Planning — Trading & Distribusi Produk',
    en: 'Enterprise Resource Planning — Trading & Product Distribution',
  },
  'switcher.subtitleMaklon': {
    id: 'Sistem Enterprise Resource Planning — Manufaktur & Maklon Herbal',
    en: 'Enterprise Resource Planning — Herbal Manufacturing & Maklon',
  },
  'switcher.missingLegalName': {
    id: 'Nama badan hukum resmi Trading Company belum dilengkapi. Lengkapi di Pengaturan Umum agar dokumen PO & Faktur akurat.',
    en: 'The official legal entity name for Trading Company is incomplete. Update it in General Settings so PO & Invoice documents stay accurate.',
  },
  'switcher.completeNow': { id: 'Lengkapi →', en: 'Complete →' },
  'switcher.pendingApprovals': {
    id: '{count} akun karyawan baru menunggu persetujuan & pembukaan akses job desk.',
    en: '{count} new employee accounts are waiting for approval & role access setup.',
  },
  'switcher.manageAccess': { id: 'Atur Akses →', en: 'Manage Access →' },

  // Toasts & Permissions
  'toast.accessDeniedApp': {
    id: 'Akses ke modul ini ditutup. Hubungi Administrator untuk membuka akses sesuai job desk Anda.',
    en: 'Access to this module is restricted. Contact your Administrator to grant role access.',
  },
  'toast.personalPrefsSaved': {
    id: 'Preferensi personal Anda berhasil disimpan ke database.',
    en: 'Your personal preferences have been saved to the database.',
  },
  'toast.personalPrefsSaveErr': {
    id: 'Gagal menyimpan preferensi personal.',
    en: 'Failed to save personal preferences.',
  },
  'toast.personalPrefsReset': {
    id: 'Preferensi personal dikembalikan ke pengaturan default.',
    en: 'Personal preferences have been reset to defaults.',
  },
  'toast.personalPrefsResetErr': {
    id: 'Gagal mereset preferensi personal.',
    en: 'Failed to reset personal preferences.',
  },
  'toast.switchedCompany': {
    id: 'Berhasil beralih ke Company Context: {name}.',
    en: 'Switched active Company Context to: {name}.',
  },

  // Settings Shell
  'settings.saveAll': { id: 'Simpan Pengaturan', en: 'Save Settings' },
  'settings.appSettingsTitle': { id: 'Pengaturan Aplikasi', en: 'Application Settings' },
  'settings.savedToActiveCompany': {
    id: 'Semua perubahan tersimpan ke database perusahaan aktif',
    en: 'All changes are saved to the active company database',
  },
  'settings.tab.general': { id: 'Pengaturan Umum', en: 'General Settings' },
  'settings.tab.generalDesc': {
    id: 'Perusahaan, CPOBAB, Pajak & DP',
    en: 'Company, CPOBAB, Tax & Deposit',
  },
  'settings.tab.users': { id: 'User & Akun Tim', en: 'Users & Team Accounts' },
  'settings.tab.usersDesc': {
    id: 'Persetujuan akun & hak akses job desk',
    en: 'Account approvals & role permissions',
  },
  'settings.tab.appearance': { id: 'Tampilan & Modul', en: 'Appearance & Modules' },
  'settings.tab.appearanceDesc': {
    id: 'Warna tema, layout & menu aplikasi',
    en: 'Brand color, layout & app menu',
  },
  'settings.tab.personal': { id: 'Personal Settings', en: 'Personal Settings' },
  'settings.tab.personalDesc': {
    id: 'Tema, font, bahasa, angka, tanggal & tabel',
    en: 'Theme, font, language, number, date & table',
  },
  'settings.tab.printTemplates': {
    id: 'Template Cetak Dokumen',
    en: 'Document Print Templates',
  },
  'settings.tab.printTemplatesDesc': {
    id: 'Layout kertas, kop, kolom & tanda tangan PDF',
    en: 'Paper layout, letterhead, columns & PDF signatures',
  },
  'settings.tab.integrations': {
    id: 'API Eksternal & Webhook',
    en: 'External APIs & Webhooks',
  },
  'settings.tab.integrationsDesc': {
    id: 'WhatsApp, BPOM, Kurir & REST API',
    en: 'WhatsApp, BPOM, Courier & REST API',
  },
  'settings.profileTradingTitle': {
    id: 'Profil Perusahaan Trading & Distribusi',
    en: 'Trading & Distribution Company Profile',
  },
  'settings.profileMaklonTitle': {
    id: 'Profil Perusahaan Manufaktur & Maklon',
    en: 'Manufacturing & Maklon Company Profile',
  },

  // Personal Settings Panel (Phase 2 + Phase 3)
  'personal.title': {
    id: 'Personal Settings — Preferensi Antarmuka & Lokalisasi Pengguna',
    en: 'Personal Settings — User Interface & Localization Preferences',
  },
  'personal.subtitle': {
    id: 'Pengaturan ini tersimpan khusus untuk akun Anda sendiri dan berlaku di seluruh perusahaan yang Anda akses tanpa memengaruhi pengguna lain.',
    en: 'These settings are saved specifically for your account and persist across every company you access without affecting other users.',
  },
  'personal.previewActiveBadge': {
    id: 'Preview Aktif (Belum Disimpan)',
    en: 'Live Preview Active (Unsaved)',
  },
  'personal.resetDefault': { id: 'Reset to Default', en: 'Reset to Default' },
  'personal.savePreferences': { id: 'Save Preferences', en: 'Save Preferences' },

  'personal.theme.title': { id: 'Appearance & Theme', en: 'Appearance & Theme' },
  'personal.theme.subtitle': {
    id: 'Pilih mode warna yang langsung diterapkan ke seluruh komponen ERP tanpa reload.',
    en: 'Choose a color theme applied immediately across all ERP components without reload.',
  },
  'personal.theme.light': { id: 'Light Mode', en: 'Light Mode' },
  'personal.theme.lightDesc': {
    id: 'Tampilan terang standar ERP',
    en: 'Standard bright ERP appearance',
  },
  'personal.theme.dark': { id: 'Dark Mode', en: 'Dark Mode' },
  'personal.theme.darkDesc': {
    id: 'Tampilan gelap nyaman di mata',
    en: 'Low-glare dark appearance',
  },
  'personal.theme.system': { id: 'System Default', en: 'System Default' },
  'personal.theme.systemDesc': {
    id: 'Ikuti tema perangkat / OS',
    en: 'Follow device / OS theme',
  },

  'personal.typography.title': {
    id: 'Tipografi (Font Family & Font Size)',
    en: 'Typography (Font Family & Font Size)',
  },
  'personal.typography.subtitle': {
    id: 'Mengatur jenis huruf dan skala ukuran teks secara konsisten pada form, menu, dan tabel.',
    en: 'Configure font family and global text scale consistently across forms, menus, and tables.',
  },
  'personal.fontFamily.label': { id: 'Font Family', en: 'Font Family' },
  'personal.fontSize.label': { id: 'Font Size (Skala Global)', en: 'Font Size (Global Scale)' },
  'personal.fontSize.small': { id: 'Small', en: 'Small' },
  'personal.fontSize.normal': { id: 'Normal', en: 'Normal' },
  'personal.fontSize.large': { id: 'Large', en: 'Large' },
  'personal.fontSize.helper': {
    id: 'Ukuran font diterapkan ke root antarmuka (13px / 14px / 16px) sehingga tabel, formulir, kartu KPI, dan dropdown menyesuaikan secara proporsional tanpa merusak tata letak.',
    en: 'Font size applies to the root interface (13px / 14px / 16px) so tables, forms, KPI cards, and dropdowns scale proportionally without breaking layouts.',
  },

  'personal.localization.title': {
    id: 'Bahasa, Format Angka & Format Tanggal',
    en: 'Language, Number & Date Formatting',
  },
  'personal.localization.subtitle': {
    id: 'Mengatur bahasa antarmuka, pemisah ribuan/desimal, dan format tanggal di tabel, formulir, dan dashboard tanpa mengubah data asli di database.',
    en: 'Configure interface language, thousand/decimal separators, and date display format across tables, forms, and dashboards without altering stored database values.',
  },
  'personal.language.label': { id: 'Bahasa Antarmuka (Language)', en: 'Interface Language' },
  'personal.language.idDesc': {
    id: 'Bahasa operasional default PT SHI & Trading',
    en: 'Default Indonesian operational interface',
  },
  'personal.language.enDesc': {
    id: 'Antarmuka berbahasa Inggris (English UI)',
    en: 'English user interface labels & messages',
  },
  'personal.numberFormat.label': { id: 'Format Angka & Desimal', en: 'Number & Decimal Format' },
  'personal.numberFormat.idDesc': {
    id: 'Titik ribuan, koma desimal (Standar Indonesia)',
    en: 'Dot thousands, comma decimal (Indonesian standard)',
  },
  'personal.numberFormat.usDesc': {
    id: 'Koma ribuan, titik desimal (Standar Internasional)',
    en: 'Comma thousands, dot decimal (US/International)',
  },
  'personal.numberFormat.spaceDesc': {
    id: 'Spasi ribuan, titik desimal (Standar ISO/SI)',
    en: 'Space thousands, dot decimal (ISO/SI standard)',
  },
  'personal.dateFormat.label': { id: 'Format Tanggal & Waktu', en: 'Date & Time Format' },
  'personal.dateFormat.dmyDesc': {
    id: 'Tanggal/Bulan/Tahun (Contoh: 14/12/2026)',
    en: 'Day/Month/Year (Example: 14/12/2026)',
  },
  'personal.dateFormat.ymdDesc': {
    id: 'Standar ISO Tahun-Bulan-Tanggal (2026-12-14)',
    en: 'ISO standard Year-Month-Day (2026-12-14)',
  },
  'personal.dateFormat.dmmmyDesc': {
    id: 'Nama bulan singkat menyesuaikan bahasa aktif',
    en: 'Short month name adapted to active language',
  },
  'personal.localization.dbSafeNote': {
    id: 'Data master, catatan transaksi, nilai numerik murni, dan tanggal ISO di database tetap terjaga apa adanya.',
    en: 'Master data, transaction notes, pure numeric values, and ISO dates in the database remain untouched.',
  },

  'personal.landing.title': {
    id: 'Dashboard & Default Landing Page',
    en: 'Dashboard & Default Landing Page',
  },
  'personal.landing.subtitle': {
    id: 'Halaman awal yang otomatis dibuka saat Anda berhasil masuk ke ERP.',
    en: 'The initial page automatically opened after you sign in to the ERP.',
  },
  'personal.landing.label': { id: 'Default Landing Page', en: 'Default Landing Page' },
  'personal.landing.fallbackWarn': {
    id: 'Halaman awal tersimpan sebelumnya ({page}) tidak aktif atau tidak diizinkan pada perusahaan/role aktif ini. Sistem akan aman fallback ke Beranda saat login.',
    en: 'Previously saved landing page ({page}) is disabled or not permitted for this active company/role. The system will safely fall back to Home on sign-in.',
  },
  'personal.landing.helper': {
    id: 'Daftar hanya menampilkan modul yang aktif pada perusahaan ini dan sesuai hak akses akun Anda.',
    en: 'Only modules enabled for this company and permitted for your role are listed.',
  },

  'personal.density.title': {
    id: 'Table Display Preferences',
    en: 'Table Display Preferences',
  },
  'personal.density.subtitle': {
    id: 'Atur kepadatan baris tabel transaksi agar nyaman dibaca pada layar kerja Anda.',
    en: 'Adjust transaction table row density for comfortable reading on your screen.',
  },
  'personal.density.compact': { id: 'Compact', en: 'Compact' },
  'personal.density.compactDesc': {
    id: 'Baris lebih padat — ideal untuk data transaksi banyak',
    en: 'Tighter rows — ideal for high-volume transaction lists',
  },
  'personal.density.comfortable': { id: 'Comfortable', en: 'Comfortable' },
  'personal.density.comfortableDesc': {
    id: 'Spasi baris lebih lega — nyaman dibaca dalam waktu lama',
    en: 'More breathing room — easier to scan over long sessions',
  },

  'personal.preview.title': {
    id: 'Live Preview Panel (Tampilan, Bahasa, Angka & Tanggal)',
    en: 'Live Preview Panel (Theme, Language, Number & Date)',
  },
  'personal.preview.subtitle': {
    id: 'Pratinjau langsung tema, font, bahasa, format angka/nominal, format tanggal, dan kerapatan tabel sebelum menekan Save Preferences.',
    en: 'Preview theme, font, language, number/currency formatting, date formatting, and table density live before clicking Save Preferences.',
  },
  'personal.preview.cardTitle': {
    id: 'Contoh Kartu & Tabel Operasional ERP',
    en: 'Sample ERP Operational Card & Table',
  },
  'personal.preview.cardSub': {
    id: 'Simulasi bahasa {lang}, angka {num}, tanggal {date}, dan kerapatan {density}.',
    en: 'Simulating {lang} language, {num} numbers, {date} dates, and {density} density.',
  },
  'personal.preview.badgeStatus': {
    id: 'Posted · Siap Kirim',
    en: 'Posted · Ready to Ship',
  },
  'personal.preview.colDoc': { id: 'No. Dokumen', en: 'Doc No.' },
  'personal.preview.colPartner': { id: 'Entitas / Mitra', en: 'Entity / Partner' },
  'personal.preview.colDate': { id: 'Tanggal', en: 'Date' },
  'personal.preview.colQty': { id: 'Qty', en: 'Qty' },
  'personal.preview.colStatus': { id: 'Status', en: 'Status' },
  'personal.preview.colAmount': { id: 'Nilai', en: 'Amount' },
  'personal.preview.row1Status': { id: 'Selesai Produksi', en: 'Production Done' },
  'personal.preview.row2Status': { id: 'Posted', en: 'Posted' },
  'personal.preview.sampleCalcLabel': {
    id: 'Contoh angka desimal & persentase:',
    en: 'Sample decimal & percentage:',
  },

  // Executive Dashboard & Reports
  'dash.headerTitle': {
    id: 'Executive & Operational Dashboard',
    en: 'Executive & Operational Dashboard',
  },
  'dash.headerDescTrading': {
    id: 'Pemantauan penjualan customer, pengadaan, Surat Jalan 2-Layer, dan buku besar Trading',
    en: 'Monitoring customer sales, procurement, 2-Layer Delivery Orders, and Trading ledger',
  },
  'dash.headerDescMaklon': {
    id: 'Pemantauan SO maklon, produksi MO, QC Incoming, stok fisik, dan buku besar PT SHI',
    en: 'Monitoring maklon SO, manufacturing orders, incoming QC, physical stock, and PT SHI ledger',
  },
  'dash.preset.month': { id: 'Bulan Ini', en: 'This Month' },
  'dash.preset.quarter': { id: 'Kuartal Ini', en: 'This Quarter' },
  'dash.preset.year': { id: 'Tahun Ini', en: 'This Year' },
  'dash.tab.overview': { id: 'Ringkasan Eksekutif', en: 'Executive Summary' },
  'dash.tab.operational': { id: 'Pusat Laporan Operasional', en: 'Operational Reports' },
  'dash.tab.intercompany': {
    id: 'Laporan Intercompany (SHI ↔ Trading)',
    en: 'Intercompany Report (SHI ↔ Trading)',
  },
  'dash.tab.integrity': { id: 'Audit Integritas Data', en: 'Data Integrity Audit' },
  'dash.loadingSummary': {
    id: 'Mengambil ringkasan operasional & ledger {code}...',
    en: 'Loading operational summary & ledger for {code}...',
  },
  'dash.kpi.cash': { id: 'Kas & Bank (GL)', en: 'Cash & Bank (GL)' },
  'dash.kpi.postedEntries': { id: '{count} jurnal posted', en: '{count} posted entries' },
  'dash.kpi.ar': { id: 'Piutang Terbuka (AR)', en: 'Open Receivables (AR)' },
  'dash.kpi.ap': { id: 'Utang Usaha (AP)', en: 'Accounts Payable (AP)' },
  'dash.kpi.overdue': { id: '{count} lewat jatuh tempo', en: '{count} overdue' },
  'dash.kpi.netProfit': { id: 'Laba / (Rugi) Periode', en: 'Period Net Profit / (Loss)' },
  'dash.kpi.revenue': { id: 'Pendapatan: {val}', en: 'Revenue: {val}' },
  'dash.card.salesTrading': {
    id: 'Penjualan Customer & Surat Jalan',
    en: 'Customer Sales & Delivery Notes',
  },
  'dash.card.salesMaklon': {
    id: 'SO Maklon & Pengiriman SHI',
    en: 'Maklon SO & SHI Deliveries',
  },
  'dash.card.mfgMaklon': {
    id: 'Produksi, QC & Gudang SHI',
    en: 'Production, QC & SHI Warehouse',
  },
  'dash.card.procTrading': {
    id: 'Pengadaan & Nilai Beli Trading',
    en: 'Trading Procurement & Purchase Value',
  },
  'dash.card.inventory': {
    id: 'Inventaris Pemilik ({code})',
    en: 'Owned Inventory ({code})',
  },
  'dash.op.salesSummary': { id: 'Ringkasan Penjualan', en: 'Sales Summary' },
  'dash.op.purchaseSummary': { id: 'Ringkasan Pembelian', en: 'Purchase Summary' },
  'dash.op.mfgSummary': { id: 'Produksi & Yield MO', en: 'Production & MO Yield' },
  'dash.op.invValuation': { id: 'Valuasi Stok & Lot', en: 'Stock & Lot Valuation' },
  'dash.op.qcSummary': { id: 'QC Incoming & Reject', en: 'Incoming QC & Reject' },
  'dash.op.deliverySummary': { id: 'Pengiriman 2-Layer (DO)', en: '2-Layer Deliveries (DO)' },
  'dash.op.loading': { id: 'Memuat laporan operasional...', en: 'Loading operational report...' },
  'dash.ic.loading': {
    id: 'Menelusuri rantai transaksi intercompany SHI ↔ Trading...',
    en: 'Tracing SHI ↔ Trading intercompany transaction chain...',
  },
  'dash.ic.crossAuth': {
    id: 'Akses Lintas Perusahaan Aktif: Rantai lengkap SO SHI → Internal DO → Surat Jalan Trading → Service Invoice ↔ Sales Invoice ditampilkan.',
    en: 'Cross-Company Access Active: Full chain SHI SO → Internal DO → Trading Surat Jalan → Service Invoice ↔ Sales Invoice displayed.',
  },
  'dash.ic.isolated': {
    id: 'Mode Terisolasi Company Aktif: Dokumen internal pihak lawan disamarkan sesuai izin user.',
    en: 'Active Company Isolated Mode: Counterparty internal documents are masked according to user permissions.',
  },
  'dash.integrity.title': {
    id: 'Audit Konsistensi Data Lintas Modul ({code})',
    en: 'Cross-Module Data Consistency Audit ({code})',
  },
  'dash.integrity.subtitle': {
    id: 'Memeriksa sinkronisasi Jurnal GL, Residual Invoice, Qty Delivered/Invoiced SO, Stok Lot, dan aturan Delivery 2-Layer tanpa mengubah data historis secara destruktif.',
    en: 'Verifies GL Journal sync, Invoice Residuals, SO Delivered/Invoiced Qty, Stock Lots, and 2-Layer Delivery rules non-destructively.',
  },
  'dash.integrity.recheck': { id: 'Cek Ulang', en: 'Re-check' },
  'dash.integrity.repair': {
    id: 'Perbaiki Non-Destruktif ({count})',
    en: 'Repair Non-Destructively ({count})',
  },
  'dash.integrity.running': {
    id: 'Menjalankan audit integritas database...',
    en: 'Running database integrity audit...',
  },
  'dash.integrity.sample': { id: 'Sampel:', en: 'Sample:' },
  'dash.integrity.issuesFound': { id: '{count} temuan', en: '{count} issues' },
  'dash.ic.header': {
    id: 'Rantai Intercompany',
    en: 'Intercompany Chain',
  },
  'dash.col.internalDo1x': { id: 'Internal DO (1x Stok)', en: 'Internal DO (1x Stock)' },
  'dash.col.soShiTrd': { id: 'SO SHI / Trading', en: 'SHI / Trading SO' },
  'dash.col.custDoTrd': { id: 'Customer DO Trading', en: 'Trading Customer DO' },
  'dash.col.shiSvcInv': { id: 'SHI Service Invoice (Maklon)', en: 'SHI Service Invoice (Maklon)' },
  'dash.col.trdSalesInv': { id: 'Trading Sales Invoice (Customer)', en: 'Trading Sales Invoice (Customer)' },
  'dash.ic.empty': {
    id: 'Belum ada rantai DO / invoice intercompany pada periode ini.',
    en: 'No intercompany DO / invoice chains found in this period.',
  },
  'dash.ic.notIssued': { id: 'Belum terbit', en: 'Not issued yet' },
  'dash.ic.residual': { id: 'Sisa', en: 'Balance' },
  'dash.ic.stockDeducted': { id: 'Stok Terpotong', en: 'Stock Deducted' },
  'dash.ic.pending': { id: 'Pending', en: 'Pending' },
  'dash.op.compiling': {
    id: 'Menyusun laporan operasional {code}...',
    en: 'Compiling operational report for {code}...',
  },
  'dash.op.printPdf': { id: 'Cetak / PDF', en: 'Print / PDF' },
  'dash.op.quickQueue': { id: 'Antrean Cepat:', en: 'Quick Queue:' },
  'dash.op.doReadyInv': { id: '{count} DO Siap Difakturkan →', en: '{count} DO Ready to Invoice →' },
  'dash.op.qcWait': { id: '{count} QC Incoming Menunggu →', en: '{count} Incoming QC Pending →' },
  'dash.op.pickingWait': { id: '{count} Picking Bahan MO →', en: '{count} MO Material Picking →' },
  'dash.op.prWait': { id: '{count} PR Shortage →', en: '{count} Shortage PR →' },
  'dash.op.glWait': { id: '{count} Dokumen Perlu Jurnal GL →', en: '{count} Docs Need GL Entry →' },
  'dash.card.soActiveDraft': { id: 'SO Aktif / Draft', en: 'Active / Draft SO' },
  'dash.card.activeDraftVal': { id: '{active} aktif · {draft} draft', en: '{active} active · {draft} draft' },
  'dash.card.periodSoVal': { id: 'Nilai SO Periode', en: 'Period SO Value' },
  'dash.card.deliveryStatus': {
    id: 'Status Kirim (Pending / Partial / Full)',
    en: 'Delivery Status (Pending / Partial / Full)',
  },
  'dash.card.sjReadyInv': {
    id: 'Surat Jalan Siap Buat Faktur',
    en: 'Delivery Orders Ready to Invoice',
  },
  'dash.card.internalDoReadySvc': {
    id: 'Internal DO Siap Jasa Maklon',
    en: 'Internal DO Ready for Maklon Billing',
  },
  'dash.card.moRunningWait': {
    id: 'MO Berjalan / Tunggu Bahan',
    en: 'Running MO / Waiting Material',
  },
  'dash.card.moShortageVal': {
    id: '{active} ({wait} kurang bahan)',
    en: '{active} ({wait} material shortage)',
  },
  'dash.card.pickingFgQueue': {
    id: 'Antrean Picking Komponen / FG Transfer',
    en: 'Component Picking / FG Transfer Queue',
  },
  'dash.card.qcWaitGrQuarantine': {
    id: 'QC Incoming Menunggu / Karantina GR',
    en: 'Incoming QC Pending / GR Quarantine',
  },
  'dash.card.rejectVendorReturn': {
    id: 'Reject Terbuka / Retur Vendor',
    en: 'Open Rejects / Vendor Returns',
  },
  'dash.card.poPrShortage': {
    id: 'PO Aktif / PR Shortage Pending',
    en: 'Active PO / Pending Shortage PR',
  },
  'dash.card.totalPoVal': { id: 'Total Nilai PO Trading', en: 'Total Trading PO Value' },
  'dash.card.intDoDone': {
    id: 'Internal DO Gudang SHI Selesai',
    en: 'SHI Warehouse Internal DO Done',
  },
  'dash.card.sjStages': {
    id: 'Surat Jalan (Siap / Transit / Sampai)',
    en: 'Delivery Note (Ready / Transit / Delivered)',
  },
  'dash.card.ownedFgRm': {
    id: 'Stok Dimiliki (FG / RM)',
    en: 'Owned Stock (FG / RM)',
  },
  'dash.card.ownedValuation': {
    id: 'Valuasi Aset Milik Sendiri',
    en: 'Owned Asset Valuation',
  },
  'dash.card.quarantineReject': {
    id: 'Karantina QC / Reject',
    en: 'QC Quarantine / Reject',
  },
  'dash.card.activeLotsExpiry': {
    id: 'Lot Aktif (Dekat Expired ≤60 hr)',
    en: 'Active Lots (Near Expiry ≤60d)',
  },
  'dash.kpi.icAmount': { id: 'Intercompany: {val}', en: 'Intercompany: {val}' },
  'dash.kpi.maklonIcAmount': { id: 'Maklon IC: {val}', en: 'Maklon IC: {val}' },
  'dash.reloadTooltip': { id: 'Muat Ulang Data Nyata', en: 'Refresh Live Data' },

  // Settings extra labels
  'settings.audit.title': {
    id: 'Riwayat Audit Keamanan & Aktivitas Multi-Company',
    en: 'Multi-Company Security & Activity Audit Log',
  },
  'settings.audit.subtitle': {
    id: 'Log append-only untuk login, switch company, persetujuan user, QC, validasi DO, dan akuntansi lintas perusahaan.',
    en: 'Append-only log for sign-ins, company switches, user approvals, QC, DO validation, and cross-company accounting.',
  },
  'settings.audit.recentCount': { id: '{count} entri terbaru', en: '{count} recent entries' },
  'settings.audit.colTime': { id: 'Waktu', en: 'Timestamp' },
  'settings.audit.colAction': { id: 'Aksi', en: 'Action' },
  'settings.audit.colEntity': { id: 'Entitas', en: 'Entity' },
  'settings.audit.colSummary': { id: 'Ringkasan', en: 'Summary' },
  'settings.audit.empty': {
    id: 'Belum ada catatan audit pada perusahaan aktif.',
    en: 'No audit records for the active company yet.',
  },
  'settings.appearance.title': {
    id: 'Tema Warna & Tata Letak Antarmuka',
    en: 'Color Theme & Interface Layout',
  },
  'settings.companyLogo.title': {
    id: 'Logo Perusahaan Aktif ({code})',
    en: 'Active Company Logo ({code})',
  },
  'settings.companyLogo.hint': {
    id: 'Format PNG, JPG, atau WEBP (maks. 2MB). Ditampilkan di Navbar & App Switcher.',
    en: 'PNG, JPG, or WEBP (max 2MB). Displayed in Navbar & App Switcher.',
  },
  'settings.companyLogo.uploading': { id: 'Mengunggah...', en: 'Uploading...' },
  'settings.companyLogo.change': { id: 'Ganti Logo', en: 'Change Logo' },
  'settings.companyLogo.upload': { id: 'Upload Logo', en: 'Upload Logo' },
  'settings.field.legalName': { id: 'Nama Badan Hukum Perusahaan', en: 'Legal Company Name' },
  'settings.field.factoryName': { id: 'Nama Perusahaan / Pabrik', en: 'Company / Factory Name' },
  'settings.field.bpomCode': { id: 'Kode Fasilitas CPOBAB / BPOM', en: 'CPOBAB / BPOM Facility Code' },
  'settings.field.phone': { id: 'Nomor Telepon / WhatsApp Bisnis', en: 'Phone / Business WhatsApp' },
  'settings.field.email': { id: 'Email Resmi Perusahaan', en: 'Official Company Email' },
  'settings.field.tradingAddr': {
    id: 'Alamat Badan Hukum & Kantor Operasional',
    en: 'Registered Legal & Office Address',
  },
  'settings.field.factoryAddr': {
    id: 'Alamat Pabrik & Gudang Konsinyasi',
    en: 'Factory & Consignment Warehouse Address',
  },
  'toast.atLeastOneCompany': {
    id: 'Minimal satu perusahaan harus dicentang.',
    en: 'At least one company must remain selected.',
  },
  'toast.selectedAllCompanies': {
    id: 'Menampilkan data gabungan {count} perusahaan.',
    en: 'Showing combined data across {count} companies.',
  },
  'toast.switchCompanyErr': {
    id: 'Gagal berpindah perusahaan aktif.',
    en: 'Failed to switch active company.',
  },
  'toast.saveProductOk': {
    id: 'Produk baru berhasil disimpan.',
    en: 'New product saved successfully.',
  },
  'toast.saveProductErr': {
    id: 'Gagal menyimpan produk.',
    en: 'Failed to save product.',
  },
  'toast.saveSettingsOk': {
    id: 'Pengaturan aplikasi & akun berhasil disimpan.',
    en: 'Application & account settings saved successfully.',
  },

  // Common UI extra
  'common.companyLogoAlt': { id: 'Logo perusahaan', en: 'Company logo' },
  'common.delete': { id: 'Hapus', en: 'Delete' },
  'common.search': { id: 'Cari', en: 'Search' },
  'common.edit': { id: 'Ubah', en: 'Edit' },
  'common.add': { id: 'Tambah', en: 'Add' },
  'common.confirm': { id: 'Konfirmasi', en: 'Confirm' },
  'common.yes': { id: 'Ya', en: 'Yes' },
  'common.no': { id: 'Tidak', en: 'No' },
  'common.back': { id: 'Kembali', en: 'Back' },
  'common.next': { id: 'Berikutnya', en: 'Next' },
  'common.previous': { id: 'Sebelumnya', en: 'Previous' },
  'common.none': { id: 'Tidak ada', en: 'None' },
  'common.empty': { id: 'Kosong', en: 'Empty' },
  'common.general': { id: 'Umum', en: 'General' },
  'common.unsyncedReload': {
    id: 'Data belum tersinkron, klik untuk muat ulang',
    en: 'Data not synced yet, click to reload',
  },
  'common.minOneCompany': {
    id: 'Minimal satu perusahaan harus tetap dicentang',
    en: 'At least one company must remain selected',
  },
  'common.hideCompanyData': {
    id: 'Sembunyikan data {name}',
    en: 'Hide {name} data',
  },
  'common.showCompanyData': {
    id: 'Tampilkan juga data {name}',
    en: 'Also show {name} data',
  },

  // Skeleton loaders
  'skeleton.tableLabel': { id: 'Memuat data tabel', en: 'Loading table data' },
  'skeleton.cardsLabel': { id: 'Memuat kartu data', en: 'Loading data cards' },
  'skeleton.statLabel': { id: 'Memuat ringkasan', en: 'Loading summary' },
  'skeleton.statSr': { id: 'Memuat ringkasan...', en: 'Loading summary...' },
  'skeleton.formLabel': { id: 'Memuat formulir', en: 'Loading form' },
  'skeleton.formSr': { id: 'Memuat formulir...', en: 'Loading form...' },
  'skeleton.appLabel': { id: 'Memuat aplikasi', en: 'Loading application' },
  'skeleton.appSr': { id: 'Memuat aplikasi...', en: 'Loading application...' },

  // Shared Selection Bar & List Toolbar
  'selection.ariaSelected': { id: '{count} baris dipilih', en: '{count} rows selected' },
  'selection.clearTitle': { id: 'Batalkan semua pilihan', en: 'Clear all selections' },
  'selection.countSelected': { id: '{count} dipilih', en: '{count} selected' },
  'selection.print': { id: 'Cetak', en: 'Print' },
  'selection.actions': { id: 'Tindakan', en: 'Actions' },

  // Shared Search Bar & Empty State
  'search.placeholder': { id: 'Cari ...', en: 'Search ...' },
  'search.saveFavorite': { id: 'Simpan pencarian', en: 'Save current search' },
  'search.openPanelHint': {
    id: 'Klik 2x untuk membuka menu Filter, Dikelompokkan & Favorit',
    en: 'Double-click to open Filters, Group By & Favorites menu',
  },
  'search.openPanelTooltip': {
    id: 'Buka Filter, Dikelompokkan & Favorit (atau klik 2x kotak pencarian)',
    en: 'Open Filters, Group By & Favorites (or double-click the search box)',
  },
  'search.removeFilterAria': { id: 'Hapus filter {label}', en: 'Remove filter {label}' },
  'search.clear': { id: 'Hapus pencarian', en: 'Clear search' },
  'search.filterHeading': { id: 'Filter', en: 'Filters' },
  'search.customFilterBtn': { id: 'Filter Kustom...', en: 'Add Custom Filter...' },
  'search.containsPlaceholder': { id: 'Mengandung teks...', en: 'Contains text...' },
  'search.applyFilter': { id: 'Terapkan Filter', en: 'Apply Filter' },
  'search.groupByHeading': { id: 'Dikelompokkan berdasarkan', en: 'Group By' },
  'search.customGroupHeading': { id: 'Kelompok Kustom', en: 'Custom Groups' },
  'search.favoritesHeading': { id: 'Favorit', en: 'Favorites' },
  'search.favNamePlaceholder': {
    id: 'Nama pencarian favorit...',
    en: 'Favorite search name...',
  },
  'search.deleteFavorite': { id: 'Hapus favorit', en: 'Delete favorite' },
  'search.doubleClickHint': {
    id: 'Klik 2x bilah pencarian kapan saja untuk membuka menu ini.',
    en: 'Double-click the search bar anytime to open this menu.',
  },
  'search.emptyNoMatch': {
    id: 'Tidak ada hasil yang cocok',
    en: 'No matching results found',
  },
  'search.emptyNoData': { id: 'Belum ada data', en: 'No records yet' },
  'search.emptyHint': {
    id: 'Coba ubah kata kunci pencarian atau hapus filter yang aktif.',
    en: 'Try changing your search keyword or clearing active filters.',
  },
  'search.resetBtn': {
    id: 'Reset Pencarian & Filter',
    en: 'Reset Search & Filters',
  },

  // Shared Export Dialog
  'export.title': { id: 'Ekspor Data {module}', en: 'Export {module} Data' },
  'export.modeSelected': {
    id: 'Mengekspor {count} baris terpilih',
    en: 'Exporting {count} selected rows',
  },
  'export.modeFiltered': {
    id: 'Mengekspor semua hasil filter ({count} baris)',
    en: 'Exporting all filtered results ({count} rows)',
  },
  'export.successToast': {
    id: 'Berhasil mengekspor {rows} data {module} ({cols} kolom) ke {file}.',
    en: 'Exported {rows} {module} records ({cols} columns) to {file}.',
  },
  'export.closeAria': { id: 'Tutup dialog ekspor', en: 'Close export dialog' },
  'export.formatLabel': { id: 'Format:', en: 'Format:' },
  'export.templatePlaceholder': { id: 'Template kolom...', en: 'Column templates...' },
  'export.defaultTemplateOption': {
    id: 'Default ({count} kolom)',
    en: 'Default ({count} columns)',
  },
  'export.deleteTemplateTitle': {
    id: 'Hapus template terpilih',
    en: 'Delete selected template',
  },
  'export.saveTemplateBtn': { id: 'Simpan Template', en: 'Save Template' },
  'export.templateNamePlaceholder': {
    id: 'Nama template kolom {module}',
    en: '{module} column template name',
  },
  'export.availableFields': {
    id: 'Field Tersedia ({count})',
    en: 'Available Fields ({count})',
  },
  'export.searchFieldPlaceholder': { id: 'Cari field...', en: 'Search fields...' },
  'export.noMatchingFields': {
    id: 'Belum ada field tersedia yang cocok dengan pencarian.',
    en: 'No available fields match your search.',
  },
  'export.selectedFields': {
    id: 'Field Terpilih ({count})',
    en: 'Selected Fields ({count})',
  },
  'export.reorderHint': {
    id: 'Gunakan panah untuk urutkan',
    en: 'Use arrows to reorder',
  },
  'export.selectAtLeastOne': {
    id: 'Pilih minimal satu kolom dari daftar sebelah kiri.',
    en: 'Select at least one column from the list on the left.',
  },
  'export.moveUp': { id: 'Naikkan', en: 'Move up' },
  'export.moveDown': { id: 'Turunkan', en: 'Move down' },
  'export.removeCol': { id: 'Hapus kolom', en: 'Remove column' },
  'export.exportBtn': { id: 'Ekspor ({count})', en: 'Export ({count})' },
  'common.syncing': { id: 'Menyinkronkan...', en: 'Syncing...' },
  'toast.loadErpErr': { id: 'Gagal memuat data ERP.', en: 'Failed to load ERP data.' },

  // Sales — Maklon PO Queue (Tahap 2)
  'sales.maklon.serviceFallback': { id: 'Jasa Maklon', en: 'Maklon Service' },
  'sales.maklon.drawerAria': {
    id: 'Antrean PO Jasa Maklon Masuk dari Trading',
    en: 'Incoming Trading Maklon PO Queue',
  },
  'sales.maklon.title': {
    id: 'PO Jasa Maklon Masuk dari Trading',
    en: 'Incoming Maklon POs from Trading',
  },
  'sales.maklon.subtitlePending': {
    id: '{n} PO belum diproses menjadi Draft SO PT SHI',
    en: '{n} PO(s) not yet converted to PT SHI Draft SO',
  },
  'sales.maklon.subtitleAllDone': {
    id: 'Seluruh PO Jasa Maklon sudah diproses',
    en: 'All Maklon POs have been processed',
  },
  'sales.maklon.closePanelAria': {
    id: 'Tutup panel PO Maklon',
    en: 'Close Maklon PO panel',
  },
  'sales.maklon.tabUnprocessed': { id: 'Belum Diproses', en: 'Unprocessed' },
  'sales.maklon.tabHistory': { id: 'Riwayat PO Maklon', en: 'Maklon PO History' },
  'sales.maklon.emptyTitle': { id: 'Antrean Bersih', en: 'Queue Clear' },
  'sales.maklon.emptyDesc': {
    id: 'Semua PO Jasa Maklon dari Trading sudah dibuatkan Draft SO atau selesai diproses.',
    en: 'All Maklon POs from Trading already have a Draft SO or have been processed.',
  },
  'sales.maklon.viewHistoryBtn': {
    id: 'Lihat Riwayat PO Maklon ({n})',
    en: 'View Maklon PO History ({n})',
  },
  'sales.maklon.badgeUnprocessed': { id: 'Belum Diproses', en: 'Unprocessed' },
  'sales.maklon.badgeNew': { id: 'Baru', en: 'New' },
  'sales.maklon.targetLabel': { id: 'Target', en: 'Target' },
  'sales.maklon.viewPo': { id: 'Lihat PO', en: 'View PO' },
  'sales.maklon.creatingDraft': { id: 'Membuat Draft...', en: 'Creating Draft...' },
  'sales.maklon.openCreateDraft': {
    id: 'Buka / Buat Draft SO SHI',
    en: 'Open / Create SHI Draft SO',
  },
  'sales.maklon.historyEmpty': {
    id: 'Belum ada riwayat PO Jasa Maklon yang selesai diproses.',
    en: 'No processed Maklon PO history yet.',
  },
  'sales.maklon.openSo': { id: 'Buka SO {doc}', en: 'Open SO {doc}' },
  'sales.maklon.bannerTitle': {
    id: 'PO Jasa Maklon Masuk dari Trading ({n} Belum Diproses)',
    en: 'Incoming Maklon POs from Trading ({n} Unprocessed)',
  },
  'sales.maklon.bannerAction': {
    id: 'Terima PO Trading • Buat Draft SO Jasa Maklon PT SHI',
    en: 'Receive Trading PO • Create PT SHI Maklon Draft SO',
  },
  'sales.maklon.reviewPos': { id: 'Tinjau {n} PO', en: 'Review {n} PO' },
  'sales.maklon.hideSession': {
    id: 'Sembunyikan untuk sesi ini',
    en: 'Hide for this session',
  },
  'sales.maklon.hideBannerAria': {
    id: 'Sembunyikan banner PO Maklon untuk sesi ini',
    en: 'Hide Maklon PO banner for this session',
  },

  // Sales — Sub Views & Configuration (Tahap 2)
  'sales.sub.tagBpomNew': { id: 'Registrasi BPOM Baru', en: 'New BPOM Registration' },
  'sales.sub.tagPriorityCpobab': { id: 'Prioritas CPOBAB', en: 'CPOBAB Priority' },
  'sales.sub.catFinishedHerbal': {
    id: 'Semua / Produk Jadi Herbal',
    en: 'All / Herbal Finished Goods',
  },
  'sales.sub.catExtract': {
    id: 'Semua / Ekstrak & Simplisia',
    en: 'All / Extracts & Simplisia',
  },
  'sales.sub.catPackaging': {
    id: 'Semua / Kemasan & Primer',
    en: 'All / Primary Packaging',
  },
  'sales.sub.catAllPrefix': { id: 'Semua / {name}', en: 'All / {name}' },
  'sales.sub.attrDosage': { id: 'Bentuk Sediaan', en: 'Dosage Form' },
  'sales.sub.attrPackaging': { id: 'Kemasan Primer', en: 'Primary Packaging' },
  'sales.sub.attrCert': { id: 'Sertifikasi Halal & BPOM', en: 'Halal & BPOM Certification' },
  'sales.sub.uomCatWeight': { id: 'Berat', en: 'Weight' },
  'sales.sub.uomCatVolume': { id: 'Volume', en: 'Volume' },
  'sales.sub.plStandard': {
    id: 'Daftar Harga Standar (IDR)',
    en: 'Standard Pricelist (IDR)',
  },
  'sales.sub.plAnnual': {
    id: 'Harga Kontrak Mitra Tahunan (IDR)',
    en: 'Annual Partner Contract Price (IDR)',
  },
  'sales.sub.plTradingStd': {
    id: 'Daftar Harga Jual Standar {company} (IDR)',
    en: 'Standard Sales Pricelist {company} (IDR)',
  },
  'sales.sub.plTradingWholesale': {
    id: 'Harga Distributor & Grosir {company}',
    en: 'Distributor & Wholesale Price {company}',
  },
  'sales.sub.discountIncluded': {
    id: 'Diskon termasuk dalam harga',
    en: 'Discount included in price',
  },
  'sales.sub.discountPublic': {
    id: 'Tampilkan harga publik & diskon',
    en: 'Show public price & discount',
  },
  'sales.sub.loyaltyVol': {
    id: 'Diskon Volume Batch >= 5.000 Unit (5%)',
    en: 'Batch Volume Discount >= 5,000 Units (5%)',
  },
  'sales.sub.loyaltyVolReward': { id: 'Potongan 5% Kontrak', en: '5% Contract Discount' },
  'sales.sub.loyaltyRepeat': {
    id: 'Program Prioritas Repeat Order',
    en: 'Repeat Order Priority Program',
  },
  'sales.sub.loyaltyRepeatReward': {
    id: 'Prioritas Jadwal Kirim',
    en: 'Priority Delivery Schedule',
  },
  'sales.sub.actFollowup': {
    id: 'Follow-up Penawaran & MOQ',
    en: 'Quotation & MOQ Follow-up',
  },
  'sales.sub.actPackaging': {
    id: 'Konfirmasi Desain Kemasan & BPOM',
    en: 'Packaging Design & BPOM Confirmation',
  },
  'sales.sub.actDpReminder': {
    id: 'Pengingat Pembayaran DP',
    en: 'Down Payment Reminder',
  },
  'sales.sub.actDeliverySched': {
    id: 'Konfirmasi Jadwal Pengiriman',
    en: 'Delivery Schedule Confirmation',
  },
  'sales.sub.teamSalesDefault': { id: 'Tim Penjualan', en: 'Sales Team' },
  'sales.sub.teamRegulatory': { id: 'Tim Regulasi', en: 'Regulatory Team' },
  'sales.sub.teamLogistics': { id: 'Logistik', en: 'Logistics' },
  'sales.sub.shipInternal': {
    id: 'Armada Pengiriman Internal',
    en: 'Internal Delivery Fleet',
  },
  'sales.sub.shipInternalCompany': {
    id: 'Armada Pengiriman {company}',
    en: '{company} Delivery Fleet',
  },
  'sales.sub.shipCargo': {
    id: 'Cargo Darat / Ekspedisi Lintas Daerah',
    en: 'Land Cargo / Regional Courier',
  },
  'sales.sub.shipPickup': {
    id: 'Ambil Sendiri di Gudang',
    en: 'Warehouse Self-Pickup',
  },
  'sales.sub.shipPickupWh': {
    id: 'Ambil Sendiri di {wh} ({loc})',
    en: 'Self-Pickup at {wh} ({loc})',
  },
  'sales.sub.rateByRoute': { id: 'Sesuai Rute', en: 'By Route' },
  'sales.sub.rateByWeight': { id: 'Sesuai Berat (Kg)', en: 'By Weight (Kg)' },
  'sales.sub.rateStandard': { id: 'Sesuai Tarif', en: 'Standard Rate' },
  'sales.sub.whFallback': { id: 'Gudang {company}', en: '{company} Warehouse' },
  'sales.sub.companyLocFallback': { id: 'Lokasi Perusahaan', en: 'Company Location' },
  'sales.sub.teamCustScope': {
    id: 'Penjualan Customer ({company})',
    en: 'Customer Sales ({company})',
  },
  'sales.sub.teamMaklonOnly': {
    id: 'Tim Jasa Maklon Murni (Toll Manufacturing)',
    en: 'Toll Manufacturing Service Team',
  },
  'sales.sub.teamIntercompany': {
    id: 'Tim Order Internal & Intercompany',
    en: 'Internal & Intercompany Orders Team',
  },
  'sales.sub.teamTradingDist': {
    id: 'Tim Penjualan & Distribusi {company}',
    en: '{company} Sales & Distribution Team',
  },
  'sales.sub.teamMaklonB2b': {
    id: 'Tim Maklon B2B & OEM ({company})',
    en: 'B2B Maklon & OEM Team ({company})',
  },
  'sales.sub.salesPic': { id: 'PIC Penjualan', en: 'Sales PIC' },
  'sales.sub.openPipeline': { id: 'Buka Pipeline', en: 'Open Pipeline' },
  'sales.sub.quotations': { id: 'Penawaran', en: 'Quotations' },
  'sales.sub.toInvoice': { id: 'Siap Difakturkan', en: 'To Invoice' },
  'sales.sub.revenueAchieved': { id: 'Omzet Tercapai', en: 'Revenue Achieved' },
  'sales.sub.salesTarget': { id: 'Target Penjualan', en: 'Sales Target' },
  'sales.sub.variantsTitle': {
    id: 'Daftar Varian Produk Jadi & Sediaan Maklon',
    en: 'Finished Goods & Maklon Dosage Variants',
  },
  'sales.sub.activeVariants': { id: '{n} Varian Aktif', en: '{n} Active Variants' },
  'sales.sub.colVariantSku': { id: 'SKU Varian', en: 'Variant SKU' },
  'sales.sub.colProductName': { id: 'Nama Produk', en: 'Product Name' },
  'sales.sub.colBrandOwner': { id: 'Klien Pemilik Merek', en: 'Brand Owner Client' },
  'sales.sub.colDosageAttr': { id: 'Atribut Sediaan', en: 'Dosage Attributes' },
  'sales.sub.colSalePrice': { id: 'Harga Jual', en: 'Unit Price' },
  'sales.sub.colUom': { id: 'Satuan', en: 'UoM' },
  'sales.sub.generalProduct': { id: 'Produk Umum', en: 'General Product' },
  'sales.sub.herbalDosage': { id: 'Sediaan Herbal', en: 'Herbal Dosage' },
  'sales.sub.pricelistsTitle': {
    id: 'Daftar Harga (Pricelists)',
    en: 'Pricelists',
  },
  'sales.sub.newPricelistPlaceholder': {
    id: 'Nama daftar harga baru...',
    en: 'New pricelist name...',
  },
  'sales.sub.pricelistAdded': {
    id: 'Daftar Harga baru ditambahkan.',
    en: 'New pricelist added.',
  },
  'sales.sub.colPricelistName': { id: 'Nama Daftar Harga', en: 'Pricelist Name' },
  'sales.sub.colCurrency': { id: 'Mata Uang', en: 'Currency' },
  'sales.sub.colDiscountPolicy': { id: 'Kebijakan Diskon', en: 'Discount Policy' },
  'sales.sub.colMinMoq': { id: 'Min. MOQ', en: 'Min. MOQ' },
  'sales.sub.loyaltyTitle': {
    id: 'Program Diskon & Loyalitas Klien Maklon',
    en: 'Discount & Client Loyalty Programs',
  },
  'sales.sub.programCount': { id: '{n} Program', en: '{n} Programs' },
  'sales.sub.colProgramName': { id: 'Nama Program', en: 'Program Name' },
  'sales.sub.colProgramType': { id: 'Jenis Program', en: 'Program Type' },
  'sales.sub.colReward': { id: 'Benefit / Hadiah', en: 'Benefit / Reward' },
  'sales.sub.inactive': { id: 'Nonaktif', en: 'Inactive' },
  'sales.sub.settingsTitle': { id: 'Pengaturan Sales', en: 'Sales Settings' },
  'sales.sub.saveSettings': { id: 'Simpan Pengaturan', en: 'Save Settings' },
  'sales.sub.autoMtoTitle': {
    id: 'Otomatis Buat Manufacturing Order (Make-to-Order)',
    en: 'Auto-Create Manufacturing Order (Make-to-Order)',
  },
  'sales.sub.autoMtoDesc': {
    id: 'Langsung buat MO & cek stok bahan pabrik/klien saat Sales Order dikonfirmasi.',
    en: 'Automatically create MO and check factory/client material stock upon Sales Order confirmation.',
  },
  'sales.sub.defaultDpLabel': {
    id: 'Default Syarat DP (%)',
    en: 'Default Down Payment (%)',
  },
  'sales.sub.defaultLeadDaysLabel': {
    id: 'Standar Lead Time Produksi (Hari)',
    en: 'Standard Production Lead Time (Days)',
  },
  'sales.sub.teamConfigTitle': {
    id: 'Tim Penjualan — {company}',
    en: 'Sales Team — {company}',
  },
  'sales.sub.teamTradingDesc': {
    id: 'Penanganan order penjualan customer, surat jalan, dan penagihan faktur.',
    en: 'Handles customer sales orders, delivery notes, and invoicing.',
  },
  'sales.sub.teamMaklonDesc': {
    id: 'Penanganan penawaran maklon, kontrak OEM/toll manufacturing, dan jadwal produksi.',
    en: 'Handles maklon quotations, OEM/toll manufacturing contracts, and production schedules.',
  },
  'sales.sub.activeOrdersCount': { id: '{n} Order Aktif', en: '{n} Active Orders' },
  'sales.sub.tagsTitle': { id: 'Tag Penjualan', en: 'Sales Tags' },
  'sales.sub.newTagPlaceholder': { id: 'Nama tag baru...', en: 'New tag name...' },
  'sales.sub.addTag': { id: 'Tambah Tag', en: 'Add Tag' },
  'sales.sub.quoteTemplateTitle': {
    id: 'Template Penawaran Maklon',
    en: 'Maklon Quotation Templates',
  },
  'sales.sub.quoteTemplateItem': {
    id: 'Template Penawaran — {name}',
    en: 'Quotation Template — {name}',
  },
  'sales.sub.quoteTemplateMeta': {
    id: '{form} · Basis {qty} unit · {bpom}',
    en: '{form} · Base {qty} units · {bpom}',
  },
  'sales.sub.categoriesTitle': { id: 'Kategori Produk', en: 'Product Categories' },
  'sales.sub.newCategoryPlaceholder': {
    id: 'Nama kategori...',
    en: 'Category name...',
  },
  'sales.sub.colCategory': { id: 'Kategori', en: 'Category' },
  'sales.sub.colParent': { id: 'Induk', en: 'Parent' },
  'sales.sub.colProdRoute': { id: 'Rute Produksi', en: 'Production Route' },
  'sales.sub.attributesTitle': {
    id: 'Atribut Produk & Sediaan',
    en: 'Product & Dosage Attributes',
  },
  'sales.sub.displayType': { id: 'Tipe Tampilan: {type}', en: 'Display Type: {type}' },
  'sales.sub.uomTitle': {
    id: 'Satuan Ukuran (UoM)',
    en: 'Units of Measure (UoM)',
  },
  'sales.sub.newUomPlaceholder': {
    id: 'Nama satuan (misal: Strip)',
    en: 'Unit name (e.g. Strip)',
  },
  'sales.sub.addUom': { id: 'Tambah UoM', en: 'Add UoM' },
  'sales.sub.colCategoryLabel': { id: 'Kategori', en: 'Category' },
  'sales.sub.colRatio': { id: 'Rasio', en: 'Ratio' },
  'sales.sub.paymentTermsTitle': { id: 'Termin Pembayaran', en: 'Payment Terms' },
  'sales.sub.paymentTermsStdLabel': {
    id: 'Termin Standar Maklon:',
    en: 'Standard Maklon Terms:',
  },
  'sales.sub.paymentTermsStdDesc': {
    id: 'DP {dp}% sebelum produksi, Pelunasan {bal}% saat batch lolos QC & siap kirim.',
    en: '{dp}% deposit before production, {bal}% balance when batch passes QC & ready to ship.',
  },
  'sales.sub.paymentMethodLabel': {
    id: 'Metode Pembayaran:',
    en: 'Payment Method:',
  },
  'sales.sub.paymentMethodDesc': {
    id: 'Transfer Bank Virtual Account / Giro Perusahaan.',
    en: 'Bank Transfer Virtual Account / Company Giro.',
  },
  'sales.sub.activityTypesTitle': {
    id: 'Tipe Aktivitas Penjualan',
    en: 'Sales Activity Types',
  },
  'sales.sub.colActivityName': { id: 'Nama Aktivitas', en: 'Activity Name' },
  'sales.sub.colDeadline': { id: 'Batas Waktu', en: 'Due In' },
  'sales.sub.colDefaultOwner': {
    id: 'Penanggung Jawab Default',
    en: 'Default Assignee',
  },
  'sales.sub.daysCount': { id: '{n} hari', en: '{n} days' },
  'sales.sub.shippingTitle': { id: 'Metode Pengiriman', en: 'Shipping Methods' },
  'sales.sub.newCarrierPlaceholder': {
    id: 'Nama ekspedisi baru...',
    en: 'New carrier name...',
  },
  'sales.sub.colProvider': { id: 'Provider', en: 'Provider' },
  'sales.sub.colRate': { id: 'Tarif', en: 'Rate' },

  // Sales — Form Sheet (Tahap 2)
  'sales.form.defaultSalesTeam': { id: 'Penjualan', en: 'Sales' },
  'sales.form.defaultPaymentTerm': { id: 'DP 50% + Pelunasan', en: '50% DP + Balance' },
  'sales.form.shipAsapBackorder': {
    id: 'Secepatnya, dengan pesanan yang tertunda',
    en: 'As soon as possible, with backorders',
  },
  'sales.form.shipAllReady': {
    id: 'Ketika semua produk siap',
    en: 'When all products are ready',
  },
  'sales.form.immediate': { id: 'Langsung', en: 'Immediate' },
  'sales.form.net14': { id: 'Net 14 Hari', en: 'Net 14 Days' },
  'sales.form.net30': { id: 'Net 30 Hari', en: 'Net 30 Days' },
  'sales.form.dpPctLabel': { id: 'DP {n}%', en: 'DP {n}%' },
  'sales.form.formulaFallback': { id: 'Formula {code}', en: 'Formula {code}' },
  'sales.form.itemFallback': { id: 'Item', en: 'Item' },
  'sales.form.newSectionDefault': { id: 'Bagian Baru', en: 'New Section' },
  'sales.form.newNoteDefault': {
    id: 'Catatan: Termasuk pengemasan standar CPOBAB',
    en: 'Note: Includes standard CPOBAB packaging',
  },
  'sales.form.maklonProductFallback': { id: 'Produk Maklon', en: 'Maklon Product' },
  'sales.form.valSelectClient': {
    id: 'Pilih Pelanggan terlebih dahulu sebelum menyimpan penawaran.',
    en: 'Please select a Customer before saving the quotation.',
  },
  'sales.form.valSelectLineTrading': {
    id: 'Klik "Tambahkan Baris" atau "Katalog" untuk memilih minimal 1 produk.',
    en: 'Click "Add Line" or "Catalog" to select at least 1 product.',
  },
  'sales.form.valSelectLineMaklon': {
    id: 'Klik "Tambahkan Baris" atau "Katalog" untuk memilih minimal 1 produk/formula.',
    en: 'Click "Add Line" or "Catalog" to select at least 1 product/formula.',
  },
  'sales.form.valMoBomMissing': {
    id: 'Produk "{name}" belum memiliki BoM terpilih.',
    en: 'Product "{name}" does not have a selected BoM.',
  },
  'sales.form.valMoExceedsRemaining': {
    id: 'Total batch ({sum}) melebihi sisa SO ({rem}) untuk {name}.',
    en: 'Total batches ({sum}) exceed remaining SO qty ({rem}) for {name}.',
  },
  'sales.form.valMoMinBatch': {
    id: 'Masukkan minimal 1 batch dengan kuantitas > 0.',
    en: 'Enter at least 1 batch with quantity > 0.',
  },
  'sales.form.btnSend': { id: 'Kirim', en: 'Send' },
  'sales.form.btnConfirming': { id: 'Mengonfirmasi...', en: 'Confirming...' },
  'sales.form.btnPreview': { id: 'Pratinjau', en: 'Preview' },
  'sales.form.btnCancelling': { id: 'Membatalkan...', en: 'Cancelling...' },
  'sales.form.btnIssuingPo': { id: 'Menerbitkan PO...', en: 'Issuing PO...' },
  'sales.form.btnCreateMaklonPoAgain': {
    id: 'Buat PO Jasa Maklon Lagi ke SHI',
    en: 'Create Another Maklon PO to SHI',
  },
  'sales.form.btnCreateMaklonPo': {
    id: 'Buat PO Jasa Maklon ke SHI',
    en: 'Create Maklon PO to SHI',
  },
  'sales.form.btnCreatingMo': { id: 'Membuat MO...', en: 'Creating MO...' },
  'sales.form.btnCreateMoSplit': {
    id: 'Buat MO Sisa / Split Batch',
    en: 'Create Remaining MO / Split Batch',
  },
  'sales.form.btnCreateMoSchedule': {
    id: 'Buat MO / Jadwal Batch',
    en: 'Create MO / Schedule Batch',
  },
  'sales.form.btnDiInternalDo': {
    id: 'Delivery Instruction & Internal DO',
    en: 'Delivery Instruction & Internal DO',
  },
  'sales.form.btnCustomerDo': {
    id: 'Surat Jalan Customer (DO)',
    en: 'Customer Delivery Order (DO)',
  },
  'sales.form.btnDraftCustInv': {
    id: 'Buat Draft Faktur Customer',
    en: 'Create Draft Customer Invoice',
  },
  'sales.form.btnDraftMaklonInv': {
    id: 'Buat Draft Invoice Maklon',
    en: 'Create Draft Maklon Invoice',
  },
  'sales.form.btnCreatingInv': { id: 'Membuat Faktur...', en: 'Creating Invoice...' },
  'sales.form.btnCreateInv': { id: 'Buat Faktur', en: 'Create Invoice' },
  'sales.form.btnUnlocking': { id: 'Membuka...', en: 'Unlocking...' },
  'sales.form.btnLocking': { id: 'Mengunci...', en: 'Locking...' },
  'sales.form.btnLock': { id: 'Lock', en: 'Lock' },
  'sales.form.btnUnlock': { id: 'Unlock', en: 'Unlock' },
  'sales.form.statusQuotation': { id: 'Quotation', en: 'Quotation' },
  'sales.form.statusQuotationSent': { id: 'Quotation Sent', en: 'Quotation Sent' },
  'sales.form.statusSalesOrder': { id: 'Sales Order', en: 'Sales Order' },
  'sales.form.statusLocked': { id: 'Locked', en: 'Locked' },
  'sales.form.statusCancelled': { id: 'Dibatalkan', en: 'Cancelled' },
  'sales.form.previewPortalTitle': {
    id: 'Pratinjau Portal Pelanggan:',
    en: 'Customer Portal Preview:',
  },
  'sales.form.previewNoClient': {
    id: 'Pelanggan belum dipilih',
    en: 'No customer selected',
  },
  'sales.form.previewNoProduct': { id: 'Belum ada produk', en: 'No product yet' },
  'sales.form.previewOnlineSig': { id: 'Tanda tangan online', en: 'Online signature' },
  'sales.form.previewOn': { id: 'Aktif', en: 'Enabled' },
  'sales.form.previewOff': { id: 'Nonaktif', en: 'Disabled' },
  'sales.form.smartPoMaklon': { id: 'PO Maklon ({doc})', en: 'Maklon PO ({doc})' },
  'sales.form.smartSuratJalan': { id: 'Surat Jalan ({doc})', en: 'Delivery Note ({doc})' },
  'sales.form.smartReadyDo': { id: 'Siap Surat Jalan', en: 'Ready for Delivery Note' },
  'sales.form.smartDelivery': { id: 'Delivery', en: 'Delivery' },
  'sales.form.smartValidated': { id: '(Tervalidasi)', en: '(Validated)' },
  'sales.form.smartInvoices': { id: 'Faktur', en: 'Invoices' },
  'sales.form.smartCustomer': { id: 'Pelanggan', en: 'Customer' },
  'sales.form.smartPreview': { id: 'Pratinjau', en: 'Preview' },
  'sales.form.smartMfg': { id: 'Manufaktur', en: 'Manufacturing' },
  'sales.form.smartDraftPpic': { id: '(Draft PPIC)', en: '(PPIC Draft)' },
  'sales.form.smartDraftCount': { id: '({n} Draft)', en: '({n} Draft)' },
  'sales.form.smartBatchCount': { id: '({n} Batch)', en: '({n} Batch)' },
  'sales.form.titleNew': { id: 'Baru', en: 'New' },
  'sales.form.scopeTrading': {
    id: 'Sales Order Customer (Trading)',
    en: 'Customer Sales Order (Trading)',
  },
  'sales.form.scopeMaklon': {
    id: 'Sales Order Jasa Maklon (PT SHI)',
    en: 'Maklon Service Sales Order (PT SHI)',
  },
  'sales.form.planMoComplete': { id: 'MO Sudah Lengkap', en: 'MO Complete' },
  'sales.form.planMoPartial': {
    id: 'MO Sebagian — Buat Sisa Batch',
    en: 'Partial MO — Create Remaining Batch',
  },
  'sales.form.planReadyMo': { id: 'Siap Buat MO (Step 4)', en: 'Ready for MO (Step 4)' },
  'sales.form.planDraft': { id: 'Perencanaan: Draft', en: 'Planning: Draft' },
  'sales.form.icTradingEntity': {
    id: 'Entitas Trading Pemberi Maklon',
    en: 'Ordering Trading Entity',
  },
  'sales.form.icTradingPo': { id: 'No. PO Maklon Trading', en: 'Trading Maklon PO No.' },
  'sales.form.icFinalCustomer': {
    id: 'Customer Akhir (Brand Owner)',
    en: 'End Customer (Brand Owner)',
  },
  'sales.form.icCustomerRef': { id: 'Ref. Order Customer', en: 'Customer Order Ref.' },
  'sales.form.companyFallback': { id: 'Perusahaan #{id}', en: 'Company #{id}' },
  'sales.form.labelCustomer': { id: 'Pelanggan', en: 'Customer' },
  'sales.form.phSearchCustomer': {
    id: 'Ketik untuk mencari pelanggan...',
    en: 'Type to search customers...',
  },
  'sales.form.emptyCustomerSearch': {
    id: 'Pelanggan tidak ditemukan',
    en: 'Customer not found',
  },
  'sales.form.addNewCustomer': {
    id: '+ Tambah Pelanggan Baru...',
    en: '+ Add New Customer...',
  },
  'sales.form.labelBpomPrefix': { id: 'Prefix BPOM', en: 'BPOM Prefix' },
  'sales.form.phCustomerRef': {
    id: 'No. PO / Referensi dari customer...',
    en: 'Customer PO / reference number...',
  },
  'sales.form.labelExpiry': { id: 'Kedaluwarsa', en: 'Expiration' },
  'sales.form.labelQuotationDate': { id: 'Tanggal Penawaran', en: 'Quotation Date' },
  'sales.form.labelPaymentTerm': { id: 'Termin Pembayaran', en: 'Payment Terms' },
  'sales.form.labelDeliveryDate': { id: 'Tanggal Pengiriman', en: 'Delivery Date' },
  'sales.form.tabOrderLines': { id: 'Detail Order', en: 'Order Lines' },
  'sales.form.tabOtherInfo': { id: 'Info Lainnya', en: 'Other Info' },
  'sales.form.taxExcl': { id: 'Tidak Termasuk Pajak', en: 'Tax Excluded' },
  'sales.form.taxIncl': { id: 'Termasuk Pajak', en: 'Tax Included' },
  'sales.form.taxExclShort': { id: 'Tdk Termasuk Pajak', en: 'Excl. Tax' },
  'sales.form.colProductSku': { id: 'SKU Produk', en: 'Product SKU' },
  'sales.form.colProduct': { id: 'Produk', en: 'Product' },
  'sales.form.colVariant': { id: 'Varian Produk', en: 'Product Variant' },
  'sales.form.colRoute': { id: 'Rute', en: 'Route' },
  'sales.form.colQty': { id: 'Kuantitas', en: 'Quantity' },
  'sales.form.colDelivered': { id: 'Delivered', en: 'Delivered' },
  'sales.form.colInvoiced': { id: 'Invoiced', en: 'Invoiced' },
  'sales.form.colLeadTime': { id: 'Lead Time', en: 'Lead Time' },
  'sales.form.colUnit': { id: 'Unit', en: 'Unit' },
  'sales.form.colUnitPrice': { id: 'Harga Satuan', en: 'Unit Price' },
  'sales.form.colUnitCost': { id: 'Biaya Satuan', en: 'Unit Cost' },
  'sales.form.colTax': { id: 'Pajak', en: 'Taxes' },
  'sales.form.colMargin': { id: 'Margin', en: 'Margin' },
  'sales.form.colMarginPct': { id: 'Margin (%)', en: 'Margin (%)' },
  'sales.form.colSubtotal': { id: 'Subtotal', en: 'Subtotal' },
  'sales.form.colToggleTitle': {
    id: 'Atur Kolom Tabel Detail Order',
    en: 'Configure Order Line Columns',
  },
  'sales.form.colToggleMenuHeader': {
    id: 'Tampilkan Kolom Detail Order',
    en: 'Show Order Line Columns',
  },
  'sales.form.optDelivered': { id: 'Delivered (Terkirim)', en: 'Delivered' },
  'sales.form.optInvoiced': { id: 'Invoiced (Difakturkan)', en: 'Invoiced' },
  'sales.form.optUnit': { id: 'Unit (UoM)', en: 'Unit (UoM)' },
  'sales.form.optLeadTime': { id: 'Lead Time (Lama Waktu)', en: 'Lead Time' },
  'sales.form.phSelectFinishedGood': {
    id: 'Pilih Produk Jadi (Tanpa BoM)...',
    en: 'Select Finished Good (No BoM)...',
  },
  'sales.form.phSelectBomExisting': {
    id: '{name} (Pilih BoM...)',
    en: '{name} (Select BoM...)',
  },
  'sales.form.phSelectBom': {
    id: 'Pilih Produk / Formula BoM...',
    en: 'Select Product / BoM Formula...',
  },
  'sales.form.routeMaklonShi': { id: 'Maklon ke PT SHI', en: 'Maklon to PT SHI' },
  'sales.form.routeManufacture': {
    id: 'Manufacture (Perencanaan Terpisah)',
    en: 'Manufacture (Separate Planning)',
  },
  'sales.form.taxPpn11': { id: '11% (PPN)', en: '11% (VAT)' },
  'sales.form.taxNonLux12': { id: '12% (Non-Luxury)', en: '12% (Non-Luxury)' },
  'sales.form.addLine': { id: 'Tambahkan Baris', en: 'Add a product' },
  'sales.form.addSection': { id: 'Tambahkan Bagian', en: 'Add a section' },
  'sales.form.addNote': { id: 'Tambahkan Catatan', en: 'Add a note' },
  'sales.form.catalog': { id: 'Katalog', en: 'Catalog' },
  'sales.form.catalogTitleTrading': {
    id: 'Pilih Produk Jadi (Penjualan Customer Trading)',
    en: 'Select Finished Good (Trading Customer Sales)',
  },
  'sales.form.catalogTitleMaklon': {
    id: 'Pilih Produk & Formula BoM Maklon',
    en: 'Select Product & Maklon BoM Formula',
  },
  'sales.form.catalogEmptyTrading': {
    id: 'Belum ada produk jadi yang dapat dijual (Can be Sold).',
    en: 'No sellable finished goods available yet.',
  },
  'sales.form.catalogEmptyMaklon': {
    id: 'Belum ada formula BoM untuk produk yang dapat dijual (Can be Sold).',
    en: 'No BoM formulas available for sellable products yet.',
  },
  'sales.form.phTerms': { id: 'Syarat dan ketentuan...', en: 'Terms and conditions...' },
  'sales.form.labelUntaxed': { id: 'Jumlah Sebelum Pajak:', en: 'Untaxed Amount:' },
  'sales.form.labelTaxAmount': { id: 'Pajak Barang:', en: 'Taxes:' },
  'sales.form.labelTotal': { id: 'Total:', en: 'Total:' },
  'sales.form.labelMarginPct': { id: 'Margin ({pct}%):', en: 'Margin ({pct}%):' },
  'sales.form.secConfirmation': { id: 'KONFIRMASI', en: 'CONFIRMATION' },
  'sales.form.labelOnlineSig': { id: 'Tanda tangan online', en: 'Online signature' },
  'sales.form.labelDownPayment': { id: 'Uang Muka', en: 'Down Payment' },
  'sales.form.secInvoicing': { id: 'PENAGIHAN', en: 'INVOICING' },
  'sales.form.labelFiscalPos': { id: 'Posisi Fiskal', en: 'Fiscal Position' },
  'sales.form.fpRegularPkp': { id: 'Reguler PKP (PPN 11%)', en: 'Standard VAT (11%)' },
  'sales.form.fpExportTaxFree': { id: 'Bebas Pajak / Ekspor', en: 'Tax Exempt / Export' },
  'sales.form.fpNonPkp': { id: 'Non-PKP', en: 'Non-VAT' },
  'sales.form.labelPaymentMethod': { id: 'Metode Pembayaran', en: 'Payment Method' },
  'sales.form.pmBankTransfer': { id: 'Transfer Bank / VA', en: 'Bank Transfer / VA' },
  'sales.form.pmGiro': { id: 'Giro Perusahaan', en: 'Company Giro' },
  'sales.form.pmCash': { id: 'Tunai', en: 'Cash' },
  'sales.form.labelProject': { id: 'Proyek', en: 'Project' },
  'sales.form.labelJournal': { id: 'Jurnal', en: 'Journal' },
  'sales.form.secTracking': { id: 'PELACAKAN', en: 'TRACKING' },
  'sales.form.labelSourceDoc': { id: 'Dokumen Sumber', en: 'Source Document' },
  'sales.form.labelCampaign': { id: 'Kampanye', en: 'Campaign' },
  'sales.form.labelMedia': { id: 'Media', en: 'Medium' },
  'sales.form.labelUtmSource': { id: 'Sumber', en: 'Source' },
  'sales.form.secSales': { id: 'PENJUALAN', en: 'SALES' },
  'sales.form.labelSalesperson': { id: 'Penjual', en: 'Salesperson' },
  'sales.form.labelSalesTeam': { id: 'Tim Penjualan', en: 'Sales Team' },
  'sales.form.teamMaklonB2b': { id: 'Penjualan Maklon B2B', en: 'B2B Maklon Sales' },
  'sales.form.teamOemHerbal': { id: 'Penjualan OEM Herbal', en: 'OEM Herbal Sales' },
  'sales.form.labelTemplate': { id: 'Template', en: 'Template' },
  'sales.form.labelClientRef': { id: 'Referensi Pelanggan', en: 'Customer Reference' },
  'sales.form.labelTags': { id: 'Label', en: 'Tags' },
  'sales.form.secShipping': { id: 'PENGIRIMAN', en: 'DELIVERY' },
  'sales.form.labelIncoterm': { id: 'Incoterm', en: 'Incoterm' },
  'sales.form.incotermExw': { id: 'EXW - Ambil di Pabrik', en: 'EXW - Factory Pickup' },
  'sales.form.incotermDdp': {
    id: 'DDP - Kirim ke Gudang Klien',
    en: 'DDP - Delivered to Client Warehouse',
  },
  'sales.form.labelIncotermLoc': { id: 'Lokasi Incoterm', en: 'Incoterm Location' },
  'sales.form.labelWarehouse': { id: 'Gudang', en: 'Warehouse' },
  'sales.form.labelShippingPolicy': { id: 'Kebijakan Pengiriman', en: 'Shipping Policy' },
  'sales.form.chatterJustNow': { id: 'Baru saja', en: 'Just now' },
  'sales.form.chatterNewRecord': {
    id: 'Membuat record baru...',
    en: 'Creating new record...',
  },
  'sales.form.chatterInvCreated': {
    id: 'Faktur {doc} ({amount}) dibuat oleh Marketing sesuai barang terkirim — {status}',
    en: 'Invoice {doc} ({amount}) created from delivered goods — {status}',
  },
  'sales.form.chatterPaid': { id: 'Lunas', en: 'Paid' },
  'sales.form.chatterUnpaid': { id: 'Menunggu Pembayaran', en: 'Awaiting Payment' },
  'sales.form.chatterDoValidated': {
    id: 'Delivery Order WH/OUT/{doc} divalidasi Gudang ({qty} {uom} terkirim)',
    en: 'Delivery Order WH/OUT/{doc} validated by Warehouse ({qty} {uom} delivered)',
  },
  'sales.form.chatterLockedStatus': {
    id: 'Sales Order → Locked (Status)',
    en: 'Sales Order → Locked (Status)',
  },
  'sales.form.chatterConfirmedWithMo': {
    id: 'Quotation confirmed · Sales Order dikonfirmasi · {n} Manufacturing Order ({mos}) terjadwal',
    en: 'Quotation confirmed · Sales Order confirmed · {n} Manufacturing Order(s) ({mos}) scheduled',
  },
  'sales.form.chatterConfirmedNoMo': {
    id: 'Quotation confirmed · Quotation → Sales Order (siap tindak lanjut PO Maklon / Perencanaan Produksi)',
    en: 'Quotation confirmed · Quotation → Sales Order (ready for Maklon PO / Production Planning)',
  },
  'sales.form.chatterSentMsg': {
    id: 'Penawaran {doc} dikirim ke {client}',
    en: 'Quotation {doc} sent to {client}',
  },
  'sales.form.chatterCreatedMsg': {
    id: 'Sales Order created',
    en: 'Sales Order created',
  },
  'sales.form.chatterSendMessage': { id: 'Kirim pesan', en: 'Send message' },
  'sales.form.chatterLogNote': { id: 'Log catatan', en: 'Log note' },
  'sales.form.chatterActivities': { id: 'Aktivitas', en: 'Activities' },
  'sales.form.chatterSearchTitle': { id: 'Cari catatan', en: 'Search logs' },
  'sales.form.chatterSearchPh': {
    id: 'Cari di riwayat chatter...',
    en: 'Search chatter history...',
  },
  'sales.form.chatterInternalNote': { id: 'Catatan Internal', en: 'Internal Note' },
  'sales.form.chatterSendMsgTo': {
    id: 'Kirim Pesan ke {name}',
    en: 'Send Message to {name}',
  },
  'sales.form.chatterNotePh': {
    id: 'Tulis catatan internal tim maklon...',
    en: 'Write an internal note for the team...',
  },
  'sales.form.chatterMsgPh': {
    id: 'Tulis pesan untuk pelanggan...',
    en: 'Write a message for the customer...',
  },
  'sales.form.chatterToday': { id: 'Hari Ini', en: 'Today' },
  'sales.form.moTitle': {
    id: 'Buat Manufacturing Order (MO) — {doc}',
    en: 'Create Manufacturing Order (MO) — {doc}',
  },
  'sales.form.moSubtitle': {
    id: 'Pilih formula BoM aktif per baris SO dan bagi menjadi beberapa batch produksi jika diperlukan. Kebutuhan bahan & PR shortage dihitung otomatis.',
    en: 'Choose an active BoM formula per SO line and split into multiple production batches if needed. Material requirements & shortage PRs are calculated automatically.',
  },
  'sales.form.moPrevScheduled': {
    id: 'MO Terjadwal Sebelumnya ({n}):',
    en: 'Previously Scheduled MOs ({n}):',
  },
  'sales.form.moOrderLabel': { id: 'Order:', en: 'Order:' },
  'sales.form.moScheduledLabel': { id: 'Sudah Dijadwalkan:', en: 'Scheduled:' },
  'sales.form.moRemainingLabel': { id: 'Sisa:', en: 'Remaining:' },
  'sales.form.moActiveBomLabel': { id: 'BoM Aktif:', en: 'Active BoM:' },
  'sales.form.moSelectBom': { id: '-- Pilih BoM --', en: '-- Select BoM --' },
  'sales.form.moBomActiveBadge': { id: '★ Aktif', en: '★ Active' },
  'sales.form.moBomArchiveFallback': { id: 'arsip', en: 'archived' },
  'sales.form.moAllScheduled': {
    id: 'Seluruh kuantitas baris SO ini sudah dibuatkan Manufacturing Order.',
    en: 'All quantity on this SO line already has Manufacturing Orders created.',
  },
  'sales.form.moColQtyBatch': { id: 'Qty Batch', en: 'Batch Qty' },
  'sales.form.moColTargetDate': { id: 'Tanggal Target', en: 'Target Date' },
  'sales.form.moColLotOpt': { id: 'No. Lot (Opsional)', en: 'Lot No. (Optional)' },
  'sales.form.moColBatchNote': { id: 'Catatan Batch', en: 'Batch Notes' },
  'sales.form.moColAction': { id: 'Aksi', en: 'Action' },
  'sales.form.moPhAuto': { id: 'Auto', en: 'Auto' },
  'sales.form.moPhBatchNote': {
    id: 'Catatan produksi batch...',
    en: 'Batch production notes...',
  },
  'sales.form.moAddSplitBatch': {
    id: '+ Split Tambah Batch Produksi',
    en: '+ Add Split Production Batch',
  },
  'sales.form.moTotalPlanned': {
    id: 'Total direncanakan: {planned} / {rem} {uom}',
    en: 'Total planned: {planned} / {rem} {uom}',
  },
  'sales.form.moSubmitBtn': {
    id: 'Terbitkan MO & Cek Bahan',
    en: 'Release MO & Check Materials',
  },

  // Sales — List View, Filters, Reports, Modals & Exports (Tahap 2)
  'sales.view.colOrderNumber': { id: 'Nomor', en: 'Number' },
  'sales.view.colOrderDate': { id: 'Tanggal Order', en: 'Order Date' },
  'sales.view.colShippingDate': { id: 'Tanggal Pengiriman', en: 'Shipping Date' },
  'sales.view.colCommitmentDate': { id: 'Janji Pengiriman', en: 'Commitment Date' },
  'sales.view.colCustomer': { id: 'Pelanggan', en: 'Customer' },
  'sales.view.colSalesperson': { id: 'Penjual', en: 'Salesperson' },
  'sales.view.colSalesTeam': { id: 'Tim Penjualan', en: 'Sales Team' },
  'sales.view.colUntaxed': { id: 'Jumlah Sebelum Pajak', en: 'Untaxed Amount' },
  'sales.view.colTax': { id: 'Pajak', en: 'Taxes' },
  'sales.view.colTotal': { id: 'Total', en: 'Total' },
  'sales.view.colTags': { id: 'Label', en: 'Tags' },
  'sales.view.colInvoiceStatus': { id: 'Status Faktur', en: 'Invoice Status' },
  'sales.view.colActivity': { id: 'Aktivitas', en: 'Activities' },
  'sales.view.colClientRef': { id: 'Referensi Pelanggan', en: 'Customer Reference' },
  'sales.view.colExpiryDate': { id: 'Kedaluwarsa', en: 'Expiration' },

  'sales.view.fltMyQuotations': { id: 'Penawaran Saya', en: 'My Quotations' },
  'sales.view.fltQuotationsOnly': { id: 'Penawaran', en: 'Quotations' },
  'sales.view.fltSalesOrders': { id: 'Order Penjualan', en: 'Sales Orders' },
  'sales.view.fltNotCancelled': { id: 'Tidak Dibatalkan', en: 'Not Cancelled' },
  'sales.view.fltToConfirm': { id: 'Untuk Dikonfirmasi', en: 'To Confirm' },
  'sales.view.fltToDeliver': { id: 'Untuk Dikirim', en: 'To Deliver' },
  'sales.view.fltToInvoice': { id: 'Siap Difakturkan', en: 'To Invoice' },
  'sales.view.fltToUpsell': { id: 'Untuk di-Upsell', en: 'To Upsell' },
  'sales.view.fltCreatedDate': { id: 'Tanggal dibuat', en: 'Creation Date' },
  'sales.view.fltToday': { id: 'Hari Ini', en: 'Today' },
  'sales.view.flt7d': { id: '7 Hari Terakhir', en: 'Last 7 Days' },
  'sales.view.fltMonth': { id: 'Bulan Ini', en: 'This Month' },
  'sales.view.fltYear': { id: 'Tahun Ini', en: 'This Year' },
  'sales.view.fltCreatedToday': { id: 'Dibuat: Hari Ini', en: 'Created: Today' },
  'sales.view.fltCreated7d': {
    id: 'Dibuat: 7 Hari Terakhir',
    en: 'Created: Last 7 Days',
  },
  'sales.view.fltCreatedMonth': { id: 'Dibuat: Bulan Ini', en: 'Created: This Month' },
  'sales.view.fltCreatedYear': { id: 'Dibuat: Tahun Ini', en: 'Created: This Year' },
  'sales.view.fltExpired': { id: 'Kedaluwarsa', en: 'Expired' },
  'sales.view.fltClientOwned': { id: 'Produk Khusus Klien', en: 'Client-Specific Products' },
  'sales.view.fltGeneralProduct': { id: 'Produk Umum', en: 'General Products' },
  'sales.view.fltHighPrice': {
    id: 'Harga Jual ≥ Rp 50.000',
    en: 'Sale Price ≥ IDR 50,000',
  },
  'sales.view.fltCompanies': { id: 'Perusahaan', en: 'Companies' },
  'sales.view.fltHasBpom': { id: 'Terdaftar BPOM', en: 'BPOM Registered' },
  'sales.view.fltHasEmail': { id: 'Memiliki Email', en: 'Has Email' },
  'sales.view.cfProductName': { id: 'Nama Produk', en: 'Product Name' },
  'sales.view.cfSku': { id: 'Referensi Internal (SKU)', en: 'Internal Reference (SKU)' },
  'sales.view.cfUom': { id: 'Satuan', en: 'UoM' },
  'sales.view.cfCustomerName': { id: 'Nama Pelanggan', en: 'Customer Name' },
  'sales.view.cfCity': { id: 'Kota', en: 'City' },
  'sales.view.cfBpom': { id: 'Prefix BPOM', en: 'BPOM Prefix' },
  'sales.view.grpOwner': { id: 'Klien Pemilik', en: 'Owner Client' },
  'sales.view.grpBpomStatus': { id: 'Status BPOM', en: 'BPOM Status' },

  'sales.view.grpOrderYear': { id: 'Tanggal Order: Tahun', en: 'Order Date: Year' },
  'sales.view.grpOrderMonth': { id: 'Tanggal Order: Bulan', en: 'Order Date: Month' },
  'sales.view.grpOrderDay': { id: 'Tanggal Order: Hari', en: 'Order Date: Day' },
  'sales.view.grpPaymentMethod': { id: 'Metode Pembayaran', en: 'Payment Method' },
  'sales.view.grpProductMaklon': { id: 'Produk Maklon', en: 'Maklon Product' },
  'sales.view.grpDpPercent': { id: 'Termin DP', en: 'DP Terms' },
  'sales.view.lblYear': { id: 'Tahun', en: 'Year' },
  'sales.view.lblMonth': { id: 'Bulan', en: 'Month' },
  'sales.view.lblDay': { id: 'Hari', en: 'Day' },
  'sales.view.lblNoCustomer': { id: 'Tanpa Pelanggan', en: 'No Customer' },
  'sales.view.lblOther': { id: 'Lainnya', en: 'Other' },
  'sales.view.lblEmptyParens': { id: '(Kosong)', en: '(Empty)' },
  'sales.view.lblMultiItemProduct': { id: 'Produk Multi-Item', en: 'Multi-Item Product' },
  'sales.view.lblMultiProduct': { id: 'Multi-Produk', en: 'Multi-Product' },
  'sales.view.lblNoCity': { id: 'Tanpa Kota', en: 'No City' },
  'sales.view.lblBpomMissing': {
    id: 'Belum Ada Prefix BPOM',
    en: 'No BPOM Prefix',
  },
  'sales.view.lblMaklonTag': { id: 'Maklon Herbal', en: 'Herbal Maklon' },

  'sales.view.invClosed': { id: 'Pemfakturan Ditutup', en: 'Invoicing Closed' },
  'sales.view.invInvoiced': { id: 'Sudah Difakturkan', en: 'Fully Invoiced' },
  'sales.view.invToInvoicePartial': {
    id: 'Siap Difakturkan (Sebagian)',
    en: 'To Invoice (Partial)',
  },
  'sales.view.invPartial': { id: 'Difakturkan Sebagian', en: 'Partially Invoiced' },
  'sales.view.invNotDone': { id: 'Belum Selesai', en: 'Nothing to Invoice' },
  'sales.view.invDraftReady': {
    id: 'Draft Faktur · Siap Post',
    en: 'Draft Invoice · Ready to Post',
  },
  'sales.view.invToInvoice': { id: 'Siap Difakturkan', en: 'To Invoice' },
  'sales.view.invDpBilled': { id: 'DP Ditagih', en: 'Deposit Billed' },
  'sales.view.stLockedPartial': {
    id: 'Locked · Terkirim Sebagian',
    en: 'Locked · Partially Delivered',
  },
  'sales.view.stOrderPartial': {
    id: 'Sales Order · Terkirim Sebagian',
    en: 'Sales Order · Partially Delivered',
  },
  'sales.view.stReadyShip': { id: 'Siap Kirim', en: 'Ready to Ship' },
  'sales.view.stLockedDo': {
    id: 'Locked · DO Tervalidasi',
    en: 'Locked · DO Validated',
  },
  'sales.view.stDoValidated': { id: 'DO Tervalidasi', en: 'DO Validated' },
  'sales.view.stLockedInvoiced': {
    id: 'Locked · Difakturkan',
    en: 'Locked · Invoiced',
  },
  'sales.view.stepLockedProd': {
    id: 'Locked / Produksi',
    en: 'Locked / In Production',
  },

  'sales.view.subOrders': { id: 'Order', en: 'Orders' },
  'sales.view.subToInvoice': { id: 'Order untuk Difakturkan', en: 'Orders to Invoice' },
  'sales.view.subToUpsell': { id: 'Order untuk di-Upsell', en: 'Orders to Upsell' },
  'sales.view.subProducts': { id: 'Produk', en: 'Products' },
  'sales.view.subVariants': { id: 'Varian Produk', en: 'Product Variants' },
  'sales.view.subLoyalty': {
    id: 'Program Diskon & Loyalitas',
    en: 'Discounts & Loyalty',
  },
  'sales.view.subReportSales': { id: 'Analisis Penjualan', en: 'Sales Analysis' },
  'sales.view.subReportSalesperson': {
    id: 'Laporan per Salesperson',
    en: 'Salesperson Report',
  },
  'sales.view.subReportProduct': { id: 'Laporan per Produk', en: 'Product Report' },
  'sales.view.subReportCustomer': {
    id: 'Laporan per Pelanggan',
    en: 'Customer Report',
  },
  'sales.view.subConfigTags': { id: 'Tag', en: 'Tags' },
  'sales.view.subConfigTemplate': { id: 'Template Penawaran', en: 'Quotation Templates' },
  'sales.view.subConfigAttributes': { id: 'Atribut', en: 'Attributes' },
  'sales.view.subConfigUom': { id: 'Satuan Ukuran', en: 'Units of Measure' },
  'sales.view.subConfigActivityTypes': { id: 'Tipe Aktivitas', en: 'Activity Types' },

  'sales.view.btnNew': { id: 'Baru', en: 'New' },
  'sales.view.titleDocActions': { id: 'Tindakan Dokumen', en: 'Document Actions' },
  'sales.view.actNewQuotation': { id: 'Buat Penawaran Baru', en: 'New Quotation' },
  'sales.view.actBackToList': { id: 'Kembali ke Daftar', en: 'Back to List' },
  'sales.view.titleSaveQuotation': { id: 'Simpan Penawaran', en: 'Save Quotation' },
  'sales.view.titleDiscardBack': {
    id: 'Buang Perubahan & Kembali',
    en: 'Discard Changes & Back',
  },
  'sales.view.titleQuotationActions': {
    id: 'Tindakan Penawaran',
    en: 'Quotation Actions',
  },
  'sales.view.actResetFilters': {
    id: 'Reset Filter & Pencarian',
    en: 'Reset Filters & Search',
  },
  'sales.view.actExport': { id: 'Ekspor', en: 'Export' },
  'sales.view.actSpreadsheet': {
    id: 'Masukkan di spreadsheet',
    en: 'Insert in spreadsheet',
  },
  'sales.view.actDuplicate': { id: 'Gandakan', en: 'Duplicate' },
  'sales.view.actCreateInvoiceLower': { id: 'Buat faktur', en: 'Create invoice' },
  'sales.view.actFollowers': {
    id: 'Tambahkan/Hapus Pengikut',
    en: 'Add/Remove Followers',
  },
  'sales.view.actSendEmail': { id: 'Kirim email', en: 'Send email' },
  'sales.view.actMarkSent': { id: 'Tandai sebagai Terkirim', en: 'Mark as Sent' },
  'sales.view.actConfirmOrder': { id: 'Konfirmasi Pesanan', en: 'Confirm Orders' },
  'sales.view.actCloseInvoicing': { id: 'Tutup Pemfakturan', en: 'Close Invoicing' },
  'sales.view.emailDefaultSubject': {
    id: 'Penawaran & Order Maklon ({docs})',
    en: 'Quotation & Sales Order ({docs})',
  },
  'sales.view.emailDefaultBody': {
    id: 'Yth. Bapak/Ibu Pelanggan PT. Sentra Herbal Internasional,\n\nBerikut kami sampaikan rincian dokumen penjualan: {docs}.\nSilakan tinjau dan konfirmasikan agar dapat segera kami jadwalkan.\n\nHormat kami,\n{sender}',
    en: 'Dear Valued Customer,\n\nPlease find the details of your sales documents: {docs}.\nKindly review and confirm so we can proceed with scheduling.\n\nBest regards,\n{sender}',
  },
  'sales.view.toastMarkedSent': {
    id: '{n} penawaran ditandai sebagai Terkirim ke pelanggan.',
    en: '{n} quotation(s) marked as Sent to customer.',
  },
  'sales.view.toastPickDraftConfirm': {
    id: 'Pilih minimal satu Penawaran berstatus Draft untuk dikonfirmasi.',
    en: 'Select at least one Draft Quotation to confirm.',
  },
  'sales.view.toastClosedInvoicing': {
    id: 'Pemfakturan untuk {n} order telah ditutup.',
    en: 'Invoicing has been closed for {n} order(s).',
  },
  'sales.view.toastSpreadsheetCsv': {
    id: '{n} baris order dimasukkan ke spreadsheet CSV.',
    en: '{n} order row(s) exported to spreadsheet CSV.',
  },
  'sales.view.toastEmailSent': {
    id: 'Email penawaran untuk {n} order dikirim & status diperbarui.',
    en: 'Quotation email sent for {n} order(s) & status updated.',
  },
  'sales.view.toastFollowersUpdated': {
    id: 'Daftar pengikut untuk {n} order berhasil diperbarui.',
    en: 'Followers list updated for {n} order(s).',
  },
  'sales.view.toastConfirmBeforeDelete': {
    id: 'Order yang sudah dikonfirmasi harus dibatalkan terlebih dahulu sebelum dihapus.',
    en: 'Confirmed orders must be cancelled before they can be deleted.',
  },
  'sales.view.toastReportExported': {
    id: 'Laporan penjualan berhasil diekspor ke CSV.',
    en: 'Sales report exported to CSV successfully.',
  },

  'sales.view.kpi7d': { id: '7 hari terakhir', en: 'Last 7 days' },
  'sales.view.kpi30d': { id: '30 hari terakhir', en: 'Last 30 days' },
  'sales.view.kpiMonth': { id: 'Bulan ini', en: 'This month' },
  'sales.view.kpiAll': { id: 'Semua waktu', en: 'All time' },
  'sales.view.kpiOrderUnit': { id: 'order', en: 'orders' },
  'sales.view.kpiRevenue': { id: 'Pendapatan Penjualan', en: 'Sales Revenue' },
  'sales.view.kpiIncomingMaklon': { id: 'PO Maklon Masuk', en: 'Incoming Maklon POs' },
  'sales.view.kpiUnprocessed': { id: '{n} belum diproses', en: '{n} unprocessed' },

  'sales.view.viewList': { id: 'Daftar', en: 'List' },
  'sales.view.viewKanban': { id: 'Kanban', en: 'Kanban' },
  'sales.view.viewMap': { id: 'Sebaran Wilayah', en: 'Map' },
  'sales.view.viewCalendar': { id: 'Kalender Pengiriman', en: 'Calendar' },
  'sales.view.viewPivot': { id: 'Tabel Pivot', en: 'Pivot' },
  'sales.view.viewChart': { id: 'Grafik Penjualan', en: 'Graph' },
  'sales.view.viewActivity': { id: 'Jadwal Aktivitas', en: 'Activities' },

  'sales.view.ariaSelectAllPage': {
    id: 'Pilih semua order di halaman ini',
    en: 'Select all orders on this page',
  },
  'sales.view.titleColManager': {
    id: 'Atur & Tambah Field Kustom',
    en: 'Configure & Add Custom Fields',
  },
  'sales.view.titleDeleteCustomField': {
    id: 'Hapus field kustom',
    en: 'Delete custom field',
  },
  'sales.view.phCustomField': { id: 'Nama field kustom...', en: 'Custom field name...' },
  'sales.view.btnAddCustomField': {
    id: 'Tambahkan Field Kustom',
    en: 'Add Custom Field',
  },
  'sales.view.emptyOrders': {
    id: 'Tidak ada penawaran atau order yang sesuai filter.',
    en: 'No quotations or orders match the current filters.',
  },
  'sales.view.btnShowAllOrders': {
    id: 'Tampilkan semua order',
    en: 'Show all orders',
  },
  'sales.view.titleScheduleActivity': {
    id: 'Jadwalkan Aktivitas',
    en: 'Schedule Activity',
  },
  'sales.view.actPopoverTitle': { id: 'Aktivitas — {doc}', en: 'Activity — {doc}' },
  'sales.view.phActivityNote': {
    id: 'Misal: Follow up approval PO...',
    en: 'e.g. Follow up PO approval...',
  },
  'sales.view.btnSchedule': { id: 'Jadwalkan', en: 'Schedule' },
  'sales.view.phCustomVal': { id: 'Isi...', en: 'Enter...' },

  'sales.view.mapTitle': {
    id: 'Sebaran Wilayah Pelanggan Maklon',
    en: 'Customer Regional Distribution',
  },
  'sales.view.calTitle': {
    id: 'Jadwal Janji Pengiriman & Tanggal Order',
    en: 'Delivery Commitments & Order Schedule',
  },
  'sales.view.pivotHeaderDraft': { id: 'Penawaran', en: 'Quotations' },
  'sales.view.pivotHeaderActive': { id: 'Order Berjalan', en: 'Active Orders' },
  'sales.view.pivotHeaderTotalVal': { id: 'Total Nilai', en: 'Total Value' },
  'sales.view.chartTitle': {
    id: 'Grafik Nilai Penjualan per Nomor Order',
    en: 'Sales Value by Order Number',
  },
  'sales.view.activityListTitle': {
    id: 'Daftar Aktivitas Penawaran',
    en: 'Quotation Activities List',
  },
  'sales.view.activityNone': {
    id: 'Belum ada aktivitas terjadwal',
    en: 'No activities scheduled yet',
  },
  'sales.view.prodClientLabel': { id: 'Klien: {name}', en: 'Client: {name}' },
  'sales.view.prodSalePriceLabel': { id: 'Harga Jual', en: 'Sale Price' },

  'sales.view.rptTotalOrderVal': {
    id: 'Total Nilai Order — {company}',
    en: 'Total Order Value — {company}',
  },
  'sales.view.rptActiveTrading': {
    id: 'Order Aktif / Diproses',
    en: 'Active / Processing Orders',
  },
  'sales.view.rptActiveMaklon': { id: 'Sedang Produksi', en: 'In Production' },
  'sales.view.rptReadyOrDelivered': {
    id: 'Siap Kirim / Terkirim',
    en: 'Ready / Delivered',
  },
  'sales.view.rptByCustomer': {
    id: 'Rekap Penjualan per Pelanggan — {company}',
    en: 'Sales Summary by Customer — {company}',
  },
  'sales.view.rptByProduct': {
    id: 'Rekap Penjualan per Produk — {company}',
    en: 'Sales Summary by Product — {company}',
  },
  'sales.view.rptByTeam': {
    id: 'Rekap Penjualan per Tim / Kanal — {company}',
    en: 'Sales Summary by Team / Channel — {company}',
  },
  'sales.view.rptOrderDetail': {
    id: 'Detail Analisis Order Penjualan — {company}',
    en: 'Sales Order Analysis Detail — {company}',
  },
  'sales.view.rptColOrderCount': { id: 'Jumlah Order', en: 'Order Count' },
  'sales.view.rptColQtyOrdered': { id: 'Qty Dipesan', en: 'Qty Ordered' },
  'sales.view.rptColQtyDelivered': { id: 'Qty Terkirim', en: 'Qty Delivered' },
  'sales.view.rptColOrderVal': { id: 'Nilai Order', en: 'Order Value' },
  'sales.view.rptColInvoiced': { id: 'Difakturkan', en: 'Invoiced' },
  'sales.view.rptColSalesVal': { id: 'Nilai Penjualan', en: 'Sales Value' },
  'sales.view.rptColTeamChannel': { id: 'Kanal / Tim', en: 'Channel / Team' },
  'sales.view.rptColPic': { id: 'PIC Aktif', en: 'Active PIC' },
  'sales.view.rptColDraft': { id: 'Penawaran Draft', en: 'Draft Quotations' },
  'sales.view.rptColDraftShort': { id: 'Draft', en: 'Draft' },
  'sales.view.rptColConfirmed': { id: 'Order Dikonfirmasi', en: 'Confirmed Orders' },
  'sales.view.rptColConfirmedShort': { id: 'Dikonfirmasi', en: 'Confirmed' },
  'sales.view.rptColDelivered': { id: 'Order Terkirim', en: 'Delivered Orders' },
  'sales.view.rptColDeliveredShort': { id: 'Terkirim', en: 'Delivered' },
  'sales.view.rptColQty': { id: 'Qty', en: 'Qty' },
  'sales.view.rptEmptyCustomer': {
    id: 'Belum ada transaksi penjualan pada {company}.',
    en: 'No sales transactions recorded for {company} yet.',
  },
  'sales.view.rptEmptyProduct': {
    id: 'Belum ada produk terjual pada {company}.',
    en: 'No products sold for {company} yet.',
  },
  'sales.view.rptEmptyTeam': {
    id: 'Belum ada aktivitas tim penjualan pada {company}.',
    en: 'No sales team activity for {company} yet.',
  },
  'sales.view.rptEmptyOrders': {
    id: 'Belum ada order penjualan aktif pada {company}.',
    en: 'No active sales orders for {company} yet.',
  },
  'sales.view.rptScopeTrading': {
    id: 'Penjualan Customer ({company})',
    en: 'Customer Sales ({company})',
  },
  'sales.view.rptScopeMaklonOnly': {
    id: 'Jasa Maklon Murni',
    en: 'Pure Maklon Service',
  },
  'sales.view.rptScopeIntercompany': {
    id: 'Order Internal / Intercompany',
    en: 'Internal / Intercompany Orders',
  },
  'sales.view.rptScopeMaklonDefault': {
    id: 'Maklon B2B & OEM ({company})',
    en: 'B2B Maklon & OEM ({company})',
  },
  'sales.view.rptScopeTradingDefault': {
    id: 'Penjualan {company}',
    en: '{company} Sales',
  },
  'sales.view.rptPartnerFallback': { id: 'Partner #{id}', en: 'Partner #{id}' },
  'sales.view.rptProductFallback': { id: 'Produk #{id}', en: 'Product #{id}' },

  'sales.view.expModuleLabel': { id: 'Sales Order', en: 'Sales Order' },
  'sales.view.expSheetName': { id: 'Sales Orders', en: 'Sales Orders' },
  'sales.view.expGrpOrder': { id: 'Order', en: 'Order' },
  'sales.view.expGrpCustomer': { id: 'Pelanggan', en: 'Customer' },
  'sales.view.expGrpFinance': { id: 'Keuangan', en: 'Finance' },
  'sales.view.expGrpInvoice': { id: 'Faktur', en: 'Invoicing' },
  'sales.view.expGrpActivity': { id: 'Aktivitas', en: 'Activities' },
  'sales.view.expGrpLine': { id: 'Detail Order', en: 'Order Lines' },
  'sales.view.expGrpTeamWh': { id: 'Tim & Gudang', en: 'Team & Warehouse' },
  'sales.view.expRefOrder': { id: 'Referensi Order', en: 'Order Reference' },
  'sales.view.expExternalId': { id: 'ID Eksternal', en: 'External ID' },
  'sales.view.expNote': { id: 'Catatan Order', en: 'Order Notes' },
  'sales.view.expLocked': { id: 'Dikunci', en: 'Locked' },
  'sales.view.expCustEmail': { id: 'Email Pelanggan', en: 'Customer Email' },
  'sales.view.expCustPhone': { id: 'Telepon Pelanggan', en: 'Customer Phone' },
  'sales.view.expQtyOrder': { id: 'Kuantitas Order', en: 'Order Quantity' },
  'sales.view.expUom': { id: 'Satuan (UoM)', en: 'Unit of Measure (UoM)' },
  'sales.view.expBomFormula': { id: 'Formula BoM', en: 'BoM Formula' },
  'sales.view.expDpPct': { id: 'Persentase DP (%)', en: 'DP Percentage (%)' },
  'sales.view.expDpPaid': { id: 'Status DP Lunas', en: 'DP Paid Status' },
  'sales.view.expUnpaidStatus': { id: 'Belum', en: 'Unpaid' },
  'sales.view.expInvCount': { id: 'Jumlah Faktur', en: 'Invoice Count' },
  'sales.view.expInvNumber': { id: 'Nomor Faktur', en: 'Invoice Number' },
  'sales.view.expTotalBilled': { id: 'Total Tagihan', en: 'Total Billed' },
  'sales.view.expPayStatus': { id: 'Status Pembayaran', en: 'Payment Status' },
  'sales.view.expSalesName': { id: 'Nama Salesperson', en: 'Salesperson Name' },
  'sales.view.expSalesEmail': { id: 'Email Salesperson', en: 'Salesperson Email' },
  'sales.view.expWhName': { id: 'Nama Gudang', en: 'Warehouse Name' },
  'sales.view.expWhLoc': { id: 'Lokasi Gudang', en: 'Warehouse Location' },
  'sales.view.expPricelistName': { id: 'Nama Daftar Harga', en: 'Pricelist Name' },
  'sales.view.expTeamTrading': {
    id: 'Tim Penjualan {company}',
    en: '{company} Sales Team',
  },
  'sales.view.expTeamMaklon': {
    id: 'Tim Maklon & OEM {company}',
    en: '{company} Maklon & OEM Team',
  },
  'sales.view.expPricelistTrading': {
    id: 'Daftar Harga Penjualan {company} (IDR)',
    en: '{company} Sales Pricelist (IDR)',
  },
  'sales.view.expPricelistMaklon': {
    id: 'Daftar Harga Maklon {company} (IDR)',
    en: '{company} Maklon Pricelist (IDR)',
  },
  'sales.view.expTplMaklonDetail': {
    id: 'Detail Maklon & Formula BoM',
    en: 'Maklon Detail & BoM Formula',
  },
  'sales.view.expTplInvoiceAudit': {
    id: 'Audit Penagihan & DP',
    en: 'Invoicing & DP Audit',
  },
  'sales.view.expCsvNum': { id: 'Nomor Order', en: 'Order Number' },

  'sales.view.delTitle': { id: 'Konfirmasi Hapus', en: 'Confirm Delete' },
  'sales.view.delConfirmPre': {
    id: 'Apakah Anda yakin ingin menghapus',
    en: 'Are you sure you want to delete',
  },
  'sales.view.delConfirmCount': {
    id: '{n} penawaran/order',
    en: '{n} quotation(s)/order(s)',
  },
  'sales.view.delConfirmPost': {
    id: 'yang dipilih? Tindakan ini tidak dapat dibatalkan.',
    en: 'selected? This action cannot be undone.',
  },
  'sales.view.delWarnConfirmed': {
    id: 'Catatan: Order yang sudah dikonfirmasi tidak dapat langsung dihapus sebelum dibatalkan terlebih dahulu.',
    en: 'Note: Confirmed orders cannot be deleted directly until they are cancelled first.',
  },
  'sales.view.delConfirmBtn': { id: 'Hapus Permanen', en: 'Delete Permanently' },
  'sales.view.delDeleting': { id: 'Menghapus...', en: 'Deleting...' },
  'sales.view.emailTitle': {
    id: 'Kirim Email Penawaran / Order',
    en: 'Send Quotation / Order Email',
  },
  'sales.view.emailRecipients': { id: 'Penerima:', en: 'Recipients:' },
  'sales.view.emailSubjectLabel': { id: 'Subjek Email', en: 'Email Subject' },
  'sales.view.emailBodyLabel': { id: 'Pesan', en: 'Message' },
  'sales.view.emailSendBtn': { id: 'Kirim Email', en: 'Send Email' },
  'sales.view.followersTitle': {
    id: 'Tambahkan / Hapus Pengikut',
    en: 'Add / Remove Followers',
  },
  'sales.view.followersPh': {
    id: 'Nama / Email pengikut tim...',
    en: 'Team follower name / email...',
  },
  'sales.view.followersAddBtn': { id: 'Tambahkan', en: 'Add' },
  'sales.view.followersDoneBtn': { id: 'Selesai', en: 'Done' },
  'sales.view.printTitle': {
    id: 'Cetak Ringkasan Penawaran & Order Maklon',
    en: 'Print Quotation & Sales Order Summary',
  },
  'sales.view.printCompanyFallback': { id: 'Perusahaan Aktif', en: 'Active Company' },
  'sales.view.printGrandTotal': { id: 'Total Keseluruhan', en: 'Grand Total' },
  'sales.view.printBtn': { id: 'Cetak Dokumen', en: 'Print Document' },
  'sales.view.dpPlusSettlement': {
    id: 'DP {n}% + Pelunasan',
    en: '{n}% DP + Balance',
  },
  'sales.view.lblHerbalProduct': { id: 'Produk Herbal', en: 'Herbal Product' },
  'sales.view.lblDefaultSalesperson': { id: 'Sales Maklon', en: 'Maklon Sales' },
  'sales.view.expPaymentTerm': { id: 'Syarat Pembayaran', en: 'Payment Terms' },
  'sales.view.csvColOrder': { id: 'Order', en: 'Order' },
  'sales.view.csvColDelivered': { id: 'Terkirim', en: 'Delivered' },
  'sales.view.expColId': { id: 'ID', en: 'ID' },

  // --- Purchase Chatter ---
  'purchase.chatter.ariaLabel': {
    id: 'Chatter Order Pembelian',
    en: 'Purchase Order Chatter',
  },
  'purchase.chatter.todayAt': { id: 'Hari ini, {time}', en: 'Today, {time}' },
  'purchase.chatter.errLoad': {
    id: 'Gagal memuat riwayat chatter PO.',
    en: 'Failed to load PO chatter history.',
  },
  'purchase.chatter.errEmptyMsg': {
    id: 'Tulis pesan terlebih dahulu.',
    en: 'Please write a message first.',
  },
  'purchase.chatter.errEmptyNote': {
    id: 'Tulis catatan terlebih dahulu.',
    en: 'Please write a note first.',
  },
  'purchase.chatter.errEmptySummary': {
    id: 'Ringkasan aktivitas wajib diisi.',
    en: 'Activity summary is required.',
  },
  'purchase.chatter.errEmptyFileName': {
    id: 'Nama dokumen / lampiran wajib diisi.',
    en: 'Document / attachment name is required.',
  },
  'purchase.chatter.errInvalidUrl': {
    id: 'URL lampiran harus diawali https://, http://, atau /.',
    en: 'Attachment URL must start with https://, http://, or /.',
  },
  'purchase.chatter.errSave': {
    id: 'Gagal menyimpan ke chatter PO.',
    en: 'Failed to save to PO chatter.',
  },
  'purchase.chatter.errToggleActivity': {
    id: 'Gagal memperbarui status aktivitas.',
    en: 'Failed to update activity status.',
  },
  'purchase.chatter.btnSendMessage': { id: 'Kirim pesan', en: 'Send message' },
  'purchase.chatter.btnLogNote': { id: 'Catat log', en: 'Log note' },
  'purchase.chatter.btnActivities': { id: 'Aktivitas', en: 'Activities' },
  'purchase.chatter.titleAttachments': { id: 'Daftar Lampiran', en: 'Attachments' },
  'purchase.chatter.savePoFirst': {
    id: 'Simpan PO terlebih dahulu',
    en: 'Save the PO first',
  },
  'purchase.chatter.savePoFirstDesc': {
    id: 'Chatter, aktivitas, lampiran, dan riwayat status otomatis akan aktif setelah RFQ/PO dibuat.',
    en: 'Chatter, activities, attachments, and automatic status history will be enabled after the RFQ/PO is created.',
  },
  'purchase.chatter.closeError': { id: 'Tutup pesan error', en: 'Close error message' },
  'purchase.chatter.modeMessageTitle': {
    id: 'Kirim pesan ke pengikut / vendor',
    en: 'Send message to followers / vendor',
  },
  'purchase.chatter.modeNoteTitle': {
    id: 'Catat log internal',
    en: 'Log internal note',
  },
  'purchase.chatter.modeActivityTitle': {
    id: 'Jadwalkan Aktivitas',
    en: 'Schedule Activity',
  },
  'purchase.chatter.modeAttachmentTitle': {
    id: 'Tambah Lampiran PO',
    en: 'Add PO Attachment',
  },
  'purchase.chatter.closeForm': { id: 'Tutup form', en: 'Close form' },
  'purchase.chatter.activityType': { id: 'Tipe Aktivitas', en: 'Activity Type' },
  'purchase.chatter.dueDate': { id: 'Jatuh Tempo', en: 'Due Date' },
  'purchase.chatter.summary': { id: 'Ringkasan', en: 'Summary' },
  'purchase.chatter.summaryPh': {
    id: 'Contoh: Follow up jadwal pengiriman vendor',
    en: 'e.g. Follow up vendor delivery schedule',
  },
  'purchase.chatter.actTypeToDo': { id: 'Tugas', en: 'To Do' },
  'purchase.chatter.actTypeCall': { id: 'Telepon', en: 'Call' },
  'purchase.chatter.actTypeEmail': { id: 'Email', en: 'Email' },
  'purchase.chatter.actTypeFollowUp': { id: 'Tindak Lanjut', en: 'Follow Up' },
  'purchase.chatter.actTypeVendorReview': { id: 'Tinjauan Vendor', en: 'Vendor Review' },
  'purchase.chatter.actTypeMeeting': { id: 'Rapat', en: 'Meeting' },
  'purchase.chatter.docNameLabel': {
    id: 'Nama Dokumen / File',
    en: 'Document / File Name',
  },
  'purchase.chatter.docNamePh': {
    id: 'Contoh: Penawaran_Vendor_v2.pdf',
    en: 'e.g. Vendor_Quote_v2.pdf',
  },
  'purchase.chatter.attachUrlLabel': {
    id: 'URL Lampiran (opsional, https:// / http://)',
    en: 'Attachment URL (optional, https:// / http://)',
  },
  'purchase.chatter.attachNoteLabel': {
    id: 'Catatan (opsional)',
    en: 'Note (optional)',
  },
  'purchase.chatter.attachNotePh': {
    id: 'Keterangan singkat lampiran',
    en: 'Brief attachment description',
  },
  'purchase.chatter.phMessage': {
    id: 'Tulis pesan untuk supplier atau tim...',
    en: 'Write a message for the supplier or team...',
  },
  'purchase.chatter.phNote': {
    id: 'Catat log internal tim pengadaan...',
    en: 'Log an internal procurement team note...',
  },
  'purchase.chatter.phActivityNote': {
    id: 'Catatan tambahan aktivitas (opsional)...',
    en: 'Additional activity notes (optional)...',
  },
  'purchase.chatter.btnSend': { id: 'Kirim', en: 'Send' },
  'purchase.chatter.btnLog': { id: 'Catat', en: 'Log' },
  'purchase.chatter.btnSchedule': { id: 'Jadwalkan', en: 'Schedule' },
  'purchase.chatter.attachmentsHeading': { id: 'Lampiran ({n})', en: 'Attachments ({n})' },
  'purchase.chatter.btnAddShort': { id: '+ Tambah', en: '+ Add' },
  'purchase.chatter.noAttachments': {
    id: 'Belum ada lampiran pada dokumen ini.',
    en: 'No attachments on this document yet.',
  },
  'purchase.chatter.defaultAttachmentName': { id: 'Lampiran', en: 'Attachment' },
  'purchase.chatter.plannedActivities': {
    id: 'Aktivitas Terjadwal ({n})',
    en: 'Planned Activities ({n})',
  },
  'purchase.chatter.markDone': { id: 'Tandai Selesai', en: 'Mark Done' },
  'purchase.chatter.duePrefix': { id: 'Jatuh tempo:', en: 'Due:' },
  'purchase.chatter.emptyTimeline': {
    id: 'Belum ada aktivitas chatter untuk {doc}.',
    en: 'No chatter activity yet for {doc}.',
  },
  'purchase.chatter.thisPo': { id: 'PO ini', en: 'this PO' },
  'purchase.chatter.systemAuthor': { id: 'Sistem', en: 'System' },
  'purchase.chatter.defaultActivityLabel': { id: 'Aktivitas', en: 'Activity' },
  'purchase.chatter.undo': { id: 'Batalkan', en: 'Undo' },
  'purchase.chatter.activityDone': { id: '{type} selesai:', en: '{type} done:' },
  'purchase.chatter.badgeNote': { id: 'Catatan', en: 'Note' },
  'purchase.chatter.badgeMessage': { id: 'Pesan', en: 'Message' },

  // --- Purchase Detail Form ---
  'purchase.form.stepRfq': { id: 'RFQ', en: 'RFQ' },
  'purchase.form.stepSent': { id: 'RFQ Terkirim', en: 'RFQ Sent' },
  'purchase.form.stepOrdered': { id: 'Order Pembelian', en: 'Purchase Order' },
  'purchase.form.stepLocked': { id: 'Terkunci', en: 'Locked' },
  'purchase.form.defaultItemPo': { id: 'Item PO', en: 'PO Item' },
  'purchase.form.defaultMaklonDesc': {
    id: 'Jasa Maklon Produk Jadi',
    en: 'Contract Manufacturing Service',
  },
  'purchase.form.defaultMaklonShort': { id: 'Jasa Maklon', en: 'Maklon Service' },
  'purchase.form.defaultBuyer': { id: 'Pembeli', en: 'Buyer' },
  'purchase.form.saveDraftMaklon': {
    id: 'Simpan Draft PO Maklon',
    en: 'Save Draft Maklon PO',
  },
  'purchase.form.saveRfq': { id: 'Simpan RFQ', en: 'Save RFQ' },
  'purchase.form.sendToShi': { id: 'Kirim ke PT SHI', en: 'Send to PT SHI' },
  'purchase.form.sendByEmail': { id: 'Kirim via Email', en: 'Send by Email' },
  'purchase.form.processing': { id: 'Memproses...', en: 'Processing...' },
  'purchase.form.confirmOrder': { id: 'Konfirmasi Pesanan', en: 'Confirm Order' },
  'purchase.form.openShiSo': {
    id: 'Buka SO Maklon SHI ({doc})',
    en: 'Open SHI Maklon SO ({doc})',
  },
  'purchase.form.creatingShiSo': {
    id: 'Membuat SO SHI...',
    en: 'Creating SHI SO...',
  },
  'purchase.form.createShiSo': {
    id: 'Buat SO Jasa Maklon SHI',
    en: 'Create SHI Maklon SO',
  },
  'purchase.form.confirming': { id: 'Mengonfirmasi...', en: 'Confirming...' },
  'purchase.form.receiving': { id: 'Menerima...', en: 'Receiving...' },
  'purchase.form.receiveProducts': { id: 'Terima Produk', en: 'Receive Products' },
  'purchase.form.vendorBillBtn': {
    id: 'Tagihan Vendor ({doc})',
    en: 'Vendor Bill ({doc})',
  },
  'purchase.form.creatingBill': { id: 'Membuat Bill...', en: 'Creating Bill...' },
  'purchase.form.createBill': { id: 'Buat Tagihan', en: 'Create Bill' },
  'purchase.form.lock': { id: 'Kunci', en: 'Lock' },
  'purchase.form.unlock': { id: 'Buka Kunci', en: 'Unlock' },
  'purchase.form.viewVendorBills': {
    id: 'Lihat Tagihan Vendor',
    en: 'View Vendor Bills',
  },
  'purchase.form.cancelled': { id: 'Dibatalkan', en: 'Cancelled' },
  'purchase.form.roIcTitle': {
    id: 'PO Jasa Maklon dari Trading ({company}) — Hanya Baca di PT SHI',
    en: 'Maklon Service PO from Trading ({company}) — Read-Only at PT SHI',
  },
  'purchase.form.roIcDescPre': {
    id: 'Dokumen ini diterbitkan oleh',
    en: 'This document was issued by',
  },
  'purchase.form.roIcDescPost': {
    id: 'PT SHI tidak dapat mengubah atau membatalkan PO Trading; gunakan tombol “Buat SO Jasa Maklon SHI” untuk membuat Sales Order operasional SHI.',
    en: 'PT SHI cannot edit or cancel a Trading PO; use the “Create SHI Maklon SO” button to create SHI’s operational Sales Order.',
  },
  'purchase.form.icBannerPre': {
    id: 'PO Jasa Maklon Intercompany menuju',
    en: 'Intercompany Maklon PO to',
  },
  'purchase.form.icBannerPost': {
    id: '(bukan penerimaan stok bahan baku gudang).',
    en: '(not a warehouse raw material receipt).',
  },
  'purchase.form.viewCustomerSo': {
    id: 'Lihat SO Customer →',
    en: 'View Customer SO →',
  },
  'purchase.form.lockedBannerPre': {
    id: 'Purchase Order ini terkunci (Locked). Klik',
    en: 'This Purchase Order is locked. Click',
  },
  'purchase.form.lockedBannerPost': {
    id: 'bila perlu mengedit kembali.',
    en: 'if you need to edit it again.',
  },
  'purchase.form.receivedBanner': {
    id: 'Bahan sudah diterima ke WH/Stock/Factory & Tagihan Vendor diterbitkan di Akuntansi.',
    en: 'Materials have been received into WH/Stock/Factory & the Vendor Bill has been posted in Accounting.',
  },
  'purchase.form.receiptCountBadge': { id: '{n} Penerimaan', en: '{n} Receipt(s)' },
  'purchase.form.legalBuyerLabel': {
    id: 'Pembeli Resmi (Legal Buyer):',
    en: 'Legal Buyer:',
  },
  'purchase.form.shipToWarehouseLabel': {
    id: 'Ship-To Gudang Fisik:',
    en: 'Physical Warehouse Ship-To:',
  },
  'purchase.form.sourcePrShortageCount': {
    id: 'Sumber PR Shortage: {n} PR',
    en: 'Source PR Shortage: {n} PR(s)',
  },
  'purchase.form.billBadge': { id: 'Tagihan: {doc}', en: 'Bill: {doc}' },
  'purchase.form.titleMaklonPo': {
    id: 'PO Jasa Maklon Intercompany',
    en: 'Intercompany Maklon PO',
  },
  'purchase.form.titlePo': { id: 'Order Pembelian', en: 'Purchase Order' },
  'purchase.form.titleRfq': {
    id: 'Permintaan Penawaran',
    en: 'Request for Quotation',
  },
  'purchase.form.buyerBadge': { id: 'Pembeli: {code}', en: 'Buyer: {code}' },
  'purchase.form.newDoc': { id: 'Baru', en: 'New' },
  'purchase.form.smartReceipt': { id: 'Penerimaan', en: 'Receipts' },
  'purchase.form.smartBackOrders': { id: 'Back Order', en: 'Back Orders' },
  'purchase.form.smartShiSo': { id: 'SO Jasa Maklon SHI', en: 'SHI Maklon SO' },
  'purchase.form.smartMto': { id: 'Kebutuhan MTO', en: 'MTO Requirement' },
  'purchase.form.lblPoType': { id: 'Tipe PO', en: 'PO Type' },
  'purchase.form.scopeMaklonRead': {
    id: 'PO Jasa Maklon ke PT SHI',
    en: 'Maklon Service PO to PT SHI',
  },
  'purchase.form.scopeTradingRead': {
    id: 'PO Pembelian Bahan (Legal Buyer Trading → Gudang SHI)',
    en: 'Material Purchase PO (Legal Buyer Trading → SHI Warehouse)',
  },
  'purchase.form.scopeShiRead': {
    id: 'PO Operasional Internal PT SHI',
    en: 'PT SHI Internal Operational PO',
  },
  'purchase.form.scopeTradingOpt': {
    id: 'PO Pembelian Supplier (Buyer Trading → Ship-To Gudang SHI)',
    en: 'Supplier Purchase PO (Buyer Trading → Ship-To SHI Warehouse)',
  },
  'purchase.form.lblLegalBuyer': { id: 'Pembeli Resmi', en: 'Legal Buyer' },
  'purchase.form.lblVendor': { id: 'Vendor', en: 'Vendor' },
  'purchase.form.lblVendorRef': { id: 'Referensi Vendor', en: 'Vendor Reference' },
  'purchase.form.phVendorRefMaklon': {
    id: 'No. SO Customer / Referensi Maklon...',
    en: 'Customer SO No. / Maklon Reference...',
  },
  'purchase.form.phVendorRefSupplier': {
    id: 'No. penawaran supplier...',
    en: 'Supplier quotation number...',
  },
  'purchase.form.lblConfirmDate': {
    id: 'Tanggal Konfirmasi',
    en: 'Confirmation Date',
  },
  'purchase.form.lblExpectedArrival': {
    id: 'Estimasi Kedatangan',
    en: 'Expected Arrival',
  },
  'purchase.form.lblArrival': { id: 'Kedatangan', en: 'Arrival' },
  'purchase.form.lblSourceSo': { id: 'Ref. SO Customer', en: 'Customer SO Ref.' },
  'purchase.form.optNoSourceSo': {
    id: 'PO Maklon Stok / Tanpa SO Customer',
    en: 'Stock Maklon PO / No Customer SO',
  },
  'purchase.form.customerFallback': { id: 'Pelanggan', en: 'Customer' },
  'purchase.form.lblSourceMo': { id: 'Terkait MO Maklon', en: 'Linked Maklon MO' },
  'purchase.form.regularStockPurchase': {
    id: 'Pembelian Stok Reguler',
    en: 'Regular Stock Purchase',
  },
  'purchase.form.optNoSourceMo': {
    id: 'Stok Gudang Pabrik (Tanpa MO)',
    en: 'Factory Warehouse Stock (No MO)',
  },
  'purchase.form.tabProducts': { id: 'Produk ({n})', en: 'Products ({n})' },
  'purchase.form.tabOther': { id: 'Informasi Lainnya', en: 'Other Information' },
  'purchase.form.colProduct': { id: 'Produk', en: 'Product' },
  'purchase.form.colDescription': { id: 'Deskripsi', en: 'Description' },
  'purchase.form.colQuantity': { id: 'Kuantitas', en: 'Quantity' },
  'purchase.form.colReceived': { id: 'Diterima', en: 'Received' },
  'purchase.form.colBilled': { id: 'Ditagih', en: 'Billed' },
  'purchase.form.colUom': { id: 'Satuan', en: 'UoM' },
  'purchase.form.colUnitPrice': { id: 'Harga Satuan', en: 'Unit Price' },
  'purchase.form.colTaxes': { id: 'Pajak', en: 'Taxes' },
  'purchase.form.colSubtotal': { id: 'Subtotal', en: 'Subtotal' },
  'purchase.form.configureColumns': { id: 'Atur Kolom', en: 'Configure Columns' },
  'purchase.form.selectProduct': { id: '-- Pilih Produk --', en: '-- Select Product --' },
  'purchase.form.phItemDesc': { id: 'Deskripsi item...', en: 'Item description...' },
  'purchase.form.nonVat': { id: 'Non-PPN', en: 'No Tax' },
  'purchase.form.vatOption': { id: 'PPN {rate}%', en: 'VAT {rate}%' },
  'purchase.form.removeLine': { id: 'Hapus baris', en: 'Remove line' },
  'purchase.form.addProduct': { id: 'Tambah produk', en: 'Add a product' },
  'purchase.form.phNotesMaklon': {
    id: 'Catatan PO Jasa Maklon untuk tim Marketing & Produksi PT SHI...',
    en: 'Maklon service PO notes for PT SHI Marketing & Production team...',
  },
  'purchase.form.phNotesStandard': {
    id: 'Tulis syarat dan ketentuan pembelian (Standar CPOBAB & COA wajib disertakan)...',
    en: 'Define your terms and conditions (CPOBAB standard & COA required)...',
  },
  'purchase.form.defaultTermsNote': {
    id: 'Catatan syarat & ketentuan pembelian bahan baku pabrik (Standar CPOBAB & COA wajib disertakan saat pengiriman).',
    en: 'Factory raw material purchase terms & conditions (CPOBAB standard & COA required upon delivery).',
  },
  'purchase.form.untaxedAmount': { id: 'Subtotal Sebelum Pajak:', en: 'Untaxed Amount:' },
  'purchase.form.taxesLabel': { id: 'Pajak:', en: 'Taxes:' },
  'purchase.form.totalLabel': { id: 'Total:', en: 'Total:' },
  'purchase.form.secDeliveryScope': {
    id: 'Pengiriman & Cakupan',
    en: 'Delivery & Scope',
  },
  'purchase.form.lblPhysicalWarehouse': {
    id: 'Lokasi Gudang Fisik',
    en: 'Physical Warehouse Location',
  },
  'purchase.form.maklonDeliveryVal': {
    id: 'Jasa Maklon (Konversi ke SO PT SHI)',
    en: 'Maklon Service (Convert to PT SHI SO)',
  },
  'purchase.form.lblShipToAddress': { id: 'Alamat Ship-To', en: 'Ship-To Address' },
  'purchase.form.lblIncoterm': { id: 'Incoterm', en: 'Incoterm' },
  'purchase.form.secInvoicingBuyer': {
    id: 'Faktur & Pembeli',
    en: 'Invoicing & Buyer',
  },
  'purchase.form.lblBuyer': { id: 'Pembeli', en: 'Buyer' },
  'purchase.form.lblPaymentTerms': { id: 'Syarat Pembayaran', en: 'Payment Terms' },
  'purchase.form.termImmediate': { id: 'Langsung', en: 'Immediate' },
  'purchase.form.term14Days': { id: '14 Hari', en: '14 Days' },
  'purchase.form.term30Days': { id: '30 Hari', en: '30 Days' },
  'purchase.form.lblSourceDoc': { id: 'Dokumen Sumber', en: 'Source Document' },
  'purchase.form.prShortageCount': {
    id: '{n} PR Shortage',
    en: '{n} PR Shortage(s)',
  },
  'purchase.form.modalBackOrdersTitle': {
    id: 'Back Order — {doc}',
    en: 'Back Orders — {doc}',
  },
  'purchase.form.modalReceiptsTitle': {
    id: 'Penerimaan — {doc}',
    en: 'Receipts — {doc}',
  },
  'purchase.form.emptyBackOrders': {
    id: 'Tidak ada Back Order untuk Purchase Order ini.',
    en: 'No Back Orders for this Purchase Order.',
  },
  'purchase.form.emptyReceipts': {
    id: 'Belum ada dokumen Receipt untuk Purchase Order ini.',
    en: 'No Receipt documents for this Purchase Order yet.',
  },
  'purchase.form.colRef': { id: 'Referensi', en: 'Reference' },
  'purchase.form.colReceivedDate': { id: 'Tanggal Terima', en: 'Received Date' },
  'purchase.form.colLocation': { id: 'Lokasi', en: 'Location' },
  'purchase.form.colQtyReceived': { id: 'Qty Diterima', en: 'Qty Received' },

  // --- Purchase List / SubViews ---
  'purchase.view.subTitleRfq': {
    id: 'Permintaan Penawaran',
    en: 'Requests for Quotation',
  },
  'purchase.view.subTitlePo': { id: 'Order Pembelian', en: 'Purchase Orders' },
  'purchase.view.subTitleVendors': { id: 'Vendor', en: 'Vendors' },
  'purchase.view.subTitleCmr': {
    id: 'Titipan Bahan Klien',
    en: 'Client Material Receipts',
  },
  'purchase.view.subTitlePrShortage': {
    id: 'Purchase Request (Shortage MO)',
    en: 'Purchase Requests (MO Shortage)',
  },
  'purchase.view.subTitleVendorReturns': {
    id: 'Retur Vendor (Reject Incoming)',
    en: 'Vendor Returns (Incoming Reject)',
  },
  'purchase.view.subTitleProducts': {
    id: 'Produk Pembelian',
    en: 'Purchase Products',
  },
  'purchase.view.subTitleReporting': {
    id: 'Analisis Pembelian',
    en: 'Purchase Analysis',
  },
  'purchase.view.subTitleConfigSettings': {
    id: 'Pengaturan Purchase',
    en: 'Purchase Settings',
  },
  'purchase.view.subTitleConfigPricelists': {
    id: 'Daftar Harga Vendor',
    en: 'Vendor Pricelists',
  },
  'purchase.view.subTitleConfigCategories': {
    id: 'Kategori Produk',
    en: 'Product Categories',
  },
  'purchase.view.btnNew': { id: 'Baru', en: 'New' },
  'purchase.view.btnUpload': { id: 'Unggah', en: 'Upload' },
  'purchase.view.btnExport': { id: 'Ekspor', en: 'Export' },
  'purchase.view.exportFilteredTitle': {
    id: 'Ekspor semua hasil filter',
    en: 'Export all filtered results',
  },
  'purchase.view.prevPage': { id: 'Halaman Sebelumnya', en: 'Previous Page' },
  'purchase.view.nextPage': { id: 'Halaman Berikutnya', en: 'Next Page' },
  'purchase.view.viewList': { id: 'Daftar', en: 'List' },
  'purchase.view.viewKanban': { id: 'Kanban', en: 'Kanban' },
  'purchase.view.viewSchedule': { id: 'Jadwal Order', en: 'Order Schedule' },
  'purchase.view.colPriority': { id: 'Prioritas', en: 'Priority' },
  'purchase.view.colReference': { id: 'Referensi', en: 'Reference' },
  'purchase.view.colVendor': { id: 'Vendor', en: 'Vendor' },
  'purchase.view.colCompany': { id: 'Perusahaan', en: 'Company' },
  'purchase.view.colBuyer': { id: 'Pembeli', en: 'Buyer' },
  'purchase.view.colRfqDate': { id: 'Tanggal RFQ', en: 'RFQ Date' },
  'purchase.view.colDeadline': { id: 'Deadline Order', en: 'Order Deadline' },
  'purchase.view.colDeadlineShort': { id: 'Deadline', en: 'Deadline' },
  'purchase.view.colActivity': { id: 'Aktivitas', en: 'Activities' },
  'purchase.view.colActivitySummary': {
    id: 'Aktivitas / Ringkasan Item',
    en: 'Activities / Item Summary',
  },
  'purchase.view.colSourceDoc': { id: 'Dokumen Sumber', en: 'Source Document' },
  'purchase.view.colVendorRef': { id: 'Referensi Vendor', en: 'Vendor Reference' },
  'purchase.view.colVendorPhone': { id: 'No. Telepon Vendor', en: 'Vendor Phone' },
  'purchase.view.colUntaxed': { id: 'Belum Termasuk Pajak', en: 'Untaxed' },
  'purchase.view.colHasBackorder': { id: 'Ada Backorder', en: 'Has Backorder' },
  'purchase.view.colBillingStatus': { id: 'Status Tagihan', en: 'Billing Status' },
  'purchase.view.colQty': { id: 'Total Qty', en: 'Total Qty' },
  'purchase.view.colShippingAddr': { id: 'Alamat Pengiriman', en: 'Shipping Address' },
  'purchase.view.colConfigTitle': { id: 'Kolom Tabel', en: 'Table Columns' },
  'purchase.view.optionalTag': { id: 'opsional', en: 'optional' },
  'purchase.view.selectAllPage': {
    id: 'Pilih semua PO di halaman ini',
    en: 'Select all POs on this page',
  },
  'purchase.view.selectRow': { id: 'Pilih {doc}', en: 'Select {doc}' },
  'purchase.view.sortRfqDesc': {
    id: 'Urutkan berdasarkan Tanggal RFQ (Terbaru dulu)',
    en: 'Sort by RFQ Date (Newest first)',
  },
  'purchase.view.sortRfqAsc': {
    id: 'Urutkan berdasarkan Tanggal RFQ (Terlama dulu)',
    en: 'Sort by RFQ Date (Oldest first)',
  },
  'purchase.view.sortRfqReset': {
    id: 'Reset urutan Tanggal RFQ',
    en: 'Reset RFQ Date sort',
  },
  'purchase.view.configureColumns': { id: 'Atur Kolom', en: 'Configure Columns' },

  // KPI
  'purchase.view.kpiRange7d': { id: '7 hari terakhir', en: 'Last 7 days' },
  'purchase.view.kpiRange30d': { id: '30 hari terakhir', en: 'Last 30 days' },
  'purchase.view.kpiRangeMonth': { id: 'Bulan ini', en: 'This month' },
  'purchase.view.kpiRangeAll': { id: 'Semua waktu', en: 'All time' },
  'purchase.view.kpiSuffix7d': { id: '7 Hari Terakhir', en: 'Last 7 Days' },
  'purchase.view.kpiSuffix30d': { id: '30 Hari Terakhir', en: 'Last 30 Days' },
  'purchase.view.kpiSuffixMonth': { id: 'Bulan Ini', en: 'This Month' },
  'purchase.view.kpiSuffixAll': { id: 'Semua Waktu', en: 'All Time' },
  'purchase.view.kpiToSend': { id: 'Untuk Dikirim', en: 'To Send' },
  'purchase.view.kpiWaiting': { id: 'Menunggu', en: 'Waiting' },
  'purchase.view.kpiLate': { id: 'Terlambat', en: 'Late' },
  'purchase.view.kpiAllRfqs': { id: 'Semua RFQ', en: 'All RFQs' },
  'purchase.view.kpiMyRfqs': { id: 'RFQ Saya', en: 'My RFQs' },
  'purchase.view.kpiAvgOrderValue': {
    id: 'Rata-rata Nilai Order',
    en: 'Average Order Value',
  },
  'purchase.view.kpiPurchasedPeriod': {
    id: 'Pembelian {period}',
    en: 'Purchased ({period})',
  },
  'purchase.view.kpiLeadTime': {
    id: 'Lead Time Pembelian',
    en: 'Avg. Lead Time',
  },
  'purchase.view.kpiDays': { id: '{n} hari', en: '{n} days' },
  'purchase.view.kpiRfqsSentPeriod': {
    id: 'RFQ Terkirim {period}',
    en: 'RFQs Sent ({period})',
  },

  // Billing status
  'purchase.view.billCancelled': { id: 'Dibatalkan', en: 'Cancelled' },
  'purchase.view.billFullyBilled': { id: 'Sudah Ditagih Penuh', en: 'Fully Billed' },
  'purchase.view.billDraft': { id: 'Draft Tagihan', en: 'Draft Bill' },
  'purchase.view.billToBill': { id: 'Perlu Ditagih', en: 'To Bill' },
  'purchase.view.billNothing': { id: 'Tidak Ada Tagihan', en: 'Nothing to Bill' },

  // Selection bar & bulk actions
  'purchase.view.creatingBills': {
    id: 'Membuat Tagihan...',
    en: 'Creating Bills...',
  },
  'purchase.view.createBills': { id: 'Buat Tagihan', en: 'Create Bills' },
  'purchase.view.printPo': { id: 'Purchase Order', en: 'Purchase Order' },
  'purchase.view.printRfq': {
    id: 'Request for Quotation',
    en: 'Request for Quotation',
  },
  'purchase.view.actionSpreadsheet': {
    id: 'Masukkan di spreadsheet',
    en: 'Insert in spreadsheet',
  },
  'purchase.view.duplicating': { id: 'Menggandakan...', en: 'Duplicating...' },
  'purchase.view.actionDuplicate': { id: 'Gandakan', en: 'Duplicate' },
  'purchase.view.dupReadOnlyTitle': {
    id: 'PO Jasa Maklon dari Trading bersifat baca-saja di PT SHI',
    en: 'Maklon Service POs from Trading are read-only at PT SHI',
  },
  'purchase.view.delOnlyRfqTitle': {
    id: 'Hanya PO berstatus RFQ atau Dibatalkan yang dapat dihapus',
    en: 'Only POs in RFQ or Cancelled state can be deleted',
  },
  'purchase.view.cancelling': { id: 'Membatalkan...', en: 'Cancelling...' },
  'purchase.view.cancelDisabledTitle': {
    id: 'Hanya PO yang belum selesai atau terkunci yang dapat dibatalkan',
    en: 'Only POs that are not completed or locked can be cancelled',
  },
  'purchase.view.actionEmail': { id: 'Kirim email', en: 'Send email' },
  'purchase.view.actionMarkSent': {
    id: 'Tandai sebagai Terkirim',
    en: 'Mark as Sent',
  },
  'purchase.view.markSentDisabledTitle': {
    id: 'Pilih minimal satu PO berstatus RFQ',
    en: 'Select at least one PO in RFQ state',
  },
  'purchase.view.confirming': { id: 'Mengonfirmasi...', en: 'Confirming...' },
  'purchase.view.actionConfirm': { id: 'Konfirmasi Pesanan', en: 'Confirm Order' },
  'purchase.view.confirmDisabledTitle': {
    id: 'Pilih minimal satu PO berstatus RFQ atau PPw Dikirim',
    en: 'Select at least one PO in RFQ or RFQ Sent state',
  },
  'purchase.view.actionWhatsApp': { id: 'Pesan WhatsApp', en: 'WhatsApp Message' },
  'purchase.view.pdfMergedSuccess': {
    id: 'PDF gabungan {variant} ({n} dokumen) berhasil diunduh.',
    en: 'Merged {variant} PDF ({n} document(s)) downloaded successfully.',
  },
  'purchase.view.pdfMergedError': {
    id: 'Gagal membuat PDF gabungan PO.',
    en: 'Failed to generate merged PO PDF.',
  },
  'purchase.view.bulkBillsTitle': {
    id: 'Ringkasan Buat Tagihan (Vendor Bills)',
    en: 'Vendor Bills Creation Summary',
  },
  'purchase.view.bulkBillsSummary': {
    id: '{ok} berhasil, {fail} gagal / dilewati dari {total} PO.',
    en: '{ok} succeeded, {fail} failed / skipped out of {total} PO(s).',
  },
  'purchase.view.bulkBillsError': {
    id: 'Gagal membuat tagihan massal.',
    en: 'Failed to create bulk vendor bills.',
  },
  'purchase.view.bulkDeleteTitle': {
    id: 'Ringkasan Hapus Purchase Order',
    en: 'Purchase Order Deletion Summary',
  },
  'purchase.view.bulkDeleteSummary': {
    id: '{ok} dihapus, {fail} gagal / dilewati dari {total} PO.',
    en: '{ok} deleted, {fail} failed / skipped out of {total} PO(s).',
  },
  'purchase.view.bulkDeleteError': {
    id: 'Gagal menghapus Purchase Order.',
    en: 'Failed to delete Purchase Order(s).',
  },
  'purchase.view.csvExportedNotice': {
    id: '{n} baris PO dimasukkan ke spreadsheet CSV.',
    en: '{n} PO row(s) exported to spreadsheet CSV.',
  },
  'purchase.view.copySuffix': { id: '(Salinan)', en: '(Copy)' },
  'purchase.view.duplicatedFromNote': {
    id: 'Digandakan dari {doc}',
    en: 'Duplicated from {doc}',
  },
  'purchase.view.dupSuccessMsg': {
    id: 'Berhasil digandakan sebagai RFQ.',
    en: 'Successfully duplicated as RFQ.',
  },
  'purchase.view.dupErrorMsg': {
    id: 'Gagal menggandakan PO.',
    en: 'Failed to duplicate PO.',
  },
  'purchase.view.dupSummaryTitle': {
    id: 'Ringkasan Gandakan Purchase Order',
    en: 'Purchase Order Duplication Summary',
  },
  'purchase.view.dupSummary': {
    id: '{ok} berhasil digandakan, {fail} gagal dari {total} PO.',
    en: '{ok} duplicated, {fail} failed out of {total} PO(s).',
  },
  'purchase.view.cancelSummaryTitle': {
    id: 'Ringkasan Pembatalan Purchase Order',
    en: 'Purchase Order Cancellation Summary',
  },
  'purchase.view.cancelOkMsg': {
    id: 'Berhasil dibatalkan.',
    en: 'Successfully cancelled.',
  },
  'purchase.view.sendSummaryTitle': {
    id: 'Ringkasan Tandai Terkirim (PPw)',
    en: 'Mark as Sent Summary (RFQ)',
  },
  'purchase.view.sendOkMsg': {
    id: 'Berhasil ditandai sebagai Terkirim.',
    en: 'Successfully marked as Sent.',
  },
  'purchase.view.confirmSummaryTitle': {
    id: 'Ringkasan Konfirmasi Pesanan (SPB)',
    en: 'Order Confirmation Summary (PO)',
  },
  'purchase.view.confirmOkMsg': {
    id: 'Berhasil dikonfirmasi menjadi Order Pembelian.',
    en: 'Successfully confirmed as Purchase Order.',
  },
  'purchase.view.updateStateErr': {
    id: 'Gagal memperbarui status PO.',
    en: 'Failed to update PO status.',
  },
  'purchase.view.bulkStateSummary': {
    id: '{ok} berhasil, {fail} gagal dari {total} PO.',
    en: '{ok} succeeded, {fail} failed out of {total} PO(s).',
  },
  'purchase.view.emailSubjectDefault': {
    id: 'Permintaan Penawaran / Order Pembelian ({docs})',
    en: 'Request for Quotation / Purchase Order ({docs})',
  },
  'purchase.view.emailBodyDefault': {
    id: 'Yth. Bapak/Ibu Vendor,\n\nBersama ini kami kirimkan dokumen pembelian berikut: {docs}.\nMohon konfirmasi ketersediaan, harga, serta estimasi pengiriman.\n\nHormat kami,\n{buyer}',
    en: 'Dear Vendor,\n\nPlease find the following purchase document(s): {docs}.\nKindly confirm availability, pricing, and estimated delivery schedule.\n\nBest regards,\n{buyer}',
  },
  'purchase.view.emailSentWithMark': {
    id: 'Email disiapkan & {n} RFQ ditandai sebagai Terkirim.',
    en: 'Email prepared & {n} RFQ(s) marked as Sent.',
  },
  'purchase.view.emailSentDone': {
    id: 'Email untuk {n} dokumen PO berhasil dikirim.',
    en: 'Email for {n} PO document(s) sent successfully.',
  },
  'purchase.view.emailUpdateErr': {
    id: 'Gagal memperbarui status RFQ setelah mengirim email.',
    en: 'Failed to update RFQ status after sending email.',
  },

  // Search filters & group options
  'purchase.view.fltMyPurchases': {
    id: 'Order Pembelian Saya',
    en: 'My Purchase Orders',
  },
  'purchase.view.fltToApprove': { id: 'Untuk Disetujui', en: 'To Approve' },
  'purchase.view.fltLateRfq': { id: 'PPw Terlambat', en: 'Late RFQs' },
  'purchase.view.fltLateReceipt': {
    id: 'Penerimaan Terlambat',
    en: 'Late Receipts',
  },
  'purchase.view.fltUnacked': { id: 'Tidak Diakui', en: 'Not Acknowledged' },
  'purchase.view.fltRfqDate': { id: 'Tanggal RFQ', en: 'RFQ Date' },
  'purchase.view.fltOrderDate': { id: 'Tanggal Order', en: 'Order Date' },
  'purchase.view.fltToday': { id: 'Hari Ini', en: 'Today' },
  'purchase.view.flt7d': { id: '7 Hari Terakhir', en: 'Last 7 Days' },
  'purchase.view.fltMonth': { id: 'Bulan Ini', en: 'This Month' },
  'purchase.view.fltYear': { id: 'Tahun Ini', en: 'This Year' },
  'purchase.view.fltVendorBoth': {
    id: 'Vendor & Klien Maklon',
    en: 'Vendor & Maklon Client',
  },
  'purchase.view.fltHasEmail': { id: 'Memiliki Email', en: 'Has Email' },
  'purchase.view.fltWaitingClient': { id: 'Menunggu Klien', en: 'Waiting Client' },
  'purchase.view.fltQcChecking': { id: 'Proses QC', en: 'QC Inspection' },
  'purchase.view.fltReceived': { id: 'Diterima', en: 'Received' },
  'purchase.view.fltPendingApproval': {
    id: 'Menunggu Persetujuan',
    en: 'Pending Approval',
  },
  'purchase.view.fltApprovedReady': {
    id: 'Disetujui (Siap PO)',
    en: 'Approved (Ready for PO)',
  },
  'purchase.view.fltRejected': { id: 'Ditolak', en: 'Rejected' },
  'purchase.view.fltWaitingPurchasing': {
    id: 'Menunggu Purchasing',
    en: 'Waiting Purchasing',
  },
  'purchase.view.fltVendorContacted': {
    id: 'Vendor Dihubungi',
    en: 'Vendor Contacted',
  },
  'purchase.view.fltWaitingPickup': { id: 'Menunggu Pickup', en: 'Waiting Pickup' },
  'purchase.view.fltPartialReturn': { id: 'Retur Parsial', en: 'Partial Return' },
  'purchase.view.fltCompleted': { id: 'Selesai', en: 'Completed' },
  'purchase.view.fltRawMaterial': {
    id: 'Bahan Baku Herbal',
    en: 'Herbal Raw Materials',
  },
  'purchase.view.fltPackaging': {
    id: 'Kemasan & Botol',
    en: 'Packaging & Bottles',
  },
  'purchase.view.fltFactory': { id: 'Milik Pabrik', en: 'Factory Owned' },
  'purchase.view.fltClientConsigned': {
    id: 'Titipan Klien',
    en: 'Client Consigned',
  },
  'purchase.view.cfPoRef': { id: 'Referensi PO', en: 'PO Reference' },
  'purchase.view.cfProduct': { id: 'Produk Bahan', en: 'Material Product' },
  'purchase.view.cfRefMo': { id: 'Ref. MO', en: 'MO Ref.' },
  'purchase.view.cfVendorName': { id: 'Nama Vendor', en: 'Vendor Name' },
  'purchase.view.cfCity': { id: 'Kota', en: 'City' },
  'purchase.view.cfEmail': { id: 'Email', en: 'Email' },
  'purchase.view.cfReceiptNo': { id: 'No. Tanda Terima', en: 'Receipt No.' },
  'purchase.view.cfClientOwner': { id: 'Klien Pemilik', en: 'Owner Client' },
  'purchase.view.cfProdName': { id: 'Nama Bahan / Produk', en: 'Material / Product Name' },
  'purchase.view.cfSku': { id: 'SKU', en: 'SKU' },
  'purchase.view.cfUom': { id: 'Satuan', en: 'UoM' },
  'purchase.view.grpRfqMonth': { id: 'Bulan RFQ', en: 'RFQ Month' },
  'purchase.view.grpYear': { id: 'Tahun', en: 'Year' },
  'purchase.view.grpMonth': { id: 'Bulan', en: 'Month' },
  'purchase.view.grpDay': { id: 'Hari', en: 'Day' },
  'purchase.view.grpSourceMo': {
    id: 'Sumber Pengadaan MO',
    en: 'MO Procurement Source',
  },
  'purchase.view.grpPartnerRole': { id: 'Peran Mitra', en: 'Partner Role' },
  'purchase.view.grpCategory': { id: 'Kategori Bahan', en: 'Material Category' },
  'purchase.view.grpOwnership': { id: 'Kepemilikan Stok', en: 'Stock Ownership' },
  'purchase.view.grpOther': { id: 'Lainnya', en: 'Other' },
  'purchase.view.grpNoRfqDate': { id: 'Tanpa Tanggal RFQ', en: 'No RFQ Date' },
  'purchase.view.grpRelatedMo': { id: 'MO Terkait', en: 'Related MO' },
  'purchase.view.grpManualProc': {
    id: 'Pengadaan Manual',
    en: 'Manual Procurement',
  },
  'purchase.view.grpNoCity': { id: 'Tanpa Kota', en: 'No City' },
  'purchase.view.grpVendorSupplier': { id: 'Vendor Supplier', en: 'Supplier Vendor' },
  'purchase.view.grpClient': { id: 'Klien', en: 'Client' },
  'purchase.view.grpProduct': { id: 'Produk', en: 'Product' },

  // Table rows, kanban, empty states
  'purchase.view.priorityReadOnly': {
    id: 'PO Jasa Maklon hanya baca di PT SHI',
    en: 'Maklon Service PO is read-only at PT SHI',
  },
  'purchase.view.priorityRemove': { id: 'Hapus prioritas', en: 'Remove priority' },
  'purchase.view.priorityAdd': { id: 'Tandai prioritas', en: 'Mark as priority' },
  'purchase.view.moreItems': { id: '+{n} item', en: '+{n} item(s)' },
  'purchase.view.openDoc': { id: 'Buka {doc}', en: 'Open {doc}' },
  'purchase.view.createShiSo': { id: 'Buat SO SHI', en: 'Create SHI SO' },
  'purchase.view.readOnly': { id: 'Baca Saja', en: 'Read-Only' },
  'purchase.view.actionConfirmShort': { id: 'Konfirmasi', en: 'Confirm' },
  'purchase.view.actionReceiveShort': { id: 'Terima', en: 'Receive' },
  'purchase.view.createBillShort': { id: 'Buat Bill', en: 'Create Bill' },
  'purchase.view.totalCount': { id: 'Total ({n})', en: 'Total ({n})' },
  'purchase.view.emptyRfqTitle': {
    id: 'Tidak ada permintaan penawaran yang ditemukan. Ayo kita buat!',
    en: 'No requests for quotation found. Let’s create one!',
  },
  'purchase.view.emptyRfqDesc': {
    id: 'Permintaan Penawaran (RFQ) adalah dokumen yang dikirim ke supplier untuk meminta harga bahan baku herbal atau kemasan. Setelah disetujui, dokumen menjadi Order Pembelian (SPB).',
    en: 'A Request for Quotation (RFQ) is sent to suppliers to ask for raw material or packaging pricing. Once approved, it becomes a Purchase Order.',
  },
  'purchase.view.btnCreateRfq': {
    id: 'Buat Permintaan Penawaran',
    en: 'Create Request for Quotation',
  },

  // Products, CMR
  'purchase.view.consignedMat': {
    id: 'Bahan Titipan Klien',
    en: 'Client Consigned Material',
  },
  'purchase.view.factoryMat': { id: 'Bahan Pabrik', en: 'Factory Material' },
  'purchase.view.buyPrice': { id: 'Harga Beli', en: 'Purchase Price' },
  'purchase.view.colReceiptNo': { id: 'No. Tanda Terima', en: 'Receipt No.' },
  'purchase.view.colClientOwner': {
    id: 'Klien Pemilik Bahan',
    en: 'Material Owner Client',
  },
  'purchase.view.colConsignedMat': { id: 'Bahan Titipan', en: 'Consigned Material' },
  'purchase.view.colRefMo': { id: 'Ref. MO', en: 'MO Ref.' },
  'purchase.view.colQtyRequested': { id: 'Qty Diminta', en: 'Qty Requested' },
  'purchase.view.colLotExpiry': { id: 'Lot & Kedaluwarsa', en: 'Lot & Expiry' },
  'purchase.view.colAction': { id: 'Aksi', en: 'Action' },
  'purchase.view.validateReceipt': { id: 'Validasi Terima', en: 'Validate Receipt' },
  'purchase.view.enteredLot': { id: 'Masuk Lot', en: 'Logged to Lot' },

  // PR Shortage
  'purchase.view.prFilterActiveMo': { id: 'Filter Aktif MO:', en: 'Active MO Filter:' },
  'purchase.view.prFilterActiveDesc': {
    id: 'Menampilkan hanya Purchase Request Shortage milik MO ini.',
    en: 'Showing only Shortage Purchase Requests belonging to this MO.',
  },
  'purchase.view.prBackToMo': { id: 'Kembali ke Detail MO', en: 'Back to MO Detail' },
  'purchase.view.prShowAllMo': { id: 'Tampilkan Semua MO', en: 'Show All MOs' },
  'purchase.view.prBannerTitle': {
    id: 'Purchase Request Otomatis dari Kekurangan Bahan MO',
    en: 'Automatic Purchase Requests from MO Material Shortage',
  },
  'purchase.view.prBannerDescPre': {
    id: 'PR diterbitkan sebesar nilai shortage dengan Pembeli Resmi =',
    en: 'PRs are issued for the shortage quantity with Legal Buyer =',
  },
  'purchase.view.prBannerDescMid': {
    id: '& tujuan pengiriman fisik ke',
    en: '& physical ship-to at',
  },
  'purchase.view.prBannerDescPost': {
    id: 'Setujui PR terlebih dahulu sebelum dikonversi ke PO Trading.',
    en: 'Approve the PR first before converting it to a Trading PO.',
  },
  'purchase.view.prConvertBtn': {
    id: 'Gabung & Konversi {n} PR → PO Trading',
    en: 'Merge & Convert {n} PR(s) → Trading PO',
  },
  'purchase.view.prTradingLock': {
    id: 'Persetujuan PR oleh PT SHI (Konversi ke PO dapat dilakukan)',
    en: 'PR approval by PT SHI (conversion to PO is allowed)',
  },
  'purchase.view.prSelectAllTitle': {
    id: 'Pilih semua PR yang sudah disetujui',
    en: 'Select all approved PRs',
  },
  'purchase.view.colPrNo': { id: 'No. PR', en: 'PR No.' },
  'purchase.view.colComponent': { id: 'Komponen / Bahan', en: 'Component / Material' },
  'purchase.view.colLegalBuyer': { id: 'Pembeli Resmi', en: 'Legal Buyer' },
  'purchase.view.colPhysicalShipTo': { id: 'Ship-To Fisik', en: 'Physical Ship-To' },
  'purchase.view.colRequirement': { id: 'Kebutuhan', en: 'Required' },
  'purchase.view.colStock': { id: 'Stok', en: 'On Hand' },
  'purchase.view.colShortagePr': { id: 'Shortage PR', en: 'PR Shortage' },
  'purchase.view.prEmptyForMo': {
    id: 'Tidak ada Purchase Request shortage untuk MO {mo}.',
    en: 'No shortage Purchase Requests for MO {mo}.',
  },
  'purchase.view.prEmptyAll': {
    id: 'Belum ada Purchase Request shortage bahan baku.',
    en: 'No raw material shortage Purchase Requests yet.',
  },
  'purchase.view.componentFallback': { id: 'Komponen #{id}', en: 'Component #{id}' },
  'purchase.view.warehousePrefix': { id: 'Gudang {name}', en: '{name} Warehouse' },
  'purchase.view.btnApprovePr': { id: 'Setujui PR', en: 'Approve PR' },
  'purchase.view.btnReject': { id: 'Tolak', en: 'Reject' },
  'purchase.view.btnCreateRfqTrading': {
    id: 'Buat RFQ / PO Trading',
    en: 'Create Trading RFQ / PO',
  },
  'purchase.view.prSingleNote': {
    id: 'Pengadaan shortage dari {pr}{mo} — Buyer Trading, Ship-To Gudang SHI',
    en: 'Shortage procurement from {pr}{mo} — Trading Buyer, Ship-To SHI Warehouse',
  },
  'purchase.view.prConvertNotesDefault': {
    id: 'Konsolidasi PR Shortage: {prs}',
    en: 'Consolidated Shortage PRs: {prs}',
  },
  'purchase.view.convertModalTitle': {
    id: 'Konversi {n} PR → PO atas nama Trading',
    en: 'Convert {n} PR(s) → Trading PO',
  },
  'purchase.view.convertModalBannerPre': {
    id: 'PO diterbitkan secara legal atas nama',
    en: 'PO is legally issued on behalf of',
  },
  'purchase.view.convertModalBannerMid': {
    id: 'dan dikirim langsung ke',
    en: 'and shipped directly to',
  },
  'purchase.view.convertLblVendor': {
    id: 'Vendor / Supplier Tujuan',
    en: 'Target Vendor / Supplier',
  },
  'purchase.view.convertLblBuyer': {
    id: 'Pembeli Resmi (Trading)',
    en: 'Legal Buyer (Trading)',
  },
  'purchase.view.convertLblDeadline': {
    id: 'Deadline Kedatangan',
    en: 'Expected Arrival',
  },
  'purchase.view.convertLblState': { id: 'Status Awal PO', en: 'Initial PO Status' },
  'purchase.view.convertOptRfq': { id: 'Draft PPw / RFQ', en: 'Draft RFQ' },
  'purchase.view.convertOptOrdered': {
    id: 'Langsung Konfirmasi PO (Ordered)',
    en: 'Confirm PO Immediately (Ordered)',
  },
  'purchase.view.convertLblNotes': { id: 'Catatan PO', en: 'PO Notes' },
  'purchase.view.convertCreating': {
    id: 'Membuat PO Trading...',
    en: 'Creating Trading PO...',
  },
  'purchase.view.convertSubmit': {
    id: 'Terbitkan PO Trading',
    en: 'Issue Trading PO',
  },

  // Vendor Returns
  'purchase.view.vrBannerTitle': {
    id: 'Koordinasi Retur Barang Reject Incoming ke Vendor',
    en: 'Incoming Rejected Goods Vendor Return Coordination',
  },
  'purchase.view.vrBannerDescPre': {
    id: 'Purchasing menghubungi vendor & menjadwalkan pickup. Penyelesaian akhir dilakukan oleh',
    en: 'Purchasing contacts the vendor & schedules pickup. Final completion is handled by',
  },
  'purchase.view.vrBannerDescMid': {
    id: 'saat barang diambil fisik dari',
    en: 'when goods are physically picked up from',
  },
  'purchase.view.vrBannerDescPost': {
    id: '(dapat parsial).',
    en: '(partial pickup allowed).',
  },
  'purchase.view.vrMonitorReject': {
    id: 'Pantau Gudang Reject →',
    en: 'Monitor Reject Warehouse →',
  },
  'purchase.view.colReturnNo': { id: 'No. Retur', en: 'Return No.' },
  'purchase.view.colPoSupplier': { id: 'PO & Supplier', en: 'PO & Supplier' },
  'purchase.view.colOwner': { id: 'Pemilik', en: 'Owner' },
  'purchase.view.colRejectProgress': {
    id: 'Item Reject & Progres Pickup',
    en: 'Rejected Items & Pickup Progress',
  },
  'purchase.view.colPickupSchedule': { id: 'Jadwal Pickup', en: 'Pickup Schedule' },
  'purchase.view.colPurchasingAction': {
    id: 'Aksi Purchasing',
    en: 'Purchasing Action',
  },
  'purchase.view.productFallback': { id: 'Produk #{id}', en: 'Product #{id}' },
  'purchase.view.pickedProgress': {
    id: 'Diambil {picked} / {planned} {uom} (Sisa:',
    en: 'Picked up {picked} / {planned} {uom} (Remaining:',
  },
  'purchase.view.notePrefix': { id: 'Catatan:', en: 'Note:' },
  'purchase.view.vrContactedDefaultNote': {
    id: 'Vendor sudah dihubungi Purchasing',
    en: 'Vendor contacted by Purchasing',
  },
  'purchase.view.btnMarkContacted': {
    id: 'Tandai Dihubungi',
    en: 'Mark Contacted',
  },
  'purchase.view.btnSchedulePickup': {
    id: 'Jadwalkan Pickup',
    en: 'Schedule Pickup',
  },
  'purchase.view.vrWaitingShiPickup': {
    id: 'Menunggu Pickup Gudang SHI',
    en: 'Waiting SHI Warehouse Pickup',
  },
  'purchase.view.btnCancelReturn': { id: 'Batalkan', en: 'Cancel' },
  'purchase.view.vrEmpty': {
    id: 'Belum ada dokumen Retur Vendor dari Gudang Reject.',
    en: 'No Vendor Return documents from Reject Warehouse yet.',
  },
  'purchase.view.vrModalTitle': {
    id: 'Jadwalkan Pickup Retur Vendor',
    en: 'Schedule Vendor Return Pickup',
  },
  'purchase.view.vrLblPickupDate': {
    id: 'Tanggal Rencana Pickup Vendor',
    en: 'Planned Vendor Pickup Date',
  },
  'purchase.view.vrLblNotes': {
    id: 'Catatan Koordinasi Vendor / PIC Ekspedisi',
    en: 'Vendor / Courier Coordination Notes',
  },
  'purchase.view.vrPhNotes': {
    id: 'Nama kurir/ekspedisi vendor, nomor RMA, atau catatan penggantian barang...',
    en: 'Vendor courier name, RMA number, or replacement notes...',
  },
  'purchase.view.vrSubmitBtn': {
    id: 'Simpan & Kirim ke Antrean Pickup Gudang',
    en: 'Save & Send to Warehouse Pickup Queue',
  },

  // Reporting & Config
  'purchase.view.rptTotalSpend': {
    id: 'Total Nilai Pembelian Bahan',
    en: 'Total Material Purchase Value',
  },
  'purchase.view.rptTotalOrders': {
    id: 'Total Order Pembelian',
    en: 'Total Purchase Orders',
  },
  'purchase.view.rptDocsUnit': { id: '{n} Dokumen', en: '{n} Document(s)' },
  'purchase.view.rptOtd': {
    id: 'On-Time Delivery (OTD)',
    en: 'On-Time Delivery (OTD)',
  },
  'purchase.view.cfgSettingsTitle': {
    id: 'Pengaturan Purchase',
    en: 'Purchase Settings',
  },
  'purchase.view.cfgAutoLockTitle': {
    id: 'Kunci Order yang Dikonfirmasi',
    en: 'Lock Confirmed Orders',
  },
  'purchase.view.cfgAutoLockDesc': {
    id: 'Cegah perubahan harga/kuantitas setelah Order Pembelian (SPB) disetujui.',
    en: 'Prevent price/quantity edits after a Purchase Order is confirmed.',
  },
  'purchase.view.cfgThreeWayTitle': {
    id: '3-Way Matching (PO, Penerimaan Gudang, Tagihan Vendor)',
    en: '3-Way Matching (PO, Warehouse Receipt, Vendor Bill)',
  },
  'purchase.view.cfgThreeWayDesc': {
    id: 'Otomatis terbitkan tagihan vendor di Akuntansi saat barang diterima di gudang.',
    en: 'Automatically generate vendor bills in Accounting when goods are received.',
  },
  'purchase.view.cfgColProd': { id: 'Produk / Bahan', en: 'Product / Material' },
  'purchase.view.cfgColOwnership': { id: 'Kepemilikan', en: 'Ownership' },
  'purchase.view.cfgColDefaultPrice': {
    id: 'Harga Beli Default',
    en: 'Default Purchase Price',
  },
  'purchase.view.cfgBuyVendor': { id: 'Beli ke Vendor', en: 'Buy from Vendor' },
  'purchase.view.cfgCatTitle': {
    id: 'Kategori Produk Pembelian',
    en: 'Purchase Product Categories',
  },
  'purchase.view.cfgCatCount': { id: 'Jumlah Item', en: 'Item Count' },
  'purchase.view.cfgCatRaw': {
    id: 'Bahan Baku Herbal (Simplisia & Ekstrak)',
    en: 'Herbal Raw Materials (Simplicia & Extracts)',
  },
  'purchase.view.cfgCatPack': {
    id: 'Kemasan, Botol & Segel',
    en: 'Packaging, Bottles & Seals',
  },

  // Modals & Toasts
  'purchase.view.uploadTitle': {
    id: 'Unggah Penawaran Vendor',
    en: 'Upload Vendor Quotation',
  },
  'purchase.view.uploadHint': {
    id: 'Pilih file penawaran supplier (.pdf / .csv) atau buat RFQ manual',
    en: 'Choose a supplier quote file (.pdf / .csv) or create an RFQ manually',
  },
  'purchase.view.uploadManualBtn': {
    id: 'Buat RFQ Manual',
    en: 'Create Manual RFQ',
  },
  'purchase.view.closeNotice': { id: 'Tutup notifikasi', en: 'Close notification' },
  'purchase.view.exportModuleLabel': {
    id: 'Purchase Order',
    en: 'Purchase Order',
  },
  'purchase.view.exportSheetName': {
    id: 'Purchase Orders',
    en: 'Purchase Orders',
  },
  'purchase.view.emailModalTitle': {
    id: 'Kirim Email Purchase Order / RFQ',
    en: 'Send Purchase Order / RFQ Email',
  },
  'purchase.view.emailRecipients': {
    id: 'Penerima Vendor:',
    en: 'Vendor Recipients:',
  },
  'purchase.view.emailMissing': {
    id: '(email belum diisi)',
    en: '(email not set)',
  },
  'purchase.view.emailSubject': { id: 'Subjek Email', en: 'Email Subject' },
  'purchase.view.emailBody': { id: 'Pesan', en: 'Message' },
  'purchase.view.emailSendBtn': {
    id: 'Kirim & Tandai Terkirim',
    en: 'Send & Mark as Sent',
  },
  'purchase.view.delModalTitle': {
    id: 'Konfirmasi Hapus Purchase Order',
    en: 'Confirm Delete Purchase Order',
  },
  'purchase.view.delModalDescPre': {
    id: 'Hanya PO berstatus',
    en: 'Only POs in',
  },
  'purchase.view.delModalDescOr': { id: 'atau', en: 'or' },
  'purchase.view.delModalDescMid1': {
    id: 'yang dapat dihapus sesuai aturan perusahaan (RLS). PO yang sudah',
    en: 'status can be deleted under company rules (RLS). POs already',
  },
  'purchase.view.delModalDescPost': {
    id: 'akan dilewati secara otomatis.',
    en: 'will be skipped automatically.',
  },
  'purchase.view.delWillDelete': { id: 'Akan dihapus ({n})', en: 'Will be deleted ({n})' },
  'purchase.view.delNoneEligible': {
    id: 'Belum ada PO terpilih yang berstatus RFQ atau Cancelled.',
    en: 'No selected POs are in RFQ or Cancelled status.',
  },
  'purchase.view.delWillSkip': { id: 'Akan dilewati ({n})', en: 'Will be skipped ({n})' },
  'purchase.view.delBtnCount': { id: 'Hapus ({n})', en: 'Delete ({n})' },
  'purchase.view.waModalTitle': {
    id: 'Kirim Pesan WhatsApp ke Vendor',
    en: 'Send WhatsApp Message to Vendor',
  },
  'purchase.view.waModalDesc': {
    id: 'PO dikelompokkan per vendor (satu vendor = satu pesan gabungan nomor PO).',
    en: 'POs are grouped by vendor (one vendor = one combined message with PO numbers).',
  },
  'purchase.view.waTeamFallback': { id: 'Tim Pengadaan', en: 'Procurement Team' },
  'purchase.view.waMsgGreeting': { id: 'Halo {vendor},', en: 'Hello {vendor},' },
  'purchase.view.waMsgIntro': {
    id: 'Kami dari {company} ingin menindaklanjuti dokumen pembelian berikut:',
    en: 'We from {company} would like to follow up on the following purchase document(s):',
  },
  'purchase.view.waMsgPoNumbers': {
    id: 'Nomor PO/RFQ: {docs}',
    en: 'PO/RFQ Number(s): {docs}',
  },
  'purchase.view.waMsgTotal': {
    id: 'Total Estimasi: {amount}',
    en: 'Estimated Total: {amount}',
  },
  'purchase.view.waMsgClosing': {
    id: 'Mohon konfirmasi ketersediaan dan jadwal pengirimannya. Terima kasih.',
    en: 'Please confirm availability and delivery schedule. Thank you.',
  },
  'purchase.view.waPhoneLabel': {
    id: 'Total: {amount} · Telp:',
    en: 'Total: {amount} · Phone:',
  },
  'purchase.view.waPhoneUnavailable': { id: 'Belum tersedia', en: 'Not available' },
  'purchase.view.waOpenBtn': { id: 'Buka WA', en: 'Open WA' },
  'purchase.view.waInvalidPhone': {
    id: 'Nomor belum valid',
    en: 'Invalid phone number',
  },
  'purchase.view.viewVendorBills': {
    id: 'Lihat Tagihan Vendor',
    en: 'View Vendor Bills',
  },

  // === MANUFACTURING: Product BoM Sub-View ===
  'manufacturing.bom.errCodeRequired': {
    id: 'Referensi BoM wajib diisi.',
    en: 'BoM reference is required.',
  },
  'manufacturing.bom.errMinOneComponent': {
    id: 'Tambahkan minimal 1 baris komponen bahan di tab Komponen.',
    en: 'Add at least 1 component line in the Components tab.',
  },
  'manufacturing.bom.newBtn': { id: 'Baru', en: 'New' },
  'manufacturing.bom.breadcrumbTitle': {
    id: 'Daftar Kebutuhan Material (BOM)',
    en: 'Bills of Materials (BoM)',
  },
  'manufacturing.bom.overviewBtn': { id: 'Gambaran Umum BoM', en: 'BoM Overview' },
  'manufacturing.bom.overviewLabel': { id: 'Gambaran Umum BoM:', en: 'BoM Overview:' },
  'manufacturing.bom.overviewBasis': { id: 'Basis', en: 'Basis' },
  'manufacturing.bom.overviewCostLabel': {
    id: 'Estimasi Biaya Komponen Pabrik:',
    en: 'Estimated Factory Component Cost:',
  },
  'manufacturing.bom.product': { id: 'Produk', en: 'Product' },
  'manufacturing.bom.openProductForm': { id: 'Buka Form Produk', en: 'Open Product Form' },
  'manufacturing.bom.quantity': { id: 'Kuantitas', en: 'Quantity' },
  'manufacturing.bom.reference': { id: 'Referensi', en: 'Reference' },
  'manufacturing.bom.bomType': { id: 'Jenis BoM', en: 'BoM Type' },
  'manufacturing.bom.typeManufacture': {
    id: 'Produksi produk ini',
    en: 'Manufacture this product',
  },
  'manufacturing.bom.typeKit': { id: 'Kit', en: 'Kit' },
  'manufacturing.bom.typeSubcontract': { id: 'Subkontrak', en: 'Subcontract' },
  'manufacturing.bom.tabComponents': { id: 'Komponen', en: 'Components' },
  'manufacturing.bom.tabOther': { id: 'Lain-lain', en: 'Miscellaneous' },
  'manufacturing.bom.component': { id: 'Komponen', en: 'Component' },
  'manufacturing.bom.supplySource': { id: 'Sumber Bahan', en: 'Supply Source' },
  'manufacturing.bom.sourceFactory': { id: 'Stok Pabrik', en: 'Factory Stock' },
  'manufacturing.bom.sourceClient': { id: 'Titipan Klien', en: 'Client Provided' },
  'manufacturing.bom.sourceFactoryShort': { id: 'Pabrik', en: 'Factory' },
  'manufacturing.bom.addLine': { id: 'Tambahkan baris', en: 'Add a line' },
  'manufacturing.bom.catalog': { id: 'Katalog', en: 'Catalog' },
  'manufacturing.bom.dosageForm': { id: 'Bentuk Sediaan', en: 'Dosage Form' },
  'manufacturing.bom.bpomStatus': { id: 'Status BPOM', en: 'BPOM Status' },
  'manufacturing.bom.ownerClient': { id: 'Klien Pemilik', en: 'Client Owner' },
  'manufacturing.bom.generalFormula': { id: 'Formula Umum', en: 'General Formula' },
  'manufacturing.bom.maklonFeePerUnit': {
    id: 'Jasa Maklon / Unit',
    en: 'Maklon Fee / Unit',
  },
  'manufacturing.bom.sendMessage': { id: 'Kirim pesan', en: 'Send message' },
  'manufacturing.bom.logNote': { id: 'Catatan log', en: 'Log note' },
  'manufacturing.bom.activities': { id: 'Aktivitas', en: 'Activities' },
  'manufacturing.bom.notePlaceholder': {
    id: 'Tulis catatan formulasi BoM...',
    en: 'Write a BoM formulation note...',
  },
  'manufacturing.bom.postBtn': { id: 'Posting', en: 'Post' },
  'manufacturing.bom.today': { id: 'Hari Ini', en: 'Today' },
  'manufacturing.bom.formulaLog': {
    id: 'Formula {code} ({form})',
    en: 'Formula {code} ({form})',
  },
  'manufacturing.bom.creatingRecord': {
    id: 'Membuat rekaman baru...',
    en: 'Creating new record...',
  },
  'manufacturing.bom.catalogTitle': {
    id: 'Katalog Bahan Baku & Kemasan',
    en: 'Raw Material & Packaging Catalog',
  },
  'manufacturing.bom.selectBtn': { id: '+ Pilih', en: '+ Select' },
  'manufacturing.bom.filterManufacture': {
    id: 'Produksi Produk Ini',
    en: 'Manufacture This Product',
  },
  'manufacturing.bom.filterBpomRegistered': {
    id: 'Status BPOM Terdaftar',
    en: 'BPOM Registered',
  },
  'manufacturing.bom.filterCapsuleTablet': {
    id: 'Kapsul / Tablet',
    en: 'Capsule / Tablet',
  },
  'manufacturing.bom.filterHasClient': {
    id: 'Formula Khusus Klien',
    en: 'Client-Specific Formula',
  },
  'manufacturing.bom.bomReference': { id: 'Referensi BoM', en: 'BoM Reference' },
  'manufacturing.bom.emptySampleTitle': {
    id: 'Contoh Komposisi Herbal',
    en: 'Sample Herbal Composition',
  },
  'manufacturing.bom.emptyCreateBtn': {
    id: 'Buat dokumen baru',
    en: 'Create new document',
  },
  'manufacturing.bom.fallbackProduct': { id: 'Produk', en: 'Product' },
  'manufacturing.bom.fallbackClient': { id: 'Klien', en: 'Client' },

  // === MANUFACTURING: Sub-Views & Shared Helpers ===
  'manufacturing.sub.stageDraft': { id: 'Draft', en: 'Draft' },
  'manufacturing.sub.stageDraftFull': { id: 'Draft (PPIC)', en: 'Draft (PPIC)' },
  'manufacturing.sub.stageConfirmed': { id: 'Dikonfirmasi', en: 'Confirmed' },
  'manufacturing.sub.stageCheckMat': { id: 'Cek Bahan', en: 'Material Check' },
  'manufacturing.sub.stageConfirmedCheckMat': {
    id: 'Dikonfirmasi / Cek Bahan',
    en: 'Confirmed / Material Check',
  },
  'manufacturing.sub.stageInProgress': { id: 'Dalam Proses', en: 'In Progress' },
  'manufacturing.sub.stageWeighing': {
    id: 'Timbang & Ekstraksi',
    en: 'Weighing & Extraction',
  },
  'manufacturing.sub.stageFilling': {
    id: 'Filling & Kemas',
    en: 'Filling & Packaging',
  },
  'manufacturing.sub.stageQcPassed': { id: 'Lolos QC', en: 'QC Passed' },
  'manufacturing.sub.stageDone': { id: 'Selesai', en: 'Done' },
  'manufacturing.sub.stageCancelled': { id: 'Dibatalkan', en: 'Cancelled' },
  'manufacturing.sub.compAvailable': { id: 'Tersedia', en: 'Available' },
  'manufacturing.sub.compReadyProd': { id: 'Siap Produksi', en: 'Ready to Produce' },
  'manufacturing.sub.compPickQueue': { id: 'Antrean Picking', en: 'Picking Queue' },
  'manufacturing.sub.compShortClient': {
    id: 'Kurang Bahan Klien',
    en: 'Short Client Material',
  },
  'manufacturing.sub.compShort': { id: 'Kurang Bahan', en: 'Material Shortage' },
  'manufacturing.sub.relToday': { id: 'Hari ini, 08:00', en: 'Today, 08:00' },
  'manufacturing.sub.relTomorrow': { id: 'Besok, 08:00', en: 'Tomorrow, 08:00' },
  'manufacturing.sub.relYesterday': { id: 'Kemarin', en: 'Yesterday' },
  'manufacturing.sub.relInDays': { id: 'Dalam {n} hari', en: 'In {n} days' },
  'manufacturing.sub.relDaysAgo': { id: '{n} hari lalu', en: '{n} days ago' },
  'manufacturing.sub.actCancelled': { id: 'Dibatalkan', en: 'Cancelled' },
  'manufacturing.sub.actHandoverFg': {
    id: 'Serah Terima FG ke Gudang',
    en: 'Hand over FG to Warehouse',
  },
  'manufacturing.sub.actDoneReadyFg': {
    id: 'Selesai / Siap Kirim FG',
    en: 'Done / FG Ready to Ship',
  },
  'manufacturing.sub.actConfirmPpic': {
    id: 'Konfirmasi Jadwal PPIC',
    en: 'Confirm PPIC Schedule',
  },
  'manufacturing.sub.actWaitPr': {
    id: 'Tunggu Ekstrak / PR Bahan',
    en: 'Wait Material PR',
  },
  'manufacturing.sub.actWaitClientPo': {
    id: 'Tunggu Bahan Klien / PO',
    en: 'Wait Client Material / PO',
  },
  'manufacturing.sub.actPrepWarehouse': {
    id: 'Persiapan Bahan Gudang',
    en: 'Warehouse Material Prep',
  },
  'manufacturing.sub.actReceiveProd': {
    id: 'Terima Bahan di Produksi',
    en: 'Receive Material in Production',
  },
  'manufacturing.sub.actCreatePicking': {
    id: 'Buat Picking Komponen',
    en: 'Create Component Picking',
  },
  'manufacturing.sub.actWeighMix': {
    id: 'Timbang & Ekstraksi',
    en: 'Weighing & Extraction',
  },
  'manufacturing.sub.actQcMixing': {
    id: 'Cek QC CPOBAB / Mixing',
    en: 'QC CPOBAB / Mixing Check',
  },
  'manufacturing.sub.actFillValidate': {
    id: 'Filling & Validasi Output',
    en: 'Filling & Output Validation',
  },
  'manufacturing.sub.actReceiveFg': {
    id: 'Terima FG di Gudang',
    en: 'Receive FG in Warehouse',
  },
  'manufacturing.sub.actCloseBatch': {
    id: 'Validasi Tutup Batch',
    en: 'Validate Batch Closing',
  },
  'manufacturing.sub.actCheckProgress': {
    id: 'Cek Progres Batch',
    en: 'Check Batch Progress',
  },
  'manufacturing.sub.noSchedule': { id: 'Tanpa Jadwal', en: 'Unscheduled' },
  'manufacturing.sub.calEmpty': {
    id: 'Tidak ada Manufacturing Order pada filter aktif untuk ditampilkan di kalender.',
    en: 'No Manufacturing Orders match the active filter to display on the calendar.',
  },
  'manufacturing.sub.overdueBadge': { id: 'Melewati Jadwal', en: 'Overdue' },
  'manufacturing.sub.batchCount': { id: '{n} batch', en: '{n} batch(es)' },
  'manufacturing.sub.activityLabel': { id: 'Aktivitas:', en: 'Activity:' },
  'manufacturing.sub.sourceLabel': { id: 'Sumber:', en: 'Source:' },
  'manufacturing.sub.productFallback': { id: 'Produk #{id}', en: 'Product #{id}' },
  'manufacturing.sub.pivotTitle': {
    id: 'Pivot Kuantitas Produksi (Produk × Tahap)',
    en: 'Production Quantity Pivot (Product × Stage)',
  },
  'manufacturing.sub.pivotSummary': {
    id: '{products} produk · {batches} batch',
    en: '{products} product(s) · {batches} batch(es)',
  },
  'manufacturing.sub.pivotEmpty': {
    id: 'Belum ada data produksi untuk dianalisis pada filter aktif.',
    en: 'No production data available for the active filter.',
  },
  'manufacturing.sub.grandTotal': { id: 'Total Keseluruhan', en: 'Grand Total' },
  'manufacturing.sub.graphStageTitle': {
    id: 'Distribusi Kuantitas per Tahap Produksi',
    en: 'Quantity Distribution by Production Stage',
  },
  'manufacturing.sub.graphBatchCount': { id: '{n} Batch', en: '{n} Batch(es)' },
  'manufacturing.sub.graphTopProductsTitle': {
    id: 'Produk Volume Terbesar & Kesiapan Bahan',
    en: 'Top Volume Products & Material Readiness',
  },
  'manufacturing.sub.graphMatReady': { id: 'Bahan Siap: {n}', en: 'Materials Ready: {n}' },
  'manufacturing.sub.graphMatShort': {
    id: 'Kurang Bahan: {n}',
    en: 'Material Shortage: {n}',
  },
  'manufacturing.sub.graphNoProducts': {
    id: 'Tidak ada data produk untuk ditampilkan.',
    en: 'No product data to display.',
  },
  'manufacturing.sub.activityQueueTitle': {
    id: 'Antrean Aktivitas Produksi & Tindak Lanjut',
    en: 'Production Activity & Follow-up Queue',
  },
  'manufacturing.sub.itemCount': { id: '{n} item', en: '{n} item(s)' },
  'manufacturing.sub.activityEmpty': {
    id: 'Tidak ada aktivitas produksi pada filter aktif.',
    en: 'No production activities match the active filter.',
  },
  'manufacturing.sub.scheduleLabel': { id: 'Jadwal:', en: 'Schedule:' },
  'manufacturing.sub.planActiveBatches': {
    id: 'Batch Aktif Terjadwal',
    en: 'Active Scheduled Batches',
  },
  'manufacturing.sub.planPendingPpic': {
    id: 'Menunggu Konfirmasi PPIC (Draft)',
    en: 'Pending PPIC Confirmation (Draft)',
  },
  'manufacturing.sub.planWaitingMat': {
    id: 'Kurang Bahan / Menunggu PR',
    en: 'Material Shortage / Waiting PR',
  },
  'manufacturing.sub.planOverdue': {
    id: 'Melewati Target Jadwal',
    en: 'Past Scheduled Date',
  },
  'manufacturing.sub.wcStateInactive': { id: 'Nonaktif', en: 'Inactive' },
  'manufacturing.sub.wcStateBlocked': { id: 'Diblokir', en: 'Blocked' },
  'manufacturing.sub.wcStateDone': { id: 'Selesai', en: 'Done' },
  'manufacturing.sub.wcStateNormal': { id: 'Normal', en: 'Normal' },
  'manufacturing.sub.wcTitle': {
    id: 'Konfigurasi Workcenter Produksi ({n})',
    en: 'Production Workcenter Configuration ({n})',
  },
  'manufacturing.sub.wcSubtitle': {
    id: 'Master stasiun kerja, kapasitas per jam, tarif biaya/jam, dan status kesiapan CPOBAB untuk routing BoM & Work Order.',
    en: 'Master workcenters, hourly capacity, cost/hour rate, and CPOBAB readiness status for BoM routing & Work Orders.',
  },
  'manufacturing.sub.wcCloseForm': { id: 'Tutup Form', en: 'Close Form' },
  'manufacturing.sub.wcAddBtn': { id: 'Tambah Workcenter', en: 'Add Workcenter' },
  'manufacturing.sub.wcSearchPlaceholder': {
    id: 'Cari workcenter, kode, standar, status...',
    en: 'Search workcenter, code, standard, status...',
  },
  'manufacturing.sub.wcFormEditTitle': {
    id: 'Edit Workcenter ({code})',
    en: 'Edit Workcenter ({code})',
  },
  'manufacturing.sub.wcFormAddTitle': {
    id: 'Tambah Workcenter Baru',
    en: 'Add New Workcenter',
  },
  'manufacturing.sub.wcCodeLabel': { id: 'Kode Workcenter', en: 'Workcenter Code' },
  'manufacturing.sub.wcNameLabel': { id: 'Nama Workcenter', en: 'Workcenter Name' },
  'manufacturing.sub.wcNamePlaceholder': {
    id: 'Ruang Mixing & Granulasi',
    en: 'Mixing & Granulation Room',
  },
  'manufacturing.sub.wcStandardLabel': {
    id: 'Standar / Catatan',
    en: 'Standard / Notes',
  },
  'manufacturing.sub.wcStandardPlaceholder': {
    id: 'CPOBAB Ruang Kelas E',
    en: 'CPOBAB Class E Room',
  },
  'manufacturing.sub.wcCapPerHour': { id: 'Kapasitas / Jam', en: 'Capacity / Hour' },
  'manufacturing.sub.wcCostPerHour': { id: 'Biaya / Jam (Rp)', en: 'Cost / Hour (Rp)' },
  'manufacturing.sub.wcOpStatus': { id: 'Status Operasional', en: 'Operational Status' },
  'manufacturing.sub.wcOptNormal': {
    id: 'Normal (Siap Operasi)',
    en: 'Normal (Ready)',
  },
  'manufacturing.sub.wcOptBlocked': {
    id: 'Diblokir (Maintenance/Kendala)',
    en: 'Blocked (Maintenance/Issue)',
  },
  'manufacturing.sub.wcOptDone': { id: 'Selesai', en: 'Done' },
  'manufacturing.sub.wcActiveToggle': { id: 'Workcenter Aktif', en: 'Active Workcenter' },
  'manufacturing.sub.wcSaveChanges': { id: 'Simpan Perubahan', en: 'Save Changes' },
  'manufacturing.sub.wcSaveNew': { id: 'Simpan Workcenter', en: 'Save Workcenter' },
  'manufacturing.sub.wcActiveWos': { id: '{n} WO aktif', en: '{n} active WO(s)' },
  'manufacturing.sub.wcCardCapCost': {
    id: 'Kapasitas: {cap} / jam · Biaya: {cost} / jam',
    en: 'Capacity: {cap} / hr · Cost: {cost} / hr',
  },
  'manufacturing.sub.wcCardStandard': { id: 'Standar:', en: 'Standard:' },
  'manufacturing.sub.wcDefaultStandard': {
    id: 'Standar Produksi CPOBAB',
    en: 'CPOBAB Production Standard',
  },
  'manufacturing.sub.wcUnblock': { id: 'Buka Blokir', en: 'Unblock' },
  'manufacturing.sub.wcBlock': { id: 'Blokir', en: 'Block' },
  'manufacturing.sub.wcEmptySearch': {
    id: 'Tidak ada workcenter yang cocok',
    en: 'No matching workcenters found',
  },
  'manufacturing.sub.wcEmptyAll': {
    id: 'Belum ada Workcenter terdaftar pada perusahaan aktif',
    en: 'No workcenters registered in the active company yet',
  },
  'manufacturing.sub.resetSearch': { id: 'Reset Pencarian', en: 'Reset Search' },
  'manufacturing.sub.cfgWarehousesTitle': {
    id: 'Gudang & Lokasi Produksi ({n})',
    en: 'Warehouses & Production Locations ({n})',
  },
  'manufacturing.sub.cfgManageInventory': {
    id: 'Kelola di Inventaris →',
    en: 'Manage in Inventory →',
  },
  'manufacturing.sub.cfgDefaultLocations': {
    id: 'Lokasi default: WH-SHI/RM → WH-SHI/Production → WH-SHI/FG',
    en: 'Default locations: WH-SHI/RM → WH-SHI/Production → WH-SHI/FG',
  },
  'manufacturing.sub.cfgBomMasterTitle': {
    id: 'Master Formula (BoM) & Katalog',
    en: 'Master Formulas (BoM) & Catalog',
  },
  'manufacturing.sub.cfgBomSummaryPre': {
    id: 'Saat ini terdapat',
    en: 'Currently there are',
  },
  'manufacturing.sub.cfgBomSummaryMid1': {
    id: 'versi formula BoM aktif dari total',
    en: 'active BoM formula version(s) out of',
  },
  'manufacturing.sub.cfgBomSummaryMid2': {
    id: 'formula dan',
    en: 'formula(s) and',
  },
  'manufacturing.sub.cfgBomSummaryPost': {
    id: 'item produk/bahan baku pada perusahaan aktif.',
    en: 'product/raw material item(s) in the active company.',
  },
  'manufacturing.sub.cfgManageBom': { id: 'Kelola Formula (BoM)', en: 'Manage BoM Formulas' },
  'manufacturing.sub.cfgManageProducts': {
    id: 'Kelola Produk & Bahan',
    en: 'Manage Products & Materials',
  },
  'manufacturing.sub.cfgOpenShopFloor': { id: 'Buka Shop Floor', en: 'Open Shop Floor' },
  'manufacturing.sub.newMoTitle': {
    id: 'Buat Manufacturing Order Baru',
    en: 'Create New Manufacturing Order',
  },
  'manufacturing.sub.newMoNoBomDesc': {
    id: 'Belum ada Formula (BoM) pada perusahaan aktif. Buat Formula BoM terlebih dahulu sebelum membuat Manufacturing Order.',
    en: 'No Formula (BoM) exists in the active company yet. Create a BoM formula before creating a Manufacturing Order.',
  },
  'manufacturing.sub.newMoCreateBomBtn': {
    id: 'Buat Formula BoM',
    en: 'Create BoM Formula',
  },
  'manufacturing.sub.newMoBomLabel': {
    id: 'Formula BoM & Produk Jadi',
    en: 'BoM Formula & Finished Good',
  },
  'manufacturing.sub.newMoClientLabel': {
    id: 'Klien / Pemilik Batch Maklon',
    en: 'Client / Maklon Batch Owner',
  },
  'manufacturing.sub.newMoQtyLabel': {
    id: 'Kuantitas ({uom})',
    en: 'Quantity ({uom})',
  },
  'manufacturing.sub.newMoStartDate': {
    id: 'Tanggal Mulai Produksi',
    en: 'Production Start Date',
  },
  'manufacturing.sub.newMoNotes': {
    id: 'Catatan Produksi / PPIC',
    en: 'Production / PPIC Notes',
  },
  'manufacturing.sub.newMoNotesPlaceholder': { id: 'Opsional...', en: 'Optional...' },
  'manufacturing.sub.newMoAddBomLink': { id: '+ Formula BoM Baru', en: '+ New BoM Formula' },
  'manufacturing.sub.newMoCreating': { id: 'Membuat...', en: 'Creating...' },
  'manufacturing.sub.newMoSubmit': {
    id: 'Buat Manufacturing Order',
    en: 'Create Manufacturing Order',
  },

  // === MANUFACTURING: Main View (OdooManufacturingView) ===
  'manufacturing.view.colRef': { id: 'Referensi', en: 'Reference' },
  'manufacturing.view.colStart': { id: 'Mulai', en: 'Start' },
  'manufacturing.view.colProduct': { id: 'Produk', en: 'Product' },
  'manufacturing.view.colNextActivity': {
    id: 'Aktivitas Berikutnya',
    en: 'Next Activity',
  },
  'manufacturing.view.colSource': { id: 'Sumber', en: 'Source' },
  'manufacturing.view.colBatchLot': { id: 'Lot / Batch', en: 'Lot / Batch' },
  'manufacturing.view.colBomCode': { id: 'Formula BoM', en: 'BoM Formula' },
  'manufacturing.view.colClientName': { id: 'Klien Maklon', en: 'Maklon Client' },
  'manufacturing.view.colComponentStatus': {
    id: 'Status Komponen',
    en: 'Component Status',
  },
  'manufacturing.view.colQty': { id: 'Kuantitas', en: 'Quantity' },
  'manufacturing.view.colUnit': { id: 'Unit', en: 'Unit' },
  'manufacturing.view.expBomCode': { id: 'Kode BoM', en: 'BoM Code' },
  'manufacturing.view.expClientBrand': { id: 'Klien / Brand', en: 'Client / Brand' },
  'manufacturing.view.grpOther': { id: 'Lainnya', en: 'Other' },
  'manufacturing.view.grpUnregistered': { id: 'Belum Terdaftar', en: 'Unregistered' },
  'manufacturing.view.titleOperations': {
    id: 'Manufacturing Orders',
    en: 'Manufacturing Orders',
  },
  'manufacturing.view.titlePlanning': {
    id: 'Perencanaan Produksi (PPIC)',
    en: 'Production Planning (PPIC)',
  },
  'manufacturing.view.titleBom': {
    id: 'Bills of Materials (Formula Herbal)',
    en: 'Bills of Materials (Herbal Formulas)',
  },
  'manufacturing.view.titleProducts': {
    id: 'Produk & Bahan Baku',
    en: 'Products & Raw Materials',
  },
  'manufacturing.view.titleReporting': {
    id: 'Laporan Produksi',
    en: 'Production Reporting',
  },
  'manufacturing.view.titleConfig': {
    id: 'Konfigurasi Produksi & Workcenter',
    en: 'Production & Workcenter Configuration',
  },
  'manufacturing.view.exportAction': {
    id: 'Ekspor (XLSX / CSV)',
    en: 'Export (XLSX / CSV)',
  },
  'manufacturing.view.readOnlyTrading': {
    id: 'Read-Only Trading (Dikelola PT SHI)',
    en: 'Read-Only Trading (Managed by PT SHI)',
  },
  'manufacturing.view.optionsAria': {
    id: 'Opsi Manufacturing Orders',
    en: 'Manufacturing Orders options',
  },
  'manufacturing.view.optionsTitle': {
    id: 'Opsi Daftar Manufacturing Orders',
    en: 'Manufacturing Orders List Options',
  },
  'manufacturing.view.exportDataCount': {
    id: 'Ekspor Data ({label})',
    en: 'Export Data ({label})',
  },
  'manufacturing.view.optShowAllTodo': {
    id: 'Tampilkan Semua (Termasuk Selesai)',
    en: 'Show All (Including Done)',
  },
  'manufacturing.view.optEnableTodo': {
    id: 'Aktifkan Filter Todo',
    en: 'Enable To-Do Filter',
  },
  'manufacturing.view.optResetFilters': {
    id: 'Reset Filter & Pencarian',
    en: 'Reset Filters & Search',
  },
  'manufacturing.view.optOpenBom': { id: 'Buka Formula (BoM)', en: 'Open Formulas (BoM)' },
  'manufacturing.view.optOpenReporting': {
    id: 'Buka Laporan Produksi',
    en: 'Open Production Reports',
  },
  'manufacturing.view.fltTodo': { id: 'Todo', en: 'To Do' },
  'manufacturing.view.fltStarred': { id: 'Favorit / Berbintang', en: 'Favorites / Starred' },
  'manufacturing.view.fltMatReady': { id: 'Bahan Tersedia', en: 'Materials Ready' },
  'manufacturing.view.fltWaitingMat': { id: 'Kurang Bahan', en: 'Material Shortage' },
  'manufacturing.view.fltLate': { id: 'Terlambat', en: 'Late' },
  'manufacturing.view.fltScheduledDate': {
    id: 'Tanggal Terjadwal',
    en: 'Scheduled Date',
  },
  'manufacturing.view.fltToday': { id: 'Hari Ini', en: 'Today' },
  'manufacturing.view.fltLast7d': { id: '7 Hari Terakhir', en: 'Last 7 Days' },
  'manufacturing.view.fltThisMonth': { id: 'Bulan Ini', en: 'This Month' },
  'manufacturing.view.fltThisYear': { id: 'Tahun Ini', en: 'This Year' },
  'manufacturing.view.fltBpomOk': { id: 'Terdaftar BPOM', en: 'BPOM Registered' },
  'manufacturing.view.fltFinishedGood': { id: 'Produk Jadi', en: 'Finished Good' },
  'manufacturing.view.fltRawMaterial': { id: 'Bahan Baku Herbal', en: 'Herbal Raw Material' },
  'manufacturing.view.fltPackaging': { id: 'Kemasan & Botol', en: 'Packaging & Bottles' },
  'manufacturing.view.fltFactory': { id: 'Milik Pabrik', en: 'Factory Owned' },
  'manufacturing.view.fltClientConsigned': {
    id: 'Titipan Klien',
    en: 'Client Consigned',
  },
  'manufacturing.view.cfMoRef': { id: 'Referensi MO', en: 'MO Reference' },
  'manufacturing.view.cfFinishedGood': { id: 'Produk Jadi', en: 'Finished Good' },
  'manufacturing.view.cfBatchLot': { id: 'Nomor Lot Batch', en: 'Batch Lot Number' },
  'manufacturing.view.cfBomCode': { id: 'Kode BoM', en: 'BoM Code' },
  'manufacturing.view.cfProductName': {
    id: 'Nama Produk / Bahan',
    en: 'Product / Material Name',
  },
  'manufacturing.view.cfUom': { id: 'Satuan', en: 'Unit (UoM)' },
  'manufacturing.view.grpStage': { id: 'Tahap Produksi', en: 'Production Stage' },
  'manufacturing.view.grpMatStatus': { id: 'Kesiapan Bahan', en: 'Material Readiness' },
  'manufacturing.view.grpYear': { id: 'Tahun', en: 'Year' },
  'manufacturing.view.grpMonth': { id: 'Bulan', en: 'Month' },
  'manufacturing.view.grpDay': { id: 'Hari', en: 'Day' },
  'manufacturing.view.grpCategory': { id: 'Kategori', en: 'Category' },
  'manufacturing.view.grpOwnership': { id: 'Kepemilikan Stok', en: 'Stock Ownership' },
  'manufacturing.view.backToList': { id: 'Kembali ke Daftar', en: 'Back to List' },
  'manufacturing.view.viewModeAria': {
    id: 'Mode tampilan Manufacturing Orders',
    en: 'Manufacturing Orders view mode',
  },
  'manufacturing.view.modeList': { id: 'Tampilan Daftar', en: 'List View' },
  'manufacturing.view.modeKanban': { id: 'Tampilan Kanban', en: 'Kanban View' },
  'manufacturing.view.modeCalendar': { id: 'Tampilan Kalender', en: 'Calendar View' },
  'manufacturing.view.modePivot': { id: 'Tampilan Pivot', en: 'Pivot View' },
  'manufacturing.view.modeGraph': { id: 'Tampilan Grafik', en: 'Graph View' },
  'manufacturing.view.modeActivity': { id: 'Tampilan Aktivitas', en: 'Activity View' },
  'manufacturing.view.selectAllPageAria': {
    id: 'Pilih semua Manufacturing Order di halaman ini',
    en: 'Select all Manufacturing Orders on this page',
  },
  'manufacturing.view.favoriteTitle': { id: 'Favorit', en: 'Favorite' },
  'manufacturing.view.colsMenuTitle': { id: 'Atur kolom tabel', en: 'Configure table columns' },
  'manufacturing.view.colsMenuHeader': {
    id: 'Kolom Tabel Ditampilkan',
    en: 'Displayed Table Columns',
  },
  'manufacturing.view.resetColsDefault': {
    id: 'Reset Kolom Default',
    en: 'Reset Default Columns',
  },
  'manufacturing.view.emptyTitle': {
    id: 'Tidak ada Manufacturing Order ditemukan',
    en: 'No Manufacturing Orders found',
  },
  'manufacturing.view.emptyTodoDesc': {
    id: 'Filter "Todo" aktif dan menyembunyikan order yang sudah selesai atau dibatalkan.',
    en: 'The "To Do" filter is active and hiding completed or cancelled orders.',
  },
  'manufacturing.view.emptySearchDesc': {
    id: 'Sesuaikan kata kunci pencarian atau buat Manufacturing Order baru.',
    en: 'Adjust your search terms or create a new Manufacturing Order.',
  },
  'manufacturing.view.showAllOrders': {
    id: 'Tampilkan Semua Order',
    en: 'Show All Orders',
  },
  'manufacturing.view.selectMoAria': { id: 'Pilih {doc}', en: 'Select {doc}' },
  'manufacturing.view.unstarAria': {
    id: 'Hapus {doc} dari favorit',
    en: 'Remove {doc} from favorites',
  },
  'manufacturing.view.starAria': {
    id: 'Tandai {doc} sebagai favorit',
    en: 'Mark {doc} as favorite',
  },
  'manufacturing.view.backorderTitle': {
    id: 'Backorder dari MO #{id}',
    en: 'Backorder from MO #{id}',
  },
  'manufacturing.view.showingRange': { id: 'Menampilkan', en: 'Showing' },
  'manufacturing.view.ofTotal': { id: 'dari', en: 'of' },
  'manufacturing.view.clearSelection': {
    id: '{n} dipilih · Batal pilih',
    en: '{n} selected · Clear selection',
  },
  'manufacturing.view.bulkReplaceClose': {
    id: 'Tutup Ganti Komponen Massal',
    en: 'Close Bulk Component Replace',
  },
  'manufacturing.view.bulkReplaceOpen': {
    id: 'Ganti Komponen Massal',
    en: 'Bulk Replace Component',
  },
  'manufacturing.view.bulkReplaceTitle': {
    id: 'Ganti Komponen Massal (Lintas Banyak BoM)',
    en: 'Bulk Replace Component (Across BoMs)',
  },
  'manufacturing.view.bulkOldComp': { id: 'Komponen Lama', en: 'Old Component' },
  'manufacturing.view.bulkNewComp': { id: 'Komponen Pengganti', en: 'Replacement Component' },
  'manufacturing.view.bulkRatio': { id: 'Rasio Qty', en: 'Qty Ratio' },
  'manufacturing.view.bulkReason': { id: 'Alasan Perubahan', en: 'Reason for Change' },
  'manufacturing.view.bulkReasonPlaceholder': {
    id: 'Mis. ganti supplier bahan baku',
    en: 'e.g. raw material supplier change',
  },
  'manufacturing.view.bulkScopeSelected': {
    id: 'Dibatasi ke {n} BoM terpilih.',
    en: 'Limited to {n} selected BoM(s).',
  },
  'manufacturing.view.bulkScopeAll': {
    id: 'Berlaku untuk seluruh BoM aktif yang memakai komponen lama.',
    en: 'Applies to all active BoMs using the old component.',
  },
  'manufacturing.view.bulkProcessing': { id: 'Memproses...', en: 'Processing...' },
  'manufacturing.view.bulkRunBtn': {
    id: 'Jalankan Ganti Massal',
    en: 'Run Bulk Replace',
  },
  'manufacturing.view.bomColType': { id: 'Tipe', en: 'Type' },
  'manufacturing.view.bomColVersionStatus': {
    id: 'Versi & Status',
    en: 'Version & Status',
  },
  'manufacturing.view.bomColClient': { id: 'Klien', en: 'Client' },
  'manufacturing.view.bomColForm': { id: 'Sediaan', en: 'Dosage Form' },
  'manufacturing.view.bomColBatchBasis': { id: 'Basis Batch', en: 'Batch Basis' },
  'manufacturing.view.bomArchived': { id: 'Arsip', en: 'Archived' },
  'manufacturing.view.bomActiveVersion': { id: 'Versi Aktif', en: 'Active Version' },
  'manufacturing.view.bomCloseVerForm': {
    id: 'Tutup Form Versi Baru',
    en: 'Close New Version Form',
  },
  'manufacturing.view.bomNewVerBtn': {
    id: '+ Buat Versi Baru BoM',
    en: '+ Create New BoM Version',
  },
  'manufacturing.view.bomActivating': { id: 'Mengaktifkan...', en: 'Activating...' },
  'manufacturing.view.bomActivateBtn': {
    id: 'Aktifkan Versi Ini',
    en: 'Activate This Version',
  },
  'manufacturing.view.bomNewVerTitle': {
    id: 'Buat Versi Baru dari {code} ({ver})',
    en: 'Create New Version from {code} ({ver})',
  },
  'manufacturing.view.bomVerNumLabel': {
    id: 'Nomor Versi (Opsional)',
    en: 'Version Number (Optional)',
  },
  'manufacturing.view.bomVerNumPlaceholder': {
    id: 'Auto (mis. v2.0)',
    en: 'Auto (e.g. v2.0)',
  },
  'manufacturing.view.bomActivateNow': {
    id: 'Langsung Aktifkan Versi Ini',
    en: 'Activate This Version Immediately',
  },
  'manufacturing.view.bomVerNotesPlaceholder': {
    id: 'Catatan perubahan formula...',
    en: 'Formula change notes...',
  },
  'manufacturing.view.bomSaveNewVer': {
    id: 'Simpan Versi Baru',
    en: 'Save New Version',
  },
  'manufacturing.view.bomDosageAndBpom': {
    id: 'Sediaan & BPOM',
    en: 'Dosage Form & BPOM',
  },
  'manufacturing.view.bomConsumptionCtrl': {
    id: 'Kontrol Konsumsi',
    en: 'Consumption Control',
  },
  'manufacturing.view.bomConsumptionAria': {
    id: 'Kebijakan konsumsi bahan BoM',
    en: 'BoM material consumption policy',
  },
  'manufacturing.view.bomConsFlexible': {
    id: 'Flexible (Lanjut)',
    en: 'Flexible (Allow)',
  },
  'manufacturing.view.bomConsWarning': {
    id: 'Warning (Dialog Konfirmasi)',
    en: 'Warning (Confirmation Dialog)',
  },
  'manufacturing.view.bomConsStrict': {
    id: 'Strict (Blokir non-Manager)',
    en: 'Strict (Block non-Manager)',
  },
  'manufacturing.view.bomTypeLabel': { id: 'Tipe BoM', en: 'BoM Type' },
  'manufacturing.view.bomSubVendorAria': {
    id: 'Vendor Subkontrak',
    en: 'Subcontract Vendor',
  },
  'manufacturing.view.bomSelectVendor': { id: '— Pilih Vendor —', en: '— Select Vendor —' },
  'manufacturing.view.bomSubFlowTitle': {
    id: 'Alur Subkontrak (PO Subkontrak → Resupply Komponen → Terima Produk Jadi)',
    en: 'Subcontract Flow (Subcontract PO → Resupply Components → Receive Finished Goods)',
  },
  'manufacturing.view.bomVendorNotSet': { id: 'Belum dipilih', en: 'Not selected' },
  'manufacturing.view.bomCostPerUnitPlaceholder': {
    id: 'Biaya/unit',
    en: 'Cost/unit',
  },
  'manufacturing.view.bomCreateSubPoBtn': {
    id: '+ Buat PO Subkontrak',
    en: '+ Create Subcontract PO',
  },
  'manufacturing.view.bomResupplyBtn': {
    id: 'Kirim Komponen (Resupply)',
    en: 'Send Components (Resupply)',
  },
  'manufacturing.view.bomReceiveFgBtn': {
    id: 'Terima Produk Jadi',
    en: 'Receive Finished Goods',
  },
  'manufacturing.view.bomCompSectionTitle': {
    id: 'Komposisi Bahan (dengan Allowance / Susut)',
    en: 'Material Composition (with Allowance / Shrinkage)',
  },
  'manufacturing.view.bomSupplySource': {
    id: 'Sumber Penyediaan',
    en: 'Supply Source',
  },
  'manufacturing.view.bomAltGroup': { id: 'Grup Alternatif', en: 'Alternative Group' },
  'manufacturing.view.bomDosageAmount': { id: 'Takaran', en: 'Amount' },
  'manufacturing.view.bomAllowancePct': { id: 'Allowance (%)', en: 'Allowance (%)' },
  'manufacturing.view.bomFactoryCost': {
    id: 'Biaya Bahan Pabrik',
    en: 'Factory Material Cost',
  },
  'manufacturing.view.bomSourceTrading': {
    id: 'Stok Milik Trading',
    en: 'Trading-Owned Stock',
  },
  'manufacturing.view.bomAltPlaceholder': {
    id: 'mis. GRP-PEMANIS',
    en: 'e.g. GRP-SWEETENER',
  },
  'manufacturing.view.bomCostClientZero': {
    id: 'Rp 0 (Milik Klien)',
    en: 'Rp 0 (Client Owned)',
  },
  'manufacturing.view.bomCostTradingZero': {
    id: 'Rp 0 (Milik Trading)',
    en: 'Rp 0 (Trading Owned)',
  },
  'manufacturing.view.bomRoutingTitle': {
    id: 'Operasi Routing (Workcenter & Durasi Work Order)',
    en: 'Routing Operations (Workcenter & Work Order Duration)',
  },
  'manufacturing.view.bomRoutingDesc': {
    id: 'Otomatis menjadi daftar Work Order saat MO dikonfirmasi (urut sesuai sequence).',
    en: 'Automatically becomes the Work Order list when an MO is confirmed (ordered by sequence).',
  },
  'manufacturing.view.bomFillDefaultRouting': {
    id: '+ Isi Routing Standar CPOBAB',
    en: '+ Fill Default CPOBAB Routing',
  },
  'manufacturing.view.bomEditRouting': { id: 'Edit Routing', en: 'Edit Routing' },
  'manufacturing.view.bomSaveRouting': {
    id: 'Simpan Routing BoM',
    en: 'Save BoM Routing',
  },
  'manufacturing.view.bomOpOperation': { id: 'Operasi', en: 'Operation' },
  'manufacturing.view.bomOpExpectedDur': {
    id: 'Durasi Ekspektasi',
    en: 'Expected Duration',
  },
  'manufacturing.view.bomMinutes': { id: '{n} menit', en: '{n} min' },
  'manufacturing.view.bomRoutingEmpty': {
    id: 'Belum ada operasi routing pada BoM ini. Klik "Edit Routing" atau "Isi Routing Standar CPOBAB".',
    en: 'No routing operations on this BoM yet. Click "Edit Routing" or "Fill Default CPOBAB Routing".',
  },
  'manufacturing.view.bomRoutingTotal': {
    id: 'Total Durasi Routing',
    en: 'Total Routing Duration',
  },
  'manufacturing.view.bomOpSeqTitle': { id: 'Urutan', en: 'Sequence' },
  'manufacturing.view.bomOpNamePlaceholder': {
    id: 'Nama operasi...',
    en: 'Operation name...',
  },
  'manufacturing.view.bomSelectWc': {
    id: 'Pilih Workcenter...',
    en: 'Select Workcenter...',
  },
  'manufacturing.view.bomMinutesLabel': { id: 'Menit', en: 'Minutes' },
  'manufacturing.view.bomDurTitle': {
    id: 'Durasi ekspektasi (menit)',
    en: 'Expected duration (minutes)',
  },
  'manufacturing.view.bomDeleteOpTitle': { id: 'Hapus operasi', en: 'Delete operation' },
  'manufacturing.view.bomAddRoutingOp': {
    id: 'Tambah Operasi Routing',
    en: 'Add Routing Operation',
  },
  'manufacturing.view.bomByproductTitle': {
    id: 'Byproduct (Produk Sampingan)',
    en: 'By-products',
  },
  'manufacturing.view.bomByproductDesc': {
    id: 'Otomatis masuk stok WH-SHI/FG saat MO selesai (total cost share maks 100%).',
    en: 'Automatically added to WH-SHI/FG stock when MO completes (max 100% total cost share).',
  },
  'manufacturing.view.bomEditByproduct': { id: 'Edit Byproduct', en: 'Edit By-products' },
  'manufacturing.view.bomErrCostShare': {
    id: 'Total cost_share_pct ({pct}%) tidak boleh melebihi 100%.',
    en: 'Total cost_share_pct ({pct}%) cannot exceed 100%.',
  },
  'manufacturing.view.bomSaveByproduct': { id: 'Simpan Byproduct', en: 'Save By-products' },
  'manufacturing.view.bomByproductCol': { id: 'Produk Sampingan', en: 'By-product' },
  'manufacturing.view.bomByproductQtyBatch': { id: 'Qty / Batch', en: 'Qty / Batch' },
  'manufacturing.view.bomByproductEmpty': {
    id: 'Belum ada byproduct pada BoM ini.',
    en: 'No by-products on this BoM yet.',
  },
  'manufacturing.view.bomAddByproduct': { id: 'Tambah Byproduct', en: 'Add By-product' },
  'manufacturing.view.bomLogTitle': { id: 'Log Perubahan BoM', en: 'BoM Change Log' },
  'manufacturing.view.bomLogTime': { id: 'Waktu', en: 'Time' },
  'manufacturing.view.bomLogUser': { id: 'Pengubah', en: 'Changed By' },
  'manufacturing.view.bomLogField': { id: 'Field', en: 'Field' },
  'manufacturing.view.bomLogOld': { id: 'Nilai Lama', en: 'Old Value' },
  'manufacturing.view.bomLogNew': { id: 'Nilai Baru', en: 'New Value' },
  'manufacturing.view.bomLogEmpty': {
    id: 'Belum ada catatan perubahan BoM.',
    en: 'No BoM change logs yet.',
  },
  'manufacturing.view.prodColName': {
    id: 'Nama Produk / Bahan',
    en: 'Product / Material Name',
  },
  'manufacturing.view.prodColOwnership': { id: 'Kepemilikan', en: 'Ownership' },
  'manufacturing.view.repFilterTitle': { id: 'Filter Laporan MO', en: 'MO Report Filters' },
  'manufacturing.view.repFilterAll': { id: 'Semua ({n})', en: 'All ({n})' },
  'manufacturing.view.repFilterLate': {
    id: 'Terlambat / Late ({n})',
    en: 'Late ({n})',
  },
  'manufacturing.view.repFilterReady': {
    id: 'Material Tersedia ({n})',
    en: 'Materials Ready ({n})',
  },
  'manufacturing.view.repFilterShort': {
    id: 'Kurang Bahan ({n})',
    en: 'Material Shortage ({n})',
  },
  'manufacturing.view.repKpiFiltered': { id: 'MO Terfilter', en: 'Filtered MOs' },
  'manufacturing.view.repKpiDone': {
    id: 'Batch Selesai Produksi',
    en: 'Completed Production Batches',
  },
  'manufacturing.view.repKpiLate': { id: 'Terlambat (Late)', en: 'Late' },
  'manufacturing.view.repYieldTitle': {
    id: 'Hitungan Yield per BoM',
    en: 'Yield Calculation per BoM',
  },
  'manufacturing.view.repYieldFormula': {
    id: '(Total Aktual / Total Rencana) × 100%',
    en: '(Total Actual / Total Planned) × 100%',
  },
  'manufacturing.view.repColMoDoneTotal': {
    id: 'MO (Selesai/Total)',
    en: 'MO (Done/Total)',
  },
  'manufacturing.view.repColPlanned': { id: 'Rencana', en: 'Planned' },
  'manufacturing.view.repColActual': { id: 'Aktual', en: 'Actual' },
  'manufacturing.view.repEmpty': {
    id: 'Tidak ada data MO pada filter ini.',
    en: 'No MO data matches this filter.',
  },
  'manufacturing.view.repListTitle': { id: 'Daftar MO ({n})', en: 'MO List ({n})' },
  'manufacturing.view.repColMoNo': { id: 'No. MO', en: 'MO No.' },
  'manufacturing.view.repColSchedule': { id: 'Jadwal', en: 'Schedule' },
  'manufacturing.view.repColTarget': { id: 'Target', en: 'Target' },
  'manufacturing.view.repColMatStatus': { id: 'Status Bahan', en: 'Material Status' },
  'manufacturing.view.repColStage': { id: 'Tahap', en: 'Stage' },
  'manufacturing.view.expModuleLabel': {
    id: 'Manufacturing Order',
    en: 'Manufacturing Order',
  },
  'manufacturing.view.expSheetName': {
    id: 'Manufacturing Orders',
    en: 'Manufacturing Orders',
  },
  // Manufacturing Order Detail View (Pass 1 & Pass 2)
  'manufacturing.detail.pipeDraft': { id: 'Draft', en: 'Draft' },
  'manufacturing.detail.pipeConfirmed': { id: 'Confirmed', en: 'Confirmed' },
  'manufacturing.detail.pipeProgress': { id: 'In Progress', en: 'In Progress' },
  'manufacturing.detail.pipeToClose': { id: 'To Close', en: 'To Close' },
  'manufacturing.detail.pipeDone': { id: 'Done', en: 'Done' },
  'manufacturing.detail.pipeCancelled': { id: 'Dibatalkan', en: 'Cancelled' },
  'manufacturing.detail.pipeTitle': {
    id: 'State Odoo: {state} · Rincian Stage: {stage}',
    en: 'Odoo State: {state} · Stage Detail: {stage}',
  },
  'manufacturing.detail.timeJustNow': { id: 'baru saja', en: 'just now' },
  'manufacturing.detail.timeMinutesAgo': { id: '{n} menit lalu', en: '{n} min ago' },
  'manufacturing.detail.timeHoursAgo': { id: '{n} jam lalu', en: '{n} hr ago' },
  'manufacturing.detail.timeOneDayAgo': { id: '1 hari lalu', en: '1 day ago' },
  'manufacturing.detail.timeDaysAgo': { id: '{n} hari lalu', en: '{n} days ago' },
  'manufacturing.detail.dateGroupHistory': { id: 'Riwayat', en: 'History' },
  'manufacturing.detail.dateGroupToday': { id: 'Hari Ini (Today)', en: 'Today' },
  'manufacturing.detail.dateGroupYesterday': { id: 'Kemarin (Yesterday)', en: 'Yesterday' },
  'manufacturing.detail.kindPick': { id: 'Pick Komponen', en: 'Component Pick' },
  'manufacturing.detail.kindGr': { id: 'Penerimaan PO (IN)', en: 'PO Receipt (IN)' },
  'manufacturing.detail.kindPo': { id: 'PO Bahan MO', en: 'MO Material PO' },
  'manufacturing.detail.kindPr': { id: 'PR Shortage', en: 'Shortage PR' },
  'manufacturing.detail.kindFg': { id: 'Transfer FG (SFP)', en: 'FG Transfer (SFP)' },
  'manufacturing.detail.kindReturn': { id: 'Retur Material', en: 'Material Return' },
  'manufacturing.detail.kindCmr': { id: 'Titipan Klien', en: 'Client Consigned' },
  'manufacturing.detail.locVendors': { id: 'Partners/Vendors', en: 'Partners/Vendors' },
  'manufacturing.detail.locClientMaterial': { id: 'Klien Maklon', en: 'Contract Client' },
  'manufacturing.detail.locClientOwned': { id: '{code}/Titipan Klien', en: '{code}/Client Stock' },
  'manufacturing.detail.locTradingOwned': { id: '{code}/Milik Trading', en: '{code}/Trading Stock' },
  'manufacturing.detail.locProcurement': { id: 'Pengadaan ({co})', en: 'Procurement ({co})' },
  'manufacturing.detail.contactProductionTeam': { id: 'Tim Produksi', en: 'Production Team' },
  'manufacturing.detail.contactWarehouseRm': { id: 'Gudang RM', en: 'RM Warehouse' },
  'manufacturing.detail.contactPurchasing': { id: 'Purchasing', en: 'Purchasing' },
  'manufacturing.detail.contactPpic': { id: 'PPIC', en: 'PPIC' },
  'manufacturing.detail.contactWarehouseFg': { id: 'Gudang FG', en: 'FG Warehouse' },
  'manufacturing.detail.contactProduction': { id: 'Produksi', en: 'Production' },
  'manufacturing.detail.contactYou': { id: 'Anda', en: 'You' },
  'manufacturing.detail.contactActiveUser': { id: 'User Aktif', en: 'Active User' },
  'manufacturing.detail.contactPpicProd': { id: 'PPIC & Produksi', en: 'PPIC & Production' },
  'manufacturing.detail.contactErpSystem': { id: 'Sistem ERP', en: 'ERP System' },
  'manufacturing.detail.contactWhAndProd': { id: 'Gudang & Produksi', en: 'Warehouse & Production' },
  'manufacturing.detail.contactProdOperator': { id: 'Operator Produksi', en: 'Production Operator' },
  'manufacturing.detail.waitingPo': { id: 'Menunggu PO', en: 'Waiting for PO' },
  'manufacturing.detail.compFallback': { id: 'Komponen #{id}', en: 'Component #{id}' },
  'manufacturing.detail.itemFallback': { id: 'Item #{id}', en: 'Item #{id}' },
  'manufacturing.detail.fgFallback': { id: 'Barang Jadi', en: 'Finished Good' },
  'manufacturing.detail.clientMatFallback': { id: 'Bahan Klien', en: 'Client Material' },
  'manufacturing.detail.prodFallback': { id: 'Produk #{id}', en: 'Product #{id}' },
  'manufacturing.detail.bomFallback': { id: 'BoM #{id}', en: 'BoM #{id}' },
  'manufacturing.detail.formulaFallback': { id: 'Formula', en: 'Formula' },
  'manufacturing.detail.wcFallback': { id: 'WC #{id}', en: 'WC #{id}' },
  'manufacturing.detail.itemCountComp': { id: '{n} Komponen', en: '{n} Components' },
  'manufacturing.detail.itemCountItems': { id: '{n} Item', en: '{n} Items' },
  'manufacturing.detail.itemCountLines': { id: '{n} Baris', en: '{n} Lines' },
  'manufacturing.detail.oneItem': { id: '1 Item', en: '1 Item' },
  'manufacturing.detail.shortageQtyLabel': { id: 'Shortage {qty} {uom}', en: 'Shortage {qty} {uom}' },
  'manufacturing.detail.lotPrefix': { id: 'Lot {lot}', en: 'Lot {lot}' },
  'manufacturing.detail.grStatusDone': { id: 'Done', en: 'Done' },
  'manufacturing.detail.grStatusRejected': { id: 'Ditolak', en: 'Rejected' },
  'manufacturing.detail.grStatusQc': { id: 'Uji QC Masuk', en: 'Incoming QC' },
  'manufacturing.detail.grStatusReady': { id: 'Ready', en: 'Ready' },
  'manufacturing.detail.poStatusDone': { id: 'Done', en: 'Done' },
  'manufacturing.detail.poStatusOrdered': { id: 'Ready (PO)', en: 'Ready (PO)' },
  'manufacturing.detail.poStatusDraftRfq': { id: 'Draft RFQ', en: 'Draft RFQ' },
  'manufacturing.detail.cmrStatusDone': { id: 'Done', en: 'Done' },
  'manufacturing.detail.cmrStatusQc': { id: 'Uji QC', en: 'QC Check' },
  'manufacturing.detail.cmrStatusWaiting': { id: 'Menunggu Klien', en: 'Waiting for Client' },
  'manufacturing.detail.condScrap': { id: 'Scrap / Rusak', en: 'Scrap / Damaged' },
  'manufacturing.detail.condGood': { id: 'Baik', en: 'Good' },
  'manufacturing.detail.prFromTo': { id: 'Req: {req} | Avail: {avail}', en: 'Req: {req} | Avail: {avail}' },
  'manufacturing.detail.prShortageLine': { id: 'Shortage: {qty} {uom}', en: 'Shortage: {qty} {uom}' },
  'manufacturing.detail.compDone': { id: 'Terkonsumsi Lengkap', en: 'Fully Consumed' },
  'manufacturing.detail.compCancelled': { id: 'Reservasi Dilepas', en: 'Reservation Released' },
  'manufacturing.detail.compNotAvailable': {
    id: 'Not Available / Stok Kurang',
    en: 'Not Available / Shortage',
  },
  'manufacturing.detail.compReady': { id: 'Tersedia / Alokasi', en: 'Available / Reserved' },
  'manufacturing.detail.compWaitingCheck': { id: 'Menunggu Pengecekan', en: 'Waiting Check' },
  'manufacturing.detail.stepStartProd': {
    id: 'Mulai Produksi (Timbang & Ekstraksi)',
    en: 'Start Production (Weighing & Extraction)',
  },
  'manufacturing.detail.stepNextFilling': {
    id: 'Lanjut Filling & Pengemasan',
    en: 'Proceed to Filling & Packaging',
  },
  'manufacturing.detail.stepStartBlockedTitle': {
    id: 'Pastikan picking komponen dari Gudang sudah diterima oleh Produksi',
    en: 'Ensure component picking from Warehouse has been received by Production',
  },
  'manufacturing.detail.stepStartTitle': {
    id: 'Mulai proses produksi (Timbang & Ekstraksi)',
    en: 'Start production process (Weighing & Extraction)',
  },
  'manufacturing.detail.tlPickSummary': {
    id: 'Picking Komponen {num}: {status}',
    en: 'Component Picking {num}: {status}',
  },
  'manufacturing.detail.tlOutputSummary': {
    id: 'Output Aktual Lot {lot}: {qty} {uom} (Yield {yield}%)',
    en: 'Actual Output Lot {lot}: {qty} {uom} (Yield {yield}%)',
  },
  'manufacturing.detail.tlFgSummary': {
    id: 'Transfer FG {num} ke {loc}: {status}',
    en: 'FG Transfer {num} to {loc}: {status}',
  },
  'manufacturing.detail.tlRetSummary': {
    id: 'Retur Material {num}: {status}',
    en: 'Material Return {num}: {status}',
  },
  'manufacturing.detail.tlCreatedSummary': {
    id: 'Manufacturing Order {num} dibuat ({stage})',
    en: 'Manufacturing Order {num} created ({stage})',
  },
  'manufacturing.detail.badgeInternalNote': { id: 'Catatan Internal', en: 'Internal Note' },
  'manufacturing.detail.badgeMessage': { id: 'Pesan', en: 'Message' },
  'manufacturing.detail.errLotRequired': {
    id: 'Nomor Lot wajib diisi secara manual.',
    en: 'Lot Number must be entered manually.',
  },
  'manufacturing.detail.errLotRequiredConfirm': {
    id: 'Nomor Lot wajib diisi secara manual sebelum mengonfirmasi MO.',
    en: 'Lot Number must be entered manually before confirming the MO.',
  },
  'manufacturing.detail.errExpFormat': {
    id: 'Format tanggal kedaluwarsa harus YYYY-MM-DD.',
    en: 'Expiry date format must be YYYY-MM-DD.',
  },
  'manufacturing.detail.errExpAfterProd': {
    id: 'Tanggal kedaluwarsa ({exp}) untuk lot {lot} harus lebih besar dari tanggal produksi ({prod}).',
    en: 'Expiry date ({exp}) for lot {lot} must be later than the production date ({prod}).',
  },
  'manufacturing.detail.errExpRequiredForLot': {
    id: 'Tanggal kedaluwarsa wajib diisi untuk lot {lot}',
    en: 'Expiry date is required for lot {lot}',
  },
  'manufacturing.detail.warnLotDiffProdPrefix': {
    id: 'Nomor lot ',
    en: 'Lot number ',
  },
  'manufacturing.detail.warnLotDiffProdMid': {
    id: ' sudah dipakai produk berbeda pada ',
    en: ' is already used by a different product on ',
  },
  'manufacturing.detail.warnLotSameProdPrefix': {
    id: 'Peringatan: Lot ',
    en: 'Warning: Lot ',
  },
  'manufacturing.detail.warnLotSameProdBody': {
    id: ' sudah digunakan oleh {count} MO lain untuk produk yang sama ({mos}).',
    en: ' is already used by {count} other MO(s) for the same product ({mos}).',
  },
  'manufacturing.detail.warnLotSameProdShort': {
    id: ' sudah digunakan oleh MO lain untuk produk yang sama ({mos}).',
    en: ' is already used by another MO for the same product ({mos}).',
  },
  'manufacturing.detail.warnExpUnder6m': {
    id: 'Peringatan: Tanggal kedaluwarsa kurang dari 6 bulan dari hari ini.',
    en: 'Warning: Expiry date is less than 6 months from today.',
  },
  'manufacturing.detail.warnExpUnder6mShort': {
    id: 'ED < 6 bulan',
    en: 'ED < 6 months',
  },
  'manufacturing.detail.woStatusReady': { id: 'Siap', en: 'Ready' },
  'manufacturing.detail.woStatusDone': { id: 'Selesai', en: 'Done' },
  'manufacturing.detail.woStatusCancelled': { id: 'Dibatalkan', en: 'Cancelled' },
  'manufacturing.detail.woStatusProgress': { id: 'Berjalan', en: 'In Progress' },
  'manufacturing.detail.woStatusPendingBlocker': {
    id: 'Menunggu: {blocker}',
    en: 'Waiting: {blocker}',
  },
  'manufacturing.detail.woStatusPendingPrev': {
    id: 'Menunggu WO Sebelumnya',
    en: 'Waiting Previous WO',
  },
  'manufacturing.detail.bcBackListTitle': {
    id: 'Kembali ke daftar Manufacturing Orders',
    en: 'Back to Manufacturing Orders list',
  },
  'manufacturing.detail.bcBackDetailTitle': {
    id: 'Kembali ke Detail {num}',
    en: 'Back to {num} Details',
  },
  'manufacturing.detail.bcRoot': { id: 'Manufacturing Orders', en: 'Manufacturing Orders' },
  'manufacturing.detail.bcTransfers': { id: 'Transfers', en: 'Transfers' },
  'manufacturing.detail.bcBackorders': { id: 'Backorders', en: 'Backorders' },
  'manufacturing.detail.bcSyncedTitle': {
    id: 'Data tersinkronisasi dengan server ERP',
    en: 'Data synced with ERP server',
  },
  'manufacturing.detail.bcBackToMo': { id: 'Kembali ke MO', en: 'Back to MO' },
  'manufacturing.detail.bcOpenInSales': {
    id: 'Buka di Modul Penjualan',
    en: 'Open in Sales Module',
  },
  'manufacturing.detail.bcPickBreadcrumbRoot': {
    id: 'Manufacturing Orders / {num} / Transfers',
    en: 'Manufacturing Orders / {num} / Transfers',
  },
  'manufacturing.detail.trCreatePick': {
    id: 'Buat Pick Komponen',
    en: 'Create Component Pick',
  },
  'manufacturing.detail.trOpenWhQueue': {
    id: 'Buka Antrean Gudang (Filter MO)',
    en: 'Open Warehouse Queue (MO Filter)',
  },
  'manufacturing.detail.trPrShortageBtn': {
    id: 'Ada PR Shortage ({n}) → Replenishment',
    en: 'Shortage PR ({n}) → Replenishment',
  },
  'manufacturing.detail.trSearchPlaceholder': {
    id: 'Cari transfer, referensi, komponen di {num}...',
    en: 'Search transfers, references, components in {num}...',
  },
  'manufacturing.detail.trFilterAll': { id: 'Semua Jenis ({n})', en: 'All Types ({n})' },
  'manufacturing.detail.trFilterPick': { id: 'Pick Komponen ({n})', en: 'Component Pick ({n})' },
  'manufacturing.detail.trFilterPr': { id: 'PR Shortage ({n})', en: 'Shortage PR ({n})' },
  'manufacturing.detail.trFilterPoGr': {
    id: 'PO / Penerimaan IN ({n})',
    en: 'PO / Receipt IN ({n})',
  },
  'manufacturing.detail.trFilterFg': { id: 'Transfer FG ({n})', en: 'FG Transfer ({n})' },
  'manufacturing.detail.trFilterRet': { id: 'Retur Material ({n})', en: 'Material Return ({n})' },
  'manufacturing.detail.trFilterCmr': { id: 'Titipan Klien ({n})', en: 'Client Consigned ({n})' },
  'manufacturing.detail.trGroupNone': { id: 'Group By: Tidak Ada', en: 'Group By: None' },
  'manufacturing.detail.trGroupType': { id: 'Group By: Jenis Dokumen', en: 'Group By: Document Type' },
  'manufacturing.detail.trGroupStatus': { id: 'Group By: Status', en: 'Group By: Status' },
  'manufacturing.detail.trColRef': { id: 'Referensi', en: 'Reference' },
  'manufacturing.detail.trColFrom': { id: 'Dari', en: 'From' },
  'manufacturing.detail.trColTo': { id: 'Ke', en: 'To' },
  'manufacturing.detail.trColContact': { id: 'Kontak', en: 'Contact' },
  'manufacturing.detail.trColVendors': { id: 'Vendor', en: 'Vendors' },
  'manufacturing.detail.trColSchedDate': { id: 'Tanggal Jadwal', en: 'Scheduled Date' },
  'manufacturing.detail.trColSourceDoc': { id: 'Dokumen Sumber', en: 'Source Document' },
  'manufacturing.detail.trColCompany': { id: 'Perusahaan', en: 'Company' },
  'manufacturing.detail.trColStatus': { id: 'Status', en: 'Status' },
  'manufacturing.detail.trColMenuTitle': {
    id: 'Atur kolom tabel Transfers',
    en: 'Configure Transfers table columns',
  },
  'manufacturing.detail.trEmptyPrefix': {
    id: 'Belum ada dokumen transfer / pemenuhan bahan untuk MO',
    en: 'No transfer / material fulfillment documents yet for MO',
  },
  'manufacturing.detail.trOpenTransfer': { id: 'Buka Transfer', en: 'Open Transfer' },
  'manufacturing.detail.trReceiveInProd': {
    id: 'Terima di Produksi',
    en: 'Receive in Production',
  },
  'manufacturing.detail.trLineHeader': {
    id: 'Rincian Item {ref} ({n} baris)',
    en: 'Item Details {ref} ({n} lines)',
  },
  'manufacturing.detail.trOpenInternalForm': {
    id: 'Buka Form Internal Transfer →',
    en: 'Open Internal Transfer Form →',
  },
  'manufacturing.detail.trConfirming': { id: 'Mengonfirmasi...', en: 'Confirming...' },
  'manufacturing.detail.trConfirmReceiveProd': {
    id: 'Konfirmasi Terima Bahan di Produksi',
    en: 'Confirm Material Receipt in Production',
  },
  'manufacturing.detail.trOpenLinkedPo': { id: 'Buka PO Terkait →', en: 'Open Linked PO →' },
  'manufacturing.detail.trNoExtraLines': {
    id: 'Tidak ada rincian item baris tambahan.',
    en: 'No additional line item details.',
  },
  'manufacturing.detail.trSubColProduct': { id: 'Produk / Komponen', en: 'Product / Component' },
  'manufacturing.detail.trSubColLot': { id: 'Lot / Batch', en: 'Lot / Batch' },
  'manufacturing.detail.trSubColRoute': { id: 'Rute / Keterangan', en: 'Route / Notes' },
  'manufacturing.detail.trSubColQty': { id: 'Kuantitas', en: 'Quantity' },
  'manufacturing.detail.boParentLabel': {
    id: 'MO Induk (Asal Backorder)',
    en: 'Parent MO (Backorder Source)',
  },
  'manufacturing.detail.boParentMeta': {
    id: '{num} • Hasil {produced} / {target} {uom}',
    en: '{num} • Produced {produced} / {target} {uom}',
  },
  'manufacturing.detail.boOpenParent': { id: 'Buka MO Induk', en: 'Open Parent MO' },
  'manufacturing.detail.boListTitle': {
    id: 'Daftar MO Backorder Turunan dari {num} ({n})',
    en: 'Child Backorder MOs from {num} ({n})',
  },
  'manufacturing.detail.boColNo': { id: 'No. MO Backorder', en: 'Backorder MO No.' },
  'manufacturing.detail.boColTargetQty': { id: 'Target Qty', en: 'Target Qty' },
  'manufacturing.detail.boColProduced': { id: 'Dihasilkan', en: 'Produced' },
  'manufacturing.detail.boColSchedule': { id: 'Jadwal', en: 'Schedule' },
  'manufacturing.detail.boColMatStatus': { id: 'Status Bahan', en: 'Material Status' },
  'manufacturing.detail.boColStage': { id: 'Tahap', en: 'Stage' },
  'manufacturing.detail.boColAction': { id: 'Aksi', en: 'Actions' },
  'manufacturing.detail.boEmpty': {
    id: 'Belum ada MO Backorder yang dibuat dari {num}.',
    en: 'No Backorder MOs have been created from {num}.',
  },
  'manufacturing.detail.boOpenMo': { id: 'Buka MO', en: 'Open MO' },
  'manufacturing.detail.btnConfirmPlan': { id: 'Confirm / Plan', en: 'Confirm / Plan' },
  'manufacturing.detail.btnConfirmPlanTitle': {
    id: 'Konfirmasi jadwal & pindah ke tahap Confirmed',
    en: 'Confirm schedule & move to Confirmed stage',
  },
  'manufacturing.detail.btnCancelling': { id: 'Membatalkan...', en: 'Cancelling...' },
  'manufacturing.detail.btnCancel': { id: 'Batal', en: 'Cancel' },
  'manufacturing.detail.btnCheckAvail': { id: 'Check Availability', en: 'Check Availability' },
  'manufacturing.detail.btnChecking': { id: 'Memeriksa...', en: 'Checking...' },
  'manufacturing.detail.btnChangeSchedule': { id: 'Ubah Jadwal', en: 'Reschedule' },
  'manufacturing.detail.btnPrShortageTitle': {
    id: 'Lihat & proses PR Shortage di Inventory → Replenishment',
    en: 'View & process Shortage PR in Inventory → Replenishment',
  },
  'manufacturing.detail.btnPrShortage': {
    id: 'Ada PR Shortage{count} → Replenishment',
    en: 'Shortage PR{count} → Replenishment',
  },
  'manufacturing.detail.btnCreatePicking': {
    id: 'Buat Picking Komponen',
    en: 'Create Component Picking',
  },
  'manufacturing.detail.btnStartProd': { id: 'Mulai Produksi', en: 'Start Production' },
  'manufacturing.detail.btnValidate': { id: 'Validate', en: 'Validate' },
  'manufacturing.detail.btnValidateTitle': {
    id: 'Validasi selesai MO oleh Leader/PPIC (tampilkan konfirmasi jika ada komponen shortage)',
    en: 'Validate MO completion by Leader/PPIC (shows confirmation if components are short)',
  },
  'manufacturing.detail.btnValidateProgressTitle': {
    id: 'Validasi hasil produksi & konsumsi aktual MO (Leader/PPIC)',
    en: 'Validate production output & actual MO consumption (Leader/PPIC)',
  },
  'manufacturing.detail.btnRecordOutput': { id: 'Catat Output', en: 'Record Output' },
  'manufacturing.detail.btnScrap': { id: 'Scrap', en: 'Scrap' },
  'manufacturing.detail.btnChangeQty': { id: 'Ubah qty produksi', en: 'Change qty to produce' },
  'manufacturing.detail.btnSplitMo': { id: 'Pecah Produksi', en: 'Split MO' },
  'manufacturing.detail.btnResetDraft': { id: 'Kembali ke Draft', en: 'Reset to Draft' },
  'manufacturing.detail.btnResetDraftDisabledTitle': {
    id: 'MO sudah memiliki konsumsi/output/picking sehingga tidak dapat dikembalikan ke Draft',
    en: 'MO already has consumption/output/picking and cannot be reset to Draft',
  },
  'manufacturing.detail.btnResetDraftTitle': {
    id: 'Kembalikan MO ke status Draft',
    en: 'Reset MO back to Draft status',
  },
  'manufacturing.detail.badgeStockOwner': { id: 'Pemilik Stok: {co}', en: 'Stock Owner: {co}' },
  'manufacturing.detail.badgeConsumption': { id: 'Konsumsi: {mode}', en: 'Consumption: {mode}' },
  'manufacturing.detail.badgeSplit': { id: 'Split #{seq}', en: 'Split #{seq}' },
  'manufacturing.detail.badgeBackorderFrom': {
    id: 'Backorder dari {num}',
    en: 'Backorder of {num}',
  },
  'manufacturing.detail.statAllocation': { id: 'Allocation', en: 'Allocation' },
  'manufacturing.detail.statSales': { id: 'Penjualan', en: 'Sales' },
  'manufacturing.detail.statSalesTitle': {
    id: 'Buka detail {num} di dalam menu Manufacturing',
    en: 'Open {num} details inside Manufacturing menu',
  },
  'manufacturing.detail.statSalesEmptyTitle': {
    id: 'Tidak ada Sales Order terhubung',
    en: 'No linked Sales Order',
  },
  'manufacturing.detail.statMoSource': { id: 'Sumber MO', en: 'MO Sources' },
  'manufacturing.detail.statBackorders': { id: 'Backorders', en: 'Backorders' },
  'manufacturing.detail.statBackordersTitle': {
    id: 'Lihat MO Backorder terkait ({n} backorder turunan)',
    en: 'View related Backorder MOs ({n} child backorders)',
  },
  'manufacturing.detail.statTransfers': { id: 'Transfers', en: 'Transfers' },
  'manufacturing.detail.statTransfersTitle': {
    id: 'Tampilkan seluruh dokumen Transfers milik MO ini (tetap di menu Manufacturing)',
    en: 'Show all Transfer documents for this MO (stays in Manufacturing menu)',
  },
  'manufacturing.detail.starRemove': { id: 'Hapus dari favorit', en: 'Remove from favorites' },
  'manufacturing.detail.starAdd': { id: 'Tandai sebagai prioritas', en: 'Mark as priority' },
  'manufacturing.detail.metaProduct': { id: 'Produk', en: 'Product' },
  'manufacturing.detail.metaProductTitle': {
    id: 'Lihat ringkasan detail produk di dalam MO',
    en: 'View product summary inside MO',
  },
  'manufacturing.detail.metaBom': { id: 'Bill of Material (BoM)', en: 'Bill of Material (BoM)' },
  'manufacturing.detail.metaQty': { id: 'Kuantitas', en: 'Quantity' },
  'manufacturing.detail.metaQtyAria': {
    id: 'Kuantitas diproses (Quantity)',
    en: 'Quantity being processed',
  },
  'manufacturing.detail.metaResetTitle': {
    id: 'Hitung ulang semua Consumed mengikuti rasio BoM dari Quantity',
    en: 'Recalculate all Consumed values following the BoM ratio from Quantity',
  },
  'manufacturing.detail.metaYield': { id: 'Yield {pct}%', en: 'Yield {pct}%' },
  'manufacturing.detail.metaToProduce': { id: 'To Produce', en: 'To Produce' },
  'manufacturing.detail.metaOperators': { id: 'Operator Terlibat', en: 'Operators Involved' },
  'manufacturing.detail.metaOperatorsVal': {
    id: '{ops} Operator ({reps} Laporan)',
    en: '{ops} Operator(s) ({reps} Report(s))',
  },
  'manufacturing.detail.metaResponsible': { id: 'Penanggung Jawab', en: 'Responsible' },
  'manufacturing.detail.metaLotNo': { id: 'Nomor Lot', en: 'Lot Number' },
  'manufacturing.detail.metaLotPlaceholder': {
    id: 'Ketik manual nomor lot',
    en: 'Enter lot number manually',
  },
  'manufacturing.detail.metaExpDate': { id: 'Tanggal Kedaluwarsa', en: 'Expiry Date' },
  'manufacturing.detail.metaSaveLotEd': { id: 'Simpan Lot & ED', en: 'Save Lot & ED' },
  'manufacturing.detail.metaCreatedAt': { id: 'Tanggal Dibuat', en: 'Created On' },
  'manufacturing.detail.metaSchedDate': { id: 'Tanggal Jadwal', en: 'Scheduled Date' },
  'manufacturing.detail.metaSchedAlertAria': {
    id: 'Jadwal terdampak keterlambatan atau kekurangan bahan',
    en: 'Schedule impacted by delay or material shortage',
  },
  'manufacturing.detail.metaEditSchedTitle': {
    id: 'Ubah Tanggal Jadwal',
    en: 'Edit Scheduled Date',
  },
  'manufacturing.detail.metaEstFinish': { id: 'Estimasi Selesai', en: 'Estimated Finish' },
  'manufacturing.detail.metaCompletedAt': { id: 'Tanggal Selesai', en: 'Completed On' },
  'manufacturing.detail.metaCompStatus': { id: 'Status Komponen', en: 'Component Status' },
  'manufacturing.detail.metaCompany': { id: 'Perusahaan', en: 'Company' },
  'manufacturing.detail.metaAccessOwner': { id: 'Pemilik Akses', en: 'Access Owner' },
  'manufacturing.detail.tabComponents': { id: 'Komponen (Components)', en: 'Components' },
  'manufacturing.detail.tabWorkOrders': {
    id: 'Work Orders (Rute Kerja)',
    en: 'Work Orders',
  },
  'manufacturing.detail.tabMisc': { id: 'Lain-lain (Miscellaneous)', en: 'Miscellaneous' },
  'manufacturing.detail.compColProduct': { id: 'Produk', en: 'Product' },
  'manufacturing.detail.compColFromLoc': { id: 'Dari Lokasi', en: 'From Location' },
  'manufacturing.detail.compColTarget': { id: 'Target Konsumsi', en: 'To Consume' },
  'manufacturing.detail.compColUom': { id: 'Satuan', en: 'Unit' },
  'manufacturing.detail.compColReserved': { id: 'Dicadangkan (Reserved)', en: 'Reserved' },
  'manufacturing.detail.compColConsumed': { id: 'Terpakai (Consumed)', en: 'Consumed' },
  'manufacturing.detail.compColStockStatus': { id: 'Status Stok', en: 'Stock Status' },
  'manufacturing.detail.compEmpty': {
    id: 'Belum ada baris komponen terdaftar pada MO ini.',
    en: 'No component lines registered on this MO yet.',
  },
  'manufacturing.detail.compDetailTitle': {
    id: 'Lihat ringkasan detail komponen di dalam MO',
    en: 'View component summary inside MO',
  },
  'manufacturing.detail.compManualChangedTitle': {
    id: 'Diubah manual per baris',
    en: 'Manually edited per line',
  },
  'manufacturing.detail.compConsumedAria': {
    id: 'Terpakai untuk {name}',
    en: 'Consumed for {name}',
  },
  'manufacturing.detail.compStReady': { id: 'Tersedia / Alokasi', en: 'Available / Reserved' },
  'manufacturing.detail.compStPicked': { id: 'Sudah Dipick', en: 'Picked' },
  'manufacturing.detail.compStConsumed': { id: 'Terkonsumsi', en: 'Consumed' },
  'manufacturing.detail.compStShortagePr': { id: 'Kurang Stok', en: 'Shortage' },
  'manufacturing.detail.compStShortagePo': { id: 'Menunggu PO', en: 'Waiting PO' },
  'manufacturing.detail.compStShortageClient': {
    id: 'Menunggu Bahan Klien',
    en: 'Waiting Client Material',
  },
  'manufacturing.detail.compStCancelled': { id: 'Dibatalkan', en: 'Cancelled' },
  'manufacturing.detail.compAddLine': { id: 'Add a line', en: 'Add a line' },
  'manufacturing.detail.compAddTitle': {
    id: 'Tambah Komponen Manual / Opsional Khusus MO Ini (Tidak Mengubah Master BoM)',
    en: 'Add Manual / Optional Component for This MO Only (Does Not Modify Master BoM)',
  },
  'manufacturing.detail.compAddProduct': { id: 'Produk Komponen', en: 'Component Product' },
  'manufacturing.detail.compAddTargetQty': { id: 'Target Qty', en: 'Target Qty' },
  'manufacturing.detail.compAddConsumed': { id: 'Consumed', en: 'Consumed' },
  'manufacturing.detail.compAddSaveToMo': { id: 'Simpan ke MO', en: 'Save to MO' },
  'manufacturing.detail.woAllDoneBannerTitle': {
    id: 'Seluruh Work Order Selesai.',
    en: 'All Work Orders Completed.',
  },
  'manufacturing.detail.woAllDoneBannerDesc': {
    id: 'Lanjutkan batch ke tahap Lolos QC sebelum Leader memvalidasi selesai MO.',
    en: 'Move batch to QC Passed before the Leader validates MO completion.',
  },
  'manufacturing.detail.woPassQcBtn': {
    id: 'Lolos QC (Siap Validasi)',
    en: 'QC Passed (Ready to Validate)',
  },
  'manufacturing.detail.woColSeq': { id: 'Seq', en: 'Seq' },
  'manufacturing.detail.woColOp': { id: 'Operation', en: 'Operation' },
  'manufacturing.detail.woColWc': { id: 'Work Center', en: 'Work Center' },
  'manufacturing.detail.woColProduct': { id: 'Product', en: 'Product' },
  'manufacturing.detail.woColRemQty': { id: 'Remaining Quantity', en: 'Remaining Quantity' },
  'manufacturing.detail.woColSchedStart': { id: 'Scheduled Start', en: 'Scheduled Start' },
  'manufacturing.detail.woColSo': { id: 'Sale order', en: 'Sales Order' },
  'manufacturing.detail.woColCustomer': { id: 'Customer', en: 'Customer' },
  'manufacturing.detail.woColExpDur': { id: 'Expected Duration', en: 'Expected Duration' },
  'manufacturing.detail.woColRealDur': { id: 'Real Duration', en: 'Real Duration' },
  'manufacturing.detail.woColStatus': { id: 'Status', en: 'Status' },
  'manufacturing.detail.woColAction': { id: 'Aksi', en: 'Actions' },
  'manufacturing.detail.woEmptyDraft': {
    id: 'Work Order akan dibuat otomatis dari Operasi Routing BoM saat MO dikonfirmasi (Confirm / Plan).',
    en: 'Work Orders will be generated automatically from BoM Routing Operations when the MO is confirmed (Confirm / Plan).',
  },
  'manufacturing.detail.woEmptyActive': {
    id: 'Belum ada Work Order untuk MO ini. Tambahkan operasi routing di BoM atau klik "Add a line" di bawah.',
    en: 'No Work Orders for this MO yet. Add routing operations in the BoM or click "Add a line" below.',
  },
  'manufacturing.detail.woStartWaitBlocker': {
    id: 'Menunggu {name} selesai',
    en: 'Waiting for {name} to finish',
  },
  'manufacturing.detail.woStartWaitPrev': {
    id: 'Menunggu Work Order sebelumnya selesai',
    en: 'Waiting for previous Work Order to finish',
  },
  'manufacturing.detail.woStartConfirmFirst': {
    id: 'Konfirmasi jadwal MO terlebih dahulu',
    en: 'Confirm the MO schedule first',
  },
  'manufacturing.detail.woStartTitle': { id: 'Mulai Work Order', en: 'Start Work Order' },
  'manufacturing.detail.woBtnStart': { id: 'Start', en: 'Start' },
  'manufacturing.detail.woPauseTitle': {
    id: 'Pause Work Order & simpan durasi sementara',
    en: 'Pause Work Order & save elapsed duration',
  },
  'manufacturing.detail.woBtnPause': { id: 'Pause', en: 'Pause' },
  'manufacturing.detail.woDoneTitle': {
    id: 'Selesaikan Work Order & buka Work Order berikutnya',
    en: 'Finish Work Order & unlock next Work Order',
  },
  'manufacturing.detail.woBtnDone': { id: 'Done', en: 'Done' },
  'manufacturing.detail.woAddOpPlaceholder': {
    id: 'Contoh: Sortir Sekunder / QC Visual',
    en: 'Example: Secondary Sorting / Visual QC',
  },
  'manufacturing.detail.woAddWcPlaceholder': {
    id: 'Pilih Workcenter...',
    en: 'Select Workcenter...',
  },
  'manufacturing.detail.woAddExpMin': { id: 'Expected (Menit)', en: 'Expected (Min)' },
  'manufacturing.detail.woAddSaveLine': { id: 'Simpan Baris', en: 'Save Line' },
  'manufacturing.detail.woTotalDurLabel': {
    id: 'Total Durasi Work Orders',
    en: 'Total Work Order Duration',
  },
  'manufacturing.detail.outCardTitle': {
    id: 'Catat Output Produksi Aktual & Validasi Selesai MO (Leader)',
    en: 'Record Actual Production Output & Validate MO Completion (Leader)',
  },
  'manufacturing.detail.outCurrentStage': { id: 'Stage saat ini:', en: 'Current stage:' },
  'manufacturing.detail.outActualQty': { id: 'Qty Aktual', en: 'Actual Qty' },
  'manufacturing.detail.outReject': { id: 'Reject', en: 'Reject' },
  'manufacturing.detail.outWaste': { id: 'Waste / Susut', en: 'Waste / Loss' },
  'manufacturing.detail.outNotesPlaceholder': {
    id: 'Catatan produksi / deviasi batch...',
    en: 'Production notes / batch deviation...',
  },
  'manufacturing.detail.outEstYield': { id: 'Estimasi Yield:', en: 'Estimated Yield:' },
  'manufacturing.detail.outReportBtn': {
    id: 'Laporkan Output Operator',
    en: 'Report Operator Output',
  },
  'manufacturing.detail.outLeaderValidateBtn': {
    id: 'Leader Validasi Selesai MO → FG Staging',
    en: 'Leader Validate MO Done → FG Staging',
  },
  'manufacturing.detail.outValidating': { id: 'Memvalidasi...', en: 'Validating...' },
  'manufacturing.detail.outHistoryTitle': {
    id: 'Riwayat Output Produksi ({n})',
    en: 'Production Output History ({n})',
  },
  'manufacturing.detail.outHistColLot': { id: 'Lot', en: 'Lot' },
  'manufacturing.detail.outHistColActual': { id: 'Aktual', en: 'Actual' },
  'manufacturing.detail.outHistColReject': { id: 'Reject', en: 'Reject' },
  'manufacturing.detail.outHistColWaste': { id: 'Waste', en: 'Waste' },
  'manufacturing.detail.outHistColYield': { id: 'Yield', en: 'Yield' },
  'manufacturing.detail.outHistColStatus': { id: 'Status', en: 'Status' },
  'manufacturing.detail.outStatusValidated': {
    id: 'Tervalidasi Leader',
    en: 'Leader Validated',
  },
  'manufacturing.detail.outStatusReported': { id: 'Dilaporkan', en: 'Reported' },
  'manufacturing.detail.fgCardTitle': {
    id: 'Serah Terima Barang Jadi (WH-SHI/FG-Production → WH-SHI/FG)',
    en: 'Finished Goods Handover (WH-SHI/FG-Production → WH-SHI/FG)',
  },
  'manufacturing.detail.fgStagingBadge': {
    id: 'Staging FG Produksi → Menunggu Terima Gudang FG',
    en: 'FG Production Staging → Waiting FG Warehouse Receipt',
  },
  'manufacturing.detail.fgReceiveInInv': {
    id: 'Terima FG di Modul Inventaris →',
    en: 'Receive FG in Inventory Module →',
  },
  'manufacturing.detail.fgLotLabel': { id: 'Lot', en: 'Lot' },
  'manufacturing.detail.fgQtyTransferLabel': { id: 'Qty Transfer:', en: 'Transfer Qty:' },
  'manufacturing.detail.fgLocLabel': { id: 'Lokasi:', en: 'Location:' },
  'manufacturing.detail.retCardTitle': {
    id: 'Retur Sisa Material & Scrap ke Gudang ({n})',
    en: 'Return Leftover Material & Scrap to Warehouse ({n})',
  },
  'manufacturing.detail.retCloseForm': { id: 'Tutup Form Retur', en: 'Close Return Form' },
  'manufacturing.detail.retOpenForm': {
    id: '+ Ajukan Retur / Scrap',
    en: '+ Request Return / Scrap',
  },
  'manufacturing.detail.retCompLabel': {
    id: 'Komponen Sisa / Limbah',
    en: 'Leftover / Scrap Component',
  },
  'manufacturing.detail.retPickedLabel': { id: 'Picked:', en: 'Picked:' },
  'manufacturing.detail.retQtyLabel': { id: 'Qty Retur', en: 'Return Qty' },
  'manufacturing.detail.retCondLabel': { id: 'Kondisi', en: 'Condition' },
  'manufacturing.detail.retCondGood': {
    id: 'Baik (WH-SHI/RM)',
    en: 'Good (WH-SHI/RM)',
  },
  'manufacturing.detail.retCondDamaged': {
    id: 'Rusak / Scrap (WH-SHI/Scrap)',
    en: 'Damaged / Scrap (WH-SHI/Scrap)',
  },
  'manufacturing.detail.retSubmitBtn': { id: 'Kirim Retur', en: 'Submit Return' },
  'manufacturing.detail.retDefaultNote': {
    id: 'Retur sisa produksi',
    en: 'Production leftover return',
  },
  'manufacturing.detail.miscOpType': { id: 'Operation Type', en: 'Operation Type' },
  'manufacturing.detail.miscOpTypeVal': {
    id: '{co}: Manufacturing',
    en: '{co}: Manufacturing',
  },
  'manufacturing.detail.miscCompLoc': { id: 'Components Location', en: 'Components Location' },
  'manufacturing.detail.miscFgLoc': {
    id: 'Finished Products Location',
    en: 'Finished Products Location',
  },
  'manufacturing.detail.miscSo': { id: 'Sale order', en: 'Sales Order' },
  'manufacturing.detail.miscCustomer': { id: 'Customer', en: 'Customer' },
  'manufacturing.detail.miscCommitmentDate': { id: 'Commitment Date', en: 'Commitment Date' },
  'manufacturing.detail.miscCustRef': { id: 'Customer Reference', en: 'Customer Reference' },
  'manufacturing.detail.miscSource': { id: 'Source', en: 'Source' },
  'manufacturing.detail.miscDeadline': { id: 'Deadline', en: 'Deadline' },
  'manufacturing.detail.miscCompEta': { id: 'Component ETA', en: 'Component ETA' },
  'manufacturing.detail.miscTraceTitle': {
    id: 'Traceability & Snapshot Produksi',
    en: 'Traceability & Production Snapshot',
  },
  'manufacturing.detail.miscBomSnapshot': { id: 'BoM Snapshot', en: 'BoM Snapshot' },
  'manufacturing.detail.miscBasis': {
    id: '{ver} (Basis {size})',
    en: '{ver} (Basis {size})',
  },
  'manufacturing.detail.miscPpicNotes': { id: 'Catatan PPIC', en: 'PPIC Notes' },
  'manufacturing.detail.miscQcLabel': {
    id: 'Catatan Uji QC / CPOBAB',
    en: 'QC / CPOBAB Test Notes',
  },
  'manufacturing.detail.miscQcPlaceholder': {
    id: 'Catat hasil uji IPC, homogenitas, pH, organoleptik, atau standar CPOBAB...',
    en: 'Record IPC results, homogeneity, pH, organoleptic tests, or CPOBAB standards...',
  },
  'manufacturing.detail.chatHeader': {
    id: 'Riwayat Aktivitas & Catatan',
    en: 'Activity History & Notes',
  },
  'manufacturing.detail.chatSendMsg': { id: 'Kirim Pesan', en: 'Send Message' },
  'manufacturing.detail.chatLogNote': { id: 'Log Catatan', en: 'Log Note' },
  'manufacturing.detail.chatPlaceholderNote': {
    id: 'Tulis catatan internal di sini...',
    en: 'Write an internal note here...',
  },
  'manufacturing.detail.chatPlaceholderMsg': {
    id: 'Tulis pesan atau catatan internal di sini...',
    en: 'Write a message or internal note here...',
  },
  'manufacturing.detail.chatSendTitle': { id: 'Kirim', en: 'Send' },
  'manufacturing.detail.prdAria': {
    id: 'Detail Produk {name}',
    en: 'Product Details {name}',
  },
  'manufacturing.detail.prdCatFg': { id: 'Produk Jadi (FG)', en: 'Finished Good (FG)' },
  'manufacturing.detail.prdCatRaw': { id: 'Bahan Baku', en: 'Raw Material' },
  'manufacturing.detail.prdCatPkg': { id: 'Kemasan', en: 'Packaging' },
  'manufacturing.detail.prdMoContext': { id: 'Konteks MO: {num}', en: 'MO Context: {num}' },
  'manufacturing.detail.prdCloseTitle': { id: 'Tutup detail produk', en: 'Close product details' },
  'manufacturing.detail.prdGeneralTitle': {
    id: 'Informasi Ringkas Produk',
    en: 'Product Summary',
  },
  'manufacturing.detail.prdSkuLabel': { id: 'Kode / SKU', en: 'Code / SKU' },
  'manufacturing.detail.prdUomLabel': { id: 'Satuan (UoM)', en: 'Unit (UoM)' },
  'manufacturing.detail.prdTypeLabel': { id: 'Tipe Produk', en: 'Product Type' },
  'manufacturing.detail.prdTypeService': { id: 'Jasa (Service)', en: 'Service' },
  'manufacturing.detail.prdTypeCombo': { id: 'Paket (Combo)', en: 'Combo' },
  'manufacturing.detail.prdTypeGoods': {
    id: 'Barang (Storable Goods)',
    en: 'Storable Goods',
  },
  'manufacturing.detail.prdOwnershipLabel': { id: 'Kepemilikan', en: 'Ownership' },
  'manufacturing.detail.prdOwnClient': { id: 'Titipan Klien', en: 'Client Consigned' },
  'manufacturing.detail.prdOwnTrading': { id: 'Milik Trading', en: 'Trading Owned' },
  'manufacturing.detail.prdOwnFactory': { id: 'Stok Pabrik', en: 'Factory Stock' },
  'manufacturing.detail.prdBarcode': { id: 'Barcode', en: 'Barcode' },
  'manufacturing.detail.prdLotTracking': { id: 'Pelacakan Lot', en: 'Lot Tracking' },
  'manufacturing.detail.prdLotRequired': {
    id: 'Wajib Lot / Batch',
    en: 'Lot / Batch Required',
  },
  'manufacturing.detail.prdLotStandard': { id: 'Standar', en: 'Standard' },
  'manufacturing.detail.prdUsageIn': {
    id: 'Pemakaian pada {num}',
    en: 'Usage on {num}',
  },
  'manufacturing.detail.prdUsedNeeded': { id: 'Dibutuhkan', en: 'Required' },
  'manufacturing.detail.prdUsedReserved': { id: 'Reserved', en: 'Reserved' },
  'manufacturing.detail.prdUsedConsumed': { id: 'Consumed', en: 'Consumed' },
  'manufacturing.detail.prdStockAvailTitle': {
    id: 'Ketersediaan Stok',
    en: 'Stock Availability',
  },
  'manufacturing.detail.prdMinStock': {
    id: 'Min. Stok: {qty} {uom}',
    en: 'Min. Stock: {qty} {uom}',
  },
  'manufacturing.detail.prdOnHand': { id: 'On Hand', en: 'On Hand' },
  'manufacturing.detail.prdReserved': { id: 'Reserved', en: 'Reserved' },
  'manufacturing.detail.prdAvailable': { id: 'Tersedia', en: 'Available' },
  'manufacturing.detail.prdColLot': { id: 'Lot', en: 'Lot' },
  'manufacturing.detail.prdColLoc': { id: 'Lokasi', en: 'Location' },
  'manufacturing.detail.prdColOnHand': { id: 'On Hand', en: 'On Hand' },
  'manufacturing.detail.prdColReserved': { id: 'Reserved', en: 'Reserved' },
  'manufacturing.detail.prdNoActiveLots': {
    id: 'Belum ada lot stok aktif untuk produk ini pada scope perusahaan aktif.',
    en: 'No active stock lots for this product in the active company scope.',
  },
  'manufacturing.detail.prdOwnBomsTitle': {
    id: 'Bill of Materials ({n})',
    en: 'Bill of Materials ({n})',
  },
  'manufacturing.detail.prdUsedInBomsTitle': {
    id: 'Dipakai pada Bill of Materials ({n})',
    en: 'Used in Bill of Materials ({n})',
  },
  'manufacturing.detail.prdUsedByMo': { id: 'Dipakai MO Ini', en: 'Used by This MO' },
  'manufacturing.detail.prdBomMeta': {
    id: 'Basis Batch: {size} {uom} · {dosage} · {lines} Komponen',
    en: 'Batch Basis: {size} {uom} · {dosage} · {lines} Components',
  },
  'manufacturing.detail.prdPerBatch': {
    id: '{qty} {uom} / batch',
    en: '{qty} {uom} / batch',
  },
  'manufacturing.detail.prdFooterHint': {
    id: 'Menutup panel mengembalikan ke form {num}.',
    en: 'Closing this panel returns to the {num} form.',
  },
  'manufacturing.detail.shAria': {
    id: 'Konfirmasi Penyelesaian MO Dengan Shortage',
    en: 'Confirm MO Completion With Shortage',
  },
  'manufacturing.detail.shTitle': {
    id: 'Peringatan Shortage / Komponen Belum Dipick',
    en: 'Shortage Warning / Unpicked Components',
  },
  'manufacturing.detail.shBodyPrefix': { id: 'Masih terdapat ', en: 'There are still ' },
  'manufacturing.detail.shBodyCount': { id: '{n} komponen', en: '{n} component(s)' },
  'manufacturing.detail.shBodyMid': { id: ' pada ', en: ' on ' },
  'manufacturing.detail.shBodySuffix': {
    id: ' yang berstatus shortage atau belum selesai dipicking dari gudang:',
    en: ' with shortage status or incomplete picking from the warehouse:',
  },
  'manufacturing.detail.shColComp': { id: 'Komponen', en: 'Component' },
  'manufacturing.detail.shColTarget': { id: 'Target', en: 'Target' },
  'manufacturing.detail.shColPicked': { id: 'Dipick', en: 'Picked' },
  'manufacturing.detail.shColDiff': { id: 'Selisih', en: 'Variance' },
  'manufacturing.detail.shInfoIntro': {
    id: 'Jika Anda melanjutkan Validate (Done):',
    en: 'If you continue with Validate (Done):',
  },
  'manufacturing.detail.shInfoBullet1': {
    id: 'Komponen MO akan dipotong/dikonsumsi & reservasi terbuka akan dilepas.',
    en: 'MO components will be deducted/consumed and open reservations will be released.',
  },
  'manufacturing.detail.shInfoBullet2Pre': {
    id: 'Hasil Barang Jadi masuk ke lokasi staging ',
    en: 'Finished goods move into staging location ',
  },
  'manufacturing.detail.shInfoBullet2Owner': { id: ' (milik ', en: ' (owned by ' },
  'manufacturing.detail.shInfoBullet2Mid': {
    id: ') dan menunggu konfirmasi serah terima Gudang sebelum tersedia di ',
    en: ') and await Warehouse handover confirmation before being available at ',
  },
  'manufacturing.detail.shConfirmBtn': {
    id: 'Ya, Lanjutkan Validate (Done)',
    en: 'Yes, Continue Validate (Done)',
  },
  'manufacturing.detail.boDlgAria': {
    id: 'Konfirmasi Backorder Produksi Partial',
    en: 'Confirm Partial Production Backorder',
  },
  'manufacturing.detail.boDlgTitle': {
    id: 'Buat Backorder untuk Sisa Produksi?',
    en: 'Create Backorder for Remaining Production?',
  },
  'manufacturing.detail.boDlgDescPre': {
    id: 'Hasil produksi aktual pada ',
    en: 'Actual production output on ',
  },
  'manufacturing.detail.boDlgDescPost': {
    id: ' lebih kecil dari target rencana produksi:',
    en: ' is less than the planned production target:',
  },
  'manufacturing.detail.boDlgTarget': { id: 'Target MO', en: 'MO Target' },
  'manufacturing.detail.boDlgActual': { id: 'Hasil Aktual', en: 'Actual Output' },
  'manufacturing.detail.boDlgRemaining': { id: 'Sisa Belum Jadi', en: 'Remaining' },
  'manufacturing.detail.boDlgOptATitle': {
    id: 'Opsi A — Buat Backorder:',
    en: 'Option A — Create Backorder:',
  },
  'manufacturing.detail.boDlgOptABodyPre': {
    id: 'MO ini menjadi ',
    en: 'This MO becomes ',
  },
  'manufacturing.detail.boDlgOptABodyMid': {
    id: ', dan sistem otomatis membuat MO Backorder baru untuk sisa ',
    en: ', and the system automatically creates a new Backorder MO for the remaining ',
  },
  'manufacturing.detail.boDlgOptABodyPost': {
    id: ' (terkait ke {num}).',
    en: ' (linked to {num}).',
  },
  'manufacturing.detail.boDlgOptBTitle': {
    id: 'Opsi B — Tidak, tutup MO ini saja:',
    en: 'Option B — No, close this MO only:',
  },
  'manufacturing.detail.boDlgOptBBodyPre': {
    id: 'MO ini ditutup partial pada ',
    en: 'This MO closes partially at ',
  },
  'manufacturing.detail.boDlgOptBBodyPost': {
    id: ' tanpa membuat MO baru.',
    en: ' without creating a new MO.',
  },
  'manufacturing.detail.boDlgZeroWarn': {
    id: 'Hasil aktual masih 0. Isi kuantitas hasil aktual > 0 jika ingin membuat Backorder.',
    en: 'Actual output is still 0. Enter an actual output quantity > 0 to create a Backorder.',
  },
  'manufacturing.detail.boDlgLotLabel': {
    id: 'Nomor Lot untuk MO Backorder (Opsional saat Draft, wajib manual sebelum konfirmasi)',
    en: 'Lot Number for Backorder MO (Optional in Draft, required manually before confirmation)',
  },
  'manufacturing.detail.boDlgLotPlaceholder': {
    id: 'Kosongkan untuk diisi manual nanti pada draft MO',
    en: 'Leave blank to enter manually later in draft MO',
  },
  'manufacturing.detail.boDlgSeqHint': {
    id: 'Split sequence naik otomatis ke #{seq}.',
    en: 'Split sequence increments automatically to #{seq}.',
  },
  'manufacturing.detail.boDlgCloseOnly': {
    id: 'Tidak, tutup MO ini saja',
    en: 'No, close this MO only',
  },
  'manufacturing.detail.boDlgCreateBtn': { id: 'Buat Backorder', en: 'Create Backorder' },
  'manufacturing.detail.cqAria': { id: 'Ubah qty produksi', en: 'Change qty to produce' },
  'manufacturing.detail.cqTitle': {
    id: 'Ubah qty produksi — {num}',
    en: 'Change qty to produce — {num}',
  },
  'manufacturing.detail.cqDescPre': {
    id: 'Mengubah target qty produksi akan otomatis menghitung ulang seluruh baris ',
    en: 'Changing the target production quantity will automatically recalculate all ',
  },
  'manufacturing.detail.cqDescPost': {
    id: ' mengikuti formula BoM dan mereservasi ulang lot FEFO.',
    en: ' rows according to the BoM formula and re-reserve FEFO lots.',
  },
  'manufacturing.detail.cqLabel': {
    id: 'Qty Produksi Baru ({uom})',
    en: 'New Quantity to Produce ({uom})',
  },
  'manufacturing.detail.cqSaveBtn': {
    id: 'Simpan & Hitung Ulang',
    en: 'Save & Recalculate',
  },
  'manufacturing.detail.spAria': { id: 'Pecah Produksi', en: 'Split MO' },
  'manufacturing.detail.spTitle': {
    id: 'Pecah Produksi — {num}',
    en: 'Split MO — {num}',
  },
  'manufacturing.detail.spFgLabel': { id: 'Produk Jadi', en: 'Finished Product' },
  'manufacturing.detail.spQtyLabel': { id: 'Qty Produksi', en: 'Qty to Produce' },
  'manufacturing.detail.spMaxBatch': {
    id: 'Ukuran Batch Maksimum',
    en: 'Maximum Batch Size',
  },
  'manufacturing.detail.spDivideBtn': { id: 'Bagi', en: 'Split' },
  'manufacturing.detail.spCountLabel': { id: 'Jumlah Split', en: 'Number of Splits' },
  'manufacturing.detail.spCountParts': { id: '{n} bagian', en: '{n} part(s)' },
  'manufacturing.detail.spConfirmedPre': {
    id: 'MO berstatus Confirmed: setiap baris wajib mengisi ',
    en: 'MO is Confirmed: every line must manually enter a ',
  },
  'manufacturing.detail.spConfirmedPost': {
    id: ' manual. Tanggal kedaluwarsa bersifat wajib jika diisi dan harus lebih besar dari tanggal jadwal.',
    en: '. Expiry date must be later than the scheduled date when provided.',
  },
  'manufacturing.detail.spColQty': { id: 'Qty', en: 'Qty' },
  'manufacturing.detail.spColResp': { id: 'Penanggung Jawab', en: 'Responsible' },
  'manufacturing.detail.spColSched': { id: 'Tanggal Jadwal', en: 'Scheduled Date' },
  'manufacturing.detail.spColLot': { id: 'Nomor Lot', en: 'Lot Number' },
  'manufacturing.detail.spColExp': { id: 'Tanggal Kedaluwarsa', en: 'Expiry Date' },
  'manufacturing.detail.spColAction': { id: 'Aksi', en: 'Actions' },
  'manufacturing.detail.spOriginTag': { id: '{idx} (asal)', en: '{idx} (origin)' },
  'manufacturing.detail.spRespPlaceholder': {
    id: 'Pilih / ketik nama',
    en: 'Select / type name',
  },
  'manufacturing.detail.spLotReqPlaceholder': {
    id: 'Wajib isi manual',
    en: 'Manual entry required',
  },
  'manufacturing.detail.spLotOptPlaceholder': {
    id: 'Opsional (draft)',
    en: 'Optional (draft)',
  },
  'manufacturing.detail.spDeleteRowTitle': { id: 'Hapus baris', en: 'Delete line' },
  'manufacturing.detail.spAddRow': { id: 'Tambah Baris', en: 'Add Line' },
  'manufacturing.detail.spTotalRow': { id: 'Total Baris:', en: 'Line Total:' },
  'manufacturing.detail.spTargetMo': { id: 'Target MO:', en: 'MO Target:' },
  'manufacturing.detail.spDiffLabel': {
    id: 'Sisa Selisih: {diff}',
    en: 'Remaining Diff: {diff}',
  },
  'manufacturing.detail.spSubmitBtn': { id: 'Pecah', en: 'Split' },
  'manufacturing.detail.spErrQtyPos': {
    id: 'Baris #{row}: Qty harus lebih dari 0.',
    en: 'Line #{row}: Qty must be greater than 0.',
  },
  'manufacturing.detail.spErrSchedFmt': {
    id: 'Baris #{row}: Tanggal jadwal wajib berformat YYYY-MM-DD.',
    en: 'Line #{row}: Scheduled date must use YYYY-MM-DD format.',
  },
  'manufacturing.detail.spErrLotReq': {
    id: 'Baris #{row}: Nomor Lot wajib diisi secara manual.',
    en: 'Line #{row}: Lot Number must be entered manually.',
  },
  'manufacturing.detail.spErrExpAfterSched': {
    id: 'Baris #{row}: Tanggal kedaluwarsa ({exp}) harus lebih besar dari tanggal jadwal ({sched}).',
    en: 'Line #{row}: Expiry date ({exp}) must be later than scheduled date ({sched}).',
  },
  'manufacturing.detail.spErrTotalMismatch': {
    id: 'Total qty baris ({sum}) harus sama persis dengan qty MO ({target}). Selisih: {diff}.',
    en: 'Total line qty ({sum}) must exactly match MO qty ({target}). Difference: {diff}.',
  },
  'manufacturing.detail.spErrFailed': {
    id: 'Gagal memecah Manufacturing Order.',
    en: 'Failed to split Manufacturing Order.',
  },
  'manufacturing.detail.cvAria': {
    id: 'Kontrol Konsumsi Bahan BoM',
    en: 'BoM Material Consumption Control',
  },
  'manufacturing.detail.cvTitleStrict': {
    id: 'Konsumsi Diblokir (Kebijakan BoM: Strict)',
    en: 'Consumption Blocked (BoM Policy: Strict)',
  },
  'manufacturing.detail.cvTitleWarn': {
    id: 'Peringatan Selisih Konsumsi (Kebijakan BoM: {mode})',
    en: 'Consumption Variance Warning (BoM Policy: {mode})',
  },
  'manufacturing.detail.cvDescStrict': {
    id: 'Terdapat komponen yang pemakaian aktualnya di luar batas target + allowance BoM. Kebijakan Strict memblokir penutupan MO kecuali untuk role Manager / Admin.',
    en: 'Some components have actual consumption outside the target + BoM allowance limit. Strict policy blocks closing the MO except for Manager / Admin roles.',
  },
  'manufacturing.detail.cvDescWarn': {
    id: 'Terdapat perbedaan antara pemakaian aktual (qty_consumed) dan batas target + allowance BoM. Periksa rincian berikut sebelum mengonfirmasi penutupan MO:',
    en: 'There is a variance between actual consumption (qty_consumed) and the target + BoM allowance limit. Review the details below before confirming MO closure:',
  },
  'manufacturing.detail.cvColComp': { id: 'Komponen', en: 'Component' },
  'manufacturing.detail.cvColTarget': { id: 'Target', en: 'Target' },
  'manufacturing.detail.cvColAllow': { id: 'Allowance', en: 'Allowance' },
  'manufacturing.detail.cvColMax': { id: 'Maks. Diizinkan', en: 'Max Allowed' },
  'manufacturing.detail.cvColActual': { id: 'Aktual', en: 'Actual' },
  'manufacturing.detail.cvColDiff': { id: 'Selisih', en: 'Variance' },
  'manufacturing.detail.cvConfirmBtn': {
    id: 'Konfirmasi Selisih & Tutup MO',
    en: 'Confirm Variance & Close MO',
  },
};

const MENU_LABEL_EN: Record<string, string> = {
  // Top-level group labels
  'Ringkasan Eksekutif': 'Executive Summary',
  'Laporan Operasional': 'Operational Reports',
  'Laporan Intercompany': 'Intercompany Report',
  'Audit Integritas Data': 'Data Integrity Audit',
  Order: 'Orders',
  'Untuk Difakturkan': 'To Invoice',
  Produk: 'Products',
  Laporan: 'Reporting',
  Konfigurasi: 'Configuration',
  Operasi: 'Operations',
  Workcenter: 'Workcenters',
  Pelanggan: 'Customers',
  Akuntansi: 'Accounting',
  Tinjauan: 'Review',
  Kontak: 'Contacts',
  Pengaturan: 'Settings',
  'Pengguna & Perusahaan': 'Users & Companies',
  Integrasi: 'Integrations',

  // Section headers
  'Order Penjualan': 'Sales Orders',
  Penagihan: 'Invoicing',
  'Aktivitas & Pengiriman': 'Activities & Delivery',
  'Penerimaan Supplier': 'Supplier Receipts',
  'Lab & Karantina': 'Lab & Quarantine',
  Transfer: 'Transfers',
  Penyesuaian: 'Adjustments',
  Pengadaan: 'Procurement',
  'Manajemen Gudang': 'Warehouse Management',
  Maklon: 'Maklon',
  Transaksi: 'Transactions',
  'Aset & Kewajiban': 'Assets & Liabilities',
  Menutup: 'Closing',
  Kontrol: 'Controls',
  'Stok Persediaan': 'Inventory',
  'Entri Regulasi': 'Regulatory Entries',
  Pembelian: 'Purchases',
  Penjualan: 'Sales',
  'Laporan Statement': 'Financial Statements',
  'Buku Besar': 'General Ledger',
  'Laporan Partner': 'Partner Reports',
  'Pajak & Fiskal': 'Tax & Fiscal',
  Manajemen: 'Management',

  // Dropdown items
  Penawaran: 'Quotations',
  'Tim Penjualan': 'Sales Teams',
  'Order untuk Difakturkan': 'Orders to Invoice',
  'Order untuk di-Upsell': 'Orders to Upsell',
  'Varian Produk': 'Product Variants',
  'Daftar Harga': 'Pricelists',
  'Program Diskon & Loyalitas': 'Discounts & Loyalty',
  'Produk & Bahan Baku': 'Products & Raw Materials',
  'Formula (BoM)': 'Bills of Materials (BoM)',
  'Laporan Produksi': 'Production Report',
  'Gambaran Umum Kualitas': 'Quality Overview',
  'QC Incoming & Sortir': 'Incoming QC & Sorting',
  'Titik Kontrol Kualitas': 'Quality Control Points',
  'Pemeriksaan Kualitas': 'Quality Checks',
  'Peringatan Kualitas': 'Quality Alerts',
  'Status QC Lot & Karantina': 'Lot QC & Quarantine Status',
  'Analisis Pemeriksaan': 'Check Analysis',
  'Analisis Peringatan Kualitas': 'Quality Alert Analysis',
  'Tim Kualitas': 'Quality Teams',
  'Tag Kualitas': 'Quality Tags',
  'Alasan Kegagalan': 'Failure Reasons',
  'Semua Workcenter': 'All Workcenters',
  'Timbang & Ekstraksi': 'Weighing & Extraction',
  'Filling & Kemas': 'Filling & Packaging',
  'Gambaran Umum Inventaris': 'Inventory Overview',
  Penerimaan: 'Receipts',
  Pengiriman: 'Deliveries',
  Manufaktur: 'Manufacturing',
  'Antrean Picking & Terima FG': 'Picking Queue & FG Receipt',
  'Karantina QC, Sortir & Reject': 'QC Quarantine, Sort & Reject',
  'Inventaris Fisik': 'Physical Inventory',
  Pembuangan: 'Scrap',
  Referensi: 'Lot / Serial References',
  'Pengadaan: jalankan penjadwal': 'Procurement: Run Scheduler',
  Stok: 'Stock',
  'Stok per Lokasi': 'Stock by Location',
  'Riwayat Pergerakan': 'Move History',
  'Analisis Pergerakan': 'Moves Analysis',
  'Penyesuaian Penilaian': 'Valuation Adjustments',
  Performa: 'Performance',
  Pengembalian: 'Returns',
  Gudang: 'Warehouses',
  'Tipe operasi': 'Operation Types',
  Kategori: 'Categories',
  'Kategori Produk': 'Product Categories',
  Atribut: 'Attributes',
  'Satuan Ukuran': 'Units of Measure',
  'Termin Pembayaran': 'Payment Terms',
  'Tipe Aktivitas': 'Activity Types',
  'Metode Pengiriman': 'Shipping Methods',
  'Template Penawaran': 'Quotation Templates',
  'Tatanama Barcode': 'Barcode Nomenclatures',
  'Permintaan Penawaran': 'Requests for Quotation',
  'Order Pembelian': 'Purchase Orders',
  'Titipan Bahan Klien': 'Client Consigned Materials',
  'Purchase Request (Shortage MO)': 'Purchase Requests (MO Shortage)',
  'Retur Vendor (Reject)': 'Vendor Returns (Reject)',
  'Daftar Harga Vendor': 'Vendor Pricelists',
  Faktur: 'Invoices',
  'Nota Kredit': 'Credit Notes',
  Pembayaran: 'Payments',
  Tagihan: 'Vendor Bills',
  'Entri Jurnal': 'Journal Entries',
  Aktiva: 'Assets',
  Pinjaman: 'Loans',
  Rekonsiliasi: 'Reconciliation',
  'Kunci Tanggal...': 'Lock Dates...',
  'Amankan Entri': 'Lock Entries',
  'Item Jurnal': 'Journal Items',
  'Audit Jurnal': 'Journal Audit',
  'File Kerja': 'Workpapers',
  'Ditagih Belum Diterima': 'Billed Not Received',
  'Faktur Untuk Diterbitkan': 'Invoices to Issue',
  'Difaktur Belum Dikirim': 'Invoiced Not Delivered',
  'Neraca Keuangan': 'Balance Sheet',
  'Laba dan Rugi': 'Profit & Loss',
  'Laporan Alur Kas': 'Cash Flow Statement',
  'Jadwal Depresiasi': 'Depreciation Schedule',
  'Neraca Saldo': 'Trial Balance',
  'Buku Besar Umum': 'General Ledger',
  'Buku Besar Mitra': 'Partner Ledger',
  'Laporan Pelanggan': 'Customer Report',
  'Umur Piutang': 'Aged Receivable',
  'Umur Utang Dagang': 'Aged Payable',
  'Laporan Pajak': 'Tax Report',
  'Laporan Fiskal': 'Fiscal Report',
  'Analisis Faktur': 'Invoice Analysis',
  'Analisis Arus Kas': 'Cash Flow Analysis',
  'Laporan Analitik': 'Analytic Report',
  'Analisis Pinjaman': 'Loan Analysis',
  'Bagan Akun': 'Chart of Accounts',
  Pajak: 'Taxes',
  Jurnal: 'Journals',
  'Mata Uang': 'Currencies',
  'Posisi Fiskal': 'Fiscal Positions',
  'Unit-Unit Pajak': 'Tax Units',
  'Metode Pembulatan': 'Rounding Methods',
  'Tanda Akun': 'Account Tags',
  'Laporan Akuntansi': 'Accounting Reports',
  'Grup Horizontal': 'Horizontal Groups',
  Pemeriksaan: 'Checks',
  'Kategori Fiskal': 'Fiscal Categories',
  'Model Penyusutan': 'Depreciation Models',
  'Tipe SPT': 'Tax Return Types',
  'Pengingat Faktur': 'Follow-up Levels',
  'Budget Keuangan': 'Financial Budgets',
  'Sinkronisasi Online': 'Online Synchronization',
  'Semua Kontak': 'All Contacts',
  'Klien Maklon': 'Maklon Clients',
  'Supplier Bahan': 'Material Suppliers',
  'Pengaturan Umum': 'General Settings',
  'Tampilan & Modul': 'Appearance & Modules',
  'User & Akun Tim': 'Users & Team Accounts',
  'API Eksternal & Webhook': 'External APIs & Webhooks',
  Perencanaan: 'Planning',
  'Jadwal Produksi (PPIC)': 'Production Schedule (PPIC)',
  'Workcenter & Pengaturan Produksi': 'Workcenters & Production Settings',
  'Template Cetak Dokumen': 'Document Print Templates',
};

export function translateMenuText(lang: PreferenceLanguage, text?: string): string {
  if (!text) return '';
  if (lang === 'en') {
    return MENU_LABEL_EN[text] || text;
  }
  return text;
}

export function translate(
  lang: PreferenceLanguage,
  key: string,
  fallbackOrParams?: string | Record<string, string | number>,
  paramsMaybe?: Record<string, string | number>
): string {
  const entry = ERP_I18N[key];
  let fallback: string | undefined;
  let params: Record<string, string | number> | undefined;

  if (typeof fallbackOrParams === 'string') {
    fallback = fallbackOrParams;
    params = paramsMaybe;
  } else if (fallbackOrParams && typeof fallbackOrParams === 'object') {
    params = fallbackOrParams;
  }

  let text = entry
    ? entry[lang] || entry.id
    : fallback || key.split('.').pop() || '';

  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return text;
}

export interface I18nContextValue {
  language: PreferenceLanguage;
  numberFormat: PreferenceNumberFormat;
  dateFormat: PreferenceDateFormat;
  t: (
    key: string,
    fallbackOrParams?: string | Record<string, string | number>,
    paramsMaybe?: Record<string, string | number>
  ) => string;
  tm: (label?: string) => string;
  formatNumber: typeof formatNumber;
  formatIDR: typeof formatIDR;
  formatQty: typeof formatQty;
  formatPercent: typeof formatPercent;
  formatDate: typeof formatDate;
  formatDateTime: typeof formatDateTime;
  formatTime: typeof formatTime;
  formatShortDateLabel: typeof formatShortDateLabel;
}

const I18nContext = createContext<I18nContextValue>({
  language: 'id',
  numberFormat: 'id-ID',
  dateFormat: 'DD/MM/YYYY',
  t: (key, fallbackOrParams, paramsMaybe) =>
    translate(getActiveFormattingConfig().language, key, fallbackOrParams, paramsMaybe),
  tm: (label) => translateMenuText(getActiveFormattingConfig().language, label),
  formatNumber,
  formatIDR,
  formatQty,
  formatPercent,
  formatDate,
  formatDateTime,
  formatTime,
  formatShortDateLabel,
});

export function I18nProvider({
  language,
  numberFormat,
  dateFormat,
  children,
}: {
  language: PreferenceLanguage;
  numberFormat: PreferenceNumberFormat;
  dateFormat: PreferenceDateFormat;
  children: React.ReactNode;
}) {
  const value = useMemo<I18nContextValue>(() => {
    const cfg = { language, numberFormat, dateFormat };
    return {
      language,
      numberFormat,
      dateFormat,
      t: (key, fallbackOrParams, paramsMaybe) =>
        translate(language, key, fallbackOrParams, paramsMaybe),
      tm: (label) => translateMenuText(language, label),
      formatNumber: (v, opts, override) => formatNumber(v, opts, override ?? cfg),
      formatIDR: (v, override) => formatIDR(v, override ?? cfg),
      formatQty: (v, override) => formatQty(v, override ?? cfg),
      formatPercent: (v, decimals, override) => formatPercent(v, decimals, override ?? cfg),
      formatDate: (v, override) => formatDate(v, override ?? cfg),
      formatDateTime: (v, override) => formatDateTime(v, override ?? cfg),
      formatTime: (v, override) => formatTime(v, override ?? cfg),
      formatShortDateLabel: (v, override) => formatShortDateLabel(v, override ?? cfg),
    };
  }, [language, numberFormat, dateFormat]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
