export type WorkspaceId =
  | 'dashboard'
  | 'forecasting'
  | 'budgeting'
  | 'scenarios'
  | 'variance'
  | 'reports'
  | 'data_manager'
  | 'projects'
  | 'settings';

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'AED' | 'SAR' | 'CAD' | 'AUD' | 'JPY';

export type ForecastMethodId =
  | 'top_down'
  | 'bottom_up'
  | 'historical_trend'
  | 'driver_based'
  | 'percent_of_revenue'
  | 'moving_average'
  | 'exponential_smoothing'
  | 'linear_regression'
  | 'seasonal'
  | 'run_rate';

export type ForecastPeriodType = 'monthly' | 'quarterly' | 'annual' | 'rolling';

export type BudgetMethodId =
  | 'incremental'
  | 'zero_based'
  | 'activity_based'
  | 'flexible'
  | 'static'
  | 'rolling'
  | 'top_down'
  | 'bottom_up';

export type VarianceComparisonMode =
  | 'budget_vs_actual'
  | 'forecast_vs_actual'
  | 'forecast_vs_budget'
  | 'original_vs_revised';

export type InterpretationRule = 'higher_favorable' | 'lower_favorable';

export interface Department {
  id: string;
  name: string;
  code: string;
  headcount: number;
  costCenterId?: string;
}

/**
 * Architectural readiness for future Cost Center Management module.
 */
export interface CostCenter {
  id: string;
  code: string;
  name: string;
  costClassification: 'direct' | 'indirect';
  departmentId: string;
  allocationMethod?: 'headcount' | 'revenue_share' | 'equal' | 'direct_assign';
}

/**
 * Architectural readiness for future AI Financial Intelligence module.
 */
export interface AiCommentaryPlaceholder {
  enabled: boolean;
  lastAnalyzedAt?: string;
  findings: Array<{
    type: 'calculated_fact' | 'potential_explanation' | 'recommendation';
    text: string;
  }>;
}

export interface PeriodFinancialRecord {
  period: string; // YYYY-MM e.g. '2025-01'
  year: number;
  month: number; // 1..12
  quarter: number; // 1..4
  dataOrigin: 'historical' | 'actual' | 'forecast' | 'budget';

  // Revenue items
  productRevenue: number;
  serviceRevenue: number;
  subscriptionRevenue: number;
  otherRevenue: number;

  // Cost of Goods Sold breakdown
  directLabor: number;
  rawMaterials: number;
  productionCosts: number;
  otherDirectCosts: number;

  // Operating Expenses breakdown
  salariesWages: number;
  marketingExpenses: number;
  rent: number;
  utilities: number;
  administrativeExpenses: number;
  researchAndDevelopment: number;
  technologyExpenses: number;
  depreciationAndAmortization: number;
  otherOperatingExpenses: number;

  // Non-operating
  interestExpense: number;
  taxExpense?: number; // If explicit in historical/actual; calculated in forecast if undefined

  // Cash Flow & CAPEX
  operatingCashFlow?: number;
  investingCashFlow: number;
  financingCashFlow: number;
  beginningCashBalance?: number;
  capex: number;

  // Working Capital balances
  accountsReceivable: number;
  accountsPayable: number;
  inventory: number;

  // Operational drivers
  unitsSold: number;
  customers: number;
  headcount: number;

  // Custom line items
  customItems?: Record<string, number>;
}

export interface ComputedStatementPeriod extends PeriodFinancialRecord {
  totalRevenue: number;
  totalCogs: number;
  grossProfit: number;
  grossProfitMargin: number; // %
  operatingExpensesExclDA: number;
  totalOperatingExpenses: number;
  ebitda: number;
  ebit: number;
  profitBeforeTax: number;
  computedTax: number;
  netIncome: number;
  netProfitMargin: number; // %
  operatingCashFlowComputed: number;
  netChangeInCash: number;
  endingCashBalance: number;
  workingCapital: number;
  dso: number;
  dpo: number;
  dio: number;
}

