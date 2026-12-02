import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Download,
  FileSpreadsheet,
  FileText,
  Square,
} from 'lucide-react';
import { SectionCard, WorkspaceHeader } from '../components/ui/Primitives';
import { useFpa } from '../context/FpaContext';
import { analyzeBudget } from '../engine/budgetEngine';
import {
  ExportSectionKey,
  exportProjectToExcelBlob,
} from '../engine/excelExportEngine';
import { runForecastEngine } from '../engine/forecastEngine';
import { exportProjectToPdfBlob } from '../engine/pdfExportEngine';
import { runVarianceAnalysis } from '../engine/varianceEngine';
import { formatDateTime, uid } from '../utils/formatters';

const SECTION_CATALOG: Array<{
  key: ExportSectionKey;
  label: string;
  description: string;
}> = [
  { key: 'cover', label: '1. Cover Page', description: 'Company name, logo, reporting period, currency, and generation date.' },
  { key: 'executive_summary', label: '2. Executive Summary & KPIs', description: 'Top-line forecast, EBITDA, net income, and budget utilization metrics.' },
  { key: 'assumptions', label: '3. Financial Assumptions', description: 'Editable assumptions table linked via Excel formulas.' },
  { key: 'historical_data', label: '4. Historical Data', description: 'Imported and entered historical monthly performance.' },
  { key: 'forecasting', label: '5. Forecasting Results', description: 'Period-by-period P&L and Cash Flow forecast with live formulas.' },
  { key: 'budget', label: '6. Budget Overview', description: 'Original vs Revised budget, actual spend, and conditional utilization formatting.' },
  { key: 'departmental_budget', label: '7. Departmental Budget', description: 'Departmental caps, line-item totals, and share percentages.' },
  { key: 'scenario_analysis', label: '8. Scenario Comparison', description: 'Base, Best, Worst, and custom scenarios side by side.' },
  { key: 'variance_analysis', label: '9. Variance Analysis', description: 'Absolute and percentage variances with favorable/unfavorable formulas.' },
  { key: 'financial_dashboard', label: '10. Financial Dashboard Summary', description: 'Forecast vs Budget comparison scorecard.' },
  { key: 'methodology', label: '11. Assumptions & Methodology', description: 'Accounting conventions and calculation definitions.' },
];

