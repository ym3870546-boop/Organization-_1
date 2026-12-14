import {
  BimElement,
  GovernmentTransaction,
  Project,
  ProjectStatus,
  ProjectType,
  TakeoffMeasurement,
  TakeoffSheet,
  TransactionStatus,
} from '../types/bunyan';
import { UAE_RATE_LIBRARY } from './rateLibrary';

export const REGISTRY_PDF_URL =
  '/assets/aistudio/Sharjah_Municipality_Projects_Registry__1___1__89c4cd20.pdf';

export interface RegistryAdminNote {
  id: string;
  type: 'joint' | 'suspended' | 'duplicate_plot';
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  projectNumbers: string[];
}

export const REGISTRY_ADMIN_NOTES: RegistryAdminNote[] = [
  {
    id: 'note-joint',
    type: 'joint',
    titleAr: 'المشروع المشترك',
    titleEn: 'Joint Contractor Project',
    bodyAr:
      'المشروع في فلي الجنوبي / المدام (قطعة 831 - إجازة 15/2025) مسجل برقم 74659 لدى بناء الابتكار وبرقم 72128 لدى واحة المدام.',
    bodyEn:
      'Fili South / Al Madam (Plot 831 - Permit 15/2025) is jointly registered under #74659 (Benaa Al Ibtikar) and #72128 (Wahat Al Madam).',
    projectNumbers: ['74659 / 72128'],
  },
  {
    id: 'note-suspended',
    type: 'suspended',
    titleAr: 'المشاريع الموقوفة (8 مشاريع)',
    titleEn: 'Suspended Projects (8 Projects)',
    bodyAr:
      'تتطلب مراجعة أوضاع بطاقات المهندسين للمشاريع أرقام (74471، 76114، 48112، 58349، 65701، 67727، 69224، 70262).',
    bodyEn:
      'Engineer card status review required for projects: 74471, 76114, 48112, 58349, 65701, 67727, 69224, 70262.',
    projectNumbers: ['74471', '76114', '48112', '58349', '65701', '67727', '69224', '70262'],
  },
  {
    id: 'note-duplicate-plots',
    type: 'duplicate_plot',
    titleAr: 'تكرار قطع الأراضي',
    titleEn: 'Duplicate Plot Registrations',
    bodyAr:
      'القطعة 368 في الدفين/المدام مسجلة لمشروعين (69224 و 73978)، والقطعة 11667 في الصجعة مسجلة لمشروعين (72274 و 75166).',
    bodyEn:
      'Plot 368 in Al Dafeen/Al Madam is shared by projects 69224 & 73978; Plot 11667 in Al Sajaa is shared by projects 72274 & 75166.',
    projectNumbers: ['69224', '73978', '72274', '75166'],
  },
];

export const REGION_GROUPS = [
  'منطقة المدام وضواحيها',
  'منطقة الصجعة الصناعية - الشارقة',
  'مناطق البطايح ومليحة والذيد',
  'مناطق كلباء وسيح المهب ومدينة الشارقة',
] as const;

export type RegionGroup = (typeof REGION_GROUPS)[number];

const rateById = (id: string) =>
  UAE_RATE_LIBRARY.find((r) => r.id === id)?.rateAED ?? 100;

export const SHARJAH_VILLA_BIM_ELEMENTS: BimElement[] = [
  {
    id: 'bim-site-01',
    tag: 'SITE-GRID-01',
    name: 'شبكة محاور القطعة والارتدادات',
    nameEn: 'Plot Boundary & Structural Grid',
    discipline: 'site',
    category: 'site_grid',
    level: 'foundation',
    position: { x: 0, y: 0, z: 0 },
    dimensions: { width: 25, height: 0.05, depth: 30 },
    grossAreaM2: 750,
    deductedOpeningAreaM2: 0,
    netAreaM2: 750,
    volumeM3: 0,
    lengthM: 110,
    boqCategory: 'excavation',
    boqItemId: 'RL-01',
    unitRate: rateById('RL-01'),
    estimatedCost: 14400,
    verificationStatus: 'verified',
  },
  {
    id: 'bim-fnd-01',
    tag: 'F-01',
    name: 'القواعد المسلحة F1 (المحور A-D)',
    nameEn: 'Isolated Pad Footings Group F1',
    discipline: 'structural',
    category: 'foundation',
    level: 'foundation',
    position: { x: -4.5, y: -1.4, z: -3.5 },
    dimensions: { width: 2.2, height: 0.6, depth: 2.2 },
    grossAreaM2: 4.84,
    deductedOpeningAreaM2: 0,
    netAreaM2: 4.84,
    volumeM3: 2.9,
    lengthM: 2.2,
    concreteGrade: 'C40 SRC',
    rebarSpec: 'T16 @ 150mm B/W',
    rebarTons: 0.38,
    boqCategory: 'concrete',
    boqItemId: 'RL-03',
    unitRate: rateById('RL-03'),
    estimatedCost: 1145.5,
    verificationStatus: 'verified',
  },
];

// 4 pre-calibrated blueprint_svg sheets (A-101, S-101, E-101, M-101 at 40 pixelsPerMeter)
export const SHARJAH_VILLA_SHEETS: TakeoffSheet[] = [
  {
    id: 'sheet-a101',
    code: 'A-101',
    title: 'المسقط المعماري المعتمد',
    titleEn: 'Approved Architectural Floor Plan',
    discipline: 'architectural',
    sourceKind: 'blueprint_svg',
    width: 1000,
    height: 760,
    pixelsPerMeter: 40,
    scaleLabel: '1:100',
    calibrated: true,
    pageNumber: 1,
    rotation: 0,
    svgPreset: 'A-101',
  },
  {
    id: 'sheet-s101',
    code: 'S-101',
    title: 'مخطط القواعد والأعمدة والميد الإنشائي',
    titleEn: 'Foundation, Pedestals & Column Grid Plan',
    discipline: 'structural',
    sourceKind: 'blueprint_svg',
    width: 1000,
    height: 760,
    pixelsPerMeter: 40,
    scaleLabel: '1:100',
    calibrated: true,
    pageNumber: 2,
    rotation: 0,
    svgPreset: 'S-101',
  },
  {
    id: 'sheet-e101',
    code: 'E-101',
    title: 'مخطط الإنارة والمآخذ الكهربائية (SEWA)',
    titleEn: 'Lighting & Power Distribution Layout',
    discipline: 'mep',
    sourceKind: 'blueprint_svg',
    width: 1000,
    height: 760,
    pixelsPerMeter: 40,
    scaleLabel: '1:100',
    calibrated: true,
    pageNumber: 3,
    rotation: 0,
    svgPreset: 'E-101',
  },
  {
    id: 'sheet-m101',
    code: 'M-101',
    title: 'مخطط التكييف والسباكة والصرف',
    titleEn: 'HVAC Ducting & Plumbing Piping Layout',
    discipline: 'mep',
    sourceKind: 'blueprint_svg',
    width: 1000,
    height: 760,
    pixelsPerMeter: 40,
    scaleLabel: '1:100',
    calibrated: true,
    pageNumber: 4,
    rotation: 0,
    svgPreset: 'M-101',
  },
];

