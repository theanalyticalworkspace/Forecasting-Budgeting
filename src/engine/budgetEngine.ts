import {
  BudgetCategoryLine,
  BudgetConfig,
  BudgetMethodId,
  FpaProject,
  PeriodFinancialRecord,
} from '../types/fpa';
import { computeStatementSeries } from './statementMath';

export type BudgetStatus = 'within' | 'approaching' | 'over' | 'no_actuals';

export interface BudgetLineSummary {
  lineId: string;
  name: string;
  budgetCategory: string;
  departmentId: string;
  departmentName: string;
  isRevenue: boolean;
  costType: 'fixed' | 'variable' | 'semi_variable';
  originalBudget: number;
  revisedBudget: number;
  effectiveBudget: number; // reflects active budgeting method (e.g. flexible activity level)
  actualSpending: number | null; // null if no actual data recorded
  remainingBudget: number | null;
  utilizationPct: number | null;
  status: BudgetStatus;
  monthlyEffective: number[];
  quarterlyEffective: [number, number, number, number];
}

export interface DepartmentBudgetSummary {
  departmentId: string;
  departmentName: string;
  targetAllocation: number;
  allocatedLineSum: number;
  unallocatedDelta: number;
  sharePct: number;
  actualSpending: number | null;
  utilizationPct: number | null;
}

export interface BudgetAnalysisResult {
  method: BudgetMethodId;
  totalRevenueBudget: number;
  totalExpenseOriginalBudget: number;
  totalExpenseRevisedBudget: number;
  totalEffectiveExpenseBudget: number;
  totalAllocatedToDepartments: number;
  remainingUnallocatedCap: number;
  totalActualExpenses: number | null;
  overallUtilizationPct: number | null;
  overallRemainingBudget: number | null;
  overallStatus: BudgetStatus;
  hasActualData: boolean;
  monthlyTotals: number[]; // length 12 expense budget
  quarterlyTotals: [number, number, number, number];
  lineSummaries: BudgetLineSummary[];
  departmentSummaries: DepartmentBudgetSummary[];
  zbbSummary: {
    totalRequested: number;
    totalApproved: number;
    totalRejected: number;
    totalPending: number;
  };
  abbSummary: {
    totalActivityBudget: number;
    itemsCount: number;
  };
  bottomUpSummary: {
    totalRequested: number;
    totalApproved: number;
  };
  reconciliationWarnings: string[];
}

export function getActualAmountForLinkedLine(
  actualRecords: PeriodFinancialRecord[],
  linkedLineItem?: keyof PeriodFinancialRecord
): number | null {
  if (actualRecords.length === 0 || !linkedLineItem) return null;
  return actualRecords.reduce((sum, r) => {
    const val = r[linkedLineItem];
    return sum + (typeof val === 'number' && Number.isFinite(val) ? val : 0);
  }, 0);
}

export function computeFlexibleLineAmount(
  line: BudgetCategoryLine,
  activityLevelPct: number
): number {
  const base = line.revisedAnnualBudget;
  if (line.costType === 'fixed') return base;
  if (line.costType === 'variable') return base * (activityLevelPct / 100);
  // semi-variable
  const fixedPart = base * line.fixedComponentRatio;
  const variablePart = base * (1 - line.fixedComponentRatio);
  return fixedPart + variablePart * (activityLevelPct / 100);
}

