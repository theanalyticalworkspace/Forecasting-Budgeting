import ExcelJS from 'exceljs';
import {
  CurrencyCode,
  PeriodFinancialRecord,
  ValidationIssue,
} from '../types/fpa';

export type TemplateType =
  | 'historical_data'
  | 'revenue_forecasting'
  | 'expense_forecasting'
  | 'budget_preparation'
  | 'departmental_budgeting'
  | 'cash_flow_forecasting'
  | 'scenario_planning'
  | 'actual_results';

export interface ParsedTabularDataset {
  headers: string[];
  rows: Array<Record<string, unknown>>;
  rawFormulaCells: Array<{ row: number; col: string; value: string }>;
  detectedCurrency?: string;
}

export interface TargetFieldDef {
  key: keyof PeriodFinancialRecord;
  label: string;
  required?: boolean;
  nonNegativeExpected?: boolean;
}

export const TARGET_IMPORT_FIELDS: TargetFieldDef[] = [
  { key: 'period', label: 'Period (YYYY-MM)', required: true },
  { key: 'productRevenue', label: 'Product Revenue', nonNegativeExpected: true },
  { key: 'serviceRevenue', label: 'Service Revenue', nonNegativeExpected: true },
  { key: 'subscriptionRevenue', label: 'Subscription Revenue', nonNegativeExpected: true },
  { key: 'otherRevenue', label: 'Other Revenue', nonNegativeExpected: true },
  { key: 'directLabor', label: 'Direct Labor (COGS)', nonNegativeExpected: true },
  { key: 'rawMaterials', label: 'Raw Materials (COGS)', nonNegativeExpected: true },
  { key: 'productionCosts', label: 'Production Costs (COGS)', nonNegativeExpected: true },
  { key: 'otherDirectCosts', label: 'Other Direct Costs (COGS)', nonNegativeExpected: true },
  { key: 'salariesWages', label: 'Salaries & Wages', nonNegativeExpected: true },
  { key: 'marketingExpenses', label: 'Marketing Expenses', nonNegativeExpected: true },
  { key: 'rent', label: 'Rent & Facilities', nonNegativeExpected: true },
  { key: 'utilities', label: 'Utilities', nonNegativeExpected: true },
  { key: 'administrativeExpenses', label: 'Administrative Expenses', nonNegativeExpected: true },
  { key: 'researchAndDevelopment', label: 'Research & Development', nonNegativeExpected: true },
  { key: 'technologyExpenses', label: 'Technology Expenses', nonNegativeExpected: true },
  { key: 'depreciationAndAmortization', label: 'Depreciation & Amortization', nonNegativeExpected: true },
  { key: 'otherOperatingExpenses', label: 'Other Operating Expenses', nonNegativeExpected: true },
  { key: 'interestExpense', label: 'Interest Expense', nonNegativeExpected: true },
  { key: 'taxExpense', label: 'Income Tax Expense', nonNegativeExpected: true },
  { key: 'operatingCashFlow', label: 'Operating Cash Flow' },
  { key: 'investingCashFlow', label: 'Investing Cash Flow' },
  { key: 'financingCashFlow', label: 'Financing Cash Flow' },
  { key: 'beginningCashBalance', label: 'Beginning Cash Balance' },
  { key: 'capex', label: 'Capital Expenditures (CAPEX)', nonNegativeExpected: true },
  { key: 'accountsReceivable', label: 'Accounts Receivable', nonNegativeExpected: true },
  { key: 'accountsPayable', label: 'Accounts Payable', nonNegativeExpected: true },
  { key: 'inventory', label: 'Inventory', nonNegativeExpected: true },
  { key: 'unitsSold', label: 'Units Sold', nonNegativeExpected: true },
  { key: 'customers', label: 'Customers', nonNegativeExpected: true },
  { key: 'headcount', label: 'Headcount', nonNegativeExpected: true },
];

export const TEMPLATE_METADATA: Record<
  TemplateType,
  {
    title: string;
    description: string;
    columns: Array<{ name: string; required: boolean; format: string; example: string | number }>;
    sampleRows: Array<Record<string, string | number>>;
  }
