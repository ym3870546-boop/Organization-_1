import React, { useMemo, useRef, useState } from 'react';
import {
  Building2,
  ClipboardCheck,
  Download,
  FileBarChart2,
  FileText,
  Layers,
  Printer,
  Receipt,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  formatAED,
  formatNum,
  PROJECT_STATUS_LABELS,
  PROJECT_TYPE_LABELS,
} from '../i18n/translations';
import {
  GovernmentTransaction,
  Language,
  Project,
  RateLibraryItem,
  ReportType,
} from '../types/bunyan';
import { generateParametricBimModel } from '../utils/BimModelGenerator';
import { exportElementToPdf } from '../utils/TakeoffExportEngine';
import {
  computeContractorStats,
  computePortfolioMetrics,
  computeRegionalStats,
} from '../utils/portfolioAnalytics';
import { computeTakeoffProjectSummary } from '../utils/takeoffCalculations';
import { GlassCard, NeonButton } from './design-system/CorePrimitives';
import { ReportTemplate } from './design-system/ReportTemplate';

interface ReportsCenterViewProps {
  lang: Language;
  projects: Project[];
  activeProject: Project;
  transactions: GovernmentTransaction[];
  rateLibrary: RateLibraryItem[];
  onSelectProject?: (id: string) => void;
}

const REPORT_TYPES: {
  id: ReportType;
  labelAr: string;
  labelEn: string;
  icon: typeof FileBarChart2;
}[] = [
  { id: 'executive', labelAr: 'التقرير التنفيذي العام', labelEn: 'Executive Report', icon: FileBarChart2 },
  { id: 'financial', labelAr: 'التقرير المالي والمحفظة', labelEn: 'Financial Report', icon: Wallet },
  { id: 'progress', labelAr: 'تقرير الإنجاز والمراحل', labelEn: 'Progress & Schedule', icon: TrendingUp },
  { id: 'contractor', labelAr: 'تقرير أداء المقاولين', labelEn: 'Contractors Report', icon: Building2 },
  { id: 'boq', labelAr: 'جدول الكميات 5D BOQ', labelEn: '5D BOQ Schedule', icon: Layers },
  { id: 'certificates', labelAr: 'شهادات الدفع والمستخلصات', labelEn: 'Payment Certificates', icon: Receipt },
  { id: 'engineering', labelAr: 'التدقيق الهندسي و BIM', labelEn: 'Engineering & BIM', icon: ClipboardCheck },
  { id: 'documents', labelAr: 'سجل المخططات والوثائق', labelEn: 'Document Register', icon: FileText },
];

