import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getHistory, getWatchlist } from './marketService.js';
import type { CandlePoint, ResolvedInterval, TimeRange } from './types.js';

const DEFAULT_SYMBOLS = [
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

const SERIES_FETCH_PLAN: Array<{
  range: TimeRange;
  interval: ResolvedInterval;
}> = [
  { range: '1d', interval: '5m' },
  { range: '5d', interval: '15m' },
  { range: '1m', interval: '1h' },
  { range: '1y', interval: '4h' },
  { range: '1y', interval: '1d' },
  { range: '5y', interval: '1wk' },
  { range: 'max', interval: '1mo' },
];

export function symbolToFileName(symbol: string): string {
  return symbol.replace(/[^A-Z0-9._-]/gi, '_');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const outDir = path.resolve(__dirname, '../../client/public/data');
  const symbolsDir = path.join(outDir, 'symbols');

  await mkdir(symbolsDir, { recursive: true });

  console.log(`Generando snapshot de mercado para ${DEFAULT_SYMBOLS.length} activos...`);
  const quotes = await getWatchlist(DEFAULT_SYMBOLS, true);

  const generatedAt = new Date().toISOString();
  await writeFile(
    path.join(outDir, 'watchlist.json'),
    JSON.stringify({ generatedAt, quotes }),
    'utf-8',
  );
  console.log(`Escrito watchlist.json (${quotes.length} cotizaciones)`);

  for (const symbol of DEFAULT_SYMBOLS) {
    const series: Partial<Record<ResolvedInterval, CandlePoint[]>> = {};
    let currency = quotes.find((q) => q.symbol === symbol)?.currency ?? 'USD';
    let timezone = 'UTC';

    for (const step of SERIES_FETCH_PLAN) {
      try {
        const res = await getHistory(symbol, step.range, true, step.interval);
        series[step.interval] = res.candles;
        currency = res.currency;
        timezone = res.timezone;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`Aviso: fallo al exportar ${symbol} (${step.interval}): ${msg}`);
      }
      await sleep(120);
    }

    const payload = {
      symbol,
      currency,
      timezone,
      generatedAt,
      series,
    };

    const fileName = `${symbolToFileName(symbol)}.json`;
    await writeFile(path.join(symbolsDir, fileName), JSON.stringify(payload), 'utf-8');
    console.log(
      `Escrito symbols/${fileName} (${Object.keys(series).length}/${SERIES_FETCH_PLAN.length} temporalidades)`,
    );
  }

  console.log('Snapshot estático generado correctamente.');
}

main().catch((err) => {
  console.error('Error generando snapshot estático:', err);
  process.exit(1);
});
