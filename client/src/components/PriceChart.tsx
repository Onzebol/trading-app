import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CandlePoint, ChartMode, TimeRange } from '../types';
import {
  computeBollingerBands,
  computeComparisonSeries,
  computeSupportResistance,
  computeVolatilityCone,
  type TradeMarker,
} from '../utils/analysis';
import {
  computeSMA,
  formatCandleDate,
  formatCompact,
  formatIntervalLabel,
  formatPrice,
  formatSigned,
  isIntradayInterval,
} from '../utils/format';

interface PriceChartProps {
  baseSymbol: string;
  candles: CandlePoint[];
  compareSymbol?: string | null;
  compareCandles?: CandlePoint[];
  currency: string;
  range: TimeRange;
  interval?: string;
  mode: ChartMode;
  theme: 'light' | 'dark';
  showSma20: boolean;
  showSma50: boolean;
  showBollinger: boolean;
  showVolCone: boolean;
  showSupportResistance: boolean;
  tradeMarkers?: TradeMarker[];
  loading: boolean;
}

const PALETTES = {
  light: {
    background: '#FFFFFF',
    text: '#475467',
    grid: '#F2F4F7',
    border: '#E4E7EC',
    crosshair: '#98A2B3',
    bull: '#047857',
    bear: '#B91C1C',
    bullVol: 'rgba(4, 120, 87, 0.22)',
    bearVol: 'rgba(185, 28, 28, 0.22)',
    areaLine: '#1E40AF',
    areaTop: 'rgba(30, 64, 175, 0.16)',
    areaBottom: 'rgba(30, 64, 175, 0.01)',
    compareLine: '#D97706',
    sma20: '#D97706',
    sma50: '#6D28D9',
    bollinger: '#0284C7',
    cone68: '#0F766E',
    cone95: '#94A3B8',
    support: '#059669',
    resistance: '#DC2626',
  },
  dark: {
    background: '#131C2E',
    text: '#94A3B8',
    grid: '#1E293B',
    border: '#253349',
    crosshair: '#64748B',
    bull: '#34D399',
    bear: '#F87171',
    bullVol: 'rgba(52, 211, 153, 0.24)',
    bearVol: 'rgba(248, 113, 113, 0.24)',
    areaLine: '#60A5FA',
    areaTop: 'rgba(96, 165, 250, 0.2)',
    areaBottom: 'rgba(96, 165, 250, 0.01)',
    compareLine: '#FBBF24',
    sma20: '#FBBF24',
    sma50: '#A78BFA',
    bollinger: '#38BDF8',
    cone68: '#2DD4BF',
    cone95: '#64748B',
    support: '#34D399',
    resistance: '#F87171',
  },
};

