import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ChartVisualType,
  FinancialSeriesChart,
  FinancialWaterfallChart,
} from '../components/charts/FpnaCharts';
import { KpiCard, SectionCard, WorkspaceHeader } from '../components/ui/Primitives';
import { useFpa } from '../context/FpaContext';
import {
  aggregateSeriesByPeriodType,
  compareForecastMethods,
  runForecastEngine,
} from '../engine/forecastEngine';
import { sumStatementSeries } from '../engine/statementMath';
import {
  BottomUpRow,
  CustomDriverLink,
  ForecastMethodId,
  ForecastPeriodType,
  PeriodFinancialRecord,
} from '../types/fpa';
import { formatCurrency, formatPercent, uid } from '../utils/formatters';

const METHOD_OPTIONS: Array<{
  id: ForecastMethodId;
  label: string;
  purpose: string;
}> = [
  { id: 'top_down', label: 'A. Top-Down Forecasting', purpose: 'Start with total company revenue target and allocate across departments and months.' },
  { id: 'bottom_up', label: 'B. Bottom-Up Forecasting', purpose: 'Build revenue and costs from unit volumes, customers, headcount, and unit rates.' },
  { id: 'historical_trend', label: 'C. Historical Trend', purpose: 'Project forward using historical YoY, MoM, or average compound growth rates.' },
  { id: 'driver_based', label: 'D. Driver-Based Forecasting', purpose: 'Link operational drivers (volume × price, headcount × salary, % of revenue, contractual leases) to line items.' },
  { id: 'percent_of_revenue', label: 'E. Percentage of Revenue', purpose: 'Forecast COGS and operating expense categories as explicit percentages of projected revenue.' },
  { id: 'moving_average', label: 'F. Moving Average', purpose: 'Smooth historical volatility using 3, 6, 12, or custom-period moving averages.' },
  { id: 'exponential_smoothing', label: 'G. Exponential Smoothing', purpose: 'Single Exponential Smoothing with adjustable alpha weighting recent observations.' },
  { id: 'linear_regression', label: 'H. Linear Regression', purpose: 'Ordinary Least Squares (OLS) trend line reporting slope, intercept, R-squared, and limitations.' },
  { id: 'seasonal', label: 'I. Seasonal Forecasting', purpose: 'Compute monthly seasonal indices from history and apply seasonal patterns to growth projections.' },
  { id: 'run_rate', label: 'J. Run-Rate Forecasting', purpose: 'Annualize current monthly or quarterly operating performance with optional growth adjustment.' },
];

type ModelViewTab = 'income_statement' | 'working_capital_capex' | 'cash_flow' | 'compare_methods';

