import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpLeft,
  ArrowUpRight,
  Box,
  Compass,
  FileBarChart2,
  FileSpreadsheet,
  FolderKanban,
  Layers,
  Wallet,
} from 'lucide-react';
import { formatAED, formatNum, PROJECT_TYPE_LABELS } from '../i18n/translations';
import {
  GovernmentTransaction,
  Language,
  Project,
  RateLibraryItem,
  WorkspaceRoute,
} from '../types/bunyan';
import { generateParametricBimModel } from '../utils/BimModelGenerator';
import {
  computePortfolioAlerts,
  computePortfolioCashflowCurve,
  computePortfolioMetrics,
  computeRegionalStats,
} from '../utils/portfolioAnalytics';
import type { InspectionAppointment } from '../lib/portfolioTools';
import { computeTakeoffProjectSummary } from '../utils/takeoffCalculations';
import { AlertPanel } from './design-system/AlertPanel';
import { HolographicPanel, NeonButton, StatusBadge } from './design-system/CorePrimitives';
import { FinancialChart } from './design-system/FinancialChart';
import { KPIWidget } from './design-system/KPIWidget';
import { ProjectDataTable } from './design-system/ProjectDataTable';
import { InspectionRadarWhatsAppWidget } from './InspectionRadarWhatsAppWidget';

