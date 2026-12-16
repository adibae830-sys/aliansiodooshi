import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Globe,
  Hash,
  LayoutDashboard,
  Monitor,
  Moon,
  RotateCcw,
  Save,
  Sun,
  Table2,
  Type,
} from 'lucide-react';
import {
  PreferenceDateFormat,
  PreferenceFontFamily,
  PreferenceFontSize,
  PreferenceLandingPage,
  PreferenceLanguage,
  PreferenceNumberFormat,
  PreferenceTableDensity,
  PreferenceTheme,
  UserPreferences,
} from '../../types/erp';
import {
  getFontFamilyStack,
  getFontSizePx,
  resolveEffectiveTheme,
} from '../../lib/preferencesTheme';
import { formatDate, formatIDR, formatNumber, formatPercent, formatQty } from '../../lib/format';
import { translate } from '../../lib/i18n';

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

const FONT_FAMILY_OPTIONS: Array<{
  key: PreferenceFontFamily;
  label: string;
  sampleKey: string;
  sampleFallbackId: string;
  sampleFallbackEn: string;
}> = [
  {
    key: 'Inter',
    label: 'Inter',
    sampleKey: 'font.inter',
    sampleFallbackId: 'Modern & presisi untuk tabel ERP',
    sampleFallbackEn: 'Modern & crisp for ERP tables',
  },
  {
    key: 'Roboto',
    label: 'Roboto',
    sampleKey: 'font.roboto',
    sampleFallbackId: 'Tegas dan mudah dipindai',
    sampleFallbackEn: 'Clear and easy to scan',
  },
  {
    key: 'Poppins',
    label: 'Poppins',
    sampleKey: 'font.poppins',
    sampleFallbackId: 'Geometris & bersih',
    sampleFallbackEn: 'Geometric & clean',
  },
  {
    key: 'Arial',
    label: 'Arial',
    sampleKey: 'font.arial',
    sampleFallbackId: 'Klasik & familiar di semua sistem',
    sampleFallbackEn: 'Classic & familiar across systems',
  },
  {
    key: 'System Default',
    label: 'System Default',
    sampleKey: 'font.system',
    sampleFallbackId: 'Font bawaan sistem operasi',
    sampleFallbackEn: 'Operating system default font',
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
    savedPreferences.tableDensity,
    savedPreferences.language,
    savedPreferences.numberFormat,
    savedPreferences.dateFormat,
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
    setDraft(next);
    onPreviewChangeRef.current(next);
  };

  const hasUnsavedChanges = useMemo(() => {
    return (
      draft.theme !== savedPreferences.theme ||
      draft.fontFamily !== savedPreferences.fontFamily ||
      draft.fontSize !== savedPreferences.fontSize ||
      draft.defaultLandingPage !== savedPreferences.defaultLandingPage ||
      draft.tableDensity !== savedPreferences.tableDensity ||
      draft.language !== savedPreferences.language ||
      draft.numberFormat !== savedPreferences.numberFormat ||
      draft.dateFormat !== savedPreferences.dateFormat
    );
  }, [draft, savedPreferences]);

  const lang = draft.language === 'en' ? 'en' : 'id';
  const tt = (key: string, params?: Record<string, string | number>) =>
    translate(lang, key, params);

  const landingIsCurrentlyAvailable = availableLandingPages.some(
    (opt) => opt.key === draft.defaultLandingPage
  );

  const previewResolvedTheme = resolveEffectiveTheme(draft.theme);
  const previewIsDark = previewResolvedTheme === 'dark';
  const previewFormatCfg = {
    language: draft.language,
    numberFormat: draft.numberFormat,
    dateFormat: draft.dateFormat,
  };

  const themeOptions: Array<{
    key: PreferenceTheme;
    label: string;
    desc: string;
    icon: typeof Sun;
  }> = [
    { key: 'light', label: tt('personal.theme.light'), desc: tt('personal.theme.lightDesc'), icon: Sun },
    { key: 'dark', label: tt('personal.theme.dark'), desc: tt('personal.theme.darkDesc'), icon: Moon },
    { key: 'system', label: tt('personal.theme.system'), desc: tt('personal.theme.systemDesc'), icon: Monitor },
  ];

  const fontSizeOptions: Array<{ key: PreferenceFontSize; label: string; px: string }> = [
    { key: 'small', label: tt('personal.fontSize.small'), px: '13px' },
    { key: 'normal', label: tt('personal.fontSize.normal'), px: '14px' },
    { key: 'large', label: tt('personal.fontSize.large'), px: '16px' },
  ];

  const densityOptions: Array<{ key: PreferenceTableDensity; label: string; desc: string }> = [
    {
      key: 'compact',
      label: tt('personal.density.compact'),
      desc: tt('personal.density.compactDesc'),
    },
    {
      key: 'comfortable',
      label: tt('personal.density.comfortable'),
      desc: tt('personal.density.comfortableDesc'),
    },
  ];

  const languageOptions: Array<{ key: PreferenceLanguage; label: string; badge: string; desc: string }> = [
    {
      key: 'id',
      label: 'Bahasa Indonesia',
      badge: 'ID',
      desc: tt('personal.language.idDesc'),
    },
    {
      key: 'en',
      label: 'English',
      badge: 'EN',
      desc: tt('personal.language.enDesc'),
    },
  ];

  const numberFormatOptions: Array<{
    key: PreferenceNumberFormat;
    label: string;
    sample: string;
    desc: string;
  }> = [
    {
      key: 'id-ID',
      label: 'id-ID',
      sample: formatNumber(1234567.89, { minDecimals: 2, maxDecimals: 2 }, { numberFormat: 'id-ID' }),
      desc: tt('personal.numberFormat.idDesc'),
    },
    {
      key: 'en-US',
      label: 'en-US',
      sample: formatNumber(1234567.89, { minDecimals: 2, maxDecimals: 2 }, { numberFormat: 'en-US' }),
      desc: tt('personal.numberFormat.usDesc'),
    },
    {
      key: 'space',
      label: 'Space / ISO',
      sample: formatNumber(1234567.89, { minDecimals: 2, maxDecimals: 2 }, { numberFormat: 'space' }),
      desc: tt('personal.numberFormat.spaceDesc'),
    },
  ];

  const dateFormatOptions: Array<{
    key: PreferenceDateFormat;
    label: string;
    sample: string;
    desc: string;
  }> = [
    {
      key: 'DD/MM/YYYY',
      label: 'DD/MM/YYYY',
      sample: formatDate('2026-12-14', { dateFormat: 'DD/MM/YYYY', language: lang }),
      desc: tt('personal.dateFormat.dmyDesc'),
    },
    {
      key: 'YYYY-MM-DD',
      label: 'YYYY-MM-DD',
      sample: formatDate('2026-12-14', { dateFormat: 'YYYY-MM-DD', language: lang }),
      desc: tt('personal.dateFormat.ymdDesc'),
    },
    {
      key: 'DD MMM YYYY',
      label: 'DD MMM YYYY',
      sample: formatDate('2026-12-14', { dateFormat: 'DD MMM YYYY', language: lang }),
      desc: tt('personal.dateFormat.dmmmyDesc'),
    },
  ];

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* Header & Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">{tt('personal.title')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{tt('personal.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasUnsavedChanges && (
            <span className="px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
              {tt('personal.previewActiveBadge')}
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
            {tt('personal.resetDefault')}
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
            {saving ? tt('common.saving') : tt('personal.savePreferences')}
          </button>
        </div>
      </div>

      {/* 1. Appearance & Theme */}
      <div className="bg-white border border-slate-200 rounded p-6 space-y-4 text-xs">
        <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
          <Sun className="w-4 h-4" style={{ color: accentColor }} />
          <div>
            <h3 className="text-sm font-bold text-slate-900">{tt('personal.theme.title')}</h3>
            <p className="text-[11px] text-slate-500">{tt('personal.theme.subtitle')}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {themeOptions.map((opt) => {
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

      {/* 2. Language, Number & Date Formatting (Phase 3) */}
      <div className="bg-white border border-slate-200 rounded p-6 space-y-5 text-xs">
        <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4" style={{ color: accentColor }} />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {tt('personal.localization.title')}
              </h3>
              <p className="text-[11px] text-slate-500">
                {tt('personal.localization.subtitle')}
              </p>
            </div>
          </div>
          <span className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded px-2.5 py-1">
            {tt('personal.localization.dbSafeNote')}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Language */}
          <div className="space-y-2.5">
            <label className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" style={{ color: accentColor }} />
              {tt('personal.language.label')}
            </label>
            <div className="space-y-2">
              {languageOptions.map((opt) => {
                const active = draft.language === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => updateDraft({ language: opt.key })}
                    className={`w-full p-3 rounded border text-left transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 inline-flex items-center gap-2">
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold"
                          style={
                            active
                              ? { backgroundColor: `${accentColor}1A`, color: accentColor }
                              : { backgroundColor: '#f1f5f9', color: '#475569' }
                          }
                        >
                          {opt.badge}
                        </span>
                        {opt.label}
                      </span>
                      {active && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Number Format */}
          <div className="space-y-2.5">
            <label className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
              <Hash className="w-3.5 h-3.5" style={{ color: accentColor }} />
              {tt('personal.numberFormat.label')}
            </label>
            <div className="space-y-2">
              {numberFormatOptions.map((opt) => {
                const active = draft.numberFormat === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => updateDraft({ numberFormat: opt.key })}
                    className={`w-full p-2.5 rounded border text-left transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{opt.label}</span>
                        <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          {opt.sample}
                        </span>
                      </div>
                      {active && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date Format */}
          <div className="space-y-2.5">
            <label className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" style={{ color: accentColor }} />
              {tt('personal.dateFormat.label')}
            </label>
            <div className="space-y-2">
              {dateFormatOptions.map((opt) => {
                const active = draft.dateFormat === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => updateDraft({ dateFormat: opt.key })}
                    className={`w-full p-2.5 rounded border text-left transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{opt.label}</span>
                        <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          {opt.sample}
                        </span>
                      </div>
                      {active && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Font Family & Font Size */}
      <div className="bg-white border border-slate-200 rounded p-6 space-y-5 text-xs">
        <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
          <Type className="w-4 h-4" style={{ color: accentColor }} />
          <div>
            <h3 className="text-sm font-bold text-slate-900">{tt('personal.typography.title')}</h3>
            <p className="text-[11px] text-slate-500">{tt('personal.typography.subtitle')}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="block font-semibold text-slate-700">
              {tt('personal.fontFamily.label')}
            </label>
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
                      <div className="text-[11px] text-slate-500 font-normal">
                        {lang === 'en' ? font.sampleFallbackEn : font.sampleFallbackId}
                      </div>
                    </div>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <label className="block font-semibold text-slate-700">
              {tt('personal.fontSize.label')}
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {fontSizeOptions.map((sz) => {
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
              {tt('personal.fontSize.helper')}
            </p>
          </div>
        </div>
      </div>

      {/* 4. Default Landing Page & 5. Table Display Density */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="bg-white border border-slate-200 rounded p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
            <LayoutDashboard className="w-4 h-4" style={{ color: accentColor }} />
            <div>
              <h3 className="text-sm font-bold text-slate-900">{tt('personal.landing.title')}</h3>
              <p className="text-[11px] text-slate-500">{tt('personal.landing.subtitle')}</p>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1.5">
              {tt('personal.landing.label')}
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
                {tt('personal.landing.fallbackWarn', { page: draft.defaultLandingPage })}
              </p>
            )}
            <p className="text-[11px] text-slate-500 mt-2">{tt('personal.landing.helper')}</p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
            <Table2 className="w-4 h-4" style={{ color: accentColor }} />
            <div>
              <h3 className="text-sm font-bold text-slate-900">{tt('personal.density.title')}</h3>
              <p className="text-[11px] text-slate-500">{tt('personal.density.subtitle')}</p>
            </div>
          </div>

          <div className="space-y-2.5">
            {densityOptions.map((dens) => {
              const active = draft.tableDensity === dens.key;
              return (
                <button
                  key={dens.key}
                  type="button"
                  onClick={() => updateDraft({ tableDensity: dens.key })}
                  className={`w-full p-3.5 rounded border text-left transition-colors ${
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

      {/* Live Preview Box */}
      <div className="bg-white border border-slate-200 rounded p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{tt('personal.preview.title')}</h3>
            <p className="text-[11px] text-slate-500">{tt('personal.preview.subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
              Lang: {lang.toUpperCase()}
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
              Num: {draft.numberFormat}
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
              Date: {draft.dateFormat}
            </span>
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
              <div className="font-bold">{tt('personal.preview.cardTitle')}</div>
              <div
                className="text-xs"
                style={{ color: previewIsDark ? '#94a3b8' : '#64748b' }}
              >
                {tt('personal.preview.cardSub', {
                  lang: lang === 'en' ? 'English' : 'Indonesia',
                  num: draft.numberFormat,
                  date: draft.dateFormat,
                  density: draft.tableDensity,
                })}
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
              {tt('personal.preview.badgeStatus')}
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
                  <th className="font-semibold border-b border-slate-200">
                    {tt('personal.preview.colDoc')}
                  </th>
                  <th className="font-semibold border-b border-slate-200">
                    {tt('personal.preview.colPartner')}
                  </th>
                  <th className="font-semibold border-b border-slate-200">
                    {tt('personal.preview.colDate')}
                  </th>
                  <th className="font-semibold border-b border-slate-200 text-right">
                    {tt('personal.preview.colQty')}
                  </th>
                  <th className="font-semibold border-b border-slate-200">
                    {tt('personal.preview.colStatus')}
                  </th>
                  <th className="font-semibold border-b border-slate-200 text-right">
                    {tt('personal.preview.colAmount')}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="font-mono border-b border-slate-200">SHI/SO/2026/0012</td>
                  <td className="border-b border-slate-200">PT Sentra Herbal Internasional</td>
                  <td className="font-mono border-b border-slate-200 tabular-nums">
                    {formatDate('2026-12-14', previewFormatCfg)}
                  </td>
                  <td className="text-right font-mono border-b border-slate-200 tabular-nums">
                    {formatQty(1250.5, previewFormatCfg)}
                  </td>
                  <td className="border-b border-slate-200">{tt('personal.preview.row1Status')}</td>
                  <td className="border-b border-slate-200 text-right font-mono tabular-nums">
                    {formatIDR(45000000, previewFormatCfg)}
                  </td>
                </tr>
                <tr>
                  <td className="font-mono">TRD/INV/2026/0008</td>
                  <td>Apotek Sehat Nusantara</td>
                  <td className="font-mono tabular-nums">
                    {formatDate('2026-12-20', previewFormatCfg)}
                  </td>
                  <td className="text-right font-mono tabular-nums">
                    {formatQty(850, previewFormatCfg)}
                  </td>
                  <td>{tt('personal.preview.row2Status')}</td>
                  <td className="text-right font-mono tabular-nums">
                    {formatIDR(28500000, previewFormatCfg)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1"
            style={{ color: previewIsDark ? '#94a3b8' : '#475569' }}
          >
            <span>{tt('personal.preview.sampleCalcLabel')}</span>
            <span className="font-mono tabular-nums font-semibold">
              {formatNumber(1234567.89, { minDecimals: 2, maxDecimals: 2 }, previewFormatCfg)} ·{' '}
              {formatPercent(98.5, 1, previewFormatCfg)} · {formatIDR(1234567, previewFormatCfg)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
