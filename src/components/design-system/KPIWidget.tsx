import React, { useEffect, useId, useState } from 'react';
import { LucideIcon, TrendingDown, TrendingUp } from 'lucide-react';
import { GlassCard } from './CorePrimitives';

export type KpiTone = 'cyan' | 'green' | 'blue' | 'gold' | 'orange' | 'red';

interface KPIWidgetProps {
  title: string;
  value: number;
  formatter?: (val: number) => string;
  delta?: string;
  deltaPositive?: boolean;
  subtitle?: string;
  icon: LucideIcon;
  tone?: KpiTone;
  sparkline?: number[];
  onClick?: () => void;
}

const TONE_HEX: Record<KpiTone, { stroke: string; fill: string; text: string; bg: string }> = {
  cyan: {
    stroke: '#00F0FF',
    fill: 'rgba(0, 240, 255, 0.22)',
    text: 'text-sky-600 dark:text-[#00F0FF]',
    bg: 'bg-sky-500/10 dark:bg-[#00F0FF]/10 border-sky-500/25 dark:border-[#00F0FF]/25',
  },
  green: {
    stroke: '#00E5A8',
    fill: 'rgba(0, 229, 168, 0.22)',
    text: 'text-emerald-600 dark:text-[#00E5A8]',
    bg: 'bg-emerald-500/10 dark:bg-[#00E5A8]/10 border-emerald-500/25 dark:border-[#00E5A8]/25',
  },
  blue: {
    stroke: '#1677FF',
    fill: 'rgba(22, 119, 255, 0.24)',
    text: 'text-blue-600 dark:text-[#3B93FF]',
    bg: 'bg-blue-500/10 dark:bg-[#1677FF]/15 border-blue-500/25 dark:border-[#1677FF]/30',
  },
  gold: {
    stroke: '#D6A64F',
    fill: 'rgba(214, 166, 79, 0.22)',
    text: 'text-amber-600 dark:text-[#D6A64F]',
    bg: 'bg-amber-500/10 dark:bg-[#D6A64F]/10 border-amber-500/25 dark:border-[#D6A64F]/30',
  },
  orange: {
    stroke: '#FF9D42',
    fill: 'rgba(255, 157, 66, 0.22)',
    text: 'text-orange-600 dark:text-[#FF9D42]',
    bg: 'bg-orange-500/10 dark:bg-[#FF9D42]/10 border-orange-500/25 dark:border-[#FF9D42]/30',
  },
  red: {
    stroke: '#FF405C',
    fill: 'rgba(255, 64, 92, 0.22)',
    text: 'text-rose-600 dark:text-[#FF405C]',
    bg: 'bg-rose-500/10 dark:bg-[#FF405C]/10 border-rose-500/25 dark:border-[#FF405C]/30',
  },
};

export const KPIWidget: React.FC<KPIWidgetProps> = ({
  title,
  value,
  formatter = (v) => String(Math.round(v)),
  delta,
  deltaPositive = true,
  subtitle,
  icon: Icon,
  tone = 'cyan',
  sparkline = [32, 41, 38, 52, 49, 64, 71],
  onClick,
}) => {
  const gradId = useId();
  const [displayVal, setDisplayVal] = useState(value);

  useEffect(() => {
    const startVal = displayVal;
    const targetVal = value;
    if (startVal === targetVal) return;
    let raf = 0;
    const duration = 480;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayVal(startVal + (targetVal - startVal) * eased);
      if (t < 1) {
        raf = requestAnimationFrame(step);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  const palette = TONE_HEX[tone];
  const min = Math.min(...sparkline);
  const max = Math.max(...sparkline);
  const range = Math.max(1, max - min);
  const w = 120;
  const h = 36;
  const pts = sparkline.map((v, idx) => {
    const x = (idx / Math.max(1, sparkline.length - 1)) * w;
    const y = h - 4 - ((v - min) / range) * (h - 8);
    return { x, y };
  });
  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${w} ${h} L 0 ${h} Z`;

  return (
    <GlassCard
      glow={tone === 'gold' ? 'gold' : tone === 'green' ? 'green' : 'cyan'}
      onClick={onClick}
      className="p-4 sm:p-5 flex flex-col justify-between gap-3 relative overflow-hidden group"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            {title}
          </div>
          <div className="text-xl sm:text-2xl font-mono font-bold text-slate-900 dark:text-white tabular-nums tracking-tight truncate">
            {formatter(displayVal)}
          </div>
        </div>

        <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${palette.bg}`}>
          <Icon className={`w-5 h-5 ${palette.text}`} />
        </div>
      </div>

      <div className="flex items-end justify-between gap-2 pt-1">
        <div className="space-y-0.5 min-w-0">
          {delta && (
            <div
              className={`inline-flex items-center gap-1 text-[11px] font-semibold font-mono ${
                deltaPositive
                  ? 'text-emerald-600 dark:text-[#00E5A8]'
                  : 'text-rose-600 dark:text-[#FF405C]'
              }`}
            >
              {deltaPositive ? (
                <TrendingUp className="w-3 h-3 shrink-0" />
              ) : (
                <TrendingDown className="w-3 h-3 shrink-0" />
              )}
              <span className="truncate">{delta}</span>
            </div>
          )}
          {subtitle && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {subtitle}
            </div>
          )}
        </div>

        <svg
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          className="shrink-0 overflow-visible opacity-90 group-hover:opacity-100 transition-opacity"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.stroke} stopOpacity="0.38" />
              <stop offset="100%" stopColor={palette.stroke} stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#${gradId})`} />
          <path
            d={linePath}
            fill="none"
            stroke={palette.stroke}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {pts.length > 0 && (
            <circle
              cx={pts[pts.length - 1].x}
              cy={pts[pts.length - 1].y}
              r="3"
              fill={palette.stroke}
            />
          )}
        </svg>
      </div>
    </GlassCard>
  );
};
