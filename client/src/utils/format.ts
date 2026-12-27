import type { CandlePoint, TimeRange } from '../types';

const priceFormatters = new Map<string, Intl.NumberFormat>();

export function formatPrice(value: number | null | undefined, currency = 'USD'): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const digits = Math.abs(value) >= 1000 ? 2 : Math.abs(value) < 1 ? 4 : 2;
  const key = `${currency}:${digits}`;
  let fmt = priceFormatters.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat('es-ES', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    priceFormatters.set(key, fmt);
  }
  return fmt.format(value);
}

export function formatSigned(value: number, suffix = ''): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${formatPrice(value)}${suffix}`;
}

export function formatCompact(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${(value / 1e12).toFixed(2).replace('.', ',')} B`;
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2).replace('.', ',')} MM`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(2).replace('.', ',')} M`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(1).replace('.', ',')} mil`;
  return String(Math.round(value));
}

export function isIntradayInterval(interval?: string, range?: TimeRange): boolean {
  if (interval) {
    return interval === '5m' || interval === '15m' || interval === '1h' || interval === '4h';
  }
  return range === '1d' || range === '5d' || range === '1m';
}

export function formatIntervalLabel(interval?: string): string {
  switch (interval) {
    case '5m':
      return '5 min';
    case '15m':
      return '15 min';
    case '1h':
      return '1 h';
    case '4h':
      return '4 h';
    case '1d':
      return '1 día';
    case '1wk':
      return '1 sem';
    case '1mo':
      return '1 mes';
    default:
      return interval ?? '';
  }
}

export function formatCandleDate(
  unixSeconds: number,
  range: TimeRange,
  interval?: string,
): string {
  const date = new Date(unixSeconds * 1000);
  const isIntraday = isIntradayInterval(interval, range);
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: isIntraday ? undefined : 'numeric',
    hour: isIntraday ? '2-digit' : undefined,
    minute: isIntraday ? '2-digit' : undefined,
  }).format(date);
}

export function formatMarketState(state: string): { label: string; isOpen: boolean } {
  switch (state) {
    case 'REGULAR':
      return { label: 'Mercado abierto', isOpen: true };
    case 'PRE':
    case 'PREPRE':
      return { label: 'Preapertura', isOpen: false };
    case 'POST':
    case 'POSTPOST':
      return { label: 'Poscierre', isOpen: false };
    default:
      return { label: 'Mercado cerrado', isOpen: false };
  }
}

export function computeSMA(
  candles: CandlePoint[],
  period: number,
): Array<{ time: number; value: number }> {
  if (candles.length < period) return [];
  const result: Array<{ time: number; value: number }> = [];
  let sum = 0;

  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) {
      sum -= candles[i - period].close;
    }
    if (i >= period - 1) {
      result.push({
        time: candles[i].time,
        value: Number((sum / period).toFixed(4)),
      });
    }
  }
  return result;
}

export function exportCandlesToCsv(
  symbol: string,
  range: TimeRange,
  candles: CandlePoint[],
  interval?: string,
): void {
  const header = 'fecha_utc,apertura,maximo,minimo,cierre,volumen\n';
  const rows = candles
    .map((c) => {
      const iso = new Date(c.time * 1000).toISOString();
      return `${iso},${c.open},${c.high},${c.low},${c.close},${c.volume}`;
    })
    .join('\n');

  const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const suffix = interval ? `${range}_${interval}` : range;
  link.download = `${symbol.replace(/[^A-Z0-9.-]/gi, '_')}_${suffix}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
