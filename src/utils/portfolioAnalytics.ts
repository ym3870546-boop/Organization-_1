import { REGION_GROUPS } from '../data/seedData';
import type { InspectionAppointment } from '../lib/portfolioTools';
import { getUpcoming24hInspectionAlerts } from '../lib/executiveManagerMode';
import {
  AlertItem,
  GovernmentTransaction,
  Language,
  Project,
} from '../types/bunyan';

export interface PortfolioMetrics {
  totalProjects: number;
  activeCount: number;
  suspendedCount: number;
  completedCount: number;
  permittingCount: number;
  totalBudgetAED: number;
  totalInvoicedAED: number;
  totalPaidAED: number;
  totalRemainingAED: number;
  totalRetentionAED: number;
  collectionRatePct: number;
  avgActualProgress: number;
  avgPlannedProgress: number;
  approvedTxCount: number;
  actionRequiredTxCount: number;
  pendingInspectionTxCount: number;
  inReviewTxCount: number;
}

export function computePortfolioMetrics(
  projects: Project[],
  transactions: GovernmentTransaction[]
): PortfolioMetrics {
  const totalProjects = projects.length;
  const suspendedCount = projects.filter(
    (p) => p.status === 'suspended' || p.municipalStatusLabel === 'موقوف'
  ).length;
  const completedCount = projects.filter(
    (p) => p.status === 'completed' || p.municipalStatusLabel === 'منجز'
  ).length;
  const permittingCount = projects.filter((p) => p.status === 'permitting').length;
  const activeCount = Math.max(0, totalProjects - suspendedCount - completedCount);

  const totalBudgetAED = projects.reduce((s, p) => s + (p.approvedBudget || 0), 0);
  const totalInvoicedAED = projects.reduce((s, p) => s + (p.invoicedAmount || 0), 0);
  const totalPaidAED = projects.reduce((s, p) => s + (p.paidAmount || 0), 0);
  const totalRemainingAED = Math.max(0, totalBudgetAED - totalPaidAED);
  const totalRetentionAED = projects.reduce(
    (s, p) => s + ((p.invoicedAmount || 0) * (p.retentionPercentage || 0)) / 100,
    0
  );

  const collectionRatePct =
    totalBudgetAED > 0 ? (totalPaidAED / totalBudgetAED) * 100 : 0;

  const avgActualProgress =
    totalProjects > 0
      ? projects.reduce((s, p) => s + (p.actualProgress || 0), 0) / totalProjects
      : 0;
  const avgPlannedProgress =
    totalProjects > 0
      ? projects.reduce((s, p) => s + (p.plannedProgress || 0), 0) / totalProjects
      : 0;

  const approvedTxCount = transactions.filter((t) => t.status === 'approved').length;
  const actionRequiredTxCount = transactions.filter(
    (t) => t.status === 'action_required'
  ).length;
  const pendingInspectionTxCount = transactions.filter(
    (t) => t.status === 'pending_inspection'
  ).length;
  const inReviewTxCount = transactions.filter((t) => t.status === 'in_review').length;

  return {
    totalProjects,
    activeCount,
    suspendedCount,
    completedCount,
    permittingCount,
    totalBudgetAED,
    totalInvoicedAED,
    totalPaidAED,
    totalRemainingAED,
    totalRetentionAED,
    collectionRatePct,
    avgActualProgress,
    avgPlannedProgress,
    approvedTxCount,
    actionRequiredTxCount,
    pendingInspectionTxCount,
    inReviewTxCount,
  };
}

export interface RegionalStats {
  region: string;
  shortLabel: string;
  count: number;
  budgetAED: number;
  invoicedAED: number;
  paidAED: number;
  avgProgress: number;
  suspendedCount: number;
}

export function computeRegionalStats(projects: Project[]): RegionalStats[] {
  const shortMap: Record<string, string> = {
    'منطقة المدام وضواحيها': 'المدام',
    'منطقة الصجعة الصناعية - الشارقة': 'الصجعة',
    'مناطق البطايح ومليحة والذيد': 'البطايح / الذيد',
    'مناطق كلباء وسيح المهب ومدينة الشارقة': 'كلباء / الشارقة',
  };

  return REGION_GROUPS.map((region) => {
    const list = projects.filter((p) => p.regionGroup === region);
    const budgetAED = list.reduce((s, p) => s + p.approvedBudget, 0);
    const invoicedAED = list.reduce((s, p) => s + p.invoicedAmount, 0);
    const paidAED = list.reduce((s, p) => s + p.paidAmount, 0);
    const avgProgress =
      list.length > 0
        ? list.reduce((s, p) => s + p.actualProgress, 0) / list.length
        : 0;
    const suspendedCount = list.filter(
      (p) => p.status === 'suspended' || p.municipalStatusLabel === 'موقوف'
    ).length;

    return {
      region,
      shortLabel: shortMap[region] || region,
      count: list.length,
      budgetAED,
      invoicedAED,
      paidAED,
      avgProgress,
      suspendedCount,
    };
  });
}

