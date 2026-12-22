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
