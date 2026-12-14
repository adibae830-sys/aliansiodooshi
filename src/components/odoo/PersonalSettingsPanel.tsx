import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Columns,
  LayoutDashboard,
  Monitor,
  Moon,
  PanelLeft,
  PanelLeftClose,
  RotateCcw,
  Save,
  Sun,
  Table2,
  Type,
} from 'lucide-react';
import {
  PreferenceFontFamily,
  PreferenceFontSize,
  PreferenceLandingPage,
  PreferenceSidebarMode,
  PreferenceTableDensity,
  PreferenceTheme,
  UserPreferences,
} from '../../types/erp';
import {
  getFontFamilyStack,
  getFontSizePx,
  resolveEffectiveTheme,
} from '../../lib/preferencesTheme';

export interface LandingPageOption {
  key: PreferenceLandingPage;
  label: string;
}

interface PersonalSettingsPanelProps {
  savedPreferences: UserPreferences;
  availableLandingPages: LandingPageOption[];
  accentColor: string;
  saving?: boolean;
  onPreviewChange: (draft: UserPreferences | null) => void;
  onSavePreferences: (draft: UserPreferences) => Promise<void>;
  onResetPreferences: () => Promise<void>;
}

const THEME_OPTIONS: Array<{
  key: PreferenceTheme;
  label: string;
  desc: string;
  icon: typeof Sun;
}> = [
  { key: 'light', label: 'Light Mode', desc: 'Tampilan terang standar ERP', icon: Sun },
  { key: 'dark', label: 'Dark Mode', desc: 'Tampilan gelap nyaman di mata', icon: Moon },
  { key: 'system', label: 'System Default', desc: 'Ikuti tema perangkat / OS', icon: Monitor },
];

const FONT_FAMILY_OPTIONS: Array<{ key: PreferenceFontFamily; label: string; sample: string }> = [
  { key: 'Inter', label: 'Inter', sample: 'Modern & presisi untuk tabel ERP' },
  { key: 'Roboto', label: 'Roboto', sample: 'Tegas dan mudah dipindai' },
  { key: 'Poppins', label: 'Poppins', sample: 'Geometris & bersih' },
  { key: 'Arial', label: 'Arial', sample: 'Klasik & familiar di semua sistem' },
  { key: 'System Default', label: 'System Default', sample: 'Font bawaan sistem operasi' },
];

const FONT_SIZE_OPTIONS: Array<{ key: PreferenceFontSize; label: string; px: string }> = [
  { key: 'small', label: 'Small', px: '13px' },
  { key: 'normal', label: 'Normal', px: '14px' },
  { key: 'large', label: 'Large', px: '16px' },
];

const SIDEBAR_OPTIONS: Array<{
  key: PreferenceSidebarMode;
  label: string;
  desc: string;
  icon: typeof PanelLeft;
}> = [
  {
    key: 'expanded',
    label: 'Expanded',
    desc: 'Selalu terbuka lebar dengan label modul',
    icon: PanelLeft,
  },
  {
    key: 'collapsed',
    label: 'Collapsed',
    desc: 'Ringkas hanya ikon untuk ruang kerja luas',
    icon: PanelLeftClose,
  },
  {
    key: 'remember',
    label: 'Remember Last State',
    desc: 'Simpan posisi buka/tutup terakhir Anda',
    icon: Columns,
  },
];

const DENSITY_OPTIONS: Array<{
  key: PreferenceTableDensity;
  label: string;
  desc: string;
}> = [
  {
    key: 'compact',
    label: 'Compact',
    desc: 'Baris lebih padat — ideal untuk data transaksi banyak',
  },
  {
    key: 'comfortable',
    label: 'Comfortable',
    desc: 'Spasi baris lebih lega — nyaman dibaca dalam waktu lama',
  },
];

