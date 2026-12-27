# Mesa de Mercado (`trading-app`)

Aplicación web en **TypeScript (Node.js + React)** para consultar cotizaciones, gráficos bursátiles interactivos e históricos de mercados globales (EE.UU., IBEX 35, Europa, ETFs, índices y criptomonedas).

---

## Funcionalidades

- **Gráficos interactivos (TradingView Lightweight Charts v5):**
  - Modo **Velas (OHLC)** y **Área**, con histograma de volumen integrado.
  - Medias móviles activables (**SMA 20** y **SMA 50**).
  - Selectores de rango: `1D`, `5D`, `1M`, `3M`, `6M`, `1A`, `5A` y `Máx`.
  - Lectura OHLCV en directo al mover el cursor sobre las velas.
- **Lista de seguimiento (Watchlist):**
  - Precargada con acciones de EE.UU. e IBEX 35 (`AAPL`, `NVDA`, `MSFT`, `AMZN`, `ITX.MC`, `SAN.MC`, `BBVA.MC`, `^IBEX`).
  - Permite añadir o quitar activos y guarda cambios en `localStorage`.
- **Buscador global de símbolos:**
  - Búsqueda con *debounce* y navegación por teclado (`↑`, `↓`, `Intro`, `Esc`).
- **Métricas de sesión e histórico descargable:**
  - Apertura, cierre anterior, rango diario, volumen, capitalización, PER, dividendo y barra de rango de 52 semanas.
  - Tabla de velas recientes con exportación directa a **CSV**.

---

## Stack técnico

- **Monorepo:** npm workspaces (`server` + `client`).
- **Backend (`server/`):** Node.js, Express 5, TypeScript, `yahoo-finance2` v3 y caché LRU/TTL en memoria.
- **Frontend (`client/`):** React 19, TypeScript, Vite 6, `lightweight-charts` v5 y `lucide-react`.

---

## Estructura del proyecto

```text
trading-app/
├── package.json              # Scripts globales y workspaces
├── AGENTS.md                 # Guía técnica para agentes de código
├── server/
│   └── src/
│       ├── index.ts          # Servidor Express y rutas /api/*
│       ├── marketService.ts  # Integración con Yahoo Finance y normalización
│       ├── cache.ts          # Caché LRU con TTL en memoria
│       └── types.ts          # Contratos TypeScript de la API
└── client/
    ├── vite.config.ts        # Proxy de /api hacia localhost:3001
    └── src/
        ├── App.tsx           # Layout principal y coordinación de estado
        ├── api.ts            # Cliente HTTP del backend
        ├── types.ts          # Tipos compartidos con la API
        ├── styles.css        # Sistema de diseño y estilos responsive
        ├── utils/format.ts   # Formateo numérico, fechas, SMA y CSV
        └── components/
            ├── SearchBar.tsx
            ├── Watchlist.tsx
            ├── PriceChart.tsx
            └── MetricsPanel.tsx
```

---

## Requisitos y arranque rápido

### Requisitos
- **Node.js 20+** (probado con Node.js 22) y **npm**.
- No se necesita ninguna clave de API.

### Instalación y modo desarrollo
```bash
npm install
npm run dev
```

Esto levanta ambos servicios a la vez:
- **Frontend (React + Vite):** `http://localhost:5173`
- **Backend (API Node.js):** `http://localhost:3001`

### Comandos disponibles

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Ejecuta backend (`tsx watch`) y frontend (`vite`) en paralelo |
| `npm run dev:server` | Ejecuta solo la API en `http://localhost:3001` |
| `npm run dev:client` | Ejecuta solo el cliente Vite en `http://localhost:5173` |
| `npm run typecheck` | Comprueba tipos TypeScript en `server` y `client` |
| `npm run build` | Compila el backend (`server/dist`) y empaqueta el frontend (`client/dist`) |
| `npm start --workspace=server` | Arranca el servidor compilado en `http://localhost:3001` sirviendo también `client/dist` |

---

## Endpoints de la API

| Método y ruta | Descripción |
| :--- | :--- |
| `GET /api/health` | Comprobación de estado del servidor |
| `GET /api/watchlist?symbols=AAPL,ITX.MC,^IBEX` | Cotizaciones agrupadas en una sola petición (añade `&refresh=1` para saltar caché) |
| `GET /api/quote/:symbol` | Cotización detallada y métricas fundamentales de un activo |
| `GET /api/history/:symbol?range=6m` | Histórico de velas OHLCV. Rangos admitidos: `1d`, `5d`, `1m`, `3m`, `6m`, `1y`, `5y`, `max` |
| `GET /api/search?q=santander` | Búsqueda global de acciones, ETFs, índices y cripto |

---

## Fuente de datos y limitaciones

Los datos provienen de **Yahoo Finance** mediante `yahoo-finance2`:
- **Uso previsto:** proyecto personal, aprendizaje y prototipado (Yahoo Finance no está licenciado para redistribución comercial).
- **Resolución del histórico:** los datos diarios/semanales/mensuales abarcan décadas; los rangos intradía (`5m`, `15m`, `1h`) siguen las ventanas disponibles de Yahoo Finance.
- **Caché:** las cotizaciones se cachean 20 s, los históricos intradía 30 s y los diarios 5 min para evitar límites de peticiones (`429 Too Many Requests`). El botón **Actualizar** fuerza una lectura fresca (`refresh=1`).

---

## Posibles próximos pasos

- Persistencia local del histórico de velas en **SQLite** o **PostgreSQL** para reducir llamadas externas.
- Indicadores técnicos adicionales (**EMA**, **RSI**, **MACD**, bandas de Bollinger).
- Simulador de cartera (*paper trading*) con órdenes de compra/venta e historial de P&L.
- Integración opcional con proveedores dedicados o APIs de brókers (Alpaca, Interactive Brokers).
