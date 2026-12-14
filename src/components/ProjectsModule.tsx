import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Eye,
  FilePlus2,
  FileText,
  FolderKanban,
  LayoutGrid,
  Plus,
  Search,
  Table2,
  Trash2,
} from 'lucide-react';
import {
  REGION_GROUPS,
  REGISTRY_ADMIN_NOTES,
  REGISTRY_PDF_URL,
} from '../data/seedData';
import {
  formatAED,
  PROJECT_STATUS_LABELS,
  PROJECT_TYPE_LABELS,
} from '../i18n/translations';
import { storeChunkedFile } from '../services/chunkedStorage';
import { auth } from '../services/firebase';
import { saveProjectToCloud } from '../services/firestoreSync';
import { Language, Project, ProjectDocument, Role } from '../types/bunyan';
import { DocumentViewerModal } from './DocumentViewerModal';
import { ProjectFormModal } from './ProjectFormModal';

interface ProjectsModuleProps {
  lang: Language;
  projects: Project[];
  activeProject: Project;
  onSelectProject: (id: string) => void;
  onSaveProject: (project: Project) => void;
  onDeleteProject: (id: string) => void;
  currentRole?: Role;
  managerModeActive?: boolean;
  financialEditLocked?: boolean;
  projectDeleteLocked?: boolean;
  onNotify?: (msg: string) => void;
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

function municipalStatusTextClass(label?: string): string {
  if (!label) return 'text-slate-600 dark:text-slate-300';
  if (label === 'موقوف') return 'text-rose-600 dark:text-rose-400 font-semibold';
  if (label === 'قائم' || label === 'منجز')
    return 'text-emerald-600 dark:text-emerald-400 font-semibold';
  if (label.includes('تغير')) return 'text-amber-600 dark:text-amber-400 font-semibold';
  return 'text-sky-600 dark:text-sky-400 font-medium';
}

export const ProjectsModule: React.FC<ProjectsModuleProps> = ({
  lang,
  projects,
  activeProject,
  onSelectProject,
  onSaveProject,
  onDeleteProject,
  currentRole = 'admin',
  managerModeActive = false,
  financialEditLocked = false,
  projectDeleteLocked = false,
  onNotify,
}) => {
  const isAr = lang === 'ar';
  const canDelete =
    (currentRole === 'admin' || managerModeActive) && !projectDeleteLocked;
  const [formOpen, setFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [viewingDoc, setViewingDoc] = useState<ProjectDocument | null>(null);
  const [uploading, setUploading] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [contractorFilter, setContractorFilter] = useState<string>('all');
  const [municipalStatusFilter, setMunicipalStatusFilter] = useState<string>('all');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uniqueMunicipalStatuses = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      if (p.municipalStatusLabel) set.add(p.municipalStatusLabel);
    });
    return Array.from(set);
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (regionFilter !== 'all' && p.regionGroup !== regionFilter) return false;
      if (contractorFilter !== 'all') {
        if (contractorFilter === 'binaa' && !p.contractorBranch.includes('بناء الابتكار'))
          return false;
        if (contractorFilter === 'waha' && !p.contractorBranch.includes('واحة المدام'))
          return false;
        if (contractorFilter === 'joint' && p.contractorBranch !== 'مشترك') return false;
      }
      if (
        municipalStatusFilter !== 'all' &&
        p.municipalStatusLabel !== municipalStatusFilter
      ) {
        return false;
      }
      if (!q) return true;
      const hay = [
        p.serialNo?.toString() || '',
        p.projectNumber || '',
        p.code,
        p.permitNumber,
        p.gisData.plotNumber,
        p.gisData.sectorName,
        p.regionGroup || '',
        p.name,
        p.nameEn,
        p.contractorBranch,
        p.consultantOffice,
        p.residentEngineer,
        p.engineerCardNo || '',
        p.municipalStatusLabel || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [projects, searchQuery, regionFilter, contractorFilter, municipalStatusFilter]);

