import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Layers, Pause, Play, RotateCcw, Wallet } from 'lucide-react';
import { formatAED, formatNum } from '../i18n/translations';
import {
  BimElement,
  Language,
  Project,
  RateLibraryItem,
} from '../types/bunyan';
import { generateParametricBimModel } from '../utils/BimModelGenerator';
import { BimViewer3D } from './BimViewer3D';
import { HolographicPanel, NeonButton, StatusBadge } from './design-system/CorePrimitives';
import { FinancialChart } from './design-system/FinancialChart';

interface Bim5DSimulatorViewProps {
  lang: Language;
  project: Project;
  rateLibrary: RateLibraryItem[];
  onUpdateProject: (updated: Project) => void;
  onSyncElementToTakeoff: (el: BimElement) => void;
}

const SIMULATION_STAGES = [
  {
    step: 1,
    titleAr: 'المرحلة 1: الموقع والأساسات والقواعد',
    titleEn: 'Stage 1: Site Grid & Foundations',
    levels: new Set(['foundation']),
    disciplines: new Set(['site', 'structural']),
    weightPct: 18,
  },
  {
    step: 2,
    titleAr: 'المرحلة 2: الهيكل الإنشائي الأرضي والأعمدة',
    titleEn: 'Stage 2: Ground Frame & Columns',
    levels: new Set(['foundation', 'ground']),
    disciplines: new Set(['site', 'structural']),
    weightPct: 42,
  },
  {
    step: 3,
    titleAr: 'المرحلة 3: الأدوار العليا والبلاطات والواجهات',
    titleEn: 'Stage 3: Upper Levels & Envelope',
    levels: new Set(['foundation', 'ground', 'level1', 'level2', 'level3', 'roof']),
    disciplines: new Set(['site', 'structural', 'architectural']),
    weightPct: 72,
  },
  {
    step: 4,
    titleAr: 'المرحلة 4: الأنظمة الكهروميكانيكية MEP',
    titleEn: 'Stage 4: MEP & HVAC Integration',
    levels: new Set(['foundation', 'ground', 'level1', 'level2', 'level3', 'roof']),
    disciplines: new Set(['site', 'structural', 'architectural', 'mep']),
    weightPct: 90,
  },
  {
    step: 5,
    titleAr: 'المرحلة 5: الاكتمال والتسليم النهائي 5D',
    titleEn: 'Stage 5: Full 5D Completion',
    levels: new Set(['foundation', 'ground', 'level1', 'level2', 'level3', 'roof']),
    disciplines: new Set(['site', 'structural', 'architectural', 'mep']),
    weightPct: 100,
  },
];

