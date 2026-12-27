import { BookmarkCheck, BookmarkPlus, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchHistory, fetchQuote, fetchWatchlist } from './api';
import { MetricsPanel } from './components/MetricsPanel';
import { PriceChart } from './components/PriceChart';
import { SearchBar } from './components/SearchBar';
import { Watchlist } from './components/Watchlist';
import type { ChartMode, HistoryResponse, QuoteSummary, TimeRange } from './types';
import { formatMarketState, formatPrice, formatSigned } from './utils/format';

const STORAGE_KEY = 'trading-app:watchlist:v1';
const DEFAULT_WATCHLIST = [
  'AAPL',
  'NVDA',
  'MSFT',
  'AMZN',
  'ITX.MC',
  'SAN.MC',
  'BBVA.MC',
  '^IBEX',
];

const RANGES: Array<{ value: TimeRange; label: string }> = [
  { value: '1d', label: '1D' },
  { value: '5d', label: '5D' },
  { value: '1m', label: '1M' },
  { value: '3m', label: '3M' },
  { value: '6m', label: '6M' },
  { value: '1y', label: '1A' },
  { value: '5y', label: '5A' },
  { value: 'max', label: 'Máx' },
];

function loadInitialWatchlist(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WATCHLIST;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0 && parsed.every((s) => typeof s === 'string')) {
      return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_WATCHLIST;
}

