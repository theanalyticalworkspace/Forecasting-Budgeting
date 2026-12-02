import {
  ComputedStatementPeriod,
  FinancialAssumptions,
  ForecastConfig,
  ForecastMethodId,
  ForecastPeriodType,
  FpaProject,
  PeriodFinancialRecord,
  ScenarioOverrides,
} from '../types/fpa';
import { calculateGrowthRate, computeStatementSeries } from './statementMath';

export interface RegressionStats {
  slope: number;
  intercept: number;
  rSquared: number;
  equation: string;
  fittedHistorical: Array<{ period: string; actual: number; fitted: number }>;
  caveat: string;
}

export interface SmoothingStats {
  alpha: number;
  mse: number;
  mape: number;
  fittedHistorical: Array<{ period: string; actual: number; smoothed: number }>;
}

export interface SeasonalStats {
  monthlyIndices: number[]; // length 12
  yearComparison: Array<{ year: number; quarterlyTotals: [number, number, number, number]; annualTotal: number }>;
}

export interface RunRateStats {
  monthlyRunRate: number;
  quarterlyRunRate: number;
  annualizedRunRate: number;
  basisLabel: string;
}

export interface ForecastOutput {
  method: ForecastMethodId;
  horizonMonths: number;
  historicalSeries: ComputedStatementPeriod[];
  forecastSeries: ComputedStatementPeriod[];
  departmentBreakdown: Array<{ departmentId: string; departmentName: string; allocatedRevenue: number; sharePct: number }>;
  warnings: string[];
  regressionStats?: RegressionStats;
  smoothingStats?: SmoothingStats;
  seasonalStats?: SeasonalStats;
  runRateStats?: RunRateStats;
}

export interface AggregatedForecastRow {
  label: string;
  subLabel: string;
  origin: 'historical' | 'forecast';
  totalRevenue: number;
  totalCogs: number;
  grossProfit: number;
  grossProfitMargin: number;
  totalOperatingExpenses: number;
  ebitda: number;
  ebit: number;
  netIncome: number;
  operatingCashFlow: number;
  endingCashBalance: number;
  workingCapital: number;
  growthPct: number | null;
}

const ZERO_SCENARIO: ScenarioOverrides = {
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
};

function annualPctToMonthlyMultiplier(annualPct: number): number {
  const rate = annualPct / 100;
  if (rate <= -1) return 0;
  return Math.pow(1 + rate, 1 / 12);
}

function getEffectiveAssumptions(
  base: FinancialAssumptions,
  overrides: ScenarioOverrides
): FinancialAssumptions {
  return {
    ...base,
    revenueGrowthRate: base.revenueGrowthRate + overrides.revenueGrowthDelta,
    salesVolumeGrowth: base.salesVolumeGrowth + overrides.salesVolumeDelta,
    sellingPriceChange: base.sellingPriceChange + overrides.sellingPriceDelta,
    cogsPercent: Math.max(0, Math.min(100, base.cogsPercent + overrides.cogsPercentDelta)),
    salaryGrowthRate: base.salaryGrowthRate + overrides.payrollGrowthDelta,
    marketingGrowthRate: base.marketingGrowthRate + overrides.marketingGrowthDelta,
    inflationRate: base.inflationRate + overrides.inflationDelta,
    opexGrowthRate: base.opexGrowthRate + overrides.opexGrowthDelta,
    interestRate: Math.max(0, base.interestRate + overrides.interestRateDelta),
  };
}

function makeEmptyForecastPeriod(
  year: number,
  month: number,
  defaults: Partial<PeriodFinancialRecord> = {}
): PeriodFinancialRecord {
  const mm = String(month).padStart(2, '0');
  return {
    period: `${year}-${mm}`,
    year,
    month,
    quarter: Math.ceil(month / 3),
    dataOrigin: 'forecast',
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
    ...defaults,
  };
}

function deriveWorkingCapitalAndCapex(
  records: PeriodFinancialRecord[],
  assumptions: FinancialAssumptions,
  config: ForecastConfig,
  baseHistoricalLast?: ComputedStatementPeriod
): PeriodFinancialRecord[] {
  const {
    capitalInvestments,
    equipmentPurchases,
    assetAcquisitions,
    grossFixedAssetsOpening,
  } = config.workingCapitalAndCapex;

  const totalAnnualCapex = capitalInvestments + equipmentPurchases + assetAcquisitions;
  const monthlyCapex = totalAnnualCapex / 12;
  const annualDeprRate = (assumptions.depreciationRate || 0) / 100;

  let cumulativeGrossAssets = grossFixedAssetsOpening || 0;

  return records.map((rec, idx) => {
    const rev =
      rec.productRevenue + rec.serviceRevenue + rec.subscriptionRevenue + rec.otherRevenue;
    const cogs =
      rec.directLabor + rec.rawMaterials + rec.productionCosts + rec.otherDirectCosts;

    cumulativeGrossAssets += monthlyCapex;
    const monthlyDepr =
      rec.depreciationAndAmortization > 0
        ? rec.depreciationAndAmortization
        : (cumulativeGrossAssets * annualDeprRate) / 12;

    // Working capital balances from DSO / DPO / DIO (365/12 = 30.4167 days per month)
    const ar = (rev * 12 * assumptions.dsoDays) / 365;
    const ap = (cogs * 12 * assumptions.dpoDays) / 365;
    const inv = (cogs * 12 * assumptions.dioDays) / 365;

    const capex = rec.capex > 0 ? rec.capex : monthlyCapex;
    const investingCashFlow = rec.investingCashFlow !== 0 ? rec.investingCashFlow : -capex;

    const beginningCashBalance =
      idx === 0
        ? baseHistoricalLast
          ? baseHistoricalLast.endingCashBalance
          : config.workingCapitalAndCapex.beginningCashBalance
        : undefined;

    return {
      ...rec,
      depreciationAndAmortization: monthlyDepr,
      capex,
      investingCashFlow,
      accountsReceivable: ar,
      accountsPayable: ap,
      inventory: inv,
      beginningCashBalance,
    };
  });
}