const DEFAULT_TAKEOFF_MEASUREMENTS: TakeoffMeasurement[] = [
  {
    id: 'tm-01',
    sheetId: 'sheet-a101',
    pageNumber: 1,
    label: 'أرضيات البورسلان — المساحة الرئيسية',
    labelEn: 'Main Porcelain Flooring Area',
    tool: 'rectangle',
    category: 'flooring',
    points: [
      { x: 180, y: 180 },
      { x: 540, y: 180 },
      { x: 540, y: 420 },
      { x: 180, y: 420 },
    ],
    multiplier: 1,
    unit: 'm2',
    rawValue: 54,
    finalQuantity: 54,
    rateItemId: 'RL-14',
    unitRateAED: 100,
    totalCostAED: 5400,
    color: '#0D9488',
  },
  {
    id: 'tm-02',
    sheetId: 'sheet-a101',
    pageNumber: 1,
    label: 'طابوق الواجهات المعزول حرارياً',
    labelEn: 'External Thermal Insulated Blockwork Perimeter',
    tool: 'polyline',
    category: 'masonry',
    points: [
      { x: 180, y: 180 },
      { x: 820, y: 180 },
      { x: 820, y: 580 },
      { x: 180, y: 580 },
      { x: 180, y: 180 },
    ],
    heightOrDepth: 3.4,
    multiplier: 1,
    unit: 'm2',
    rawValue: 52,
    finalQuantity: 176.8,
    rateItemId: 'RL-07',
    unitRateAED: 90,
    totalCostAED: 15912,
    color: '#EA580C',
  },
  {
    id: 'tm-04',
    sheetId: 'sheet-s101',
    pageNumber: 2,
    label: 'حجم الحفر للأساسات والشدادات (عمق 1.60 م)',
    labelEn: 'Foundation Excavation Volume (Depth 1.60m)',
    tool: 'volume',
    category: 'excavation',
    points: [
      { x: 160, y: 160 },
      { x: 840, y: 160 },
      { x: 840, y: 600 },
      { x: 160, y: 600 },
    ],
    heightOrDepth: 1.6,
    multiplier: 1,
    unit: 'm3',
    rawValue: 187,
    finalQuantity: 299.2,
    rateItemId: 'RL-01',
    unitRateAED: 32,
    totalCostAED: 9574.4,
    color: '#B45309',
  },
  {
    id: 'tm-05',
    sheetId: 'sheet-s101',
    pageNumber: 2,
    label: 'خرسانة بلاطة السقف C40 OPC (سماكة 0.22 م)',
    labelEn: 'Suspended RC Slab Concrete Volume C40 OPC',
    tool: 'volume',
    category: 'concrete',
    points: [
      { x: 180, y: 180 },
      { x: 820, y: 180 },
      { x: 820, y: 580 },
      { x: 180, y: 580 },
    ],
    heightOrDepth: 0.22,
    multiplier: 1,
    unit: 'm3',
    rawValue: 160,
    finalQuantity: 35.2,
    rateItemId: 'RL-04',
    unitRateAED: 425,
    totalCostAED: 14960,
    color: '#64748B',
  },
];

interface RawRegistryRow {
  serialNo: number;
  projectNumber: string;
  permitNumber: string;
  area: string;
  plotNumber: string;
  contractor: string;
  consultant: string;
  description: string;
  descriptionEn: string;
  engineer: string;
  cardNo: string;
  municipalStatus: string;
  regionGroup: RegionGroup;
}

