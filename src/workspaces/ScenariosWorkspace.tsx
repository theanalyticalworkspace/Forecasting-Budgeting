import React, { useMemo, useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { FinancialSeriesChart } from '../components/charts/FpnaCharts';
import { KpiCard, SectionCard, WorkspaceHeader } from '../components/ui/Primitives';
import { useFpa } from '../context/FpaContext';
import { simulateAllScenarios } from '../engine/scenarioEngine';
import { Scenario, ScenarioOverrides } from '../types/fpa';
import { formatCurrency, formatPercent, uid } from '../utils/formatters';

const OVERRIDE_FIELDS: Array<{
  key: keyof Omit<ScenarioOverrides, 'customDriverDeltas'>;
  label: string;
  unit: string;
  min: number;
  max: number;
}> = [
  { key: 'revenueGrowthDelta', label: 'Revenue Growth Delta', unit: 'pp', min: -30, max: 30 },
  { key: 'salesVolumeDelta', label: 'Sales Volume Delta', unit: '%', min: -30, max: 30 },
  { key: 'sellingPriceDelta', label: 'Selling Price Delta', unit: '%', min: -20, max: 20 },
  { key: 'cogsPercentDelta', label: 'COGS % of Revenue Delta', unit: 'pp', min: -15, max: 15 },
  { key: 'payrollGrowthDelta', label: 'Payroll Growth Delta', unit: 'pp', min: -15, max: 20 },
  { key: 'marketingGrowthDelta', label: 'Marketing Growth Delta', unit: 'pp', min: -20, max: 25 },
  { key: 'inflationDelta', label: 'Inflation Rate Delta', unit: 'pp', min: -5, max: 15 },
  { key: 'opexGrowthDelta', label: 'Operating Expense Growth Delta', unit: 'pp', min: -15, max: 20 },
  { key: 'interestRateDelta', label: 'Interest Rate Delta', unit: 'pp', min: -5, max: 10 },
];

export const ScenariosWorkspace: React.FC = () => {
  const { activeProject, updateActiveProject } = useFpa();
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    activeProject.activeScenarioId
  );
  const [newScenarioName, setNewScenarioName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const simulations = useMemo(() => simulateAllScenarios(activeProject), [activeProject]);

  const activeSim =
    simulations.find((s) => s.scenario.id === selectedScenarioId) ?? simulations[0];

  const fmtC = (v: number | null | undefined) =>
    formatCurrency(v, activeProject.currency, activeProject.decimalPrecision);

  const handleOverrideChange = (
    key: keyof Omit<ScenarioOverrides, 'customDriverDeltas'>,
    val: number
  ) => {
    const clean = Number.isFinite(val) ? val : 0;
    updateActiveProject((prev) => ({
      ...prev,
      scenarios: prev.scenarios.map((s) =>
        s.id === activeSim.scenario.id
          ? {
              ...s,
              overrides: {
                ...s.overrides,
                [key]: clean,
              },
            }
          : s
      ),
    }));
  };

  const handleCreateCustomScenario = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newScenarioName.trim()) return;
    const newScen: Scenario = {
      id: uid('scen'),
      name: newScenarioName.trim(),
      type: 'custom',
      description: 'Custom scenario simulation.',
      overrides: {
        revenueGrowthDelta: 0,
        salesVolumeDelta: 0,
        sellingPriceDelta: 0,
        cogsPercentDelta: 0,
        payrollGrowthDelta: 0,
        marketingGrowthDelta: 0,
        inflationDelta: 0,
        opexGrowthDelta: 0,
        interestRateDelta: 0,
        customDriverDeltas: {},
      },
    };
    updateActiveProject(
      (prev) => ({
        ...prev,
        scenarios: [...prev.scenarios, newScen],
      }),
      { action: 'Scenario Created', details: `Created custom scenario "${newScen.name}".` }
    );
    setSelectedScenarioId(newScen.id);
    setNewScenarioName('');
  };

  const handleDuplicateScenario = (scen: Scenario) => {
    const copy: Scenario = {
      ...JSON.parse(JSON.stringify(scen)),
      id: uid('scen'),
      name: `${scen.name} (Copy)`,
      type: 'custom',
    };
    updateActiveProject((prev) => ({
      ...prev,
      scenarios: [...prev.scenarios, copy],
    }));
    setSelectedScenarioId(copy.id);
  };

  const handleDeleteScenario = (id: string) => {
    if (activeProject.scenarios.length <= 1) return;
    updateActiveProject((prev) => {
      const remaining = prev.scenarios.filter((s) => s.id !== id);
      const nextActive =
        prev.activeScenarioId === id ? remaining[0].id : prev.activeScenarioId;
      return { ...prev, scenarios: remaining, activeScenarioId: nextActive };
    });
    if (selectedScenarioId === id) {
      const next = activeProject.scenarios.find((s) => s.id !== id);
      if (next) setSelectedScenarioId(next.id);
    }
  };

  return (
    <div>
      <WorkspaceHeader
        title="Integrated Scenario Planning Workspace"
        purpose="Simulate driver and macroeconomic changes across Forecasting and Budgeting without overwriting other scenarios."
        badge={`${simulations.length} Scenarios`}
      />

      {/* Scenario Selector Strip + Create */}
      <div className="mb-6 flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {simulations.map((sim) => {
            const isSel = sim.scenario.id === activeSim.scenario.id;
            return (
              <button
                key={sim.scenario.id}
                type="button"
                onClick={() => setSelectedScenarioId(sim.scenario.id)}
                className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                  isSel
                    ? 'border-navy-800 bg-navy-800 text-white'
                    : 'border-slate-300 bg-white text-navy-900 hover:bg-slate-50'
                }`}
              >
                {sim.scenario.name}
                {sim.scenario.id === activeProject.activeScenarioId ? ' ★' : ''}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleCreateCustomScenario} className="flex items-center gap-2">
          <input
            type="text"
            placeholder="New Custom Scenario Name"
            value={newScenarioName}
            onChange={(e) => setNewScenarioName(e.target.value)}
            className="input-cell rounded px-2.5 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="flex items-center gap-1 rounded bg-navy-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-900"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Scenario</span>
          </button>
        </form>
      </div>

      {/* Selected Scenario KPI Impact */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label={`${activeSim.scenario.name} — Revenue`}
          value={fmtC(activeSim.annualSummary.totalRevenue)}
          delta={
            activeSim.deltasVsBase.revenueDiffPct !== null
              ? `${formatPercent(activeSim.deltasVsBase.revenueDiffPct, 1, true)} vs Base`
              : 'Base'
          }
          deltaTone={activeSim.deltasVsBase.revenueDiff >= 0 ? 'positive' : 'negative'}
          subtext={`Gross Profit: ${fmtC(activeSim.annualSummary.grossProfit)}`}
        />
        <KpiCard
          label="EBITDA & Operating Profit (EBIT)"
          value={fmtC(activeSim.annualSummary.ebitda)}
          subtext={`EBIT: ${fmtC(activeSim.annualSummary.operatingProfitEbit)}`}
          delta={
            activeSim.deltasVsBase.ebitdaDiffPct !== null
              ? `${formatPercent(activeSim.deltasVsBase.ebitdaDiffPct, 1, true)} vs Base`
              : undefined
          }
          deltaTone={activeSim.deltasVsBase.ebitdaDiff >= 0 ? 'positive' : 'negative'}
        />
        <KpiCard
          label="Net Income"
          value={fmtC(activeSim.annualSummary.netIncome)}
          subtext={`Gross Margin: ${formatPercent(activeSim.annualSummary.grossMarginPct, 1)}`}
          delta={
            activeSim.deltasVsBase.netIncomeDiffPct !== null
              ? `${formatPercent(activeSim.deltasVsBase.netIncomeDiffPct, 1, true)} vs Base`
              : undefined
          }
          deltaTone={activeSim.deltasVsBase.netIncomeDiff >= 0 ? 'positive' : 'negative'}
        />
        <KpiCard
          label="Cash Flow & Budget Utilization"
          value={fmtC(activeSim.annualSummary.operatingCashFlow)}
          subtext={`Ending Cash: ${fmtC(activeSim.annualSummary.endingCashBalance)}`}
          delta={
            activeSim.annualSummary.projectedBudgetUtilizationPct !== null
              ? `Budget Util: ${formatPercent(activeSim.annualSummary.projectedBudgetUtilizationPct, 1)}`
              : undefined
          }
        />
      </div>

      {/* Interactive Simulator + Actions */}
      <SectionCard
        title={`Interactive Simulator: ${activeSim.scenario.name}`}
        subtitle="Adjust assumptions relative to project baseline. All dependent statements recalculate immediately."
        className="mb-6"
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                updateActiveProject((prev) => ({
                  ...prev,
                  activeScenarioId: activeSim.scenario.id,
                }))
              }
              className="rounded border border-navy-300 bg-navy-50 px-2.5 py-1 text-xs font-semibold text-navy-900 hover:bg-navy-100"
            >
              Set as Active Global Scenario
            </button>
            {renamingId === activeSim.scenario.id ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={renameText}
                  onChange={(e) => setRenameText(e.target.value)}
                  className="input-cell rounded px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    updateActiveProject((prev) => ({
                      ...prev,
                      scenarios: prev.scenarios.map((s) =>
                        s.id === activeSim.scenario.id && renameText.trim()
                          ? { ...s, name: renameText.trim() }
                          : s
                      ),
                    }));
                    setRenamingId(null);
                  }}
                  className="rounded bg-navy-800 px-2 py-1 text-xs text-white"
                >
                  Save
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setRenamingId(activeSim.scenario.id);
                  setRenameText(activeSim.scenario.name);
                }}
                className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Rename
              </button>
            )}
            <button
              type="button"
              onClick={() => handleDuplicateScenario(activeSim.scenario)}
              className="flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Duplicate</span>
            </button>
            {activeSim.scenario.type === 'custom' && (
              <button
                type="button"
                onClick={() => handleDeleteScenario(activeSim.scenario.id)}
                className="flex items-center gap-1 rounded border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {OVERRIDE_FIELDS.map((f) => {
            const val = activeSim.scenario.overrides[f.key];
            return (
              <div key={f.key} className="rounded border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between text-xs font-semibold text-navy-900">
                  <span>{f.label}</span>
                  <span className="tabular-nums font-bold">
                    {val >= 0 ? '+' : ''}
                    {val} {f.unit}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="range"
                    min={f.min}
                    max={f.max}
                    step={0.5}
                    value={val}
                    onChange={(e) => handleOverrideChange(f.key, Number(e.target.value))}
                    className="flex-1"
                  />
                  <input
                    type="number"
                    step={0.5}
                    value={val}
                    onChange={(e) => handleOverrideChange(f.key, Number(e.target.value))}
                    className="input-cell tabular-nums w-16 rounded px-1.5 py-0.5 text-right text-xs"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </SectionCard>

      {/* Side-by-Side Scenario Comparison Table */}
      <SectionCard
        title="Side-by-Side Scenario Financial Comparison"
        subtitle="Annualized 12-month projections and differences relative to Base Case"
        className="mb-6"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-300 bg-navy-900 text-white">
                <th className="px-3 py-2">Scenario</th>
                <th className="px-3 py-2 text-right">Total Revenue</th>
                <th className="px-3 py-2 text-right">Rev vs Base</th>
                <th className="px-3 py-2 text-right">Gross Profit</th>
                <th className="px-3 py-2 text-right">GM %</th>
                <th className="px-3 py-2 text-right">OpEx</th>
                <th className="px-3 py-2 text-right">EBITDA</th>
                <th className="px-3 py-2 text-right">Net Income</th>
                <th className="px-3 py-2 text-right">NI vs Base</th>
                <th className="px-3 py-2 text-right">Op Cash Flow</th>
                <th className="px-3 py-2 text-right">Budget Util %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {simulations.map((s) => (
                <tr
                  key={s.scenario.id}
                  className={s.scenario.id === activeSim.scenario.id ? 'bg-navy-50/50' : ''}
                >
                  <td className="px-3 py-2 font-bold text-navy-900">{s.scenario.name}</td>
                  <td className="tabular-nums px-3 py-2 text-right font-semibold">
                    {fmtC(s.annualSummary.totalRevenue)}
                  </td>
                  <td className="tabular-nums px-3 py-2 text-right">
                    {s.deltasVsBase.revenueDiffPct !== null
                      ? formatPercent(s.deltasVsBase.revenueDiffPct, 1, true)
                      : '0.0%'}
                  </td>
                  <td className="tabular-nums px-3 py-2 text-right">
                    {fmtC(s.annualSummary.grossProfit)}
                  </td>
                  <td className="tabular-nums px-3 py-2 text-right">
                    {formatPercent(s.annualSummary.grossMarginPct, 1)}
                  </td>
                  <td className="tabular-nums px-3 py-2 text-right">
                    {fmtC(s.annualSummary.operatingExpenses)}
                  </td>
                  <td className="tabular-nums px-3 py-2 text-right">
                    {fmtC(s.annualSummary.ebitda)}
                  </td>
                  <td className="tabular-nums px-3 py-2 text-right font-bold">
                    {fmtC(s.annualSummary.netIncome)}
                  </td>
                  <td className="tabular-nums px-3 py-2 text-right">
                    {s.deltasVsBase.netIncomeDiffPct !== null
                      ? formatPercent(s.deltasVsBase.netIncomeDiffPct, 1, true)
                      : '0.0%'}
                  </td>
                  <td className="tabular-nums px-3 py-2 text-right">
                    {fmtC(s.annualSummary.operatingCashFlow)}
                  </td>
                  <td className="tabular-nums px-3 py-2 text-right">
                    {s.annualSummary.projectedBudgetUtilizationPct !== null
                      ? formatPercent(s.annualSummary.projectedBudgetUtilizationPct, 1)
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Scenario Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard
          title="Revenue & Expense Comparison by Scenario"
          subtitle="Annualized Revenue, COGS, and Operating Expenses"
        >
          <FinancialSeriesChart
            data={simulations.map((s) => ({
              name: s.scenario.name,
              revenue: Math.round(s.annualSummary.totalRevenue),
              cogs: Math.round(s.annualSummary.totalCogs),
              opex: Math.round(s.annualSummary.operatingExpenses),
            }))}
            xKey="name"
            chartType="bar"
            currency={activeProject.currency}
            series={[
              { key: 'revenue', name: 'Revenue', color: '#1f304d' },
              { key: 'cogs', name: 'COGS', color: '#94a3b8' },
              { key: 'opex', name: 'OpEx', color: '#b45309' },
            ]}
          />
        </SectionCard>

        <SectionCard
          title="Profitability & Cash Flow Comparison"
          subtitle="EBITDA, Net Income, and Operating Cash Flow"
        >
          <FinancialSeriesChart
            data={simulations.map((s) => ({
              name: s.scenario.name,
              ebitda: Math.round(s.annualSummary.ebitda),
              netIncome: Math.round(s.annualSummary.netIncome),
              ocf: Math.round(s.annualSummary.operatingCashFlow),
            }))}
            xKey="name"
            chartType="bar"
            currency={activeProject.currency}
            series={[
              { key: 'ebitda', name: 'EBITDA', color: '#42608e' },
              { key: 'netIncome', name: 'Net Income', color: '#15803d' },
              { key: 'ocf', name: 'Operating Cash Flow', color: '#0f766e' },
            ]}
          />
        </SectionCard>
      </div>
    </div>
  );
};
