import YahooFinance from 'yahoo-finance2';
import { TtlCache } from './cache.js';
import type {
  CandleInterval,
  CandlePoint,
  HistoryResponse,
  QuoteSummary,
  ResolvedInterval,
  SearchHit,
  TimeRange,
} from './types.js';

const yahooFinance = new YahooFinance({
  suppressNotices: ['yahooSurvey', 'ripHistorical'],
});

const quoteCache = new TtlCache<QuoteSummary>(200);
const historyCache = new TtlCache<HistoryResponse>(200);
const searchCache = new TtlCache<SearchHit[]>(100);

const QUOTE_TTL_MS = 20_000; // 20 seconds
const INTRADAY_HISTORY_TTL_MS = 30_000; // 30 seconds
const DAILY_HISTORY_TTL_MS = 5 * 60_000; // 5 minutes
const SEARCH_TTL_MS = 10 * 60_000; // 10 minutes

type YahooInterval = '5m' | '15m' | '1h' | '1d' | '1wk' | '1mo';

interface RangeConfig {
  interval: YahooInterval;
  lookbackDays: number;
  ttlMs: number;
}

const RANGE_CONFIGS: Record<TimeRange, RangeConfig> = {
  '1d': { interval: '5m', lookbackDays: 2, ttlMs: INTRADAY_HISTORY_TTL_MS },
  '5d': { interval: '15m', lookbackDays: 7, ttlMs: INTRADAY_HISTORY_TTL_MS },
  '1m': { interval: '1h', lookbackDays: 32, ttlMs: INTRADAY_HISTORY_TTL_MS },
  '3m': { interval: '1d', lookbackDays: 95, ttlMs: DAILY_HISTORY_TTL_MS },
  '6m': { interval: '1d', lookbackDays: 185, ttlMs: DAILY_HISTORY_TTL_MS },
  '1y': { interval: '1d', lookbackDays: 370, ttlMs: DAILY_HISTORY_TTL_MS },
  '5y': { interval: '1wk', lookbackDays: 365 * 5 + 14, ttlMs: DAILY_HISTORY_TTL_MS },
  max: { interval: '1mo', lookbackDays: 365 * 40, ttlMs: DAILY_HISTORY_TTL_MS },
};

const VALID_INTERVALS = new Set<CandleInterval>([
  'auto',
  '5m',
  '15m',
  '1h',
  '4h',
  '1d',
  '1wk',
  '1mo',
]);

const INTERVAL_LIMITS: Record<
  ResolvedInterval,
  { yahooInterval: YahooInterval; minDays: number; maxDays: number; ttlMs: number }
> = {
  '5m': { yahooInterval: '5m', minDays: 2, maxDays: 55, ttlMs: INTRADAY_HISTORY_TTL_MS },
  '15m': { yahooInterval: '15m', minDays: 5, maxDays: 55, ttlMs: INTRADAY_HISTORY_TTL_MS },
  '1h': { yahooInterval: '1h', minDays: 5, maxDays: 700, ttlMs: INTRADAY_HISTORY_TTL_MS },
  '4h': { yahooInterval: '1h', minDays: 14, maxDays: 700, ttlMs: INTRADAY_HISTORY_TTL_MS },
  '1d': { yahooInterval: '1d', minDays: 30, maxDays: 365 * 40, ttlMs: DAILY_HISTORY_TTL_MS },
  '1wk': { yahooInterval: '1wk', minDays: 180, maxDays: 365 * 40, ttlMs: DAILY_HISTORY_TTL_MS },
  '1mo': { yahooInterval: '1mo', minDays: 365, maxDays: 365 * 40, ttlMs: DAILY_HISTORY_TTL_MS },
};

export function isValidRange(value: string): value is TimeRange {
  return value in RANGE_CONFIGS;
}

export function isValidInterval(value: string): value is CandleInterval {
  return VALID_INTERVALS.has(value as CandleInterval);
}

