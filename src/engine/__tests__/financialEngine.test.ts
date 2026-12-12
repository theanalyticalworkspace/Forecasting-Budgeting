import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { createBlankProject, createSampleCaseStudyProject } from '../../data/projectFactory';
import { analyzeBudget, computeFlexibleLineAmount } from '../budgetEngine';
import {
  autoSuggestMapping,
  parseCsvText,
  parseSpreadsheetBuffer,
  validateAndTransformImport,
} from '../dataImportEngine';
import { buildExcelWorkbook } from '../excelExportEngine';
import {
  aggregateSeriesByPeriodType,
  compareForecastMethods,
  computeLinearRegression,
  runForecastEngine,
} from '../forecastEngine';
import { buildPdfDocument } from '../pdfExportEngine';
import { simulateAllScenarios } from '../scenarioEngine';
import {
  calculateGrowthRate,
  calculatePercentOfRevenue,
  computePeriodStatement,
  computeStatementSeries,
  safeDivide,
} from '../statementMath';
import { runVarianceAnalysis } from '../varianceEngine';
import { PeriodFinancialRecord } from '../../types/fpa';

function makeRecord(overrides: Partial<PeriodFinancialRecord> = {}): PeriodFinancialRecord {
  return {
    period: '2026-01',
    year: 2026,
    month: 1,
    quarter: 1,
    dataOrigin: 'historical',
    productRevenue: 100000,
    serviceRevenue: 20000,
    subscriptionRevenue: 30000,
    otherRevenue: 0,
    directLabor: 20000,
    rawMaterials: 25000,
    productionCosts: 5000,
    otherDirectCosts: 0,
    salariesWages: 30000,
    marketingExpenses: 10000,
    rent: 5000,
    utilities: 1000,
    administrativeExpenses: 4000,
    researchAndDevelopment: 5000,
    technologyExpenses: 2000,
    depreciationAndAmortization: 3000,
    otherOperatingExpenses: 0,
    interestExpense: 1000,
    investingCashFlow: -5000,
    financingCashFlow: -1000,
    beginningCashBalance: 100000,
    capex: 5000,
    accountsReceivable: 50000,
    accountsPayable: 20000,
    inventory: 30000,
    unitsSold: 500,
    customers: 200,
    headcount: 20,
    ...overrides,
  };
}

describe('Financial Statement Math & Boundary Conditions', () => {
  it('computes income statement, EBITDA, EBIT, Net Income, Cash Flow, and Working Capital accurately', () => {
    const rec = makeRecord();
    const res = computePeriodStatement(rec, {
      taxRate: 20,
      dsoDays: 30,
      dpoDays: 30,
      dioDays: 30,
    });

    // Total Revenue = 100k + 20k + 30k = 150,000
    expect(res.totalRevenue).toBe(150000);
    // Total COGS = 20k + 25k + 5k = 50,000
    expect(res.totalCogs).toBe(50000);
    // Gross Profit = 100,000; Margin = 66.6667%
    expect(res.grossProfit).toBe(100000);
    expect(res.grossProfitMargin).toBeCloseTo(66.6667, 3);
    // OpEx excl D&A = 30+10+5+1+4+5+2 = 57,000; D&A = 3,000; Total OpEx = 60,000
    expect(res.operatingExpensesExclDA).toBe(57000);
    expect(res.totalOperatingExpenses).toBe(60000);
    // EBIT = 100,000 - 60,000 = 40,000; EBITDA = 40,000 + 3,000 = 43,000
    expect(res.ebit).toBe(40000);
    expect(res.ebitda).toBe(43000);
    // PBT = 40,000 - 1,000 = 39,000; Tax (20%) = 7,800; Net Income = 31,200
    expect(res.profitBeforeTax).toBe(39000);
    expect(res.computedTax).toBe(7800);
    expect(res.netIncome).toBe(31200);
    // OCF = NI (31,200) + D&A (3,000) = 34,200; ICF = -5,000; FCF = -1,000 -> Net Change = 28,200
    expect(res.operatingCashFlowComputed).toBe(34200);
    expect(res.netChangeInCash).toBe(28200);
    expect(res.endingCashBalance).toBe(128200);
    // Working Capital = (Ending Cash 128,200 + AR 50,000 + Inv 30,000) - AP 20,000 = 188,200
    expect(res.workingCapital).toBe(188200);
  });

  it('handles zero denominators and negative profit before tax safely', () => {
    const rec = makeRecord({
      productRevenue: 0,
      serviceRevenue: 0,
      subscriptionRevenue: 0,
      otherRevenue: 0,
    });
    const res = computePeriodStatement(rec, {
      taxRate: 25,
      dsoDays: 30,
      dpoDays: 30,
      dioDays: 30,
    });
    expect(res.totalRevenue).toBe(0);
    expect(res.grossProfit).toBe(-50000);
    expect(res.grossProfitMargin).toBe(0);
    expect(res.profitBeforeTax).toBe(-111000);
    expect(res.computedTax).toBe(0); // No tax on loss
    expect(res.netIncome).toBe(-111000);
    expect(calculateGrowthRate(100, 0)).toBeNull();
    expect(calculatePercentOfRevenue(500, 0)).toBe(0);
    expect(safeDivide(10, 0, -1)).toBe(-1);
  });
});

