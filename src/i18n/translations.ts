import {
  AuthorityType,
  BimCategory,
  BimDiscipline,
  Language,
  ProjectStatus,
  ProjectType,
  TakeoffCategory,
  TransactionStatus,
} from '../types/bunyan';

export function formatAED(amount: number, lang: Language = 'ar'): string {
  const formatted = new Intl.NumberFormat(lang === 'ar' ? 'en-AE' : 'en-AE', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
  return lang === 'ar' ? `${formatted} د.إ` : `AED ${formatted}`;
}

export function formatNum(val: number, decimals = 2): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(val) ? val : 0);
}

export const CATEGORY_LABELS: Record<TakeoffCategory, { ar: string; en: string; color: string }> = {
  excavation: { ar: 'أعمال الحفر والردم', en: 'Excavation & Earthworks', color: '#B45309' },
  concrete: { ar: 'الخرسانة المسلحة والعادية', en: 'Concrete Works', color: '#64748B' },
  steel: { ar: 'حديد التسليح', en: 'Reinforcement Steel', color: '#DC2626' },
  masonry: { ar: 'أعمال الطابوق والمباني', en: 'Masonry & Blockwork', color: '#EA580C' },
  plastering: { ar: 'أعمال اللياسة والبلاستر', en: 'Plastering Works', color: '#D97706' },
  waterproofing: { ar: 'العزل المائي والحراري', en: 'Waterproofing & Insulation', color: '#0284C7' },
  flooring: { ar: 'الأرضيات والسيراميك والرخام', en: 'Flooring & Tiling', color: '#0D9488' },
  painting: { ar: 'أعمال الدهانات', en: 'Painting & Coatings', color: '#7C3AED' },
  ceilings: { ar: 'الأسقف المستعارة والجبس', en: 'False Ceilings & Gypsum', color: '#4F46E5' },
  doors_windows: { ar: 'الأبواب والنوافذ والألمنيوم', en: 'Doors, Windows & Glazing', color: '#2563EB' },
  electrical: { ar: 'الأعمال الكهربائية والإنارة', en: 'Electrical & Lighting', color: '#EAB308' },
  plumbing_hvac: { ar: 'السباكة والتكييف', en: 'Plumbing & HVAC', color: '#06B6D4' },
};

export const AUTHORITY_INFO: Record<
  AuthorityType,
  { ar: string; en: string; short: string; url: string }
