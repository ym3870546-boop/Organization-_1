import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { motion, MotionConfig } from 'motion/react';
import { AlertTriangle, X } from 'lucide-react';
import {
  AccountsPermissionsView,
  SettingsSupportView,
} from './components/AccountsSettingsViews';
import { AuthModal } from './components/AuthModal';
import { BackupSyncModal } from './components/BackupSyncModal';
import { Bim5DSimulatorView } from './components/Bim5DSimulatorView';
import { BimViewer3D } from './components/BimViewer3D';
import { DashboardHome } from './components/DashboardHome';
import {
  CommandHeader,
  SidebarNavigation,
} from './components/design-system/CommandShell';
import { DocumentArchiveView } from './components/DocumentArchiveView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExecutiveCommandView } from './components/ExecutiveCommandView';
import { FinancialSummaryView } from './components/FinancialSummaryView';
import { GisPlotExplorer } from './components/GisPlotExplorer';
import { GovernmentPortal } from './components/GovernmentPortal';
import { ProjectFormModal } from './components/ProjectFormModal';
import { ProjectsModule } from './components/ProjectsModule';
import { ReportsCenterView } from './components/ReportsCenterView';
import { TakeoffModule } from './components/TakeoffModule';
import { UAE_RATE_LIBRARY } from './data/rateLibrary';
import { SEED_PROJECTS, SEED_TRANSACTIONS } from './data/seedData';
import { auth } from './services/firebase';
import {
  deleteProjectFromCloud,
  deleteTransactionFromCloud,
  ensureUserProfile,
  saveProjectToCloud,
  saveTransactionToCloud,
  subscribeToCloudWorkspace,
} from './services/firestoreSync';
import {
  BackupData,
  BimElement,
  GovernmentTransaction,
  Language,
  Project,
  RateLibraryItem,
  Role,
  TakeoffMeasurement,
  ThemeMode,
  UserProfile,
  WorkspaceRoute,
} from './types/bunyan';
import { computePortfolioAlerts } from './utils/portfolioAnalytics';

function mergeByIdPreservingLocal<T extends { id: string }>(
  localItems: T[],
  cloudItems: T[]
): T[] {
  if (cloudItems.length === 0) return localItems;
  const cloudMap = new Map(cloudItems.map((item) => [item.id, item]));
  const merged = localItems.map((item) => cloudMap.get(item.id) || item);
  const localIds = new Set(localItems.map((item) => item.id));
  const cloudOnly = cloudItems.filter((item) => !localIds.has(item.id));
  return [...cloudOnly, ...merged];
}

