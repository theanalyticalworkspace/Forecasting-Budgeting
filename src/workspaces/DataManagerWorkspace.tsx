import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  Sliders,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { SectionCard, WorkspaceHeader } from '../components/ui/Primitives';
import { useFpa } from '../context/FpaContext';
import {
  autoSuggestMapping,
  generateTemplateWorkbookBlob,
  ParsedTabularDataset,
  parseCsvText,
  parseSpreadsheetBuffer,
  TARGET_IMPORT_FIELDS,
  TEMPLATE_METADATA,
  TemplateType,
  validateAndTransformImport,
} from '../engine/dataImportEngine';
import { runForecastEngine } from '../engine/forecastEngine';
import { computeStatementSeries, sumStatementSeries } from '../engine/statementMath';
import {
  CustomAssumption,
  FinancialAssumptions,
  PeriodFinancialRecord,
} from '../types/fpa';
import { formatCurrency, uid } from '../utils/formatters';

type TabId = 'import' | 'templates' | 'grid' | 'assumptions';

const ASSUMPTION_META: Array<{
  key: keyof Omit<FinancialAssumptions, 'customAssumptions'>;
  label: string;
  applicableItem: string;
  scope: 'Monthly' | 'Annual' | 'Working Capital';
  unit: '%' | 'days';
  description: string;
}> = [
  {
    key: 'revenueGrowthRate',
    label: 'Revenue Growth Rate',
    applicableItem: 'Total Revenue',
    scope: 'Annual',
    unit: '%',
    description: 'Baseline annual top-line growth rate applied in target and trend projections.',
  },
  {
    key: 'salesVolumeGrowth',
    label: 'Sales Volume Growth',
    applicableItem: 'Units Sold / Accounts',
    scope: 'Annual',
    unit: '%',
    description: 'Annualized unit volume growth assumption.',
  },
  {
    key: 'sellingPriceChange',
    label: 'Selling Price Change',
    applicableItem: 'Average Selling Price',
    scope: 'Annual',
    unit: '%',
    description: 'Expected annual change in unit pricing.',
  },
  {
    key: 'inflationRate',
    label: 'General Inflation Rate',
    applicableItem: 'Rent & Escalating Costs',
    scope: 'Annual',
    unit: '%',
    description: 'Annual price index applied to inflation-linked operating costs.',
  },
  {
    key: 'salaryGrowthRate',
    label: 'Salary Growth Rate',
    applicableItem: 'Salaries & Wages',
    scope: 'Annual',
    unit: '%',
    description: 'Annual compensation escalation rate across salaried headcount.',
  },
  {
    key: 'cogsPercent',
    label: 'COGS Percentage of Revenue',
    applicableItem: 'Cost of Goods Sold',
    scope: 'Monthly',
    unit: '%',
    description: 'Direct labor, raw materials, and production costs as a share of revenue.',
  },
  {
    key: 'opexGrowthRate',
    label: 'Operating Expense Growth',
    applicableItem: 'General Operating Expenses',
    scope: 'Annual',
    unit: '%',
    description: 'Annual growth rate for administrative, technology, and utility expenses.',
  },
  {
    key: 'marketingGrowthRate',
    label: 'Marketing Spending Growth',
    applicableItem: 'Marketing Expenses',
    scope: 'Annual',
    unit: '%',
    description: 'Annual growth rate for demand generation and brand spending.',
  },
  {
    key: 'interestRate',
    label: 'Interest Rate',
    applicableItem: 'Interest Expense',
    scope: 'Annual',
    unit: '%',
    description: 'Effective annual interest rate on debt obligations.',
  },
  {
    key: 'taxRate',
    label: 'Effective Income Tax Rate',
    applicableItem: 'Income Tax Expense',
    scope: 'Annual',
    unit: '%',
    description: 'Statutory/effective corporate tax rate applied when Profit Before Tax > 0.',
  },
  {
    key: 'depreciationRate',
    label: 'Depreciation Rate',
    applicableItem: 'Depreciation & Amortization',
    scope: 'Annual',
    unit: '%',
    description: 'Annual depreciation rate applied to gross fixed assets & CAPEX additions.',
  },
  {
    key: 'dsoDays',
    label: 'Days Sales Outstanding (DSO)',
    applicableItem: 'Accounts Receivable',
    scope: 'Working Capital',
    unit: 'days',
    description: 'Average customer collection period used to derive projected Accounts Receivable.',
  },
  {
    key: 'dpoDays',
    label: 'Days Payable Outstanding (DPO)',
    applicableItem: 'Accounts Payable',
    scope: 'Working Capital',
    unit: 'days',
    description: 'Average supplier payment period used to derive projected Accounts Payable.',
  },
  {
    key: 'dioDays',
    label: 'Days Inventory Outstanding (DIO)',
    applicableItem: 'Inventory',
    scope: 'Working Capital',
    unit: 'days',
    description: 'Average inventory holding period used to derive projected Inventory.',
  },
];

