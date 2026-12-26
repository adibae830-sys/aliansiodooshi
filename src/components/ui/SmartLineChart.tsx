import React, { useId, useMemo, useRef, useState } from 'react';
import { formatDate } from '../../lib/format';
import { useI18n } from '../../lib/i18n';

export interface SmartLineChartPoint {
  date: string;
  value: number;
}

export interface SmartLineChartProps {
  points: SmartLineChartPoint[];
  badIfUp: boolean;
  label: string;
  height?: number;
}

const VIEW_W = 320;
const PAD_X = 8;
const PAD_Y = 10;

export function SmartLineChart({
  points,
  badIfUp,
  label,
  height = 84,
}: SmartLineChartProps) {
  const { t, language } = useI18n();
  const gradientId = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const metrics = useMemo(() => {
    if (points.length === 0) {
      return null;
    }
    const values = points.map((p) => Number(p.value || 0));
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const avgVal = values.reduce((acc, v) => acc + v, 0) / values.length;
    const latestVal = values[values.length - 1];
    const firstVal = values[0];
    const delta = latestVal - firstVal;

    // Give a clean vertical range even when all values are flat
    const rawSpan = maxVal - minVal;
    const floorMin = rawSpan === 0 ? Math.max(0, minVal - 1) : Math.max(0, minVal - rawSpan * 0.14);
    const ceilMax = rawSpan === 0 ? maxVal + 1 : maxVal + rawSpan * 0.16;
    const span = Math.max(1, ceilMax - floorMin);

    const chartW = VIEW_W - PAD_X * 2;
    const chartH = Math.max(36, height - PAD_Y * 2);
    const stepX = points.length > 1 ? chartW / (points.length - 1) : 0;

    const coords = points.map((pt, idx) => {
      const val = Number(pt.value || 0);
      const x = points.length > 1 ? PAD_X + idx * stepX : VIEW_W / 2;
      const y = PAD_Y + (1 - (val - floorMin) / span) * chartH;
      return { x, y, date: pt.date, value: val };
    });

    const linePath = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(2)} ${c.y.toFixed(2)}`)
      .join(' ');
    const baseY = PAD_Y + chartH;
    const areaPath =
      coords.length > 1
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${baseY.toFixed(2)} L ${coords[0].x.toFixed(2)} ${baseY.toFixed(2)} Z`
        : '';

    const avgY = PAD_Y + (1 - (avgVal - floorMin) / span) * chartH;

    let peakIndex = 0;
    for (let i = 1; i < coords.length; i++) {
      if (coords[i].value > coords[peakIndex].value) peakIndex = i;
    }

    const lastIndex = coords.length - 1;
    const isUp = delta > 0;
    const isDown = delta < 0;
    const trendTone: 'bad' | 'good' | 'neutral' =
      delta === 0
        ? 'neutral'
        : badIfUp
          ? isUp
            ? 'bad'
            : 'good'
          : isDown
            ? 'bad'
            : 'good';

    return {
      coords,
      linePath,
      areaPath,
      avgY,
      baseY,
      avgVal,
      peakVal: maxVal,
      latestVal,
      peakIndex,
      lastIndex,
      trendTone,
      hasVariation: rawSpan > 0,
    };
  }, [points, height, badIfUp]);

  if (!metrics) {
    return null;
  }

  const strokeColor =
    metrics.trendTone === 'bad'
      ? 'var(--chart-bad)'
      : metrics.trendTone === 'good'
        ? 'var(--chart-good)'
        : 'var(--chart-primary)';
  const areaColor =
    metrics.trendTone === 'bad'
      ? 'var(--chart-bad-area)'
      : metrics.trendTone === 'good'
        ? 'var(--chart-good-area)'
        : 'var(--chart-primary-area)';

  const peakPt = metrics.coords[metrics.peakIndex];
  const lastPt = metrics.coords[metrics.lastIndex];
  const activePt =
    activeIndex !== null && activeIndex >= 0 && activeIndex < metrics.coords.length
      ? metrics.coords[activeIndex]
      : null;

  const avgDisplay = Number.isInteger(metrics.avgVal)
    ? String(metrics.avgVal)
    : metrics.avgVal.toFixed(1);

  const ariaLabel = t('inventory.overview.chartAria', {
    label,
    current: metrics.latestVal,
    peak: metrics.peakVal,
    avg: avgDisplay,
  });

  const pickIndexFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el || metrics.coords.length === 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratioX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const svgX = ratioX * VIEW_W;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < metrics.coords.length; i++) {
      const dist = Math.abs(metrics.coords[i].x - svgX);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    setActiveIndex(best);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (metrics.coords.length === 0) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveIndex((prev) => {
        if (prev === null) return metrics.lastIndex;
        return Math.max(0, prev - 1);
      });
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveIndex((prev) => {
        if (prev === null) return 0;
        return Math.min(metrics.lastIndex, prev + 1);
      });
    } else if (e.key === 'Escape') {
      setActiveIndex(null);
    }
  };

  const formatShortDate = (iso: string) =>
    formatDate(iso, {
      language,
      dateFormat: 'DD MMM YYYY',
      numberFormat: language === 'en' ? 'en-US' : 'id-ID',
    });

  // Clamp tooltip position horizontally inside the card (0%..100%)
  const tooltipPct = activePt ? (activePt.x / VIEW_W) * 100 : 0;
  const tooltipTransform =
    tooltipPct < 24
      ? 'translateX(0%)'
      : tooltipPct > 76
        ? 'translateX(-100%)'
        : 'translateX(-50%)';
  const tooltipLeft =
    tooltipPct < 24 ? '0%' : tooltipPct > 76 ? '100%' : `${tooltipPct.toFixed(1)}%`;

  return (
    <div
      ref={containerRef}
      role="img"
      tabIndex={0}
      aria-label={ariaLabel}
      onMouseMove={(e) => pickIndexFromClientX(e.clientX)}
      onMouseLeave={() => setActiveIndex(null)}
      onTouchStart={(e) => {
        if (e.touches[0]) pickIndexFromClientX(e.touches[0].clientX);
      }}
      onTouchMove={(e) => {
        if (e.touches[0]) pickIndexFromClientX(e.touches[0].clientX);
      }}
      onBlur={() => setActiveIndex(null)}
      onKeyDown={handleKeyDown}
      className="relative w-full select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--chart-primary)] rounded-sm cursor-crosshair"
      style={{ height }}
    >
      <svg
        viewBox={`0 0 ${VIEW_W} ${height}`}
        preserveAspectRatio="none"
        className="w-full h-full block overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`smart-area-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={areaColor} stopOpacity="1" />
            <stop offset="100%" stopColor={areaColor} stopOpacity="0.05" />
          </linearGradient>
        </defs>

        {/* Dashed average line */}
        <line
          x1={PAD_X}
          y1={metrics.avgY}
          x2={VIEW_W - PAD_X}
          y2={metrics.avgY}
          stroke="var(--chart-grid)"
          strokeWidth="1"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />

        {/* Thin area fill */}
        {metrics.areaPath && (
          <path d={metrics.areaPath} fill={`url(#smart-area-${gradientId})`} />
        )}

        {/* Main line */}
        {metrics.coords.length > 1 && (
          <path
            d={metrics.linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            vectorEffect="non-scaling-stroke"
            className="smart-line-stroke"
          />
        )}

        {/* Hover / keyboard vertical crosshair */}
        {activePt && (
          <line
            x1={activePt.x}
            y1={PAD_Y - 4}
            x2={activePt.x}
            y2={metrics.baseY}
            stroke="var(--chart-muted)"
            strokeWidth="1"
            strokeDasharray="2 2"
            vectorEffect="non-scaling-stroke"
          />
        )}

        {/* Peak point (warning color) when there is variation and not same as active/last */}
        {metrics.hasVariation && peakPt && (
          <circle
            cx={peakPt.x}
            cy={peakPt.y}
            r="3.5"
            fill="var(--chart-warning)"
            stroke="var(--chart-surface)"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        )}

        {/* Latest point (primary/trend color) */}
        {lastPt && (
          <circle
            cx={lastPt.x}
            cy={lastPt.y}
            r="4"
            fill={strokeColor}
            stroke="var(--chart-surface)"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        )}

        {/* Active crosshair dot */}
        {activePt && (
          <circle
            cx={activePt.x}
            cy={activePt.y}
            r="4.5"
            fill="var(--chart-surface)"
            stroke={strokeColor}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>

      {activePt && (
        <div
          className="pointer-events-none absolute -top-7 z-10 whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-mono tabular-nums shadow-sm"
          style={{
            left: tooltipLeft,
            transform: tooltipTransform,
            backgroundColor: 'var(--chart-surface)',
            borderColor: 'var(--chart-border)',
            color: 'var(--chart-text)',
          }}
        >
          {formatShortDate(activePt.date)} - {activePt.value}
        </div>
      )}
    </div>
  );
}
