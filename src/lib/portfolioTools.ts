import type {
  Project,
  RateLibraryItem,
  TakeoffCategory,
  TakeoffUnit,
} from '../types/bunyan.ts';
import { UAE_RATE_LIBRARY } from '../data/rateLibrary.ts';

/* ============================================================================
 * 0. SHARED ARABIC NORMALIZATION & SHARJAH GEOGRAPHIC CATALOG (9 + 112)
 * ========================================================================== */

export interface SharjahMunicipality {
  id: string;
  nameAr: string;
  nameEn: string;
  portalNameAr: string;
}

export interface SharjahDistrict {
  id: number;
  nameAr: string;
  nameEn: string;
  municipalityId: string;
  defaultZoning: 'residential' | 'commercial' | 'industrial' | 'agricultural' | 'mixed';
  aliases?: string[];
}

export const SHARJAH_9_MUNICIPALITIES: SharjahMunicipality[] = [
  { id: 'sharjah_city', nameAr: 'بلدية مدينة الشارقة', nameEn: 'Sharjah City Municipality', portalNameAr: 'مدينة الشارقة' },
  { id: 'al_dhaid', nameAr: 'بلدية مدينة الذيد', nameEn: 'Al Dhaid Municipality', portalNameAr: 'الذيد' },
  { id: 'al_hamriyah', nameAr: 'بلدية الحمرية', nameEn: 'Al Hamriyah Municipality', portalNameAr: 'الحمرية' },
  { id: 'al_bataeh', nameAr: 'بلدية البطائح', nameEn: 'Al Bataeh Municipality', portalNameAr: 'البطائح' },
  { id: 'mleiha', nameAr: 'بلدية مليحة', nameEn: 'Mleiha Municipality', portalNameAr: 'مليحة' },
  { id: 'al_madam', nameAr: 'بلدية المدام', nameEn: 'Al Madam Municipality', portalNameAr: 'المدام' },
  { id: 'khorfakkan', nameAr: 'بلدية مدينة خورفكان', nameEn: 'Khorfakkan Municipality', portalNameAr: 'خورفكان' },
  { id: 'kalba', nameAr: 'بلدية مدينة كلباء', nameEn: 'Kalba Municipality', portalNameAr: 'كلباء' },
  { id: 'dibba_al_hisn', nameAr: 'بلدية دبا الحصن', nameEn: 'Dibba Al Hisn Municipality', portalNameAr: 'دبا الحصن' },
];

type DistrictSeed = [
  string, // nameAr
  string, // nameEn
  string, // municipalityId
  SharjahDistrict['defaultZoning'],
  string[]?, // aliases
];

