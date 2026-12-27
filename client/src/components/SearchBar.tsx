import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fetchSearch } from '../api';
import type { SearchHit } from '../types';

interface SearchBarProps {
  onSelectSymbol: (symbol: string) => void;
}

const QUOTE_TYPE_LABELS: Record<string, string> = {
  EQUITY: 'Acción',
  ETF: 'ETF',
  INDEX: 'Índice',
  CRYPTOCURRENCY: 'Cripto',
  MUTUALFUND: 'Fondo',
};

export function SearchBar({ onSelectSymbol }: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchHit[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const data = await fetchSearch(trimmed, controller.signal);
        setResults(data.results);
        setActiveIndex(0);
        setIsOpen(true);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setResults([]);
        }
      } finally {
        setLoading(false);
      }
    }, 240);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const choose = (symbol: string) => {
    onSelectSymbol(symbol);
    setQuery('');
    setResults([]);
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && e.key === 'Enter' && query.trim()) {
      choose(query.trim().toUpperCase());
      return;
    }
    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length ? (prev - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results[activeIndex]) {
        choose(results[activeIndex].symbol);
      } else if (query.trim()) {
        choose(query.trim().toUpperCase());
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div className="search-wrap" data-tutorial-target="search" ref={containerRef}>
      <div className="search-box">
        <Search size={15} className="search-icon" aria-hidden="true" />
        <input
          type="text"
          className="search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (results.length > 0) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Buscar símbolo o empresa (ej. AAPL, ITX.MC, ^IBEX)..."
          aria-label="Buscar símbolo bursátil o empresa"
          aria-expanded={isOpen}
          aria-autocomplete="list"
        />
        {query ? (
          <button
            type="button"
            className="search-clear"
            onClick={() => {
              setQuery('');
              setResults([]);
              setIsOpen(false);
            }}
            aria-label="Limpiar búsqueda"
          >
            <X size={14} />
          </button>
        ) : null}
      </div>

      {isOpen ? (
        <div className="search-dropdown" role="listbox">
          {loading ? (
            <div className="search-empty">Buscando en mercados globales...</div>
          ) : results.length === 0 ? (
            <div className="search-empty">
              Sin resultados para «{query}». Pulsa Intro para probar el símbolo directamente.
            </div>
          ) : (
            results.map((hit, idx) => (
              <button
                key={hit.symbol}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                className={`search-item ${idx === activeIndex ? 'is-active' : ''}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => choose(hit.symbol)}
              >
                <span className="search-item-main">
                  <span className="mono search-item-symbol">{hit.symbol}</span>
                  <span className="search-item-name">{hit.name}</span>
                </span>
                <span className="search-item-meta">
                  {QUOTE_TYPE_LABELS[hit.quoteType] ?? hit.quoteType}
                  {hit.exchange ? ` (${hit.exchange})` : ''}
                </span>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
