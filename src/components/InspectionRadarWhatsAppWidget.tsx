import React, { useMemo, useState } from 'react';
import {
  BellRing,
  CalendarPlus,
  CheckCircle2,
  Eye,
  MessageSquareShare,
  Radar,
  Trash2,
} from 'lucide-react';
import {
  auditProjectsPortfolio,
  evaluateInspectionAlerts,
  type InspectionAppointment,
  type InspectionCategory,
} from '../lib/portfolioTools';
import {
  buildNoPhoneWhatsAppUrl,
  buildPersonalWhatsAppSummaryMessage,
  createQuickInspectionAppointment,
  getUpcoming24hInspectionAlerts,
  INSPECTION_TYPE_OPTIONS,
} from '../lib/executiveManagerMode';
import type { Language, Project } from '../types/bunyan';

interface InspectionRadarWhatsAppWidgetProps {
  lang: Language;
  projects: Project[];
  activeProject?: Project;
  appointments: InspectionAppointment[];
  onAddAppointment: (appt: InspectionAppointment) => void;
  onToggleCompleted?: (id: string) => void;
  onDeleteAppointment?: (id: string) => void;
  compact?: boolean;
  onNotify?: (msg: string) => void;
}

export const InspectionRadarWhatsAppWidget: React.FC<
  InspectionRadarWhatsAppWidgetProps