export const ReportsCenterView: React.FC<ReportsCenterViewProps> = ({
  lang,
  projects,
  activeProject,
  transactions,
  rateLibrary,
  onSelectProject,
}) => {
  const isAr = lang === 'ar';
  const [reportType, setReportType] = useState<ReportType>('executive');
  const [exporting, setExporting] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  const metrics = useMemo(
    () => computePortfolioMetrics(projects, transactions),
    [projects, transactions]
  );
  const regionalStats = useMemo(() => computeRegionalStats(projects), [projects]);
  const contractors = useMemo(() => computeContractorStats(projects), [projects]);

  const activeBoq = useMemo(
    () =>
      computeTakeoffProjectSummary(
        activeProject.takeoffMeasurements || [],
        rateLibrary,
        8,
        10,
        5
      ),
    [activeProject.takeoffMeasurements, rateLibrary]
  );

  const activeBimElements = useMemo(
    () =>
      activeProject.bimElements?.length
        ? activeProject.bimElements
        : generateParametricBimModel(activeProject, rateLibrary),
    [activeProject, rateLibrary]
  );

  const handleDownloadPdf = async () => {
    if (!reportRef.current) return;
    setExporting(true);
    try {
      await exportElementToPdf(
        reportRef.current,
        `Bunyan_${reportType}_${activeProject.projectNumber || activeProject.code}.pdf`
      );
    } finally {
      setExporting(false);
    }
  };

  const currentTypeObj = REPORT_TYPES.find((r) => r.id === reportType) || REPORT_TYPES[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'مركز التقارير واللوائح التنفيذية (A4)' : 'Corporate A4 Reports & Regulations Center'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'توليد تقارير هندسية ومالية رسمية جاهزة للطباعة والتصدير PDF باللغة العربية'
              : 'Generate official Arabic/English print-ready A4 engineering and financial reports'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSelectProject && (
            <select
              value={activeProject.id}
              onChange={(e) => onSelectProject(e.target.value)}
              aria-label={isAr ? 'اختيار المشروع للتقرير' : 'Select Report Project'}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#00F0FF]/25 bg-white/90 dark:bg-[#080F1F] text-xs font-medium text-slate-900 dark:text-white max-w-[240px] truncate"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectNumber || p.code} — {isAr ? p.name : p.nameEn}
                </option>
              ))}
            </select>
          )}
          <NeonButton
            variant="cyan"
            icon={Download}
            disabled={exporting}
            onClick={handleDownloadPdf}
          >
            {exporting
              ? isAr
                ? 'جاري إنشاء PDF...'
                : 'Generating PDF...'
              : isAr
                ? 'تنزيل التقرير PDF'
                : 'Download PDF'}
          </NeonButton>
          <NeonButton variant="ghost" icon={Printer} onClick={() => window.print()}>
            {isAr ? 'طباعة A4' : 'Print A4'}
          </NeonButton>
        </div>
      </div>

      {/* Report Type Selector Strip */}
      <GlassCard className="p-3 no-print">
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2">
          {REPORT_TYPES.map((rt) => {
            const Icon = rt.icon;
            const active = reportType === rt.id;
            return (
              <button
                key={rt.id}
                type="button"
                onClick={() => setReportType(rt.id)}
                className={`p-2.5 rounded-xl border text-center flex flex-col items-center justify-center gap-1.5 transition-all ${
                  active
                    ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] border-transparent font-bold shadow-md'
                    : 'bg-slate-50/80 dark:bg-[#050B18]/70 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-sky-400'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[11px] leading-tight">
                  {isAr ? rt.labelAr : rt.labelEn}
                </span>
              </button>
            );
          })}
        </div>
      </GlassCard>

      {/* A4 Print Preview Canvas */}
      <div className="rounded-2xl bg-slate-200/70 dark:bg-[#050B18]/90 p-4 sm:p-6 border border-slate-300 dark:border-white/10 print:bg-white print:p-0 print:border-0">
        <ReportTemplate
          lang={lang}
          reportRef={reportRef}
          reportTitle={isAr ? currentTypeObj.labelAr : currentTypeObj.labelEn}
          reportSubtitle={
            reportType === 'boq' || reportType === 'engineering' || reportType === 'documents'
              ? `${activeProject.projectNumber || activeProject.code} — ${
                  isAr ? activeProject.name : activeProject.nameEn
                }`
              : isAr
                ? `السجل الموحد لمشاريع بلدية الشارقة (${projects.length} مشروعاً)`
                : `Sharjah Municipality Unified Registry (${projects.length} Projects)`
          }
          referenceCode={`BNY-RPT-${reportType.toUpperCase()}`}
          metadataPairs={[
            {
              label: isAr ? 'المشروع المرجعي' : 'Reference Project',
              value: activeProject.projectNumber || activeProject.code,
            },
            {
              label: isAr ? 'إجازة البناء' : 'Permit No.',
              value: activeProject.permitNumber,
            },
            {
              label: isAr ? 'الاستشاري / المقاول' : 'Consultant / Contractor',
              value: activeProject.contractorBranch,
            },
            {
              label: isAr ? 'الحالة' : 'Status',
              value:
                activeProject.municipalStatusLabel ||
                PROJECT_STATUS_LABELS[activeProject.status][lang],
            },
          ]}
        >
          {/* 1. Executive Summary */}
          {reportType === 'executive' && (
            <>
              <div className="grid grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="text-slate-500">{isAr ? 'إجمالي المشاريع' : 'Total Projects'}</div>
                  <div className="text-lg font-mono font-bold mt-1">{metrics.totalProjects}</div>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="text-slate-500">{isAr ? 'قيمة المحفظة' : 'Portfolio Value'}</div>
                  <div className="text-sm font-mono font-bold mt-1">
                    {formatAED(metrics.totalBudgetAED, lang)}
                  </div>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="text-slate-500">{isAr ? 'المدفوع' : 'Paid'}</div>
                  <div className="text-sm font-mono font-bold text-emerald-700 mt-1">
                    {formatAED(metrics.totalPaidAED, lang)}
                  </div>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="text-slate-500">{isAr ? 'متوسط الإنجاز' : 'Avg Progress'}</div>
                  <div className="text-lg font-mono font-bold mt-1">
                    {formatNum(metrics.avgActualProgress, 1)}%
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-bold mb-2">
                  {isAr ? 'توزيع المحفظة حسب المناطق البلدية' : 'Regional Distribution'}
                </h3>
                <table className="w-full text-xs border border-slate-300">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="py-2 px-3 text-start border-b border-slate-300">
                        {isAr ? 'المنطقة' : 'Region'}
                      </th>
                      <th className="py-2 px-3 text-center border-b border-slate-300">
                        {isAr ? 'العدد' : 'Count'}
                      </th>
                      <th className="py-2 px-3 text-end border-b border-slate-300">
                        {isAr ? 'الميزانية' : 'Budget'}
                      </th>
                      <th className="py-2 px-3 text-end border-b border-slate-300">
                        {isAr ? 'متوسط الإنجاز' : 'Progress'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {regionalStats.map((r) => (
                      <tr key={r.region}>
                        <td className="py-2 px-3 font-medium">{r.region}</td>
                        <td className="py-2 px-3 text-center font-mono">{r.count}</td>
                        <td className="py-2 px-3 text-end font-mono">{formatAED(r.budgetAED, lang)}</td>
                        <td className="py-2 px-3 text-end font-mono">{formatNum(r.avgProgress, 1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* 2. Financial Report */}
          {reportType === 'financial' && (
            <table className="w-full text-xs border border-slate-300">
              <thead className="bg-slate-100">
                <tr>
                  <th className="py-2 px-2.5 text-start border-b border-slate-300">#</th>
                  <th className="py-2 px-2.5 text-start border-b border-slate-300">
                    {isAr ? 'المشروع' : 'Project'}
                  </th>
                  <th className="py-2 px-2.5 text-end border-b border-slate-300">
                    {isAr ? 'الميزانية' : 'Budget'}
                  </th>
                  <th className="py-2 px-2.5 text-end border-b border-slate-300">
                    {isAr ? 'المفوتر' : 'Invoiced'}
                  </th>
                  <th className="py-2 px-2.5 text-end border-b border-slate-300">
                    {isAr ? 'المدفوع' : 'Paid'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {projects.map((p) => (
                  <tr key={p.id}>
                    <td className="py-1.5 px-2.5 font-mono">{p.projectNumber || p.code}</td>
                    <td className="py-1.5 px-2.5">{isAr ? p.name : p.nameEn}</td>
                    <td className="py-1.5 px-2.5 text-end font-mono">{formatAED(p.approvedBudget, lang)}</td>
                    <td className="py-1.5 px-2.5 text-end font-mono">{formatAED(p.invoicedAmount, lang)}</td>
                    <td className="py-1.5 px-2.5 text-end font-mono font-semibold">{formatAED(p.paidAmount, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* 3. Progress Report */}
          {reportType === 'progress' && (
            <table className="w-full text-xs border border-slate-300">
              <thead className="bg-slate-100">
                <tr>
                  <th className="py-2 px-2.5 text-start border-b border-slate-300">{isAr ? 'المرحلة' : 'Phase'}</th>
                  <th className="py-2 px-2.5 text-center border-b border-slate-300">{isAr ? 'الوزن %' : 'Weight'}</th>
                  <th className="py-2 px-2.5 text-center border-b border-slate-300">{isAr ? 'الإنجاز %' : 'Progress'}</th>
                  <th className="py-2 px-2.5 text-start border-b border-slate-300">{isAr ? 'الفترة' : 'Timeline'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {activeProject.phases.map((ph) => (
                  <tr key={ph.id}>
                    <td className="py-2 px-2.5 font-medium">{isAr ? ph.name : ph.nameEn}</td>
                    <td className="py-2 px-2.5 text-center font-mono">{ph.weightPercentage}%</td>
                    <td className="py-2 px-2.5 text-center font-mono font-bold">{ph.progressPercentage}%</td>
                    <td className="py-2 px-2.5 font-mono">
                      {ph.startDate} → {ph.endDate}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* 4. Contractor Performance */}
          {reportType === 'contractor' && (
            <table className="w-full text-xs border border-slate-300">
              <thead className="bg-slate-100">
                <tr>
                  <th className="py-2 px-3 text-start border-b border-slate-300">{isAr ? 'المقاول' : 'Contractor'}</th>
                  <th className="py-2 px-3 text-center border-b border-slate-300">{isAr ? 'الرخصة' : 'License'}</th>
                  <th className="py-2 px-3 text-center border-b border-slate-300">{isAr ? 'المشاريع' : 'Projects'}</th>
                  <th className="py-2 px-3 text-end border-b border-slate-300">{isAr ? 'العقود' : 'Contracts'}</th>
                  <th className="py-2 px-3 text-end border-b border-slate-300">{isAr ? 'متوسط الإنجاز' : 'Avg Progress'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {contractors.map((c) => (
                  <tr key={c.key}>
                    <td className="py-2 px-3 font-medium">{isAr ? c.nameAr : c.nameEn}</td>
                    <td className="py-2 px-3 text-center font-mono">{c.licenseNo}</td>
                    <td className="py-2 px-3 text-center font-mono">{c.count}</td>
                    <td className="py-2 px-3 text-end font-mono">{formatAED(c.budgetAED, lang)}</td>
                    <td className="py-2 px-3 text-end font-mono">{formatNum(c.avgProgress, 1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* 5. 5D BOQ Schedule */}
          {reportType === 'boq' && (
            <>
              <table className="w-full text-xs border border-slate-300">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="py-2 px-2.5 text-start border-b border-slate-300">Code</th>
                    <th className="py-2 px-2.5 text-start border-b border-slate-300">{isAr ? 'البند' : 'Description'}</th>
                    <th className="py-2 px-2.5 text-start border-b border-slate-300">{isAr ? 'التصنيف' : 'Category'}</th>
                    <th className="py-2 px-2.5 text-end border-b border-slate-300">{isAr ? 'الكمية' : 'Qty'}</th>
                    <th className="py-2 px-2.5 text-end border-b border-slate-300">{isAr ? 'الإجمالي' : 'Total (AED)'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(activeProject.takeoffMeasurements || []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        {isAr ? 'لا توجد قياسات حصر مسجلة لهذا المشروع بعد.' : 'No takeoff measurements recorded for this project yet.'}
                      </td>
                    </tr>
                  ) : (
                    (activeProject.takeoffMeasurements || []).map((m) => (
                      <tr key={m.id}>
                        <td className="py-2 px-2.5 font-mono">{m.rateItemId}</td>
                        <td className="py-2 px-2.5">{isAr ? m.label : m.labelEn}</td>
                        <td className="py-2 px-2.5">{CATEGORY_LABELS[m.category][lang]}</td>
                        <td className="py-2 px-2.5 text-end font-mono">
                          {formatNum(m.finalQuantity, 2)} {m.unit}
                        </td>
                        <td className="py-2 px-2.5 text-end font-mono font-semibold">
                          {formatAED(m.totalCostAED, lang)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <div className="border-t-2 border-slate-900 pt-3 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span>{isAr ? 'المباشر (Direct Subtotal)' : 'Direct Works Subtotal'}</span>
                  <span className="font-mono font-semibold">{formatAED(activeBoq.subtotalAED, lang)}</span>
                </div>
                <div className="flex justify-between">
                  <span>{isAr ? 'ضريبة القيمة المضافة (5% UAE VAT)' : 'UAE VAT (5%)'}</span>
                  <span className="font-mono">{formatAED(activeBoq.vatAED, lang)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold pt-1">
                  <span>{isAr ? 'الإجمالي الشامل 5D BOQ' : 'GRAND TOTAL (AED)'}</span>
                  <span className="font-mono text-sky-700">{formatAED(activeBoq.grandTotalAED, lang)}</span>
                </div>
              </div>
            </>
          )}

          {/* 6. Payment Certificates */}
          {reportType === 'certificates' && (
            <table className="w-full text-xs border border-slate-300">
              <thead className="bg-slate-100">
                <tr>
                  <th className="py-2 px-2.5 text-start border-b border-slate-300">{isAr ? 'المشروع' : 'Project'}</th>
                  <th className="py-2 px-2.5 text-start border-b border-slate-300">{isAr ? 'المستخلص' : 'Certificate'}</th>
                  <th className="py-2 px-2.5 text-start border-b border-slate-300">{isAr ? 'الاستحقاق' : 'Due Date'}</th>
                  <th className="py-2 px-2.5 text-end border-b border-slate-300">{isAr ? 'المبلغ' : 'Amount'}</th>
                  <th className="py-2 px-2.5 text-end border-b border-slate-300">{isAr ? 'الحالة' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {activeProject.paymentMilestones.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      {isAr ? 'لا توجد دفعات مستخلصات مسجلة لهذا المشروع.' : 'No payment milestones recorded for this project.'}
                    </td>
                  </tr>
                ) : (
                  activeProject.paymentMilestones.map((ms) => (
                    <tr key={ms.id}>
                      <td className="py-2 px-2.5 font-mono">{activeProject.projectNumber || activeProject.code}</td>
                      <td className="py-2 px-2.5">{isAr ? ms.title : ms.titleEn}</td>
                      <td className="py-2 px-2.5 font-mono">{ms.dueDate}</td>
                      <td className="py-2 px-2.5 text-end font-mono font-semibold">{formatAED(ms.amountAED, lang)}</td>
                      <td className="py-2 px-2.5 text-end uppercase font-mono">{ms.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {/* 7. Engineering & BIM Audit */}
          {reportType === 'engineering' && (
            <div className="space-y-4">
              <div className="text-xs text-slate-600">
                {PROJECT_TYPE_LABELS[activeProject.projectType][lang]} · Plot {activeProject.gisData.plotNumber} ·{' '}
                {activeBimElements.length} BIM Elements
              </div>
              <table className="w-full text-xs border border-slate-300">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="py-2 px-2.5 text-start border-b border-slate-300">Tag</th>
                    <th className="py-2 px-2.5 text-start border-b border-slate-300">{isAr ? 'العنصر' : 'Element'}</th>
                    <th className="py-2 px-2.5 text-center border-b border-slate-300">{isAr ? 'المستوى' : 'Level'}</th>
                    <th className="py-2 px-2.5 text-end border-b border-slate-300">{isAr ? 'الحجم m³' : 'Vol m³'}</th>
                    <th className="py-2 px-2.5 text-end border-b border-slate-300">{isAr ? 'التكلفة 5D' : '5D Cost'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeBimElements.slice(0, 25).map((el) => (
                    <tr key={el.id}>
                      <td className="py-1.5 px-2.5 font-mono">{el.tag}</td>
                      <td className="py-1.5 px-2.5">{isAr ? el.name : el.nameEn}</td>
                      <td className="py-1.5 px-2.5 text-center font-mono">{el.level}</td>
                      <td className="py-1.5 px-2.5 text-end font-mono">{formatNum(el.volumeM3, 2)}</td>
                      <td className="py-1.5 px-2.5 text-end font-mono font-semibold">{formatAED(el.estimatedCost, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 8. Document Register */}
          {reportType === 'documents' && (
            <table className="w-full text-xs border border-slate-300">
              <thead className="bg-slate-100">
                <tr>
                  <th className="py-2 px-2.5 text-start border-b border-slate-300">{isAr ? 'اسم الوثيقة' : 'Document Name'}</th>
                  <th className="py-2 px-2.5 text-start border-b border-slate-300">{isAr ? 'التصنيف' : 'Category'}</th>
                  <th className="py-2 px-2.5 text-center border-b border-slate-300">{isAr ? 'الحجم' : 'Size'}</th>
                  <th className="py-2 px-2.5 text-end border-b border-slate-300">{isAr ? 'التاريخ' : 'Date'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(activeProject.documents || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      {isAr ? 'لا توجد وثائق مرفقة لهذا المشروع بعد.' : 'No documents uploaded for this project yet.'}
                    </td>
                  </tr>
                ) : (
                  (activeProject.documents || []).map((doc) => (
                    <tr key={doc.id}>
                      <td className="py-2 px-2.5 font-medium">{doc.name}</td>
                      <td className="py-2 px-2.5 font-mono">{doc.category}</td>
                      <td className="py-2 px-2.5 text-center font-mono">{(doc.sizeBytes / 1024).toFixed(0)} KB</td>
                      <td className="py-2 px-2.5 text-end font-mono">{doc.uploadedAt}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </ReportTemplate>
      </div>
    </div>
  );
};
