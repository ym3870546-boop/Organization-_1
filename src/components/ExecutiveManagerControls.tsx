import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  FileBarChart2,
  KeyRound,
  Lock,
  LogOut,
  SearchCheck,
  ShieldCheck,
  Terminal,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { formatAED } from '../i18n/translations';
import type { InspectionAppointment } from '../lib/portfolioTools';
import {
  changeManagerPin,
  computeManagerFinancialSnapshot,
  DEFAULT_MANAGER_PIN,
  executeManagerQuickCommand,
  hashLocalPin,
  lockManagerMode,
  type ManagerModeState,
  type ManagerQuickCommandKind,
  type ManagerQuickCommandOutput,
  toggleFinancialEditLock,
  toggleProjectDeleteLock,
  unlockManagerMode,
} from '../lib/executiveManagerMode';
import type {
  GovernmentTransaction,
  Language,
  Project,
  RateLibraryItem,
  WorkspaceRoute,
} from '../types/bunyan';
import { InspectionRadarWhatsAppWidget } from './InspectionRadarWhatsAppWidget';
import {
  QuickAuditAndBoqWidget,
  type QuickAuditBoqTab,
} from './QuickAuditAndBoqWidget';

/* ============================================================================
 * 1. COMPACT MANAGER PIN MODAL (LOGIN & LOCAL PIN CHANGE)
 * ========================================================================== */

interface ManagerPinModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  managerState: ManagerModeState;
  onUpdateState: (next: ManagerModeState) => void;
  initialView?: 'unlock' | 'change_pin';
}