function distributeCostsByRevenueOrGrowth(
  revenue: number,
  monthIndex: number,
  baseRec: PeriodFinancialRecord | undefined,
  effAssumptions: FinancialAssumptions,
  overrideCogsPct?: number
): Partial<PeriodFinancialRecord> {
  const cogsPct = (overrideCogsPct ?? effAssumptions.cogsPercent) / 100;
  const totalCogs = Math.max(0, revenue * cogsPct);

  // Split COGS across components proportionally to base historical if available, else standard split
  const baseCogs = baseRec
    ? baseRec.directLabor +
      baseRec.rawMaterials +
      baseRec.productionCosts +
      baseRec.otherDirectCosts
    : 0;

  const dlShare = baseCogs > 0 && baseRec ? baseRec.directLabor / baseCogs : 0.35;
  const rmShare = baseCogs > 0 && baseRec ? baseRec.rawMaterials / baseCogs : 0.4;
  const prodShare = baseCogs > 0 && baseRec ? baseRec.productionCosts / baseCogs : 0.15;
  const otherDirectShare = Math.max(0, 1 - dlShare - rmShare - prodShare);

  const opexMult = Math.pow(
    annualPctToMonthlyMultiplier(effAssumptions.opexGrowthRate + effAssumptions.inflationRate),
    monthIndex + 1
  );
  const salaryMult = Math.pow(
    annualPctToMonthlyMultiplier(effAssumptions.salaryGrowthRate),
    monthIndex + 1
  );
  const mktMult = Math.pow(
    annualPctToMonthlyMultiplier(effAssumptions.marketingGrowthRate),
    monthIndex + 1
  );

  const salariesWages = baseRec ? baseRec.salariesWages * salaryMult : revenue * 0.22;
  const marketingExpenses = baseRec ? baseRec.marketingExpenses * mktMult : revenue * 0.08;
  const rent = baseRec ? baseRec.rent * Math.pow(annualPctToMonthlyMultiplier(effAssumptions.inflationRate), monthIndex + 1) : revenue * 0.04;
  const utilities = baseRec ? baseRec.utilities * opexMult : revenue * 0.015;
  const administrativeExpenses = baseRec ? baseRec.administrativeExpenses * opexMult : revenue * 0.05;
  const researchAndDevelopment = baseRec ? baseRec.researchAndDevelopment * opexMult : revenue * 0.04;
  const technologyExpenses = baseRec ? baseRec.technologyExpenses * opexMult : revenue * 0.03;
  const otherOperatingExpenses = baseRec ? baseRec.otherOperatingExpenses * opexMult : revenue * 0.02;
  const interestExpense = baseRec ? baseRec.interestExpense : 0;

  return {
    directLabor: totalCogs * dlShare,
    rawMaterials: totalCogs * rmShare,
    productionCosts: totalCogs * prodShare,
    otherDirectCosts: totalCogs * otherDirectShare,
    salariesWages,
    marketingExpenses,
    rent,
    utilities,
    administrativeExpenses,
    researchAndDevelopment,
    technologyExpenses,
    otherOperatingExpenses,
    interestExpense,
  };
}

function splitRevenueComponents(
  totalRevenue: number,
  baseRec?: PeriodFinancialRecord
): Pick<
  PeriodFinancialRecord,
  'productRevenue' | 'serviceRevenue' | 'subscriptionRevenue' | 'otherRevenue'
> {
  if (!baseRec) {
    return {
      productRevenue: totalRevenue * 0.55,
      serviceRevenue: totalRevenue * 0.25,
      subscriptionRevenue: totalRevenue * 0.15,
      otherRevenue: totalRevenue * 0.05,
    };
  }
  const baseTotal =
    baseRec.productRevenue +
    baseRec.serviceRevenue +
    baseRec.subscriptionRevenue +
    baseRec.otherRevenue;
  if (baseTotal <= 0) {
    return {
      productRevenue: totalRevenue,
      serviceRevenue: 0,
      subscriptionRevenue: 0,
      otherRevenue: 0,
    };
  }
  return {
    productRevenue: totalRevenue * (baseRec.productRevenue / baseTotal),
    serviceRevenue: totalRevenue * (baseRec.serviceRevenue / baseTotal),
    subscriptionRevenue: totalRevenue * (baseRec.subscriptionRevenue / baseTotal),
    otherRevenue: totalRevenue * (baseRec.otherRevenue / baseTotal),
  };
}

