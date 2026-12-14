import React from 'react';
import { Box, Calculator, Compass } from 'lucide-react';
import { Language, Project } from '../types/bunyan';

interface HeroSkylineProps {
  lang: Language;
  activeProject: Project;
  onOpenBim: () => void;
  onOpenTakeoff: () => void;
}

export const HeroSkylineBimVisual: React.FC<HeroSkylineProps> = ({
  lang,
  activeProject,
  onOpenBim,
  onOpenTakeoff,
}) => {
  const isAr = lang === 'ar';

  return (
    <div className="relative w-full h-full min-h-[340px] lg:min-h-[420px] rounded-2xl overflow-hidden bg-gradient-to-b from-[#070D19] via-[#0B152A] to-[#060B16] border border-white/10">
      {/* Architectural Skyline & 3D Wireframe Tower SVG */}
      <svg
        viewBox="0 0 800 500"
        className="w-full h-full object-cover select-none"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="heroGoldGlow" cx="52%" cy="48%" r="48%">
            <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#1D4ED8" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#070D19" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="towerGlass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#0F1F3A" stopOpacity="0.98" />
            <stop offset="100%" stopColor="#081020" stopOpacity="1" />
          </linearGradient>
          <linearGradient id="goldBeam" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F3D98B" />
            <stop offset="50%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#8A641E" />
          </linearGradient>
          <linearGradient id="waterRef" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0B162C" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#050914" stopOpacity="1" />
          </linearGradient>
        </defs>

        {/* Atmospheric sky glow */}
        <rect width="800" height="500" fill="#070E1D" />
        <rect width="800" height="500" fill="url(#heroGoldGlow)" />

        {/* Orbital CAD Reference Rings */}
        <circle
          cx="430"
          cy="225"
          r="175"
          fill="none"
          stroke="rgba(212,175,55,0.16)"
          strokeWidth="1"
          strokeDasharray="4 6"
        />
        <circle
          cx="430"
          cy="225"
          r="130"
          fill="none"
          stroke="rgba(56,189,248,0.18)"
          strokeWidth="1"
        />

        {/* Distant Sharjah / UAE City Skyline Silhouette */}
        <g fill="#0C172D" opacity="0.9">
          <rect x="35" y="250" width="44" height="160" />
          <rect x="92" y="210" width="52" height="200" />
          <rect x="160" y="275" width="38" height="135" />
          <rect x="210" y="190" width="48" height="220" />
          <rect x="270" y="260" width="42" height="150" />
          <rect x="530" y="235" width="50" height="175" />
          <rect x="595" y="180" width="46" height="230" />
          <rect x="655" y="255" width="54" height="155" />
          <rect x="720" y="220" width="45" height="190" />
        </g>

        {/* Illuminated Horizon Windows */}
        <g fill="#E5C158" opacity="0.45">
          <rect x="104" y="230" width="28" height="2" />
          <rect x="104" y="242" width="28" height="2" />
          <rect x="104" y="254" width="28" height="2" />
          <rect x="220" y="212" width="24" height="2" />
          <rect x="220" y="226" width="24" height="2" />
          <rect x="220" y="240" width="24" height="2" />
          <rect x="605" y="205" width="26" height="2" />
          <rect x="605" y="219" width="26" height="2" />
          <rect x="605" y="233" width="26" height="2" />
          <rect x="732" y="244" width="20" height="2" />
          <rect x="732" y="258" width="20" height="2" />
        </g>

        {/* Main Centerpiece Architectural BIM Tower */}
        <g>
          {/* Tower Core Left Facet */}
          <path
            d="M368 410 L368 95 C368 62 396 42 428 38 L428 410 Z"
            fill="url(#towerGlass)"
            stroke="rgba(229,193,88,0.45)"
            strokeWidth="1.2"
          />
          {/* Tower Core Right Facet */}
          <path
            d="M428 38 C462 44 486 72 486 112 L486 410 L428 410 Z"
            fill="#0A1428"
            stroke="rgba(56,189,248,0.45)"
            strokeWidth="1.2"
          />
          {/* Sweeping Architectural Podium Canopy */}
          <path
            d="M312 410 C350 375 505 375 544 410 L515 410 C486 390 370 390 340 410 Z"
            fill="url(#goldBeam)"
            opacity="0.88"
          />
          {/* Floor Horizontal Rib Lines */}
          {Array.from({ length: 16 }).map((_, idx) => {
            const y = 78 + idx * 19;
            return (
              <line
                key={idx}
                x1="371"
                y1={y}
                x2="483"
                y2={y + 4}
                stroke={idx % 3 === 0 ? 'rgba(229,193,88,0.55)' : 'rgba(148,163,184,0.22)'}
                strokeWidth={idx % 3 === 0 ? '1.3' : '0.8'}
              />
            );
          })}
          {/* Vertical Mullion Ribs */}
          {[386, 406, 428, 448, 468].map((x, idx) => (
            <line
              key={idx}
              x1={x}
              y1={idx === 2 ? 38 : 65}
              x2={x}
              y2="405"
              stroke={idx === 2 ? 'rgba(229,193,88,0.75)' : 'rgba(56,189,248,0.22)'}
              strokeWidth={idx === 2 ? '1.5' : '0.9'}
            />
          ))}
        </g>

        {/* Projecting 3D BIM Wireframe Mesh Box (matching mockup right callout) */}
        <g stroke="#E5C158" strokeWidth="1.15" fill="rgba(212,175,55,0.06)">
          <polygon points="462,195 572,175 572,272 462,292" />
          <polygon points="492,212 602,192 602,289 492,309" />
          <line x1="462" y1="195" x2="492" y2="212" />
          <line x1="572" y1="175" x2="602" y2="192" />
          <line x1="572" y1="272" x2="602" y2="289" />
          <line x1="462" y1="292" x2="492" y2="309" />
          {/* Internal BIM grid subdivisions */}
          <line x1="492" y1="244" x2="602" y2="224" strokeOpacity="0.45" />
          <line x1="492" y1="276" x2="602" y2="256" strokeOpacity="0.45" />
          <line x1="528" y1="205" x2="528" y2="302" strokeOpacity="0.45" />
          <line x1="565" y1="198" x2="565" y2="295" strokeOpacity="0.45" />
        </g>

        {/* Waterfront Reflection */}
        <rect x="0" y="410" width="800" height="90" fill="url(#waterRef)" />
        <line x1="0" y1="410" x2="800" y2="410" stroke="rgba(229,193,88,0.45)" strokeWidth="1.2" />
        <g stroke="#E5C158" strokeOpacity="0.22" strokeWidth="1.5">
          <line x1="395" y1="422" x2="462" y2="422" />
          <line x1="406" y1="436" x2="452" y2="436" />
          <line x1="415" y1="450" x2="442" y2="450" />
        </g>
      </svg>

      {/* Interactive Glass Callout Overlays */}
      <button
        type="button"
        onClick={onOpenBim}
        className="hidden sm:flex flex-col items-start gap-1 absolute top-6 end-6 p-3.5 rounded-xl bg-[#091224]/85 backdrop-blur-md border border-[#D4AF37]/40 hover:border-[#E5C158] transition-colors text-start max-w-[205px]"
      >
        <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#E5C158]">
          <Box className="w-3.5 h-3.5" />
          <span>5D BIM</span>
        </div>
        <div className="text-[11px] text-slate-200 leading-snug">
          {isAr ? 'تصميم · تنسيق · تنفيذ' : 'Design · Coordinate · Build'}
        </div>
        <div className="text-[10px] font-mono text-slate-400">
          {activeProject.projectNumber || activeProject.code} · {activeProject.permitNumber}
        </div>
      </button>

      <button
        type="button"
        onClick={onOpenTakeoff}
        className="hidden sm:flex flex-col items-start gap-1 absolute bottom-16 start-6 p-3.5 rounded-xl bg-[#091224]/85 backdrop-blur-md border border-white/15 hover:border-[#D4AF37]/60 transition-colors text-start max-w-[225px]"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Calculator className="w-3.5 h-3.5 text-[#E5C158]" />
          <span>{isAr ? 'نحول الرؤية إلى واقع' : 'Vision to Verified BOQ'}</span>
        </div>
        <div className="text-[11px] text-slate-300 truncate max-w-full">
          {activeProject.gisData.sectorName} ({isAr ? 'قطعة' : 'Plot'} {activeProject.gisData.plotNumber})
        </div>
      </button>
    </div>
  );
};

