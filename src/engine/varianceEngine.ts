import {
  FpaProject,
  InterpretationRule,
  PeriodFinancialRecord,
  VarianceComparisonMode,
} from '../types/fpa';
import { runForecastEngine } from './forecastEngine';
import { computeStatementSeries } from './statementMath';

export interface VarianceLineItem {
  key: string;
  label: string;
  category: 'Revenue' | 'COGS' | 'Operating Expense' | 'Profitability';
  primaryValue: number | null; // e.g. Actual or Forecast
  comparatorValue: number | null; // e.g. Budget or Original Budget
  variance: number | null;
  variancePct: number | null;
  rule: InterpretationRule;
  status: 'favorable' | 'unfavorable' | 'neutral' | 'missing_data';
}

export interface MonthlyVariancePoint {
  period: string;
  month: number;
  quarter: number;
  primaryRevenue: number | null;
  comparatorRevenue: number | null;
  revenueVariance: number | null;
  primaryExpense: number | null;
  comparatorExpense: number | null;
  expenseVariance: number | null;
  primaryNetIncome: number | null;
  comparatorNetIncome: number | null;
  netIncomeVariance: number | null;
}

export interface VarianceAnalysisResult {
  mode: VarianceComparisonMode;
  primaryLabel: string;
  comparatorLabel: string;
  hasSufficientData: boolean;
  missingDataMessage?: string;
  lines: VarianceLineItem[];
  monthlySeries: MonthlyVariancePoint[];
  quarterlySeries: Array<{
    quarterLabel: string;
    primaryRevenue: number;
    comparatorRevenue: number;
    revenueVariance: number;
    primaryExpense: number;
    comparatorExpense: number;
    expenseVariance: number;
  }>;
  potentialContributors: Array<{
    label: string;
    variance: number;
    variancePct: number | null;
    status: 'favorable' | 'unfavorable' | 'neutral';
    note: string;
  }>;
}

const DEFAULT_RULES: Record<string, InterpretationRule> = {
  productRevenue: 'higher_favorable',
  serviceRevenue: 'higher_favorable',
  subscriptionRevenue: 'higher_favorable',
  otherRevenue: 'higher_favorable',
  totalRevenue: 'higher_favorable',
  totalCogs: 'lower_favorable',
  grossProfit: 'higher_favorable',
  salariesWages: 'lower_favorable',
  marketingExpenses: 'lower_favorable',
  rent: 'lower_favorable',
  utilities: 'lower_favorable',
  administrativeExpenses: 'lower_favorable',
  researchAndDevelopment: 'lower_favorable',
  technologyExpenses: 'lower_favorable',
  depreciationAndAmortization: 'lower_favorable',
  otherOperatingExpenses: 'lower_favorable',
  totalOperatingExpenses: 'lower_favorable',
  ebitda: 'higher_favorable',
  netIncome: 'higher_favorable',
};

function classifyVariance(
  variance: number | null,
  rule: InterpretationRule
): 'favorable' | 'unfavorable' | 'neutral' | 'missing_data' {
  if (variance === null) return 'missing_data';
  if (Math.abs(variance) < 0.005) return 'neutral';
  if (rule === 'higher_favorable') {
    return variance > 0 ? 'favorable' : 'unfavorable';
  }
  return variance < 0 ? 'favorable' : 'unfavorable';
}

function buildBudgetMonthlyRecords(
  project: FpaProject,
  useOriginal: boolean
): PeriodFinancialRecord[] {
  const fy = project.financialYear;
  const records: PeriodFinancialRecord[] = Array.from({ length: 12 }, (_, idx) => {
    const m = idx + 1;
    return {
      period: `${fy}-${String(m).padStart(2, '0')}`,
      year: fy,
      month: m,
      quarter: Math.ceil(m / 3),
      dataOrigin: 'budget',
      productRevenue: 0,
      serviceRevenue: 0,
      subscriptionRevenue: 0,
      otherRevenue: 0,
      directLabor: 0,
      rawMaterials: 0,
      productionCosts: 0,
      otherDirectCosts: 0,
      salariesWages: 0,
      marketingExpenses: 0,
      rent: 0,
      utilities: 0,
      administrativeExpenses: 0,
      researchAndDevelopment: 0,
      technologyExpenses: 0,
      depreciationAndAmortization: 0,
      otherOperatingExpenses: 0,
      interestExpense: 0,
      investingCashFlow: 0,
      financingCashFlow: 0,
      capex: 0,
      accountsReceivable: 0,
      accountsPayable: 0,
      inventory: 0,
      unitsSold: 0,
      customers: 0,
      headcount: 0,
    };
  });

  for (const line of project.budgetConfig.lines) {
    const targetAmt = useOriginal ? line.originalAnnualBudget : line.revisedAnnualBudget;
    const scale = line.revisedAnnualBudget !== 0 ? targetAmt / line.revisedAnnualBudget : 1;

    for (let m = 0; m < 12; m++) {
      const val = (line.monthlyAmounts[m] || 0) * scale;
      if (line.linkedLineItem && typeof records[m][line.linkedLineItem] === 'number') {
        (records[m][line.linkedLineItem] as number) += val;
      } else if (line.isRevenue || line.budgetCategory === 'Revenue Budget') {
        records[m].productRevenue += val;
      } else {
        records[m].otherOperatingExpenses += val;
      }
    }
  }

  return records;
}

