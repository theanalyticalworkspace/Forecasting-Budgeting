import {
  CurrencyCode,
  Department,
  FpaProject,
  PeriodFinancialRecord,
} from '../types/fpa';
import { uid } from '../utils/formatters';

export function createBlankProject(params: {
  name: string;
  companyName: string;
  industry: string;
  financialYear: number;
  currency: CurrencyCode;
  decimalPrecision?: 0 | 2;
}): FpaProject {
  const now = new Date().toISOString();
  const departments: Department[] = [
    { id: 'dept_sales', name: 'Sales & Commercial', code: 'SLS', headcount: 0 },
    { id: 'dept_ops', name: 'Operations & Production', code: 'OPS', headcount: 0 },
    { id: 'dept_mkt', name: 'Marketing', code: 'MKT', headcount: 0 },
    { id: 'dept_rd', name: 'Research & Development', code: 'RND', headcount: 0 },
    { id: 'dept_ga', name: 'General & Administrative', code: 'GNA', headcount: 0 },
  ];

  return {
    id: uid('proj'),
    name: params.name,
    companyName: params.companyName,
    industry: params.industry,
    financialYear: params.financialYear,
    currency: params.currency,
    decimalPrecision: params.decimalPrecision ?? 0,
    status: 'active',
    createdAt: now,
    updatedAt: now,
    departments,
    costCenters: departments.map((d) => ({
      id: `cc_${d.code.toLowerCase()}`,
      code: `CC-${d.code}`,
      name: `${d.name} Cost Center`,
      costClassification: d.code === 'OPS' ? 'direct' : 'indirect',
      departmentId: d.id,
      allocationMethod: 'direct_assign',
    })),
    historicalData: [],
    actualData: [],
    assumptions: {
      revenueGrowthRate: 0,
      salesVolumeGrowth: 0,
      sellingPriceChange: 0,
      inflationRate: 0,
      salaryGrowthRate: 0,
      cogsPercent: 0,
      opexGrowthRate: 0,
      marketingGrowthRate: 0,
      interestRate: 0,
      taxRate: 0,
      depreciationRate: 0,
      dsoDays: 30,
      dpoDays: 30,
      dioDays: 30,
      customAssumptions: [],
    },
    forecastConfig: {
      activeMethod: 'top_down',
      periodType: 'monthly',
      rollingHorizonMonths: 12,
      topDown: {
        totalRevenueTarget: 0,
        expectedAnnualGrowth: 0,
        departmentAllocations: {
          dept_sales: 50,
          dept_ops: 25,
          dept_mkt: 15,
          dept_rd: 5,
          dept_ga: 5,
        },
        distributionMode: 'even',
        monthlyWeights: new Array(12).fill(1),
      },
      bottomUp: { rows: [] },
      historicalTrend: {
        basis: 'avg_historical',
        applyTo: 'revenue_and_costs',
        overrideGrowthRate: null,
      },
      driverBased: { drivers: [] },
      percentOfRevenue: {
        projectedAnnualRevenueGrowth: 0,
        ratios: {
          cogsPct: 0,
          salariesPct: 0,
          marketingPct: 0,
          rentPct: 0,
          utilitiesPct: 0,
          adminPct: 0,
          rndPct: 0,
          techPct: 0,
          otherOpexPct: 0,
        },
      },
      movingAverage: { window: 3, customWindow: 4 },
      exponentialSmoothing: { alpha: 0.35 },
      linearRegression: { horizonMonths: 12 },
      seasonal: {
        baseAnnualGrowth: 0,
        useCalculatedIndices: true,
        customMonthlyIndices: new Array(12).fill(1),
      },
      runRate: {
        basis: 'latest_month',
        annualizedGrowthAdjustment: 0,
      },
      workingCapitalAndCapex: {
        beginningCashBalance: 0,
        capitalInvestments: 0,
        equipmentPurchases: 0,
        assetAcquisitions: 0,
        grossFixedAssetsOpening: 0,
      },
    },
    budgetConfig: {
      activeMethod: 'top_down',
      totalAvailableBudget: 0,
      isStaticLocked: false,
      spendingThresholds: { approachingPercent: 85, overPercent: 100 },
      lines: [],
      revisions: [],
      incremental: { defaultPctAdjustment: 0, fixedAdjustment: 0 },
      zbbItems: [],
      abbItems: [],
      flexibleActivityLevelPct: 100,
      rollingMonthsExtended: 12,
      departmentTargets: {
        dept_sales: 0,
        dept_ops: 0,
        dept_mkt: 0,
        dept_rd: 0,
        dept_ga: 0,
      },
      departmentRequests: [],
    },
    scenarios: [
      {
        id: 'scen_base',
        name: 'Base Case',
        type: 'base',
        description: 'Baseline operational plan using project assumptions.',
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
      },
      {
        id: 'scen_best',
        name: 'Best Case',
        type: 'best',
        description: 'Favorable demand expansion and margin efficiency.',
        overrides: {
          revenueGrowthDelta: 8,
          salesVolumeDelta: 6,
          sellingPriceDelta: 2,
          cogsPercentDelta: -2,
          payrollGrowthDelta: 1,
          marketingGrowthDelta: 3,
          inflationDelta: -0.5,
          opexGrowthDelta: -1,
          interestRateDelta: -0.5,
          customDriverDeltas: {},
        },
      },
      {
        id: 'scen_worst',
        name: 'Worst Case',
        type: 'worst',
        description: 'Demand contraction with cost inflation pressure.',
        overrides: {
          revenueGrowthDelta: -8,
          salesVolumeDelta: -7,
          sellingPriceDelta: -1,
          cogsPercentDelta: 3,
          payrollGrowthDelta: 2,
          marketingGrowthDelta: -2,
          inflationDelta: 2,
          opexGrowthDelta: 2.5,
          interestRateDelta: 1.5,
          customDriverDeltas: {},
        },
      },
    ],
    activeScenarioId: 'scen_base',
    varianceConfig: {
      comparisonMode: 'budget_vs_actual',
      interpretationRules: {},
    },
    activityLog: [
      {
        id: uid('act'),
        timestamp: now,
        workspace: 'projects',
        action: 'Project Created',
        details: `Initialized empty FP&A workspace "${params.name}" for FY ${params.financialYear}.`,
      },
    ],
    reportsHistory: [],
  };
}

