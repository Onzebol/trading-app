import { Download, HelpCircle } from 'lucide-react';
import { Suspense, lazy, memo, useMemo } from 'react';
import type { TutorialTarget } from '../data/tutorialContent';
import type { CandlePoint, QuoteSummary, TimeRange } from '../types';
import type { BacktestResult, BacktestStrategyId } from '../utils/analysis';
import {
  exportCandlesToCsv,
  formatCandleDate,
  formatCompact,
  formatPrice,
} from '../utils/format';

const TechnicalPanel = lazy(() =>
  import('./AnalysisPanels').then((m) => ({ default: m.TechnicalPanel })),
);
const BacktestPanel = lazy(() =>
  import('./AnalysisPanels').then((m) => ({ default: m.BacktestPanel })),
);
const PredictionLabPanel = lazy(() =>
  import('./AnalysisPanels').then((m) => ({ default: m.PredictionLabPanel })),
);

export type MetricsTab = 'summary' | 'technical' | 'backtest' | 'prediction' | 'history';

interface MetricsPanelProps {
  quote: QuoteSummary | null;
  candles: CandlePoint[];
  range: TimeRange;
  interval?: string;
  tab: MetricsTab;
  onTabChange: (tab: MetricsTab) => void;
  showBollinger: boolean;
  onToggleBollinger: () => void;
  showVolCone: boolean;
  onToggleVolCone: () => void;
  showSupportResistance: boolean;
  onToggleSupportResistance: () => void;
  backtestStrategy: BacktestStrategyId;
  onBacktestStrategyChange: (id: BacktestStrategyId) => void;
  backtestResult: BacktestResult;
  showBacktestMarkers: boolean;
  onToggleBacktestMarkers: () => void;
  tutorialMode?: boolean;
  highlightedTarget?: TutorialTarget | null;
  onInspectTerm?: (termId: string) => void;
}

interface MetricCellProps {
  label: string;
  value: string;
  termId: string;
  tutorialMode?: boolean;
  onInspectTerm?: (termId: string) => void;
}

function MetricCell({ label, value, termId, tutorialMode, onInspectTerm }: MetricCellProps) {
  if (tutorialMode && onInspectTerm) {
    return (
      <button
        type="button"
        className="metric-cell metric-cell-interactive"
        onClick={() => onInspectTerm(termId)}
        title={`Ver qué significa «${label}» en el glosario`}
      >
        <span className="metric-label-row">
          <span className="metric-label">{label}</span>
          <HelpCircle size={13} className="metric-help-icon" aria-hidden="true" />
        </span>
        <span className="mono metric-value">{value}</span>
      </button>
    );
  }

  return (
    <div className="metric-cell">
      <span className="metric-label">{label}</span>
      <span className="mono metric-value">{value}</span>
    </div>
  );
}

