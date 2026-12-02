import React from 'react';
import { Layers, ShieldCheck } from 'lucide-react';
import { SectionCard, WorkspaceHeader } from '../components/ui/Primitives';
import { useFpa } from '../context/FpaContext';
import { CurrencyCode } from '../types/fpa';

const CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'AED', 'SAR', 'CAD', 'AUD', 'JPY'];

export const SettingsWorkspace: React.FC = () => {
  const { activeProject, updateActiveProject } = useFpa();

  return (
    <div>
      <WorkspaceHeader
        title="Platform & Project Settings"
        purpose="Configure reporting currency, numeric precision, budget alert thresholds, and architectural module readiness."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard
          title="Project Reporting Preferences"
          subtitle="Applied consistently across tables, charts, Excel workbooks, and PDF reports"
        >
          <div className="space-y-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Company Name</label>
              <input
                type="text"
                value={activeProject.companyName}
                onChange={(e) =>
                  updateActiveProject((prev) => ({ ...prev, companyName: e.target.value }))
                }
                className="input-cell mt-1 w-full rounded px-3 py-1.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Reporting Currency</label>
                <select
                  value={activeProject.currency}
                  onChange={(e) =>
                    updateActiveProject((prev) => ({
                      ...prev,
                      currency: e.target.value as CurrencyCode,
                    }))
                  }
                  className="input-cell mt-1 w-full rounded px-2.5 py-1.5 text-sm"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Decimal Precision</label>
                <select
                  value={activeProject.decimalPrecision}
                  onChange={(e) =>
                    updateActiveProject((prev) => ({
                      ...prev,
                      decimalPrecision: Number(e.target.value) as 0 | 2,
                    }))
                  }
                  className="input-cell mt-1 w-full rounded px-2.5 py-1.5 text-sm"
                >
                  <option value={0}>Whole Units (e.g., $1,250)</option>
                  <option value={2}>Two Decimals (e.g., $1,250.00)</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Approaching Budget Threshold (%)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={activeProject.budgetConfig.spendingThresholds.approachingPercent}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    updateActiveProject((prev) => ({
                      ...prev,
                      budgetConfig: {
                        ...prev.budgetConfig,
                        spendingThresholds: {
                          ...prev.budgetConfig.spendingThresholds,
                          approachingPercent: val,
                        },
                      },
                    }));
                  }}
                  className="input-cell mt-1 w-full rounded px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Over-Budget Threshold (%)
                </label>
                <input
                  type="number"
                  min={50}
                  max={200}
                  value={activeProject.budgetConfig.spendingThresholds.overPercent}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    updateActiveProject((prev) => ({
                      ...prev,
                      budgetConfig: {
                        ...prev.budgetConfig,
                        spendingThresholds: {
                          ...prev.budgetConfig.spendingThresholds,
                          overPercent: val,
                        },
                      },
                    }));
                  }}
                  className="input-cell mt-1 w-full rounded px-3 py-1.5 text-sm"
                />
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Modular Architecture & Future Expansion Readiness"
          subtitle="Schema hooks prepared for Phase 3 & Phase 4 modules without core refactoring"
        >
          <div className="space-y-4 text-xs text-slate-700">
            <div className="rounded border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-2 font-bold text-navy-900">
                <Layers className="h-4 w-4 text-navy-700" />
                <span>Cost Center Management Schema (Prepared)</span>
              </div>
              <p className="mt-1 text-slate-600">
                {activeProject.costCenters.length} cost center entity link(s) mapped to departments ({activeProject.costCenters.map((c) => c.code).join(', ')}). Direct/indirect classification and allocation methods are typed in the project data model for direct integration with Budgeting and Variance Analysis.
              </p>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-2 font-bold text-navy-900">
                <ShieldCheck className="h-4 w-4 text-navy-700" />
                <span>AI Financial Intelligence Guardrails (Prepared)</span>
              </div>
              <p className="mt-1 text-slate-600">
                Future commentary interfaces enforce strict separation between calculated facts, potential explanations, and recommendations, reading exclusively from verified engine outputs.
              </p>
            </div>
          </div>
        </SectionCard>
      </div>
    </div>
  );
};