export function computeSeasonalIndices(series: ComputedStatementPeriod[]): SeasonalStats {
  const sums = new Array(12).fill(0);
  const counts = new Array(12).fill(0);

  for (const rec of series) {
    const idx = (rec.month - 1 + 12) % 12;
    sums[idx] += rec.totalRevenue;
    counts[idx] += 1;
  }

  const monthAvgs = sums.map((s, i) => (counts[i] > 0 ? s / counts[i] : 0));
  const nonZeroAvgs = monthAvgs.filter((v) => v > 0);
  const overallAvg =
    nonZeroAvgs.length > 0 ? nonZeroAvgs.reduce((a, b) => a + b, 0) / nonZeroAvgs.length : 0;

  let monthlyIndices =
    overallAvg > 0
      ? monthAvgs.map((m) => (m > 0 ? m / overallAvg : 1))
      : new Array(12).fill(1);

  const indexSum = monthlyIndices.reduce((a, b) => a + b, 0);
  if (indexSum > 0) {
    monthlyIndices = monthlyIndices.map((v) => (v / indexSum) * 12);
  }

  // Year-by-year seasonal comparison
  const byYear = new Map<number, [number, number, number, number]>();
  for (const rec of series) {
    if (!byYear.has(rec.year)) {
      byYear.set(rec.year, [0, 0, 0, 0]);
    }
    const qArr = byYear.get(rec.year)!;
    const qIdx = Math.min(3, Math.max(0, rec.quarter - 1));
    qArr[qIdx] += rec.totalRevenue;
  }

  const yearComparison = Array.from(byYear.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([year, quarterlyTotals]) => ({
      year,
      quarterlyTotals,
      annualTotal: quarterlyTotals.reduce((a, b) => a + b, 0),
    }));

  return { monthlyIndices, yearComparison };
}

export function computeLinearRegression(
  series: ComputedStatementPeriod[]
): RegressionStats {
  const n = series.length;
  if (n < 2) {
    return {
      slope: 0,
      intercept: series[0]?.totalRevenue ?? 0,
      rSquared: 0,
      equation: `y = ${(series[0]?.totalRevenue ?? 0).toFixed(2)}`,
      fittedHistorical: series.map((s) => ({
        period: s.period,
        actual: s.totalRevenue,
        fitted: s.totalRevenue,
      })),
      caveat:
        'At least 2 historical periods are required for linear regression. Correlation or trend fit does not imply causation.',
    };
  }

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i++) {
    const x = i + 1;
    const y = series[i].totalRevenue;
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumXX += x * x;
  }

  const meanX = sumX / n;
  const meanY = sumY / n;
  const denom = sumXX - n * meanX * meanX;
  const slope = denom !== 0 ? (sumXY - n * meanX * meanY) / denom : 0;
  const intercept = meanY - slope * meanX;

  let ssRes = 0;
  let ssTot = 0;
  const fittedHistorical = series.map((s, i) => {
    const fitted = slope * (i + 1) + intercept;
    ssRes += Math.pow(s.totalRevenue - fitted, 2);
    ssTot += Math.pow(s.totalRevenue - meanY, 2);
    return { period: s.period, actual: s.totalRevenue, fitted };
  });

  const rSquared = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;
  const sign = intercept >= 0 ? '+' : '-';
  const equation = `y = ${slope.toFixed(2)}x ${sign} ${Math.abs(intercept).toFixed(2)}`;

  return {
    slope,
    intercept,
    rSquared,
    equation,
    fittedHistorical,
    caveat:
      'Linear regression fits a straight trend line to historical totals. Correlation or high R-squared does not imply causation, and structural, seasonal, or macroeconomic changes are not modeled.',
  };
}

