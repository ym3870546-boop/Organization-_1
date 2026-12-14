import React, { useEffect, useState } from 'react';
import { ExternalLink, Landmark, Plus, Trash2 } from 'lucide-react';
import { AUTHORITY_INFO, TX_STATUS_LABELS } from '../i18n/translations';
import {
  AuthorityType,
  GovernmentTransaction,
  Language,
  Project,
  Role,
  TransactionStatus,
} from '../types/bunyan';
import { PlanningAssistantCard } from './PlanningMunicipalityAssistant';

interface GovernmentPortalProps {
  lang: Language;
  projects: Project[];
  activeProject?: Project;
  onSelectProject?: (id: string) => void;
  transactions: GovernmentTransaction[];
  onSaveTransaction: (tx: GovernmentTransaction) => void;
  onDeleteTransaction: (id: string) => void;
  currentRole?: Role;
}

export const GovernmentPortal: React.FC<GovernmentPortalProps> = ({
  lang,
  projects,
  activeProject,
  onSelectProject,
  transactions,
  onSaveTransaction,
  onDeleteTransaction,
  currentRole = 'admin',
}) => {
  const isAr = lang === 'ar';
  const canDelete = currentRole === 'admin';
  const [filterAuth, setFilterAuth] = useState<'all' | AuthorityType>('all');
  const [showAdd, setShowAdd] = useState(false);

  const [projectId, setProjectId] = useState(activeProject?.id || projects[0]?.id || '');

  useEffect(() => {
    if (activeProject?.id) {
      setProjectId(activeProject.id);
      return;
    }
    if (projects.length > 0 && !projects.some((p) => p.id === projectId)) {
      setProjectId(projects[0].id);
    }
  }, [activeProject?.id, projects, projectId]);

  const selectedPortalProject =
    projects.find((p) => p.id === projectId) || activeProject || projects[0];
  const [authority, setAuthority] = useState<AuthorityType>('sharjah_municipality');
  const [txNumber, setTxNumber] = useState(`SHJ-2026-${Math.floor(Math.random() * 9000 + 1000)}`);
  const [serviceName, setServiceName] = useState('');
  const [reviewEngineer, setReviewEngineer] = useState('م. نورة القاسمي');

  const filtered =
    filterAuth === 'all'
      ? transactions
      : transactions.filter((t) => t.authority === filterAuth);

  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const info = AUTHORITY_INFO[authority];
    const newTx: GovernmentTransaction = {
      id: `tx-${Date.now()}`,
      ownerId: 'local-demo-user',
      projectId,
      authority,
      transactionNumber: txNumber,
      serviceName: serviceName || (isAr ? 'معاملة اعتماد مخططات' : 'Plan Approval Submission'),
      status: 'in_review',
      reviewEngineer,
      officialPortalUrl: info.url,
      submissionDate: new Date().toISOString().slice(0, 10),
    };
    onSaveTransaction(newTx);
    setShowAdd(false);
    setServiceName('');
  };

  const handleCycleStatus = (tx: GovernmentTransaction) => {
    const order: TransactionStatus[] = [
      'in_review',
      'pending_inspection',
      'action_required',
      'approved',
    ];
    const next = order[(order.indexOf(tx.status) + 1) % order.length];
    onSaveTransaction({ ...tx, status: next });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {isAr
              ? 'بوابة المعاملات الحكومية والبلدية — الشارقة'
              : 'Sharjah Municipal & Federal Authority Portal'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'متابعة رخص البناء ومعاينات سيوا والدفاع المدني والتخطيط والمساحة'
              : 'Track Sharjah Municipality, SEWA, Civil Defense, SZHP & Planning approvals'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-l from-[#00F0FF] to-[#1677FF] hover:brightness-110 text-[#050B18] text-xs font-bold transition-all whitespace-nowrap shadow-sm shadow-cyan-500/20"
        >
          <Plus className="w-4 h-4" />
          <span>{isAr ? 'تسجيل معاملة جديدة' : 'Log New Transaction'}</span>
        </button>
      </div>

      {/* Authority Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl holo-card">
        <button
          type="button"
          onClick={() => setFilterAuth('all')}
          className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
            filterAuth === 'all'
              ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] font-bold shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          {isAr ? 'الكل' : 'All Authorities'} ({transactions.length})
        </button>
        {(Object.keys(AUTHORITY_INFO) as AuthorityType[]).map((authKey) => (
          <button
            key={authKey}
            type="button"
            onClick={() => setFilterAuth(authKey)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
              filterAuth === authKey
                ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] font-bold shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {AUTHORITY_INFO[authKey].short}
          </button>
        ))}
      </div>

      {/* Planning & Municipality Quick-Copy & Attachments Assistant */}
      {selectedPortalProject && (
        <PlanningAssistantCard
          lang={lang}
          projects={projects}
          selectedProject={selectedPortalProject}
          onSelectProject={(id) => {
            setProjectId(id);
            onSelectProject?.(id);
          }}
        />
      )}

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="p-5 rounded-2xl holo-card border border-[#00F0FF]/35 grid grid-cols-1 md:grid-cols-4 gap-4"
        >
          <div>
            <label className="block text-xs text-slate-500 mb-1">
              {isAr ? 'المشروع المرتبط' : 'Linked Project'}
            </label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {isAr ? p.name : p.nameEn}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">
              {isAr ? 'الجهة الحكومية' : 'Authority'}
            </label>
            <select
              value={authority}
              onChange={(e) => setAuthority(e.target.value as AuthorityType)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            >
              {(Object.keys(AUTHORITY_INFO) as AuthorityType[]).map((k) => (
                <option key={k} value={k}>
                  {AUTHORITY_INFO[k][lang]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">
              {isAr ? 'رقم المعاملة' : 'Transaction No.'}
            </label>
            <input
              required
              value={txNumber}
              onChange={(e) => setTxNumber(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">
              {isAr ? 'المهندس المراجع' : 'Review Engineer'}
            </label>
            <input
              value={reviewEngineer}
              onChange={(e) => setReviewEngineer(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs text-slate-500 mb-1">
              {isAr ? 'وصف الخدمة / الطلب' : 'Service Description'}
            </label>
            <input
              required
              value={serviceName}
              onChange={(e) => setServiceName(e.target.value)}
              placeholder={
                isAr
                  ? 'مثال: اعتماد مخططات التكييف والكهرباء (SEWA)'
                  : 'e.g., SEWA Load Approval Submission'
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="flex-1 py-2 px-4 rounded-xl bg-gradient-to-l from-[#00F0FF] to-[#1677FF] hover:brightness-110 text-[#050B18] text-xs font-bold"
            >
              {isAr ? 'حفظ' : 'Submit'}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        </form>
      )}

      {/* Transactions Table */}
      <div className="rounded-2xl holo-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50/90 dark:bg-[#080F1F]/90 text-xs text-slate-500 dark:text-slate-300">
                <th className="py-3 px-4 text-start font-medium">{isAr ? 'رقم المعاملة' : 'Ref No.'}</th>
                <th className="py-3 px-4 text-start font-medium">{isAr ? 'الجهة' : 'Authority'}</th>
                <th className="py-3 px-4 text-start font-medium">{isAr ? 'الخدمة والملاحظات' : 'Service'}</th>
                <th className="py-3 px-4 text-start font-medium">{isAr ? 'المشروع' : 'Project'}</th>
                <th className="py-3 px-4 text-start font-medium">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="py-3 px-4 text-end font-medium">{isAr ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((tx) => {
                const proj = projectMap.get(tx.projectId);
                const authInfo = AUTHORITY_INFO[tx.authority];
                return (
                  <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {tx.transactionNumber}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                        <Landmark className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>{authInfo[lang]}</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{tx.reviewEngineer}</div>
                    </td>
                    <td className="py-3.5 px-4 max-w-md">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {tx.serviceName}
                      </div>
                      {tx.notes && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {tx.notes}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {proj?.code || tx.projectId}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleCycleStatus(tx)}
                        title={isAr ? 'انقر لتحديث الحالة' : 'Click to advance status'}
                        className={`px-2.5 py-1 rounded text-xs font-medium ${
                          tx.status === 'approved'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : tx.status === 'action_required'
                              ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                              : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {TX_STATUS_LABELS[tx.status][lang]}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-end whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <a
                          href={tx.officialPortalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg text-sky-500 hover:bg-sky-500/10"
                          title={isAr ? 'البوابة الرسمية' : 'Official Portal'}
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => onDeleteTransaction(tx.id)}
                          title={
                            canDelete
                              ? isAr
                                ? 'حذف'
                                : 'Delete'
                              : isAr
                                ? 'الحذف متاح لدور Admin فقط'
                                : 'Admin role required to delete'
                          }
                          className={`p-1.5 rounded-lg transition-colors ${
                            canDelete
                              ? 'text-rose-500 hover:bg-rose-500/10'
                              : 'text-slate-400 hover:text-rose-400 opacity-65'
                          }`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
