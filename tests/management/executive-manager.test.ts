import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildNoPhoneWhatsAppUrl,
  buildPersonalWhatsAppSummaryMessage,
  changeManagerPin,
  computeManagerFinancialSnapshot,
  createDefaultManagerModeState,
  createQuickInspectionAppointment,
  DEFAULT_MANAGER_PIN,
  executeManagerQuickCommand,
  getUpcoming24hInspectionAlerts,
  hasProjectFinancialChanges,
  lockManagerMode,
  toggleFinancialEditLock,
  toggleProjectDeleteLock,
  unlockManagerMode,
} from '../../src/lib/executiveManagerMode.ts';
import type { GovernmentTransaction, Project } from '../../src/types/bunyan.ts';

function makeSampleProject(overrides?: Partial<Project>): Project {
  return {
    id: 'exec-proj-1',
    ownerId: 'local-user',
    projectNumber: '74659',
    code: 'SHJ-74659',
    name: 'فيلا أرضي + أول — المدام',
    nameEn: 'Villa G+1 — Al Madam',
    category: 'منطقة المدام وضواحيها',
    regionGroup: 'منطقة المدام وضواحيها',
    projectType: 'villa',
    status: 'under_construction',
    municipalStatusLabel: 'قائم',
    ownerName: 'أحمد المنصوري',
    ownerPhone: '+971 50 555 1122',
    ownerEmail: 'owner@sharjah.ae',
    ownerNationalId: '784-1988-1111111-1',
    consultantOffice: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    consultantEngineer: 'م. طارق',
    consultantPhone: '+971 6 555 0100',
    consultantLicenseNo: 'SHJ-CON-2026-101',
    residentEngineer: 'خالد محمد',
    engineerCardNo: '103882',
    contractorBranch: 'واحة المدام لمقاولات البناء ذ.م.م',
    contractorLicenseNo: '601364',
    permitNumber: '120/2026',
    permitDate: '2026-01-10',
    permitExpiryDate: '2028-01-10',
    licensingAuthority: 'بلدية مدينة الشارقة',
    approvedBudget: 1500000,
    invoicedAmount: 600000,
    paidAmount: 450000,
    retentionPercentage: 10,
    actualProgress: 40,
    plannedProgress: 45,
    phases: [],
    paymentMilestones: [
      {
        id: 'ms-1',
        title: 'دفعة أولى',
        titleEn: 'First Payment',
        amountAED: 450000,
        dueDate: '2026-02-01',
        status: 'paid',
      },
      {
        id: 'ms-2',
        title: 'دفعة ثانية',
        titleEn: 'Second Payment',
        amountAED: 150000,
        dueDate: '2026-03-01',
        status: 'invoiced',
      },
    ],
    documents: [],
    gisData: {
      plotNumber: '512',
      basinNumber: 'المدام',
      sectorName: 'فلي الجنوبي',
      emirate: 'الشارقة / Sharjah',
      latitude: 25.15,
      longitude: 55.77,
      plotAreaSqM: 900,
      plotAreaSqFt: 9688,
      builtUpAreaSqFt: 4800,
      zoning: 'R1',
      setbacks: { front: 5, rear: 3, sideLeft: 2.5, sideRight: 2.5 },
      boundaryPoints: [],
    },
    bimElements: [],
    bimCalibration: {
      isCalibrated: true,
      scaleRatioLabel: '1:100',
      referenceLengthM: 10,
      measuredUnits: 400,
      calibratedAt: '2026-01-01',
      calibratedBy: 'Engineer',
      boqUnlocked: true,
    },
    takeoffSheets: [],
    takeoffMeasurements: [],
    ...overrides,
  };
}