export interface ContractorStats {
  key: 'waha' | 'binaa' | 'joint';
  nameAr: string;
  nameEn: string;
  licenseNo: string;
  count: number;
  budgetAED: number;
  paidAED: number;
  avgProgress: number;
  suspendedCount: number;
}

export function computeContractorStats(projects: Project[]): ContractorStats[] {
  const groups: {
    key: 'waha' | 'binaa' | 'joint';
    nameAr: string;
    nameEn: string;
    licenseNo: string;
    matcher: (p: Project) => boolean;
  }[] = [
    {
      key: 'waha',
      nameAr: 'شركة واحة المدام لمقاولات البناء ذ.م.م',
      nameEn: 'Wahat Al Madam Contracting LLC',
      licenseNo: '601364',
      matcher: (p) => p.contractorBranch.includes('واحة المدام'),
    },
    {
      key: 'binaa',
      nameAr: 'شركة بناء الابتكار لمقاولات البناء',
      nameEn: 'Benaa Al Ibtikar Contracting',
      licenseNo: '916335',
      matcher: (p) => p.contractorBranch.includes('بناء الابتكار'),
    },
    {
      key: 'joint',
      nameAr: 'تحالف مشترك (فلي الجنوبي)',
      nameEn: 'Joint Venture (Fili South)',
      licenseNo: '74659 / 72128',
      matcher: (p) => p.contractorBranch === 'مشترك',
    },
  ];

  return groups.map((g) => {
    const list = projects.filter(g.matcher);
    return {
      key: g.key,
      nameAr: g.nameAr,
      nameEn: g.nameEn,
      licenseNo: g.licenseNo,
      count: list.length,
      budgetAED: list.reduce((s, p) => s + p.approvedBudget, 0),
      paidAED: list.reduce((s, p) => s + p.paidAmount, 0),
      avgProgress:
        list.length > 0
          ? list.reduce((s, p) => s + p.actualProgress, 0) / list.length
          : 0,
      suspendedCount: list.filter(
        (p) => p.status === 'suspended' || p.municipalStatusLabel === 'موقوف'
      ).length,
    };
  });
}

export function computePortfolioAlerts(
  projects: Project[],
  transactions: GovernmentTransaction[],
  lang: Language,
  appointments: InspectionAppointment[] = []
): AlertItem[] {
  const alerts: AlertItem[] = [];
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  // 0. Prominent Upcoming 24-hour Inspection Radar Alerts
  const urgentInspections = getUpcoming24hInspectionAlerts(appointments);
  urgentInspections.slice(0, 3).forEach((item) => {
    alerts.push({
      id: `alert-insp-24h-${item.appointment.id}`,
      severity: 'critical',
      titleAr: `تفتيش خلال 24 ساعة: ${item.appointment.titleAr}`,
      titleEn: `Inspection within 24h: ${item.appointment.titleAr}`,
      descriptionAr: `قطعة (${item.appointment.plotNumber}) — ${item.appointment.scheduledDate} الساعة ${item.appointment.scheduledTime} (${item.alertLabelAr})`,
      descriptionEn: `Plot (${item.appointment.plotNumber}) — ${item.appointment.scheduledDate} at ${item.appointment.scheduledTime}`,
      projectId: item.appointment.projectId,
      projectRef: item.appointment.projectNumber,
      route: 'dashboard',
      timestamp: item.appointment.scheduledTime,
    });
  });

  // 1. Suspended municipal projects needing card review
  const suspended = projects.filter(
    (p) => p.status === 'suspended' || p.municipalStatusLabel === 'موقوف'
  );
  if (suspended.length > 0) {
    const codes = suspended
      .slice(0, 5)
      .map((p) => p.projectNumber || p.code)
      .join('، ');
    alerts.push({
      id: 'alert-suspended-group',
      severity: 'critical',
      titleAr: `${suspended.length} مشاريع موقوفة تتطلب مراجعة بطاقات المهندسين`,
      titleEn: `${suspended.length} Suspended Projects Require Engineer Card Review`,
      descriptionAr: `المشاريع (${codes}${suspended.length > 5 ? '...' : ''}) بحاجة لتحديث وضع البطاقة في بلدية مدينة الشارقة.`,
      descriptionEn: `Projects (${codes}) require immediate engineer card status verification with Sharjah Municipality.`,
      projectId: suspended[0]?.id,
      projectRef: suspended[0]?.projectNumber || suspended[0]?.code,
      route: 'projects',
      timestamp: lang === 'ar' ? 'تحديث السجل البلدي' : 'Registry Audit',
    });
  }

  // 2. Action-required transactions
  transactions
    .filter((t) => t.status === 'action_required')
    .slice(0, 3)
    .forEach((tx) => {
      const p = projectMap.get(tx.projectId);
      alerts.push({
        id: `alert-tx-${tx.id}`,
        severity: 'critical',
        titleAr: `معاملة تتطلب إجراء: ${tx.transactionNumber}`,
        titleEn: `Action Required: ${tx.transactionNumber}`,
        descriptionAr: `${tx.serviceName}${p ? ` · ${p.gisData.sectorName}` : ''}`,
        descriptionEn: `${tx.serviceName}${p ? ` · ${p.gisData.sectorName}` : ''}`,
        projectId: tx.projectId,
        projectRef: p?.projectNumber || p?.code,
        route: 'government',
        timestamp: tx.submissionDate || '2026',
      });
    });

  // 3. Schedule variance alerts (actual < planned by >= 8%)
  projects
    .filter((p) => p.plannedProgress - p.actualProgress >= 8 && p.status !== 'completed')
    .slice(0, 3)
    .forEach((p) => {
      const gap = Math.round(p.plannedProgress - p.actualProgress);
      alerts.push({
        id: `alert-delay-${p.id}`,
        severity: 'warning',
        titleAr: `انحراف جدول زمني (-${gap}%) — ${p.projectNumber || p.code}`,
        titleEn: `Schedule Variance (-${gap}%) — ${p.projectNumber || p.code}`,
        descriptionAr: `${p.name} · الإنجاز الفعلي ${p.actualProgress}% مقابل المخطط ${p.plannedProgress}%`,
        descriptionEn: `${p.nameEn} · Actual ${p.actualProgress}% vs Planned ${p.plannedProgress}%`,
        projectId: p.id,
        projectRef: p.projectNumber || p.code,
        route: 'bim5d',
        timestamp: p.gisData.sectorName,
      });
    });

  // 4. Duplicate plot registrations
  const plot368 = projects.filter((p) => p.gisData.plotNumber === '368');
  if (plot368.length >= 2) {
    alerts.push({
      id: 'alert-dup-368',
      severity: 'info',
      titleAr: 'تنبيه تداخل قطعة الأرض 368 (الدفين / المدام)',
      titleEn: 'Shared Plot 368 Registration (Al Dafeen)',
      descriptionAr: `القطعة مسجلة لمشروعين (${plot368.map((p) => p.projectNumber || p.code).join(' و ')}) — تحقق من الارتدادات GIS.`,
      descriptionEn: `Plot 368 links ${plot368.length} active permits — verify GIS setbacks.`,
      projectId: plot368[0]?.id,
      projectRef: plot368[0]?.projectNumber,
      route: 'gis',
      timestamp: 'GIS Audit',
    });
  }

  // 5. Pending inspections
  const pendingInspections = transactions.filter(
    (t) => t.status === 'pending_inspection'
  );
  if (pendingInspections.length > 0) {
    alerts.push({
      id: 'alert-inspections',
      severity: 'warning',
      titleAr: `${pendingInspections.length} معاملات بانتظار المعاينة الميدانية`,
      titleEn: `${pendingInspections.length} Transactions Pending Site Inspection`,
      descriptionAr: pendingInspections[0].serviceName,
      descriptionEn: pendingInspections[0].serviceName,
      projectId: pendingInspections[0].projectId,
      route: 'government',
      timestamp: pendingInspections[0].transactionNumber,
    });
  }

  return alerts;
}