const RAW_REGISTRY_ROWS: RawRegistryRow[] = [
  // أولاً: منطقة المدام وضواحيها (27 مشروعاً)
  {
    serialNo: 1,
    projectNumber: '74471',
    permitNumber: '80/2026',
    area: 'المدام / الصناعية',
    plotNumber: '945',
    contractor: 'بناء الابتكار لمقاولات البناء',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'مكتب + سور حسب التصميم المعتمد',
    descriptionEn: 'Office + Boundary Wall per Approved Design — Al Madam Industrial (Plot 945)',
    engineer: 'سوسن محمد الحافظ اسماعيل عمر',
    cardNo: '104418',
    municipalStatus: 'موقوف',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 2,
    projectNumber: '76301',
    permitNumber: '174/2026',
    area: 'المدام / الصناعية',
    plotNumber: '437',
    contractor: 'بناء الابتكار لمقاولات البناء',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'مكتب + خدمات + سور حسب التصميم المعتمد',
    descriptionEn: 'Office + Services + Boundary Wall — Al Madam Industrial (Plot 437)',
    engineer: 'سوسن محمد الحافظ اسماعيل عمر',
    cardNo: '104418',
    municipalStatus: 'قائم',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 3,
    projectNumber: '73447',
    permitNumber: '47/2026',
    area: 'المدام / الصناعية',
    plotNumber: '1465',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'مكتب + سور حسب التصميم المعتمد',
    descriptionEn: 'Office + Boundary Wall — Al Madam Industrial (Plot 1465)',
    engineer: 'محمد نور امين عبد الحميد حامد خان',
    cardNo: '105448',
    municipalStatus: 'قائم',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 4,
    projectNumber: '74257',
    permitNumber: '73/2026',
    area: 'المدام / الصناعية',
    plotNumber: '842',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'مكتب + سور حسب التصميم المعتمد',
    descriptionEn: 'Office + Boundary Wall — Al Madam Industrial (Plot 842)',
    engineer: 'غسان محمد احمد ابراهيم',
    cardNo: '104276',
    municipalStatus: 'مبدئي',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 5,
    projectNumber: '74258',
    permitNumber: '74/2026',
    area: 'المدام / الصناعية',
    plotNumber: '692',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'محل + مكتب + خدمات + سور حسب التصميم المعتمد',
    descriptionEn: 'Shop + Office + Services + Boundary Wall — Al Madam Industrial (Plot 692)',
    engineer: 'محمد سازاد حسين شودري / محمد سالم شودري',
    cardNo: '103244',
    municipalStatus: 'مبدئي',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 6,
    projectNumber: '75164',
    permitNumber: '112/2026',
    area: 'القاسمية / صناعية المدام 1',
    plotNumber: '222',
    contractor: 'بناء الابتكار لمقاولات البناء',
    consultant: 'الرؤية الذكية للاستشارات الهندسية ذ.م.م.ش.ش.و',
    description: 'مظلة مغلقة + ميزانين + سور حسب التصميم المعتمد',
    descriptionEn: 'Enclosed Shade + Mezzanine + Boundary Wall — Al Qasimia Industrial 1 (Plot 222)',
    engineer: 'سوسن محمد الحافظ اسماعيل عمر',
    cardNo: '104418',
    municipalStatus: 'قائم',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 7,
    projectNumber: '69036',
    permitNumber: '50/2025',
    area: 'المدينة القاسمية / المدام',
    plotNumber: '3483',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الرؤية الذكية للاستشارات الهندسية ذ.م.م.ش.ش.و',
    description: 'مظلة مغلقة + سور حسب التصميم المعتمد',
    descriptionEn: 'Enclosed Shade + Boundary Wall — Al Qasimia City / Al Madam (Plot 3483)',
    engineer: 'محمد سازاد حسين شودري / محمد سالم شودري',
    cardNo: '103244',
    municipalStatus: 'قائم',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 8,
    projectNumber: '69404',
    permitNumber: '59/2025',
    area: 'المدينة القاسمية / المدام',
    plotNumber: '1029',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الرؤية الذكية للاستشارات الهندسية ذ.م.م.ش.ش.و',
    description: 'محلات أرضي حسب التصميم المعتمد',
    descriptionEn: 'Ground Floor Retail Shops — Al Qasimia City / Al Madam (Plot 1029)',
    engineer: 'محمد سازاد حسين شودري / محمد سالم شودري',
    cardNo: '103244',
    municipalStatus: 'مبدئي',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 9,
    projectNumber: '76114',
    permitNumber: '164/2026',
    area: 'رفادة - صناعية المدام',
    plotNumber: '22',
    contractor: 'بناء الابتكار لمقاولات البناء',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'محلات + مكاتب + سور حسب التصميم المعتمد',
    descriptionEn: 'Shops + Offices + Boundary Wall — Rifadah / Al Madam Industrial (Plot 22)',
    engineer: 'سوسن محمد الحافظ اسماعيل عمر',
    cardNo: '104418',
    municipalStatus: 'موقوف',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 10,
    projectNumber: '65068',
    permitNumber: '28/2024',
    area: 'تجارية / المدام',
    plotNumber: '2040',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الراية للاستشارات الهندسية',
    description: 'محلات تجارية + استوديوهات دور أرضي حسب التصميم المعتمد',
    descriptionEn: 'Commercial Shops + Ground Studios — Commercial / Al Madam (Plot 2040)',
    engineer: 'خالد محمد حمد النيل احمد',
    cardNo: '103882',
    municipalStatus: 'قائم',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 11,
    projectNumber: '70310',
    permitNumber: '45/2021',
    area: 'تجارية / المدام',
    plotNumber: '3722',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'إضافة محل حسب التصميم المعتمد',
    descriptionEn: 'Shop Extension — Commercial / Al Madam (Plot 3722)',
    engineer: 'خالد محمد حمد النيل احمد',
    cardNo: '103882',
    municipalStatus: 'قائم',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 12,
    projectNumber: '75891',
    permitNumber: '154/2026',
    area: 'تجارية / المدام',
    plotNumber: '588',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'إضافة محلات + استوديوهات حسب التصميم المعتمد',
    descriptionEn: 'Shops + Studios Extension — Commercial / Al Madam (Plot 588)',
    engineer: 'محمد نور امين عبد الحميد حامد خان',
    cardNo: '105448',
    municipalStatus: 'قائم',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 13,
    projectNumber: '74659 / 72128',
    permitNumber: '15/2025',
    area: 'فلي الجنوبي / المدام',
    plotNumber: '831',
    contractor: 'مشترك',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'فيلا أرضي + أول + خدمات سطح + ملحق + مظلة سيارات + سور',
    descriptionEn: 'Joint Project: Villa G+1 + Roof Services + Annex + Carport + Fence — Fili South (Plot 831)',
    engineer: 'سوسن عمر (104418) / غسان ابراهيم (104276)',
    cardNo: '104418 / 104276',
    municipalStatus: 'قائم / تغير',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 14,
    projectNumber: '67447',
    permitNumber: '3/2025',
    area: 'فلي الجنوبي / المدام',
    plotNumber: '830',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'فيلا أرضي + أول + سور حسب التصميم المعتمد',
    descriptionEn: 'Villa G+1 + Boundary Wall — Fili South / Al Madam (Plot 830)',
    engineer: 'خالد محمد حمد النيل احمد',
    cardNo: '103882',
    municipalStatus: 'مبدئي',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 15,
    projectNumber: '73069',
    permitNumber: '22/2026',
    area: 'فلي الجنوبي / المدام',
    plotNumber: '834',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'فيلا أرضي + أول + مظلة سيارات + سور حسب التصميم المعتمد',
    descriptionEn: 'Villa G+1 + Carport + Boundary Wall — Fili South / Al Madam (Plot 834)',
    engineer: 'محمد سازاد حسين شودري / محمد سالم شودري',
    cardNo: '103244',
    municipalStatus: 'قائم',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 16,
    projectNumber: '48112',
    permitNumber: '81/2019',
    area: 'طويلع / المدام',
    plotNumber: '5',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'إضافة ملحق حسب التصميم المعتمد',
    descriptionEn: 'Annex Extension — Tuwaylea / Al Madam (Plot 5)',
    engineer: 'باسكاران دنقل دنقل',
    cardNo: '15111',
    municipalStatus: 'موقوف',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 17,
    projectNumber: '63024',
    permitNumber: '51/2022',
    area: 'طويلع / المدام',
    plotNumber: '685',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'إضافة توسعة في مسكن حكومي حسب التصميم المعتمد',
    descriptionEn: 'Government Residence Expansion — Tuwaylea / Al Madam (Plot 685)',
    engineer: 'محمد سازاد حسين شودري / محمد سالم شودري',
    cardNo: '103244',
    municipalStatus: 'مبدئي',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 18,
    projectNumber: '69224',
    permitNumber: '54/2025',
    area: 'الدفين / المدام',
    plotNumber: '368',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الراية للاستشارات الهندسية',
    description: 'إضافة ملحق حسب التصميم المعتمد',
    descriptionEn: 'Annex Extension — Al Dafeen / Al Madam (Plot 368)',
    engineer: 'محمد سازاد حسين شودري / محمد سالم شودري',
    cardNo: '103244',
    municipalStatus: 'موقوف',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 19,
    projectNumber: '73978',
    permitNumber: '67/2026',
    area: 'الدفين / المدام',
    plotNumber: '368',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'كيان للاستشارات الهندسية ذ.م.م',
    description: 'إضافة ملحق حسب التصميم المعتمد',
    descriptionEn: 'Annex Extension — Al Dafeen / Al Madam (Plot 368)',
    engineer: 'محمد نور امين عبد الحميد حامد خان',
    cardNo: '105448',
    municipalStatus: 'قائم',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 20,
    projectNumber: '58349',
    permitNumber: '50/2022',
    area: 'المعاشي (أم الصفاة) / المدام',
    plotNumber: '67',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'كيان للاستشارات الهندسية ذ.م.م',
    description: 'فيلا أرضي + أول + مظلة + سور حسب التصميم المعتمد',
    descriptionEn: 'Villa G+1 + Shade + Fence — Al Maashi (Um Al Safah) / Al Madam (Plot 67)',
    engineer: 'باسكاران دنقل دنقل',
    cardNo: '15111',
    municipalStatus: 'موقوف',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 21,
    projectNumber: '67727',
    permitNumber: '10/2025',
    area: 'المعاشي (أم الصفاة) / المدام',
    plotNumber: '783',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'عقار للاستشارات الهندسية',
    description: 'خدمات + غرفة حارس + مسبح + سور حسب التصميم المعتمد',
    descriptionEn: 'Services + Guard Room + Pool + Fence — Al Maashi (Um Al Safah) (Plot 783)',
    engineer: 'غسان محمد احمد ابراهيم',
    cardNo: '104276',
    municipalStatus: 'موقوف',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 22,
    projectNumber: '59454',
    permitNumber: '29/2020',
    area: 'طوي محمد / المدام',
    plotNumber: '15',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'فيلا أرضي + ملحق + مظلة + سور حسب التصميم المعتمد',
    descriptionEn: 'Ground Villa + Annex + Shade + Fence — Tawi Mohammed / Al Madam (Plot 15)',
    engineer: 'باسكاران دنقل دنقل',
    cardNo: '15111',
    municipalStatus: 'قائم',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 23,
    projectNumber: '65701',
    permitNumber: '32/2017',
    area: 'الفاية / المدام',
    plotNumber: '74/A',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'نيكست للاستشارات الهندسية ش ذ م م - فرع الشارقة -',
    description: 'فيلا أرضي + ملحق + سور حسب التصميم المعتمد',
    descriptionEn: 'Ground Villa + Annex + Fence — Al Faya / Al Madam (Plot 74/A)',
    engineer: 'محمد سازاد حسين شودري / محمد سالم شودري',
    cardNo: '103244',
    municipalStatus: 'موقوف',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 24,
    projectNumber: '70262',
    permitNumber: '6/2022',
    area: 'الند / المدام',
    plotNumber: '29/B,30/B',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'فيلا أرضي + أول + سور + مظلة سيارات + مدخل حسب التصميم المعتمد',
    descriptionEn: 'Villa G+1 + Fence + Carport + Entrance — Al Nad / Al Madam (Plot 29/B,30/B)',
    engineer: 'خالد محمد حمد النيل احمد',
    cardNo: '103882',
    municipalStatus: 'موقوف',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 25,
    projectNumber: '71205',
    permitNumber: '126/2025',
    area: 'البحائص الجنوبية / المدام',
    plotNumber: '1329',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'وحدة سكنية + مظلة + سور حسب التصميم المعتمد',
    descriptionEn: 'Residential Unit + Shade + Fence — Al Buhais South / Al Madam (Plot 1329)',
    engineer: 'باسكاران دنقل دنقل',
    cardNo: '15111',
    municipalStatus: 'مبدئي',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 26,
    projectNumber: '73593',
    permitNumber: '51/2026',
    area: 'البحائص الشمالية / المدام',
    plotNumber: '93',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'عقار للاستشارات الهندسية',
    description: 'مجلس + خدمات حسب التصميم المعتمد',
    descriptionEn: 'Majlis + Services — Al Buhais North / Al Madam (Plot 93)',
    engineer: 'محمد نور امين عبد الحميد حامد خان',
    cardNo: '105448',
    municipalStatus: 'مبدئي',
    regionGroup: 'منطقة المدام وضواحيها',
  },
  {
    serialNo: 27,
    projectNumber: '75734',
    permitNumber: '64/2021',
    area: 'الفاو زراعية / المدام',
    plotNumber: '254',
    contractor: 'بناء الابتكار لمقاولات البناء',
    consultant: 'أركان العمارة للاستشارات الهندسية ذ.م.م',
    description: 'إضافة ملحق + غرفة محول + غرفة كهرباء حسب التصميم المعتمد',
    descriptionEn: 'Annex + Transformer Room + Electrical Room — Al Faw Agri / Al Madam (Plot 254)',
    engineer: 'سوسن محمد الحافظ اسماعيل عمر',
    cardNo: '104418',
    municipalStatus: 'منجز',
    regionGroup: 'منطقة المدام وضواحيها',
  },

  // ثانياً: منطقة الصجعة الصناعية - الشارقة (14 مشروعاً)
  {
    serialNo: 28,
    projectNumber: '56015',
    permitNumber: '298/2022',
    area: 'الصجعة - صناعية الشارقة (S)',
    plotNumber: '240',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الاستشاري غير محدد',
    description: 'مبنى مكتب (أرضي) نموذج دائرة التخطيط Block type 2A + سور',
    descriptionEn: 'Ground Office Building (SDTPS Block type 2A) + Fence — Al Sajaa (Plot 240)',
    engineer: 'باسكاران دنقل دنقل',
    cardNo: '15111',
    municipalStatus: 'تغير',
    regionGroup: 'منطقة الصجعة الصناعية - الشارقة',
  },
  {
    serialNo: 29,
    projectNumber: '57368',
    permitNumber: '850/2022',
    area: 'الصجعة - صناعية الشارقة (S)',
    plotNumber: '611',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الاستشاري غير محدد',
    description: 'مكتب (أرضي) + سور نموذج دائرة التخطيط والمساحة Office 1A',
    descriptionEn: 'Ground Office + Fence (SDTPS Office 1A) — Al Sajaa Industrial (Plot 611)',
    engineer: 'باسكاران دنقل دنقل',
    cardNo: '15111',
    municipalStatus: 'تغير',
    regionGroup: 'منطقة الصجعة الصناعية - الشارقة',
  },
  {
    serialNo: 30,
    projectNumber: '57372',
    permitNumber: '853/2022',
    area: 'الصجعة - صناعية الشارقة (S)',
    plotNumber: '900',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الاستشاري غير محدد',
    description: 'مكتب (أرضي) + سور نموذج دائرة التخطيط والمساحة Office 1A',
    descriptionEn: 'Ground Office + Fence (SDTPS Office 1A) — Al Sajaa Industrial (Plot 900)',
    engineer: 'باسكاران دنقل دنقل',
    cardNo: '15111',
    municipalStatus: 'تغير',
    regionGroup: 'منطقة الصجعة الصناعية - الشارقة',
  },
  {
    serialNo: 31,
    projectNumber: '58218',
    permitNumber: '1215/2022',
    area: 'الصجعة - صناعية الشارقة',
    plotNumber: '11707',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الاستشاري غير محدد',
    description: 'مبنى مكتبي + خدمات أرضي + سور نموذج البلدية Type 1',
    descriptionEn: 'Ground Office + Services + Fence (Municipality Type 1) — Al Sajaa (Plot 11707)',
    engineer: 'باسكاران دنقل دنقل',
    cardNo: '15111',
    municipalStatus: 'تغير',
    regionGroup: 'منطقة الصجعة الصناعية - الشارقة',
  },
  {
    serialNo: 32,
    projectNumber: '59046',
    permitNumber: '138/2023',
    area: 'الصجعة - صناعية الشارقة',
    plotNumber: '12533',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الاستشاري غير محدد',
    description: 'مبنى مكتبي وخدمات أرضي نموذج دائرة التخطيط والمساحة office 2A + سور',
    descriptionEn: 'Ground Office & Services (SDTPS Office 2A) + Fence — Al Sajaa (Plot 12533)',
    engineer: 'باسكاران دنقل دنقل',
    cardNo: '15111',
    municipalStatus: 'تغير',
    regionGroup: 'منطقة الصجعة الصناعية - الشارقة',
  },
  {
    serialNo: 33,
    projectNumber: '67409',
    permitNumber: '123/2025',
    area: 'الصجعة - صناعية الشارقة (S)',
    plotNumber: '405',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الاستشاري غير محدد',
    description: 'مكتب أرضي نموذج دائرة التخطيط والمساحة المعتمد office 2A + سور',
    descriptionEn: 'Approved Ground Office (SDTPS Office 2A) + Fence — Al Sajaa (Plot 405)',
    engineer: 'غسان محمد احمد ابراهيم',
    cardNo: '104276',
    municipalStatus: 'قائم',
    regionGroup: 'منطقة الصجعة الصناعية - الشارقة',
  },
  {
    serialNo: 34,
    projectNumber: '67432',
    permitNumber: '137/2025',
    area: 'الصجعة - صناعية الشارقة (S)',
    plotNumber: '661',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الاستشاري غير محدد',
    description: 'مكتب أرضي نموذج دائرة التخطيط والمساحة المعتمد Office 2A + سور',
    descriptionEn: 'Approved Ground Office (SDTPS Office 2A) + Fence — Al Sajaa (Plot 661)',
    engineer: 'غسان محمد احمد ابراهيم',
    cardNo: '104276',
    municipalStatus: 'قائم',
    regionGroup: 'منطقة الصجعة الصناعية - الشارقة',
  },
  {
    serialNo: 35,
    projectNumber: '69607',
    permitNumber: '1223/2025',
    area: 'الصجعة - صناعية الشارقة',
    plotNumber: '8950',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الاستشاري غير محدد',
    description: 'مبنى محلات وخدمات ومكتب أرضي نموذج دائرة التخطيط Shops 4A + سور',
    descriptionEn: 'Shops, Services & Ground Office (SDTPS Shops 4A) + Fence — Al Sajaa (Plot 8950)',
    engineer: 'محمد نور امين عبد الحميد حامد خان',
    cardNo: '105448',
    municipalStatus: 'مبدئي',
    regionGroup: 'منطقة الصجعة الصناعية - الشارقة',
  },
  {
    serialNo: 36,
    projectNumber: '70502',
    permitNumber: '1673/2025',
    area: 'الصجعة - صناعية الشارقة',
    plotNumber: '17036',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الاستشاري غير محدد',
    description: 'مكتب أرضي نموذج التخطيط والمساحة معتمد رقم office 2B + سور',
    descriptionEn: 'Approved Ground Office (SDTPS Office 2B) + Fence — Al Sajaa (Plot 17036)',
    engineer: 'باسكاران دنقل دنقل',
    cardNo: '15111',
    municipalStatus: 'مبدئي',
    regionGroup: 'منطقة الصجعة الصناعية - الشارقة',
  },
  {
    serialNo: 37,
    projectNumber: '72274',
    permitNumber: '2556/2025',
    area: 'الصجعة - صناعية الشارقة',
    plotNumber: '11667',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الاستشاري غير محدد',
    description: 'مكتب أرضي نموذج دائرة التخطيط والمساحة المعتمد رقم Office 2A + سور',
    descriptionEn: 'Approved Ground Office (SDTPS Office 2A) + Fence — Al Sajaa (Plot 11667)',
    engineer: 'محمد نور امين عبد الحميد حامد خان',
    cardNo: '105448',
    municipalStatus: 'تغير',
    regionGroup: 'منطقة الصجعة الصناعية - الشارقة',
  },
  {
    serialNo: 38,
    projectNumber: '72907',
    permitNumber: '188/2026',
    area: 'الصجعة - صناعية الشارقة',
    plotNumber: '10095',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الاستشاري غير محدد',
    description: 'مكتب وخدمات (أرضي) نموذج التخطيط المعتمد office type 1b + سور',
    descriptionEn: 'Ground Office & Services (SDTPS office type 1b) + Fence — Al Sajaa (Plot 10095)',
    engineer: 'غسان محمد احمد ابراهيم',
    cardNo: '104276',
    municipalStatus: 'مبدئي',
    regionGroup: 'منطقة الصجعة الصناعية - الشارقة',
  },
  {
    serialNo: 39,
    projectNumber: '72909',
    permitNumber: '189/2026',
    area: 'الصجعة - صناعية الشارقة',
    plotNumber: '10096',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الاستشاري غير محدد',
    description: 'مبنى مكتب وخدمات (أرضي) نموذج التخطيط المعتمد office type 1b + سور',
    descriptionEn: 'Ground Office & Services Building (SDTPS office type 1b) + Fence — Al Sajaa (Plot 10096)',
    engineer: 'محمد نور امين عبد الحميد حامد خان',
    cardNo: '105448',
    municipalStatus: 'مبدئي',
    regionGroup: 'منطقة الصجعة الصناعية - الشارقة',
  },
  {
    serialNo: 40,
    projectNumber: '75166',
    permitNumber: '2556/2025',
    area: 'الصجعة - صناعية الشارقة',
    plotNumber: '11667',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الاستشاري غير محدد',
    description: 'مبنى مكتب (أرضي) نموذج التخطيط المعتمد office 2A + سور',
    descriptionEn: 'Ground Office Building (SDTPS office 2A) + Fence — Al Sajaa (Plot 11667)',
    engineer: 'محمد نور امين عبد الحميد حامد خان',
    cardNo: '105448',
    municipalStatus: 'مبدئي',
    regionGroup: 'منطقة الصجعة الصناعية - الشارقة',
  },
  {
    serialNo: 41,
    projectNumber: '75503',
    permitNumber: '1356/2026',
    area: 'الصجعة - صناعية الشارقة',
    plotNumber: '3299',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الرؤية المتكاملة للاستشارات الهندسية',
    description: 'مبنى مكتبي وخدمات طابق (أرضي) + سور',
    descriptionEn: 'Ground Office & Services Building + Fence — Al Sajaa Industrial (Plot 3299)',
    engineer: 'غسان محمد احمد ابراهيم',
    cardNo: '104276',
    municipalStatus: 'مبدئي',
    regionGroup: 'منطقة الصجعة الصناعية - الشارقة',
  },

  // ثالثاً: مناطق البطايح ومليحة والذيد (10 مشاريع)
  {
    serialNo: 42,
    projectNumber: '63040',
    permitNumber: '9/2024',
    area: 'قطاه زراعي / البطايح',
    plotNumber: '315',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'سواكن للاستشارات الهندسية',
    description: 'ملحق + غرفة حارس + مخزن + غرفة كهرباء',
    descriptionEn: 'Annex + Guard Room + Store + Electrical Room — Qitah Agri / Al Bataeh (Plot 315)',
    engineer: 'محمد سازاد حسين شودري / محمد سالم شودري',
    cardNo: '103244',
    municipalStatus: 'مبدئي',
    regionGroup: 'مناطق البطايح ومليحة والذيد',
  },
  {
    serialNo: 43,
    projectNumber: '65948',
    permitNumber: '13/2023',
    area: 'قطاه زراعي / البطايح',
    plotNumber: '190',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الابتكار المعماري للاستشارات الهندسية',
    description: 'وحدة سكنية طابق أرضي + ملحق خدمات + غرفة حارس + غرفة كهرباء',
    descriptionEn: 'Ground Residential Unit + Service Annex + Guard + Electrical Room — Qitah / Al Bataeh (Plot 190)',
    engineer: 'خالد محمد حمد النيل احمد',
    cardNo: '103882',
    municipalStatus: 'قائم',
    regionGroup: 'مناطق البطايح ومليحة والذيد',
  },
  {
    serialNo: 44,
    projectNumber: '69312',
    permitNumber: '51/2025',
    area: 'قطاه زراعي / البطايح',
    plotNumber: '317',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'موزاييك للاستشارات الهندسية',
    description: 'غرفة حارس + سور',
    descriptionEn: 'Guard Room + Boundary Wall — Qitah Agri / Al Bataeh (Plot 317)',
    engineer: 'خالد محمد حمد النيل احمد',
    cardNo: '103882',
    municipalStatus: 'مبدئي',
    regionGroup: 'مناطق البطايح ومليحة والذيد',
  },
  {
    serialNo: 45,
    projectNumber: '71665',
    permitNumber: '108/2025',
    area: 'ابن رشيد 3 / البطايح',
    plotNumber: '2458',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الدانة العربية للاستشارات الهندسية ذ.م.م',
    description: 'مكتب عدد 2 + غرفة حارس + غرفة خدمات عدد 3 + سور',
    descriptionEn: '2 Offices + Guard Room + 3 Service Rooms + Fence — Ibn Rashid 3 / Al Bataeh (Plot 2458)',
    engineer: 'خالد محمد حمد النيل احمد',
    cardNo: '103882',
    municipalStatus: 'مبدئي',
    regionGroup: 'مناطق البطايح ومليحة والذيد',
  },
  {
    serialNo: 46,
    projectNumber: '63801',
    permitNumber: '292/2015',
    area: 'مليحة 2 / مليحة',
    plotNumber: '248',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'سواكن للاستشارات الهندسية',
    description: 'مبنى دور أرضي تجاري + طابق أول حسب التصميم المعتمد',
    descriptionEn: 'Ground Commercial + First Floor Building — Mleiha 2 / Mleiha (Plot 248)',
    engineer: 'باسكاران دنقل دنقل',
    cardNo: '15111',
    municipalStatus: 'مبدئي',
    regionGroup: 'مناطق البطايح ومليحة والذيد',
  },
  {
    serialNo: 47,
    projectNumber: '71531',
    permitNumber: '16/2024',
    area: 'حمدة 1 / مليحة',
    plotNumber: '13/B',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الراية للاستشارات الهندسية',
    description: 'ملحق سكني',
    descriptionEn: 'Residential Annex — Hamdah 1 / Mleiha (Plot 13/B)',
    engineer: 'باسكاران دنقل دنقل',
    cardNo: '15111',
    municipalStatus: 'تغير',
    regionGroup: 'مناطق البطايح ومليحة والذيد',
  },
  {
    serialNo: 48,
    projectNumber: '73935',
    permitNumber: '20/2026',
    area: 'خضيرة / مليحة',
    plotNumber: '679',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'سواكن للاستشارات الهندسية',
    description: 'إنشاء شبرة + مخزن + غرف خدمات حسب التصميم المعتمد',
    descriptionEn: 'Industrial Shed + Warehouse + Service Rooms — Khudairah / Mleiha (Plot 679)',
    engineer: 'محمد نور امين عبد الحميد حامد خان',
    cardNo: '105448',
    municipalStatus: 'مبدئي',
    regionGroup: 'مناطق البطايح ومليحة والذيد',
  },
  {
    serialNo: 49,
    projectNumber: '64533',
    permitNumber: '109/2024',
    area: 'المالحة / الذيد',
    plotNumber: '337//',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الراية للاستشارات الهندسية',
    description: 'بناء فيلا طابق أرضي + غرف حارس حسب التصميم المعتمد',
    descriptionEn: 'Ground Floor Villa + Guard Rooms — Al Malhah / Al Dhaid (Plot 337//)',
    engineer: 'باسكاران دنقل دنقل',
    cardNo: '15111',
    municipalStatus: 'مبدئي',
    regionGroup: 'مناطق البطايح ومليحة والذيد',
  },
  {
    serialNo: 50,
    projectNumber: '67041',
    permitNumber: '244/2024',
    area: 'الذيد - صناعية',
    plotNumber: '407/',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'ثلاثمائة وستون درجة للتصميم الداخلي',
    description: 'بناء عدد (15) محلات + عدد مكاتب + غرف خدمات + (6) أسوار حسب التصميم المعتمد',
    descriptionEn: '15 Retail Shops + Offices + Service Rooms + 6 Fences — Al Dhaid Industrial (Plot 407/)',
    engineer: 'خالد محمد حمد النيل احمد',
    cardNo: '103882',
    municipalStatus: 'مبدئي',
    regionGroup: 'مناطق البطايح ومليحة والذيد',
  },
  {
    serialNo: 51,
    projectNumber: '67705',
    permitNumber: '35/2025',
    area: 'وشاح 1 / الذيد',
    plotNumber: '607/',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الرؤية المتكاملة للاستشارات الهندسية',
    description: 'بناء فيلا طابق أرضي + ملحق خدمات + أسوار حسب التصميم المعتمد',
    descriptionEn: 'Ground Villa + Service Annex + Fences — Washah 1 / Al Dhaid (Plot 607/)',
    engineer: 'غسان محمد احمد ابراهيم',
    cardNo: '104276',
    municipalStatus: 'مبدئي',
    regionGroup: 'مناطق البطايح ومليحة والذيد',
  },

  // رابعاً: مناطق كلباء وسيح المهب ومدينة الشارقة (5 مشاريع)
  {
    serialNo: 52,
    projectNumber: '67891',
    permitNumber: '35/2025',
    area: 'حي البحيرة / كلباء',
    plotNumber: '794',
    contractor: 'بناء الابتكار لمقاولات البناء',
    consultant: 'بيت الخبرة للاستشارات الهندسية',
    description: 'وحدة سكنية (أرضي + أول + ثاني + مظلة موقف سيارات + مظلة + مسبح + السور)',
    descriptionEn: 'Residential Unit (G+2 + Carport + Shade + Pool + Fence) — Al Buhaira / Kalba (Plot 794)',
    engineer: 'سوسن محمد الحافظ اسماعيل عمر',
    cardNo: '104418',
    municipalStatus: 'قائم',
    regionGroup: 'مناطق كلباء وسيح المهب ومدينة الشارقة',
  },
  {
    serialNo: 53,
    projectNumber: '75996',
    permitNumber: '55/2025',
    area: 'الساف 1 / كلباء',
    plotNumber: '5298',
    contractor: 'بناء الابتكار لمقاولات البناء',
    consultant: 'بيت الخبرة للاستشارات الهندسية',
    description: 'وحدة سكنية (أرضي + أول + توسعة بيت الدرج + ملحق مطبخ ملاصق + مظلة + السور)',
    descriptionEn: 'Residential Unit (G+1 + Stairwell Ext + Attached Kitchen + Shade + Fence) — Al Saf 1 / Kalba (Plot 5298)',
    engineer: 'سوسن محمد الحافظ اسماعيل عمر',
    cardNo: '104418',
    municipalStatus: 'قائم',
    regionGroup: 'مناطق كلباء وسيح المهب ومدينة الشارقة',
  },
  {
    serialNo: 54,
    projectNumber: '62239',
    permitNumber: '216/2023',
    area: 'سيح المهب',
    plotNumber: '2275',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الراية للاستشارات الهندسية',
    description: 'فيلا طابق أرضي حسب التصميم المعتمد',
    descriptionEn: 'Ground Floor Villa — Seih Al Mahab (Plot 2275)',
    engineer: 'محمد سازاد حسين شودري / محمد سالم شودري',
    cardNo: '103244',
    municipalStatus: 'مبدئي',
    regionGroup: 'مناطق كلباء وسيح المهب ومدينة الشارقة',
  },
  {
    serialNo: 55,
    projectNumber: '67858',
    permitNumber: '42/2025',
    area: 'سيح المهب',
    plotNumber: '2424',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الراية للاستشارات الهندسية',
    description: 'بناء فيلا طابق أرضي + غرفة حارس + أسوار حسب التصميم المعتمد',
    descriptionEn: 'Ground Villa + Guard Room + Fences — Seih Al Mahab (Plot 2424)',
    engineer: 'غسان محمد احمد ابراهيم',
    cardNo: '104276',
    municipalStatus: 'مبدئي',
    regionGroup: 'مناطق كلباء وسيح المهب ومدينة الشارقة',
  },
  {
    serialNo: 56,
    projectNumber: '69146',
    permitNumber: '1129/2011',
    area: 'الرقيبة 5 / الشارقة',
    plotNumber: '2686/1',
    contractor: 'واحة المدام لمقاولات البناء ذ.م.م',
    consultant: 'الشارقة للاستشارات الهندسية ذ.م.م',
    description: 'إضافة ملحق (أرضي) + مظلة (مواقف سيارات)',
    descriptionEn: 'Ground Annex Extension + Carport Shade — Al Ruqaiba 5 / Sharjah (Plot 2686/1)',
    engineer: 'باسكاران دنقل دنقل',
    cardNo: '15111',
    municipalStatus: 'تغير',
    regionGroup: 'مناطق كلباء وسيح المهب ومدينة الشارقة',
  },
];