export function createSampleCaseStudyProject(): FpaProject {
  const now = new Date().toISOString();
  const base = createBlankProject({
    name: 'Sample Case Study — Meridian Precision Corp (FY 2026)',
    companyName: 'Meridian Precision Corp',
    industry: 'B2B Industrial Software & Hardware',
    financialYear: 2026,
    currency: 'USD',
    decimalPrecision: 0,
  });

  // 24 months of realistic historical data (2024-01 through 2025-12) with seasonality
  const seasonalCurve = [0.88, 0.9, 0.96, 0.98, 1.01, 1.04, 0.97, 0.95, 1.03, 1.07, 1.1, 1.11];
  const historicalData: PeriodFinancialRecord[] = [];
  let runningCash = 420000;

  for (let i = 0; i < 24; i++) {
    const year = i < 12 ? 2024 : 2025;
    const month = (i % 12) + 1;
    const growthFactor = Math.pow(1.011, i); // ~14% annualized growth
    const seas = seasonalCurve[month - 1];

    const productRevenue = Math.round(92000 * growthFactor * seas);
    const serviceRevenue = Math.round(38000 * growthFactor * (0.95 + 0.05 * seas));
    const subscriptionRevenue = Math.round(45000 * Math.pow(1.015, i));
    const otherRevenue = Math.round(4500 * growthFactor);
    const totalRev = productRevenue + serviceRevenue + subscriptionRevenue + otherRevenue;

    const directLabor = Math.round(totalRev * 0.14);
    const rawMaterials = Math.round(totalRev * 0.17);
    const productionCosts = Math.round(totalRev * 0.06);
    const otherDirectCosts = Math.round(totalRev * 0.03);

    const salariesWages = Math.round(42000 * Math.pow(1.005, i));
    const marketingExpenses = Math.round(totalRev * 0.085);
    const rent = year === 2024 ? 9500 : 10000;
    const utilities = Math.round(2400 * seas);
    const administrativeExpenses = Math.round(7800 * Math.pow(1.003, i));
    const researchAndDevelopment = Math.round(12500 * Math.pow(1.006, i));
    const technologyExpenses = Math.round(5400 * Math.pow(1.005, i));
    const depreciationAndAmortization = 4200;
    const otherOperatingExpenses = 3100;
    const interestExpense = 1400;
    const capex = month % 3 === 0 ? 15000 : 3000;

    const totalCogs = directLabor + rawMaterials + productionCosts + otherDirectCosts;
    const totalOpex =
      salariesWages +
      marketingExpenses +
      rent +
      utilities +
      administrativeExpenses +
      researchAndDevelopment +
      technologyExpenses +
      depreciationAndAmortization +
      otherOperatingExpenses;
    const pbt = totalRev - totalCogs - totalOpex - interestExpense;
    const taxExpense = pbt > 0 ? Math.round(pbt * 0.21) : 0;
    const ni = pbt - taxExpense;
    const ocf = ni + depreciationAndAmortization - 1200;
    const icf = -capex;
    const fcf = -2000;

    historicalData.push({
      period: `${year}-${String(month).padStart(2, '0')}`,
      year,
      month,
      quarter: Math.ceil(month / 3),
      dataOrigin: 'historical',
      productRevenue,
      serviceRevenue,
      subscriptionRevenue,
      otherRevenue,
      directLabor,
      rawMaterials,
      productionCosts,
      otherDirectCosts,
      salariesWages,
      marketingExpenses,
      rent,
      utilities,
      administrativeExpenses,
      researchAndDevelopment,
      technologyExpenses,
      depreciationAndAmortization,
      otherOperatingExpenses,
      interestExpense,
      taxExpense,
      operatingCashFlow: ocf,
      investingCashFlow: icf,
      financingCashFlow: fcf,
      beginningCashBalance: i === 0 ? runningCash : undefined,
      capex,
      accountsReceivable: Math.round((totalRev * 12 * 38) / 365),
      accountsPayable: Math.round((totalCogs * 12 * 32) / 365),
      inventory: Math.round((totalCogs * 12 * 28) / 365),
      unitsSold: Math.round(460 * growthFactor * seas),
      customers: Math.round(185 + i * 5),
      headcount: Math.round(28 + Math.floor(i / 4)),
    });
    runningCash += ocf + icf + fcf;
  }

  // 6 months of FY 2026 Actuals (Jan - Jun 2026) for Actual vs Budget / Variance testing
  const actualData: PeriodFinancialRecord[] = [];
  for (let m = 1; m <= 6; m++) {
    const seas = seasonalCurve[m - 1];
    const varianceJitter = m % 2 === 0 ? 1.03 : 0.98;
    const productRevenue = Math.round(121000 * seas * varianceJitter);
    const serviceRevenue = Math.round(49500 * seas);
    const subscriptionRevenue = Math.round(64500 * Math.pow(1.015, m));
    const otherRevenue = 5800;
    const totalRev = productRevenue + serviceRevenue + subscriptionRevenue + otherRevenue;

    const directLabor = Math.round(totalRev * 0.142);
    const rawMaterials = Math.round(totalRev * 0.175);
    const productionCosts = Math.round(totalRev * 0.062);
    const otherDirectCosts = Math.round(totalRev * 0.031);
    const totalCogs = directLabor + rawMaterials + productionCosts + otherDirectCosts;

    actualData.push({
      period: `2026-${String(m).padStart(2, '0')}`,
      year: 2026,
      month: m,
      quarter: Math.ceil(m / 3),
      dataOrigin: 'actual',
      productRevenue,
      serviceRevenue,
      subscriptionRevenue,
      otherRevenue,
      directLabor,
      rawMaterials,
      productionCosts,
      otherDirectCosts,
      salariesWages: 48200 + m * 350,
      marketingExpenses: Math.round(totalRev * (m === 3 ? 0.11 : 0.088)),
      rent: 10500,
      utilities: Math.round(2650 * seas),
      administrativeExpenses: 8400,
      researchAndDevelopment: 14500,
      technologyExpenses: 6400,
      depreciationAndAmortization: 4600,
      otherOperatingExpenses: 3400,
      interestExpense: 1300,
      investingCashFlow: m === 3 || m === 6 ? -18000 : -3500,
      financingCashFlow: -2000,
      capex: m === 3 || m === 6 ? 18000 : 3500,
      accountsReceivable: Math.round((totalRev * 12 * 39) / 365),
      accountsPayable: Math.round((totalCogs * 12 * 31) / 365),
      inventory: Math.round((totalCogs * 12 * 27) / 365),
      unitsSold: Math.round(610 * seas * varianceJitter),
      customers: 305 + m * 6,
      headcount: 34 + Math.floor(m / 3),
    });
  }

  const splitEven = (annual: number): number[] => {
    const baseVal = Math.round((annual / 12) * 100) / 100;
    const arr = new Array(12).fill(baseVal);
    const diff = Math.round((annual - baseVal * 12) * 100) / 100;
    arr[11] = Math.round((arr[11] + diff) * 100) / 100;
    return arr;
  };

  return {
    ...base,
    departments: [
      { id: 'dept_sales', name: 'Sales & Commercial', code: 'SLS', headcount: 10 },
      { id: 'dept_ops', name: 'Operations & Production', code: 'OPS', headcount: 11 },
      { id: 'dept_mkt', name: 'Marketing', code: 'MKT', headcount: 4 },
      { id: 'dept_rd', name: 'Research & Development', code: 'RND', headcount: 6 },
      { id: 'dept_ga', name: 'General & Administrative', code: 'GNA', headcount: 4 },
    ],
    historicalData,
    actualData,
    assumptions: {
      revenueGrowthRate: 14,
      salesVolumeGrowth: 10,
      sellingPriceChange: 3.5,
      inflationRate: 3.0,
      salaryGrowthRate: 4.5,
      cogsPercent: 40,
      opexGrowthRate: 5.0,
      marketingGrowthRate: 8.0,
      interestRate: 4.5,
      taxRate: 21,
      depreciationRate: 12,
      dsoDays: 38,
      dpoDays: 32,
      dioDays: 28,
      customAssumptions: [
        {
          id: 'ca_churn',
          name: 'Annual Subscription Net Retention',
          description: 'Expected net dollar retention on recurring subscription contracts.',
          applicableItem: 'Subscription Revenue',
          unit: '%',
          periodScope: 'annual',
          value: 106,
        },
        {
          id: 'ca_benefits',
          name: 'Payroll Fringe Benefits Load',
          description: 'Employer taxes and health benefits as a percentage of base wages.',
          applicableItem: 'Salaries & Wages',
          unit: '%',
          periodScope: 'monthly',
          value: 18,
        },
      ],
    },
    forecastConfig: {
      activeMethod: 'driver_based',
      periodType: 'monthly',
      rollingHorizonMonths: 12,
      topDown: {
        totalRevenueTarget: 2950000,
        expectedAnnualGrowth: 14,
        departmentAllocations: {
          dept_sales: 52,
          dept_ops: 24,
          dept_mkt: 14,
          dept_rd: 6,
          dept_ga: 4,
        },
        distributionMode: 'seasonal_weights',
        monthlyWeights: seasonalCurve,
      },
      bottomUp: {
        rows: [
          {
            id: 'bu_1',
            name: 'Industrial Sensor Units',
            category: 'revenue',
            targetLine: 'productRevenue',
            volumeLabel: 'Units Sold / Mo',
            volume: 615,
            unitPriceOrCostLabel: 'Avg Selling Price',
            unitValue: 202,
            monthlyGrowthPct: 1.0,
          },
          {
            id: 'bu_2',
            name: 'Enterprise SaaS Subscriptions',
            category: 'revenue',
            targetLine: 'subscriptionRevenue',
            volumeLabel: 'Active Accounts',
            volume: 315,
            unitPriceOrCostLabel: 'Monthly ARPU',
            unitValue: 210,
            monthlyGrowthPct: 1.3,
          },
          {
            id: 'bu_3',
            name: 'Implementation & Calibration Services',
            category: 'revenue',
            targetLine: 'serviceRevenue',
            volumeLabel: 'Billable Projects / Mo',
            volume: 24,
            unitPriceOrCostLabel: 'Avg Fee',
            unitValue: 2050,
            monthlyGrowthPct: 0.7,
          },
          {
            id: 'bu_4',
            name: 'Direct Production Payroll',
            category: 'cogs',
            targetLine: 'directLabor',
            volumeLabel: 'Plant Technicians',
            volume: 11,
            unitPriceOrCostLabel: 'Monthly Loaded Cost',
            unitValue: 3250,
            monthlyGrowthPct: 0.35,
          },
          {
            id: 'bu_5',
            name: 'Raw Materials & Components',
            category: 'cogs',
            targetLine: 'rawMaterials',
            volumeLabel: 'Units Produced',
            volume: 615,
            unitPriceOrCostLabel: 'Material Cost / Unit',
            unitValue: 70,
            monthlyGrowthPct: 0.6,
          },
          {
            id: 'bu_6',
            name: 'Corporate & Commercial Payroll',
            category: 'opex',
            targetLine: 'salariesWages',
            volumeLabel: 'FTE Headcount',
            volume: 24,
            unitPriceOrCostLabel: 'Avg Monthly Salary',
            unitValue: 2020,
            monthlyGrowthPct: 0.4,
          },
        ],
      },
      historicalTrend: {
        basis: 'avg_historical',
        applyTo: 'revenue_and_costs',
        overrideGrowthRate: null,
      },
      driverBased: {
        drivers: [
          {
            id: 'drv_1',
            name: 'Core Product Unit Volume × Price',
            driverType: 'volume_x_price',
            targetLine: 'productRevenue',
            baseDriverValue: 620,
            rateOrMultiplier: 202,
            annualGrowthPct: 13,
            description: 'Monthly hardware shipments multiplied by unit selling price.',
          },
          {
            id: 'drv_2',
            name: 'Recurring Accounts × ARPU',
            driverType: 'volume_x_price',
            targetLine: 'subscriptionRevenue',
            baseDriverValue: 315,
            rateOrMultiplier: 210,
            annualGrowthPct: 18,
            description: 'Active SaaS subscribers multiplied by monthly ARPU.',
          },
          {
            id: 'drv_3',
            name: 'Advisory & Field Services',
            driverType: 'volume_x_price',
            targetLine: 'serviceRevenue',
            baseDriverValue: 25,
            rateOrMultiplier: 2020,
            annualGrowthPct: 10,
            description: 'Monthly service engagements multiplied by average contract value.',
          },
          {
            id: 'drv_4',
            name: 'COGS Direct Materials & Labor (% of Rev)',
            driverType: 'pct_of_revenue',
            targetLine: 'rawMaterials',
            baseDriverValue: 1,
            rateOrMultiplier: 23,
            annualGrowthPct: 0,
            description: 'Raw materials and components scaled at 23% of total revenue.',
          },
          {
            id: 'drv_5',
            name: 'Direct Labor (% of Rev)',
            driverType: 'pct_of_revenue',
            targetLine: 'directLabor',
            baseDriverValue: 1,
            rateOrMultiplier: 17,
            annualGrowthPct: 0,
            description: 'Manufacturing direct labor scaled at 17% of total revenue.',
          },
          {
            id: 'drv_6',
            name: 'Salaried Headcount × Avg Comp',
            driverType: 'headcount_x_salary',
            targetLine: 'salariesWages',
            baseDriverValue: 24,
            rateOrMultiplier: 2050,
            annualGrowthPct: 4.5,
            description: 'Salaried FTE headcount multiplied by loaded monthly compensation.',
          },
          {
            id: 'drv_7',
            name: 'Demand Generation (% of Rev)',
            driverType: 'pct_of_revenue',
            targetLine: 'marketingExpenses',
            baseDriverValue: 1,
            rateOrMultiplier: 8.5,
            annualGrowthPct: 0,
            description: 'Marketing budget allocated as 8.5% of projected monthly revenue.',
          },
          {
            id: 'drv_8',
            name: 'Facility Lease Contractual Escalation',
            driverType: 'contractual_escalation',
            targetLine: 'rent',
            baseDriverValue: 1,
            rateOrMultiplier: 10500,
            annualGrowthPct: 3.0,
            description: 'Headquarters & plant lease with 3% annual contractual escalation.',
          },
          {
            id: 'drv_9',
            name: 'R&D & Engineering Program',
            driverType: 'custom_multiplier',
            targetLine: 'researchAndDevelopment',
            baseDriverValue: 6,
            rateOrMultiplier: 2400,
            annualGrowthPct: 6.0,
            description: 'R&D program engineers × monthly lab/tooling allocation.',
          },
          {
            id: 'drv_10',
            name: 'Admin, Tech & Utilities Baseline',
            driverType: 'custom_multiplier',
            targetLine: 'administrativeExpenses',
            baseDriverValue: 1,
            rateOrMultiplier: 17500,
            annualGrowthPct: 4.0,
            description: 'Combined G&A, cloud infrastructure, and utilities baseline.',
          },
        ],
      },
      percentOfRevenue: {
        projectedAnnualRevenueGrowth: 14,
        ratios: {
          cogsPct: 40,
          salariesPct: 19,
          marketingPct: 8.5,
          rentPct: 4.2,
          utilitiesPct: 1.1,
          adminPct: 3.4,
          rndPct: 5.8,
          techPct: 2.5,
          otherOpexPct: 1.4,
        },
      },
      movingAverage: { window: 6, customWindow: 4 },
      exponentialSmoothing: { alpha: 0.35 },
      linearRegression: { horizonMonths: 12 },
      seasonal: {
        baseAnnualGrowth: 14,
        useCalculatedIndices: true,
        customMonthlyIndices: seasonalCurve,
      },
      runRate: {
        basis: 'last_3_months_avg',
        annualizedGrowthAdjustment: 10,
      },
      workingCapitalAndCapex: {
        beginningCashBalance: Math.round(runningCash),
        capitalInvestments: 48000,
        equipmentPurchases: 36000,
        assetAcquisitions: 12000,
        grossFixedAssetsOpening: 460000,
      },
    },
    budgetConfig: {
      activeMethod: 'top_down',
      totalAvailableBudget: 2450000,
      isStaticLocked: false,
      spendingThresholds: { approachingPercent: 85, overPercent: 100 },
      lines: [
        {
          id: 'bl_rev_prod',
          name: 'Product Revenue Target',
          budgetCategory: 'Revenue Budget',
          isRevenue: true,
          departmentId: 'dept_sales',
          costType: 'variable',
          fixedComponentRatio: 0,
          originalAnnualBudget: 1500000,
          revisedAnnualBudget: 1500000,
          monthlyAmounts: splitEven(1500000),
          linkedLineItem: 'productRevenue',
        },
        {
          id: 'bl_rev_sub',
          name: 'Subscription Revenue Target',
          budgetCategory: 'Revenue Budget',
          isRevenue: true,
          departmentId: 'dept_sales',
          costType: 'variable',
          fixedComponentRatio: 0,
          originalAnnualBudget: 820000,
          revisedAnnualBudget: 820000,
          monthlyAmounts: splitEven(820000),
          linkedLineItem: 'subscriptionRevenue',
        },
        {
          id: 'bl_rev_svc',
          name: 'Service Revenue Target',
          budgetCategory: 'Sales Budget',
          isRevenue: true,
          departmentId: 'dept_sales',
          costType: 'variable',
          fixedComponentRatio: 0,
          originalAnnualBudget: 620000,
          revisedAnnualBudget: 620000,
          monthlyAmounts: splitEven(620000),
          linkedLineItem: 'serviceRevenue',
        },
        {
          id: 'bl_prod_mat',
          name: 'Direct Materials & Production',
          budgetCategory: 'Production Budget',
          isRevenue: false,
          departmentId: 'dept_ops',
          costType: 'variable',
          fixedComponentRatio: 0.1,
          originalAnnualBudget: 740000,
          revisedAnnualBudget: 755000,
          monthlyAmounts: splitEven(755000),
          linkedLineItem: 'rawMaterials',
        },
        {
          id: 'bl_prod_dl',
          name: 'Direct Manufacturing Labor',
          budgetCategory: 'Production Budget',
          isRevenue: false,
          departmentId: 'dept_ops',
          costType: 'semi_variable',
          fixedComponentRatio: 0.4,
          originalAnnualBudget: 410000,
          revisedAnnualBudget: 410000,
          monthlyAmounts: splitEven(410000),
          linkedLineItem: 'directLabor',
        },
        {
          id: 'bl_payroll',
          name: 'Salaried Compensation & Benefits',
          budgetCategory: 'Payroll Budget',
          isRevenue: false,
          departmentId: 'dept_ga',
          costType: 'fixed',
          fixedComponentRatio: 1,
          originalAnnualBudget: 576000,
          revisedAnnualBudget: 590000,
          monthlyAmounts: splitEven(590000),
          linkedLineItem: 'salariesWages',
        },
        {
          id: 'bl_mkt',
          name: 'Demand Generation & Brand Campaigns',
          budgetCategory: 'Marketing Budget',
          isRevenue: false,
          departmentId: 'dept_mkt',
          costType: 'variable',
          fixedComponentRatio: 0.2,
          originalAnnualBudget: 250000,
          revisedAnnualBudget: 260000,
          monthlyAmounts: splitEven(260000),
          linkedLineItem: 'marketingExpenses',
        },
        {
          id: 'bl_rd',
          name: 'Product Engineering & R&D',
          budgetCategory: 'Research and Development Budget',
          isRevenue: false,
          departmentId: 'dept_rd',
          costType: 'fixed',
          fixedComponentRatio: 1,
          originalAnnualBudget: 174000,
          revisedAnnualBudget: 174000,
          monthlyAmounts: splitEven(174000),
          linkedLineItem: 'researchAndDevelopment',
        },
        {
          id: 'bl_admin',
          name: 'Facilities, Rent & Administration',
          budgetCategory: 'Administrative Budget',
          isRevenue: false,
          departmentId: 'dept_ga',
          costType: 'fixed',
          fixedComponentRatio: 1,
          originalAnnualBudget: 226000,
          revisedAnnualBudget: 226000,
          monthlyAmounts: splitEven(226000),
          linkedLineItem: 'rent',
        },
        {
          id: 'bl_tech',
          name: 'Cloud Infrastructure & Security',
          budgetCategory: 'Operating Expense Budget',
          isRevenue: false,
          departmentId: 'dept_rd',
          costType: 'semi_variable',
          fixedComponentRatio: 0.65,
          originalAnnualBudget: 76000,
          revisedAnnualBudget: 76000,
          monthlyAmounts: splitEven(76000),
          linkedLineItem: 'technologyExpenses',
        },
      ],
      revisions: [
        {
          id: 'rev_1',
          timestamp: now,
          author: 'FP&A Manager',
          reason: 'Adjusted raw material allowance for Q2 supplier indexation.',
          lineId: 'bl_prod_mat',
          lineName: 'Direct Materials & Production',
          previousAmount: 740000,
          newAmount: 755000,
        },
        {
          id: 'rev_2',
          timestamp: now,
          author: 'FP&A Manager',
          reason: 'Mid-year compensation adjustment for commercial hires.',
          lineId: 'bl_payroll',
          lineName: 'Salaried Compensation & Benefits',
          previousAmount: 576000,
          newAmount: 590000,
        },
      ],
      incremental: { defaultPctAdjustment: 4.0, fixedAdjustment: 0 },
      zbbItems: [
        {
          id: 'zbb_1',
          name: 'ERP Financial Reporting Module',
          category: 'Operating Expense Budget',
          departmentId: 'dept_ga',
          purpose: 'Automate monthly close consolidations and audit trail.',
          requestedAmount: 42000,
          priority: 'critical',
          necessityScore: 5,
          status: 'approved',
        },
        {
          id: 'zbb_2',
          name: 'Regional Trade Show Sponsorships',
          category: 'Marketing Budget',
          departmentId: 'dept_mkt',
          purpose: 'Enterprise pipeline generation in Midwest manufacturing.',
          requestedAmount: 65000,
          priority: 'high',
          necessityScore: 4,
          status: 'approved',
        },
        {
          id: 'zbb_3',
          name: 'Executive Offsite Retreat',
          category: 'Administrative Budget',
          departmentId: 'dept_ga',
          purpose: 'Annual leadership planning summit.',
          requestedAmount: 24000,
          priority: 'low',
          necessityScore: 2,
          status: 'rejected',
        },
      ],
      abbItems: [
        {
          id: 'abb_1',
          activityName: 'Customer Onboarding & Implementation',
          category: 'Operating Expense Budget',
          departmentId: 'dept_sales',
          driverLabel: 'New Enterprise Customers',
          activityVolume: 72,
          costPerUnit: 1450,
        },
        {
          id: 'abb_2',
          activityName: 'Hardware Production Batches',
          category: 'Production Budget',
          departmentId: 'dept_ops',
          driverLabel: 'Units Manufactured',
          activityVolume: 7400,
          costPerUnit: 98,
        },
        {
          id: 'abb_3',
          activityName: 'Employee Training & Certifications',
          category: 'Payroll Budget',
          departmentId: 'dept_ga',
          driverLabel: 'Total Headcount',
          activityVolume: 35,
          costPerUnit: 1800,
        },
      ],
      flexibleActivityLevelPct: 100,
      rollingMonthsExtended: 12,
      departmentTargets: {
        dept_ops: 1165000,
        dept_ga: 816000,
        dept_mkt: 260000,
        dept_rd: 250000,
        dept_sales: 0,
      },
      departmentRequests: [
        {
          id: 'dr_1',
          departmentId: 'dept_ops',
          category: 'Production Budget',
          requestedAmount: 1180000,
          justification: 'Supports 7,400 unit production schedule and direct labor.',
          approvedAmount: 1165000,
          status: 'approved',
        },
        {
          id: 'dr_2',
          departmentId: 'dept_mkt',
          category: 'Marketing Budget',
          requestedAmount: 280000,
          justification: 'Digital ABM & industrial trade exhibitions.',
          approvedAmount: 260000,
          status: 'adjusted',
        },
        {
          id: 'dr_3',
          departmentId: 'dept_rd',
          category: 'Research and Development Budget',
          requestedAmount: 250000,
          justification: 'Next-gen telemetry firmware & cloud infrastructure.',
          approvedAmount: 250000,
          status: 'approved',
        },
      ],
    },
    activityLog: [
      {
        id: uid('act'),
        timestamp: now,
        workspace: 'projects',
        action: 'Sample Case Study Loaded',
        details: 'Initialized Meridian Precision Corp with 24 months history & 6 months FY2026 actuals.',
      },
    ],
  };
}
