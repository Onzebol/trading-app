import { X } from 'lucide-react';
import { memo } from 'react';
import type { QuoteSummary } from '../types';
import { formatPrice, formatSigned } from '../utils/format';

interface WatchlistProps {
  symbols: string[];
  quotesBySymbol: Map<string, QuoteSummary>;
  selectedSymbol: string;
  loading: boolean;
  onSelect: (symbol: string) => void;
  onRemove: (symbol: string) => void;
}

export const Watchlist = memo(function Watchlist({
  symbols,
  quotesBySymbol,
  selectedSymbol,
  loading,
  onSelect,
  onRemove,
}: WatchlistProps) {
  return (
    <aside
      className="watchlist-pane"
      data-tutorial-target="watchlist"
      aria-label="Lista de seguimiento"
    >
      <div className="watchlist-header">
        <h2 className="pane-title">Lista de seguimiento</h2>
        <span className="watchlist-count mono">{symbols.length}</span>
      </div>

      <ul className="watchlist-list">
        {symbols.map((symbol) => {
          const quote = quotesBySymbol.get(symbol);
          const isSelected = symbol === selectedSymbol;
          const isUp = (quote?.change ?? 0) >= 0;

          return (
            <li
              key={symbol}
              className={`watchlist-row ${isSelected ? 'is-selected' : ''}`}
            >
              <button
                type="button"
                className="watchlist-row-btn"
                onClick={() => onSelect(symbol)}
                aria-current={isSelected ? 'true' : undefined}
              >
                <div className="watchlist-identity">
                  <span className="mono watchlist-symbol">{symbol}</span>
                  <span className="watchlist-name">
                    {quote ? quote.name : loading ? 'Cargando...' : 'Sin datos'}
                  </span>
                </div>
                <div className="watchlist-numbers">
                  <span className="mono watchlist-price">
                    {quote ? formatPrice(quote.price, quote.currency) : '—'}
                  </span>
                  {quote ? (
                    <span className={`mono watchlist-delta ${isUp ? 'is-up' : 'is-down'}`}>
                      {formatSigned(quote.changePercent, '%')}
                    </span>
                  ) : (
                    <span className="mono watchlist-delta">—</span>
                  )}
                </div>
              </button>

              {symbols.length > 1 ? (
                <button
                  type="button"
                  className="watchlist-remove"
                  onClick={() => onRemove(symbol)}
                  title={`Quitar ${symbol} de la lista`}
                  aria-label={`Quitar ${symbol} de la lista`}
                >
                  <X size={13} />
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </aside>
  );
});