function BunyanWorkspace() {
  const [lang, setLang] = useState<Language>('ar');
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [activeRoute, setActiveRoute] = useState<WorkspaceRoute>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [projects, setProjects] = useState<Project[]>(SEED_PROJECTS);
  const [activeProjectId, setActiveProjectId] = useState<string>(SEED_PROJECTS[0].id);
  const [transactions, setTransactions] = useState<GovernmentTransaction[]>(SEED_TRANSACTIONS);
  const [rateLibrary, setRateLibrary] = useState<RateLibraryItem[]>(UAE_RATE_LIBRARY);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [localRole, setLocalRole] = useState<Role>('engineer');
  const localRoleRef = useRef<Role>(localRole);
  localRoleRef.current = localRole;

  const handleLocalRoleChange = (nextRole: Role) => {
    if (import.meta.env.PROD && nextRole === 'admin') {
      setWorkspaceNotice(
        lang === 'ar'
          ? 'صلاحية مدير النظام (Admin) تتطلب تسجيل دخول سحابي موثق في بيئة الإنتاج.'
          : 'Administrator role requires verified cloud authentication in production mode.'
      );
      return;
    }
    setLocalRole(nextRole);
  };

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [workspaceNotice, setWorkspaceNotice] = useState<string | null>(null);

  // Sync RTL/LTR and dark class on <html>
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Firebase Auth listener + non-destructive real-time Firestore merge
  useEffect(() => {
    let unsubCloud: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubCloud) {
        unsubCloud();
        unsubCloud = null;
      }

      if (firebaseUser && firebaseUser.email) {
        try {
          const profile = await ensureUserProfile(
            firebaseUser.uid,
            firebaseUser.email,
            firebaseUser.displayName || firebaseUser.email.split('@')[0],
            localRoleRef.current
          );
          setUserProfile(profile);

          unsubCloud = subscribeToCloudWorkspace(
            firebaseUser.uid,
            (cloudProjects) => {
              if (cloudProjects.length > 0) {
                setProjects((prev) => mergeByIdPreservingLocal(prev, cloudProjects));
              }
            },
            (cloudTxs) => {
              if (cloudTxs.length > 0) {
                setTransactions((prev) => mergeByIdPreservingLocal(prev, cloudTxs));
              }
            },
            (err) => {
              console.warn('Cloud subscription notice:', err.message);
            }
          );
        } catch (err) {
          console.error('Auth/Cloud workspace sync warning:', err);
        }
      } else {
        setUserProfile(null);
      }
    });

    return () => {
      unsubAuth();
      if (unsubCloud) unsubCloud();
    };
  }, []);

  const currentRole: Role = userProfile?.role || localRole;

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || projects[0],
    [projects, activeProjectId]
  );

  const suspendedCount = useMemo(
    () =>
      projects.filter(
        (p) => p.status === 'suspended' || p.municipalStatusLabel === 'موقوف'
      ).length,
    [projects]
  );

  const alerts = useMemo(
    () => computePortfolioAlerts(projects, transactions, lang),
    [projects, transactions, lang]
  );

  const notifyRbac = (arMsg: string, enMsg: string) => {
    setWorkspaceNotice(lang === 'ar' ? arMsg : enMsg);
  };

  const handleSaveProject = (updated: Project) => {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === updated.id);
      return exists
        ? prev.map((p) => (p.id === updated.id ? updated : p))
        : [updated, ...prev];
    });
    setActiveProjectId(updated.id);
    if (auth.currentUser?.emailVerified) {
      void saveProjectToCloud(updated).catch((err) => {
        console.warn('Cloud project sync notice:', err);
      });
    }
  };

  const handleDeleteProject = (id: string) => {
    if (currentRole !== 'admin') {
      notifyRbac(
        'حذف المشاريع مقصور على صلاحية مدير النظام (Admin). يمكنك تبديل الدور في جلسة العمل المحلية من تبويب الحسابات والصلاحيات.',
        'Deleting projects requires Admin role permissions. Switch role in Accounts & Permissions for local preview.'
      );
      return;
    }
    setProjects((prev) => {
      const remaining = prev.filter((p) => p.id !== id);
      if (remaining.length > 0 && activeProjectId === id) {
        setActiveProjectId(remaining[0].id);
      }
      return remaining.length > 0 ? remaining : prev;
    });
    if (auth.currentUser?.emailVerified) {
      void deleteProjectFromCloud(id).catch((err) => {
        console.warn('Cloud project delete notice:', err);
      });
    }
  };

  const handleSaveTransaction = (tx: GovernmentTransaction) => {
    setTransactions((prev) => {
      const exists = prev.some((t) => t.id === tx.id);
      return exists ? prev.map((t) => (t.id === tx.id ? tx : t)) : [tx, ...prev];
    });
    if (auth.currentUser?.emailVerified) {
      const parentProj = projects.find((p) => p.id === tx.projectId);
      void saveTransactionToCloud(tx, parentProj).catch((err) => {
        console.warn('Cloud transaction sync notice:', err);
      });
    }
  };

  const handleDeleteTransaction = (id: string) => {
    if (currentRole !== 'admin') {
      notifyRbac(
        'حذف المعاملات الحكومية مقصور على صلاحية مدير النظام (Admin).',
        'Deleting municipal transactions requires Admin role permissions.'
      );
      return;
    }
    setTransactions((prev) => prev.filter((t) => t.id !== id));
    if (auth.currentUser?.emailVerified) {
      void deleteTransactionFromCloud(id).catch((err) => {
        console.warn('Cloud transaction delete notice:', err);
      });
    }
  };

  // Bidirectional 5D BIM -> Takeoff BOQ Linkage
  const handleSyncBimElementToTakeoff = (el: BimElement) => {
    const qty =
      el.boqCategory === 'concrete'
        ? el.volumeM3
        : el.boqCategory === 'plumbing_hvac' || el.boqCategory === 'electrical'
          ? el.lengthM
          : el.netAreaM2;
    const newMeas: TakeoffMeasurement = {
      id: `tm-bim-${Date.now()}`,
      sheetId: activeProject.takeoffSheets?.[0]?.id || 'sheet-a101',
      pageNumber: 1,
      label: `BIM: ${el.name} (${el.tag})`,
      labelEn: `BIM: ${el.nameEn} (${el.tag})`,
      tool: el.boqCategory === 'concrete' ? 'volume' : 'area',
      category: el.boqCategory,
      points: [
        { x: 260, y: 260 },
        { x: 420, y: 260 },
        { x: 420, y: 360 },
        { x: 260, y: 360 },
      ],
      multiplier: 1,
      unit:
        el.boqCategory === 'concrete'
          ? 'm3'
          : el.boqCategory === 'plumbing_hvac' || el.boqCategory === 'electrical'
            ? 'm'
            : 'm2',
      rawValue: qty,
      finalQuantity: qty,
      rateItemId: el.boqItemId,
      unitRateAED: el.unitRate,
      totalCostAED: Number((qty * el.unitRate).toFixed(2)),
      color: '#00F0FF',
      linkedBimElementId: el.id,
    };

    handleSaveProject({
      ...activeProject,
      takeoffMeasurements: [...(activeProject.takeoffMeasurements || []), newMeas],
    });
    setActiveRoute('pdf_studio');
  };

  const handleImportBackup = (data: BackupData) => {
    if (data.projects.length > 0) {
      setProjects(data.projects);
      setActiveProjectId(data.projects[0].id);
    }
    if (data.transactions) setTransactions(data.transactions);
    if (data.rateLibrary?.length) setRateLibrary(data.rateLibrary);
  };

  const handleSyncAllToCloud = async () => {
    const projectMap = new Map(projects.map((p) => [p.id, p]));
    let projOk = 0;
    let txOk = 0;
    const failures: string[] = [];

    for (const proj of projects) {
      try {
        await saveProjectToCloud(proj);
        projOk += 1;
      } catch (err) {
        failures.push(`${proj.code}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    for (const tx of transactions) {
      try {
        await saveTransactionToCloud(tx, projectMap.get(tx.projectId));
        txOk += 1;
      } catch (err) {
        failures.push(`${tx.transactionNumber}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    if (failures.length > 0) {
      throw new Error(
        lang === 'ar'
          ? `تمت مزامنة ${projOk}/${projects.length} مشروعاً و ${txOk}/${transactions.length} معاملة. تعذر حفظ ${failures.length} عناصر (${failures[0]}).`
          : `Synced ${projOk}/${projects.length} projects and ${txOk}/${transactions.length} transactions. ${failures.length} failed (${failures[0]}).`
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-[#050B18] holo-workspace-bg text-slate-900 dark:text-slate-100">
      <div className="max-w-[1680px] mx-auto p-3 sm:p-4 lg:p-5 flex items-start gap-4 lg:gap-5">
        {/* Floating Right-Side (RTL) Glassmorphism Sidebar */}
        <SidebarNavigation
          lang={lang}
          activeRoute={activeRoute}
          onNavigate={setActiveRoute}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          projectsCount={projects.length}
          suspendedCount={suspendedCount}
        />

        {/* Workspace Column: Floating Header + Active Viewport */}
        <div className="flex-1 min-w-0 flex flex-col gap-5">
          <CommandHeader
            lang={lang}
            theme={theme}
            onToggleLang={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            projects={projects}
            activeProject={activeProject}
            onSelectProject={setActiveProjectId}
            transactions={transactions}
            alerts={alerts}
            onNavigate={setActiveRoute}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenBackup={() => setBackupModalOpen(true)}
            onOpenNewProject={() => setNewProjectModalOpen(true)}
            userProfile={userProfile}
            currentRole={currentRole}
          />

          {workspaceNotice && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl holo-card border border-amber-500/40 dark:border-[#D6A64F]/45 text-xs text-amber-800 dark:text-[#D6A64F] no-print">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{workspaceNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setWorkspaceNotice(null)}
                aria-label="Dismiss Notice"
                className="p-1 rounded-lg hover:bg-amber-500/15"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <main className="min-w-0 pb-8">
            <motion.div
              key={activeRoute}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
            >
              {activeRoute === 'dashboard' && (
                <DashboardHome
                  lang={lang}
                  projects={projects}
                  activeProject={activeProject}
                  transactions={transactions}
                  rateLibrary={rateLibrary}
                  onSelectProject={setActiveProjectId}
                  onNavigate={setActiveRoute}
                />
              )}

              {activeRoute === 'executive' && (
                <ExecutiveCommandView
                  lang={lang}
                  projects={projects}
                  transactions={transactions}
                  onSelectProject={setActiveProjectId}
                  onNavigate={setActiveRoute}
                />
              )}

              {activeRoute === 'projects' && (
                <ProjectsModule
                  lang={lang}
                  projects={projects}
                  activeProject={activeProject}
                  onSelectProject={setActiveProjectId}
                  onSaveProject={handleSaveProject}
                  onDeleteProject={handleDeleteProject}
                  currentRole={currentRole}
                />
              )}

              {activeRoute === 'financials' && (
                <FinancialSummaryView
                  lang={lang}
                  projects={projects}
                  activeProject={activeProject}
                  onSelectProject={setActiveProjectId}
                  onSaveProject={handleSaveProject}
                  onNavigate={setActiveRoute}
                  currentRole={currentRole}
                  onNotify={(msg) => setWorkspaceNotice(msg)}
                />
              )}

              {activeRoute === 'documents' && (
                <DocumentArchiveView
                  lang={lang}
                  projects={projects}
                  activeProject={activeProject}
                  onSelectProject={setActiveProjectId}
                  onSaveProject={handleSaveProject}
                />
              )}

              {activeRoute === 'reports' && (
                <ReportsCenterView
                  lang={lang}
                  projects={projects}
                  activeProject={activeProject}
                  transactions={transactions}
                  rateLibrary={rateLibrary}
                  onSelectProject={setActiveProjectId}
                />
              )}

              {activeRoute === 'bim3d' && (
                <BimViewer3D
                  lang={lang}
                  project={activeProject}
                  rateLibrary={rateLibrary}
                  onUpdateProject={handleSaveProject}
                  onSyncElementToTakeoff={handleSyncBimElementToTakeoff}
                />
              )}

              {activeRoute === 'bim5d' && (
                <Bim5DSimulatorView
                  lang={lang}
                  project={activeProject}
                  rateLibrary={rateLibrary}
                  onUpdateProject={handleSaveProject}
                  onSyncElementToTakeoff={handleSyncBimElementToTakeoff}
                />
              )}

              {activeRoute === 'pdf_studio' && (
                <TakeoffModule
                  lang={lang}
                  project={activeProject}
                  rateLibrary={rateLibrary}
                  currentRole={currentRole}
                  onUpdateRateLibrary={setRateLibrary}
                  onUpdateProject={handleSaveProject}
                />
              )}

              {activeRoute === 'gis' && (
                <GisPlotExplorer
                  lang={lang}
                  project={activeProject}
                  projects={projects}
                  onSelectProject={setActiveProjectId}
                />
              )}

              {activeRoute === 'government' && (
                <GovernmentPortal
                  lang={lang}
                  projects={projects}
                  transactions={transactions}
                  onSaveTransaction={handleSaveTransaction}
                  onDeleteTransaction={handleDeleteTransaction}
                  currentRole={currentRole}
                />
              )}

              {activeRoute === 'accounts' && (
                <AccountsPermissionsView
                  lang={lang}
                  projects={projects}
                  userProfile={userProfile}
                  currentRole={currentRole}
                  onRoleChangeLocal={handleLocalRoleChange}
                  onOpenAuthModal={() => setAuthModalOpen(true)}
                />
              )}

              {activeRoute === 'settings' && (
                <SettingsSupportView
                  lang={lang}
                  theme={theme}
                  onToggleLang={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
                  onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                  onOpenBackup={() => setBackupModalOpen(true)}
                  rateLibrary={rateLibrary}
                  onUpdateRateLibrary={setRateLibrary}
                />
              )}
            </motion.div>
          </main>
        </div>
      </div>

      {/* Global Modals */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        lang={lang}
        userProfile={userProfile}
        onProfileUpdate={setUserProfile}
        onRoleChangeLocal={handleLocalRoleChange}
        currentRole={currentRole}
      />

      <BackupSyncModal
        isOpen={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        lang={lang}
        projects={projects}
        transactions={transactions}
        rateLibrary={rateLibrary}
        onImportBackup={handleImportBackup}
        onSyncAllToCloud={handleSyncAllToCloud}
        isCloudSignedIn={Boolean(auth.currentUser?.emailVerified)}
      />

      <ProjectFormModal
        isOpen={newProjectModalOpen}
        onClose={() => setNewProjectModalOpen(false)}
        lang={lang}
        initialProject={null}
        onSave={handleSaveProject}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <BunyanWorkspace />
      </MotionConfig>
    </ErrorBoundary>
  );
}