export function aggregateCandlesTo4h(hourlyCandles: CandlePoint[]): CandlePoint[] {
  const bucketSeconds = 4 * 3600;
  const grouped = new Map<number, CandlePoint>();

  for (const bar of hourlyCandles) {
    const bucketKey = Math.floor(bar.time / bucketSeconds);
    const existing = grouped.get(bucketKey);
    if (!existing) {
      grouped.set(bucketKey, { ...bar });
    } else {
      existing.high = Math.max(existing.high, bar.high);
      existing.low = Math.min(existing.low, bar.low);
      existing.close = bar.close;
      existing.volume += bar.volume;
    }
  }

  return Array.from(grouped.values()).sort((a, b) => a.time - b.time);
}

export function normalizeSymbol(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9.^=-]/g, '');
}

function toNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function mapRawQuote(raw: Record<string, unknown>, fallbackSymbol: string): QuoteSummary | null {
  if (typeof raw.regularMarketPrice !== 'number') return null;

  return {
    symbol: String(raw.symbol ?? fallbackSymbol),
    name: String(raw.longName ?? raw.shortName ?? fallbackSymbol),
    exchange: String(raw.fullExchangeName ?? raw.exchange ?? ''),
    currency: String(raw.currency ?? 'USD'),
    marketState: String(raw.marketState ?? 'CLOSED'),
    price: raw.regularMarketPrice,
    change: toNumber(raw.regularMarketChange) ?? 0,
    changePercent: toNumber(raw.regularMarketChangePercent) ?? 0,
    previousClose: toNumber(raw.regularMarketPreviousClose),
    open: toNumber(raw.regularMarketOpen),
    dayHigh: toNumber(raw.regularMarketDayHigh),
    dayLow: toNumber(raw.regularMarketDayLow),
    volume: toNumber(raw.regularMarketVolume),
    avgVolume: toNumber(raw.averageDailyVolume10Day) ?? toNumber(raw.averageDailyVolume3Month),
    marketCap: toNumber(raw.marketCap),
    trailingPE: toNumber(raw.trailingPE),
    fiftyTwoWeekHigh: toNumber(raw.fiftyTwoWeekHigh),
    fiftyTwoWeekLow: toNumber(raw.fiftyTwoWeekLow),
    dividendYield: toNumber(raw.trailingAnnualDividendYield),
    updatedAt: new Date().toISOString(),
  };
}

export async function getQuote(rawSymbol: string, forceRefresh = false): Promise<QuoteSummary> {
  const symbol = normalizeSymbol(rawSymbol);
  if (!symbol) {
    throw new Error('Símbolo no válido');
  }

  if (!forceRefresh) {
    const cached = quoteCache.get(symbol);
    if (cached) return cached;
  }

  const raw = (await yahooFinance.quote(symbol)) as Record<string, unknown> | undefined;
  const summary = raw ? mapRawQuote(raw, symbol) : null;
  if (!summary) {
    throw new Error(`No se encontraron datos para ${symbol}`);
  }

  quoteCache.set(symbol, summary, QUOTE_TTL_MS);
  return summary;
}

export async function getWatchlist(
  rawSymbols: string[],
  forceRefresh = false,
): Promise<QuoteSummary[]> {
  const uniqueSymbols = Array.from(
    new Set(rawSymbols.map(normalizeSymbol).filter(Boolean)),
  ).slice(0, 25);

  const results = new Map<string, QuoteSummary>();
  const missing: string[] = [];

  for (const sym of uniqueSymbols) {
    if (!forceRefresh) {
      const cached = quoteCache.get(sym);
      if (cached) {
        results.set(sym, cached);
        continue;
      }
    }
    missing.push(sym);
  }

  if (missing.length > 0) {
    // Batch all uncached symbols into a single Yahoo Finance request
    const batch = (await yahooFinance.quote(missing)) as unknown;
    const rows = Array.isArray(batch) ? batch : batch ? [batch] : [];
    for (const row of rows) {
      const rec = row as Record<string, unknown>;
      const sym = typeof rec.symbol === 'string' ? rec.symbol : '';
      const mapped = mapRawQuote(rec, sym);
      if (mapped) {
        quoteCache.set(mapped.symbol, mapped, QUOTE_TTL_MS);
        results.set(mapped.symbol, mapped);
      }
    }
  }

  return uniqueSymbols
    .map((sym) => results.get(sym))
    .filter((item): item is QuoteSummary => item !== undefined);
}

