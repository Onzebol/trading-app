import type { CandlePoint } from '../types';
import { computeSMA } from './format';

export interface BollingerPoint {
  time: number;
  upper: number;
  middle: number;
  lower: number;
}

export interface VolatilityConePoint {
  time: number;
  mid: number;
  upper68: number;
  lower68: number;
  upper95: number;
  lower95: number;
}

export interface VolatilityConeResult {
  points: VolatilityConePoint[];
  horizonBars: number;
  lastClose: number;
  barSigmaPct: number;
  expectedMove68Pct: number;
  expectedMove95Pct: number;
  upper68: number;
  lower68: number;
  upper95: number;
  lower95: number;
}

export interface DetectedPattern {
  id: string;
  name: string;
  sentiment: 'bullish' | 'bearish' | 'neutral';
  time: number;
  description: string;
}

export interface TechnicalSummary {
  trendLabel: string;
  trendBias: 'bullish' | 'bearish' | 'neutral';
  trendDetail: string;
  rsi: number | null;
  rsiLabel: string;
  rsiBias: 'bullish' | 'bearish' | 'neutral';
  atr: number | null;
  atrPct: number | null;
  volatilityLabel: string;
  bollingerPercentB: number | null;
  bollingerWidthPct: number | null;
  bollingerLabel: string;
  relativeVolume: number | null;
  patterns: DetectedPattern[];
}

export type BacktestStrategyId = 'sma-cross' | 'rsi-reversion' | 'bollinger-bounce';

export interface BacktestTrade {
  entryTime: number;
  exitTime: number;
  entryPrice: number;
  exitPrice: number;
  returnPct: number;
  isOpen: boolean;
}

export interface TradeMarker {
  time: number;
  type: 'buy' | 'sell';
  price: number;
}

export interface BacktestResult {
  strategyId: BacktestStrategyId;
  enoughData: boolean;
  initialCapitalCents: number;
  finalCapitalCents: number;
  buyHoldFinalCents: number;
  strategyReturnPct: number;
  buyHoldReturnPct: number;
  maxDrawdownPct: number;
  buyHoldMaxDrawdownPct: number;
  totalTrades: number;
  winRatePct: number | null;
  commissionPctPerSide: number;
  trades: BacktestTrade[];
  markers: TradeMarker[];
}

export interface PredictionFactor {
  label: string;
  detail: string;
  impact: number; // positive = alcista, negative = bajista
}

export interface PredictionLabResult {
  enoughData: boolean;
  minRequired: number;
  nextUpProbability: number; // 0..1
  verdictLabel: string;
  verdictBias: 'bullish' | 'bearish' | 'neutral';
  outOfSampleAccuracyPct: number;
  baselineAlwaysUpPct: number;
  edgeVsBestBaselinePct: number;
  testedCandles: number;
  factors: PredictionFactor[];
}

function round4(n: number): number {
  return Number(n.toFixed(4));
}

export function computeRSISeries(
  candles: CandlePoint[],
  period = 14,
): Array<number | null> {
  const result: Array<number | null> = new Array(candles.length).fill(null);
  if (candles.length <= period) return result;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gainSum += diff;
    else lossSum -= diff;
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  result[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    result[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }

  return result;
}

export function computeBollingerBands(
  candles: CandlePoint[],
  period = 20,
  multiplier = 2,
): BollingerPoint[] {
  if (candles.length < period) return [];
  const bands: BollingerPoint[] = [];

  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sum += candles[j].close;
    }
    const mean = sum / period;

    let sqDiffSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = candles[j].close - mean;
      sqDiffSum += diff * diff;
    }
    const stdDev = Math.sqrt(sqDiffSum / period);

    bands.push({
      time: candles[i].time,
      upper: round4(mean + multiplier * stdDev),
      middle: round4(mean),
      lower: round4(Math.max(0.0001, mean - multiplier * stdDev)),
    });
  }

  return bands;
}

export function computeATR(candles: CandlePoint[], period = 14): number | null {
  if (candles.length <= period) return null;

  const trueRanges: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const prevClose = candles[i - 1].close;
    const tr = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - prevClose),
      Math.abs(candles[i].low - prevClose),
    );
    trueRanges.push(tr);
  }

  let atr = 0;
  for (let i = 0; i < period; i++) {
    atr += trueRanges[i];
  }
  atr /= period;

  for (let i = period; i < trueRanges.length; i++) {
    atr = (atr * (period - 1) + trueRanges[i]) / period;
  }

  return atr;
}

