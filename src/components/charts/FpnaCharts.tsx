import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CurrencyCode } from '../../types/fpa';
import { formatCompactCurrency, formatCurrency } from '../../utils/formatters';

export type ChartVisualType =
  | 'line'
  | 'bar'
  | 'stacked_bar'
  | 'area'
  | 'combo';

const PALETTE = ['#1f304d', '#15803d', '#b45309', '#42608e', '#7c2d12', '#0f766e'];

const AXIS_STYLE = {
  fontFamily: '"Times New Roman", Times, Georgia, serif',
  fontSize: 12,
  fill: '#475569',
};

export interface SeriesDef {
  key: string;
  name: string;
  color?: string;
  type?: 'bar' | 'line';
  stackId?: string;
}

export const FinancialSeriesChart: React.FC<{
  data: Array<Record<string, unknown>>;
  xKey: string;
  series: SeriesDef[];
  chartType: ChartVisualType;
  currency: CurrencyCode;
  precision?: 0 | 2;
  height?: number;
}> = ({
  data,
  xKey,
  series,
  chartType,
  currency,
  precision = 0,
  height = 310,
}) => {
  if (data.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-500">
        No chart data available for the selected scope.
      </div>
    );
  }

  const yTick = (val: number) => formatCompactCurrency(val, currency);
  const tooltipFormatter = (value: unknown, name: string) => [
    typeof value === 'number' ? formatCurrency(value, currency, precision) : String(value),
    name,
  ];

  const commonProps = {
    data,
    margin: { top: 10, right: 18, left: 6, bottom: 8 },
  };

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        {chartType === 'line' ? (
          <LineChart {...commonProps}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey={xKey} tick={AXIS_STYLE} />
            <YAxis tickFormatter={yTick} tick={AXIS_STYLE} width={72} />
            <Tooltip
              formatter={tooltipFormatter}
              contentStyle={{ fontFamily: '"Times New Roman", Times, serif', fontSize: 13 }}
            />
            <Legend wrapperStyle={{ fontFamily: '"Times New Roman", Times, serif', fontSize: 12 }} />
            {series.map((s, idx) => (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.name}
                stroke={s.color ?? PALETTE[idx % PALETTE.length]}
                strokeWidth={2.2}
                dot={{ r: 3 }}
              />
            ))}
          </LineChart>
        ) : chartType === 'area' ? (
          <AreaChart {...commonProps}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey={xKey} tick={AXIS_STYLE} />
            <YAxis tickFormatter={yTick} tick={AXIS_STYLE} width={72} />
            <Tooltip
              formatter={tooltipFormatter}
              contentStyle={{ fontFamily: '"Times New Roman", Times, serif', fontSize: 13 }}
            />
            <Legend wrapperStyle={{ fontFamily: '"Times New Roman", Times, serif', fontSize: 12 }} />
            {series.map((s, idx) => {
              const col = s.color ?? PALETTE[idx % PALETTE.length];
              return (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.name}
                  stroke={col}
                  fill={col}
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              );
            })}
          </AreaChart>
        ) : chartType === 'combo' ? (
          <ComposedChart {...commonProps}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey={xKey} tick={AXIS_STYLE} />
            <YAxis tickFormatter={yTick} tick={AXIS_STYLE} width={72} />
            <Tooltip
              formatter={tooltipFormatter}
              contentStyle={{ fontFamily: '"Times New Roman", Times, serif', fontSize: 13 }}
            />
            <Legend wrapperStyle={{ fontFamily: '"Times New Roman", Times, serif', fontSize: 12 }} />
            {series.map((s, idx) => {
              const col = s.color ?? PALETTE[idx % PALETTE.length];
              return s.type === 'line' || idx === series.length - 1 ? (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.name}
                  stroke={col}
                  strokeWidth={2.4}
                  dot={{ r: 3 }}
                />
              ) : (
                <Bar key={s.key} dataKey={s.key} name={s.name} fill={col} radius={[3, 3, 0, 0]} />
              );
            })}
          </ComposedChart>
        ) : (
          <BarChart {...commonProps}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey={xKey} tick={AXIS_STYLE} />
            <YAxis tickFormatter={yTick} tick={AXIS_STYLE} width={72} />
            <Tooltip
              formatter={tooltipFormatter}
              contentStyle={{ fontFamily: '"Times New Roman", Times, serif', fontSize: 13 }}
            />
            <Legend wrapperStyle={{ fontFamily: '"Times New Roman", Times, serif', fontSize: 12 }} />
            {series.map((s, idx) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.name}
                stackId={chartType === 'stacked_bar' ? s.stackId ?? 'stack' : undefined}
                fill={s.color ?? PALETTE[idx % PALETTE.length]}
                radius={chartType === 'stacked_bar' ? [0, 0, 0, 0] : [3, 3, 0, 0]}
              />
            ))}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
};

export const AllocationPieChart: React.FC<{
  data: Array<{ name: string; value: number }>;
  currency: CurrencyCode;
  variant?: 'pie' | 'doughnut';
  height?: number;
}> = ({ data, currency, variant = 'doughnut', height = 280 }) => {
  const clean = data.filter((d) => d.value > 0);
  if (clean.length === 0) {
    return (
      <div className="flex h-60 items-center justify-center text-sm text-slate-500">
        No positive allocation amounts to visualize.
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={clean}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={variant === 'doughnut' ? 54 : 0}
            outerRadius={92}
            paddingAngle={2}
          >
            {clean.map((_, idx) => (
              <Cell key={idx} fill={PALETTE[idx % PALETTE.length]} />
            ))}
          </Pie>
          <Tooltip
            formatter={(val: unknown) =>
              typeof val === 'number' ? formatCurrency(val, currency, 0) : String(val)
            }
            contentStyle={{ fontFamily: '"Times New Roman", Times, serif', fontSize: 13 }}
          />
          <Legend wrapperStyle={{ fontFamily: '"Times New Roman", Times, serif', fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
};

export interface WaterfallStep {
  label: string;
  value: number;
  isTotal?: boolean;
}

export const FinancialWaterfallChart: React.FC<{
  steps: WaterfallStep[];
  currency: CurrencyCode;
  height?: number;
}> = ({ steps, currency, height = 290 }) => {
  if (steps.length === 0) return null;

  let running = 0;
  const chartData = steps.map((s) => {
    if (s.isTotal) {
      running = s.value;
      return {
        label: s.label,
        base: s.value >= 0 ? 0 : s.value,
        delta: Math.abs(s.value),
        rawValue: s.value,
        fill: '#1f304d',
      };
    }
    const start = running;
    running += s.value;
    const low = Math.min(start, running);
    return {
      label: s.label,
      base: low,
      delta: Math.abs(s.value),
      rawValue: s.value,
      fill: s.value >= 0 ? '#15803d' : '#b91c1c',
    };
  });

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 12, right: 16, left: 6, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="label" tick={AXIS_STYLE} />
          <YAxis tickFormatter={(v) => formatCompactCurrency(v, currency)} tick={AXIS_STYLE} width={72} />
          <Tooltip
            formatter={(_val: unknown, _name: string, item: { payload?: { rawValue: number } }) => [
              formatCurrency(item?.payload?.rawValue ?? 0, currency, 0),
              'Amount',
            ]}
            contentStyle={{ fontFamily: '"Times New Roman", Times, serif', fontSize: 13 }}
          />
          <Bar dataKey="base" stackId="wf" fill="transparent" />
          <Bar dataKey="delta" stackId="wf" radius={[3, 3, 0, 0]}>
            {chartData.map((entry, idx) => (
              <Cell key={idx} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
