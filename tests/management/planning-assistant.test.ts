import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  evaluatePlanningChecklist,
  extractPlanningPortalFields,
  PLANNING_ATTACHMENTS_CHECKLIST,
} from '../../src/lib/planningAssistant.ts';
import type { Project } from '../../src/types/bunyan.ts';

function makeProject(overrides?: Partial<Project>): Project {
  return {
    id: 'plan-proj-1',
    ownerId: 'local-user',
    projectNumber: '74659',
    code: 'SHJ-74659',
    name: 'فيلا أرضي + أول — فلي الجنوبي',
    nameEn: 'Villa G+1 — Al Falah South',
    category: 'منطقة المدام وضواحيها',
    regionGroup: 'منطقة المدام وضواحيها',
    projectType: 'villa',
    status: 'under_construction',
    municipalStatusLabel: 'قائم',
    ownerName: 'سالم بن خليفة الطنيجي',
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
    permitNumber: 'SHJ-PM-2026-441',
    permitDate: '2026-01-10',
    permitExpiryDate: '2028-01-10',
    licensingAuthority: 'بلدية منطقة المدام',
    approvedBudget: 1500000,
    invoicedAmount: 600000,
    paidAmount: 450000,
    retentionPercentage: 10,
    actualProgress: 40,
    plannedProgress: 45,
    phases: [],
    paymentMilestones: [],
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
      builtUpAreaSqFt: 5382,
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

describe('Planning & Municipality Transaction Assistant (100% Local)', () => {
  it('extracts all 6 core portal fields accurately and flags missing values', () => {
    const fullProject = makeProject();
    const fields = extractPlanningPortalFields(fullProject);

    assert.equal(fields.length, 6);
    assert.deepEqual(
      fields.map((f) => f.key),
      [
        'plotNumber',
        'area',
        'municipality',
        'ownerName',
        'permitNumber',
        'builtUpArea',
      ]
    );

    const byKey = new Map(fields.map((f) => [f.key, f]));
    assert.equal(byKey.get('plotNumber')?.value, '512');
    assert.equal(byKey.get('plotNumber')?.isMissing, false);
    assert.equal(byKey.get('area')?.value, 'فلي الجنوبي');
    assert.equal(byKey.get('municipality')?.value, 'بلدية المدام');
    assert.equal(byKey.get('ownerName')?.value, 'سالم بن خليفة الطنيجي');
    assert.equal(byKey.get('permitNumber')?.value, 'SHJ-PM-2026-441');
    assert.ok(byKey.get('builtUpArea')?.value.includes('500 م²'));
    assert.ok(byKey.get('builtUpArea')?.value.includes('5,382 قدم²'));

    const incompleteProject = makeProject({
      ownerName: '',
      permitNumber: '—',
      gisData: {
        ...makeProject().gisData,
        plotNumber: '',
        builtUpAreaSqFt: 0,
      },
    });
    const incompleteFields = extractPlanningPortalFields(incompleteProject);
    const incMap = new Map(incompleteFields.map((f) => [f.key, f]));
    assert.equal(incMap.get('plotNumber')?.isMissing, true);
    assert.equal(incMap.get('plotNumber')?.value, '—');
    assert.equal(incMap.get('ownerName')?.isMissing, true);
    assert.equal(incMap.get('permitNumber')?.isMissing, true);
    assert.equal(incMap.get('builtUpArea')?.isMissing, true);
  });

  it('evaluates the 4-item attachments checklist, detects missing documents, and supports manual overrides', () => {
    assert.deepEqual(
      PLANNING_ATTACHMENTS_CHECKLIST.map((item) => item.labelAr),
      ['صورة الملكية', 'الخارطة', 'المخطط المعتمد', 'رسالة التفويض']
    );

    const noDocsProject = makeProject({ documents: [] });
    const emptyEval = evaluatePlanningChecklist(noDocsProject);
    assert.equal(emptyEval.totalCount, 4);
    assert.equal(emptyEval.completedCount, 0);
    assert.equal(emptyEval.missingCount, 4);
    assert.equal(emptyEval.isComplete, false);
    assert.deepEqual(emptyEval.missingLabelsAr, [
      'صورة الملكية',
      'الخارطة',
      'المخطط المعتمد',
      'رسالة التفويض',
    ]);

    const partialDocsProject = makeProject({
      documents: [
        {
          id: 'doc-1',
          name: 'صورة الملكية - قطعة 512.pdf',
          category: 'contract',
          mimeType: 'application/pdf',
          sizeBytes: 1200000,
          uploadedAt: '2026-01-10',
        },
        {
          id: 'doc-2',
          name: 'خارطة التخطيط والمساحة.pdf',
          category: 'permit',
          mimeType: 'application/pdf',
          sizeBytes: 900000,
          uploadedAt: '2026-01-12',
        },
      ],
    });

    const partialEval = evaluatePlanningChecklist(partialDocsProject);
    assert.equal(partialEval.completedCount, 2);
    assert.equal(partialEval.missingCount, 2);
    assert.equal(partialEval.isComplete, false);
    assert.deepEqual(partialEval.missingLabelsAr, [
      'المخطط المعتمد',
      'رسالة التفويض',
    ]);

    const manualCompleteEval = evaluatePlanningChecklist(partialDocsProject, {
      approved_plan: true,
      authorization_letter: true,
    });
    assert.equal(manualCompleteEval.completedCount, 4);
    assert.equal(manualCompleteEval.missingCount, 0);
    assert.equal(manualCompleteEval.isComplete, true);
  });

  it('stores zero government portal usernames or passwords in assistant code', () => {
    const logicSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/lib/planningAssistant.ts'),
      'utf8'
    );
    const uiSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/PlanningMunicipalityAssistant.tsx'),
      'utf8'
    );

    for (const content of [logicSource, uiSource]) {
      assert.equal(/type=["']password["']/i.test(content), false);
      assert.equal(/\bportalPassword\b|\bportalUsername\b|\bgovPassword\b/i.test(content), false);
    }
  });
});