function estimateBarStepSeconds(candles: CandlePoint[]): number {
  if (candles.length < 2) return 86400;
  const diffs: number[] = [];
  const start = Math.max(1, candles.length - 30);
  for (let i = start; i < candles.length; i++) {
    const diff = candles[i].time - candles[i - 1].time;
    if (diff > 0) diffs.push(diff);
  }
  if (diffs.length === 0) return 86400;
  diffs.sort((a, b) => a - b);
  return diffs[Math.floor(diffs.length / 2)];
}

export function computeVolatilityCone(
  candles: CandlePoint[],
  horizonBars = 10,
): VolatilityConeResult | null {
  if (candles.length < 15) return null;

  const logReturns: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const prev = candles[i - 1].close;
    const curr = candles[i].close;
    if (prev > 0 && curr > 0) {
      logReturns.push(Math.log(curr / prev));
    }
  }
  if (logReturns.length < 10) return null;

  // RiskMetrics EWMA variance (lambda = 0.94) captures volatility clustering
  const lambda = 0.94;
  let variance =
    logReturns.slice(0, Math.min(10, logReturns.length)).reduce((acc, r) => acc + r * r, 0) /
    Math.min(10, logReturns.length);

  for (let i = 1; i < logReturns.length; i++) {
    variance = lambda * variance + (1 - lambda) * logReturns[i] * logReturns[i];
  }

  const sigma = Math.sqrt(Math.max(variance, 1e-8));
  const lastCandle = candles[candles.length - 1];
  const lastClose = lastCandle.close;
  const stepSeconds = estimateBarStepSeconds(candles);

  const points: VolatilityConePoint[] = [
    {
      time: lastCandle.time,
      mid: round4(lastClose),
      upper68: round4(lastClose),
      lower68: round4(lastClose),
      upper95: round4(lastClose),
      lower95: round4(lastClose),
    },
  ];

  for (let step = 1; step <= horizonBars; step++) {
    const sqrtT = Math.sqrt(step);
    const move1 = sigma * sqrtT;
    const move2 = 2 * sigma * sqrtT;
    points.push({
      time: lastCandle.time + step * stepSeconds,
      mid: round4(lastClose),
      upper68: round4(lastClose * Math.exp(move1)),
      lower68: round4(lastClose * Math.exp(-move1)),
      upper95: round4(lastClose * Math.exp(move2)),
      lower95: round4(lastClose * Math.exp(-move2)),
    });
  }

  const end = points[points.length - 1];
  return {
    points,
    horizonBars,
    lastClose,
    barSigmaPct: sigma * 100,
    expectedMove68Pct: (end.upper68 / lastClose - 1) * 100,
    expectedMove95Pct: (end.upper95 / lastClose - 1) * 100,
    upper68: end.upper68,
    lower68: end.lower68,
    upper95: end.upper95,
    lower95: end.lower95,
  };
}

export function detectCandlePatterns(candles: CandlePoint[]): DetectedPattern[] {
  if (candles.length < 3) return [];
  const patterns: DetectedPattern[] = [];
  const start = Math.max(1, candles.length - 5);

  for (let i = candles.length - 1; i >= start; i--) {
    const c = candles[i];
    const prev = candles[i - 1];
    const range = c.high - c.low;
    if (range <= 0) continue;

    const body = Math.abs(c.close - c.open);
    const bodyRatio = body / range;
    const upperWick = c.high - Math.max(c.open, c.close);
    const lowerWick = Math.min(c.open, c.close) - c.low;

    const prevBody = Math.abs(prev.close - prev.open);
    const currUp = c.close > c.open;
    const prevUp = prev.close > prev.open;

    if (
      currUp &&
      !prevUp &&
      prevBody > 0 &&
      c.open <= prev.close &&
      c.close >= prev.open &&
      body > prevBody * 1.05
    ) {
      patterns.push({
        id: `engulf-bull-${c.time}`,
        name: 'Envolvente alcista',
        sentiment: 'bullish',
        time: c.time,
        description:
          'Una vela verde absorbe por completo el cuerpo de la vela roja anterior; sugiere entrada de compradores.',
      });
      continue;
    }

    if (
      !currUp &&
      prevUp &&
      prevBody > 0 &&
      c.open >= prev.close &&
      c.close <= prev.open &&
      body > prevBody * 1.05
    ) {
      patterns.push({
        id: `engulf-bear-${c.time}`,
        name: 'Envolvente bajista',
        sentiment: 'bearish',
        time: c.time,
        description:
          'Una vela roja cubre entero el cuerpo de la vela verde previa; señala presión vendedora.',
      });
      continue;
    }

    if (bodyRatio <= 0.1) {
      patterns.push({
        id: `doji-${c.time}`,
        name: 'Doji (indecisión)',
        sentiment: 'neutral',
        time: c.time,
        description:
          'Apertura y cierre casi idénticos: empate entre compradores y vendedores, a menudo antes de un giro o pausa.',
      });
      continue;
    }

    if (lowerWick >= body * 2 && upperWick <= body * 0.5 && bodyRatio <= 0.35) {
      patterns.push({
        id: `hammer-${c.time}`,
        name: 'Martillo',
        sentiment: 'bullish',
        time: c.time,
        description:
          'Mecha inferior larga: el precio cayó durante el periodo pero los compradores lograron recuperarlo antes del cierre.',
      });
      continue;
    }

    if (upperWick >= body * 2 && lowerWick <= body * 0.5 && bodyRatio <= 0.35) {
      patterns.push({
        id: `shooting-${c.time}`,
        name: 'Estrella fugaz',
        sentiment: 'bearish',
        time: c.time,
        description:
          'Mecha superior larga: intentó subir con fuerza pero los vendedores lo devolvieron cerca del mínimo.',
      });
    }
  }

  return patterns.slice(0, 3);
}

