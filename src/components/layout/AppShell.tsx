import React, { useState } from 'react';
import {
  BarChart3,
  Briefcase,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  Menu,
  Scale,
  Settings,
  TrendingUp,
  X,
} from 'lucide-react';
import { useFpa } from '../../context/FpaContext';
import { WorkspaceId } from '../../types/fpa';

const NAV_ITEMS: Array<{
  id: WorkspaceId;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'forecasting', label: 'Forecasting', icon: TrendingUp },
  { id: 'budgeting', label: 'Budgeting', icon: Briefcase },
  { id: 'scenarios', label: 'Scenario Planning', icon: GitBranch },
  { id: 'variance', label: 'Variance Analysis', icon: Scale },
  { id: 'reports', label: 'Reports & Exports', icon: FileSpreadsheet },
  { id: 'data_manager', label: 'Data Manager', icon: Database },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    projects,
    activeProject,
    activeWorkspace,
    setActiveWorkspace,
    setActiveProjectId,
    updateActiveProject,
    lastSavedAt,
  } = useFpa();

  const [mobileOpen, setMobileOpen] = useState(false);

  const activeProjects = projects.filter((p) => p.status === 'active');

  const handleNav = (id: WorkspaceId) => {
    setActiveWorkspace(id);
    setMobileOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[#f4f5f7] text-navy-900">
      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-navy-950/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-navy-800 bg-navy-900 text-slate-100 transition-transform lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-navy-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded border border-navy-500 bg-navy-800 text-white">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold leading-tight tracking-wide text-white">
                The Analytical Workspace
              </div>
              <div className="text-[11px] text-slate-300">
                FP&amp;A Platform
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded p-1 text-slate-300 hover:bg-navy-800 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Active Project Quick Indicator */}
        <div className="border-b border-navy-800 px-4 py-3">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Active Project
          </label>
          <select
            value={activeProject.id}
            onChange={(e) => setActiveProjectId(e.target.value)}
            className="mt-1 w-full rounded border border-navy-700 bg-navy-950 px-2.5 py-1.5 text-sm text-white focus:border-slate-400 focus:outline-none"
          >
            {(activeProjects.length > 0 ? activeProjects : projects).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <div className="mt-1.5 flex items-center justify-between text-xs text-slate-300">
            <span>FY {activeProject.financialYear}</span>
            <span className="rounded bg-navy-800 px-1.5 py-0.5 font-semibold text-slate-100">
              {activeProject.currency}
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeWorkspace === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-medium transition ${
                  isActive
                    ? 'bg-white text-navy-900 font-bold shadow-sm'
                    : 'text-slate-200 hover:bg-navy-800 hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-navy-900' : 'text-slate-300'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-navy-800 px-4 py-3 text-xs text-slate-400">
          <div className="flex items-center gap-1.5 text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Local storage synchronized</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            Saved {new Date(lastSavedAt).toLocaleTimeString()}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded border border-slate-200 p-1.5 text-navy-800 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <div className="text-sm font-bold text-navy-900">
                {activeProject.companyName}
              </div>
              <div className="text-xs text-slate-500">
                {activeProject.industry} &middot; FY {activeProject.financialYear} &middot;{' '}
                {activeProject.currency}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="global-scenario-select"
                className="text-xs font-semibold text-slate-600"
              >
                Scenario:
              </label>
              <select
                id="global-scenario-select"
                value={activeProject.activeScenarioId}
                onChange={(e) =>
                  updateActiveProject((prev) => ({
                    ...prev,
                    activeScenarioId: e.target.value,
                  }))
                }
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-navy-900 focus:border-navy-700 focus:outline-none"
              >
                {activeProject.scenarios.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 md:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
};