export const ReportsWorkspace: React.FC = () => {
  const { activeProject, updateActiveProject } = useFpa();
  const [reportTitle, setReportTitle] = useState(
    `${activeProject.companyName} — FY ${activeProject.financialYear} FP&A Report`
  );
  const [selectedSections, setSelectedSections] = useState<ExportSectionKey[]>([
    'cover',
    'executive_summary',
    'assumptions',
    'historical_data',
    'forecasting',
    'budget',
    'departmental_budget',
    'scenario_analysis',
    'variance_analysis',
    'financial_dashboard',
    'methodology',
  ]);
  const [exporting, setExporting] = useState<'xlsx' | 'pdf' | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const readiness = useMemo(() => {
    const fc = runForecastEngine(activeProject);
    const bg = analyzeBudget(activeProject);
    const vr = runVarianceAnalysis(activeProject);

    return {
      cover: true,
      executive_summary: true,
      assumptions: true,
      historical_data: activeProject.historicalData.length > 0,
      forecasting: fc.forecastSeries.some((p) => p.totalRevenue > 0 || p.totalOperatingExpenses > 0),
      budget: bg.lineSummaries.length > 0,
      departmental_budget: bg.departmentSummaries.some((d) => d.targetAllocation > 0 || d.allocatedLineSum > 0),
      scenario_analysis: activeProject.scenarios.length > 0,
      variance_analysis: vr.hasSufficientData,
      financial_dashboard: true,
      methodology: true,
    } as Record<ExportSectionKey, boolean>;
  }, [activeProject]);

  const toggleSection = (key: ExportSectionKey) => {
    setSelectedSections((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const effectiveSections = selectedSections.filter((k) => readiness[k]);

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = async () => {
    if (effectiveSections.length === 0) return;
    setExporting('xlsx');
    setFeedback(null);
    try {
      const blob = await exportProjectToExcelBlob(activeProject, {
        title: reportTitle,
        sections: effectiveSections,
      });
      const safeName = activeProject.companyName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      const filename = `${safeName}_fpa_report_fy${activeProject.financialYear}.xlsx`;
      triggerDownload(blob, filename);

      updateActiveProject(
        (prev) => ({
          ...prev,
          reportsHistory: [
            {
              id: uid('rep'),
              generatedAt: new Date().toISOString(),
              format: 'xlsx' as const,
              title: reportTitle,
              sectionsIncluded: effectiveSections,
            },
            ...prev.reportsHistory,
          ].slice(0, 20),
        }),
        { action: 'Excel Report Exported', details: `Generated ${filename} (${effectiveSections.length} sheets).` }
      );
      setFeedback(`Exported Excel workbook (${filename}) with live formulas and ${effectiveSections.length} sheet(s).`);
    } catch (err) {
      setFeedback(`Excel export failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = () => {
    if (effectiveSections.length === 0) return;
    setExporting('pdf');
    setFeedback(null);
    try {
      const blob = exportProjectToPdfBlob(activeProject, {
        title: reportTitle,
        sections: effectiveSections,
      });
      const safeName = activeProject.companyName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      const filename = `${safeName}_fpa_report_fy${activeProject.financialYear}.pdf`;
      triggerDownload(blob, filename);

      updateActiveProject(
        (prev) => ({
          ...prev,
          reportsHistory: [
            {
              id: uid('rep'),
              generatedAt: new Date().toISOString(),
              format: 'pdf' as const,
              title: reportTitle,
              sectionsIncluded: effectiveSections,
            },
            ...prev.reportsHistory,
          ].slice(0, 20),
        }),
        { action: 'PDF Report Exported', details: `Generated ${filename} (${effectiveSections.length} sections).` }
      );
      setFeedback(`Exported print-ready PDF report (${filename}) with Times New Roman typography and page numbering.`);
    } catch (err) {
      setFeedback(`PDF export failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setExporting(null);
    }
  };

  return (
    <div>
      <WorkspaceHeader
        title="Financial Reports & Export Center"
        purpose="Configure and export formula-driven Excel (.xlsx) workbooks and print-ready PDF (.pdf) executive reports."
        badge={`${effectiveSections.length} Active Section(s)`}
      />

      {feedback && (
        <div className="mb-5 rounded border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-900">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <SectionCard
          title="Report Configuration & Sections"
          subtitle="Empty sections are automatically excluded to prevent blank sheets or filler pages."
          className="lg:col-span-2"
        >
          <div className="mb-4">
            <label className="block text-xs font-semibold text-slate-700">Report Title</label>
            <input
              type="text"
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
              className="input-cell mt-1 w-full rounded px-3 py-2 text-sm font-semibold"
            />
          </div>

          <div className="mb-3 flex items-center justify-between text-xs">
            <span className="font-bold text-navy-900">Select Sections to Include</span>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setSelectedSections(SECTION_CATALOG.map((s) => s.key))}
                className="font-semibold text-navy-700 hover:underline"
              >
                Select All Available
              </button>
              <button
                type="button"
                onClick={() => setSelectedSections(['cover', 'executive_summary'])}
                className="font-semibold text-slate-600 hover:underline"
              >
                Executive Brief Only
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {SECTION_CATALOG.map((sec) => {
              const hasData = readiness[sec.key];
              const checked = selectedSections.includes(sec.key) && hasData;
              return (
                <button
                  key={sec.key}
                  type="button"
                  disabled={!hasData}
                  onClick={() => toggleSection(sec.key)}
                  className={`flex items-start gap-2.5 rounded border p-3 text-left transition ${
                    !hasData
                      ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-60'
                      : checked
                        ? 'border-navy-700 bg-navy-50/50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-navy-800" />
                  ) : (
                    <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  )}
                  <div>
                    <div className="text-xs font-bold text-navy-900">{sec.label}</div>
                    <div className="mt-0.5 text-[11px] text-slate-600">
                      {hasData ? sec.description : 'Unavailable: add project data in this module first.'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </SectionCard>

        <div className="space-y-6">
          <SectionCard
            title="Export Actions"
            subtitle={`Currency: ${activeProject.currency} | FY ${activeProject.financialYear}`}
          >
            <div className="space-y-3">
              <button
                type="button"
                disabled={exporting !== null || effectiveSections.length === 0}
                onClick={handleExportExcel}
                className="flex w-full items-center justify-center gap-2 rounded bg-emerald-800 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>{exporting === 'xlsx' ? 'Building Workbook...' : 'Export Excel (.xlsx)'}</span>
              </button>
              <p className="text-[11px] text-slate-600">
                Generates a structured workbook with editable blue-text assumptions, live Excel formulas (`SUM`, `IF`, linked `Assumptions` rates), conditional formatting, and Times New Roman styling.
              </p>

              <hr className="border-slate-200" />

              <button
                type="button"
                disabled={exporting !== null || effectiveSections.length === 0}
                onClick={handleExportPdf}
                className="flex w-full items-center justify-center gap-2 rounded bg-navy-800 px-4 py-3 text-sm font-bold text-white hover:bg-navy-900 disabled:opacity-50"
              >
                <FileText className="h-4 w-4" />
                <span>{exporting === 'pdf' ? 'Generating PDF...' : 'Export Print-Ready PDF (.pdf)'}</span>
              </button>
              <p className="text-[11px] text-slate-600">
                Generates a paginated A4 executive report with cover page, company branding, embedded bar comparison charts, formatted financial tables, and Times New Roman typography.
              </p>
            </div>
          </SectionCard>

          <SectionCard title="Recent Export History" subtitle="Reports generated in this project">
            {activeProject.reportsHistory.length === 0 ? (
              <div className="text-xs text-slate-500">No reports exported yet.</div>
            ) : (
              <div className="max-h-60 space-y-2 overflow-y-auto text-xs">
                {activeProject.reportsHistory.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-start justify-between gap-2 rounded border border-slate-200 bg-slate-50 p-2.5"
                  >
                    <div>
                      <div className="font-bold text-navy-900">{r.title}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {r.format.toUpperCase()} &middot; {r.sectionsIncluded.length} sections &middot;{' '}
                        {formatDateTime(r.generatedAt)}
                      </div>
                    </div>
                    <Download className="h-3.5 w-3.5 shrink-0 text-navy-600" />
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
};
