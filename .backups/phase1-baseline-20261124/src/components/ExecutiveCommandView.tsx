import React, { useMemo } from 'react';
import {
  Building2,
  CheckCircle2,
  FileBarChart2,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { formatAED, formatNum } from '../i18n/translations';
import {
  GovernmentTransaction,
  Language,
  Project,
  WorkspaceRoute,
} from '../types/bunyan';
import {
  computeContractorStats,
  computePortfolioAlerts,
  computePortfolioMetrics,
  computeRegionalStats,
} from '../utils/portfolioAnalytics';
import { AlertPanel } from './design-system/AlertPanel';
import {
  GlassCard,
  HolographicPanel,
  NeonButton,
  StatusBadge,
} from './design-system/CorePrimitives';
import { FinancialChart } from './design-system/FinancialChart';

interface ExecutiveCommandViewProps {
  lang: Language;
  projects: Project[];
  transactions: GovernmentTransaction[];
  onSelectProject: (id: string) => void;
  onNavigate: (route: WorkspaceRoute) => void;
}

export const ExecutiveCommandView: React.FC<ExecutiveCommandViewProps> = ({
  lang,
  projects,
  transactions,
  onSelectProject,
  onNavigate,
}) => {
  const isAr = lang === 'ar';

  const metrics = useMemo(
    () => computePortfolioMetrics(projects, transactions),
    [projects, transactions]
  );
  const regions = useMemo(() => computeRegionalStats(projects), [projects]);
  const contractors = useMemo(() => computeContractorStats(projects), [projects]);
  const alerts = useMemo(
    () => computePortfolioAlerts(projects, transactions, lang),
    [projects, transactions, lang]
  );

  const regionalDonut = [
    { label: regions[0]?.shortLabel || 'Al Madam', value: regions[0]?.count || 0, color: '#00F0FF' },
    { label: regions[1]?.shortLabel || 'Al Sajaa', value: regions[1]?.count || 0, color: '#1677FF' },
    { label: regions[2]?.shortLabel || 'Al Dhaid', value: regions[2]?.count || 0, color: '#D6A64F' },
    { label: regions[3]?.shortLabel || 'Kalba / SHJ', value: regions[3]?.count || 0, color: '#00E5A8' },
  ];

  const progressBars = regions.map((r) => ({
    label: r.shortLabel,
    primary: Number(r.avgProgress.toFixed(1)),
    secondary: Number(
      ((r.paidAED / Math.max(1, r.budgetAED)) * 100).toFixed(1)
    ),
  }));

  const scheduleVariance = Number(
    (metrics.avgActualProgress - metrics.avgPlannedProgress).toFixed(1)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <StatusBadge label="EXECUTIVE TELEMETRY" tone="cyan" />
            <StatusBadge
              label={`${metrics.approvedTxCount}/${transactions.length} ${
                isAr ? 'اعتماد بلدي' : 'Permits Approved'
              }`}
              tone="green"
            />
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'مركز القيادة التنفيذي (Executive Command)' : 'Executive Command Intelligence'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'مؤشرات صحة المحفظة، أداء المقاولين، التوزيع الجغرافي في الشارقة، والالتزام الزمني والمالي'
              : 'Portfolio health scorecards, contractor performance, Sharjah regional distribution, and financial exposure'}
          </p>
        </div>

        <NeonButton
          variant="gold"
          icon={FileBarChart2}
          onClick={() => onNavigate('reports')}
        >
          {isAr ? 'إصدار التقرير التنفيذي A4' : 'Generate Executive Report'}
        </NeonButton>
      </div>

      {/* Health Scorecards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <GlassCard className="p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isAr ? 'صحة الجدول الزمني' : 'Schedule Health'}
            </span>
            <TrendingUp className="w-4 h-4 text-[#00F0FF]" />
          </div>
          <div className="text-2xl font-mono font-bold text-slate-900 dark:text-white">
            {formatNum(metrics.avgActualProgress, 1)}%
          </div>
          <div className="text-xs font-mono">
            <span
              className={
                scheduleVariance >= 0
                  ? 'text-emerald-600 dark:text-[#00E5A8]'
                  : 'text-amber-600 dark:text-[#FF9D42]'
              }
            >
              {scheduleVariance >= 0 ? `+${scheduleVariance}%` : `${scheduleVariance}%`}{' '}
              {isAr ? 'مقابل المخطط' : 'vs Planned'} ({formatNum(metrics.avgPlannedProgress, 1)}%)
            </span>
          </div>
        </GlassCard>

        <GlassCard className="p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isAr ? 'المستحقات غير المحصلة' : 'Outstanding Receivables'}
            </span>
            <Building2 className="w-4 h-4 text-[#D6A64F]" />
          </div>
          <div className="text-xl font-mono font-bold text-amber-600 dark:text-[#D6A64F]">
            {formatAED(Math.max(0, metrics.totalInvoicedAED - metrics.totalPaidAED), lang)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'فرق المفوتر عن المصروف الفعلي' : 'Certified minus received payments'}
          </div>
        </GlassCard>

        <GlassCard className="p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isAr ? 'مشاريع تتطلب تدخل إداري' : 'Critical Card Audits'}
            </span>
            <ShieldAlert className="w-4 h-4 text-[#FF405C]" />
          </div>
          <div className="text-2xl font-mono font-bold text-rose-600 dark:text-[#FF405C]">
            {metrics.suspendedCount}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'موقوفة لمراجعة بطاقات المهندسين' : 'Suspended pending engineer card check'}
          </div>
        </GlassCard>

        <GlassCard className="p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isAr ? 'محجوزات الضمان (Retention)' : 'Retention Held'}
            </span>
            <CheckCircle2 className="w-4 h-4 text-[#00E5A8]" />
          </div>
          <div className="text-xl font-mono font-bold text-emerald-600 dark:text-[#00E5A8]">
            {formatAED(metrics.totalRetentionAED, lang)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'وفق نسبة الاستقطاع التعاقدية' : 'Calculated per contract retention %'}
          </div>
        </GlassCard>
      </div>

      {/* Regional Distribution & Completion Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5">
          <HolographicPanel
            title={isAr ? 'التوزيع الجغرافي في إمارة الشارقة' : 'Sharjah Regional Distribution'}
            subtitle={isAr ? 'توزع 56 مشروعاً على 4 قطاعات بلدية' : '56 projects across 4 Sharjah zones'}
          >
            <FinancialChart
              lang={lang}
              type="donut"
              donutData={regionalDonut}
              centerLabel={isAr ? 'المشاريع' : 'Projects'}
              centerValue={`${metrics.totalProjects}`}
              valueMode="count"
            />
          </HolographicPanel>
        </div>

        <div className="lg:col-span-7">
          <HolographicPanel
            title={isAr ? 'مقارنة الإنجاز التنفيذي مقابل التحصيل المالي (%)' : 'Execution Progress vs Collection Rate (%)'}
            subtitle={isAr ? 'متوسط الإنجاز الفعلي ونسبة الصرف لكل منطقة' : 'Regional average completion & disbursement percentage'}
          >
            <FinancialChart
              lang={lang}
              type="bar"
              data={progressBars}
              primaryLabel={isAr ? 'متوسط الإنجاز %' : 'Avg Progress %'}
              secondaryLabel={isAr ? 'نسبة الصرف %' : 'Disbursement %'}
              valueMode="pct"
            />
          </HolographicPanel>
        </div>
      </div>

      {/* Contractor Performance & Critical Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <HolographicPanel
            title={isAr ? 'أداء الشركات المقاولة المعتمدة' : 'Approved Contractors Performance'}
            subtitle={
              isAr
                ? 'تحليل توزيع المشاريع والميزانيات ونسب الإنجاز حسب الشركة المقاولة'
                : 'Contract load, budget volume, and completion across licensed contractors'
            }
          >
            <div className="space-y-3">
              {contractors.map((c) => (
                <div
                  key={c.key}
                  className="p-4 rounded-xl bg-slate-50/80 dark:bg-[#050B18]/65 border border-slate-200 dark:border-white/10 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {isAr ? c.nameAr : c.nameEn}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {isAr ? 'رقم الرخصة:' : 'License:'} {c.licenseNo} · {c.count}{' '}
                        {isAr ? 'مشاريع' : 'Projects'}
                      </div>
                    </div>
                    <div className="text-end">
                      <div className="font-mono text-xs font-bold text-sky-700 dark:text-[#00F0FF]">
                        {formatAED(c.budgetAED, lang)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {isAr ? 'المصروف:' : 'Paid:'} {formatAED(c.paidAED, lang)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-l from-[#00F0FF] to-[#1677FF]"
                        style={{ width: `${Math.min(100, c.avgProgress)}%` }}
                      />
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {formatNum(c.avgProgress, 1)}%
                    </span>
                    {c.suspendedCount > 0 && (
                      <StatusBadge
                        label={`${c.suspendedCount} ${isAr ? 'موقوف' : 'suspended'}`}
                        tone="red"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </HolographicPanel>
        </div>

        <div className="lg:col-span-5">
          <HolographicPanel
            title={isAr ? 'ملخص المخاطر والتنبيهات الحرجة' : 'Critical Risk & Compliance Feed'}
            subtitle={isAr ? 'إجراءات مطلوبة على الرخص والبطاقات الهندسية' : 'Priority items requiring executive review'}
          >
            <AlertPanel
              lang={lang}
              alerts={alerts}
              onSelectProject={onSelectProject}
              onNavigate={onNavigate}
              maxItems={6}
            />
          </HolographicPanel>
        </div>
      </div>
    </div>
  );
};
