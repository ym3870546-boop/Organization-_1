import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  ShieldCheck,
  Square,
  X,
} from 'lucide-react';
import {
  evaluatePlanningChecklist,
  extractPlanningPortalFields,
  loadPlanningChecklistStore,
  type PlanningAttachmentKey,
  type PlanningChecklistStore,
  savePlanningChecklistStore,
} from '../lib/planningAssistant';
import type { Language, Project } from '../types/bunyan';

interface PlanningAssistantCardProps {
  lang: Language;
  projects: Project[];
  selectedProject: Project;
  onSelectProject: (id: string) => void;
  onClose?: () => void;
  isModal?: boolean;
}

export const PlanningAssistantCard: React.FC<PlanningAssistantCardProps> = ({
  lang,
  projects,
  selectedProject,
  onSelectProject,
  onClose,
  isModal = false,
}) => {
  const isAr = lang === 'ar';
  const [checklistStore, setChecklistStore] = useState<PlanningChecklistStore>(() =>
    loadPlanningChecklistStore()
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    savePlanningChecklistStore(checklistStore);
  }, [checklistStore]);

  const fields = useMemo(
    () => extractPlanningPortalFields(selectedProject),
    [selectedProject]
  );

  const missingDataCount = useMemo(
    () => fields.filter((f) => f.isMissing).length,
    [fields]
  );

  const checklist = useMemo(
    () =>
      evaluatePlanningChecklist(
        selectedProject,
        checklistStore[selectedProject.id] || {}
      ),
    [selectedProject, checklistStore]
  );

  const handleCopy = async (key: string, text: string) => {
    if (!text || text === '—') return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Clipboard fallback ignored gracefully in restricted contexts
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1600);
  };

  const handleToggleAttachment = (
    attKey: PlanningAttachmentKey,
    currentChecked: boolean
  ) => {
    setChecklistStore((prev) => ({
      ...prev,
      [selectedProject.id]: {
        ...(prev[selectedProject.id] || {}),
        [attKey]: !currentChecked,
      },
    }));
  };

  const handleCopyAllFields = () => {
    const summary = fields
      .map((f) => `${isAr ? f.labelAr : f.labelEn}: ${f.value}`)
      .join('\n');
    void handleCopy('ALL_PORTAL_FIELDS', summary);
  };

  return (
    <section
      dir={isAr ? 'rtl' : 'ltr'}
      aria-label={
        isAr
          ? 'مساعد معاملات التخطيط والبلدية'
          : 'Planning & Municipality Transaction Assistant'
      }
      className="rounded-2xl bg-white dark:bg-[#060E1F] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 shadow-xl overflow-hidden font-arabic-engine"
    >
      {/* Header Strip */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Building2 className="w-5 h-5 text-sky-600 dark:text-[#38BDF8] shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {isAr
                ? 'مساعد معاملات التخطيط والبلدية (محلي 100%)'
                : 'Planning & Municipality Assistant (100% Local)'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {isAr
                ? 'نسخ فوري للبيانات الأساسية وفحص المرفقات دون تخزين أي كلمات مرور'
                : 'One-click portal field copy and attachment check without credentials'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={selectedProject.id}
            onChange={(e) => onSelectProject(e.target.value)}
            aria-label={isAr ? 'اختيار المشروع' : 'Select Project'}
            className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#040914] text-xs font-medium text-slate-900 dark:text-white max-w-[230px] sm:max-w-[290px] truncate focus:outline-none focus:border-[#38BDF8]"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.projectNumber || p.code} — {isAr ? p.name : p.nameEn}
              </option>
            ))}
          </select>

          {isModal && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق' : 'Close'}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Content Split: 6 Core Copy Fields + 4-Item Attachments Checklist */}
      <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left / Right Primary: 6 Core Portal Fields with 1-Click Copy */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {isAr
                ? 'البيانات الأساسية لبوابات التخطيط والبلدية'
                : 'Core Planning & Municipality Portal Fields'}
              {missingDataCount > 0 && (
                <span className="ms-2 text-[11px] font-medium text-amber-600 dark:text-[#F59E0B] tabular-nums">
                  ({missingDataCount} {isAr ? 'حقول ناقصة' : 'missing'})
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleCopyAllFields}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 dark:bg-[#38BDF8] text-white dark:text-[#040914] text-xs font-bold hover:brightness-110 transition-all whitespace-nowrap shrink-0"
            >
              {copiedKey === 'ALL_PORTAL_FIELDS' ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>
                {copiedKey === 'ALL_PORTAL_FIELDS'
                  ? isAr
                    ? 'تم نسخ الكل'
                    : 'Copied All'
                  : isAr
                    ? 'نسخ جميع البيانات'
                    : 'Copy All'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {fields.map((field) => {
              const isCopied = copiedKey === field.key;
              return (
                <div
                  key={field.key}
                  className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                    field.isMissing
                      ? 'border-rose-400/50 bg-rose-50/70 dark:bg-rose-950/25'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#040914]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isAr ? field.labelAr : field.labelEn}
                    </div>
                    <div
                      className={`text-xs font-semibold truncate mt-0.5 tabular-nums ${
                        field.isMissing
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {field.value}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={field.isMissing}
                    onClick={() => void handleCopy(field.key, field.value)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-[#38BDF8] text-[11px] font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed shrink-0 whitespace-nowrap transition-colors"
                  >
                    {isCopied ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>
                      {isCopied
                        ? isAr
                          ? 'تم'
                          : 'Done'
                        : isAr
                          ? 'نسخ'
                          : 'Copy'}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Attachments Checklist & Missing Documents Alert */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {isAr
                ? 'قائمة فحص مرفقات المعاملة'
                : 'Transaction Attachments Checklist'}
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {checklist.completedCount} / {checklist.totalCount}
            </span>
          </div>

          {/* Alert when any attachment is missing, or green ready notice */}
          {!checklist.isComplete ? (
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/45 border border-amber-400/60 dark:border-[#F59E0B]/55 text-xs text-amber-800 dark:text-[#F59E0B] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold">
                  {isAr
                    ? `تنبيه: يوجد ${checklist.missingCount} مستند ناقص للمعاملة`
                    : `Alert: ${checklist.missingCount} missing attachment(s)`}
                </div>
                <div className="text-[11px] text-amber-700 dark:text-amber-200/90">
                  {isAr ? 'المرفقات الناقصة:' : 'Missing:'}{' '}
                  {isAr
                    ? checklist.missingLabelsAr.join('، ')
                    : checklist.missingLabelsEn.join(', ')}
                </div>
              </div>
            </div>
          ) : (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/45 border border-emerald-400/55 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="font-semibold">
                {isAr
                  ? 'جميع المرفقات الأساسية مكتملة وجاهزة للتقديم.'
                  : 'All 4 required attachments are verified and ready.'}
              </span>
            </div>
          )}

          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#040914] overflow-hidden">
            {checklist.items.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => handleToggleAttachment(item.key, item.checked)}
                className="w-full px-3.5 py-2.5 flex items-start gap-2.5 text-start hover:bg-slate-100/80 dark:hover:bg-slate-800/40 transition-colors"
              >
                {item.checked ? (
                  <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <Square className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        item.checked
                          ? 'text-slate-900 dark:text-white'
                          : 'text-amber-800 dark:text-amber-200'
                      }`}
                    >
                      {isAr ? item.labelAr : item.labelEn}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {item.checked
                        ? isAr
                          ? 'متوفر'
                          : 'Ready'
                        : isAr
                          ? 'ناقص'
                          : 'Missing'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {item.matchedDocumentName
                      ? `${isAr ? 'مرفق مطابق:' : 'Matched:'} ${item.matchedDocumentName}`
                      : isAr
                        ? item.hintAr
                        : item.labelEn}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Zero-Credential Local Security Footer */}
      <div className="px-5 py-2.5 border-t border-slate-200 dark:border-slate-800/90 bg-slate-50/70 dark:bg-[#040914] flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
        <span>
          {isAr
            ? 'أمان محلي 100%: لا يتم طلب أو تخزين أي أسماء مستخدمين أو كلمات مرور لبوابات التخطيط أو البلدية.'
            : '100% Local Security: No government portal usernames or passwords are requested or stored.'}
        </span>
      </div>
    </section>
  );
};

interface PlanningAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  projects: Project[];
  selectedProject: Project;
  onSelectProject: (id: string) => void;
}

export const PlanningAssistantModal: React.FC<PlanningAssistantModalProps> = ({
  isOpen,
  onClose,
  lang,
  projects,
  selectedProject,
  onSelectProject,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#030712]/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-4xl my-auto">
        <PlanningAssistantCard
          lang={lang}
          projects={projects}
          selectedProject={selectedProject}
          onSelectProject={onSelectProject}
          onClose={onClose}
          isModal
        />
      </div>
    </div>
  );
};