function inferProjectType(row: RawRegistryRow): ProjectType {
  const d = row.description;
  if (d.includes('محلات') || d.includes('تجاري') || d.includes('استوديوهات')) {
    return 'commercial_tower';
  }
  if (d.includes('شبرة') || d.includes('مظلة مغلقة') || d.includes('مخزن')) {
    return 'warehouse';
  }
  if (d.includes('فيلا') || d.includes('وحدة سكنية') || d.includes('مسكن حكومي') || d.includes('مجلس')) {
    return 'villa';
  }
  if (d.includes('مكتب')) {
    return 'institutional';
  }
  return 'villa';
}

function mapMunicipalStatus(label: string): ProjectStatus {
  if (label === 'موقوف') return 'suspended';
  if (label === 'منجز') return 'completed';
  if (label.startsWith('قائم')) return 'under_construction';
  return 'permitting';
}

function getCoordinatesForArea(area: string, serialNo: number): { lat: number; lon: number } {
  const jitterLat = ((serialNo % 7) - 3) * 0.0025;
  const jitterLon = ((serialNo % 5) - 2) * 0.0028;

  if (area.includes('كلباء')) return { lat: 25.0744 + jitterLat, lon: 56.3552 + jitterLon };
  if (area.includes('الصجعة')) return { lat: 25.3248 + jitterLat, lon: 55.6431 + jitterLon };
  if (area.includes('البطايح')) return { lat: 25.2791 + jitterLat, lon: 55.7412 + jitterLon };
  if (area.includes('مليحة')) return { lat: 25.1342 + jitterLat, lon: 55.8859 + jitterLon };
  if (area.includes('الذيد')) return { lat: 25.2881 + jitterLat, lon: 55.8816 + jitterLon };
  if (area.includes('سيح المهب')) return { lat: 25.2115 + jitterLat, lon: 55.9214 + jitterLon };
  if (area.includes('الرقيبة')) return { lat: 25.3318 + jitterLat, lon: 55.5621 + jitterLon };
  // Al Madam & districts
  return { lat: 24.9562 + jitterLat, lon: 55.7745 + jitterLon };
}