> = {
  sharjah_municipality: {
    ar: 'بلدية مدينة الشارقة',
    en: 'Sharjah Municipality',
    short: 'SHJ-MUN',
    url: 'https://portal.shjmun.gov.ae',
  },
  sewa: {
    ar: 'هيئة كهرباء ومياه وغاز الشارقة (سيوا)',
    en: 'Sharjah Electricity, Water & Gas Authority (SEWA)',
    short: 'SEWA',
    url: 'https://www.sewa.gov.ae',
  },
  szhp: {
    ar: 'برنامج الشيخ زايد للإسكان',
    en: 'Sheikh Zayed Housing Programme',
    short: 'SZHP',
    url: 'https://www.szhp.gov.ae',
  },
  civil_defense: {
    ar: 'هيئة الشارقة للدفاع المدني',
    en: 'Sharjah Civil Defense Authority',
    short: 'SCDA',
    url: 'https://www.scda.gov.ae',
  },
  planning_survey: {
    ar: 'دائرة التخطيط والمساحة بالشارقة',
    en: 'Sharjah Directorate of Town Planning & Survey',
    short: 'SDTPS',
    url: 'https://www.sdtps.gov.ae',
  },
  municipalities_affairs: {
    ar: 'دائرة شؤون البلديات والزراعة',
    en: 'Dept. of Municipalities Affairs',
    short: 'DMA',
    url: 'https://www.dma.shj.ae',
  },
  sharjah_housing: {
    ar: 'دائرة الإسكان بالشارقة',
    en: 'Sharjah Directorate of Housing',
    short: 'SDH',
    url: 'https://www.housing.shj.ae',
  },
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, { ar: string; en: string }> = {
  permitting: { ar: 'قيد الترخيص البلدي', en: 'Permitting' },
  under_construction: { ar: 'قيد التنفيذ بالموقع', en: 'Under Construction' },
  suspended: { ar: 'متوقف مؤقتاً', en: 'Suspended' },
  completed: { ar: 'منجز ومُسلّم', en: 'Completed' },
};

export const PROJECT_TYPE_LABELS: Record<ProjectType, { ar: string; en: string }> = {
  villa: { ar: 'فيلا سكنية', en: 'Residential Villa' },
  commercial_tower: { ar: 'برج تجاري', en: 'Commercial Tower' },
  residential_complex: { ar: 'مجمع سكني', en: 'Residential Complex' },
  warehouse: { ar: 'مستودع صناعي', en: 'Industrial Warehouse' },
  infrastructure: { ar: 'بنية تحتية', en: 'Infrastructure' },
  institutional: { ar: 'مبنى مؤسسي', en: 'Institutional Building' },
};

export const TX_STATUS_LABELS: Record<TransactionStatus, { ar: string; en: string }> = {
  approved: { ar: 'معتمد', en: 'Approved' },
  in_review: { ar: 'قيد المراجعة الهندسية', en: 'In Review' },
  action_required: { ar: 'يتطلب تعديل / ملاحظات', en: 'Action Required' },
  pending_inspection: { ar: 'بانتظار معاينة الموقع', en: 'Pending Inspection' },
};

export const BIM_DISCIPLINE_LABELS: Record<BimDiscipline, { ar: string; en: string }> = {
  structural: { ar: 'الهيكل الإنشائي', en: 'Structural' },
  architectural: { ar: 'المعماري والتشطيبات', en: 'Architectural' },
  mep: { ar: 'الأنظمة الكهروميكانيكية', en: 'MEP Systems' },
  site: { ar: 'الموقع العام والارتدادات', en: 'Site & Grid' },
};

export const BIM_CATEGORY_LABELS: Record<BimCategory, { ar: string; en: string }> = {
  foundation: { ar: 'القواعد والأساسات', en: 'Foundations' },
  pedestal: { ar: 'رقاب الأعمدة', en: 'Pedestals' },
  tie_beam: { ar: 'الشدادات والميد الأرضية', en: 'Tie Beams' },
  column: { ar: 'الأعمدة الخرسانية', en: 'Columns' },
  beam: { ar: 'الجسور والكمرات', en: 'Beams' },
  slab: { ar: 'البلاطات والأسقف', en: 'Slabs' },
  wall: { ar: 'الجدران والمباني', en: 'Walls' },
  door_window: { ar: 'الأبواب والنوافذ', en: 'Doors & Windows' },
  stair: { ar: 'السلالم والدرج', en: 'Stairs' },
  glass: { ar: 'الواجهات الزجاجية', en: 'Curtain / Glass' },
  mep_hvac: { ar: 'مجاري التكييف', en: 'HVAC Ducts' },
  mep_plumbing: { ar: 'تمديدات الصرف والمياه', en: 'Plumbing Risers' },
  mep_electrical: { ar: 'تمديدات الكهرباء', en: 'Electrical Trays' },
  site_grid: { ar: 'شبكة المحاور والموقع', en: 'Site Grid' },
};

export const UI_STRINGS = {
  brandTitle: { ar: 'منصة بنيان', en: 'Bunyan Core' },
  brandSub: { ar: 'نظام الإدارة الهندسية و 5D BIM', en: 'UAE Engineering & 5D BIM' },
  nav: {
    command: { ar: 'مركز القيادة', en: 'Command Center' },
    projects: { ar: 'المشاريع والعقود', en: 'Projects' },
    gis: { ar: 'مستكشف GIS', en: 'GIS Plot' },
    government: { ar: 'البوابة الحكومية', en: 'Gov Portal' },
    bim: { ar: 'محرك 5D BIM', en: '5D BIM Engine' },
    takeoff: { ar: 'حصر الكميات PDF', en: 'PDF Takeoff & BOQ' },
  },
  actions: {
    newProject: { ar: 'مشروع جديد', en: 'New Project' },
    backupSync: { ar: 'النسخ والمزامنة', en: 'Backup & Sync' },
    signIn: { ar: 'تسجيل الدخول السحابي', en: 'Cloud Sign-In' },
    signOut: { ar: 'تسجيل الخروج', en: 'Sign Out' },
    save: { ar: 'حفظ التغييرات', en: 'Save Changes' },
    cancel: { ar: 'إلغاء', en: 'Cancel' },
    exportExcel: { ar: 'تصدير Excel', en: 'Export Excel' },
    printReport: { ar: 'تقرير شامل للطباعة', en: 'Print Report' },
    rateLibrary: { ar: 'مكتبة الأسعار الإماراتية', en: 'UAE Rate Library' },
    boqSummary: { ar: 'جدول الكميات 5D', en: '5D BOQ Summary' },
    calibrateScale: { ar: 'معايرة المقياس', en: 'Calibrate Scale' },
    importDrawing: { ar: 'استيراد مخطط (IFC / DXF / PDF)', en: 'Import Drawing' },
    auditReport: { ar: 'تقرير التدقيق الهندسي', en: 'BIM Audit Report' },
  },
};