export const MetricsPanel = memo(function MetricsPanel({
  quote,
  candles,
  range,
  interval,
  tab,
  onTabChange,
  showBollinger,
  onToggleBollinger,
  showVolCone,
  onToggleVolCone,
  showSupportResistance,
  onToggleSupportResistance,
  backtestStrategy,
  onBacktestStrategyChange,
  backtestResult,
  showBacktestMarkers,
  onToggleBacktestMarkers,
  tutorialMode = false,
  highlightedTarget = null,
  onInspectTerm,
}: MetricsPanelProps) {

  const recentRows = useMemo(() => {
    return candles.slice(-30).reverse();
  }, [candles]);

  const week52Position = useMemo(() => {
    if (
      !quote ||
      quote.fiftyTwoWeekLow == null ||
      quote.fiftyTwoWeekHigh == null ||
      quote.fiftyTwoWeekHigh <= quote.fiftyTwoWeekLow
    ) {
      return null;
    }
    const ratio =
      (quote.price - quote.fiftyTwoWeekLow) /
      (quote.fiftyTwoWeekHigh - quote.fiftyTwoWeekLow);
    return Math.max(0, Math.min(100, ratio * 100));
  }, [quote]);

  const currency = quote?.currency ?? 'USD';

  const lowerTarget: TutorialTarget =
    highlightedTarget === 'technical' ||
    highlightedTarget === 'backtest' ||
    highlightedTarget === 'prediction' ||
    highlightedTarget === 'history'
      ? highlightedTarget
      : 'metrics';

  return (
    <section
      className="lower-pane"
      data-tutorial-target={lowerTarget}
      aria-label="Detalle, análisis técnico, simulador y tabla histórica"
    >
      <div className="lower-tabs">
        <div className="tab-group" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'summary'}
            className={`tab-btn ${tab === 'summary' ? 'is-active' : ''}`}
            onClick={() => onTabChange('summary')}
          >
            Resumen
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'technical'}
            className={`tab-btn ${tab === 'technical' ? 'is-active' : ''}`}
            onClick={() => onTabChange('technical')}
          >
            Análisis técnico
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'backtest'}
            className={`tab-btn ${tab === 'backtest' ? 'is-active' : ''}`}
            onClick={() => onTabChange('backtest')}
          >
            Backtesting
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'prediction'}
            className={`tab-btn ${tab === 'prediction' ? 'is-active' : ''}`}
            onClick={() => onTabChange('prediction')}
          >
            Lab. predicción
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'history'}
            className={`tab-btn ${tab === 'history' ? 'is-active' : ''}`}
            onClick={() => onTabChange('history')}
          >
            Histórico ({candles.length})
          </button>
        </div>

        {candles.length > 0 && quote ? (
          <button
            type="button"
            className="btn-secondary csv-btn"
            aria-label="Descargar CSV"
            title="Descargar CSV"
            onClick={() => exportCandlesToCsv(quote.symbol, range, candles, interval)}
          >
            <Download size={14} aria-hidden="true" />
            <span>CSV</span>
          </button>
        ) : null}
      </div>

      {tab === 'summary' ? (
        <div className="metrics-grid">
          <MetricCell
            label="Apertura"
            value={formatPrice(quote?.open, currency)}
            termId="apertura"
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />
          <MetricCell
            label="Cierre anterior"
            value={formatPrice(quote?.previousClose, currency)}
            termId="cierre-anterior"
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />
          <MetricCell
            label="Rango diario"
            value={
              quote?.dayLow != null && quote?.dayHigh != null
                ? `${formatPrice(quote.dayLow, currency)} – ${formatPrice(quote.dayHigh, currency)}`
                : '—'
            }
            termId="rango-diario"
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />
          <MetricCell
            label="Volumen"
            value={formatCompact(quote?.volume)}
            termId="volumen"
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />
          <MetricCell
            label="Volumen medio"
            value={formatCompact(quote?.avgVolume)}
            termId="volumen"
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />
          <MetricCell
            label="Capitalización"
            value={formatCompact(quote?.marketCap)}
            termId="capitalizacion"
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />
          <MetricCell
            label="PER (12m)"
            value={quote?.trailingPE != null ? formatPrice(quote.trailingPE) : '—'}
            termId="per"
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />
          <MetricCell
            label="Rentabilidad dividendo"
            value={
              quote?.dividendYield != null
                ? `${formatPrice(quote.dividendYield * 100)}%`
                : '—'
            }
            termId="dividendo"
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />

          {week52Position != null && quote ? (
            <div
              className={`metric-cell metric-cell-wide ${
                tutorialMode && onInspectTerm ? 'metric-cell-wide-interactive' : ''
              }`}
              onClick={tutorialMode && onInspectTerm ? () => onInspectTerm('rango-52') : undefined}
              role={tutorialMode && onInspectTerm ? 'button' : undefined}
              tabIndex={tutorialMode && onInspectTerm ? 0 : undefined}
              onKeyDown={
                tutorialMode && onInspectTerm
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onInspectTerm('rango-52');
                      }
                    }
                  : undefined
              }
            >
              <div className="range52-header">
                <span className="metric-label-row">
                  <span className="metric-label">Rango 52 semanas</span>
                  {tutorialMode ? (
                    <HelpCircle size={13} className="metric-help-icon" aria-hidden="true" />
                  ) : null}
                </span>
                <span className="mono range52-bounds">
                  {formatPrice(quote.fiftyTwoWeekLow, currency)} –{' '}
                  {formatPrice(quote.fiftyTwoWeekHigh, currency)} {currency}
                </span>
              </div>
              <div className="range52-track" aria-hidden="true">
                <div className="range52-fill" style={{ width: `${week52Position}%` }} />
                <div className="range52-marker" style={{ left: `${week52Position}%` }} />
              </div>
            </div>
          ) : null}
        </div>
      ) : tab === 'technical' ? (
        <Suspense fallback={<p className="empty-hint">Cargando análisis técnico...</p>}>
          <TechnicalPanel
            candles={candles}
            currency={currency}
            range={range}
            interval={interval}
            showBollinger={showBollinger}
            onToggleBollinger={onToggleBollinger}
            showVolCone={showVolCone}
            onToggleVolCone={onToggleVolCone}
            showSupportResistance={showSupportResistance}
            onToggleSupportResistance={onToggleSupportResistance}
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />
        </Suspense>
      ) : tab === 'backtest' ? (
        <Suspense fallback={<p className="empty-hint">Cargando simulador...</p>}>
          <BacktestPanel
            candles={candles}
            result={backtestResult}
            strategyId={backtestStrategy}
            onStrategyChange={onBacktestStrategyChange}
            showMarkers={showBacktestMarkers}
            onToggleMarkers={onToggleBacktestMarkers}
            currency={currency}
            range={range}
            interval={interval}
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />
        </Suspense>
      ) : tab === 'prediction' ? (
        <Suspense fallback={<p className="empty-hint">Cargando laboratorio...</p>}>
          <PredictionLabPanel
            candles={candles}
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />
        </Suspense>
      ) : (
        <div className="history-table-wrap">
          {recentRows.length === 0 ? (
            <p className="empty-hint">No hay velas históricas cargadas para este activo.</p>
          ) : (
            <table className="history-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th className="num">Apertura</th>
                  <th className="num">Máximo</th>
                  <th className="num">Mínimo</th>
                  <th className="num">Cierre</th>
                  <th className="num">Volumen</th>
                </tr>
              </thead>
              <tbody>
                {recentRows.map((bar) => {
                  const isUp = bar.close >= bar.open;
                  return (
                    <tr key={bar.time}>
                      <td>{formatCandleDate(bar.time, range, interval)}</td>
                      <td className="num mono">{formatPrice(bar.open, currency)}</td>
                      <td className="num mono">{formatPrice(bar.high, currency)}</td>
                      <td className="num mono">{formatPrice(bar.low, currency)}</td>
                      <td className={`num mono ${isUp ? 'is-up' : 'is-down'}`}>
                        {formatPrice(bar.close, currency)}
                      </td>
                      <td className="num mono">{formatCompact(bar.volume)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
});
