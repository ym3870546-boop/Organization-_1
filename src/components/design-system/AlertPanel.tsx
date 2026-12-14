import React from 'react';
import { AlertCircle, AlertTriangle, ArrowUpLeft, ArrowUpRight, Info, ShieldCheck } from 'lucide-react';
import { AlertItem, Language, WorkspaceRoute } from '../../types/bunyan';

interface AlertPanelProps {
  lang: Language;
  alerts: AlertItem[];
  onSelectProject?: (id: string) => void;
  onNavigate?: (route: WorkspaceRoute) => void;
  maxItems?: number;
}

export const AlertPanel: React.FC<AlertPanelProps> = ({
  lang,
  alerts,
  onSelectProject,
  onNavigate,
  maxItems = 6,
}) => {
  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowUpLeft : ArrowUpRight;
  const visible = alerts.slice(0, maxItems);

  const severityStyles: Record<
    AlertItem['severity'],
    { border: string; iconBg: string; iconColor: string; Icon: typeof AlertTriangle }
  > = {
    critical: {
      border: 'border-rose-500/30 dark:border-[#FF405C]/35 bg-rose-500/[0.04]',
      iconBg: 'bg-rose-500/15',
      iconColor: 'text-rose-600 dark:text-[#FF405C]',
      Icon: AlertCircle,
    },
    warning: {
      border: 'border-amber-500/30 dark:border-[#FF9D42]/35 bg-amber-500/[0.04]',
      iconBg: 'bg-amber-500/15',
      iconColor: 'text-amber-600 dark:text-[#FF9D42]',
      Icon: AlertTriangle,
    },
    info: {
      border: 'border-sky-500/30 dark:border-[#00F0FF]/30 bg-sky-500/[0.04]',
      iconBg: 'bg-sky-500/15',
      iconColor: 'text-sky-600 dark:text-[#00F0FF]',
      Icon: Info,
    },
    success: {
      border: 'border-emerald-500/30 dark:border-[#00E5A8]/30 bg-emerald-500/[0.04]',
      iconBg: 'bg-emerald-500/15',
      iconColor: 'text-emerald-600 dark:text-[#00E5A8]',
      Icon: ShieldCheck,
    },
  };

  return (
    <div className="space-y-2.5">
      {visible.map((alert) => {
        const st = severityStyles[alert.severity];
        const Icon = st.Icon;
        return (
          <button
            key={alert.id}
            type="button"
            onClick={() => {
              if (alert.projectId && onSelectProject) onSelectProject(alert.projectId);
              if (onNavigate) onNavigate(alert.route);
            }}
            className={`w-full text-start p-3.5 rounded-xl border transition-all hover:brightness-105 flex items-start gap-3 ${st.border}`}
          >
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${st.iconBg}`}>
              <Icon className={`w-4 h-4 ${st.iconColor}`} />
            </div>
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {isAr ? alert.titleAr : alert.titleEn}
                </span>
                <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                  {alert.timestamp}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                {isAr ? alert.descriptionAr : alert.descriptionEn}
              </p>
            </div>
            <ArrowIcon className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-1" />
          </button>
        );
      })}
    </div>
  );
};