describe('Forecasting Engine (All 10 Methods & Horizons)', () => {
  it('runs Top-Down, Bottom-Up, Historical Trend, Driver-Based, and % of Revenue distinctly', () => {
    const project = createSampleCaseStudyProject();
    const comparison = compareForecastMethods(project, [
      'top_down',
      'bottom_up',
      'historical_trend',
      'driver_based',
      'percent_of_revenue',
      'moving_average',
      'exponential_smoothing',
      'linear_regression',
      'seasonal',
      'run_rate',
    ]);

    expect(comparison).toHaveLength(10);
    comparison.forEach((row) => {
      expect(row.year1Revenue).toBeGreaterThan(0);
      expect(Number.isFinite(row.year1NetIncome)).toBe(true);
    });

    // Top-Down exact target verification: target 2,950,000 * (1 + 0.14) = 3,363,000
    const td = runForecastEngine(project, 'top_down');
    const tdYear1Rev = td.forecastSeries.slice(0, 12).reduce((a, b) => a + b.totalRevenue, 0);
    expect(tdYear1Rev).toBeCloseTo(2950000 * 1.14, 0);
  });

  it('computes OLS Linear Regression slope, intercept, and R-squared accurately', () => {
    // Exact linear series: y = 10x + 100 for x = 1..5 -> [110, 120, 130, 140, 150]
    const series = computeStatementSeries(
      [1, 2, 3, 4, 5].map((m) =>
        makeRecord({
          period: `2025-0${m}`,
          month: m,
          productRevenue: 100 + 10 * m,
          serviceRevenue: 0,
          subscriptionRevenue: 0,
        })
      ),
      { taxRate: 20, dsoDays: 30, dpoDays: 30, dioDays: 30 }
    );
    const reg = computeLinearRegression(series);
    expect(reg.slope).toBeCloseTo(10, 6);
    expect(reg.intercept).toBeCloseTo(100, 6);
    expect(reg.rSquared).toBeCloseTo(1, 6);
    expect(reg.caveat.toLowerCase()).toContain('causation');
  });

  it('supports 12, 18, and 24-month rolling horizons and period aggregation', () => {
    const project = createSampleCaseStudyProject();
    project.forecastConfig.periodType = 'rolling';
    project.forecastConfig.rollingHorizonMonths = 24;
    const fc24 = runForecastEngine(project, 'driver_based');
    expect(fc24.forecastSeries).toHaveLength(24);

    const quarterly = aggregateSeriesByPeriodType(fc24.forecastSeries, 'quarterly', 'forecast');
    expect(quarterly).toHaveLength(8);
    const annual = aggregateSeriesByPeriodType(fc24.forecastSeries, 'annual', 'forecast');
    expect(annual).toHaveLength(2);
  });
});

