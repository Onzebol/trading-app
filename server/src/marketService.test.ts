import { describe, expect, it } from 'vitest';
import {
  aggregateCandlesTo4h,
  isValidInterval,
  isValidRange,
  normalizeSymbol,
} from './marketService.js';
import type { CandlePoint } from './types.js';

describe('marketService helpers', () => {
  it('normalizes stock symbols safely', () => {
    expect(normalizeSymbol(' itx.mc ')).toBe('ITX.MC');
    expect(normalizeSymbol('^ibex')).toBe('^IBEX');
    expect(normalizeSymbol('btc-usd')).toBe('BTC-USD');
  });

  it('validates ranges and intervals including 4h', () => {
    expect(isValidRange('6m')).toBe(true);
    expect(isValidRange('99y')).toBe(false);
    expect(isValidInterval('4h')).toBe(true);
    expect(isValidInterval('auto')).toBe(true);
    expect(isValidInterval('3h')).toBe(false);
  });

  it('aggregates hourly candles into strictly ascending 4h OHLCV buckets', () => {
    const base = 1_700_006_400; // divisible by 14400 (4h)
    const hourly: CandlePoint[] = [
      { time: base, open: 100, high: 104, low: 99, close: 102, volume: 100 },
      { time: base + 3600, open: 102, high: 108, low: 101, close: 106, volume: 200 },
      { time: base + 7200, open: 106, high: 107, low: 98, close: 103, volume: 150 },
      { time: base + 14400, open: 103, high: 112, low: 102, close: 110, volume: 300 },
    ];

    const bars4h = aggregateCandlesTo4h(hourly);
    expect(bars4h).toHaveLength(2);
    expect(bars4h[0]).toEqual({
      time: base,
      open: 100,
      high: 108,
      low: 98,
      close: 103,
      volume: 450,
    });
    expect(bars4h[1]).toEqual({
      time: base + 14400,
      open: 103,
      high: 112,
      low: 102,
      close: 110,
      volume: 300,
    });
  });
});
