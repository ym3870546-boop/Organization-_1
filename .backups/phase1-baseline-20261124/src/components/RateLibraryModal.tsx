import React, { useState } from 'react';
import { BookOpen, RotateCcw, X } from 'lucide-react';
import { CATEGORY_LABELS, formatAED } from '../i18n/translations';
import { UAE_RATE_LIBRARY } from '../data/rateLibrary';
import { Language, RateLibraryItem, TakeoffCategory } from '../types/bunyan';

interface RateLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  rateLibrary: RateLibraryItem[];
  onUpdateRates: (next: RateLibraryItem[]) => void;
}

export const RateLibraryModal: React.FC<RateLibraryModalProps> = ({
  isOpen,
  onClose,
  lang,
  rateLibrary,
  onUpdateRates,
}) => {
  const isAr = lang === 'ar';
  const [catFilter, setCatFilter] = useState<'all' | TakeoffCategory>('all');
  const [search, setSearch] = useState('');

  if (!isOpen) return null;

  const filtered = rateLibrary.filter((r) => {
    const matchCat = catFilter === 'all' || r.category === catFilter;
    const q = search.trim().toLowerCase();
    const matchText =
      !q ||
      r.code.toLowerCase().includes(q) ||
      r.name.toLowerCase().includes(q) ||
      r.nameEn.toLowerCase().includes(q);
    return matchCat && matchText;
  });

  const handleRateChange = (id: string, val: number) => {
    onUpdateRates(
      rateLibrary.map((r) =>
        r.id === id ? { ...r, rateAED: Math.max(0, val) } : r
      )
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050B18]/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-5xl h-[85vh] flex flex-col holo-card rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-cyan-500/20">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-cyan-600 dark:text-[#00F0FF]" />
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {isAr
                  ? 'مكتبة أسعار المقاولات الإماراتية (25 بنداً قياسياً — AED)'
                  : 'UAE Standard Construction Rate Library (RL-01 to RL-25)'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'الأسعار مرجعية لسوق الشارقة والإمارات وتُحدّث تلقائياً في جدول 5D BOQ'
                  : 'Sharjah/UAE market unit rates dynamically linked to Takeoff & 5D BIM'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdateRates(UAE_RATE_LIBRARY)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-cyan-500/25 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-400 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-cyan-600 dark:text-[#00F0FF]" />
              <span>{isAr ? 'استعادة الافتراضي' : 'Reset Defaults'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/80"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3 bg-slate-50 dark:bg-slate-800/40">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isAr ? 'بحث برمز البند أو الوصف...' : 'Search RL code or item...'}
            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as 'all' | TakeoffCategory)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          >
            <option value="all">{isAr ? 'جميع التخصصات (25)' : 'All Categories (25)'}</option>
            {(Object.keys(CATEGORY_LABELS) as TakeoffCategory[]).map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c][lang]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-xs text-slate-600 dark:text-slate-300">
              <tr>
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? 'الرمز' : 'Code'}</th>
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? 'التخصص' : 'Category'}</th>
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? 'وصف البند والمواصفة' : 'Item & Spec'}</th>
                <th className="py-2.5 px-4 text-center font-medium">{isAr ? 'الوحدة' : 'Unit'}</th>
                <th className="py-2.5 px-4 text-end font-medium">{isAr ? 'سعر الوحدة (د.إ)' : 'Unit Rate (AED)'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="py-3 px-4 font-mono text-xs font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                    {item.code}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {CATEGORY_LABELS[item.category][lang]}
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {isAr ? item.name : item.nameEn}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {isAr ? item.spec : item.specEn}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center font-mono text-xs text-slate-700 dark:text-slate-300">
                    {item.unit}
                  </td>
                  <td className="py-3 px-4 text-end">
                    <div className="inline-flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={item.rateAED}
                        onChange={(e) => handleRateChange(item.id, Number(e.target.value))}
                        className="w-24 px-2 py-1 text-end rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs font-semibold"
                      />
                      <span className="text-[11px] text-slate-400 font-mono w-20 text-end">
                        {formatAED(item.rateAED, lang)}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
