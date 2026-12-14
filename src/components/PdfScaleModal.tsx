import React, { useState } from 'react';
import { Ruler, X } from 'lucide-react';
import { Language } from '../types/bunyan';
import {
  DEFAULT_POINTS_PER_METER,
  SCALE_PRESETS,
} from '../utils/pdfMeasurementMath';

interface PdfScaleModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  currentPpm: number;
  currentScaleLabel: string;
  calibrationLineDistancePts: number | null;
  onApplyPreset: (ppm: number, label: string) => void;
  onApplyTwoPointCalibration: (knownMeters: number) => void;
  onStartTwoPointPick: () => void;
}

export const PdfScaleModal: React.FC<PdfScaleModalProps> = ({
  isOpen,
  onClose,
  lang,
  currentPpm,
  currentScaleLabel,
  calibrationLineDistancePts,
  onApplyPreset,
  onApplyTwoPointCalibration,
  onStartTwoPointPick,
}) => {
  const isAr = lang === 'ar';
  const [knownMeters, setKnownMeters] = useState(5.0);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050B18]/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md holo-card rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-cyan-500/20">
          <div className="flex items-center gap-2">
            <Ruler className="w-4 h-4 text-cyan-600 dark:text-[#00F0FF]" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isAr ? 'معايرة مقياس المخطط الهندسي' : 'Engineering Scale Calibration'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/80"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs flex justify-between">
            <span className="text-slate-500">{isAr ? 'المقياس الحالي:' : 'Active Scale:'}</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {currentScaleLabel} ({currentPpm.toFixed(2)} pts/m)
            </span>
          </div>

          {/* 72-DPI Scale Presets */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isAr ? 'المقاييس القياسية (72 DPI PDF)' : 'Standard 72-DPI PDF Presets'}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {SCALE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    onApplyPreset(preset.pointsPerMeter, preset.label);
                    onClose();
                  }}
                  className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-amber-500 bg-white dark:bg-slate-800 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 transition-colors"
                >
                  <div>{preset.label}</div>
                  <div className="text-[10px] text-slate-400">
                    {preset.pointsPerMeter.toFixed(1)} pt/m
                  </div>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  onApplyPreset(40, '1:100 (SVG)');
                  onClose();
                }}
                className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-amber-500 bg-white dark:bg-slate-800 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 transition-colors"
              >
                <div>1:100 SVG</div>
                <div className="text-[10px] text-slate-400">40.0 px/m</div>
              </button>
            </div>
          </div>

          {/* Two-Point Calibration */}
          <div className="p-4 rounded-xl border border-cyan-500/30 bg-cyan-500/5 space-y-3">
            <div className="text-xs font-semibold text-cyan-700 dark:text-[#00F0FF]">
              {isAr
                ? 'المعايرة الميدانية بنقطتين (Reference Line)'
                : 'Two-Point Reference Line Calibration'}
            </div>
            {calibrationLineDistancePts ? (
              <div className="space-y-3">
                <div className="text-xs text-slate-600 dark:text-slate-300 font-mono">
                  {isAr ? 'طول الخط الملتقط:' : 'Measured span:'}{' '}
                  {calibrationLineDistancePts.toFixed(2)} pts
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    value={knownMeters}
                    onChange={(e) => setKnownMeters(Number(e.target.value))}
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-cyan-500/25 bg-white dark:bg-[#080F1F] text-sm font-mono"
                  />
                  <span className="text-xs font-mono text-slate-500">m</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onApplyTwoPointCalibration(knownMeters);
                    onClose();
                  }}
                  className="w-full py-2 rounded-lg bg-gradient-to-r from-[#00F0FF] to-[#1677FF] text-[#050B18] text-xs font-bold shadow-lg shadow-cyan-500/20 hover:brightness-110 transition-all"
                >
                  {isAr ? 'اعتماد المقياس المحسوب' : 'Apply Calibrated Scale'}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {isAr
                    ? 'انقر لالتقاط نقطتين على أي بُعد معلوم في المخطط (مثلاً 5.0 م أو 10.0 م) لحساب معامل التحويل بدقة.'
                    : 'Pick two points across any known dimension on the sheet (e.g. a 5.0m wall or grid span) to calibrate.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onStartTwoPointPick();
                    onClose();
                  }}
                  className="w-full py-2 rounded-lg bg-gradient-to-r from-[#00F0FF] to-[#1677FF] text-[#050B18] text-xs font-bold shadow-lg shadow-cyan-500/20 hover:brightness-110 transition-all"
                >
                  {isAr ? 'رسم خط المعايرة على المخطط' : 'Draw 2-Point Reference Line'}
                </button>
              </div>
            )}
          </div>

          <div className="text-[11px] font-mono text-slate-400 text-center">
            Default 1:100 PDF Matrix = {DEFAULT_POINTS_PER_METER} pt/m
          </div>
        </div>
      </div>
    </div>
  );
};
