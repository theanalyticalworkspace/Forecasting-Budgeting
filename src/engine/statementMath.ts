import {
  ComputedStatementPeriod,
  FinancialAssumptions,
  PeriodFinancialRecord,
} from '../types/fpa';

export function safeDivide(numerator: number, denominator: number, fallback = 0): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return fallback;
  }
  return numerator / denominator;
}

export function calculateGrowthRate(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) {
    return null;
  }
  return ((current / previous) - 1) * 100;
}

export function calculatePercentOfRevenue(item: number, revenue: number): number {
  if (!Number.isFinite(item) || !Number.isFinite(revenue) || revenue === 0) {
    return 0;
  }
  return (item / revenue) * 100;
}

export function computePeriodStatement(
  record: PeriodFinancialRecord,
  assumptions: Pick<FinancialAssumptions, 'taxRate' | 'dsoDays' | 'dpoDays' | 'dioDays'>,
  previousEndingCash?: number,
  previousWorkingCapital?: number
): ComputedStatementPeriod {
  const totalRevenue =
    (record.productRevenue || 0) +
    (record.serviceRevenue || 0) +
    (record.subscriptionRevenue || 0) +
    (record.otherRevenue || 0);

  const totalCogs =
    (record.directLabor || 0) +
    (record.rawMaterials || 0) +
    (record.productionCosts || 0) +
    (record.otherDirectCosts || 0);

  const grossProfit = totalRevenue - totalCogs;
  const grossProfitMargin = calculatePercentOfRevenue(grossProfit, totalRevenue);

  const operatingExpensesExclDA =
    (record.salariesWages || 0) +
    (record.marketingExpenses || 0) +
    (record.rent || 0) +
    (record.utilities || 0) +
    (record.administrativeExpenses || 0) +
    (record.researchAndDevelopment || 0) +
    (record.technologyExpenses || 0) +
    (record.otherOperatingExpenses || 0);

  const da = record.depreciationAndAmortization || 0;
  const totalOperatingExpenses = operatingExpensesExclDA + da;

  // EBIT = Gross Profit - Operating Expenses (including D&A, excluding interest and tax)
  const ebit = grossProfit - totalOperatingExpenses;
  // EBITDA = EBIT + Depreciation + Amortization
  const ebitda = ebit + da;

  const interestExpense = record.interestExpense || 0;
  const profitBeforeTax = ebit - interestExpense;

  const computedTax =
    record.taxExpense !== undefined && Number.isFinite(record.taxExpense)
      ? record.taxExpense
      : profitBeforeTax > 0
        ? profitBeforeTax * ((assumptions.taxRate || 0) / 100)
        : 0;

  const netIncome = profitBeforeTax - computedTax;
  const netProfitMargin = calculatePercentOfRevenue(netIncome, totalRevenue);

  // Working capital = Current Assets (AR + Inventory) - Current Liabilities (AP)
  // Note: Operating working capital tracks non-cash WC for cash flow delta; Cash Balance is tracked separately.
  const ar = record.accountsReceivable || 0;
  const ap = record.accountsPayable || 0;
  const inv = record.inventory || 0;
  const nonCashWorkingCapital = ar + inv - ap;

  const wcChange =
    previousWorkingCapital !== undefined ? nonCashWorkingCapital - previousWorkingCapital : 0;

  const operatingCashFlowComputed =
    record.operatingCashFlow !== undefined && Number.isFinite(record.operatingCashFlow)
      ? record.operatingCashFlow
      : netIncome + da - wcChange;

  const investingCashFlow =
    record.investingCashFlow !== undefined && Number.isFinite(record.investingCashFlow)
      ? record.investingCashFlow
      : -(record.capex || 0);

  const financingCashFlow = record.financingCashFlow || 0;
  const netChangeInCash = operatingCashFlowComputed + investingCashFlow + financingCashFlow;

  const beginningCash =
    previousEndingCash !== undefined
      ? previousEndingCash
      : record.beginningCashBalance !== undefined
        ? record.beginningCashBalance
        : 0;

  const endingCashBalance = beginningCash + netChangeInCash;

  // Total Working Capital = (Cash + AR + Inventory) - AP
  const workingCapital = endingCashBalance + ar + inv - ap;

  // Annualized days ratios for a monthly period
  const annualizedRevenue = totalRevenue * 12;
  const annualizedCogs = totalCogs * 12;
  const dso = annualizedRevenue > 0 ? (ar / annualizedRevenue) * 365 : assumptions.dsoDays;
  const dpo = annualizedCogs > 0 ? (ap / annualizedCogs) * 365 : assumptions.dpoDays;
  const dio = annualizedCogs > 0 ? (inv / annualizedCogs) * 365 : assumptions.dioDays;

  return {
    ...record,
    beginningCashBalance: beginningCash,
    totalRevenue,
    totalCogs,
    grossProfit,
    grossProfitMargin,
    operatingExpensesExclDA,
    totalOperatingExpenses,
    ebitda,
    ebit,
    profitBeforeTax,
    computedTax,
    netIncome,
    netProfitMargin,
    operatingCashFlowComputed,
    investingCashFlow,
    financingCashFlow,
    netChangeInCash,
    endingCashBalance,
    workingCapital,
    dso,
    dpo,
    dio,
  };
}

