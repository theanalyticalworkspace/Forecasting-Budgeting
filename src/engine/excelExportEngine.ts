import ExcelJS from 'exceljs';
import { FpaProject } from '../types/fpa';
import { analyzeBudget } from './budgetEngine';
import { runForecastEngine } from './forecastEngine';
import { simulateAllScenarios } from './scenarioEngine';
import { computeStatementSeries } from './statementMath';
import { runVarianceAnalysis } from './varianceEngine';

export type ExportSectionKey =
  | 'cover'
  | 'executive_summary'
  | 'assumptions'
  | 'historical_data'
  | 'forecasting'
  | 'budget'
  | 'departmental_budget'
  | 'scenario_analysis'
  | 'variance_analysis'
  | 'financial_dashboard'
  | 'methodology';

export interface ExportOptions {
  title: string;
  sections: ExportSectionKey[];
}

function currencyFmt(currency: string, precision: 0 | 2): string {
  const dec = currency === 'JPY' ? '' : precision === 2 ? '.00' : '';
  const symMap: Record<string, string> = {
    USD: '$',
    EUR: '€',
    GBP: '£',
    JPY: '¥',
    CAD: 'C$',
    AUD: 'A$',
    AED: '"AED "',
    SAR: '"SAR "',
  };
  const sym = symMap[currency] ?? `"${currency} "`;
  return `${sym}#,##0${dec};(${sym}#,##0${dec});"-"`;
}

function pctFmt(): string {
  return '0.0%';
}

function styleHeaderRow(row: ExcelJS.Row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { name: 'Times New Roman', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F304D' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF142033' } },
      bottom: { style: 'medium', color: { argb: 'FF142033' } },
      left: { style: 'thin', color: { argb: 'FF314B74' } },
      right: { style: 'thin', color: { argb: 'FF314B74' } },
    };
  });
}