interface DigitalTwinShowcaseProps {
  lang: Language;
  activeProject: Project;
  onOpenBim: () => void;
  onOpenGis: () => void;
  onOpenTakeoff: () => void;
}

export const DigitalTwinShowcaseVisual: React.FC<DigitalTwinShowcaseProps> = ({
  lang,
  activeProject,
  onOpenBim,
  onOpenGis,
  onOpenTakeoff,
}) => {
  const isAr = lang === 'ar';

  return (
    <div className="relative w-full h-full min-h-[300px] rounded-2xl overflow-hidden bg-gradient-to-br from-[#0B1426] via-[#0E1A30] to-[#08101E] border border-white/10 p-5 flex flex-col justify-between">
      {/* Technical Blueprint Grid & Isometric Structural Model SVG */}
      <svg
        viewBox="0 0 640 340"
        className="w-full h-[240px] sm:h-[270px] select-none"
        aria-hidden="true"
      >
        <defs>
          <pattern id="dtGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path
              d="M 24 0 L 0 0 0 24"
              fill="none"
              stroke="rgba(148,163,184,0.08)"
              strokeWidth="1"
            />
          </pattern>
          <linearGradient id="isoTop" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient id="isoGoldGlass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E5C158" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.18" />
          </linearGradient>
        </defs>

        <rect width="640" height="340" fill="url(#dtGrid)" />

        {/* Radar / Telemetry Arc Right */}
        <g transform="translate(550, 95)" opacity="0.45">
          <circle r="54" fill="none" stroke="#38BDF8" strokeWidth="1" strokeDasharray="3 5" />
          <circle r="36" fill="none" stroke="#D4AF37" strokeWidth="1" />
          <line x1="-60" y1="0" x2="60" y2="0" stroke="rgba(148,163,184,0.3)" strokeWidth="1" />
          <line x1="0" y1="-60" x2="0" y2="60" stroke="rgba(148,163,184,0.3)" strokeWidth="1" />
        </g>

        {/* Isometric Base Slab / Plot Pad */}
        <g>
          <polygon
            points="320,285 490,225 320,165 150,225"
            fill="#162238"
            stroke="#D4AF37"
            strokeOpacity="0.5"
            strokeWidth="1.5"
          />
          <polygon points="150,225 320,285 320,296 150,236" fill="#0F182A" />
          <polygon points="320,285 490,225 490,236 320,296" fill="#0B1220" />
        </g>

        {/* Podium Mass */}
        <g>
          <polygon
            points="210,222 320,260 430,222 320,184"
            fill="#1F2E49"
            stroke="rgba(229,193,88,0.45)"
            strokeWidth="1"
          />
          <polygon points="210,222 320,260 320,235 210,197" fill="#18253C" />
          <polygon points="320,260 430,222 430,197 320,235" fill="#121D30" />
        </g>

        {/* Main Isometric Tower Structure */}
        <g>
          {/* Left Face */}
          <polygon
            points="255,212 320,234 320,76 255,54"
            fill="url(#isoGoldGlass)"
            stroke="#E5C158"
            strokeWidth="1.2"
          />
          {/* Right Face */}
          <polygon
            points="320,234 385,212 385,54 320,76"
            fill="#13223D"
            stroke="#38BDF8"
            strokeWidth="1.2"
          />
          {/* Roof Slab */}
          <polygon
            points="255,54 320,76 385,54 320,32"
            fill="url(#isoTop)"
            stroke="#E5C158"
            strokeWidth="1.2"
          />
          {/* Floor Slab Grid Lines */}
          {[0.2, 0.36, 0.52, 0.68, 0.84].map((t, i) => {
            const yMid = 76 + t * (234 - 76);
            const ySide = 54 + t * (212 - 54);
            return (
              <g key={i} stroke="rgba(255,255,255,0.28)" strokeWidth="0.9">
                <line x1="255" y1={ySide} x2="320" y2={yMid} />
                <line x1="320" y1={yMid} x2="385" y2={ySide} />
              </g>
            );
          })}
        </g>

        {/* Secondary Annex Wing */}
        <g>
          <polygon
            points="385,212 430,197 430,124 385,139"
            fill="rgba(56,189,248,0.16)"
            stroke="#38BDF8"
            strokeWidth="1"
          />
          <polygon
            points="355,126 385,139 430,124 400,111"
            fill="#1E293B"
            stroke="#38BDF8"
            strokeWidth="1"
          />
        </g>

        {/* Callout Pointer Lines */}
        <g stroke="rgba(229,193,88,0.55)" strokeWidth="1" strokeDasharray="3 3">
          <line x1="255" y1="108" x2="178" y2="108" />
          <line x1="385" y1="95" x2="455" y2="85" />
          <line x1="430" y1="185" x2="488" y2="185" />
        </g>
        <circle cx="255" cy="108" r="3" fill="#E5C158" />
        <circle cx="385" cy="95" r="3" fill="#38BDF8" />
        <circle cx="430" cy="185" r="3" fill="#E5C158" />
      </svg>

      {/* Interactive Digital Twin Callout Triggers */}
      <button
        type="button"
        onClick={onOpenBim}
        className="hidden sm:inline-flex items-center gap-1.5 absolute top-14 start-6 px-3 py-1.5 rounded-lg bg-[#081020]/90 border border-[#D4AF37]/40 hover:border-[#E5C158] text-[11px] font-mono text-[#E5C158]"
      >
        <Box className="w-3 h-3" />
        <span>DIGITAL TWIN · 5D BIM</span>
      </button>

      <button
        type="button"
        onClick={onOpenGis}
        className="hidden sm:inline-flex items-center gap-1.5 absolute top-12 end-6 px-3 py-1.5 rounded-lg bg-[#081020]/90 border border-sky-400/35 hover:border-sky-400 text-[11px] font-mono text-sky-300"
      >
        <Compass className="w-3 h-3" />
        <span>GIS · {isAr ? 'قطعة' : 'PLOT'} {activeProject.gisData.plotNumber}</span>
      </button>

      <button
        type="button"
        onClick={onOpenTakeoff}
        className="hidden sm:inline-flex items-center gap-1.5 absolute bottom-16 end-6 px-3 py-1.5 rounded-lg bg-[#081020]/90 border border-white/15 hover:border-[#D4AF37] text-[11px] font-mono text-slate-200"
      >
        <Calculator className="w-3 h-3 text-[#E5C158]" />
        <span>DATA-DRIVEN BOQ</span>
      </button>

      {/* Bottom Active Project Context Bar */}
      <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="text-slate-300 truncate max-w-[400px]">
          <span className="font-mono text-[#E5C158] me-2">
            {activeProject.projectNumber || activeProject.code}
          </span>
          <span>{isAr ? activeProject.name : activeProject.nameEn}</span>
        </div>
        <button
          type="button"
          onClick={onOpenBim}
          className="text-[#E5C158] hover:underline font-medium whitespace-nowrap"
        >
          {isAr ? 'فتح النموذج التفاعلي ←' : 'Open Interactive 3D →'}
        </button>
      </div>
    </div>
  );
};