> = {
  historical_data: {
    title: 'Historical Financial Data Template',
    description: 'Monthly historical revenue, COGS, operating expenses, cash flow, and working capital balances.',
    columns: [
      { name: 'period', required: true, format: 'YYYY-MM', example: '2025-01' },
      { name: 'currency', required: false, format: 'ISO Code (USD, EUR)', example: 'USD' },
      { name: 'productRevenue', required: true, format: 'Number', example: 110000 },
      { name: 'serviceRevenue', required: false, format: 'Number', example: 42000 },
      { name: 'subscriptionRevenue', required: false, format: 'Number', example: 54000 },
      { name: 'otherRevenue', required: false, format: 'Number', example: 4000 },
      { name: 'directLabor', required: false, format: 'Number', example: 29000 },
      { name: 'rawMaterials', required: false, format: 'Number', example: 35000 },
      { name: 'productionCosts', required: false, format: 'Number', example: 12000 },
      { name: 'salariesWages', required: false, format: 'Number', example: 44000 },
      { name: 'marketingExpenses', required: false, format: 'Number', example: 17500 },
      { name: 'rent', required: false, format: 'Number', example: 10000 },
      { name: 'administrativeExpenses', required: false, format: 'Number', example: 8200 },
      { name: 'researchAndDevelopment', required: false, format: 'Number', example: 13000 },
      { name: 'depreciationAndAmortization', required: false, format: 'Number', example: 4200 },
      { name: 'capex', required: false, format: 'Number', example: 3500 },
      { name: 'accountsReceivable', required: false, format: 'Number', example: 215000 },
      { name: 'accountsPayable', required: false, format: 'Number', example: 71000 },
      { name: 'inventory', required: false, format: 'Number', example: 62000 },
    ],
    sampleRows: [
      {
        period: '2025-01',
        currency: 'USD',
        productRevenue: 110000,
        serviceRevenue: 42000,
        subscriptionRevenue: 54000,
        otherRevenue: 4000,
        directLabor: 29000,
        rawMaterials: 35000,
        productionCosts: 12000,
        salariesWages: 44000,
        marketingExpenses: 17500,
        rent: 10000,
        administrativeExpenses: 8200,
        researchAndDevelopment: 13000,
        depreciationAndAmortization: 4200,
        capex: 3500,
        accountsReceivable: 215000,
        accountsPayable: 71000,
        inventory: 62000,
      },
      {
        period: '2025-02',
        currency: 'USD',
        productRevenue: 114500,
        serviceRevenue: 43500,
        subscriptionRevenue: 55500,
        otherRevenue: 4200,
        directLabor: 30100,
        rawMaterials: 36400,
        productionCosts: 12500,
        salariesWages: 44500,
        marketingExpenses: 18200,
        rent: 10000,
        administrativeExpenses: 8300,
        researchAndDevelopment: 13200,
        depreciationAndAmortization: 4200,
        capex: 3500,
        accountsReceivable: 221000,
        accountsPayable: 73000,
        inventory: 64000,
      },
    ],
  },
  actual_results: {
    title: 'Actual Financial Results Template',
    description: 'Monthly realized actuals for Actual vs Budget and Actual vs Forecast variance analysis.',
    columns: [
      { name: 'period', required: true, format: 'YYYY-MM', example: '2026-01' },
      { name: 'currency', required: false, format: 'ISO Code', example: 'USD' },
      { name: 'productRevenue', required: true, format: 'Number', example: 121000 },
      { name: 'serviceRevenue', required: false, format: 'Number', example: 49000 },
      { name: 'subscriptionRevenue', required: false, format: 'Number', example: 64000 },
      { name: 'directLabor', required: false, format: 'Number', example: 32500 },
      { name: 'rawMaterials', required: false, format: 'Number', example: 40000 },
      { name: 'salariesWages', required: false, format: 'Number', example: 48500 },
      { name: 'marketingExpenses', required: false, format: 'Number', example: 21000 },
      { name: 'rent', required: false, format: 'Number', example: 10500 },
      { name: 'administrativeExpenses', required: false, format: 'Number', example: 8400 },
      { name: 'researchAndDevelopment', required: false, format: 'Number', example: 14500 },
      { name: 'technologyExpenses', required: false, format: 'Number', example: 6400 },
    ],
    sampleRows: [
      {
        period: '2026-01',
        currency: 'USD',
        productRevenue: 121000,
        serviceRevenue: 49000,
        subscriptionRevenue: 64000,
        directLabor: 32500,
        rawMaterials: 40000,
        salariesWages: 48500,
        marketingExpenses: 21000,
        rent: 10500,
        administrativeExpenses: 8400,
        researchAndDevelopment: 14500,
        technologyExpenses: 6400,
      },
    ],
  },
  revenue_forecasting: {
    title: 'Revenue Forecasting Template',
    description: 'Revenue stream breakdown and operational volume/customer drivers.',
    columns: [
      { name: 'period', required: true, format: 'YYYY-MM', example: '2026-01' },
      { name: 'productRevenue', required: true, format: 'Number', example: 125000 },
      { name: 'serviceRevenue', required: false, format: 'Number', example: 50000 },
      { name: 'subscriptionRevenue', required: false, format: 'Number', example: 66000 },
      { name: 'otherRevenue', required: false, format: 'Number', example: 5000 },
      { name: 'unitsSold', required: false, format: 'Integer', example: 620 },
      { name: 'customers', required: false, format: 'Integer', example: 315 },
    ],
    sampleRows: [
      {
        period: '2026-01',
        productRevenue: 125000,
        serviceRevenue: 50000,
        subscriptionRevenue: 66000,
        otherRevenue: 5000,
        unitsSold: 620,
        customers: 315,
      },
    ],
  },
  expense_forecasting: {
    title: 'Expense Forecasting Template',
    description: 'COGS and operating expense categories by period.',
    columns: [
      { name: 'period', required: true, format: 'YYYY-MM', example: '2026-01' },
      { name: 'directLabor', required: false, format: 'Number', example: 32000 },
      { name: 'rawMaterials', required: false, format: 'Number', example: 39000 },
      { name: 'salariesWages', required: true, format: 'Number', example: 48000 },
      { name: 'marketingExpenses', required: false, format: 'Number', example: 20000 },
      { name: 'rent', required: false, format: 'Number', example: 10500 },
      { name: 'utilities', required: false, format: 'Number', example: 2600 },
      { name: 'administrativeExpenses', required: false, format: 'Number', example: 8400 },
      { name: 'researchAndDevelopment', required: false, format: 'Number', example: 14500 },
      { name: 'technologyExpenses', required: false, format: 'Number', example: 6400 },
    ],
    sampleRows: [
      {
        period: '2026-01',
        directLabor: 32000,
        rawMaterials: 39000,
        salariesWages: 48000,
        marketingExpenses: 20000,
        rent: 10500,
        utilities: 2600,
        administrativeExpenses: 8400,
        researchAndDevelopment: 14500,
        technologyExpenses: 6400,
      },
    ],
  },
  budget_preparation: {
    title: 'Budget Preparation Template',
    description: 'Annual & monthly budget template structured by category and cost behavior.',
    columns: [
      { name: 'budgetCategory', required: true, format: 'Text', example: 'Marketing Budget' },
      { name: 'lineName', required: true, format: 'Text', example: 'Digital Demand Generation' },
      { name: 'department', required: true, format: 'Text', example: 'Marketing' },
      { name: 'costType', required: false, format: 'fixed | variable | semi_variable', example: 'variable' },
      { name: 'annualBudget', required: true, format: 'Number', example: 240000 },
    ],
    sampleRows: [
      {
        budgetCategory: 'Marketing Budget',
        lineName: 'Digital Demand Generation',
        department: 'Marketing',
        costType: 'variable',
        annualBudget: 240000,
      },
    ],
  },
  departmental_budgeting: {
    title: 'Departmental Budgeting Template',
    description: 'Departmental budget allocations across Q1–Q4.',
    columns: [
      { name: 'departmentCode', required: true, format: 'Text', example: 'OPS' },
      { name: 'departmentName', required: true, format: 'Text', example: 'Operations & Production' },
      { name: 'q1Budget', required: true, format: 'Number', example: 280000 },
      { name: 'q2Budget', required: true, format: 'Number', example: 290000 },
      { name: 'q3Budget', required: true, format: 'Number', example: 295000 },
      { name: 'q4Budget', required: true, format: 'Number', example: 300000 },
    ],
    sampleRows: [
      {
        departmentCode: 'OPS',
        departmentName: 'Operations & Production',
        q1Budget: 280000,
        q2Budget: 290000,
        q3Budget: 295000,
        q4Budget: 300000,
      },
    ],
  },
  cash_flow_forecasting: {
    title: 'Cash Flow Forecasting Template',
    description: 'Monthly operating, investing, and financing cash flow movements.',
    columns: [
      { name: 'period', required: true, format: 'YYYY-MM', example: '2026-01' },
      { name: 'beginningCashBalance', required: false, format: 'Number', example: 500000 },
      { name: 'operatingCashFlow', required: true, format: 'Number', example: 42000 },
      { name: 'investingCashFlow', required: false, format: 'Number', example: -12000 },
      { name: 'financingCashFlow', required: false, format: 'Number', example: -2000 },
      { name: 'capex', required: false, format: 'Number', example: 12000 },
    ],
    sampleRows: [
      {
        period: '2026-01',
        beginningCashBalance: 500000,
        operatingCashFlow: 42000,
        investingCashFlow: -12000,
        financingCashFlow: -2000,
        capex: 12000,
      },
    ],
  },
  scenario_planning: {
    title: 'Scenario Planning Assumptions Template',
    description: 'Scenario comparison assumptions relative to Base Case.',
    columns: [
      { name: 'scenarioName', required: true, format: 'Text', example: 'Upside Case' },
      { name: 'revenueGrowthDeltaPct', required: true, format: 'Number (%)', example: 6 },
      { name: 'cogsPercentDeltaPct', required: true, format: 'Number (%)', example: -1.5 },
      { name: 'opexGrowthDeltaPct', required: true, format: 'Number (%)', example: 1.0 },
      { name: 'inflationDeltaPct', required: false, format: 'Number (%)', example: 0 },
    ],
    sampleRows: [
      {
        scenarioName: 'Upside Case',
        revenueGrowthDeltaPct: 6,
        cogsPercentDeltaPct: -1.5,
        opexGrowthDeltaPct: 1.0,
        inflationDeltaPct: 0,
      },
    ],
  },
};

