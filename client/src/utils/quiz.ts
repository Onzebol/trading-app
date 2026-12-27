import type { CandlePoint, QuoteSummary } from '../types';
import { summarizeTechnicalContext } from './analysis';
import { formatPrice } from './format';

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export function generateQuizQuestions(
  quote: QuoteSummary | null,
  candles: CandlePoint[],
): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  const symbol = quote?.symbol ?? 'el activo';
  const currency = quote?.currency ?? 'USD';

  // 1. Live candlestick reading question
  if (candles.length > 0) {
    const last = candles[candles.length - 1];
    const isBull = last.close >= last.open;
    questions.push({
      id: 'q-candle',
      prompt: `En la última vela de ${symbol}, abrió en ${formatPrice(
        last.open,
        currency,
      )} y cerró en ${formatPrice(last.close, currency)} ${currency}. ¿Cómo se representa?`,
      options: [
        'Vela verde (alcista): cerró por encima o igual que su apertura',
        'Vela roja (bajista): cerró por debajo de su apertura',
        'Un volumen negativo sin cuerpo',
      ],
      correctIndex: isBull ? 0 : 1,
      explanation: isBull
        ? 'Como el cierre fue mayor o igual que la apertura, el cuerpo de la vela es verde (alcista).'
        : 'Como el cierre terminó por debajo de la apertura, el cuerpo de la vela es rojo (bajista).',
    });
  }

  // 2. Live RSI question
  const tech = summarizeTechnicalContext(candles);
  if (tech && tech.rsi != null) {
    const rsiVal = Math.round(tech.rsi);
    const correctIndex = rsiVal >= 70 ? 0 : rsiVal <= 30 ? 2 : 1;
    questions.push({
      id: 'q-rsi',
      prompt: `Ahora mismo el RSI (14) de ${symbol} marca ${rsiVal}. ¿Cómo suele interpretarse este nivel?`,
      options: [
        'Zona de sobrecompra (≥ 70): subida reciente muy rápida',
        'Zona intermedia (30–70): sin extremo claro de sobrecompra ni sobreventa',
        'Zona de sobreventa (≤ 30): caída reciente muy pronunciada',
      ],
      correctIndex,
      explanation: `Un RSI de ${rsiVal} se interpreta en ${
        correctIndex === 0
          ? 'sobrecompra (≥ 70)'
          : correctIndex === 2
            ? 'sobreventa (≤ 30)'
            : 'zona neutral/intermedia (entre 30 y 70)'
      }. El RSI ayuda a medir impulso, no es una señal automática.`,
    });
  }

  // 3. 52-week range or PER live question
  if (
    quote &&
    quote.fiftyTwoWeekLow != null &&
    quote.fiftyTwoWeekHigh != null &&
    quote.fiftyTwoWeekHigh > quote.fiftyTwoWeekLow
  ) {
    const pos =
      ((quote.price - quote.fiftyTwoWeekLow) / (quote.fiftyTwoWeekHigh - quote.fiftyTwoWeekLow)) *
      100;
    const correctIndex = pos >= 70 ? 0 : pos <= 30 ? 2 : 1;
    questions.push({
      id: 'q-52w',
      prompt: `${symbol} cotiza a ${formatPrice(
        quote.price,
        currency,
      )} dentro de su rango de 52 semanas (${formatPrice(
        quote.fiftyTwoWeekLow,
        currency,
      )} – ${formatPrice(quote.fiftyTwoWeekHigh, currency)}). ¿Dónde se sitúa?`,
      options: [
        'Cerca de sus máximos del último año',
        'En la zona intermedia de su rango anual',
        'Cerca de sus mínimos del último año',
      ],
      correctIndex,
      explanation: `Está aproximadamente al ${Math.round(
        pos,
      )} % de su rango de 52 semanas, lo que indica qué tan cerca cotiza del techo o del suelo del último año.`,
    });
  }

  // 4. 4H candles / timeframe question
  questions.push({
    id: 'q-4h',
    prompt:
      'Si eliges velas de 4 horas (4h) en una criptomoneda como BTC-USD (que cotiza 24 horas al día), ¿cuántas velas se forman en un día completo?',
    options: ['2 velas', '6 velas', '24 velas'],
    correctIndex: 1,
    explanation:
      '24 horas divididas en bloques de 4 horas producen exactamente 6 velas por día. En bolsa tradicional (que abre ~6,5 a 8,5 h), 4h equivale aproximadamente a 2 velas por sesión.',
  });

  // 5. Risk / Drawdown & Overfitting question
  questions.push({
    id: 'q-drawdown',
    prompt:
      'En un simulador de backtesting, ves que una estrategia tuvo un «Drawdown» del -25 %. ¿Qué significa?',
    options: [
      'Que cobra una comisión del 25 % al vender',
      'Que llegó a caer un 25 % desde un punto máximo antes de recuperarse',
      'Que acertó el 25 % de las velas futuras',
    ],
    correctIndex: 1,
    explanation:
      'El Drawdown mide la peor caída porcentual desde un pico hasta el valle siguiente. Es clave para saber si podrías aguantar el riesgo psicológico de una estrategia.',
  });

  return questions.slice(0, 5);
}
