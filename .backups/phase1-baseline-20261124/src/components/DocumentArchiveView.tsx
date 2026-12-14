import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  Eye,
  FilePlus2,
  FileText,
  FolderOpen,
  Search,
} from 'lucide-react';
import { REGISTRY_PDF_URL } from '../data/seedData';
import { storeChunkedFile } from '../services/chunkedStorage';
import { auth } from '../services/firebase';
import { saveProjectToCloud } from '../services/firestoreSync';
import { Language, Project, ProjectDocument } from '../types/bunyan';
import { DocumentViewerModal } from './DocumentViewerModal';
import {
  EmptyState,
  GlassCard,
  HolographicPanel,
  NeonButton,
  StatusBadge,
} from './design-system/CorePrimitives';

interface DocumentArchiveViewProps {
  lang: Language;
  projects: Project[];
  activeProject: Project;
  onSelectProject: (id: string) => void;
  onSaveProject: (project: Project) => void;
}

const OFFICIAL_REGISTRY_DOC: ProjectDocument = {
  id: 'official-sharjah-registry-pdf',
  name: 'السجل الشامل والموحد للمشاريع الهندسية — بلدية مدينة الشارقة.pdf',
  category: 'permit',
  mimeType: 'application/pdf',
  sizeBytes: 648000,
  uploadedAt: '2026-01-15',
  localDataUrl: REGISTRY_PDF_URL,
};

const DOC_CATEGORY_LABELS: Record<ProjectDocument['category'], { ar: string; en: string }> = {
  permit: { ar: 'رخص وإجازات بناء', en: 'Permits' },
  architectural: { ar: 'مخططات معمارية', en: 'Architectural' },
  structural: { ar: 'مخططات إنشائية', en: 'Structural' },
  mep: { ar: 'الأنظمة الكهروميكانيكية', en: 'MEP' },
  contract: { ar: 'عقود ومستندات قانونية', en: 'Contracts' },
  boq: { ar: 'جداول الكميات BOQ', en: 'BOQ Schedules' },
};