export const ForecastingWorkspace: React.FC = () => {
  const { activeProject, updateActiveProject, setActiveWorkspace } = useFpa();
  const cfg = activeProject.forecastConfig;
  const activeMethod = cfg.activeMethod;
  const methodMeta = METHOD_OPTIONS.find((m) => m.id === activeMethod)!;

  const [modelTab, setModelTab] = useState<ModelViewTab>('income_statement');
  const [chartType, setChartType] = useState<ChartVisualType>('combo');
  const [compareSelection, setCompareSelection] = useState<ForecastMethodId[]>([
    'top_down',
    'bottom_up',
    'driver_based',
    'historical_trend',
    'linear_regression',
    'seasonal',
  ]);

  // New Bottom-Up Row form
  const [buName, setBuName] = useState('');
  const [buCat, setBuCat] = useState<BottomUpRow['category']>('revenue');
  const [buTarget, setBuTarget] = useState<keyof PeriodFinancialRecord>('productRevenue');
  const [buVol, setBuVol] = useState(100);
  const [buPrice, setBuPrice] = useState(50);
  const [buGrowth, setBuGrowth] = useState(0.5);

  // New Driver-Based Row form
  const [drvName, setDrvName] = useState('');
  const [drvType, setDrvType] = useState<CustomDriverLink['driverType']>('volume_x_price');
  const [drvTarget, setDrvTarget] = useState<keyof PeriodFinancialRecord>('productRevenue');
  const [drvBase, setDrvBase] = useState(100);
  const [drvRate, setDrvRate] = useState(150);
  const [drvGrowth, setDrvGrowth] = useState(8);

  const activeScenario = activeProject.scenarios.find(
    (s) => s.id === activeProject.activeScenarioId
  );

  const forecastOut = useMemo(
    () => runForecastEngine(activeProject, activeMethod, activeScenario?.overrides),
    [activeProject, activeMethod, activeScenario]
  );

  const aggregatedHistorical = useMemo(
    () =>
      aggregateSeriesByPeriodType(
        forecastOut.historicalSeries,
        cfg.periodType,
        'historical'
      ),
    [forecastOut.historicalSeries, cfg.periodType]
  );

  const aggregatedForecast = useMemo(
    () =>
      aggregateSeriesByPeriodType(
        forecastOut.forecastSeries,
        cfg.periodType,
        'forecast'
      ),
    [forecastOut.forecastSeries, cfg.periodType]
  );

  const yr1Sums = useMemo(
    () => sumStatementSeries(forecastOut.forecastSeries.slice(0, 12)),
    [forecastOut.forecastSeries]
  );

  const comparisonRows = useMemo(
    () =>
      modelTab === 'compare_methods'
        ? compareForecastMethods(activeProject, compareSelection, activeScenario?.overrides)
        : [],
    [modelTab, activeProject, compareSelection, activeScenario]
  );

  const fmtC = (v: number | null | undefined) =>
    formatCurrency(v, activeProject.currency, activeProject.decimalPrecision);

  const setMethod = (m: ForecastMethodId) => {
    updateActiveProject(
      (prev) => ({
        ...prev,
        forecastConfig: { ...prev.forecastConfig, activeMethod: m },
      }),
      { action: 'Forecast Method Changed', details: `Switched active forecasting model to ${m}.` }
    );
  };

  const setPeriodType = (periodType: ForecastPeriodType) => {
    updateActiveProject((prev) => ({
      ...prev,
      forecastConfig: { ...prev.forecastConfig, periodType },
    }));
  };

  const chartData = useMemo(() => {
    const histTail = aggregatedHistorical.slice(-6).map((h) => ({
      period: `${h.label} (Hist)`,
      revenue: Math.round(h.totalRevenue),
      cogs: Math.round(h.totalCogs),
      opex: Math.round(h.totalOperatingExpenses),
      netIncome: Math.round(h.netIncome),
    }));
    const fcHead = aggregatedForecast.map((f) => ({
      period: `${f.label} (Fcst)`,
      revenue: Math.round(f.totalRevenue),
      cogs: Math.round(f.totalCogs),
      opex: Math.round(f.totalOperatingExpenses),
      netIncome: Math.round(f.netIncome),
    }));
    return [...histTail, ...fcHead];
  }, [aggregatedHistorical, aggregatedForecast]);

  return (
    <div>
      <WorkspaceHeader
        title="Forecasting Workspace"
        purpose={methodMeta.purpose}
        badge={activeScenario?.name ?? 'Base Case'}
        actions={
          <button
            type="button"
            onClick={() => setActiveWorkspace('reports')}
            className="rounded bg-navy-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-900"
          >
            Export Forecast to Excel / PDF
          </button>
        }
      />

      {/* 1. Method & Period Selector */}
      <div className="mb-6 grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-white p-4 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
            Forecasting Method (10 Models)
          </label>
          <select
            value={activeMethod}
            onChange={(e) => setMethod(e.target.value as ForecastMethodId)}
            className="input-cell mt-1 w-full rounded px-3 py-2 text-sm font-semibold"
          >
            {METHOD_OPTIONS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
            Forecasting Period Granularity
          </label>
          <select
            value={cfg.periodType}
            onChange={(e) => setPeriodType(e.target.value as ForecastPeriodType)}
            className="input-cell mt-1 w-full rounded px-3 py-2 text-sm"
          >
            <option value="monthly">Monthly Forecasting</option>
            <option value="quarterly">Quarterly Forecasting</option>
            <option value="annual">Annual Forecasting</option>
            <option value="rolling">Rolling Forecasting</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
            {cfg.periodType === 'rolling' ? 'Rolling Horizon' : 'Active Horizon'}
          </label>
          {cfg.periodType === 'rolling' ? (
            <select
              value={cfg.rollingHorizonMonths}
              onChange={(e) =>
                updateActiveProject((prev) => ({
                  ...prev,
                  forecastConfig: {
                    ...prev.forecastConfig,
                    rollingHorizonMonths: Number(e.target.value) as 12 | 18 | 24,
                  },
                }))
              }
              className="input-cell mt-1 w-full rounded px-3 py-2 text-sm"
            >
              <option value={12}>12 Months Rolling</option>
              <option value={18}>18 Months Rolling</option>
              <option value={24}>24 Months Rolling</option>
            </select>
          ) : (
            <div className="mt-1 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-navy-900">
              {forecastOut.horizonMonths} Months ({cfg.periodType})
            </div>
          )}
        </div>
      </div>

      {/* Validation Warnings */}
      {forecastOut.warnings.length > 0 && (
        <div className="mb-5 space-y-2">
          {forecastOut.warnings.map((w, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 rounded border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* 2. Method-Specific Configuration Panel (Progressive Disclosure) */}
      <SectionCard
        title={`Method Inputs & Calculation Settings: ${methodMeta.label}`}
        subtitle="Only inputs relevant to the selected forecasting method are shown below."
        className="mb-6"
      >
        {activeMethod === 'top_down' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Total Revenue Target ({activeProject.currency})
                </label>
                <input
                  type="number"
                  value={cfg.topDown.totalRevenueTarget}
                  onChange={(e) =>
                    updateActiveProject((prev) => ({
                      ...prev,
                      forecastConfig: {
                        ...prev.forecastConfig,
                        topDown: {
                          ...prev.forecastConfig.topDown,
                          totalRevenueTarget: Number(e.target.value) || 0,
                        },
                      },
                    }))
                  }
                  className="input-cell tabular-nums mt-1 w-full rounded px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Expected Annual Growth (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={cfg.topDown.expectedAnnualGrowth}
                  onChange={(e) =>
                    updateActiveProject((prev) => ({
                      ...prev,
                      forecastConfig: {
                        ...prev.forecastConfig,
                        topDown: {
                          ...prev.forecastConfig.topDown,
                          expectedAnnualGrowth: Number(e.target.value) || 0,
                        },
                      },
                    }))
                  }
                  className="input-cell tabular-nums mt-1 w-full rounded px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Period Distribution Profile
                </label>
                <select
                  value={cfg.topDown.distributionMode}
                  onChange={(e) =>
                    updateActiveProject((prev) => ({
                      ...prev,
                      forecastConfig: {
                        ...prev.forecastConfig,
                        topDown: {
                          ...prev.forecastConfig.topDown,
                          distributionMode: e.target.value as
                            | 'even'
                            | 'seasonal_weights'
                            | 'quarterly_profile',
                        },
                      },
                    }))
                  }
                  className="input-cell mt-1 w-full rounded px-3 py-1.5 text-sm"
                >
                  <option value="even">Even Monthly Split (1/12)</option>
                  <option value="seasonal_weights">Seasonal Weight Distribution</option>
                  <option value="quarterly_profile">Progressive Quarterly Ramp</option>
                </select>
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-bold text-navy-900">
                Department Revenue Allocation (%)
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {activeProject.departments.map((d) => {
                  const pct = cfg.topDown.departmentAllocations[d.id] ?? 0;
                  const allocRev = forecastOut.departmentBreakdown.find(
                    (b) => b.departmentId === d.id
                  )?.allocatedRevenue;
                  return (
                    <div key={d.id} className="rounded border border-slate-200 bg-slate-50 p-2.5">
                      <div className="text-xs font-semibold text-navy-900">{d.name}</div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <input
                          type="number"
                          value={pct}
                          onChange={(e) =>
                            updateActiveProject((prev) => ({
                              ...prev,
                              forecastConfig: {
                                ...prev.forecastConfig,
                                topDown: {
                                  ...prev.forecastConfig.topDown,
                                  departmentAllocations: {
                                    ...prev.forecastConfig.topDown.departmentAllocations,
                                    [d.id]: Number(e.target.value) || 0,
                                  },
                                },
                              },
                            }))
                          }
                          className="input-cell tabular-nums w-16 rounded px-2 py-1 text-right text-xs"
                        />
                        <span className="text-xs text-slate-500">%</span>
                      </div>
                      <div className="tabular-nums mt-1 text-xs font-semibold text-navy-800">
                        {fmtC(allocRev ?? 0)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeMethod === 'bottom_up' && (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-100 font-bold text-navy-900">
                    <th className="px-3 py-2">Component</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Target Line</th>
                    <th className="px-3 py-2 text-right">Volume / Count</th>
                    <th className="px-3 py-2 text-right">Unit Price / Cost</th>
                    <th className="px-3 py-2 text-right">Monthly Growth %</th>
                    <th className="px-3 py-2 text-right">Month 1 Total</th>
                    <th className="px-3 py-2 text-center">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cfg.bottomUp.rows.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-semibold">{r.name}</td>
                      <td className="px-3 py-2 uppercase text-slate-600">{r.category}</td>
                      <td className="px-3 py-2 text-slate-600">{r.targetLine}</td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          value={r.volume}
                          onChange={(e) =>
                            updateActiveProject((prev) => ({
                              ...prev,
                              forecastConfig: {
                                ...prev.forecastConfig,
                                bottomUp: {
                                  rows: prev.forecastConfig.bottomUp.rows.map((x) =>
                                    x.id === r.id ? { ...x, volume: Number(e.target.value) || 0 } : x
                                  ),
                                },
                              },
                            }))
                          }
                          className="input-cell tabular-nums w-20 rounded px-2 py-1 text-right"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          value={r.unitValue}
                          onChange={(e) =>
                            updateActiveProject((prev) => ({
                              ...prev,
                              forecastConfig: {
                                ...prev.forecastConfig,
                                bottomUp: {
                                  rows: prev.forecastConfig.bottomUp.rows.map((x) =>
                                    x.id === r.id ? { ...x, unitValue: Number(e.target.value) || 0 } : x
                                  ),
                                },
                              },
                            }))
                          }
                          className="input-cell tabular-nums w-24 rounded px-2 py-1 text-right"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          step="0.1"
                          value={r.monthlyGrowthPct}
                          onChange={(e) =>
                            updateActiveProject((prev) => ({
                              ...prev,
                              forecastConfig: {
                                ...prev.forecastConfig,
                                bottomUp: {
                                  rows: prev.forecastConfig.bottomUp.rows.map((x) =>
                                    x.id === r.id
                                      ? { ...x, monthlyGrowthPct: Number(e.target.value) || 0 }
                                      : x
                                  ),
                                },
                              },
                            }))
                          }
                          className="input-cell tabular-nums w-16 rounded px-2 py-1 text-right"
                        />
                      </td>
                      <td className="calc-cell px-3 py-2 text-right font-bold">
                        {fmtC(r.volume * r.unitValue)}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveProject((prev) => ({
                              ...prev,
                              forecastConfig: {
                                ...prev.forecastConfig,
                                bottomUp: {
                                  rows: prev.forecastConfig.bottomUp.rows.filter((x) => x.id !== r.id),
                                },
                              },
                            }))
                          }
                          className="text-rose-600 hover:text-rose-800"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 gap-2 rounded border border-slate-200 bg-slate-50 p-3 sm:grid-cols-6">
              <input
                type="text"
                placeholder="Driver Name (e.g. Units × Price)"
                value={buName}
                onChange={(e) => setBuName(e.target.value)}
                className="input-cell rounded px-2 py-1.5 text-xs sm:col-span-2"
              />
              <select
                value={buTarget}
                onChange={(e) => {
                  const val = e.target.value as keyof PeriodFinancialRecord;
                  setBuTarget(val);
                  if (val.includes('Revenue')) setBuCat('revenue');
                  else if (val === 'directLabor' || val === 'rawMaterials' || val === 'productionCosts')
                    setBuCat('cogs');
                  else setBuCat('opex');
                }}
                className="input-cell rounded px-2 py-1.5 text-xs"
              >
                <option value="productRevenue">Product Revenue</option>
                <option value="serviceRevenue">Service Revenue</option>
                <option value="subscriptionRevenue">Subscription Revenue</option>
                <option value="directLabor">Direct Labor (COGS)</option>
                <option value="rawMaterials">Raw Materials (COGS)</option>
                <option value="salariesWages">Salaries &amp; Wages</option>
                <option value="marketingExpenses">Marketing Expenses</option>
                <option value="administrativeExpenses">Admin Expenses</option>
              </select>
              <input
                type="number"
                placeholder="Volume"
                value={buVol}
                onChange={(e) => setBuVol(Number(e.target.value))}
                className="input-cell rounded px-2 py-1.5 text-xs"
              />
              <input
                type="number"
                placeholder="Unit Value"
                value={buPrice}
                onChange={(e) => setBuPrice(Number(e.target.value))}
                className="input-cell rounded px-2 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!buName.trim()) return;
                  const newRow: BottomUpRow = {
                    id: uid('bu'),
                    name: buName.trim(),
                    category: buCat,
                    targetLine: buTarget,
                    volumeLabel: 'Volume',
                    volume: buVol,
                    unitPriceOrCostLabel: 'Unit Rate',
                    unitValue: buPrice,
                    monthlyGrowthPct: buGrowth,
                  };
                  updateActiveProject((prev) => ({
                    ...prev,
                    forecastConfig: {
                      ...prev.forecastConfig,
                      bottomUp: { rows: [...prev.forecastConfig.bottomUp.rows, newRow] },
                    },
                  }));
                  setBuName('');
                }}
                className="flex items-center justify-center gap-1 rounded bg-navy-800 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Row</span>
              </button>
            </div>
          </div>
        )}

        {activeMethod === 'historical_trend' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Historical Growth Basis
              </label>
              <select
                value={cfg.historicalTrend.basis}
                onChange={(e) =>
                  updateActiveProject((prev) => ({
                    ...prev,
                    forecastConfig: {
                      ...prev.forecastConfig,
                      historicalTrend: {
                        ...prev.forecastConfig.historicalTrend,
                        basis: e.target.value as 'avg_historical' | 'yoy' | 'mom',
                      },
                    },
                  }))
                }
                className="input-cell mt-1 w-full rounded px-3 py-1.5 text-sm"
              >
                <option value="avg_historical">Average Historical MoM Growth</option>
                <option value="yoy">Year-over-Year (YoY) Growth</option>
                <option value="mom">Latest Month-over-Month (MoM) Growth</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Optional Annual Growth Override (%)
              </label>
              <input
                type="number"
                step="0.5"
                placeholder="Leave blank to use calculated historical rate"
                value={cfg.historicalTrend.overrideGrowthRate ?? ''}
                onChange={(e) =>
                  updateActiveProject((prev) => ({
                    ...prev,
                    forecastConfig: {
                      ...prev.forecastConfig,
                      historicalTrend: {
                        ...prev.forecastConfig.historicalTrend,
                        overrideGrowthRate:
                          e.target.value === '' ? null : Number(e.target.value),
                      },
                    },
                  }))
                }
                className="input-cell mt-1 w-full rounded px-3 py-1.5 text-sm"
              />
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <div className="font-bold text-navy-900">Historical Records Available</div>
              <div className="mt-1">
                {forecastOut.historicalSeries.length} monthly period(s) analyzed separately from forecast projections.
              </div>
            </div>
          </div>
        )}

        {activeMethod === 'driver_based' && (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-100 font-bold text-navy-900">
                    <th className="px-3 py-2">Driver Name</th>
                    <th className="px-3 py-2">Mechanism</th>
                    <th className="px-3 py-2">Connected Line</th>
                    <th className="px-3 py-2 text-right">Base Driver</th>
                    <th className="px-3 py-2 text-right">Rate / %</th>
                    <th className="px-3 py-2 text-right">Annual Growth %</th>
                    <th className="px-3 py-2 text-center">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cfg.driverBased.drivers.map((d) => (
                    <tr key={d.id}>
                      <td className="px-3 py-2 font-semibold">{d.name}</td>
                      <td className="px-3 py-2 text-slate-600">{d.driverType.replace(/_/g, ' ')}</td>
                      <td className="px-3 py-2 text-slate-600">{d.targetLine}</td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          value={d.baseDriverValue}
                          disabled={d.driverType === 'pct_of_revenue'}
                          onChange={(e) =>
                            updateActiveProject((prev) => ({
                              ...prev,
                              forecastConfig: {
                                ...prev.forecastConfig,
                                driverBased: {
                                  drivers: prev.forecastConfig.driverBased.drivers.map((x) =>
                                    x.id === d.id
                                      ? { ...x, baseDriverValue: Number(e.target.value) || 0 }
                                      : x
                                  ),
                                },
                              },
                            }))
                          }
                          className="input-cell tabular-nums w-20 rounded px-2 py-1 text-right disabled:bg-slate-100"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          step="0.5"
                          value={d.rateOrMultiplier}
                          onChange={(e) =>
                            updateActiveProject((prev) => ({
                              ...prev,
                              forecastConfig: {
                                ...prev.forecastConfig,
                                driverBased: {
                                  drivers: prev.forecastConfig.driverBased.drivers.map((x) =>
                                    x.id === d.id
                                      ? { ...x, rateOrMultiplier: Number(e.target.value) || 0 }
                                      : x
                                  ),
                                },
                              },
                            }))
                          }
                          className="input-cell tabular-nums w-20 rounded px-2 py-1 text-right"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          step="0.5"
                          value={d.annualGrowthPct}
                          onChange={(e) =>
                            updateActiveProject((prev) => ({
                              ...prev,
                              forecastConfig: {
                                ...prev.forecastConfig,
                                driverBased: {
                                  drivers: prev.forecastConfig.driverBased.drivers.map((x) =>
                                    x.id === d.id
                                      ? { ...x, annualGrowthPct: Number(e.target.value) || 0 }
                                      : x
                                  ),
                                },
                              },
                            }))
                          }
                          className="input-cell tabular-nums w-16 rounded px-2 py-1 text-right"
                        />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveProject((prev) => ({
                              ...prev,
                              forecastConfig: {
                                ...prev.forecastConfig,
                                driverBased: {
                                  drivers: prev.forecastConfig.driverBased.drivers.filter(
                                    (x) => x.id !== d.id
                                  ),
                                },
                              },
                            }))
                          }
                          className="text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 gap-2 rounded border border-slate-200 bg-slate-50 p-3 sm:grid-cols-6">
              <input
                type="text"
                placeholder="Custom Driver Name"
                value={drvName}
                onChange={(e) => setDrvName(e.target.value)}
                className="input-cell rounded px-2 py-1.5 text-xs"
              />
              <select
                value={drvType}
                onChange={(e) => setDrvType(e.target.value as CustomDriverLink['driverType'])}
                className="input-cell rounded px-2 py-1.5 text-xs"
              >
                <option value="volume_x_price">Volume × Price</option>
                <option value="headcount_x_salary">Headcount × Salary</option>
                <option value="pct_of_revenue">% of Revenue</option>
                <option value="contractual_escalation">Contractual Increase</option>
                <option value="custom_multiplier">Custom Multiplier</option>
              </select>
              <select
                value={drvTarget}
                onChange={(e) => setDrvTarget(e.target.value as keyof PeriodFinancialRecord)}
                className="input-cell rounded px-2 py-1.5 text-xs"
              >
                <option value="productRevenue">Product Revenue</option>
                <option value="serviceRevenue">Service Revenue</option>
                <option value="subscriptionRevenue">Subscription Revenue</option>
                <option value="rawMaterials">Raw Materials (COGS)</option>
                <option value="salariesWages">Salaries &amp; Wages</option>
                <option value="marketingExpenses">Marketing Expenses</option>
                <option value="rent">Rent</option>
                <option value="otherOperatingExpenses">Other OpEx</option>
              </select>
              <input
                type="number"
                placeholder="Base Volume"
                value={drvBase}
                onChange={(e) => setDrvBase(Number(e.target.value))}
                className="input-cell rounded px-2 py-1.5 text-xs"
              />
              <input
                type="number"
                placeholder="Rate / %"
                value={drvRate}
                onChange={(e) => setDrvRate(Number(e.target.value))}
                className="input-cell rounded px-2 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!drvName.trim()) return;
                  const newDrv: CustomDriverLink = {
                    id: uid('drv'),
                    name: drvName.trim(),
                    driverType: drvType,
                    targetLine: drvTarget,
                    baseDriverValue: drvBase,
                    rateOrMultiplier: drvRate,
                    annualGrowthPct: drvGrowth,
                    description: `${drvType} linked to ${drvTarget}`,
                  };
                  updateActiveProject((prev) => ({
                    ...prev,
                    forecastConfig: {
                      ...prev.forecastConfig,
                      driverBased: {
                        drivers: [...prev.forecastConfig.driverBased.drivers, newDrv],
                      },
                    },
                  }));
                  setDrvName('');
                }}
                className="rounded bg-navy-800 px-3 py-1.5 text-xs font-semibold text-white"
              >
                + Add Driver
              </button>
            </div>
          </div>
        )}

        {activeMethod === 'percent_of_revenue' && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Revenue Growth (Annual %)
              </label>
              <input
                type="number"
                step="0.5"
                value={cfg.percentOfRevenue.projectedAnnualRevenueGrowth}
                onChange={(e) =>
                  updateActiveProject((prev) => ({
                    ...prev,
                    forecastConfig: {
                      ...prev.forecastConfig,
                      percentOfRevenue: {
                        ...prev.forecastConfig.percentOfRevenue,
                        projectedAnnualRevenueGrowth: Number(e.target.value) || 0,
                      },
                    },
                  }))
                }
                className="input-cell tabular-nums mt-1 w-full rounded px-2.5 py-1.5 text-sm"
              />
            </div>
            {(
              [
                ['cogsPct', 'COGS % of Rev'],
                ['salariesPct', 'Salaries % of Rev'],
                ['marketingPct', 'Marketing % of Rev'],
                ['rentPct', 'Rent % of Rev'],
                ['utilitiesPct', 'Utilities % of Rev'],
                ['adminPct', 'Admin % of Rev'],
                ['rndPct', 'R&D % of Rev'],
                ['techPct', 'Tech % of Rev'],
                ['otherOpexPct', 'Other OpEx %'],
              ] as const
            ).map(([k, lbl]) => (
              <div key={k}>
                <label className="block text-xs font-semibold text-slate-700">{lbl}</label>
                <input
                  type="number"
                  step="0.1"
                  value={cfg.percentOfRevenue.ratios[k]}
                  onChange={(e) =>
                    updateActiveProject((prev) => ({
                      ...prev,
                      forecastConfig: {
                        ...prev.forecastConfig,
                        percentOfRevenue: {
                          ...prev.forecastConfig.percentOfRevenue,
                          ratios: {
                            ...prev.forecastConfig.percentOfRevenue.ratios,
                            [k]: Number(e.target.value) || 0,
                          },
                        },
                      },
                    }))
                  }
                  className="input-cell tabular-nums mt-1 w-full rounded px-2.5 py-1.5 text-sm"
                />
              </div>
            ))}
          </div>
        )}

        {activeMethod === 'moving_average' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Moving Average Window
              </label>
              <select
                value={cfg.movingAverage.window}
                onChange={(e) => {
                  const val = e.target.value;
                  updateActiveProject((prev) => ({
                    ...prev,
                    forecastConfig: {
                      ...prev.forecastConfig,
                      movingAverage: {
                        ...prev.forecastConfig.movingAverage,
                        window: val === 'custom' ? 'custom' : (Number(val) as 3 | 6 | 12),
                      },
                    },
                  }));
                }}
                className="input-cell mt-1 w-full rounded px-3 py-1.5 text-sm"
              >
                <option value={3}>3-Month Moving Average</option>
                <option value={6}>6-Month Moving Average</option>
                <option value={12}>12-Month Moving Average</option>
                <option value="custom">Custom Window</option>
              </select>
            </div>
            {cfg.movingAverage.window === 'custom' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Custom Period Length (Months)
                </label>
                <input
                  type="number"
                  min={1}
                  max={36}
                  value={cfg.movingAverage.customWindow}
                  onChange={(e) =>
                    updateActiveProject((prev) => ({
                      ...prev,
                      forecastConfig: {
                        ...prev.forecastConfig,
                        movingAverage: {
                          ...prev.forecastConfig.movingAverage,
                          customWindow: Math.max(1, Number(e.target.value) || 1),
                        },
                      },
                    }))
                  }
                  className="input-cell tabular-nums mt-1 w-full rounded px-3 py-1.5 text-sm"
                />
              </div>
            )}
          </div>
        )}

        {activeMethod === 'exponential_smoothing' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Smoothing Parameter Alpha (&alpha; = {cfg.exponentialSmoothing.alpha.toFixed(2)})
              </label>
              <input
                type="range"
                min={0.05}
                max={0.95}
                step={0.05}
                value={cfg.exponentialSmoothing.alpha}
                onChange={(e) =>
                  updateActiveProject((prev) => ({
                    ...prev,
                    forecastConfig: {
                      ...prev.forecastConfig,
                      exponentialSmoothing: { alpha: Number(e.target.value) },
                    },
                  }))
                }
                className="mt-2 w-full"
              />
              <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                <span>0.05 (High Smoothing)</span>
                <span>0.95 (Reactive)</span>
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs sm:col-span-2">
              <div className="font-bold text-navy-900">Model Diagnostics (Single Exponential Smoothing)</div>
              <div className="mt-1 text-slate-700">
                Higher &alpha; places greater weight on recent revenue periods; lower &alpha; dampens short-term volatility.
              </div>
              {forecastOut.smoothingStats && (
                <div className="mt-2 flex gap-6 font-semibold text-navy-800">
                  <span>MAPE: {forecastOut.smoothingStats.mape.toFixed(2)}%</span>
                  <span>MSE: {Math.round(forecastOut.smoothingStats.mse).toLocaleString()}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {activeMethod === 'linear_regression' && forecastOut.regressionStats && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
            <div className="rounded border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Regression Equation</div>
              <div className="mt-1 text-sm font-bold text-navy-900">
                {forecastOut.regressionStats.equation}
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Slope (Monthly Trend)</div>
              <div className="tabular-nums mt-1 text-sm font-bold text-navy-900">
                {fmtC(forecastOut.regressionStats.slope)} / period
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Intercept &amp; R-Squared</div>
              <div className="tabular-nums mt-1 text-sm font-bold text-navy-900">
                b = {fmtC(forecastOut.regressionStats.intercept)} | R&sup2; ={' '}
                {forecastOut.regressionStats.rSquared.toFixed(4)}
              </div>
            </div>
            <div className="rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <div className="font-bold">Methodological Limitation</div>
              <div className="mt-0.5">{forecastOut.regressionStats.caveat}</div>
            </div>
          </div>
        )}

        {activeMethod === 'seasonal' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Base Annual Growth Rate (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={cfg.seasonal.baseAnnualGrowth}
                  onChange={(e) =>
                    updateActiveProject((prev) => ({
                      ...prev,
                      forecastConfig: {
                        ...prev.forecastConfig,
                        seasonal: {
                          ...prev.forecastConfig.seasonal,
                          baseAnnualGrowth: Number(e.target.value) || 0,
                        },
                      },
                    }))
                  }
                  className="input-cell tabular-nums mt-1 w-full rounded px-3 py-1.5 text-sm"
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={cfg.seasonal.useCalculatedIndices}
                    onChange={(e) =>
                      updateActiveProject((prev) => ({
                        ...prev,
                        forecastConfig: {
                          ...prev.forecastConfig,
                          seasonal: {
                            ...prev.forecastConfig.seasonal,
                            useCalculatedIndices: e.target.checked,
                          },
                        },
                      }))
                    }
                  />
                  <span>Automatically calculate monthly seasonal indices from historical data</span>
                </label>
              </div>
            </div>

            {forecastOut.seasonalStats && (
              <div>
                <div className="mb-1.5 text-xs font-bold text-navy-900">
                  Monthly Seasonal Indices (1.00 = Average Month)
                </div>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-12">
                  {forecastOut.seasonalStats.monthlyIndices.map((idxVal, mIdx) => {
                    const activeVal = cfg.seasonal.useCalculatedIndices
                      ? idxVal
                      : cfg.seasonal.customMonthlyIndices[mIdx] ?? 1;
                    return (
                      <div key={mIdx} className="rounded border border-slate-200 bg-slate-50 p-2 text-center">
                        <div className="text-[11px] font-bold text-slate-500">M{mIdx + 1}</div>
                        <input
                          type="number"
                          step="0.01"
                          disabled={cfg.seasonal.useCalculatedIndices}
                          value={Number(activeVal.toFixed(2))}
                          onChange={(e) => {
                            const next = [...cfg.seasonal.customMonthlyIndices];
                            next[mIdx] = Number(e.target.value) || 1;
                            updateActiveProject((prev) => ({
                              ...prev,
                              forecastConfig: {
                                ...prev.forecastConfig,
                                seasonal: {
                                  ...prev.forecastConfig.seasonal,
                                  customMonthlyIndices: next,
                                },
                              },
                            }));
                          }}
                          className="input-cell tabular-nums mt-1 w-full rounded px-1 py-0.5 text-center text-xs disabled:bg-white"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {activeMethod === 'run_rate' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Run-Rate Measurement Basis
              </label>
              <select
                value={cfg.runRate.basis}
                onChange={(e) =>
                  updateActiveProject((prev) => ({
                    ...prev,
                    forecastConfig: {
                      ...prev.forecastConfig,
                      runRate: {
                        ...prev.forecastConfig.runRate,
                        basis: e.target.value as
                          | 'latest_month'
                          | 'latest_quarter'
                          | 'last_3_months_avg',
                      },
                    },
                  }))
                }
                className="input-cell mt-1 w-full rounded px-3 py-1.5 text-sm"
              >
                <option value="latest_month">Latest Month Run Rate</option>
                <option value="latest_quarter">Latest Quarter Average</option>
                <option value="last_3_months_avg">Trailing 3-Month Average</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Annualized Growth Adjustment (%)
              </label>
              <input
                type="number"
                step="0.5"
                value={cfg.runRate.annualizedGrowthAdjustment}
                onChange={(e) =>
                  updateActiveProject((prev) => ({
                    ...prev,
                    forecastConfig: {
                      ...prev.forecastConfig,
                      runRate: {
                        ...prev.forecastConfig.runRate,
                        annualizedGrowthAdjustment: Number(e.target.value) || 0,
                      },
                    },
                  }))
                }
                className="input-cell tabular-nums mt-1 w-full rounded px-3 py-1.5 text-sm"
              />
            </div>
            {forecastOut.runRateStats && (
              <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="font-bold text-navy-900">{forecastOut.runRateStats.basisLabel}</div>
                <div className="mt-1 space-y-0.5 text-slate-700">
                  <div>Monthly Run Rate: <strong>{fmtC(forecastOut.runRateStats.monthlyRunRate)}</strong></div>
                  <div>Quarterly Run Rate: <strong>{fmtC(forecastOut.runRateStats.quarterlyRunRate)}</strong></div>
                  <div>Annualized Run Rate: <strong>{fmtC(forecastOut.runRateStats.annualizedRunRate)}</strong></div>
                </div>
              </div>
            )}
          </div>
        )}
      </SectionCard>

      {/* 3. Summary KPIs */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard label="Year-1 Forecasted Revenue" value={fmtC(yr1Sums.totalRevenue)} />
        <KpiCard
          label="Gross Profit"
          value={fmtC(yr1Sums.grossProfit)}
          subtext={`Margin: ${formatPercent(yr1Sums.grossProfitMargin, 1)}`}
        />
        <KpiCard label="Projected EBITDA" value={fmtC(yr1Sums.ebitda)} />
        <KpiCard
          label="Projected Net Income"
          value={fmtC(yr1Sums.netIncome)}
          subtext={`Net Margin: ${formatPercent(yr1Sums.netProfitMargin, 1)}`}
        />
        <KpiCard
          label="Horizon Ending Cash"
          value={fmtC(
            forecastOut.forecastSeries[forecastOut.forecastSeries.length - 1]
              ?.endingCashBalance ?? 0
          )}
          subtext={`CAPEX Plan: ${fmtC(yr1Sums.capex)}`}
        />
      </div>

      {/* 4. Visualizations */}
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <SectionCard
          title="Historical vs Forecast Trajectory"
          subtitle="Historical actuals strictly separated from projected periods"
          className="lg:col-span-2"
          rightSlot={
            <div className="flex rounded border border-slate-200 p-0.5 text-xs">
              {(['combo', 'line', 'bar', 'area'] as ChartVisualType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setChartType(t)}
                  className={`rounded px-2 py-1 capitalize ${
                    chartType === t ? 'bg-navy-800 text-white font-semibold' : 'text-slate-600'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          }
        >
          <FinancialSeriesChart
            data={chartData}
            xKey="period"
            chartType={chartType}
            currency={activeProject.currency}
            series={[
              { key: 'revenue', name: 'Revenue', color: '#1f304d', type: 'bar' },
              { key: 'cogs', name: 'COGS', color: '#94a3b8', type: 'bar' },
              { key: 'netIncome', name: 'Net Income', color: '#15803d', type: 'line' },
            ]}
          />
        </SectionCard>

        <SectionCard
          title="Year-1 Income Statement Bridge"
          subtitle="Revenue to Net Income waterfall"
        >
          <FinancialWaterfallChart
            currency={activeProject.currency}
            steps={[
              { label: 'Revenue', value: yr1Sums.totalRevenue, isTotal: true },
              { label: 'COGS', value: -yr1Sums.totalCogs },
              { label: 'Gross Profit', value: yr1Sums.grossProfit, isTotal: true },
              { label: 'OpEx', value: -yr1Sums.totalOperatingExpenses },
              { label: 'Tax & Int', value: -(yr1Sums.ebit - yr1Sums.netIncome) },
              { label: 'Net Income', value: yr1Sums.netIncome, isTotal: true },
            ]}
          />
        </SectionCard>
      </div>

      {/* 5. Detailed Forecast Financial Models Tabs */}
      <div className="mb-4 flex flex-wrap gap-2">
        {[
          { id: 'income_statement' as ModelViewTab, label: 'Revenue, Cost & OpEx Forecast' },
          { id: 'working_capital_capex' as ModelViewTab, label: 'Working Capital & CAPEX Plan' },
          { id: 'cash_flow' as ModelViewTab, label: 'Cash Flow Forecast' },
          { id: 'compare_methods' as ModelViewTab, label: 'Compare Methods Side-by-Side' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setModelTab(t.id)}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold ${
              modelTab === t.id
                ? 'bg-navy-800 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {modelTab === 'income_statement' && (
        <SectionCard
          title={`Forecast Results (${cfg.periodType.toUpperCase()})`}
          subtitle="Aggregated dynamically from underlying monthly model without losing assumptions"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-300 bg-navy-900 text-white">
                  <th className="px-3 py-2">Period</th>
                  <th className="px-3 py-2">Origin</th>
                  <th className="px-3 py-2 text-right">Revenue</th>
                  <th className="px-3 py-2 text-right">Growth %</th>
                  <th className="px-3 py-2 text-right">COGS</th>
                  <th className="px-3 py-2 text-right">Gross Profit</th>
                  <th className="px-3 py-2 text-right">GM %</th>
                  <th className="px-3 py-2 text-right">OpEx</th>
                  <th className="px-3 py-2 text-right">EBITDA</th>
                  <th className="px-3 py-2 text-right">Net Income</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {aggregatedHistorical.slice(-4).map((row) => (
                  <tr key={`h-${row.label}`} className="bg-slate-50/70">
                    <td className="px-3 py-2 font-semibold text-slate-700">{row.label}</td>
                    <td className="px-3 py-2">
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                        Historical
                      </span>
                    </td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(row.totalRevenue)}</td>
                    <td className="tabular-nums px-3 py-2 text-right">
                      {row.growthPct !== null ? formatPercent(row.growthPct, 1, true) : '—'}
                    </td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(row.totalCogs)}</td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(row.grossProfit)}</td>
                    <td className="tabular-nums px-3 py-2 text-right">
                      {formatPercent(row.grossProfitMargin, 1)}
                    </td>
                    <td className="tabular-nums px-3 py-2 text-right">
                      {fmtC(row.totalOperatingExpenses)}
                    </td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(row.ebitda)}</td>
                    <td className="tabular-nums px-3 py-2 text-right font-semibold">
                      {fmtC(row.netIncome)}
                    </td>
                  </tr>
                ))}
                {aggregatedForecast.map((row) => (
                  <tr key={`f-${row.label}`} className="hover:bg-navy-50/40">
                    <td className="px-3 py-2 font-bold text-navy-900">{row.label}</td>
                    <td className="px-3 py-2">
                      <span className="rounded bg-navy-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-navy-800">
                        Forecast
                      </span>
                    </td>
                    <td className="tabular-nums px-3 py-2 text-right font-bold text-navy-900">
                      {fmtC(row.totalRevenue)}
                    </td>
                    <td className="tabular-nums px-3 py-2 text-right">
                      {row.growthPct !== null ? formatPercent(row.growthPct, 1, true) : '—'}
                    </td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(row.totalCogs)}</td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(row.grossProfit)}</td>
                    <td className="tabular-nums px-3 py-2 text-right">
                      {formatPercent(row.grossProfitMargin, 1)}
                    </td>
                    <td className="tabular-nums px-3 py-2 text-right">
                      {fmtC(row.totalOperatingExpenses)}
                    </td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(row.ebitda)}</td>
                    <td className="tabular-nums px-3 py-2 text-right font-bold text-navy-900">
                      {fmtC(row.netIncome)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {modelTab === 'working_capital_capex' && (
        <div className="space-y-6">
          <SectionCard
            title="Capital Expenditure & Opening Balance Inputs"
            subtitle="Drives monthly depreciation, investing cash outflows, and ending cash continuity"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-5">
              {(
                [
                  ['beginningCashBalance', 'Opening Cash Balance'],
                  ['grossFixedAssetsOpening', 'Opening Gross Fixed Assets'],
                  ['capitalInvestments', 'Annual Capital Investments'],
                  ['equipmentPurchases', 'Annual Equipment Purchases'],
                  ['assetAcquisitions', 'Annual Asset Acquisitions'],
                ] as const
              ).map(([k, lbl]) => (
                <div key={k}>
                  <label className="block text-xs font-semibold text-slate-700">{lbl}</label>
                  <input
                    type="number"
                    value={cfg.workingCapitalAndCapex[k]}
                    onChange={(e) =>
                      updateActiveProject((prev) => ({
                        ...prev,
                        forecastConfig: {
                          ...prev.forecastConfig,
                          workingCapitalAndCapex: {
                            ...prev.forecastConfig.workingCapitalAndCapex,
                            [k]: Number(e.target.value) || 0,
                          },
                        },
                      }))
                    }
                    className="input-cell tabular-nums mt-1 w-full rounded px-2.5 py-1.5 text-sm"
                  />
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard
            title="Working Capital & CAPEX Schedule"
            subtitle="Derived from DSO, DPO, DIO assumptions and scheduled capital additions"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-300 bg-navy-900 text-white">
                    <th className="px-3 py-2">Period</th>
                    <th className="px-3 py-2 text-right">Accounts Receivable</th>
                    <th className="px-3 py-2 text-right">Inventory</th>
                    <th className="px-3 py-2 text-right">Accounts Payable</th>
                    <th className="px-3 py-2 text-right">Working Capital</th>
                    <th className="px-3 py-2 text-right">CAPEX</th>
                    <th className="px-3 py-2 text-right">D&amp;A</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {forecastOut.forecastSeries.map((p) => (
                    <tr key={p.period}>
                      <td className="px-3 py-2 font-semibold">{p.period}</td>
                      <td className="tabular-nums px-3 py-2 text-right">{fmtC(p.accountsReceivable)}</td>
                      <td className="tabular-nums px-3 py-2 text-right">{fmtC(p.inventory)}</td>
                      <td className="tabular-nums px-3 py-2 text-right">{fmtC(p.accountsPayable)}</td>
                      <td className="tabular-nums px-3 py-2 text-right font-bold">{fmtC(p.workingCapital)}</td>
                      <td className="tabular-nums px-3 py-2 text-right">{fmtC(p.capex)}</td>
                      <td className="tabular-nums px-3 py-2 text-right">{fmtC(p.depreciationAndAmortization)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {modelTab === 'cash_flow' && (
        <SectionCard
          title="Cash Flow Forecast"
          subtitle="Beginning Cash + Operating Cash Flow + Investing Cash Flow + Financing Cash Flow = Ending Cash"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-300 bg-navy-900 text-white">
                  <th className="px-3 py-2">Period</th>
                  <th className="px-3 py-2 text-right">Beginning Cash</th>
                  <th className="px-3 py-2 text-right">Operating CF</th>
                  <th className="px-3 py-2 text-right">Investing CF</th>
                  <th className="px-3 py-2 text-right">Financing CF</th>
                  <th className="px-3 py-2 text-right">Net Change</th>
                  <th className="px-3 py-2 text-right">Ending Cash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {forecastOut.forecastSeries.map((p) => (
                  <tr key={p.period}>
                    <td className="px-3 py-2 font-semibold">{p.period}</td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(p.beginningCashBalance)}</td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(p.operatingCashFlowComputed)}</td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(p.investingCashFlow)}</td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(p.financingCashFlow)}</td>
                    <td
                      className={`tabular-nums px-3 py-2 text-right font-semibold ${
                        p.netChangeInCash >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {fmtC(p.netChangeInCash)}
                    </td>
                    <td className="tabular-nums px-3 py-2 text-right font-bold text-navy-900">
                      {fmtC(p.endingCashBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {modelTab === 'compare_methods' && (
        <SectionCard
          title="Forecasting Method Comparison (Same Project Dataset)"
          subtitle="Select methods to evaluate Year-1 financial projections side by side"
          rightSlot={
            <div className="flex flex-wrap gap-1.5">
              {METHOD_OPTIONS.map((m) => {
                const selected = compareSelection.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setCompareSelection((prev) =>
                        prev.includes(m.id)
                          ? prev.filter((x) => x !== m.id)
                          : [...prev, m.id]
                      )
                    }
                    className={`rounded border px-2 py-1 text-[11px] font-semibold ${
                      selected
                        ? 'border-navy-800 bg-navy-800 text-white'
                        : 'border-slate-300 bg-white text-slate-600'
                    }`}
                  >
                    {m.label.replace(/^[A-J]\.\s/, '')}
                  </button>
                );
              })}
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-300 bg-navy-900 text-white">
                  <th className="px-3 py-2">Forecasting Method</th>
                  <th className="px-3 py-2 text-right">Year-1 Revenue</th>
                  <th className="px-3 py-2 text-right">Year-1 COGS</th>
                  <th className="px-3 py-2 text-right">Year-1 OpEx</th>
                  <th className="px-3 py-2 text-right">Year-1 EBITDA</th>
                  <th className="px-3 py-2 text-right">Year-1 Net Income</th>
                  <th className="px-3 py-2 text-right">Ending Cash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comparisonRows.map((r) => (
                  <tr key={r.method} className={r.method === activeMethod ? 'bg-navy-50/60 font-bold' : ''}>
                    <td className="px-3 py-2">
                      <span className="inline-flex items-center gap-1.5">
                        <BarChart3 className="h-3.5 w-3.5 text-navy-600" />
                        {METHOD_OPTIONS.find((m) => m.id === r.method)?.label}
                      </span>
                    </td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(r.year1Revenue)}</td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(r.year1Cogs)}</td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(r.year1Opex)}</td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(r.year1Ebitda)}</td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(r.year1NetIncome)}</td>
                    <td className="tabular-nums px-3 py-2 text-right">{fmtC(r.endingCash)}</td>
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
