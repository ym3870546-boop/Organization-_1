import React, { useEffect, useState } from 'react';
import { AlertTriangle, Lock, ShieldCheck, Unlock, X } from 'lucide-react';
import { formatAED } from '../i18n/translations';
import {
  BimCalibrationData,
  DrawingAnalysisReport,
  Language,
} from '../types/bunyan';

interface BimAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  report: DrawingAnalysisReport | null;
  calibration: BimCalibrationData;
  onUnlockCalibration: (nextCal: BimCalibrationData) => void;
}

export const BimAuditModal: React.FC<BimAuditModalProps> = ({
  isOpen,
  onClose,
  lang,
  report,
  calibration,
  onUnlockCalibration,
}) => {
  const isAr = lang === 'ar';
  const [scaleRatioLabel, setScaleRatioLabel] = useState(
    calibration.scaleRatioLabel || '1:100'
  );
  const [refMeters, setRefMeters] = useState(calibration.referenceLengthM || 10);

  useEffect(() => {
    if (isOpen) {
      setScaleRatioLabel(calibration.scaleRatioLabel || '1:100');
      setRefMeters(calibration.referenceLengthM || 10);
    }
  }, [isOpen, calibration]);

  if (!isOpen) return null;

  const handleConfirmUnlock = () => {
    onUnlockCalibration({
      isCalibrated: true,
      scaleRatioLabel,
      referenceLengthM: Number(refMeters) || 10,
      measuredUnits: (Number(refMeters) || 10) * 40,
      calibratedAt: new Date().toISOString().slice(0, 10),
      calibratedBy: 'Lead Structural Engineer',
      boqUnlocked: true,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050B18]/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl holo-card rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-sky-600 dark:text-[#00F0FF]" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {isAr
                ? 'تقرير تدقيق المخططات ومعايرة مقياس 5D BIM'
                : 'BIM Extraction Audit & Scale Calibration Gate'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {report ? (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-mono text-slate-500">
                    {report.sourceType.toUpperCase()} · {report.fileName}
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {report.modelBadge}
                  </div>
                </div>
                <div className="text-end">
                  <div className="text-xs text-slate-500">
                    {isAr ? 'نسبة الثقة الهندسية' : 'Extraction Confidence'}
                  </div>
                  <div className="text-lg font-mono font-bold text-amber-600 dark:text-amber-400">
                    {report.confidenceScore}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-200 dark:border-slate-700">
                <div>
                  <span className="text-slate-500 block">{isAr ? 'العناصر' : 'Elements'}</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {report.elementCount}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">{isAr ? 'الحالة' : 'Status'}</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {report.overallStatus}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">{isAr ? 'التكلفة التقديرية' : '5D Cost'}</span>
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatAED(report.totalEstimatedCostAED, lang)}
                  </span>
                </div>
              </div>

              {report.warnings.length > 0 && (
                <div className="space-y-1.5 pt-2">
                  {report.warnings.map((w, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 p-2.5 rounded-lg"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
              {isAr
                ? 'النموذج الحالي تم توليده وفق المعايير الإنشائية المعتمدة لبلدية الشارقة (BIM VERIFIED).'
                : 'Active parametric Sharjah Villa model is verified against municipal structural rules (BIM VERIFIED).'}
            </div>
          )}

          {/* Calibration Gate */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {calibration.boqUnlocked ? (
                  <Unlock className="w-4 h-4 text-emerald-500" />
                ) : (
                  <Lock className="w-4 h-4 text-amber-500" />
                )}
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isAr ? 'بوابة معايرة المقياس واعتماد 5D BOQ' : 'Scale Calibration Lock & BOQ Unlock'}
                </span>
              </div>
              <span
                className={`text-xs font-mono font-semibold ${
                  calibration.boqUnlocked
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {calibration.boqUnlocked ? 'UNLOCKED' : 'CALIBRATION REQUIRED'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  {isAr ? 'مقياس الرسم المعتمد' : 'Drawing Scale Ratio'}
                </label>
                <select
                  value={scaleRatioLabel}
                  onChange={(e) => setScaleRatioLabel(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
                >
                  <option value="1:20">1:20</option>
                  <option value="1:50">1:50</option>
                  <option value="1:100">1:100</option>
                  <option value="1:200">1:200</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  {isAr ? 'طول المرجع المعاير (متر)' : 'Reference Dimension (m)'}
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={refMeters}
                  onChange={(e) => setRefMeters(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                {isAr ? 'إغلاق' : 'Close'}
              </button>
              <button
                type="button"
                onClick={handleConfirmUnlock}
                className="px-4 py-2 rounded-xl bg-gradient-to-l from-[#00F0FF] to-[#1677FF] hover:brightness-110 text-[#050B18] text-xs font-bold transition-all"
              >
                {isAr ? 'اعتماد المقياس وفتح جدول 5D BOQ' : 'Confirm Calibration & Unlock 5D BOQ'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