export function PersonalSettingsPanel({
  savedPreferences,
  availableLandingPages,
  accentColor,
  saving = false,
  onPreviewChange,
  onSavePreferences,
  onResetPreferences,
}: PersonalSettingsPanelProps) {
  const [draft, setDraft] = useState<UserPreferences>(savedPreferences);
  const onPreviewChangeRef = useRef(onPreviewChange);
  onPreviewChangeRef.current = onPreviewChange;

  useEffect(() => {
    setDraft(savedPreferences);
    onPreviewChangeRef.current(null);
  }, [
    savedPreferences.theme,
    savedPreferences.fontFamily,
    savedPreferences.fontSize,
    savedPreferences.defaultLandingPage,
    savedPreferences.sidebarMode,
    savedPreferences.sidebarCollapsed,
    savedPreferences.tableDensity,
  ]);

  useEffect(() => {
    return () => {
      onPreviewChangeRef.current(null);
    };
  }, []);

  const updateDraft = (patch: Partial<UserPreferences>) => {
    const next: UserPreferences = {
      ...draft,
      ...patch,
    };
    if (patch.sidebarMode === 'collapsed') {
      next.sidebarCollapsed = true;
    } else if (patch.sidebarMode === 'expanded') {
      next.sidebarCollapsed = false;
    }
    setDraft(next);
    onPreviewChangeRef.current(next);
  };

  const hasUnsavedChanges = useMemo(() => {
    return (
      draft.theme !== savedPreferences.theme ||
      draft.fontFamily !== savedPreferences.fontFamily ||
      draft.fontSize !== savedPreferences.fontSize ||
      draft.defaultLandingPage !== savedPreferences.defaultLandingPage ||
      draft.sidebarMode !== savedPreferences.sidebarMode ||
      draft.tableDensity !== savedPreferences.tableDensity
    );
  }, [draft, savedPreferences]);

  const landingIsCurrentlyAvailable = availableLandingPages.some(
    (opt) => opt.key === draft.defaultLandingPage
  );

  const previewResolvedTheme = resolveEffectiveTheme(draft.theme);
  const previewIsDark = previewResolvedTheme === 'dark';

  return (
    <div className="space-y-6">
      {/* Header & Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Personal Settings — Preferensi Antarmuka Pengguna
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pengaturan ini tersimpan khusus untuk akun Anda sendiri dan berlaku di seluruh perusahaan yang Anda akses tanpa memengaruhi pengguna lain.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasUnsavedChanges && (
            <span className="px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
              Preview Aktif (Belum Disimpan)
            </span>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              await onResetPreferences();
            }}
            className="px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Default
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              await onSavePreferences(draft);
            }}
            className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-50"
            style={{ backgroundColor: accentColor }}
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Menyimpan...' : 'Save Preferences'}
          </button>
        </div>
      </div>

      {/* 1. Appearance & Theme */}
      <div className="bg-white border border-slate-200 rounded p-6 space-y-4 text-xs">
        <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
          <Sun className="w-4 h-4" style={{ color: accentColor }} />
          <div>
            <h3 className="text-sm font-bold text-slate-900">Appearance &amp; Theme</h3>
            <p className="text-[11px] text-slate-500">
              Pilih mode warna yang langsung diterapkan ke seluruh komponen ERP tanpa reload.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = draft.theme === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => updateDraft({ theme: opt.key })}
                className={`p-3.5 rounded border text-left transition-all flex items-start gap-3 ${
                  active
                    ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900/10'
                    : 'border-slate-200 hover:border-slate-400'
                }`}
              >
                <div
                  className="w-8 h-8 rounded flex items-center justify-center shrink-0"
                  style={
                    active
                      ? { backgroundColor: `${accentColor}1A`, color: accentColor }
                      : { backgroundColor: '#f1f5f9', color: '#475569' }
                  }
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{opt.label}</span>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Font Family & 3. Font Size */}
      <div className="bg-white border border-slate-200 rounded p-6 space-y-5 text-xs">
        <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
          <Type className="w-4 h-4" style={{ color: accentColor }} />
          <div>
            <h3 className="text-sm font-bold text-slate-900">Tipografi (Font Family &amp; Font Size)</h3>
            <p className="text-[11px] text-slate-500">
              Mengatur jenis huruf dan skala ukuran teks secara konsisten pada form, menu, dan tabel.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="block font-semibold text-slate-700">Font Family</label>
            <div className="space-y-2">
              {FONT_FAMILY_OPTIONS.map((font) => {
                const active = draft.fontFamily === font.key;
                return (
                  <button
                    key={font.key}
                    type="button"
                    onClick={() => updateDraft({ fontFamily: font.key })}
                    className={`w-full px-3 py-2 rounded border text-left flex items-center justify-between gap-2 transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-50 font-semibold'
                        : 'border-slate-200 hover:border-slate-400'
                    }`}
                    style={{ fontFamily: getFontFamilyStack(font.key) }}
                  >
                    <div>
                      <div className="text-slate-900">{font.label}</div>
                      <div className="text-[11px] text-slate-500 font-normal">{font.sample}</div>
                    </div>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <label className="block font-semibold text-slate-700">Font Size (Skala Global)</label>
            <div className="grid grid-cols-3 gap-2.5">
              {FONT_SIZE_OPTIONS.map((sz) => {
                const active = draft.fontSize === sz.key;
                return (
                  <button
                    key={sz.key}
                    type="button"
                    onClick={() => updateDraft({ fontSize: sz.key })}
                    className={`px-3 py-3 rounded border text-center transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-50 font-bold'
                        : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className="text-slate-900">{sz.label}</div>
                    <div className="text-[11px] text-slate-500 font-mono mt-0.5">{sz.px}</div>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Ukuran font diterapkan ke root antarmuka (<span className="font-mono">13px / 14px / 16px</span>) sehingga tabel, formulir, kartu KPI, dan dropdown menyesuaikan secara proporsional tanpa merusak tata letak.
            </p>
          </div>
        </div>
      </div>

      {/* 4. Default Landing Page & 5. Sidebar & 6. Table Display */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        {/* Default Landing Page */}
        <div className="bg-white border border-slate-200 rounded p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
            <LayoutDashboard className="w-4 h-4" style={{ color: accentColor }} />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Dashboard &amp; Default Landing Page</h3>
              <p className="text-[11px] text-slate-500">
                Halaman awal yang otomatis dibuka saat Anda berhasil masuk ke ERP.
              </p>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1.5">
              Default Landing Page
            </label>
            <select
              value={landingIsCurrentlyAvailable ? draft.defaultLandingPage : 'home'}
              onChange={(e) =>
                updateDraft({ defaultLandingPage: e.target.value as PreferenceLandingPage })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
            >
              {availableLandingPages.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
            {!landingIsCurrentlyAvailable && (
              <p className="mt-2 px-2.5 py-1.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                Halaman awal tersimpan sebelumnya (<span className="font-mono">{draft.defaultLandingPage}</span>) tidak aktif atau tidak diizinkan pada perusahaan/role aktif ini. Sistem akan aman fallback ke Beranda saat login.
              </p>
            )}
            <p className="text-[11px] text-slate-500 mt-2">
              Daftar hanya menampilkan modul yang aktif pada perusahaan ini dan sesuai hak akses akun Anda.
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-2.5">
            <label className="block font-semibold text-slate-700">
              Table Display Density
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DENSITY_OPTIONS.map((dens) => {
                const active = draft.tableDensity === dens.key;
                return (
                  <button
                    key={dens.key}
                    type="button"
                    onClick={() => updateDraft({ tableDensity: dens.key })}
                    className={`p-3 rounded border text-left transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                        <Table2 className="w-3.5 h-3.5" style={active ? { color: accentColor } : undefined} />
                        {dens.label}
                      </span>
                      {active && <Check className="w-3.5 h-3.5" style={{ color: accentColor }} />}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">{dens.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sidebar Preferences */}
        <div className="bg-white border border-slate-200 rounded p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
            <PanelLeft className="w-4 h-4" style={{ color: accentColor }} />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Sidebar Preferences</h3>
              <p className="text-[11px] text-slate-500">
                Perilaku panel navigasi samping saat membuka modul operasional.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {SIDEBAR_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = draft.sidebarMode === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => updateDraft({ sidebarMode: opt.key })}
                  className={`w-full p-3 rounded border text-left flex items-start gap-3 transition-colors ${
                    active
                      ? 'border-slate-900 bg-slate-50'
                      : 'border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <Icon
                    className="w-4 h-4 mt-0.5 shrink-0"
                    style={active ? { color: accentColor } : undefined}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{opt.label}</span>
                      {active && <Check className="w-3.5 h-3.5" style={{ color: accentColor }} />}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Preview Box */}
      <div className="bg-white border border-slate-200 rounded p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Live Preview Panel</h3>
            <p className="text-[11px] text-slate-500">
              Pratinjau langsung tema, font, ukuran huruf, dan kerapatan baris tabel sebelum Anda menekan Save Preferences.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
              Theme: {draft.theme} ({previewResolvedTheme})
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
              Font: {draft.fontFamily} ({getFontSizePx(draft.fontSize)})
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
              Table: {draft.tableDensity}
            </span>
          </div>
        </div>

        <div
          className="rounded-lg border p-4 space-y-3 transition-colors"
          style={{
            backgroundColor: previewIsDark ? '#0f1722' : '#f8fafc',
            borderColor: previewIsDark ? '#263647' : '#e2e8f0',
            color: previewIsDark ? '#e2e8f0' : '#0f172a',
            fontFamily: getFontFamilyStack(draft.fontFamily),
            fontSize: getFontSizePx(draft.fontSize),
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-bold">Contoh Kartu &amp; Tabel Operasional ERP</div>
              <div
                className="text-xs"
                style={{ color: previewIsDark ? '#94a3b8' : '#64748b' }}
              >
                Simulasi tampilan kartu, notifikasi, form, dan tabel dengan kerapatan {draft.tableDensity}.
              </div>
            </div>
            <span
              className="px-2.5 py-1 rounded text-xs font-semibold"
              style={{
                backgroundColor: previewIsDark ? 'rgba(16,185,129,0.18)' : '#ecfdf5',
                color: previewIsDark ? '#6ee7b7' : '#065f46',
                border: `1px solid ${previewIsDark ? 'rgba(52,211,153,0.3)' : '#a7f3d0'}`,
              }}
            >
              Posted · Siap Kirim
            </span>
          </div>

          <div
            className="rounded border overflow-x-auto"
            style={{
              backgroundColor: previewIsDark ? '#131d27' : '#ffffff',
              borderColor: previewIsDark ? '#263647' : '#e2e8f0',
            }}
          >
            <table
              className={`w-full text-left border-collapse ${
                draft.tableDensity === 'comfortable'
                  ? 'preview-table-comfortable'
                  : 'preview-table-compact'
              }`}
            >
              <thead>
                <tr
                  style={{
                    backgroundColor: previewIsDark ? '#172330' : '#f1f5f9',
                    color: previewIsDark ? '#cbd5e1' : '#334155',
                  }}
                >
                  <th className="font-semibold border-b border-slate-200">No. Dokumen</th>
                  <th className="font-semibold border-b border-slate-200">Entitas / Mitra</th>
                  <th className="font-semibold border-b border-slate-200">Status</th>
                  <th className="font-semibold border-b border-slate-200 text-right">Nilai</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="font-mono border-b border-slate-200">SHI/SO/2026/0012</td>
                  <td className="border-b border-slate-200">PT Sentra Herbal Internasional</td>
                  <td className="border-b border-slate-200">Selesai Produksi</td>
                  <td className="border-b border-slate-200 text-right tabular-nums">Rp 45.000.000</td>
                </tr>
                <tr>
                  <td className="font-mono">TRD/INV/2026/0008</td>
                  <td>Apotek Sehat Nusantara</td>
                  <td>Posted</td>
                  <td className="text-right tabular-nums">Rp 28.500.000</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