export function summarizeTechnicalContext(candles: CandlePoint[]): TechnicalSummary | null {
  if (candles.length < 5) return null;

  const last = candles[candles.length - 1];
  const sma20 = computeSMA(candles, 20);
  const sma50 = computeSMA(candles, 50);
  const lastSma20 = sma20.length > 0 ? sma20[sma20.length - 1].value : null;
  const lastSma50 = sma50.length > 0 ? sma50[sma50.length - 1].value : null;

  let trendLabel = 'Lateral / sin definir';
  let trendBias: 'bullish' | 'bearish' | 'neutral' = 'neutral';
  let trendDetail = 'Faltan velas para comparar medias móviles.';

  if (lastSma20 != null && lastSma50 != null) {
    if (last.close > lastSma20 && lastSma20 > lastSma50) {
      trendLabel = 'Tendencia alcista';
      trendBias = 'bullish';
      trendDetail = 'Precio por encima de SMA 20 y SMA 50.';
    } else if (last.close < lastSma20 && lastSma20 < lastSma50) {
      trendLabel = 'Tendencia bajista';
      trendBias = 'bearish';
      trendDetail = 'Precio por debajo de SMA 20 y SMA 50.';
    } else {
      trendLabel = 'Transición / lateral';
      trendBias = 'neutral';
      trendDetail = 'Precio y medias móviles entrelazados.';
    }
  } else if (lastSma20 != null) {
    if (last.close > lastSma20) {
      trendLabel = 'Sesgo alcista corto plazo';
      trendBias = 'bullish';
      trendDetail = 'Cotiza por encima de su SMA 20.';
    } else {
      trendLabel = 'Sesgo bajista corto plazo';
      trendBias = 'bearish';
      trendDetail = 'Cotiza por debajo de su SMA 20.';
    }
  }

  const rsiSeries = computeRSISeries(candles, 14);
  const rsi = rsiSeries[rsiSeries.length - 1];
  let rsiLabel = 'Sin datos suficientes';
  let rsiBias: 'bullish' | 'bearish' | 'neutral' = 'neutral';
  if (rsi != null) {
    if (rsi >= 70) {
      rsiLabel = 'Sobrecompra (subida muy estirada)';
      rsiBias = 'bearish';
    } else if (rsi <= 30) {
      rsiLabel = 'Sobreventa (caída muy fuerte)';
      rsiBias = 'bullish';
    } else if (rsi >= 55) {
      rsiLabel = 'Impulso comprador moderado';
      rsiBias = 'bullish';
    } else if (rsi <= 45) {
      rsiLabel = 'Presión vendedora moderada';
      rsiBias = 'bearish';
    } else {
      rsiLabel = 'Zona equilibrada';
      rsiBias = 'neutral';
    }
  }

  const atr = computeATR(candles, 14);
  const atrPct = atr != null && last.close > 0 ? (atr / last.close) * 100 : null;
  let volatilityLabel = 'Sin datos';
  if (atrPct != null) {
    if (atrPct >= 3.5) volatilityLabel = 'Volatilidad alta';
    else if (atrPct >= 1.5) volatilityLabel = 'Volatilidad moderada';
    else volatilityLabel = 'Volatilidad baja / tranquila';
  }

  const bands = computeBollingerBands(candles, 20, 2);
  const lastBand = bands.length > 0 ? bands[bands.length - 1] : null;
  let bollingerPercentB: number | null = null;
  let bollingerWidthPct: number | null = null;
  let bollingerLabel = 'Requiere al menos 20 velas';
  if (lastBand && lastBand.upper > lastBand.lower) {
    bollingerPercentB = ((last.close - lastBand.lower) / (lastBand.upper - lastBand.lower)) * 100;
    bollingerWidthPct = ((lastBand.upper - lastBand.lower) / lastBand.middle) * 100;
    if (bollingerPercentB >= 95) bollingerLabel = 'Pegado a la banda superior';
    else if (bollingerPercentB <= 5) bollingerLabel = 'Pegado a la banda inferior';
    else if (bollingerPercentB >= 65) bollingerLabel = 'Mitad superior del canal';
    else if (bollingerPercentB <= 35) bollingerLabel = 'Mitad inferior del canal';
    else bollingerLabel = 'Cerca del centro del canal';
  }

  let relativeVolume: number | null = null;
  if (candles.length >= 20 && last.volume > 0) {
    const window = candles.slice(-20);
    const avgVol = window.reduce((acc, c) => acc + c.volume, 0) / window.length;
    if (avgVol > 0) {
      relativeVolume = last.volume / avgVol;
    }
  }

  return {
    trendLabel,
    trendBias,
    trendDetail,
    rsi,
    rsiLabel,
    rsiBias,
    atr,
    atrPct,
    volatilityLabel,
    bollingerPercentB,
    bollingerWidthPct,
    bollingerLabel,
    relativeVolume,
    patterns: detectCandlePatterns(candles),
  };
}

