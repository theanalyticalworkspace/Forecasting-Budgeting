import React from 'react';
import { LucideIcon } from 'lucide-react';

export const WorkspaceHeader: React.FC<{
  title: string;
  purpose: string;
  badge?: string;
  actions?: React.ReactNode;
}> = ({ title, purpose, badge, actions }) => (
  <div className="mb-6 flex flex-col gap-3 border-b border-slate-200 pb-4 md:flex-row md:items-center md:justify-between">
    <div>
      <div className="flex items-center gap-2.5">
        <h1 className="text-2xl font-bold tracking-tight text-navy-900">{title}</h1>
        {badge && (
          <span className="rounded border border-navy-200 bg-navy-50 px-2 py-0.5 text-xs font-semibold text-navy-700">
            {badge}
          </span>
        )}
      </div>
      <p className="mt-1 text-sm text-slate-600">{purpose}</p>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const KpiCard: React.FC<{
  label: string;
  value: string;
  subtext?: string;
  delta?: string;
  deltaTone?: 'positive' | 'negative' | 'neutral';
  icon?: LucideIcon;
  onClick?: () => void;
}> = ({ label, value, subtext, delta, deltaTone = 'neutral', icon: Icon, onClick }) => {
  const toneClasses =
    deltaTone === 'positive'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : deltaTone === 'negative'
        ? 'bg-rose-50 text-rose-800 border-rose-200'
        : 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <div
      onClick={onClick}
      className={`rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition ${
        onClick ? 'cursor-pointer hover:border-navy-400 hover:shadow' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {label}
        </span>
        {Icon && <Icon className="h-4 w-4 text-navy-600" />}
      </div>
      <div className="tabular-nums mt-2 text-2xl font-bold text-navy-900">{value}</div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {subtext && <span className="text-xs text-slate-600">{subtext}</span>}
        {delta && (
          <span className={`tabular-nums rounded border px-1.5 py-0.5 text-xs font-semibold ${toneClasses}`}>
            {delta}
          </span>
        )}
      </div>
    </div>
  );
};

export const SectionCard: React.FC<{
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, rightSlot, children, className = '' }) => (
  <section className={`rounded-lg border border-slate-200 bg-white shadow-sm ${className}`}>
    <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-base font-bold text-navy-900">{title}</h2>
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
      </div>
      {rightSlot && <div className="flex flex-wrap items-center gap-2">{rightSlot}</div>}
    </div>
    <div className="p-5">{children}</div>
  </section>
);

export const EmptyStateCard: React.FC<{
  icon: LucideIcon;
  title: string;
  description: string;
  actions?: React.ReactNode;
}> = ({ icon: Icon, title, description, actions }) => (
  <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
    <div className="flex h-12 w-12 items-center justify-center rounded-full border border-navy-200 bg-navy-50 text-navy-700">
      <Icon className="h-6 w-6" />
    </div>
    <h3 className="mt-4 text-lg font-bold text-navy-900">{title}</h3>
    <p className="mt-1.5 max-w-xl text-sm text-slate-600">{description}</p>
    {actions && <div className="mt-5 flex flex-wrap justify-center gap-3">{actions}</div>}
  </div>
);

export const WorkflowProgressBar: React.FC<{
  steps: Array<{ label: string; completed: boolean; active?: boolean; onClick?: () => void }>;
}> = ({ steps }) => (
  <div className="mb-5 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5">
    <span className="mr-2 text-xs font-bold uppercase tracking-wider text-slate-500">
      Workflow:
    </span>
    {steps.map((s, idx) => (
      <React.Fragment key={s.label}>
        <button
          type="button"
          onClick={s.onClick}
          className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition ${
            s.active
              ? 'bg-navy-800 text-white'
              : s.completed
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          <span>{idx + 1}.</span>
          <span>{s.label}</span>
        </button>
        {idx < steps.length - 1 && <span className="text-slate-300">→</span>}
      </React.Fragment>
    ))}
  </div>
);