  const handlePhaseProgressChange = (phaseId: string, newPct: number) => {
    const updatedPhases = activeProject.phases.map((ph) =>
      ph.id === phaseId
        ? {
            ...ph,
            progressPercentage: newPct,
            status:
              newPct >= 100
                ? ('completed' as const)
                : newPct > 0
                  ? ('in_progress' as const)
                  : ('not_started' as const),
          }
        : ph
    );
    const totalWeight = updatedPhases.reduce((s, p) => s + p.weightPercentage, 0) || 100;
    const weightedActual = Math.round(
      updatedPhases.reduce(
        (s, p) => s + (p.progressPercentage * p.weightPercentage) / totalWeight,
        0
      )
    );
    onSaveProject({
      ...activeProject,
      phases: updatedPhases,
      actualProgress: weightedActual,
    });
  };

  const handleToggleMilestoneStatus = (msId: string) => {
    if (financialEditLocked) {
      onNotify?.(
        isAr
          ? 'تعديل الدفعات والمستخلصات مقفل حالياً من وضع المدير العام.'
          : 'Milestone financial edits are currently locked by Executive Manager Mode.'
      );
      return;
    }
    const updated = activeProject.paymentMilestones.map((m) => {
      if (m.id !== msId) return m;
      const nextStatus =
        m.status === 'pending'
          ? ('invoiced' as const)
          : m.status === 'invoiced'
            ? ('paid' as const)
            : ('pending' as const);
      return { ...m, status: nextStatus };
    });
    const invoicedAmount = updated
      .filter((m) => m.status === 'invoiced' || m.status === 'paid')
      .reduce((s, m) => s + m.amountAED, 0);
    const paidAmount = updated
      .filter((m) => m.status === 'paid')
      .reduce((s, m) => s + m.amountAED, 0);

    onSaveProject({
      ...activeProject,
      paymentMilestones: updated,
      invoicedAmount,
      paidAmount,
    });
  };

  const handleUploadDocument = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      if (auth.currentUser?.emailVerified) {
        await saveProjectToCloud(activeProject).catch(() => undefined);
      }
      const { manifest, dataUrl } = await storeChunkedFile(activeProject.id, file);
      const newDoc: ProjectDocument = {
        id: `doc-${Date.now()}`,
        name: file.name,
        category: file.type.includes('pdf') ? 'architectural' : 'permit',
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        uploadedAt: new Date().toISOString().slice(0, 10),
        manifestId: manifest.id,
        localDataUrl: dataUrl,
      };
      onSaveProject({
        ...activeProject,
        documents: [newDoc, ...(activeProject.documents || [])],
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Primary Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {isAr
              ? `السجل الشامل والموحد لمشاريع بلدية الشارقة (${projects.length} مشروعاً)`
              : `Sharjah Municipality Unified Engineering Registry (${projects.length} Projects)`}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'إدارة الهندسة — شركة بناء الابتكار لمقاولات البناء (916335) وشركة واحة المدام لمقاولات البناء ذ.م.م (601364)'
              : 'Sharjah Engineering Dept — Benaa Al Ibtikar (916335) & Wahat Al Madam Contracting (601364)'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setViewingDoc(REGISTRY_PDF_DOC)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#00F0FF]/25 bg-white/80 dark:bg-[#101B30]/75 hover:border-sky-500 dark:hover:border-[#00F0FF] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
          >
            <FileText className="w-4 h-4 text-sky-600 dark:text-[#00F0FF]" />
            <span>{isAr ? 'معاينة السجل الرسمي PDF' : 'Official Registry PDF'}</span>
          </button>

          <div className="inline-flex rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-[#101B30]/75 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                viewMode === 'table'
                  ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] font-bold'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>{isAr ? 'جدول السجل' : 'Table'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                viewMode === 'cards'
                  ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] font-bold'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>{isAr ? 'بطاقات' : 'Cards'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingProject(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-l from-[#00F0FF] to-[#1677FF] hover:brightness-110 text-[#050B18] text-xs font-bold transition-all whitespace-nowrap shadow-sm shadow-cyan-500/20"
          >
            <Plus className="w-4 h-4" />
            <span>{isAr ? 'مشروع جديد' : 'New Project'}</span>
          </button>
        </div>
      </div>

