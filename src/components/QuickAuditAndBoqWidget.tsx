import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Download,
  ExternalLink,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { UAE_RATE_LIBRARY } from '../data/rateLibrary';
import { formatAED } from '../i18n/translations';
import {
  type AuditRecordFilter,
  auditProjectsPortfolio,
  calculateParametricBoq,
  computeAuditFilterCounts,
  exportBoqToCsv,
  filterAuditRecords,
  type FoundationSystem,
} from '../lib/portfolioTools';
import type {
  Language,
  Project,
  RateLibraryItem,
  WorkspaceRoute,
} from '../types/bunyan';

export type QuickAuditBoqTab = 'auditor' | 'boq';

interface QuickAuditAndBoqWidgetProps {
  lang: Language;
  projects: Project[];
  activeProject?: Project;
  rateLibrary?: RateLibraryItem[];
  activeTab?: QuickAuditBoqTab;
  onTabChange?: (tab: QuickAuditBoqTab) => void;
  onSelectProject?: (id: string) => void;
  onNavigate?: (route: WorkspaceRoute) => void;
  onNotify?: (msg: string) => void;
}

function fmtNum(val: number, decimals = 0): string {
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export const QuickAuditAndBoqWidget: React.FC<QuickAuditAndBoqWidgetProps> = ({
  lang,
  projects,
  activeProject,
  rateLibrary = UAE_RATE_LIBRARY,
  activeTab: controlledTab,
  onTabChange,
  onSelectProject,
  onNavigate,
  onNotify,
}) => {
  const isAr = lang === 'ar';
  const [internalTab, setInternalTab] = useState<QuickAuditBoqTab>('auditor');
  const activeTab = controlledTab ?? internalTab;

  const setTab = (next: QuickAuditBoqTab) => {
    if (onTabChange) {
      onTabChange(next);
    } else {
      setInternalTab(next);
    }
  };

  /* ---------------- 1. Auto Data Auditor State ---------------- */
  const [auditFilter, setAuditFilter] = useState<AuditRecordFilter>('all');

  const auditReport = useMemo(() => auditProjectsPortfolio(projects), [projects]);
  const counts = useMemo(() => computeAuditFilterCounts(auditReport), [auditReport]);
  const filteredRecords = useMemo(
    () => filterAuditRecords(auditReport.records, auditFilter),
    [auditReport.records, auditFilter]
  );

  /* ---------------- 2. Quick Parametric BOQ State ---------------- */
  const defaultBuaSqM = useMemo(
    () =>
      Math.max(
        120,
        Math.round((activeProject?.gisData?.builtUpAreaSqFt || 3200) / 10.7639)
      ),
    [activeProject?.gisData?.builtUpAreaSqFt]
  );

  const [buaSqM, setBuaSqM] = useState<number>(defaultBuaSqM);
  const [floors, setFloors] = useState<number>(2);
  const [fenceLengthM, setFenceLengthM] = useState<number>(110);
  const [foundationType, setFoundationType] = useState<FoundationSystem>('isolated');
  const [includeVat, setIncludeVat] = useState<boolean>(true);

  useEffect(() => {
    setBuaSqM(defaultBuaSqM);
  }, [activeProject?.id, defaultBuaSqM]);

  const boqResult = useMemo(
    () =>
      calculateParametricBoq(
        {
          builtUpAreaSqM: buaSqM,
          floors,
          fenceLengthM,
          foundationType,
          includeVat,
        },
        rateLibrary
      ),
    [buaSqM, floors, fenceLengthM, foundationType, includeVat, rateLibrary]
  );

  const handleExportCsv = () => {
    const csv = exportBoqToCsv(boqResult);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `al-bunyan-quick-boq-${activeProject?.projectNumber || activeProject?.code || 'estimate'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.(
      isAr
        ? 'تم تصدير جدول الكميات التقديري (CSV) محلياً.'
        : 'Parametric BOQ table exported as CSV.'
    );
  };

  const handlePrintBoq = () => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    document.body.setAttribute('data-print-boq', 'manager');
    const cleanup = () => {
      document.body.removeAttribute('data-print-boq');
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    window.print();
    window.setTimeout(cleanup, 1500);
  };

  const filterButtons: Array<{
    key: AuditRecordFilter;
    labelAr: string;
    labelEn: string;
    count: number;
  }> = [
    { key: 'all', labelAr: 'الكل', labelEn: 'All', count: counts.all },
    { key: 'complete', labelAr: 'مكتملة', labelEn: 'Complete', count: counts.complete },
    {
      key: 'missing_permit',
      labelAr: 'ينقصها رخصة بناء',
      labelEn: 'No Permit',
      count: counts.missingPermit,
    },
    {
      key: 'missing_location',
      labelAr: 'ينقصها البلدية/المنطقة',
      labelEn: 'No Municipality/Area',
      count: counts.missingLocation,
    },
    {
      key: 'zero_budget',
      labelAr: 'بدون قيمة مالية',
      labelEn: '0 AED Budget',
      count: counts.zeroBudget,
    },
  ];

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-3 font-arabic-engine">
      {/* Header & Mode Switcher (hidden when printing BOQ) */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2 min-w-0">
          {activeTab === 'auditor' ? (
            <ShieldCheck className="w-4 h-4 text-[#38BDF8] shrink-0" />
          ) : (
            <Calculator className="w-4 h-4 text-[#F59E0B] shrink-0" />
          )}
          <h3 className="text-xs sm:text-sm font-bold text-white truncate">
            {isAr
              ? 'مدقق البيانات التلقائي وحاسبة الكميات السريعة (100% محلي)'
              : 'Auto Data Auditor & Parametric BOQ Calculator (100% Local)'}
          </h3>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#040914] border border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setTab('auditor')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'auditor'
                ? 'bg-slate-800 text-[#38BDF8]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'مدقق البيانات' : 'Data Auditor'}</span>
            {counts.incomplete > 0 && (
              <span className="font-mono text-[11px] text-[#F59E0B] tabular-nums">
                ({counts.incomplete})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('boq')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'boq'
                ? 'bg-slate-800 text-[#F59E0B]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Calculator className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'حاسبة الكميات السريعة' : 'Parametric BOQ'}</span>
          </button>
        </div>
      </div>

      {/* ====================================================================
       * PANEL 1: AUTO DATA AUDITOR
       * ================================================================== */}
      {activeTab === 'auditor' && (
        <div className="space-y-3 no-print">
          {/* 4 Instant Summary Tiles (Clickable 1-Click Filters) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-slate-800 rounded-xl border border-slate-800 bg-[#040914] overflow-hidden">
            <button
              type="button"
              onClick={() => setAuditFilter('complete')}
              className={`px-3.5 py-2.5 text-start transition-colors hover:bg-slate-900/70 ${
                auditFilter === 'complete' ? 'bg-emerald-950/35' : ''
              }`}
            >
              <div className="text-[11px] text-slate-400">
                {isAr ? 'مشاريع مكتملة البيانات' : 'Complete Projects'}
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <span className="text-lg font-bold font-mono text-emerald-400 tabular-nums">
                  {counts.complete}
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  / {counts.all}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setAuditFilter('missing_permit')}
              className={`px-3.5 py-2.5 text-start transition-colors hover:bg-slate-900/70 ${
                auditFilter === 'missing_permit' ? 'bg-rose-950/35' : ''
              }`}
            >
              <div className="text-[11px] text-slate-400">
                {isAr ? 'ينقصها رقم رخصة البناء' : 'Missing Permit No.'}
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <span
                  className={`text-lg font-bold font-mono tabular-nums ${
                    counts.missingPermit > 0 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {counts.missingPermit}
                </span>
                <span className="text-[11px] text-slate-500">
                  {isAr ? 'فلترة' : 'Filter'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setAuditFilter('missing_location')}
              className={`px-3.5 py-2.5 text-start transition-colors hover:bg-slate-900/70 ${
                auditFilter === 'missing_location' ? 'bg-amber-950/35' : ''
              }`}
            >
              <div className="text-[11px] text-slate-400">
                {isAr ? 'ينقصها البلدية / المنطقة' : 'Missing Municipality / Area'}
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <span
                  className={`text-lg font-bold font-mono tabular-nums ${
                    counts.missingLocation > 0 ? 'text-[#F59E0B]' : 'text-emerald-400'
                  }`}
                >
                  {counts.missingLocation}
                </span>
                <span className="text-[11px] text-slate-500">
                  {isAr ? 'فلترة' : 'Filter'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setAuditFilter('zero_budget')}
              className={`px-3.5 py-2.5 text-start transition-colors hover:bg-slate-900/70 ${
                auditFilter === 'zero_budget' ? 'bg-rose-950/35' : ''
              }`}
            >
              <div className="text-[11px] text-slate-400">
                {isAr ? 'ينقصها القيمة المالية (0 د.إ)' : 'Missing Budget (0 AED)'}
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <span
                  className={`text-lg font-bold font-mono tabular-nums ${
                    counts.zeroBudget > 0 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {counts.zeroBudget}
                </span>
                <span className="text-[11px] text-slate-500">
                  {isAr ? 'فلترة' : 'Filter'}
                </span>
              </div>
            </button>
          </div>

          {/* 1-Click Filter Buttons Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {filterButtons.map((btn) => (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => setAuditFilter(btn.key)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    auditFilter === btn.key
                      ? 'bg-[#38BDF8] border-[#38BDF8] text-[#040914]'
                      : 'bg-[#0B1730] border-slate-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {isAr ? btn.labelAr : btn.labelEn} ({btn.count})
                </button>
              ))}
            </div>

            <div className="text-[11px] text-slate-400 tabular-nums">
              {isAr ? 'متوسط جاهزية المحفظة:' : 'Avg Health:'}{' '}
              <span className="font-mono font-bold text-[#38BDF8]">
                {auditReport.avgHealthScorePct}%
              </span>
            </div>
          </div>

          {/* Filtered Audit Results Table */}
          <div className="rounded-xl border border-slate-800 bg-[#040914] overflow-hidden">
            {filteredRecords.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  {isAr
                    ? 'لا توجد مشاريع مطابقة لهذا الفلتر — البيانات في هذه الفئة مكتملة.'
                    : 'No projects match this filter — all clear in this category.'}
                </span>
              </div>
            ) : (
              <div className="overflow-x-auto max-h-60 overflow-y-auto">
                <table className="w-full text-xs text-start">
                  <thead className="bg-[#071022] text-slate-400 sticky top-0 z-10 border-b border-slate-800">
                    <tr>
                      <th className="px-3.5 py-2.5 text-start whitespace-nowrap">
                        {isAr ? 'المشروع' : 'Project'}
                      </th>
                      <th className="px-3.5 py-2.5 text-start whitespace-nowrap">
                        {isAr ? 'البلدية والمنطقة' : 'Municipality & Area'}
                      </th>
                      <th className="px-3.5 py-2.5 text-start whitespace-nowrap">
                        {isAr ? 'القيمة المالية' : 'Budget'}
                      </th>
                      <th className="px-3.5 py-2.5 text-start">
                        {isAr ? 'حالة الاكتمال / النواقص' : 'Status / Gaps'}
                      </th>
                      <th className="px-3.5 py-2.5 text-end whitespace-nowrap">
                        {isAr ? 'عرض' : 'Open'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 tabular-nums">
                    {filteredRecords.map((rec) => {
                      const criticalGap = rec.gaps.find((g) => g.severity === 'critical');
                      return (
                        <tr
                          key={rec.projectId}
                          className="hover:bg-slate-900/50 transition-colors"
                        >
                          <td className="px-3.5 py-2.5 min-w-[180px]">
                            <div className="font-semibold text-white truncate max-w-[240px]">
                              {rec.projectNumber} · {isAr ? rec.name : rec.nameEn}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {isAr ? 'الجاهزية:' : 'Health:'}{' '}
                              <span
                                className={
                                  rec.healthScorePct === 100
                                    ? 'text-emerald-400 font-mono'
                                    : rec.healthScorePct >= 80
                                      ? 'text-[#F59E0B] font-mono'
                                      : 'text-rose-400 font-mono'
                                }
                              >
                                {rec.healthScorePct}%
                              </span>
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap text-slate-300">
                            <div>
                              {rec.municipality
                                ? rec.municipality.nameAr
                                : isAr
                                  ? 'بلدية غير محددة'
                                  : 'No Municipality'}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {rec.district
                                ? rec.district.nameAr
                                : isAr
                                  ? 'منطقة غير مصنفة'
                                  : 'Unmapped Area'}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap font-mono">
                            <span
                              className={
                                rec.approvedBudgetAED <= 0
                                  ? 'text-rose-400 font-bold'
                                  : 'text-slate-200'
                              }
                            >
                              {formatAED(rec.approvedBudgetAED, lang)}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 min-w-[200px]">
                            {rec.gaps.length === 0 ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>{isAr ? 'مكتمل' : 'Complete'}</span>
                              </span>
                            ) : (
                              <div className="flex items-start gap-1.5 text-[11px]">
                                <AlertTriangle
                                  className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                    criticalGap ? 'text-rose-400' : 'text-[#F59E0B]'
                                  }`}
                                />
                                <span className="text-slate-300">
                                  {rec.gaps
                                    .map((g) => (isAr ? g.labelAr : g.labelEn))
                                    .join(' · ')}
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-end whitespace-nowrap">
                            {onSelectProject && (
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectProject(rec.projectId);
                                  onNavigate?.('projects');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 hover:border-[#38BDF8] text-[11px] font-semibold text-[#38BDF8] whitespace-nowrap transition-colors"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>{isAr ? 'استكمال' : 'Fix'}</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
       * PANEL 2: PARAMETRIC QUICK BOQ CALCULATOR + PRINTABLE TABLE
       * ================================================================== */}
      {activeTab === 'boq' && (
        <div className="space-y-3">
          {/* Interactive Inputs + Export/Print Toolbar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end no-print">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                {isAr ? 'مساحة البناء (م²)' : 'Built-Up Area (m²)'}
              </label>
              <input
                type="number"
                min={20}
                value={buaSqM}
                onChange={(e) =>
                  setBuaSqM(Math.max(20, Number(e.target.value) || 20))
                }
                aria-label={isAr ? 'مساحة البناء (م²)' : 'Built-Up Area (m²)'}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-700 bg-[#040914] text-xs font-mono text-white tabular-nums focus:outline-none focus:border-[#38BDF8]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                {isAr ? 'عدد الأدوار' : 'Floors'}
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={floors}
                onChange={(e) =>
                  setFloors(
                    Math.max(1, Math.min(12, Math.round(Number(e.target.value) || 1)))
                  )
                }
                aria-label={isAr ? 'عدد الأدوار' : 'Floors'}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-700 bg-[#040914] text-xs font-mono text-white tabular-nums focus:outline-none focus:border-[#38BDF8]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                {isAr ? 'طول السور (م.ط)' : 'Fence Length (m)'}
              </label>
              <input
                type="number"
                min={0}
                value={fenceLengthM}
                onChange={(e) =>
                  setFenceLengthM(Math.max(0, Number(e.target.value) || 0))
                }
                aria-label={isAr ? 'طول السور (م.ط)' : 'Fence Length (m)'}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-700 bg-[#040914] text-xs font-mono text-white tabular-nums focus:outline-none focus:border-[#38BDF8]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                {isAr ? 'نظام الأساسات' : 'Foundation'}
              </label>
              <select
                value={foundationType}
                onChange={(e) =>
                  setFoundationType(e.target.value as FoundationSystem)
                }
                aria-label={isAr ? 'نظام الأساسات' : 'Foundation'}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-700 bg-[#040914] text-xs text-white focus:outline-none focus:border-[#38BDF8]"
              >
                <option value="isolated">
                  {isAr ? 'قواعد منفصلة' : 'Isolated Footings'}
                </option>
                <option value="raft">
                  {isAr ? 'لبشة مسلحة' : 'Raft Foundation'}
                </option>
                <option value="strip">
                  {isAr ? 'أساسات شريطية' : 'Strip Footings'}
                </option>
              </select>
            </div>

            <div className="col-span-2 sm:col-span-1 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 hover:border-[#38BDF8] text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>{isAr ? 'تصدير CSV' : 'Export'}</span>
              </button>
              <button
                type="button"
                onClick={handlePrintBoq}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F59E0B] text-[#040914] text-xs font-bold hover:brightness-110 whitespace-nowrap shrink-0 transition-all"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{isAr ? 'طباعة' : 'Print'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 no-print">
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={includeVat}
                onChange={(e) => setIncludeVat(e.target.checked)}
                className="rounded border-slate-600"
              />
              <span>
                {isAr
                  ? 'تضمين ضريبة القيمة المضافة 5% (UAE VAT)'
                  : 'Include 5% UAE VAT'}
              </span>
            </label>
            {activeProject && (
              <span>
                {isAr ? 'المرجع النشط:' : 'Active Ref:'}{' '}
                {activeProject.projectNumber || activeProject.code}
              </span>
            )}
          </div>

          {/* Printable BOQ Output Sheet */}
          <div className="boq-print-sheet--manager space-y-3">
            {/* Print-Only Header */}
            <div className="hidden print:block border-b border-slate-300 pb-3 mb-3 text-slate-900">
              <h2 className="text-lg font-bold">
                {isAr
                  ? 'تقرير حاسبة الكميات الهندسية السريعة — منصة البنيان'
                  : 'Al-Bunyan Parametric BOQ Estimate'}
              </h2>
              <p className="text-xs text-slate-600 mt-1 tabular-nums">
                {boqResult.sourceLabel}
                {activeProject
                  ? ` · ${activeProject.projectNumber || activeProject.code} — ${
                      isAr ? activeProject.name : activeProject.nameEn
                    }`
                  : ''}
              </p>
            </div>

            {/* 4 Key Structural Quantities & Grand Total Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-slate-800 print:divide-slate-300 rounded-xl border border-slate-800 print:border-slate-300 bg-[#040914] print:bg-white overflow-hidden tabular-nums">
              <div className="px-3.5 py-2.5">
                <div className="text-[11px] text-slate-400 print:text-slate-600">
                  {isAr ? 'الخرسانة المسلحة' : 'Reinforced Concrete'}
                </div>
                <div className="text-base font-bold font-mono text-[#38BDF8] print:text-slate-900 mt-0.5">
                  {fmtNum(boqResult.totals.concreteM3, 1)}{' '}
                  <span className="text-xs">{isAr ? 'م³' : 'm³'}</span>
                </div>
              </div>

              <div className="px-3.5 py-2.5">
                <div className="text-[11px] text-slate-400 print:text-slate-600">
                  {isAr ? 'حديد التسليح' : 'Reinforcing Steel'}
                </div>
                <div className="text-base font-bold font-mono text-[#F59E0B] print:text-slate-900 mt-0.5">
                  {fmtNum(boqResult.totals.rebarTons, 2)}{' '}
                  <span className="text-xs">{isAr ? 'طن' : 'ton'}</span>
                </div>
              </div>

              <div className="px-3.5 py-2.5">
                <div className="text-[11px] text-slate-400 print:text-slate-600">
                  {isAr ? 'الطابوق والمباني' : 'Masonry Blockwork'}
                </div>
                <div className="text-base font-bold font-mono text-emerald-400 print:text-slate-900 mt-0.5">
                  {fmtNum(boqResult.totals.blockworkM2, 0)}{' '}
                  <span className="text-xs">{isAr ? 'م²' : 'm²'}</span>
                </div>
              </div>

              <div className="px-3.5 py-2.5">
                <div className="text-[11px] text-slate-400 print:text-slate-600">
                  {isAr
                    ? 'التكلفة الإجمالية التقديرية'
                    : 'Estimated Total Cost'}
                </div>
                <div className="text-base font-bold font-mono text-white print:text-slate-900 mt-0.5">
                  {formatAED(boqResult.totals.grandTotalAED, lang)}
                </div>
              </div>
            </div>

            {/* Detailed BOQ Table */}
            <div className="rounded-xl border border-slate-800 print:border-slate-300 bg-[#040914] print:bg-white overflow-hidden">
              <div className="overflow-x-auto max-h-56 print:max-h-none overflow-y-auto">
                <table className="w-full text-xs text-start">
                  <thead className="bg-[#071022] print:bg-slate-100 text-slate-400 print:text-slate-700 sticky top-0 z-10 border-b border-slate-800 print:border-slate-300">
                    <tr>
                      <th className="px-3.5 py-2 text-start">
                        {isAr ? 'البند الهندسي' : 'BOQ Item'}
                      </th>
                      <th className="px-3.5 py-2 text-start">
                        {isAr ? 'الوحدة' : 'Unit'}
                      </th>
                      <th className="px-3.5 py-2 text-start">
                        {isAr ? 'الكمية' : 'Qty'}
                      </th>
                      <th className="px-3.5 py-2 text-start">
                        {isAr ? 'سعر الوحدة' : 'Rate'}
                      </th>
                      <th className="px-3.5 py-2 text-end">
                        {isAr ? 'الإجمالي (AED)' : 'Total (AED)'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 print:divide-slate-200 tabular-nums">
                    {boqResult.lines.map((line) => (
                      <tr key={line.id}>
                        <td className="px-3.5 py-2 font-medium text-slate-200 print:text-slate-900">
                          <div>{isAr ? line.itemNameAr : line.itemNameEn}</div>
                          <div className="text-[10px] text-slate-500">
                            {line.sourceNote}
                          </div>
                        </td>
                        <td className="px-3.5 py-2 font-mono text-slate-400 print:text-slate-700">
                          {line.unit}
                        </td>
                        <td className="px-3.5 py-2 font-mono font-bold text-[#38BDF8] print:text-slate-900">
                          {fmtNum(line.quantity, 2)}
                        </td>
                        <td className="px-3.5 py-2 font-mono text-slate-300 print:text-slate-700">
                          {fmtNum(line.unitRateAED)}
                        </td>
                        <td className="px-3.5 py-2 text-end font-mono font-bold text-white print:text-slate-900">
                          {fmtNum(line.totalAED, 2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[#071022] print:bg-slate-50 border-t border-slate-800 print:border-slate-300 font-mono tabular-nums text-xs">
                    <tr>
                      <td colSpan={4} className="px-3.5 py-2 text-slate-400 print:text-slate-700">
                        {isAr
                          ? `المجموع الفرعي (${fmtNum(boqResult.totals.subtotalAED, 2)}) + ضريبة 5% (${fmtNum(boqResult.totals.vatAED, 2)})`
                          : `Subtotal (${fmtNum(boqResult.totals.subtotalAED, 2)}) + 5% VAT (${fmtNum(boqResult.totals.vatAED, 2)})`}
                      </td>
                      <td className="px-3.5 py-2 text-end font-bold text-[#F59E0B] print:text-slate-900">
                        {formatAED(boqResult.totals.grandTotalAED, lang)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