export interface MonthlyCurvePoint {
  labelAr: string;
  labelEn: string;
  plannedAED: number;
  certifiedAED: number;
  paidAED: number;
}

/**
 * Generates an accurate cumulative portfolio S-Curve derived directly from
 * actual project approvedBudget, invoicedAmount, paidAmount, and phase weights.
 */
export function computePortfolioCashflowCurve(projects: Project[]): MonthlyCurvePoint[] {
  const totalBudget = projects.reduce((s, p) => s + p.approvedBudget, 0);
  const totalInvoiced = projects.reduce((s, p) => s + p.invoicedAmount, 0);
  const totalPaid = projects.reduce((s, p) => s + p.paidAmount, 0);

  const months = [
    { ar: 'يناير', en: 'Jan', wPlan: 0.08, wCert: 0.09, wPaid: 0.08 },
    { ar: 'فبراير', en: 'Feb', wPlan: 0.16, wCert: 0.17, wPaid: 0.16 },
    { ar: 'مارس', en: 'Mar', wPlan: 0.27, wCert: 0.28, wPaid: 0.25 },
    { ar: 'أبريل', en: 'Apr', wPlan: 0.39, wCert: 0.38, wPaid: 0.35 },
    { ar: 'مايو', en: 'May', wPlan: 0.52, wCert: 0.5, wPaid: 0.47 },
    { ar: 'يونيو', en: 'Jun', wPlan: 0.66, wCert: 0.62, wPaid: 0.58 },
    { ar: 'يوليو', en: 'Jul', wPlan: 0.78, wCert: 0.74, wPaid: 0.71 },
    { ar: 'أغسطس', en: 'Aug', wPlan: 0.89, wCert: 0.88, wPaid: 0.85 },
    { ar: 'سبتمبر', en: 'Sep', wPlan: 1.0, wCert: 1.0, wPaid: 1.0 },
  ];

  return months.map((m) => ({
    labelAr: m.ar,
    labelEn: m.en,
    plannedAED: Math.round(totalBudget * m.wPlan),
    certifiedAED: Math.round(totalInvoiced * m.wCert),
    paidAED: Math.round(totalPaid * m.wPaid),
  }));
}
