import { useEffect, useMemo, useState } from 'react';
import { OrbitLoadingCompany, OrbitLoadingPill } from './OrbitLoadingPill';

export interface OrbitDemoPreset {
  id: string;
  label: string;
  company: OrbitLoadingCompany;
  subtitle: string;
}

const DEFAULT_DEMO_PRESETS: OrbitDemoPreset[] = [
  {
    id: 'shi',
    label: 'PT SHI (Maklon)',
    company: {
      code: 'SHI',
      shortName: 'PT SHI',
      legalName: 'PT. Sentra Herbal Internasional',
      companyRole: 'manufacturer_maklon',
      logoUrl: '/assets/aistudio/Logo_SHI_png_2ef5be9e.png',
      accentColor: '#2E7D32',
    },
    subtitle: 'PT. Sentra Herbal Internasional',
  },
  {
    id: 'trading',
    label: 'Entitas Trading',
    company: {
      code: 'TRD',
      shortName: 'Mitra Trading',
      legalName: 'PT. Mitra Niaga Trading',
      companyRole: 'trading',
      logoUrl: null,
      accentColor: '#017E84',
    },
    subtitle: 'PT. Mitra Niaga Trading',
  },
  {
    id: 'herbal-fallback',
    label: 'Fallback Monogram',
    company: {
      code: 'BN',
      shortName: 'Bio Natura',
      legalName: 'CV. Bio Natura Nusantara',
      companyRole: 'manufacturer_maklon',
      logoUrl: null,
      accentColor: '#059669',
    },
    subtitle: 'Sinkronisasi data...',
  },
];

interface OrbitLoadingPillDemoProps {
  /** Daftar perusahaan nyata dari workspace bila tersedia (opsional). */
  companies?: OrbitLoadingCompany[];
  /** Warna aksen aktif dari pengaturan perusahaan (opsional). */
  activeAccentColor?: string | null;
}

export function OrbitLoadingPillDemo({
  companies,
  activeAccentColor,
}: OrbitLoadingPillDemoProps) {
  const presets = useMemo<OrbitDemoPreset[]>(() => {
    const mappedReal: OrbitDemoPreset[] = (companies || [])
      .filter((c) => c && (c.shortName || c.legalName || c.code))
      .map((c, idx) => {
        const isTrading = c.companyRole === 'trading';
        const fallbackAccent = isTrading ? '#017E84' : activeAccentColor || '#2E7D32';
        return {
          id: `real-${c.code || idx}`,
          label: c.shortName || c.code || `Company ${idx + 1}`,
          company: {
            ...c,
            accentColor: c.accentColor || fallbackAccent,
          },
          subtitle: c.legalName || c.shortName || 'Sinkronisasi data...',
        };
      });

    if (mappedReal.length >= 2) return mappedReal;
    if (mappedReal.length === 1) {
      return [
        mappedReal[0],
        ...DEFAULT_DEMO_PRESETS.filter(
          (p) => (p.company.code || '').toUpperCase() !== (mappedReal[0].company.code || '').toUpperCase()
        ),
      ];
    }
    return DEFAULT_DEMO_PRESETS;
  }, [companies, activeAccentColor]);

  const [selectedId, setSelectedId] = useState<string>(presets[0]?.id || 'shi');
  const [variant, setVariant] = useState<'auto' | 'light' | 'dark'>('auto');
  const [useDeterminate, setUseDeterminate] = useState(false);
  const [progress, setProgress] = useState(64);
  const [showFloatingPreview, setShowFloatingPreview] = useState(false);

  const selected =
    presets.find((p) => p.id === selectedId) || presets[0] || DEFAULT_DEMO_PRESETS[0];

  useEffect(() => {
    if (!showFloatingPreview) return;
    const timer = window.setTimeout(() => setShowFloatingPreview(false), 3200);
    return () => window.clearTimeout(timer);
  }, [showFloatingPreview]);

  return (
    <div className="bg-white border border-slate-200 rounded p-6 space-y-5 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Preview Indikator Loading (Logo Orbit Swoosh Pulse)
          </h3>
          <p className="text-slate-500 mt-0.5">
            Uji tampilan kapsul floating saat memproses permintaan beserta pergantian logo, fallback monogram, dan warna aksen tiap perusahaan.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowFloatingPreview(true)}
          className="px-3 py-1.5 rounded font-semibold text-white shrink-0 transition-opacity hover:opacity-90"
          style={{ backgroundColor: selected.company.accentColor || '#2E7D32' }}
        >
          Uji Floating (3 detik)
        </button>
      </div>

      {/* Stage preview */}
      <div
        className={`relative rounded-lg border p-8 flex items-center justify-center overflow-hidden transition-colors ${
          variant === 'dark'
            ? 'bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 border-slate-700'
            : 'bg-gradient-to-br from-emerald-50/60 via-slate-50 to-teal-50/50 border-slate-200/80'
        }`}
      >
        <OrbitLoadingPill
          company={selected.company}
          subtitle={selected.subtitle}
          variant={variant}
          positioning="inline"
          progress={useDeterminate ? progress : null}
        />
      </div>

      {/* Live Company Switcher & Variant Controls */}
      <div className="flex flex-col gap-3 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-600 mr-1">
              Ganti Company:
            </span>
            {presets.map((preset) => {
              const active = preset.id === selected.id;
              const chipAccent = preset.company.accentColor || '#2E7D32';
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSelectedId(preset.id)}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'text-white border-transparent shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                  style={active ? { backgroundColor: chipAccent } : undefined}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: active ? '#ffffff' : chipAccent }}
                  />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['auto', 'light', 'dark'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setVariant(mode)}
                className={`px-2.5 py-1 rounded border text-[11px] font-medium capitalize transition-colors ${
                  variant === mode
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {mode === 'auto' ? 'Auto' : mode === 'light' ? 'Light Glass' : 'Dark Glass'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={useDeterminate}
              onChange={(e) => setUseDeterminate(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Progress terukur (determinate)</span>
          </label>
          {useDeterminate && (
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={100}
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
                className="w-32 accent-emerald-600"
              />
              <span className="font-mono text-[11px] text-slate-700 w-9 tabular-nums">
                {progress}%
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Actual floating top-center demo overlay */}
      <OrbitLoadingPill
        visible={showFloatingPreview}
        company={selected.company}
        subtitle={selected.subtitle}
        variant={variant}
        positioning="fixed"
        progress={useDeterminate ? progress : null}
      />
    </div>
  );
}