export interface CustomAssumption {
  id: string;
  name: string;
  description: string;
  applicableItem: string;
  unit: '%' | 'currency' | 'units' | 'days';
  periodScope: 'monthly' | 'quarterly' | 'annual';
  value: number;
}

export interface FinancialAssumptions {
  revenueGrowthRate: number; // Annual %
  salesVolumeGrowth: number; // Annual %
  sellingPriceChange: number; // Annual %
  inflationRate: number; // Annual %
  salaryGrowthRate: number; // Annual %
  cogsPercent: number; // % of Revenue
  opexGrowthRate: number; // Annual %
  marketingGrowthRate: number; // Annual %
  interestRate: number; // Annual % or monthly effective
  taxRate: number; // % of PBT
  depreciationRate: number; // Annual % of gross PPE / CAPEX
  dsoDays: number;
  dpoDays: number;
  dioDays: number;
  customAssumptions: CustomAssumption[];
}

export interface BottomUpRow {
  id: string;
  name: string;
  category: 'revenue' | 'cogs' | 'opex';
  targetLine: keyof PeriodFinancialRecord;
  volumeLabel: string;
  volume: number;
  unitPriceOrCostLabel: string;
  unitValue: number;
  monthlyGrowthPct: number;
}

export interface CustomDriverLink {
  id: string;
  name: string;
  driverType:
    | 'volume_x_price'
    | 'headcount_x_salary'
    | 'pct_of_revenue'
    | 'contractual_escalation'
    | 'custom_multiplier';
  targetLine: keyof PeriodFinancialRecord;
  baseDriverValue: number;
  rateOrMultiplier: number;
  annualGrowthPct: number;
  description: string;
}

export interface ForecastConfig {
  activeMethod: ForecastMethodId;
  periodType: ForecastPeriodType;
  rollingHorizonMonths: 12 | 18 | 24;

  topDown: {
    totalRevenueTarget: number;
    expectedAnnualGrowth: number;
    departmentAllocations: Record<string, number>; // % summing to 100
    distributionMode: 'even' | 'seasonal_weights' | 'quarterly_profile';
    monthlyWeights: number[]; // 12 weights
  };

  bottomUp: {
    rows: BottomUpRow[];
  };

  historicalTrend: {
    basis: 'avg_historical' | 'yoy' | 'mom';
    applyTo: 'revenue_and_costs' | 'revenue_only';
    overrideGrowthRate?: number | null;
  };

  driverBased: {
    drivers: CustomDriverLink[];
  };

  percentOfRevenue: {
    projectedAnnualRevenueGrowth: number;
    ratios: {
      cogsPct: number;
      salariesPct: number;
      marketingPct: number;
      rentPct: number;
      utilitiesPct: number;
      adminPct: number;
      rndPct: number;
      techPct: number;
      otherOpexPct: number;
    };
  };

  movingAverage: {
    window: 3 | 6 | 12 | 'custom';
    customWindow: number;
  };

  exponentialSmoothing: {
    alpha: number; // 0.05 .. 0.95
  };

  linearRegression: {
    horizonMonths: number;
  };

  seasonal: {
    baseAnnualGrowth: number;
    useCalculatedIndices: boolean;
    customMonthlyIndices: number[]; // 12 indices averaging 1.0
  };

  runRate: {
    basis: 'latest_month' | 'latest_quarter' | 'last_3_months_avg';
    annualizedGrowthAdjustment: number;
  };

  workingCapitalAndCapex: {
    beginningCashBalance: number;
    capitalInvestments: number;
    equipmentPurchases: number;
    assetAcquisitions: number;
    grossFixedAssetsOpening: number;
  };
}

export interface BudgetCategoryLine {
  id: string;
  name: string;
  budgetCategory:
    | 'Revenue Budget'
    | 'Sales Budget'
    | 'Marketing Budget'
    | 'Operating Expense Budget'
    | 'Payroll Budget'
    | 'Production Budget'
    | 'Cash Budget'
    | 'Capital Expenditure Budget'
    | 'Research and Development Budget'
    | 'Administrative Budget'
    | string;
  isCustomCategory?: boolean;
  isRevenue?: boolean;
  departmentId: string;
  costType: 'fixed' | 'variable' | 'semi_variable';
  fixedComponentRatio: number; // 1.0 for fixed, 0 for variable, 0..1 for semi-variable
  originalAnnualBudget: number;
  revisedAnnualBudget: number;
  monthlyAmounts: number[]; // length 12
  linkedLineItem?: keyof PeriodFinancialRecord;
}

