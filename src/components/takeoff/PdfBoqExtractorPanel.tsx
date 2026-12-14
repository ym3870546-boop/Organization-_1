import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Cpu,
  FileCheck2,
  FileUp,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  BOQ_CATEGORIES_16,
  BOQ_CATALOG_16,
  DRAWING_DISCIPLINES,
  type DrawingDiscipline,
} from '../../data/boqCatalog16';
import { formatAED, formatNum } from '../../i18n/translations';
import {
  extractQuantitiesFromPdfFile,
  TakeoffPdfApiError,
} from '../../services/takeoffPdfClient';
import type {
  Language,
  Project,
  RateLibraryItem,
  Role,
  TakeoffMeasurement,
} from '../../types/bunyan';
import {
  computeConcreteVolumeFromDimensions,
  computeDraftMetrics,
  createDraftItemFromCatalog,
  mapApprovedDraftToMeasurements,
  matchesDraftFilter,
  mergeExtractedBatchIntoDraft,
  parseDxfToBoqItems,
  type DraftFilterTab,
  type PdfBoqDraftItem,
  type UploadedBatchSummary,
} from '../../utils/pdfBoqExtractor';

interface PdfBoqExtractorPanelProps {
  lang: Language;
  project: Project;
  rateLibrary: RateLibraryItem[];
  currentRole: Role;
  onCommitMeasurements: (newMeasurements: TakeoffMeasurement[]) => void;
}

const FILTER_TABS: { id: DraftFilterTab; labelAr: string; labelEn: string }[] = [
  { id: 'all', labelAr: 'الكل', labelEn: 'All' },
  { id: 'needs_review', labelAr: 'يحتاج مراجعة', labelEn: 'Needs Review' },
  { id: 'estimated', labelAr: 'تقديري', labelEn: 'Estimated' },
  { id: 'by_owner', labelAr: 'توريد على المالك by owner', labelEn: 'By Owner' },
  { id: 'priced', labelAr: 'مسعّر', labelEn: 'Priced' },
];

