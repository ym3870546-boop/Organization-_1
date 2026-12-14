import React from 'react';
import { FileSpreadsheet, Printer, X } from 'lucide-react';
import { CATEGORY_LABELS, formatAED, formatNum } from '../i18n/translations';
import {
  Language,
  Project,
  RateLibraryItem,
  TakeoffMeasurement,
  TakeoffProjectSummary,
} from '../types/bunyan';
import { exportTakeoffToExcel } from '../utils/TakeoffExportEngine';

interface PdfTakeoffBoqModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  project: Project;
  measurements: TakeoffMeasurement[];
  summary: TakeoffProjectSummary;
  rateLibrary: RateLibraryItem[];
  overheadPct: number;
  profitPct: number;
  onOverheadChange: (val: number) => void;
  onProfitChange: (val: number) => void;
  onOpenPrintReport: () => void;
}

export const PdfTakeoffBoqModal: React.FC<PdfTakeoffBoqModalProps> = ({
  isOpen,
  onClose,
  lang,
  project,
  measurements,
  summary,
  rateLibrary,
  overheadPct,
  profitPct,
  onOverheadChange,
  onProfitChange,
  onOpenPrintReport,
}) => {
  const isAr = lang === 'ar';
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050B18]/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col holo-card rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-cyan-500/20">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isAr
                ? 'ملخص جدول الكميات 5D BOQ وضريبة القيمة المضافة (5% UAE VAT)'
                : '5D BOQ Summary & UAE 5% VAT Financial Breakdown'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              {project.code} · {measurements.length} {isAr ? 'بنود قياس' : 'measured items'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportTakeoffToExcel(project, measurements, summary, rateLibrary)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{isAr ? 'تصدير Excel (.xlsx)' : 'Export Excel'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPrintReport();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#00F0FF] to-[#1677FF] text-[#050B18] font-bold text-xs shadow-lg shadow-cyan-500/20 hover:brightness-110 transition-all"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isAr ? 'تقرير PDF للطباعة' : 'Print / PDF Report'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/80"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* Overhead & Profit Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600 dark:text-slate-300">
                  {isAr ? 'المصاريف الإدارية والإشراف (Overhead %)' : 'Site Overhead (%)'}
                </span>
                <span className="font-mono font-semibold text-amber-600">{overheadPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={25}
                step={0.5}
                value={overheadPct}
                onChange={(e) => onOverheadChange(Number(e.target.value))}
                className="w-full accent-amber-600"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600 dark:text-slate-300">
                  {isAr ? 'هامش ربح المقاول (Profit %)' : 'Contractor Margin (%)'}
                </span>
                <span className="font-mono font-semibold text-amber-600">{profitPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={25}
                step={0.5}
                value={profitPct}
                onChange={(e) => onProfitChange(Number(e.target.value))}
                className="w-full accent-amber-600"
              />
            </div>
          </div>

          {/* Category Breakdown Table */}
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 text-start font-medium">{isAr ? 'البند / التخصص' : 'Discipline'}</th>
                  <th className="py-2.5 px-4 text-center font-medium">{isAr ? 'عدد القياسات' : 'Items'}</th>
                  <th className="py-2.5 px-4 text-end font-medium">{isAr ? 'مجموع الكميات' : 'Net Quantity'}</th>
                  <th className="py-2.5 px-4 text-end font-medium">{isAr ? 'التكلفة المباشرة (د.إ)' : 'Subtotal (AED)'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {summary.categoryBreakdown.map((row) => (
                  <tr key={row.category}>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {CATEGORY_LABELS[row.category][lang]}
                    </td>
                    <td className="py-3 px-4 text-center font-mono text-xs text-slate-500">
                      {row.measurementCount}
                    </td>
                    <td className="py-3 px-4 text-end font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                      {formatNum(row.totalQuantity, 2)}
                    </td>
                    <td className="py-3 px-4 text-end font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatAED(row.subtotalAED, lang)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Financial Totals Ladder */}
          <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">
                {isAr ? 'إجمالي الأعمال المباشرة (Subtotal)' : 'Direct Works Subtotal'}
              </span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatAED(summary.subtotalAED, lang)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">
                {isAr ? `المصاريف الإدارية (${summary.overheadPercentage}%)` : `Overhead (${summary.overheadPercentage}%)`}
              </span>
              <span className="font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                {formatAED(summary.overheadAED, lang)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">
                {isAr ? `ربح المقاول (${summary.profitPercentage}%)` : `Profit (${summary.profitPercentage}%)`}
              </span>
              <span className="font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                {formatAED(summary.profitAED, lang)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">
                {isAr ? 'ضريبة القيمة المضافة الإماراتية (5% VAT)' : 'UAE VAT (5%)'}
              </span>
              <span className="font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                {formatAED(summary.vatAED, lang)}
              </span>
            </div>
            <div className="flex justify-between pt-3 border-t border-slate-200 dark:border-slate-700 text-base">
              <span className="font-bold text-slate-900 dark:text-slate-100">
                {isAr ? 'الإجمالي النهائي المعتمد (Grand Total)' : 'Grand Total (Incl. 5% UAE VAT)'}
              </span>
              <span className="font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                {formatAED(summary.grandTotalAED, lang)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
