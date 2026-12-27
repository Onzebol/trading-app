import { describe, expect, it } from 'vitest';
import type { CandlePoint } from '../types';
import {
  computeATR,
  computeBollingerBands,
  computeComparisonSeries,
  computeRSISeries,
  computeSupportResistance,
  computeVolatilityCone,
  detectCandlePatterns,
  runBacktest,
  runDcaSimulation,
  runPredictionLab,
} from './analysis';

function makeTrendCandles(count: number, startPrice = 100, step = 0.8): CandlePoint[] {
  const baseTime = 1_700_000_000;
  const candles: CandlePoint[] = [];
  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i / 4) * 2.5;
    const open = Math.max(5, startPrice + i * step + wave);
    const close = Math.max(5, open + (i % 3 === 0 ? -0.9 : 1.1));
    const high = Math.max(open, close) + 1.2;
    const low = Math.min(open, close) - 1.1;
    candles.push({
      time: baseTime + i * 86400,
      open,
      high,
      low,
      close,
      volume: 1_000_000 + (i % 5) * 150_000,
    });
  }
  return candles;
}

describe('analysis engine', () => {
  it('computes RSI within [0, 100] and near 100 on strictly rising closes', () => {
    const rising: CandlePoint[] = Array.from({ length: 25 }, (_, i) => ({
      time: 1_700_000_000 + i * 86400,
      open: 100 + i,
      high: 101 + i,
      low: 99 + i,
      close: 100 + i + 0.5,
      volume: 1000,
    }));
    const rsi = computeRSISeries(rising, 14);
    expect(rsi[0]).toBeNull();
    expect(rsi[rsi.length - 1]).toBe(100);
  });

  it('computes ordered Bollinger Bands (upper >= middle >= lower)', () => {
    const candles = makeTrendCandles(40);
    const bands = computeBollingerBands(candles, 20, 2);
    expect(bands.length).toBe(21);
    for (const b of bands) {
      expect(b.upper).toBeGreaterThanOrEqual(b.middle);
      expect(b.middle).toBeGreaterThanOrEqual(b.lower);
    }
  });

  it('computes ATR and strictly ascending Volatility Cone projections', () => {
    const candles = makeTrendCandles(40);
    const atr = computeATR(candles, 14);
    expect(atr).not.toBeNull();
    expect(atr!).toBeGreaterThan(0);

    const cone = computeVolatilityCone(candles, 10);
    expect(cone).not.toBeNull();
    expect(cone!.points.length).toBe(11);
    expect(cone!.upper95).toBeGreaterThan(cone!.upper68);
    expect(cone!.upper68).toBeGreaterThan(cone!.lastClose);
    expect(cone!.lower68).toBeLessThan(cone!.lastClose);
    expect(cone!.lower95).toBeLessThan(cone!.lower68);
    for (let i = 1; i < cone!.points.length; i++) {
      expect(cone!.points[i].time).toBeGreaterThan(cone!.points[i - 1].time);
    }
  });

  it('detects Doji and Bullish Engulfing candlestick patterns', () => {
    const sample: CandlePoint[] = [
      { time: 1000, open: 100, high: 101, low: 99, close: 100.5, volume: 100 },
      { time: 2000, open: 105, high: 106, low: 100, close: 101, volume: 100 },
      { time: 3000, open: 100.5, high: 107, low: 100, close: 106.5, volume: 120 }, // Bullish engulfing
      { time: 4000, open: 106, high: 110, low: 102, close: 106.2, volume: 90 }, // Doji
    ];
    const detected = detectCandlePatterns(sample);
    const names = detected.map((p) => p.name);
    expect(names).toContain('Doji (indecisión)');
    expect(names).toContain('Envolvente alcista');
  });

  it('runs backtesting strategies and DCA simulation cleanly', () => {
    const candles = makeTrendCandles(120, 100, 0.4);
    const bt = runBacktest(candles, 'sma-cross');
    expect(bt.enoughData).toBe(true);
    expect(bt.finalCapitalCents).toBeGreaterThan(0);
    expect(bt.buyHoldReturnPct).toBeGreaterThan(0);

    const dca = runDcaSimulation(candles, 10_000);
    expect(dca.enoughData).toBe(true);
    expect(dca.contributionsCount).toBeGreaterThanOrEqual(3);
    expect(dca.totalInvestedCents).toBe(dca.contributionsCount * 10_000);
    expect(dca.dcaFinalCents).toBeGreaterThan(0);
  });

  it('computes support/resistance and aligned comparison correlation', () => {
    const a = makeTrendCandles(40, 100, 0.5);
    const b = makeTrendCandles(40, 50, 0.25);
    const sr = computeSupportResistance(a, 30);
    expect(sr).not.toBeNull();
    expect(sr!.resistance).toBeGreaterThan(sr!.support);

    const cmp = computeComparisonSeries(a, b);
    expect(cmp).not.toBeNull();
    expect(cmp!.basePct[0].value).toBe(0);
    expect(cmp!.comparePct[0].value).toBe(0);
    expect(cmp!.correlation).not.toBeNull();
    expect(cmp!.correlation!).toBeGreaterThan(0.8);
  });

  it('runs walk-forward prediction lab with bounded probabilities', () => {
    const candles = makeTrendCandles(100, 100, 0.3);
    const lab = runPredictionLab(candles);
    expect(lab.enoughData).toBe(true);
    expect(lab.testedCandles).toBeGreaterThan(20);
    expect(lab.nextUpProbability).toBeGreaterThanOrEqual(0.15);
    expect(lab.nextUpProbability).toBeLessThanOrEqual(0.85);
    expect(lab.factors.length).toBe(6);
  });
});