export const PdfBoqExtractorPanel: React.FC<PdfBoqExtractorPanelProps> = ({
  lang,
  project,
  rateLibrary,
  currentRole,
  onCommitMeasurements,
}) => {
  const isAr = lang === 'ar';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedDiscipline, setSelectedDiscipline] = useState<DrawingDiscipline>('auto');
  const [draftItems, setDraftItems] = useState<PdfBoqDraftItem[]>([]);
  const [batches, setBatches] = useState<UploadedBatchSummary[]>([]);
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({});
  const [activeFilter, setActiveFilter] = useState<DraftFilterTab>('all');
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractingLabel, setExtractingLabel] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [commitSuccessMsg, setCommitSuccessMsg] = useState<string | null>(null);

  const canCommitToProject = currentRole === 'engineer' || currentRole === 'admin';

  const metrics = useMemo(() => computeDraftMetrics(draftItems), [draftItems]);

  const conflictItems = useMemo(
    () => draftItems.filter((item) => item.hasConflict && !item.conflictResolved),
    [draftItems]
  );

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, PdfBoqDraftItem[]>();
    for (const cat of BOQ_CATEGORIES_16) {
      map.set(cat.id, []);
    }
    for (const item of draftItems) {
      if (!matchesDraftFilter(item, activeFilter)) continue;
      const arr = map.get(item.categoryId);
      if (arr) arr.push(item);
    }
    return map;
  }, [draftItems, activeFilter]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorBanner(null);
    setCommitSuccessMsg(null);
    setIsExtracting(true);

    let workingDraft = draftItems;
    const nextBatches: UploadedBatchSummary[] = [];
    const openedCats: Record<string, boolean> = { ...openCategories };

    try {
      const files = Array.from(fileList);
      for (const file of files) {
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        setExtractingLabel(
          isAr ? `جاري تحليل ${file.name}...` : `Analyzing ${file.name}...`
        );

        if (ext === 'dxf') {
          const dxfText = await file.text();
          const dxfParsed = parseDxfToBoqItems({
            dxfText,
            fileName: file.name,
            discipline: selectedDiscipline,
          });
          const merged = mergeExtractedBatchIntoDraft({
            existingDraft: workingDraft,
            incomingItems: dxfParsed.items,
            fileName: file.name,
            discipline: selectedDiscipline,
          });
          workingDraft = merged.nextDraft;
          for (const item of workingDraft) {
            if (item.sources.some((s) => s.fileName === file.name)) {
              openedCats[item.categoryId] = true;
            }
          }
          nextBatches.push({
            id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            fileName: file.name,
            fileType: 'dxf',
            discipline: selectedDiscipline,
            extractedCount: dxfParsed.items.length,
            mergedCount: merged.mergedCount,
            conflictCount: merged.conflictCount,
            warnings: dxfParsed.warnings,
            uploadedAt: new Date().toISOString(),
          });
        } else if (ext === 'pdf' || file.type === 'application/pdf') {
          const projectContext = `${project.nameEn || project.name} (${project.code}) · ${
            project.gisData?.plotAreaSqM || 0
          }m2 plot · ${project.gisData?.builtUpAreaSqFt || 0}sqft BUA`;

          const response = await extractQuantitiesFromPdfFile({
            file,
            discipline: selectedDiscipline,
            projectContext,
          });

          const merged = mergeExtractedBatchIntoDraft({
            existingDraft: workingDraft,
            incomingItems: response.items,
            fileName: file.name,
            discipline: selectedDiscipline,
          });
          workingDraft = merged.nextDraft;
          for (const item of workingDraft) {
            if (item.sources.some((s) => s.fileName === file.name)) {
              openedCats[item.categoryId] = true;
            }
          }
          nextBatches.push({
            id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            fileName: file.name,
            fileType: 'pdf',
            discipline: selectedDiscipline,
            extractedCount: response.items.length,
            mergedCount: merged.mergedCount,
            conflictCount: merged.conflictCount,
            warnings: response.warnings,
            summaryNote: response.summaryNote,
            uploadedAt: new Date().toISOString(),
          });
        } else {
          setErrorBanner(
            isAr
              ? `صيغة الملف "${file.name}" غير مدعومة هنا. يرجى رفع مخطط PDF (أساسي) أو DXF (إضافي).`
              : `Unsupported file format "${file.name}". Please upload PDF (primary) or DXF (optional).`
          );
        }
      }

      setDraftItems(workingDraft);
      setOpenCategories(openedCats);
      if (nextBatches.length > 0) {
        setBatches((prev) => [...prev, ...nextBatches]);
      }
    } catch (err) {
      if (err instanceof TakeoffPdfApiError) {
        const extraDetails =
          err.details && !err.message.includes(err.details)
            ? ` — ${err.details}`
            : '';
        setErrorBanner(`${err.message}${extraDetails}`);
      } else {
        setErrorBanner(
          err instanceof Error
            ? err.message
            : isAr
            ? 'تعذر إتمام تحليل مخطط PDF بسبب خطأ غير متوقع.'
            : 'Unexpected error while extracting PDF quantities.'
        );
      }
    } finally {
      setIsExtracting(false);
      setExtractingLabel(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleLoadFullCatalogDraft = () => {
    setErrorBanner(null);
    setCommitSuccessMsg(null);
    const byCode = new Map(draftItems.map((i) => [i.code, i]));
    const full = BOQ_CATALOG_16.map((cat) => {
      const existing = byCode.get(cat.code);
      if (existing) return existing;
      return createDraftItemFromCatalog(cat, {
        approved: cat.defaultQty > 0,
        confidence: 'estimated',
        needsReview: false,
      });
    });
    setDraftItems(full);
    setOpenCategories((prev) => ({ ...prev, '01': true, '04': true, '05': true }));
  };

  const handleClearDraft = () => {
    setDraftItems([]);
    setBatches([]);
    setOpenCategories({});
    setErrorBanner(null);
    setCommitSuccessMsg(null);
  };

  const updateItem = (code: string, patch: Partial<PdfBoqDraftItem>) => {
    setCommitSuccessMsg(null);
    setDraftItems((prev) =>
      prev.map((item) => {
        if (item.code !== code) return item;
        const next: PdfBoqDraftItem = { ...item, ...patch };
        if (patch.byOwner !== undefined) {
          next.unitRateAED = patch.byOwner
            ? 0
            : item.unitRateAED > 0
            ? item.unitRateAED
            : BOQ_CATALOG_16.find((c) => c.code === code)?.defaultRateAED || 0;
        }
        return next;
      })
    );
  };

  const handleApplyConcreteDimensions = (code: string) => {
    const target = draftItems.find((i) => i.code === code);
    if (!target) return;
    const computed = computeConcreteVolumeFromDimensions({
      areaM2: target.extractedAreaM2 || 0,
      floorHeightM: target.floorHeightM,
      slabThicknessM: target.slabThicknessM,
    });
    if (computed > 0) {
      updateItem(code, {
        quantity: computed,
        needsVolumeDimensions: false,
        needsReview: false,
        approved: true,
        notes: `${target.notes ? `${target.notes} · ` : ''}حساب م³ من مساحة ${
          target.extractedAreaM2
        }م²`,
      });
    }
  };

  const handleResolveConflict = (
    code: string,
    strategy: 'keep_current' | 'sum' | { sourceIndex: number }
  ) => {
    const target = draftItems.find((i) => i.code === code);
    if (!target) return;
    let nextQty = target.quantity;
    if (strategy === 'sum') {
      nextQty = Number(
        target.sources.reduce((s, r) => s + r.quantity, 0).toFixed(2)
      );
    } else if (typeof strategy === 'object') {
      const picked = target.sources[strategy.sourceIndex];
      if (picked) nextQty = picked.quantity;
    }
    updateItem(code, {
      quantity: nextQty,
      hasConflict: false,
      conflictResolved: true,
      needsReview: false,
      approved: true,
    });
  };

  const handleCommitApproved = () => {
    if (!canCommitToProject) return;
    const measurements = mapApprovedDraftToMeasurements({
      draftItems,
      sheetId: project.takeoffSheets?.[0]?.id || 'pdf-boq-extract',
      rateLibrary,
    });
    if (measurements.length === 0) {
      setErrorBanner(
        isAr
          ? 'لا توجد بنود معتمدة بكميات موجبة للترحيل. تأكد من تفعيل مربع الاختيار بجانب البنود المطلوبة.'
          : 'No approved items with positive quantities to commit.'
      );
      return;
    }
    onCommitMeasurements(measurements);
    setCommitSuccessMsg(
      isAr
        ? `تم ترحيل ${measurements.length} بنداً معتمداً بنجاح إلى سجل كميات المشروع النشط (${project.name}).`
        : `Committed ${measurements.length} approved BOQ items to active project (${project.nameEn}).`
    );
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-slate-900 dark:text-slate-100 overflow-hidden shadow-sm"
    >
      {/* Header & Multi-File Discipline Upload Bar */}
      <div className="p-4 sm:p-5 border-b border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-[var(--accent-cyan)]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI MULTIMODAL DRAWING TAKEOFF · 16 BOQ CATEGORIES</span>
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {isAr
                ? 'استخلاص كميات مخططات PDF والمراجعة الهندسية التراكمية'
                : 'PDF Architectural & MEP Drawing Quantity Extractor'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isAr
                ? 'ارفع ملف PDF واحد مدمج أو عدة ملفات منفصلة بالتخصصات؛ تندمج القراءات في نفس المسودة مع منع التكرار وتنبيهات التعارض.'
                : 'Upload a combined PDF or separate discipline sheets; readings merge incrementally with cross-sheet conflict alerts.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadFullCatalogDraft}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--accent-cyan)] text-xs font-medium transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
              <span>{isAr ? 'فتح الكتالوج القياسي (72 بند)' : 'Open 72-Item Catalog'}</span>
            </button>
            {draftItems.length > 0 && (
              <button
                type="button"
                onClick={handleClearDraft}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-rose-500/60 text-xs font-medium text-rose-600 dark:text-rose-400 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isAr ? 'مسح المسودة' : 'Reset Draft'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Discipline Tag + Upload Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          <div className="lg:col-span-5">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              {isAr
                ? 'وسم تخصص الملف المرفوع (اختياري للتوجيه التلقائي)'
                : 'File Discipline Tag (Optional Auto-Routing)'}
            </label>
            <select
              value={selectedDiscipline}
              onChange={(e) => setSelectedDiscipline(e.target.value as DrawingDiscipline)}
              disabled={isExtracting}
              className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[var(--accent-cyan)]"
            >
              {DRAWING_DISCIPLINES.map((disc) => (
                <option key={disc.id} value={disc.id}>
                  {isAr
                    ? `${disc.labelAr} ← ${disc.categoriesSummaryAr}`
                    : disc.labelEn}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-end">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.dxf,application/pdf"
              multiple
              className="hidden"
              onChange={(e) => void handleFilesSelected(e.target.files)}
            />
            <button
              type="button"
              disabled={isExtracting}
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-full min-h-[44px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl border border-dashed border-[var(--accent-cyan)] bg-[var(--bg-surface)] hover:bg-sky-500/5 dark:hover:bg-[#00F0FF]/10 text-xs sm:text-sm font-bold text-slate-900 dark:text-white transition-all disabled:opacity-60"
            >
              {isExtracting ? (
                <>
                  <Cpu className="w-4 h-4 animate-spin text-[var(--accent-cyan)]" />
                  <span>{extractingLabel || (isAr ? 'جاري التحليل...' : 'Extracting...')}</span>
                </>
              ) : (
                <>
                  <FileUp className="w-4 h-4 text-[var(--accent-cyan)]" />
                  <span>
                    {isAr
                      ? 'رفع مخططات PDF (مدمجة أو منفصلة) أو DXF إضافي — الإضافة تراكمية'
                      : 'Upload PDF Drawings (Combined or Batch) or Optional DXF'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Uploaded Batches Trail */}
        {batches.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {batches.map((b) => {
              const discMeta = DRAWING_DISCIPLINES.find((d) => d.id === b.discipline);
              return (
                <div
                  key={b.id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[11px]"
                >
                  <FileCheck2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span className="font-semibold max-w-[170px] truncate">{b.fileName}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-[var(--accent-cyan)] font-mono">
                    {b.fileType.toUpperCase()}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {isAr ? discMeta?.labelAr.split(' ')[0] : b.discipline}
                  </span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    ({b.extractedCount})
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Error / Success Messages */}
        {errorBanner && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2.5 p-3.5 rounded-xl border border-rose-500/50 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
              <div className="space-y-0.5 min-w-0 break-words">
                <div className="font-bold">
                  {isAr ? 'تعذر إتمام تحليل المخطط' : 'PDF Extraction Failed'}
                </div>
                <div className="leading-relaxed">{errorBanner}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-200 px-1.5 py-0.5 text-[11px] font-bold shrink-0"
            >
              ×
            </button>
          </div>
        )}

        {commitSuccessMsg && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{commitSuccessMsg}</span>
          </div>
        )}
      </div>

      {/* Compact Top Bar: Strictly 4 Live Metrics + Quick Filters */}
      <div className="p-4 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] space-y-3">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {isAr ? 'إجمالي البنود المستخلصة' : 'Total Extracted Items'}
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-[var(--accent-cyan)] mt-0.5">
              {metrics.totalExtractedItems}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {isAr ? 'المجموع قبل الضريبة' : 'Subtotal Before VAT'}
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {formatAED(metrics.subtotalBeforeVatAED, lang)}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {isAr ? 'ضريبة 5%' : 'VAT 5%'}
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-700 dark:text-slate-300 mt-0.5">
              {formatAED(metrics.vat5AED, lang)}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {isAr ? 'الإجمالي شامل 5% VAT' : 'Grand Total Incl. 5% VAT'}
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-[var(--accent-gold)] mt-0.5">
              {formatAED(metrics.grandTotalInclVatAED, lang)}
            </div>
          </div>
        </div>

        {/* Quick Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_TABS.map((tab) => {
              const active = activeFilter === tab.id;
              const count =
                tab.id === 'all'
                  ? metrics.totalExtractedItems
                  : tab.id === 'needs_review'
                  ? metrics.needsReviewCount
                  : tab.id === 'estimated'
                  ? metrics.estimatedCount
                  : tab.id === 'by_owner'
                  ? metrics.byOwnerCount
                  : metrics.pricedCount;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-[var(--accent-cyan)] text-[#050B18] border-transparent font-bold'
                      : 'bg-[var(--bg-surface)] text-slate-600 dark:text-slate-300 border-[var(--border-hairline)] hover:border-[var(--accent-cyan)]'
                  }`}
                >
                  <span>{isAr ? tab.labelAr : tab.labelEn}</span>
                  <span className="font-mono tabular-nums opacity-80">({count})</span>
                </button>
              );
            })}
          </div>

          {draftItems.length > 0 && (
            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  const next: Record<string, boolean> = {};
                  BOQ_CATEGORIES_16.forEach((c) => {
                    if ((groupedByCategory.get(c.id)?.length || 0) > 0) next[c.id] = true;
                  });
                  setOpenCategories(next);
                }}
                className="text-[var(--accent-cyan)] hover:underline"
              >
                {isAr ? 'فتح الكل' : 'Expand All'}
              </button>
              <span className="text-slate-400">·</span>
              <button
                type="button"
                onClick={() => setOpenCategories({})}
                className="text-slate-500 hover:underline"
              >
                {isAr ? 'طي الكل' : 'Collapse All'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Cross-Sheet Duplicate & Conflict Alert */}
      {conflictItems.length > 0 && (
        <div className="m-4 p-4 rounded-xl border border-amber-500/45 bg-amber-500/10 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? `تنبيه تعارض وتكرار عبر اللوحات (${conflictItems.length} بنود) — تم منع الجمع الصامت تلقائياً للمراجعة اليدوية:`
                : `Cross-Sheet Conflict Review Required (${conflictItems.length} items):`}
            </span>
          </div>
          <div className="space-y-2">
            {conflictItems.map((cItem) => (
              <div
                key={cItem.code}
                className="p-3 rounded-lg border border-amber-500/30 bg-[var(--bg-surface)] text-xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold">
                    <span className="font-mono text-[var(--accent-gold)] me-2">
                      [{cItem.code}]
                    </span>
                    <span>{isAr ? cItem.nameAr : cItem.nameEn}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleResolveConflict(cItem.code, 'sum')}
                      className="px-2.5 py-1 rounded-md border border-[var(--border-hairline)] hover:border-[var(--accent-cyan)] text-[11px] font-medium"
                    >
                      {isAr ? 'جمع القراءتين' : 'Sum Readings'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveConflict(cItem.code, 'keep_current')}
                      className="px-2.5 py-1 rounded-md bg-amber-500 text-[#050B18] text-[11px] font-bold"
                    >
                      {isAr ? 'اعتماد القيمة الحالية' : 'Keep Current'}
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {cItem.sources.map((src, idx) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => handleResolveConflict(cItem.code, { sourceIndex: idx })}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] hover:border-[var(--accent-cyan)] text-[11px]"
                    >
                      <span className="font-semibold">{src.fileName}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {src.pageOrSchedule}
                      </span>
                      <span className="text-slate-400">←</span>
                      <span className="font-mono font-bold text-[var(--accent-cyan)] tabular-nums">
                        {formatNum(src.quantity, 2)} {cItem.unit}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 16-Category Accordion Review Area */}
      <div className="p-4 space-y-2.5">
        {draftItems.length === 0 ? (
          <div className="py-12 px-4 text-center rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)]">
            <Layers className="w-8 h-8 mx-auto text-[var(--accent-cyan)] opacity-80 mb-2" />
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {isAr
                ? 'ارفع مخطط PDF هندسي للبدء باستخلاص البنود عبر الـ 16 فئة'
                : 'Upload an engineering PDF drawing to begin 16-category extraction'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {isAr
                ? 'يدعم المخططات الرقمية والممسوحة ضوئياً (Scanned PDFs) بالإضافة إلى ملفات DXF الاختيارية.'
                : 'Supports digital & scanned PDFs plus optional secondary DXF files.'}
            </div>
          </div>
        ) : (
          BOQ_CATEGORIES_16.map((cat) => {
            const catItems = groupedByCategory.get(cat.id) || [];
            if (catItems.length === 0) return null;

            const isOpen = Boolean(openCategories[cat.id]);
            const catSubtotal = catItems.reduce(
              (s, i) => s + i.quantity * (i.byOwner ? 0 : i.unitRateAED),
              0
            );
            const catNeedsReview = catItems.filter(
              (i) => i.needsReview || (i.hasConflict && !i.conflictResolved)
            ).length;

            return (
              <div
                key={cat.id}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() =>
                    setOpenCategories((prev) => ({ ...prev, [cat.id]: !prev[cat.id] }))
                  }
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-[var(--accent-cyan)] shrink-0" />
                    ) : (
                      <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {isAr ? cat.titleAr : cat.titleEn}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      ({catItems.length})
                    </span>
                    {catNeedsReview > 0 && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                        {isAr ? `${catNeedsReview} للمراجعة` : `${catNeedsReview} review`}
                      </span>
                    )}
                  </div>

                  <span className="font-mono tabular-nums text-xs font-bold text-[var(--accent-gold)] shrink-0">
                    {formatAED(catSubtotal, lang)}
                  </span>
                </button>

                {isOpen && (
                  <div className="divide-y divide-[var(--border-hairline)] bg-[var(--bg-surface)] border-t border-[var(--border-hairline)]">
                    {catItems.map((item) => {
                      const effectiveRate = item.byOwner ? 0 : item.unitRateAED;
                      const lineTotal = Number((item.quantity * effectiveRate).toFixed(2));
                      const primarySource = item.sources[item.sources.length - 1];

                      return (
                        <div
                          key={item.code}
                          className={`p-3.5 transition-colors space-y-2.5 ${
                            item.hasConflict && !item.conflictResolved
                              ? 'bg-amber-500/5'
                              : ''
                          }`}
                        >
                          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-center">
                            {/* Code + Checkbox + Name + Source */}
                            <div className="xl:col-span-5 flex items-start gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={item.approved}
                                onChange={(e) =>
                                  updateItem(item.code, { approved: e.target.checked })
                                }
                                className="mt-1 h-4 w-4 rounded border-slate-300 accent-cyan-500 cursor-pointer shrink-0"
                                aria-label={item.code}
                              />
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-xs font-bold text-[var(--accent-cyan)]">
                                    {item.code}
                                  </span>
                                  <span
                                    className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                                      item.confidence === 'confirmed'
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    }`}
                                  >
                                    {item.confidence === 'confirmed'
                                      ? isAr
                                        ? 'مؤكد'
                                        : 'Confirmed'
                                      : isAr
                                      ? 'تقديري'
                                      : 'Estimated'}
                                  </span>
                                  {item.psReferenceAED !== undefined && (
                                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-[var(--border-hairline)] text-[var(--accent-gold)]">
                                      P.S {item.psReferenceAED} AED
                                    </span>
                                  )}
                                </div>

                                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                                  {isAr ? item.nameAr : item.nameEn}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {isAr ? item.nameEn : item.nameAr}
                                </div>

                                {primarySource && (
                                  <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                    {primarySource.fileName} · {primarySource.pageOrSchedule}
                                    {item.sources.length > 1 &&
                                      ` (+${item.sources.length - 1})`}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Quantity + Unit */}
                            <div className="xl:col-span-2 flex items-center gap-1.5">
                              <div className="flex-1">
                                <label className="block text-[10px] text-slate-400 mb-0.5">
                                  {isAr ? 'الكمية' : 'Qty'}
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min={0}
                                  value={item.quantity}
                                  onChange={(e) => {
                                    const val = Math.max(0, Number(e.target.value) || 0);
                                    updateItem(item.code, {
                                      quantity: val,
                                      needsReview: false,
                                      approved: val > 0 ? true : item.approved,
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] text-xs font-mono tabular-nums focus:outline-none focus:border-[var(--accent-cyan)]"
                                />
                              </div>
                              <div className="pt-4 text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-300 w-10 text-center">
                                {item.unit}
                              </div>
                            </div>

                            {/* Rate + By Owner Instant Toggle */}
                            <div className="xl:col-span-3 flex items-end gap-2">
                              <div className="flex-1">
                                <label className="block text-[10px] text-slate-400 mb-0.5">
                                  {isAr ? 'سعر الوحدة (د.إ)' : 'Rate (AED)'}
                                </label>
                                <input
                                  type="number"
                                  step="1"
                                  min={0}
                                  disabled={item.byOwner}
                                  value={effectiveRate}
                                  onChange={(e) =>
                                    updateItem(item.code, {
                                      unitRateAED: Math.max(0, Number(e.target.value) || 0),
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] text-xs font-mono tabular-nums disabled:opacity-50 focus:outline-none focus:border-[var(--accent-cyan)]"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  updateItem(item.code, { byOwner: !item.byOwner })
                                }
                                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap transition-colors ${
                                  item.byOwner
                                    ? 'border-[var(--accent-gold)] bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] text-slate-600 dark:text-slate-300 hover:border-[var(--accent-cyan)]'
                                }`}
                              >
                                {item.byOwner ? 'by owner = 0.00' : isAr ? 'مسعّر' : 'Priced'}
                              </button>
                            </div>

                            {/* Line Total & Remove */}
                            <div className="xl:col-span-2 flex items-center justify-between xl:justify-end gap-2">
                              <div className="text-end">
                                <div className="text-[10px] text-slate-400">
                                  {isAr ? 'الإجمالي' : 'Total'}
                                </div>
                                <div className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                                  {formatAED(lineTotal, lang)}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftItems((prev) =>
                                    prev.filter((d) => d.code !== item.code)
                                  )
                                }
                                title={isAr ? 'حذف من المسودة' : 'Remove from draft'}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Concrete m3 Inline Dimension Calculator (Floor Height / Slab Thickness) */}
                          {item.isConcreteVolume &&
                            (item.needsVolumeDimensions ||
                              (item.extractedAreaM2 !== undefined &&
                                item.extractedAreaM2 > 0)) && (
                              <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg border border-sky-500/30 bg-sky-500/5 text-[11px]">
                                <span className="font-semibold text-[var(--accent-cyan)]">
                                  {isAr
                                    ? 'حاسبة حجم الخرسانة السريعة (م³):'
                                    : 'Concrete Volume Helper (m³):'}
                                </span>
                                <label className="inline-flex items-center gap-1">
                                  <span className="text-slate-500">
                                    {isAr ? 'المساحة م²:' : 'Area m²:'}
                                  </span>
                                  <input
                                    type="number"
                                    step="0.5"
                                    min={0}
                                    value={item.extractedAreaM2 ?? 0}
                                    onChange={(e) =>
                                      updateItem(item.code, {
                                        extractedAreaM2: Math.max(
                                          0,
                                          Number(e.target.value) || 0
                                        ),
                                      })
                                    }
                                    className="w-20 px-2 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono tabular-nums"
                                  />
                                </label>
                                <label className="inline-flex items-center gap-1">
                                  <span className="text-slate-500">
                                    {isAr ? 'ارتفاع الدور (م):' : 'Floor Height (m):'}
                                  </span>
                                  <input
                                    type="number"
                                    step="0.05"
                                    min={0}
                                    value={item.floorHeightM ?? ''}
                                    placeholder="3.20"
                                    onChange={(e) =>
                                      updateItem(item.code, {
                                        floorHeightM: Number(e.target.value) || undefined,
                                        slabThicknessM: undefined,
                                      })
                                    }
                                    className="w-16 px-2 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono tabular-nums"
                                  />
                                </label>
                                <label className="inline-flex items-center gap-1">
                                  <span className="text-slate-500">
                                    {isAr ? 'سُمك البلاطة (م):' : 'Slab Thick (m):'}
                                  </span>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min={0}
                                    value={item.slabThicknessM ?? ''}
                                    placeholder="0.22"
                                    onChange={(e) =>
                                      updateItem(item.code, {
                                        slabThicknessM: Number(e.target.value) || undefined,
                                        floorHeightM: undefined,
                                      })
                                    }
                                    className="w-16 px-2 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono tabular-nums"
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() => handleApplyConcreteDimensions(item.code)}
                                  className="px-2.5 py-1 rounded bg-[var(--accent-cyan)] text-[#050B18] font-bold"
                                >
                                  {isAr ? 'تطبيق الحجم م³' : 'Apply m³'}
                                </button>
                              </div>
                            )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Commit Bar with Strict Engineer/Admin Role Guard */}
      <div className="p-4 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-slate-600 dark:text-slate-300">
          {!canCommitToProject ? (
            <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              {isAr
                ? 'صلاحية الترحيل محصورة على دور المهندس أو مدير النظام فقط (دور المحاسب للمراجعة والتسعير).'
                : 'Committing approved takeoff items is restricted to Engineer or Admin roles.'}
            </span>
          ) : (
            <span>
              {isAr
                ? `المسودة لا تُحفظ تلقائياً في المشروع · جاهز للترحيل: ${metrics.approvedCount} بند معتمد إلى "${project.name}"`
                : `Draft review mode · Ready to commit ${metrics.approvedCount} approved items to "${project.nameEn}"`}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={!canCommitToProject || metrics.approvedCount === 0}
          onClick={handleCommitApproved}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-l from-[#00F0FF] to-[#1677FF] text-[#050B18] text-xs font-bold shadow-sm disabled:opacity-45 disabled:cursor-not-allowed hover:brightness-110 transition-all whitespace-nowrap"
        >
          <Check className="w-4 h-4" />
          <span>
            {isAr
              ? 'ترحيل البنود المعتمدة للمشروع النشط'
              : 'Commit Approved Items to Active Project'}
          </span>
        </button>
      </div>
    </div>
  );
};
