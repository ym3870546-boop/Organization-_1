import React, { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  BookOpen,
  Box,
  Calculator,
  Check,
  Eraser,
  FileSpreadsheet,
  Hand,
  Hash,
  Hexagon,
  Minus,
  MousePointer,
  PenTool,
  Printer,
  Ruler,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { CATEGORY_LABELS, formatAED, formatNum } from '../i18n/translations';
import {
  Language,
  Project,
  RateLibraryItem,
  Role,
  TakeoffCategory,
  TakeoffMeasurement,
  TakeoffTool,
} from '../types/bunyan';
import { computeTakeoffProjectSummary } from '../utils/takeoffCalculations';
import { exportTakeoffToExcel } from '../utils/TakeoffExportEngine';
import { ComprehensiveReportPrinter } from './ComprehensiveReportPrinter';
import { EngineeringPdfViewer } from './EngineeringPdfViewer';
import { PdfTakeoffBoqModal } from './PdfTakeoffBoqModal';
import { RateLibraryModal } from './RateLibraryModal';
import { PdfBoqExtractorPanel } from './takeoff/PdfBoqExtractorPanel';

interface TakeoffModuleProps {
  lang: Language;
  project: Project;
  rateLibrary: RateLibraryItem[];
  currentRole?: Role;
  onUpdateRateLibrary: (rates: RateLibraryItem[]) => void;
  onUpdateProject: (project: Project) => void;
}

const TOOL_BUTTONS: {
  id: TakeoffTool;
  labelAr: string;
  labelEn: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'select', labelAr: 'تحديد', labelEn: 'Select', icon: MousePointer },
  { id: 'pan', labelAr: 'تحريك', labelEn: 'Pan', icon: Hand },
  { id: 'calibrate', labelAr: 'معايرة', labelEn: 'Calibrate', icon: Ruler },
  { id: 'linear', labelAr: 'خطي م', labelEn: 'Linear', icon: Minus },
  { id: 'polyline', labelAr: 'متعدد م', labelEn: 'Polyline', icon: PenTool },
  { id: 'area', labelAr: 'مساحة', labelEn: 'Area', icon: Hexagon },
  { id: 'polygon', labelAr: 'مضلع', labelEn: 'Polygon', icon: Hexagon },
  { id: 'rectangle', labelAr: 'مستطيل', labelEn: 'Rect', icon: Square },
  { id: 'perimeter', labelAr: 'محيط', labelEn: 'Perim', icon: Square },
  { id: 'volume', labelAr: 'حجم م³', labelEn: 'Volume', icon: Box },
  { id: 'count', labelAr: 'عداد', labelEn: 'Count', icon: Hash },
  { id: 'deduction', labelAr: 'خصم فتحة', labelEn: 'Deduct', icon: Eraser },
];

