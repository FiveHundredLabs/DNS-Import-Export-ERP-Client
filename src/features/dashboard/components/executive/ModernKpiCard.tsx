import React, { useId, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Info,
  LucideIcon,
} from 'lucide-react';
import { cn } from '../../../../utils/cn';
import type { KpiDelta } from '../../../../api/dashboards/dashboards.types';

export type ModernKpiTheme = 'indigo' | 'amber' | 'coral' | 'rose' | 'emerald' | 'teal';
export type ModernSparklineVariant = 'area' | 'bars' | 'softArea' | 'dottedArea';

interface ThemeTokens {
  iconGradient: string;
  iconShadow: string;
  stroke: string;
  fillStart: string;
  fillEnd: string;
  barLight: string;
  barStrong: string;
  dotFill: string;
  trendColor: string;
}

const THEME_MAP: Record<ModernKpiTheme, ThemeTokens> = {
  indigo: {
    iconGradient: 'from-[#7B8CFF] via-[#6366F1] to-[#4F46E5]',
    iconShadow: 'shadow-[0_6px_14px_-3px_rgba(99,102,241,0.45)]',
    stroke: '#6384FF',
    fillStart: '#6384FF',
    fillEnd: '#6384FF',
    barLight: '#C7D2FE',
    barStrong: '#6366F1',
    dotFill: '#6366F1',
    trendColor: 'text-indigo-600',
  },
  amber: {
    iconGradient: 'from-[#FBBF49] via-[#E59E28] to-[#C97A12]',
    iconShadow: 'shadow-[0_6px_14px_-3px_rgba(217,119,6,0.42)]',
    stroke: '#22C55E',
    fillStart: '#22C55E',
    fillEnd: '#22C55E',
    barLight: '#BBF7D0',
    barStrong: '#22C55E',
    dotFill: '#16A34A',
    trendColor: 'text-emerald-600',
  },
  coral: {
    iconGradient: 'from-[#F98B66] via-[#EB6A45] to-[#D94F2A]',
    iconShadow: 'shadow-[0_6px_14px_-3px_rgba(234,88,12,0.42)]',
    stroke: '#F07189',
    fillStart: '#F48A9E',
    fillEnd: '#F48A9E',
    barLight: '#FECDD3',
    barStrong: '#F43F5E',
    dotFill: '#E11D48',
    trendColor: 'text-rose-600',
  },
  rose: {
    iconGradient: 'from-[#FF6AB0] via-[#F2468E] to-[#DC2B74]',
    iconShadow: 'shadow-[0_6px_14px_-3px_rgba(236,72,153,0.45)]',
    stroke: '#EC4899',
    fillStart: '#F472B6',
    fillEnd: '#F472B6',
    barLight: '#FBCFE8',
    barStrong: '#EC4899',
    dotFill: '#EC4899',
    trendColor: 'text-pink-600',
  },
  emerald: {
    iconGradient: 'from-[#34D399] via-[#10B981] to-[#059669]',
    iconShadow: 'shadow-[0_6px_14px_-3px_rgba(16,185,129,0.42)]',
    stroke: '#10B981',
    fillStart: '#34D399',
    fillEnd: '#34D399',
    barLight: '#A7F3D0',
    barStrong: '#10B981',
    dotFill: '#059669',
    trendColor: 'text-emerald-600',
  },
  teal: {
    iconGradient: 'from-[#2DD4BF] via-[#14B8A6] to-[#0F766E]',
    iconShadow: 'shadow-[0_6px_14px_-3px_rgba(20,184,166,0.42)]',
    stroke: '#14B8A6',
    fillStart: '#2DD4BF',
    fillEnd: '#2DD4BF',
    barLight: '#99F6E4',
    barStrong: '#14B8A6',
    dotFill: '#0D9488',
    trendColor: 'text-teal-600',
  },
};

export interface ModernKpiTrend {
  text: string;
  direction?: 'up' | 'down' | 'neutral';
  tone?: 'positive' | 'negative' | 'neutral' | 'warning';
}

export interface ModernKpiCardProps {
  title: string;
  subtitle: string;
  value: string;
  valuePrefix?: string;
  valueSuffix?: string;
  infoTooltip: string;
  icon: LucideIcon;
  theme: ModernKpiTheme;
  sparklineVariant: ModernSparklineVariant;
  sparklineData: number[];
  delta?: KpiDelta;
  trend?: ModernKpiTrend;
  secondaryCaption?: string;
  onClick?: () => void;
  className?: string;
}

/**
 * Formats a monetary figure with thousand separators and 2 decimals without currency code,
 * paired with `valuePrefix="LKR"` so the currency symbol renders smaller and the full amount stays prominent.
 */
