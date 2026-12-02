import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart2,
  Briefcase,
  Database,
  DollarSign,
  FolderPlus,
  Layers,
  Percent,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  AllocationPieChart,
  ChartVisualType,
  FinancialSeriesChart,
} from '../components/charts/FpnaCharts';
import {
  EmptyStateCard,
  KpiCard,
  SectionCard,
  WorkflowProgressBar,
  WorkspaceHeader,
} from '../components/ui/Primitives';
import { useFpa } from '../context/FpaContext';
import { analyzeBudget } from '../engine/budgetEngine';
import { runForecastEngine } from '../engine/forecastEngine';
import { simulateAllScenarios } from '../engine/scenarioEngine';
import {
  calculateGrowthRate,
  computeStatementSeries,
  sumStatementSeries,
} from '../engine/statementMath';
import { runVarianceAnalysis } from '../engine/varianceEngine';
import { formatCurrency, formatDateTime, formatPercent } from '../utils/formatters';

export const DashboardWorkspace: React.FC = () => {
  const {
    projects,
    activeProject,
    setActiveProjectId,
    setActiveWorkspace,
    updateActiveProject,
    loadSampleCaseStudy,
  } = useFpa();

  const [selectedQuarter, setSelectedQuarter] = useState<'ALL' | '1' | '2' | '3' | '4'>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<'ALL' | string>('ALL');
  const [selectedDepartment, setSelectedDepartment] = useState<string>('ALL');
  const [trendChartType, setTrendChartType] = useState<ChartVisualType>('combo');
  const [perfGranularity, setPerfGranularity] = useState<'monthly' | 'quarterly'>('monthly');

  const activeScenario =
    activeProject.scenarios.find((s) => s.id === activeProject.activeScenarioId) ??
    activeProject.scenarios[0];

  const isProjectEmpty =
    activeProject.historicalData.length === 0 &&
    activeProject.actualData.length === 0 &&
    activeProject.budgetConfig.lines.length === 0 &&
    activeProject.forecastConfig.topDown.totalRevenueTarget === 0 &&
    activeProject.forecastConfig.bottomUp.rows.length === 0 &&
    activeProject.forecastConfig.driverBased.drivers.length === 0;

  const forecastOut = useMemo(
    () => runForecastEngine(activeProject, undefined, activeScenario?.overrides),
    [activeProject, activeScenario]
  );

  const budgetSummary = useMemo(() => analyzeBudget(activeProject), [activeProject]);
  const scenariosOut = useMemo(() => simulateAllScenarios(activeProject), [activeProject]);
  const varianceActualVsBudget = useMemo(
    () => runVarianceAnalysis(activeProject, 'budget_vs_actual'),
    [activeProject]
  );

  const actualSeries = useMemo(
    () => computeStatementSeries(activeProject.actualData, activeProject.assumptions),
    [activeProject.actualData, activeProject.assumptions]
  );

  const histSeries = forecastOut.historicalSeries;

  // Apply Quarter / Month filter to Forecast & Actual slices
  const filterPeriod = <T extends { quarter: number; month: number }>(items: T[]): T[] => {
    return items.filter((item) => {
      if (selectedQuarter !== 'ALL' && item.quarter !== Number(selectedQuarter)) {
        return false;
      }
      if (selectedMonth !== 'ALL' && item.month !== Number(selectedMonth)) {
        return false;
      }
      return true;
    });
  };

  const filteredForecast = filterPeriod(forecastOut.forecastSeries.slice(0, 12));
  const filteredActuals = filterPeriod(actualSeries);

  const deptShareMultiplier = useMemo(() => {
    if (selectedDepartment === 'ALL') return 1;
    const deptFc = forecastOut.departmentBreakdown.find(
      (d) => d.departmentId === selectedDepartment
    );
    return deptFc ? deptFc.sharePct / 100 : 1;
  }, [selectedDepartment, forecastOut.departmentBreakdown]);

  const fcSums = sumStatementSeries(filteredForecast);
  const actualSums = sumStatementSeries(filteredActuals);
  const histLast12Sums = sumStatementSeries(histSeries.slice(-12));

  // Budget filtered by department / quarter / month
  const filteredBudgetLines = budgetSummary.lineSummaries.filter(
    (l) => selectedDepartment === 'ALL' || l.departmentId === selectedDepartment
  );

  const getFilteredBudgetLineAmount = (
    line: (typeof filteredBudgetLines)[number]
  ): number => {
    if (selectedMonth !== 'ALL') {
      return line.monthlyEffective[Number(selectedMonth) - 1] ?? 0;
    }
    if (selectedQuarter !== 'ALL') {
      return line.quarterlyEffective[Number(selectedQuarter) - 1] ?? 0;
    }
    return line.effectiveBudget;
  };

  const budgetedRevenue = filteredBudgetLines
    .filter((l) => l.isRevenue)
    .reduce((sum, l) => sum + getFilteredBudgetLineAmount(l), 0);

  const budgetedExpenses = filteredBudgetLines
    .filter((l) => !l.isRevenue)
    .reduce((sum, l) => sum + getFilteredBudgetLineAmount(l), 0);

  const budgetedNetIncome =
    budgetedRevenue > 0 || budgetedExpenses > 0
      ? (budgetedRevenue - budgetedExpenses) *
        (1 - (activeProject.assumptions.taxRate || 0) / 100)
      : 0;

  const fcRevFiltered = fcSums.totalRevenue * deptShareMultiplier;
  const fcOpexFiltered =
    (fcSums.totalCogs + fcSums.totalOperatingExpenses) * deptShareMultiplier;
  const fcNiFiltered = fcSums.netIncome * deptShareMultiplier;
  const fcCashEnd =
    filteredForecast.length > 0
      ? filteredForecast[filteredForecast.length - 1].endingCashBalance
      : 0;

  const totalRecordedRevenue =
    actualSeries.length > 0 ? actualSums.totalRevenue : histLast12Sums.totalRevenue;

  const revGrowthVsHistory =
    histLast12Sums.totalRevenue > 0
      ? calculateGrowthRate(fcSums.totalRevenue, histLast12Sums.totalRevenue)
      : null;

  const histExp12 = histLast12Sums.totalCogs + histLast12Sums.totalOperatingExpenses;
  const fcExp12 = fcSums.totalCogs + fcSums.totalOperatingExpenses;
  const expGrowthVsHistory =
    histExp12 > 0 ? calculateGrowthRate(fcExp12, histExp12) : null;

  const fcVsBudgetRevDiff = fcRevFiltered - budgetedRevenue;
  const actualVsBudgetRevLine = varianceActualVsBudget.lines.find(
    (l) => l.key === 'totalRevenue'
  );

  const fmtC = (val: number | null | undefined) =>
    formatCurrency(val, activeProject.currency, activeProject.decimalPrecision);

  const trendChartData = useMemo(() => {
    const combined = [
      ...histSeries.slice(-6).map((h) => ({
        period: `${h.period} (H)`,
        revenue: Math.round(h.totalRevenue * deptShareMultiplier),
        expenses: Math.round((h.totalCogs + h.totalOperatingExpenses) * deptShareMultiplier),
        netIncome: Math.round(h.netIncome * deptShareMultiplier),
      })),
      ...filteredForecast.map((f) => ({
        period: `${f.period} (F)`,
        revenue: Math.round(f.totalRevenue * deptShareMultiplier),
        expenses: Math.round((f.totalCogs + f.totalOperatingExpenses) * deptShareMultiplier),
        netIncome: Math.round(f.netIncome * deptShareMultiplier),
      })),
    ];
    return combined;
  }, [histSeries, filteredForecast, deptShareMultiplier]);

  const quarterlyPerfData = useMemo(() => {
    const qMap = new Map<number, { rev: number; exp: number; ni: number }>();
    [1, 2, 3, 4].forEach((q) => qMap.set(q, { rev: 0, exp: 0, ni: 0 }));
    for (const f of forecastOut.forecastSeries.slice(0, 12)) {
      const entry = qMap.get(f.quarter)!;
      entry.rev += f.totalRevenue * deptShareMultiplier;
      entry.exp += (f.totalCogs + f.totalOperatingExpenses) * deptShareMultiplier;
      entry.ni += f.netIncome * deptShareMultiplier;
    }
    return [1, 2, 3, 4].map((q) => ({
      label: `Q${q}`,
      revenue: Math.round(qMap.get(q)!.rev),
      expenses: Math.round(qMap.get(q)!.exp),
      netIncome: Math.round(qMap.get(q)!.ni),
    }));
  }, [forecastOut.forecastSeries, deptShareMultiplier]);

  const budgetAllocationPie = useMemo(
    () =>
      budgetSummary.departmentSummaries
        .filter((d) => d.allocatedLineSum > 0)
        .map((d) => ({
          name: d.departmentName,
          value: Math.round(d.allocatedLineSum),
        })),
    [budgetSummary.departmentSummaries]
  );

  const scenarioComparisonData = useMemo(
    () =>
      scenariosOut.map((s) => ({
        name: s.scenario.name,
        revenue: Math.round(s.annualSummary.totalRevenue),
        ebitda: Math.round(s.annualSummary.ebitda),
        netIncome: Math.round(s.annualSummary.netIncome),
      })),
    [scenariosOut]
  );

  return (
    <div>
      <WorkspaceHeader
        title="Financial Planning Dashboard"
        purpose="Central executive summary integrating historical performance, active forecasts, budgets, scenarios, and actual variances."
        badge={`FY ${activeProject.financialYear}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveWorkspace('data_manager')}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
            >
              Import Financial Data
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspace('reports')}
              className="rounded bg-navy-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-900"
            >
              Export Reports
            </button>
          </div>
        }
      />

      <WorkflowProgressBar
        steps={[
          {
            label: 'Data Input',
            completed: activeProject.historicalData.length > 0,
            onClick: () => setActiveWorkspace('data_manager'),
          },
          {
            label: 'Assumptions',
            completed: activeProject.assumptions.revenueGrowthRate !== 0 || activeProject.historicalData.length > 0,
            onClick: () => setActiveWorkspace('data_manager'),
          },
          {
            label: 'Forecasting',
            completed: fcSums.totalRevenue > 0,
            onClick: () => setActiveWorkspace('forecasting'),
          },
          {
            label: 'Budgeting',
            completed: activeProject.budgetConfig.lines.length > 0,
            onClick: () => setActiveWorkspace('budgeting'),
          },
          {
            label: 'Scenarios',
            completed: activeProject.scenarios.length >= 3,
            onClick: () => setActiveWorkspace('scenarios'),
          },
          {
            label: 'Variance',
            completed: activeProject.actualData.length > 0,
            onClick: () => setActiveWorkspace('variance'),
          },
          {
            label: 'Reports',
            completed: activeProject.reportsHistory.length > 0,
            onClick: () => setActiveWorkspace('reports'),
          },
        ]}
      />

      {/* Dashboard Filters */}
      <div className="mb-6 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="block text-xs font-semibold text-slate-600">Project</label>
          <select
            value={activeProject.id}
            onChange={(e) => setActiveProjectId(e.target.value)}
            className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-navy-900"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Financial Year</label>
          <input
            type="text"
            readOnly
            value={`FY ${activeProject.financialYear}`}
            className="mt-1 w-full rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm text-slate-700"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Quarter</label>
          <select
            value={selectedQuarter}
            onChange={(e) => {
              setSelectedQuarter(e.target.value as 'ALL' | '1' | '2' | '3' | '4');
              setSelectedMonth('ALL');
            }}
            className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-navy-900"
          >
            <option value="ALL">Full Year (Q1–Q4)</option>
            <option value="1">Q1 (Jan–Mar)</option>
            <option value="2">Q2 (Apr–Jun)</option>
            <option value="3">Q3 (Jul–Sep)</option>
            <option value="4">Q4 (Oct–Dec)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Month</label>
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-navy-900"
          >
            <option value="ALL">All Months</option>
            {[
              'January',
              'February',
              'March',
              'April',
              'May',
              'June',
              'July',
              'August',
              'September',
              'October',
              'November',
              'December',
            ].map((mName, idx) => (
              <option key={mName} value={String(idx + 1)}>
                {mName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Department / Scenario</label>
          <div className="mt-1 flex gap-1.5">
            <select
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="w-1/2 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-navy-900"
            >
              <option value="ALL">All Depts</option>
              {activeProject.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code}
                </option>
              ))}
            </select>
            <select
              value={activeProject.activeScenarioId}
              onChange={(e) =>
                updateActiveProject((prev) => ({
                  ...prev,
                  activeScenarioId: e.target.value,
                }))
              }
              className="w-1/2 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-navy-900"
            >
              {activeProject.scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {isProjectEmpty ? (
        <EmptyStateCard
          icon={FolderPlus}
          title="No Financial Data Loaded in This Project"
          description="This project currently contains zero historical records, forecast targets, or budget lines. Import an Excel/CSV financial dataset, enter records manually in Data Manager, or load the full Sample Case Study project to explore all FP&A workflows."
          actions={
            <>
              <button
                type="button"
                onClick={() => setActiveWorkspace('data_manager')}
                className="flex items-center gap-2 rounded bg-navy-800 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-900"
              >
                <Database className="h-4 w-4" />
                <span>Import or Enter Financial Data</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveWorkspace('forecasting')}
                className="flex items-center gap-2 rounded border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-slate-50"
              >
                <TrendingUp className="h-4 w-4" />
                <span>Configure Forecast Target</span>
              </button>
              <button
                type="button"
                onClick={loadSampleCaseStudy}
                className="flex items-center gap-2 rounded border border-navy-300 bg-navy-50 px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-navy-100"
              >
                <ArrowRight className="h-4 w-4" />
                <span>Load Sample Case Study (Meridian Precision Corp)</span>
              </button>
            </>
          }
        />
      ) : (
        <>
          {/* Primary KPI Grid */}
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label={actualSeries.length > 0 ? 'Total Revenue (Actual YTD)' : 'Total Revenue (Historical 12M)'}
              value={fmtC(totalRecordedRevenue)}
              subtext={
                actualSeries.length > 0
                  ? `${filteredActuals.length} actual period(s)`
                  : `${histSeries.length} historical period(s)`
              }
              icon={DollarSign}
            />
            <KpiCard
              label="Forecasted Revenue"
              value={fmtC(fcRevFiltered)}
              subtext={`Method: ${activeProject.forecastConfig.activeMethod.replace(/_/g, ' ')}`}
              delta={
                revGrowthVsHistory !== null
                  ? `${formatPercent(revGrowthVsHistory, 1, true)} vs Hist`
                  : undefined
              }
              deltaTone={
                revGrowthVsHistory !== null
                  ? revGrowthVsHistory >= 0
                    ? 'positive'
                    : 'negative'
                  : 'neutral'
              }
              icon={TrendingUp}
              onClick={() => setActiveWorkspace('forecasting')}
            />
            <KpiCard
              label="Budgeted Revenue"
              value={fmtC(budgetedRevenue)}
              subtext={`Forecast vs Budget: ${fmtC(fcVsBudgetRevDiff)}`}
              delta={
                budgetedRevenue > 0
                  ? formatPercent((fcVsBudgetRevDiff / budgetedRevenue) * 100, 1, true)
                  : undefined
              }
              deltaTone={fcVsBudgetRevDiff >= 0 ? 'positive' : 'negative'}
              icon={Briefcase}
              onClick={() => setActiveWorkspace('budgeting')}
            />
            <KpiCard
              label="Forecasted Operating Expenses"
              value={fmtC(fcOpexFiltered)}
              subtext="COGS + Operating Expenses"
              delta={
                expGrowthVsHistory !== null
                  ? `${formatPercent(expGrowthVsHistory, 1, true)} vs Hist`
                  : undefined
              }
              deltaTone={
                expGrowthVsHistory !== null
                  ? expGrowthVsHistory <= 5
                    ? 'positive'
                    : 'negative'
                  : 'neutral'
              }
              icon={Layers}
            />
            <KpiCard
              label="Forecasted Net Income"
              value={fmtC(fcNiFiltered)}
              subtext={`Net Margin: ${formatPercent(fcSums.netProfitMargin, 1)}`}
              delta={`EBITDA: ${fmtC(fcSums.ebitda * deptShareMultiplier)}`}
              deltaTone={fcNiFiltered >= 0 ? 'positive' : 'negative'}
              icon={Activity}
            />
            <KpiCard
              label="Budgeted Net Income"
              value={fmtC(budgetedNetIncome)}
              subtext={`Expense Budget: ${fmtC(budgetedExpenses)}`}
              icon={BarChart2}
            />
            <KpiCard
              label="Cash Flow Forecast (Ending Cash)"
              value={fmtC(fcCashEnd)}
              subtext={`Operating CF: ${fmtC(fcSums.operatingCashFlow)}`}
              delta={`Net CF: ${fmtC(fcSums.netChangeInCash)}`}
              deltaTone={fcSums.netChangeInCash >= 0 ? 'positive' : 'negative'}
              icon={Wallet}
            />
            <KpiCard
              label="Budget Utilization"
              value={
                budgetSummary.overallUtilizationPct !== null
                  ? formatPercent(budgetSummary.overallUtilizationPct, 1)
                  : 'No Actuals'
              }
              subtext={
                actualVsBudgetRevLine && actualVsBudgetRevLine.variance !== null
                  ? `Actual vs Budget Rev: ${fmtC(actualVsBudgetRevLine.variance)}`
                  : 'Import actuals to track utilization'
              }
              delta={
                budgetSummary.overallStatus === 'over'
                  ? 'Over Budget'
                  : budgetSummary.overallStatus === 'approaching'
                    ? 'Approaching Limit'
                    : budgetSummary.overallStatus === 'within'
                      ? 'Within Budget'
                      : undefined
              }
              deltaTone={
                budgetSummary.overallStatus === 'over'
                  ? 'negative'
                  : budgetSummary.overallStatus === 'within'
                    ? 'positive'
                    : 'neutral'
              }
              icon={Percent}
              onClick={() => setActiveWorkspace('variance')}
            />
          </div>

          {/* Charts Row 1 */}
          <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <SectionCard
              title="Revenue, Expenses & Net Income Trend"
              subtitle="Historical baseline (H) connected to active scenario forecast (F)"
              className="lg:col-span-2"
              rightSlot={
                <div className="flex items-center gap-1 rounded border border-slate-200 p-0.5 text-xs">
                  {(['combo', 'line', 'bar', 'area'] as ChartVisualType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTrendChartType(t)}
                      className={`rounded px-2 py-1 capitalize ${
                        trendChartType === t
                          ? 'bg-navy-800 text-white font-semibold'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              }
            >
              <FinancialSeriesChart
                data={trendChartData}
                xKey="period"
                chartType={trendChartType}
                currency={activeProject.currency}
                precision={activeProject.decimalPrecision}
                series={[
                  { key: 'revenue', name: 'Revenue', color: '#1f304d', type: 'bar' },
                  { key: 'expenses', name: 'Total Expenses', color: '#94a3b8', type: 'bar' },
                  { key: 'netIncome', name: 'Net Income', color: '#15803d', type: 'line' },
                ]}
              />
            </SectionCard>

            <SectionCard
              title="Departmental Budget Allocation"
              subtitle="Distribution of approved expense budget"
            >
              <AllocationPieChart
                data={budgetAllocationPie}
                currency={activeProject.currency}
                variant="doughnut"
              />
            </SectionCard>
          </div>

          {/* Charts Row 2 */}
          <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <SectionCard
              title="Monthly & Quarterly Performance"
              subtitle="Projected revenue, total expenses, and net income"
              rightSlot={
                <div className="flex rounded border border-slate-200 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setPerfGranularity('monthly')}
                    className={`rounded px-2.5 py-1 ${
                      perfGranularity === 'monthly'
                        ? 'bg-navy-800 text-white font-semibold'
                        : 'text-slate-600'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setPerfGranularity('quarterly')}
                    className={`rounded px-2.5 py-1 ${
                      perfGranularity === 'quarterly'
                        ? 'bg-navy-800 text-white font-semibold'
                        : 'text-slate-600'
                    }`}
                  >
                    Quarterly
                  </button>
                </div>
              }
            >
              <FinancialSeriesChart
                data={
                  perfGranularity === 'monthly'
                    ? filteredForecast.map((f) => ({
                        label: f.period,
                        revenue: Math.round(f.totalRevenue * deptShareMultiplier),
                        expenses: Math.round((f.totalCogs + f.totalOperatingExpenses) * deptShareMultiplier),
                        netIncome: Math.round(f.netIncome * deptShareMultiplier),
                      }))
                    : quarterlyPerfData
                }
                xKey="label"
                chartType="bar"
                currency={activeProject.currency}
                series={[
                  { key: 'revenue', name: 'Revenue', color: '#1f304d' },
                  { key: 'expenses', name: 'Expenses', color: '#b45309' },
                  { key: 'netIncome', name: 'Net Income', color: '#15803d' },
                ]}
              />
            </SectionCard>

            <SectionCard
              title="Scenario Comparison Overview"
              subtitle="Annualized Revenue, EBITDA, and Net Income across defined scenarios"
            >
              <FinancialSeriesChart
                data={scenarioComparisonData}
                xKey="name"
                chartType="bar"
                currency={activeProject.currency}
                series={[
                  { key: 'revenue', name: 'Revenue', color: '#1f304d' },
                  { key: 'ebitda', name: 'EBITDA', color: '#42608e' },
                  { key: 'netIncome', name: 'Net Income', color: '#15803d' },
                ]}
              />
            </SectionCard>
          </div>

          {/* Indicators & Activity */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <SectionCard
              title="Financial Performance Indicators"
              subtitle="Calculated ratios from active forecast"
            >
              <dl className="divide-y divide-slate-100 text-sm">
                <div className="flex justify-between py-2">
                  <dt className="text-slate-600">Gross Profit Margin</dt>
                  <dd className="tabular-nums font-bold text-navy-900">
                    {formatPercent(fcSums.grossProfitMargin, 1)}
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-600">EBITDA Margin</dt>
                  <dd className="tabular-nums font-bold text-navy-900">
                    {fcSums.totalRevenue > 0
                      ? formatPercent((fcSums.ebitda / fcSums.totalRevenue) * 100, 1)
                      : '—'}
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-600">Net Profit Margin</dt>
                  <dd className="tabular-nums font-bold text-navy-900">
                    {formatPercent(fcSums.netProfitMargin, 1)}
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-600">Working Capital Cycle (DSO / DPO / DIO)</dt>
                  <dd className="tabular-nums font-semibold text-navy-900">
                    {activeProject.assumptions.dsoDays}d / {activeProject.assumptions.dpoDays}d /{' '}
                    {activeProject.assumptions.dioDays}d
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-600">Forecast vs Budget Revenue Variance</dt>
                  <dd
                    className={`tabular-nums font-bold ${
                      fcVsBudgetRevDiff >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {fmtC(fcVsBudgetRevDiff)}
                  </dd>
                </div>
              </dl>
            </SectionCard>

            <SectionCard
              title="Project Status & Recent Activity"
              subtitle={`Last updated ${formatDateTime(activeProject.updatedAt)}`}
              className="lg:col-span-2"
            >
              <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-xs text-slate-500">Historical Periods</div>
                  <div className="tabular-nums text-lg font-bold text-navy-900">
                    {activeProject.historicalData.length}
                  </div>
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-xs text-slate-500">Actual Periods</div>
                  <div className="tabular-nums text-lg font-bold text-navy-900">
                    {activeProject.actualData.length}
                  </div>
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-xs text-slate-500">Budget Lines</div>
                  <div className="tabular-nums text-lg font-bold text-navy-900">
                    {activeProject.budgetConfig.lines.length}
                  </div>
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-xs text-slate-500">Scenarios</div>
                  <div className="tabular-nums text-lg font-bold text-navy-900">
                    {activeProject.scenarios.length}
                  </div>
                </div>
              </div>

              <div className="max-h-52 divide-y divide-slate-100 overflow-y-auto text-xs">
                {activeProject.activityLog.slice(0, 8).map((act) => (
                  <div key={act.id} className="flex items-start justify-between gap-3 py-2">
                    <div>
                      <span className="font-bold text-navy-900">{act.action}</span>
                      <span className="mx-1.5 text-slate-400">&middot;</span>
                      <span className="text-slate-600">{act.details}</span>
                    </div>
                    <span className="shrink-0 text-slate-400">
                      {formatDateTime(act.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>
        </>
      )}
    </div>
  );
};