export function App() {
  const [watchlist, setWatchlist] = useState<string[]>(loadInitialWatchlist);
  const [selectedSymbol, setSelectedSymbol] = useState<string>(() => loadInitialWatchlist()[0]);
  const [range, setRange] = useState<TimeRange>('6m');
  const [chartMode, setChartMode] = useState<ChartMode>('candles');
  const [showSma20, setShowSma20] = useState(true);
  const [showSma50, setShowSma50] = useState(false);

  const [watchlistQuotes, setWatchlistQuotes] = useState<QuoteSummary[]>([]);
  const [watchlistLoading, setWatchlistLoading] = useState(true);

  const [activeQuote, setActiveQuote] = useState<QuoteSummary | null>(null);
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(watchlist));
    } catch {
      // Ignore storage errors
    }
  }, [watchlist]);

  // Fetch watchlist quotes
  useEffect(() => {
    const controller = new AbortController();
    setWatchlistLoading(true);

    fetchWatchlist(watchlist, refreshTick > 0, controller.signal)
      .then((data) => {
        setWatchlistQuotes(data.quotes);
      })
      .catch((err: unknown) => {
        if ((err as Error).name !== 'AbortError') {
          console.error(err);
        }
      })
      .finally(() => {
        setWatchlistLoading(false);
      });

    return () => controller.abort();
  }, [watchlist, refreshTick]);

  // Fetch active symbol quote + history in parallel
  useEffect(() => {
    const controller = new AbortController();
    setDetailLoading(true);
    setError(null);

    const force = refreshTick > 0;
    Promise.all([
      fetchQuote(selectedSymbol, force, controller.signal),
      fetchHistory(selectedSymbol, range, force, controller.signal),
    ])
      .then(([quoteData, historyData]) => {
        setActiveQuote(quoteData);
        setHistory(historyData);
      })
      .catch((err: unknown) => {
        if ((err as Error).name !== 'AbortError') {
          setError(
            err instanceof Error
              ? err.message
              : `No se pudieron cargar los datos de ${selectedSymbol}`,
          );
        }
      })
      .finally(() => {
        setDetailLoading(false);
      });

    return () => controller.abort();
  }, [selectedSymbol, range, refreshTick]);

  const quotesBySymbol = useMemo(() => {
    const map = new Map<string, QuoteSummary>();
    for (const q of watchlistQuotes) {
      map.set(q.symbol, q);
    }
    if (activeQuote) {
      map.set(activeQuote.symbol, activeQuote);
    }
    return map;
  }, [watchlistQuotes, activeQuote]);

  const isInWatchlist = watchlist.includes(selectedSymbol);

  const handleToggleWatchlist = useCallback(() => {
    setWatchlist((prev) => {
      if (prev.includes(selectedSymbol)) {
        if (prev.length <= 1) return prev;
        return prev.filter((s) => s !== selectedSymbol);
      }
      return [selectedSymbol, ...prev];
    });
  }, [selectedSymbol]);

  const handleRemoveFromWatchlist = useCallback(
    (symbol: string) => {
      setWatchlist((prev) => {
        if (prev.length <= 1) return prev;
        const next = prev.filter((s) => s !== symbol);
        if (symbol === selectedSymbol && next[0]) {
          setSelectedSymbol(next[0]);
        }
        return next;
      });
    },
    [selectedSymbol],
  );

  const handleRefresh = useCallback(() => {
    setRefreshTick((n) => n + 1);
  }, []);

  const displayedQuote = activeQuote ?? quotesBySymbol.get(selectedSymbol) ?? null;
  const isUp = (displayedQuote?.change ?? 0) >= 0;
  const marketStatus = displayedQuote ? formatMarketState(displayedQuote.marketState) : null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-name">Mesa de Mercado</span>
        </div>

        <SearchBar onSelectSymbol={setSelectedSymbol} />

        <div className="topbar-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={handleRefresh}
            disabled={detailLoading}
            aria-label="Actualizar datos de mercado"
          >
            <RefreshCw
              size={14}
              className={detailLoading ? 'spin' : undefined}
              aria-hidden="true"
            />
            <span>Actualizar</span>
          </button>
        </div>
      </header>

      <div className="workspace">
        <Watchlist
          symbols={watchlist}
          quotesBySymbol={quotesBySymbol}
          selectedSymbol={selectedSymbol}
          loading={watchlistLoading}
          onSelect={setSelectedSymbol}
          onRemove={handleRemoveFromWatchlist}
        />

        <main className="main-pane">
          <section className="asset-header" aria-label="Cotización seleccionada">
            <div className="asset-title-group">
              <div className="asset-title-row">
                <h1 className="asset-name">{displayedQuote?.name ?? selectedSymbol}</h1>
                <span className="mono asset-ticker">{selectedSymbol}</span>
                <button
                  type="button"
                  className={`btn-pin ${isInWatchlist ? 'is-pinned' : ''}`}
                  onClick={handleToggleWatchlist}
                >
                  {isInWatchlist ? (
                    <>
                      <BookmarkCheck size={14} aria-hidden="true" />
                      <span>En tu lista</span>
                    </>
                  ) : (
                    <>
                      <BookmarkPlus size={14} aria-hidden="true" />
                      <span>Seguir</span>
                    </>
                  )}
                </button>
              </div>
              <div className="asset-meta">
                {displayedQuote?.exchange ? <span>{displayedQuote.exchange}</span> : null}
                {marketStatus ? (
                  <span className={`status-pill ${marketStatus.isOpen ? 'is-open' : ''}`}>
                    <span className="status-dot" aria-hidden="true" />
                    {marketStatus.label}
                  </span>
                ) : null}
                {displayedQuote ? (
                  <span className="asset-updated">
                    Actualizado{' '}
                    {new Intl.DateTimeFormat('es-ES', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    }).format(new Date(displayedQuote.updatedAt))}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="asset-price-group">
              <div className="asset-price-row">
                <span className="mono asset-price">
                  {displayedQuote
                    ? formatPrice(displayedQuote.price, displayedQuote.currency)
                    : '—'}
                </span>
                <span className="mono asset-currency">{displayedQuote?.currency ?? ''}</span>
              </div>
              {displayedQuote ? (
                <div className={`mono asset-change ${isUp ? 'is-up' : 'is-down'}`}>
                  {formatSigned(displayedQuote.change)} (
                  {formatSigned(displayedQuote.changePercent, '%')})
                </div>
              ) : null}
            </div>
          </section>

          {error ? (
            <div className="error-banner" role="alert">
              <span>{error}</span>
              <button type="button" className="btn-secondary" onClick={handleRefresh}>
                Reintentar
              </button>
            </div>
          ) : null}

          <div className="chart-toolbar">
            <div className="segmented" role="group" aria-label="Rango temporal">
              {RANGES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className={`seg-btn ${range === item.value ? 'is-active' : ''}`}
                  onClick={() => setRange(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="toolbar-right">
              <div className="segmented" role="group" aria-label="Tipo de gráfico">
                <button
                  type="button"
                  className={`seg-btn ${chartMode === 'candles' ? 'is-active' : ''}`}
                  onClick={() => setChartMode('candles')}
                >
                  Velas
                </button>
                <button
                  type="button"
                  className={`seg-btn ${chartMode === 'area' ? 'is-active' : ''}`}
                  onClick={() => setChartMode('area')}
                >
                  Área
                </button>
              </div>

              <div className="overlay-toggles" role="group" aria-label="Medias móviles">
                <button
                  type="button"
                  className={`chip-toggle ${showSma20 ? 'is-on-sma20' : ''}`}
                  onClick={() => setShowSma20((v) => !v)}
                >
                  SMA 20
                </button>
                <button
                  type="button"
                  className={`chip-toggle ${showSma50 ? 'is-on-sma50' : ''}`}
                  onClick={() => setShowSma50((v) => !v)}
                >
                  SMA 50
                </button>
              </div>
            </div>
          </div>

          <PriceChart
            candles={history?.candles ?? []}
            currency={displayedQuote?.currency ?? history?.currency ?? 'USD'}
            range={range}
            mode={chartMode}
            showSma20={showSma20}
            showSma50={showSma50}
            loading={detailLoading}
          />

          <MetricsPanel
            quote={displayedQuote}
            candles={history?.candles ?? []}
            range={range}
          />
        </main>
      </div>
    </div>
  );
}