function getContractorLicense(contractor: string): string {
  if (contractor === 'مشترك') return '916335 / 601364';
  if (contractor.includes('بناء الابتكار')) return '916335';
  return '601364';
}

function getAdminNotesForRow(projectNumber: string): string | undefined {
  const notes: string[] = [];
  if (projectNumber === '74659 / 72128') {
    notes.push('مشروع مشترك: مسجل برقم 74659 لدى بناء الابتكار وبرقم 72128 لدى واحة المدام.');
  }
  if (['74471', '76114', '48112', '58349', '65701', '67727', '69224', '70262'].includes(projectNumber)) {
    notes.push('موقوف: يتطلب مراجعة وضع بطاقة المهندس لدى بلدية مدينة الشارقة.');
  }
  if (projectNumber === '69224' || projectNumber === '73978') {
    notes.push('تنبيه تكرار قطعة أرض: القطعة 368 في الدفين/المدام مسجلة لمشروعين (69224 و 73978).');
  }
  if (projectNumber === '72274' || projectNumber === '75166') {
    notes.push('تنبيه تكرار قطعة أرض: القطعة 11667 في الصجعة مسجلة لمشروعين (72274 و 75166).');
  }
  return notes.length > 0 ? notes.join(' | ') : undefined;
}

function estimateBudgetAndArea(row: RawRegistryRow, projectType: ProjectType) {
  const d = row.description;
  let plotSqM = 720;
  let buaRatio = 0.55;
  let budget = 850000;

  if (d.includes('15) محلات') || d.includes('(15) محلات')) {
    plotSqM = 2800;
    buaRatio = 0.65;
    budget = 3450000;
  } else if (d.includes('أول + ثاني') || d.includes('أرضي + أول + خدمات')) {
    plotSqM = 920;
    buaRatio = 0.72;
    budget = 2650000;
  } else if (d.includes('فيلا أرضي + أول') || d.includes('أرضي + أول')) {
    plotSqM = 800;
    buaRatio = 0.62;
    budget = 1950000;
  } else if (d.includes('شبرة') || d.includes('مظلة مغلقة')) {
    plotSqM = 1600;
    buaRatio = 0.6;
    budget = 1650000;
  } else if (projectType === 'commercial_tower') {
    plotSqM = 1100;
    buaRatio = 0.6;
    budget = 1480000;
  } else if (projectType === 'institutional') {
    plotSqM = 950;
    buaRatio = 0.35;
    budget = 620000;
  } else if (d.includes('فيلا') || d.includes('وحدة سكنية')) {
    plotSqM = 750;
    buaRatio = 0.48;
    budget = 1280000;
  } else if (d.includes('إضافة') || d.includes('ملحق') || d.includes('مجلس')) {
    plotSqM = 600;
    buaRatio = 0.25;
    budget = 420000;
  } else if (d.includes('غرفة حارس')) {
    plotSqM = 500;
    buaRatio = 0.15;
    budget = 195000;
  }

  const plotAreaSqFt = Math.round(plotSqM * 10.7639);
  const builtUpAreaSqFt = Math.round(plotAreaSqFt * buaRatio);
  const widthM = Math.round(Math.sqrt(plotSqM * 0.85));
  const depthM = Math.max(15, Math.round(plotSqM / widthM));

  return { plotSqM, plotAreaSqFt, builtUpAreaSqFt, budget, widthM, depthM };
}

