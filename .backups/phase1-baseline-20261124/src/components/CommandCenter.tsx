import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpLeft,
  ArrowUpRight,
  Box,
  Building,
  Building2,
  Calculator,
  Compass,
  Factory,
  Home,
  Landmark,
  Layers,
  Mail,
  MapPin,
  Phone,
  Play,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { REGION_GROUPS } from '../data/seedData';
import {
  formatAED,
  formatNum,
  PROJECT_STATUS_LABELS,
  PROJECT_TYPE_LABELS,
  TX_STATUS_LABELS,
} from '../i18n/translations';
import {
  GovernmentTransaction,
  Language,
  Project,
  ProjectType,
  RateLibraryItem,
} from '../types/bunyan';
import { generateParametricBimModel } from '../utils/BimModelGenerator';
import { computeTakeoffProjectSummary } from '../utils/takeoffCalculations';
import {
  DigitalTwinShowcaseVisual,
  HeroSkylineBimVisual,
  ProjectCardArchitecturalThumb,
} from './ArchitecturalHeroVisuals';

export type ActiveTab = 'command' | 'projects' | 'gis' | 'government' | 'bim' | 'takeoff';

interface CommandCenterProps {
  lang: Language;
  projects: Project[];
  activeProject: Project;
  transactions: GovernmentTransaction[];
  rateLibrary: RateLibraryItem[];
  onSelectProject: (id: string) => void;
  onNavigate: (tab: ActiveTab) => void;
}