export const ManagerPinModal: React.FC<ManagerPinModalProps> = ({
  isOpen,
  onClose,
  lang,
  managerState,
  onUpdateState,
  initialView = 'unlock',
}) => {
  const isAr = lang === 'ar';
  const [mode, setMode] = useState<'unlock' | 'change_pin'>(initialView);
  const [pinInput, setPinInput] = useState('');
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(managerState.isActive ? 'change_pin' : initialView);
    setPinInput('');
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [isOpen, initialView, managerState.isActive]);

  if (!isOpen) return null;

  const isUsingDefaultPin =
    managerState.pinHash === hashLocalPin(DEFAULT_MANAGER_PIN);

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = unlockManagerMode(managerState, pinInput);
    if (!res.ok) {
      setErrorMsg(isAr ? res.errorAr || 'خطأ في الرقم السري' : res.errorEn || 'Invalid PIN');
      return;
    }
    onUpdateState(res.state);
    onClose();
  };

  const handleChangePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (newPinInput.trim() !== confirmPinInput.trim()) {
      setErrorMsg(
        isAr ? 'الرقم السري الجديد غير متطابق.' : 'New PIN and confirmation do not match.'
      );
      return;
    }
    const res = changeManagerPin(managerState, currentPinInput, newPinInput);
    if (!res.ok) {
      setErrorMsg(
        isAr ? res.errorAr || 'تعذر تغيير الرقم السري' : res.errorEn || 'Could not update PIN'
      );
      return;
    }
    onUpdateState(res.state);
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
    setSuccessMsg(
      isAr
        ? 'تم تحديث الرقم السري المحلي بنجاح.'
        : 'Local Manager PIN updated successfully.'
    );
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030712]/80 backdrop-blur-sm p-4 font-arabic-engine"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#071022] border border-slate-800 shadow-2xl overflow-hidden text-slate-100">
        {/* Top bar */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/90">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-[#F59E0B] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                {isAr ? 'وضع المدير العام (محلي)' : 'Executive Manager Mode (Local)'}
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {isAr
                  ? 'صلاحيات تنفيذية وقفل البيانات المالية 100% محلياً'
                  : '100% local executive controls & financial locks'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#040914] border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('unlock');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`py-2 px-3 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                mode === 'unlock'
                  ? 'bg-slate-800 text-[#38BDF8]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {managerState.isActive
                ? isAr
                  ? 'حالة الجلسة'
                  : 'Session Active'
                : isAr
                  ? 'دخول المدير'
                  : 'Manager Unlock'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('change_pin');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`py-2 px-3 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                mode === 'change_pin'
                  ? 'bg-slate-800 text-[#F59E0B]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isAr ? 'تغيير الرقم السري' : 'Change PIN'}
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-950/60 border border-rose-500/35 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/35 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {mode === 'unlock' ? (
            managerState.isActive ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#040914] border border-slate-800 space-y-1.5 text-xs">
                  <div className="font-semibold text-emerald-400">
                    {isAr
                      ? 'وضع المدير العام مفعل حالياً في هذا المتصفح'
                      : 'Executive Manager Mode is currently active'}
                  </div>
                  <div className="text-slate-400">
                    {isAr
                      ? 'يمكنك التحكم بأقفال المالية وحذف المشاريع وتنفيذ الأوامر السريعة من الشريط التنفيذي.'
                      : 'Manage financial/delete locks and quick executive commands from the executive bar.'}
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateState(lockManagerMode(managerState));
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-500/40 text-rose-300 hover:bg-rose-950/50 text-xs font-semibold whitespace-nowrap transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{isAr ? 'قفل وضع المدير' : 'Lock Session'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl bg-[#38BDF8] text-[#040914] text-xs font-bold hover:brightness-110 whitespace-nowrap transition-all"
                  >
                    {isAr ? 'متابعة' : 'Continue'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleUnlockSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    {isAr ? 'الرقم السري المحلي (PIN)' : 'Local Manager PIN'}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    autoFocus
                    maxLength={8}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="••••"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#040914] border border-slate-700 focus:border-[#38BDF8] focus:outline-none text-center text-lg font-mono tracking-[0.4em] text-white tabular-nums"
                  />
                  {isUsingDefaultPin && (
                    <p className="mt-2 text-[11px] text-slate-400">
                      {isAr
                        ? 'الرقم السري الافتراضي: 1234 — يُنصح بتغييره بعد الدخول.'
                        : 'Default PIN: 1234 — you can change it from the Change PIN tab.'}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap transition-colors"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#F59E0B] text-[#040914] text-xs font-bold hover:brightness-110 whitespace-nowrap transition-all"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{isAr ? 'تفعيل وضع المدير' : 'Unlock Manager Mode'}</span>
                  </button>
                </div>
              </form>
            )
          ) : (
            <form onSubmit={handleChangePinSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {isAr ? 'الرقم السري الحالي' : 'Current PIN'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  required
                  value={currentPinInput}
                  onChange={(e) => setCurrentPinInput(e.target.value)}
                  placeholder="••••"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#040914] border border-slate-700 focus:border-[#F59E0B] focus:outline-none text-sm font-mono tracking-widest text-white tabular-nums"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {isAr ? 'الرقم الجديد (4-8 أرقام)' : 'New PIN (4-8 digits)'}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    required
                    value={newPinInput}
                    onChange={(e) => setNewPinInput(e.target.value)}
                    placeholder="••••"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#040914] border border-slate-700 focus:border-[#F59E0B] focus:outline-none text-sm font-mono tracking-widest text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {isAr ? 'تأكيد الرقم الجديد' : 'Confirm New PIN'}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    required
                    value={confirmPinInput}
                    onChange={(e) => setConfirmPinInput(e.target.value)}
                    placeholder="••••"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#040914] border border-slate-700 focus:border-[#F59E0B] focus:outline-none text-sm font-mono tracking-widest text-white tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap transition-colors"
                >
                  {isAr ? 'إغلاق' : 'Close'}
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#38BDF8] text-[#040914] text-xs font-bold hover:brightness-110 whitespace-nowrap transition-all"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{isAr ? 'حفظ الرقم الجديد' : 'Save New PIN'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. COMPACT EXECUTIVE MANAGER MINI-DASHBOARD PANEL
 * ========================================================================== */

interface ExecutiveManagerPanelProps {
  lang: Language;
  projects: Project[];
  activeProject?: Project;
  rateLibrary?: RateLibraryItem[];
  transactions: GovernmentTransaction[];
  appointments: InspectionAppointment[];
  onAddAppointment: (appt: InspectionAppointment) => void;
  onToggleAppointment?: (id: string) => void;
  onDeleteAppointment?: (id: string) => void;
  managerState: ManagerModeState;
  onUpdateState: (next: ManagerModeState) => void;
  onOpenPinSettings: () => void;
  onSelectProject?: (id: string) => void;
  onNavigate: (route: WorkspaceRoute) => void;
  onApproveTransactions: (ids: string[]) => number;
  onNotify?: (msg: string) => void;
}

export const ExecutiveManagerPanel: React.FC<ExecutiveManagerPanelProps> = ({
  lang,
  projects,
  activeProject,
  rateLibrary,
  transactions,
  appointments,
  onAddAppointment,
  onToggleAppointment,
  onDeleteAppointment,
  managerState,
  onUpdateState,
  onOpenPinSettings,
  onSelectProject,
  onNavigate,
  onApproveTransactions,
  onNotify,
}) => {
  const isAr = lang === 'ar';
  const [quickToolTab, setQuickToolTab] = useState<QuickAuditBoqTab>('auditor');
  const [commandInput, setCommandInput] = useState('');
  const [lastOutput, setLastOutput] = useState<ManagerQuickCommandOutput | null>(
    null
  );

  const financial = useMemo(
    () => computeManagerFinancialSnapshot(projects),
    [projects]
  );

  const pendingTxCount = useMemo(
    () => transactions.filter((t) => t.status !== 'approved').length,
    [transactions]
  );

  if (!managerState.isActive) return null;

  const runQuickCommand = (cmd: ManagerQuickCommandKind | string) => {
    const out = executeManagerQuickCommand(cmd, {
      projects,
      transactions,
      state: managerState,
    });

    if (out.kind === 'approve_transactions' && out.pendingTransactionIds.length > 0) {
      const updatedCount = onApproveTransactions(out.pendingTransactionIds);
      out.summaryAr = `تم اعتماد ${updatedCount} معاملة بلدية معلقة وتحديث حالة السجل المحلي بنجاح.`;
      out.summaryEn = `Approved ${updatedCount} pending municipal transactions locally.`;
    }

    if (out.suggestedLockPatch) {
      onUpdateState({
        ...managerState,
        ...out.suggestedLockPatch,
      });
    }

    if (out.kind === 'audit_gaps') {
      setQuickToolTab('auditor');
    }

    setLastOutput(out);
    onNotify?.(isAr ? out.summaryAr : out.summaryEn);
  };

  const handleCommandFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim()) return;
    runQuickCommand(commandInput);
    setCommandInput('');
  };

  return (
    <section
      dir={isAr ? 'rtl' : 'ltr'}
      aria-label={isAr ? 'لوحة المدير العام المصغرة' : 'Executive Manager Mini Dashboard'}
      className="rounded-2xl bg-[#060E1F] print:bg-white border border-slate-800 print:border-none text-slate-100 print:text-slate-900 shadow-xl print:shadow-none overflow-hidden font-arabic-engine"
    >
      {/* Top Executive Bar */}
      <div className="px-4 py-3 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldCheck className="w-4 h-4 text-[#F59E0B] shrink-0" />
          <h2 className="text-sm font-bold text-white whitespace-nowrap">
            {isAr ? 'وضع المدير العام' : 'Executive Manager Console'}
          </h2>
          <span className="text-xs text-slate-400 truncate hidden sm:inline">
            · {isAr ? 'تحكم مالي وإداري محلي مباشر' : 'Direct local financial & portfolio governance'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenPinSettings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 hover:border-[#F59E0B]/60 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
          >
            <KeyRound className="w-3.5 h-3.5 text-[#F59E0B]" />
            <span>{isAr ? 'تغيير PIN' : 'Change PIN'}</span>
          </button>
          <button
            type="button"
            onClick={() => onUpdateState(lockManagerMode(managerState))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/35 text-xs font-medium text-rose-300 hover:bg-rose-950/50 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{isAr ? 'قفل الجلسة' : 'Lock Mode'}</span>
          </button>
        </div>
      </div>

      {/* 1. Financial Portfolio Summary Grid (Single-Level Hairline Cells) */}
      <div className="grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x rtl:md:divide-x-reverse divide-slate-800/80 border-b border-slate-800/90 bg-[#040914]/60 no-print">
        <div className="px-4 py-3 space-y-0.5">
          <div className="text-[11px] text-slate-400">
            {isAr ? 'إجمالي قيمة العقود' : 'Total Contract Value'}
          </div>
          <div className="text-sm sm:text-base font-bold font-mono text-[#38BDF8] tabular-nums">
            {formatAED(financial.totalBudgetAED, lang)}
          </div>
          <div className="text-[11px] text-slate-400 tabular-nums">
            {financial.totalProjects} {isAr ? 'مشروع' : 'projects'} ·{' '}
            {financial.suspendedProjectsCount} {isAr ? 'موقوف' : 'suspended'}
          </div>
        </div>

        <div className="px-4 py-3 space-y-0.5">
          <div className="text-[11px] text-slate-400">
            {isAr ? 'المستخلصات المفوترة' : 'Certified / Invoiced'}
          </div>
          <div className="text-sm sm:text-base font-bold font-mono text-white tabular-nums">
            {formatAED(financial.totalInvoicedAED, lang)}
          </div>
          <div className="text-[11px] text-slate-400 tabular-nums">
            {financial.invoicingRatePct}% {isAr ? 'من إجمالي العقود' : 'of contracts'}
          </div>
        </div>

        <div className="px-4 py-3 space-y-0.5">
          <div className="text-[11px] text-slate-400">
            {isAr ? 'إجمالي المدفوع والمحصل' : 'Total Paid / Collected'}
          </div>
          <div className="text-sm sm:text-base font-bold font-mono text-emerald-400 tabular-nums">
            {formatAED(financial.totalPaidAED, lang)}
          </div>
          <div className="text-[11px] text-slate-400 tabular-nums">
            {isAr ? 'نسبة التحصيل' : 'Collection'} {financial.collectionRatePct}%
          </div>
        </div>

        <div className="px-4 py-3 space-y-0.5">
          <div className="text-[11px] text-slate-400">
            {isAr ? 'الرصيد المتبقي والضمان' : 'Remaining & Retention'}
          </div>
          <div className="text-sm sm:text-base font-bold font-mono text-[#F59E0B] tabular-nums">
            {formatAED(financial.totalRemainingAED, lang)}
          </div>
          <div className="text-[11px] text-slate-400 tabular-nums">
            {isAr ? 'ضمان محجوز:' : 'Retention:'}{' '}
            {formatAED(financial.totalRetentionAED, lang)}
          </div>
        </div>

        <div className="col-span-2 md:col-span-1 px-4 py-3 space-y-0.5">
          <div className="text-[11px] text-slate-400">
            {isAr ? 'توزيع الشركتين' : 'Company Breakdown'}
          </div>
          <div className="text-xs font-medium text-slate-200 tabular-nums">
            {isAr ? 'واحة المدام:' : 'Al Madam:'}{' '}
            <span className="font-mono text-[#38BDF8]">
              {financial.wahatAlMadamCount}
            </span>
            {' · '}
            {isAr ? 'الابتكار:' : 'Al Ibtikar:'}{' '}
            <span className="font-mono text-[#F59E0B]">
              {financial.alIbtikarCount}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 tabular-nums">
            {financial.zeroBudgetCount > 0
              ? isAr
                ? `${financial.zeroBudgetCount} مشاريع بقيمة 0 د.إ`
                : `${financial.zeroBudgetCount} zero-budget projects`
              : isAr
                ? 'كافة العقود مسعرة'
                : 'All contracts priced'}
          </div>
        </div>
      </div>

      {/* 2. Quick Administrative Command Bar + Security Lock Controls */}
      <div className="px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3 no-print">
        {/* Quick Admin Commands */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-400 whitespace-nowrap">
            {isAr ? 'أوامر إدارية سريعة:' : 'Quick Commands:'}
          </span>

          <button
            type="button"
            onClick={() => runQuickCommand('manager_report')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1730] hover:bg-[#112244] border border-slate-700 hover:border-[#38BDF8]/60 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap"
          >
            <FileBarChart2 className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>{isAr ? 'تقرير المدير' : 'Manager Report'}</span>
          </button>

          <button
            type="button"
            onClick={() => runQuickCommand('audit_gaps')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1730] hover:bg-[#112244] border border-slate-700 hover:border-[#F59E0B]/60 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap"
          >
            <SearchCheck className="w-3.5 h-3.5 text-[#F59E0B]" />
            <span>{isAr ? 'فحص النواقص' : 'Gap Audit'}</span>
          </button>

          <button
            type="button"
            onClick={() => runQuickCommand('approve_transactions')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1730] hover:bg-[#112244] border border-slate-700 hover:border-emerald-500/60 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap"
          >
            <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {isAr ? 'اعتماد المعاملات' : 'Approve Transactions'}
              {pendingTxCount > 0 ? ` (${pendingTxCount})` : ''}
            </span>
          </button>

          <form onSubmit={handleCommandFormSubmit} className="flex items-center gap-1.5">
            <div className="relative">
              <Terminal className="w-3.5 h-3.5 text-slate-500 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none" />
              <input
                type="text"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder={
                  isAr ? 'أمر سريع (مثال: فحص النواقص)...' : 'Quick command...'
                }
                className="ps-8 pe-3 py-1.5 rounded-lg bg-[#040914] border border-slate-800 focus:border-[#38BDF8] focus:outline-none text-xs text-slate-200 w-44 sm:w-52"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-[#38BDF8]/15 hover:bg-[#38BDF8]/25 border border-[#38BDF8]/30 text-xs font-semibold text-[#38BDF8] whitespace-nowrap transition-colors"
            >
              {isAr ? 'تنفيذ' : 'Run'}
            </button>
          </form>
        </div>

        {/* Lock / Unlock Switches: Financial Edit & Project Delete */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const next = toggleFinancialEditLock(managerState);
              onUpdateState(next);
              onNotify?.(
                next.financialEditLocked
                  ? isAr
                    ? 'تم قفل تعديل البيانات المالية والمستخلصات.'
                    : 'Financial data editing locked.'
                  : isAr
                    ? 'تم فتح صلاحية تعديل البيانات المالية.'
                    : 'Financial data editing unlocked.'
              );
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
              managerState.financialEditLocked
                ? 'bg-amber-950/50 border-[#F59E0B]/50 text-[#F59E0B]'
                : 'bg-[#0B1730] border-slate-700 text-slate-200 hover:border-slate-500'
            }`}
          >
            {managerState.financialEditLocked ? (
              <Lock className="w-3.5 h-3.5" />
            ) : (
              <Unlock className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span>
              {isAr
                ? managerState.financialEditLocked
                  ? 'تعديل المالية: مقفل'
                  : 'تعديل المالية: مفتوح'
                : managerState.financialEditLocked
                  ? 'Financial Edit: Locked'
                  : 'Financial Edit: Open'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = toggleProjectDeleteLock(managerState);
              onUpdateState(next);
              onNotify?.(
                next.projectDeleteLocked
                  ? isAr
                    ? 'تم تفعيل قفل حماية المشاريع من الحذف.'
                    : 'Project deletion locked.'
                  : isAr
                    ? 'تم فتح صلاحية حذف المشاريع للمدير العام.'
                    : 'Project deletion unlocked for Executive Manager.'
              );
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
              managerState.projectDeleteLocked
                ? 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
            }`}
          >
            {managerState.projectDeleteLocked ? (
              <Lock className="w-3.5 h-3.5" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            <span>
              {isAr
                ? managerState.projectDeleteLocked
                  ? 'حذف المشاريع: مقفل'
                  : 'حذف المشاريع: مفتوح'
                : managerState.projectDeleteLocked
                  ? 'Project Delete: Locked'
                  : 'Project Delete: Open'}
            </span>
          </button>
        </div>
      </div>

      {/* 3. Live Command Execution Digest Strip */}
      {lastOutput && (
        <div className="px-4 py-3 border-t border-slate-800/90 bg-[#040914] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs no-print">
          <div className="space-y-1 min-w-0">
            <div className="font-bold text-[#38BDF8]">
              {isAr ? lastOutput.titleAr : lastOutput.titleEn}
            </div>
            <div className="text-slate-200">
              {isAr ? lastOutput.summaryAr : lastOutput.summaryEn}
            </div>
            {(isAr ? lastOutput.highlightsAr : lastOutput.highlightsEn).map(
              (line, idx) => (
                <div key={idx} className="text-[11px] text-slate-400">
                  • {line}
                </div>
              )
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {lastOutput.recommendedRoute && (
              <button
                type="button"
                onClick={() => onNavigate(lastOutput.recommendedRoute!)}
                className="px-3 py-1.5 rounded-lg bg-[#38BDF8] text-[#040914] text-xs font-bold hover:brightness-110 whitespace-nowrap"
              >
                {isAr ? 'فتح الشاشة المختصة' : 'Open View'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setLastOutput(null)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-white text-xs whitespace-nowrap"
            >
              {isAr ? 'إخفاء' : 'Dismiss'}
            </button>
          </div>
        </div>
      )}

      {/* 4. Local Inspection Radar & Phone-Free Personal WhatsApp Summary */}
      <div className="px-4 py-3 border-t border-slate-800/90 no-print">
        <InspectionRadarWhatsAppWidget
          lang={lang}
          projects={projects}
          activeProject={activeProject}
          appointments={appointments}
          onAddAppointment={onAddAppointment}
          onToggleCompleted={onToggleAppointment}
          onDeleteAppointment={onDeleteAppointment}
          onNotify={onNotify}
        />
      </div>

      {/* 5. Local Auto Data Auditor & Parametric Quick BOQ Calculator */}
      <div className="px-4 py-3 border-t border-slate-800/90 print:border-none print:p-0">
        <QuickAuditAndBoqWidget
          lang={lang}
          projects={projects}
          activeProject={activeProject}
          rateLibrary={rateLibrary}
          activeTab={quickToolTab}
          onTabChange={setQuickToolTab}
          onSelectProject={onSelectProject}
          onNavigate={onNavigate}
          onNotify={onNotify}
        />
      </div>
    </section>
  );
};
