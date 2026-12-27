import { Download } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import type { CandlePoint, QuoteSummary, TimeRange } from '../types';
import {
  exportCandlesToCsv,
  formatCandleDate,
  formatCompact,
  formatPrice,
} from '../utils/format';

interface MetricsPanelProps {
  quote: QuoteSummary | null;
  candles: CandlePoint[];
  range: TimeRange;
}

export const MetricsPanel = memo(function MetricsPanel({
  quote,
  candles,
  range,
}: MetricsPanelProps) {
  const [tab, setTab] = useState<'summary' | 'history'>('summary');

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

  return (
    <section className="lower-pane" aria-label="Detalle y tabla histórica">
      <div className="lower-tabs">
        <div className="tab-group" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'summary'}
            className={`tab-btn ${tab === 'summary' ? 'is-active' : ''}`}
            onClick={() => setTab('summary')}
          >
            Resumen de sesión
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'history'}
            className={`tab-btn ${tab === 'history' ? 'is-active' : ''}`}
            onClick={() => setTab('history')}
          >
            Histórico de velas ({candles.length})
          </button>
        </div>

        {candles.length > 0 && quote ? (
          <button
            type="button"
            className="btn-secondary"
            onClick={() => exportCandlesToCsv(quote.symbol, range, candles)}
          >
            <Download size={14} aria-hidden="true" />
            <span>Descargar CSV</span>
          </button>
        ) : null}
      </div>

      {tab === 'summary' ? (
        <div className="metrics-grid">
          <div className="metric-cell">
            <span className="metric-label">Apertura</span>
            <span className="mono metric-value">{formatPrice(quote?.open, currency)}</span>
          </div>
          <div className="metric-cell">
            <span className="metric-label">Cierre anterior</span>
            <span className="mono metric-value">
              {formatPrice(quote?.previousClose, currency)}
            </span>
          </div>
          <div className="metric-cell">
            <span className="metric-label">Rango diario</span>
            <span className="mono metric-value">
              {quote?.dayLow != null && quote?.dayHigh != null
                ? `${formatPrice(quote.dayLow, currency)} – ${formatPrice(quote.dayHigh, currency)}`
                : '—'}
            </span>
          </div>
          <div className="metric-cell">
            <span className="metric-label">Volumen</span>
            <span className="mono metric-value">{formatCompact(quote?.volume)}</span>
          </div>
          <div className="metric-cell">
            <span className="metric-label">Volumen medio</span>
            <span className="mono metric-value">{formatCompact(quote?.avgVolume)}</span>
          </div>
          <div className="metric-cell">
            <span className="metric-label">Capitalización</span>
            <span className="mono metric-value">{formatCompact(quote?.marketCap)}</span>
          </div>
          <div className="metric-cell">
            <span className="metric-label">PER (12m)</span>
            <span className="mono metric-value">
              {quote?.trailingPE != null ? formatPrice(quote.trailingPE) : '—'}
            </span>
          </div>
          <div className="metric-cell">
            <span className="metric-label">Rentabilidad dividendo</span>
            <span className="mono metric-value">
              {quote?.dividendYield != null
                ? `${formatPrice(quote.dividendYield * 100)}%`
                : '—'}
            </span>
          </div>

          {week52Position != null && quote ? (
            <div className="metric-cell metric-cell-wide">
              <div className="range52-header">
                <span className="metric-label">Rango 52 semanas</span>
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
                      <td>{formatCandleDate(bar.time, range)}</td>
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
