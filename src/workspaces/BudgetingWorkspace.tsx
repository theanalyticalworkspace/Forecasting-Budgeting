import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react';
import { AllocationPieChart, FinancialSeriesChart } from '../components/charts/FpnaCharts';
import { KpiCard, SectionCard, WorkspaceHeader } from '../components/ui/Primitives';
import { useFpa } from '../context/FpaContext';
import { analyzeBudget, BudgetStatus } from '../engine/budgetEngine';
import {
  AbbActivityItem,
  BudgetCategoryLine,
  BudgetMethodId,
  ZbbRequestItem,
} from '../types/fpa';
import { formatCurrency, formatPercent, uid } from '../utils/formatters';

const BUDGET_METHODS: Array<{ id: BudgetMethodId; label: string; purpose: string }> = [
  { id: 'incremental', label: 'A. Incremental Budgeting', purpose: 'Adjust prior or baseline budget lines using percentage or fixed currency changes.' },
  { id: 'zero_based', label: 'B. Zero-Based Budgeting (ZBB)', purpose: 'Build expenses from zero; every request requires purpose, priority, and explicit approval.' },
  { id: 'activity_based', label: 'C. Activity-Based Budgeting (ABB)', purpose: 'Calculate budgets from operational activity volumes multiplied by cost per activity unit.' },
  { id: 'flexible', label: 'D. Flexible Budgeting', purpose: 'Scale variable and semi-variable cost lines dynamically based on activity level (%).' },
  { id: 'static', label: 'E. Static Budgeting', purpose: 'Lock original approved budget figures unless an authorized revision is formally logged.' },
  { id: 'rolling', label: 'F. Rolling Budgeting', purpose: 'Continuously extend and review monthly budget allocations across forward quarters.' },
  { id: 'top_down', label: 'G. Top-Down Budgeting', purpose: 'Define total available budget cap and distribute targets across departments.' },
  { id: 'bottom_up', label: 'H. Bottom-Up Budgeting', purpose: 'Consolidate departmental budget requests into the company-wide approved budget.' },
];

const STANDARD_CATEGORIES = [
  'Revenue Budget',
  'Sales Budget',
  'Marketing Budget',
  'Operating Expense Budget',
  'Payroll Budget',
  'Production Budget',
  'Cash Budget',
  'Capital Expenditure Budget',
  'Research and Development Budget',
  'Administrative Budget',
];

type BudgetTab = 'method_workspace' | 'allocations' | 'monitoring';