export function analyzeBudget(project: FpaProject): BudgetAnalysisResult {
  const cfg: BudgetConfig = project.budgetConfig;
  const method = cfg.activeMethod;
  const deptMap = new Map(project.departments.map((d) => [d.id, d.name]));
  const hasActualData = project.actualData.length > 0;
  const warnings: string[] = [];

  const actualStatements = computeStatementSeries(
    project.actualData,
    project.assumptions
  );

  // ZBB summary
  const zbbSummary = cfg.zbbItems.reduce(
    (acc, item) => {
      acc.totalRequested += item.requestedAmount;
      if (item.status === 'approved') acc.totalApproved += item.requestedAmount;
      else if (item.status === 'rejected') acc.totalRejected += item.requestedAmount;
      else acc.totalPending += item.requestedAmount;
      return acc;
    },
    { totalRequested: 0, totalApproved: 0, totalRejected: 0, totalPending: 0 }
  );

  // ABB summary
  const abbTotal = cfg.abbItems.reduce(
    (sum, item) => sum + item.activityVolume * item.costPerUnit,
    0
  );
  const abbSummary = {
    totalActivityBudget: abbTotal,
    itemsCount: cfg.abbItems.length,
  };

  // Bottom-up consolidation summary
  const bottomUpSummary = cfg.departmentRequests.reduce(
    (acc, req) => {
      acc.totalRequested += req.requestedAmount;
      acc.totalApproved += req.approvedAmount;
      return acc;
    },
    { totalRequested: 0, totalApproved: 0 }
  );

  const lineSummaries: BudgetLineSummary[] = cfg.lines.map((line) => {
    const isRev = Boolean(line.isRevenue || line.budgetCategory === 'Revenue Budget');
    const originalBudget = line.originalAnnualBudget;
    const revisedBudget = line.revisedAnnualBudget;

    let effectiveBudget = revisedBudget;
    if (method === 'static') {
      effectiveBudget = originalBudget;
    } else if (method === 'flexible' && !isRev) {
      effectiveBudget = computeFlexibleLineAmount(line, cfg.flexibleActivityLevelPct);
    }

    const scale = revisedBudget !== 0 ? effectiveBudget / revisedBudget : 1;
    const monthlyEffective = line.monthlyAmounts.map((m) => m * scale);
    const quarterlyEffective: [number, number, number, number] = [
      monthlyEffective.slice(0, 3).reduce((a, b) => a + b, 0),
      monthlyEffective.slice(3, 6).reduce((a, b) => a + b, 0),
      monthlyEffective.slice(6, 9).reduce((a, b) => a + b, 0),
      monthlyEffective.slice(9, 12).reduce((a, b) => a + b, 0),
    ];

    const actualSpending = hasActualData
      ? getActualAmountForLinkedLine(project.actualData, line.linkedLineItem)
      : null;

    let remainingBudget: number | null = null;
    let utilizationPct: number | null = null;
    let status: BudgetStatus = 'no_actuals';

    if (actualSpending !== null) {
      remainingBudget = effectiveBudget - actualSpending;
      utilizationPct =
        effectiveBudget !== 0 ? (actualSpending / effectiveBudget) * 100 : null;

      if (utilizationPct !== null && !isRev) {
        if (utilizationPct > cfg.spendingThresholds.overPercent) {
          status = 'over';
        } else if (utilizationPct >= cfg.spendingThresholds.approachingPercent) {
          status = 'approaching';
        } else {
          status = 'within';
        }
      } else if (utilizationPct !== null && isRev) {
        status = utilizationPct >= 100 ? 'within' : 'approaching';
      }
    }

    // Check monthly reconciliation
    const monthlySum = line.monthlyAmounts.reduce((a, b) => a + b, 0);
    if (Math.abs(monthlySum - revisedBudget) > 1) {
      warnings.push(
        `Line "${line.name}" monthly breakdown (${monthlySum.toFixed(2)}) differs from annual budget (${revisedBudget.toFixed(2)}).`
      );
    }

    return {
      lineId: line.id,
      name: line.name,
      budgetCategory: line.budgetCategory,
      departmentId: line.departmentId,
      departmentName: deptMap.get(line.departmentId) ?? 'Unassigned',
      isRevenue: isRev,
      costType: line.costType,
      originalBudget,
      revisedBudget,
      effectiveBudget,
      actualSpending,
      remainingBudget,
      utilizationPct,
      status,
      monthlyEffective,
      quarterlyEffective,
    };
  });

  const expenseLines = lineSummaries.filter((l) => !l.isRevenue);
  const revenueLines = lineSummaries.filter((l) => l.isRevenue);

  const totalRevenueBudget = revenueLines.reduce((a, b) => a + b.effectiveBudget, 0);
  const totalExpenseOriginalBudget = expenseLines.reduce((a, b) => a + b.originalBudget, 0);
  const totalExpenseRevisedBudget = expenseLines.reduce((a, b) => a + b.revisedBudget, 0);

  let totalEffectiveExpenseBudget = expenseLines.reduce(
    (a, b) => a + b.effectiveBudget,
    0
  );
  if (method === 'zero_based' && cfg.zbbItems.length > 0) {
    // Include approved ZBB items as the authoritative ZBB budget if user is working in ZBB mode
    totalEffectiveExpenseBudget = zbbSummary.totalApproved;
  } else if (method === 'activity_based' && cfg.abbItems.length > 0) {
    totalEffectiveExpenseBudget = abbTotal;
  } else if (method === 'bottom_up' && cfg.departmentRequests.length > 0) {
    totalEffectiveExpenseBudget = bottomUpSummary.totalApproved;
  }

  const monthlyTotals = new Array(12).fill(0);
  for (const l of expenseLines) {
    for (let m = 0; m < 12; m++) {
      monthlyTotals[m] += l.monthlyEffective[m] || 0;
    }
  }
  const quarterlyTotals: [number, number, number, number] = [
    monthlyTotals.slice(0, 3).reduce((a, b) => a + b, 0),
    monthlyTotals.slice(3, 6).reduce((a, b) => a + b, 0),
    monthlyTotals.slice(6, 9).reduce((a, b) => a + b, 0),
    monthlyTotals.slice(9, 12).reduce((a, b) => a + b, 0),
  ];

  // Department summaries
  const totalAllocatedToDepartments = project.departments.reduce(
    (sum, d) => sum + (cfg.departmentTargets[d.id] || 0),
    0
  );
  const remainingUnallocatedCap = cfg.totalAvailableBudget - totalAllocatedToDepartments;

  if (remainingUnallocatedCap < -0.01) {
    warnings.push(
      `Departmental allocations exceed total available budget cap by ${Math.abs(remainingUnallocatedCap).toFixed(2)}.`
    );
  }

  const departmentSummaries: DepartmentBudgetSummary[] = project.departments.map((d) => {
    const targetAllocation = cfg.departmentTargets[d.id] || 0;
    const deptLines = expenseLines.filter((l) => l.departmentId === d.id);
    const allocatedLineSum = deptLines.reduce((a, b) => a + b.effectiveBudget, 0);
    const actualSum = hasActualData
      ? deptLines.reduce((a, b) => a + (b.actualSpending ?? 0), 0)
      : null;

    return {
      departmentId: d.id,
      departmentName: d.name,
      targetAllocation,
      allocatedLineSum,
      unallocatedDelta: targetAllocation - allocatedLineSum,
      sharePct:
        cfg.totalAvailableBudget > 0
          ? (targetAllocation / cfg.totalAvailableBudget) * 100
          : 0,
      actualSpending: actualSum,
      utilizationPct:
        actualSum !== null && allocatedLineSum > 0
          ? (actualSum / allocatedLineSum) * 100
          : null,
    };
  });

  const totalActualExpenses = hasActualData
    ? actualStatements.reduce(
        (sum, s) => sum + s.totalCogs + s.totalOperatingExpenses,
        0
      )
    : null;

  const overallUtilizationPct =
    totalActualExpenses !== null && totalEffectiveExpenseBudget > 0
      ? (totalActualExpenses / totalEffectiveExpenseBudget) * 100
      : null;

  const overallRemainingBudget =
    totalActualExpenses !== null
      ? totalEffectiveExpenseBudget - totalActualExpenses
      : null;

  let overallStatus: BudgetStatus = 'no_actuals';
  if (overallUtilizationPct !== null) {
    if (overallUtilizationPct > cfg.spendingThresholds.overPercent) {
      overallStatus = 'over';
    } else if (overallUtilizationPct >= cfg.spendingThresholds.approachingPercent) {
      overallStatus = 'approaching';
    } else {
      overallStatus = 'within';
    }
  }

  return {
    method,
    totalRevenueBudget,
    totalExpenseOriginalBudget,
    totalExpenseRevisedBudget,
    totalEffectiveExpenseBudget,
    totalAllocatedToDepartments,
    remainingUnallocatedCap,
    totalActualExpenses,
    overallUtilizationPct,
    overallRemainingBudget,
    overallStatus,
    hasActualData,
    monthlyTotals,
    quarterlyTotals,
    lineSummaries,
    departmentSummaries,
    zbbSummary,
    abbSummary,
    bottomUpSummary,
    reconciliationWarnings: warnings,
  };
}