export const CommandCenter: React.FC<CommandCenterProps> = ({
  lang,
  projects,
  activeProject,
  transactions,
  rateLibrary,
  onSelectProject,
  onNavigate,
}) => {
  const isAr = lang === 'ar';
  const [tableSearch, setTableSearch] = useState('');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [selectedSectorType, setSelectedSectorType] = useState<'all' | ProjectType>('all');
  const [alertEmail, setAlertEmail] = useState('');
  const [alertSaved, setAlertSaved] = useState(false);

  const totalBudget = projects.reduce((s, p) => s + p.approvedBudget, 0);
  const totalInvoiced = projects.reduce((s, p) => s + p.invoicedAmount, 0);
  const totalPaid = projects.reduce((s, p) => s + p.paidAmount, 0);
  const avgActual =
    projects.length > 0
      ? projects.reduce((s, p) => s + p.actualProgress, 0) / projects.length
      : 0;

  const suspendedCount = projects.filter(
    (p) => p.status === 'suspended' || p.municipalStatusLabel === 'موقوف'
  ).length;
  const approvedTxCount = transactions.filter((t) => t.status === 'approved').length;

  const commercialCount = projects.filter((p) => p.projectType === 'commercial_tower').length;
  const villaCount = projects.filter((p) => p.projectType === 'villa').length;
  const institutionalCount = projects.filter((p) => p.projectType === 'institutional').length;
  const warehouseCount = projects.filter((p) => p.projectType === 'warehouse').length;

  const uniqueAreasCount = useMemo(
    () => new Set(projects.map((p) => p.gisData.sectorName)).size,
    [projects]
  );

  const activeBoq = computeTakeoffProjectSummary(
    activeProject.takeoffMeasurements || [],
    rateLibrary,
    8,
    10,
    5
  );

  const activeBimElements = useMemo(
    () =>
      activeProject.bimElements?.length
        ? activeProject.bimElements
        : generateParametricBimModel(activeProject, rateLibrary),
    [activeProject, rateLibrary]
  );

  const bimTotalAED = activeBimElements.reduce((s, el) => s + el.estimatedCost, 0);

  const visibleProjects = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return projects.filter((p) => {
      if (selectedRegion !== 'all' && p.regionGroup !== selectedRegion) return false;
      if (selectedSectorType !== 'all' && p.projectType !== selectedSectorType) return false;
      if (!q) return true;
      return (
        (p.projectNumber || '').toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.permitNumber.toLowerCase().includes(q) ||
        p.gisData.plotNumber.toLowerCase().includes(q) ||
        p.gisData.sectorName.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.residentEngineer.toLowerCase().includes(q)
      );
    });
  }, [projects, tableSearch, selectedRegion, selectedSectorType]);

  // 3 Highlighted Registry Projects for Spotlight Cards
  const spotlightProjects = useMemo(() => {
    const pJoint = projects.find((p) => p.projectNumber?.includes('74659')) || projects[0];
    const pKalba = projects.find((p) => p.projectNumber === '67891') || projects[1] || projects[0];
    const pDhaid = projects.find((p) => p.projectNumber === '67041') || projects[2] || projects[0];
    return [
      { project: pJoint, variant: 'madam' as const },
      { project: pKalba, variant: 'kalba' as const },
      { project: pDhaid, variant: 'dhaid' as const },
    ].filter((item) => Boolean(item.project));
  }, [projects]);

  const handleAlertSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertEmail.trim()) return;
    setAlertSaved(true);
    setAlertEmail('');
  };

  const ArrowIcon = isAr ? ArrowUpLeft : ArrowUpRight;

  return (
    <div className="space-y-10">
      {/* BAND 1: Architectural Hero Split + Bottom 4-Column KPI Bar */}
      <section className="relative rounded-2xl overflow-hidden bg-white dark:bg-[#081020] border border-slate-200 dark:border-white/10">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Editorial Copy & Primary CTAs (5 columns) */}
          <div className="lg:col-span-5 p-7 sm:p-10 flex flex-col justify-between gap-8 bg-white dark:bg-gradient-to-b dark:from-[#091224] dark:to-[#070E1C]">
            <div className="space-y-6">
              <div className="text-xs font-medium text-amber-600 dark:text-[#E5C158]">
                {isAr
                  ? 'منصة بنيان الهندسية · بلدية مدينة الشارقة'
                  : 'Bunyan Core Engineering · Sharjah Municipality'}
              </div>

              <div className="flex items-stretch gap-4">
                <span
                  className="w-0.5 shrink-0 bg-gradient-to-b from-[#E5C158] via-[#D4AF37] to-transparent"
                  aria-hidden="true"
                />
                <h1 className="font-display text-3xl sm:text-4xl xl:text-[42px] font-bold leading-[1.22] tracking-tight text-slate-900 dark:text-white text-balance">
                  {isAr ? (
                    <>
                      نبني اليوم...
                      <span className="block text-amber-600 dark:text-[#E5C158]">
                        لنصنع غداً أفضل
                      </span>
                    </>
                  ) : (
                    <>
                      Building Today...
                      <span className="block text-amber-600 dark:text-[#E5C158]">
                        Shaping a Better Tomorrow
                      </span>
                    </>
                  )}
                </h1>
              </div>

              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-md">
                {isAr
                  ? 'حلول متكاملة في البناء والهندسة، وإدارة السجل الموحد لمشاريع الشارقة، ونمذجة 5D BIM وحصر الكميات والـ GIS بدقة تنفيذية مستدامة.'
                  : 'Integrated construction engineering, unified Sharjah Municipality registry management, 5D BIM, PDF quantity takeoff, and GIS compliance.'}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('projects')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-l from-[#E5C158] to-[#C29636] hover:brightness-110 text-slate-950 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap"
                >
                  <span>{isAr ? 'اكتشف السجل الموحد' : 'Explore Unified Registry'}</span>
                  <ArrowIcon className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('bim')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 dark:border-white/20 bg-slate-50 dark:bg-white/5 hover:border-[#D4AF37] text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 text-amber-600 dark:text-[#E5C158]" />
                  <span>{isAr ? 'استعراض 5D BIM' : 'Explore 5D BIM'}</span>
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
              <span className="font-mono text-amber-600 dark:text-[#E5C158] font-semibold">
                {activeProject.projectNumber || activeProject.code}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[240px]">
                {isAr ? activeProject.name : activeProject.nameEn}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{activeProject.permitNumber}</span>
            </div>
          </div>

          {/* Interactive 3D BIM Skyline Visual (7 columns) */}
          <div className="lg:col-span-7 p-3 sm:p-4 bg-slate-100 dark:bg-[#060B16]">
            <HeroSkylineBimVisual
              lang={lang}
              activeProject={activeProject}
              onOpenBim={() => onNavigate('bim')}
              onOpenTakeoff={() => onNavigate('takeoff')}
            />
          </div>
        </div>

        {/* 4-Column Full-Width Translucent KPI Bar (Below Hero Split) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-200 dark:divide-white/10 bg-slate-50/90 dark:bg-[#0B1426]/95 border-t border-slate-200 dark:border-white/10">
          <div className="p-5 flex flex-col justify-center">
            <div className="text-2xl sm:text-3xl font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {projects.length}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              {isAr ? 'مشروعاً هندسياً مسجلاً' : 'Registered Engineering Projects'}
            </div>
          </div>

          <div className="p-5 flex flex-col justify-center">
            <div className="text-2xl sm:text-3xl font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {uniqueAreasCount}+
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              {isAr ? 'منطقة وقطاعاً بالشارقة' : 'Sharjah Sectors & Districts'}
            </div>
          </div>

          <div className="p-5 flex flex-col justify-center">
            <div className="text-2xl sm:text-3xl font-mono font-bold text-amber-600 dark:text-[#E5C158] tabular-nums">
              {formatNum((approvedTxCount / Math.max(1, transactions.length)) * 100, 0)}%
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              {isAr
                ? `اعتماد المعاملات (${approvedTxCount}/${transactions.length})`
                : `Permit Compliance (${approvedTxCount}/${transactions.length})`}
            </div>
          </div>

          <div className="p-5 flex flex-col justify-center">
            <div className="text-xl sm:text-2xl font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {formatAED(totalBudget, lang)}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              {isAr
                ? `إجمالي المحفظة (${formatNum(avgActual, 1)}% إنجاز)`
                : `Total Portfolio (${formatNum(avgActual, 1)}% progress)`}
            </div>
          </div>
        </div>
      </section>

      {/* BAND 2: Sectors + Capabilities & Digital Twin Architectural Showcase */}
      <section className="space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white text-balance">
            {isAr ? (
              <>
                قطاعات نصنع فيها{' '}
                <span className="text-amber-600 dark:text-[#E5C158]">الأثر الهندسي</span>
              </>
            ) : (
              <>
                Engineering Sectors That{' '}
                <span className="text-amber-600 dark:text-[#E5C158]">Shape Reality</span>
              </>
            )}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {isAr
              ? 'تصفية تفاعلية لقطاعات السجل الموحد مرتبطة مباشرة بنموذج التوأم الرقمي وحصر الكميات'
              : 'Interactive sector filtering linked directly to your 5D BIM Digital Twin & Takeoff'}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch gap-6">
          {/* Right / Leading Column (in RTL): Innovation Narrative + 2x2 Sector Cards (5 cols) */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-6">
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0B1426] border border-slate-200 dark:border-white/10 space-y-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {isAr ? 'نبتكر اليوم... لنصنع المستقبل' : 'Innovating Today for Tomorrow'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {isAr
                  ? 'نعتمد على التوأم الرقمي وبيانات بلدية الشارقة لتقديم إدارة هندسية ومالية متكاملة لشركات المقاولات والاستشارات.'
                  : 'Powered by Digital Twin modeling and Sharjah Municipality data for precise engineering & cost control.'}
              </p>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('bim')}
                  className="w-full flex items-center justify-between p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-white/5 text-start transition-colors"
                >
                  <span className="flex items-center gap-3 text-xs font-medium text-slate-800 dark:text-slate-200">
                    <Box className="w-4 h-4 text-amber-600 dark:text-[#E5C158] shrink-0" />
                    <span>{isAr ? 'نمذجة رقمية متقدمة (5D BIM)' : 'Advanced 5D BIM Modeling'}</span>
                  </span>
                  <ArrowIcon className="w-3.5 h-3.5 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('takeoff')}
                  className="w-full flex items-center justify-between p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-white/5 text-start transition-colors"
                >
                  <span className="flex items-center gap-3 text-xs font-medium text-slate-800 dark:text-slate-200">
                    <Layers className="w-4 h-4 text-amber-600 dark:text-[#E5C158] shrink-0" />
                    <span>
                      {isAr
                        ? 'حصر الكميات الهندسي من المخططات (PDF)'
                        : 'Engineering PDF Quantity Takeoff'}
                    </span>
                  </span>
                  <ArrowIcon className="w-3.5 h-3.5 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('government')}
                  className="w-full flex items-center justify-between p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-white/5 text-start transition-colors"
                >
                  <span className="flex items-center gap-3 text-xs font-medium text-slate-800 dark:text-slate-200">
                    <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-[#E5C158] shrink-0" />
                    <span>
                      {isAr
                        ? `متابعة المعاملات وتنبيهات البطاقات (${suspendedCount} موقوف)`
                        : `Permit Compliance & Card Audits (${suspendedCount} suspended)`}
                    </span>
                  </span>
                  <ArrowIcon className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </div>
            </div>

            {/* 2x2 Outlined Gold Sector Filter Cards */}
            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  type: 'commercial_tower' as ProjectType,
                  icon: Building2,
                  titleAr: 'القطاع التجاري',
                  titleEn: 'Commercial Sector',
                  subAr: `${commercialCount} مشاريع · محلات ومكاتب`,
                  subEn: `${commercialCount} Projects · Retail & Offices`,
                },
                {
                  type: 'villa' as ProjectType,
                  icon: Home,
                  titleAr: 'القطاع السكني',
                  titleEn: 'Residential Sector',
                  subAr: `${villaCount} مشاريع · فلل وملاحق`,
                  subEn: `${villaCount} Projects · Villas & Annexes`,
                },
                {
                  type: 'institutional' as ProjectType,
                  icon: Building,
                  titleAr: 'الخدمات والمكاتب',
                  titleEn: 'Services & Offices',
                  subAr: `${institutionalCount} مشاريع · مكاتب معتمدة`,
                  subEn: `${institutionalCount} Projects · Admin Offices`,
                },
                {
                  type: 'warehouse' as ProjectType,
                  icon: Factory,
                  titleAr: 'القطاع الصناعي',
                  titleEn: 'Industrial Sector',
                  subAr: `${warehouseCount} مشاريع · شبر ومظلات`,
                  subEn: `${warehouseCount} Projects · Sheds & Shades`,
                },
              ].map((sec) => {
                const Icon = sec.icon;
                const active = selectedSectorType === sec.type;
                return (
                  <button
                    key={sec.type}
                    type="button"
                    onClick={() =>
                      setSelectedSectorType((prev) => (prev === sec.type ? 'all' : sec.type))
                    }
                    className={`p-4 rounded-xl border text-start transition-colors space-y-2 ${
                      active
                        ? 'bg-amber-500/10 dark:bg-[#D4AF37]/15 border-amber-500 dark:border-[#E5C158]'
                        : 'bg-white dark:bg-[#0B1426] border-slate-200 dark:border-white/10 hover:border-amber-500/50 dark:hover:border-[#D4AF37]/50'
                    }`}
                  >
                    <Icon className="w-5 h-5 text-amber-600 dark:text-[#E5C158]" />
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {isAr ? sec.titleAr : sec.titleEn}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {isAr ? sec.subAr : sec.subEn}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Left Column (in RTL): Digital Twin Showcase Stage (7 cols) */}
          <div className="lg:col-span-7">
            <DigitalTwinShowcaseVisual
              lang={lang}
              activeProject={activeProject}
              onOpenBim={() => onNavigate('bim')}
              onOpenGis={() => onNavigate('gis')}
              onOpenTakeoff={() => onNavigate('takeoff')}
            />
          </div>
        </div>
      </section>

      {/* BAND 3: Live 56-Project Registry Table & Active 5D BIM / Financial Command */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedRegion('all');
                setSelectedSectorType('all');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                selectedRegion === 'all' && selectedSectorType === 'all'
                  ? 'bg-amber-600 dark:bg-[#D4AF37] text-white dark:text-slate-950 border-transparent'
                  : 'bg-white dark:bg-[#0B1426] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10'
              }`}
            >
              {isAr ? `الكل (${projects.length})` : `All (${projects.length})`}
            </button>
            {REGION_GROUPS.map((rg) => {
              const cnt = projects.filter((p) => p.regionGroup === rg).length;
              const isSelected = selectedRegion === rg;
              return (
                <button
                  key={rg}
                  type="button"
                  onClick={() => setSelectedRegion((prev) => (prev === rg ? 'all' : rg))}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-amber-600 dark:bg-[#D4AF37] text-white dark:text-slate-950 border-transparent'
                      : 'bg-white dark:bg-[#0B1426] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-amber-500/50'
                  }`}
                >
                  {rg} ({cnt})
                </button>
              );
            })}
          </div>

          <div className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {suspendedCount}{' '}
              {isAr
                ? 'مشاريع موقوفة (مراجعة بطاقات المهندسين)'
                : 'suspended (card review required)'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-[#0B1426] border border-slate-200 dark:border-white/10 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {isAr
                  ? `السجل الموحد للمشاريع (${visibleProjects.length} / ${projects.length})`
                  : `Unified Projects Registry (${visibleProjects.length} / ${projects.length})`}
              </h2>
              <div className="flex items-center gap-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none" />
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder={isAr ? 'بحث رقم / قطعة / منطقة...' : 'Search no / plot / area...'}
                    className="ps-8 pe-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E1D] text-xs w-48"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('projects')}
                  className="text-xs font-medium text-amber-600 dark:text-[#E5C158] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <span>{isAr ? 'الجدول الكامل (11 عموداً)' : 'Full 11-Col Table'}</span>
                  <ArrowIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[360px]">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-white dark:bg-[#0B1426] z-10">
                  <tr className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 text-start font-medium">#</th>
                    <th className="py-2.5 text-start font-medium">
                      {isAr ? 'رقم المشروع' : 'Project #'}
                    </th>
                    <th className="py-2.5 text-start font-medium">{isAr ? 'المشروع' : 'Project'}</th>
                    <th className="py-2.5 text-start font-medium">{isAr ? 'الحالة' : 'Status'}</th>
                    <th className="py-2.5 text-end font-medium">{isAr ? 'الميزانية' : 'Budget'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {visibleProjects.map((p) => {
                    const isSelected = p.id === activeProject.id;
                    return (
                      <tr
                        key={p.id}
                        onClick={() => onSelectProject(p.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-amber-500/10 dark:bg-[#D4AF37]/15'
                            : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                        }`}
                      >
                        <td className="py-2.5 font-mono text-xs text-slate-400 tabular-nums">
                          {p.serialNo ?? '-'}
                        </td>
                        <td className="py-2.5 font-mono text-xs font-semibold text-amber-600 dark:text-[#E5C158] whitespace-nowrap tabular-nums">
                          {p.projectNumber || p.code}
                        </td>
                        <td className="py-2.5">
                          <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                            {isAr ? p.name : p.nameEn}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {p.permitNumber} · {isAr ? 'قطعة' : 'Plot'} {p.gisData.plotNumber} ·{' '}
                            {p.residentEngineer} ({p.engineerCardNo})
                          </div>
                        </td>
                        <td className="py-2.5 text-xs whitespace-nowrap">
                          <span
                            className={
                              p.municipalStatusLabel === 'موقوف'
                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                : p.municipalStatusLabel?.startsWith('قائم') ||
                                    p.municipalStatusLabel === 'منجز'
                                  ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                  : 'text-slate-600 dark:text-slate-300'
                            }
                          >
                            {p.municipalStatusLabel || PROJECT_STATUS_LABELS[p.status][lang]}
                          </span>
                        </td>
                        <td className="py-2.5 text-end font-mono text-xs text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                          {formatAED(p.approvedBudget, lang)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Active Project 5D BIM & Takeoff Summary Card */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#0B1426] border border-slate-200 dark:border-white/10 space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {isAr ? 'مؤشرات الحصر و 5D BIM' : 'Active 5D BIM & Takeoff'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {activeProject.projectNumber || activeProject.code} ·{' '}
                  {PROJECT_TYPE_LABELS[activeProject.projectType][lang]}
                </p>
              </div>

              <div className="space-y-2.5 text-xs sm:text-sm">
                <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-white/10">
                  <span className="text-slate-500 dark:text-slate-400">
                    {isAr ? 'إجازة البناء والقطعة' : 'Permit & Plot'}
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {activeProject.permitNumber} · {activeProject.gisData.plotNumber}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-white/10">
                  <span className="text-slate-500 dark:text-slate-400">
                    {isAr ? 'عناصر 3D BIM' : '3D BIM Elements'}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {activeBimElements.length}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-white/10">
                  <span className="text-slate-500 dark:text-slate-400">
                    {isAr ? 'تكلفة BIM المباشرة' : 'BIM Direct Cost'}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatAED(bimTotalAED, lang)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-white/10">
                  <span className="text-slate-500 dark:text-slate-400">
                    {isAr ? 'إجمالي BOQ (شامل 5% VAT)' : 'Takeoff BOQ (+5% VAT)'}
                  </span>
                  <span className="font-mono font-bold text-amber-600 dark:text-[#E5C158] tabular-nums">
                    {formatAED(activeBoq.grandTotalAED, lang)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-500 dark:text-slate-400">
                    {isAr ? 'المفوتر / المصروف' : 'Certified / Paid'}
                  </span>
                  <span className="font-mono text-xs text-slate-800 dark:text-slate-200 tabular-nums">
                    {formatAED(totalPaid, lang)} / {formatAED(totalInvoiced, lang)}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('gis')}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-slate-200 dark:border-white/15 hover:border-amber-500 dark:hover:border-[#E5C158] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
              >
                <Compass className="w-4 h-4 text-sky-500" />
                <span>{isAr ? 'حدود GIS' : 'GIS Plot'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('government')}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-slate-200 dark:border-white/15 hover:border-amber-500 dark:hover:border-[#E5C158] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
              >
                <Landmark className="w-4 h-4 text-emerald-500" />
                <span>{isAr ? 'المعاملات' : 'Gov Portal'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 4: Featured Registry Projects Showcase + Footer Contact Strip (matching mockup bottom band) */}
      <section className="rounded-2xl bg-white dark:bg-[#091224] border border-slate-200 dark:border-white/10 p-6 sm:p-8 space-y-8">
        {/* 3 Spotlight Sharjah Projects + Quick Gov Feed */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {spotlightProjects.map(({ project, variant }) => (
            <button
              key={project.id}
              type="button"
              onClick={() => {
                onSelectProject(project.id);
                onNavigate('projects');
              }}
              className="group relative rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 hover:border-amber-500 dark:hover:border-[#E5C158] text-start transition-colors bg-slate-900"
            >
              <ProjectCardArchitecturalThumb variant={variant} />
              <div className="p-4 bg-gradient-to-t from-[#060B16] via-[#081020] to-[#081020]/95 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    {project.gisData.sectorName} · {project.projectNumber}
                  </div>
                  <div className="text-xs text-slate-400 truncate mt-0.5">
                    {isAr ? project.name : project.nameEn}
                  </div>
                </div>
                <ArrowIcon className="w-4 h-4 text-[#E5C158] shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>
          ))}
        </div>

        {/* Latest Municipal Status Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          {transactions.slice(0, 3).map((tx) => (
            <button
              key={tx.id}
              type="button"
              onClick={() => onNavigate('government')}
              className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 hover:border-amber-500/50 text-start space-y-1.5 transition-colors"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                  {tx.transactionNumber}
                </span>
                <span
                  className={`font-medium ${
                    tx.status === 'approved'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : tx.status === 'action_required'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-600 dark:text-[#E5C158]'
                  }`}
                >
                  {TX_STATUS_LABELS[tx.status][lang]}
                </span>
              </div>
              <div className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-1">
                {tx.serviceName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {tx.reviewEngineer}
              </div>
            </button>
          ))}
        </div>

        {/* Footer Strip (Brand · Links · Contact & Registry Alerts) */}
        <footer className="pt-6 border-t border-slate-200 dark:border-white/10 grid grid-cols-1 md:grid-cols-12 gap-6 text-xs">
          <div className="md:col-span-4 space-y-2">
            <div className="font-display text-lg font-bold text-slate-900 dark:text-[#E5C158]">
              {isAr ? 'منصة بنيان' : 'Bunyan Core System'}
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed max-w-xs">
              {isAr
                ? 'نبني المستقبل.. نصنع الأثر. شريكك الهندسي المتكامل لإدارة مشاريع بلدية مدينة الشارقة ونمذجة 5D BIM.'
                : 'Integrated UAE engineering & 5D BIM command platform built for Sharjah Municipality standards.'}
            </p>
          </div>

          <div className="md:col-span-2 space-y-2">
            <div className="font-semibold text-slate-900 dark:text-white">
              {isAr ? 'الوحدات الهندسية' : 'Engineering Modules'}
            </div>
            <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
              <li>
                <button type="button" onClick={() => onNavigate('projects')} className="hover:text-amber-500">
                  {isAr ? 'السجل الموحد (56)' : 'Projects Registry'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('bim')} className="hover:text-amber-500">
                  {isAr ? 'نمذجة 5D BIM' : '5D BIM Engine'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('takeoff')} className="hover:text-amber-500">
                  {isAr ? 'حصر الكميات PDF' : 'PDF Takeoff & BOQ'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('gis')} className="hover:text-amber-500">
                  {isAr ? 'مستكشف GIS' : 'GIS Plot Explorer'}
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-2">
            <div className="font-semibold text-slate-900 dark:text-white">
              {isAr ? 'الجهات والشركات' : 'Authorities & Partners'}
            </div>
            <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
              <li>
                <button type="button" onClick={() => onNavigate('government')} className="hover:text-amber-500">
                  {isAr ? 'بلدية مدينة الشارقة' : 'Sharjah Municipality'}
                </button>
              </li>
              <li>{isAr ? 'بناء الابتكار (916335)' : 'Benaa Al Ibtikar (916335)'}</li>
              <li>{isAr ? 'واحة المدام (601364)' : 'Wahat Al Madam (601364)'}</li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <div className="font-semibold text-slate-900 dark:text-white">
              {isAr ? 'تواصل وتنبيهات السجل' : 'Contact & Registry Alerts'}
            </div>
            <div className="space-y-1 text-slate-600 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-[#E5C158] shrink-0" />
                <span>{isAr ? 'الشارقة، الإمارات العربية المتحدة' : 'Sharjah, United Arab Emirates'}</span>
              </div>
              <div className="flex items-center gap-2 font-mono">
                <Phone className="w-3.5 h-3.5 text-amber-600 dark:text-[#E5C158] shrink-0" />
                <span>+971 6 516 0000</span>
              </div>
              <div className="flex items-center gap-2 font-mono">
                <Mail className="w-3.5 h-3.5 text-amber-600 dark:text-[#E5C158] shrink-0" />
                <span>engineering@bunyan-sharjah.ae</span>
              </div>
            </div>

            <form onSubmit={handleAlertSubmit} className="flex items-center gap-2 pt-1">
              <input
                type="email"
                required
                value={alertEmail}
                onChange={(e) => {
                  setAlertEmail(e.target.value);
                  setAlertSaved(false);
                }}
                placeholder={isAr ? 'أدخل بريدك لتنبيهات الرخص...' : 'Email for permit alerts...'}
                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-xs"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-gradient-to-l from-[#E5C158] to-[#C29636] text-slate-950 font-semibold text-xs whitespace-nowrap"
              >
                {isAr ? 'إرسال' : 'Subscribe'}
              </button>
            </form>
            {alertSaved && (
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                {isAr
                  ? 'تم تسجيل البريد لتنبيهات إجازات البناء والبطاقات الهندسية.'
                  : 'Subscribed to Sharjah permit & card review alerts.'}
              </div>
            )}
          </div>
        </footer>
      </section>
    </div>
  );
};
