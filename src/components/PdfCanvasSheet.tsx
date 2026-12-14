import React from 'react';
import { TakeoffSheet } from '../types/bunyan';

interface PdfCanvasSheetProps {
  sheet: TakeoffSheet;
  zoom: number;
}

export const PdfCanvasSheet: React.FC<PdfCanvasSheetProps> = ({ sheet, zoom }) => {
  const w = sheet.width * zoom;
  const h = sheet.height * zoom;

  if (sheet.sourceKind === 'image' && sheet.imageDataUrl) {
    return (
      <img
        src={sheet.imageDataUrl}
        alt={sheet.titleEn}
        style={{ width: `${w}px`, height: `${h}px` }}
        className="block object-contain bg-white shadow-lg select-none pointer-events-none"
        referrerPolicy="no-referrer"
      />
    );
  }

  // Pre-calibrated crisp engineering blueprint SVG (1000 x 760 @ 40 px/m = 25m x 19m)
  const preset = sheet.svgPreset || 'A-101';

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${sheet.width} ${sheet.height}`}
      className="block bg-[#F8FAFC] shadow-lg select-none"
    >
      <defs>
        <pattern id="engGrid40" width="40" height="40" patternUnits="userSpaceOnUse">
          <path
            d="M 40 0 L 0 0 0 40"
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="0.6"
          />
        </pattern>
      </defs>

      <rect width={sheet.width} height={sheet.height} fill="#FFFFFF" />
      <rect width={sheet.width} height={sheet.height} fill="url(#engGrid40)" />

      {/* Outer Sharjah Engineering Sheet Border */}
      <rect
        x="20"
        y="20"
        width={sheet.width - 40}
        height={sheet.height - 40}
        fill="none"
        stroke="#0F172A"
        strokeWidth="2"
      />

      {/* Structural Grid Axes A-D & 1-4 */}
      {[180, 393, 606, 820].map((gx, i) => (
        <g key={`gx-${i}`}>
          <line
            x1={gx}
            y1="80"
            x2={gx}
            y2="660"
            stroke="#94A3B8"
            strokeWidth="0.9"
            strokeDasharray="6 4"
          />
          <circle cx={gx} cy="64" r="13" fill="#0F172A" />
          <text
            x={gx}
            y="68"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="11"
            fontFamily="monospace"
          >
            {String.fromCharCode(65 + i)}
          </text>
        </g>
      ))}
      {[180, 313, 446, 580].map((gy, i) => (
        <g key={`gy-${i}`}>
          <line
            x1="100"
            y1={gy}
            x2="900"
            y2={gy}
            stroke="#94A3B8"
            strokeWidth="0.9"
            strokeDasharray="6 4"
          />
          <circle cx="84" cy={gy} r="13" fill="#0F172A" />
          <text
            x="84"
            y={gy + 4}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="11"
            fontFamily="monospace"
          >
            {i + 1}
          </text>
        </g>
      ))}

      {/* Main Villa Footprint: x=180..820 (16m), y=180..580 (10m) at 40 px/m */}
      {preset === 'A-101' && (
        <g>
          {/* External 200mm Thermal Walls */}
          <rect
            x="180"
            y="180"
            width="640"
            height="400"
            fill="rgba(241,245,249,0.55)"
            stroke="#0F172A"
            strokeWidth="7"
          />
          {/* Internal Partition Walls */}
          <line x1="540" y1="180" x2="540" y2="580" stroke="#334155" strokeWidth="4" />
          <line x1="180" y1="420" x2="820" y2="420" stroke="#334155" strokeWidth="4" />
          {/* Entrance Opening */}
          <rect x="420" y="172" width="160" height="16" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2" />
          {/* Room Labels */}
          <text x="360" y="300" textAnchor="middle" fill="#1E293B" fontSize="15" fontWeight="bold" fontFamily="sans-serif">
            MAJLIS & RECEPTION (9.0m x 6.0m)
          </text>
          <text x="680" y="300" textAnchor="middle" fill="#1E293B" fontSize="14" fontWeight="bold" fontFamily="sans-serif">
            DINING & STAIRCASE
          </text>
          <text x="360" y="505" textAnchor="middle" fill="#1E293B" fontSize="14" fontWeight="bold" fontFamily="sans-serif">
            FAMILY LIVING
          </text>
          <text x="680" y="505" textAnchor="middle" fill="#1E293B" fontSize="14" fontWeight="bold" fontFamily="sans-serif">
            KITCHEN & SERVICE
          </text>
        </g>
      )}

      {preset === 'S-101' && (
        <g>
          {/* Excavation Boundary */}
          <rect
            x="160"
            y="160"
            width="680"
            height="440"
            fill="rgba(180,83,9,0.05)"
            stroke="#B45309"
            strokeWidth="2"
            strokeDasharray="8 4"
          />
          {/* Tie Beams */}
          {[180, 313, 446, 580].map((y, idx) => (
            <line key={`tbx-${idx}`} x1="180" y1={y} x2="820" y2={y} stroke="#475569" strokeWidth="5" />
          ))}
          {[180, 393, 606, 820].map((x, idx) => (
            <line key={`tby-${idx}`} x1={x} y1="180" x2={x} y2="580" stroke="#475569" strokeWidth="5" />
          ))}
          {/* Pad Footings + Columns */}
          {[180, 393, 606, 820].map((cx, ix) =>
            [180, 313, 446, 580].map((cy, iy) => (
              <g key={`fnd-${ix}-${iy}`}>
                <rect
                  x={cx - 28}
                  y={cy - 28}
                  width="56"
                  height="56"
                  fill="rgba(100,116,139,0.18)"
                  stroke="#334155"
                  strokeWidth="1.8"
                />
                <rect x={cx - 8} y={cy - 11} width="16" height="22" fill="#0F172A" />
              </g>
            ))
          )}
        </g>
      )}

      {preset === 'E-101' && (
        <g>
          <rect x="180" y="180" width="640" height="400" fill="none" stroke="#64748B" strokeWidth="3" />
          <line x1="540" y1="180" x2="540" y2="580" stroke="#94A3B8" strokeWidth="2" />
          <line x1="180" y1="420" x2="820" y2="420" stroke="#94A3B8" strokeWidth="2" />
          {/* Electrical DB */}
          <rect x="546" y="388" width="24" height="24" fill="#DC2626" />
          <text x="580" y="404" fill="#DC2626" fontSize="11" fontFamily="monospace" fontWeight="bold">
            SEWA MDB-01
          </text>
          {/* LED Ceiling Points Grid */}
          {[240, 360, 480, 640, 740].map((lx) =>
            [240, 360, 490].map((ly) => (
              <g key={`led-${lx}-${ly}`}>
                <circle cx={lx} cy={ly} r="8" fill="none" stroke="#CA8A04" strokeWidth="2" />
                <line x1={lx - 6} y1={ly - 6} x2={lx + 6} y2={ly + 6} stroke="#CA8A04" strokeWidth="1.5" />
                <line x1={lx + 6} y1={ly - 6} x2={lx - 6} y2={ly + 6} stroke="#CA8A04" strokeWidth="1.5" />
              </g>
            ))
          )}
        </g>
      )}

      {preset === 'M-101' && (
        <g>
          <rect x="180" y="180" width="640" height="400" fill="none" stroke="#64748B" strokeWidth="3" />
          {/* Main UPVC Drainage Line */}
          <polyline
            points="220,500 520,500 760,500 760,260"
            fill="none"
            stroke="#0284C7"
            strokeWidth="4"
          />
          {/* GI HVAC Trunk */}
          <rect x="220" y="270" width="480" height="24" fill="rgba(6,182,212,0.2)" stroke="#0891B2" strokeWidth="2" />
          <text x="460" y="286" textAnchor="middle" fill="#0E7490" fontSize="11" fontFamily="monospace" fontWeight="bold">
            CHILLED/DX GI DUCT 600x300
          </text>
          <text x="480" y="524" textAnchor="middle" fill="#0369A1" fontSize="11" fontFamily="monospace" fontWeight="bold">
            160mm UPVC MAIN DRAINAGE HEADER
          </text>
        </g>
      )}

      {/* Title Block & Calibrated Scale Bar (40 px = 1m => 200px = 5m) */}
      <g transform="translate(44, 678)">
        <rect x="0" y="0" width="200" height="10" fill="none" stroke="#0F172A" strokeWidth="1.5" />
        <rect x="0" y="0" width="100" height="10" fill="#0F172A" />
        <text x="0" y="-6" fill="#0F172A" fontSize="10" fontFamily="monospace" fontWeight="bold">
          CALIBRATED SCALE 1:100 (40 px/m) · 0m ——— 2.5m ——— 5.0m
        </text>
      </g>

      <g transform="translate(650, 650)">
        <rect x="0" y="0" width="320" height="82" fill="#F1F5F9" stroke="#0F172A" strokeWidth="1.5" />
        <text x="12" y="24" fill="#0F172A" fontSize="13" fontWeight="bold" fontFamily="monospace">
          SHEET {sheet.code} — {sheet.titleEn}
        </text>
        <text x="12" y="46" fill="#475569" fontSize="11" fontFamily="monospace">
          SHARJAH MUNICIPALITY · UNIFIED REGISTRY
        </text>
        <text x="12" y="66" fill="#B45309" fontSize="11" fontWeight="bold" fontFamily="monospace">
          SCALE {sheet.scaleLabel} · {sheet.pixelsPerMeter} PX/M
        </text>
      </g>
    </svg>
  );
};
