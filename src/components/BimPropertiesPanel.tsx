import React from 'react';
import { Box, Calculator, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  BIM_CATEGORY_LABELS,
  CATEGORY_LABELS,
  formatAED,
  formatNum,
} from '../i18n/translations';
import { BimElement, Language } from '../types/bunyan';

interface BimPropertiesPanelProps {
  lang: Language;
  element: BimElement | null;
  onSyncElementToTakeoff?: (el: BimElement) => void;
}

export const BimPropertiesPanel: React.FC<BimPropertiesPanelProps> = ({
  lang,
  element,
  onSyncElementToTakeoff,
}) => {
  const isAr = lang === 'ar';

  if (!element) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center holo-card rounded-2xl">
        <Box className="w-8 h-8 text-sky-600 dark:text-[#00F0FF] mb-2" />
        <div className="text-sm font-medium text-slate-800 dark:text-white">
          {isAr ? 'اختر عنصراً من النموذج ثلاثي الأبعاد' : 'Select a 3D BIM Element'}
        </div>
        <p className="text-xs text-slate-500 mt-1">
          {isAr
            ? 'انقر على أي عمود أو جدار أو بلاطة لعرض الخصائص الهندسية والربط المالي 5D BOQ.'
            : 'Click any structural, architectural, or MEP element to inspect geometry and 5D cost linkage.'}
        </p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col holo-card rounded-2xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-semibold text-sky-600 dark:text-[#00F0FF]">
            {element.tag} · {BIM_CATEGORY_LABELS[element.category][lang]}
          </span>
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-medium ${
              element.verificationStatus === 'verified'
                ? 'text-emerald-600 dark:text-[#00E5A8]'
                : 'text-amber-600 dark:text-[#D6A64F]'
            }`}
          >
            {element.verificationStatus === 'verified' ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5" />
            )}
            <span>{element.verificationStatus}</span>
          </span>
        </div>
        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
          {isAr ? element.name : element.nameEn}
        </h4>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        {/* Geometry & Deductions */}
        <div className="space-y-2">
          <div className="font-semibold text-slate-700 dark:text-slate-300">
            {isAr ? 'الكميات الهندسية والخصومات' : 'Geometry & Opening Deductions'}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
              <span className="text-slate-500 block">{isAr ? 'المساحة الإجمالية' : 'Gross Area'}</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {formatNum(element.grossAreaM2)} m²
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
              <span className="text-slate-500 block">{isAr ? 'خصم الفتحات' : 'Void Deduction'}</span>
              <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                -{formatNum(element.deductedOpeningAreaM2)} m²
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
              <span className="text-slate-500 block">{isAr ? 'المساحة الصافية' : 'Net Area'}</span>
              <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                {formatNum(element.netAreaM2)} m²
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
              <span className="text-slate-500 block">{isAr ? 'الحجم الخرساني' : 'Volume'}</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {formatNum(element.volumeM3)} m³
              </span>
            </div>
          </div>
        </div>

        {/* Void Cutouts if any */}
        {element.voidCutouts && element.voidCutouts.length > 0 && (
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-700 dark:text-slate-300">
              {isAr ? 'الفتحات المخصومة (Void Cutouts)' : 'Deducted Void Cutouts'}
            </div>
            {element.voidCutouts.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between py-1.5 px-2.5 rounded bg-slate-50 dark:bg-slate-800/50"
              >
                <span className="text-slate-700 dark:text-slate-300">{v.label}</span>
                <span className="font-mono text-rose-500">
                  {v.widthM}×{v.heightM}m (-{v.areaM2} m²)
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Structural / Material Spec */}
        <div className="space-y-1.5">
          <div className="font-semibold text-slate-700 dark:text-slate-300">
            {isAr ? 'المواصفات الفنية والمواد' : 'Technical Specifications'}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg px-3">
            <div className="py-2 flex justify-between">
              <span className="text-slate-500">{isAr ? 'المستوى' : 'Level'}</span>
              <span className="font-mono text-slate-900 dark:text-slate-100">{element.level}</span>
            </div>
            {element.concreteGrade && (
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">{isAr ? 'رتبة الخرسانة' : 'Concrete Grade'}</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {element.concreteGrade}
                </span>
              </div>
            )}
            {element.rebarSpec && (
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">{isAr ? 'التسليح' : 'Rebar Spec'}</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {element.rebarSpec} ({element.rebarTons ?? 0} t)
                </span>
              </div>
            )}
            {element.materialName && (
              <div className="py-2 flex justify-between gap-2">
                <span className="text-slate-500">{isAr ? 'المادة' : 'Material'}</span>
                <span className="text-end text-slate-900 dark:text-slate-100">
                  {element.materialName}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 5D BOQ Linkage */}
        <div className="p-3 rounded-lg bg-amber-500/5 border border-amber-500/30 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-amber-700 dark:text-amber-400">
              5D BOQ Linkage ({element.boqItemId})
            </span>
            <span className="font-mono text-slate-600 dark:text-slate-300">
              {CATEGORY_LABELS[element.boqCategory][lang]}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">{isAr ? 'سعر الوحدة' : 'Unit Rate'}</span>
            <span className="font-mono text-slate-900 dark:text-slate-100">
              {formatAED(element.unitRate, lang)}
            </span>
          </div>
          <div className="flex items-center justify-between pt-1 border-t border-amber-500/20">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {isAr ? 'التكلفة التقديرية 5D' : 'Estimated 5D Cost'}
            </span>
            <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
              {formatAED(element.estimatedCost, lang)}
            </span>
          </div>
        </div>

        {onSyncElementToTakeoff && (
          <button
            type="button"
            onClick={() => onSyncElementToTakeoff(element)}
            className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-amber-600 text-white text-xs font-medium transition-colors"
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>
              {isAr ? 'ترحيل البند إلى حصر الكميات 5D' : 'Push Element to Takeoff BOQ'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
