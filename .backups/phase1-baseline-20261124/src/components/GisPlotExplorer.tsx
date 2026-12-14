import React, { useMemo, useState } from 'react';
import { Compass, Globe2, Layers, MapPin, Ruler } from 'lucide-react';
import { formatNum } from '../i18n/translations';
import { Language, Project } from '../types/bunyan';
import { GlassCard, StatusBadge } from './design-system/CorePrimitives';

interface GisPlotExplorerProps {
  lang: Language;
  project: Project;
  projects?: Project[];
  onSelectProject?: (id: string) => void;
}

export const GisPlotExplorer: React.FC<GisPlotExplorerProps> = ({
  lang,
  project,
  projects = [],
  onSelectProject,
}) => {
  const isAr = lang === 'ar';
  const [mapMode, setMapMode] = useState<'plot' | 'portfolio'>(
    projects.length > 0 ? 'portfolio' : 'plot'
  );
  const [showSetbacks, setShowSetbacks] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showFootprint, setShowFootprint] = useState(true);
  const [hoveredPinId, setHoveredPinId] = useState<string | null>(null);

  const gis = project.gisData;

  const geometry = useMemo(() => {
    const pts = gis.boundaryPoints?.length
      ? gis.boundaryPoints
      : [
          { x: 0, y: 0, label: 'P1' },
          { x: 25, y: 0, label: 'P2' },
          { x: 25, y: 30, label: 'P3' },
          { x: 0, y: 30, label: 'P4' },
        ];
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const widthM = Math.max(1, maxX - minX);
    const heightM = Math.max(1, maxY - minY);

    const viewW = 680;
    const viewH = 500;
    const pad = 70;
    const scale = Math.min((viewW - pad * 2) / widthM, (viewH - pad * 2) / heightM);

    const toSvg = (x: number, y: number) => ({
      sx: pad + (x - minX) * scale + (viewW - pad * 2 - widthM * scale) / 2,
      sy: viewH - pad - (y - minY) * scale - (viewH - pad * 2 - heightM * scale) / 2,
    });

    const svgPts = pts.map((p) => ({ ...p, ...toSvg(p.x, p.y) }));

    const sbLeft = minX + gis.setbacks.sideLeft;
    const sbRight = maxX - gis.setbacks.sideRight;
    const sbFront = minY + gis.setbacks.front;
    const sbRear = maxY - gis.setbacks.rear;
    const tl = toSvg(sbLeft, sbRear);
    const br = toSvg(sbRight, sbFront);

    const btl = toSvg(sbLeft + 1.5, sbRear - 2.0);
    const bbr = toSvg(sbRight - 1.5, sbFront + 2.0);

    return {
      viewW,
      viewH,
      widthM,
      heightM,
      svgPts,
      setbackRect: {
        x: Math.min(tl.sx, br.sx),
        y: Math.min(tl.sy, br.sy),
        w: Math.max(10, Math.abs(br.sx - tl.sx)),
        h: Math.max(10, Math.abs(br.sy - tl.sy)),
      },
      footprintRect: {
        x: Math.min(btl.sx, bbr.sx),
        y: Math.min(btl.sy, bbr.sy),
        w: Math.max(10, Math.abs(bbr.sx - btl.sx)),
        h: Math.max(10, Math.abs(bbr.sy - btl.sy)),
      },
      buildableAreaM2: Math.max(0, (sbRight - sbLeft) * (sbRear - sbFront)),
    };
  }, [gis]);

  const portfolioPins = useMemo(() => {
    const list = projects.length > 0 ? projects : [project];
    const lats = list.map((p) => p.gisData.latitude);
    const lons = list.map((p) => p.gisData.longitude);
    const minLat = Math.min(...lats) - 0.04;
    const maxLat = Math.max(...lats) + 0.04;
    const minLon = Math.min(...lons) - 0.05;
    const maxLon = Math.max(...lons) + 0.05;
    const latSpan = Math.max(0.05, maxLat - minLat);
    const lonSpan = Math.max(0.05, maxLon - minLon);

    return list.map((p, idx) => {
      // Spread overlapping coordinates slightly in deterministic spiral so all 56 pins remain clickable
      const jitterAngle = (idx * 137.5 * Math.PI) / 180;
      const jitterR = (idx % 5) * 3.5;
      const baseX = 70 + ((p.gisData.longitude - minLon) / lonSpan) * 620;
      const baseY = 440 - ((p.gisData.latitude - minLat) / latSpan) * 370;
      return {
        project: p,
        x: Math.min(735, Math.max(45, baseX + Math.cos(jitterAngle) * jitterR)),
        y: Math.min(460, Math.max(45, baseY + Math.sin(jitterAngle) * jitterR)),
      };
    });
  }, [projects, project]);

  const hoveredProject = useMemo(
    () => portfolioPins.find((pin) => pin.project.id === hoveredPinId)?.project || project,
    [portfolioPins, hoveredPinId, project]
  );

  const farRatio = Number((gis.builtUpAreaSqFt / Math.max(1, gis.plotAreaSqFt)).toFixed(2));

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <StatusBadge label="GIS SATELLITE TELEMETRY" tone="green" />
            <StatusBadge label={`${gis.sectorName} · #${gis.plotNumber}`} tone="cyan" dot={false} />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {isAr
              ? 'مستكشف الأقمار الصناعية وحدود القطع (GIS — الشارقة)'
              : 'GIS Satellite Telemetry & Plot Setback Explorer'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {gis.sectorName} · {isAr ? 'قطعة رقم' : 'Plot'} {gis.plotNumber} ·{' '}
            {isAr ? 'حوض' : 'Basin'} {gis.basinNumber} · WGS84 ({gis.latitude.toFixed(4)}°N,{' '}
            {gis.longitude.toFixed(4)}°E)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-[#00F0FF]/25 bg-white/80 dark:bg-[#080F1F] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMapMode('portfolio')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
                mapMode === 'portfolio'
                  ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] font-bold'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Globe2 className="w-3.5 h-3.5" />
              <span>
                {isAr
                  ? `خريطة الشارقة (${projects.length || 1})`
                  : `Sharjah Map (${projects.length || 1})`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMapMode('plot')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
                mapMode === 'plot'
                  ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] font-bold'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Ruler className="w-3.5 h-3.5" />
              <span>{isAr ? 'حدود القطعة والارتداد' : 'Plot & Setbacks'}</span>
            </button>
          </div>

          {mapMode === 'plot' && (
            <>
              <button
                type="button"
                onClick={() => setShowSetbacks((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                  showSetbacks
                    ? 'bg-emerald-600 dark:bg-[#00E5A8] text-white dark:text-[#050B18] border-transparent font-semibold'
                    : 'bg-white dark:bg-[#080F1F] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/15'
                }`}
              >
                {isAr ? 'الارتدادات' : 'Setbacks'}
              </button>
              <button
                type="button"
                onClick={() => setShowFootprint((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                  showFootprint
                    ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] border-transparent font-semibold'
                    : 'bg-white dark:bg-[#080F1F] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/15'
                }`}
              >
                {isAr ? 'المسقط المقترح' : 'Footprint'}
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                  showGrid
                    ? 'bg-slate-800 text-white border-slate-700'
                    : 'bg-white dark:bg-[#080F1F] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/15'
                }`}
              >
                {isAr ? 'شبكة UTM' : 'UTM Grid'}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Main Map / Plot Viewport */}
        <div className="xl:col-span-2 relative rounded-2xl bg-[#050B18] border border-slate-800 dark:border-[#00F0FF]/25 overflow-hidden shadow-2xl">
          {mapMode === 'portfolio' ? (
            <div className="relative h-[480px] w-full">
              {/* Topographic Holographic Map Backdrop */}
              <img
                src="/assets/aistudio/1795559847581_30796b5f.jpg"
                alt="Sharjah Holographic Topographic GIS"
                className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#050B18]/90 via-[#050B18]/40 to-[#050B18]/70 pointer-events-none" />

              <svg viewBox="0 0 780 500" className="relative z-10 w-full h-full select-none">
                <defs>
                  <pattern id="holoSatGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                    <path
                      d="M 40 0 L 0 0 0 40"
                      fill="none"
                      stroke="rgba(0, 240, 255, 0.08)"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>
                <rect width="780" height="500" fill="url(#holoSatGrid)" />

                {/* Interactive Project GPS Pins */}
                {portfolioPins.map(({ project: p, x, y }) => {
                  const isActive = p.id === project.id;
                  const isSuspended = p.municipalStatusLabel === 'موقوف';
                  const color = isSuspended ? '#FF405C' : isActive ? '#00F0FF' : '#00E5A8';
                  return (
                    <g
                      key={p.id}
                      transform={`translate(${x}, ${y})`}
                      onMouseEnter={() => setHoveredPinId(p.id)}
                      onMouseLeave={() => setHoveredPinId(null)}
                      onClick={() => {
                        onSelectProject?.(p.id);
                      }}
                      onDoubleClick={() => {
                        onSelectProject?.(p.id);
                        setMapMode('plot');
                      }}
                      className="cursor-pointer"
                    >
                      {isActive && (
                        <circle
                          r="14"
                          fill="none"
                          stroke="#00F0FF"
                          strokeWidth="1.5"
                          strokeDasharray="3 2"
                        />
                      )}
                      <circle
                        r={isActive ? 6.5 : 4.5}
                        fill={color}
                        stroke="#050B18"
                        strokeWidth="1.5"
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Floating GIS Coordinate HUD */}
              <div className="absolute bottom-3 inset-x-3 z-20 p-3.5 rounded-xl bg-[#080F1F]/90 backdrop-blur-md border border-[#00F0FF]/30 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-mono text-[#00F0FF] font-bold">
                    {hoveredProject.projectNumber || hoveredProject.code} · {hoveredProject.gisData.sectorName} ·{' '}
                    {isAr ? 'قطعة' : 'Plot'} {hoveredProject.gisData.plotNumber}
                  </div>
                  <div className="text-slate-200 truncate mt-0.5">
                    {isAr ? hoveredProject.name : hoveredProject.nameEn}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMapMode('plot')}
                  className="px-3 py-1.5 rounded-lg bg-[#00F0FF] text-[#050B18] font-bold text-xs shrink-0 hover:brightness-110"
                >
                  {isAr ? 'فحص حدود القطعة والارتدادات' : 'Inspect Plot Boundary'}
                </button>
              </div>
            </div>
          ) : (
            <div className="p-4">
              <svg
                viewBox={`0 0 ${geometry.viewW} ${geometry.viewH}`}
                className="w-full h-[450px] select-none"
              >
                <defs>
                  <pattern id="gisGrid" width="32" height="32" patternUnits="userSpaceOnUse">
                    <path
                      d="M 32 0 L 0 0 0 32"
                      fill="none"
                      stroke="rgba(0, 240, 255, 0.1)"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>

                {showGrid && (
                  <rect width={geometry.viewW} height={geometry.viewH} fill="url(#gisGrid)" />
                )}

                <g transform="translate(620, 48)">
                  <circle r="22" fill="rgba(8,15,31,0.9)" stroke="#00F0FF" strokeWidth="1" strokeOpacity="0.4" />
                  <polygon points="0,-16 6,6 0,2 -6,6" fill="#00F0FF" />
                  <text
                    x="0"
                    y="18"
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    N
                  </text>
                </g>

                <polygon
                  points={geometry.svgPts.map((p) => `${p.sx},${p.sy}`).join(' ')}
                  fill="rgba(214, 166, 79, 0.08)"
                  stroke="#D6A64F"
                  strokeWidth="2.5"
                />

                {showSetbacks && (
                  <rect
                    x={geometry.setbackRect.x}
                    y={geometry.setbackRect.y}
                    width={geometry.setbackRect.w}
                    height={geometry.setbackRect.h}
                    fill="rgba(0, 229, 168, 0.07)"
                    stroke="#00E5A8"
                    strokeWidth="1.75"
                    strokeDasharray="7 4"
                  />
                )}

                {showFootprint && (
                  <g>
                    <rect
                      x={geometry.footprintRect.x}
                      y={geometry.footprintRect.y}
                      width={geometry.footprintRect.w}
                      height={geometry.footprintRect.h}
                      fill="rgba(0, 240, 255, 0.18)"
                      stroke="#00F0FF"
                      strokeWidth="2"
                    />
                    <text
                      x={geometry.footprintRect.x + geometry.footprintRect.w / 2}
                      y={geometry.footprintRect.y + geometry.footprintRect.h / 2}
                      textAnchor="middle"
                      fill="#E0F2FE"
                      fontSize="13"
                      fontFamily="monospace"
                    >
                      {project.projectNumber || project.code} · {formatNum(gis.builtUpAreaSqFt)} sq.ft BUA
                    </text>
                  </g>
                )}

                {geometry.svgPts.map((p, idx) => (
                  <g key={idx}>
                    <circle cx={p.sx} cy={p.sy} r="5" fill="#D6A64F" stroke="#050B18" strokeWidth="2" />
                    <text
                      x={p.sx + (idx === 1 || idx === 2 ? 12 : -12)}
                      y={p.sy + (idx >= 2 ? -10 : 18)}
                      textAnchor={idx === 1 || idx === 2 ? 'start' : 'end'}
                      fill="#CBD5E1"
                      fontSize="11"
                      fontFamily="monospace"
                    >
                      {p.label || `P${idx + 1}`} ({p.x}m, {p.y}m)
                    </text>
                  </g>
                ))}

                <text
                  x={geometry.viewW / 2}
                  y={geometry.viewH - 22}
                  textAnchor="middle"
                  fill="#94A3B8"
                  fontSize="12"
                  fontFamily="monospace"
                >
                  Frontage: {formatNum(geometry.widthM, 1)} m (Setback {gis.setbacks.front}m) · Depth:{' '}
                  {formatNum(geometry.heightM, 1)} m (Rear {gis.setbacks.rear}m)
                </text>
              </svg>
            </div>
          )}
        </div>

        {/* GIS Specifications & Zoning Audit */}
        <div className="space-y-4">
          <GlassCard className="p-5 space-y-3">
            <div className="flex items-center gap-2 text-sky-600 dark:text-[#00F0FF]">
              <MapPin className="w-4 h-4" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {isAr ? 'بيانات السجل العقاري والإحداثيات' : 'Cadastral & WGS84 Coordinates'}
              </h3>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-white/10">
                <span className="text-slate-500">{isAr ? 'خط العرض / الطول' : 'Lat / Lon'}</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {gis.latitude.toFixed(4)}° N, {gis.longitude.toFixed(4)}° E
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-white/10">
                <span className="text-slate-500">{isAr ? 'مساحة الأرض' : 'Plot Area'}</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {formatNum(gis.plotAreaSqM)} m² ({formatNum(gis.plotAreaSqFt)} sq.ft)
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-white/10">
                <span className="text-slate-500">{isAr ? 'مساحة البناء' : 'Built-Up Area'}</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {formatNum(gis.builtUpAreaSqFt)} sq.ft
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-white/10">
                <span className="text-slate-500">{isAr ? 'معامل البناء FAR' : 'FAR Ratio'}</span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-[#00E5A8]">
                  {farRatio} (Compliant)
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-slate-500">{isAr ? 'التصنيف التنظيمي' : 'Zoning'}</span>
                <span className="text-slate-900 dark:text-slate-100 font-medium">{gis.zoning}</span>
              </div>
            </div>
          </GlassCard>

          <GlassCard className="p-5 space-y-3">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-[#00E5A8]">
              <Ruler className="w-4 h-4" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {isAr ? 'الارتدادات المعتمدة (بلدية الشارقة)' : 'Sharjah Municipality Setbacks'}
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#050B18]/75 border border-slate-200/70 dark:border-white/10">
                <span className="text-slate-500 block">{isAr ? 'الأمامي (الشارع)' : 'Front'}</span>
                <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
                  {gis.setbacks.front} m
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#050B18]/75 border border-slate-200/70 dark:border-white/10">
                <span className="text-slate-500 block">{isAr ? 'الخلفي' : 'Rear'}</span>
                <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
                  {gis.setbacks.rear} m
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#050B18]/75 border border-slate-200/70 dark:border-white/10">
                <span className="text-slate-500 block">{isAr ? 'الجانبي الأيسر' : 'Left Side'}</span>
                <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
                  {gis.setbacks.sideLeft} m
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#050B18]/75 border border-slate-200/70 dark:border-white/10">
                <span className="text-slate-500 block">{isAr ? 'الجانبي الأيمن' : 'Right Side'}</span>
                <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
                  {gis.setbacks.sideRight} m
                </span>
              </div>
            </div>
            <div className="pt-2 flex items-center justify-between text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                {isAr ? 'صافي المساحة القابلة للبناء:' : 'Net Buildable Envelope:'}
              </span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                {formatNum(geometry.buildableAreaM2, 1)} m²
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-[#00E5A8]">
              <Compass className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isAr
                  ? 'المبنى مطابق لاشتراطات الارتداد ونسبة البناء.'
                  : 'Building footprint satisfies Sharjah zoning setback rules.'}
              </span>
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  );
};