export function PriceChart({
  baseSymbol,
  candles,
  compareSymbol = null,
  compareCandles = [],
  currency,
  range,
  interval,
  mode,
  theme,
  showSma20,
  showSma50,
  showBollinger,
  showVolCone,
  showSupportResistance,
  tradeMarkers = [],
  loading,
}: PriceChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<
    ISeriesApi<'Candlestick'> | ISeriesApi<'Area'> | ISeriesApi<'Line'> | null
  >(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const overlaySeriesRef = useRef<Array<ISeriesApi<'Line'>>>([]);

  const [hoveredTime, setHoveredTime] = useState<number | null>(null);

  const colors = PALETTES[theme];

  const candleByTime = useMemo(() => {
    const map = new Map<number, CandlePoint>();
    for (const c of candles) map.set(c.time, c);
    return map;
  }, [candles]);

  const sma20Data = useMemo(
    () => (showSma20 ? computeSMA(candles, 20) : []),
    [candles, showSma20],
  );
  const sma50Data = useMemo(
    () => (showSma50 ? computeSMA(candles, 50) : []),
    [candles, showSma50],
  );
  const bollingerData = useMemo(
    () => (showBollinger ? computeBollingerBands(candles, 20, 2) : []),
    [candles, showBollinger],
  );
  const volConeData = useMemo(
    () => (showVolCone ? computeVolatilityCone(candles, 10) : null),
    [candles, showVolCone],
  );
  const srLevels = useMemo(
    () => (showSupportResistance ? computeSupportResistance(candles, 60) : null),
    [candles, showSupportResistance],
  );

  const comparison = useMemo(() => {
    if (!compareSymbol || compareCandles.length === 0) return null;
    return computeComparisonSeries(candles, compareCandles);
  }, [compareSymbol, candles, compareCandles]);

  const isCompareMode = Boolean(compareSymbol && comparison);

  const sma20ByTime = useMemo(() => {
    const m = new Map<number, number>();
    for (const p of sma20Data) m.set(p.time, p.value);
    return m;
  }, [sma20Data]);

  const sma50ByTime = useMemo(() => {
    const m = new Map<number, number>();
    for (const p of sma50Data) m.set(p.time, p.value);
    return m;
  }, [sma50Data]);

  const bbByTime = useMemo(() => {
    const m = new Map<number, { upper: number; lower: number }>();
    for (const b of bollingerData) m.set(b.time, { upper: b.upper, lower: b.lower });
    return m;
  }, [bollingerData]);

  // Create chart instance once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialColors = PALETTES[theme];
    const chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: initialColors.background },
        textColor: initialColors.text,
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: initialColors.grid },
        horzLines: { color: initialColors.grid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: initialColors.crosshair, width: 1, style: 2 },
        horzLine: { color: initialColors.crosshair, width: 1, style: 2 },
      },
      rightPriceScale: {
        borderColor: initialColors.border,
        scaleMargins: { top: 0.08, bottom: 0.22 },
      },
      timeScale: {
        borderColor: initialColors.border,
        timeVisible: true,
        secondsVisible: false,
      },
      width: container.clientWidth,
      height: container.clientHeight || 420,
    });

    chartRef.current = chart;

    const handleCrosshair = (param: { time?: unknown }) => {
      if (typeof param.time === 'number') {
        setHoveredTime(param.time);
      } else {
        setHoveredTime(null);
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
      markersPluginRef.current = null;
      volumeSeriesRef.current = null;
      overlaySeriesRef.current = [];
    };
  }, []);

  // Sync theme colors without recreating chart instance
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: colors.background },
        textColor: colors.text,
      },
      grid: {
        vertLines: { color: colors.grid },
        horzLines: { color: colors.grid },
      },
      crosshair: {
        vertLine: { color: colors.crosshair },
        horzLine: { color: colors.crosshair },
      },
      rightPriceScale: { borderColor: colors.border },
      timeScale: { borderColor: colors.border },
    });
  }, [colors]);

  // Update series when data, mode, theme, comparison, overlays, or markers change
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    if (markersPluginRef.current) {
      markersPluginRef.current.detach();
      markersPluginRef.current = null;
    }
    if (mainSeriesRef.current) {
      chart.removeSeries(mainSeriesRef.current);
      mainSeriesRef.current = null;
    }
    if (volumeSeriesRef.current) {
      chart.removeSeries(volumeSeriesRef.current);
      volumeSeriesRef.current = null;
    }
    for (const overlay of overlaySeriesRef.current) {
      chart.removeSeries(overlay);
    }
    overlaySeriesRef.current = [];

    const isIntraday = isIntradayInterval(interval, range);
    chart.applyOptions({
      timeScale: {
        timeVisible: isIntraday,
        secondsVisible: false,
      },
      rightPriceScale: {
        scaleMargins: isCompareMode
          ? { top: 0.1, bottom: 0.1 }
          : { top: 0.08, bottom: 0.22 },
      },
    });

    if (candles.length === 0) return;

    if (isCompareMode && comparison) {
      const pctFormatter = (val: number) => `${val >= 0 ? '+' : ''}${val.toFixed(1)}%`;

      const baseLine = chart.addSeries(LineSeries, {
        color: colors.areaLine,
        lineWidth: 2,
        priceFormat: { type: 'custom', formatter: pctFormatter },
      });
      baseLine.setData(
        comparison.basePct.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })),
      );
      mainSeriesRef.current = baseLine;

      const compLine = chart.addSeries(LineSeries, {
        color: colors.compareLine,
        lineWidth: 2,
        priceFormat: { type: 'custom', formatter: pctFormatter },
      });
      compLine.setData(
        comparison.comparePct.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })),
      );
      overlaySeriesRef.current.push(compLine);

      // Zero baseline reference
      const zeroLine = chart.addSeries(LineSeries, {
        color: colors.crosshair,
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      zeroLine.setData([
        { time: comparison.basePct[0].time as UTCTimestamp, value: 0 },
        {
          time: comparison.basePct[comparison.basePct.length - 1].time as UTCTimestamp,
          value: 0,
        },
      ]);
      overlaySeriesRef.current.push(zeroLine);

      chart.timeScale().fitContent();
      return;
    }

    if (mode === 'candles') {
      const series = chart.addSeries(CandlestickSeries, {
        upColor: colors.bull,
        downColor: colors.bear,
        borderVisible: false,
        wickUpColor: colors.bull,
        wickDownColor: colors.bear,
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
        lineColor: colors.areaLine,
        topColor: colors.areaTop,
        bottomColor: colors.areaBottom,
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

    if (tradeMarkers.length > 0 && mainSeriesRef.current) {
      const formattedMarkers: SeriesMarker<Time>[] = tradeMarkers
        .filter((m) => candleByTime.has(m.time))
        .map((m) => ({
          time: m.time as UTCTimestamp,
          position: m.type === 'buy' ? 'belowBar' : 'aboveBar',
          color: m.type === 'buy' ? colors.bull : colors.bear,
          shape: m.type === 'buy' ? 'arrowUp' : 'arrowDown',
          text: m.type === 'buy' ? 'C' : 'V',
        }));

      if (formattedMarkers.length > 0) {
        markersPluginRef.current = createSeriesMarkers(mainSeriesRef.current, formattedMarkers);
      }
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
        color: c.close >= c.open ? colors.bullVol : colors.bearVol,
      })),
    );
    volumeSeriesRef.current = volumeSeries;

    const addLineOverlay = (
      data: Array<{ time: number; value: number }>,
      options: Parameters<IChartApi['addSeries']>[1],
    ) => {
      if (data.length === 0) return;
      const line = chart.addSeries(LineSeries, {
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
        ...(options as Record<string, unknown>),
      });
      line.setData(
        data.map((p) => ({
          time: p.time as UTCTimestamp,
          value: p.value,
        })),
      );
      overlaySeriesRef.current.push(line);
    };

    if (showSma20 && sma20Data.length > 0) {
      addLineOverlay(sma20Data, { color: colors.sma20, lineWidth: 2 });
    }

    if (showSma50 && sma50Data.length > 0) {
      addLineOverlay(sma50Data, { color: colors.sma50, lineWidth: 2 });
    }

    if (showBollinger && bollingerData.length > 0) {
      addLineOverlay(
        bollingerData.map((b) => ({ time: b.time, value: b.upper })),
        { color: colors.bollinger, lineWidth: 1, lineStyle: LineStyle.Dashed },
      );
      addLineOverlay(
        bollingerData.map((b) => ({ time: b.time, value: b.lower })),
        { color: colors.bollinger, lineWidth: 1, lineStyle: LineStyle.Dashed },
      );
    }

    if (showSupportResistance && srLevels) {
      addLineOverlay(
        [
          { time: srLevels.startTime, value: srLevels.resistance },
          { time: srLevels.endTime, value: srLevels.resistance },
        ],
        { color: colors.resistance, lineWidth: 1, lineStyle: LineStyle.LargeDashed },
      );
      addLineOverlay(
        [
          { time: srLevels.startTime, value: srLevels.support },
          { time: srLevels.endTime, value: srLevels.support },
        ],
        { color: colors.support, lineWidth: 1, lineStyle: LineStyle.LargeDashed },
      );
    }

    if (showVolCone && volConeData && volConeData.points.length > 1) {
      addLineOverlay(
        volConeData.points.map((p) => ({ time: p.time, value: p.upper68 })),
        { color: colors.cone68, lineWidth: 2, lineStyle: LineStyle.Dashed },
      );
      addLineOverlay(
        volConeData.points.map((p) => ({ time: p.time, value: p.lower68 })),
        { color: colors.cone68, lineWidth: 2, lineStyle: LineStyle.Dashed },
      );
      addLineOverlay(
        volConeData.points.map((p) => ({ time: p.time, value: p.upper95 })),
        { color: colors.cone95, lineWidth: 1, lineStyle: LineStyle.Dotted },
      );
      addLineOverlay(
        volConeData.points.map((p) => ({ time: p.time, value: p.lower95 })),
        { color: colors.cone95, lineWidth: 1, lineStyle: LineStyle.Dotted },
      );
    }

    chart.timeScale().fitContent();
  }, [
    candles,
    candleByTime,
    isCompareMode,
    comparison,
    mode,
    range,
    interval,
    colors,
    showSma20,
    showSma50,
    showBollinger,
    showVolCone,
    showSupportResistance,
    sma20Data,
    sma50Data,
    bollingerData,
    volConeData,
    srLevels,
    tradeMarkers,
  ]);

  const activeBar =
    (hoveredTime != null ? candleByTime.get(hoveredTime) : null) ??
    (candles.length > 0 ? candles[candles.length - 1] : null);
  const barUp = activeBar ? activeBar.close >= activeBar.open : true;

  const activeSma20 = activeBar ? sma20ByTime.get(activeBar.time) : undefined;
  const activeSma50 = activeBar ? sma50ByTime.get(activeBar.time) : undefined;
  const activeBb = activeBar ? bbByTime.get(activeBar.time) : undefined;

  return (
    <div className="chart-stage">
      <div className="ohlc-strip" aria-live="polite">
        {isCompareMode && comparison && compareSymbol ? (
          <>
            <span className="ohlc-interval-badge mono">Comparativa (%)</span>
            <span className="ohlc-item">
              <span className="legend-dot is-base" aria-hidden="true" />
              <span className="mono">{baseSymbol}</span>
              <span className={`mono ${comparison.baseReturnPct >= 0 ? 'is-up' : 'is-down'}`}>
                {formatSigned(comparison.baseReturnPct, ' %')}
              </span>
            </span>
            <span className="ohlc-item">
              <span className="legend-dot is-compare" aria-hidden="true" />
              <span className="mono">{compareSymbol}</span>
              <span className={`mono ${comparison.compareReturnPct >= 0 ? 'is-up' : 'is-down'}`}>
                {formatSigned(comparison.compareReturnPct, ' %')}
              </span>
            </span>
            <span className="ohlc-item">
              <span className="ohlc-label">Diferencia</span>
              <span className={`mono ${comparison.relativeDiffPct >= 0 ? 'is-up' : 'is-down'}`}>
                {formatSigned(comparison.relativeDiffPct, ' pts')}
              </span>
            </span>
            {comparison.correlation != null ? (
              <span className="ohlc-item">
                <span className="ohlc-label">Correlación</span>
                <span className="mono">{formatPrice(comparison.correlation)}</span>
              </span>
            ) : null}
          </>
        ) : activeBar ? (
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
            {activeSma20 != null ? (
              <span className="ohlc-item ohlc-ind-sma20">
                <span className="ohlc-label">SMA20</span>
                <span className="mono">{formatPrice(activeSma20, currency)}</span>
              </span>
            ) : null}
            {activeSma50 != null ? (
              <span className="ohlc-item ohlc-ind-sma50">
                <span className="ohlc-label">SMA50</span>
                <span className="mono">{formatPrice(activeSma50, currency)}</span>
              </span>
            ) : null}
            {activeBb ? (
              <span className="ohlc-item ohlc-ind-bb">
                <span className="ohlc-label">BB</span>
                <span className="mono">
                  {formatPrice(activeBb.lower, currency)}–{formatPrice(activeBb.upper, currency)}
                </span>
              </span>
            ) : null}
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