export function formatFullLkrAmount(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

function normalizePoints(raw: number[], minPoints = 6): number[] {
  const finite = raw.filter((n) => Number.isFinite(n) && n >= 0);
  if (finite.length === 0) {
    return Array.from({ length: minPoints }, () => 0);
  }
  if (finite.length === 1) {
    return [finite[0] * 0.85, finite[0]];
  }
  return finite.slice(-10);
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

function MiniSparkline({
  data,
  variant,
  tokens,
}: {
  data: number[];
  variant: ModernSparklineVariant;
  tokens: ThemeTokens;
}) {
  const gradId = useId().replace(/:/g, '');
  const width = 114;
  const height = 48;
  const padX = 5;
  const padTop = 7;
  const padBottom = 5;
  const innerH = height - padTop - padBottom;

  if (variant === 'bars') {
    const rawBars = data.filter((n) => Number.isFinite(n) && n >= 0);
    const barValues =
      rawBars.length >= 4
        ? rawBars.slice(-7)
        : rawBars.length > 0
        ? [
            ...Array.from({ length: 7 - rawBars.length }, (_, idx) =>
              Math.max(0, (rawBars[0] || 1) * (0.25 + idx * 0.12)),
            ),
            ...rawBars,
          ]
        : [18, 36, 52, 30, 14, 44, 68];

    const maxVal = Math.max(...barValues, 1);
    const count = barValues.length;
    const gap = 5;
    const barW = Math.min(10, Math.max(5.5, (width - padX * 2 - gap * (count - 1)) / count));
    const totalW = count * barW + (count - 1) * gap;
    const startX = width - padX - totalW;

    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[44px] w-[96px] sm:h-[48px] sm:w-[112px] shrink-0 overflow-visible"
        aria-hidden="true"
      >
        {barValues.map((val, idx) => {
          const ratio = maxVal > 0 ? val / maxVal : 0;
          const barH = Math.max(6, ratio * innerH);
          const x = startX + idx * (barW + gap);
          const y = height - padBottom - barH;
          const isAccent = idx % 2 === 1;
          return (
            <rect
              key={idx}
              x={x}
              y={y}
              width={barW}
              height={barH}
              rx={barW / 2}
              fill={isAccent ? tokens.barStrong : tokens.barLight}
            />
          );
        })}
      </svg>
    );
  }

  const series = normalizePoints(data, 7);
  const maxVal = Math.max(...series);
  const minVal = Math.min(...series);
  const span = maxVal - minVal;
  const coords = series.map((val, idx) => {
    const x =
      padX +
      (series.length > 1 ? (idx / (series.length - 1)) * (width - padX * 2) : (width - padX * 2) / 2);
    const norm = span > 0 ? (val - minVal) / span : maxVal > 0 ? 0.55 : 0.18;
    const y = padTop + (1 - norm) * (innerH * 0.82) + innerH * 0.08;
    return { x, y };
  });

  const linePath = buildSmoothPath(coords);
  const last = coords[coords.length - 1];
  const first = coords[0];
  const areaPath = `${linePath} L ${last.x.toFixed(2)} ${(height - padBottom).toFixed(2)} L ${first.x.toFixed(2)} ${(height - padBottom).toFixed(2)} Z`;

  const fillOpacityTop = variant === 'softArea' ? 0.28 : variant === 'dottedArea' ? 0.2 : 0.24;

  const dotIndices =
    variant === 'dottedArea'
      ? coords
          .map((_, idx) => idx)
          .filter((idx) =>
            coords.length <= 6 ? true : idx === 0 || idx === coords.length - 1 || idx % 2 === 0,
          )
      : [];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-[44px] w-[96px] sm:h-[48px] sm:w-[112px] shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`kpi-grad-${gradId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={tokens.fillStart} stopOpacity={fillOpacityTop} />
          <stop offset="100%" stopColor={tokens.fillEnd} stopOpacity={0.01} />
        </linearGradient>
      </defs>

      <path d={areaPath} fill={`url(#kpi-grad-${gradId})`} />

      {variant === 'dottedArea' &&
        dotIndices.map((idx) => {
          const pt = coords[idx];
          return (
            <line
              key={`stem-${idx}`}
              x1={pt.x}
              y1={pt.y}
              x2={pt.x}
              y2={height - padBottom}
              stroke={tokens.stroke}
              strokeOpacity={0.14}
              strokeWidth={1.25}
            />
          );
        })}

      <path
        d={linePath}
        fill="none"
        stroke={tokens.stroke}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {variant === 'dottedArea' &&
        dotIndices.map((idx) => {
          const pt = coords[idx];
          return (
            <circle
              key={`dot-${idx}`}
              cx={pt.x}
              cy={pt.y}
              r={2.85}
              fill={tokens.dotFill}
              stroke="#FFFFFF"
              strokeWidth={1.25}
            />
          );
        })}
    </svg>
  );
}

export function ModernKpiCard({
  title,
  subtitle,
  value,
  valuePrefix,
  valueSuffix,
  infoTooltip,
  icon: Icon,
  theme,
  sparklineVariant,
  sparklineData,
  delta,
  trend,
  secondaryCaption,
  onClick,
  className,
}: ModernKpiCardProps) {
  const tokens = THEME_MAP[theme];
  const [tooltipVisible, setTooltipVisible] = useState(false);

  const resolvedTrend: ModernKpiTrend | null = trend
    ? trend
    : delta
    ? {
        text: `${delta.isPositive ? 'up' : 'down'} ${delta.value.replace(/^[+-]/, '')}`,
        direction: delta.isPositive ? 'up' : 'down',
        tone: delta.isPositive ? 'positive' : 'negative',
      }
    : null;

  const arrowColor =
    resolvedTrend?.tone === 'positive'
      ? 'text-emerald-500'
      : resolvedTrend?.tone === 'negative'
      ? 'text-rose-500'
      : resolvedTrend?.tone === 'warning'
      ? 'text-amber-500'
      : tokens.trendColor;

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={cn(
        'group relative flex min-w-0 flex-col justify-between rounded-[22px] border border-slate-200/75 bg-white p-5 shadow-[0_6px_24px_-8px_rgba(15,23,42,0.08)] transition-all duration-200',
        onClick &&
          'cursor-pointer hover:-translate-y-0.5 hover:border-slate-300/90 hover:shadow-[0_14px_30px_-10px_rgba(15,23,42,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
        className,
      )}
    >
      {/* Top Row: Glossy Squircle Icon + Full Non-Truncated Title/Subtitle + Subtle Info Trigger */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3.5">
          <div
            className={cn(
              'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br text-white ring-1 ring-inset ring-white/35 transition-transform duration-200 group-hover:scale-[1.04]',
              tokens.iconGradient,
              tokens.iconShadow,
            )}
          >
            <Icon className="h-5 w-5 stroke-[2]" />
          </div>
          <div className="min-w-0 pt-0.5">
            <h3 className="text-[14px] font-semibold tracking-tight text-slate-800 leading-snug break-words">
              {title}
            </h3>
            <p className="mt-0.5 text-[12px] font-medium text-slate-400 leading-snug break-words">
              {subtitle}
            </p>
          </div>
        </div>

        {/* Info Tooltip Button */}
        <div
          className="relative shrink-0"
          onMouseEnter={() => setTooltipVisible(true)}
          onMouseLeave={() => setTooltipVisible(false)}
        >
          <button
            type="button"
            aria-label={`About ${title}`}
            onClick={(e) => {
              e.stopPropagation();
              setTooltipVisible((prev) => !prev);
            }}
            onFocus={() => setTooltipVisible(true)}
            onBlur={() => setTooltipVisible(false)}
            className="flex h-6 w-6 items-center justify-center rounded-full text-slate-300 transition-colors hover:bg-slate-100 hover:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <Info className="h-4 w-4" />
          </button>

          {tooltipVisible && (
            <div
              role="tooltip"
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-7 z-30 w-64 rounded-xl border border-slate-200/90 bg-slate-900 px-3 py-2 text-[11.5px] leading-relaxed text-slate-100 shadow-lg"
            >
              {infoTooltip}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Complete Full Value & Trend (Left) + Inline Mini Chart (Right) */}
      <div className="mt-5 flex flex-wrap items-end justify-between gap-x-3 gap-y-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            {valuePrefix && (
              <span className="shrink-0 text-xs sm:text-[13px] font-semibold uppercase tracking-wide text-slate-400">
                {valuePrefix}
              </span>
            )}
            <span className="text-[22px] sm:text-[24px] xl:text-[26px] font-bold tracking-tight text-slate-900 tabular-nums leading-tight break-words">
              {value}
            </span>
            {valueSuffix && (
              <span className="shrink-0 text-sm font-semibold text-slate-500">
                {valueSuffix}
              </span>
            )}
          </div>

          {(resolvedTrend || secondaryCaption) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] font-medium text-slate-500 leading-snug">
              {resolvedTrend && (
                <span className="inline-flex items-center gap-0.5 tabular-nums">
                  <span>{resolvedTrend.text}</span>
                  {resolvedTrend.direction === 'up' && (
                    <ArrowUpRight className={cn('h-3.5 w-3.5 shrink-0', arrowColor)} />
                  )}
                  {resolvedTrend.direction === 'down' && (
                    <ArrowDownRight className={cn('h-3.5 w-3.5 shrink-0', arrowColor)} />
                  )}
                </span>
              )}
              {resolvedTrend && secondaryCaption && (
                <span className="text-slate-300">·</span>
              )}
              {secondaryCaption && (
                <span className="text-slate-400 break-words">{secondaryCaption}</span>
              )}
            </div>
          )}
        </div>

        <MiniSparkline data={sparklineData} variant={sparklineVariant} tokens={tokens} />
      </div>
    </div>
  );
}
