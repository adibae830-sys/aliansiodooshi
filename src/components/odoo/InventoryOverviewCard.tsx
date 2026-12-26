import { useMemo } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import type {
  InventoryOverviewTrendChipResult,
  OverviewChipKey,
} from '../../lib/inventoryOverviewTrends';
import { SmartLineChart } from '../ui/SmartLineChart';

export interface InventoryOverviewChipDef {
  key: OverviewChipKey;
  label: string;
  count: number;
}

export interface InventoryOverviewCardProps {
  title: string;
  chips: InventoryOverviewChipDef[];
  selectedChipKey: OverviewChipKey;
  onSelectChip: (chipKey: OverviewChipKey) => void;
  badIfUp: boolean;
  hasLate: boolean;
  lateCount: number;
  trendsLoading: boolean;
  trendError: boolean;
  trendByChip: Partial<Record<OverviewChipKey, InventoryOverviewTrendChipResult>>;
  accentColor: string;
  onOpenQueue: (chipKey: OverviewChipKey) => void;
}

export function InventoryOverviewCard({
  title,
  chips,
  selectedChipKey,
  onSelectChip,
  badIfUp,
  hasLate,
  lateCount,
  trendsLoading,
  trendError,
  trendByChip,
  accentColor,
  onOpenQueue,
}: InventoryOverviewCardProps) {
  const { t } = useI18n();

  const activeChip =
    chips.find((c) => c.key === selectedChipKey) || chips[0];
  const activeTrend = activeChip ? trendByChip[activeChip.key] : undefined;

  const deltaMeta = useMemo(() => {
    if (!activeTrend?.available || activeTrend.points.length < 2) return null;
    const firstVal = Number(activeTrend.points[0].value || 0);
    const lastVal = Number(
      activeTrend.points[activeTrend.points.length - 1].value || 0
    );
    const delta = lastVal - firstVal;
    const isUp = delta > 0;
    const isDown = delta < 0;
    const absDelta = Math.abs(delta);
    const isBad = badIfUp ? isUp : isDown;
    const isGood = badIfUp ? isDown : isUp;

    return {
      delta,
      absDelta,
      isUp,
      isDown,
      toneClass: isBad
        ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-500/35'
        : isGood
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-500/35'
          : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
      label: isUp
        ? t('inventory.overview.trendUp', { n: absDelta })
        : isDown
          ? t('inventory.overview.trendDown', { n: absDelta })
          : t('inventory.overview.trendFlat'),
    };
  }, [activeTrend, badIfUp, t]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg p-4 flex flex-col justify-between gap-3 transition-colors">
      {/* Header: status dot + title */}
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => activeChip && onOpenQueue(activeChip.key)}
          className="inline-flex items-center gap-2 text-left group min-w-0"
        >
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              hasLate
                ? 'bg-amber-400 ring-2 ring-amber-200 dark:ring-amber-500/30'
                : 'bg-emerald-500 ring-2 ring-emerald-100 dark:ring-emerald-500/25'
            }`}
            title={
              hasLate
                ? t('inventory.overview.statusLate', { n: lateCount })
                : t('inventory.overview.statusNormal')
            }
            aria-label={
              hasLate
                ? t('inventory.overview.statusLate', { n: lateCount })
                : t('inventory.overview.statusNormal')
            }
          />
          <span className="text-sm font-semibold text-[#017E84] dark:text-teal-300 group-hover:underline truncate">
            {title}
          </span>
        </button>
      </div>

      {/* Clickable chips row */}
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label={title}>
        {chips.map((chip) => {
          const isSelected = activeChip?.key === chip.key;
          const isZero = chip.count === 0;
          return (
            <button
              key={chip.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectChip(chip.key)}
              className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors inline-flex items-center gap-1 tabular-nums ${
                isSelected
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-600 dark:text-white dark:border-teal-500'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700'
              } ${isZero && !isSelected ? 'opacity-55' : ''}`}
            >
              <span className="font-mono font-semibold">{chip.count}</span>
              <span>{chip.label}</span>
            </button>
          );
        })}
      </div>

      {/* Big figure + trend badge */}
      {activeChip && (
        <div className="flex flex-wrap items-baseline justify-between gap-2 pt-0.5">
          <div className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 leading-none">
            {activeChip.count}
          </div>
          {!trendsLoading && deltaMeta && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium tabular-nums ${deltaMeta.toneClass}`}
            >
              {deltaMeta.isUp ? (
                <ArrowUpRight className="w-3 h-3 shrink-0" />
              ) : deltaMeta.isDown ? (
                <ArrowDownRight className="w-3 h-3 shrink-0" />
              ) : (
                <Minus className="w-3 h-3 shrink-0" />
              )}
              <span>{deltaMeta.label}</span>
            </span>
          )}
        </div>
      )}

      {/* Smart line chart / skeleton / unavailable */}
      <div className="h-[88px] flex items-center justify-center pt-1">
        {trendsLoading ? (
          <div
            className="w-full h-full rounded bg-slate-100 dark:bg-slate-800 animate-pulse motion-reduce:animate-none"
            aria-label={t('inventory.overview.trendLoading')}
          />
        ) : trendError ? (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {t('inventory.overview.trendUnavailable')}
          </span>
        ) : activeTrend?.available && activeTrend.points.length > 0 ? (
          <div className="w-full pt-1">
            <SmartLineChart
              points={activeTrend.points}
              badIfUp={badIfUp}
              label={`${title} — ${activeChip?.label || ''}`}
              height={80}
            />
          </div>
        ) : (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {t('inventory.overview.trendUnavailable')}
          </span>
        )}
      </div>

      {/* Footer action button only (no item list or caption below chart) */}
      <div className="pt-1 flex justify-end">
        <button
          type="button"
          onClick={() => activeChip && onOpenQueue(activeChip.key)}
          className="px-3 py-1.5 text-xs font-semibold text-white rounded hover:opacity-90 active:scale-95 transition-all"
          style={{ backgroundColor: accentColor }}
        >
          {t('inventory.overview.openQueue')}
        </button>
      </div>
    </div>
  );
}