const FORMULA_ERROR_TOKENS = ['#NULL!', '#REF!', '#DIV/0!', '#VALUE!', '#NAME?', '#N/A', '#NUM!'];

/** A sheet as a grid of plain cell values, starting at its first used row and column. */
interface CellGrid {
  cells: unknown[][];
  rawFormulaCells: ParsedTabularDataset['rawFormulaCells'];
}

function columnLetters(col: number): string {
  let s = '';
  for (let n = col; n > 0; n = Math.floor((n - 1) / 26)) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  }
  return s;
}

function isErrorToken(value: unknown): value is string {
  return typeof value === 'string' && FORMULA_ERROR_TOKENS.includes(value.trim());
}

/** Splits CSV text into rows of strings (RFC 4180 quoting; comma, semicolon or tab separated). */
function splitCsv(text: string): string[][] {
  let body = text.replace(/^﻿/, '');
  let sep: string | undefined;
  const sepLine = body.match(/^sep=(.)\r?\n/i);
  if (sepLine) {
    sep = sepLine[1];
    body = body.slice(sepLine[0].length);
  }
  if (!sep) {
    // Pick the separator that occurs most often in the header line (outside quotes).
    const firstLine = (body.split(/\r\n|\n|\r/)[0] ?? '').replace(/"[^"]*"/g, '');
    const counts = [',', ';', '\t'].map((c) => [c, firstLine.split(c).length - 1] as const);
    sep = counts.reduce((best, cur) => (cur[1] > best[1] ? cur : best))[0];
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (inQuotes) {
      if (ch === '"') {
        if (body[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && body[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function parseCsvText(csvText: string): ParsedTabularDataset {
  const rawFormulaCells: ParsedTabularDataset['rawFormulaCells'] = [];
  const cells = splitCsv(csvText).map((fields, r) =>
    fields.map((value, c) => {
      if (isErrorToken(value)) {
        rawFormulaCells.push({ row: r + 1, col: `${columnLetters(c + 1)}${r + 1}`, value: value.trim() });
        return null;
      }
      // CSV values stay as text; formulas such as "=SUM(A1:A2)" are kept so validation flags them.
      return value === '' ? null : value;
    })
  );
  return datasetFromGrid({ cells, rawFormulaCells });
}

type PlainCell = { value: unknown } | { error: string };

/** Converts a stored cell value or cached formula result into a plain value. */
function plainScalar(v: unknown): PlainCell {
  if (v === null || v === undefined) return { value: null };
  if (v instanceof Date) {
    // ExcelJS dates are UTC midnight; keep the calendar date regardless of the browser's time zone.
    if (isNaN(v.getTime())) return { value: null };
    const y = v.getUTCFullYear();
    const m = String(v.getUTCMonth() + 1).padStart(2, '0');
    const d = String(v.getUTCDate()).padStart(2, '0');
    return { value: `${y}-${m}-${d}` };
  }
  if (typeof v !== 'object') return isErrorToken(v) ? { error: v.trim() } : { value: v };

  const obj = v as Record<string, unknown>;
  if ('error' in obj) return { error: String(obj.error) };
  if (Array.isArray(obj.richText)) {
    return { value: (obj.richText as Array<{ text: string }>).map((t) => t.text).join('') };
  }
  if ('text' in obj) return { value: String(obj.text) }; // hyperlink
  return { value: String(v) };
}

/** Turns an ExcelJS cell into a plain value, or reports it as a formula error. */
function plainCellValue(cell: ExcelJS.Cell): PlainCell {
  const v = cell.value as unknown;
  if (v && typeof v === 'object' && ('formula' in v || 'sharedFormula' in v)) {
    const result = (v as { result?: unknown }).result;
    if (result === undefined || result === null || result === '') {
      // No cached result: surface the formula text so validation reports it as unresolved.
      return { value: `=${cell.formula}` };
    }
    return plainScalar(result);
  }
  return plainScalar(v);
}

export async function parseSpreadsheetBuffer(buffer: ArrayBuffer): Promise<ParsedTabularDataset> {
  const sig = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  if (sig[0] !== 0x50 || sig[1] !== 0x4b) {
    // .xlsx files are zip archives starting with "PK"; legacy .xls and other formats are not.
    throw new Error('Only .xlsx and .csv files are supported. Re-save the file as .xlsx (Excel Workbook) and try again.');
  }

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  // Prefer 'Data' sheet if present, else first sheet
  const sheet =
    wb.worksheets.find((ws) => ws.name.toLowerCase() === 'data') ?? wb.worksheets[0];
  if (!sheet) return { headers: [], rows: [], rawFormulaCells: [] };

  const rawFormulaCells: ParsedTabularDataset['rawFormulaCells'] = [];
  let minRow = Infinity;
  let minCol = Infinity;
  const values = new Map<string, unknown>();
  sheet.eachRow({ includeEmpty: false }, (row, r) => {
    row.eachCell({ includeEmpty: false }, (cell, c) => {
      const plain = plainCellValue(cell);
      if ('error' in plain) {
        rawFormulaCells.push({ row: r, col: cell.address, value: plain.error });
        return;
      }
      if (plain.value === null || plain.value === '') return;
      values.set(`${r}:${c}`, plain.value);
      minRow = Math.min(minRow, r);
      minCol = Math.min(minCol, c);
    });
  });
  if (values.size === 0) return { headers: [], rows: [], rawFormulaCells };

  const cells: unknown[][] = [];
  for (const [key, value] of values) {
    const [r, c] = key.split(':').map(Number);
    (cells[r - minRow] ??= [])[c - minCol] = value;
  }
  return datasetFromGrid({ cells, rawFormulaCells });
}

function datasetFromGrid(grid: CellGrid): ParsedTabularDataset {
  const { cells, rawFormulaCells } = grid;
  const width = cells.reduce((w, r) => Math.max(w, r?.length ?? 0), 0);
  const isEmpty = (v: unknown) => v === null || v === undefined || v === '';

  // Header names follow the usual spreadsheet-to-JSON conventions: blank -> __EMPTY, repeats -> name_1.
  const headerRow = cells[0] ?? [];
  const seen = new Map<string, number>();
  const headers: string[] = [];
  for (let c = 0; c < width; c++) {
    const base = isEmpty(headerRow[c]) ? '__EMPTY' : String(headerRow[c]);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    headers.push(count === 0 ? base : `${base}_${count}`);
  }

  const rows: Array<Record<string, unknown>> = [];
  for (let r = 1; r < cells.length; r++) {
    const line = cells[r] ?? [];
    if (headers.every((_, c) => isEmpty(line[c]))) continue; // skip blank rows
    const record: Record<string, unknown> = {};
    headers.forEach((h, c) => {
      record[h] = isEmpty(line[c]) ? '' : line[c];
    });
    rows.push(record);
  }

  let detectedCurrency: string | undefined;
  if (rows.length > 0) {
    const currKey = headers.find((h) => h.toLowerCase().includes('currency'));
    if (currKey) {
      const vals = rows
        .map((r) => String(r[currKey] ?? '').trim().toUpperCase())
        .filter(Boolean);
      const unique = Array.from(new Set(vals));
      if (unique.length === 1) detectedCurrency = unique[0];
      else if (unique.length > 1) detectedCurrency = 'MIXED';
    }
  }

  return { headers, rows, rawFormulaCells, detectedCurrency };
}

export function normalizePeriodString(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return `${raw.getFullYear()}-${String(raw.getMonth() + 1).padStart(2, '0')}`;
  }
  const s = String(raw).trim();
  if (!s) return null;

  // Excel serial number date
  if (/^\d{5}$/.test(s)) {
    const serial = Number(s);
    const utcDays = Math.floor(serial - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!isNaN(d.getTime())) {
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    }
  }

  // YYYY-MM or YYYY/MM
  const ym = s.match(/^(\d{4})[-/](\d{1,2})(?:[-/]\d{1,2})?$/);
  if (ym) {
    const yr = Number(ym[1]);
    const mo = Number(ym[2]);
    if (yr >= 1990 && yr <= 2100 && mo >= 1 && mo <= 12) {
      return `${yr}-${String(mo).padStart(2, '0')}`;
    }
  }

  // Try standard Date parse
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const yr = parsed.getFullYear();
    const mo = parsed.getMonth() + 1;
    if (yr >= 1990 && yr <= 2100) {
      return `${yr}-${String(mo).padStart(2, '0')}`;
    }
  }

  return null;
}

export function autoSuggestMapping(headers: string[]): Record<string, keyof PeriodFinancialRecord | ''> {
  const mapping: Record<string, keyof PeriodFinancialRecord | ''> = {};
  const aliases: Array<[string[], keyof PeriodFinancialRecord]> = [
    [['period', 'date', 'month', 'ym'], 'period'],
    [['productrevenue', 'product_revenue', 'product rev', 'productsales'], 'productRevenue'],
    [['servicerevenue', 'service_revenue', 'services'], 'serviceRevenue'],
    [['subscriptionrevenue', 'subscription_revenue', 'mrr', 'saas'], 'subscriptionRevenue'],
    [['otherrevenue', 'other_revenue'], 'otherRevenue'],
    [['directlabor', 'direct_labor'], 'directLabor'],
    [['rawmaterials', 'raw_materials', 'materials'], 'rawMaterials'],
    [['productioncosts', 'production_costs', 'cogs_other'], 'productionCosts'],
    [['otherdirectcosts', 'other_direct_costs'], 'otherDirectCosts'],
    [['salarieswages', 'salaries_wages', 'payroll', 'salaries'], 'salariesWages'],
    [['marketingexpenses', 'marketing_expenses', 'marketing'], 'marketingExpenses'],
    [['rent', 'lease', 'facilities'], 'rent'],
    [['utilities'], 'utilities'],
    [['administrativeexpenses', 'administrative_expenses', 'admin', 'gna'], 'administrativeExpenses'],
    [['researchanddevelopment', 'research_and_development', 'rnd', 'r&d'], 'researchAndDevelopment'],
    [['technologyexpenses', 'technology_expenses', 'it', 'software', 'cloud'], 'technologyExpenses'],
    [['depreciationandamortization', 'depreciation', 'da', 'd&a'], 'depreciationAndAmortization'],
    [['otheroperatingexpenses', 'other_opex', 'otheropex'], 'otherOperatingExpenses'],
    [['interestexpense', 'interest'], 'interestExpense'],
    [['taxexpense', 'tax'], 'taxExpense'],
    [['operatingcashflow', 'ocf'], 'operatingCashFlow'],
    [['investingcashflow', 'icf'], 'investingCashFlow'],
    [['financingcashflow', 'fcf'], 'financingCashFlow'],
    [['beginningcashbalance', 'openingcash'], 'beginningCashBalance'],
    [['capex', 'capitalexpenditure'], 'capex'],
    [['accountsreceivable', 'ar'], 'accountsReceivable'],
    [['accountspayable', 'ap'], 'accountsPayable'],
    [['inventory'], 'inventory'],
    [['unitssold', 'units'], 'unitsSold'],
    [['customers'], 'customers'],
    [['headcount', 'employees'], 'headcount'],
  ];

  for (const h of headers) {
    const norm = h.toLowerCase().replace(/[^a-z0-9]/g, '');
    let matched: keyof PeriodFinancialRecord | '' = '';
    for (const [keys, target] of aliases) {
      if (keys.some((k) => k.replace(/[^a-z0-9]/g, '') === norm)) {
        matched = target;
        break;
      }
    }
    mapping[h] = matched;
  }
  return mapping;
}

export function validateAndTransformImport(
  dataset: ParsedTabularDataset,
  mapping: Record<string, keyof PeriodFinancialRecord | ''>,
  origin: 'historical' | 'actual',
  expectedCurrency: CurrencyCode
): {
  records: PeriodFinancialRecord[];
  issues: ValidationIssue[];
} {
  const issues: ValidationIssue[] = [];
  const records: PeriodFinancialRecord[] = [];
  const seenPeriods = new Set<string>();

  for (const fc of dataset.rawFormulaCells) {
    issues.push({
      rowIndex: fc.row,
      field: fc.col,
      severity: 'error',
      message: `Spreadsheet formula error detected (${fc.value}) in cell ${fc.col}.`,
      suggestion: 'Fix the formula in the source file and export values before importing.',
    });
  }

  if (dataset.detectedCurrency === 'MIXED') {
    issues.push({
      rowIndex: 0,
      field: 'currency',
      severity: 'error',
      message: 'Multiple currencies detected in the currency column.',
      suggestion: `Convert all rows to ${expectedCurrency} before importing.`,
    });
  } else if (
    dataset.detectedCurrency &&
    dataset.detectedCurrency !== expectedCurrency
  ) {
    issues.push({
      rowIndex: 0,
      field: 'currency',
      severity: 'warning',
      message: `Dataset currency (${dataset.detectedCurrency}) differs from project currency (${expectedCurrency}).`,
      suggestion: 'Verify values are translated to the project reporting currency.',
    });
  }

  const periodSourceCol = Object.keys(mapping).find((col) => mapping[col] === 'period');
  if (!periodSourceCol) {
    issues.push({
      rowIndex: 0,
      field: 'period',
      severity: 'error',
      message: 'No column is mapped to Period (YYYY-MM).',
      suggestion: 'Map one column to "Period (YYYY-MM)".',
    });
    return { records: [], issues };
  }

  const fieldDefs = new Map(TARGET_IMPORT_FIELDS.map((f) => [f.key, f]));

  dataset.rows.forEach((rawRow, idx) => {
    const rowNum = idx + 2; // 1-based header + row
    const periodVal = normalizePeriodString(rawRow[periodSourceCol]);
    if (!periodVal) {
      issues.push({
        rowIndex: rowNum,
        field: periodSourceCol,
        severity: 'error',
        message: `Invalid or missing date/period "${String(rawRow[periodSourceCol] ?? '')}".`,
        suggestion: 'Use YYYY-MM format (e.g., 2025-01).',
      });
      return;
    }

    if (seenPeriods.has(periodVal)) {
      issues.push({
        rowIndex: rowNum,
        field: periodSourceCol,
        severity: 'error',
        message: `Duplicate record for period ${periodVal}.`,
        suggestion: 'Consolidate or remove duplicate period rows.',
      });
      return;
    }
    seenPeriods.add(periodVal);

    const [yrStr, moStr] = periodVal.split('-');
    const year = Number(yrStr);
    const month = Number(moStr);

    const record: PeriodFinancialRecord = {
      period: periodVal,
      year,
      month,
      quarter: Math.ceil(month / 3),
      dataOrigin: origin,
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

    let rowHasFatal = false;

    for (const [srcCol, targetKey] of Object.entries(mapping)) {
      if (!targetKey || targetKey === 'period') continue;
      const rawCell = rawRow[srcCol];
      if (rawCell === '' || rawCell === null || rawCell === undefined) {
        if (fieldDefs.get(targetKey)?.required) {
          issues.push({
            rowIndex: rowNum,
            field: srcCol,
            severity: 'warning',
            message: `Missing required value for ${fieldDefs.get(targetKey)?.label}. Treated as 0 if imported.`,
            suggestion: 'Provide a numeric amount or verify 0 is intended.',
          });
        }
        continue;
      }

      const strVal = String(rawCell).trim();
      if (strVal.startsWith('=')) {
        issues.push({
          rowIndex: rowNum,
          field: srcCol,
          severity: 'error',
          message: `Unresolved formula string "${strVal}" in ${srcCol}.`,
          suggestion: 'Evaluate formulas in Excel and save numeric values.',
        });
        rowHasFatal = true;
        continue;
      }

      const cleaned = strVal.replace(/[$,\s]/g, '');
      const num = Number(cleaned);
      if (!Number.isFinite(num)) {
        issues.push({
          rowIndex: rowNum,
          field: srcCol,
          severity: 'error',
          message: `Invalid number "${strVal}" in column ${srcCol}.`,
          suggestion: 'Enter a valid numeric value without text characters.',
        });
        rowHasFatal = true;
        continue;
      }

      if (num < 0 && fieldDefs.get(targetKey)?.nonNegativeExpected) {
        issues.push({
          rowIndex: rowNum,
          field: srcCol,
          severity: 'warning',
          message: `Negative value (${num}) in ${fieldDefs.get(targetKey)?.label}.`,
          suggestion: 'Confirm whether this negative figure is an intentional reversal/credit.',
        });
      }

      (record[targetKey] as number) = num;
    }

    if (!rowHasFatal) {
      records.push(record);
    }
  });

  // Period consistency gap check
  const sorted = [...records].sort((a, b) => a.period.localeCompare(b.period));
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const monthDiff = (curr.year - prev.year) * 12 + (curr.month - prev.month);
    if (monthDiff > 1) {
      issues.push({
        rowIndex: i + 2,
        field: 'period',
        severity: 'warning',
        message: `Period gap detected between ${prev.period} and ${curr.period} (${monthDiff - 1} missing month(s)).`,
        suggestion: 'Ensure contiguous monthly periods for trend, moving average, and seasonal models.',
      });
    }
  }

  return { records: sorted, issues };
}

export async function generateTemplateWorkbookBlob(
  templateType: TemplateType
): Promise<Blob> {
  const meta = TEMPLATE_METADATA[templateType];
  const wb = new ExcelJS.Workbook();
  wb.creator = 'The Analytical Workspace';
  wb.created = new Date();

  const instrSheet = wb.addWorksheet('Instructions');
  instrSheet.columns = [
    { header: 'Field / Column Name', key: 'name', width: 28 },
    { header: 'Requirement', key: 'req', width: 16 },
    { header: 'Supported Format', key: 'format', width: 26 },
    { header: 'Example Value', key: 'example', width: 22 },
  ];

  instrSheet.insertRow(1, [meta.title]);
  instrSheet.insertRow(2, [meta.description]);
  instrSheet.insertRow(3, ['Fill out the "Data" worksheet without altering header names.']);
  instrSheet.insertRow(4, []);

  meta.columns.forEach((col) => {
    instrSheet.addRow({
      name: col.name,
      req: col.required ? 'Required' : 'Optional',
      format: col.format,
      example: col.example,
    });
  });

  instrSheet.eachRow((row) => {
    row.font = { name: 'Times New Roman', size: 11 };
  });
  instrSheet.getRow(1).font = { name: 'Times New Roman', size: 14, bold: true };
  instrSheet.getRow(5).font = { name: 'Times New Roman', size: 11, bold: true };

  const dataSheet = wb.addWorksheet('Data');
  dataSheet.columns = meta.columns.map((c) => ({
    header: c.name,
    key: c.name,
    width: Math.max(18, c.name.length + 4),
  }));

  meta.sampleRows.forEach((r) => {
    dataSheet.addRow(r);
  });

  dataSheet.getRow(1).font = { name: 'Times New Roman', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  dataSheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1F304D' },
  };
  dataSheet.eachRow((row, idx) => {
    if (idx > 1) {
      row.font = { name: 'Times New Roman', size: 11, color: { argb: 'FF1E3A8A' } };
    }
  });

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