function computeMaxDrawdownPct(equitySeries: number[]): number {
  let peak = equitySeries[0] ?? 1;
  let maxDd = 0;
  for (const val of equitySeries) {
    if (val > peak) peak = val;
    if (peak > 0) {
      const dd = ((peak - val) / peak) * 100;
      if (dd > maxDd) maxDd = dd;
    }
  }
  return maxDd;
}

export function runBacktest(
  candles: CandlePoint[],
  strategyId: BacktestStrategyId,
  initialCapitalCents = 1_000_000, // 10.000,00
): BacktestResult {
  const commissionRate = 0.001; // 0,10 % por lado
  const minBars = strategyId === 'sma-cross' ? 52 : 25;

  if (candles.length < minBars) {
    return {
      strategyId,
      enoughData: false,
      initialCapitalCents,
      finalCapitalCents: initialCapitalCents,
      buyHoldFinalCents: initialCapitalCents,
      strategyReturnPct: 0,
      buyHoldReturnPct: 0,
      maxDrawdownPct: 0,
      buyHoldMaxDrawdownPct: 0,
      totalTrades: 0,
      winRatePct: null,
      commissionPctPerSide: commissionRate * 100,
      trades: [],
      markers: [],
    };
  }

  const sma20ByIdx = new Map<number, number>();
  const sma50ByIdx = new Map<number, number>();
  const timeToIdx = new Map<number, number>();
  candles.forEach((c, idx) => timeToIdx.set(c.time, idx));

  for (const p of computeSMA(candles, 20)) {
    const idx = timeToIdx.get(p.time);
    if (idx != null) sma20ByIdx.set(idx, p.value);
  }
  for (const p of computeSMA(candles, 50)) {
    const idx = timeToIdx.get(p.time);
    if (idx != null) sma50ByIdx.set(idx, p.value);
  }

  const rsiSeries = computeRSISeries(candles, 14);
  const bbByIdx = new Map<number, BollingerPoint>();
  for (const b of computeBollingerBands(candles, 20, 2)) {
    const idx = timeToIdx.get(b.time);
    if (idx != null) bbByIdx.set(idx, b);
  }

  const startIdx = strategyId === 'sma-cross' ? 50 : 20;
  let cashCents = initialCapitalCents;
  let shares = 0;
  let entryTime = 0;
  let entryPrice = 0;

  const trades: BacktestTrade[] = [];
  const markers: TradeMarker[] = [];
  const equityCurve: number[] = [];
  const bhCurve: number[] = [];
  const bhStartPrice = candles[startIdx].close;

  for (let i = startIdx; i < candles.length; i++) {
    const c = candles[i];
    let wantBuy = false;
    let wantSell = false;

    if (strategyId === 'sma-cross') {
      const s20 = sma20ByIdx.get(i);
      const s50 = sma50ByIdx.get(i);
      const prev20 = sma20ByIdx.get(i - 1);
      const prev50 = sma50ByIdx.get(i - 1);
      if (s20 != null && s50 != null && prev20 != null && prev50 != null) {
        if (prev20 <= prev50 && s20 > s50) wantBuy = true;
        if (prev20 >= prev50 && s20 < s50) wantSell = true;
      }
    } else if (strategyId === 'rsi-reversion') {
      const currRsi = rsiSeries[i];
      const prevRsi = rsiSeries[i - 1];
      if (currRsi != null && prevRsi != null) {
        if (prevRsi < 30 && currRsi >= 30) wantBuy = true;
        if (currRsi >= 70) wantSell = true;
      }
    } else if (strategyId === 'bollinger-bounce') {
      const bb = bbByIdx.get(i);
      if (bb) {
        if (c.close <= bb.lower) wantBuy = true;
        if (c.close >= bb.upper) wantSell = true;
      }
    }

    if (wantBuy && shares === 0 && c.close > 0) {
      const netCents = Math.round(cashCents * (1 - commissionRate));
      shares = netCents / 100 / c.close;
      cashCents = 0;
      entryTime = c.time;
      entryPrice = c.close;
      markers.push({ time: c.time, type: 'buy', price: c.close });
    } else if (wantSell && shares > 0) {
      const grossCents = Math.round(shares * c.close * 100);
      cashCents = Math.round(grossCents * (1 - commissionRate));
      const tradeRet = ((c.close * (1 - commissionRate)) / (entryPrice * (1 + commissionRate)) - 1) * 100;
      trades.push({
        entryTime,
        exitTime: c.time,
        entryPrice,
        exitPrice: c.close,
        returnPct: tradeRet,
        isOpen: false,
      });
      shares = 0;
      markers.push({ time: c.time, type: 'sell', price: c.close });
    }

    const markToMarketCents = shares > 0 ? Math.round(shares * c.close * 100) : cashCents;
    equityCurve.push(markToMarketCents);
    bhCurve.push(Math.round((initialCapitalCents * c.close) / bhStartPrice));
  }

  const lastCandle = candles[candles.length - 1];
  if (shares > 0) {
    const tradeRet = ((lastCandle.close / entryPrice) - 1) * 100;
    trades.push({
      entryTime,
      exitTime: lastCandle.time,
      entryPrice,
      exitPrice: lastCandle.close,
      returnPct: tradeRet,
      isOpen: true,
    });
  }

  const finalCapitalCents = equityCurve[equityCurve.length - 1] ?? initialCapitalCents;
  const buyHoldFinalCents = bhCurve[bhCurve.length - 1] ?? initialCapitalCents;
  const strategyReturnPct = ((finalCapitalCents - initialCapitalCents) / initialCapitalCents) * 100;
  const buyHoldReturnPct = ((buyHoldFinalCents - initialCapitalCents) / initialCapitalCents) * 100;
  const wins = trades.filter((t) => t.returnPct > 0).length;

  return {
    strategyId,
    enoughData: true,
    initialCapitalCents,
    finalCapitalCents,
    buyHoldFinalCents,
    strategyReturnPct,
    buyHoldReturnPct,
    maxDrawdownPct: computeMaxDrawdownPct(equityCurve),
    buyHoldMaxDrawdownPct: computeMaxDrawdownPct(bhCurve),
    totalTrades: trades.length,
    winRatePct: trades.length > 0 ? (wins / trades.length) * 100 : null,
    commissionPctPerSide: commissionRate * 100,
    trades: trades.slice(-12).reverse(),
    markers,
  };
}

