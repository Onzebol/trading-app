import cors from 'cors';
import express from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getHistory,
  getQuote,
  getWatchlist,
  isValidInterval,
  isValidRange,
  searchSymbols,
} from './marketService.js';

const app = express();
const PORT = Number(process.env.PORT ?? 3001);

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/watchlist', async (req, res) => {
  try {
    const raw = typeof req.query.symbols === 'string' ? req.query.symbols : '';
    const symbols = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (symbols.length === 0) {
      res.status(400).json({ error: 'Indica al menos un símbolo en ?symbols=' });
      return;
    }

    const forceRefresh = req.query.refresh === '1';
    const quotes = await getWatchlist(symbols, forceRefresh);
    res.json({ quotes });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error al obtener la lista';
    res.status(500).json({ error: message });
  }
});

app.get('/api/quote/:symbol', async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === '1';
    const quote = await getQuote(req.params.symbol, forceRefresh);
    res.json(quote);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'No se pudo obtener la cotización';
    res.status(404).json({ error: message });
  }
});

app.get('/api/history/:symbol', async (req, res) => {
  try {
    const rangeParam = typeof req.query.range === 'string' ? req.query.range : '6m';
    const range = isValidRange(rangeParam) ? rangeParam : '6m';
    const intervalParam = typeof req.query.interval === 'string' ? req.query.interval : 'auto';
    const interval = isValidInterval(intervalParam) ? intervalParam : 'auto';
    const forceRefresh = req.query.refresh === '1';
    const history = await getHistory(req.params.symbol, range, forceRefresh, interval);
    res.json(history);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'No se pudo obtener el histórico';
    res.status(500).json({ error: message });
  }
});

app.get('/api/search', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    if (!q.trim()) {
      res.json({ results: [] });
      return;
    }
    const results = await searchSymbols(q);
    res.json({ results });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error en la búsqueda';
    res.status(500).json({ error: message });
  }
});

// Serve built client in production if present
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, '../../client/dist');
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`API de mercado escuchando en http://localhost:${PORT}`);
});
