import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { FpaProject } from '../types/fpa';
import { formatCurrency, formatPercent } from '../utils/formatters';
import { analyzeBudget } from './budgetEngine';
import { ExportOptions } from './excelExportEngine';
import { runForecastEngine } from './forecastEngine';
import { simulateAllScenarios } from './scenarioEngine';
import { computeStatementSeries } from './statementMath';
import { runVarianceAnalysis } from './varianceEngine';

function drawBarComparisonChartOnPdf(
  doc: jsPDF,
  title: string,
  labels: string[],
  seriesA: { name: string; color: [number, number, number]; data: number[] },
  seriesB: { name: string; color: [number, number, number]; data: number[] },
  x: number,
  y: number,
  w: number,
  h: number
) {
  doc.setFont('times', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(20, 32, 51);
  doc.text(title, x, y + 4);

  const chartTop = y + 10;
  const chartHeight = h - 22;
  const chartLeft = x + 16;
  const chartWidth = w - 20;

  const maxVal = Math.max(1, ...seriesA.data.map(Math.abs), ...seriesB.data.map(Math.abs));
  doc.setDrawColor(203, 213, 225);
  doc.line(chartLeft, chartTop, chartLeft, chartTop + chartHeight);
  doc.line(chartLeft, chartTop + chartHeight, chartLeft + chartWidth, chartTop + chartHeight);

  // Horizontal gridlines
  doc.setFont('times', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  for (let t = 0; t <= 4; t++) {
    const gy = chartTop + chartHeight - (t / 4) * chartHeight;
    if (t > 0) {
      doc.setDrawColor(241, 245, 249);
      doc.line(chartLeft, gy, chartLeft + chartWidth, gy);
    }
    const tickVal = (maxVal * t) / 4;
    const labelStr =
      tickVal >= 1_000_000
        ? `${(tickVal / 1_000_000).toFixed(1)}M`
        : tickVal >= 1_000
          ? `${(tickVal / 1_000).toFixed(0)}K`
          : `${tickVal.toFixed(0)}`;
    doc.text(labelStr, chartLeft - 2, gy + 1.5, { align: 'right' });
  }

  const groupW = chartWidth / Math.max(1, labels.length);
  const barW = Math.min(8, groupW * 0.32);

  labels.forEach((lbl, idx) => {
    const cx = chartLeft + idx * groupW + groupW / 2;
    const valA = Math.max(0, seriesA.data[idx] ?? 0);
    const valB = Math.max(0, seriesB.data[idx] ?? 0);
    const hA = (valA / maxVal) * chartHeight;
    const hB = (valB / maxVal) * chartHeight;

    doc.setFillColor(...seriesA.color);
    doc.rect(cx - barW - 0.8, chartTop + chartHeight - hA, barW, hA, 'F');

    doc.setFillColor(...seriesB.color);
    doc.rect(cx + 0.8, chartTop + chartHeight - hB, barW, hB, 'F');

    doc.setFont('times', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(51, 65, 85);
    doc.text(lbl.slice(-5), cx, chartTop + chartHeight + 4.5, { align: 'center' });
  });

  // Legend
  doc.setFillColor(...seriesA.color);
  doc.rect(chartLeft, y + h - 5, 3.5, 3.5, 'F');
  doc.setFont('times', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text(seriesA.name, chartLeft + 5, y + h - 2.2);

  doc.setFillColor(...seriesB.color);
  doc.rect(chartLeft + 45, y + h - 5, 3.5, 3.5, 'F');
  doc.text(seriesB.name, chartLeft + 50, y + h - 2.2);
}

export function buildPdfDocument(project: FpaProject, options: ExportOptions): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;

  doc.setFont('times', 'normal');

  const activeScenario = project.scenarios.find((s) => s.id === project.activeScenarioId);
  const forecastOut = runForecastEngine(project, undefined, activeScenario?.overrides);
  const budgetSummary = analyzeBudget(project);
  const scenariosOut = simulateAllScenarios(project);
  const varianceOut = runVarianceAnalysis(project);
  const histSeries = computeStatementSeries(
    [...project.historicalData].sort((a, b) => a.period.localeCompare(b.period)),
    project.assumptions
  );

  const fmtC = (val: number | null | undefined) =>
    formatCurrency(val, project.currency, project.decimalPrecision);
  const has = (k: ExportOptions['sections'][number]) => options.sections.includes(k);

  let hasWrittenFirstPage = false;
  const ensurePage = (sectionTitle: string) => {
    if (!hasWrittenFirstPage) {
      hasWrittenFirstPage = true;
    } else {
      doc.addPage();
    }
    doc.setFont('times', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(20, 32, 51);
    doc.text(sectionTitle, margin, 20);
    doc.setDrawColor(31, 48, 77);
    doc.setLineWidth(0.4);
    doc.line(margin, 22.5, pageWidth - margin, 22.5);
    return 29;
  };

  // 1. Cover Page
  if (has('cover')) {
    hasWrittenFirstPage = true;
    doc.setFillColor(20, 32, 51);
    doc.rect(0, 0, pageWidth, 62, 'F');

    if (project.companyLogoDataUrl) {
      try {
        doc.addImage(project.companyLogoDataUrl, 'PNG', margin, 14, 24, 24);
      } catch {
        // Skip invalid logo data cleanly
      }
    }

    const titleX = project.companyLogoDataUrl ? margin + 30 : margin;
    doc.setFont('times', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(255, 255, 255);
    doc.text(project.companyName, titleX, 26);

    doc.setFont('times', 'normal');
    doc.setFontSize(12);
    doc.setTextColor(203, 213, 225);
    doc.text(options.title || 'Financial Planning & Analysis Executive Report', titleX, 35);

    doc.setFont('times', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(20, 32, 51);
    doc.text('Report Metadata', margin, 80);

    autoTable(doc, {
      startY: 85,
      margin: { left: margin, right: margin },
      styles: { font: 'times', fontSize: 10.5, cellPadding: 3.5 },
      headStyles: { fillColor: [31, 48, 77], textColor: 255, font: 'times', fontStyle: 'bold' },
      body: [
        ['Project Name', project.name],
        ['Company Name', project.companyName],
        ['Industry', project.industry],
        ['Reporting Period', `FY ${project.financialYear}`],
        ['Reporting Currency', project.currency],
        ['Active Forecast Methodology', project.forecastConfig.activeMethod.replace(/_/g, ' ').toUpperCase()],
        ['Active Budget Methodology', project.budgetConfig.activeMethod.replace(/_/g, ' ').toUpperCase()],
        ['Active Scenario', activeScenario?.name ?? 'Base Case'],
        ['Report Generation Date', new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })],
      ],
    });
  }

  // 2. Executive Summary & KPIs
  if (has('executive_summary') || has('financial_dashboard')) {
    const startY = ensurePage('Executive Summary & Key Financial Indicators');
    const yr1 = forecastOut.forecastSeries.slice(0, 12);
    const fcRev = yr1.reduce((a, b) => a + b.totalRevenue, 0);
    const fcCogs = yr1.reduce((a, b) => a + b.totalCogs, 0);
    const fcGp = yr1.reduce((a, b) => a + b.grossProfit, 0);
    const fcEbitda = yr1.reduce((a, b) => a + b.ebitda, 0);
    const fcNi = yr1.reduce((a, b) => a + b.netIncome, 0);
    const endCash = yr1.length > 0 ? yr1[yr1.length - 1].endingCashBalance : 0;

    autoTable(doc, {
      startY,
      margin: { left: margin, right: margin },
      styles: { font: 'times', fontSize: 10, cellPadding: 3 },
      headStyles: { fillColor: [31, 48, 77], font: 'times', fontStyle: 'bold' },
      head: [['Key Financial Metric', 'Projected / Approved Value', 'Context']],
      body: [
        ['12-Month Forecasted Revenue', fmtC(fcRev), `${yr1.length} forecast months`],
        ['12-Month Forecasted COGS', fmtC(fcCogs), fcRev > 0 ? `${((fcCogs / fcRev) * 100).toFixed(1)}% of revenue` : '—'],
        ['Gross Profit & Margin', `${fmtC(fcGp)} (${fcRev > 0 ? ((fcGp / fcRev) * 100).toFixed(1) : '0.0'}%)`, 'Revenue minus COGS'],
        ['Forecasted EBITDA', fmtC(fcEbitda), 'Operating earnings before D&A'],
        ['Forecasted Net Income', fmtC(fcNi), `Effective Tax Rate: ${project.assumptions.taxRate}%`],
        ['Projected Ending Cash Balance', fmtC(endCash), 'End of forecast horizon'],
        ['Approved Expense Budget', fmtC(budgetSummary.totalEffectiveExpenseBudget), `${project.budgetConfig.activeMethod.replace(/_/g, ' ')} method`],
        ['Actual Expenses (YTD)', budgetSummary.hasActualData ? fmtC(budgetSummary.totalActualExpenses) : 'No actuals recorded', budgetSummary.overallUtilizationPct !== null ? `Utilization: ${budgetSummary.overallUtilizationPct.toFixed(1)}%` : 'Awaiting actuals'],
      ],
    });

    if (yr1.length > 0) {
      const afterTableY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120) + 10;
      if (afterTableY + 65 < pageHeight - 15) {
        drawBarComparisonChartOnPdf(
          doc,
          'Monthly Revenue vs Total Expenses (12-Month Forecast)',
          yr1.map((p) => p.period),
          { name: 'Forecasted Revenue', color: [31, 48, 77], data: yr1.map((p) => p.totalRevenue) },
          { name: 'COGS + OpEx', color: [148, 163, 184], data: yr1.map((p) => p.totalCogs + p.totalOperatingExpenses) },
          margin,
          afterTableY,
          pageWidth - margin * 2,
          62
        );
      }
    }
  }

  // 3. Historical Performance
  if (has('historical_data') && histSeries.length > 0) {
    const startY = ensurePage('Historical Financial Performance');
    const recent = histSeries.slice(-12);
    autoTable(doc, {
      startY,
      margin: { left: margin, right: margin },
      styles: { font: 'times', fontSize: 9, cellPadding: 2.5 },
      headStyles: { fillColor: [31, 48, 77], font: 'times', fontStyle: 'bold' },
      head: [['Period', 'Revenue', 'COGS', 'Gross Profit', 'OpEx', 'EBITDA', 'Net Income']],
      body: recent.map((p) => [
        p.period,
        fmtC(p.totalRevenue),
        fmtC(p.totalCogs),
        fmtC(p.grossProfit),
        fmtC(p.totalOperatingExpenses),
        fmtC(p.ebitda),
        fmtC(p.netIncome),
      ]),
    });
  }

  // 4. Forecasting Results
  if (has('forecasting') && forecastOut.forecastSeries.length > 0) {
    const startY = ensurePage(`Forecasting Results (${project.forecastConfig.activeMethod.replace(/_/g, ' ').toUpperCase()})`);
    autoTable(doc, {
      startY,
      margin: { left: margin, right: margin },
      styles: { font: 'times', fontSize: 8.8, cellPadding: 2.3 },
      headStyles: { fillColor: [31, 48, 77], font: 'times', fontStyle: 'bold' },
      head: [['Period', 'Revenue', 'Gross Profit', 'EBITDA', 'Net Income', 'Op Cash Flow', 'Ending Cash']],
      body: forecastOut.forecastSeries.map((p) => [
        p.period,
        fmtC(p.totalRevenue),
        fmtC(p.grossProfit),
        fmtC(p.ebitda),
        fmtC(p.netIncome),
        fmtC(p.operatingCashFlowComputed),
        fmtC(p.endingCashBalance),
      ]),
    });
  }

  // 5. Budget Overview & Departmental Budget
  if (has('budget') && budgetSummary.lineSummaries.length > 0) {
    const startY = ensurePage('Budget Overview & Utilization');
    autoTable(doc, {
      startY,
      margin: { left: margin, right: margin },
      styles: { font: 'times', fontSize: 8.8, cellPadding: 2.4 },
      headStyles: { fillColor: [31, 48, 77], font: 'times', fontStyle: 'bold' },
      head: [['Budget Line', 'Category', 'Original', 'Revised', 'Actual', 'Utilization']],
      body: budgetSummary.lineSummaries.map((l) => [
        l.name,
        l.budgetCategory,
        fmtC(l.originalBudget),
        fmtC(l.revisedBudget),
        l.actualSpending !== null ? fmtC(l.actualSpending) : '—',
        l.utilizationPct !== null ? formatPercent(l.utilizationPct, 1) : '—',
      ]),
    });
  }

  if (has('departmental_budget') && budgetSummary.departmentSummaries.length > 0) {
    const startY = ensurePage('Departmental Budget Allocation');
    autoTable(doc, {
      startY,
      margin: { left: margin, right: margin },
      styles: { font: 'times', fontSize: 9.5, cellPadding: 2.8 },
      headStyles: { fillColor: [31, 48, 77], font: 'times', fontStyle: 'bold' },
      head: [['Department', 'Target Cap', 'Allocated Lines', 'Share %', 'Actual Spend']],
      body: budgetSummary.departmentSummaries.map((d) => [
        d.departmentName,
        fmtC(d.targetAllocation),
        fmtC(d.allocatedLineSum),
        formatPercent(d.sharePct, 1),
        d.actualSpending !== null ? fmtC(d.actualSpending) : '—',
      ]),
    });
  }

  // 6. Scenario Comparison
  if (has('scenario_analysis') && scenariosOut.length > 0) {
    const startY = ensurePage('Scenario Planning Comparison');
    autoTable(doc, {
      startY,
      margin: { left: margin, right: margin },
      styles: { font: 'times', fontSize: 9, cellPadding: 2.6 },
      headStyles: { fillColor: [31, 48, 77], font: 'times', fontStyle: 'bold' },
      head: [['Scenario', 'Revenue', 'Gross Margin', 'EBITDA', 'Net Income', 'Op Cash Flow', 'Rev vs Base']],
      body: scenariosOut.map((s) => [
        s.scenario.name,
        fmtC(s.annualSummary.totalRevenue),
        formatPercent(s.annualSummary.grossMarginPct, 1),
        fmtC(s.annualSummary.ebitda),
        fmtC(s.annualSummary.netIncome),
        fmtC(s.annualSummary.operatingCashFlow),
        s.deltasVsBase.revenueDiffPct !== null ? formatPercent(s.deltasVsBase.revenueDiffPct, 1, true) : 'Base',
      ]),
    });

    const afterTableY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 90) + 10;
    if (afterTableY + 65 < pageHeight - 15) {
      drawBarComparisonChartOnPdf(
        doc,
        'Scenario Comparison: Annual Revenue vs Net Income',
        scenariosOut.map((s) => s.scenario.name),
        { name: 'Annual Revenue', color: [31, 48, 77], data: scenariosOut.map((s) => s.annualSummary.totalRevenue) },
        { name: 'Net Income', color: [16, 122, 87], data: scenariosOut.map((s) => s.annualSummary.netIncome) },
        margin,
        afterTableY,
        pageWidth - margin * 2,
        62
      );
    }
  }

  // 7. Variance Analysis
  if (has('variance_analysis') && varianceOut.hasSufficientData) {
    const startY = ensurePage(`Variance Analysis (${varianceOut.primaryLabel} vs ${varianceOut.comparatorLabel})`);
    autoTable(doc, {
      startY,
      margin: { left: margin, right: margin },
      styles: { font: 'times', fontSize: 8.8, cellPadding: 2.3 },
      headStyles: { fillColor: [31, 48, 77], font: 'times', fontStyle: 'bold' },
      head: [['Line Item', varianceOut.primaryLabel, varianceOut.comparatorLabel, 'Variance', 'Var %', 'Status']],
      body: varianceOut.lines.map((l) => [
        l.label,
        fmtC(l.primaryValue),
        fmtC(l.comparatorValue),
        fmtC(l.variance),
        l.variancePct !== null ? formatPercent(l.variancePct, 1, true) : '—',
        l.status.toUpperCase(),
      ]),
    });
  }

  // 8. Assumptions & Methodology
  if (has('assumptions') || has('methodology')) {
    const startY = ensurePage('Key Financial Assumptions & Methodology');
    const a = project.assumptions;
    autoTable(doc, {
      startY,
      margin: { left: margin, right: margin },
      styles: { font: 'times', fontSize: 9.5, cellPadding: 2.6 },
      headStyles: { fillColor: [31, 48, 77], font: 'times', fontStyle: 'bold' },
      head: [['Assumption', 'Value', 'Applicable Item']],
      body: [
        ['Revenue Growth Rate', `${a.revenueGrowthRate}%`, 'Total Revenue'],
        ['COGS Percentage of Revenue', `${a.cogsPercent}%`, 'Cost of Goods Sold'],
        ['Salary Growth Rate', `${a.salaryGrowthRate}%`, 'Salaries & Wages'],
        ['Operating Expense Growth', `${a.opexGrowthRate}%`, 'Operating Expenses'],
        ['Inflation Rate', `${a.inflationRate}%`, 'Rent & Escalating Costs'],
        ['Effective Tax Rate', `${a.taxRate}%`, 'Income Tax on Positive PBT'],
        ['Working Capital Days (DSO / DPO / DIO)', `${a.dsoDays} / ${a.dpoDays} / ${a.dioDays} days`, 'AR / AP / Inventory'],
      ],
    });
  }

  // Page numbering & footer across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('times', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${project.companyName} | FY ${project.financialYear} | Currency: ${project.currency}`,
      margin,
      pageHeight - 8
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: 'right',
    });
  }

  return doc;
}

export function exportProjectToPdfBlob(project: FpaProject, options: ExportOptions): Blob {
  const doc = buildPdfDocument(project, options);
  return doc.output('blob');
}