export function runForecastEngine(
  project: FpaProject,
  methodOverride?: ForecastMethodId,
  scenarioOverrides: ScenarioOverrides = ZERO_SCENARIO
): ForecastOutput {
  const cfg = project.forecastConfig;
  const method = methodOverride ?? cfg.activeMethod;
  const effAssumptions = getEffectiveAssumptions(project.assumptions, scenarioOverrides);
  const warnings: string[] = [];

  const sortedHistory = [...project.historicalData].sort((a, b) =>
    a.period.localeCompare(b.period)
  );
  const historicalSeries = computeStatementSeries(
    sortedHistory,
    effAssumptions,
    cfg.workingCapitalAndCapex.beginningCashBalance
  );

  const lastHist = historicalSeries[historicalSeries.length - 1];
  const horizonMonths =
    cfg.periodType === 'rolling' ? cfg.rollingHorizonMonths : 12;

  const startYear = lastHist ? (lastHist.month === 12 ? lastHist.year + 1 : lastHist.year) : project.financialYear;
  const startMonth = lastHist ? (lastHist.month === 12 ? 1 : lastHist.month + 1) : 1;

  const getYearMonth = (offset: number): { year: number; month: number } => {
    const totalMonths = (startYear * 12 + (startMonth - 1)) + offset;
    return {
      year: Math.floor(totalMonths / 12),
      month: (totalMonths % 12) + 1,
    };
  };

  let rawForecastRecords: PeriodFinancialRecord[] = [];
  let regressionStats: RegressionStats | undefined;
  let smoothingStats: SmoothingStats | undefined;
  let seasonalStats: SeasonalStats | undefined;
  let runRateStats: RunRateStats | undefined;

  // Build method-specific forecast
  if (method === 'top_down') {
    const td = cfg.topDown;
    const annualTarget =
      td.totalRevenueTarget * (1 + (td.expectedAnnualGrowth + scenarioOverrides.revenueGrowthDelta) / 100);
    if (td.totalRevenueTarget <= 0) {
      warnings.push('Top-Down revenue target is zero or negative. Enter a positive target.');
    }

    let weights = new Array(12).fill(1 / 12);
    if (td.distributionMode === 'seasonal_weights') {
      const wSum = td.monthlyWeights.reduce((a, b) => a + Math.max(0, b), 0);
      weights =
        wSum > 0
          ? td.monthlyWeights.map((w) => Math.max(0, w) / wSum)
          : new Array(12).fill(1 / 12);
    } else if (td.distributionMode === 'quarterly_profile') {
      // Slightly back-weighted quarterly step profile summing to 1
      weights = [
        0.075, 0.075, 0.08,
        0.08, 0.083, 0.085,
        0.085, 0.085, 0.087,
        0.087, 0.088, 0.09,
      ];
      const s = weights.reduce((a, b) => a + b, 0);
      weights = weights.map((w) => w / s);
    }

    for (let i = 0; i < horizonMonths; i++) {
      const { year, month } = getYearMonth(i);
      const yearIdx = Math.floor(i / 12);
      const yearTarget =
        annualTarget *
        Math.pow(1 + (td.expectedAnnualGrowth + scenarioOverrides.revenueGrowthDelta) / 100, yearIdx);
      const rev = yearTarget * weights[(month - 1) % 12];
      const rec = makeEmptyForecastPeriod(year, month, {
        ...splitRevenueComponents(rev, lastHist),
        ...distributeCostsByRevenueOrGrowth(rev, i, lastHist, effAssumptions),
      });
      rawForecastRecords.push(rec);
    }
  } else if (method === 'bottom_up') {
    const rows = cfg.bottomUp.rows;
    if (rows.length === 0) {
      warnings.push('No Bottom-Up driver rows defined. Add revenue or cost drivers.');
    }

    for (let i = 0; i < horizonMonths; i++) {
      const { year, month } = getYearMonth(i);
      const rec = makeEmptyForecastPeriod(year, month);

      for (const row of rows) {
        let effectiveMonthlyGrowth = row.monthlyGrowthPct;
        let volumeMult = 1;
        let priceMult = 1;

        if (row.category === 'revenue') {
          volumeMult = 1 + scenarioOverrides.salesVolumeDelta / 100;
          priceMult = 1 + scenarioOverrides.sellingPriceDelta / 100;
          effectiveMonthlyGrowth += scenarioOverrides.revenueGrowthDelta / 12;
        } else if (row.targetLine === 'salariesWages') {
          effectiveMonthlyGrowth += scenarioOverrides.payrollGrowthDelta / 12;
        } else if (row.category === 'opex') {
          effectiveMonthlyGrowth += scenarioOverrides.opexGrowthDelta / 12;
        }

        const compounded =
          row.volume *
          volumeMult *
          row.unitValue *
          priceMult *
          Math.pow(1 + effectiveMonthlyGrowth / 100, i);

        const key = row.targetLine;
        const currentVal = typeof rec[key] === 'number' ? (rec[key] as number) : 0;
        (rec[key] as number) = currentVal + Math.max(0, compounded);
      }

      // Apply scenario COGS delta if COGS was built bottom-up
      if (scenarioOverrides.cogsPercentDelta !== 0) {
        const totalRev =
          rec.productRevenue + rec.serviceRevenue + rec.subscriptionRevenue + rec.otherRevenue;
        const deltaCost = totalRev * (scenarioOverrides.cogsPercentDelta / 100);
        rec.productionCosts = Math.max(0, rec.productionCosts + deltaCost);
      }

      rawForecastRecords.push(rec);
    }
  } else if (method === 'historical_trend') {
    if (historicalSeries.length < 2) {
      warnings.push(
        'Historical Trend requires at least 2 historical periods. Falling back to 0% baseline growth.'
      );
    }

    let monthlyGrowthPct = 0;
    const ht = cfg.historicalTrend;

    if (ht.overrideGrowthRate !== null && ht.overrideGrowthRate !== undefined) {
      monthlyGrowthPct = (Math.pow(1 + ht.overrideGrowthRate / 100, 1 / 12) - 1) * 100;
    } else if (historicalSeries.length >= 2) {
      if (ht.basis === 'mom') {
        const last = historicalSeries[historicalSeries.length - 1].totalRevenue;
        const prev = historicalSeries[historicalSeries.length - 2].totalRevenue;
        monthlyGrowthPct = calculateGrowthRate(last, prev) ?? 0;
      } else if (ht.basis === 'yoy' && historicalSeries.length >= 13) {
        const last = historicalSeries[historicalSeries.length - 1].totalRevenue;
        const prevYr = historicalSeries[historicalSeries.length - 13].totalRevenue;
        const yoy = calculateGrowthRate(last, prevYr) ?? 0;
        monthlyGrowthPct = (Math.pow(1 + yoy / 100, 1 / 12) - 1) * 100;
      } else {
        // Average historical monthly growth
        const rates: number[] = [];
        for (let k = 1; k < historicalSeries.length; k++) {
          const g = calculateGrowthRate(
            historicalSeries[k].totalRevenue,
            historicalSeries[k - 1].totalRevenue
          );
          if (g !== null) rates.push(g);
        }
        monthlyGrowthPct =
          rates.length > 0 ? rates.reduce((a, b) => a + b, 0) / rates.length : 0;
      }
    }

    // Add scenario delta
    const effectiveMonthlyMult =
      (1 + monthlyGrowthPct / 100) * annualPctToMonthlyMultiplier(scenarioOverrides.revenueGrowthDelta);

    const baseRev = lastHist ? lastHist.totalRevenue : 0;
    for (let i = 0; i < horizonMonths; i++) {
      const { year, month } = getYearMonth(i);
      const rev = Math.max(0, baseRev * Math.pow(effectiveMonthlyMult, i + 1));
      const rec = makeEmptyForecastPeriod(year, month, {
        ...splitRevenueComponents(rev, lastHist),
        ...distributeCostsByRevenueOrGrowth(rev, i, lastHist, effAssumptions),
      });
      rawForecastRecords.push(rec);
    }
  } else if (method === 'driver_based') {
    const drivers = cfg.driverBased.drivers;
    if (drivers.length === 0) {
      warnings.push('No operational drivers configured in Driver-Based Forecasting.');
    }

    for (let i = 0; i < horizonMonths; i++) {
      const { year, month } = getYearMonth(i);
      const rec = makeEmptyForecastPeriod(year, month);

      // First pass: non-pct-of-revenue drivers
      for (const drv of drivers) {
        if (drv.driverType === 'pct_of_revenue') continue;
        let growthAdj = drv.annualGrowthPct;
        let baseMult = 1;
        if (drv.driverType === 'volume_x_price') {
          growthAdj += scenarioOverrides.revenueGrowthDelta;
          baseMult =
            (1 + scenarioOverrides.salesVolumeDelta / 100) *
            (1 + scenarioOverrides.sellingPriceDelta / 100);
        } else if (drv.driverType === 'headcount_x_salary') {
          growthAdj += scenarioOverrides.payrollGrowthDelta;
        } else if (drv.driverType === 'contractual_escalation') {
          growthAdj += scenarioOverrides.inflationDelta;
        } else {
          growthAdj += scenarioOverrides.opexGrowthDelta;
        }

        const mult = Math.pow(annualPctToMonthlyMultiplier(growthAdj), i);
        const val = Math.max(0, drv.baseDriverValue * drv.rateOrMultiplier * baseMult * mult);
        const existing = typeof rec[drv.targetLine] === 'number' ? (rec[drv.targetLine] as number) : 0;
        (rec[drv.targetLine] as number) = existing + val;
      }

      const rev =
        rec.productRevenue + rec.serviceRevenue + rec.subscriptionRevenue + rec.otherRevenue;

      // Second pass: % of revenue drivers
      for (const drv of drivers) {
        if (drv.driverType !== 'pct_of_revenue') continue;
        let pct = drv.rateOrMultiplier;
        if (drv.targetLine === 'marketingExpenses') {
          pct = Math.max(0, pct + scenarioOverrides.marketingGrowthDelta * 0.25);
        } else if (
          drv.targetLine === 'directLabor' ||
          drv.targetLine === 'rawMaterials' ||
          drv.targetLine === 'productionCosts'
        ) {
          pct = Math.max(0, pct + scenarioOverrides.cogsPercentDelta);
        }
        const val = Math.max(0, rev * (pct / 100));
        const existing = typeof rec[drv.targetLine] === 'number' ? (rec[drv.targetLine] as number) : 0;
        (rec[drv.targetLine] as number) = existing + val;
      }

      rawForecastRecords.push(rec);
    }
  } else if (method === 'percent_of_revenue') {
    const por = cfg.percentOfRevenue;
    const baseRev = lastHist ? lastHist.totalRevenue : cfg.topDown.totalRevenueTarget / 12;
    if (baseRev <= 0) {
      warnings.push('No baseline revenue found in historical data or Top-Down target.');
    }

    const monthlyMult = annualPctToMonthlyMultiplier(
      por.projectedAnnualRevenueGrowth + scenarioOverrides.revenueGrowthDelta
    );

    for (let i = 0; i < horizonMonths; i++) {
      const { year, month } = getYearMonth(i);
      const rev = Math.max(0, baseRev * Math.pow(monthlyMult, i + 1));
      const cogsRatio = Math.max(0, por.ratios.cogsPct + scenarioOverrides.cogsPercentDelta) / 100;
      const opexScale = 1 + scenarioOverrides.opexGrowthDelta / 100;
      const mktRatio = Math.max(0, (por.ratios.marketingPct / 100) * (1 + scenarioOverrides.marketingGrowthDelta / 100));
      const salRatio = Math.max(0, (por.ratios.salariesPct / 100) * (1 + scenarioOverrides.payrollGrowthDelta / 100));

      const totalCogs = rev * cogsRatio;
      const rec = makeEmptyForecastPeriod(year, month, {
        ...splitRevenueComponents(rev, lastHist),
        directLabor: totalCogs * 0.35,
        rawMaterials: totalCogs * 0.4,
        productionCosts: totalCogs * 0.15,
        otherDirectCosts: totalCogs * 0.1,
        salariesWages: rev * salRatio,
        marketingExpenses: rev * mktRatio,
        rent: rev * (por.ratios.rentPct / 100),
        utilities: rev * (por.ratios.utilitiesPct / 100) * opexScale,
        administrativeExpenses: rev * (por.ratios.adminPct / 100) * opexScale,
        researchAndDevelopment: rev * (por.ratios.rndPct / 100) * opexScale,
        technologyExpenses: rev * (por.ratios.techPct / 100) * opexScale,
        otherOperatingExpenses: rev * (por.ratios.otherOpexPct / 100) * opexScale,
        interestExpense: lastHist ? lastHist.interestExpense : 0,
      });
      rawForecastRecords.push(rec);
    }
  } else if (method === 'moving_average') {
    const k =
      cfg.movingAverage.window === 'custom'
        ? Math.max(1, Math.round(cfg.movingAverage.customWindow))
        : cfg.movingAverage.window;

    if (historicalSeries.length === 0) {
      warnings.push('Moving Average requires historical financial data.');
    } else if (historicalSeries.length < k) {
      warnings.push(
        `Historical dataset has ${historicalSeries.length} periods, fewer than the ${k}-month moving average window. Averaging available periods.`
      );
    }

    const revBuffer = historicalSeries.map((s) => s.totalRevenue);
    for (let i = 0; i < horizonMonths; i++) {
      const { year, month } = getYearMonth(i);
      const slice = revBuffer.slice(-k);
      const avgRev =
        slice.length > 0 ? slice.reduce((a, b) => a + b, 0) / slice.length : 0;
      const adjustedRev =
        avgRev * (1 + scenarioOverrides.revenueGrowthDelta / 100 / 12);
      revBuffer.push(adjustedRev);

      const rec = makeEmptyForecastPeriod(year, month, {
        ...splitRevenueComponents(adjustedRev, lastHist),
        ...distributeCostsByRevenueOrGrowth(adjustedRev, i, lastHist, effAssumptions),
      });
      rawForecastRecords.push(rec);
    }
  } else if (method === 'exponential_smoothing') {
    const alpha = Math.max(0.05, Math.min(0.95, cfg.exponentialSmoothing.alpha));
    if (historicalSeries.length === 0) {
      warnings.push('Exponential Smoothing requires historical financial data.');
    }

    let level = historicalSeries[0]?.totalRevenue ?? 0;
    const fittedHistorical: Array<{ period: string; actual: number; smoothed: number }> = [];
    let sqErr = 0;
    let absPctErr = 0;
    let pctCount = 0;

    for (let i = 0; i < historicalSeries.length; i++) {
      const actual = historicalSeries[i].totalRevenue;
      const forecastForPeriod = level;
      if (i > 0) {
        const err = actual - forecastForPeriod;
        sqErr += err * err;
        if (actual !== 0) {
          absPctErr += Math.abs(err / actual) * 100;
          pctCount++;
        }
      }
      level = alpha * actual + (1 - alpha) * level;
      fittedHistorical.push({
        period: historicalSeries[i].period,
        actual,
        smoothed: level,
      });
    }

    const nErr = Math.max(1, historicalSeries.length - 1);
    smoothingStats = {
      alpha,
      mse: sqErr / nErr,
      mape: pctCount > 0 ? absPctErr / pctCount : 0,
      fittedHistorical,
    };

    for (let i = 0; i < horizonMonths; i++) {
      const { year, month } = getYearMonth(i);
      // Single exponential smoothing projects flat level adjusted for optional scenario sensitivity
      const rev = Math.max(
        0,
        level * Math.pow(annualPctToMonthlyMultiplier(scenarioOverrides.revenueGrowthDelta), i + 1)
      );
      const rec = makeEmptyForecastPeriod(year, month, {
        ...splitRevenueComponents(rev, lastHist),
        ...distributeCostsByRevenueOrGrowth(rev, i, lastHist, effAssumptions),
      });
      rawForecastRecords.push(rec);
    }
  } else if (method === 'linear_regression') {
    regressionStats = computeLinearRegression(historicalSeries);
    if (historicalSeries.length < 3) {
      warnings.push('Linear regression reliability is limited with fewer than 3 periods.');
    }

    const nHist = historicalSeries.length;
    for (let i = 0; i < horizonMonths; i++) {
      const { year, month } = getYearMonth(i);
      const x = nHist + i + 1;
      const rawRev = Math.max(0, regressionStats.slope * x + regressionStats.intercept);
      const rev =
        rawRev * Math.pow(annualPctToMonthlyMultiplier(scenarioOverrides.revenueGrowthDelta), i + 1);
      const rec = makeEmptyForecastPeriod(year, month, {
        ...splitRevenueComponents(rev, lastHist),
        ...distributeCostsByRevenueOrGrowth(rev, i, lastHist, effAssumptions),
      });
      rawForecastRecords.push(rec);
    }
  } else if (method === 'seasonal') {
    seasonalStats = computeSeasonalIndices(historicalSeries);
    if (historicalSeries.length < 12) {
      warnings.push(
        'Seasonal Forecasting works best with at least 12 months of history. Missing months default to index 1.00.'
      );
    }

    const indices = cfg.seasonal.useCalculatedIndices
      ? seasonalStats.monthlyIndices
      : cfg.seasonal.customMonthlyIndices;

    const avgHistRev =
      historicalSeries.length > 0
        ? historicalSeries.reduce((a, b) => a + b.totalRevenue, 0) / historicalSeries.length
        : 0;

    const annualGrowth =
      cfg.seasonal.baseAnnualGrowth + scenarioOverrides.revenueGrowthDelta;
    const monthlyTrendMult = annualPctToMonthlyMultiplier(annualGrowth);

    for (let i = 0; i < horizonMonths; i++) {
      const { year, month } = getYearMonth(i);
      const idx = indices[(month - 1) % 12] ?? 1;
      const deseasonalizedTrend = avgHistRev * Math.pow(monthlyTrendMult, i + 1);
      const rev = Math.max(0, deseasonalizedTrend * idx);
      const rec = makeEmptyForecastPeriod(year, month, {
        ...splitRevenueComponents(rev, lastHist),
        ...distributeCostsByRevenueOrGrowth(rev, i, lastHist, effAssumptions),
      });
      rawForecastRecords.push(rec);
    }
  } else if (method === 'run_rate') {
    if (historicalSeries.length === 0) {
      warnings.push('Run-Rate Forecasting requires at least 1 historical or actual period.');
    }

    let monthlyRunRate = 0;
    let basisLabel = 'Latest Month';
    if (historicalSeries.length > 0) {
      if (cfg.runRate.basis === 'latest_month') {
        monthlyRunRate = historicalSeries[historicalSeries.length - 1].totalRevenue;
        basisLabel = `Latest Month (${historicalSeries[historicalSeries.length - 1].period})`;
      } else if (cfg.runRate.basis === 'latest_quarter') {
        const last3 = historicalSeries.slice(-3);
        monthlyRunRate = last3.reduce((a, b) => a + b.totalRevenue, 0) / last3.length;
        basisLabel = `Latest Quarter Average (${last3.length} mos)`;
      } else {
        const last3 = historicalSeries.slice(-3);
        monthlyRunRate = last3.reduce((a, b) => a + b.totalRevenue, 0) / last3.length;
        basisLabel = `Trailing 3-Month Average`;
      }
    }

    const adjMult = annualPctToMonthlyMultiplier(
      cfg.runRate.annualizedGrowthAdjustment + scenarioOverrides.revenueGrowthDelta
    );

    runRateStats = {
      monthlyRunRate,
      quarterlyRunRate: monthlyRunRate * 3,
      annualizedRunRate: monthlyRunRate * 12,
      basisLabel,
    };

    for (let i = 0; i < horizonMonths; i++) {
      const { year, month } = getYearMonth(i);
      const rev = Math.max(0, monthlyRunRate * Math.pow(adjMult, i));
      const rec = makeEmptyForecastPeriod(year, month, {
        ...splitRevenueComponents(rev, lastHist),
        ...distributeCostsByRevenueOrGrowth(rev, i, lastHist, effAssumptions),
      });
      rawForecastRecords.push(rec);
    }
  }

  const enrichedRecords = deriveWorkingCapitalAndCapex(
    rawForecastRecords,
    effAssumptions,
    cfg,
    lastHist
  );

  const forecastSeries = computeStatementSeries(
    enrichedRecords,
    effAssumptions,
    lastHist ? lastHist.endingCashBalance : cfg.workingCapitalAndCapex.beginningCashBalance
  );

  const totalAnnualRev = forecastSeries
    .slice(0, 12)
    .reduce((acc, p) => acc + p.totalRevenue, 0);

  const departmentBreakdown = project.departments.map((d) => {
    const sharePct = cfg.topDown.departmentAllocations[d.id] ?? 100 / Math.max(1, project.departments.length);
    return {
      departmentId: d.id,
      departmentName: d.name,
      sharePct,
      allocatedRevenue: totalAnnualRev * (sharePct / 100),
    };
  });

  return {
    method,
    horizonMonths,
    historicalSeries,
    forecastSeries,
    departmentBreakdown,
    warnings,
    regressionStats,
    smoothingStats,
    seasonalStats,
    runRateStats,
  };
}

