# Mesa de Mercado — App de datos bursátiles (TypeScript)

Aplicación web básica de visualización de datos de bolsa construida con **Node.js + Express + TypeScript** en el servidor y **React + Vite + TradingView Lightweight Charts** en el cliente.

Los datos proceden de **Yahoo Finance** (`yahoo-finance2`), sin necesidad de clave de API, con soporte para mercados de EE.UU., IBEX 35, Europa, ETFs, índices y criptomonedas.

## Arranque rápido

```bash
npm install
npm run dev
```

- **Frontend (React + Vite):** `http://localhost:5173`
- **Backend (API Node.js):** `http://localhost:3001`

## Endpoints de la API

- `GET /api/health` — Estado del servidor.
- `GET /api/watchlist?symbols=AAPL,NVDA,ITX.MC,^IBEX` — Cotizaciones de la lista de seguimiento.
- `GET /api/quote/:symbol` — Detalle de cotización y métricas fundamentales.
- `GET /api/history/:symbol?range=6m` — Histórico de velas OHLCV (`1d`, `5d`, `1m`, `3m`, `6m`, `1y`, `5y`, `max`).
- `GET /api/search?q=inditex` — Búsqueda global de símbolos.
