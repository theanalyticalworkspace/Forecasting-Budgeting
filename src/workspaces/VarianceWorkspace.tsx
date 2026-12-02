import React, { useMemo, useState } from 'react';
import { Database, Info } from 'lucide-react';
import { FinancialSeriesChart } from '../components/charts/FpnaCharts';
import {
  EmptyStateCard,
  KpiCard,
  SectionCard,
  WorkspaceHeader,
} from '../components/ui/Primitives';
import { useFpa } from '../context/FpaContext';
import { runVarianceAnalysis } from '../engine/varianceEngine';
import { InterpretationRule, VarianceComparisonMode } from '../types/fpa';
import { formatCurrency, formatPercent } from '../utils/formatters';

const COMPARISON_MODES: Array<{ id: VarianceComparisonMode; label: string }> = [
  { id: 'budget_vs_actual', label: 'Budget vs Actual' },
  { id: 'forecast_vs_actual', label: 'Forecast vs Actual' },
  { id: 'forecast_vs_budget', label: 'Forecast vs Budget' },
  { id: 'original_vs_revised', label: 'Original Budget vs Revised Budget' },
];

export const VarianceWorkspace: React.FC = () => {
  const { activeProject, updateActiveProject, setActiveWorkspace } = useFpa();
  const [periodGranularity, setPeriodGranularity] = useState<'monthly' | 'quarterly'>('monthly');

  const mode = activeProject.varianceConfig.comparisonMode;
  const variance = useMemo(() => runVarianceAnalysis(activeProject, mode), [activeProject, mode]);

  const fmtC = (v: number | null | undefined) =>
    formatCurrency(v, activeProject.currency, activeProject.decimalPrecision);

  const toggleRule = (lineKey: string, current: InterpretationRule) => {
    const next: InterpretationRule =
      current === 'higher_favorable' ? 'lower_favorable' : 'higher_favorable';
    updateActiveProject((prev) => ({
      ...prev,
      varianceConfig: {
        ...prev.varianceConfig,
        interpretationRules: {
          ...prev.varianceConfig.interpretationRules,
          [lineKey]: next,
        },
      },
    }));
  };

  const revLine = variance.lines.find((l) => l.key === 'totalRevenue');
  const opexLine = variance.lines.find((l) => l.key === 'totalOperatingExpenses');
  const ebitdaLine = variance.lines.find((l) => l.key === 'ebitda');
  const niLine = variance.lines.find((l) => l.key === 'netIncome');

  return (
    <div>
      <WorkspaceHeader
        title="Variance Analysis Workspace"
        purpose="Evaluate financial performance across Budget, Forecast, and Actual results using standard favorable/unfavorable conventions."
        badge={`${variance.primaryLabel} vs ${variance.comparatorLabel}`}
      />

      {/* Comparison Mode Selector */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-2">
          {COMPARISON_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() =>
                updateActiveProject((prev) => ({
                  ...prev,
                  varianceConfig: { ...prev.varianceConfig, comparisonMode: m.id },
                }))
              }
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition ${
                mode === m.id
                  ? 'bg-navy-800 text-white'
                  : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="text-xs text-slate-600">
          Formula: <strong>Variance = {variance.primaryLabel} - {variance.comparatorLabel}</strong> |{' '}
          <strong>Var % = Variance / ABS({variance.comparatorLabel})</strong>
        </div>
      </div>

      {!variance.hasSufficientData ? (
        <EmptyStateCard
          icon={Database}
          title="Actual Financial Data Required for This Comparison"
          description={
            variance.missingDataMessage ??
            'No comparable data found for the selected comparison mode.'
          }
          actions={
            <button
              type="button"
              onClick={() => setActiveWorkspace('data_manager')}
              className="rounded bg-navy-800 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-900"
            >
              Go to Data Manager to Import Actuals
            </button>
          }
        />
      ) : (
        <>
          {/* Summary KPIs */}
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Total Revenue Variance"
              value={fmtC(revLine?.variance)}
              delta={
                revLine?.variancePct !== null && revLine?.variancePct !== undefined
                  ? `${formatPercent(revLine.variancePct, 1, true)} (${revLine.status})`
                  : revLine?.status
              }
              deltaTone={revLine?.status === 'favorable' ? 'positive' : 'negative'}
              subtext={`${variance.primaryLabel}: ${fmtC(revLine?.primaryValue)}`}
            />
            <KpiCard
              label="Operating Expense Variance"
              value={fmtC(opexLine?.variance)}
              delta={
                opexLine?.variancePct !== null && opexLine?.variancePct !== undefined
                  ? `${formatPercent(opexLine.variancePct, 1, true)} (${opexLine.status})`
                  : opexLine?.status
              }
              deltaTone={opexLine?.status === 'favorable' ? 'positive' : 'negative'}
              subtext={`${variance.primaryLabel}: ${fmtC(opexLine?.primaryValue)}`}
            />
            <KpiCard
              label="EBITDA Variance"
              value={fmtC(ebitdaLine?.variance)}
              delta={
                ebitdaLine?.variancePct !== null && ebitdaLine?.variancePct !== undefined
                  ? `${formatPercent(ebitdaLine.variancePct, 1, true)} (${ebitdaLine.status})`
                  : ebitdaLine?.status
              }
              deltaTone={ebitdaLine?.status === 'favorable' ? 'positive' : 'negative'}
              subtext={`${variance.comparatorLabel}: ${fmtC(ebitdaLine?.comparatorValue)}`}
            />
            <KpiCard
              label="Net Income Variance"
              value={fmtC(niLine?.variance)}
              delta={
                niLine?.variancePct !== null && niLine?.variancePct !== undefined
                  ? `${formatPercent(niLine.variancePct, 1, true)} (${niLine.status})`
                  : niLine?.status
              }
              deltaTone={niLine?.status === 'favorable' ? 'positive' : 'negative'}
              subtext={`${variance.primaryLabel}: ${fmtC(niLine?.primaryValue)}`}
            />
          </div>

          {/* Variance Line Item Table */}
          <SectionCard
            title="Line-by-Line Variance Statement"
            subtitle="Click any Interpretation Rule badge to customize whether higher or lower values are favorable for that line item."
            className="mb-6"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-300 bg-navy-900 text-white">
                    <th className="px-3 py-2">Financial Line Item</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2 text-right">{variance.primaryLabel}</th>
                    <th className="px-3 py-2 text-right">{variance.comparatorLabel}</th>
                    <th className="px-3 py-2 text-right">Absolute Variance</th>
                    <th className="px-3 py-2 text-right">Variance %</th>
                    <th className="px-3 py-2 text-center">Interpretation Rule</th>
                    <th className="px-3 py-2 text-center">Assessment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {variance.lines.map((l) => {
                    const isTotal = [
                      'totalRevenue',
                      'grossProfit',
                      'totalOperatingExpenses',
                      'ebitda',
                      'netIncome',
                    ].includes(l.key);
                    return (
                      <tr key={l.key} className={isTotal ? 'bg-slate-50 font-bold' : ''}>
                        <td className="px-3 py-2 text-navy-900">{l.label}</td>
                        <td className="px-3 py-2 text-slate-600">{l.category}</td>
                        <td className="tabular-nums px-3 py-2 text-right">{fmtC(l.primaryValue)}</td>
                        <td className="tabular-nums px-3 py-2 text-right">{fmtC(l.comparatorValue)}</td>
                        <td
                          className={`tabular-nums px-3 py-2 text-right ${
                            l.status === 'favorable'
                              ? 'text-emerald-700'
                              : l.status === 'unfavorable'
                                ? 'text-rose-700'
                                : 'text-slate-700'
                          }`}
                        >
                          {fmtC(l.variance)}
                        </td>
                        <td className="tabular-nums px-3 py-2 text-right">
                          {l.variancePct !== null
                            ? formatPercent(l.variancePct, 1, true)
                            : '— (Zero Base)'}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => toggleRule(l.key, l.rule)}
                            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                            title="Click to toggle interpretation rule"
                          >
                            {l.rule === 'higher_favorable' ? 'Higher Favorable' : 'Lower Favorable'}
                          </button>
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span
                            className={`rounded border px-2 py-0.5 text-[11px] font-bold uppercase ${
                              l.status === 'favorable'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : l.status === 'unfavorable'
                                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                                  : 'border-slate-200 bg-slate-100 text-slate-600'
                            }`}
                          >
                            {l.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>

          {/* Charts & Potential Contributors */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <SectionCard
              title="Period Variance Trend"
              subtitle="Comparison across comparable months or quarters"
              className="lg:col-span-2"
              rightSlot={
                <div className="flex rounded border border-slate-200 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setPeriodGranularity('monthly')}
                    className={`rounded px-2.5 py-1 ${
                      periodGranularity === 'monthly' ? 'bg-navy-800 text-white font-semibold' : ''
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setPeriodGranularity('quarterly')}
                    className={`rounded px-2.5 py-1 ${
                      periodGranularity === 'quarterly' ? 'bg-navy-800 text-white font-semibold' : ''
                    }`}
                  >
                    Quarterly
                  </button>
                </div>
              }
            >
              <FinancialSeriesChart
                data={
                  periodGranularity === 'monthly'
                    ? variance.monthlySeries.map((m) => ({
                        label: m.period,
                        primaryRev: Math.round(m.primaryRevenue ?? 0),
                        compRev: Math.round(m.comparatorRevenue ?? 0),
                        revVar: Math.round(m.revenueVariance ?? 0),
                      }))
                    : variance.quarterlySeries.map((q) => ({
                        label: q.quarterLabel,
                        primaryRev: Math.round(q.primaryRevenue),
                        compRev: Math.round(q.comparatorRevenue),
                        revVar: Math.round(q.revenueVariance),
                      }))
                }
                xKey="label"
                chartType="combo"
                currency={activeProject.currency}
                series={[
                  { key: 'primaryRev', name: `${variance.primaryLabel} Revenue`, color: '#1f304d', type: 'bar' },
                  { key: 'compRev', name: `${variance.comparatorLabel} Revenue`, color: '#94a3b8', type: 'bar' },
                  { key: 'revVar', name: 'Revenue Variance', color: '#15803d', type: 'line' },
                ]}
              />
            </SectionCard>

            <SectionCard
              title="Top Variance Contributors"
              subtitle="Largest line-item variances by magnitude (potential contributors, not confirmed root causes)"
            >
              <div className="space-y-3 text-xs">
                {variance.potentialContributors.map((c) => (
                  <div key={c.label} className="rounded border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-center justify-between font-bold text-navy-900">
                      <span>{c.label}</span>
                      <span
                        className={`tabular-nums ${
                          c.status === 'favorable' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {fmtC(c.variance)}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600">{c.note}</p>
                  </div>
                ))}
                <div className="flex items-start gap-1.5 rounded border border-slate-200 bg-white p-2.5 text-[11px] text-slate-500">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-navy-600" />
                  <span>
                    Contributor rankings reflect arithmetic variance magnitude only. Confirm operational drivers before attributing root causes.
                  </span>
                </div>
              </div>
            </SectionCard>
          </div>
        </>
      )}
    </div>
  );
};