export function runVarianceAnalysis(
  project: FpaProject,
  modeOverride?: VarianceComparisonMode
): VarianceAnalysisResult {
  const mode = modeOverride ?? project.varianceConfig.comparisonMode;
  const rules = { ...DEFAULT_RULES, ...project.varianceConfig.interpretationRules };

  const actualStatements = computeStatementSeries(project.actualData, project.assumptions);
  const activeScenario = project.scenarios.find((s) => s.id === project.activeScenarioId);
  const forecastOut = runForecastEngine(project, undefined, activeScenario?.overrides);
  const forecastStatements = forecastOut.forecastSeries.slice(0, 12);

  const revisedBudgetRecords = buildBudgetMonthlyRecords(project, false);
  const revisedBudgetStatements = computeStatementSeries(
    revisedBudgetRecords,
    project.assumptions
  );

  const originalBudgetRecords = buildBudgetMonthlyRecords(project, true);
  const originalBudgetStatements = computeStatementSeries(
    originalBudgetRecords,
    project.assumptions
  );

  let primaryLabel = 'Actual';
  let comparatorLabel = 'Revised Budget';
  let primarySeries = actualStatements;
  let comparatorSeries = revisedBudgetStatements;

  if (mode === 'budget_vs_actual') {
    primaryLabel = 'Actual';
    comparatorLabel = 'Budget';
    primarySeries = actualStatements;
    comparatorSeries = revisedBudgetStatements;
  } else if (mode === 'forecast_vs_actual') {
    primaryLabel = 'Actual';
    comparatorLabel = 'Forecast';
    primarySeries = actualStatements;
    comparatorSeries = forecastStatements;
  } else if (mode === 'forecast_vs_budget') {
    primaryLabel = 'Forecast';
    comparatorLabel = 'Budget';
    primarySeries = forecastStatements;
    comparatorSeries = revisedBudgetStatements;
  } else if (mode === 'original_vs_revised') {
    primaryLabel = 'Revised Budget';
    comparatorLabel = 'Original Budget';
    primarySeries = revisedBudgetStatements;
    comparatorSeries = originalBudgetStatements;
  }

  const needsActuals = mode === 'budget_vs_actual' || mode === 'forecast_vs_actual';
  if (needsActuals && actualStatements.length === 0) {
    return {
      mode,
      primaryLabel,
      comparatorLabel,
      hasSufficientData: false,
      missingDataMessage:
        'No actual financial data has been imported or entered for this project. Import or enter Actual Results in Data Manager to compute Actual vs Budget or Actual vs Forecast variances.',
      lines: [],
      monthlySeries: [],
      quarterlySeries: [],
      potentialContributors: [],
    };
  }

  // Align comparable months (only months present in primary when comparing actuals, or all 12)
  const comparableCount = needsActuals
    ? Math.min(primarySeries.length, comparatorSeries.length)
    : Math.min(primarySeries.length, comparatorSeries.length);

  const pSlice = primarySeries.slice(0, comparableCount);
  const cSlice = comparatorSeries.slice(0, comparableCount);

  const lineDefs: Array<{
    key: string;
    label: string;
    category: VarianceLineItem['category'];
    getter: (s: (typeof pSlice)[number]) => number;
  }> = [
    { key: 'productRevenue', label: 'Product Revenue', category: 'Revenue', getter: (s) => s.productRevenue },
    { key: 'serviceRevenue', label: 'Service Revenue', category: 'Revenue', getter: (s) => s.serviceRevenue },
    { key: 'subscriptionRevenue', label: 'Subscription Revenue', category: 'Revenue', getter: (s) => s.subscriptionRevenue },
    { key: 'otherRevenue', label: 'Other Revenue', category: 'Revenue', getter: (s) => s.otherRevenue },
    { key: 'totalRevenue', label: 'Total Revenue', category: 'Revenue', getter: (s) => s.totalRevenue },
    { key: 'totalCogs', label: 'Cost of Goods Sold (COGS)', category: 'COGS', getter: (s) => s.totalCogs },
    { key: 'grossProfit', label: 'Gross Profit', category: 'Profitability', getter: (s) => s.grossProfit },
    { key: 'salariesWages', label: 'Salaries & Wages', category: 'Operating Expense', getter: (s) => s.salariesWages },
    { key: 'marketingExpenses', label: 'Marketing Expenses', category: 'Operating Expense', getter: (s) => s.marketingExpenses },
    { key: 'rent', label: 'Rent & Facilities', category: 'Operating Expense', getter: (s) => s.rent },
    { key: 'utilities', label: 'Utilities', category: 'Operating Expense', getter: (s) => s.utilities },
    { key: 'administrativeExpenses', label: 'Administrative Expenses', category: 'Operating Expense', getter: (s) => s.administrativeExpenses },
    { key: 'researchAndDevelopment', label: 'Research & Development', category: 'Operating Expense', getter: (s) => s.researchAndDevelopment },
    { key: 'technologyExpenses', label: 'Technology Expenses', category: 'Operating Expense', getter: (s) => s.technologyExpenses },
    { key: 'depreciationAndAmortization', label: 'Depreciation & Amortization', category: 'Operating Expense', getter: (s) => s.depreciationAndAmortization },
    { key: 'otherOperatingExpenses', label: 'Other Operating Expenses', category: 'Operating Expense', getter: (s) => s.otherOperatingExpenses },
    { key: 'totalOperatingExpenses', label: 'Total Operating Expenses', category: 'Operating Expense', getter: (s) => s.totalOperatingExpenses },
    { key: 'ebitda', label: 'EBITDA', category: 'Profitability', getter: (s) => s.ebitda },
    { key: 'netIncome', label: 'Net Income', category: 'Profitability', getter: (s) => s.netIncome },
  ];

  const lines: VarianceLineItem[] = lineDefs.map((def) => {
    const pVal = pSlice.reduce((sum, s) => sum + def.getter(s), 0);
    const cVal = cSlice.reduce((sum, s) => sum + def.getter(s), 0);
    const variance = pVal - cVal;
    const variancePct = cVal !== 0 ? (variance / Math.abs(cVal)) * 100 : null;
    const rule = rules[def.key] ?? 'higher_favorable';
    return {
      key: def.key,
      label: def.label,
      category: def.category,
      primaryValue: pVal,
      comparatorValue: cVal,
      variance,
      variancePct,
      rule,
      status: classifyVariance(variance, rule),
    };
  });

  const monthlySeries: MonthlyVariancePoint[] = pSlice.map((p, idx) => {
    const c = cSlice[idx];
    const pExp = p.totalCogs + p.totalOperatingExpenses;
    const cExp = c ? c.totalCogs + c.totalOperatingExpenses : 0;
    return {
      period: p.period,
      month: p.month,
      quarter: p.quarter,
      primaryRevenue: p.totalRevenue,
      comparatorRevenue: c ? c.totalRevenue : null,
      revenueVariance: c ? p.totalRevenue - c.totalRevenue : null,
      primaryExpense: pExp,
      comparatorExpense: c ? cExp : null,
      expenseVariance: c ? pExp - cExp : null,
      primaryNetIncome: p.netIncome,
      comparatorNetIncome: c ? c.netIncome : null,
      netIncomeVariance: c ? p.netIncome - c.netIncome : null,
    };
  });

  const qMap = new Map<number, typeof monthlySeries>();
  for (const pt of monthlySeries) {
    if (!qMap.has(pt.quarter)) qMap.set(pt.quarter, []);
    qMap.get(pt.quarter)!.push(pt);
  }
  const quarterlySeries = Array.from(qMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([q, items]) => {
      const pRev = items.reduce((a, b) => a + (b.primaryRevenue ?? 0), 0);
      const cRev = items.reduce((a, b) => a + (b.comparatorRevenue ?? 0), 0);
      const pExp = items.reduce((a, b) => a + (b.primaryExpense ?? 0), 0);
      const cExp = items.reduce((a, b) => a + (b.comparatorExpense ?? 0), 0);
      return {
        quarterLabel: `Q${q}`,
        primaryRevenue: pRev,
        comparatorRevenue: cRev,
        revenueVariance: pRev - cRev,
        primaryExpense: pExp,
        comparatorExpense: cExp,
        expenseVariance: pExp - cExp,
      };
    });

  // Identify top detailed item contributors (excluding aggregate totals to avoid double-counting)
  const detailLines = lines.filter(
    (l) =>
      ![
        'totalRevenue',
        'grossProfit',
        'totalOperatingExpenses',
        'ebitda',
        'netIncome',
      ].includes(l.key) &&
      l.variance !== null &&
      Math.abs(l.variance) > 0.01
  );

  const potentialContributors = [...detailLines]
    .sort((a, b) => Math.abs(b.variance ?? 0) - Math.abs(a.variance ?? 0))
    .slice(0, 5)
    .map((l) => {
      const v = l.variance ?? 0;
      const pctStr = l.variancePct !== null ? `${l.variancePct >= 0 ? '+' : ''}${l.variancePct.toFixed(1)}%` : 'N/A (zero base)';
      return {
        label: l.label,
        variance: v,
        variancePct: l.variancePct,
        status: l.status === 'missing_data' ? 'neutral' : l.status,
        note: `${l.label} accounts for a ${l.status} variance of ${v >= 0 ? '+' : ''}${v.toFixed(0)} (${pctStr}) between ${primaryLabel} and ${comparatorLabel}. Inspect underlying operational drivers to confirm cause.`,
      };
    });

  return {
    mode,
    primaryLabel,
    comparatorLabel,
    hasSufficientData: comparableCount > 0,
    lines,
    monthlySeries,
    quarterlySeries,
    potentialContributors,
  };
}
