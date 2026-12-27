import type { HistoryResponse, QuoteSummary, SearchHit, TimeRange } from './types';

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

export function fetchWatchlist(
  symbols: string[],
  refresh = false,
  signal?: AbortSignal,
): Promise<{ quotes: QuoteSummary[] }> {
  const params = new URLSearchParams({ symbols: symbols.join(',') });
  if (refresh) params.set('refresh', '1');
  return fetchJson(`/api/watchlist?${params.toString()}`, signal);
}

export function fetchQuote(
  symbol: string,
  refresh = false,
  signal?: AbortSignal,
): Promise<QuoteSummary> {
  const suffix = refresh ? '?refresh=1' : '';
  return fetchJson(`/api/quote/${encodeURIComponent(symbol)}${suffix}`, signal);
}

export function fetchHistory(
  symbol: string,
  range: TimeRange,
  refresh = false,
  signal?: AbortSignal,
): Promise<HistoryResponse> {
  const params = new URLSearchParams({ range });
  if (refresh) params.set('refresh', '1');
  return fetchJson(`/api/history/${encodeURIComponent(symbol)}?${params.toString()}`, signal);
}

export function fetchSearch(
  query: string,
  signal?: AbortSignal,
): Promise<{ results: SearchHit[] }> {
  const params = new URLSearchParams({ q: query });
  return fetchJson(`/api/search?${params.toString()}`, signal);
}