const RAW_112_SHARJAH_DISTRICTS: DistrictSeed[] = [
  // 1) بلدية مدينة الشارقة (56 منطقة)
  ['الصجعة الصناعية', 'Al Sajaa Industrial', 'sharjah_city', 'industrial', ['الصجعة', 'صناعية الشارقة']],
  ['الرقيبة', 'Al Ruqaiba', 'sharjah_city', 'residential', ['الرقيبة 5', 'الرقيبة 1']],
  ['مويلح', 'Muwaileh', 'sharjah_city', 'mixed'],
  ['مويلح التجارية', 'Muwaileh Commercial', 'sharjah_city', 'commercial'],
  ['الخان', 'Al Khan', 'sharjah_city', 'commercial'],
  ['النهدة', 'Al Nahda', 'sharjah_city', 'commercial'],
  ['المجاز 1', 'Al Majaz 1', 'sharjah_city', 'commercial'],
  ['المجاز 2', 'Al Majaz 2', 'sharjah_city', 'commercial'],
  ['المجاز 3', 'Al Majaz 3', 'sharjah_city', 'commercial'],
  ['التعاون', 'Al Taawun', 'sharjah_city', 'commercial'],
  ['القاسمية', 'Al Qasimia', 'sharjah_city', 'commercial'],
  ['الممزر', 'Al Mamzar', 'sharjah_city', 'residential'],
  ['اللية', 'Al Layyah', 'sharjah_city', 'mixed'],
  ['أبو شغارة', 'Abu Shagara', 'sharjah_city', 'commercial'],
  ['المحطة', 'Al Mahatta', 'sharjah_city', 'commercial'],
  ['اليرموك', 'Al Yarmook', 'sharjah_city', 'mixed'],
  ['القادسية', 'Al Qadisiyah', 'sharjah_city', 'residential'],
  ['دسمان', 'Dasman', 'sharjah_city', 'residential'],
  ['الرفاعة', 'Al Rifaa', 'sharjah_city', 'residential'],
  ['الجرينة 1', 'Al Juraina 1', 'sharjah_city', 'residential'],
  ['الجرينة 2', 'Al Juraina 2', 'sharjah_city', 'residential'],
  ['الجرينة 3', 'Al Juraina 3', 'sharjah_city', 'residential'],
  ['الجرينة 4', 'Al Juraina 4', 'sharjah_city', 'residential'],
  ['القرائن 1', 'Al Qarayen 1', 'sharjah_city', 'residential'],
  ['القرائن 2', 'Al Qarayen 2', 'sharjah_city', 'residential'],
  ['القرائن 3', 'Al Qarayen 3', 'sharjah_city', 'residential'],
  ['القرائن 4', 'Al Qarayen 4', 'sharjah_city', 'residential'],
  ['القرائن 5', 'Al Qarayen 5', 'sharjah_city', 'residential'],
  ['النوف 1', 'Al Nouf 1', 'sharjah_city', 'residential'],
  ['النوف 2', 'Al Nouf 2', 'sharjah_city', 'residential'],
  ['النوف 3', 'Al Nouf 3', 'sharjah_city', 'residential'],
  ['النوف 4', 'Al Nouf 4', 'sharjah_city', 'residential'],
  ['الرحمانية', 'Al Rahmaniya', 'sharjah_city', 'residential'],
  ['السيوح', 'Al Suyoh', 'sharjah_city', 'residential'],
  ['تلال', 'Tilal City', 'sharjah_city', 'mixed'],
  ['جويزع', 'Juwaiza', 'sharjah_city', 'industrial'],
  ['الجادة', 'Aljada', 'sharjah_city', 'mixed'],
  ['المدينة الجامعية', 'University City', 'sharjah_city', 'mixed'],
  ['الصناعية 1', 'Industrial Area 1', 'sharjah_city', 'industrial'],
  ['الصناعية 2', 'Industrial Area 2', 'sharjah_city', 'industrial'],
  ['الصناعية 3', 'Industrial Area 3', 'sharjah_city', 'industrial'],
  ['الصناعية 4', 'Industrial Area 4', 'sharjah_city', 'industrial'],
  ['الصناعية 5', 'Industrial Area 5', 'sharjah_city', 'industrial'],
  ['الصناعية 6', 'Industrial Area 6', 'sharjah_city', 'industrial'],
  ['الصناعية 10', 'Industrial Area 10', 'sharjah_city', 'industrial'],
  ['الصناعية 11', 'Industrial Area 11', 'sharjah_city', 'industrial'],
  ['الصناعية 12', 'Industrial Area 12', 'sharjah_city', 'industrial'],
  ['الصناعية 13', 'Industrial Area 13', 'sharjah_city', 'industrial'],
  ['الصناعية 15', 'Industrial Area 15', 'sharjah_city', 'industrial'],
  ['الصناعية 17', 'Industrial Area 17', 'sharjah_city', 'industrial'],
  ['الصناعية 18', 'Industrial Area 18', 'sharjah_city', 'industrial'],
  ['شرقان', 'Sharqan', 'sharjah_city', 'residential'],
  ['المرقاب', 'Al Mirgab', 'sharjah_city', 'residential'],
  ['الحيرة', 'Al Heerah', 'sharjah_city', 'residential'],
  ['العزرة', 'Al Azra', 'sharjah_city', 'residential'],
  ['الخزامية', 'Al Khezamia', 'sharjah_city', 'residential'],

  // 2) بلدية المدام (16 منطقة)
  ['المدام الصناعية', 'Al Madam Industrial', 'al_madam', 'industrial', ['المدام / الصناعية']],
  ['صناعية المدام 1', 'Al Madam Industrial 1', 'al_madam', 'industrial', ['القاسمية / صناعية المدام 1']],
  ['المدينة القاسمية المدام', 'Al Qasimia City Al Madam', 'al_madam', 'mixed', ['المدينة القاسمية / المدام']],
  ['رفادة المدام', 'Rifadah Al Madam', 'al_madam', 'industrial', ['رفادة - صناعية المدام', 'رفادة']],
  ['تجارية المدام', 'Al Madam Commercial', 'al_madam', 'commercial', ['تجارية / المدام']],
  ['فلي الجنوبي', 'Fili South', 'al_madam', 'residential', ['فلي الجنوبي / المدام']],
  ['فلي الشمالي', 'Fili North', 'al_madam', 'residential'],
  ['طويلع', 'Tuwaylea', 'al_madam', 'residential', ['طويلع / المدام']],
  ['الدفين', 'Al Dafeen', 'al_madam', 'residential', ['الدفين / المدام']],
  ['المعاشي (أم الصفاة)', 'Al Maashi (Um Al Safah)', 'al_madam', 'residential', ['المعاشي', 'أم الصفاة']],
  ['طوي محمد', 'Tawi Mohammed', 'al_madam', 'residential', ['طوي محمد / المدام']],
  ['الفاية', 'Al Faya', 'al_madam', 'residential', ['الفاية / المدام']],
  ['الند', 'Al Nad', 'al_madam', 'residential', ['الند / المدام']],
  ['البحائص الجنوبية', 'Al Buhais South', 'al_madam', 'residential', ['البحائص الجنوبية / المدام']],
  ['البحائص الشمالية', 'Al Buhais North', 'al_madam', 'residential', ['البحائص الشمالية / المدام']],
  ['الفاو الزراعية', 'Al Faw Agricultural', 'al_madam', 'agricultural', ['الفاو زراعية / المدام', 'الفاو']],

  // 3) بلدية مدينة الذيد (9 مناطق)
  ['الذيد الصناعية', 'Al Dhaid Industrial', 'al_dhaid', 'industrial', ['الذيد - صناعية']],
  ['المالحة الذيد', 'Al Malhah', 'al_dhaid', 'residential', ['المالحة / الذيد']],
  ['وشاح 1', 'Washah 1', 'al_dhaid', 'residential', ['وشاح 1 / الذيد', 'وشاح']],
  ['وشاح 2', 'Washah 2', 'al_dhaid', 'residential'],
  ['البردي الذيد', 'Al Bardi Al Dhaid', 'al_dhaid', 'residential'],
  ['سويحات', 'Suwaihat', 'al_dhaid', 'agricultural'],
  ['طوي السامان', 'Tawi Al Saman', 'al_dhaid', 'residential'],
  ['تل الزعفرانة', 'Tal Al Zafaranah', 'al_dhaid', 'residential'],
  ['الذيد المركزي', 'Al Dhaid Central', 'al_dhaid', 'commercial', ['الذيد']],

  // 4) بلدية البطائح (6 مناطق)
  ['قطاه الزراعية', 'Qitah Agricultural', 'al_bataeh', 'agricultural', ['قطاه زراعي / البطايح', 'قطاه']],
  ['ابن رشيد 1', 'Ibn Rashid 1', 'al_bataeh', 'residential', ['ابن رشيد']],
  ['ابن رشيد 3', 'Ibn Rashid 3', 'al_bataeh', 'residential', ['ابن رشيد 3 / البطايح']],
  ['الحمرية البطائح', 'Al Hamda Al Bataeh', 'al_bataeh', 'residential'],
  ['طوي العشوش', 'Tawi Al Ushoush', 'al_bataeh', 'agricultural'],
  ['البطائح المركزية', 'Al Bataeh Central', 'al_bataeh', 'mixed', ['البطائح', 'البطايح']],

  // 5) بلدية مليحة (6 مناطق)
  ['مليحة 2', 'Mleiha 2', 'mleiha', 'commercial', ['مليحة 2 / مليحة', 'مليحة']],
  ['حمدة 1', 'Hamdah 1', 'mleiha', 'residential', ['حمدة 1 / مليحة', 'حمدة']],
  ['خضيرة', 'Khudairah', 'mleiha', 'industrial', ['خضيرة / مليحة']],
  ['الغريف مليحة', 'Al Ghuraif Mleiha', 'mleiha', 'agricultural'],
  ['أثيثة', 'Atheetha', 'mleiha', 'residential'],
  ['سيح المهب', 'Seih Al Mahab', 'mleiha', 'residential', ['سيح المهب']],

  // 6) بلدية مدينة كلباء (7 مناطق)
  ['حي البحيرة كلباء', 'Al Buhaira Kalba', 'kalba', 'residential', ['حي البحيرة / كلباء', 'البحيرة كلباء']],
  ['الساف 1', 'Al Saf 1', 'kalba', 'residential', ['الساف 1 / كلباء', 'الساف']],
  ['السور كلباء', 'Al Soor Kalba', 'kalba', 'commercial', ['كلباء']],
  ['خور كلباء', 'Khor Kalba', 'kalba', 'residential'],
  ['طريف كلباء', 'Tarif Kalba', 'kalba', 'residential'],
  ['الخوير كلباء', 'Al Khuwair Kalba', 'kalba', 'mixed'],
  ['وادي الحلو', 'Wadi Al Helo', 'kalba', 'agricultural'],

  // 7) بلدية مدينة خورفكان (6 مناطق)
  ['اللؤلؤية خورفكان', 'Al Luluyah', 'khorfakkan', 'residential', ['خورفكان']],
  ['الزبارة خورفكان', 'Al Zubara', 'khorfakkan', 'residential'],
  ['حياوة', 'Hayawa', 'khorfakkan', 'residential'],
  ['البردي خورفكان', 'Al Bardi Khorfakkan', 'khorfakkan', 'commercial'],
  ['النحوة', 'Al Nahwa', 'khorfakkan', 'agricultural'],
  ['شيص', 'Shees', 'khorfakkan', 'residential'],

  // 8) بلدية الحمرية (3 مناطق)
  ['الحمرية شرق', 'Al Hamriyah East', 'al_hamriyah', 'residential', ['الحمرية']],
  ['الحمرية غرب', 'Al Hamriyah West', 'al_hamriyah', 'residential'],
  ['المنطقة الحرة الحمرية', 'Hamriyah Free Zone', 'al_hamriyah', 'industrial'],

  // 9) بلدية دبا الحصن (3 مناطق)
  ['الحي الشمالي دبا الحصن', 'Dibba Al Hisn North', 'dibba_al_hisn', 'residential', ['دبا الحصن']],
  ['الحي الجنوبي دبا الحصن', 'Dibba Al Hisn South', 'dibba_al_hisn', 'commercial'],
  ['المهلب دبا الحصن', 'Al Muhallab Dibba Al Hisn', 'dibba_al_hisn', 'residential'],
];

