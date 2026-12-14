import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Cloud,
  Database,
  Fingerprint,
  Globe,
  HelpCircle,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
} from 'lucide-react';
import { REGISTRY_ADMIN_NOTES, REGISTRY_PDF_URL } from '../data/seedData';
import {
  Language,
  Project,
  ProjectDocument,
  RateLibraryItem,
  Role,
  ThemeMode,
  UserProfile,
} from '../types/bunyan';
import { DocumentViewerModal } from './DocumentViewerModal';
import { RateLibraryModal } from './RateLibraryModal';
import {
  GlassCard,
  HolographicPanel,
  NeonButton,
  StatusBadge,
} from './design-system/CorePrimitives';

/* ---------------- Accounts & Permissions View ---------------- */
interface AccountsPermissionsViewProps {
  lang: Language;
  projects: Project[];
  userProfile: UserProfile | null;
  currentRole: Role;
  onRoleChangeLocal: (role: Role) => void;
  onOpenAuthModal: () => void;
}

const ROLE_CAPABILITIES: Record<
  Role,
  { titleAr: string; titleEn: string; permsAr: string[]; permsEn: string[] }
> = {
  admin: {
    titleAr: 'مدير النظام والتنفيذ (Admin)',
    titleEn: 'System Administrator',
    permsAr: [
      'إدارة كاملة للسجل الموحد (56 مشروعاً) والحذف والتعديل',
      'اعتماد الميزانيات والمستخلصات ومزامنة Cloud Firestore',
      'إدارة صلاحيات الفريق ومكتبة الأسعار الإماراتية',
    ],
    permsEn: [
      'Full CRUD across 56 projects & municipal transactions',
      'Approve budgets, certificates & Firestore cloud sync',
      'Manage user RBAC roles & UAE Rate Library',
    ],
  },
  engineer: {
    titleAr: 'مهندس BIM وحصر الكميات (Engineer)',
    titleEn: 'BIM & QS Engineer',
    permsAr: [
      'تشغيل محرك 3D/5D BIM واستيراد IFC / DXF / PDF',
      'تنفيذ حصر الكميات الهندسي وتحديث نسب الإنجاز',
      'مراجعة الارتدادات GIS ومعاملات بلدية الشارقة',
    ],
    permsEn: [
      'Operate 3D/5D BIM engine & import IFC/DXF/PDF',
      'Perform PDF quantity takeoff & update phase progress',
      'Audit GIS setbacks & Sharjah Municipality permits',
    ],
  },
  accountant: {
    titleAr: 'مراقب مالي ومستخلصات (Accountant)',
    titleEn: 'Financial Controller',
    permsAr: [
      'إدارة دفعات العقود والمستخلصات وحساب 5% VAT',
      'تصدير تقارير Excel و PDF المالية المعتمدة',
      'متابعة محجوزات الضمان والرصيد المتبقي',
    ],
    permsEn: [
      'Manage payment certificates & 5% UAE VAT schedules',
      'Export corporate A4 financial PDF & Excel BOQ reports',
      'Track retention funds & receivables',
    ],
  },
};

