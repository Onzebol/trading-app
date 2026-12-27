import type {
  CandleInterval,
  CandlePoint,
  HistoryResponse,
  QuoteSummary,
  ResolvedInterval,
  SearchHit,
  TimeRange,
} from './types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
export const IS_STATIC_MODE = import.meta.env.VITE_STATIC_MODE === '1' && !API_BASE;

interface StaticWatchlistPayload {
  generatedAt: string;
  quotes: QuoteSummary[];
}

interface StaticSymbolPayload {
  symbol: string;
  currency: string;
  timezone: string;
  generatedAt: string;
  series: Partial<Record<ResolvedInterval, CandlePoint[]>>;
}

const RANGE_DEFAULT_INTERVAL: Record<TimeRange, ResolvedInterval> = {
  '1d': '5m',
  '5d': '15m',
  '1m': '1h',
  '3m': '1d',
  '6m': '1d',
  '1y': '1d',
  '5y': '1wk',
  max: '1mo',
};

const RANGE_LOOKBACK_DAYS: Record<TimeRange, number> = {
  '1d': 2,
  '5d': 7,
  '1m': 32,
  '3m': 95,
  '6m': 185,
  '1y': 370,
  '5y': 365 * 5 + 14,
  max: 365 * 40,
};

let staticWatchlistPromise: Promise<StaticWatchlistPayload> | null = null;
const staticSymbolCache = new Map<string, Promise<StaticSymbolPayload>>();

function symbolToFileName(symbol: string): string {
  return symbol.replace(/[^A-Z0-9._-]/gi, '_');
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    let message = `Error HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // Ignore parse errors
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

function loadStaticWatchlist(refresh = false): Promise<StaticWatchlistPayload> {
  if (refresh || !staticWatchlistPromise) {
    staticWatchlistPromise = fetchJson<StaticWatchlistPayload>('./data/watchlist.json');
  }
  return staticWatchlistPromise;
}

function loadStaticSymbol(symbol: string, refresh = false): Promise<StaticSymbolPayload> {
  const key = symbol.toUpperCase();
  if (refresh || !staticSymbolCache.has(key)) {
    const file = symbolToFileName(key);
    staticSymbolCache.set(
      key,
      fetchJson<StaticSymbolPayload>(`./data/symbols/${encodeURIComponent(file)}.json`).catch(
        () => {
          staticSymbolCache.delete(key);
          throw new Error(
            `En modo estático (GitHub Pages) solo están disponibles los activos del snapshot inicial (${key} no está incluido).`,
          );
        },
      ),
    );
  }
  return staticSymbolCache.get(key)!;
}

export async function fetchWatchlist(
  symbols: string[],
  refresh = false,
  signal?: AbortSignal,
): Promise<{ quotes: QuoteSummary[] }> {
  if (IS_STATIC_MODE) {
    const data = await loadStaticWatchlist(refresh);
    const wanted = new Set(symbols.map((s) => s.toUpperCase()));
    const filtered = data.quotes.filter((q) => wanted.has(q.symbol.toUpperCase()));
    return { quotes: filtered.length > 0 ? filtered : data.quotes };
  }

  const params = new URLSearchParams({ symbols: symbols.join(',') });
  if (refresh) params.set('refresh', '1');
  return fetchJson(`${API_BASE}/api/watchlist?${params.toString()}`, signal);
}

export async function fetchQuote(
  symbol: string,
  refresh = false,
  signal?: AbortSignal,
): Promise<QuoteSummary> {
  if (IS_STATIC_MODE) {
    const data = await loadStaticWatchlist(refresh);
    const match = data.quotes.find((q) => q.symbol.toUpperCase() === symbol.toUpperCase());
    if (!match) {
      throw new Error(
        `«${symbol}» no está incluido en el snapshot estático de GitHub Pages. Ejecuta el servidor local para consultar cualquier símbolo en directo.`,
      );
    }
    return match;
  }

  const suffix = refresh ? '?refresh=1' : '';
  return fetchJson(`${API_BASE}/api/quote/${encodeURIComponent(symbol)}${suffix}`, signal);
}

export async function fetchHistory(
  symbol: string,
  range: TimeRange,
  interval: CandleInterval = 'auto',
  refresh = false,
  signal?: AbortSignal,
): Promise<HistoryResponse> {
  if (IS_STATIC_MODE) {
    const data = await loadStaticSymbol(symbol, refresh);
    const resolvedInterval: ResolvedInterval =
      interval === 'auto' ? RANGE_DEFAULT_INTERVAL[range] : interval;

    const rawCandles =
      data.series[resolvedInterval] ??
      data.series['1d'] ??
      Object.values(data.series).find((arr) => arr && arr.length > 0) ??
      [];

    let candles = rawCandles;
    if (candles.length > 0) {
      const latestTime = candles[candles.length - 1].time;
      if (range === '1d' && (resolvedInterval === '5m' || resolvedInterval === '15m')) {
        const lastDay = new Date(latestTime * 1000).toISOString().slice(0, 10);
        const sameDay = candles.filter(
          (c) => new Date(c.time * 1000).toISOString().slice(0, 10) === lastDay,
        );
        if (sameDay.length >= 2) {
          candles = sameDay;
        }
      } else if (range !== 'max') {
        const cutoff = latestTime - RANGE_LOOKBACK_DAYS[range] * 24 * 60 * 60;
        const sliced = candles.filter((c) => c.time >= cutoff);
        if (sliced.length >= 2) {
          candles = sliced;
        }
      }
    }

    return {
      symbol: data.symbol,
      range,
      interval: resolvedInterval,
      currency: data.currency,
      timezone: data.timezone,
      candles,
    };
  }

  const params = new URLSearchParams({ range });
  if (interval !== 'auto') params.set('interval', interval);
  if (refresh) params.set('refresh', '1');
  return fetchJson(
    `${API_BASE}/api/history/${encodeURIComponent(symbol)}?${params.toString()}`,
    signal,
  );
}

export async function fetchSearch(
  query: string,
  signal?: AbortSignal,
): Promise<{ results: SearchHit[] }> {
  if (IS_STATIC_MODE) {
    const data = await loadStaticWatchlist();
    const needle = normalizeText(query.trim());
    const results: SearchHit[] = data.quotes
      .filter((q) => {
        const hay = normalizeText(`${q.symbol} ${q.name} ${q.exchange}`);
        return hay.includes(needle);
      })
      .map((q) => ({
        symbol: q.symbol,
        name: q.name,
        exchange: q.exchange,
        quoteType: q.symbol.startsWith('^')
          ? 'INDEX'
          : q.symbol.endsWith('-USD')
            ? 'CRYPTOCURRENCY'
            : q.symbol === 'SPY' || q.symbol === 'GLD'
              ? 'ETF'
              : 'EQUITY',
      }));
    return { results };
  }

  const params = new URLSearchParams({ q: query });
  return fetchJson(`${API_BASE}/api/search?${params.toString()}`, signal);
}