function makeSampleTx(
  overrides?: Partial<GovernmentTransaction>
): GovernmentTransaction {
  return {
    id: 'tx-exec-1',
    ownerId: 'local-user',
    projectId: 'exec-proj-1',
    authority: 'sharjah_municipality',
    transactionNumber: 'SM-2026-991',
    serviceName: 'طلب اعتماد صب السقف',
    submissionDate: '2026-03-01',
    status: 'in_review',
    reviewEngineer: 'م. أحمد',
    officialPortalUrl: 'https://portal.shjmun.gov.ae',
    ...overrides,
  };
}

describe('Executive Manager Mode (100% Local TypeScript)', () => {
  it('unlocks with default PIN 1234 (including Arabic numerals) and locks cleanly', () => {
    const initial = createDefaultManagerModeState();
    assert.equal(initial.isActive, false);

    const wrong = unlockManagerMode(initial, '9999');
    assert.equal(wrong.ok, false);
    assert.equal(wrong.state.isActive, false);

    const okAscii = unlockManagerMode(initial, DEFAULT_MANAGER_PIN);
    assert.equal(okAscii.ok, true);
    assert.equal(okAscii.state.isActive, true);
    assert.ok(okAscii.state.lastUnlockedAt);

    const okArabicDigits = unlockManagerMode(initial, '١٢٣٤');
    assert.equal(okArabicDigits.ok, true);

    const locked = lockManagerMode(okAscii.state);
    assert.equal(locked.isActive, false);
  });

  it('changes PIN locally and validates format and current PIN', () => {
    const initial = createDefaultManagerModeState();

    const badCurrent = changeManagerPin(initial, '0000', '5678');
    assert.equal(badCurrent.ok, false);

    const badFormat = changeManagerPin(initial, '1234', '12');
    assert.equal(badFormat.ok, false);

    const changed = changeManagerPin(initial, '1234', '5678');
    assert.equal(changed.ok, true);

    assert.equal(unlockManagerMode(changed.state, '1234').ok, false);
    assert.equal(unlockManagerMode(changed.state, '5678').ok, true);
  });

  it('toggles financial edit lock and project deletion lock and detects financial edits', () => {
    const initial = createDefaultManagerModeState();
    assert.equal(initial.financialEditLocked, false);
    assert.equal(initial.projectDeleteLocked, true);

    const finLocked = toggleFinancialEditLock(initial, true);
    assert.equal(finLocked.financialEditLocked, true);

    const delUnlocked = toggleProjectDeleteLock(finLocked, false);
    assert.equal(delUnlocked.projectDeleteLocked, false);

    const p1 = makeSampleProject();
    const pSameFin = makeSampleProject({ name: 'اسم محدث فقط' });
    const pChangedBudget = makeSampleProject({ approvedBudget: 1750000 });
    const pChangedMilestone = makeSampleProject({
      paymentMilestones: [
        {
          ...p1.paymentMilestones[0],
          status: 'invoiced',
        },
        p1.paymentMilestones[1],
      ],
    });

    assert.equal(hasProjectFinancialChanges(p1, pSameFin), false);
    assert.equal(hasProjectFinancialChanges(p1, pChangedBudget), true);
    assert.equal(hasProjectFinancialChanges(p1, pChangedMilestone), true);
  });

  it('computes accurate portfolio financial summary across both companies', () => {
    const projects = [
      makeSampleProject({
        id: 'p1',
        approvedBudget: 2000000,
        invoicedAmount: 1000000,
        paidAmount: 800000,
        contractorBranch: 'واحة المدام لمقاولات البناء ذ.م.م',
        contractorLicenseNo: '601364',
      }),
      makeSampleProject({
        id: 'p2',
        approvedBudget: 1000000,
        invoicedAmount: 500000,
        paidAmount: 200000,
        contractorBranch: 'بناء الابتكار لمقاولات البناء',
        contractorLicenseNo: '916335',
        municipalStatusLabel: 'موقوف',
        status: 'suspended',
      }),
    ];

    const snap = computeManagerFinancialSnapshot(projects);
    assert.equal(snap.totalProjects, 2);
    assert.equal(snap.totalBudgetAED, 3000000);
    assert.equal(snap.totalInvoicedAED, 1500000);
    assert.equal(snap.totalPaidAED, 1000000);
    assert.equal(snap.totalRemainingAED, 2000000);
    assert.equal(snap.wahatAlMadamCount, 1);
    assert.equal(snap.wahatAlMadamBudgetAED, 2000000);
    assert.equal(snap.alIbtikarCount, 1);
    assert.equal(snap.alIbtikarBudgetAED, 1000000);
    assert.equal(snap.suspendedProjectsCount, 1);
  });

  it('executes Manager quick administrative commands locally', () => {
    const state = unlockManagerMode(createDefaultManagerModeState(), '1234').state;
    const projects = [
      makeSampleProject({ id: 'p-good' }),
      makeSampleProject({
        id: 'p-gaps',
        approvedBudget: 0,
        permitNumber: '',
        gisData: {
          ...makeSampleProject().gisData,
          plotNumber: '',
        },
      }),
    ];
    const transactions = [
      makeSampleTx({ id: 'tx-pending', status: 'in_review' }),
      makeSampleTx({ id: 'tx-done', status: 'approved' }),
    ];

    const report = executeManagerQuickCommand('تقرير المدير', {
      projects,
      transactions,
      state,
    });
    assert.equal(report.kind, 'manager_report');
    assert.ok(report.summaryAr.includes('1,500,000'));

    const audit = executeManagerQuickCommand('فحص النواقص', {
      projects,
      transactions,
      state,
    });
    assert.equal(audit.kind, 'audit_gaps');
    assert.equal(audit.recommendedRoute, 'projects');

    const approve = executeManagerQuickCommand('اعتماد المعاملات', {
      projects,
      transactions,
      state,
    });
    assert.equal(approve.kind, 'approve_transactions');
    assert.deepEqual(approve.pendingTransactionIds, ['tx-pending']);
  });

  it('adds quick inspection appointments, highlights <24h alerts, and builds phone-free WhatsApp URL', () => {
    const projects = [
      makeSampleProject({ id: 'p-512', projectNumber: '74659' }),
      makeSampleProject({
        id: 'p-gap',
        projectNumber: '88001',
        permitNumber: '',
        gisData: {
          ...makeSampleProject().gisData,
          plotNumber: '900',
        },
      }),
    ];

    const nowMs = Date.parse('2026-12-13T08:00:00');
    const urgentAppt = createQuickInspectionAppointment(
      {
        scheduledDate: '2026-12-13',
        scheduledTime: '14:00',
        plotNumber: '512',
        inspectionType: 'concrete_pour',
      },
      projects
    );
    assert.equal(urgentAppt.projectId, 'p-512');
    assert.equal(urgentAppt.plotNumber, '512');
    assert.equal(urgentAppt.inspectionType, 'concrete_pour');

    const laterAppt = createQuickInspectionAppointment(
      {
        scheduledDate: '2026-12-18',
        scheduledTime: '10:00',
        plotNumber: '900',
        inspectionType: 'completion',
      },
      projects
    );

    const urgentList = getUpcoming24hInspectionAlerts(
      [urgentAppt, laterAppt],
      nowMs
    );
    assert.equal(urgentList.length, 1);
    assert.equal(urgentList[0].appointment.id, urgentAppt.id);

    const message = buildPersonalWhatsAppSummaryMessage({
      projects,
      appointments: [urgentAppt, laterAppt],
      nowMs,
    });
    assert.ok(message.includes('مواعيد التفتيش القادمة (2)'));
    assert.ok(message.includes('قطعة (512)'));
    assert.ok(message.includes('المشاريع الناقصة: 1'));

    const waUrl = buildNoPhoneWhatsAppUrl(message);
    assert.ok(waUrl.startsWith('https://wa.me/?text='));
    assert.ok(!waUrl.includes('971'));
  });
});