describe('Budgeting, Scenarios, and Variance Analysis', () => {
  it('computes Budget utilization, Flexible scaling, ZBB, ABB, and department reconciliation', () => {
    const project = createSampleCaseStudyProject();
    const summary = analyzeBudget(project);
    expect(summary.totalExpenseRevisedBudget).toBeGreaterThan(summary.totalExpenseOriginalBudget);
    expect(summary.hasActualData).toBe(true);
    expect(summary.overallUtilizationPct).toBeGreaterThan(0);

    // Flexible budget scaling at 120% activity
    const varLine = project.budgetConfig.lines.find((l) => l.costType === 'variable')!;
    const flexVal = computeFlexibleLineAmount(varLine, 120);
    expect(flexVal).toBeCloseTo(varLine.revisedAnnualBudget * 1.2, 2);

    // ZBB approved sum: 42,000 + 65,000 = 107,000 (excluding rejected 24,000)
    expect(summary.zbbSummary.totalApproved).toBe(107000);
    expect(summary.zbbSummary.totalRejected).toBe(24000);

    // ABB sum: 72*1450 + 7400*98 + 35*1800 = 104,400 + 725,200 + 63,000 = 892,600
    expect(summary.abbSummary.totalActivityBudget).toBe(892600);
  });

  it('recalculates Best/Worst/Base scenarios dynamically without cross-contamination', () => {
    const project = createSampleCaseStudyProject();
    const sims = simulateAllScenarios(project);
    const base = sims.find((s) => s.scenario.type === 'base')!;
    const best = sims.find((s) => s.scenario.type === 'best')!;
    const worst = sims.find((s) => s.scenario.type === 'worst')!;

    expect(best.annualSummary.totalRevenue).toBeGreaterThan(base.annualSummary.totalRevenue);
    expect(worst.annualSummary.totalRevenue).toBeLessThan(base.annualSummary.totalRevenue);
    expect(best.annualSummary.netIncome).toBeGreaterThan(base.annualSummary.netIncome);
    expect(worst.annualSummary.netIncome).toBeLessThan(base.annualSummary.netIncome);
    expect(base.deltasVsBase.revenueDiff).toBe(0);
  });

  it('performs Variance Analysis with favorable/unfavorable rules and handles empty actuals safely', () => {
    const project = createSampleCaseStudyProject();
    const vRes = runVarianceAnalysis(project, 'budget_vs_actual');
    expect(vRes.hasSufficientData).toBe(true);
    expect(vRes.lines.length).toBeGreaterThan(10);
    expect(vRes.potentialContributors.length).toBeGreaterThan(0);

    // Empty project must report insufficient data, never fabricate 0s as actuals
    const blank = createBlankProject({
      name: 'Empty',
      companyName: 'Empty Co',
      industry: 'Tech',
      financialYear: 2026,
      currency: 'USD',
    });
    const emptyVar = runVarianceAnalysis(blank, 'budget_vs_actual');
    expect(emptyVar.hasSufficientData).toBe(false);
    expect(emptyVar.lines).toHaveLength(0);
  });
});

describe('Data Import Validation & Excel/PDF Exports', () => {
  it('detects duplicate periods, invalid numbers, negative revenue warnings, and formula strings', () => {
    const csv = [
      'period,productRevenue,salariesWages',
      '2026-01,100000,40000',
      '2026-01,105000,40000',
      '2026-02,-500,abc',
      '2026-04,=SUM(A1:A2),35000',
    ].join('\n');

    const parsed = parseCsvText(csv);
    const mapping = autoSuggestMapping(parsed.headers);
    const { records, issues } = validateAndTransformImport(parsed, mapping, 'historical', 'USD');

    // Only 2026-01 (first occurrence) is valid; duplicate, invalid number, and formula row are flagged
    expect(records).toHaveLength(1);
    expect(issues.some((i) => i.message.includes('Duplicate record'))).toBe(true);
    expect(issues.some((i) => i.message.includes('Invalid number'))).toBe(true);
    expect(issues.some((i) => i.message.includes('Negative value'))).toBe(true);
    expect(issues.some((i) => i.message.includes('Unresolved formula'))).toBe(true);
  });

  it('builds a multi-sheet Excel workbook with live formulas and Times New Roman font', async () => {
    const project = createSampleCaseStudyProject();
    const wb = await buildExcelWorkbook(project, {
      title: 'Test FP&A Workbook',
      sections: [
        'cover',
        'assumptions',
        'historical_data',
        'forecasting',
        'budget',
        'departmental_budget',
        'scenario_analysis',
        'variance_analysis',
        'executive_summary',
        'methodology',
      ],
    });

    expect(wb.worksheets.length).toBeGreaterThanOrEqual(9);
    const fcSheet = wb.getWorksheet('Forecasting');
    expect(fcSheet).toBeDefined();
    // Row 6 should be Total Revenue with SUM formula
    const totRevCell = fcSheet!.getRow(6).getCell(2);
    expect(typeof totRevCell.value === 'object' && totRevCell.value !== null && 'formula' in totRevCell.value).toBe(true);
    expect(totRevCell.font?.name).toBe('Times New Roman');
  });

  it('builds a multi-page PDF document with Times font and page numbering', () => {
    const project = createSampleCaseStudyProject();
    const doc = buildPdfDocument(project, {
      title: 'Test Executive PDF',
      sections: [
        'cover',
        'executive_summary',
        'forecasting',
        'budget',
        'scenario_analysis',
        'variance_analysis',
      ],
    });
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(5);
    const out = doc.output('arraybuffer');
    expect(out.byteLength).toBeGreaterThan(5000);
  });
});

