import React, { useId, useState } from 'react';
import { formatAED, formatNum } from '../../i18n/translations';
import { Language } from '../../types/bunyan';

export interface ChartSeriesPoint {
  label: string;
  primary: number;
  secondary?: number;
  tertiary?: number;
}

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

interface FinancialChartProps {
  lang: Language;
  type: 'area' | 'bar' | 'donut';
  data?: ChartSeriesPoint[];
  donutData?: DonutSegment[];
  primaryLabel?: string;
  secondaryLabel?: string;
  tertiaryLabel?: string;
  centerLabel?: string;
  centerValue?: string;
  height?: number;
  valueMode?: 'aed' | 'pct' | 'count';
}

export const FinancialChart: React.FC<FinancialChartProps> = ({
  lang,
  type,
  data = [],
  donutData = [],
  primaryLabel = 'Primary',
  secondaryLabel,
  tertiaryLabel,
  centerLabel,
  centerValue,
  height = 230,
  valueMode = 'aed',
}) => {
  const uid = useId();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const fmtVal = (v: number) => {
    if (valueMode === 'aed') return formatAED(v, lang);
    if (valueMode === 'pct') return `${formatNum(v, 1)}%`;
    return formatNum(v, 0);
  };

  if (type === 'donut') {
    const total = donutData.reduce((s, d) => s + d.value, 0) || 1;
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    let accum = 0;

    return (
      <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
        <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
            <circle
              cx="80"
              cy="80"
              r={radius}
              fill="none"
              stroke="rgba(148,163,184,0.14)"
              strokeWidth="16"
            />
            {donutData.map((seg, idx) => {
              const frac = seg.value / total;
              const dash = frac * circumference;
              const offset = -accum * circumference;
              accum += frac;
              const active = hoverIdx === idx;
              return (
                <circle
                  key={seg.label}
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={active ? 20 : 16}
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                  strokeLinecap="butt"
                  className="transition-all duration-200 cursor-pointer"
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[100px]">
              {hoverIdx !== null && donutData[hoverIdx]
                ? donutData[hoverIdx].label
                : centerLabel || ''}
            </span>
            <span className="text-sm font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {hoverIdx !== null && donutData[hoverIdx]
                ? fmtVal(donutData[hoverIdx].value)
                : centerValue || fmtVal(total)}
            </span>
          </div>
        </div>

        <div className="flex-1 w-full space-y-2">
          {donutData.map((seg, idx) => {
            const pct = ((seg.value / total) * 100).toFixed(1);
            const active = hoverIdx === idx;
            return (
              <div
                key={seg.label}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-500/10 dark:bg-[#00F0FF]/10 border-sky-400/40 dark:border-[#00F0FF]/35'
                    : 'bg-slate-50/70 dark:bg-white/[0.03] border-transparent'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="truncate text-slate-700 dark:text-slate-200 font-medium">
                    {seg.label}
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono shrink-0">
                  <span className="text-slate-900 dark:text-white font-semibold tabular-nums">
                    {fmtVal(seg.value)}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 w-10 text-end">
                    {pct}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Area or Bar chart
  const viewW = 640;
  const viewH = height;
  const padL = 16;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = viewW - padL - padR;
  const plotH = viewH - padT - padB;

  const allValues = data.flatMap((d) => [
    d.primary,
    d.secondary ?? 0,
    d.tertiary ?? 0,
  ]);
  const maxVal = Math.max(1, ...allValues) * 1.12;

  const xAt = (idx: number) =>
    data.length <= 1
      ? padL + plotW / 2
      : padL + (idx / (data.length - 1)) * plotW;

  const yAt = (v: number) => padT + plotH - (v / maxVal) * plotH;

  if (type === 'bar') {
    const groupW = plotW / Math.max(1, data.length);
    const barW = Math.min(26, Math.max(10, groupW * 0.28));

    return (
      <div className="space-y-3">
        <div className="relative">
          <svg viewBox={`0 0 ${viewW} ${viewH}`} className="w-full h-auto overflow-visible">
            {[0.25, 0.5, 0.75, 1].map((g) => {
              const y = padT + plotH * (1 - g);
              return (
                <line
                  key={g}
                  x1={padL}
                  x2={viewW - padR}
                  y1={y}
                  y2={y}
                  stroke="rgba(148,163,184,0.16)"
                  strokeDasharray="4 4"
                />
              );
            })}

            {data.map((d, idx) => {
              const cx = padL + groupW * idx + groupW / 2;
              const h1 = (d.primary / maxVal) * plotH;
              const h2 = ((d.secondary ?? 0) / maxVal) * plotH;
              const h3 = ((d.tertiary ?? 0) / maxVal) * plotH;
              const hasSecond = typeof d.secondary === 'number';
              const hasThird = typeof d.tertiary === 'number';

              return (
                <g
                  key={d.label}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  className="cursor-pointer"
                >
                  {hoverIdx === idx && (
                    <rect
                      x={padL + groupW * idx + 4}
                      y={padT}
                      width={Math.max(12, groupW - 8)}
                      height={plotH}
                      rx="6"
                      fill="rgba(0, 240, 255, 0.06)"
                    />
                  )}
                  <rect
                    x={hasSecond ? cx - barW - 2 : cx - barW / 2}
                    y={padT + plotH - h1}
                    width={barW}
                    height={Math.max(2, h1)}
                    rx="4"
                    fill="#1677FF"
                  />
                  {hasSecond && (
                    <rect
                      x={cx + 2}
                      y={padT + plotH - h2}
                      width={barW}
                      height={Math.max(2, h2)}
                      rx="4"
                      fill="#00F0FF"
                    />
                  )}
                  {hasThird && (
                    <rect
                      x={cx + barW + 6}
                      y={padT + plotH - h3}
                      width={Math.max(6, barW * 0.7)}
                      height={Math.max(2, h3)}
                      rx="3"
                      fill="#00E5A8"
                    />
                  )}
                  <text
                    x={cx}
                    y={viewH - 8}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="11"
                  >
                    {d.label}
                  </text>
                </g>
              );
            })}
          </svg>

          {hoverIdx !== null && data[hoverIdx] && (
            <div className="mt-1 px-3 py-2 rounded-xl bg-slate-900/95 border border-[#00F0FF]/35 text-xs text-white flex flex-wrap items-center justify-between gap-3">
              <span className="font-semibold text-[#00F0FF]">{data[hoverIdx].label}</span>
              <div className="flex flex-wrap items-center gap-3 font-mono">
                <span>
                  {primaryLabel}: <strong>{fmtVal(data[hoverIdx].primary)}</strong>
                </span>
                {typeof data[hoverIdx].secondary === 'number' && secondaryLabel && (
                  <span className="text-[#00F0FF]">
                    {secondaryLabel}: <strong>{fmtVal(data[hoverIdx].secondary!)}</strong>
                  </span>
                )}
                {typeof data[hoverIdx].tertiary === 'number' && tertiaryLabel && (
                  <span className="text-[#00E5A8]">
                    {tertiaryLabel}: <strong>{fmtVal(data[hoverIdx].tertiary!)}</strong>
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#1677FF]" />
            {primaryLabel}
          </span>
          {secondaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#00F0FF]" />
              {secondaryLabel}
            </span>
          )}
          {tertiaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#00E5A8]" />
              {tertiaryLabel}
            </span>
          )}
        </div>
      </div>
    );
  }

  // Area Chart (default)
  const primaryPts = data.map((d, i) => ({ x: xAt(i), y: yAt(d.primary) }));
  const primaryLine = primaryPts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const primaryArea =
    primaryPts.length > 0
      ? `${primaryLine} L ${primaryPts[primaryPts.length - 1].x.toFixed(1)} ${
          padT + plotH
        } L ${primaryPts[0].x.toFixed(1)} ${padT + plotH} Z`
      : '';

  const secondaryPts = data
    .filter((d) => typeof d.secondary === 'number')
    .map((d, i) => ({ x: xAt(i), y: yAt(d.secondary || 0) }));
  const secondaryLine = secondaryPts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const tertiaryPts = data
    .filter((d) => typeof d.tertiary === 'number')
    .map((d, i) => ({ x: xAt(i), y: yAt(d.tertiary || 0) }));
  const tertiaryLine = tertiaryPts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  return (
    <div className="space-y-3">
      <div className="relative">
        <svg viewBox={`0 0 ${viewW} ${viewH}`} className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id={`${uid}-area`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#00F0FF" stopOpacity="0.34" />
              <stop offset="65%" stopColor="#1677FF" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#1677FF" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75, 1].map((g) => {
            const y = padT + plotH * (1 - g);
            return (
              <line
                key={g}
                x1={padL}
                x2={viewW - padR}
                y1={y}
                y2={y}
                stroke="rgba(148,163,184,0.16)"
                strokeDasharray="4 4"
              />
            );
          })}

          {primaryArea && <path d={primaryArea} fill={`url(#${uid}-area)`} />}
          {primaryLine && (
            <path
              d={primaryLine}
              fill="none"
              stroke="#00F0FF"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {secondaryLine && (
            <path
              d={secondaryLine}
              fill="none"
              stroke="#1677FF"
              strokeWidth="2.2"
              strokeDasharray="5 3"
              strokeLinecap="round"
            />
          )}
          {tertiaryLine && (
            <path
              d={tertiaryLine}
              fill="none"
              stroke="#00E5A8"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          )}

          {data.map((d, idx) => {
            const cx = xAt(idx);
            const active = hoverIdx === idx;
            return (
              <g
                key={d.label}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={cx - 18}
                  y={padT}
                  width="36"
                  height={plotH}
                  fill="transparent"
                />
                {active && (
                  <line
                    x1={cx}
                    x2={cx}
                    y1={padT}
                    y2={padT + plotH}
                    stroke="rgba(0, 240, 255, 0.45)"
                    strokeWidth="1"
                  />
                )}
                <circle
                  cx={cx}
                  cy={yAt(d.primary)}
                  r={active ? 5 : 3.2}
                  fill="#00F0FF"
                  stroke="#050B18"
                  strokeWidth="1.5"
                />
                {typeof d.tertiary === 'number' && (
                  <circle
                    cx={cx}
                    cy={yAt(d.tertiary)}
                    r={active ? 4.5 : 2.8}
                    fill="#00E5A8"
                    stroke="#050B18"
                    strokeWidth="1.5"
                  />
                )}
                <text
                  x={cx}
                  y={viewH - 8}
                  textAnchor="middle"
                  fill={active ? '#00F0FF' : '#94A3B8'}
                  fontSize="11"
                >
                  {d.label}
                </text>
              </g>
            );
          })}
        </svg>

        {hoverIdx !== null && data[hoverIdx] && (
          <div className="mt-1 px-3 py-2 rounded-xl bg-slate-900/95 border border-[#00F0FF]/35 text-xs text-white flex flex-wrap items-center justify-between gap-3">
            <span className="font-semibold text-[#00F0FF]">{data[hoverIdx].label}</span>
            <div className="flex flex-wrap items-center gap-3 font-mono">
              <span>
                {primaryLabel}: <strong>{fmtVal(data[hoverIdx].primary)}</strong>
              </span>
              {typeof data[hoverIdx].secondary === 'number' && secondaryLabel && (
                <span className="text-sky-400">
                  {secondaryLabel}: <strong>{fmtVal(data[hoverIdx].secondary!)}</strong>
                </span>
              )}
              {typeof data[hoverIdx].tertiary === 'number' && tertiaryLabel && (
                <span className="text-[#00E5A8]">
                  {tertiaryLabel}: <strong>{fmtVal(data[hoverIdx].tertiary!)}</strong>
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-0.5 bg-[#00F0FF]" />
          {primaryLabel}
        </span>
        {secondaryLabel && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-[#1677FF] border-t border-dashed" />
            {secondaryLabel}
          </span>
        )}
        {tertiaryLabel && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-[#00E5A8]" />
            {tertiaryLabel}
          </span>
        )}
      </div>
    </div>
  );
};