function sigmoid(z: number): number {
  const clamped = Math.max(-20, Math.min(20, z));
  return 1 / (1 + Math.exp(-clamped));
}

interface FeatureRow {
  idx: number;
  x: number[]; // length 6
  label?: number; // 1 if next close > current close
}

function buildFeatureMatrix(candles: CandlePoint[]): FeatureRow[] {
  const rsiSeries = computeRSISeries(candles, 14);
  const rows: FeatureRow[] = [];

  for (let i = 20; i < candles.length; i++) {
    const c = candles[i];
    const prev1 = candles[i - 1];
    const prev5 = candles[i - 5];
    if (c.close <= 0 || prev1.close <= 0 || prev5.close <= 0) continue;

    let sma20Sum = 0;
    let volSum = 0;
    for (let j = i - 19; j <= i; j++) {
      sma20Sum += candles[j].close;
      volSum += candles[j].volume;
    }
    const sma20 = sma20Sum / 20;
    const avgVol = volSum / 20;

    const ret1 = Math.log(c.close / prev1.close);
    const ret5 = Math.log(c.close / prev5.close);
    const distSma20 = sma20 > 0 ? (c.close - sma20) / sma20 : 0;
    const rsi = rsiSeries[i] ?? 50;
    const rsiNorm = (rsi - 50) / 50;
    const volRatio = avgVol > 0 && c.volume > 0 ? Math.log((c.volume + 1) / (avgVol + 1)) : 0;
    const range = c.high - c.low;
    const bodyRatio = range > 0 ? (c.close - c.open) / range : 0;

    const label =
      i + 1 < candles.length ? (candles[i + 1].close > c.close ? 1 : 0) : undefined;

    rows.push({
      idx: i,
      x: [ret1, ret5, distSma20, rsiNorm, volRatio, bodyRatio],
      label,
    });
  }

  return rows;
}