export async function getHistory(
  rawSymbol: string,
  range: TimeRange,
  forceRefresh = false,
  requestedInterval: CandleInterval = 'auto',
): Promise<HistoryResponse> {
  const symbol = normalizeSymbol(rawSymbol);
  if (!symbol) {
    throw new Error('Símbolo no válido');
  }

  const config = RANGE_CONFIGS[range];
  const resolvedInterval: ResolvedInterval =
    requestedInterval === 'auto' ? config.interval : requestedInterval;
  const limits = INTERVAL_LIMITS[resolvedInterval];

  const cacheKey = `${symbol}:${range}:${resolvedInterval}`;
  if (!forceRefresh) {
    const cached = historyCache.get(cacheKey);
    if (cached) return cached;
  }

  const lookbackDays = Math.max(
    limits.minDays,
    Math.min(config.lookbackDays, limits.maxDays),
  );
  const now = new Date();
  const period1 = new Date(now.getTime() - lookbackDays * 24 * 60 * 60 * 1000);

  const chart = await yahooFinance.chart(symbol, {
    period1,
    period2: now,
    interval: limits.yahooInterval,
  });

  const byTime = new Map<number, CandlePoint>();
  for (const bar of chart.quotes ?? []) {
    if (
      !bar.date ||
      bar.open == null ||
      bar.high == null ||
      bar.low == null ||
      bar.close == null
    ) {
      continue;
    }

    const time = Math.floor(bar.date.getTime() / 1000);
    if (!Number.isFinite(time)) continue;

    byTime.set(time, {
      time,
      open: Number(bar.open.toFixed(4)),
      high: Number(bar.high.toFixed(4)),
      low: Number(bar.low.toFixed(4)),
      close: Number(bar.close.toFixed(4)),
      volume: bar.volume ?? 0,
    });
  }

  let candles = Array.from(byTime.values()).sort((a, b) => a.time - b.time);

  if (resolvedInterval === '4h') {
    candles = aggregateCandlesTo4h(candles);
  }

  // For 1D view with short intraday candles, keep only the latest trading session
  if (
    range === '1d' &&
    (resolvedInterval === '5m' || resolvedInterval === '15m') &&
    candles.length > 0
  ) {
    const lastDay = new Date(candles[candles.length - 1].time * 1000)
      .toISOString()
      .slice(0, 10);
    const sameDay = candles.filter(
      (c) => new Date(c.time * 1000).toISOString().slice(0, 10) === lastDay,
    );
    if (sameDay.length >= 2) {
      candles = sameDay;
    }
  }

  const response: HistoryResponse = {
    symbol: chart.meta?.symbol ?? symbol,
    range,
    interval: resolvedInterval,
    currency: chart.meta?.currency ?? 'USD',
    timezone: chart.meta?.exchangeTimezoneName ?? 'UTC',
    candles,
  };

  historyCache.set(cacheKey, response, limits.ttlMs);
  return response;
}

export async function searchSymbols(rawQuery: string): Promise<SearchHit[]> {
  const query = rawQuery.trim();
  if (query.length < 1) return [];

  const cacheKey = query.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  const result = await yahooFinance.search(query, {
    quotesCount: 10,
    newsCount: 0,
  });

  const allowedTypes = new Set(['EQUITY', 'ETF', 'INDEX', 'CRYPTOCURRENCY', 'MUTUALFUND']);
  const hits: SearchHit[] = [];

  for (const item of result.quotes ?? []) {
    const rec = item as Record<string, unknown>;
    const symbol = typeof rec.symbol === 'string' ? rec.symbol : '';
    const quoteType = typeof rec.quoteType === 'string' ? rec.quoteType : '';
    if (!symbol || (quoteType && !allowedTypes.has(quoteType))) continue;

    hits.push({
      symbol,
      name: String(rec.longname ?? rec.shortname ?? symbol),
      exchange: String(rec.exchDisp ?? rec.exchange ?? ''),
      quoteType,
    });
  }

  searchCache.set(cacheKey, hits, SEARCH_TTL_MS);
  return hits;
}
