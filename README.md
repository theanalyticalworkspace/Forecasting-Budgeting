# The Analytical Workspace — FP&A Platform

A web-based Financial Planning & Analysis (FP&A) platform integrating financial forecasting, budgeting, scenario simulation, variance analysis, data validation, and formula-driven Excel/PDF reporting into a single unified workspace.

## Core Workspaces

- **Financial Planning Dashboard**: Executive KPIs, revenue/expense trends, departmental budget allocation, scenario comparison, and period/department filters with clean empty states.
- **Forecasting Workspace**: 10 distinct forecasting models (`Top-Down`, `Bottom-Up`, `Historical Trend`, `Driver-Based`, `Percentage of Revenue`, `Moving Average`, `Exponential Smoothing`, `Linear Regression`, `Seasonal`, and `Run-Rate`), Monthly/Quarterly/Annual/Rolling (12/18/24-month) horizons, Working Capital & CAPEX schedules, Cash Flow projections, and side-by-side method comparison.
- **Budgeting Workspace**: 8 budgeting methods (`Incremental`, `Zero-Based (ZBB)`, `Activity-Based (ABB)`, `Flexible`, `Static`, `Rolling`, `Top-Down`, and `Bottom-Up`), departmental allocation reconciliation, and budget utilization monitoring.
- **Scenario Planning Workspace**: Interactive simulation across `Base Case`, `Best Case`, `Worst Case`, and custom scenarios with real-time recalculation of Revenue, Gross Profit, EBITDA, EBIT, Net Income, Cash Flow, and Budget Utilization.
- **Variance Analysis Workspace**: `Budget vs Actual`, `Forecast vs Actual`, `Forecast vs Budget`, and `Original vs Revised Budget` comparisons with customizable favorable/unfavorable rules and magnitude contributor breakdowns.
- **Financial Reports & Export Center**: Multi-sheet Excel (`.xlsx`) workbooks with live formulas and conditional formatting, plus paginated print-ready PDF (`.pdf`) executive reports.
- **Data & Assumptions Manager**: `.xlsx`/`.csv` import wizard with column mapping and validation (missing values, duplicates, invalid numbers, dates, currency consistency, formula errors, period gaps), 8 downloadable `.xlsx` input templates, editable historical/actual grids, and centralized financial assumptions.
- **Project Management & Settings**: Multi-project management, optional company logo upload for PDF reports, JSON backup/restore, currency/precision settings, and schema readiness for future Cost Center Management.

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, Recharts
- **Import / Export**: ExcelJS, SheetJS (`xlsx`), jsPDF, `jspdf-autotable`
- **Testing**: Vitest

## Project Structure

```text
src/
├── components/
│   ├── charts/        # Recharts & Waterfall financial visualizations
│   ├── layout/        # Sidebar navigation shell & global project header
│   └── ui/            # Reusable KPI cards, section containers, empty states
├── context/           # LocalStorage persistence & project state management
├── data/              # Blank project & optional sample case study factories
├── engine/            # Pure TypeScript calculation, import, & export engines
│   └── __tests__/     # Vitest unit & integration tests
├── types/             # Unified FP&A TypeScript interfaces
├── utils/             # Currency, percentage, and date formatters
└── workspaces/        # The 9 modular FP&A workspaces
```

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Start the development server
npm run dev

# 3. Run calculation & export tests
npm test

# 4. Build for production
npm run build
```

## Data Persistence Note

This standalone application persists projects locally in the browser via `localStorage`. Use **Projects → Export JSON Backup** to save an external copy of your models before clearing browser data.
