import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Eye, EyeOff, Layers } from 'lucide-react';
import { BIM_DISCIPLINE_LABELS, formatAED } from '../i18n/translations';
import { BimDiscipline, BimElement, Language } from '../types/bunyan';

interface BimModelTreeProps {
  lang: Language;
  elements: BimElement[];
  selectedId: string | null;
  hiddenDisciplines: Set<BimDiscipline>;
  onSelectElement: (id: string) => void;
  onToggleDiscipline: (discipline: BimDiscipline) => void;
}

export const BimModelTree: React.FC<BimModelTreeProps> = ({
  lang,
  elements,
  selectedId,
  hiddenDisciplines,
  onSelectElement,
  onToggleDiscipline,
}) => {
  const isAr = lang === 'ar';
  const [expanded, setExpanded] = useState<Record<BimDiscipline, boolean>>({
    structural: true,
    architectural: true,
    mep: true,
    site: false,
  });

  const grouped = useMemo(() => {
    const map: Record<BimDiscipline, BimElement[]> = {
      structural: [],
      architectural: [],
      mep: [],
      site: [],
    };
    for (const el of elements) {
      map[el.discipline]?.push(el);
    }
    return map;
  }, [elements]);

  return (
    <div className="h-full flex flex-col holo-card rounded-2xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-sky-600 dark:text-[#00F0FF]" />
          <span className="text-xs font-bold text-slate-900 dark:text-white">
            {isAr ? 'شجرة نموذج 5D BIM' : '5D BIM Hierarchy'}
          </span>
        </div>
        <span className="text-xs font-mono text-sky-600 dark:text-[#00F0FF]">{elements.length}</span>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {(['structural', 'architectural', 'mep', 'site'] as BimDiscipline[]).map(
          (disc) => {
            const list = grouped[disc];
            const isHidden = hiddenDisciplines.has(disc);
            const isOpen = expanded[disc];

            return (
              <div key={disc} className="rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-2.5 py-2 bg-slate-50/90 dark:bg-[#050B18]/75 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors">
                  <button
                    type="button"
                    onClick={() =>
                      setExpanded((prev) => ({ ...prev, [disc]: !prev[disc] }))
                    }
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 flex-1 text-start"
                  >
                    {isOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    <span>{BIM_DISCIPLINE_LABELS[disc][lang]}</span>
                    <span className="text-[11px] font-mono text-slate-400">
                      ({list.length})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleDiscipline(disc)}
                    className="p-1 rounded text-slate-500 hover:text-[#00F0FF]"
                    title={isHidden ? 'Show discipline' : 'Hide discipline'}
                  >
                    {isHidden ? (
                      <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                    ) : (
                      <Eye className="w-3.5 h-3.5 text-sky-600 dark:text-[#00F0FF]" />
                    )}
                  </button>
                </div>

                {isOpen && (
                  <div className="py-1 space-y-0.5">
                    {list.map((el) => {
                      const active = el.id === selectedId;
                      return (
                        <button
                          key={el.id}
                          type="button"
                          onClick={() => onSelectElement(el.id)}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-xs text-start transition-colors ${
                            active
                              ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] font-semibold'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className="truncate">
                            <span className="font-mono opacity-80 me-1.5">{el.tag}</span>
                            <span>{isAr ? el.name : el.nameEn}</span>
                          </div>
                          <span
                            className={`font-mono text-[11px] shrink-0 ${
                              active ? 'text-amber-100' : 'text-slate-400'
                            }`}
                          >
                            {formatAED(el.estimatedCost, lang)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }
        )}
      </div>
    </div>
  );
};
