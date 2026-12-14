import React from 'react';
import { LucideIcon, Inbox, X } from 'lucide-react';
import { motion } from 'motion/react';

/* ---------------- GlassCard ---------------- */
interface GlassCardProps {
  children: React.ReactNode;
  className?: string;
  glow?: 'cyan' | 'blue' | 'gold' | 'green' | 'none';
  onClick?: () => void;
}

export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  className = '',
  glow = 'cyan',
  onClick,
}) => {
  const glowHover =
    glow === 'cyan'
      ? 'hover:border-sky-400/50 dark:hover:border-[#00F0FF]/40'
      : glow === 'gold'
        ? 'hover:border-amber-400/50 dark:hover:border-[#D6A64F]/45'
        : glow === 'green'
          ? 'hover:border-emerald-400/50 dark:hover:border-[#00E5A8]/45'
          : glow === 'blue'
            ? 'hover:border-blue-500/50 dark:hover:border-[#1677FF]/50'
            : '';

  return (
    <div
      onClick={onClick}
      className={`holo-card rounded-2xl transition-all duration-200 ${glowHover} ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
};

/* ---------------- NeonButton ---------------- */
interface NeonButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'cyan' | 'blue' | 'gold' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  icon?: LucideIcon;
}

export const NeonButton: React.FC<NeonButtonProps> = ({
  variant = 'cyan',
  size = 'md',
  icon: Icon,
  children,
  className = '',
  type = 'button',
  ...rest
}) => {
  const variantClasses: Record<NonNullable<NeonButtonProps['variant']>, string> = {
    cyan: 'bg-gradient-to-l from-[#00F0FF] to-[#1677FF] text-[#050B18] font-semibold shadow-sm shadow-cyan-500/20 hover:brightness-110',
    blue: 'bg-[#1677FF] hover:bg-[#1677FF]/90 text-white font-semibold shadow-sm shadow-blue-500/25',
    gold: 'bg-gradient-to-l from-[#D6A64F] to-[#B0832E] text-[#050B18] font-semibold hover:brightness-110',
    ghost:
      'bg-white/80 dark:bg-[#101B30]/75 border border-slate-200 dark:border-[#00F0FF]/20 text-slate-700 dark:text-slate-200 hover:border-sky-500 dark:hover:border-[#00F0FF]/50',
    danger:
      'bg-[#FF405C]/15 border border-[#FF405C]/40 text-rose-600 dark:text-[#FF405C] hover:bg-[#FF405C]/25',
  };

  const sizeClasses: Record<NonNullable<NeonButtonProps['size']>, string> = {
    sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
    md: 'px-4 py-2 text-xs sm:text-sm rounded-xl gap-2',
    lg: 'px-5 py-2.5 text-sm rounded-xl gap-2',
  };

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center whitespace-nowrap transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...rest}
    >
      {Icon && <Icon className="w-4 h-4 shrink-0" />}
      {children}
    </button>
  );
};

/* ---------------- HolographicPanel ---------------- */
interface HolographicPanelProps {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  scanLine?: boolean;
}

export const HolographicPanel: React.FC<HolographicPanelProps> = ({
  title,
  subtitle,
  action,
  children,
  className = '',
  scanLine = false,
}) => {
  return (
    <section
      className={`relative overflow-hidden holo-card rounded-2xl p-5 sm:p-6 ${className}`}
    >
      {scanLine && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-transparent via-[#00F0FF]/10 to-transparent holo-scan-line"
        />
      )}

      {(title || subtitle || action) && (
        <header className="relative z-10 flex flex-wrap items-start justify-between gap-3 mb-4 pb-3 border-b border-slate-200/70 dark:border-white/10">
          <div className="space-y-0.5 min-w-0">
            {title && (
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="w-1.5 h-4 rounded-full bg-gradient-to-b from-[#00F0FF] to-[#1677FF] shrink-0" />
                <span className="truncate">{title}</span>
              </h3>
            )}
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {subtitle}
              </p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}

      <div className="relative z-10">{children}</div>
    </section>
  );
};

/* ---------------- StatusBadge ---------------- */
export type StatusTone = 'cyan' | 'green' | 'gold' | 'orange' | 'red' | 'slate';

interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
  dot?: boolean;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  tone = 'cyan',
  dot = true,
  className = '',
}) => {
  const toneStyles: Record<StatusTone, string> = {
    cyan: 'bg-sky-500/10 text-sky-700 dark:text-[#00F0FF] border-sky-500/30 dark:border-[#00F0FF]/30',
    green:
      'bg-emerald-500/10 text-emerald-700 dark:text-[#00E5A8] border-emerald-500/30 dark:border-[#00E5A8]/30',
    gold: 'bg-amber-500/10 text-amber-700 dark:text-[#D6A64F] border-amber-500/30 dark:border-[#D6A64F]/35',
    orange:
      'bg-orange-500/10 text-orange-700 dark:text-[#FF9D42] border-orange-500/30 dark:border-[#FF9D42]/30',
    red: 'bg-rose-500/10 text-rose-700 dark:text-[#FF405C] border-rose-500/30 dark:border-[#FF405C]/30',
    slate:
      'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-400/30 dark:border-white/15',
  };

  const dotColors: Record<StatusTone, string> = {
    cyan: 'bg-sky-500 dark:bg-[#00F0FF]',
    green: 'bg-emerald-500 dark:bg-[#00E5A8]',
    gold: 'bg-amber-500 dark:bg-[#D6A64F]',
    orange: 'bg-orange-500 dark:bg-[#FF9D42]',
    red: 'bg-rose-500 dark:bg-[#FF405C]',
    slate: 'bg-slate-400',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${toneStyles[tone]} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${dotColors[tone]}`} />}
      <span>{label}</span>
    </span>
  );
};

/* ---------------- ModalDialog ---------------- */
interface ModalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const ModalDialog: React.FC<ModalDialogProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-3xl',
  children,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050B18]/80 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} max-h-[88vh] flex flex-col holo-card rounded-2xl overflow-hidden shadow-2xl`}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-white/10">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </motion.div>
    </div>
  );
};

/* ---------------- LoadingSkeleton ---------------- */
export const LoadingSkeleton: React.FC<{ lines?: number; className?: string }> = ({
  lines = 3,
  className = '',
}) => (
  <div className={`space-y-2.5 animate-pulse ${className}`}>
    {Array.from({ length: lines }).map((_, idx) => (
      <div
        key={idx}
        className="h-4 rounded-lg bg-slate-200/80 dark:bg-white/10"
        style={{ width: `${Math.max(45, 95 - idx * 14)}%` }}
      />
    ))}
  </div>
);

/* ---------------- EmptyState ---------------- */
interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon: Icon = Inbox,
  action,
}) => (
  <div className="flex flex-col items-center justify-center text-center py-10 px-4 rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50/50 dark:bg-white/[0.02] space-y-3">
    <div className="w-11 h-11 rounded-xl bg-sky-500/10 dark:bg-[#00F0FF]/10 border border-sky-500/20 dark:border-[#00F0FF]/25 flex items-center justify-center">
      <Icon className="w-5 h-5 text-sky-600 dark:text-[#00F0FF]" />
    </div>
    <div className="space-y-1 max-w-sm">
      <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h4>
      {description && (
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {description}
        </p>
      )}
    </div>
    {action && <div className="pt-1">{action}</div>}
  </div>
);