export const AccountsPermissionsView: React.FC<AccountsPermissionsViewProps> = ({
  lang,
  projects,
  userProfile,
  currentRole,
  onRoleChangeLocal,
  onOpenAuthModal,
}) => {
  const isAr = lang === 'ar';

  const engineersList = useMemo(() => {
    const map = new Map<
      string,
      { name: string; cardNo: string; contractor: string; count: number }
    >();
    projects.forEach((p) => {
      const key = `${p.residentEngineer}-${p.engineerCardNo || ''}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
          name: p.residentEngineer,
          cardNo: p.engineerCardNo || '—',
          contractor: p.contractorBranch,
          count: 1,
        });
      }
    });
    return Array.from(map.values());
  }, [projects]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'الحسابات والصلاحيات (RBAC & Cloud Auth)' : 'Accounts & Role Permissions'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'إدارة الحساب السحابي Firebase Auth، التحقق البيومتري، ومصفوفة الصلاحيات الهندسية'
              : 'Manage Firebase Auth cloud account, biometric passkey flag, and engineering RBAC roles'}
          </p>
        </div>

        <NeonButton variant="cyan" icon={Cloud} onClick={onOpenAuthModal}>
          {userProfile
            ? isAr
              ? 'إدارة الحساب السحابي'
              : 'Manage Cloud Account'
            : isAr
              ? 'تسجيل الدخول السحابي'
              : 'Cloud Sign-In'}
        </NeonButton>
      </div>

      {/* Active Account & Role Switcher */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <GlassCard className="lg:col-span-5 p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#00F0FF] to-[#1677FF] text-[#050B18] font-mono font-bold text-lg flex items-center justify-center">
              {(userProfile?.displayName?.[0] || currentRole[0]).toUpperCase()}
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {userProfile?.displayName || (isAr ? 'جلسة العمل المحلية' : 'Local Engineering Session')}
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {userProfile?.email || 'engineering@bunyan-sharjah.ae'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              label={
                userProfile
                  ? isAr
                    ? 'متصل بسحابة Firebase'
                    : 'Firebase Cloud Connected'
                  : isAr
                    ? 'وضع العمل المحلي'
                    : 'Local Workspace Mode'
              }
              tone={userProfile ? 'green' : 'gold'}
            />
            <StatusBadge
              label={
                userProfile?.biometricRegistered
                  ? isAr
                    ? 'بصمة بيومترية مفعلة'
                    : 'Biometric Verified'
                  : isAr
                    ? 'البيومترية اختيارية'
                    : 'Biometric Optional'
              }
              tone="cyan"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-white/10 space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Fingerprint className="w-4 h-4 text-[#00F0FF]" />
                <span>{isAr ? 'الدور الوظيفي النشط:' : 'Active Workspace Role:'}</span>
              </span>
              {userProfile && (
                <span className="text-[10px] font-mono text-emerald-600 dark:text-[#00E5A8]">
                  {isAr ? 'مُدار سحابياً' : 'Cloud Enforced'}
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['admin', 'engineer', 'accountant'] as Role[]).map((r) => {
                const blockedInProd = import.meta.env.PROD && r === 'admin';
                const isDisabled = Boolean(userProfile) || blockedInProd;
                return (
                  <button
                    key={r}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => onRoleChangeLocal(r)}
                    title={
                      blockedInProd
                        ? isAr
                          ? 'صلاحية Admin تتطلب تسجيل الدخول السحابي في بيئة الإنتاج'
                          : 'Admin role requires cloud authentication in production'
                        : undefined
                    }
                    className={`py-2 px-2 rounded-xl border text-xs font-semibold uppercase font-mono transition-all ${
                      currentRole === r
                        ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] border-transparent'
                        : 'bg-slate-50 dark:bg-[#050B18]/70 border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300'
                    } ${isDisabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
            {userProfile && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {isAr
                  ? 'الدور الحالي مُوثق من قواعد أمان Firestore ولا يمكن رفعه محلياً أثناء تسجيل الدخول السحابي.'
                  : 'Your active role is verified and enforced by Firestore security rules while signed in.'}
              </p>
            )}
          </div>
        </GlassCard>

        <div className="lg:col-span-7 grid grid-cols-1 md:grid-cols-3 gap-4">
          {(['admin', 'engineer', 'accountant'] as Role[]).map((r) => {
            const cap = ROLE_CAPABILITIES[r];
            const active = currentRole === r;
            const blockedInProd = import.meta.env.PROD && r === 'admin';
            const canSelectLocally = !userProfile && !blockedInProd;
            return (
              <GlassCard
                key={r}
                onClick={canSelectLocally ? () => onRoleChangeLocal(r) : undefined}
                className={`p-5 space-y-3 ${
                  active ? 'border-sky-500 dark:border-[#00F0FF]' : ''
                } ${canSelectLocally ? 'cursor-pointer' : ''}`}
              >
                <div className="flex items-center justify-between">
                  <UserCheck
                    className={`w-5 h-5 ${
                      active ? 'text-[#00F0FF]' : 'text-slate-400'
                    }`}
                  />
                  {active && <StatusBadge label={isAr ? 'نشط' : 'Active'} tone="cyan" />}
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {isAr ? cap.titleAr : cap.titleEn}
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {(isAr ? cap.permsAr : cap.permsEn).map((line) => (
                    <li key={line} className="flex items-start gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 dark:text-[#00E5A8] shrink-0 mt-0.5" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </GlassCard>
            );
          })}
        </div>
      </div>

      {/* Resident Engineers Registry Directory */}
      <HolographicPanel
        title={isAr ? `سجل المهندسين المقيمين المعتمدين (${engineersList.length})` : `Licensed Resident Engineers (${engineersList.length})`}
        subtitle={isAr ? 'بيانات المهندسين وأرقام البطاقات من سجل بلدية الشارقة' : 'Verified resident engineers & municipal card IDs'}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {engineersList.map((eng) => (
            <div
              key={`${eng.name}-${eng.cardNo}`}
              className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-[#050B18]/70 border border-slate-200 dark:border-white/10 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Users className="w-4 h-4 text-[#00F0FF] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {eng.name}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{eng.contractor}</div>
                </div>
              </div>
              <div className="text-end shrink-0">
                <div className="font-mono text-xs font-semibold text-amber-600 dark:text-[#D6A64F]">
                  {eng.cardNo}
                </div>
                <div className="text-[10px] text-slate-400">
                  {eng.count} {isAr ? 'مشاريع' : 'proj'}
                </div>
              </div>
            </div>
          ))}
        </div>
      </HolographicPanel>
    </div>
  );
};

/* ---------------- Settings & Support View ---------------- */
interface SettingsSupportViewProps {
  lang: Language;
  theme: ThemeMode;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onOpenBackup: () => void;
  rateLibrary: RateLibraryItem[];
  onUpdateRateLibrary: (items: RateLibraryItem[]) => void;
}

const REGISTRY_PDF_DOC: ProjectDocument = {
  id: 'official-sharjah-registry-pdf',
  name: 'السجل الشامل والموحد للمشاريع الهندسية — بلدية مدينة الشارقة.pdf',
  category: 'permit',
  mimeType: 'application/pdf',
  sizeBytes: 648000,
  uploadedAt: '2026',
  localDataUrl: REGISTRY_PDF_URL,
};

export const SettingsSupportView: React.FC<SettingsSupportViewProps> = ({
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
  onOpenBackup,
  rateLibrary,
  onUpdateRateLibrary,
}) => {
  const isAr = lang === 'ar';
  const [rateOpen, setRateOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          {isAr ? 'الإعدادات والدعم الفني' : 'Workspace Settings & Technical Support'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {isAr
            ? 'تخصيص اللغة والمظهر، النسخ الاحتياطي السحابي، مكتبة الأسعار الإماراتية، وملاحظات السجل البلدي'
            : 'Language, theme, cloud backup sync, UAE Rate Library, and Sharjah Municipality guidance'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <GlassCard className="p-5 space-y-3">
          <div className="flex items-center gap-2 text-sky-600 dark:text-[#00F0FF]">
            <Globe className="w-5 h-5" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isAr ? 'اللغة واتجاه الواجهة' : 'Language & RTL'}
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'التبديل الفوري بين العربية RTL والإنجليزية LTR' : 'Switch between Arabic RTL and English LTR'}
          </p>
          <NeonButton variant="ghost" size="sm" onClick={onToggleLang}>
            {lang === 'ar' ? 'التحويل إلى English (LTR)' : 'Switch to العربية (RTL)'}
          </NeonButton>
        </GlassCard>

        <GlassCard className="p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-600 dark:text-[#D6A64F]">
            {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isAr ? 'مظهر النظام' : 'Display Theme'}
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'الوضع الهولوغرافي الليلي أو الوضع النهاري الهندسي' : 'Futuristic Deep Space Navy or Light mode'}
          </p>
          <NeonButton variant="ghost" size="sm" onClick={onToggleTheme}>
            {theme === 'dark'
              ? isAr
                ? 'تفعيل الوضع النهاري'
                : 'Enable Light Mode'
              : isAr
                ? 'تفعيل الوضع الهولوغرافي الليلي'
                : 'Enable Holographic Dark'}
          </NeonButton>
        </GlassCard>

        <GlassCard className="p-5 space-y-3">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-[#00E5A8]">
            <Database className="w-5 h-5" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isAr ? 'النسخ الاحتياطي والمزامنة' : 'Backup & Cloud Sync'}
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'تصدير / استيراد JSON والمزامنة مع Cloud Firestore' : 'JSON export/import & Cloud Firestore sync'}
          </p>
          <NeonButton variant="cyan" size="sm" onClick={onOpenBackup}>
            {isAr ? 'فتح إدارة النسخ السحابي' : 'Open Backup & Sync'}
          </NeonButton>
        </GlassCard>

        <GlassCard className="p-5 space-y-3">
          <div className="flex items-center gap-2 text-blue-600 dark:text-[#3B93FF]">
            <BookOpen className="w-5 h-5" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isAr ? 'مكتبة الأسعار الإماراتية' : 'UAE Rate Library'}
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? `${rateLibrary.length} بنداً معتمداً بالدرهم الإماراتي (AED)` : `${rateLibrary.length} UAE construction rate items`}
          </p>
          <NeonButton variant="gold" size="sm" onClick={() => setRateOpen(true)}>
            {isAr ? 'تحرير مكتبة الأسعار' : 'Edit Rate Library'}
          </NeonButton>
        </GlassCard>
      </div>

      {/* Sharjah Municipality Reference & Admin Notes */}
      <HolographicPanel
        title={isAr ? 'الدعم الفني ومرجع السجل الموحد — بلدية الشارقة' : 'Technical Support & Sharjah Registry Reference'}
        subtitle={isAr ? 'ملاحظات التدقيق الإداري والوصول إلى وثيقة السجل الرسمية' : 'Official audit notes & Sharjah Municipality registry reference'}
        action={
          <NeonButton variant="ghost" size="sm" icon={HelpCircle} onClick={() => setDocOpen(true)}>
            {isAr ? 'عرض السجل الرسمي PDF' : 'View Official Registry PDF'}
          </NeonButton>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {REGISTRY_ADMIN_NOTES.map((note) => (
            <div
              key={note.id}
              className="p-4 rounded-xl bg-slate-50/80 dark:bg-[#050B18]/75 border border-slate-200 dark:border-white/10 space-y-2"
            >
              <div className="text-xs font-bold text-sky-700 dark:text-[#00F0FF]">
                {isAr ? note.titleAr : note.titleEn}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {isAr ? note.bodyAr : note.bodyEn}
              </p>
            </div>
          ))}
        </div>
      </HolographicPanel>

      <RateLibraryModal
        isOpen={rateOpen}
        onClose={() => setRateOpen(false)}
        lang={lang}
        rateLibrary={rateLibrary}
        onUpdateRates={onUpdateRateLibrary}
      />

      <DocumentViewerModal
        docItem={docOpen ? REGISTRY_PDF_DOC : null}
        onClose={() => setDocOpen(false)}
        lang={lang}
      />
    </div>
  );
};