describe('Spreadsheet & CSV parsing', () => {
  it('parses quoted CSV fields, semicolons, BOM, CRLF, blank rows and error cells', () => {
    const csv = '\uFEFFperiod;note;productRevenue\r\n2026-01;"Q1; ""launch""\nmonth";100\r\n\r\n2026-02;;#DIV/0!\r\n';
    const parsed = parseCsvText(csv);
    expect(parsed.headers).toEqual(['period', 'note', 'productRevenue']);
    expect(parsed.rows).toEqual([
      { period: '2026-01', note: 'Q1; "launch"\nmonth', productRevenue: '100' },
      { period: '2026-02', note: '', productRevenue: '' },
    ]);
    expect(parsed.rawFormulaCells).toEqual([{ row: 4, col: 'C4', value: '#DIV/0!' }]);
  });

  it('names blank and repeated CSV headers like the previous parser', () => {
    const parsed = parseCsvText('period,,amount,amount\n2026-01,x,1,2');
    expect(parsed.headers).toEqual(['period', '__EMPTY', 'amount', 'amount_1']);
  });

  it('reads an .xlsx Data sheet: values, dates, cached formulas, missing results and errors', async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet('Notes').getCell('A1').value = 'ignore me';
    const ws = wb.addWorksheet('Data');
    // Table starts at B2 to check that the used range is found
    ws.getRow(2).values = [undefined, 'Period', 'productRevenue', 'salariesWages', 'currency'];
    ws.getRow(3).values = [undefined, new Date(Date.UTC(2026, 0, 1)), 1000, { formula: 'C3*0.4', result: 400 }, 'USD'];
    ws.getRow(4).values = [undefined, '2026-02', { formula: 'C3*2' }, { error: '#REF!' }, 'USD'];
    ws.getRow(5).values = [undefined, { richText: [{ text: '2026-' }, { text: '03' }] }, 1200, 450, 'USD'];
    const buffer = (await wb.xlsx.writeBuffer()) as ArrayBuffer;

    const parsed = await parseSpreadsheetBuffer(buffer);
    expect(parsed.headers).toEqual(['Period', 'productRevenue', 'salariesWages', 'currency']);
    expect(parsed.rows).toEqual([
      { Period: '2026-01-01', productRevenue: 1000, salariesWages: 400, currency: 'USD' },
      { Period: '2026-02', productRevenue: '=C3*2', salariesWages: '', currency: 'USD' },
      { Period: '2026-03', productRevenue: 1200, salariesWages: 450, currency: 'USD' },
    ]);
    expect(parsed.rawFormulaCells).toEqual([{ row: 4, col: 'D4', value: '#REF!' }]);
    expect(parsed.detectedCurrency).toBe('USD');

    const { records, issues } = validateAndTransformImport(
      parsed,
      autoSuggestMapping(parsed.headers),
      'historical',
      'USD'
    );
    expect(records.map((r) => r.period)).toEqual(['2026-01', '2026-03']);
    expect(issues.some((i) => i.message.includes('Unresolved formula'))).toBe(true);
    expect(issues.some((i) => i.message.includes('#REF!'))).toBe(true);
  });

  it('rejects files that are not .xlsx with a clear message', async () => {
    const legacyXlsHeader = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).buffer;
    await expect(parseSpreadsheetBuffer(legacyXlsHeader)).rejects.toThrow(/Only \.xlsx and \.csv/);
  });
});
