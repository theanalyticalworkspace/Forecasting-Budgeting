import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createBlankProject, createSampleCaseStudyProject } from '../data/projectFactory';
import { CurrencyCode, FpaProject, WorkspaceId } from '../types/fpa';
import { uid } from '../utils/formatters';

const STORAGE_KEY = 'the_analytical_workspace_fpa_state_v1';
const LEGACY_STORAGE_KEY = 'ledgeris_fpa_platform_state_v1';

interface PersistedState {
  projects: FpaProject[];
  activeProjectId: string;
}

interface FpaContextValue {
  projects: FpaProject[];
  activeProject: FpaProject;
  activeWorkspace: WorkspaceId;
  setActiveWorkspace: (ws: WorkspaceId) => void;
  setActiveProjectId: (id: string) => void;
  updateActiveProject: (
    updater: (prev: FpaProject) => FpaProject,
    activityLog?: { action: string; details: string; workspace?: WorkspaceId }
  ) => void;
  createProject: (params: {
    name: string;
    companyName: string;
    industry: string;
    financialYear: number;
    currency: CurrencyCode;
    loadSample?: boolean;
  }) => FpaProject;
  loadSampleCaseStudy: () => void;
  renameProject: (id: string, newName: string) => void;
  duplicateProject: (id: string) => void;
  toggleArchiveProject: (id: string) => void;
  deleteProject: (id: string) => void;
  exportAllProjectsJson: () => string;
  importProjectsJson: (jsonText: string) => { ok: boolean; message: string };
  lastSavedAt: string;
}

const FpaContext = createContext<FpaContextValue | null>(null);

function loadInitialState(): PersistedState {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (Array.isArray(parsed.projects) && parsed.projects.length > 0) {
        const validActive =
          parsed.projects.find((p) => p.id === parsed.activeProjectId)?.id ??
          parsed.projects[0].id;
        return { projects: parsed.projects, activeProjectId: validActive };
      }
    }
  } catch {
    // Fallback to clean blank state
  }

  const initialBlank = createBlankProject({
    name: 'FY 2026 Financial Plan',
    companyName: 'New Organization',
    industry: 'General Corporate',
    financialYear: 2026,
    currency: 'USD',
  });
  return { projects: [initialBlank], activeProjectId: initialBlank.id };
}