function fitLogistic(trainRows: FeatureRow[]): {
  weights: number[];
  bias: number;
  means: number[];
  stds: number[];
} {
  const dims = 6;
  const n = trainRows.length;
  const means = new Array<number>(dims).fill(0);
  const stds = new Array<number>(dims).fill(1);

  for (let d = 0; d < dims; d++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += trainRows[i].x[d];
    means[d] = sum / n;

    let sq = 0;
    for (let i = 0; i < n; i++) {
      const diff = trainRows[i].x[d] - means[d];
      sq += diff * diff;
    }
    stds[d] = Math.sqrt(sq / n) || 1;
  }

  const weights = new Array<number>(dims).fill(0);
  let bias = 0;
  const lr = 0.08;
  const l2 = 0.15; // strong L2 regularization to curb overfitting on noisy OHLCV
  const epochs = 80;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const gradW = new Array<number>(dims).fill(0);
    let gradB = 0;

    for (let i = 0; i < n; i++) {
      const row = trainRows[i];
      if (row.label == null) continue;
      let z = bias;
      for (let d = 0; d < dims; d++) {
        z += weights[d] * ((row.x[d] - means[d]) / stds[d]);
      }
      const err = sigmoid(z) - row.label;
      gradB += err;
      for (let d = 0; d < dims; d++) {
        gradW[d] += err * ((row.x[d] - means[d]) / stds[d]);
      }
    }

    bias -= (lr * gradB) / n;
    for (let d = 0; d < dims; d++) {
      weights[d] -= lr * (gradW[d] / n + l2 * weights[d]);
    }
  }

  return { weights, bias, means, stds };
}

function predictWithModel(
  model: { weights: number[]; bias: number; means: number[]; stds: number[] },
  x: number[],
): { prob: number; contribs: number[] } {
  let z = model.bias;
  const contribs: number[] = [];
  for (let d = 0; d < x.length; d++) {
    const c = model.weights[d] * ((x[d] - model.means[d]) / model.stds[d]);
    contribs.push(c);
    z += c;
  }
  const raw = sigmoid(z);
  return {
    prob: Math.max(0.15, Math.min(0.85, raw)),
    contribs,
  };
}

export function runPredictionLab(candles: CandlePoint[]): PredictionLabResult {
  const minRequired = 60;
  const allRows = buildFeatureMatrix(candles);
  const labeledRows = allRows.filter((r) => r.label != null);

  if (candles.length < minRequired || labeledRows.length < 36) {
    return {
      enoughData: false,
      minRequired,
      nextUpProbability: 0.5,
      verdictLabel: 'Faltan velas para evaluar',
      verdictBias: 'neutral',
      outOfSampleAccuracyPct: 50,
      baselineAlwaysUpPct: 50,
      edgeVsBestBaselinePct: 0,
      testedCandles: 0,
      factors: [],
    };
  }

  // Strict expanding-window walk-forward validation (no lookahead)
  const splitStart = Math.max(24, Math.floor(labeledRows.length * 0.5));
  const retrainEvery = 10;
  let model = fitLogistic(labeledRows.slice(0, splitStart));

  let correct = 0;
  let actualUps = 0;
  let tested = 0;

  for (let i = splitStart; i < labeledRows.length; i++) {
    if (i > splitStart && (i - splitStart) % retrainEvery === 0) {
      model = fitLogistic(labeledRows.slice(0, i));
    }
    const row = labeledRows[i];
    const { prob } = predictWithModel(model, row.x);
    const predUp = prob >= 0.5 ? 1 : 0;
    if (predUp === row.label) correct++;
    if (row.label === 1) actualUps++;
    tested++;
  }

  // Fit final model on all available labeled history to estimate next unseen candle
  const finalModel = fitLogistic(labeledRows);
  const latestRow = allRows[allRows.length - 1];
  const { prob: nextUpProbability, contribs } = predictWithModel(finalModel, latestRow.x);

  const outOfSampleAccuracyPct = tested > 0 ? (correct / tested) * 100 : 50;
  const baselineAlwaysUpPct = tested > 0 ? (actualUps / tested) * 100 : 50;
  const bestNaive = Math.max(50, baselineAlwaysUpPct, 100 - baselineAlwaysUpPct);
  const edgeVsBestBaselinePct = outOfSampleAccuracyPct - bestNaive;

  let verdictLabel = 'Equilibrado (sin ventaja clara)';
  let verdictBias: 'bullish' | 'bearish' | 'neutral' = 'neutral';
  if (nextUpProbability >= 0.55) {
    verdictLabel = 'Sesgo alcista moderado';
    verdictBias = 'bullish';
  } else if (nextUpProbability <= 0.45) {
    verdictLabel = 'Sesgo bajista moderado';
    verdictBias = 'bearish';
  }

  const featureMeta = [
    {
      label: 'Retorno última vela',
      detail: `${(latestRow.x[0] * 100).toFixed(2).replace('.', ',')} %`,
    },
    {
      label: 'Impulso 5 velas',
      detail: `${(latestRow.x[1] * 100).toFixed(2).replace('.', ',')} %`,
    },
    {
      label: 'Distancia a SMA 20',
      detail: `${(latestRow.x[2] * 100).toFixed(2).replace('.', ',')} %`,
    },
    {
      label: 'RSI (14)',
      detail: `${Math.round(latestRow.x[3] * 50 + 50)} / 100`,
    },
    {
      label: 'Volumen relativo',
      detail: `${Math.exp(latestRow.x[4]).toFixed(2).replace('.', ',')}× media`,
    },
    {
      label: 'Cuerpo de la vela',
      detail: `${Math.round(latestRow.x[5] * 100)} % del rango`,
    },
  ];

  const factors: PredictionFactor[] = featureMeta
    .map((meta, idx) => ({
      label: meta.label,
      detail: meta.detail,
      impact: contribs[idx] ?? 0,
    }))
    .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  return {
    enoughData: true,
    minRequired,
    nextUpProbability,
    verdictLabel,
    verdictBias,
    outOfSampleAccuracyPct: outOfSampleAccuracyPct,
    baselineAlwaysUpPct,
    edgeVsBestBaselinePct,
    testedCandles: tested,
    factors,
  };
}