export const ProjectCardArchitecturalThumb: React.FC<{ variant: 'madam' | 'kalba' | 'dhaid' }> = ({
  variant,
}) => {
  return (
    <svg
      viewBox="0 0 360 150"
      className="w-full h-36 object-cover select-none"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`bg-${variant}`} x1="0" y1="0" x2="1" y2="1">
          <stop
            offset="0%"
            stopColor={variant === 'kalba' ? '#0B2239' : variant === 'dhaid' ? '#1A1625' : '#0B1528'}
          />
          <stop offset="100%" stopColor="#060B16" />
        </linearGradient>
      </defs>
      <rect width="360" height="150" fill={`url(#bg-${variant})`} />
      {variant === 'madam' && (
        <g>
          <path d="M0 120 Q180 95 360 120 L360 150 L0 150 Z" fill="#091120" />
          <rect x="75" y="45" width="75" height="75" fill="#13223D" stroke="#D4AF37" strokeOpacity="0.6" />
          <rect x="150" y="30" width="90" height="90" fill="#1B2E4E" stroke="#E5C158" strokeOpacity="0.8" />
          <rect x="240" y="65" width="55" height="55" fill="#101C33" stroke="#38BDF8" strokeOpacity="0.5" />
          <line x1="165" y1="50" x2="225" y2="50" stroke="#E5C158" strokeWidth="1.5" strokeOpacity="0.6" />
          <line x1="165" y1="68" x2="225" y2="68" stroke="#E5C158" strokeWidth="1.5" strokeOpacity="0.6" />
          <line x1="165" y1="86" x2="225" y2="86" stroke="#E5C158" strokeWidth="1.5" strokeOpacity="0.6" />
        </g>
      )}
      {variant === 'kalba' && (
        <g>
          <rect x="0" y="114" width="360" height="36" fill="#07182E" />
          <line x1="0" y1="114" x2="360" y2="114" stroke="#38BDF8" strokeOpacity="0.45" />
          <path
            d="M70 114 L95 48 L155 48 L180 114 Z"
            fill="#142B47"
            stroke="#E5C158"
            strokeOpacity="0.7"
          />
          <path
            d="M175 114 L205 32 L265 42 L285 114 Z"
            fill="#1A3557"
            stroke="#38BDF8"
            strokeOpacity="0.65"
          />
          <circle cx="290" cy="36" r="14" fill="#D4AF37" fillOpacity="0.22" />
        </g>
      )}
      {variant === 'dhaid' && (
        <g>
          <rect x="0" y="118" width="360" height="32" fill="#090F1E" />
          <path d="M55 118 L55 58 L295 58 L295 118 Z" fill="#162238" stroke="#D4AF37" strokeOpacity="0.55" />
          <path d="M85 58 L115 36 L235 36 L265 58 Z" fill="#1F304D" stroke="#E5C158" strokeOpacity="0.75" />
          {[75, 115, 155, 195, 235].map((x, idx) => (
            <rect
              key={idx}
              x={x}
              y="74"
              width="28"
              height="32"
              fill="#0B1324"
              stroke="#E5C158"
              strokeOpacity="0.55"
            />
          ))}
        </g>
      )}
    </svg>
  );
};
