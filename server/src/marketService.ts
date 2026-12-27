import YahooFinance from 'yahoo-finance2';
import { TtlCache } from './cache.js';
import type {
  CandlePoint,
  HistoryResponse,
  QuoteSummary,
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

interface RangeConfig {
  interval: '5m' | '15m' | '1h' | '1d' | '1wk' | '1mo';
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

export function isValidRange(value: string): value is TimeRange {
  return value in RANGE_CONFIGS;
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
): Promise<HistoryResponse> {
  const symbol = normalizeSymbol(rawSymbol);
  if (!symbol) {
    throw new Error('Símbolo no válido');
  }

  const cacheKey = `${symbol}:${range}`;
  if (!forceRefresh) {
    const cached = historyCache.get(cacheKey);
    if (cached) return cached;
  }

  const config = RANGE_CONFIGS[range];
  const now = new Date();
  const period1 = new Date(now.getTime() - config.lookbackDays * 24 * 60 * 60 * 1000);

  const chart = await yahooFinance.chart(symbol, {
    period1,
    period2: now,
    interval: config.interval,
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

  // For 1D view, keep only the latest trading session
  if (range === '1d' && candles.length > 0) {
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
    interval: config.interval,
    currency: chart.meta?.currency ?? 'USD',
    timezone: chart.meta?.exchangeTimezoneName ?? 'UTC',
    candles,
  };

  historyCache.set(cacheKey, response, config.ttlMs);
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