function styleInputCell(cell: ExcelJS.Cell) {
  cell.font = { name: 'Times New Roman', size: 11, color: { argb: 'FF1E3A8A' } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEFCE8' } };
  cell.border = {
    top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  };
}

function styleCalcCell(cell: ExcelJS.Cell, bold = false) {
  cell.font = { name: 'Times New Roman', size: 11, bold, color: { argb: 'FF0F172A' } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bold ? 'FFE2E7EF' : 'FFF8FAFC' } };
  cell.border = {
    top: { style: bold ? 'thin' : 'hair', color: { argb: 'FFCBD5E1' } },
    bottom: { style: bold ? 'double' : 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  };
}

export async function buildExcelWorkbook(
  project: FpaProject,
  options: ExportOptions
): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'The Analytical Workspace';
  wb.company = project.companyName;
  wb.created = new Date();

  const cFmt = currencyFmt(project.currency, project.decimalPrecision);
  const activeScenario = project.scenarios.find((s) => s.id === project.activeScenarioId);
  const forecastOut = runForecastEngine(project, undefined, activeScenario?.overrides);
  const budgetSummary = analyzeBudget(project);
  const scenariosOut = simulateAllScenarios(project);
  const varianceOut = runVarianceAnalysis(project);
  const histSeries = computeStatementSeries(
    [...project.historicalData].sort((a, b) => a.period.localeCompare(b.period)),
    project.assumptions
  );

  const has = (k: ExportSectionKey) => options.sections.includes(k);

  // 1. Cover
  if (has('cover')) {
    const ws = wb.addWorksheet('Cover', { views: [{ showGridLines: false }] });
    ws.columns = [{ width: 4 }, { width: 32 }, { width: 48 }];
    ws.getCell('B3').value = options.title || `${project.companyName} — FP&A Report`;
    ws.getCell('B3').font = { name: 'Times New Roman', size: 22, bold: true, color: { argb: 'FF142033' } };
    ws.getCell('B4').value = 'Financial Planning, Forecasting, Budgeting & Performance Analysis';
    ws.getCell('B4').font = { name: 'Times New Roman', size: 13, italic: true, color: { argb: 'FF42608E' } };

    const metaRows: Array<[string, string | number]> = [
      ['Company Name', project.companyName],
      ['Project Name', project.name],
      ['Industry', project.industry],
      ['Financial Year', `FY ${project.financialYear}`],
      ['Reporting Currency', project.currency],
      ['Active Forecast Method', project.forecastConfig.activeMethod.replace(/_/g, ' ').toUpperCase()],
      ['Active Budget Method', project.budgetConfig.activeMethod.replace(/_/g, ' ').toUpperCase()],
      ['Active Scenario', activeScenario?.name ?? 'Base Case'],
      ['Report Generation Date', new Date().toISOString().slice(0, 10)],
    ];

    metaRows.forEach(([label, val], idx) => {
      const r = 7 + idx;
      const c1 = ws.getCell(r, 2);
      const c2 = ws.getCell(r, 3);
      c1.value = label;
      c1.font = { name: 'Times New Roman', size: 11, bold: true, color: { argb: 'FF1F304D' } };
      c2.value = val;
      c2.font = { name: 'Times New Roman', size: 11, color: { argb: 'FF0F172A' } };
      c1.border = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
      c2.border = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
    });

    ws.getCell('B18').value = 'Cell Color Convention: Yellow-tinted blue text = Editable Inputs | Gray-tinted black text = Calculated Formulas';
    ws.getCell('B18').font = { name: 'Times New Roman', size: 10, italic: true, color: { argb: 'FF475569' } };
  }

  // 2. Assumptions (placed early so Forecasting formulas can link cleanly)
  if (has('assumptions')) {
    const ws = wb.addWorksheet('Assumptions');
    ws.columns = [
      { header: 'Assumption', key: 'name', width: 32 },
      { header: 'Applicable Line Item', key: 'item', width: 24 },
      { header: 'Scope', key: 'scope', width: 14 },
      { header: 'Value', key: 'val', width: 16 },
      { header: 'Description', key: 'desc', width: 48 },
    ];
    styleHeaderRow(ws.getRow(1));

    const a = project.assumptions;
    const rows: Array<[string, string, string, number, string, string]> = [
      ['Revenue Growth Rate', 'Total Revenue', 'Annual', a.revenueGrowthRate / 100, pctFmt(), 'Annual baseline top-line growth assumption.'],
      ['Sales Volume Growth', 'Units Sold', 'Annual', a.salesVolumeGrowth / 100, pctFmt(), 'Expected annual change in physical or subscription volume.'],
      ['Selling Price Change', 'Average Selling Price', 'Annual', a.sellingPriceChange / 100, pctFmt(), 'Annual price realization adjustment.'],
      ['Inflation Rate', 'Fixed & Lease Costs', 'Annual', a.inflationRate / 100, pctFmt(), 'General cost escalation assumption.'],
      ['Salary Growth Rate', 'Salaries & Wages', 'Annual', a.salaryGrowthRate / 100, pctFmt(), 'Annual compensation escalation rate.'],
      ['COGS Percentage', 'Cost of Goods Sold', 'Monthly', a.cogsPercent / 100, pctFmt(), 'Direct cost ratio as a percentage of revenue.'],
      ['Operating Expense Growth', 'Operating Expenses', 'Annual', a.opexGrowthRate / 100, pctFmt(), 'Annual growth rate for general operating expenses.'],
      ['Marketing Spending Growth', 'Marketing Expenses', 'Annual', a.marketingGrowthRate / 100, pctFmt(), 'Annual growth rate for marketing investments.'],
      ['Interest Rate', 'Interest Expense', 'Annual', a.interestRate / 100, pctFmt(), 'Effective borrowing rate assumption.'],
      ['Effective Tax Rate', 'Income Tax Expense', 'Annual', a.taxRate / 100, pctFmt(), 'Corporate income tax rate applied to positive EBT.'],
      ['Depreciation Rate', 'Depreciation & Amortization', 'Annual', a.depreciationRate / 100, pctFmt(), 'Annual straight-line depreciation rate on gross fixed assets.'],
      ['Days Sales Outstanding (DSO)', 'Accounts Receivable', 'Days', a.dsoDays, '0', 'Average collection days for credit sales.'],
      ['Days Payable Outstanding (DPO)', 'Accounts Payable', 'Days', a.dpoDays, '0', 'Average supplier payment cycle in days.'],
      ['Days Inventory Outstanding (DIO)', 'Inventory', 'Days', a.dioDays, '0', 'Average inventory holding period in days.'],
    ];

    rows.forEach(([name, item, scope, val, fmt, desc], idx) => {
      const r = ws.addRow({ name, item, scope, val, desc });
      r.font = { name: 'Times New Roman', size: 11 };
      const valCell = r.getCell(4);
      valCell.numFmt = fmt;
      styleInputCell(valCell);
      if (idx % 2 === 1) {
        r.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAF9F6' } };
      }
    });

    a.customAssumptions.forEach((ca) => {
      const isPct = ca.unit === '%';
      const r = ws.addRow({
        name: ca.name,
        item: ca.applicableItem,
        scope: ca.periodScope,
        val: isPct ? ca.value / 100 : ca.value,
        desc: ca.description,
      });
      r.font = { name: 'Times New Roman', size: 11 };
      const c = r.getCell(4);
      c.numFmt = isPct ? pctFmt() : ca.unit === 'currency' ? cFmt : '#,##0.0';
      styleInputCell(c);
    });
  }

  // 3. Historical Data
  if (has('historical_data') && histSeries.length > 0) {
    const ws = wb.addWorksheet('Historical Data');
    ws.columns = [
      { header: 'Period', width: 14 },
      { header: 'Product Rev', width: 16 },
      { header: 'Service Rev', width: 16 },
      { header: 'Subscription Rev', width: 18 },
      { header: 'Other Rev', width: 14 },
      { header: 'Total Revenue', width: 18 },
      { header: 'Total COGS', width: 16 },
      { header: 'Gross Profit', width: 16 },
      { header: 'OpEx (incl. D&A)', width: 18 },
      { header: 'EBITDA', width: 16 },
      { header: 'Net Income', width: 16 },
    ];
    styleHeaderRow(ws.getRow(1));

    histSeries.forEach((p, idx) => {
      const rowIdx = idx + 2;
      const r = ws.addRow([
        p.period,
        p.productRevenue,
        p.serviceRevenue,
        p.subscriptionRevenue,
        p.otherRevenue,
        { formula: `SUM(B${rowIdx}:E${rowIdx})`, result: p.totalRevenue },
        p.totalCogs,
        { formula: `F${rowIdx}-G${rowIdx}`, result: p.grossProfit },
        p.totalOperatingExpenses,
        { formula: `H${rowIdx}-I${rowIdx}+${p.depreciationAndAmortization}`, result: p.ebitda },
        p.netIncome,
      ]);
      r.font = { name: 'Times New Roman', size: 11 };
      [2, 3, 4, 5, 7, 9, 11].forEach((c) => {
        r.getCell(c).numFmt = cFmt;
        styleInputCell(r.getCell(c));
      });
      [6, 8, 10].forEach((c) => {
        r.getCell(c).numFmt = cFmt;
        styleCalcCell(r.getCell(c), c === 6);
      });
    });

    const lastRow = histSeries.length + 1;
    const totRow = ws.addRow([
      'Total Historical',
      { formula: `SUM(B2:B${lastRow})` },
      { formula: `SUM(C2:C${lastRow})` },
      { formula: `SUM(D2:D${lastRow})` },
      { formula: `SUM(E2:E${lastRow})` },
      { formula: `SUM(F2:F${lastRow})` },
      { formula: `SUM(G2:G${lastRow})` },
      { formula: `SUM(H2:H${lastRow})` },
      { formula: `SUM(I2:I${lastRow})` },
      { formula: `SUM(J2:J${lastRow})` },
      { formula: `SUM(K2:K${lastRow})` },
    ]);
    for (let c = 2; c <= 11; c++) {
      totRow.getCell(c).numFmt = cFmt;
      styleCalcCell(totRow.getCell(c), true);
    }
    totRow.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true };
  }

  // 4. Forecasting
  const forecastSheetIncluded = has('forecasting') && forecastOut.forecastSeries.length > 0;
  if (forecastSheetIncluded) {
    const ws = wb.addWorksheet('Forecasting');
    const fc = forecastOut.forecastSeries;
    ws.columns = [
      { header: 'Line Item / Metric', width: 30 },
      ...fc.map((p) => ({ header: p.period, width: 16 })),
      { header: 'Horizon Total', width: 18 },
    ];
    styleHeaderRow(ws.getRow(1));

    const lastColLetter = ws.getColumn(fc.length + 1).letter;
    const totalColIdx = fc.length + 2;

    const addInputSeriesRow = (label: string, values: number[]) => {
      const row = ws.addRow([label, ...values, null]);
      const rIdx = row.number;
      row.getCell(1).font = { name: 'Times New Roman', size: 11 };
      for (let i = 0; i < values.length; i++) {
        const cell = row.getCell(i + 2);
        cell.numFmt = cFmt;
        styleInputCell(cell);
      }
      const totCell = row.getCell(totalColIdx);
      totCell.value = { formula: `SUM(B${rIdx}:${lastColLetter}${rIdx})` };
      totCell.numFmt = cFmt;
      styleCalcCell(totCell, true);
      return rIdx;
    };

    const addFormulaSeriesRow = (
      label: string,
      buildFormula: (colLetter: string, rIdx: number) => string,
      isPct = false,
      bold = true
    ) => {
      const row = ws.addRow([label]);
      const rIdx = row.number;
      row.getCell(1).font = { name: 'Times New Roman', size: 11, bold };
      for (let i = 0; i < fc.length; i++) {
        const colL = ws.getColumn(i + 2).letter;
        const cell = row.getCell(i + 2);
        cell.value = { formula: buildFormula(colL, rIdx) };
        cell.numFmt = isPct ? pctFmt() : cFmt;
        styleCalcCell(cell, bold);
      }
      const totCell = row.getCell(totalColIdx);
      totCell.value = isPct
        ? { formula: `AVERAGE(B${rIdx}:${lastColLetter}${rIdx})` }
        : { formula: `SUM(B${rIdx}:${lastColLetter}${rIdx})` };
      totCell.numFmt = isPct ? pctFmt() : cFmt;
      styleCalcCell(totCell, true);
      return rIdx;
    };

    const rProd = addInputSeriesRow('Product Revenue', fc.map((p) => Math.round(p.productRevenue * 100) / 100));
    const rSvc = addInputSeriesRow('Service Revenue', fc.map((p) => Math.round(p.serviceRevenue * 100) / 100));
    const rSub = addInputSeriesRow('Subscription Revenue', fc.map((p) => Math.round(p.subscriptionRevenue * 100) / 100));
    const rOth = addInputSeriesRow('Other Revenue', fc.map((p) => Math.round(p.otherRevenue * 100) / 100));
    const rTotRev = addFormulaSeriesRow('Total Revenue', (col) => `SUM(${col}${rProd}:${col}${rOth})`, false, true);

    const rCogs = addInputSeriesRow('Cost of Goods Sold (COGS)', fc.map((p) => Math.round(p.totalCogs * 100) / 100));
    const rGp = addFormulaSeriesRow('Gross Profit', (col) => `${col}${rTotRev}-${col}${rCogs}`, false, true);
    addFormulaSeriesRow('Gross Profit Margin %', (col) => `IF(${col}${rTotRev}=0,0,${col}${rGp}/${col}${rTotRev})`, true, false);

    const rOpexExDA = addInputSeriesRow('Operating Expenses (excl. D&A)', fc.map((p) => Math.round(p.operatingExpensesExclDA * 100) / 100));
    const rDA = addInputSeriesRow('Depreciation & Amortization', fc.map((p) => Math.round(p.depreciationAndAmortization * 100) / 100));
    const rEbitda = addFormulaSeriesRow('EBITDA', (col) => `${col}${rGp}-${col}${rOpexExDA}`, false, true);
    const rEbit = addFormulaSeriesRow('Operating Profit (EBIT)', (col) => `${col}${rEbitda}-${col}${rDA}`, false, true);
    const rInt = addInputSeriesRow('Interest Expense', fc.map((p) => Math.round(p.interestExpense * 100) / 100));
    const rPbt = addFormulaSeriesRow('Profit Before Tax', (col) => `${col}${rEbit}-${col}${rInt}`, false, false);

    // Link tax formula to Assumptions!D11 if Assumptions sheet exists
    const taxFormula = has('assumptions')
      ? (col: string) => `IF(${col}${rPbt}>0,${col}${rPbt}*Assumptions!$D$11,0)`
      : (col: string) => `IF(${col}${rPbt}>0,${col}${rPbt}*${project.assumptions.taxRate / 100},0)`;
    const rTax = addFormulaSeriesRow('Income Tax', taxFormula, false, false);
    const rNi = addFormulaSeriesRow('Net Income', (col) => `${col}${rPbt}-${col}${rTax}`, false, true);

    const rOcf = addInputSeriesRow('Operating Cash Flow', fc.map((p) => Math.round(p.operatingCashFlowComputed * 100) / 100));
    const rIcf = addInputSeriesRow('Investing Cash Flow', fc.map((p) => Math.round(p.investingCashFlow * 100) / 100));
    const rFcf = addInputSeriesRow('Financing Cash Flow', fc.map((p) => Math.round(p.financingCashFlow * 100) / 100));
    addFormulaSeriesRow('Net Change in Cash', (col) => `${col}${rOcf}+${col}${rIcf}+${col}${rFcf}`, false, true);
    addInputSeriesRow('Ending Cash Balance', fc.map((p) => Math.round(p.endingCashBalance * 100) / 100));
  }

  // 5. Budget
  const budgetIncluded = has('budget') && budgetSummary.lineSummaries.length > 0;
  if (budgetIncluded) {
    const ws = wb.addWorksheet('Budget');
    ws.columns = [
      { header: 'Budget Line', width: 30 },
      { header: 'Category', width: 24 },
      { header: 'Department', width: 22 },
      { header: 'Cost Behavior', width: 15 },
      { header: 'Original Budget', width: 18 },
      { header: 'Revised Budget', width: 18 },
      { header: 'Actual Spending', width: 18 },
      { header: 'Remaining Budget', width: 18 },
      { header: 'Utilization %', width: 15 },
    ];
    styleHeaderRow(ws.getRow(1));

    budgetSummary.lineSummaries.forEach((l) => {
      const r = ws.addRow([
        l.name,
        l.budgetCategory,
        l.departmentName,
        l.costType,
        l.originalBudget,
        l.revisedBudget,
        l.actualSpending ?? 0,
        null,
        null,
      ]);
      const rIdx = r.number;
      r.font = { name: 'Times New Roman', size: 11 };
      [5, 6, 7].forEach((c) => {
        r.getCell(c).numFmt = cFmt;
        styleInputCell(r.getCell(c));
      });
      r.getCell(8).value = { formula: `F${rIdx}-G${rIdx}` };
      r.getCell(8).numFmt = cFmt;
      styleCalcCell(r.getCell(8));

      r.getCell(9).value = { formula: `IF(F${rIdx}=0,0,G${rIdx}/F${rIdx})` };
      r.getCell(9).numFmt = pctFmt();
      styleCalcCell(r.getCell(9));
    });

    const lastR = budgetSummary.lineSummaries.length + 1;
    const tot = ws.addRow([
      'Total Budget Lines',
      '',
      '',
      '',
      { formula: `SUM(E2:E${lastR})` },
      { formula: `SUM(F2:F${lastR})` },
      { formula: `SUM(G2:G${lastR})` },
      { formula: `SUM(H2:H${lastR})` },
      { formula: `IF(F${lastR + 1}=0,0,G${lastR + 1}/F${lastR + 1})` },
    ]);
    tot.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true };
    [5, 6, 7, 8].forEach((c) => {
      tot.getCell(c).numFmt = cFmt;
      styleCalcCell(tot.getCell(c), true);
    });
    tot.getCell(9).numFmt = pctFmt();
    styleCalcCell(tot.getCell(9), true);

    ws.addConditionalFormatting({
      ref: `I2:I${lastR}`,
      rules: [
        {
          type: 'cellIs',
          operator: 'greaterThan',
          priority: 1,
          formulae: [project.budgetConfig.spendingThresholds.overPercent / 100],
          style: { font: { color: { argb: 'FF991B1B' }, bold: true }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEE2E2' } } },
        },
        {
          type: 'cellIs',
          operator: 'between',
          priority: 2,
          formulae: [
            project.budgetConfig.spendingThresholds.approachingPercent / 100,
            project.budgetConfig.spendingThresholds.overPercent / 100,
          ],
          style: { font: { color: { argb: 'FF92400E' }, bold: true }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEF3C7' } } },
        },
      ],
    });
  }

  // 6. Departmental Budget
  if (has('departmental_budget') && budgetSummary.departmentSummaries.length > 0) {
    const ws = wb.addWorksheet('Departmental Budget');
    ws.columns = [
      { header: 'Department', width: 28 },
      { header: 'Target Allocation', width: 20 },
      { header: 'Allocated Line Sum', width: 20 },
      { header: 'Unallocated Delta', width: 18 },
      { header: 'Share of Cap %', width: 16 },
      { header: 'Actual Spending', width: 18 },
    ];
    styleHeaderRow(ws.getRow(1));

    const lastR = budgetSummary.departmentSummaries.length + 1;
    budgetSummary.departmentSummaries.forEach((d) => {
      const r = ws.addRow([
        d.departmentName,
        d.targetAllocation,
        d.allocatedLineSum,
        null,
        null,
        d.actualSpending ?? 0,
      ]);
      const rIdx = r.number;
      r.font = { name: 'Times New Roman', size: 11 };
      [2, 3, 6].forEach((c) => {
        r.getCell(c).numFmt = cFmt;
        styleInputCell(r.getCell(c));
      });
      r.getCell(4).value = { formula: `B${rIdx}-C${rIdx}` };
      r.getCell(4).numFmt = cFmt;
      styleCalcCell(r.getCell(4));
      r.getCell(5).value = { formula: `IF(SUM($B$2:$B$${lastR})=0,0,B${rIdx}/SUM($B$2:$B$${lastR}))` };
      r.getCell(5).numFmt = pctFmt();
      styleCalcCell(r.getCell(5));
    });
  }

  // 7. Scenario Analysis
  if (has('scenario_analysis') && scenariosOut.length > 0) {
    const ws = wb.addWorksheet('Scenario Analysis');
    ws.columns = [
      { header: 'Scenario', width: 24 },
      { header: 'Type', width: 14 },
      { header: 'Annual Revenue', width: 18 },
      { header: 'Gross Profit', width: 18 },
      { header: 'Gross Margin %', width: 16 },
      { header: 'EBITDA', width: 18 },
      { header: 'Net Income', width: 18 },
      { header: 'Operating Cash Flow', width: 20 },
      { header: 'Revenue Delta vs Base', width: 20 },
    ];
    styleHeaderRow(ws.getRow(1));

    const baseRowIdx =
      scenariosOut.findIndex((s) => s.scenario.type === 'base') + 2 || 2;

    scenariosOut.forEach((s) => {
      const r = ws.addRow([
        s.scenario.name,
        s.scenario.type.toUpperCase(),
        s.annualSummary.totalRevenue,
        s.annualSummary.grossProfit,
        null,
        s.annualSummary.ebitda,
        s.annualSummary.netIncome,
        s.annualSummary.operatingCashFlow,
        null,
      ]);
      const rIdx = r.number;
      r.font = { name: 'Times New Roman', size: 11 };
      [3, 4, 6, 7, 8].forEach((c) => {
        r.getCell(c).numFmt = cFmt;
        styleCalcCell(r.getCell(c));
      });
      r.getCell(5).value = { formula: `IF(C${rIdx}=0,0,D${rIdx}/C${rIdx})` };
      r.getCell(5).numFmt = pctFmt();
      styleCalcCell(r.getCell(5));

      r.getCell(9).value = { formula: `C${rIdx}-$C$${baseRowIdx}` };
      r.getCell(9).numFmt = cFmt;
      styleCalcCell(r.getCell(9), true);
    });
  }

  // 8. Variance Analysis
  if (has('variance_analysis') && varianceOut.hasSufficientData) {
    const ws = wb.addWorksheet('Variance Analysis');
    ws.columns = [
      { header: 'Line Item', width: 30 },
      { header: 'Category', width: 18 },
      { header: varianceOut.primaryLabel, width: 18 },
      { header: varianceOut.comparatorLabel, width: 18 },
      { header: 'Absolute Variance', width: 18 },
      { header: 'Variance %', width: 15 },
      { header: 'Rule', width: 18 },
      { header: 'Assessment', width: 16 },
    ];
    styleHeaderRow(ws.getRow(1));

    varianceOut.lines.forEach((l) => {
      const r = ws.addRow([
        l.label,
        l.category,
        l.primaryValue ?? 0,
        l.comparatorValue ?? 0,
        null,
        null,
        l.rule === 'higher_favorable' ? 'Higher Favorable' : 'Lower Favorable',
        null,
      ]);
      const rIdx = r.number;
      r.font = { name: 'Times New Roman', size: 11 };
      [3, 4].forEach((c) => {
        r.getCell(c).numFmt = cFmt;
        styleInputCell(r.getCell(c));
      });
      r.getCell(5).value = { formula: `C${rIdx}-D${rIdx}` };
      r.getCell(5).numFmt = cFmt;
      styleCalcCell(r.getCell(5), true);

      r.getCell(6).value = { formula: `IF(D${rIdx}=0,0,E${rIdx}/ABS(D${rIdx}))` };
      r.getCell(6).numFmt = pctFmt();
      styleCalcCell(r.getCell(6));

      r.getCell(8).value = {
        formula: `IF(ABS(E${rIdx})<0.01,"Neutral",IF(G${rIdx}="Higher Favorable",IF(E${rIdx}>0,"Favorable","Unfavorable"),IF(E${rIdx}<0,"Favorable","Unfavorable")))`,
      };
      styleCalcCell(r.getCell(8), true);
    });
  }

  // 9. Executive Summary & Financial Dashboard
  if (has('executive_summary')) {
    const ws = wb.addWorksheet('Executive Summary');
    ws.columns = [
      { header: 'Key Performance Metric', width: 34 },
      { header: 'Value', width: 22 },
      { header: 'Notes', width: 48 },
    ];
    styleHeaderRow(ws.getRow(1));

    const yr1 = forecastOut.forecastSeries.slice(0, 12);
    const fcRev = yr1.reduce((a, b) => a + b.totalRevenue, 0);
    const fcNi = yr1.reduce((a, b) => a + b.netIncome, 0);
    const fcEbitda = yr1.reduce((a, b) => a + b.ebitda, 0);

    const kpis: Array<[string, number | ExcelJS.CellFormulaValue, string, string]> = [
      ['12-Month Forecasted Revenue', fcRev, cFmt, `Method: ${project.forecastConfig.activeMethod}`],
      ['12-Month Forecasted EBITDA', fcEbitda, cFmt, 'EBIT + Depreciation & Amortization'],
      ['12-Month Forecasted Net Income', fcNi, cFmt, 'After Interest & Tax'],
      ['Approved Expense Budget', budgetSummary.totalEffectiveExpenseBudget, cFmt, `Method: ${project.budgetConfig.activeMethod}`],
      ['Actual Expenses (YTD)', budgetSummary.totalActualExpenses ?? 0, cFmt, budgetSummary.hasActualData ? 'From imported/entered actuals' : 'No actuals recorded yet'],
      ['Budget Utilization %', (budgetSummary.overallUtilizationPct ?? 0) / 100, pctFmt(), 'Actual Spending / Approved Budget'],
    ];

    kpis.forEach(([label, val, fmt, note]) => {
      const r = ws.addRow([label, val, note]);
      r.font = { name: 'Times New Roman', size: 11 };
      r.getCell(2).numFmt = fmt;
      styleCalcCell(r.getCell(2), true);
    });
  }

  if (has('financial_dashboard')) {
    const ws = wb.addWorksheet('Financial Dashboard');
    ws.columns = [
      { header: 'Dashboard Indicator', width: 32 },
      { header: 'Forecast (12M)', width: 20 },
      { header: 'Budget (Annual)', width: 20 },
      { header: 'Forecast vs Budget', width: 20 },
    ];
    styleHeaderRow(ws.getRow(1));

    const yr1 = forecastOut.forecastSeries.slice(0, 12);
    const fcRev = yr1.reduce((a, b) => a + b.totalRevenue, 0);
    const fcExp = yr1.reduce((a, b) => a + b.totalCogs + b.totalOperatingExpenses, 0);
    const bRev = budgetSummary.totalRevenueBudget;
    const bExp = budgetSummary.totalEffectiveExpenseBudget;

    const rows: Array<[string, number, number]> = [
      ['Total Revenue', fcRev, bRev],
      ['Total Expenses (COGS + OpEx)', fcExp, bExp],
      ['Implied Operating Surplus', fcRev - fcExp, bRev - bExp],
    ];

    rows.forEach(([label, fVal, bVal]) => {
      const r = ws.addRow([label, fVal, bVal, null]);
      const rIdx = r.number;
      r.font = { name: 'Times New Roman', size: 11 };
      r.getCell(2).numFmt = cFmt;
      r.getCell(3).numFmt = cFmt;
      r.getCell(4).value = { formula: `B${rIdx}-C${rIdx}` };
      r.getCell(4).numFmt = cFmt;
      styleCalcCell(r.getCell(2));
      styleCalcCell(r.getCell(3));
      styleCalcCell(r.getCell(4), true);
    });
  }

  // 10. Methodology
  if (has('methodology')) {
    const ws = wb.addWorksheet('Methodology');
    ws.columns = [
      { header: 'Topic', width: 28 },
      { header: 'Formula / Accounting Convention', width: 68 },
    ];
    styleHeaderRow(ws.getRow(1));
    const notes: Array<[string, string]> = [
      ['Revenue', 'Sum of Product, Service, Subscription, and Other Revenue line items.'],
      ['Gross Profit & Margin', 'Gross Profit = Total Revenue - COGS; Margin = Gross Profit / Total Revenue.'],
      ['EBIT & EBITDA', 'EBIT = Gross Profit - Total Operating Expenses (incl. D&A); EBITDA = EBIT + D&A.'],
      ['Net Income', 'Net Income = Profit Before Tax (EBIT - Interest) - Income Tax Expense.'],
      ['Cash Flow Reconciliation', 'Ending Cash = Beginning Cash + Operating CF + Investing CF + Financing CF.'],
      ['Working Capital', 'Working Capital = (Cash + Accounts Receivable + Inventory) - Accounts Payable.'],
      ['Variance Analysis', 'Variance = Primary - Comparator; Variance % = Variance / ABS(Comparator).'],
      ['Budget Utilization', 'Utilization % = Actual Spending / Approved Budget.'],
    ];
    notes.forEach(([t, d]) => {
      const r = ws.addRow([t, d]);
      r.font = { name: 'Times New Roman', size: 11 };
      r.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true };
    });
  }

  return wb;
}

export async function exportProjectToExcelBlob(
  project: FpaProject,
  options: ExportOptions
): Promise<Blob> {
  const wb = await buildExcelWorkbook(project, options);
  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