      {/* Page 11 Administrative Notes Strip */}
      <div className="p-4 rounded-2xl holo-card border border-amber-500/40 dark:border-[#D6A64F]/35 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-[#D6A64F]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? 'ملاحظات إدارية هامة من واقع السجلات (بلدية مدينة الشارقة)'
                : 'Important Administrative Notes from Sharjah Municipality Records'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setMunicipalStatusFilter('موقوف');
              setRegionFilter('all');
              setContractorFilter('all');
              setSearchQuery('');
            }}
            className="text-xs font-medium text-rose-600 dark:text-[#FF405C] hover:underline whitespace-nowrap"
          >
            {isAr ? 'تصفية المشاريع الموقوفة (8)' : 'Filter Suspended (8)'}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {REGISTRY_ADMIN_NOTES.map((note) => (
            <div
              key={note.id}
              className="p-3 rounded-xl bg-slate-50/80 dark:bg-[#050B18]/70 border border-slate-200 dark:border-white/10 space-y-1"
            >
              <div className="font-semibold text-slate-900 dark:text-white">
                {isAr ? note.titleAr : note.titleEn}
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {isAr ? note.bodyAr : note.bodyEn}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-4 rounded-2xl holo-card">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isAr
                ? 'بحث برقم المشروع، الإجازة، القطعة، المهندس، البطاقة، الاستشاري...'
                : 'Search project #, permit, plot, engineer, card #, consultant...'
            }
            className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#050B18]/75 text-xs"
          />
        </div>

        <select
          value={regionFilter}
          onChange={(e) => setRegionFilter(e.target.value)}
          aria-label="Region Filter"
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
        >
          <option value="all">{isAr ? 'كل المناطق (56)' : 'All Regions (56)'}</option>
          {REGION_GROUPS.map((rg) => (
            <option key={rg} value={rg}>
              {rg} ({projects.filter((p) => p.regionGroup === rg).length})
            </option>
          ))}
        </select>

        <select
          value={contractorFilter}
          onChange={(e) => setContractorFilter(e.target.value)}
          aria-label="Contractor Filter"
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
        >
          <option value="all">{isAr ? 'كل الشركات المقاولة' : 'All Contractors'}</option>
          <option value="waha">{isAr ? 'واحة المدام (601364)' : 'Wahat Al Madam (601364)'}</option>
          <option value="binaa">{isAr ? 'بناء الابتكار (916335)' : 'Benaa Al Ibtikar (916335)'}</option>
          <option value="joint">{isAr ? 'مشترك (74659 / 72128)' : 'Joint (74659 / 72128)'}</option>
        </select>

        <div className="flex items-center gap-2">
          <select
            value={municipalStatusFilter}
            onChange={(e) => setMunicipalStatusFilter(e.target.value)}
            aria-label="Municipal Status Filter"
            className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          >
            <option value="all">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
            {uniqueMunicipalStatuses.map((st) => (
              <option key={st} value={st}>
                {st} ({projects.filter((p) => p.municipalStatusLabel === st).length})
              </option>
            ))}
          </select>
          {(searchQuery ||
            regionFilter !== 'all' ||
            contractorFilter !== 'all' ||
            municipalStatusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setRegionFilter('all');
                setContractorFilter('all');
                setMunicipalStatusFilter('all');
              }}
              className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:border-amber-500 whitespace-nowrap"
            >
              {isAr ? 'مسح' : 'Reset'}
            </button>
          )}
        </div>
      </div>

      {/* Registry View: Full 11-Column Table OR Cards */}
      {viewMode === 'table' ? (
        <div className="rounded-2xl holo-card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10 flex items-center justify-between text-xs text-slate-500">
            <span>
              {isAr
                ? `عرض ${filteredProjects.length} من أصل ${projects.length} مشروع مسجل — انقر على أي صف لاختياره كمشروع نشط`
                : `Showing ${filteredProjects.length} of ${projects.length} projects — click any row to inspect`}
            </span>
            <span className="font-mono text-sky-600 dark:text-[#00F0FF] font-semibold">
              {isAr ? 'النشط:' : 'Active:'} {activeProject.projectNumber || activeProject.code}
            </span>
          </div>
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100/95 dark:bg-[#080F1F]/95 backdrop-blur-md text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-white/10">
                <tr>
                  <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">م</th>
                  <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                    {isAr ? 'رقم المشروع' : 'Project No.'}
                  </th>
                  <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                    {isAr ? 'إجازة البناء' : 'Permit'}
                  </th>
                  <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                    {isAr ? 'المنطقة' : 'Area'}
                  </th>
                  <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                    {isAr ? 'القطعة' : 'Plot'}
                  </th>
                  <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                    {isAr ? 'الشركة المقاولة' : 'Contractor'}
                  </th>
                  <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                    {isAr ? 'الاستشاري' : 'Consultant'}
                  </th>
                  <th className="py-2.5 px-3 text-start font-semibold min-w-[220px]">
                    {isAr ? 'وصف المشروع' : 'Project Description'}
                  </th>
                  <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                    {isAr ? 'اسم المهندس' : 'Engineer'}
                  </th>
                  <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                    {isAr ? 'رقم البطاقة' : 'Card No.'}
                  </th>
                  <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                    {isAr ? 'الحالة' : 'Status'}
                  </th>
                  <th className="py-2.5 px-3 text-end font-semibold whitespace-nowrap">
                    {isAr ? 'إجراء' : 'Action'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredProjects.map((p) => {
                  const isActive = p.id === activeProject.id;
                  const isSuspended = p.municipalStatusLabel === 'موقوف';
                  return (
                    <tr
                      key={p.id}
                      onClick={() => onSelectProject(p.id)}
                      className={`cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-amber-500/10'
                          : isSuspended
                            ? 'bg-rose-500/[0.03] hover:bg-rose-500/10'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-mono text-slate-500 tabular-nums">
                        {p.serialNo ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap tabular-nums">
                        {p.projectNumber || p.code}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap tabular-nums">
                        {p.permitNumber}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {p.gisData.sectorName}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap tabular-nums">
                        {p.gisData.plotNumber}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 min-w-[160px]">
                        {p.contractorBranch}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 min-w-[170px]">
                        {p.consultantOffice}
                      </td>
                      <td className="py-2.5 px-3 text-slate-900 dark:text-slate-100 font-medium">
                        {isAr ? p.name : p.nameEn}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 min-w-[160px]">
                        {p.residentEngineer}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {p.engineerCardNo || '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={municipalStatusTextClass(p.municipalStatusLabel)}>
                          {p.municipalStatusLabel || PROJECT_STATUS_LABELS[p.status][lang]}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingProject(p);
                              setFormOpen(true);
                            }}
                            className="p-1 rounded text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-700"
                            title={isAr ? 'تعديل' : 'Edit'}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {projects.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteProject(p.id);
                              }}
                              className={`p-1 rounded transition-colors ${
                                canDelete
                                  ? 'text-rose-500 hover:bg-rose-500/10'
                                  : 'text-slate-400 hover:text-rose-400 opacity-65'
                              }`}
                              title={
                                canDelete
                                  ? isAr
                                    ? 'حذف'
                                    : 'Delete'
                                  : projectDeleteLocked
                                    ? isAr
                                      ? 'حذف المشاريع مقفل من لوحة المدير العام'
                                      : 'Project deletion locked by Manager Mode'
                                    : isAr
                                      ? 'الحذف متاح للمدير العام أو دور Admin'
                                      : 'Executive Manager or Admin required'
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredProjects.map((p) => {
            const isActive = p.id === activeProject.id;
            return (
              <div
                key={p.id}
                onClick={() => onSelectProject(p.id)}
                className={`p-5 rounded-xl border cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-white dark:bg-slate-900 border-amber-500'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-mono text-amber-600 dark:text-amber-400">
                      #{p.serialNo ?? '-'} · {p.projectNumber || p.code} · {p.permitNumber} ·{' '}
                      <span className={municipalStatusTextClass(p.municipalStatusLabel)}>
                        {p.municipalStatusLabel || PROJECT_STATUS_LABELS[p.status][lang]}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-2">
                      {isAr ? p.name : p.nameEn}
                    </h3>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {p.gisData.sectorName} · {isAr ? 'قطعة' : 'Plot'} {p.gisData.plotNumber} ·{' '}
                      {PROJECT_TYPE_LABELS[p.projectType][lang]}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingProject(p);
                        setFormOpen(true);
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title={isAr ? 'تعديل' : 'Edit'}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {projects.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteProject(p.id);
                        }}
                        className={`p-1.5 rounded-lg transition-colors ${
                          canDelete
                            ? 'text-rose-500 hover:bg-rose-500/10'
                            : 'text-slate-400 hover:text-rose-400 opacity-65'
                        }`}
                        title={
                          canDelete
                            ? isAr
                              ? 'حذف'
                              : 'Delete'
                            : projectDeleteLocked
                              ? isAr
                                ? 'حذف المشاريع مقفل من لوحة المدير العام'
                                : 'Project deletion locked by Manager Mode'
                              : isAr
                                ? 'الحذف متاح للمدير العام أو دور Admin'
                                : 'Executive Manager or Admin required'
                        }
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <span className="text-slate-500 block">{isAr ? 'المقاول' : 'Contractor'}</span>
                    <span className="truncate block text-slate-900 dark:text-slate-100">
                      {p.contractorBranch}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">{isAr ? 'المهندس' : 'Engineer'}</span>
                    <span className="truncate block text-slate-800 dark:text-slate-200">
                      {p.residentEngineer}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">{isAr ? 'البطاقة' : 'Card'}</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {p.engineerCardNo || '—'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Active Project Administrative Identity Strip */}
      <div className="p-5 rounded-2xl holo-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs font-mono text-amber-600 dark:text-amber-400">
              {isAr ? 'ملف المشروع المحدد:' : 'Selected Registry File:'}{' '}
              {activeProject.projectNumber || activeProject.code} · {isAr ? 'إجازة' : 'Permit'}{' '}
              {activeProject.permitNumber}
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isAr ? activeProject.name : activeProject.nameEn}
            </h3>
          </div>
          <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
            {isAr ? 'الميزانية التقديرية:' : 'Budget:'}{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {formatAED(activeProject.approvedBudget, lang)}
            </strong>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
          <div>
            <span className="text-slate-500 block">{isAr ? 'المنطقة / القطاع' : 'Region / Area'}</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {activeProject.gisData.sectorName}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">{isAr ? 'رقم القطعة' : 'Plot No.'}</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {activeProject.gisData.plotNumber}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">{isAr ? 'الشركة المقاولة' : 'Contractor'}</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {activeProject.contractorBranch}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">{isAr ? 'الاستشاري' : 'Consultant'}</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {activeProject.consultantOffice}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">{isAr ? 'المهندس / البطاقة' : 'Engineer / Card'}</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {activeProject.residentEngineer} ({activeProject.engineerCardNo || '—'})
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">{isAr ? 'الحالة البلدية' : 'Municipal Status'}</span>
            <span className={municipalStatusTextClass(activeProject.municipalStatusLabel)}>
              {activeProject.municipalStatusLabel ||
                PROJECT_STATUS_LABELS[activeProject.status][lang]}
            </span>
          </div>
        </div>

        {activeProject.registryNotes && (
          <div className="p-3 rounded-lg bg-rose-500/5 border border-rose-500/20 text-xs text-rose-600 dark:text-rose-400">
            {activeProject.registryNotes}
          </div>
        )}
      </div>

      {/* Active Project Deep Details: Phases + Milestones + Documents */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Phases */}
        <div className="p-6 rounded-2xl holo-card space-y-4">
          <div className="flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-sky-600 dark:text-[#00F0FF]" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {isAr ? 'المراحل التنفيذية للمشروع' : 'Construction Phases & Progress'}
            </h3>
          </div>
          <div className="space-y-4">
            {activeProject.phases.map((ph) => (
              <div
                key={ph.id}
                className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {isAr ? ph.name : ph.nameEn}
                  </div>
                  <span className="text-xs font-mono font-semibold text-amber-600 dark:text-amber-400">
                    {ph.progressPercentage}% ({isAr ? 'الوزن' : 'Wt'} {ph.weightPercentage}%)
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={ph.progressPercentage}
                  onChange={(e) => handlePhaseProgressChange(ph.id, Number(e.target.value))}
                  className="w-full accent-amber-600 cursor-pointer"
                />
                <div className="flex justify-between text-xs text-slate-500 font-mono">
                  <span>{ph.startDate}</span>
                  <span>{ph.endDate}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Financial Milestones + Chunked Documents */}
        <div className="space-y-6">
          <div className="p-6 rounded-2xl holo-card space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isAr ? 'دفعات العقد والمستخلصات (AED)' : 'Financial Payment Milestones (AED)'}
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeProject.paymentMilestones.map((ms) => (
                <div key={ms.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {isAr ? ms.title : ms.titleEn}
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      {ms.dueDate} {ms.invoiceNumber ? `· ${ms.invoiceNumber}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatAED(ms.amountAED, lang)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleMilestoneStatus(ms.id)}
                      className={`px-2.5 py-1 rounded text-xs font-medium ${
                        ms.status === 'paid'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : ms.status === 'invoiced'
                            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {ms.status === 'paid'
                        ? isAr
                          ? 'مدفوع'
                          : 'Paid'
                        : ms.status === 'invoiced'
                          ? isAr
                            ? 'مفوتر'
                            : 'Invoiced'
                          : isAr
                            ? 'مجدول'
                            : 'Pending'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-6 rounded-2xl holo-card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {isAr ? 'مستندات ومخططات المشروع' : 'Engineering Documents (Chunked 800KB)'}
              </h3>
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-amber-600 hover:text-white text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>
                  {uploading
                    ? isAr
                      ? 'جاري التجزئة...'
                      : 'Chunking...'
                    : isAr
                      ? 'رفع ملف PDF / صورة'
                      : 'Upload PDF / Drawing'}
                </span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,image/*"
                onChange={handleUploadDocument}
                className="hidden"
              />
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(activeProject.documents || []).map((docItem) => (
                <div
                  key={docItem.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {docItem.name}
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      {docItem.category} · {(docItem.sizeBytes / 1024).toFixed(0)} KB ·{' '}
                      {docItem.uploadedAt}
                      {docItem.manifestId ? ' · Chunked' : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewingDoc(docItem)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-amber-500 text-xs font-medium text-slate-700 dark:text-slate-200 shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{isAr ? 'معاينة' : 'View'}</span>
                  </button>
                </div>
              ))}
              {(!activeProject.documents || activeProject.documents.length === 0) && (
                <div className="py-6 text-center text-xs text-slate-500">
                  <CheckCircle2 className="w-5 h-5 mx-auto mb-1 text-slate-400" />
                  {isAr ? 'لا توجد مستندات مرفقة بعد.' : 'No documents uploaded yet.'}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <ProjectFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        lang={lang}
        initialProject={editingProject}
        financialEditLocked={financialEditLocked}
        onSave={onSaveProject}
      />

      <DocumentViewerModal
        docItem={viewingDoc}
        onClose={() => setViewingDoc(null)}
        lang={lang}
      />
    </div>
  );
};
