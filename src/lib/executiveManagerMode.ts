import {
  auditProjectsPortfolio,
  evaluateInspectionAlerts,
  type EvaluatedInspectionAlert,
  type InspectionAppointment,
  type InspectionCategory,
} from './portfolioTools.ts';
import type {
  GovernmentTransaction,
  Project,
  WorkspaceRoute,
} from '../types/bunyan.ts';

export const DEFAULT_MANAGER_PIN = '1234';
export const MANAGER_MODE_STORAGE_KEY = 'al_bunyan_manager_mode_v1';

export interface ManagerModeState {
  isActive: boolean;
  pinHash: string;
  financialEditLocked: boolean;
  projectDeleteLocked: boolean;
  lastUnlockedAt: string | null;
  pinUpdatedAt: string | null;
}

export interface ManagerFinancialSnapshot {
  totalProjects: number;
  totalBudgetAED: number;
  totalInvoicedAED: number;
  totalPaidAED: number;
  totalRemainingAED: number;
  totalRetentionAED: number;
  invoicingRatePct: number;
  collectionRatePct: number;
  zeroBudgetCount: number;
  wahatAlMadamBudgetAED: number;
  wahatAlMadamCount: number;
  alIbtikarBudgetAED: number;
  alIbtikarCount: number;
  suspendedProjectsCount: number;
}

export type ManagerQuickCommandKind =
  | 'manager_report'
  | 'audit_gaps'
  | 'approve_transactions'
  | 'toggle_financial_lock'
  | 'toggle_delete_lock';

export interface ManagerQuickCommandOutput {
  kind: ManagerQuickCommandKind;
  executedAt: string;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  highlightsAr: string[];
  highlightsEn: string[];
  pendingTransactionIds: string[];
  recommendedRoute?: WorkspaceRoute;
  suggestedLockPatch?: Partial<
    Pick<ManagerModeState, 'financialEditLocked' | 'projectDeleteLocked'>
  >;
}

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_INDIC_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function normalizePinDigits(raw: string): string {
  let out = '';
  for (const ch of raw.trim()) {
    const arIdx = ARABIC_INDIC_DIGITS.indexOf(ch);
    if (arIdx !== -1) {
      out += String(arIdx);
      continue;
    }
    const faIdx = PERSIAN_INDIC_DIGITS.indexOf(ch);
    if (faIdx !== -1) {
      out += String(faIdx);
      continue;
    }
    out += ch;
  }
  return out;
}

export function isValidManagerPinFormat(pin: string): boolean {
  const normalized = normalizePinDigits(pin);
  return /^\d{4,8}$/.test(normalized);
}

/**
 * Deterministic, synchronous, zero-dependency local hash for browser/Node PIN storage.
 */
