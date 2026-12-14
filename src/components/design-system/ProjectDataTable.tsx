import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Box, Compass, ExternalLink, Search } from 'lucide-react';
import { REGION_GROUPS } from '../../data/seedData';
import { formatAED, PROJECT_STATUS_LABELS } from '../../i18n/translations';
import { Language, Project, WorkspaceRoute } from '../../types/bunyan';
import { EmptyState, StatusBadge, StatusTone } from './CorePrimitives';

interface ProjectDataTableProps {
  lang: Language;
  projects: Project[];
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onNavigate?: (route: WorkspaceRoute) => void;
  maxRows?: number;
  compact?: boolean;
}

export function getMunicipalTone(label?: string, status?: Project['status']): StatusTone {
  if (label === 'موقوف' || status === 'suspended') return 'red';
  if (label === 'منجز' || status === 'completed') return 'green';
  if (label?.includes('تغير')) return 'orange';
  if (label?.startsWith('قائم') || status === 'under_construction') return 'cyan';
  return 'gold';
}

export const ProjectDataTable: React.FC<ProjectDataTableProps> = ({
  lang,
  projects,
  activeProjectId,
  onSelectProject,
  onNavigate,
  maxRows,
  compact = false,
}) => {
  const isAr = lang === 'ar';
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'serial' | 'budget' | 'progress'>('serial');
  const [sortAsc, setSortAsc] = useState(true);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (region !== 'all' && p.regionGroup !== region) return false;
      if (!q) return true;
      return (
        (p.projectNumber || '').toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.permitNumber.toLowerCase().includes(q) ||
        p.gisData.plotNumber.toLowerCase().includes(q) ||
        p.gisData.sectorName.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.residentEngineer.toLowerCase().includes(q) ||
        p.contractorBranch.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      const mul = sortAsc ? 1 : -1;
      if (sortBy === 'budget') return (a.approvedBudget - b.approvedBudget) * mul;
      if (sortBy === 'progress') return (a.actualProgress - b.actualProgress) * mul;
      return ((a.serialNo ?? 999) - (b.serialNo ?? 999)) * mul;
    });

    return maxRows ? list.slice(0, maxRows) : list;
  }, [projects, query, region, sortBy, sortAsc, maxRows]);

  const toggleSort = (key: 'serial' | 'budget' | 'progress') => {
    if (sortBy === key) setSortAsc((v) => !v);
    else {
      setSortBy(key);
      setSortAsc(key === 'serial');
    }
  };

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isAr
                ? 'بحث بالرقم، الإجازة، القطعة، المنطقة، المهندس...'
                : 'Search project #, permit, plot, sector, engineer...'
            }
            className="w-full ps-8 pe-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#050B18]/70 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 dark:focus:border-[#00F0FF]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            aria-label="Filter by region"
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#050B18]/70 text-xs text-slate-800 dark:text-slate-200"
          >
            <option value="all">
              {isAr ? `كل المناطق (${projects.length})` : `All Regions (${projects.length})`}
            </option>
            {REGION_GROUPS.map((rg) => (
              <option key={rg} value={rg}>
                {rg} ({projects.filter((p) => p.regionGroup === rg).length})
              </option>
            ))}
          </select>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-sky-500/30 dark:border-[#00F0FF]/30 bg-sky-500/10 dark:bg-[#00F0FF]/10 text-sky-700 dark:text-[#00F0FF] text-xs font-medium hover:brightness-110 transition-all whitespace-nowrap"
            >
              <span>{isAr ? 'السجل الكامل' : 'Full Registry'}</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title={isAr ? 'لا توجد مشاريع مطابقة' : 'No Matching Projects'}
          description={
            isAr
              ? 'جرّب تغيير كلمات البحث أو إزالة تصفية المنطقة.'
              : 'Try adjusting your search filter or region selection.'
          }
        />
      ) : (
        <div className="overflow-x-auto max-h-[380px] rounded-xl border border-slate-200/80 dark:border-white/10">
          <table className="w-full text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100/95 dark:bg-[#080F1F]/95 backdrop-blur-md text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-white/10">
              <tr>
                <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('serial')}
                    className="inline-flex items-center gap-1 hover:text-sky-600 dark:hover:text-[#00F0FF]"
                  >
                    <span>#</span>
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                  {isAr ? 'المشروع والقطعة' : 'Project & Plot'}
                </th>
                {!compact && (
                  <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                    {isAr ? 'المقاول / المهندس' : 'Contractor / Engineer'}
                  </th>
                )}
                <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                  {isAr ? 'الحالة' : 'Status'}
                </th>
                <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('progress')}
                    className="inline-flex items-center gap-1 hover:text-sky-600 dark:hover:text-[#00F0FF]"
                  >
                    <span>{isAr ? 'الإنجاز' : 'Progress'}</span>
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-end font-semibold whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('budget')}
                    className="inline-flex items-center gap-1 hover:text-sky-600 dark:hover:text-[#00F0FF]"
                  >
                    <span>{isAr ? 'قيمة العقد' : 'Budget'}</span>
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </button>
                </th>
                {onNavigate && (
                  <th className="py-2.5 px-3 text-end font-semibold whitespace-nowrap">
                    {isAr ? 'ربط' : 'Open'}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {filtered.map((p) => {
                const isSelected = p.id === activeProjectId;
                const statusLabel =
                  p.municipalStatusLabel || PROJECT_STATUS_LABELS[p.status][lang];
                const tone = getMunicipalTone(p.municipalStatusLabel, p.status);
                return (
                  <tr
                    key={p.id}
                    onClick={() => onSelectProject(p.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-sky-500/10 dark:bg-[#00F0FF]/10'
                        : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      <span className="font-semibold text-sky-700 dark:text-[#00F0FF]">
                        {p.projectNumber || p.code}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 max-w-[260px]">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {isAr ? p.name : p.nameEn}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono">
                        {p.gisData.sectorName} · {isAr ? 'قطعة' : 'Plot'} {p.gisData.plotNumber} ·{' '}
                        {p.permitNumber}
                      </div>
                    </td>
                    {!compact && (
                      <td className="py-2.5 px-3 max-w-[200px]">
                        <div className="text-slate-700 dark:text-slate-200 truncate">
                          {p.contractorBranch}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {p.residentEngineer} ({p.engineerCardNo || '—'})
                        </div>
                      </td>
                    )}
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <StatusBadge label={statusLabel} tone={tone} />
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-2 min-w-[90px]">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              tone === 'red'
                                ? 'bg-[#FF405C]'
                                : tone === 'green'
                                  ? 'bg-[#00E5A8]'
                                  : 'bg-gradient-to-l from-[#00F0FF] to-[#1677FF]'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, p.actualProgress))}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-slate-700 dark:text-slate-200 w-8 text-end">
                          {p.actualProgress}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                      {formatAED(p.approvedBudget, lang)}
                    </td>
                    {onNavigate && (
                      <td className="py-2.5 px-3 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectProject(p.id);
                              onNavigate('bim3d');
                            }}
                            title={isAr ? 'فتح نموذج BIM 3D' : 'Open 3D BIM'}
                            className="p-1.5 rounded-lg text-sky-600 dark:text-[#00F0FF] hover:bg-sky-500/10"
                          >
                            <Box className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectProject(p.id);
                              onNavigate('gis');
                            }}
                            title={isAr ? 'عرض على خريطة GIS' : 'View on GIS Map'}
                            className="p-1.5 rounded-lg text-emerald-600 dark:text-[#00E5A8] hover:bg-emerald-500/10"
                          >
                            <Compass className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