> = ({
  lang,
  projects,
  activeProject,
  appointments,
  onAddAppointment,
  onToggleCompleted,
  onDeleteAppointment,
  compact = false,
  onNotify,
}) => {
  const isAr = lang === 'ar';
  const defaultDate = useMemo(
    () =>
      new Intl.DateTimeFormat('en-CA').format(
        new Date(Date.now() + 12 * 60 * 60 * 1000)
      ),
    []
  );

  const [scheduledDate, setScheduledDate] = useState(defaultDate);
  const [scheduledTime, setScheduledTime] = useState('09:30');
  const [plotNumber, setPlotNumber] = useState(
    () => activeProject?.gisData?.plotNumber || ''
  );
  const [inspectionType, setInspectionType] =
    useState<InspectionCategory>('foundations');
  const [showPreview, setShowPreview] = useState(false);

  const urgent24h = useMemo(
    () => getUpcoming24hInspectionAlerts(appointments),
    [appointments]
  );

  const allUpcoming = useMemo(
    () =>
      evaluateInspectionAlerts(appointments).filter(
        (a) => !a.appointment.completed
      ),
    [appointments]
  );

  const incompleteProjectsCount = useMemo(
    () => auditProjectsPortfolio(projects).incompleteProjectsCount,
    [projects]
  );

  const whatsappMessage = useMemo(
    () => buildPersonalWhatsAppSummaryMessage({ projects, appointments }),
    [projects, appointments]
  );

  const whatsappUrl = useMemo(
    () => buildNoPhoneWhatsAppUrl(whatsappMessage),
    [whatsappMessage]
  );

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPlot = plotNumber.trim() || activeProject?.gisData?.plotNumber || '';
    if (!cleanPlot) {
      onNotify?.(
        isAr
          ? 'يرجى إدخال رقم القطعة لإضافة موعد التفتيش.'
          : 'Please enter the plot number to schedule inspection.'
      );
      return;
    }
    const created = createQuickInspectionAppointment(
      {
        scheduledDate,
        scheduledTime,
        plotNumber: cleanPlot,
        inspectionType,
        fallbackProject: activeProject,
      },
      projects
    );
    onAddAppointment(created);
    onNotify?.(
      isAr
        ? `تمت إضافة ميعاد التفتيش: ${created.titleAr} — قطعة ${created.plotNumber} (${created.scheduledDate} الساعة ${created.scheduledTime}).`
        : `Scheduled inspection: ${created.titleAr} — Plot ${created.plotNumber} (${created.scheduledDate} ${created.scheduledTime}).`
    );
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#040914] text-slate-900 dark:text-slate-100 font-arabic-engine ${
        compact ? 'p-3 space-y-3' : 'p-4 space-y-3.5'
      }`}
    >
      {/* Header + Personal WhatsApp Summary CTA */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Radar className="w-4 h-4 text-[#38BDF8] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
              {isAr
                ? 'رادار التفتيش وملخص الواتساب الشخصي'
                : 'Inspection Radar & Personal WhatsApp Summary'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
              {isAr
                ? `${allUpcoming.length} مواعيد قادمة · ${incompleteProjectsCount} مشاريع ناقصة`
                : `${allUpcoming.length} upcoming · ${incompleteProjectsCount} incomplete projects`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-[#38BDF8]/60 whitespace-nowrap transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{isAr ? (showPreview ? 'إخفاء' : 'معاينة') : 'Preview'}</span>
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#040914] text-xs font-bold hover:brightness-110 whitespace-nowrap transition-all"
          >
            <MessageSquareShare className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isAr ? 'إرسال ملخصي على الواتس' : 'Send My Summary on WhatsApp'}
            </span>
          </a>
        </div>
      </div>

      {/* Prominent 24-Hour Alert Strip */}
      {urgent24h.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-500/10 dark:bg-amber-950/50 border border-amber-500/45 dark:border-[#F59E0B]/60 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-[#F59E0B]">
              <BellRing className="w-4 h-4 shrink-0" />
              <span>
                {isAr
                  ? `تنبيه عاجل: ${urgent24h.length} ميعاد تفتيش قادم خلال 24 ساعة`
                  : `Urgent Alert: ${urgent24h.length} inspection(s) within 24 hours`}
              </span>
            </div>
            <span className="text-[11px] font-mono text-amber-700 dark:text-amber-300 tabular-nums whitespace-nowrap">
              24H
            </span>
          </div>

          <div className="divide-y divide-amber-500/20">
            {urgent24h.slice(0, compact ? 2 : 4).map((item) => (
              <div
                key={item.appointment.id}
                className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white truncate">
                    {item.appointment.titleAr} · {isAr ? 'قطعة' : 'Plot'}{' '}
                    <span className="font-mono tabular-nums">
                      {item.appointment.plotNumber}
                    </span>
                  </div>
                  <div className="text-[11px] text-amber-800 dark:text-amber-200/90 font-mono tabular-nums">
                    {item.appointment.scheduledDate} · {item.appointment.scheduledTime} —{' '}
                    {item.alertLabelAr}
                  </div>
                </div>
                {onToggleCompleted && (
                  <button
                    type="button"
                    onClick={() => onToggleCompleted(item.appointment.id)}
                    title={isAr ? 'تحديد كمكتمل' : 'Mark completed'}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-amber-500/40 text-[11px] font-semibold text-amber-800 dark:text-[#F59E0B] hover:bg-amber-500/15 shrink-0 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{isAr ? 'تم' : 'Done'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Inspection Add Form (Date, Time, Plot No., Inspection Type) */}
      <form
        onSubmit={handleQuickAdd}
        className={`grid gap-2 ${
          compact
            ? 'grid-cols-2'
            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 items-end'
        }`}
      >
        <div className={compact ? '' : 'lg:col-span-3'}>
          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'التاريخ' : 'Date'}
          </label>
          <input
            type="date"
            required
            value={scheduledDate}
            onChange={(e) => setScheduledDate(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081226] text-xs font-mono text-slate-900 dark:text-white tabular-nums"
          />
        </div>

        <div className={compact ? '' : 'lg:col-span-2'}>
          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'الوقت' : 'Time'}
          </label>
          <input
            type="time"
            required
            value={scheduledTime}
            onChange={(e) => setScheduledTime(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081226] text-xs font-mono text-slate-900 dark:text-white tabular-nums"
          />
        </div>

        <div className={compact ? '' : 'lg:col-span-2'}>
          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'رقم القطعة' : 'Plot No.'}
          </label>
          <input
            type="text"
            required
            value={plotNumber}
            onChange={(e) => setPlotNumber(e.target.value)}
            placeholder={isAr ? 'مثال: 512' : 'Plot #'}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081226] text-xs font-mono text-slate-900 dark:text-white tabular-nums"
          />
        </div>

        <div className={compact ? '' : 'lg:col-span-3'}>
          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'نوع التفتيش' : 'Inspection Type'}
          </label>
          <select
            value={inspectionType}
            onChange={(e) =>
              setInspectionType(e.target.value as InspectionCategory)
            }
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#081226] text-xs text-slate-900 dark:text-white"
          >
            {INSPECTION_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {isAr ? opt.labelAr : opt.labelEn}
              </option>
            ))}
          </select>
        </div>

        <div className={compact ? 'col-span-2' : 'lg:col-span-2'}>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#38BDF8] text-[#040914] text-xs font-bold hover:brightness-110 whitespace-nowrap transition-all"
          >
            <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'إضافة ميعاد' : 'Add Inspection'}</span>
          </button>
        </div>
      </form>

      {/* Upcoming Inspections Strip */}
      {allUpcoming.length > 0 && !compact && (
        <div className="divide-y divide-slate-200 dark:divide-slate-800/80 border-t border-slate-200 dark:border-slate-800/80 pt-2">
          {allUpcoming.slice(0, 3).map((item) => (
            <div
              key={item.appointment.id}
              className="py-1.5 flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0 truncate">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {item.appointment.titleAr}
                </span>
                <span className="text-slate-500 dark:text-slate-400 mx-1.5">·</span>
                <span className="font-mono text-sky-700 dark:text-[#38BDF8] tabular-nums">
                  {isAr ? 'قطعة' : 'Plot'} {item.appointment.plotNumber}
                </span>
                <span className="text-slate-500 dark:text-slate-400 mx-1.5">·</span>
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {item.appointment.scheduledDate} {item.appointment.scheduledTime}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-[11px] font-medium whitespace-nowrap ${
                    item.urgency === 'today_morning' || item.urgency === 'within_24h'
                      ? 'text-amber-600 dark:text-[#F59E0B]'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {item.alertLabelAr}
                </span>
                {onDeleteAppointment && (
                  <button
                    type="button"
                    onClick={() => onDeleteAppointment(item.appointment.id)}
                    aria-label={isAr ? 'حذف الموعد' : 'Remove appointment'}
                    className="p-1 rounded text-slate-400 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Optional Message Preview */}
      {showPreview && (
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#071022] text-[11px] whitespace-pre-line leading-6 text-slate-700 dark:text-slate-200 max-h-48 overflow-y-auto">
          {whatsappMessage}
        </div>
      )}
    </div>
  );
};
