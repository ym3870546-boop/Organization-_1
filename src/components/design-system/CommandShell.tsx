import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Bell,
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Cpu,
  Database,
  FileBarChart2,
  FileSpreadsheet,
  FolderKanban,
  Globe,
  Landmark,
  Layers,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { InspectionAppointment } from '../../lib/portfolioTools';
import {
  AlertItem,
  GovernmentTransaction,
  Language,
  Project,
  Role,
  ThemeMode,
  UserProfile,
  WorkspaceRoute,
} from '../../types/bunyan';
import { InspectionRadarWhatsAppWidget } from '../InspectionRadarWhatsAppWidget';
import { AlertPanel } from './AlertPanel';

export interface NavGroupItem {
  id: WorkspaceRoute;
  labelAr: string;
  labelEn: string;
  icon: typeof LayoutDashboard;
  badge?: string | number;
}

export interface NavGroupSection {
  id: string;
  titleAr: string;
  titleEn: string;
  items: NavGroupItem[];
}

export const SIDEBAR_NAV_GROUPS: NavGroupSection[] = [
  {
    id: 'main',
    titleAr: 'الرئيسية',
    titleEn: 'Main',
    items: [
      { id: 'dashboard', labelAr: 'لوحة التحكم', labelEn: 'Dashboard', icon: LayoutDashboard },
      {
        id: 'executive',
        labelAr: 'مركز القيادة التنفيذي',
        labelEn: 'Executive Command',
        icon: Cpu,
      },
    ],
  },
  {
    id: 'projects_data',
    titleAr: 'المشاريع والبيانات',
    titleEn: 'Projects & Data',
    items: [
      { id: 'projects', labelAr: 'المشاريع والعقود', labelEn: 'Projects & Contracts', icon: FolderKanban },
      {
        id: 'financials',
        labelAr: 'الملخص المالي والمستخلصات',
        labelEn: 'Financials & Claims',
        icon: Wallet,
      },
      {
        id: 'documents',
        labelAr: 'أرشيف المخططات والوثائق',
        labelEn: 'Drawings & Docs Archive',
        icon: Archive,
      },
      {
        id: 'reports',
        labelAr: 'مركز التقارير واللوائح',
        labelEn: 'Reports & Regulations',
        icon: FileBarChart2,
      },
    ],
  },
  {
    id: 'bim_engineering',
    titleAr: 'الهندسة والنمذجة (BIM)',
    titleEn: 'Engineering & BIM',
    items: [
      {
        id: 'bim3d',
        labelAr: 'استوديو الحصر و BIM 3D',
        labelEn: '3D BIM & Quantity Studio',
        icon: Box,
      },
      { id: 'bim5d', labelAr: 'محاكي BIM 5D', labelEn: '5D BIM Simulator', icon: Layers },
      {
        id: 'pdf_studio',
        labelAr: 'المحرر الهندسي و PDF',
        labelEn: 'Engineering PDF Studio',
        icon: FileSpreadsheet,
      },
      { id: 'gis', labelAr: 'مستكشف الأقمار GIS', labelEn: 'GIS Satellite Explorer', icon: Compass },
    ],
  },
  {
    id: 'admin_settings',
    titleAr: 'الإدارة والإعدادات',
    titleEn: 'Admin & Settings',
    items: [
      {
        id: 'government',
        labelAr: 'بوابة البلدية والجهات',
        labelEn: 'Municipality & Gov Portal',
        icon: Landmark,
      },
      {
        id: 'accounts',
        labelAr: 'الحسابات والصلاحيات',
        labelEn: 'Accounts & Permissions',
        icon: Users,
      },
      {
        id: 'settings',
        labelAr: 'الإعدادات والدعم الفني',
        labelEn: 'Settings & Tech Support',
        icon: Settings,
      },
    ],
  },
];

/* ---------------- SearchComponent ---------------- */
interface SearchComponentProps {
  lang: Language;
  projects: Project[];
  transactions: GovernmentTransaction[];
  onSelectProject: (id: string) => void;
  onNavigate: (route: WorkspaceRoute) => void;
}