export interface BudgetRevision {
  id: string;
  timestamp: string;
  author: string;
  reason: string;
  lineId: string;
  lineName: string;
  previousAmount: number;
  newAmount: number;
}

export interface ZbbRequestItem {
  id: string;
  name: string;
  category: string;
  departmentId: string;
  purpose: string;
  requestedAmount: number;
  priority: 'critical' | 'high' | 'medium' | 'low';
  necessityScore: number; // 1..5
  status: 'pending' | 'approved' | 'rejected';
}

export interface AbbActivityItem {
  id: string;
  activityName: string;
  category: string;
  departmentId: string;
  driverLabel: string;
  activityVolume: number;
  costPerUnit: number;
}

export interface DepartmentBudgetRequest {
  id: string;
  departmentId: string;
  category: string;
  requestedAmount: number;
  justification: string;
  approvedAmount: number;
  status: 'submitted' | 'approved' | 'adjusted';
}

export interface BudgetConfig {
  activeMethod: BudgetMethodId;
  totalAvailableBudget: number;
  isStaticLocked: boolean;
  spendingThresholds: {
    approachingPercent: number; // e.g., 85
    overPercent: number; // e.g., 100
  };
  lines: BudgetCategoryLine[];
  revisions: BudgetRevision[];
  incremental: {
    defaultPctAdjustment: number;
    fixedAdjustment: number;
  };
  zbbItems: ZbbRequestItem[];
  abbItems: AbbActivityItem[];
  flexibleActivityLevelPct: number; // e.g. 100
  rollingMonthsExtended: number;
  departmentTargets: Record<string, number>; // For Top-Down Budgeting
  departmentRequests: DepartmentBudgetRequest[]; // For Bottom-Up Budgeting
}

export interface ScenarioOverrides {
  revenueGrowthDelta: number; // percentage points
  salesVolumeDelta: number; // %
  sellingPriceDelta: number; // %
  cogsPercentDelta: number; // percentage points
  payrollGrowthDelta: number; // percentage points
  marketingGrowthDelta: number; // percentage points
  inflationDelta: number; // percentage points
  opexGrowthDelta: number; // percentage points
  interestRateDelta: number; // percentage points
  customDriverDeltas: Record<string, number>;
}

export interface Scenario {
  id: string;
  name: string;
  type: 'base' | 'best' | 'worst' | 'custom';
  description: string;
  overrides: ScenarioOverrides;
}

export interface VarianceConfig {
  comparisonMode: VarianceComparisonMode;
  interpretationRules: Record<string, InterpretationRule>;
}

export interface ActivityEntry {
  id: string;
  timestamp: string;
  workspace: WorkspaceId;
  action: string;
  details: string;
}

export interface GeneratedReportRecord {
  id: string;
  generatedAt: string;
  format: 'xlsx' | 'pdf';
  title: string;
  sectionsIncluded: string[];
}

export interface FpaProject {
  id: string;
  name: string;
  companyName: string;
  industry: string;
  financialYear: number;
  currency: CurrencyCode;
  decimalPrecision: 0 | 2;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
  companyLogoDataUrl?: string;

  departments: Department[];
  costCenters: CostCenter[];

  historicalData: PeriodFinancialRecord[];
  actualData: PeriodFinancialRecord[];

  assumptions: FinancialAssumptions;
  forecastConfig: ForecastConfig;
  budgetConfig: BudgetConfig;
  scenarios: Scenario[];
  activeScenarioId: string;
  varianceConfig: VarianceConfig;

  activityLog: ActivityEntry[];
  reportsHistory: GeneratedReportRecord[];
}

export interface ValidationIssue {
  rowIndex: number;
  field: string;
  severity: 'error' | 'warning';
  message: string;
  suggestion: string;
}