export function computeStatementSeries(
  records: PeriodFinancialRecord[],
  assumptions: Pick<FinancialAssumptions, 'taxRate' | 'dsoDays' | 'dpoDays' | 'dioDays'>,
  initialOpeningCash?: number
): ComputedStatementPeriod[] {
  let prevCash = initialOpeningCash;
  let prevNonCashWc: number | undefined = undefined;

  return records.map((rec, idx) => {
    const startCash =
      idx === 0 && rec.beginningCashBalance !== undefined
        ? rec.beginningCashBalance
        : prevCash;
    const computed = computePeriodStatement(rec, assumptions, startCash, prevNonCashWc);
    prevCash = computed.endingCashBalance;
    prevNonCashWc =
      (rec.accountsReceivable || 0) + (rec.inventory || 0) - (rec.accountsPayable || 0);
    return computed;
  });
}

export function sumStatementSeries(series: ComputedStatementPeriod[]): {
  totalRevenue: number;
  totalCogs: number;
  grossProfit: number;
  grossProfitMargin: number;
  totalOperatingExpenses: number;
  ebitda: number;
  ebit: number;
  profitBeforeTax: number;
  computedTax: number;
  netIncome: number;
  netProfitMargin: number;
  operatingCashFlow: number;
  investingCashFlow: number;
  financingCashFlow: number;
  netChangeInCash: number;
  endingCashBalance: number;
  capex: number;
} {
  if (series.length === 0) {
    return {
      totalRevenue: 0,
      totalCogs: 0,
      grossProfit: 0,
      grossProfitMargin: 0,
      totalOperatingExpenses: 0,
      ebitda: 0,
      ebit: 0,
      profitBeforeTax: 0,
      computedTax: 0,
      netIncome: 0,
      netProfitMargin: 0,
      operatingCashFlow: 0,
      investingCashFlow: 0,
      financingCashFlow: 0,
      netChangeInCash: 0,
      endingCashBalance: 0,
      capex: 0,
    };
  }

  const totals = series.reduce(
    (acc, p) => {
      acc.totalRevenue += p.totalRevenue;
      acc.totalCogs += p.totalCogs;
      acc.grossProfit += p.grossProfit;
      acc.totalOperatingExpenses += p.totalOperatingExpenses;
      acc.ebitda += p.ebitda;
      acc.ebit += p.ebit;
      acc.profitBeforeTax += p.profitBeforeTax;
      acc.computedTax += p.computedTax;
      acc.netIncome += p.netIncome;
      acc.operatingCashFlow += p.operatingCashFlowComputed;
      acc.investingCashFlow += p.investingCashFlow;
      acc.financingCashFlow += p.financingCashFlow;
      acc.netChangeInCash += p.netChangeInCash;
      acc.capex += p.capex || 0;
      return acc;
    },
    {
      totalRevenue: 0,
      totalCogs: 0,
      grossProfit: 0,
      totalOperatingExpenses: 0,
      ebitda: 0,
      ebit: 0,
      profitBeforeTax: 0,
      computedTax: 0,
      netIncome: 0,
      operatingCashFlow: 0,
      investingCashFlow: 0,
      financingCashFlow: 0,
      netChangeInCash: 0,
      capex: 0,
    }
  );

  return {
    ...totals,
    grossProfitMargin: calculatePercentOfRevenue(totals.grossProfit, totals.totalRevenue),
    netProfitMargin: calculatePercentOfRevenue(totals.netIncome, totals.totalRevenue),
    endingCashBalance: series[series.length - 1].endingCashBalance,
  };
}
