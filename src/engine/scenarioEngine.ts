import { FpaProject, Scenario } from '../types/fpa';
import { analyzeBudget } from './budgetEngine';
import { ForecastOutput, runForecastEngine } from './forecastEngine';
import { sumStatementSeries } from './statementMath';

export interface ScenarioSimulationResult {
  scenario: Scenario;
  forecast: ForecastOutput;
  annualSummary: {
    totalRevenue: number;
    totalCogs: number;
    grossProfit: number;
    grossMarginPct: number;
    operatingExpenses: number;
    ebitda: number;
    operatingProfitEbit: number;
    netIncome: number;
    operatingCashFlow: number;
    endingCashBalance: number;
    projectedBudgetUtilizationPct: number | null;
  };
  deltasVsBase: {
    revenueDiff: number;
    revenueDiffPct: number | null;
    ebitdaDiff: number;
    ebitdaDiffPct: number | null;
    netIncomeDiff: number;
    netIncomeDiffPct: number | null;
    cashFlowDiff: number;
  };
}

export function simulateAllScenarios(project: FpaProject): ScenarioSimulationResult[] {
  const budgetSummary = analyzeBudget(project);
  const expenseBudgetCap = budgetSummary.totalEffectiveExpenseBudget;

  // First run each scenario
  const raw = project.scenarios.map((scenario) => {
    const forecast = runForecastEngine(project, undefined, scenario.overrides);
    const yr1 = forecast.forecastSeries.slice(0, 12);
    const sums = sumStatementSeries(yr1);
    const projectedExpenses = sums.totalCogs + sums.totalOperatingExpenses;
    const projectedBudgetUtilizationPct =
      expenseBudgetCap > 0 ? (projectedExpenses / expenseBudgetCap) * 100 : null;

    return {
      scenario,
      forecast,
      annualSummary: {
        totalRevenue: sums.totalRevenue,
        totalCogs: sums.totalCogs,
        grossProfit: sums.grossProfit,
        grossMarginPct: sums.grossProfitMargin,
        operatingExpenses: sums.totalOperatingExpenses,
        ebitda: sums.ebitda,
        operatingProfitEbit: sums.ebit,
        netIncome: sums.netIncome,
        operatingCashFlow: sums.operatingCashFlow,
        endingCashBalance: sums.endingCashBalance,
        projectedBudgetUtilizationPct,
      },
    };
  });

  const baseResult =
    raw.find((r) => r.scenario.type === 'base') ?? raw[0];

  return raw.map((item) => {
    const baseRev = baseResult?.annualSummary.totalRevenue ?? 0;
    const baseEbitda = baseResult?.annualSummary.ebitda ?? 0;
    const baseNi = baseResult?.annualSummary.netIncome ?? 0;
    const baseOcf = baseResult?.annualSummary.operatingCashFlow ?? 0;

    const revDiff = item.annualSummary.totalRevenue - baseRev;
    const ebitdaDiff = item.annualSummary.ebitda - baseEbitda;
    const niDiff = item.annualSummary.netIncome - baseNi;

    return {
      ...item,
      deltasVsBase: {
        revenueDiff: revDiff,
        revenueDiffPct: baseRev !== 0 ? (revDiff / Math.abs(baseRev)) * 100 : null,
        ebitdaDiff,
        ebitdaDiffPct: baseEbitda !== 0 ? (ebitdaDiff / Math.abs(baseEbitda)) * 100 : null,
        netIncomeDiff: niDiff,
        netIncomeDiffPct: baseNi !== 0 ? (niDiff / Math.abs(baseNi)) * 100 : null,
        cashFlowDiff: item.annualSummary.operatingCashFlow - baseOcf,
      },
    };
  });
}