export function aggregateSeriesByPeriodType(
  series: ComputedStatementPeriod[],
  periodType: ForecastPeriodType,
  origin: 'historical' | 'forecast'
): AggregatedForecastRow[] {
  if (series.length === 0) return [];

  if (periodType === 'monthly' || periodType === 'rolling') {
    return series.map((p, idx) => ({
      label: p.period,
      subLabel: `Q${p.quarter} ${p.year}`,
      origin,
      totalRevenue: p.totalRevenue,
      totalCogs: p.totalCogs,
      grossProfit: p.grossProfit,
      grossProfitMargin: p.grossProfitMargin,
      totalOperatingExpenses: p.totalOperatingExpenses,
      ebitda: p.ebitda,
      ebit: p.ebit,
      netIncome: p.netIncome,
      operatingCashFlow: p.operatingCashFlowComputed,
      endingCashBalance: p.endingCashBalance,
      workingCapital: p.workingCapital,
      growthPct:
        idx > 0 ? calculateGrowthRate(p.totalRevenue, series[idx - 1].totalRevenue) : null,
    }));
  }

  const groups = new Map<string, ComputedStatementPeriod[]>();
  for (const p of series) {
    const key =
      periodType === 'quarterly' ? `${p.year}-Q${p.quarter}` : `FY ${p.year}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(p);
  }

  const entries = Array.from(groups.entries());
  return entries.map(([key, items], idx) => {
    const totalRevenue = items.reduce((a, b) => a + b.totalRevenue, 0);
    const totalCogs = items.reduce((a, b) => a + b.totalCogs, 0);
    const grossProfit = totalRevenue - totalCogs;
    const totalOperatingExpenses = items.reduce((a, b) => a + b.totalOperatingExpenses, 0);
    const ebitda = items.reduce((a, b) => a + b.ebitda, 0);
    const ebit = items.reduce((a, b) => a + b.ebit, 0);
    const netIncome = items.reduce((a, b) => a + b.netIncome, 0);
    const operatingCashFlow = items.reduce((a, b) => a + b.operatingCashFlowComputed, 0);
    const lastItem = items[items.length - 1];
    const prevGroupRev =
      idx > 0
        ? entries[idx - 1][1].reduce((a, b) => a + b.totalRevenue, 0)
        : null;

    return {
      label: key,
      subLabel: `${items.length} mo${items.length > 1 ? 's' : ''}`,
      origin,
      totalRevenue,
      totalCogs,
      grossProfit,
      grossProfitMargin: totalRevenue !== 0 ? (grossProfit / totalRevenue) * 100 : 0,
      totalOperatingExpenses,
      ebitda,
      ebit,
      netIncome,
      operatingCashFlow,
      endingCashBalance: lastItem.endingCashBalance,
      workingCapital: lastItem.workingCapital,
      growthPct:
        prevGroupRev !== null ? calculateGrowthRate(totalRevenue, prevGroupRev) : null,
    };
  });
}

export function compareForecastMethods(
  project: FpaProject,
  methods: ForecastMethodId[],
  scenarioOverrides: ScenarioOverrides = ZERO_SCENARIO
): Array<{
  method: ForecastMethodId;
  year1Revenue: number;
  year1Cogs: number;
  year1Opex: number;
  year1Ebitda: number;
  year1NetIncome: number;
  endingCash: number;
  warningsCount: number;
}> {
  return methods.map((m) => {
    const out = runForecastEngine(project, m, scenarioOverrides);
    const yr1 = out.forecastSeries.slice(0, 12);
    return {
      method: m,
      year1Revenue: yr1.reduce((a, b) => a + b.totalRevenue, 0),
      year1Cogs: yr1.reduce((a, b) => a + b.totalCogs, 0),
      year1Opex: yr1.reduce((a, b) => a + b.totalOperatingExpenses, 0),
      year1Ebitda: yr1.reduce((a, b) => a + b.ebitda, 0),
      year1NetIncome: yr1.reduce((a, b) => a + b.netIncome, 0),
      endingCash: yr1.length > 0 ? yr1[yr1.length - 1].endingCashBalance : 0,
      warningsCount: out.warnings.length,
    };
  });
}