export interface SupportResistanceLevels {
  support: number;
  resistance: number;
  startTime: number;
  endTime: number;
  distToSupportPct: number;
  distToResistancePct: number;
}

export function computeSupportResistance(
  candles: CandlePoint[],
  lookback = 60,
): SupportResistanceLevels | null {
  if (candles.length < 5) return null;
  const slice = candles.slice(-Math.min(lookback, candles.length));
  let support = Infinity;
  let resistance = -Infinity;
  for (const c of slice) {
    if (c.low < support) support = c.low;
    if (c.high > resistance) resistance = c.high;
  }
  const lastClose = slice[slice.length - 1].close;
  if (!Number.isFinite(support) || !Number.isFinite(resistance) || lastClose <= 0) {
    return null;
  }
  return {
    support: round4(support),
    resistance: round4(resistance),
    startTime: slice[0].time,
    endTime: slice[slice.length - 1].time,
    distToSupportPct: ((lastClose - support) / lastClose) * 100,
    distToResistancePct: ((resistance - lastClose) / lastClose) * 100,
  };
}

export interface ComparisonSeriesResult {
  basePct: Array<{ time: number; value: number }>;
  comparePct: Array<{ time: number; value: number }>;
  baseReturnPct: number;
  compareReturnPct: number;
  relativeDiffPct: number;
  correlation: number | null;
}

export function computeComparisonSeries(
  baseCandles: CandlePoint[],
  compareCandles: CandlePoint[],
): ComparisonSeriesResult | null {
  if (baseCandles.length < 3 || compareCandles.length < 3) return null;

  // Align by day key for daily/weekly/monthly or exact timestamp for intraday
  const baseStep = estimateBarStepSeconds(baseCandles);
  const useDayKey = baseStep >= 43200;
  const toKey = (t: number) =>
    useDayKey ? new Date(t * 1000).toISOString().slice(0, 10) : String(Math.floor(t / 300));

  const compareByKey = new Map<string, CandlePoint>();
  for (const c of compareCandles) {
    compareByKey.set(toKey(c.time), c);
  }

  const aligned: Array<{ time: number; baseClose: number; compClose: number }> = [];
  for (const b of baseCandles) {
    const match = compareByKey.get(toKey(b.time));
    if (match && b.close > 0 && match.close > 0) {
      aligned.push({ time: b.time, baseClose: b.close, compClose: match.close });
    }
  }

  if (aligned.length < 3) return null;

  const base0 = aligned[0].baseClose;
  const comp0 = aligned[0].compClose;

  const basePct = aligned.map((p) => ({
    time: p.time,
    value: round4(((p.baseClose - base0) / base0) * 100),
  }));
  const comparePct = aligned.map((p) => ({
    time: p.time,
    value: round4(((p.compClose - comp0) / comp0) * 100),
  }));

  // Compute Pearson correlation of bar-to-bar returns
  const rA: number[] = [];
  const rB: number[] = [];
  for (let i = 1; i < aligned.length; i++) {
    rA.push(Math.log(aligned[i].baseClose / aligned[i - 1].baseClose));
    rB.push(Math.log(aligned[i].compClose / aligned[i - 1].compClose));
  }

  let correlation: number | null = null;
  if (rA.length >= 5) {
    const meanA = rA.reduce((s, v) => s + v, 0) / rA.length;
    const meanB = rB.reduce((s, v) => s + v, 0) / rB.length;
    let num = 0;
    let denA = 0;
    let denB = 0;
    for (let i = 0; i < rA.length; i++) {
      const da = rA[i] - meanA;
      const db = rB[i] - meanB;
      num += da * db;
      denA += da * da;
      denB += db * db;
    }
    const denom = Math.sqrt(denA * denB);
    if (denom > 1e-12) {
      correlation = Math.max(-1, Math.min(1, num / denom));
    }
  }

  const baseReturnPct = basePct[basePct.length - 1].value;
  const compareReturnPct = comparePct[comparePct.length - 1].value;

  return {
    basePct,
    comparePct,
    baseReturnPct,
    compareReturnPct,
    relativeDiffPct: baseReturnPct - compareReturnPct,
    correlation,
  };
}