export function hashLocalPin(pin: string): string {
  const normalized = normalizePinDigits(pin);
  const salted = `al-bunyan::exec-pin::${normalized}::uae-shj`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < salted.length; i++) {
    const code = salted.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i * 17;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `pin_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

export function createDefaultManagerModeState(): ManagerModeState {
  return {
    isActive: false,
    pinHash: hashLocalPin(DEFAULT_MANAGER_PIN),
    financialEditLocked: false,
    projectDeleteLocked: true,
    lastUnlockedAt: null,
    pinUpdatedAt: null,
  };
}

export function loadManagerModeState(): ManagerModeState {
  const fallback = createDefaultManagerModeState();
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback;
    }
    const raw = window.localStorage.getItem(MANAGER_MODE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ManagerModeState>;
    return {
      isActive: Boolean(parsed.isActive),
      pinHash:
        typeof parsed.pinHash === 'string' && parsed.pinHash.startsWith('pin_')
          ? parsed.pinHash
          : fallback.pinHash,
      financialEditLocked: Boolean(parsed.financialEditLocked),
      projectDeleteLocked:
        typeof parsed.projectDeleteLocked === 'boolean'
          ? parsed.projectDeleteLocked
          : true,
      lastUnlockedAt:
        typeof parsed.lastUnlockedAt === 'string' ? parsed.lastUnlockedAt : null,
      pinUpdatedAt:
        typeof parsed.pinUpdatedAt === 'string' ? parsed.pinUpdatedAt : null,
    };
  } catch {
    return fallback;
  }
}

export function saveManagerModeState(state: ManagerModeState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(MANAGER_MODE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private-browsing write errors gracefully
  }
}

export function verifyManagerPin(pin: string, state: ManagerModeState): boolean {
  const normalized = normalizePinDigits(pin);
  if (!normalized) return false;
  return hashLocalPin(normalized) === state.pinHash;
}

export function unlockManagerMode(
  state: ManagerModeState,
  pin: string
): { ok: boolean; state: ManagerModeState; errorAr?: string; errorEn?: string } {
  const normalized = normalizePinDigits(pin);
  if (!normalized) {
    return {
      ok: false,
      state,
      errorAr: 'يرجى إدخال الرقم السري للمدير.',
      errorEn: 'Please enter the Manager PIN.',
    };
  }
  if (!verifyManagerPin(normalized, state)) {
    return {
      ok: false,
      state,
      errorAr: 'الرقم السري غير صحيح. يرجى المحاولة مرة أخرى.',
      errorEn: 'Incorrect PIN. Please try again.',
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      isActive: true,
      lastUnlockedAt: new Date().toISOString(),
    },
  };
}

export function lockManagerMode(state: ManagerModeState): ManagerModeState {
  return {
    ...state,
    isActive: false,
  };
}

export function changeManagerPin(
  state: ManagerModeState,
  currentPin: string,
  newPin: string
): { ok: boolean; state: ManagerModeState; errorAr?: string; errorEn?: string } {
  if (!verifyManagerPin(currentPin, state)) {
    return {
      ok: false,
      state,
      errorAr: 'الرقم السري الحالي غير صحيح.',
      errorEn: 'Current PIN is incorrect.',
    };
  }
  const normalizedNew = normalizePinDigits(newPin);
  if (!isValidManagerPinFormat(normalizedNew)) {
    return {
      ok: false,
      state,
      errorAr: 'يجب أن يتكون الرقم السري الجديد من 4 إلى 8 أرقام.',
      errorEn: 'New PIN must be 4 to 8 digits.',
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      pinHash: hashLocalPin(normalizedNew),
      pinUpdatedAt: new Date().toISOString(),
    },
  };
}

export function toggleFinancialEditLock(
  state: ManagerModeState,
  locked?: boolean
): ManagerModeState {
  return {
    ...state,
    financialEditLocked:
      typeof locked === 'boolean' ? locked : !state.financialEditLocked,
  };
}

export function toggleProjectDeleteLock(
  state: ManagerModeState,
  locked?: boolean
): ManagerModeState {
  return {
    ...state,
    projectDeleteLocked:
      typeof locked === 'boolean' ? locked : !state.projectDeleteLocked,
  };
}

export function hasProjectFinancialChanges(
  prevProject: Project | undefined,
  nextProject: Project
): boolean {
  if (!prevProject) return false;
  if (Number(prevProject.approvedBudget || 0) !== Number(nextProject.approvedBudget || 0)) {
    return true;
  }
  if (Number(prevProject.invoicedAmount || 0) !== Number(nextProject.invoicedAmount || 0)) {
    return true;
  }
  if (Number(prevProject.paidAmount || 0) !== Number(nextProject.paidAmount || 0)) {
    return true;
  }
  if (
    Number(prevProject.retentionPercentage || 0) !==
    Number(nextProject.retentionPercentage || 0)
  ) {
    return true;
  }
  const prevMs = JSON.stringify(prevProject.paymentMilestones || []);
  const nextMs = JSON.stringify(nextProject.paymentMilestones || []);
  return prevMs !== nextMs;
}

export function computeManagerFinancialSnapshot(
  projects: Project[]
): ManagerFinancialSnapshot {
  let totalBudgetAED = 0;
  let totalInvoicedAED = 0;
  let totalPaidAED = 0;
  let totalRetentionAED = 0;
  let zeroBudgetCount = 0;
  let wahatAlMadamBudgetAED = 0;
  let wahatAlMadamCount = 0;
  let alIbtikarBudgetAED = 0;
  let alIbtikarCount = 0;
  let suspendedProjectsCount = 0;

  for (const p of projects) {
    const budget = Number(p.approvedBudget) || 0;
    const invoiced = Number(p.invoicedAmount) || 0;
    const paid = Number(p.paidAmount) || 0;
    const retentionPct = Number(p.retentionPercentage) || 10;

    totalBudgetAED += budget;
    totalInvoicedAED += invoiced;
    totalPaidAED += paid;
    totalRetentionAED += Math.round((invoiced * retentionPct) / 100);

    if (budget <= 0) zeroBudgetCount += 1;
    if (p.status === 'suspended' || p.municipalStatusLabel === 'موقوف') {
      suspendedProjectsCount += 1;
    }

    const contractor = `${p.contractorBranch || ''} ${p.contractorLicenseNo || ''}`;
    if (contractor.includes('واحة المدام') || contractor.includes('601364')) {
      wahatAlMadamBudgetAED += budget;
      wahatAlMadamCount += 1;
    }
    if (contractor.includes('الابتكار') || contractor.includes('916335')) {
      alIbtikarBudgetAED += budget;
      alIbtikarCount += 1;
    }
  }

  const totalRemainingAED = Math.max(0, totalBudgetAED - totalPaidAED);
  const invoicingRatePct =
    totalBudgetAED > 0
      ? Number(((totalInvoicedAED / totalBudgetAED) * 100).toFixed(1))
      : 0;
  const collectionRatePct =
    totalInvoicedAED > 0
      ? Number(((totalPaidAED / totalInvoicedAED) * 100).toFixed(1))
      : 0;

  return {
    totalProjects: projects.length,
    totalBudgetAED,
    totalInvoicedAED,
    totalPaidAED,
    totalRemainingAED,
    totalRetentionAED,
    invoicingRatePct,
    collectionRatePct,
    zeroBudgetCount,
    wahatAlMadamBudgetAED,
    wahatAlMadamCount,
    alIbtikarBudgetAED,
    alIbtikarCount,
    suspendedProjectsCount,
  };
}

function formatAedShort(val: number): string {
  return `${Math.round(val).toLocaleString('en-US')} د.إ`;
}

export function resolveManagerCommandKind(input: string): ManagerQuickCommandKind {
  const q = input.trim().toLowerCase();
  if (
    q.includes('نواقص') ||
    q.includes('فحص') ||
    q.includes('تدقيق') ||
    q.includes('audit') ||
    q.includes('gap')
  ) {
    return 'audit_gaps';
  }
  if (
    q.includes('اعتماد') ||
    q.includes('معاملات') ||
    q.includes('موافق') ||
    q.includes('approve') ||
    q.includes('transaction')
  ) {
    return 'approve_transactions';
  }
  if (q.includes('مالي') || q.includes('financial')) {
    return 'toggle_financial_lock';
  }
  if (q.includes('حذف') || q.includes('delete')) {
    return 'toggle_delete_lock';
  }
  return 'manager_report';
}

export function executeManagerQuickCommand(
  commandOrText: ManagerQuickCommandKind | string,
  context: {
    projects: Project[];
    transactions: GovernmentTransaction[];
    state: ManagerModeState;
  }
): ManagerQuickCommandOutput {
  const { projects, transactions, state } = context;
  const nowIso = new Date().toISOString();
  const knownKinds: ManagerQuickCommandKind[] = [
    'manager_report',
    'audit_gaps',
    'approve_transactions',
    'toggle_financial_lock',
    'toggle_delete_lock',
  ];
  const kind: ManagerQuickCommandKind = knownKinds.includes(
    commandOrText as ManagerQuickCommandKind
  )
    ? (commandOrText as ManagerQuickCommandKind)
    : resolveManagerCommandKind(commandOrText);

  const financial = computeManagerFinancialSnapshot(projects);
  const pendingTransactions = transactions.filter((t) => t.status !== 'approved');

  if (kind === 'audit_gaps') {
    const audit = auditProjectsPortfolio(projects);
    const incompleteProjects = audit.records.filter((r) => r.healthScorePct < 100);
    const topPriority = incompleteProjects
      .slice(0, 3)
      .map(
        (r) =>
          `${r.projectNumber || r.name} (${r.healthScorePct}% — ${r.gaps
            .slice(0, 2)
            .map((g) => g.labelAr)
            .join('، ')})`
      );

    return {
      kind: 'audit_gaps',
      executedAt: nowIso,
      titleAr: 'نتيجة فحص النواقص الفوري',
      titleEn: 'Instant Portfolio Gap Audit',
      summaryAr: `تم فحص ${audit.totalProjects} مشروعاً: ${audit.incompleteProjectsCount} مشروعاً يحتاج استكمال بيانات، ومتوسط الجاهزية ${audit.avgHealthScorePct}%.`,
      summaryEn: `Audited ${audit.totalProjects} projects: ${audit.incompleteProjectsCount} require data completion (avg health ${audit.avgHealthScorePct}%).`,
      highlightsAr: [
        `نواقص إدارية: ${audit.missingAdminCount} مشروع · نواقص هندسية/GIS: ${audit.missingEngineeringCount} مشروع · قيمة مالية صفرية: ${audit.zeroBudgetCount} مشروع`,
        ...(topPriority.length > 0
          ? [`أولوية الاستكمال: ${topPriority.join(' | ')}`]
          : ['جميع المشاريع مكتملة البيانات بنسبة 100%.']),
      ],
      highlightsEn: [
        `Admin gaps: ${audit.missingAdminCount} · GIS/Municipal gaps: ${audit.missingEngineeringCount} · Zero-budget: ${audit.zeroBudgetCount}`,
        ...(topPriority.length > 0
          ? [`Priority queue: ${topPriority.join(' | ')}`]
          : ['All projects passed 100% readiness check.']),
      ],
      pendingTransactionIds: [],
      recommendedRoute: 'projects',
    };
  }

  if (kind === 'approve_transactions') {
    const ids = pendingTransactions.map((t) => t.id);
    return {
      kind: 'approve_transactions',
      executedAt: nowIso,
      titleAr: 'اعتماد المعاملات البلدية المعلقة',
      titleEn: 'Batch Approve Municipal Transactions',
      summaryAr:
        ids.length > 0
          ? `تم رصد واعتماد ${ids.length} معاملة قيد الإجراء أو المراجعة في السجل المحلي فوراً.`
          : 'جميع المعاملات البلدية معتمدة مسبقاً ولا توجد معاملات معلقة.',
      summaryEn:
        ids.length > 0
          ? `Identified and approved ${ids.length} pending municipal transactions locally.`
          : 'All municipal transactions are already approved.',
      highlightsAr:
        ids.length > 0
          ? pendingTransactions
              .slice(0, 4)
              .map(
                (t) =>
                  `${t.transactionNumber} — ${t.serviceName} (${t.authority})`
              )
          : ['لا توجد معاملات متأخرة أو بانتظار الاعتماد التنفيذي.'],
      highlightsEn:
        ids.length > 0
          ? pendingTransactions
              .slice(0, 4)
              .map((t) => `${t.transactionNumber} — ${t.serviceName} (${t.authority})`)
          : ['Zero pending transactions waiting for executive approval.'],
      pendingTransactionIds: ids,
      recommendedRoute: 'government',
    };
  }

  if (kind === 'toggle_financial_lock') {
    const q = commandOrText.toLowerCase();
    const targetLocked = q.includes('فتح') || q.includes('unlock')
      ? false
      : q.includes('قفل') || q.includes('lock')
        ? true
        : !state.financialEditLocked;

    return {
      kind: 'toggle_financial_lock',
      executedAt: nowIso,
      titleAr: targetLocked
        ? 'تفعيل قفل البيانات المالية'
        : 'فتح تعديل البيانات المالية',
      titleEn: targetLocked
        ? 'Financial Editing Locked'
        : 'Financial Editing Unlocked',
      summaryAr: targetLocked
        ? 'تم إقفال تعديل الميزانيات والمستخلصات والدفعات في كافة شاشات النظام.'
        : 'تم فتح صلاحية تعديل الميزانيات والمستخلصات من قبل المدير العام.',
      summaryEn: targetLocked
        ? 'Contract budgets and payment milestones are now locked across all views.'
        : 'Contract budgets and payment milestones are now unlocked for editing.',
      highlightsAr: [
        `إجمالي العقود المحمية: ${formatAedShort(financial.totalBudgetAED)}`,
      ],
      highlightsEn: [
        `Protected contract value: ${Math.round(financial.totalBudgetAED).toLocaleString('en-US')} AED`,
      ],
      pendingTransactionIds: [],
      suggestedLockPatch: { financialEditLocked: targetLocked },
    };
  }

  if (kind === 'toggle_delete_lock') {
    const q = commandOrText.toLowerCase();
    const targetLocked = q.includes('فتح') || q.includes('unlock')
      ? false
      : q.includes('قفل') || q.includes('lock')
        ? true
        : !state.projectDeleteLocked;

    return {
      kind: 'toggle_delete_lock',
      executedAt: nowIso,
      titleAr: targetLocked ? 'تفعيل قفل حذف المشاريع' : 'فتح صلاحية حذف المشاريع',
      titleEn: targetLocked ? 'Project Deletion Locked' : 'Project Deletion Unlocked',
      summaryAr: targetLocked
        ? 'تم قفل حذف المشاريع لحماية السجل الموحد من الحذف غير المقصود.'
        : 'تم فتح صلاحية حذف المشاريع في السجل الموحد للمدير العام.',
      summaryEn: targetLocked
        ? 'Project deletion is now locked across the registry.'
        : 'Project deletion is now unlocked for Executive Manager.',
      highlightsAr: [
        `عدد المشاريع في المحفظة: ${financial.totalProjects} مشروعاً`,
      ],
      highlightsEn: [`Portfolio projects count: ${financial.totalProjects}`],
      pendingTransactionIds: [],
      suggestedLockPatch: { projectDeleteLocked: targetLocked },
    };
  }

  // Default: 'manager_report'
  return {
    kind: 'manager_report',
    executedAt: nowIso,
    titleAr: 'التقرير التنفيذي للمدير العام',
    titleEn: 'Executive Manager Portfolio Digest',
    summaryAr: `إجمالي العقود ${formatAedShort(financial.totalBudgetAED)} عبر ${financial.totalProjects} مشروعاً — المفوتر ${formatAedShort(financial.totalInvoicedAED)} (${financial.invoicingRatePct}%) والمدفوع ${formatAedShort(financial.totalPaidAED)} (تحصيل ${financial.collectionRatePct}%).`,
    summaryEn: `Total portfolio value ${Math.round(financial.totalBudgetAED).toLocaleString('en-US')} AED across ${financial.totalProjects} projects — Invoiced ${financial.invoicingRatePct}%, Collected ${financial.collectionRatePct}%.`,
    highlightsAr: [
      `واحة المدام: ${financial.wahatAlMadamCount} مشروع (${formatAedShort(financial.wahatAlMadamBudgetAED)}) · بناء الابتكار: ${financial.alIbtikarCount} مشروع (${formatAedShort(financial.alIbtikarBudgetAED)})`,
      `الرصيد المتبقي بالعقود: ${formatAedShort(financial.totalRemainingAED)} · معاملات بانتظار الاعتماد: ${pendingTransactions.length} · مشاريع موقوفة: ${financial.suspendedProjectsCount}`,
    ],
    highlightsEn: [
      `Wahat Al Madam: ${financial.wahatAlMadamCount} projects (${Math.round(financial.wahatAlMadamBudgetAED).toLocaleString('en-US')} AED) · Al Ibtikar: ${financial.alIbtikarCount} projects (${Math.round(financial.alIbtikarBudgetAED).toLocaleString('en-US')} AED)`,
      `Remaining contract balance: ${Math.round(financial.totalRemainingAED).toLocaleString('en-US')} AED · Pending transactions: ${pendingTransactions.length} · Suspended: ${financial.suspendedProjectsCount}`,
    ],
    pendingTransactionIds: [],
    recommendedRoute: 'executive',
  };
}

/* ============================================================================
 * INSPECTION RADAR & NO-PHONE PERSONAL WHATSAPP SUMMARY (100% LOCAL)
 * ========================================================================== */

export const INSPECTION_TYPE_OPTIONS: ReadonlyArray<{
  value: InspectionCategory;
  labelAr: string;
  labelEn: string;
  authorityAr: string;
}> = [
  {
    value: 'demarcation',
    labelAr: 'تثبيت علائم وحدود القطعة',
    labelEn: 'Plot Demarcation & Setbacks',
    authorityAr: 'دائرة التخطيط والمساحة',
  },
  {
    value: 'foundations',
    labelAr: 'فحص حديد وأعمال القواعد',
    labelEn: 'Foundations & Rebar Inspection',
    authorityAr: 'بلدية الشارقة',
  },
  {
    value: 'columns_slabs',
    labelAr: 'تفتيش الأعمدة والأسقف',
    labelEn: 'Columns & Slabs Inspection',
    authorityAr: 'بلدية الشارقة',
  },
  {
    value: 'concrete_pour',
    labelAr: 'معاينة واعتماد صب الخرسانة',
    labelEn: 'Concrete Pour Inspection',
    authorityAr: 'بلدية الشارقة / المختبر',
  },
  {
    value: 'sewa_mep',
    labelAr: 'معاينة خدمات سيوا (SEWA)',
    labelEn: 'SEWA MEP & Insulation',
    authorityAr: 'هيئة كهرباء ومياه الشارقة',
  },
  {
    value: 'civil_defense',
    labelAr: 'تفتيش الدفاع المدني',
    labelEn: 'Civil Defense Safety Inspection',
    authorityAr: 'الدفاع المدني بالشارقة',
  },
  {
    value: 'completion',
    labelAr: 'معاينة شهادة الإنجاز النهائية',
    labelEn: 'Final Completion Inspection',
    authorityAr: 'بلدية الشارقة',
  },
  {
    value: 'general',
    labelAr: 'تفتيش بلدي دوري',
    labelEn: 'Routine Municipal Inspection',
    authorityAr: 'بلدية الشارقة',
  },
];

export interface QuickInspectionInput {
  scheduledDate: string;
  scheduledTime: string;
  plotNumber: string;
  inspectionType: InspectionCategory;
  fallbackProject?: Project;
}

export function createQuickInspectionAppointment(
  input: QuickInspectionInput,
  projects: Project[]
): InspectionAppointment {
  const cleanPlot = input.plotNumber.trim();
  const matched =
    projects.find(
      (p) =>
        cleanPlot &&
        (p.gisData?.plotNumber || '').trim().toLowerCase() === cleanPlot.toLowerCase()
    ) ||
    input.fallbackProject ||
    projects[0];

  const option =
    INSPECTION_TYPE_OPTIONS.find((o) => o.value === input.inspectionType) ||
    INSPECTION_TYPE_OPTIONS[INSPECTION_TYPE_OPTIONS.length - 1];

  const safeDate =
    input.scheduledDate.trim() || new Intl.DateTimeFormat('en-CA').format(new Date());
  const safeTime = input.scheduledTime.trim() || '09:30';

  return {
    id: `insp-radar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    projectId: matched?.id || 'local-plot',
    projectNumber: matched ? matched.projectNumber || matched.code : cleanPlot || '—',
    plotNumber: cleanPlot || matched?.gisData?.plotNumber || '—',
    municipalityAr: matched?.licensingAuthority || 'بلدية الشارقة',
    inspectionType: option.value,
    titleAr: option.labelAr,
    scheduledDate: safeDate,
    scheduledTime: safeTime,
    inspectorOrAuthority: option.authorityAr,
    completed: false,
    createdAt: new Date().toISOString(),
  };
}

