import { Activity, Eye, FlaskConical, HelpCircle, TrendingUp } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import type { CandlePoint, TimeRange } from '../types';
import {
  computeSupportResistance,
  computeVolatilityCone,
  runDcaSimulation,
  runPredictionLab,
  summarizeTechnicalContext,
  type BacktestResult,
  type BacktestStrategyId,
} from '../utils/analysis';
import { formatCandleDate, formatIntervalLabel, formatPrice, formatSigned } from '../utils/format';

interface HelpLabelProps {
  label: string;
  termId: string;
  tutorialMode?: boolean;
  onInspectTerm?: (termId: string) => void;
}

function HelpLabel({ label, termId, tutorialMode, onInspectTerm }: HelpLabelProps) {
  if (tutorialMode && onInspectTerm) {
    return (
      <button
        type="button"
        className="inline-help-btn"
        onClick={() => onInspectTerm(termId)}
        title={`Ver «${label}» en el glosario`}
      >
        <span>{label}</span>
        <HelpCircle size={13} className="metric-help-icon" aria-hidden="true" />
      </button>
    );
  }
  return <span className="metric-label">{label}</span>;
}

interface TechnicalPanelProps {
  candles: CandlePoint[];
  currency: string;
  range: TimeRange;
  interval?: string;
  showBollinger: boolean;
  onToggleBollinger: () => void;
  showVolCone: boolean;
  onToggleVolCone: () => void;
  showSupportResistance: boolean;
  onToggleSupportResistance: () => void;
  tutorialMode?: boolean;
  onInspectTerm?: (termId: string) => void;
}

