import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileBarChart2,
  Landmark,
  Lock,
  Receipt,
  Search,
  Wallet,
} from 'lucide-react';
import { formatAED, formatNum } from '../i18n/translations';
import { Language, Project, Role, WorkspaceRoute } from '../types/bunyan';
import {
  computePortfolioCashflowCurve,
  computePortfolioMetrics,
  computeRegionalStats,
} from '../utils/portfolioAnalytics';
import {
  HolographicPanel,
  NeonButton,
  StatusBadge,
} from './design-system/CorePrimitives';
import { FinancialChart } from './design-system/FinancialChart';
import { KPIWidget } from './design-system/KPIWidget';

interface FinancialSummaryViewProps {
  lang: Language;
  projects: Project[];
  activeProject: Project;
  onSelectProject: (id: string) => void;
  onSaveProject: (project: Project) => void;
  onNavigate: (route: WorkspaceRoute) => void;
  currentRole?: Role;
  financialEditLocked?: boolean;
  onNotify?: (msg: string) => void;
}

export const FinancialSummaryView: React.FC<FinancialSummaryViewProps> = ({
  lang,
  projects,
  activeProject,
  onSelectProject,
  onSaveProject,
  onNavigate,
  currentRole = 'admin',
  financialEditLocked = false,
  onNotify,
}) => {
  const isAr = lang === 'ar';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'invoiced' | 'paid'>('all');
  const [scope, setScope] = useState<'all' | 'active'>('all');

  const metrics = useMemo(() => computePortfolioMetrics(projects, []), [projects]);
  const regions = useMemo(() => computeRegionalStats(projects), [projects]);
  const curve = useMemo(() => computePortfolioCashflowCurve(projects), [projects]);

  // Flatten payment milestones across chosen scope
  const milestoneRows = useMemo(() => {
    const srcProjects = scope === 'active' ? [activeProject] : projects;
    const rows: {
      project: Project;
      milestone: Project['paymentMilestones'][number];
    }[] = [];
    for (const p of srcProjects) {
      for (const ms of p.paymentMilestones || []) {
        rows.push({ project: p, milestone: ms });
      }
    }
    const q = search.trim().toLowerCase();
    return rows.filter(({ project, milestone }) => {
      if (statusFilter !== 'all' && milestone.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (project.projectNumber || project.code).toLowerCase().includes(q) ||
        project.name.toLowerCase().includes(q) ||
        milestone.title.toLowerCase().includes(q) ||
        milestone.titleEn.toLowerCase().includes(q) ||
        (milestone.invoiceNumber || '').toLowerCase().includes(q)
      );
    });
  }, [projects, activeProject, scope, search, statusFilter]);

  const handleToggleMilestone = (proj: Project, msId: string) => {
    if (financialEditLocked) {
      onNotify?.(
        isAr
          ? 'تعديل البيانات المالية والمستخلصات مقفل حالياً من وضع المدير العام.'
          : 'Financial data and milestone edits are currently locked by Executive Manager Mode.'
      );
      return;
    }
    const target = proj.paymentMilestones.find((m) => m.id === msId);
    if (
      target?.status === 'invoiced' &&
      currentRole !== 'admin' &&
      currentRole !== 'accountant'
    ) {
      onNotify?.(
        isAr
          ? 'اعتماد الصرف النهائي للمستخلص (مدفوع) يتطلب صلاحية Accountant أو Admin.'
          : 'Marking a certified claim as Paid requires Accountant or Admin role.'
      );
      return;
    }
    const updated = proj.paymentMilestones.map((m) => {
      if (m.id !== msId) return m;
      const nextStatus =
        m.status === 'pending'
          ? ('invoiced' as const)
          : m.status === 'invoiced'
            ? ('paid' as const)
            : ('pending' as const);
      return { ...m, status: nextStatus };
    });
    const invoicedAmount = updated
      .filter((m) => m.status === 'invoiced' || m.status === 'paid')
      .reduce((s, m) => s + m.amountAED, 0);
    const paidAmount = updated
      .filter((m) => m.status === 'paid')
      .reduce((s, m) => s + m.amountAED, 0);

    onSaveProject({
      ...proj,
      paymentMilestones: updated,
      invoicedAmount,
      paidAmount,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'الملخص المالي والمستخلصات (AED)' : 'Financial Summary & Payment Certificates'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'إدارة العقود المعتمدة، المستخلصات الجارية، الضمان المحجوز (Retention)، وحالة السداد'
              : 'Contract budgets, certified claims, retention tracking, and live milestone status'}
          </p>
        </div>

        <NeonButton
          variant="gold"
          icon={FileBarChart2}
          onClick={() => onNavigate('reports')}
        >
          {isAr ? 'طباعة التقرير المالي A4' : 'Print Financial Report'}
        </NeonButton>
      </div>

      {financialEditLocked && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-950/35 border border-[#F59E0B]/40 text-xs text-amber-700 dark:text-[#F59E0B]">
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            {isAr
              ? 'قفل البيانات المالية مفعل من لوحة المدير العام — عرض للقراءة فقط حتى يتم فتح القفل.'
              : 'Financial editing lock is active from Executive Manager Mode — read-only mode.'}
          </span>
        </div>
      )}

      {/* 4 Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KPIWidget
          title={isAr ? 'إجمالي قيمة العقود' : 'Approved Contract Value'}
          value={metrics.totalBudgetAED}
          formatter={(v) => formatAED(v, lang)}
          delta={`${projects.length} ${isAr ? 'عقداً' : 'Contracts'}`}
          icon={Landmark}
          tone="cyan"
        />
        <KPIWidget
          title={isAr ? 'إجمالي المستخلصات المفوترة' : 'Total Certified / Invoiced'}
          value={metrics.totalInvoicedAED}
          formatter={(v) => formatAED(v, lang)}
          delta={`${formatNum((metrics.totalInvoicedAED / Math.max(1, metrics.totalBudgetAED)) * 100, 1)}%`}
          icon={Receipt}
          tone="blue"
        />
        <KPIWidget
          title={isAr ? 'المدفوع والمصروف فعلياً' : 'Total Disbursed / Paid'}
          value={metrics.totalPaidAED}
          formatter={(v) => formatAED(v, lang)}
          delta={`${formatNum(metrics.collectionRatePct, 1)}%`}
          icon={CheckCircle2}
          tone="green"
        />
        <KPIWidget
          title={isAr ? 'محجوزات الضمان والرصيد المتبقي' : 'Retention & Remaining Balance'}
          value={metrics.totalRetentionAED}
          formatter={(v) => formatAED(v, lang)}
          subtitle={`${isAr ? 'المتبقي بالعقود:' : 'Remaining:'} ${formatAED(metrics.totalRemainingAED, lang)}`}
          icon={Wallet}
          tone="gold"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <HolographicPanel
            title={isAr ? 'التدفق المالي التراكمي (المخطط مقابل المصروف)' : 'Cumulative Financial S-Curve'}
            subtitle={isAr ? 'بالدرهم الإماراتي (شامل متابعة المستخلصات)' : 'AED Budget vs Certified vs Paid'}
          >
            <FinancialChart
              lang={lang}
              type="area"
              data={curve.map((c) => ({
                label: isAr ? c.labelAr : c.labelEn,
                primary: c.plannedAED,
                secondary: c.certifiedAED,
                tertiary: c.paidAED,
              }))}
              primaryLabel={isAr ? 'الميزانية' : 'Budget'}
              secondaryLabel={isAr ? 'المعتمد' : 'Certified'}
              tertiaryLabel={isAr ? 'المدفوع' : 'Paid'}
            />
          </HolographicPanel>
        </div>

        <div className="lg:col-span-5">
          <HolographicPanel
            title={isAr ? 'توزيع العقود حسب المنطقة' : 'Contract Budget by Region'}
            subtitle={isAr ? 'مقارنة حجم العقود والمدفوعات' : 'Regional contract allocation'}
          >
            <FinancialChart
              lang={lang}
              type="bar"
              data={regions.map((r) => ({
                label: r.shortLabel,
                primary: r.budgetAED,
                secondary: r.paidAED,
              }))}
              primaryLabel={isAr ? 'العقود' : 'Contracts'}
              secondaryLabel={isAr ? 'المدفوع' : 'Paid'}
            />
          </HolographicPanel>
        </div>
      </div>

      {/* Interactive Payment Certificates Ledger */}
      <HolographicPanel
        title={isAr ? `سجل المستخلصات وشهادات الدفع (${milestoneRows.length})` : `Payment Certificates Ledger (${milestoneRows.length})`}
        subtitle={
          isAr
            ? 'انقر على شارة الحالة لتحديث حالة المستخلص (مجدول ← مفوتر ← مدفوع) مع إعادة الحساب الفوري'
            : 'Click any status badge to cycle payment stage (Pending -> Invoiced -> Paid)'
        }
        action={
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100/80 dark:bg-[#050B18]/80 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-2.5 py-1 rounded-lg font-medium ${
                scope === 'all'
                  ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] font-semibold'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isAr ? `جميع المشاريع (${projects.length})` : `All (${projects.length})`}
            </button>
            <button
              type="button"
              onClick={() => setScope('active')}
              className={`px-2.5 py-1 rounded-lg font-medium ${
                scope === 'active'
                  ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] font-semibold'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isAr ? `المشروع النشط (${activeProject.projectNumber || activeProject.code})` : 'Active Only'}
            </button>
          </div>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isAr ? 'بحث برقم المشروع أو المستخلص...' : 'Search project or certificate...'}
              className="w-full ps-8 pe-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#050B18]/75 text-xs"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {(['all', 'pending', 'invoiced', 'paid'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                  statusFilter === st
                    ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] border-transparent font-semibold'
                    : 'bg-white/80 dark:bg-[#050B18]/60 border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300'
                }`}
              >
                {st === 'all'
                  ? isAr
                    ? 'الكل'
                    : 'All'
                  : st === 'paid'
                    ? isAr
                      ? 'مدفوع'
                      : 'Paid'
                    : st === 'invoiced'
                      ? isAr
                        ? 'مفوتر'
                        : 'Invoiced'
                      : isAr
                        ? 'مجدول'
                        : 'Pending'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto max-h-[420px] rounded-xl border border-slate-200 dark:border-white/10">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-slate-100 dark:bg-[#080F1F] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-white/10">
              <tr>
                <th className="py-2.5 px-3 text-start">{isAr ? 'المشروع' : 'Project'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'بيان الدفعة / المستخلص' : 'Milestone'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'تاريخ الاستحقاق' : 'Due Date'}</th>
                <th className="py-2.5 px-3 text-end">{isAr ? 'المبلغ (AED)' : 'Amount (AED)'}</th>
                <th className="py-2.5 px-3 text-end">{isAr ? 'الحالة (انقر للتحديث)' : 'Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {milestoneRows.slice(0, 80).map(({ project, milestone }) => (
                <tr
                  key={`${project.id}-${milestone.id}`}
                  onClick={() => onSelectProject(project.id)}
                  className="hover:bg-slate-50 dark:hover:bg-white/[0.03] cursor-pointer"
                >
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className="font-mono font-semibold text-sky-600 dark:text-[#00F0FF]">
                      {project.projectNumber || project.code}
                    </span>
                    <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                      {isAr ? project.name : project.nameEn}
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-slate-900 dark:text-white">
                      {isAr ? milestone.title : milestone.titleEn}
                    </div>
                    {milestone.invoiceNumber && (
                      <div className="font-mono text-[10px] text-slate-500">
                        {milestone.invoiceNumber}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {milestone.dueDate}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                    {formatAED(milestone.amountAED, lang)}
                  </td>
                  <td className="py-2.5 px-3 text-end whitespace-nowrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleMilestone(project, milestone.id);
                      }}
                    >
                      <StatusBadge
                        label={
                          milestone.status === 'paid'
                            ? isAr
                              ? 'مدفوع'
                              : 'Paid'
                            : milestone.status === 'invoiced'
                              ? isAr
                                ? 'مفوتر'
                                : 'Invoiced'
                              : isAr
                                ? 'مجدول'
                                : 'Pending'
                        }
                        tone={
                          milestone.status === 'paid'
                            ? 'green'
                            : milestone.status === 'invoiced'
                              ? 'gold'
                              : 'slate'
                        }
                      />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </HolographicPanel>
    </div>
  );
};