export const SearchComponent: React.FC<SearchComponentProps> = ({
  lang,
  projects,
  transactions,
  onSelectProject,
  onNavigate,
}) => {
  const isAr = lang === 'ar';
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { projects: [], transactions: [] };
    const matchedProjects = projects
      .filter(
        (p) =>
          (p.projectNumber || '').toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.nameEn.toLowerCase().includes(q) ||
          p.permitNumber.toLowerCase().includes(q) ||
          p.gisData.plotNumber.toLowerCase().includes(q) ||
          p.gisData.sectorName.toLowerCase().includes(q) ||
          p.residentEngineer.toLowerCase().includes(q)
      )
      .slice(0, 6);

    const matchedTx = transactions
      .filter(
        (t) =>
          t.transactionNumber.toLowerCase().includes(q) ||
          t.serviceName.toLowerCase().includes(q) ||
          t.reviewEngineer.toLowerCase().includes(q)
      )
      .slice(0, 3);

    return { projects: matchedProjects, transactions: matchedTx };
  }, [query, projects, transactions]);

  const hasResults = results.projects.length > 0 || results.transactions.length > 0;

  return (
    <div ref={containerRef} className="relative flex-1 max-w-md">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 dark:text-[#00F0FF]/70 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={
            isAr
              ? 'بحث فوري في المشاريع، الرخص، القطع، المعاملات...'
              : 'Search projects, permits, plots, transactions...'
          }
          className="w-full ps-9 pe-8 py-2 rounded-xl border border-slate-200 dark:border-[#00F0FF]/20 bg-slate-50/90 dark:bg-[#050B18]/75 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-sky-500 dark:focus:border-[#00F0FF] transition-colors"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute top-1/2 -translate-y-1/2 end-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-white"
            aria-label="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && query.trim().length > 0 && (
        <div className="absolute top-full mt-2 inset-x-0 z-50 rounded-2xl holo-card border border-slate-200 dark:border-[#00F0FF]/30 shadow-2xl overflow-hidden max-h-96 overflow-y-auto p-2 space-y-2">
          {!hasResults ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {isAr ? 'لا توجد نتائج مطابقة لبحثك.' : 'No matching records found.'}
            </div>
          ) : (
            <>
              {results.projects.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {isAr ? 'المشاريع الهندسية' : 'Projects'}
                  </div>
                  {results.projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onSelectProject(p.id);
                        onNavigate('projects');
                        setOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-sky-500/10 dark:hover:bg-[#00F0FF]/10 text-start transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {isAr ? p.name : p.nameEn}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          {p.projectNumber || p.code} · {p.gisData.sectorName} ·{' '}
                          {isAr ? 'قطعة' : 'Plot'} {p.gisData.plotNumber}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-sky-600 dark:text-[#00F0FF] shrink-0">
                        {p.permitNumber}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.transactions.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {isAr ? 'المعاملات الحكومية' : 'Municipal Transactions'}
                  </div>
                  {results.transactions.map((tx) => (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => {
                        onSelectProject(tx.projectId);
                        onNavigate('government');
                        setOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-sky-500/10 dark:hover:bg-[#00F0FF]/10 text-start transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {tx.serviceName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          {tx.transactionNumber} · {tx.reviewEngineer}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

/* ---------------- NotificationCenter ---------------- */
interface NotificationCenterProps {
  lang: Language;
  projects: Project[];
  activeProject: Project;
  alerts: AlertItem[];
  appointments?: InspectionAppointment[];
  onAddAppointment?: (appt: InspectionAppointment) => void;
  onToggleAppointment?: (id: string) => void;
  onSelectProject: (id: string) => void;
  onNavigate: (route: WorkspaceRoute) => void;
  onNotify?: (msg: string) => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  lang,
  projects,
  activeProject,
  alerts,
  appointments = [],
  onAddAppointment,
  onToggleAppointment,
  onSelectProject,
  onNavigate,
  onNotify,
}) => {
  const isAr = lang === 'ar';
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const criticalCount = alerts.filter((a) => a.severity === 'critical').length;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={isAr ? 'مركز التنبيهات' : 'Notifications'}
        className="relative p-2 rounded-xl border border-slate-200 dark:border-[#00F0FF]/20 bg-white/80 dark:bg-[#101B30]/75 hover:border-sky-500 dark:hover:border-[#00F0FF]/50 text-slate-700 dark:text-slate-200 transition-colors"
      >
        <Bell className="w-4 h-4" />
        {alerts.length > 0 && (
          <span
            className={`absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-mono font-bold flex items-center justify-center text-white ${
              criticalCount > 0 ? 'bg-[#FF405C]' : 'bg-[#1677FF]'
            }`}
          >
            {alerts.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute top-full mt-2 end-0 w-[350px] sm:w-[440px] z-50 rounded-2xl holo-card border border-slate-200 dark:border-[#00F0FF]/30 shadow-2xl p-4 space-y-3 max-h-[82vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-2.5">
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              {isAr ? `مركز التنبيهات الهندسية (${alerts.length})` : `Engineering Alerts (${alerts.length})`}
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate('government');
              }}
              className="text-[11px] text-sky-600 dark:text-[#00F0FF] hover:underline"
            >
              {isAr ? 'فتح البوابة' : 'Open Portal'}
            </button>
          </div>

          {onAddAppointment && (
            <InspectionRadarWhatsAppWidget
              lang={lang}
              projects={projects}
              activeProject={activeProject}
              appointments={appointments}
              onAddAppointment={onAddAppointment}
              onToggleCompleted={onToggleAppointment}
              compact
              onNotify={onNotify}
            />
          )}

          <div className="max-h-72 overflow-y-auto">
            <AlertPanel
              lang={lang}
              alerts={alerts}
              onSelectProject={(id) => {
                onSelectProject(id);
                setOpen(false);
              }}
              onNavigate={(r) => {
                onNavigate(r);
                setOpen(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------------- SidebarNavigation ---------------- */
interface SidebarNavigationProps {
  lang: Language;
  activeRoute: WorkspaceRoute;
  onNavigate: (route: WorkspaceRoute) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  projectsCount: number;
  suspendedCount: number;
}

export const SidebarNavigation: React.FC<SidebarNavigationProps> = ({
  lang,
  activeRoute,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  projectsCount,
  suspendedCount,
}) => {
  const isAr = lang === 'ar';
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    main: true,
    projects_data: true,
    bim_engineering: true,
    admin_settings: true,
  });

  const CollapseArrow = isAr
    ? collapsed
      ? ChevronLeft
      : ChevronRight
    : collapsed
      ? ChevronRight
      : ChevronLeft;

  const sidebarBody = (
    <div className="h-full flex flex-col holo-glass border border-slate-200/80 dark:border-[#00F0FF]/20 rounded-2xl shadow-2xl overflow-hidden">
      {/* Brand Strip */}
      <div className="px-4 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="flex items-center gap-2.5 min-w-0 text-start"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-200 via-[#00F0FF] to-[#1677FF] p-[1px] shrink-0 shadow-md shadow-cyan-500/20">
            <div className="w-full h-full rounded-[11px] bg-[#080F1F] flex items-center justify-center">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <defs>
                  <linearGradient id="sidebarSilverMark" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#F8FAFC" />
                    <stop offset="55%" stopColor="#CBD5E1" />
                    <stop offset="100%" stopColor="#94A3B8" />
                  </linearGradient>
                </defs>
                <path d="M12 2.5L20 7.2V16.8L12 21.5L4 16.8V7.2L12 2.5Z" stroke="url(#sidebarSilverMark)" strokeWidth="1.6" />
                <path d="M12 2.5V12M12 12L20 7.2M12 12L4 7.2M12 12V21.5" stroke="#00F0FF" strokeWidth="1.3" />
              </svg>
            </div>
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="font-display text-sm font-bold tracking-tight text-slate-900 dark:bunyan-silver-text truncate">
                {isAr ? 'بنيان | 5D BIM' : 'BUNYAN | 5D BIM'}
              </div>
              <div className="text-[10px] font-mono text-sky-600 dark:text-[#00F0FF] truncate">
                DIGITAL TWIN CORE
              </div>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden lg:flex p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors shrink-0"
          title={isAr ? (collapsed ? 'توسيع القائمة' : 'طي القائمة') : 'Toggle Sidebar'}
        >
          <CollapseArrow className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10"
          aria-label="Close Menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-3">
        {SIDEBAR_NAV_GROUPS.map((group) => {
          const isGroupOpen = openGroups[group.id] ?? true;
          return (
            <div key={group.id} className="space-y-1">
              {!collapsed ? (
                <button
                  type="button"
                  onClick={() =>
                    setOpenGroups((prev) => ({ ...prev, [group.id]: !isGroupOpen }))
                  }
                  className="w-full flex items-center justify-between px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400 hover:text-sky-600 dark:hover:text-[#00F0FF]"
                >
                  <span>{isAr ? group.titleAr : group.titleEn}</span>
                  <ChevronDown
                    className={`w-3 h-3 transition-transform ${
                      isGroupOpen ? '' : '-rotate-90'
                    }`}
                  />
                </button>
              ) : (
                <div className="border-t border-slate-200/70 dark:border-white/10 mx-2 my-1" />
              )}

              {(isGroupOpen || collapsed) && (
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeRoute === item.id;
                    const badge =
                      item.id === 'projects'
                        ? projectsCount
                        : item.id === 'government' && suspendedCount > 0
                          ? suspendedCount
                          : undefined;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={collapsed ? (isAr ? item.labelAr : item.labelEn) : undefined}
                        onClick={() => {
                          onNavigate(item.id);
                          onCloseMobile();
                        }}
                        className={`relative w-full flex items-center ${
                          collapsed ? 'justify-center px-2' : 'justify-between px-3'
                        } py-2.5 rounded-xl text-xs font-medium transition-all group ${
                          active
                            ? 'bg-gradient-to-l from-[#1677FF]/20 via-[#00F0FF]/12 to-transparent text-sky-700 dark:text-[#00F0FF] font-semibold'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-1.5 start-0 w-1 rounded-full bg-[#00F0FF] shadow-[0_0_10px_#00F0FF]"
                          />
                        )}
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 transition-colors ${
                              active
                                ? 'text-sky-600 dark:text-[#00F0FF]'
                                : 'text-slate-400 dark:text-slate-400 group-hover:text-sky-600 dark:group-hover:text-[#00F0FF]'
                            }`}
                          />
                          {!collapsed && (
                            <span className="truncate">
                              {isAr ? item.labelAr : item.labelEn}
                            </span>
                          )}
                        </span>
                        {!collapsed && badge !== undefined && (
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                              item.id === 'government'
                                ? 'bg-rose-500/15 text-rose-600 dark:text-[#FF405C]'
                                : 'bg-sky-500/15 text-sky-700 dark:text-[#00F0FF]'
                            }`}
                          >
                            {badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Footer Status */}
      {!collapsed && (
        <div className="p-3 border-t border-slate-200/80 dark:border-white/10">
          <div className="p-2.5 rounded-xl bg-slate-100/80 dark:bg-[#050B18]/70 border border-slate-200/70 dark:border-[#00F0FF]/15 text-[11px] flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 dark:text-[#00E5A8] shrink-0" />
              <span className="truncate">
                {isAr ? 'سجل بلدية الشارقة' : 'Sharjah Registry'}
              </span>
            </span>
            <span className="font-mono font-bold text-emerald-600 dark:text-[#00E5A8] shrink-0">
              {projectsCount}
            </span>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Floating Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 no-print sticky top-3 h-[calc(100vh-1.5rem)] ${
          collapsed ? 'w-[76px]' : 'w-[272px]'
        }`}
      >
        {sidebarBody}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-[#050B18]/80 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 w-[285px] max-w-[85vw] p-3 h-full">
            {sidebarBody}
          </div>
        </div>
      )}
    </>
  );
};

/* ---------------- CommandHeader ---------------- */
interface CommandHeaderProps {
  lang: Language;
  theme: ThemeMode;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  projects: Project[];
  activeProject: Project;
  onSelectProject: (id: string) => void;
  transactions: GovernmentTransaction[];
  alerts: AlertItem[];
  onNavigate: (route: WorkspaceRoute) => void;
  onOpenMobileMenu: () => void;
  onOpenAuth: () => void;
  onOpenBackup: () => void;
  onOpenNewProject: () => void;
  onOpenPlanningAssistant?: () => void;
  onOpenManagerModal?: () => void;
  managerModeActive?: boolean;
  appointments?: InspectionAppointment[];
  onAddAppointment?: (appt: InspectionAppointment) => void;
  onToggleAppointment?: (id: string) => void;
  onNotify?: (msg: string) => void;
  userProfile: UserProfile | null;
  currentRole: Role;
}

export const CommandHeader: React.FC<CommandHeaderProps> = ({
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
  projects,
  activeProject,
  onSelectProject,
  transactions,
  alerts,
  onNavigate,
  onOpenMobileMenu,
  onOpenAuth,
  onOpenBackup,
  onOpenNewProject,
  onOpenPlanningAssistant,
  onOpenManagerModal,
  managerModeActive = false,
  appointments = [],
  onAddAppointment,
  onToggleAppointment,
  onNotify,
  userProfile,
  currentRole,
}) => {
  const isAr = lang === 'ar';
  const todayFormatted = new Intl.DateTimeFormat(isAr ? 'ar-AE' : 'en-AE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  return (
    <header className="sticky top-3 z-30 holo-glass border border-slate-200/80 dark:border-[#00F0FF]/20 rounded-2xl px-4 py-2.5 shadow-lg no-print">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Mobile Menu Button + Active Project Selector */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200"
            aria-label="Open Navigation"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span className="hidden xl:inline-block text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {isAr ? 'المشروع النشط:' : 'Active:'}
            </span>
            <select
              value={activeProject.id}
              onChange={(e) => onSelectProject(e.target.value)}
              aria-label="Active Project Selector"
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#00F0FF]/25 bg-white/90 dark:bg-[#050B18]/80 text-xs font-medium text-slate-900 dark:text-white max-w-[230px] sm:max-w-[280px] truncate focus:outline-none focus:border-[#00F0FF]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectNumber || p.code} — {isAr ? p.name : p.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Global Search */}
        <SearchComponent
          lang={lang}
          projects={projects}
          transactions={transactions}
          onSelectProject={onSelectProject}
          onNavigate={onNavigate}
        />

        {/* Quick Actions, Notifications, Date, Controls, User */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden 2xl:inline-block text-[11px] font-mono text-slate-500 dark:text-slate-400 px-2">
            {todayFormatted}
          </span>

          <button
            type="button"
            onClick={onOpenNewProject}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-l from-[#00F0FF] to-[#1677FF] text-[#050B18] text-xs font-bold hover:brightness-110 transition-all whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'مشروع جديد' : 'New Project'}</span>
          </button>

          {onOpenPlanningAssistant && (
            <button
              type="button"
              onClick={onOpenPlanningAssistant}
              title={
                isAr
                  ? 'مساعد معاملات التخطيط والبلدية (نسخ سريع + فحص المرفقات)'
                  : 'Planning & Municipality Transaction Assistant'
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#38BDF8]/30 bg-white/80 dark:bg-[#0B1730] text-slate-800 dark:text-[#38BDF8] hover:border-sky-500 dark:hover:border-[#00F0FF]/60 text-xs font-semibold transition-all whitespace-nowrap shrink-0"
            >
              <Landmark className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">
                {isAr ? 'مساعد المعاملات' : 'Portal Assistant'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenBackup}
            title={isAr ? 'النسخ والمزامنة السحابية' : 'Backup & Cloud Sync'}
            className="p-2 rounded-xl border border-slate-200 dark:border-[#00F0FF]/20 bg-white/80 dark:bg-[#101B30]/75 hover:border-sky-500 dark:hover:border-[#00F0FF]/50 text-slate-700 dark:text-[#D6A64F] transition-colors"
          >
            <Database className="w-4 h-4" />
          </button>

          <NotificationCenter
            lang={lang}
            projects={projects}
            activeProject={activeProject}
            alerts={alerts}
            appointments={appointments}
            onAddAppointment={onAddAppointment}
            onToggleAppointment={onToggleAppointment}
            onSelectProject={onSelectProject}
            onNavigate={onNavigate}
            onNotify={onNotify}
          />

          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-[#00F0FF]/20 bg-white/80 dark:bg-[#101B30]/75 hover:border-sky-500 dark:hover:border-[#00F0FF]/50 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <Globe className="w-3.5 h-3.5 text-sky-500 dark:text-[#00F0FF]" />
            <span>{isAr ? 'EN' : 'عربي'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle Theme"
            className="p-2 rounded-xl border border-slate-200 dark:border-[#00F0FF]/20 bg-white/80 dark:bg-[#101B30]/75 hover:border-sky-500 dark:hover:border-[#00F0FF]/50 text-slate-700 dark:text-slate-200"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#D6A64F]" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenManagerModal}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              managerModeActive
                ? 'border-[#F59E0B]/60 bg-[#F59E0B]/15 text-amber-800 dark:text-[#F59E0B] hover:brightness-110'
                : 'border-slate-200 dark:border-[#38BDF8]/30 bg-white/80 dark:bg-[#0B1730] text-slate-800 dark:text-[#38BDF8] hover:border-[#F59E0B]/60 dark:hover:text-[#F59E0B]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>
              {managerModeActive
                ? isAr
                  ? 'وضع المدير مفعل'
                  : 'Manager Active'
                : isAr
                  ? 'دخول المدير'
                  : 'Manager Login'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-amber-500/35 dark:border-[#D6A64F]/40 bg-amber-500/10 dark:bg-[#D6A64F]/15 text-xs font-semibold text-amber-800 dark:text-[#D6A64F] hover:brightness-110 transition-all whitespace-nowrap"
          >
            <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#00F0FF] to-[#1677FF] text-[#050B18] text-[10px] font-mono font-bold flex items-center justify-center">
              {(userProfile?.displayName?.[0] || currentRole[0]).toUpperCase()}
            </span>
            <span className="hidden md:inline">
              {userProfile ? userProfile.displayName.split(' ')[0] : currentRole.toUpperCase()}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