export const TechnicalPanel = memo(function TechnicalPanel({
  candles,
  currency,
  range,
  interval,
  showBollinger,
  onToggleBollinger,
  showVolCone,
  onToggleVolCone,
  showSupportResistance,
  onToggleSupportResistance,
  tutorialMode,
  onInspectTerm,
}: TechnicalPanelProps) {
  const summary = useMemo(() => summarizeTechnicalContext(candles), [candles]);
  const cone = useMemo(() => computeVolatilityCone(candles, 10), [candles]);
  const sr = useMemo(() => computeSupportResistance(candles, 60), [candles]);

  if (!summary) {
    return (
      <p className="empty-hint">
        Se necesitan más velas para calcular el análisis técnico. Prueba un rango como 3M o 6M.
      </p>
    );
  }

  const rsiPos = summary.rsi != null ? Math.max(0, Math.min(100, summary.rsi)) : 50;

  return (
    <div className="analysis-panel">
      <div className="metrics-grid">
        <div className="metric-cell">
          <HelpLabel
            label="Tendencia (SMA 20/50)"
            termId="sma"
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />
          <span
            className={`metric-value ${
              summary.trendBias === 'bullish'
                ? 'is-up'
                : summary.trendBias === 'bearish'
                  ? 'is-down'
                  : ''
            }`}
          >
            {summary.trendLabel}
          </span>
          <span className="metric-sub">{summary.trendDetail}</span>
        </div>

        <div className="metric-cell">
          <HelpLabel
            label="RSI (14)"
            termId="rsi"
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />
          <span className="mono metric-value">
            {summary.rsi != null ? formatPrice(summary.rsi) : '—'}
          </span>
          {summary.rsi != null ? (
            <div className="rsi-bar" aria-hidden="true">
              <div className="rsi-zone-low" />
              <div className="rsi-zone-high" />
              <div className="rsi-dot" style={{ left: `${rsiPos}%` }} />
            </div>
          ) : null}
          <span className="metric-sub">{summary.rsiLabel}</span>
        </div>

        <div className="metric-cell">
          <HelpLabel
            label="Volatilidad ATR (14)"
            termId="volatilidad-atr"
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />
          <span className="mono metric-value">
            {summary.atr != null && summary.atrPct != null
              ? `${formatPrice(summary.atr, currency)} (${formatPrice(summary.atrPct)} %)`
              : '—'}
          </span>
          <span className="metric-sub">{summary.volatilityLabel} por vela</span>
        </div>

        <div className="metric-cell">
          <HelpLabel
            label="Bandas de Bollinger"
            termId="bollinger"
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />
          <span className="metric-value">{summary.bollingerLabel}</span>
          <div className="metric-sub-row">
            <span className="metric-sub">
              {summary.bollingerWidthPct != null
                ? `Amplitud ${formatPrice(summary.bollingerWidthPct)} %`
                : 'Canal ±2σ'}
            </span>
            <button
              type="button"
              className={`mini-toggle ${showBollinger ? 'is-active' : ''}`}
              onClick={onToggleBollinger}
            >
              <Eye size={12} aria-hidden="true" />
              <span>{showBollinger ? 'Ocultar' : 'Ver en gráfico'}</span>
            </button>
          </div>
        </div>
      </div>

      {cone ? (
        <div className="analysis-section">
          <div className="analysis-section-head">
            <div>
              <h3 className="analysis-heading">
                <Activity size={15} aria-hidden="true" />
                <HelpLabel
                  label={`Cono de volatilidad (próximas ${cone.horizonBars} velas${
                    interval ? ` de ${formatIntervalLabel(interval)}` : ''
                  })`}
                  termId="cono-volatilidad"
                  tutorialMode={tutorialMode}
                  onInspectTerm={onInspectTerm}
                />
              </h3>
              <p className="analysis-desc">
                No adivina si subirá o bajará: estima el rango de precios más probable según la
                volatilidad reciente (EWMA {formatPrice(cone.barSigmaPct)} % por vela).
              </p>
            </div>
            <button
              type="button"
              className={`btn-secondary ${showVolCone ? 'is-cone-on' : ''}`}
              onClick={onToggleVolCone}
            >
              <Eye size={14} aria-hidden="true" />
              <span>{showVolCone ? 'Ocultar cono' : 'Dibujar cono en gráfico'}</span>
            </button>
          </div>

          <div className="cone-grid">
            <div className="cone-card">
              <span className="cone-badge is-68">Rango probable 68 % (±1σ)</span>
              <span className="mono cone-range">
                {formatPrice(cone.lower68, currency)} – {formatPrice(cone.upper68, currency)}{' '}
                {currency}
              </span>
              <span className="metric-sub">
                Movimiento típico estimado: ±{formatPrice(cone.expectedMove68Pct)} %
              </span>
            </div>
            <div className="cone-card">
              <span className="cone-badge is-95">Rango amplio 95 % (±2σ)</span>
              <span className="mono cone-range">
                {formatPrice(cone.lower95, currency)} – {formatPrice(cone.upper95, currency)}{' '}
                {currency}
              </span>
              <span className="metric-sub">
                Escenario extremo estadístico: ±{formatPrice(cone.expectedMove95Pct)} %
              </span>
            </div>
          </div>
        </div>
      ) : null}

      {sr ? (
        <div className="analysis-section">
          <div className="analysis-section-head">
            <div>
              <h3 className="analysis-heading">
                <HelpLabel
                  label="Soporte y resistencia recientes (últimas 60 velas)"
                  termId="soporte-resistencia"
                  tutorialMode={tutorialMode}
                  onInspectTerm={onInspectTerm}
                />
              </h3>
              <p className="analysis-desc">
                El soporte marca el suelo reciente donde entraron compradores; la resistencia, el
                techo donde el precio encontró frenos.
              </p>
            </div>
            <button
              type="button"
              className={`btn-secondary ${showSupportResistance ? 'is-cone-on' : ''}`}
              onClick={onToggleSupportResistance}
            >
              <Eye size={14} aria-hidden="true" />
              <span>{showSupportResistance ? 'Ocultar líneas' : 'Marcar en gráfico'}</span>
            </button>
          </div>

          <div className="cone-grid">
            <div className="cone-card">
              <span className="cone-badge is-up">Soporte reciente (suelo)</span>
              <span className="mono cone-range">
                {formatPrice(sr.support, currency)} {currency}
              </span>
              <span className="metric-sub">
                A -{formatPrice(sr.distToSupportPct)} % del precio actual
              </span>
            </div>
            <div className="cone-card">
              <span className="cone-badge is-down">Resistencia reciente (techo)</span>
              <span className="mono cone-range">
                {formatPrice(sr.resistance, currency)} {currency}
              </span>
              <span className="metric-sub">
                A +{formatPrice(sr.distToResistancePct)} % del precio actual
              </span>
            </div>
          </div>
        </div>
      ) : null}

      <div className="analysis-section">
        <div className="analysis-section-head">
          <h3 className="analysis-heading">
            <TrendingUp size={15} aria-hidden="true" />
            <HelpLabel
              label="Patrones de velas recientes (últimas 5 velas)"
              termId="patrones-velas"
              tutorialMode={tutorialMode}
              onInspectTerm={onInspectTerm}
            />
          </h3>
        </div>

        {summary.patterns.length === 0 ? (
          <p className="analysis-desc">
            No se detecta ningún patrón clásico claro (Martillo, Envolvente, Doji o Estrella fugaz)
            en las últimas 5 velas.
          </p>
        ) : (
          <div className="pattern-list">
            {summary.patterns.map((p) => (
              <div key={p.id} className="pattern-item">
                <div className="pattern-head">
                  <span
                    className={`pattern-name ${
                      p.sentiment === 'bullish'
                        ? 'is-up'
                        : p.sentiment === 'bearish'
                          ? 'is-down'
                          : ''
                    }`}
                  >
                    {p.name}
                  </span>
                  <span className="mono pattern-date">
                    {formatCandleDate(p.time, range, interval)}
                  </span>
                </div>
                <p className="analysis-desc">{p.description}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});

const STRATEGY_META: Array<{
  id: BacktestStrategyId;
  label: string;
  rule: string;
}> = [
  {
    id: 'sma-cross',
    label: 'Cruce SMA 20 / 50',
    rule: 'Compra cuando la media rápida (SMA 20) cruza por encima de la lenta (SMA 50) y vende cuando cae por debajo.',
  },
  {
    id: 'rsi-reversion',
    label: 'RSI (30 / 70)',
    rule: 'Compra cuando el RSI rebota al salir de sobreventa (< 30) y vende cuando entra en sobrecompra (≥ 70).',
  },
  {
    id: 'bollinger-bounce',
    label: 'Bandas de Bollinger',
    rule: 'Compra cuando el cierre toca o baja de la banda inferior y vende cuando alcanza la banda superior.',
  },
];

interface BacktestPanelProps {
  candles: CandlePoint[];
  result: BacktestResult;
  strategyId: BacktestStrategyId;
  onStrategyChange: (id: BacktestStrategyId) => void;
  showMarkers: boolean;
  onToggleMarkers: () => void;
  currency: string;
  range: TimeRange;
  interval?: string;
  tutorialMode?: boolean;
  onInspectTerm?: (termId: string) => void;
}

const DCA_AMOUNTS = [50, 100, 250, 500];

export const BacktestPanel = memo(function BacktestPanel({
  candles,
  result,
  strategyId,
  onStrategyChange,
  showMarkers,
  onToggleMarkers,
  currency,
  range,
  interval,
  tutorialMode,
  onInspectTerm,
}: BacktestPanelProps) {
  const [simMode, setSimMode] = useState<'strategies' | 'dca'>('strategies');
  const [dcaAmount, setDcaAmount] = useState<number>(100);

  const dcaResult = useMemo(
    () => runDcaSimulation(candles, dcaAmount * 100),
    [candles, dcaAmount],
  );

  const activeMeta = STRATEGY_META.find((s) => s.id === strategyId) ?? STRATEGY_META[0];
  const beatsBuyHold = result.strategyReturnPct >= result.buyHoldReturnPct;

  return (
    <div className="analysis-panel">
      <div className="analysis-section">
        <div className="backtest-controls">
          <div className="segmented" role="group" aria-label="Tipo de simulación">
            <button
              type="button"
              className={`seg-btn ${simMode === 'strategies' ? 'is-active' : ''}`}
              onClick={() => setSimMode('strategies')}
            >
              Estrategias técnicas
            </button>
            <button
              type="button"
              className={`seg-btn ${simMode === 'dca' ? 'is-active' : ''}`}
              onClick={() => setSimMode('dca')}
            >
              Inversión periódica (DCA)
            </button>
          </div>

          {simMode === 'strategies' ? (
            <button
              type="button"
              className={`btn-secondary ${showMarkers ? 'is-cone-on' : ''}`}
              onClick={onToggleMarkers}
            >
              <Eye size={14} aria-hidden="true" />
              <span>{showMarkers ? 'Ocultar marcas C/V' : 'Ver marcas en gráfico'}</span>
            </button>
          ) : (
            <div className="toolbar-interval-wrap">
              <span className="toolbar-label">Aportación</span>
              <div className="segmented" role="group" aria-label="Importe por aportación periódica">
                {DCA_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className={`seg-btn ${dcaAmount === amt ? 'is-active' : ''}`}
                    onClick={() => setDcaAmount(amt)}
                  >
                    {amt}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {simMode === 'strategies' ? (
          <>
            <div className="segmented" role="group" aria-label="Estrategia a simular">
              {STRATEGY_META.map((strat) => (
                <button
                  key={strat.id}
                  type="button"
                  className={`seg-btn ${strategyId === strat.id ? 'is-active' : ''}`}
                  onClick={() => onStrategyChange(strat.id)}
                >
                  {strat.label}
                </button>
              ))}
            </div>
            <p className="analysis-desc">
              <strong>Regla:</strong> {activeMeta.rule} Simulación educativa con capital inicial de{' '}
              <span className="mono">10.000,00 {currency}</span> y{' '}
              <span className="mono">0,10 %</span> de comisión por compra/venta.
            </p>
          </>
        ) : (
          <p className="analysis-desc">
            <strong>DCA (Dollar-Cost Averaging):</strong> simula aportar{' '}
            <span className="mono">
              {dcaAmount} {currency}
            </span>{' '}
            de forma periódica ({dcaResult.contributionsCount} compras) frente a invertir el mismo
            total de golpe el primer día. Útil para ver cómo las compras periódicas suavizan el
            precio medio cuando hay volatilidad.
          </p>
        )}
      </div>

      {simMode === 'dca' ? (
        !dcaResult.enoughData ? (
          <p className="empty-hint">
            Se necesitan más velas para simular aportaciones periódicas. Prueba 6M, 1A o 5A.
          </p>
        ) : (
          <div className="metrics-grid">
            <div className="metric-cell">
              <HelpLabel
                label="Resultado DCA (periódico)"
                termId="dca"
                tutorialMode={tutorialMode}
                onInspectTerm={onInspectTerm}
              />
              <span
                className={`mono metric-value ${
                  dcaResult.dcaReturnPct >= 0 ? 'is-up' : 'is-down'
                }`}
              >
                {formatSigned(dcaResult.dcaReturnPct, ' %')}
              </span>
              <span className="mono metric-sub">
                Valor: {formatPrice(dcaResult.dcaFinalCents / 100, currency)} {currency}
              </span>
            </div>

            <div className="metric-cell">
              <HelpLabel
                label="Invertir todo el primer día"
                termId="dca"
                tutorialMode={tutorialMode}
                onInspectTerm={onInspectTerm}
              />
              <span
                className={`mono metric-value ${
                  dcaResult.lumpSumReturnPct >= 0 ? 'is-up' : 'is-down'
                }`}
              >
                {formatSigned(dcaResult.lumpSumReturnPct, ' %')}
              </span>
              <span className="mono metric-sub">
                Valor: {formatPrice(dcaResult.lumpSumFinalCents / 100, currency)} {currency}
              </span>
            </div>

            <div className="metric-cell">
              <span className="metric-label">Total aportado y precio medio</span>
              <span className="mono metric-value">
                {formatPrice(dcaResult.totalInvestedCents / 100, currency)} {currency}
              </span>
              <span className="mono metric-sub">
                Media DCA: {formatPrice(dcaResult.dcaAvgPrice, currency)} vs Día 1:{' '}
                {formatPrice(dcaResult.lumpSumPrice, currency)}
              </span>
            </div>

            <div className="metric-cell">
              <HelpLabel
                label="Peor caída (Drawdown)"
                termId="drawdown"
                tutorialMode={tutorialMode}
                onInspectTerm={onInspectTerm}
              />
              <span className="mono metric-value is-down">
                -{formatPrice(dcaResult.dcaMaxDrawdownPct)} %
              </span>
              <span className="metric-sub">
                Todo día 1: -{formatPrice(dcaResult.lumpSumMaxDrawdownPct)} %
              </span>
            </div>
          </div>
        )
      ) : !result.enoughData ? (
        <p className="empty-hint">
          No hay suficientes velas en este rango para simular «{activeMeta.label}». Cambia a 6M, 1A
          o usa velas de 4h.
        </p>
      ) : (
        <>
          <div className="metrics-grid">
            <div className="metric-cell">
              <HelpLabel
                label="Rentabilidad estrategia"
                termId="backtesting"
                tutorialMode={tutorialMode}
                onInspectTerm={onInspectTerm}
              />
              <span
                className={`mono metric-value ${
                  result.strategyReturnPct >= 0 ? 'is-up' : 'is-down'
                }`}
              >
                {formatSigned(result.strategyReturnPct, ' %')}
              </span>
              <span className="mono metric-sub">
                Final: {formatPrice(result.finalCapitalCents / 100, currency)} {currency}
              </span>
            </div>

            <div className="metric-cell">
              <HelpLabel
                label="Comprar y mantener (Buy & Hold)"
                termId="backtesting"
                tutorialMode={tutorialMode}
                onInspectTerm={onInspectTerm}
              />
              <span
                className={`mono metric-value ${
                  result.buyHoldReturnPct >= 0 ? 'is-up' : 'is-down'
                }`}
              >
                {formatSigned(result.buyHoldReturnPct, ' %')}
              </span>
              <span className="metric-sub">
                {beatsBuyHold
                  ? 'La estrategia superó a Buy & Hold aquí.'
                  : 'Buy & Hold ganó más en este tramo.'}
              </span>
            </div>

            <div className="metric-cell">
              <HelpLabel
                label="Peor caída (Drawdown)"
                termId="drawdown"
                tutorialMode={tutorialMode}
                onInspectTerm={onInspectTerm}
              />
              <span className="mono metric-value is-down">
                -{formatPrice(result.maxDrawdownPct)} %
              </span>
              <span className="metric-sub">
                Buy & Hold: -{formatPrice(result.buyHoldMaxDrawdownPct)} %
              </span>
            </div>

            <div className="metric-cell">
              <span className="metric-label">Operaciones simuladas</span>
              <span className="mono metric-value">{result.totalTrades}</span>
              <span className="metric-sub">
                {result.winRatePct != null
                  ? `${formatPrice(result.winRatePct)} % ganadoras`
                  : 'Sin señales activadas en este periodo'}
              </span>
            </div>
          </div>

          {result.trades.length > 0 ? (
            <div className="history-table-wrap">
              <table className="history-table">
                <thead>
                  <tr>
                    <th>Entrada (C)</th>
                    <th className="num">Precio entrada</th>
                    <th>Salida (V)</th>
                    <th className="num">Precio salida</th>
                    <th className="num">Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {result.trades.map((tr) => (
                    <tr key={`${tr.entryTime}-${tr.exitTime}`}>
                      <td>{formatCandleDate(tr.entryTime, range, interval)}</td>
                      <td className="num mono">{formatPrice(tr.entryPrice, currency)}</td>
                      <td>
                        {tr.isOpen
                          ? 'Abierta (última vela)'
                          : formatCandleDate(tr.exitTime, range, interval)}
                      </td>
                      <td className="num mono">{formatPrice(tr.exitPrice, currency)}</td>
                      <td className={`num mono ${tr.returnPct >= 0 ? 'is-up' : 'is-down'}`}>
                        {formatSigned(tr.returnPct, ' %')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
});

interface PredictionLabPanelProps {
  candles: CandlePoint[];
  tutorialMode?: boolean;
  onInspectTerm?: (termId: string) => void;
}

export const PredictionLabPanel = memo(function PredictionLabPanel({
  candles,
  tutorialMode,
  onInspectTerm,
}: PredictionLabPanelProps) {
  const lab = useMemo(() => runPredictionLab(candles), [candles]);

  if (!lab.enoughData) {
    return (
      <div className="analysis-panel">
        <div className="analysis-section">
          <p className="analysis-desc">
            El laboratorio necesita al menos <strong>{lab.minRequired} velas</strong> para entrenar
            y validar sin hacer trampas (<em>walk-forward</em>). Ahora hay {candles.length} velas:
            prueba el rango <strong>6M</strong>, <strong>1A</strong> o velas de <strong>4h</strong>.
          </p>
        </div>
      </div>
    );
  }

  const upPct = Math.round(lab.nextUpProbability * 100);
  const downPct = 100 - upPct;
  const maxImpact = Math.max(0.15, ...lab.factors.map((f) => Math.abs(f.impact)));

  return (
    <div className="analysis-panel">
      <div className="analysis-section">
        <div className="analysis-section-head">
          <div>
            <h3 className="analysis-heading">
              <FlaskConical size={15} aria-hidden="true" />
              <HelpLabel
                label="Estimación experimental para la próxima vela"
                termId="overfitting"
                tutorialMode={tutorialMode}
                onInspectTerm={onInspectTerm}
              />
            </h3>
            <p className="analysis-desc">
              Regresión logística regularizada entrenada solo con velas pasadas (OHLCV). Fíjate
              siempre en su <strong>acierto real fuera de muestra</strong> antes de sacar
              conclusiones.
            </p>
          </div>
          <span
            className={`verdict-pill ${
              lab.verdictBias === 'bullish'
                ? 'is-bull'
                : lab.verdictBias === 'bearish'
                  ? 'is-bear'
                  : ''
            }`}
          >
            {lab.verdictLabel}
          </span>
        </div>

        <div className="prob-meter">
          <div className="prob-labels mono">
            <span className="is-up">Alcista {upPct} %</span>
            <span className="is-down">Bajista {downPct} %</span>
          </div>
          <div className="prob-track" aria-hidden="true">
            <div className="prob-fill-up" style={{ width: `${upPct}%` }} />
          </div>
        </div>
      </div>

      <div className="metrics-grid">
        <div className="metric-cell">
          <HelpLabel
            label="Acierto real (walk-forward)"
            termId="overfitting"
            tutorialMode={tutorialMode}
            onInspectTerm={onInspectTerm}
          />
          <span className="mono metric-value">{formatPrice(lab.outOfSampleAccuracyPct)} %</span>
          <span className="metric-sub">Probado en {lab.testedCandles} velas futuras no vistas</span>
        </div>

        <div className="metric-cell">
          <span className="metric-label">Referencia: decir siempre «sube»</span>
          <span className="mono metric-value">{formatPrice(lab.baselineAlwaysUpPct)} %</span>
          <span className="metric-sub">Porcentaje real de velas alcistas en ese tramo</span>
        </div>

        <div className="metric-cell">
          <span className="metric-label">Ventaja frente al azar / base</span>
          <span
            className={`mono metric-value ${
              lab.edgeVsBestBaselinePct > 1 ? 'is-up' : 'is-down'
            }`}
          >
            {formatSigned(lab.edgeVsBestBaselinePct, ' pts')}
          </span>
          <span className="metric-sub">
            {lab.edgeVsBestBaselinePct > 1
              ? 'Ligera ventaja estadística en este periodo.'
              : 'No bate de forma clara al azar ni a la tendencia base.'}
          </span>
        </div>

        <div className="metric-cell">
          <span className="metric-label">Lección clave</span>
          <span className="metric-sub">
            Con solo precio y volumen, acercarse al 50–55 % es lo normal en bolsa real: ningún
            modelo serio «adivina» velas al 80 %.
          </span>
        </div>
      </div>

      <div className="analysis-section">
        <h3 className="analysis-heading">Qué variables pesan en la estimación actual</h3>
        <div className="factors-list">
          {lab.factors.map((factor) => {
            const widthPct = Math.min(100, (Math.abs(factor.impact) / maxImpact) * 100);
            const isPositive = factor.impact >= 0;
            return (
              <div key={factor.label} className="factor-row">
                <div className="factor-meta">
                  <span className="factor-name">{factor.label}</span>
                  <span className="mono factor-val">{factor.detail}</span>
                </div>
                <div className="factor-bar-wrap" aria-hidden="true">
                  <div
                    className={`factor-bar ${isPositive ? 'is-bull' : 'is-bear'}`}
                    style={{ width: `${Math.max(4, widthPct)}%` }}
                  />
                </div>
                <span className={`mono factor-dir ${isPositive ? 'is-up' : 'is-down'}`}>
                  {isPositive ? 'Empuja ↑' : 'Empuja ↓'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
