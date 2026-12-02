import React, { useState } from 'react';
import {
  Archive,
  Copy,
  Download,
  FolderOpen,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { SectionCard, WorkspaceHeader } from '../components/ui/Primitives';
import { useFpa } from '../context/FpaContext';
import { CurrencyCode } from '../types/fpa';
import { formatDateTime, uid } from '../utils/formatters';

const CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'AED', 'SAR', 'CAD', 'AUD', 'JPY'];

export const ProjectsWorkspace: React.FC = () => {
  const {
    projects,
    activeProject,
    setActiveProjectId,
    setActiveWorkspace,
    createProject,
    loadSampleCaseStudy,
    renameProject,
    duplicateProject,
    toggleArchiveProject,
    deleteProject,
    updateActiveProject,
    exportAllProjectsJson,
    importProjectsJson,
  } = useFpa();

  const [newName, setNewName] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [newIndustry, setNewIndustry] = useState('Technology & Services');
  const [newFy, setNewFy] = useState(2026);
  const [newCurrency, setNewCurrency] = useState<CurrencyCode>('USD');
  const [loadSample, setLoadSample] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptCode, setNewDeptCode] = useState('');
  const [newDeptHeadcount, setNewDeptHeadcount] = useState(0);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newCompany.trim()) return;
    createProject({
      name: newName.trim(),
      companyName: newCompany.trim(),
      industry: newIndustry.trim() || 'Corporate',
      financialYear: Number(newFy) || 2026,
      currency: newCurrency,
      loadSample,
    });
    setNewName('');
    setNewCompany('');
    setStatusMessage(`Created project "${newName.trim()}" and set it as active.`);
  };

  const handleBackupDownload = () => {
    const json = exportAllProjectsJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `the_analytical_workspace_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBackupUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importProjectsJson(String(reader.result ?? ''));
      setStatusMessage(res.message);
    };
    reader.readAsText(file);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateActiveProject(
        (prev) => ({
          ...prev,
          companyLogoDataUrl: String(reader.result ?? ''),
        }),
        { action: 'Company Logo Updated', details: `Uploaded logo (${file.name}) for PDF cover pages.` }
      );
      setStatusMessage('Company logo saved to active project for PDF report headers.');
    };
    reader.readAsDataURL(file);
  };

  const handleAddDepartment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptName.trim() || !newDeptCode.trim()) return;
    const id = uid('dept');
    updateActiveProject(
      (prev) => ({
        ...prev,
        departments: [
          ...prev.departments,
          {
            id,
            name: newDeptName.trim(),
            code: newDeptCode.trim().toUpperCase(),
            headcount: Number(newDeptHeadcount) || 0,
          },
        ],
      }),
      { action: 'Department Added', details: `Added department ${newDeptName.trim()} (${newDeptCode.trim().toUpperCase()}).` }
    );
    setNewDeptName('');
    setNewDeptCode('');
    setNewDeptHeadcount(0);
  };

  return (
    <div>
      <WorkspaceHeader
        title="Project Management Workspace"
        purpose="Create, open, duplicate, archive, and back up multi-year FP&A planning workspaces."
        badge={`${projects.length} Project(s)`}
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={loadSampleCaseStudy}
              className="rounded border border-navy-300 bg-navy-50 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-navy-100"
            >
              Load Sample Case Study
            </button>
            <button
              type="button"
              onClick={handleBackupDownload}
              className="flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON Backup</span>
            </button>
            <label className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5" />
              <span>Restore Backup</span>
              <input type="file" accept=".json" onChange={handleBackupUpload} className="hidden" />
            </label>
          </div>
        }
      />

      {statusMessage && (
        <div className="mb-4 rounded border border-navy-200 bg-navy-50 px-4 py-2.5 text-sm text-navy-900">
          {statusMessage}
        </div>
      )}

      <div className="mb-6 rounded border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
        <strong>Persistence Notice:</strong> Projects are saved automatically in your browser&apos;s local storage (`localStorage`). Clearing browser site data removes local records; use <strong>Export JSON Backup</strong> regularly to archive projects externally.
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Create New Project */}
        <SectionCard
          title="Create New FP&A Project"
          subtitle="Initialize an isolated planning workspace"
        >
          <form onSubmit={handleCreate} className="space-y-3 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Project Name *</label>
              <input
                type="text"
                required
                placeholder="e.g., FY 2026 Annual Operating Plan"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="input-cell mt-1 w-full rounded px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Company Name *</label>
              <input
                type="text"
                required
                placeholder="e.g., Northstar Industrial LLC"
                value={newCompany}
                onChange={(e) => setNewCompany(e.target.value)}
                className="input-cell mt-1 w-full rounded px-3 py-1.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Financial Year</label>
                <input
                  type="number"
                  value={newFy}
                  onChange={(e) => setNewFy(Number(e.target.value))}
                  className="input-cell mt-1 w-full rounded px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Currency</label>
                <select
                  value={newCurrency}
                  onChange={(e) => setNewCurrency(e.target.value as CurrencyCode)}
                  className="input-cell mt-1 w-full rounded px-2.5 py-1.5 text-sm"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Industry</label>
              <input
                type="text"
                value={newIndustry}
                onChange={(e) => setNewIndustry(e.target.value)}
                className="input-cell mt-1 w-full rounded px-3 py-1.5 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={loadSample}
                onChange={(e) => setLoadSample(e.target.checked)}
              />
              <span>Pre-populate with sample 24-month historical dataset for evaluation</span>
            </label>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded bg-navy-800 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-900"
            >
              <Plus className="h-4 w-4" />
              <span>Create Project</span>
            </button>
          </form>
        </SectionCard>

        {/* Saved Projects List */}
        <SectionCard
          title="Saved Projects"
          subtitle="Select a project to open across all workspaces"
          className="lg:col-span-2"
        >
          <div className="space-y-3">
            {projects.map((p) => {
              const isCurrent = p.id === activeProject.id;
              return (
                <div
                  key={p.id}
                  className={`rounded-lg border p-4 transition ${
                    isCurrent
                      ? 'border-navy-700 bg-navy-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      {editingId === p.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={renameText}
                            onChange={(e) => setRenameText(e.target.value)}
                            className="input-cell rounded px-2 py-1 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              renameProject(p.id, renameText);
                              setEditingId(null);
                            }}
                            className="rounded bg-navy-800 px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-navy-900">{p.name}</h3>
                          {isCurrent && (
                            <span className="rounded bg-navy-800 px-2 py-0.5 text-[11px] font-semibold text-white">
                              Active
                            </span>
                          )}
                          {p.status === 'archived' && (
                            <span className="rounded bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              Archived
                            </span>
                          )}
                        </div>
                      )}
                      <div className="mt-1 text-xs text-slate-600">
                        {p.companyName} &middot; {p.industry} &middot; FY {p.financialYear} &middot;{' '}
                        {p.currency} &middot; {p.historicalData.length} hist / {p.actualData.length} actuals
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        Updated {formatDateTime(p.updatedAt)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveProjectId(p.id);
                            setActiveWorkspace('dashboard');
                          }}
                          className="flex items-center gap-1 rounded bg-navy-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-navy-900"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          <span>Open</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(p.id);
                          setRenameText(p.name);
                        }}
                        className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateProject(p.id)}
                        className="flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Duplicate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleArchiveProject(p.id)}
                        className="flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        <span>{p.status === 'active' ? 'Archive' : 'Unarchive'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Delete project "${p.name}"? This cannot be undone.`)) {
                            deleteProject(p.id);
                          }
                        }}
                        className="flex items-center gap-1 rounded border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      </div>

      {/* Active Project Departments & Logo */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard
          title="Departments in Active Project"
          subtitle="Shared across Top-Down Forecasting and Departmental Budgeting"
        >
          <div className="mb-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                  <th className="py-2">Code</th>
                  <th className="py-2">Department Name</th>
                  <th className="py-2 text-right">Headcount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeProject.departments.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2 font-semibold text-navy-800">{d.code}</td>
                    <td className="py-2">{d.name}</td>
                    <td className="tabular-nums py-2 text-right">{d.headcount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form onSubmit={handleAddDepartment} className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Department Name"
              value={newDeptName}
              onChange={(e) => setNewDeptName(e.target.value)}
              className="input-cell flex-1 rounded px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Code (e.g. FIN)"
              value={newDeptCode}
              onChange={(e) => setNewDeptCode(e.target.value)}
              className="input-cell w-28 rounded px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              placeholder="HC"
              value={newDeptHeadcount}
              onChange={(e) => setNewDeptHeadcount(Number(e.target.value))}
              className="input-cell w-20 rounded px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="rounded bg-navy-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-900"
            >
              Add Dept
            </button>
          </form>
        </SectionCard>

        <SectionCard
          title="Company Branding for PDF Reports"
          subtitle="Upload an optional PNG/JPG company logo for exported PDF cover pages"
        >
          <div className="flex items-center gap-4">
            {activeProject.companyLogoDataUrl ? (
              <img
                src={activeProject.companyLogoDataUrl}
                alt="Company Logo"
                className="h-16 w-16 rounded border border-slate-200 object-contain p-1"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded border border-dashed border-slate-300 text-xs text-slate-400">
                No Logo
              </div>
            )}
            <div className="space-y-2">
              <label className="inline-block cursor-pointer rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50">
                Upload Logo Image
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
              {activeProject.companyLogoDataUrl && (
                <button
                  type="button"
                  onClick={() =>
                    updateActiveProject((prev) => ({
                      ...prev,
                      companyLogoDataUrl: undefined,
                    }))
                  }
                  className="ml-2 text-xs text-rose-700 hover:underline"
                >
                  Remove Logo
                </button>
              )}
              <p className="text-xs text-slate-500">
                Stored locally in the project and embedded onto PDF cover pages.
              </p>
            </div>
          </div>
        </SectionCard>
      </div>
    </div>
  );
};