export const SHARJAH_112_DISTRICTS: SharjahDistrict[] = RAW_112_SHARJAH_DISTRICTS.map(
  ([nameAr, nameEn, municipalityId, defaultZoning, aliases], index) => ({
    id: index + 1,
    nameAr,
    nameEn,
    municipalityId,
    defaultZoning,
    aliases,
  })
);

export function normalizeArabicText(value: string): string {
  return (value || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveSharjahLocation(
  sectorName?: string,
  regionGroup?: string,
  licensingAuthority?: string
): {
  municipality: SharjahMunicipality | null;
  district: SharjahDistrict | null;
} {
  const haystack = normalizeArabicText(
    [sectorName || '', regionGroup || '', licensingAuthority || ''].join(' ')
  );
  if (!haystack) return { municipality: null, district: null };

  let bestDistrict: SharjahDistrict | null = null;
  let bestScore = 0;

  for (const district of SHARJAH_112_DISTRICTS) {
    const candidates = [district.nameAr, district.nameEn, ...(district.aliases || [])];
    for (const raw of candidates) {
      const norm = normalizeArabicText(raw);
      if (norm.length >= 3 && haystack.includes(norm)) {
        const score = norm.length + (raw === district.nameAr ? 4 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestDistrict = district;
        }
      }
    }
  }

  if (bestDistrict) {
    const muni =
      SHARJAH_9_MUNICIPALITIES.find((m) => m.id === bestDistrict!.municipalityId) || null;
    return { municipality: muni, district: bestDistrict };
  }

  const muniMatch =
    SHARJAH_9_MUNICIPALITIES.find((m) => {
      const portalNorm = normalizeArabicText(m.portalNameAr);
      const fullNorm = normalizeArabicText(m.nameAr);
      const enNorm = normalizeArabicText(m.nameEn);
      return (
        haystack.includes(portalNorm) ||
        haystack.includes(fullNorm) ||
        haystack.includes(enNorm)
      );
    }) || null;

  return { municipality: muniMatch, district: null };
}

/* ============================================================================
 * A. PORTFOLIO DATA AUDITOR (مدقق البيانات)
 * ========================================================================== */

export interface ProjectAuditGap {
  category: 'administrative' | 'engineering' | 'financial';
  code: string;
  labelAr: string;
  labelEn: string;
  severity: 'critical' | 'warning';
}

export interface AuditedProjectRecord {
  projectId: string;
  projectNumber: string;
  name: string;
  nameEn: string;
  contractorBranch: string;
  contractorGroup: 'wahat_al_madam' | 'ibtikar' | 'joint_or_other';
  municipality: SharjahMunicipality | null;
  district: SharjahDistrict | null;
  hasValidGisCoords: boolean;
  approvedBudgetAED: number;
  healthScorePct: number;
  gaps: ProjectAuditGap[];
}

export interface ContractorAuditSummary {
  wahatAlMadam: {
    labelAr: string;
    labelEn: string;
    count: number;
    totalBudgetAED: number;
  };
  alIbtikar: {
    labelAr: string;
    labelEn: string;
    count: number;
    totalBudgetAED: number;
  };
  jointOrOther: {
    labelAr: string;
    labelEn: string;
    count: number;
    totalBudgetAED: number;
  };
}

export interface PortfolioAuditReport {
  auditedAt: string;
  totalProjects: number;
  healthyProjectsCount: number;
  incompleteProjectsCount: number;
  zeroBudgetCount: number;
  missingAdminCount: number;
  missingEngineeringCount: number;
  avgHealthScorePct: number;
  totalPortfolioBudgetAED: number;
  contractors: ContractorAuditSummary;
  records: AuditedProjectRecord[];
}

export function isValidSharjahGisCoords(lat?: number, lon?: number): boolean {
  if (typeof lat !== 'number' || typeof lon !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  if (lat === 0 || lon === 0) return false;
  return lat >= 24.5 && lat <= 25.85 && lon >= 55.0 && lon <= 56.65;
}

function classifyContractorCompany(
  branch: string
): 'wahat_al_madam' | 'ibtikar' | 'joint_or_other' {
  const norm = normalizeArabicText(branch);
  if (norm.includes('واحه المدام')) return 'wahat_al_madam';
  if (norm.includes('الابتكار')) return 'ibtikar';
  return 'joint_or_other';
}

function isMissingValue(v?: string): boolean {
  const t = (v || '').trim();
  if (!t || t === '-' || t === '—' || t === 'N/A') return true;
  return /غير محدد|غير معروف|unknown|unspecified/i.test(t);
}

export function auditProjectsPortfolio(projects: Project[]): PortfolioAuditReport {
  let totalPortfolioBudgetAED = 0;
  let zeroBudgetCount = 0;
  let missingAdminCount = 0;
  let missingEngineeringCount = 0;

  const contractors: ContractorAuditSummary = {
    wahatAlMadam: {
      labelAr: 'واحة المدام للمقاولات',
      labelEn: 'Wahat Al Madam Contracting',
      count: 0,
      totalBudgetAED: 0,
    },
    alIbtikar: {
      labelAr: 'الابتكار للإنشاءات والمقاولات',
      labelEn: 'Al Ibtikar Construction',
      count: 0,
      totalBudgetAED: 0,
    },
    jointOrOther: {
      labelAr: 'شراكات ومشاريع أخرى',
      labelEn: 'Joint / Other Contractors',
      count: 0,
      totalBudgetAED: 0,
    },
  };

  const records: AuditedProjectRecord[] = projects.map((proj) => {
    const gaps: ProjectAuditGap[] = [];
    let deductions = 0;

    if (isMissingValue(proj.permitNumber)) {
      gaps.push({
        category: 'administrative',
        code: 'MISSING_PERMIT',
        labelAr: 'ينقصه رقم رخصة البناء',
        labelEn: 'Missing building permit number',
        severity: 'critical',
      });
      deductions += 15;
    }
    if (isMissingValue(proj.ownerName)) {
      gaps.push({
        category: 'administrative',
        code: 'MISSING_OWNER',
        labelAr: 'ينقصه اسم المالك',
        labelEn: 'Missing owner name',
        severity: 'critical',
      });
      deductions += 12;
    }
    if (isMissingValue(proj.gisData?.plotNumber)) {
      gaps.push({
        category: 'administrative',
        code: 'MISSING_PLOT',
        labelAr: 'ينقصه رقم قطعة الأرض',
        labelEn: 'Missing plot number',
        severity: 'critical',
      });
      deductions += 15;
    }
    const consultantMissing =
      isMissingValue(proj.consultantOffice) && isMissingValue(proj.consultantEngineer);
    const consultantUnspecified = isMissingValue(proj.consultantOffice);
    if (consultantMissing || consultantUnspecified) {
      gaps.push({
        category: 'administrative',
        code: 'MISSING_CONSULTANT',
        labelAr: 'ينقصه اسم المكتب الاستشاري المعتمد',
        labelEn: 'Missing approved engineering consultant',
        severity: consultantMissing ? 'critical' : 'warning',
      });
      deductions += consultantMissing ? 15 : 10;
    }

    const { municipality, district } = resolveSharjahLocation(
      proj.gisData?.sectorName,
      proj.regionGroup || proj.category,
      proj.licensingAuthority
    );
    if (!municipality) {
      gaps.push({
        category: 'engineering',
        code: 'MISSING_SHARJAH_MUNICIPALITY',
        labelAr: 'غير مربوط ببلدية من بلديات الشارقة الـ 9',
        labelEn: 'Not linked to one of Sharjah 9 municipalities',
        severity: 'warning',
      });
      deductions += 12;
    }
    if (!district) {
      gaps.push({
        category: 'engineering',
        code: 'MISSING_SHARJAH_DISTRICT',
        labelAr: 'المنطقة غير مطابقة لدليل مناطق الشارقة الـ 112',
        labelEn: 'Area not mapped to Sharjah 112 districts catalog',
        severity: 'warning',
      });
      deductions += 10;
    }
    const hasValidGisCoords = isValidSharjahGisCoords(
      proj.gisData?.latitude,
      proj.gisData?.longitude
    );
    if (!hasValidGisCoords) {
      gaps.push({
        category: 'engineering',
        code: 'INVALID_GIS_COORDS',
        labelAr: 'إحداثيات GIS مفقودة أو خارج نطاق الشارقة',
        labelEn: 'Missing or out-of-bounds Sharjah GIS coordinates',
        severity: 'critical',
      });
      deductions += 14;
    }

    const budget = Number(proj.approvedBudget) || 0;
    if (budget <= 0) {
      gaps.push({
        category: 'financial',
        code: 'ZERO_BUDGET',
        labelAr: 'القيمة المالية صفر درهم (0 AED) تتطلب تسعير الميزانية',
        labelEn: 'Approved budget is 0 AED — requires valuation',
        severity: 'critical',
      });
      deductions += 22;
      zeroBudgetCount += 1;
    }

    totalPortfolioBudgetAED += budget;

    const contractorGroup = classifyContractorCompany(proj.contractorBranch);
    if (contractorGroup === 'wahat_al_madam') {
      contractors.wahatAlMadam.count += 1;
      contractors.wahatAlMadam.totalBudgetAED += budget;
    } else if (contractorGroup === 'ibtikar') {
      contractors.alIbtikar.count += 1;
      contractors.alIbtikar.totalBudgetAED += budget;
    } else {
      contractors.jointOrOther.count += 1;
      contractors.jointOrOther.totalBudgetAED += budget;
    }

    if (gaps.some((g) => g.category === 'administrative')) missingAdminCount += 1;
    if (gaps.some((g) => g.category === 'engineering')) missingEngineeringCount += 1;

    const healthScorePct = Math.max(0, Math.min(100, 100 - deductions));

    return {
      projectId: proj.id,
      projectNumber: proj.projectNumber || proj.code,
      name: proj.name,
      nameEn: proj.nameEn,
      contractorBranch: proj.contractorBranch,
      contractorGroup,
      municipality,
      district,
      hasValidGisCoords,
      approvedBudgetAED: budget,
      healthScorePct,
      gaps,
    };
  });

  records.sort((a, b) => {
    if (a.healthScorePct !== b.healthScorePct) {
      return a.healthScorePct - b.healthScorePct;
    }
    return b.gaps.length - a.gaps.length;
  });

  const healthyProjectsCount = records.filter((r) => r.healthScorePct === 100).length;
  const incompleteProjectsCount = records.length - healthyProjectsCount;
  const avgHealthScorePct =
    records.length > 0
      ? Math.round(records.reduce((s, r) => s + r.healthScorePct, 0) / records.length)
      : 100;

  return {
    auditedAt: new Date().toISOString(),
    totalProjects: records.length,
    healthyProjectsCount,
    incompleteProjectsCount,
    zeroBudgetCount,
    missingAdminCount,
    missingEngineeringCount,
    avgHealthScorePct,
    totalPortfolioBudgetAED,
    contractors,
    records,
  };
}

export type AuditRecordFilter =
  | 'all'
  | 'complete'
  | 'incomplete'
  | 'missing_permit'
  | 'missing_location'
  | 'zero_budget';

export interface AuditFilterCounts {
  all: number;
  complete: number;
  incomplete: number;
  missingPermit: number;
  missingLocation: number;
  zeroBudget: number;
}

export function computeAuditFilterCounts(
  report: PortfolioAuditReport
): AuditFilterCounts {
  let missingPermit = 0;
  let missingLocation = 0;
  for (const r of report.records) {
    if (r.gaps.some((g) => g.code === 'MISSING_PERMIT')) {
      missingPermit += 1;
    }
    if (
      r.gaps.some(
        (g) =>
          g.code === 'MISSING_SHARJAH_MUNICIPALITY' ||
          g.code === 'MISSING_SHARJAH_DISTRICT'
      )
    ) {
      missingLocation += 1;
    }
  }
  return {
    all: report.totalProjects,
    complete: report.healthyProjectsCount,
    incomplete: report.incompleteProjectsCount,
    missingPermit,
    missingLocation,
    zeroBudget: report.zeroBudgetCount,
  };
}

export function filterAuditRecords(
  records: AuditedProjectRecord[],
  filter: AuditRecordFilter
): AuditedProjectRecord[] {
  switch (filter) {
    case 'complete':
      return records.filter((r) => r.healthScorePct === 100);
    case 'incomplete':
      return records.filter((r) => r.healthScorePct < 100);
    case 'missing_permit':
      return records.filter((r) => r.gaps.some((g) => g.code === 'MISSING_PERMIT'));
    case 'missing_location':
      return records.filter((r) =>
        r.gaps.some(
          (g) =>
            g.code === 'MISSING_SHARJAH_MUNICIPALITY' ||
            g.code === 'MISSING_SHARJAH_DISTRICT'
        )
      );
    case 'zero_budget':
      return records.filter((r) => r.approvedBudgetAED <= 0);
    case 'all':
    default:
      return records;
  }
}

/* ============================================================================
 * B. PARAMETRIC BOQ CALCULATOR (حاسبة الكميات الهندسية السريعة)
 * ========================================================================== */

export type FoundationSystem = 'isolated' | 'raft' | 'strip';

export interface BoqComputedLine {
  id: string;
  itemNameAr: string;
  itemNameEn: string;
  category: TakeoffCategory;
  unit: TakeoffUnit;
  quantity: number;
  unitRateAED: number;
  totalAED: number;
  rateItemId: string;
  sourceNote: string;
}

export interface SmartBoqResult {
  sourceLabel: string;
  lines: BoqComputedLine[];
  totals: {
    concreteM3: number;
    rebarTons: number;
    blockworkM2: number;
    excavationM3: number;
    subtotalAED: number;
    vatAED: number;
    grandTotalAED: number;
  };
  warnings: string[];
}

export interface ParametricBoqInput {
  builtUpAreaSqM: number;
  floors: number;
  fenceLengthM: number;
  foundationType: FoundationSystem;
  includeVat?: boolean;
}

function getRateMap(rateLibrary: RateLibraryItem[]): Map<string, RateLibraryItem> {
  const list = rateLibrary.length ? rateLibrary : UAE_RATE_LIBRARY;
  return new Map(list.map((r) => [r.id, r]));
}

export function calculateParametricBoq(
  input: ParametricBoqInput,
  rateLibrary: RateLibraryItem[] = UAE_RATE_LIBRARY
): SmartBoqResult {
  const bua = Math.max(20, Number(input.builtUpAreaSqM) || 0);
  const floors = Math.max(1, Math.min(12, Math.round(Number(input.floors) || 1)));
  const fenceM = Math.max(0, Number(input.fenceLengthM) || 0);
  const includeVat = input.includeVat ?? true;
  const rMap = getRateMap(rateLibrary);

  const footprintSqM = bua / floors;

  const excavDepth =
    input.foundationType === 'raft' ? 1.85 : input.foundationType === 'strip' ? 1.4 : 1.5;
  const excavationM3 = Number((footprintSqM * excavDepth * 1.15 + fenceM * 0.65).toFixed(2));
  const blindingM3 = Number((footprintSqM * 0.1 + fenceM * 0.06).toFixed(2));

  const subConcreteFactor =
    input.foundationType === 'raft' ? 0.42 : input.foundationType === 'strip' ? 0.24 : 0.19;
  const subConcreteM3 = Number((footprintSqM * subConcreteFactor + fenceM * 0.22).toFixed(2));
  const superConcreteM3 = Number((bua * 0.36).toFixed(2));
  const totalConcreteM3 = Number((blindingM3 + subConcreteM3 + superConcreteM3).toFixed(2));

  const rebarSubRate = input.foundationType === 'raft' ? 0.135 : 0.125;
  const rebarTons = Number(
    (subConcreteM3 * rebarSubRate + superConcreteM3 * 0.115).toFixed(2)
  );

  const externalBlockM2 = Number((bua * 0.78 + fenceM * 2.4).toFixed(2));
  const internalBlockM2 = Number((bua * 0.62).toFixed(2));
  const totalBlockM2 = Number((externalBlockM2 + internalBlockM2).toFixed(2));

  const waterproofingSubM2 = Number((footprintSqM * 1.25).toFixed(2));
  const comboRoofM2 = Number((footprintSqM * 1.05).toFixed(2));
  const plasterM2 = Number((totalBlockM2 * 1.85).toFixed(2));
  const flooringM2 = Number((bua * 0.92).toFixed(2));
  const electricalPts = Math.max(8, Math.round(bua * 0.45));
  const plumbingM = Number((bua * 0.32).toFixed(1));

  const rawLines: Array<{
    id: string;
    rateId: string;
    qty: number;
    note: string;
    customNameAr?: string;
    customNameEn?: string;
  }> = [
    { id: 'boq-exc', rateId: 'RL-01', qty: excavationM3, note: `عمق تأسيس ${excavDepth} م + السور` },
    { id: 'boq-bld', rateId: 'RL-02', qty: blindingM3, note: 'نظافة 100 ملم تحت القواعد والسور' },
    {
      id: 'boq-sub',
      rateId: 'RL-03',
      qty: subConcreteM3,
      note:
        input.foundationType === 'raft'
          ? 'لبشة مسلحة C40 SRC'
          : input.foundationType === 'strip'
            ? 'أساسات شريطية C40 SRC'
            : 'قواعد منفصلة ورقاب وميد C40 SRC',
    },
    {
      id: 'boq-sup',
      rateId: 'RL-04',
      qty: superConcreteM3,
      note: `${floors} طوابق (أعمدة وجسور وبلاطات)`,
    },
    { id: 'boq-stl', rateId: 'RL-05', qty: rebarTons, note: 'حديد تسليح B500B / Grade 60' },
    { id: 'boq-blk-ext', rateId: 'RL-07', qty: externalBlockM2, note: 'واجهات عازلة للحرارة + سور' },
    { id: 'boq-blk-int', rateId: 'RL-08', qty: internalBlockM2, note: 'قواطع داخلية مفرغة' },
    { id: 'boq-wp-sub', rateId: 'RL-11', qty: waterproofingSubM2, note: 'عزل بيتوميني للأساسات' },
    { id: 'boq-wp-roof', rateId: 'RL-12', qty: comboRoofM2, note: 'نظام العزل Combo Roof للسطح' },
    { id: 'boq-pls', rateId: 'RL-09', qty: plasterM2, note: 'لياسة داخلية وخارجية متوسطة' },
    { id: 'boq-flr', rateId: 'RL-14', qty: flooringM2, note: 'أرضيات وبلاط مساحات الطوابق' },
    { id: 'boq-elc', rateId: 'RL-21', qty: electricalPts, note: 'نقاط إنارة ومآخذ متوسطة' },
    { id: 'boq-plb', rateId: 'RL-24', qty: plumbingM, note: 'تمديدات صرف وتغذية' },
  ];

  const lines: BoqComputedLine[] = rawLines.map((row) => {
    const rateItem = rMap.get(row.rateId) || UAE_RATE_LIBRARY[0];
    const totalAED = Number((row.qty * rateItem.rateAED).toFixed(2));
    return {
      id: row.id,
      itemNameAr: row.customNameAr || rateItem.name,
      itemNameEn: row.customNameEn || rateItem.nameEn,
      category: rateItem.category,
      unit: rateItem.unit,
      quantity: row.qty,
      unitRateAED: rateItem.rateAED,
      totalAED,
      rateItemId: rateItem.id,
      sourceNote: row.note,
    };
  });

  const subtotalAED = Number(lines.reduce((s, l) => s + l.totalAED, 0).toFixed(2));
  const vatAED = includeVat ? Number((subtotalAED * 0.05).toFixed(2)) : 0;
  const grandTotalAED = Number((subtotalAED + vatAED).toFixed(2));

  return {
    sourceLabel: `الحساب الهندسي السريع (${bua} م² · ${floors} طوابق · سور ${fenceM} م)`,
    lines,
    totals: {
      concreteM3: totalConcreteM3,
      rebarTons,
      blockworkM2: totalBlockM2,
      excavationM3,
      subtotalAED,
      vatAED,
      grandTotalAED,
    },
    warnings: [],
  };
}

export function exportBoqToCsv(boq: SmartBoqResult): string {
  const header = 'Item,Category,Unit,Quantity,Unit Rate (AED),Total (AED),Source Note';
  const rows = boq.lines.map(
    (l) =>
      `"${l.itemNameAr.replace(/"/g, '""')}",${l.category},${l.unit},${l.quantity},${l.unitRateAED},${l.totalAED},"${l.sourceNote}"`
  );
  rows.push(`Subtotal,,,,,${boq.totals.subtotalAED},`);
  rows.push(`VAT 5%,,,,,${boq.totals.vatAED},`);
  rows.push(`Grand Total (AED),,,,,${boq.totals.grandTotalAED},`);
  return [header, ...rows].join('\n');
}

/* ============================================================================
 * C. INSPECTION RADAR TYPES & ALERTS (رادار مواعيد التفتيش)
 * ========================================================================== */

export type InspectionCategory =
  | 'demarcation'
  | 'foundations'
  | 'columns_slabs'
  | 'concrete_pour'
  | 'sewa_mep'
  | 'civil_defense'
  | 'completion'
  | 'general';

export interface InspectionAppointment {
  id: string;
  projectId: string;
  projectNumber: string;
  plotNumber: string;
  municipalityAr: string;
  inspectionType: InspectionCategory;
  titleAr: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:MM (24h)
  inspectorOrAuthority: string;
  notes?: string;
  completed: boolean;
  createdAt: string;
}

export type InspectionUrgency =
  | 'overdue'
  | 'today_morning'
  | 'within_24h'
  | 'upcoming'
  | 'completed';

export interface EvaluatedInspectionAlert {
  appointment: InspectionAppointment;
  urgency: InspectionUrgency;
  hoursUntil: number;
  alertLabelAr: string;
  requiredDocs: string[];
}

const INSPECTION_DOC_KITS: Record<InspectionCategory, string[]> = {
  demarcation: [
    'خارطة تثبيت العلائم والحدود الأصلية من دائرة التخطيط والمساحة',
    'نسخة إجازة البناء سارية المفعول + لوحة المشروع المعتمدة في الموقع',
    'أوتاد حديدية/خشبية لتحديد زوايا القطعة والارتدادات',
  ],
  foundations: [
    'مخطط الأساسات الإنشائي المختوم + تقرير فحص التربة المعتمد',
    'نموذج طلب استلام حديد القواعد موقع من المهندس الاستشاري',
    'تأكيد خرسانة النظافة C20 وفرش البولي إيثيلين وبسكويت الغطاء الخرساني 75 ملم',
  ],
  columns_slabs: [
    'المخططات الإنشائية والمعمارية المعتمدة للطابق المستهدف',
    'تقرير فحص استقامة الأشاير والكانات وأقطار الحديد (Grade 60)',
    'تصريح المهندس الاستشاري بالجاهزية للصب أو المعاينة',
  ],
  concrete_pour: [
    'تصميم الخلطة الخرسانية المعتمد (Mix Design C40 SRC/OPC)',
    'أمر توريد الخرسانة الجاهزة وقوالب أخذ عينات المكعبات (6 مكعبات على الأقل)',
    'حضور المهندس المقيم ومندوب المختبر المعتمد أثناء الصب',
  ],
  sewa_mep: [
    'مخططات الكهرباء والمياه والتكييف والعزل الحراري المعتمدة من SEWA',
    'شهادات اختبار ضغط المواسير (10 بار) وفحص العزل الحراري للمبنى',
    'اعتماد لوحات التوزيع الرئيسية (DB) ومواصفات أسلاك دوكاب',
  ],
  civil_defense: [
    'مخطط السلامة والوقاية من الحريق المعتمد من الدفاع المدني بالشارقة',
    'شهادات فحص أنظمة الإنذار والمضخات وطفايات الحريق من شركة صيانة معتمدة',
  ],
  completion: [
    'المخططات النهائية المطابقة للواقع (As-Built) + رخصة البناء',
    'شهادات براءة الذمة من الاستشاري والمقاول وإثبات إزالة المخلفات',
    'نتائج اختبارات مكعبات الخرسانة وشهادات SEWA والدفاع المدني',
  ],
  general: [
    'نسخة إجازة البناء والمخططات المعتمدة المختومة في مكتب الموقع',
    'بطاقة المهندس المقيم وسجل الزيارات الميدانية',
  ],
};

export function getInspectionDocumentKit(type: InspectionCategory): string[] {
  return INSPECTION_DOC_KITS[type] || INSPECTION_DOC_KITS.general;
}

export function evaluateInspectionAlerts(
  appointments: InspectionAppointment[],
  nowMs: number = Date.now()
): EvaluatedInspectionAlert[] {
  const nowDate = new Date(nowMs);
  const todayStr = new Intl.DateTimeFormat('en-CA').format(nowDate);

  return appointments
    .map((appt) => {
      const targetMs = Date.parse(`${appt.scheduledDate}T${appt.scheduledTime || '09:00'}:00`);
      const hoursUntil = Number.isFinite(targetMs)
        ? Number(((targetMs - nowMs) / (1000 * 60 * 60)).toFixed(1))
        : 48;

      let urgency: InspectionUrgency = 'upcoming';
      let alertLabelAr = `بعد ${Math.max(1, Math.round(hoursUntil / 24))} يوم`;

      if (appt.completed) {
        urgency = 'completed';
        alertLabelAr = 'مكتمل';
      } else if (hoursUntil < -2) {
        urgency = 'overdue';
        alertLabelAr = 'متأخر / يحتاج متابعة فورية';
      } else if (appt.scheduledDate === todayStr) {
        urgency = 'today_morning';
        alertLabelAr = hoursUntil >= 0 ? `اليوم الساعة ${appt.scheduledTime}` : 'موعد اليوم جارٍ';
      } else if (hoursUntil > 0 && hoursUntil <= 24) {
        urgency = 'within_24h';
        alertLabelAr = `خلال ${Math.max(1, Math.round(hoursUntil))} ساعة (تنبيه 24 ساعة)`;
      } else {
        const days = Math.max(1, Math.ceil(hoursUntil / 24));
        alertLabelAr = `متبقي ${days} يوم`;
      }

      return {
        appointment: appt,
        urgency,
        hoursUntil,
        alertLabelAr,
        requiredDocs: getInspectionDocumentKit(appt.inspectionType),
      };
    })
    .sort((a, b) => {
      const priority: Record<InspectionUrgency, number> = {
        today_morning: 0,
        within_24h: 1,
        overdue: 2,
        upcoming: 3,
        completed: 4,
      };
      if (priority[a.urgency] !== priority[b.urgency]) {
        return priority[a.urgency] - priority[b.urgency];
      }
      return a.hoursUntil - b.hoursUntil;
    });
}