export const DocumentArchiveView: React.FC<DocumentArchiveViewProps> = ({
  lang,
  projects,
  activeProject,
  onSelectProject,
  onSaveProject,
}) => {
  const isAr = lang === 'ar';
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | ProjectDocument['category']>('all');
  const [uploadCategory, setUploadCategory] =
    useState<ProjectDocument['category']>('architectural');
  const [uploading, setUploading] = useState(false);
  const [viewingDoc, setViewingDoc] = useState<ProjectDocument | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const allDocs = useMemo(() => {
    const list: { project: Project | null; doc: ProjectDocument }[] = [
      { project: null, doc: OFFICIAL_REGISTRY_DOC },
    ];
    for (const p of projects) {
      for (const doc of p.documents || []) {
        list.push({ project: p, doc });
      }
    }
    const q = search.trim().toLowerCase();
    return list.filter(({ project, doc }) => {
      if (category !== 'all' && doc.category !== category) return false;
      if (!q) return true;
      return (
        doc.name.toLowerCase().includes(q) ||
        (project?.projectNumber || project?.code || '').toLowerCase().includes(q) ||
        (project?.name || '').toLowerCase().includes(q) ||
        (project?.gisData.sectorName || '').toLowerCase().includes(q)
      );
    });
  }, [projects, search, category]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
        category: uploadCategory,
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
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'أرشيف المخططات والوثائق الهندسية' : 'Engineering Drawings & Documents Archive'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'مستودع مركزي للمخططات والملفات السحابية المجزأة (800KB Chunked Storage) عبر جميع المشاريع'
              : 'Centralized repository for CAD PDFs, permits, contracts, and 800KB chunked cloud drawings'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={uploadCategory}
            onChange={(e) => setUploadCategory(e.target.value as ProjectDocument['category'])}
            aria-label="Document Category"
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#080F1F] text-xs"
          >
            {(Object.keys(DOC_CATEGORY_LABELS) as ProjectDocument['category'][]).map((k) => (
              <option key={k} value={k}>
                {DOC_CATEGORY_LABELS[k][lang]}
              </option>
            ))}
          </select>
          <NeonButton
            variant="cyan"
            icon={FilePlus2}
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploading
              ? isAr
                ? 'جاري الرفع والتجزئة...'
                : 'Chunking...'
              : isAr
                ? `رفع للمشروع (${activeProject.projectNumber || activeProject.code})`
                : `Upload to ${activeProject.code}`}
          </NeonButton>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,image/*"
            onChange={handleUpload}
            className="hidden"
          />
        </div>
      </div>

      {/* Category Filter Pills & Search */}
      <GlassCard className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isAr ? 'بحث باسم المخطط، رقم المشروع، المنطقة...' : 'Search file name, project #, area...'}
            className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#050B18]/75 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
              category === 'all'
                ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] border-transparent font-semibold'
                : 'bg-white/70 dark:bg-[#050B18]/60 border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300'
            }`}
          >
            {isAr ? `الكل (${allDocs.length})` : `All (${allDocs.length})`}
          </button>
          {(Object.keys(DOC_CATEGORY_LABELS) as ProjectDocument['category'][]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
                category === cat
                  ? 'bg-sky-600 dark:bg-[#00F0FF] text-white dark:text-[#050B18] border-transparent font-semibold'
                  : 'bg-white/70 dark:bg-[#050B18]/60 border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300'
              }`}
            >
              {DOC_CATEGORY_LABELS[cat][lang]}
            </button>
          ))}
        </div>
      </GlassCard>

      {/* Documents Grid */}
      <HolographicPanel
        title={isAr ? `الملفات والمخططات المفهرسة (${allDocs.length})` : `Indexed Drawings & Files (${allDocs.length})`}
        subtitle={
          isAr
            ? 'انقر على معاينة لفتح المخطط الهندسي أو تنزيله من التخزين السحابي المجزأ'
            : 'Click Preview to view or reassemble 800KB chunked cloud documents'
        }
      >
        {allDocs.length === 0 ? (
          <EmptyState
            icon={Archive}
            title={isAr ? 'لا توجد وثائق مطابقة' : 'No Matching Documents'}
            description={
              isAr
                ? 'قم برفع ملفات PDF أو صور مخططات للمشروع المحدد أو عدّل خيارات التصفية.'
                : 'Upload new PDF blueprints or adjust your search filter.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {allDocs.map(({ project, doc }) => (
              <div
                key={`${project?.id || 'global'}-${doc.id}`}
                onClick={() => project && onSelectProject(project.id)}
                className="p-4 rounded-xl bg-slate-50/90 dark:bg-[#050B18]/75 border border-slate-200 dark:border-white/10 hover:border-sky-400 dark:hover:border-[#00F0FF]/45 transition-all flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/10 dark:bg-[#00F0FF]/10 border border-sky-500/20 dark:border-[#00F0FF]/25 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5 text-sky-600 dark:text-[#00F0FF]" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                      {doc.name}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {(doc.sizeBytes / 1024).toFixed(0)} KB · {doc.uploadedAt}
                      {doc.manifestId ? ' · Cloud 800KB' : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <StatusBadge
                      label={DOC_CATEGORY_LABELS[doc.category][lang]}
                      tone={doc.id === OFFICIAL_REGISTRY_DOC.id ? 'gold' : 'cyan'}
                      dot={false}
                    />
                    {project ? (
                      <span className="text-[11px] font-mono text-slate-500 truncate">
                        {project.projectNumber || project.code}
                      </span>
                    ) : (
                      <span className="text-[11px] font-mono text-amber-600 dark:text-[#D6A64F]">
                        SHJ-MUN
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setViewingDoc(doc);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/10 dark:bg-[#00F0FF]/15 text-sky-700 dark:text-[#00F0FF] text-xs font-semibold hover:brightness-110 shrink-0"
                  >
                    {doc.localDataUrl || doc.manifestId ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <FolderOpen className="w-3.5 h-3.5" />
                    )}
                    <span>{isAr ? 'معاينة' : 'Open'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </HolographicPanel>

      <DocumentViewerModal
        docItem={viewingDoc}
        onClose={() => setViewingDoc(null)}
        lang={lang}
      />
    </div>
  );
};
