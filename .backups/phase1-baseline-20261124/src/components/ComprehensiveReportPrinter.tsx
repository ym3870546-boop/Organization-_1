import React, { useRef, useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import {
  CATEGORY_LABELS,
  formatAED,
  formatNum,
  PROJECT_STATUS_LABELS,
} from '../i18n/translations';
import {
  Language,
  Project,
  TakeoffMeasurement,
  TakeoffProjectSummary,
} from '../types/bunyan';
import { exportElementToPdf } from '../utils/TakeoffExportEngine';
import { NeonButton } from './design-system/CorePrimitives';
import { ReportTemplate } from './design-system/ReportTemplate';

interface ComprehensiveReportPrinterProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  project: Project;
  measurements: TakeoffMeasurement[];
  summary: TakeoffProjectSummary;
}

export const ComprehensiveReportPrinter: React.FC<ComprehensiveReportPrinterProps> = ({
  isOpen,
  onClose,
  lang,
  project,
  measurements,
  summary,
}) => {
  const isAr = lang === 'ar';
  const reportRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);

  if (!isOpen) return null;

  const handleDownloadPdf = async () => {
    if (!reportRef.current) return;
    setExporting(true);
    try {
      await exportElementToPdf(
        reportRef.current,
        `Bunyan_${project.projectNumber || project.code}_5D_BOQ_Report.pdf`
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050B18]/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl h-[90vh] flex flex-col holo-card rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-200 dark:border-white/10 no-print">
          <div className="text-sm font-bold text-slate-900 dark:text-white">
            {isAr
              ? 'معاينة تقرير الكميات 5D BOQ الرسمي (A4 Print-Ready)'
              : 'A4 Engineering & 5D BOQ Report Preview'}
          </div>
          <div className="flex items-center gap-2">
            <NeonButton
              variant="cyan"
              size="sm"
              icon={Download}
              disabled={exporting}
              onClick={handleDownloadPdf}
            >
              {exporting
                ? isAr
                  ? 'جاري التصدير...'
                  : 'Generating PDF...'
                : isAr
                  ? 'حفظ كملف PDF'
                  : 'Save PDF'}
            </NeonButton>
            <NeonButton
              variant="ghost"
              size="sm"
              icon={Printer}
              onClick={() => window.print()}
            >
              {isAr ? 'طباعة' : 'Print'}
            </NeonButton>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-200/80 dark:bg-[#050B18]/90">
          <ReportTemplate
            lang={lang}
            reportRef={reportRef}
            reportTitle={
              isAr
                ? 'تقرير حصر الكميات الهندسي وجدول التكلفة 5D BOQ'
                : 'Engineering Quantity Takeoff & 5D BOQ Report'
            }
            reportSubtitle={`${project.projectNumber || project.code} — ${
              isAr ? project.name : project.nameEn
            }`}
            referenceCode={`BNY-BOQ-${project.projectNumber || project.code}`}
            metadataPairs={[
              {
                label: isAr ? 'المالك / القطعة' : 'Owner / Plot',
                value: `${project.ownerName} · #${project.gisData.plotNumber}`,
              },
              {
                label: isAr ? 'الاستشاري' : 'Consultant',
                value: project.consultantOffice,
              },
              {
                label: isAr ? 'المهندس المقيم' : 'Resident Engineer',
                value: project.residentEngineer,
              },
              {
                label: isAr ? 'إجازة البناء والحالة' : 'Permit & Status',
                value: `${project.permitNumber} · ${
                  project.municipalStatusLabel || PROJECT_STATUS_LABELS[project.status][lang]
                }`,
              },
            ]}
          >
            <div>
              <h2 className="text-sm font-bold mb-2 text-slate-900">
                {isAr
                  ? 'جدول الكميات المستخرج من المخططات (BOQ)'
                  : 'Extracted Takeoff Bill of Quantities'}
              </h2>
              {measurements.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-lg">
                  {isAr
                    ? 'لا توجد قياسات مسجلة على هذا المشروع بعد.'
                    : 'No takeoff measurements recorded for this project yet.'}
                </div>
              ) : (
                <table className="w-full text-xs border border-slate-300">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="py-2 px-2.5 text-start border-b border-slate-300">
                        {isAr ? 'الرمز' : 'Code'}
                      </th>
                      <th className="py-2 px-2.5 text-start border-b border-slate-300">
                        {isAr ? 'البيان' : 'Description'}
                      </th>
                      <th className="py-2 px-2.5 text-start border-b border-slate-300">
                        {isAr ? 'التصنيف' : 'Category'}
                      </th>
                      <th className="py-2 px-2.5 text-end border-b border-slate-300">
                        {isAr ? 'الكمية' : 'Qty'}
                      </th>
                      <th className="py-2 px-2.5 text-end border-b border-slate-300">
                        {isAr ? 'السعر' : 'Rate'}
                      </th>
                      <th className="py-2 px-2.5 text-end border-b border-slate-300">
                        {isAr ? 'الإجمالي (AED)' : 'Total (AED)'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {measurements.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2 px-2.5 font-mono">{m.rateItemId}</td>
                        <td className="py-2 px-2.5">{isAr ? m.label : m.labelEn}</td>
                        <td className="py-2 px-2.5">{CATEGORY_LABELS[m.category][lang]}</td>
                        <td className="py-2 px-2.5 text-end font-mono">
                          {formatNum(m.finalQuantity, 2)} {m.unit}
                        </td>
                        <td className="py-2 px-2.5 text-end font-mono">{m.unitRateAED}</td>
                        <td className="py-2 px-2.5 text-end font-mono font-semibold">
                          {formatAED(m.totalCostAED, lang)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="border-t-2 border-slate-900 pt-4 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span>{isAr ? 'إجمالي الأعمال المباشرة' : 'Direct Works Subtotal'}</span>
                <span className="font-mono font-semibold">{formatAED(summary.subtotalAED, lang)}</span>
              </div>
              <div className="flex justify-between">
                <span>
                  {isAr
                    ? `المصاريف الإدارية (${summary.overheadPercentage}%) + الربح (${summary.profitPercentage}%)`
                    : `Overhead (${summary.overheadPercentage}%) + Profit (${summary.profitPercentage}%)`}
                </span>
                <span className="font-mono">{formatAED(summary.overheadAED + summary.profitAED, lang)}</span>
              </div>
              <div className="flex justify-between">
                <span>{isAr ? 'ضريبة القيمة المضافة الإماراتية (5% UAE VAT)' : 'UAE VAT (5%)'}</span>
                <span className="font-mono">{formatAED(summary.vatAED, lang)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold pt-2 border-t border-slate-300">
                <span>{isAr ? 'الإجمالي النهائي المعتمد (AED)' : 'GRAND TOTAL (AED)'}</span>
                <span className="font-mono text-sky-700">{formatAED(summary.grandTotalAED, lang)}</span>
              </div>
            </div>
          </ReportTemplate>
        </div>
      </div>
    </div>
  );
};
