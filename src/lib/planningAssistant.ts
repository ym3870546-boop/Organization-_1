import { resolveSharjahLocation } from './portfolioTools.ts';
import type { Project } from '../types/bunyan.ts';

export const PLANNING_CHECKLIST_STORAGE_KEY =
  'al_bunyan_planning_assistant_checklist_v1';

export type PlanningFieldKey =
  | 'plotNumber'
  | 'area'
  | 'municipality'
  | 'ownerName'
  | 'permitNumber'
  | 'builtUpArea';

export interface PlanningPortalField {
  key: PlanningFieldKey;
  labelAr: string;
  labelEn: string;
  value: string;
  isMissing: boolean;
}

export type PlanningAttachmentKey =
  | 'ownership_deed'
  | 'site_map'
  | 'approved_plan'
  | 'authorization_letter';

export interface PlanningAttachmentDefinition {
  key: PlanningAttachmentKey;
  labelAr: string;
  labelEn: string;
  hintAr: string;
}

export const PLANNING_ATTACHMENTS_CHECKLIST: ReadonlyArray<PlanningAttachmentDefinition> =
  [
    {
      key: 'ownership_deed',
      labelAr: 'صورة الملكية',
      labelEn: 'Title Deed Copy',
      hintAr: 'نسخة سند الملكية أو منحة الأرض الصادرة من التسجيل العقاري',
    },
    {
      key: 'site_map',
      labelAr: 'الخارطة',
      labelEn: 'SDTPS Site Map / Plan',
      hintAr: 'خارطة الأرض المحدثة الصادرة من دائرة التخطيط والمساحة',
    },
    {
      key: 'approved_plan',
      labelAr: 'المخطط المعتمد',
      labelEn: 'Approved Engineering Drawing',
      hintAr: 'المخطط المعماري / الإنشائي المختوم والمعتمد',
    },
    {
      key: 'authorization_letter',
      labelAr: 'رسالة التفويض',
      labelEn: 'Authorization Letter',
      hintAr: 'خطاب تفويض متابعة المعاملة للمكتب الاستشاري أو المقاول',
    },
  ];

export interface EvaluatedPlanningChecklist {
  totalCount: number;
  completedCount: number;
  missingCount: number;
  isComplete: boolean;
  items: Array<
    PlanningAttachmentDefinition & {
      checked: boolean;
      matchedDocumentName?: string;
    }
  >;
  missingLabelsAr: string[];
  missingLabelsEn: string[];
}

function cleanVal(val?: string | number | null): string {
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  if (!s || s === '—' || s === '-' || s.toLowerCase() === 'n/a') return '';
  return s;
}

/**
 * Extracts the 6 core fields required when submitting applications on Sharjah
 * Planning (SDTPS) and Municipality portals. Zero credentials stored or read.
 */
export function extractPlanningPortalFields(
  project: Project
): PlanningPortalField[] {
  const loc = resolveSharjahLocation(
    project.gisData?.sectorName,
    project.regionGroup,
    project.licensingAuthority
  );

  const plotNumber = cleanVal(project.gisData?.plotNumber);
  const area = cleanVal(project.gisData?.sectorName || project.regionGroup);
  const municipality = cleanVal(
    loc.municipality?.nameAr || project.licensingAuthority
  );
  const ownerName = cleanVal(project.ownerName);
  const permitNumber = cleanVal(project.permitNumber);

  const buaSqFt = Number(project.gisData?.builtUpAreaSqFt) || 0;
  const buaSqM = buaSqFt > 0 ? Math.round(buaSqFt / 10.7639) : 0;
  const builtUpArea =
    buaSqFt > 0
      ? `${buaSqM.toLocaleString('en-US')} م² (${buaSqFt.toLocaleString('en-US')} قدم²)`
      : '';

  const raw: Array<Omit<PlanningPortalField, 'isMissing'>> = [
    {
      key: 'plotNumber',
      labelAr: 'رقم القطعة',
      labelEn: 'Plot Number',
      value: plotNumber,
    },
    {
      key: 'area',
      labelAr: 'المنطقة',
      labelEn: 'Area / Sector',
      value: area,
    },
    {
      key: 'municipality',
      labelAr: 'البلدية',
      labelEn: 'Municipality',
      value: municipality,
    },
    {
      key: 'ownerName',
      labelAr: 'اسم المالك',
      labelEn: 'Owner Name',
      value: ownerName,
    },
    {
      key: 'permitNumber',
      labelAr: 'رقم الرخصة',
      labelEn: 'Permit Number',
      value: permitNumber,
    },
    {
      key: 'builtUpArea',
      labelAr: 'مساحة البناء',
      labelEn: 'Built-Up Area',
      value: builtUpArea,
    },
  ];

  return raw.map((f) => ({
    ...f,
    isMissing: f.value.length === 0,
    value: f.value || '—',
  }));
}

function findMatchingProjectDoc(
  project: Project,
  attachmentKey: PlanningAttachmentKey
): string | undefined {
  const docs = project.documents || [];
  if (docs.length === 0) return undefined;

  for (const doc of docs) {
    const n = (doc.name || '').toLowerCase();
    if (
      attachmentKey === 'ownership_deed' &&
      (/ملكي|deed|title|سند/.test(n) || doc.category === 'contract')
    ) {
      return doc.name;
    }
    if (
      attachmentKey === 'site_map' &&
      (/خارط|تخطيط|affection|site\s*plan|map|gis/.test(n) ||
        doc.category === 'permit')
    ) {
      return doc.name;
    }
    if (
      attachmentKey === 'approved_plan' &&
      (/مخطط|معتمد|architect|struct|drawing|approved/.test(n) ||
        doc.category === 'architectural' ||
        doc.category === 'structural')
    ) {
      return doc.name;
    }
    if (
      attachmentKey === 'authorization_letter' &&
      /تفويض|وكال|authoriz|noc|letter/.test(n)
    ) {
      return doc.name;
    }
  }
  return undefined;
}

export function evaluatePlanningChecklist(
  project: Project,
  manualChecks: Partial<Record<PlanningAttachmentKey, boolean>> = {}
): EvaluatedPlanningChecklist {
  const items = PLANNING_ATTACHMENTS_CHECKLIST.map((def) => {
    const matchedDoc = findMatchingProjectDoc(project, def.key);
    const hasManual = typeof manualChecks[def.key] === 'boolean';
    const checked = hasManual ? Boolean(manualChecks[def.key]) : Boolean(matchedDoc);
    return {
      ...def,
      checked,
      matchedDocumentName: matchedDoc,
    };
  });

  const missingItems = items.filter((item) => !item.checked);
  const completedCount = items.length - missingItems.length;

  return {
    totalCount: items.length,
    completedCount,
    missingCount: missingItems.length,
    isComplete: missingItems.length === 0,
    items,
    missingLabelsAr: missingItems.map((i) => i.labelAr),
    missingLabelsEn: missingItems.map((i) => i.labelEn),
  };
}

export type PlanningChecklistStore = Record<
  string,
  Partial<Record<PlanningAttachmentKey, boolean>>
>;

export function loadPlanningChecklistStore(): PlanningChecklistStore {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(PLANNING_CHECKLIST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as PlanningChecklistStore) : {};
  } catch {
    return {};
  }
}

export function savePlanningChecklistStore(store: PlanningChecklistStore): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      PLANNING_CHECKLIST_STORAGE_KEY,
      JSON.stringify(store)
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}