export const DataManagerWorkspace: React.FC = () => {
  const { activeProject, updateActiveProject } = useFpa();
  const [tab, setTab] = useState<TabId>('import');

  // Import Wizard state
  const [importTarget, setImportTarget] = useState<'historical' | 'actual'>('historical');
  const [importMode, setImportMode] = useState<'replace' | 'merge'>('replace');
  const [parsedDataset, setParsedDataset] = useState<ParsedTabularDataset | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [mapping, setMapping] = useState<Record<string, keyof PeriodFinancialRecord | ''>>({});
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  // Editable grid state
  const [gridDataset, setGridDataset] = useState<'historical' | 'actual'>('historical');
  const [newPeriodInput, setNewPeriodInput] = useState(`${activeProject.financialYear}-01`);

  // Custom assumption form
  const [caName, setCaName] = useState('');
  const [caItem, setCaItem] = useState('Total Revenue');
  const [caUnit, setCaUnit] = useState<CustomAssumption['unit']>('%');
  const [caScope, setCaScope] = useState<CustomAssumption['periodScope']>('annual');
  const [caVal, setCaVal] = useState(0);
  const [caDesc, setCaDesc] = useState('');

  const fmtC = (val: number) =>
    formatCurrency(val, activeProject.currency, activeProject.decimalPrecision);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setImportFeedback(null);

    try {
      let ds: ParsedTabularDataset;
      if (file.name.toLowerCase().endsWith('.csv')) {
        const txt = await file.text();
        ds = parseCsvText(txt);
      } else {
        const buf = await file.arrayBuffer();
        ds = await parseSpreadsheetBuffer(buf);
      }
      setParsedDataset(ds);
      setMapping(autoSuggestMapping(ds.headers));
    } catch (err) {
      setImportFeedback(
        `Failed to parse file: ${err instanceof Error ? err.message : 'Unknown error'}`
      );
    }
  };

  const validationPreview = useMemo(() => {
    if (!parsedDataset) return null;
    return validateAndTransformImport(
      parsedDataset,
      mapping,
      importTarget,
      activeProject.currency
    );
  }, [parsedDataset, mapping, importTarget, activeProject.currency]);

  const handleCommitImport = () => {
    if (!validationPreview) return;
    const errors = validationPreview.issues.filter((i) => i.severity === 'error');
    if (errors.length > 0 && validationPreview.records.length === 0) {
      setImportFeedback('Resolve fatal errors before importing.');
      return;
    }

    updateActiveProject(
      (prev) => {
        const existing = importTarget === 'historical' ? prev.historicalData : prev.actualData;
        let nextRecords: PeriodFinancialRecord[];
        if (importMode === 'replace') {
          nextRecords = validationPreview.records;
        } else {
          const mapByPeriod = new Map(existing.map((r) => [r.period, r]));
          validationPreview.records.forEach((r) => mapByPeriod.set(r.period, r));
          nextRecords = Array.from(mapByPeriod.values()).sort((a, b) =>
            a.period.localeCompare(b.period)
          );
        }
        return importTarget === 'historical'
          ? { ...prev, historicalData: nextRecords }
          : { ...prev, actualData: nextRecords };
      },
      {
        action: `Imported ${importTarget === 'historical' ? 'Historical' : 'Actual'} Data`,
        details: `${validationPreview.records.length} period record(s) from ${fileName} (${importMode}).`,
      }
    );

    setImportFeedback(
      `Imported ${validationPreview.records.length} validated record(s) into ${
        importTarget === 'historical' ? 'Historical Data' : 'Actual Financial Results'
      }.`
    );
  };

  const handleDownloadTemplate = async (type: TemplateType) => {
    const blob = await generateTemplateWorkbookBlob(type);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `the_analytical_workspace_${type}_template.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Editable grid helpers
  const activeRecords =
    gridDataset === 'historical' ? activeProject.historicalData : activeProject.actualData;
  const computedGridSeries = useMemo(
    () =>
      computeStatementSeries(
        [...activeRecords].sort((a, b) => a.period.localeCompare(b.period)),
        activeProject.assumptions
      ),
    [activeRecords, activeProject.assumptions]
  );

  const handleGridCellEdit = (
    period: string,
    field: keyof PeriodFinancialRecord,
    value: number
  ) => {
    updateActiveProject((prev) => {
      const targetList =
        gridDataset === 'historical' ? prev.historicalData : prev.actualData;
      const updated = targetList.map((r) =>
        r.period === period ? { ...r, [field]: Number.isFinite(value) ? value : 0 } : r
      );
      return gridDataset === 'historical'
        ? { ...prev, historicalData: updated }
        : { ...prev, actualData: updated };
    });
  };

  const handleAddGridRow = (e: React.FormEvent) => {
    e.preventDefault();
    const match = newPeriodInput.trim().match(/^(\d{4})-(\d{2})$/);
    if (!match) return;
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) return;
    if (activeRecords.some((r) => r.period === newPeriodInput.trim())) return;

    const newRec: PeriodFinancialRecord = {
      period: newPeriodInput.trim(),
      year,
      month,
      quarter: Math.ceil(month / 3),
      dataOrigin: gridDataset,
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

    updateActiveProject(
      (prev) => {
        const list = gridDataset === 'historical' ? prev.historicalData : prev.actualData;
        const next = [...list, newRec].sort((a, b) => a.period.localeCompare(b.period));
        return gridDataset === 'historical'
          ? { ...prev, historicalData: next }
          : { ...prev, actualData: next };
      },
      {
        action: `Added ${gridDataset} period`,
        details: `Added editable period row ${newPeriodInput.trim()}.`,
      }
    );
  };

  const handleDeleteGridRow = (period: string) => {
    updateActiveProject((prev) => {
      const list = gridDataset === 'historical' ? prev.historicalData : prev.actualData;
      const next = list.filter((r) => r.period !== period);
      return gridDataset === 'historical'
        ? { ...prev, historicalData: next }
        : { ...prev, actualData: next };
    });
  };

  // Forecast impact summary for Assumptions tab
  const forecastImpact = useMemo(() => {
    const out = runForecastEngine(activeProject);
    return sumStatementSeries(out.forecastSeries.slice(0, 12));
  }, [activeProject]);

  const handleAddCustomAssumption = (e: React.FormEvent) => {
    e.preventDefault();
    if (!caName.trim()) return;
    updateActiveProject(
      (prev) => ({
        ...prev,
        assumptions: {
          ...prev.assumptions,
          customAssumptions: [
            ...prev.assumptions.customAssumptions,
            {
              id: uid('ca'),
              name: caName.trim(),
              description: caDesc.trim() || `Custom assumption for ${caItem}.`,
              applicableItem: caItem,
              unit: caUnit,
              periodScope: caScope,
              value: Number(caVal) || 0,
            },
          ],
        },
      }),
      { action: 'Custom Assumption Added', details: `Added "${caName.trim()}" (${caVal}${caUnit}).` }
    );
    setCaName('');
    setCaDesc('');
    setCaVal(0);
  };

  return (
    <div>
      <WorkspaceHeader
        title="Data & Assumptions Manager"
        purpose="Import Excel/CSV datasets, download official templates, edit historical or actual records, and manage model assumptions."
        badge={`${activeProject.historicalData.length} Hist / ${activeProject.actualData.length} Actual`}
      />

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'import' as TabId, label: 'Import Excel / CSV', icon: Upload },
          { id: 'templates' as TabId, label: 'Official Input Templates (8)', icon: FileSpreadsheet },
          { id: 'grid' as TabId, label: 'Editable Financial Data Grid', icon: Plus },
          { id: 'assumptions' as TabId, label: 'Financial Assumptions Manager', icon: Sliders },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-semibold transition ${
                active
                  ? 'bg-navy-800 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: IMPORT WIZARD */}
      {tab === 'import' && (
        <div className="space-y-6">
          <SectionCard
            title="Step 1: Upload Financial Dataset (.xlsx or .csv)"
            subtitle="Imported data is strictly validated for missing values, duplicate periods, invalid numbers, dates, currency consistency, and formula errors."
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Target Dataset</label>
                <select
                  value={importTarget}
                  onChange={(e) => setImportTarget(e.target.value as 'historical' | 'actual')}
                  className="input-cell mt-1 w-full rounded px-3 py-2 text-sm"
                >
                  <option value="historical">Historical Financial Data</option>
                  <option value="actual">Actual Financial Results (Current FY)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Import Action</label>
                <select
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value as 'replace' | 'merge')}
                  className="input-cell mt-1 w-full rounded px-3 py-2 text-sm"
                >
                  <option value="replace">Replace Existing Dataset</option>
                  <option value="merge">Merge / Update Matching Periods</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Select File (.xlsx, .csv)</label>
                <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded border border-dashed border-navy-400 bg-navy-50 px-3 py-2 text-sm font-semibold text-navy-900 hover:bg-navy-100">
                  <Upload className="h-4 w-4" />
                  <span>{fileName || 'Choose Excel or CSV File'}</span>
                  <input
                    type="file"
                    accept=".csv,.xlsx"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {importFeedback && (
              <div className="mt-4 rounded border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-900">
                {importFeedback}
              </div>
            )}
          </SectionCard>

          {parsedDataset && validationPreview && (
            <>
              <SectionCard
                title="Step 2: Map Columns to Financial Line Items"
                subtitle={`Detected ${parsedDataset.headers.length} column(s) and ${parsedDataset.rows.length} row(s).`}
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {parsedDataset.headers.map((h) => (
                    <div key={h} className="rounded border border-slate-200 bg-slate-50 p-2.5">
                      <div className="text-xs font-bold text-navy-900">Source: {h}</div>
                      <select
                        value={mapping[h] ?? ''}
                        onChange={(e) =>
                          setMapping((prev) => ({
                            ...prev,
                            [h]: e.target.value as keyof PeriodFinancialRecord | '',
                          }))
                        }
                        className="input-cell mt-1.5 w-full rounded px-2 py-1 text-xs"
                      >
                        <option value="">-- Ignore Column --</option>
                        {TARGET_IMPORT_FIELDS.map((f) => (
                          <option key={f.key} value={f.key}>
                            {f.label} {f.required ? '*' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </SectionCard>

              <SectionCard
                title="Step 3: Validation Report & Data Preview"
                subtitle={`${validationPreview.records.length} valid period(s) ready for import | ${validationPreview.issues.length} validation notice(s)`}
                rightSlot={
                  <button
                    type="button"
                    onClick={handleCommitImport}
                    disabled={validationPreview.records.length === 0}
                    className="rounded bg-navy-800 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-900 disabled:opacity-50"
                  >
                    Confirm &amp; Import {validationPreview.records.length} Record(s)
                  </button>
                }
              >
                {validationPreview.issues.length > 0 ? (
                  <div className="mb-4 max-h-52 space-y-2 overflow-y-auto">
                    {validationPreview.issues.map((issue, idx) => (
                      <div
                        key={idx}
                        className={`flex items-start gap-2.5 rounded border p-2.5 text-xs ${
                          issue.severity === 'error'
                            ? 'border-rose-200 bg-rose-50 text-rose-900'
                            : 'border-amber-200 bg-amber-50 text-amber-900'
                        }`}
                      >
                        {issue.severity === 'error' ? (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                        ) : (
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                        )}
                        <div>
                          <div className="font-bold">
                            Row {issue.rowIndex} ({issue.field}): {issue.message}
                          </div>
                          <div className="mt-0.5 opacity-90">Suggestion: {issue.suggestion}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mb-4 flex items-center gap-2 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    <span>All rows passed validation checks with zero errors or warnings.</span>
                  </div>
                )}

                {validationPreview.records.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 font-bold text-navy-900">
                          <th className="px-3 py-2">Period</th>
                          <th className="px-3 py-2 text-right">Product Rev</th>
                          <th className="px-3 py-2 text-right">Service Rev</th>
                          <th className="px-3 py-2 text-right">Subscription Rev</th>
                          <th className="px-3 py-2 text-right">Salaries</th>
                          <th className="px-3 py-2 text-right">Marketing</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {validationPreview.records.slice(0, 12).map((r) => (
                          <tr key={r.period}>
                            <td className="px-3 py-1.5 font-semibold">{r.period}</td>
                            <td className="tabular-nums px-3 py-1.5 text-right">{fmtC(r.productRevenue)}</td>
                            <td className="tabular-nums px-3 py-1.5 text-right">{fmtC(r.serviceRevenue)}</td>
                            <td className="tabular-nums px-3 py-1.5 text-right">{fmtC(r.subscriptionRevenue)}</td>
                            <td className="tabular-nums px-3 py-1.5 text-right">{fmtC(r.salariesWages)}</td>
                            <td className="tabular-nums px-3 py-1.5 text-right">{fmtC(r.marketingExpenses)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </SectionCard>
            </>
          )}
        </div>
      )}

      {/* TAB 2: OFFICIAL TEMPLATES */}
      {tab === 'templates' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(Object.keys(TEMPLATE_METADATA) as TemplateType[]).map((key) => {
            const meta = TEMPLATE_METADATA[key];
            return (
              <SectionCard
                key={key}
                title={meta.title}
                subtitle={meta.description}
                rightSlot={
                  <button
                    type="button"
                    onClick={() => handleDownloadTemplate(key)}
                    className="flex items-center gap-1.5 rounded bg-navy-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-900"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download .xlsx</span>
                  </button>
                }
              >
                <div className="text-xs text-slate-600">
                  <div className="mb-1.5 font-bold text-navy-900">Included Columns &amp; Formats:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {meta.columns.map((c) => (
                      <span
                        key={c.name}
                        className={`rounded border px-2 py-0.5 ${
                          c.required
                            ? 'border-navy-300 bg-navy-50 font-semibold text-navy-900'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                      >
                        {c.name} ({c.format})
                        {c.required ? ' *' : ''}
                      </span>
                    ))}
                  </div>
                </div>
              </SectionCard>
            );
          })}
        </div>
      )}

      {/* TAB 3: EDITABLE FINANCIAL GRID */}
      {tab === 'grid' && (
        <SectionCard
          title="Editable Historical & Actual Financial Data"
          subtitle="Yellow cells are editable inputs; gray columns calculate totals dynamically. Historical Data and Actual Results are stored separately."
          rightSlot={
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded border border-slate-300 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setGridDataset('historical')}
                  className={`rounded px-2.5 py-1 font-semibold ${
                    gridDataset === 'historical' ? 'bg-navy-800 text-white' : 'text-slate-700'
                  }`}
                >
                  Historical Data ({activeProject.historicalData.length})
                </button>
                <button
                  type="button"
                  onClick={() => setGridDataset('actual')}
                  className={`rounded px-2.5 py-1 font-semibold ${
                    gridDataset === 'actual' ? 'bg-navy-800 text-white' : 'text-slate-700'
                  }`}
                >
                  Actual Results ({activeProject.actualData.length})
                </button>
              </div>
              <form onSubmit={handleAddGridRow} className="flex items-center gap-1.5">
                <input
                  type="text"
                  placeholder="YYYY-MM"
                  value={newPeriodInput}
                  onChange={(e) => setNewPeriodInput(e.target.value)}
                  className="input-cell w-24 rounded px-2 py-1 text-xs"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1 rounded bg-navy-800 px-2.5 py-1 text-xs font-semibold text-white hover:bg-navy-900"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Row</span>
                </button>
              </form>
            </div>
          }
        >
          {computedGridSeries.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              No {gridDataset} rows recorded yet. Add a period row above (YYYY-MM) or import an Excel/CSV dataset.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-300 bg-navy-900 text-white">
                    <th className="px-2.5 py-2 text-left">Period</th>
                    <th className="px-2 py-2 text-right">Product Rev</th>
                    <th className="px-2 py-2 text-right">Service Rev</th>
                    <th className="px-2 py-2 text-right">Sub Rev</th>
                    <th className="px-2 py-2 text-right bg-navy-800">Total Rev (Calc)</th>
                    <th className="px-2 py-2 text-right">Direct Labor</th>
                    <th className="px-2 py-2 text-right">Raw Mat.</th>
                    <th className="px-2 py-2 text-right bg-navy-800">Gross Profit</th>
                    <th className="px-2 py-2 text-right">Salaries</th>
                    <th className="px-2 py-2 text-right">Marketing</th>
                    <th className="px-2 py-2 text-right">Rent</th>
                    <th className="px-2 py-2 text-right">R&amp;D</th>
                    <th className="px-2 py-2 text-right bg-navy-800">Net Income</th>
                    <th className="px-2 py-2 text-center">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {computedGridSeries.map((row) => (
                    <tr key={row.period}>
                      <td className="px-2.5 py-1.5 font-bold text-navy-900">{row.period}</td>
                      {(
                        [
                          'productRevenue',
                          'serviceRevenue',
                          'subscriptionRevenue',
                        ] as const
                      ).map((f) => (
                        <td key={f} className="p-1">
                          <input
                            type="number"
                            value={row[f]}
                            onChange={(e) => handleGridCellEdit(row.period, f, Number(e.target.value))}
                            className="input-cell tabular-nums w-24 rounded px-1.5 py-1 text-right text-xs"
                          />
                        </td>
                      ))}
                      <td className="calc-cell px-2 py-1.5 text-right font-bold">
                        {fmtC(row.totalRevenue)}
                      </td>
                      {(['directLabor', 'rawMaterials'] as const).map((f) => (
                        <td key={f} className="p-1">
                          <input
                            type="number"
                            value={row[f]}
                            onChange={(e) => handleGridCellEdit(row.period, f, Number(e.target.value))}
                            className="input-cell tabular-nums w-24 rounded px-1.5 py-1 text-right text-xs"
                          />
                        </td>
                      ))}
                      <td className="calc-cell px-2 py-1.5 text-right font-bold">
                        {fmtC(row.grossProfit)}
                      </td>
                      {(
                        [
                          'salariesWages',
                          'marketingExpenses',
                          'rent',
                          'researchAndDevelopment',
                        ] as const
                      ).map((f) => (
                        <td key={f} className="p-1">
                          <input
                            type="number"
                            value={row[f]}
                            onChange={(e) => handleGridCellEdit(row.period, f, Number(e.target.value))}
                            className="input-cell tabular-nums w-22 rounded px-1.5 py-1 text-right text-xs"
                          />
                        </td>
                      ))}
                      <td className="calc-cell px-2 py-1.5 text-right font-bold">
                        {fmtC(row.netIncome)}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteGridRow(row.period)}
                          className="text-rose-600 hover:text-rose-800"
                          title="Delete row"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {/* TAB 4: FINANCIAL ASSUMPTIONS MANAGER */}
      {tab === 'assumptions' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-500">12M Forecasted Revenue Impact</div>
              <div className="tabular-nums mt-1 text-xl font-bold text-navy-900">
                {fmtC(forecastImpact.totalRevenue)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-500">12M Forecasted Gross Profit</div>
              <div className="tabular-nums mt-1 text-xl font-bold text-navy-900">
                {fmtC(forecastImpact.grossProfit)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-500">12M Forecasted EBITDA</div>
              <div className="tabular-nums mt-1 text-xl font-bold text-navy-900">
                {fmtC(forecastImpact.ebitda)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-500">12M Forecasted Net Income</div>
              <div className="tabular-nums mt-1 text-xl font-bold text-navy-900">
                {fmtC(forecastImpact.netIncome)}
              </div>
            </div>
          </div>

          <SectionCard
            title="Core Financial Assumptions"
            subtitle="Changes update Forecasting, Scenario Planning, and Cash Flow models immediately."
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                    <th className="py-2 pr-3">Assumption</th>
                    <th className="py-2 pr-3">Applicable Financial Item</th>
                    <th className="py-2 pr-3">Scope</th>
                    <th className="py-2 pr-3 text-right">Value</th>
                    <th className="py-2 pl-3">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ASSUMPTION_META.map((meta) => (
                    <tr key={meta.key}>
                      <td className="py-2.5 pr-3 font-semibold text-navy-900">{meta.label}</td>
                      <td className="py-2.5 pr-3 text-xs text-slate-600">{meta.applicableItem}</td>
                      <td className="py-2.5 pr-3">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                          {meta.scope}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            step="0.1"
                            value={activeProject.assumptions[meta.key]}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              updateActiveProject((prev) => ({
                                ...prev,
                                assumptions: {
                                  ...prev.assumptions,
                                  [meta.key]: Number.isFinite(val) ? val : 0,
                                },
                              }));
                            }}
                            className="input-cell tabular-nums w-20 rounded px-2 py-1 text-right text-sm"
                          />
                          <span className="w-8 text-left text-xs text-slate-500">{meta.unit}</span>
                        </div>
                      </td>
                      <td className="py-2.5 pl-3 text-xs text-slate-600">{meta.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>

          <SectionCard
            title="Custom Assumptions"
            subtitle="Define organization-specific operational or financial assumptions"
          >
            {activeProject.assumptions.customAssumptions.length > 0 && (
              <div className="mb-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                      <th className="py-2">Name</th>
                      <th className="py-2">Applicable Item</th>
                      <th className="py-2">Scope</th>
                      <th className="py-2 text-right">Value</th>
                      <th className="py-2 pl-3">Description</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeProject.assumptions.customAssumptions.map((ca) => (
                      <tr key={ca.id}>
                        <td className="py-2 font-semibold text-navy-900">{ca.name}</td>
                        <td className="py-2 text-xs text-slate-600">{ca.applicableItem}</td>
                        <td className="py-2 text-xs capitalize">{ca.periodScope}</td>
                        <td className="py-2 text-right">
                          <input
                            type="number"
                            step="0.1"
                            value={ca.value}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              updateActiveProject((prev) => ({
                                ...prev,
                                assumptions: {
                                  ...prev.assumptions,
                                  customAssumptions: prev.assumptions.customAssumptions.map((x) =>
                                    x.id === ca.id ? { ...x, value: Number.isFinite(val) ? val : 0 } : x
                                  ),
                                },
                              }));
                            }}
                            className="input-cell tabular-nums w-20 rounded px-2 py-1 text-right text-xs"
                          />{' '}
                          <span className="text-xs text-slate-500">{ca.unit}</span>
                        </td>
                        <td className="py-2 pl-3 text-xs text-slate-600">{ca.description}</td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveProject((prev) => ({
                                ...prev,
                                assumptions: {
                                  ...prev.assumptions,
                                  customAssumptions: prev.assumptions.customAssumptions.filter(
                                    (x) => x.id !== ca.id
                                  ),
                                },
                              }))
                            }
                            className="text-rose-700 hover:underline text-xs"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <form onSubmit={handleAddCustomAssumption} className="grid grid-cols-1 gap-2 sm:grid-cols-6">
              <input
                type="text"
                required
                placeholder="Assumption Name"
                value={caName}
                onChange={(e) => setCaName(e.target.value)}
                className="input-cell rounded px-2.5 py-1.5 text-xs sm:col-span-2"
              />
              <input
                type="text"
                placeholder="Applicable Line Item"
                value={caItem}
                onChange={(e) => setCaItem(e.target.value)}
                className="input-cell rounded px-2.5 py-1.5 text-xs"
              />
              <select
                value={caUnit}
                onChange={(e) => setCaUnit(e.target.value as CustomAssumption['unit'])}
                className="input-cell rounded px-2 py-1.5 text-xs"
              >
                <option value="%">%</option>
                <option value="currency">Currency</option>
                <option value="units">Units</option>
                <option value="days">Days</option>
              </select>
              <input
                type="number"
                step="0.1"
                value={caVal}
                onChange={(e) => setCaVal(Number(e.target.value))}
                className="input-cell rounded px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded bg-navy-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-900"
              >
                Add Assumption
              </button>
              <input
                type="text"
                placeholder="Clear description of what this assumption models..."
                value={caDesc}
                onChange={(e) => setCaDesc(e.target.value)}
                className="input-cell rounded px-2.5 py-1.5 text-xs sm:col-span-5"
              />
              <select
                value={caScope}
                onChange={(e) => setCaScope(e.target.value as CustomAssumption['periodScope'])}
                className="input-cell rounded px-2 py-1.5 text-xs"
              >
                <option value="annual">Annual</option>
                <option value="quarterly">Quarterly</option>
                <option value="monthly">Monthly</option>
              </select>
            </form>
          </SectionCard>
        </div>
      )}
    </div>
  );
};