export const FpaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>('dashboard');
  const [lastSavedAt, setLastSavedAt] = useState<string>(() => new Date().toISOString());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setLastSavedAt(new Date().toISOString());
    } catch {
      // Storage quota safeguard
    }
  }, [state]);

  const activeProject = useMemo(() => {
    return (
      state.projects.find((p) => p.id === state.activeProjectId) ?? state.projects[0]
    );
  }, [state.projects, state.activeProjectId]);

  const setActiveProjectId = useCallback((id: string) => {
    setState((prev) => ({ ...prev, activeProjectId: id }));
  }, []);

  const updateActiveProject = useCallback(
    (
      updater: (prev: FpaProject) => FpaProject,
      activityLog?: { action: string; details: string; workspace?: WorkspaceId }
    ) => {
      setState((prev) => {
        const idx = prev.projects.findIndex((p) => p.id === prev.activeProjectId);
        if (idx === -1) return prev;
        const current = prev.projects[idx];
        const nextProj = updater(current);
        const now = new Date().toISOString();
        const updatedLogs = activityLog
          ? [
              {
                id: uid('act'),
                timestamp: now,
                workspace: activityLog.workspace ?? activeWorkspace,
                action: activityLog.action,
                details: activityLog.details,
              },
              ...nextProj.activityLog,
            ].slice(0, 40)
          : nextProj.activityLog;

        const finalized: FpaProject = {
          ...nextProj,
          updatedAt: now,
          activityLog: updatedLogs,
        };
        const projects = [...prev.projects];
        projects[idx] = finalized;
        return { ...prev, projects };
      });
    },
    [activeWorkspace]
  );

  const createProject = useCallback(
    (params: {
      name: string;
      companyName: string;
      industry: string;
      financialYear: number;
      currency: CurrencyCode;
      loadSample?: boolean;
    }) => {
      const proj = params.loadSample
        ? createSampleCaseStudyProject()
        : createBlankProject(params);
      if (params.loadSample) {
        proj.name = params.name;
        proj.companyName = params.companyName;
        proj.industry = params.industry;
        proj.financialYear = params.financialYear;
        proj.currency = params.currency;
      }
      setState((prev) => ({
        projects: [proj, ...prev.projects],
        activeProjectId: proj.id,
      }));
      return proj;
    },
    []
  );

  const loadSampleCaseStudy = useCallback(() => {
    const sample = createSampleCaseStudyProject();
    setState((prev) => ({
      projects: [sample, ...prev.projects],
      activeProjectId: sample.id,
    }));
  }, []);

  const renameProject = useCallback((id: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === id ? { ...p, name: trimmed, updatedAt: new Date().toISOString() } : p
      ),
    }));
  }, []);

  const duplicateProject = useCallback((id: string) => {
    setState((prev) => {
      const orig = prev.projects.find((p) => p.id === id);
      if (!orig) return prev;
      const now = new Date().toISOString();
      const copy: FpaProject = {
        ...JSON.parse(JSON.stringify(orig)),
        id: uid('proj'),
        name: `${orig.name} (Copy)`,
        createdAt: now,
        updatedAt: now,
      };
      return {
        projects: [copy, ...prev.projects],
        activeProjectId: copy.id,
      };
    });
  }, []);

  const toggleArchiveProject = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === id
          ? {
              ...p,
              status: p.status === 'active' ? 'archived' : 'active',
              updatedAt: new Date().toISOString(),
            }
          : p
      ),
    }));
  }, []);

  const deleteProject = useCallback((id: string) => {
    setState((prev) => {
      const remaining = prev.projects.filter((p) => p.id !== id);
      if (remaining.length === 0) {
        const blank = createBlankProject({
          name: 'FY 2026 Financial Plan',
          companyName: 'New Organization',
          industry: 'General Corporate',
          financialYear: 2026,
          currency: 'USD',
        });
        return { projects: [blank], activeProjectId: blank.id };
      }
      const nextActive =
        prev.activeProjectId === id ? remaining[0].id : prev.activeProjectId;
      return { projects: remaining, activeProjectId: nextActive };
    });
  }, []);

  const exportAllProjectsJson = useCallback(() => {
    return JSON.stringify(state, null, 2);
  }, [state]);

  const importProjectsJson = useCallback((jsonText: string) => {
    try {
      const parsed = JSON.parse(jsonText) as PersistedState;
      if (!parsed || !Array.isArray(parsed.projects) || parsed.projects.length === 0) {
        return { ok: false, message: 'Invalid backup file: no projects array found.' };
      }
      setState({
        projects: parsed.projects,
        activeProjectId: parsed.activeProjectId || parsed.projects[0].id,
      });
      return { ok: true, message: `Restored ${parsed.projects.length} project(s).` };
    } catch (e) {
      return {
        ok: false,
        message: `JSON parse error: ${e instanceof Error ? e.message : 'Unknown error'}`,
      };
    }
  }, []);

  return (
    <FpaContext.Provider
      value={{
        projects: state.projects,
        activeProject,
        activeWorkspace,
        setActiveWorkspace,
        setActiveProjectId,
        updateActiveProject,
        createProject,
        loadSampleCaseStudy,
        renameProject,
        duplicateProject,
        toggleArchiveProject,
        deleteProject,
        exportAllProjectsJson,
        importProjectsJson,
        lastSavedAt,
      }}
    >
      {children}
    </FpaContext.Provider>
  );
};

export function useFpa(): FpaContextValue {
  const ctx = useContext(FpaContext);
  if (!ctx) throw new Error('useFpa must be used inside FpaProvider');
  return ctx;
}
