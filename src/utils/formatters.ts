import { CurrencyCode } from '../types/fpa';

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'AED ',
  SAR: 'SAR ',
  CAD: 'C$',
  AUD: 'A$',
  JPY: '¥',
};

export function getCurrencySymbol(currency: CurrencyCode): string {
  return CURRENCY_SYMBOLS[currency] ?? `${currency} `;
}

export function formatCurrency(
  value: number | null | undefined,
  currency: CurrencyCode = 'USD',
  precision: 0 | 2 = 0
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const actualPrecision = currency === 'JPY' ? 0 : precision;
  const isNeg = value < 0;
  const abs = Math.abs(value);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: actualPrecision,
    maximumFractionDigits: actualPrecision,
  }).format(abs);
  const sym = getCurrencySymbol(currency);
  return isNeg ? `(${sym}${formatted})` : `${sym}${formatted}`;
}

export function formatCompactCurrency(
  value: number | null | undefined,
  currency: CurrencyCode = 'USD'
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const sym = getCurrencySymbol(currency);
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${sym}${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}${sym}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}${sym}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${sym}${abs.toFixed(0)}`;
}

export function formatPercent(
  value: number | null | undefined,
  decimals = 1,
  showPlus = false
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const sign = showPlus && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}%`;
}

export function formatNumber(
  value: number | null | undefined,
  decimals = 0
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}