export function getUpcoming24hInspectionAlerts(
  appointments: InspectionAppointment[],
  nowMs: number = Date.now()
): EvaluatedInspectionAlert[] {
  return evaluateInspectionAlerts(appointments, nowMs).filter(
    (item) =>
      !item.appointment.completed &&
      (item.urgency === 'today_morning' ||
        item.urgency === 'within_24h' ||
        (item.hoursUntil >= -1 && item.hoursUntil <= 24))
  );
}

export function buildPersonalWhatsAppSummaryMessage(params: {
  projects: Project[];
  appointments: InspectionAppointment[];
  nowMs?: number;
}): string {
  const nowMs = params.nowMs ?? Date.now();
  const dateStr = new Intl.DateTimeFormat('en-CA').format(new Date(nowMs));
  const audit = auditProjectsPortfolio(params.projects);
  const evaluated = evaluateInspectionAlerts(params.appointments, nowMs).filter(
    (a) => !a.appointment.completed
  );
  const urgent24h = getUpcoming24hInspectionAlerts(params.appointments, nowMs);
  const upcomingOrdered = evaluated.filter((a) => a.hoursUntil >= -2);

  const lines: string[] = [
    `*ملخص البنيان الشخصي — ${dateStr}*`,
    `إجمالي المشاريع: ${audit.totalProjects} | المشاريع الناقصة: ${audit.incompleteProjectsCount}`,
    '',
    `*مواعيد التفتيش القادمة (${upcomingOrdered.length}):*`,
  ];

  if (upcomingOrdered.length === 0) {
    lines.push('— لا توجد مواعيد تفتيش قادمة مسجلة حالياً.');
  } else {
    upcomingOrdered.slice(0, 6).forEach((item) => {
      const is24h = urgent24h.some((u) => u.appointment.id === item.appointment.id);
      const badge = is24h ? 'تنبيه 24 ساعة - ' : '';
      lines.push(
        `• ${badge}${item.appointment.titleAr} | قطعة (${item.appointment.plotNumber || '—'}) | ${item.appointment.scheduledDate} الساعة ${item.appointment.scheduledTime}`
      );
    });
  }

  lines.push('');
  lines.push(`*المشاريع التي تحتاج استكمال نواقص (${audit.incompleteProjectsCount}):*`);
  const topGaps = audit.records.filter((r) => r.healthScorePct < 100).slice(0, 4);
  if (topGaps.length === 0) {
    lines.push('— جميع المشاريع مكتملة البيانات بنسبة 100%.');
  } else {
    topGaps.forEach((rec) => {
      lines.push(
        `• مشروع ${rec.projectNumber} (${rec.healthScorePct}%): ${rec.gaps
          .slice(0, 2)
          .map((g) => g.labelAr)
          .join(' + ')}`
      );
    });
  }

  return lines.join('\n');
}

/**
 * Generates the official phone-free WhatsApp share URL (`https://wa.me/?text=...`)
 * so the user picks their own chat without storing or requesting any phone number.
 */
export function buildNoPhoneWhatsAppUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