export const Bim5DSimulatorView: React.FC<Bim5DSimulatorViewProps> = ({
  lang,
  project,
  rateLibrary,
  onUpdateProject,
  onSyncElementToTakeoff,
}) => {
  const isAr = lang === 'ar';
  const [stageIndex, setStageIndex] = useState<number>(4); // 0..4
  const [playing, setPlaying] = useState(false);

  const allElements = useMemo(
    () =>
      project.bimElements?.length
        ? project.bimElements
        : generateParametricBimModel(project, rateLibrary),
    [project, rateLibrary]
  );

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setStageIndex((prev) => {
        if (prev >= SIMULATION_STAGES.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1500);
    return () => window.clearInterval(timer);
  }, [playing]);

  const currentStage = SIMULATION_STAGES[stageIndex] || SIMULATION_STAGES[4];

  const visibleElements = useMemo(() => {
    if (stageIndex === 4) return allElements;
    return allElements.filter(
      (el) =>
        currentStage.levels.has(el.level) &&
        currentStage.disciplines.has(el.discipline)
    );
  }, [allElements, stageIndex, currentStage]);

  const simulatedProject = useMemo(
    () => ({
      ...project,
      bimElements: visibleElements,
    }),
    [project, visibleElements]
  );

  const totalModelCost = useMemo(
    () => allElements.reduce((s, e) => s + e.estimatedCost, 0),
    [allElements]
  );

  const currentStageCost = useMemo(
    () => visibleElements.reduce((s, e) => s + e.estimatedCost, 0),
    [visibleElements]
  );

  const fiveDCurveData = useMemo(() => {
    return SIMULATION_STAGES.map((st, idx) => {
      const stageElems = allElements.filter(
        (el) => st.levels.has(el.level) && st.disciplines.has(el.discipline)
      );
      const cumCost = stageElems.reduce((s, e) => s + e.estimatedCost, 0);
      const plannedCost = Math.round((project.approvedBudget * st.weightPct) / 100);
      return {
        label: isAr ? `م${idx + 1}` : `S${idx + 1}`,
        primary: cumCost,
        secondary: plannedCost,
      };
    });
  }, [allElements, project.approvedBudget, isAr]);

  return (
    <div className="space-y-6">
      {/* 4D/5D Simulator Control Strip */}
      <HolographicPanel
        title={isAr ? 'محاكي التتابع الزمني والتكلفة BIM 4D / 5D' : '4D Schedule & 5D Cost Simulator'}
        subtitle={
          isAr
            ? `${project.projectNumber || project.code} · محاكاة مراحل البناء الحية على النموذج ثلاثي الأبعاد`
            : `${project.projectNumber || project.code} · Live construction sequence & AED cost simulation`
        }
        scanLine
        action={
          <div className="flex items-center gap-2">
            <NeonButton
              variant="cyan"
              size="sm"
              icon={playing ? Pause : Play}
              onClick={() => {
                if (!playing && stageIndex >= SIMULATION_STAGES.length - 1) {
                  setStageIndex(0);
                }
                setPlaying((v) => !v);
              }}
            >
              {playing
                ? isAr
                  ? 'إيقاف المحاكاة'
                  : 'Pause'
                : isAr
                  ? 'تشغيل التسلسل 4D'
                  : 'Play 4D Sequence'}
            </NeonButton>
            <NeonButton
              variant="ghost"
              size="sm"
              icon={RotateCcw}
              onClick={() => {
                setPlaying(false);
                setStageIndex(4);
              }}
            >
              {isAr ? 'كامل النموذج' : 'Reset'}
            </NeonButton>
          </div>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* Timeline Scrubber */}
          <div className="lg:col-span-8 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-sky-700 dark:text-[#00F0FF]">
                <CalendarClock className="w-4 h-4" />
                <span>{isAr ? currentStage.titleAr : currentStage.titleEn}</span>
              </span>
              <StatusBadge
                label={`${visibleElements.length} / ${allElements.length} ${
                  isAr ? 'عنصر نشط' : 'active elements'
                }`}
                tone="cyan"
              />
            </div>

            <input
              type="range"
              min={0}
              max={SIMULATION_STAGES.length - 1}
              step={1}
              value={stageIndex}
              onChange={(e) => {
                setPlaying(false);
                setStageIndex(Number(e.target.value));
              }}
              className="w-full accent-[#00F0FF] cursor-pointer"
            />

            <div className="grid grid-cols-5 gap-1.5">
              {SIMULATION_STAGES.map((st, idx) => (
                <button
                  key={st.step}
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setStageIndex(idx);
                  }}
                  className={`p-2 rounded-xl border text-[11px] font-medium text-center transition-all ${
                    stageIndex === idx
                      ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] border-transparent font-bold'
                      : idx < stageIndex
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-[#00E5A8]'
                        : 'bg-slate-50 dark:bg-[#050B18]/70 border-slate-200 dark:border-white/10 text-slate-500'
                  }`}
                >
                  {isAr ? `المرحلة ${st.step}` : `Stage ${st.step}`} ({st.weightPct}%)
                </button>
              ))}
            </div>
          </div>

          {/* Live 5D Cost Telemetry */}
          <div className="lg:col-span-4 grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#050B18]/75 border border-slate-200 dark:border-[#00F0FF]/20">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <Wallet className="w-3.5 h-3.5 text-[#00F0FF]" />
                <span>{isAr ? 'التكلفة التراكمية 5D' : 'Cumulative 5D Cost'}</span>
              </div>
              <div className="font-mono text-sm font-bold text-sky-700 dark:text-[#00F0FF] mt-1">
                {formatAED(currentStageCost, lang)}
              </div>
              <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                {formatNum((currentStageCost / Math.max(1, totalModelCost)) * 100, 1)}%{' '}
                {isAr ? 'من النموذج' : 'of model'}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#050B18]/75 border border-slate-200 dark:border-[#D6A64F]/25">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <Layers className="w-3.5 h-3.5 text-[#D6A64F]" />
                <span>{isAr ? 'الإجمالي المستهدف' : 'Target Model Cost'}</span>
              </div>
              <div className="font-mono text-sm font-bold text-amber-600 dark:text-[#D6A64F] mt-1">
                {formatAED(totalModelCost, lang)}
              </div>
              <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                {project.phases.length} {isAr ? 'مراحل تعاقدية' : 'phases'}
              </div>
            </div>
          </div>
        </div>
      </HolographicPanel>

      {/* Live 3D BIM Engine synced to 4D stage */}
      <BimViewer3D
        lang={lang}
        project={simulatedProject}
        rateLibrary={rateLibrary}
        onUpdateProject={onUpdateProject}
        onSyncElementToTakeoff={onSyncElementToTakeoff}
      />

      {/* 5D S-Curve Chart */}
      <HolographicPanel
        title={isAr ? 'منحنى التكلفة التراكمية 5D مقابل الموازنة التعاقدية' : '5D Cumulative Cost Curve vs Contract Budget'}
        subtitle={isAr ? 'مقارنة قيمة العناصر المنفذة بالدرهم عبر مراحل البناء الخمس' : 'Element cost progression across 5 construction milestones'}
      >
        <FinancialChart
          lang={lang}
          type="area"
          data={fiveDCurveData}
          primaryLabel={isAr ? 'تكلفة عناصر BIM 5D' : 'BIM 5D Cost'}
          secondaryLabel={isAr ? 'الموازنة المخططة' : 'Planned Budget'}
          height={200}
        />
      </HolographicPanel>
    </div>
  );
};