export const BudgetingWorkspace: React.FC = () => {
  const { activeProject, updateActiveProject } = useFpa();
  const cfg = activeProject.budgetConfig;
  const activeMethod = cfg.activeMethod;
  const methodMeta = BUDGET_METHODS.find((m) => m.id === activeMethod)!;

  const [tab, setTab] = useState<BudgetTab>('method_workspace');

  // New Budget Line form
  const [lineName, setLineName] = useState('');
  const [lineCat, setLineCat] = useState('Operating Expense Budget');
  const [customCat, setCustomCat] = useState('');
  const [lineDept, setLineDept] = useState(activeProject.departments[0]?.id ?? 'dept_ops');
  const [lineCostType, setLineCostType] = useState<BudgetCategoryLine['costType']>('fixed');
  const [lineAmount, setLineAmount] = useState(0);

  // ZBB new request
  const [zbbName, setZbbName] = useState('');
  const [zbbPurpose, setZbbPurpose] = useState('');
  const [zbbAmt, setZbbAmt] = useState(0);
  const [zbbPrio, setZbbPrio] = useState<ZbbRequestItem['priority']>('medium');

  // ABB new activity
  const [abbName, setAbbName] = useState('');
  const [abbDriver, setAbbDriver] = useState('Orders');
  const [abbVol, setAbbVol] = useState(100);
  const [abbCost, setAbbCost] = useState(25);

  // Static Revision Modal/Inline
  const [revReason, setRevReason] = useState('');

  const analysis = useMemo(() => analyzeBudget(activeProject), [activeProject]);
  const fmtC = (v: number | null | undefined) =>
    formatCurrency(v, activeProject.currency, activeProject.decimalPrecision);

  const statusBadge = (status: BudgetStatus) => {
    if (status === 'within')
      return (
        <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
          Within Budget
        </span>
      );
    if (status === 'approaching')
      return (
        <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
          Approaching Limit
        </span>
      );
    if (status === 'over')
      return (
        <span className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-800">
          Over Budget
        </span>
      );
    return (
      <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
        No Actuals
      </span>
    );
  };

  const splitEven = (annual: number): number[] => {
    const baseVal = Math.round((annual / 12) * 100) / 100;
    const arr = new Array(12).fill(baseVal);
    arr[11] = Math.round((annual - baseVal * 11) * 100) / 100;
    return arr;
  };

  const handleApplyIncrementalToAll = () => {
    if (cfg.isStaticLocked) return;
    const pct = cfg.incremental.defaultPctAdjustment;
    const fixed = cfg.incremental.fixedAdjustment;
    updateActiveProject(
      (prev) => ({
        ...prev,
        budgetConfig: {
          ...prev.budgetConfig,
          lines: prev.budgetConfig.lines.map((l) => {
            if (l.isRevenue || l.budgetCategory === 'Revenue Budget') return l;
            const nextAnnual = Math.max(0, Math.round(l.originalAnnualBudget * (1 + pct / 100) + fixed));
            return {
              ...l,
              revisedAnnualBudget: nextAnnual,
              monthlyAmounts: splitEven(nextAnnual),
            };
          }),
        },
      }),
      {
        action: 'Incremental Budget Applied',
        details: `Applied ${pct}% and ${fmtC(fixed)} adjustment across expense budget lines.`,
      }
    );
  };

  const handleAddBudgetLine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lineName.trim()) return;
    const finalCat = lineCat === '__custom__' ? customCat.trim() || 'Custom Budget' : lineCat;
    const isRevenue = finalCat === 'Revenue Budget' || finalCat === 'Sales Budget';
    const amt = Math.max(0, Number(lineAmount) || 0);
    const newLine: BudgetCategoryLine = {
      id: uid('bl'),
      name: lineName.trim(),
      budgetCategory: finalCat,
      isCustomCategory: lineCat === '__custom__',
      isRevenue,
      departmentId: lineDept,
      costType: lineCostType,
      fixedComponentRatio: lineCostType === 'fixed' ? 1 : lineCostType === 'variable' ? 0 : 0.5,
      originalAnnualBudget: amt,
      revisedAnnualBudget: amt,
      monthlyAmounts: splitEven(amt),
    };
    updateActiveProject(
      (prev) => ({
        ...prev,
        budgetConfig: {
          ...prev.budgetConfig,
          lines: [...prev.budgetConfig.lines, newLine],
        },
      }),
      { action: 'Budget Line Added', details: `Added "${newLine.name}" (${fmtC(amt)}) under ${finalCat}.` }
    );
    setLineName('');
    setLineAmount(0);
  };

  const handleUpdateLineAmount = (lineId: string, newAnnual: number) => {
    if (activeMethod === 'static' && cfg.isStaticLocked) return;
    const clean = Math.max(0, Number(newAnnual) || 0);
    updateActiveProject((prev) => ({
      ...prev,
      budgetConfig: {
        ...prev.budgetConfig,
        lines: prev.budgetConfig.lines.map((l) =>
          l.id === lineId
            ? { ...l, revisedAnnualBudget: clean, monthlyAmounts: splitEven(clean) }
            : l
        ),
      },
    }));
  };

  const handleAuthorizedRevision = (line: BudgetCategoryLine, newVal: number) => {
    const clean = Math.max(0, newVal);
    updateActiveProject(
      (prev) => ({
        ...prev,
        budgetConfig: {
          ...prev.budgetConfig,
          revisions: [
            {
              id: uid('rev'),
              timestamp: new Date().toISOString(),
              author: 'FP&A Analyst',
              reason: revReason.trim() || 'Authorized budget revision',
              lineId: line.id,
              lineName: line.name,
              previousAmount: line.revisedAnnualBudget,
              newAmount: clean,
            },
            ...prev.budgetConfig.revisions,
          ],
          lines: prev.budgetConfig.lines.map((l) =>
            l.id === line.id
              ? { ...l, revisedAnnualBudget: clean, monthlyAmounts: splitEven(clean) }
              : l
          ),
        },
      }),
      { action: 'Authorized Budget Revision', details: `Revised "${line.name}" to ${fmtC(clean)}.` }
    );
  };

  return (
    <div>
      <WorkspaceHeader
        title="Budgeting Workspace"
        purpose={methodMeta.purpose}
        badge={activeMethod.replace(/_/g, ' ').toUpperCase()}
      />

      {/* Method Selector & Sub-Tabs */}
      <div className="mb-6 flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex-1">
          <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
            Budgeting Method (8 Methods)
          </label>
          <select
            value={activeMethod}
            onChange={(e) =>
              updateActiveProject((prev) => ({
                ...prev,
                budgetConfig: {
                  ...prev.budgetConfig,
                  activeMethod: e.target.value as BudgetMethodId,
                },
              }))
            }
            className="input-cell mt-1 w-full max-w-md rounded px-3 py-2 text-sm font-semibold"
          >
            {BUDGET_METHODS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'method_workspace' as BudgetTab, label: 'Method & Budget Lines' },
            { id: 'allocations' as BudgetTab, label: 'Departmental & Period Allocation' },
            { id: 'monitoring' as BudgetTab, label: 'Budget Monitoring & Utilization' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold ${
                tab === t.id
                  ? 'bg-navy-800 text-white'
                  : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Summary */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Revenue Budget"
          value={fmtC(analysis.totalRevenueBudget)}
          subtext="Approved revenue targets"
        />
        <KpiCard
          label="Effective Expense Budget"
          value={fmtC(analysis.totalEffectiveExpenseBudget)}
          subtext={`Original: ${fmtC(analysis.totalExpenseOriginalBudget)}`}
        />
        <KpiCard
          label="Remaining Unallocated Cap"
          value={fmtC(analysis.remainingUnallocatedCap)}
          subtext={`Cap: ${fmtC(cfg.totalAvailableBudget)}`}
          deltaTone={analysis.remainingUnallocatedCap < 0 ? 'negative' : 'positive'}
          delta={analysis.remainingUnallocatedCap < 0 ? 'Over Cap' : 'Reconciled'}
        />
        <KpiCard
          label="Budget Utilization"
          value={
            analysis.overallUtilizationPct !== null
              ? formatPercent(analysis.overallUtilizationPct, 1)
              : 'No Actuals'
          }
          subtext={
            analysis.hasActualData
              ? `Actual Spend: ${fmtC(analysis.totalActualExpenses)}`
              : 'Import actuals in Data Manager'
          }
        />
      </div>

      {analysis.reconciliationWarnings.length > 0 && (
        <div className="mb-5 space-y-2">
          {analysis.reconciliationWarnings.map((w, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 rounded border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900"
            >
              <AlertTriangle className="h-4 w-4 text-amber-700" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* TAB 1: METHOD WORKSPACE & BUDGET LINES */}
      {tab === 'method_workspace' && (
        <div className="space-y-6">
          {/* Method-Specific Controls */}
          <SectionCard
            title={`Method Configuration: ${methodMeta.label}`}
            subtitle={methodMeta.purpose}
          >
            {activeMethod === 'incremental' && (
              <div className="flex flex-wrap items-end gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Global % Adjustment (+/-)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={cfg.incremental.defaultPctAdjustment}
                    onChange={(e) =>
                      updateActiveProject((prev) => ({
                        ...prev,
                        budgetConfig: {
                          ...prev.budgetConfig,
                          incremental: {
                            ...prev.budgetConfig.incremental,
                            defaultPctAdjustment: Number(e.target.value) || 0,
                          },
                        },
                      }))
                    }
                    className="input-cell tabular-nums mt-1 w-32 rounded px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Global Fixed Amount (+/-)
                  </label>
                  <input
                    type="number"
                    value={cfg.incremental.fixedAdjustment}
                    onChange={(e) =>
                      updateActiveProject((prev) => ({
                        ...prev,
                        budgetConfig: {
                          ...prev.budgetConfig,
                          incremental: {
                            ...prev.budgetConfig.incremental,
                            fixedAdjustment: Number(e.target.value) || 0,
                          },
                        },
                      }))
                    }
                    className="input-cell tabular-nums mt-1 w-36 rounded px-2.5 py-1.5 text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyIncrementalToAll}
                  className="rounded bg-navy-800 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-900"
                >
                  Apply to Expense Budget Lines
                </button>
              </div>
            )}

            {activeMethod === 'zero_based' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="text-slate-500">Total Requested</div>
                    <div className="tabular-nums text-base font-bold text-navy-900">
                      {fmtC(analysis.zbbSummary.totalRequested)}
                    </div>
                  </div>
                  <div className="rounded border border-emerald-200 bg-emerald-50 p-3 text-xs">
                    <div className="text-emerald-700">Approved ZBB Budget</div>
                    <div className="tabular-nums text-base font-bold text-emerald-900">
                      {fmtC(analysis.zbbSummary.totalApproved)}
                    </div>
                  </div>
                  <div className="rounded border border-amber-200 bg-amber-50 p-3 text-xs">
                    <div className="text-amber-700">Pending Review</div>
                    <div className="tabular-nums text-base font-bold text-amber-900">
                      {fmtC(analysis.zbbSummary.totalPending)}
                    </div>
                  </div>
                  <div className="rounded border border-rose-200 bg-rose-50 p-3 text-xs">
                    <div className="text-rose-700">Rejected Requests</div>
                    <div className="tabular-nums text-base font-bold text-rose-900">
                      {fmtC(analysis.zbbSummary.totalRejected)}
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-100 font-bold text-navy-900">
                        <th className="px-3 py-2">ZBB Request</th>
                        <th className="px-3 py-2">Purpose &amp; Justification</th>
                        <th className="px-3 py-2">Priority</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                        <th className="px-3 py-2">Decision</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cfg.zbbItems.map((item) => (
                        <tr key={item.id}>
                          <td className="px-3 py-2 font-semibold">{item.name}</td>
                          <td className="px-3 py-2 text-slate-600">{item.purpose}</td>
                          <td className="px-3 py-2 uppercase">{item.priority}</td>
                          <td className="tabular-nums px-3 py-2 text-right font-semibold">
                            {fmtC(item.requestedAmount)}
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={item.status}
                              onChange={(e) =>
                                updateActiveProject((prev) => ({
                                  ...prev,
                                  budgetConfig: {
                                    ...prev.budgetConfig,
                                    zbbItems: prev.budgetConfig.zbbItems.map((x) =>
                                      x.id === item.id
                                        ? {
                                            ...x,
                                            status: e.target.value as ZbbRequestItem['status'],
                                          }
                                        : x
                                    ),
                                  },
                                }))
                              }
                              className="input-cell rounded px-2 py-1 text-xs font-semibold"
                            >
                              <option value="pending">Pending</option>
                              <option value="approved">Approved</option>
                              <option value="rejected">Rejected</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 gap-2 rounded border border-slate-200 bg-slate-50 p-3 sm:grid-cols-5">
                  <input
                    type="text"
                    placeholder="Expense Package Name"
                    value={zbbName}
                    onChange={(e) => setZbbName(e.target.value)}
                    className="input-cell rounded px-2 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Business Purpose / Necessity"
                    value={zbbPurpose}
                    onChange={(e) => setZbbPurpose(e.target.value)}
                    className="input-cell rounded px-2 py-1.5 text-xs sm:col-span-2"
                  />
                  <input
                    type="number"
                    placeholder="Amount"
                    value={zbbAmt}
                    onChange={(e) => setZbbAmt(Number(e.target.value))}
                    className="input-cell rounded px-2 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!zbbName.trim()) return;
                      const item: ZbbRequestItem = {
                        id: uid('zbb'),
                        name: zbbName.trim(),
                        category: 'Operating Expense Budget',
                        departmentId: activeProject.departments[0]?.id ?? 'dept_ga',
                        purpose: zbbPurpose.trim() || 'Operational justification required',
                        requestedAmount: Math.max(0, zbbAmt),
                        priority: zbbPrio,
                        necessityScore: 4,
                        status: 'pending',
                      };
                      updateActiveProject((prev) => ({
                        ...prev,
                        budgetConfig: {
                          ...prev.budgetConfig,
                          zbbItems: [...prev.budgetConfig.zbbItems, item],
                        },
                      }));
                      setZbbName('');
                      setZbbPurpose('');
                      setZbbAmt(0);
                    }}
                    className="rounded bg-navy-800 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    + Add ZBB Request
                  </button>
                </div>
              </div>
            )}

            {activeMethod === 'activity_based' && (
              <div className="space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-100 font-bold text-navy-900">
                        <th className="px-3 py-2">Business Activity</th>
                        <th className="px-3 py-2">Cost Driver</th>
                        <th className="px-3 py-2 text-right">Activity Volume</th>
                        <th className="px-3 py-2 text-right">Cost / Unit</th>
                        <th className="px-3 py-2 text-right">Calculated Budget</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cfg.abbItems.map((item) => (
                        <tr key={item.id}>
                          <td className="px-3 py-2 font-semibold">{item.activityName}</td>
                          <td className="px-3 py-2 text-slate-600">{item.driverLabel}</td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              value={item.activityVolume}
                              onChange={(e) =>
                                updateActiveProject((prev) => ({
                                  ...prev,
                                  budgetConfig: {
                                    ...prev.budgetConfig,
                                    abbItems: prev.budgetConfig.abbItems.map((x) =>
                                      x.id === item.id
                                        ? { ...x, activityVolume: Number(e.target.value) || 0 }
                                        : x
                                    ),
                                  },
                                }))
                              }
                              className="input-cell tabular-nums w-24 rounded px-2 py-1 text-right"
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              value={item.costPerUnit}
                              onChange={(e) =>
                                updateActiveProject((prev) => ({
                                  ...prev,
                                  budgetConfig: {
                                    ...prev.budgetConfig,
                                    abbItems: prev.budgetConfig.abbItems.map((x) =>
                                      x.id === item.id
                                        ? { ...x, costPerUnit: Number(e.target.value) || 0 }
                                        : x
                                    ),
                                  },
                                }))
                              }
                              className="input-cell tabular-nums w-24 rounded px-2 py-1 text-right"
                            />
                          </td>
                          <td className="calc-cell px-3 py-2 text-right font-bold">
                            {fmtC(item.activityVolume * item.costPerUnit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="grid grid-cols-1 gap-2 rounded border border-slate-200 bg-slate-50 p-3 sm:grid-cols-5">
                  <input
                    type="text"
                    placeholder="Activity Name"
                    value={abbName}
                    onChange={(e) => setAbbName(e.target.value)}
                    className="input-cell rounded px-2 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Driver (e.g. Orders)"
                    value={abbDriver}
                    onChange={(e) => setAbbDriver(e.target.value)}
                    className="input-cell rounded px-2 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    placeholder="Volume"
                    value={abbVol}
                    onChange={(e) => setAbbVol(Number(e.target.value))}
                    className="input-cell rounded px-2 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    placeholder="Cost / Unit"
                    value={abbCost}
                    onChange={(e) => setAbbCost(Number(e.target.value))}
                    className="input-cell rounded px-2 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!abbName.trim()) return;
                      const item: AbbActivityItem = {
                        id: uid('abb'),
                        activityName: abbName.trim(),
                        category: 'Operating Expense Budget',
                        departmentId: activeProject.departments[0]?.id ?? 'dept_ops',
                        driverLabel: abbDriver.trim() || 'Units',
                        activityVolume: Math.max(0, abbVol),
                        costPerUnit: Math.max(0, abbCost),
                      };
                      updateActiveProject((prev) => ({
                        ...prev,
                        budgetConfig: {
                          ...prev.budgetConfig,
                          abbItems: [...prev.budgetConfig.abbItems, item],
                        },
                      }));
                      setAbbName('');
                    }}
                    className="rounded bg-navy-800 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    + Add Activity
                  </button>
                </div>
              </div>
            )}

            {activeMethod === 'flexible' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Operating Activity Level ({cfg.flexibleActivityLevelPct}% of Baseline)
                  </label>
                  <input
                    type="range"
                    min={50}
                    max={150}
                    step={5}
                    value={cfg.flexibleActivityLevelPct}
                    onChange={(e) =>
                      updateActiveProject((prev) => ({
                        ...prev,
                        budgetConfig: {
                          ...prev.budgetConfig,
                          flexibleActivityLevelPct: Number(e.target.value),
                        },
                      }))
                    }
                    className="mt-2 w-full"
                  />
                  <div className="mt-1 flex justify-between text-xs text-slate-500">
                    <span>50%</span>
                    <span>100% Baseline</span>
                    <span>150%</span>
                  </div>
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  <strong>Flexible Cost Formula:</strong> Fixed lines remain constant; Variable lines scale proportionally ({cfg.flexibleActivityLevelPct}%); Semi-Variable lines scale their variable component only.
                </div>
              </div>
            )}

            {activeMethod === 'static' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div>
                    <strong>Static Budget Lock:</strong> Original approved figures remain unchanged unless an authorized revision is explicitly recorded.
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveProject((prev) => ({
                        ...prev,
                        budgetConfig: {
                          ...prev.budgetConfig,
                          isStaticLocked: !prev.budgetConfig.isStaticLocked,
                        },
                      }))
                    }
                    className={`flex items-center gap-1.5 rounded px-3 py-1.5 font-semibold ${
                      cfg.isStaticLocked
                        ? 'bg-rose-700 text-white'
                        : 'bg-navy-800 text-white'
                    }`}
                  >
                    {cfg.isStaticLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                    <span>{cfg.isStaticLocked ? 'Locked (Static)' : 'Unlocked for Revision'}</span>
                  </button>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Revision Reason (logged when modifying a line)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Board-approved Q3 marketing expansion"
                    value={revReason}
                    onChange={(e) => setRevReason(e.target.value)}
                    className="input-cell mt-1 w-full rounded px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
            )}

            {activeMethod === 'rolling' && (
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                <div>
                  <label className="block font-semibold">Rolling Budget Horizon (Months)</label>
                  <select
                    value={cfg.rollingMonthsExtended}
                    onChange={(e) =>
                      updateActiveProject((prev) => ({
                        ...prev,
                        budgetConfig: {
                          ...prev.budgetConfig,
                          rollingMonthsExtended: Number(e.target.value),
                        },
                      }))
                    }
                    className="input-cell mt-1 rounded px-3 py-1.5 text-sm"
                  >
                    <option value={12}>12 Months</option>
                    <option value={15}>15 Months (+1 Quarter)</option>
                    <option value={18}>18 Months (+2 Quarters)</option>
                  </select>
                </div>
                <p className="max-w-xl text-slate-600">
                  Rolling budgeting maintains a continuous {cfg.rollingMonthsExtended}-month forward outlook by updating monthly assumptions below as each period closes.
                </p>
              </div>
            )}

            {activeMethod === 'top_down' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Total Available Expense Budget Cap ({activeProject.currency})
                  </label>
                  <input
                    type="number"
                    value={cfg.totalAvailableBudget}
                    onChange={(e) =>
                      updateActiveProject((prev) => ({
                        ...prev,
                        budgetConfig: {
                          ...prev.budgetConfig,
                          totalAvailableBudget: Math.max(0, Number(e.target.value) || 0),
                        },
                      }))
                    }
                    className="input-cell tabular-nums mt-1 w-full rounded px-3 py-1.5 text-sm font-bold"
                  />
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div>Total Allocated to Departments: <strong>{fmtC(analysis.totalAllocatedToDepartments)}</strong></div>
                  <div className="mt-1">
                    Remaining Unallocated:{' '}
                    <strong className={analysis.remainingUnallocatedCap < 0 ? 'text-rose-700' : 'text-emerald-700'}>
                      {fmtC(analysis.remainingUnallocatedCap)}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            {activeMethod === 'bottom_up' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-100 font-bold text-navy-900">
                      <th className="px-3 py-2">Department</th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">Justification</th>
                      <th className="px-3 py-2 text-right">Requested</th>
                      <th className="px-3 py-2 text-right">Approved</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cfg.departmentRequests.map((req) => {
                      const dName =
                        activeProject.departments.find((d) => d.id === req.departmentId)?.name ??
                        req.departmentId;
                      return (
                        <tr key={req.id}>
                          <td className="px-3 py-2 font-semibold">{dName}</td>
                          <td className="px-3 py-2">{req.category}</td>
                          <td className="px-3 py-2 text-slate-600">{req.justification}</td>
                          <td className="tabular-nums px-3 py-2 text-right">{fmtC(req.requestedAmount)}</td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              value={req.approvedAmount}
                              onChange={(e) =>
                                updateActiveProject((prev) => ({
                                  ...prev,
                                  budgetConfig: {
                                    ...prev.budgetConfig,
                                    departmentRequests: prev.budgetConfig.departmentRequests.map((x) =>
                                      x.id === req.id
                                        ? {
                                            ...x,
                                            approvedAmount: Number(e.target.value) || 0,
                                            status: 'adjusted',
                                          }
                                        : x
                                    ),
                                  },
                                }))
                              }
                              className="input-cell tabular-nums w-28 rounded px-2 py-1 text-right"
                            />
                          </td>
                          <td className="px-3 py-2 uppercase text-navy-800 font-semibold">{req.status}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {/* Master Budget Categories & Line Items Table */}
          <SectionCard
            title="Budget Categories & Line Items"
            subtitle="Supports all standard FP&A categories plus custom budget categories"
          >
            <div className="mb-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-300 bg-navy-900 text-white">
                    <th className="px-3 py-2">Line Item</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2">Department</th>
                    <th className="px-3 py-2">Behavior</th>
                    <th className="px-3 py-2 text-right">Original</th>
                    <th className="px-3 py-2 text-right">Revised (Editable)</th>
                    <th className="px-3 py-2 text-right">Effective ({activeMethod.replace(/_/g, ' ')})</th>
                    <th className="px-3 py-2 text-center">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analysis.lineSummaries.map((l) => {
                    const rawLine = cfg.lines.find((x) => x.id === l.lineId)!;
                    return (
                      <tr key={l.lineId}>
                        <td className="px-3 py-2 font-semibold text-navy-900">{l.name}</td>
                        <td className="px-3 py-2 text-slate-600">{l.budgetCategory}</td>
                        <td className="px-3 py-2 text-slate-600">{l.departmentName}</td>
                        <td className="px-3 py-2 capitalize">{l.costType.replace(/_/g, ' ')}</td>
                        <td className="tabular-nums px-3 py-2 text-right">{fmtC(l.originalBudget)}</td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            disabled={activeMethod === 'static' && cfg.isStaticLocked}
                            value={l.revisedBudget}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              if (activeMethod === 'static') handleAuthorizedRevision(rawLine, val);
                              else handleUpdateLineAmount(l.lineId, val);
                            }}
                            className="input-cell tabular-nums w-28 rounded px-2 py-1 text-right disabled:bg-slate-100"
                          />
                        </td>
                        <td className="calc-cell px-3 py-2 text-right font-bold">
                          {fmtC(l.effectiveBudget)}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveProject((prev) => ({
                                ...prev,
                                budgetConfig: {
                                  ...prev.budgetConfig,
                                  lines: prev.budgetConfig.lines.filter((x) => x.id !== l.lineId),
                                },
                              }))
                            }
                            className="text-rose-600 hover:text-rose-800"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <form
              onSubmit={handleAddBudgetLine}
              className="grid grid-cols-1 gap-2 rounded border border-slate-200 bg-slate-50 p-3 sm:grid-cols-6"
            >
              <input
                type="text"
                required
                placeholder="New Budget Line Name"
                value={lineName}
                onChange={(e) => setLineName(e.target.value)}
                className="input-cell rounded px-2.5 py-1.5 text-xs"
              />
              <select
                value={lineCat}
                onChange={(e) => setLineCat(e.target.value)}
                className="input-cell rounded px-2 py-1.5 text-xs"
              >
                {STANDARD_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="__custom__">+ Custom Category...</option>
              </select>
              {lineCat === '__custom__' ? (
                <input
                  type="text"
                  placeholder="Custom Category Name"
                  value={customCat}
                  onChange={(e) => setCustomCat(e.target.value)}
                  className="input-cell rounded px-2 py-1.5 text-xs"
                />
              ) : (
                <select
                  value={lineDept}
                  onChange={(e) => setLineDept(e.target.value)}
                  className="input-cell rounded px-2 py-1.5 text-xs"
                >
                  {activeProject.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              )}
              <select
                value={lineCostType}
                onChange={(e) => setLineCostType(e.target.value as BudgetCategoryLine['costType'])}
                className="input-cell rounded px-2 py-1.5 text-xs"
              >
                <option value="fixed">Fixed Cost</option>
                <option value="variable">Variable Cost</option>
                <option value="semi_variable">Semi-Variable</option>
              </select>
              <input
                type="number"
                placeholder="Annual Budget"
                value={lineAmount}
                onChange={(e) => setLineAmount(Number(e.target.value))}
                className="input-cell tabular-nums rounded px-2 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="flex items-center justify-center gap-1 rounded bg-navy-800 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Line</span>
              </button>
            </form>
          </SectionCard>
        </div>
      )}

      {/* TAB 2: DEPARTMENTAL & PERIOD ALLOCATION */}
      {tab === 'allocations' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <SectionCard
              title="Departmental Budget Allocation"
              subtitle="Set department spending caps and verify reconciliation against line-item totals"
              className="lg:col-span-2"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 bg-navy-900 text-white">
                      <th className="px-3 py-2">Department</th>
                      <th className="px-3 py-2 text-right">Target Allocation</th>
                      <th className="px-3 py-2 text-right">Line Items Sum</th>
                      <th className="px-3 py-2 text-right">Unallocated Delta</th>
                      <th className="px-3 py-2 text-right">Share %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analysis.departmentSummaries.map((d) => (
                      <tr key={d.departmentId}>
                        <td className="px-3 py-2 font-semibold">{d.departmentName}</td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            value={d.targetAllocation}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              updateActiveProject((prev) => ({
                                ...prev,
                                budgetConfig: {
                                  ...prev.budgetConfig,
                                  departmentTargets: {
                                    ...prev.budgetConfig.departmentTargets,
                                    [d.departmentId]: val,
                                  },
                                },
                              }));
                            }}
                            className="input-cell tabular-nums w-28 rounded px-2 py-1 text-right"
                          />
                        </td>
                        <td className="calc-cell px-3 py-2 text-right">{fmtC(d.allocatedLineSum)}</td>
                        <td
                          className={`tabular-nums px-3 py-2 text-right font-semibold ${
                            d.unallocatedDelta < 0 ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {fmtC(d.unallocatedDelta)}
                        </td>
                        <td className="tabular-nums px-3 py-2 text-right">{formatPercent(d.sharePct, 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>

            <SectionCard title="Allocation Share" subtitle="Expense budget by department">
              <AllocationPieChart
                currency={activeProject.currency}
                data={analysis.departmentSummaries
                  .filter((d) => d.allocatedLineSum > 0)
                  .map((d) => ({ name: d.departmentName, value: d.allocatedLineSum }))}
              />
            </SectionCard>
          </div>

          <SectionCard
            title="Quarterly & Monthly Expense Budget Distribution"
            subtitle="Automated calendar breakdown of effective expense budget"
          >
            <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {analysis.quarterlyTotals.map((qVal, idx) => (
                <div key={idx} className="rounded border border-slate-200 bg-slate-50 p-3">
                  <div className="text-xs font-semibold text-slate-500">Q{idx + 1} Expense Budget</div>
                  <div className="tabular-nums mt-1 text-lg font-bold text-navy-900">{fmtC(qVal)}</div>
                </div>
              ))}
            </div>
            <FinancialSeriesChart
              data={analysis.monthlyTotals.map((val, idx) => ({
                month: `M${idx + 1}`,
                budget: Math.round(val),
              }))}
              xKey="month"
              chartType="bar"
              currency={activeProject.currency}
              series={[{ key: 'budget', name: 'Monthly Expense Budget', color: '#1f304d' }]}
            />
          </SectionCard>
        </div>
      )}

      {/* TAB 3: BUDGET MONITORING */}
      {tab === 'monitoring' && (
        <SectionCard
          title="Budget Monitoring & Utilization"
          subtitle="Compares approved budget against explicitly imported/entered Actual Spending (never inferred from budget)"
          rightSlot={
            <div className="flex items-center gap-2 text-xs">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              <span>
                Thresholds: Approaching &ge; {cfg.spendingThresholds.approachingPercent}% | Over &gt;{' '}
                {cfg.spendingThresholds.overPercent}%
              </span>
            </div>
          }
        >
          {!analysis.hasActualData && (
            <div className="mb-4 rounded border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              No actual financial results have been entered or imported yet. Actual Spending and Utilization columns remain blank until actual data is provided in Data Manager.
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-300 bg-navy-900 text-white">
                  <th className="px-3 py-2">Budget Line</th>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2 text-right">Original</th>
                  <th className="px-3 py-2 text-right">Revised</th>
                  <th className="px-3 py-2 text-right">Actual Spending</th>
                  <th className="px-3 py-2 text-right">Remaining</th>
                  <th className="px-3 py-2 text-right">Utilization %</th>
                  <th className="px-3 py-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analysis.lineSummaries.map((l) => (
                  <tr key={l.lineId}>
                    <td className="px-3 py-2 font-semibold text-navy-900">{l.name}</td>
                    <td className="px-3 py-2 text-slate-600">{l.budgetCategory}</td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(l.originalBudget)}</td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(l.revisedBudget)}</td>
                    <td className="tabular-nums px-3 py-2 text-right">
                      {l.actualSpending !== null ? fmtC(l.actualSpending) : '—'}
                    </td>
                    <td
                      className={`tabular-nums px-3 py-2 text-right font-semibold ${
                        l.remainingBudget !== null && l.remainingBudget < 0
                          ? 'text-rose-700'
                          : 'text-navy-900'
                      }`}
                    >
                      {l.remainingBudget !== null ? fmtC(l.remainingBudget) : '—'}
                    </td>
                    <td className="tabular-nums px-3 py-2 text-right font-bold">
                      {l.utilizationPct !== null ? formatPercent(l.utilizationPct, 1) : '—'}
                    </td>
                    <td className="px-3 py-2 text-center">{statusBadge(l.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
    </div>
  );
};
