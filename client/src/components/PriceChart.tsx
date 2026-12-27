import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CandlePoint, ChartMode, TimeRange } from '../types';
import {
  computeSMA,
  formatCandleDate,
  formatCompact,
  formatIntervalLabel,
  formatPrice,
  isIntradayInterval,
} from '../utils/format';

interface PriceChartProps {
  candles: CandlePoint[];
  currency: string;
  range: TimeRange;
  interval?: string;
  mode: ChartMode;
  showSma20: boolean;
  showSma50: boolean;
  loading: boolean;
}

const COLORS = {
  background: '#FFFFFF',
  text: '#475467',
  grid: '#F2F4F7',
  border: '#E4E7EC',
  bull: '#047857',
  bear: '#B91C1C',
  bullVol: 'rgba(4, 120, 87, 0.22)',
  bearVol: 'rgba(185, 28, 28, 0.22)',
  areaLine: '#1E40AF',
  areaTop: 'rgba(30, 64, 175, 0.16)',
  areaBottom: 'rgba(30, 64, 175, 0.01)',
  sma20: '#D97706',
  sma50: '#6D28D9',
};

export function PriceChart({
  candles,
  currency,
  range,
  interval,
  mode,
  showSma20,
  showSma50,
  loading,
}: PriceChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<'Candlestick'> | ISeriesApi<'Area'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const sma20SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const sma50SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);

  const [hoveredCandle, setHoveredCandle] = useState<CandlePoint | null>(null);

  const candleByTime = useMemo(() => {
    const map = new Map<number, CandlePoint>();
    for (const c of candles) {
      map.set(c.time, c);
    }
    return map;
  }, [candles]);

  const candleByTimeRef = useRef(candleByTime);
  candleByTimeRef.current = candleByTime;

  const sma20Data = useMemo(
    () => (showSma20 ? computeSMA(candles, 20) : []),
    [candles, showSma20],
  );
  const sma50Data = useMemo(
    () => (showSma50 ? computeSMA(candles, 50) : []),
    [candles, showSma50],
  );

  // Create chart instance once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: COLORS.background },
        textColor: COLORS.text,
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: COLORS.grid },
        horzLines: { color: COLORS.grid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#98A2B3', width: 1, style: 2 },
        horzLine: { color: '#98A2B3', width: 1, style: 2 },
      },
      rightPriceScale: {
        borderColor: COLORS.border,
        scaleMargins: { top: 0.08, bottom: 0.22 },
      },
      timeScale: {
        borderColor: COLORS.border,
        timeVisible: true,
        secondsVisible: false,
      },
      width: container.clientWidth,
      height: container.clientHeight || 420,
    });

    chartRef.current = chart;

    const handleCrosshair = (param: { time?: unknown }) => {
      if (typeof param.time === 'number') {
        setHoveredCandle(candleByTimeRef.current.get(param.time) ?? null);
      } else {
        setHoveredCandle(null);
      }
    };

    chart.subscribeCrosshairMove(handleCrosshair);

    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        chart.applyOptions({ width: rect.width, height: rect.height });
      }
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      chart.unsubscribeCrosshairMove(handleCrosshair);
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      volumeSeriesRef.current = null;
      sma20SeriesRef.current = null;
      sma50SeriesRef.current = null;
    };
  }, []);

  // Update series when data, mode, or overlays change
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    // Clean previous series cleanly
    if (mainSeriesRef.current) {
      chart.removeSeries(mainSeriesRef.current);
      mainSeriesRef.current = null;
    }
    if (volumeSeriesRef.current) {
      chart.removeSeries(volumeSeriesRef.current);
      volumeSeriesRef.current = null;
    }
    if (sma20SeriesRef.current) {
      chart.removeSeries(sma20SeriesRef.current);
      sma20SeriesRef.current = null;
    }
    if (sma50SeriesRef.current) {
      chart.removeSeries(sma50SeriesRef.current);
      sma50SeriesRef.current = null;
    }

    const isIntraday = isIntradayInterval(interval, range);
    chart.applyOptions({
      timeScale: {
        timeVisible: isIntraday,
        secondsVisible: false,
      },
    });

    if (candles.length === 0) return;

    if (mode === 'candles') {
      const series = chart.addSeries(CandlestickSeries, {
        upColor: COLORS.bull,
        downColor: COLORS.bear,
        borderVisible: false,
        wickUpColor: COLORS.bull,
        wickDownColor: COLORS.bear,
      });
      series.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        })),
      );
      mainSeriesRef.current = series;
    } else {
      const series = chart.addSeries(AreaSeries, {
        lineColor: COLORS.areaLine,
        topColor: COLORS.areaTop,
        bottomColor: COLORS.areaBottom,
        lineWidth: 2,
      });
      series.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.close,
        })),
      );
      mainSeriesRef.current = series;
    }

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });
    volumeSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color: c.close >= c.open ? COLORS.bullVol : COLORS.bearVol,
      })),
    );
    volumeSeriesRef.current = volumeSeries;

    if (showSma20 && sma20Data.length > 0) {
      const sma20 = chart.addSeries(LineSeries, {
        color: COLORS.sma20,
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      sma20.setData(
        sma20Data.map((p) => ({
          time: p.time as UTCTimestamp,
          value: p.value,
        })),
      );
      sma20SeriesRef.current = sma20;
    }

    if (showSma50 && sma50Data.length > 0) {
      const sma50 = chart.addSeries(LineSeries, {
        color: COLORS.sma50,
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      sma50.setData(
        sma50Data.map((p) => ({
          time: p.time as UTCTimestamp,
          value: p.value,
        })),
      );
      sma50SeriesRef.current = sma50;
    }

    chart.timeScale().fitContent();
  }, [candles, mode, range, interval, showSma20, showSma50, sma20Data, sma50Data]);

  const activeBar = hoveredCandle ?? (candles.length > 0 ? candles[candles.length - 1] : null);
  const barUp = activeBar ? activeBar.close >= activeBar.open : true;

  return (
    <div className="chart-stage">
      <div className="ohlc-strip" aria-live="polite">
        {activeBar ? (
          <>
            {interval ? (
              <span className="ohlc-interval-badge mono" title="Duración de cada vela">
                Vela {formatIntervalLabel(interval)}
              </span>
            ) : null}
            <span className="ohlc-date">{formatCandleDate(activeBar.time, range, interval)}</span>
            <span className="ohlc-item">
              <span className="ohlc-label">Ap</span>
              <span className="mono">{formatPrice(activeBar.open, currency)}</span>
            </span>
            <span className="ohlc-item">
              <span className="ohlc-label">Máx</span>
              <span className="mono">{formatPrice(activeBar.high, currency)}</span>
            </span>
            <span className="ohlc-item">
              <span className="ohlc-label">Mín</span>
              <span className="mono">{formatPrice(activeBar.low, currency)}</span>
            </span>
            <span className="ohlc-item">
              <span className="ohlc-label">Cierre</span>
              <span className={`mono ${barUp ? 'is-up' : 'is-down'}`}>
                {formatPrice(activeBar.close, currency)}
              </span>
            </span>
            <span className="ohlc-item">
              <span className="ohlc-label">Vol</span>
              <span className="mono">{formatCompact(activeBar.volume)}</span>
            </span>
          </>
        ) : (
          <span className="ohlc-date">
            {loading ? 'Descargando velas históricas...' : 'Sin velas disponibles para este rango'}
          </span>
        )}
      </div>

      <div className="chart-canvas-wrap">
        <div ref={containerRef} className="chart-canvas" />
        {loading ? (
          <div className="chart-overlay" role="status">
            Cargando datos históricos...
          </div>
        ) : null}
      </div>
    </div>
  );
}