export interface DcaSimulationResult {
  enoughData: boolean;
  contributionCents: number;
  contributionsCount: number;
  totalInvestedCents: number;
  dcaFinalCents: number;
  dcaReturnPct: number;
  dcaAvgPrice: number;
  lumpSumFinalCents: number;
  lumpSumReturnPct: number;
  lumpSumPrice: number;
  dcaMaxDrawdownPct: number;
  lumpSumMaxDrawdownPct: number;
}

export function runDcaSimulation(
  candles: CandlePoint[],
  contributionCents = 10_000, // 100,00 por aportación
): DcaSimulationResult {
  if (candles.length < 6) {
    return {
      enoughData: false,
      contributionCents,
      contributionsCount: 0,
      totalInvestedCents: 0,
      dcaFinalCents: 0,
      dcaReturnPct: 0,
      dcaAvgPrice: 0,
      lumpSumFinalCents: 0,
      lumpSumReturnPct: 0,
      lumpSumPrice: 0,
      dcaMaxDrawdownPct: 0,
      lumpSumMaxDrawdownPct: 0,
    };
  }

  const firstTime = candles[0].time;
  const lastTime = candles[candles.length - 1].time;
  const spanDays = (lastTime - firstTime) / 86400;

  // Choose monthly (~30d) cadence when span >= 90 days; otherwise 6 evenly spaced contributions
  const buyIndices: number[] = [];
  if (spanDays >= 90) {
    let nextBuyTime = firstTime;
    const stepSeconds = 30 * 86400;
    for (let i = 0; i < candles.length; i++) {
      if (candles[i].time >= nextBuyTime) {
        buyIndices.push(i);
        nextBuyTime = candles[i].time + stepSeconds;
      }
    }
  } else {
    const targetCount = Math.min(6, candles.length);
    const step = Math.max(1, Math.floor((candles.length - 1) / (targetCount - 1)));
    for (let i = 0; i < candles.length && buyIndices.length < targetCount; i += step) {
      buyIndices.push(i);
    }
  }

  const buySet = new Set(buyIndices);
  const contributionsCount = buyIndices.length;
  const totalInvestedCents = contributionsCount * contributionCents;

  let dcaShares = 0;
  let dcaInvestedSoFar = 0;
  const dcaEquityRatios: number[] = [];

  const lumpSumPrice = candles[0].close;
  const lumpSumShares = totalInvestedCents / 100 / lumpSumPrice;
  const lumpEquity: number[] = [];

  for (let i = 0; i < candles.length; i++) {
    const price = candles[i].close;
    if (price <= 0) continue;

    if (buySet.has(i)) {
      dcaShares += contributionCents / 100 / price;
      dcaInvestedSoFar += contributionCents;
    }

    const dcaVal = Math.round(dcaShares * price * 100);
    if (dcaInvestedSoFar > 0) {
      dcaEquityRatios.push(dcaVal / dcaInvestedSoFar);
    }
    lumpEquity.push(Math.round(lumpSumShares * price * 100));
  }

  const lastPrice = candles[candles.length - 1].close;
  const dcaFinalCents = Math.round(dcaShares * lastPrice * 100);
  const lumpSumFinalCents = Math.round(lumpSumShares * lastPrice * 100);

  return {
    enoughData: true,
    contributionCents,
    contributionsCount,
    totalInvestedCents,
    dcaFinalCents,
    dcaReturnPct: ((dcaFinalCents - totalInvestedCents) / totalInvestedCents) * 100,
    dcaAvgPrice: dcaShares > 0 ? totalInvestedCents / 100 / dcaShares : lastPrice,
    lumpSumFinalCents,
    lumpSumReturnPct: ((lumpSumFinalCents - totalInvestedCents) / totalInvestedCents) * 100,
    lumpSumPrice,
    dcaMaxDrawdownPct: computeMaxDrawdownPct(dcaEquityRatios),
    lumpSumMaxDrawdownPct: computeMaxDrawdownPct(lumpEquity),
  };
}
