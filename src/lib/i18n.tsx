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
