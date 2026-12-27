import { BookmarkCheck, BookmarkPlus, GraduationCap, Moon, RefreshCw, Sun } from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { fetchHistory, fetchQuote, fetchWatchlist, IS_STATIC_MODE } from './api';
import { MetricsPanel, type MetricsTab } from './components/MetricsPanel';
import { PriceChart } from './components/PriceChart';
import { SearchBar } from './components/SearchBar';
import type { TutorialTab } from './components/TutorialPanel';
import { Watchlist } from './components/Watchlist';

const TutorialPanel = lazy(() =>
  import('./components/TutorialPanel').then((m) => ({ default: m.TutorialPanel })),
);
import { TUTORIAL_STEPS, type TutorialTarget } from './data/tutorialContent';
import type {
  CandleInterval,
  ChartMode,
  HistoryResponse,
  QuoteSummary,
  TimeRange,
} from './types';
import { runBacktest, type BacktestStrategyId } from './utils/analysis';
import { formatMarketState, formatPrice, formatSigned } from './utils/format';

const STORAGE_KEY = 'trading-app:watchlist:v2';
const DEFAULT_WATCHLIST = [
  'AAPL',
  'NVDA',
  'MSFT',
  'AMZN',
  'ITX.MC',
  'SAN.MC',
  'BBVA.MC',
  '^IBEX',
  'SPY',
  'GLD',
  'BTC-USD',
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

const INTERVALS: Array<{ value: CandleInterval; label: string; title: string }> = [
  { value: 'auto', label: 'Auto', title: 'Ajuste automático según el rango' },
  { value: '5m', label: '5m', title: 'Velas de 5 minutos' },
  { value: '15m', label: '15m', title: 'Velas de 15 minutos' },
  { value: '1h', label: '1h', title: 'Velas de 1 hora' },
  { value: '4h', label: '4h', title: 'Velas de 4 horas' },
  { value: '1d', label: '1D', title: 'Velas diarias (1 sesión)' },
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

const THEME_KEY = 'trading-app:theme:v1';

function loadInitialTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'light';
}

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(loadInitialTheme);
  const [watchlist, setWatchlist] = useState<string[]>(loadInitialWatchlist);
  const [selectedSymbol, setSelectedSymbol] = useState<string>(() => loadInitialWatchlist()[0]);
  const [compareSymbol, setCompareSymbol] = useState<string>('');
  const [compareHistory, setCompareHistory] = useState<HistoryResponse | null>(null);
  const [range, setRange] = useState<TimeRange>('6m');
  const [interval, setInterval] = useState<CandleInterval>('auto');
  const [chartMode, setChartMode] = useState<ChartMode>('candles');
  const [showSma20, setShowSma20] = useState(true);
  const [showSma50, setShowSma50] = useState(false);
  const [showBollinger, setShowBollinger] = useState(false);
  const [showVolCone, setShowVolCone] = useState(false);
  const [showSupportResistance, setShowSupportResistance] = useState(false);
  const [backtestStrategy, setBacktestStrategy] = useState<BacktestStrategyId>('sma-cross');
  const [showBacktestMarkers, setShowBacktestMarkers] = useState(true);

  const [watchlistQuotes, setWatchlistQuotes] = useState<QuoteSummary[]>([]);
  const [watchlistLoading, setWatchlistLoading] = useState(true);

  const [activeQuote, setActiveQuote] = useState<QuoteSummary | null>(null);
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [metricsTab, setMetricsTab] = useState<MetricsTab>('summary');
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [tutorialTab, setTutorialTab] = useState<TutorialTab>('guide');
  const [tutorialStep, setTutorialStep] = useState(0);
  const [focusedTermId, setFocusedTermId] = useState<string | null>(null);
  const [glossaryTarget, setGlossaryTarget] = useState<TutorialTarget | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  // Clear comparison if user selects the same symbol as active
  useEffect(() => {
    if (compareSymbol && compareSymbol === selectedSymbol) {
      setCompareSymbol('');
    }
  }, [selectedSymbol, compareSymbol]);

  // Fetch comparison symbol history when active
  useEffect(() => {
    if (!compareSymbol) {
      setCompareHistory(null);
      return;
    }
    const controller = new AbortController();
    fetchHistory(compareSymbol, range, interval, refreshTick > 0, controller.signal)
      .then((data) => setCompareHistory(data))
      .catch((err: unknown) => {
        if ((err as Error).name !== 'AbortError') {
          setCompareHistory(null);
        }
      });
    return () => controller.abort();
  }, [compareSymbol, range, interval, refreshTick]);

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
      fetchHistory(selectedSymbol, range, interval, force, controller.signal),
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
  }, [selectedSymbol, range, interval, refreshTick]);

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

  const handleSelectRange = useCallback(
    (nextRange: TimeRange) => {
      setRange(nextRange);
      if (interval === 'auto') return;

      const shortOnly = interval === '5m' || interval === '15m';
      const hourly = interval === '1h' || interval === '4h';
      if (
        (shortOnly && nextRange !== '1d' && nextRange !== '5d' && nextRange !== '1m') ||
        (hourly && (nextRange === '5y' || nextRange === 'max')) ||
        (interval === '4h' && nextRange === '1d') ||
        (interval === '1d' && (nextRange === '1d' || nextRange === '5d'))
      ) {
        setInterval('auto');
      }
    },
    [interval],
  );

  const handleSelectInterval = useCallback(
    (nextInterval: CandleInterval) => {
      setInterval(nextInterval);
      if (nextInterval === 'auto') return;

      if (nextInterval === '5m' && range !== '1d' && range !== '5d' && range !== '1m') {
        setRange('5d');
      } else if (nextInterval === '15m' && range !== '1d' && range !== '5d' && range !== '1m') {
        setRange('1m');
      } else if (nextInterval === '1h' && (range === '5y' || range === 'max')) {
        setRange('3m');
      } else if (nextInterval === '4h') {
        if (range === '1d') setRange('1m');
        else if (range === '5y' || range === 'max') setRange('6m');
      } else if (nextInterval === '1d' && (range === '1d' || range === '5d')) {
        setRange('6m');
      }
    },
    [range],
  );

  const activeTutorialTarget: TutorialTarget | null = useMemo(() => {
    if (!tutorialOpen) return null;
    if (tutorialTab === 'guide') {
      return TUTORIAL_STEPS[tutorialStep]?.target ?? null;
    }
    return glossaryTarget;
  }, [tutorialOpen, tutorialTab, tutorialStep, glossaryTarget]);

  // Sync metrics tab and scroll highlighted section into view during tutorial
  useEffect(() => {
    if (!activeTutorialTarget) return;

    if (activeTutorialTarget === 'history') {
      setMetricsTab('history');
    } else if (activeTutorialTarget === 'metrics') {
      setMetricsTab('summary');
    } else if (activeTutorialTarget === 'technical') {
      setMetricsTab('technical');
    } else if (activeTutorialTarget === 'backtest') {
      setMetricsTab('backtest');
    } else if (activeTutorialTarget === 'prediction') {
      setMetricsTab('prediction');
    }

    const raf = window.requestAnimationFrame(() => {
      const targetEl = document.querySelector<HTMLElement>(
        `[data-tutorial-target="${activeTutorialTarget}"]`,
      );
      targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeTutorialTarget]);

  const handleToggleTutorial = useCallback(() => {
    setTutorialOpen((open) => {
      if (!open) {
        setTutorialTab('guide');
        setGlossaryTarget(null);
      }
      return !open;
    });
  }, []);

  const handleTutorialTabChange = useCallback((nextTab: TutorialTab) => {
    setTutorialTab(nextTab);
    if (nextTab === 'guide') {
      setGlossaryTarget(null);
    }
  }, []);

  const handleInspectTerm = useCallback((termId: string) => {
    setTutorialOpen(true);
    setTutorialTab('glossary');
    setFocusedTermId(termId);
    setGlossaryTarget(
      metricsTab === 'technical'
        ? 'technical'
        : metricsTab === 'backtest'
          ? 'backtest'
          : metricsTab === 'prediction'
            ? 'prediction'
            : 'metrics',
    );
  }, [metricsTab]);

  const candles = history?.candles ?? [];
  const backtestResult = useMemo(
    () => runBacktest(candles, backtestStrategy),
    [candles, backtestStrategy],
  );
  const activeTradeMarkers = useMemo(
    () => (metricsTab === 'backtest' && showBacktestMarkers ? backtestResult.markers : []),
    [metricsTab, showBacktestMarkers, backtestResult.markers],
  );

  const handleHighlightTarget = useCallback((target: TutorialTarget | null) => {
    setGlossaryTarget(target);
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
            className={`btn-tutorial ${tutorialOpen ? 'is-active' : ''}`}
            onClick={handleToggleTutorial}
            aria-pressed={tutorialOpen}
            aria-label="Modo tutorial"
          >
            <GraduationCap size={15} aria-hidden="true" />
            <span>
              <span className="btn-tutorial-prefix">Modo </span>tutorial
            </span>
          </button>

          <button
            type="button"
            className="btn-secondary theme-toggle-btn"
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            aria-label={theme === 'light' ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'}
            title={theme === 'light' ? 'Tema oscuro' : 'Tema claro'}
          >
            {theme === 'light' ? (
              <Moon size={14} aria-hidden="true" />
            ) : (
              <Sun size={14} aria-hidden="true" />
            )}
          </button>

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
          <section
            className="asset-header"
            data-tutorial-target="asset-header"
            aria-label="Cotización seleccionada"
          >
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
                    {IS_STATIC_MODE ? 'Snapshot ' : 'Actualizado '}
                    {new Intl.DateTimeFormat('es-ES', {
                      day: IS_STATIC_MODE ? '2-digit' : undefined,
                      month: IS_STATIC_MODE ? 'short' : undefined,
                      hour: '2-digit',
                      minute: '2-digit',
                      second: IS_STATIC_MODE ? undefined : '2-digit',
                    }).format(new Date(displayedQuote.updatedAt))}
                  </span>
                ) : null}
                {IS_STATIC_MODE ? (
                  <span
                    className="static-badge"
                    title="Publicado en GitHub Pages con snapshot actualizado automáticamente"
                  >
                    Modo estático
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

          <div className="chart-toolbar" data-tutorial-target="toolbar">
            <div className="toolbar-left">
              <div className="segmented" role="group" aria-label="Rango temporal">
                {RANGES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`seg-btn ${range === item.value ? 'is-active' : ''}`}
                    onClick={() => handleSelectRange(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="toolbar-interval-wrap">
                <span className="toolbar-label">Velas</span>
                <div className="segmented" role="group" aria-label="Temporalidad de cada vela">
                  {INTERVALS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      title={item.title}
                      className={`seg-btn ${interval === item.value ? 'is-active' : ''}`}
                      onClick={() => handleSelectInterval(item.value)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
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

              <div className="overlay-toggles" role="group" aria-label="Indicadores sobre el gráfico">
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
                <button
                  type="button"
                  className={`chip-toggle ${showBollinger ? 'is-on-bollinger' : ''}`}
                  onClick={() => setShowBollinger((v) => !v)}
                  title="Bandas de Bollinger (±2 desviaciones)"
                >
                  Bollinger
                </button>
                <button
                  type="button"
                  className={`chip-toggle ${showVolCone ? 'is-on-cone' : ''}`}
                  onClick={() => setShowVolCone((v) => !v)}
                  title="Cono de rango esperado por volatilidad"
                >
                  Cono vol.
                </button>
                <button
                  type="button"
                  className={`chip-toggle ${showSupportResistance ? 'is-on-sr' : ''}`}
                  onClick={() => setShowSupportResistance((v) => !v)}
                  title="Soporte y resistencia de las últimas 60 velas"
                >
                  Sop./Res.
                </button>
              </div>

              <label className="compare-wrap">
                <span className="toolbar-label">Comparar</span>
                <select
                  className="compare-select"
                  value={compareSymbol}
                  onChange={(e) => setCompareSymbol(e.target.value)}
                  aria-label="Comparar activo en porcentaje"
                >
                  <option value="">Ninguno</option>
                  {watchlist
                    .filter((sym) => sym !== selectedSymbol)
                    .map((sym) => (
                      <option key={sym} value={sym}>
                        {sym}
                      </option>
                    ))}
                </select>
              </label>
            </div>
          </div>

          <div data-tutorial-target="chart">
            <PriceChart
              baseSymbol={selectedSymbol}
              candles={candles}
              compareSymbol={compareSymbol || null}
              compareCandles={compareHistory?.candles ?? []}
              currency={displayedQuote?.currency ?? history?.currency ?? 'USD'}
              range={range}
              interval={history?.interval}
              mode={chartMode}
              theme={theme}
              showSma20={showSma20}
              showSma50={showSma50}
              showBollinger={showBollinger}
              showVolCone={showVolCone}
              showSupportResistance={showSupportResistance}
              tradeMarkers={activeTradeMarkers}
              loading={detailLoading}
            />
          </div>

          <MetricsPanel
            quote={displayedQuote}
            candles={candles}
            range={range}
            interval={history?.interval}
            tab={metricsTab}
            onTabChange={setMetricsTab}
            showBollinger={showBollinger}
            onToggleBollinger={() => setShowBollinger((v) => !v)}
            showVolCone={showVolCone}
            onToggleVolCone={() => setShowVolCone((v) => !v)}
            showSupportResistance={showSupportResistance}
            onToggleSupportResistance={() => setShowSupportResistance((v) => !v)}
            backtestStrategy={backtestStrategy}
            onBacktestStrategyChange={setBacktestStrategy}
            backtestResult={backtestResult}
            showBacktestMarkers={showBacktestMarkers}
            onToggleBacktestMarkers={() => setShowBacktestMarkers((v) => !v)}
            tutorialMode={tutorialOpen}
            highlightedTarget={activeTutorialTarget}
            onInspectTerm={handleInspectTerm}
          />

          <footer className="app-disclaimer">
            Herramienta exclusivamente educativa para aprender términos y gráficos de bolsa. No es
            una aplicación para hacer trading ni constituye asesoramiento financiero.
          </footer>
        </main>
      </div>

      {tutorialOpen ? (
        <Suspense fallback={null}>
          <TutorialPanel
            tab={tutorialTab}
            onTabChange={handleTutorialTabChange}
            stepIndex={tutorialStep}
            onStepChange={setTutorialStep}
            activeTarget={activeTutorialTarget}
            focusedTermId={focusedTermId}
            onFocusTerm={setFocusedTermId}
            onHighlightTarget={handleHighlightTarget}
            activeQuote={displayedQuote}
            candles={candles}
            onClose={() => setTutorialOpen(false)}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