function estimateProgress(status: ProjectStatus, serialNo: number) {
  if (status === 'completed') return { actual: 100, planned: 100, invoicedPct: 1.0, paidPct: 0.95 };
  if (status === 'under_construction') {
    const actual = 38 + ((serialNo * 11) % 45);
    return { actual, planned: Math.min(95, actual + 2), invoicedPct: actual / 100, paidPct: (actual * 0.88) / 100 };
  }
  if (status === 'suspended') {
    const actual = 20 + ((serialNo * 7) % 35);
    return { actual, planned: actual + 18, invoicedPct: actual / 100, paidPct: (actual * 0.75) / 100 };
  }
  // permitting / مبدئي / تغير
  const actual = 5 + ((serialNo * 3) % 15);
  return { actual, planned: actual + 5, invoicedPct: 0.15, paidPct: 0.15 };
}

function inferPermitYearDate(permitNumber: string): string {
  const parts = permitNumber.split('/');
  const year = parts[1] && parts[1].length === 4 ? parts[1] : '2026';
  const num = Number.parseInt(parts[0], 10) || 1;
  const month = String(((num - 1) % 12) + 1).padStart(2, '0');
  const day = String(((num * 3) % 27) + 1).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addTwoYears(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  return `${Number(y) + 2}-${m}-${d}`;
}

export const SEED_PROJECTS: Project[] = RAW_REGISTRY_ROWS.map((row) => {
  const safeNumId = row.projectNumber.replace(/[^a-zA-Z0-9]+/g, '-');
  const id = `shj-${String(row.serialNo).padStart(2, '0')}-${safeNumId}`;
  const projectType = inferProjectType(row);
  const status = mapMunicipalStatus(row.municipalStatus);
  const coords = getCoordinatesForArea(row.area, row.serialNo);
  const contractorLic = getContractorLicense(row.contractor);
  const { plotSqM, plotAreaSqFt, builtUpAreaSqFt, budget, widthM, depthM } =
    estimateBudgetAndArea(row, projectType);
  const prog = estimateProgress(status, row.serialNo);
  const permitDate = inferPermitYearDate(row.permitNumber);
  const permitExpiryDate = addTwoYears(permitDate);
  const invoicedAmount = Math.round(budget * prog.invoicedPct);
  const paidAmount = Math.round(budget * prog.paidPct);
  const registryNotes = getAdminNotesForRow(row.projectNumber);

  const subProgress = status === 'completed' ? 100 : status === 'permitting' ? 40 : 100;
  const superProgress =
    status === 'completed' ? 100 : status === 'permitting' ? 0 : Math.min(100, prog.actual + 10);
  const finishProgress =
    status === 'completed' ? 100 : prog.actual > 60 ? prog.actual - 45 : 0;

  return {
    id,
    ownerId: 'local-demo-user',
    serialNo: row.serialNo,
    projectNumber: row.projectNumber,
    code: `SHJ-${safeNumId}`,
    name: `${row.description} — ${row.area}`,
    nameEn: row.descriptionEn,
    category: row.regionGroup,
    regionGroup: row.regionGroup,
    projectType,
    status,
    municipalStatusLabel: row.municipalStatus,
    ownerName: `مالك القطعة ${row.plotNumber} — ${row.area}`,
    ownerPhone: '+971 6 516 0000',
    ownerEmail: `plot.${row.plotNumber.replace(/[^a-zA-Z0-9]/g, '')}@sharjah.ae`,
    ownerNationalId: `SHJ-PLT-${row.plotNumber}`,
    consultantOffice: row.consultant,
    consultantEngineer: row.consultant === 'الاستشاري غير محدد' ? 'نموذج معتمد (التخطيط والمساحة)' : row.consultant,
    consultantPhone: '+971 6 554 0000',
    consultantLicenseNo: `SHJ-CON-${row.serialNo.toString().padStart(3, '0')}`,
    residentEngineer: row.engineer,
    engineerCardNo: row.cardNo,
    contractorBranch: row.contractor,
    contractorLicenseNo: contractorLic,
    permitNumber: row.permitNumber,
    permitDate,
    permitExpiryDate,
    licensingAuthority: 'بلدية مدينة الشارقة — إدارة الهندسة',
    ...(registryNotes ? { registryNotes } : {}),
    approvedBudget: budget,
    invoicedAmount,
    paidAmount,
    retentionPercentage: 10,
    actualProgress: prog.actual,
    plannedProgress: prog.planned,
    phases: [
      {
        id: `${id}-ph1`,
        name: 'التراخيص وتثبيت العلائم والحفر',
        nameEn: 'Permitting, Demarcation & Excavation',
        weightPercentage: 25,
        progressPercentage: subProgress,
        startDate: permitDate,
        endDate: permitDate,
        status: subProgress === 100 ? 'completed' : 'in_progress',
      },
      {
        id: `${id}-ph2`,
        name: 'الهيكل الإنشائي والخرسانة المسلحة',
        nameEn: 'Structural Frame & RC Works',
        weightPercentage: 45,
        progressPercentage: superProgress,
        startDate: permitDate,
        endDate: permitExpiryDate,
        status:
          superProgress === 100
            ? 'completed'
            : status === 'suspended'
              ? 'delayed'
              : superProgress > 0
                ? 'in_progress'
                : 'not_started',
      },
      {
        id: `${id}-ph3`,
        name: 'الأعمال الكهروميكانيكية والتشطيبات والتسليم',
        nameEn: 'MEP, Finishes & Municipal Handover',
        weightPercentage: 30,
        progressPercentage: finishProgress,
        startDate: permitDate,
        endDate: permitExpiryDate,
        status: finishProgress === 100 ? 'completed' : finishProgress > 0 ? 'in_progress' : 'not_started',
      },
    ],
    paymentMilestones: [
      {
        id: `${id}-pm1`,
        title: 'دفعة الترسية واعتماد إجازة البناء',
        titleEn: 'Mobilization & Permit Approval Payment',
        amountAED: Math.round(budget * 0.15),
        dueDate: permitDate,
        status: 'paid',
        invoiceNumber: `INV-${row.projectNumber.split(' ')[0]}-01`,
      },
      {
        id: `${id}-pm2`,
        title: 'مستخلص الأعمال الإنشائية الجارية',
        titleEn: 'Structural Progress Certified Claim',
        amountAED: Math.round(budget * 0.4),
        dueDate: permitExpiryDate,
        status:
          status === 'completed'
            ? 'paid'
            : status === 'under_construction'
              ? 'invoiced'
              : 'pending',
        invoiceNumber: `INV-${row.projectNumber.split(' ')[0]}-02`,
      },
    ],
    documents: [
      {
        id: `${id}-doc-registry`,
        name: `السجل الموحد لمشاريع بلدية الشارقة — مشروع ${row.projectNumber}.pdf`,
        category: 'permit',
        mimeType: 'application/pdf',
        sizeBytes: 648000,
        uploadedAt: permitDate,
        localDataUrl: REGISTRY_PDF_URL,
      },
    ],
    gisData: {
      plotNumber: row.plotNumber,
      basinNumber: row.area.split('/')[0].trim(),
      sectorName: row.area,
      emirate: 'الشارقة / Sharjah',
      latitude: Number(coords.lat.toFixed(4)),
      longitude: Number(coords.lon.toFixed(4)),
      plotAreaSqFt,
      plotAreaSqM: plotSqM,
      builtUpAreaSqFt,
      zoning:
        projectType === 'warehouse' || row.area.includes('صناعية')
          ? 'IND — صناعي / مكاتب معتمدة'
          : projectType === 'commercial_tower'
            ? 'COM — تجاري استثماري'
            : 'R1 — سكني خاص',
      setbacks:
        row.area.includes('الصجعة') || row.area.includes('صناعية')
          ? { front: 6.0, rear: 3.0, sideLeft: 2.0, sideRight: 2.0 }
          : { front: 5.0, rear: 3.0, sideLeft: 2.5, sideRight: 2.5 },
      boundaryPoints: [
        { x: 0, y: 0, label: 'P1 (SW)' },
        { x: widthM, y: 0, label: 'P2 (SE)' },
        { x: widthM, y: depthM, label: 'P3 (NE)' },
        { x: 0, y: depthM, label: 'P4 (NW)' },
      ],
    },
    bimElements: [],
    bimCalibration: {
      isCalibrated: true,
      scaleRatioLabel: '1:100',
      referenceLengthM: 10,
      measuredUnits: 400,
      calibratedAt: permitDate,
      calibratedBy: row.engineer,
      boqUnlocked: true,
    },
    takeoffSheets: SHARJAH_VILLA_SHEETS,
    takeoffMeasurements: DEFAULT_TAKEOFF_MEASUREMENTS,
  };
});

function mapTxStatus(municipalStatus: string): TransactionStatus {
  if (municipalStatus === 'موقوف') return 'action_required';
  if (municipalStatus === 'مبدئي') return 'in_review';
  if (municipalStatus.includes('تغير')) return 'pending_inspection';
  return 'approved';
}

export const SEED_TRANSACTIONS: GovernmentTransaction[] = RAW_REGISTRY_ROWS.map((row) => {
  const proj = SEED_PROJECTS.find((p) => p.serialNo === row.serialNo)!;
  const txStatus = mapTxStatus(row.municipalStatus);
  const adminNote = getAdminNotesForRow(row.projectNumber);
  return {
    id: `tx-shj-${String(row.serialNo).padStart(2, '0')}`,
    ownerId: 'local-demo-user',
    projectId: proj.id,
    authority:
      row.consultant === 'الاستشاري غير محدد' ? 'planning_survey' : 'sharjah_municipality',
    transactionNumber: `${row.projectNumber} / ${row.permitNumber}`,
    serviceName: `${row.description} — قطعة ${row.plotNumber} (${row.area})`,
    status: txStatus,
    reviewEngineer: `${row.engineer} (بطاقة ${row.cardNo})`,
    officialPortalUrl: 'https://portal.shjmun.gov.ae',
    submissionDate: proj.permitDate,
    notes: adminNote || `الحالة في سجل البلدية: ${row.municipalStatus} — المقاول: ${row.contractor}`,
  };
});