interface DashboardHomeProps {
  lang: Language;
  projects: Project[];
  activeProject: Project;
  transactions: GovernmentTransaction[];
  rateLibrary: RateLibraryItem[];
  appointments?: InspectionAppointment[];
  onAddAppointment?: (appt: InspectionAppointment) => void;
  onToggleAppointment?: (id: string) => void;
  onNotify?: (msg: string) => void;
  onSelectProject: (id: string) => void;
  onNavigate: (route: WorkspaceRoute) => void;
}

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  lang,
  projects,
  activeProject,
  transactions,
  rateLibrary,
  appointments = [],
  onAddAppointment,
  onToggleAppointment,
  onNotify,
  onSelectProject,
  onNavigate,
}) => {
  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowUpLeft : ArrowUpRight;
  const [chartTab, setChartTab] = useState<'curve' | 'regional' | 'status'>('curve');

  const metrics = useMemo(
    () => computePortfolioMetrics(projects, transactions),
    [projects, transactions]
  );

  const regionalStats = useMemo(() => computeRegionalStats(projects), [projects]);
  const alerts = useMemo(
    () => computePortfolioAlerts(projects, transactions, lang, appointments),
    [projects, transactions, lang, appointments]
  );

  const cashflowCurve = useMemo(() => computePortfolioCashflowCurve(projects), [projects]);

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

  const curveChartData = cashflowCurve.map((pt) => ({
    label: isAr ? pt.labelAr : pt.labelEn,
    primary: pt.plannedAED,
    secondary: pt.certifiedAED,
    tertiary: pt.paidAED,
  }));

  const regionalBarData = regionalStats.map((r) => ({
    label: r.shortLabel,
    primary: r.budgetAED,
    secondary: r.invoicedAED,
    tertiary: r.paidAED,
  }));

  const statusDonutData = [
    {
      label: isAr ? 'قيد التنفيذ / نشطة' : 'Active Construction',
      value: metrics.activeCount,
      color: '#00F0FF',
    },
    {
      label: isAr ? 'موقوفة (مراجعة)' : 'Suspended (Audit)',
      value: metrics.suspendedCount,
      color: '#FF405C',
    },
    {
      label: isAr ? 'منجزة' : 'Completed',
      value: metrics.completedCount,
      color: '#00E5A8',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Holographic Digital Twin Command Banner */}
      <section className="relative overflow-hidden holo-card rounded-2xl border border-slate-200 dark:border-[#00F0FF]/25">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-transparent via-[#00F0FF]/10 to-transparent holo-scan-line"
        />
        <div className="grid grid-cols-1 xl:grid-cols-12 items-stretch">
          {/* Command Briefing & Quick Module Launchers */}
          <div className="xl:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  label={isAr ? 'التوأم الرقمي نشط' : 'DIGITAL TWIN ONLINE'}
                  tone="cyan"
                />
                <StatusBadge
                  label={`${isAr ? 'بلدية مدينة الشارقة' : 'Sharjah Municipality'} · ${
                    activeProject.permitNumber
                  }`}
                  tone="gold"
                  dot={false}
                />
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-tight">
                  {isAr ? (
                    <>
                      مركز قيادة{' '}
                      <span className="text-sky-600 dark:text-[#00F0FF]">بنيان | 5D BIM</span>{' '}
                      التنفيذي
                    </>
                  ) : (
                    <>
                      <span className="text-sky-600 dark:text-[#00F0FF]">BUNYAN | 5D BIM</span>{' '}
                      Digital Twin Command
                    </>
                  )}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                  {isAr
                    ? `متابعة حية لسجل مشاريع إمارة الشارقة (${metrics.totalProjects} مشروعاً) مع ربط مباشر بمحرك 3D BIM، محاكي 5D الزمني والمالي، حصر الكميات من المخططات PDF، ومستكشف الأقمار GIS.`
                    : `Live telemetry across ${metrics.totalProjects} Sharjah Municipality engineering projects integrated with 3D BIM, 4D/5D simulation, PDF quantity takeoff, and GIS compliance.`}
                </p>
              </div>

              {/* Active Project Telemetry Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-[#050B18]/70 border border-slate-200 dark:border-[#00F0FF]/15">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isAr ? 'المشروع المحدد' : 'Active Project'}
                  </div>
                  <div className="font-mono text-xs sm:text-sm font-bold text-sky-700 dark:text-[#00F0FF] truncate mt-0.5">
                    {activeProject.projectNumber || activeProject.code}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-[#050B18]/70 border border-slate-200 dark:border-[#00F0FF]/15">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isAr ? 'عناصر 3D BIM' : 'BIM Elements'}
                  </div>
                  <div className="font-mono text-xs sm:text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {activeBimElements.length}{' '}
                    <span className="text-[10px] font-normal text-slate-400">
                      ({PROJECT_TYPE_LABELS[activeProject.projectType][lang]})
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-[#050B18]/70 border border-slate-200 dark:border-[#00F0FF]/15">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isAr ? 'حصر BOQ (+5% VAT)' : 'Takeoff BOQ'}
                  </div>
                  <div className="font-mono text-xs sm:text-sm font-bold text-amber-600 dark:text-[#D6A64F] truncate mt-0.5">
                    {formatAED(activeBoq.grandTotalAED, lang)}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-[#050B18]/70 border border-slate-200 dark:border-[#00F0FF]/15">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isAr ? 'القطعة والمنطقة' : 'Plot & Sector'}
                  </div>
                  <div className="font-mono text-xs font-bold text-emerald-600 dark:text-[#00E5A8] truncate mt-0.5">
                    {activeProject.gisData.plotNumber} · {activeProject.gisData.sectorName}
                  </div>
                </div>
              </div>
            </div>

            {/* Direct Engineering Launchers */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-200/80 dark:border-white/10">
              <NeonButton
                variant="cyan"
                size="sm"
                icon={Box}
                onClick={() => onNavigate('bim3d')}
              >
                {isAr ? 'فتح استوديو BIM 3D' : 'Launch 3D BIM'}
              </NeonButton>
              <NeonButton
                variant="ghost"
                size="sm"
                icon={Layers}
                onClick={() => onNavigate('bim5d')}
              >
                {isAr ? 'محاكي BIM 5D' : '5D Simulator'}
              </NeonButton>
              <NeonButton
                variant="ghost"
                size="sm"
                icon={FileSpreadsheet}
                onClick={() => onNavigate('pdf_studio')}
              >
                {isAr ? 'المحرر الهندسي PDF' : 'PDF Studio'}
              </NeonButton>
              <NeonButton
                variant="ghost"
                size="sm"
                icon={Compass}
                onClick={() => onNavigate('gis')}
              >
                {isAr ? 'خريطة GIS' : 'GIS Map'}
              </NeonButton>
              <NeonButton
                variant="gold"
                size="sm"
                icon={FileBarChart2}
                onClick={() => onNavigate('reports')}
              >
                {isAr ? 'التقارير التنفيذية' : 'Executive Reports'}
              </NeonButton>
            </div>
          </div>

          {/* Holographic Digital Twin Visual Viewport */}
          <div className="xl:col-span-5 relative min-h-[250px] bg-[#050B18] border-t xl:border-t-0 xl:border-s border-slate-200 dark:border-[#00F0FF]/20 overflow-hidden group">
            <img
              src="/assets/aistudio/1795559845571_2a8f5865.jpg"
              alt={isAr ? 'التوأم الرقمي ثلاثي الأبعاد بنيان' : 'Bunyan 5D BIM Digital Twin'}
              className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050B18] via-[#050B18]/40 to-transparent" />
            <div className="absolute top-3 end-3 px-2.5 py-1 rounded-lg bg-[#050B18]/85 border border-[#00F0FF]/40 text-[10px] font-mono text-[#00F0FF]">
              LOD 350 · {activeProject.gisData.plotAreaSqM} m²
            </div>
            <div className="absolute bottom-3 inset-x-3 p-3 rounded-xl bg-[#080F1F]/85 backdrop-blur-md border border-[#00F0FF]/30 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  {isAr ? activeProject.name : activeProject.nameEn}
                </div>
                <div className="text-[11px] font-mono text-[#00F0FF] truncate">
                  {activeProject.contractorBranch} · {activeProject.residentEngineer}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('bim3d')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#00F0FF] text-[#050B18] text-[11px] font-bold shrink-0 hover:brightness-110"
              >
                <span>{isAr ? 'معاينة' : 'Inspect'}</span>
                <ArrowIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Primary Executive KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KPIWidget
          title={isAr ? 'إجمالي قيمة العقود' : 'Total Contract Value'}
          value={metrics.totalBudgetAED}
          formatter={(v) => formatAED(v, lang)}
          delta={`${formatNum(metrics.avgActualProgress, 1)}% ${isAr ? 'متوسط الإنجاز' : 'avg progress'}`}
          deltaPositive
          subtitle={isAr ? 'محفظة بلدية الشارقة المعتمدة' : 'Approved Sharjah Portfolio'}
          icon={Wallet}
          tone="cyan"
          sparkline={[44, 48, 52, 57, 63, 68, 76]}
          onClick={() => onNavigate('financials')}
        />

        <KPIWidget
          title={isAr ? 'إجمالي المشاريع' : 'Total Projects'}
          value={metrics.totalProjects}
          formatter={(v) => `${Math.round(v)}`}
          delta={`${metrics.completedCount} ${isAr ? 'مشاريع منجزة' : 'completed'}`}
          deltaPositive
          subtitle={isAr ? '4 مناطق رئيسية بالإمارة' : 'Across 4 Sharjah Districts'}
          icon={FolderKanban}
          tone="blue"
          sparkline={[28, 34, 40, 45, 49, 53, metrics.totalProjects]}
          onClick={() => onNavigate('projects')}
        />

        <KPIWidget
          title={isAr ? 'المشاريع النشطة' : 'Active Projects'}
          value={metrics.activeCount}
          formatter={(v) => `${Math.round(v)}`}
          delta={`${metrics.suspendedCount} ${isAr ? 'موقوف للمراجعة' : 'suspended audit'}`}
          deltaPositive={metrics.suspendedCount === 0}
          subtitle={isAr ? 'قائمة قيد التنفيذ والتشغيل' : 'Active Execution Sites'}
          icon={Activity}
          tone="gold"
          sparkline={[30, 33, 35, 39, 41, 43, metrics.activeCount]}
          onClick={() => onNavigate('executive')}
        />

        <KPIWidget
          title={isAr ? 'إجمالي الدفعات المستلمة' : 'Total Received Payments'}
          value={metrics.totalPaidAED}
          formatter={(v) => formatAED(v, lang)}
          delta={`${formatNum(metrics.collectionRatePct, 1)}% ${isAr ? 'نسبة التحصيل' : 'collection'}`}
          deltaPositive
          subtitle={`${isAr ? 'المفوتر:' : 'Invoiced:'} ${formatAED(metrics.totalInvoicedAED, lang)}`}
          icon={Wallet}
          tone="green"
          sparkline={[18, 25, 31, 42, 50, 58, 67]}
          onClick={() => onNavigate('financials')}
        />
      </section>

      {/* Financial Intelligence & Regional Analytics */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8">
          <HolographicPanel
            title={isAr ? 'تحليل المحفظة المالية والتدفق النقدي' : 'Financial Portfolio Intelligence'}
            subtitle={
              isAr
                ? 'مقارنة قيمة العقود، المستخلصات المعتمدة، والدفعات المصروفة عبر الأشهر والمناطق'
                : 'Cumulative Contract Budget, Certified Claims, and Paid Cashflow'
            }
            scanLine
            action={
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100/80 dark:bg-[#050B18]/80 p-0.5 text-[11px]">
                {[
                  { id: 'curve' as const, ar: 'منحنى التدفق', en: 'S-Curve' },
                  { id: 'regional' as const, ar: 'حسب المنطقة', en: 'By Region' },
                  { id: 'status' as const, ar: 'حالة المحفظة', en: 'Status Split' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setChartTab(t.id)}
                    className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                      chartTab === t.id
                        ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] font-semibold'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isAr ? t.ar : t.en}
                  </button>
                ))}
              </div>
            }
          >
            {/* 5-Metric Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-5">
              {[
                {
                  label: isAr ? 'قيمة العقود' : 'Contracts',
                  val: formatAED(metrics.totalBudgetAED, lang),
                  cls: 'text-slate-900 dark:text-white',
                },
                {
                  label: isAr ? 'المعتمد والمفوتر' : 'Certified',
                  val: formatAED(metrics.totalInvoicedAED, lang),
                  cls: 'text-sky-600 dark:text-[#00F0FF]',
                },
                {
                  label: isAr ? 'المدفوع فعلياً' : 'Paid',
                  val: formatAED(metrics.totalPaidAED, lang),
                  cls: 'text-emerald-600 dark:text-[#00E5A8]',
                },
                {
                  label: isAr ? 'المتبقي بالعقود' : 'Remaining',
                  val: formatAED(metrics.totalRemainingAED, lang),
                  cls: 'text-amber-600 dark:text-[#D6A64F]',
                },
                {
                  label: isAr ? 'نسبة الإنجاز' : 'Completion',
                  val: `${formatNum(metrics.avgActualProgress, 1)}%`,
                  cls: 'text-blue-600 dark:text-[#3B93FF]',
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-2.5 rounded-xl bg-slate-50/80 dark:bg-[#050B18]/65 border border-slate-200/70 dark:border-white/10"
                >
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {item.label}
                  </div>
                  <div className={`text-xs font-mono font-bold mt-0.5 truncate tabular-nums ${item.cls}`}>
                    {item.val}
                  </div>
                </div>
              ))}
            </div>

            {chartTab === 'curve' && (
              <FinancialChart
                lang={lang}
                type="area"
                data={curveChartData}
                primaryLabel={isAr ? 'الميزانية التراكمية' : 'Cumulative Budget'}
                secondaryLabel={isAr ? 'المفوتر التراكمي' : 'Cumulative Certified'}
                tertiaryLabel={isAr ? 'المدفوع التراكمي' : 'Cumulative Paid'}
                valueMode="aed"
              />
            )}

            {chartTab === 'regional' && (
              <FinancialChart
                lang={lang}
                type="bar"
                data={regionalBarData}
                primaryLabel={isAr ? 'الميزانية المعتمدة' : 'Budget'}
                secondaryLabel={isAr ? 'المستخلصات' : 'Invoiced'}
                tertiaryLabel={isAr ? 'المدفوع' : 'Paid'}
                valueMode="aed"
              />
            )}

            {chartTab === 'status' && (
              <FinancialChart
                lang={lang}
                type="donut"
                donutData={statusDonutData}
                centerLabel={isAr ? 'إجمالي المشاريع' : 'Total Projects'}
                centerValue={`${metrics.totalProjects}`}
                valueMode="count"
              />
            )}
          </HolographicPanel>
        </div>

        {/* Alerts & Notifications Panel */}
        <div className="xl:col-span-4">
          <HolographicPanel
            title={isAr ? 'التنبيهات الهندسية والبلدية' : 'Engineering & Permit Alerts'}
            subtitle={
              isAr
                ? `${alerts.length} تنبيهات نشطة من السجل والمعاملات`
                : `${alerts.length} active alerts from registry & permits`
            }
            action={
              <button
                type="button"
                onClick={() => onNavigate('government')}
                className="text-xs font-semibold text-sky-600 dark:text-[#00F0FF] hover:underline"
              >
                {isAr ? 'عرض الكل' : 'View All'}
              </button>
            }
            className="h-full"
          >
            <div className="space-y-3">
              {onAddAppointment && (
                <InspectionRadarWhatsAppWidget
                  lang={lang}
                  projects={projects}
                  activeProject={activeProject}
                  appointments={appointments}
                  onAddAppointment={onAddAppointment}
                  onToggleCompleted={onToggleAppointment}
                  compact
                  onNotify={onNotify}
                />
              )}
              <AlertPanel
                lang={lang}
                alerts={alerts}
                onSelectProject={onSelectProject}
                onNavigate={onNavigate}
                maxItems={5}
              />
            </div>
          </HolographicPanel>
        </div>
      </section>

      {/* Projects Intelligence Table */}
      <HolographicPanel
        title={isAr ? `الجدول الذكي للمشاريع (${projects.length})` : `Projects Intelligence Table (${projects.length})`}
        subtitle={
          isAr
            ? 'انقر على أي مشروع لتحديده عبر جميع أدوات BIM و GIS وحصر الكميات'
            : 'Click any row to bind the active project across 3D BIM, GIS, and PDF Takeoff'
        }
      >
        <ProjectDataTable
          lang={lang}
          projects={projects}
          activeProjectId={activeProject.id}
          onSelectProject={onSelectProject}
          onNavigate={onNavigate}
        />
      </HolographicPanel>
    </div>
  );
};