export const TakeoffModule: React.FC<TakeoffModuleProps> = ({
  lang,
  project,
  rateLibrary,
  currentRole = 'engineer',
  onUpdateRateLibrary,
  onUpdateProject,
}) => {
  const isAr = lang === 'ar';
  const [studioMode, setStudioMode] = useState<'pdf_extract' | 'canvas_2d'>('pdf_extract');
  const [activeSheetId, setActiveSheetId] = useState(
    project.takeoffSheets?.[0]?.id || 'sheet-a101'
  );
  const [activeTool, setActiveTool] = useState<TakeoffTool>('rectangle');
  const [activeCategory, setActiveCategory] = useState<TakeoffCategory>('concrete');
  const [activeRateId, setActiveRateId] = useState<string>('RL-04');
  const [heightOrDepth, setHeightOrDepth] = useState<number>(0.22);
  const [multiplier, setMultiplier] = useState<number>(1);
  const [selectedMeasurementId, setSelectedMeasurementId] = useState<string | null>(null);
  const [overheadPct, setOverheadPct] = useState<number>(8);
  const [profitPct, setProfitPct] = useState<number>(10);

  const [rateModalOpen, setRateModalOpen] = useState(false);
  const [boqModalOpen, setBoqModalOpen] = useState(false);
  const [printerOpen, setPrinterOpen] = useState(false);

  const measurements = project.takeoffMeasurements || [];
  const sheets = project.takeoffSheets || [];

  useEffect(() => {
    setActiveSheetId(project.takeoffSheets?.[0]?.id || 'sheet-a101');
    setSelectedMeasurementId(null);
  }, [project.id]);

  const activeRateItem = useMemo(
    () =>
      rateLibrary.find((r) => r.id === activeRateId) ||
      rateLibrary.find((r) => r.category === activeCategory) ||
      rateLibrary[0],
    [rateLibrary, activeRateId, activeCategory]
  );

  // Sync measurement prices if rate library changes
  const syncedMeasurements = useMemo(() => {
    const map = new Map(rateLibrary.map((r) => [r.id, r]));
    return measurements.map((m) => {
      const r = map.get(m.rateItemId);
      if (!r) return m;
      return {
        ...m,
        unitRateAED: r.rateAED,
        totalCostAED: Number((m.finalQuantity * r.rateAED).toFixed(2)),
      };
    });
  }, [measurements, rateLibrary]);

  const summary = useMemo(
    () =>
      computeTakeoffProjectSummary(
        syncedMeasurements,
        rateLibrary,
        overheadPct,
        profitPct,
        5
      ),
    [syncedMeasurements, rateLibrary, overheadPct, profitPct]
  );

  const handleCategoryChange = (cat: TakeoffCategory) => {
    setActiveCategory(cat);
    const matching = rateLibrary.find((r) => r.category === cat);
    if (matching) setActiveRateId(matching.id);
  };

  const handleAddMeasurement = (m: TakeoffMeasurement) => {
    onUpdateProject({
      ...project,
      takeoffMeasurements: [...measurements, m],
    });
    setSelectedMeasurementId(m.id);
  };

  const handleDeleteMeasurement = (id: string) => {
    onUpdateProject({
      ...project,
      takeoffMeasurements: measurements.filter((m) => m.id !== id),
    });
    if (selectedMeasurementId === id) setSelectedMeasurementId(null);
  };

  const handleCommitExtractedMeasurements = (incoming: TakeoffMeasurement[]) => {
    if (currentRole === 'accountant' || incoming.length === 0) return;
    // Replace any previous automated BOQ-X item with same rateItemId while keeping manual canvas measurements
    const incomingRateIds = new Set(incoming.map((m) => m.rateItemId));
    const preserved = measurements.filter((m) => !incomingRateIds.has(m.rateItemId));
    onUpdateProject({
      ...project,
      takeoffMeasurements: [...preserved, ...incoming],
    });
    void confetti({
      particleCount: 45,
      spread: 55,
      origin: { y: 0.72 },
    });
  };

  const handleFinalizeBoq = () => {
    void confetti({
      particleCount: 60,
      spread: 65,
      origin: { y: 0.7 },
    });
    setBoqModalOpen(true);
  };

  return (
    <div className="space-y-4">
      {/* Top 5D Takeoff Action Strip */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 p-4 rounded-2xl holo-card">
        <div>
          <div className="text-xs font-mono text-sky-600 dark:text-[#00F0FF]">
            {project.projectNumber || project.code} · {syncedMeasurements.length}{' '}
            {isAr ? 'قياسات معتمدة' : 'Measurements'} ·{' '}
            {formatAED(summary.grandTotalAED, lang)} (Incl. 5% UAE VAT)
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {isAr
              ? 'محرك حصر الكميات الهندسي من المخططات PDF و 5D BOQ'
              : 'Engineering PDF Takeoff & 5D BOQ Surveying Workbench'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRateModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 hover:border-sky-500 dark:hover:border-[#00F0FF] text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5 text-amber-600 dark:text-[#D6A64F]" />
            <span>{isAr ? 'مكتبة الأسعار (25)' : 'UAE Rate Library'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              exportTakeoffToExcel(project, syncedMeasurements, summary, rateLibrary)
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 hover:border-emerald-500 dark:hover:border-[#00E5A8] text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500 dark:text-[#00E5A8]" />
            <span>{isAr ? 'تصدير Excel' : 'Export .xlsx'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPrinterOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 hover:border-sky-500 dark:hover:border-[#00F0FF] text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap transition-colors"
          >
            <Printer className="w-3.5 h-3.5 text-sky-500 dark:text-[#00F0FF]" />
            <span>{isAr ? 'تقرير للطباعة' : 'Print Report'}</span>
          </button>

          <button
            type="button"
            onClick={handleFinalizeBoq}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-l from-[#00F0FF] to-[#1677FF] hover:brightness-110 text-[#050B18] text-xs font-bold whitespace-nowrap shadow-sm shadow-cyan-500/20"
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>{isAr ? 'اعتماد جدول 5D BOQ' : '5D BOQ Summary'}</span>
          </button>
        </div>
      </div>

      {/* Mode Switcher: PDF AI Extraction vs 2D Canvas Manual Tools */}
      <div className="flex flex-wrap items-center gap-2 p-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <button
          type="button"
          onClick={() => setStudioMode('pdf_extract')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
            studioMode === 'pdf_extract'
              ? 'bg-[var(--accent-cyan)] text-[#050B18]'
              : 'bg-[var(--bg-surface-subtle)] text-slate-600 dark:text-slate-300 hover:border-[var(--accent-cyan)] border border-[var(--border-hairline)]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isAr ? 'استخلاص كميات مخططات PDF (16 فئة)' : 'PDF Drawing Quantity Extractor (16 Categories)'}</span>
        </button>

        <button
          type="button"
          onClick={() => setStudioMode('canvas_2d')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
            studioMode === 'canvas_2d'
              ? 'bg-[var(--accent-cyan)] text-[#050B18]'
              : 'bg-[var(--bg-surface-subtle)] text-slate-600 dark:text-slate-300 hover:border-[var(--accent-cyan)] border border-[var(--border-hairline)]'
          }`}
        >
          <Ruler className="w-3.5 h-3.5" />
          <span>{isAr ? 'اللوحة الهندسية التفاعلية (12 أداة قياس)' : 'Interactive 2D Blueprint Canvas (12 Tools)'}</span>
        </button>
      </div>

      {studioMode === 'pdf_extract' ? (
        <PdfBoqExtractorPanel
          lang={lang}
          project={project}
          rateLibrary={rateLibrary}
          currentRole={currentRole}
          onCommitMeasurements={handleCommitExtractedMeasurements}
        />
      ) : (
        <>
      {/* 12 Interactive Takeoff Tools & Parameters Bar */}
      <div className="p-3.5 rounded-2xl holo-card space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {TOOL_BUTTONS.map((tb) => {
            const Icon = tb.icon;
            const active = activeTool === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => setActiveTool(tb.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] border-transparent font-bold'
                    : 'bg-slate-50 dark:bg-[#050B18]/75 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/15 hover:border-sky-500 dark:hover:border-[#00F0FF]/50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{isAr ? tb.labelAr : tb.labelEn}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              {isAr ? 'تخصص الحصر (12 بند)' : 'Discipline Category'}
            </label>
            <select
              value={activeCategory}
              onChange={(e) => handleCategoryChange(e.target.value as TakeoffCategory)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            >
              {(Object.keys(CATEGORY_LABELS) as TakeoffCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat][lang]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              {isAr ? 'بند السعر الإماراتي' : 'UAE Rate Item'}
            </label>
            <select
              value={activeRateItem?.id || ''}
              onChange={(e) => setActiveRateId(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            >
              {rateLibrary.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {isAr ? r.name : r.nameEn} ({r.rateAED} AED/{r.unit})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              {isAr ? 'الارتفاع / العمق (متر)' : 'Height / Depth (m)'}
            </label>
            <input
              type="number"
              step="0.05"
              min={0}
              value={heightOrDepth}
              onChange={(e) => setHeightOrDepth(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              {isAr ? 'معامل التكرار (Multiplier)' : 'Repeat Multiplier (Floors/Nos)'}
            </label>
            <input
              type="number"
              step="1"
              min={1}
              value={multiplier}
              onChange={(e) => setMultiplier(Math.max(1, Number(e.target.value)))}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
            />
          </div>
        </div>
      </div>

      {/* Main Split: Engineering PDF Viewer + Live Quantities Ledger */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 min-h-[580px]">
          <EngineeringPdfViewer
            lang={lang}
            projectId={project.id}
            sheets={sheets}
            activeSheetId={activeSheetId}
            onSelectSheet={setActiveSheetId}
            onUpdateSheets={(nextSheets) =>
              onUpdateProject({ ...project, takeoffSheets: nextSheets })
            }
            measurements={syncedMeasurements}
            activeTool={activeTool}
            activeCategory={activeCategory}
            activeRateItem={activeRateItem}
            heightOrDepth={heightOrDepth}
            multiplier={multiplier}
            selectedMeasurementId={selectedMeasurementId}
            onSelectMeasurement={setSelectedMeasurementId}
            onAddMeasurement={handleAddMeasurement}
            onToolChange={setActiveTool}
          />
        </div>

        {/* Right Side: Live Takeoff Ledger & 5D Totals */}
        <div className="xl:col-span-4 flex flex-col holo-card rounded-2xl overflow-hidden max-h-[640px]">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 dark:text-white">
              {isAr ? 'سجل القياسات الفعلي (Takeoff Log)' : 'Live Measurements & BOQ Ledger'}
            </span>
            <span className="text-xs font-mono font-bold text-sky-600 dark:text-[#00F0FF]">
              {syncedMeasurements.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {syncedMeasurements.map((m) => {
              const selected = m.id === selectedMeasurementId;
              return (
                <div
                  key={m.id}
                  onClick={() => setSelectedMeasurementId(m.id)}
                  className={`p-3 cursor-pointer transition-colors ${
                    selected
                      ? 'bg-amber-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: m.color }}
                        />
                        <span>{m.rateItemId}</span>
                        <span>·</span>
                        <span>{m.tool}</span>
                        {m.linkedBimElementId && (
                          <>
                            <span>·</span>
                            <span className="text-sky-500">BIM</span>
                          </>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                        {isAr ? m.label : m.labelEn}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteMeasurement(m.id);
                      }}
                      className="p-1 rounded text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between mt-2 text-xs font-mono">
                    <span
                      className={
                        m.finalQuantity < 0
                          ? 'text-rose-600 dark:text-rose-400 font-semibold'
                          : 'text-slate-700 dark:text-slate-300'
                      }
                    >
                      {formatNum(m.finalQuantity, 2)} {m.unit} × {m.unitRateAED}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {formatAED(m.totalCostAED, lang)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-500">
              <span>{isAr ? 'الصافي المباشر:' : 'Direct Subtotal:'}</span>
              <span className="font-mono text-slate-900 dark:text-slate-100">
                {formatAED(summary.subtotalAED, lang)}
              </span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>{isAr ? 'ضريبة الإمارات 5%:' : 'UAE VAT (5%):'}</span>
              <span className="font-mono text-slate-900 dark:text-slate-100">
                {formatAED(summary.vatAED, lang)}
              </span>
            </div>
            <div className="flex justify-between items-center pt-1.5 border-t border-slate-200 dark:border-slate-700">
              <span className="font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                {isAr ? 'الإجمالي 5D:' : '5D Grand Total:'}
              </span>
              <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400">
                {formatAED(summary.grandTotalAED, lang)}
              </span>
            </div>
          </div>
        </div>
      </div>
        </>
      )}

      <RateLibraryModal
        isOpen={rateModalOpen}
        onClose={() => setRateModalOpen(false)}
        lang={lang}
        rateLibrary={rateLibrary}
        onUpdateRates={onUpdateRateLibrary}
      />

      <PdfTakeoffBoqModal
        isOpen={boqModalOpen}
        onClose={() => setBoqModalOpen(false)}
        lang={lang}
        project={project}
        measurements={syncedMeasurements}
        summary={summary}
        rateLibrary={rateLibrary}
        overheadPct={overheadPct}
        profitPct={profitPct}
        onOverheadChange={setOverheadPct}
        onProfitChange={setProfitPct}
        onOpenPrintReport={() => setPrinterOpen(true)}
      />

      <ComprehensiveReportPrinter
        isOpen={printerOpen}
        onClose={() => setPrinterOpen(false)}
        lang={lang}
        project={project}
        measurements={syncedMeasurements}
        summary={summary}
      />
    </div>
  );
};
