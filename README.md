# Mesa de Mercado (`trading-app`)

> [!IMPORTANT]
> **Proyecto exclusivamente educativo — NO es una aplicación para hacer trading.**
> Esta web está pensada para **aprender términos, gráficos e indicadores básicos de la bolsa** de forma visual e interactiva. No permite operar, no constituye asesoramiento financiero ni recomendación de inversión y **no debe utilizarse para tomar decisiones con dinero real**.

Aplicación web en **TypeScript (Node.js + React)** para explorar cotizaciones, gráficos de velas e indicadores técnicos mientras aprendes qué significa cada concepto bursátil.

- **Demo publicada (GitHub Pages):** https://onzebol.github.io/trading-app/

---

## Funcionalidades educativas

- **Modo tutorial interactivo (capa con foco) y glosario de bolsa:**
  - Recorrido guiado de **10 pasos** sobre la propia interfaz oscureciendo el resto de la pantalla para explicar cada bloque con ejemplos reales del activo abierto.
  - **Glosario de más de 25 términos** en lenguaje llano (acción, ticker, sesión bursátil, vela japonesa con diagrama SVG, temporalidad y velas 4H, PER, dividendo, RSI, Bandas de Bollinger, drawdown, *overfitting*, etc.).
  - Botones `?` clicables en métricas e indicadores cuando el Modo tutorial está activo.
- **Gráficos interactivos (TradingView Lightweight Charts v5):**
  - Modo **Velas (OHLC)** y **Área**, con volumen integrado.
  - Selector de rangos (`1D`, `5D`, `1M`, `3M`, `6M`, `1A`, `5A`, `Máx`) y **temporalidad de velas** (`Auto`, `5m`, `15m`, `1h`, **`4h`**, `1D`).
  - Overlays activables: **SMA 20**, **SMA 50**, **Bandas de Bollinger** y **Cono de volatilidad (EWMA)**.
- **Paneles didácticos de análisis:**
  - **Resumen:** apertura, cierre anterior, rango diario, volumen, capitalización, PER, dividendo y barra de 52 semanas.
  - **Análisis técnico:** tendencia, RSI (14), volatilidad ATR (14), posición en Bollinger, cono de rango probable (68 % / 95 %) y detección de patrones de velas (*Martillo*, *Doji*, *Envolvente*, *Estrella fugaz*).
  - **Backtesting (simulador educativo):** prueba 3 reglas clásicas sobre datos pasados frente a *Comprar y mantener (Buy & Hold)* mostrando comisiones simuladas, *drawdown* y marcas `C`/`V` en el gráfico.
  - **Lab. predicción (demostración de límites):** regresión logística regularizada validada *walk-forward* fuera de muestra para comprobar de forma transparente por qué no es fiable intentar adivinar velas futuras solo con OHLCV.
  - **Histórico:** tabla de velas recientes con descarga a **CSV**.
- **Lista de seguimiento y buscador:**
  - Precargada con acciones de EE. UU. e IBEX 35 (`AAPL`, `NVDA`, `MSFT`, `AMZN`, `ITX.MC`, `SAN.MC`, `BBVA.MC`, `^IBEX`), persistida en `localStorage`.

---

## Stack técnico

- **Monorepo:** npm workspaces (`server` + `client`).
- **Backend (`server/`):** Node.js, Express 5, TypeScript, `yahoo-finance2` v3 y caché LRU/TTL en memoria.
- **Frontend (`client/`):** React 19, TypeScript, Vite 6, `lightweight-charts` v5 y `lucide-react`.
- **Publicación en GitHub Pages:** GitHub Actions genera un snapshot JSON estático (`npm run export:static`) en cada despliegue y de lunes a viernes tras el cierre del mercado, permitiendo usar la web sin servidor backend.

---

## Estructura del proyecto

```text
trading-app/
├── .github/workflows/        # CI y despliegue automático en GitHub Pages
├── package.json              # Scripts globales y workspaces
├── AGENTS.md                 # Guía técnica para agentes de código
├── server/
│   └── src/
│       ├── index.ts          # Servidor Express y rutas /api/*
│       ├── marketService.ts  # Integración con Yahoo Finance, caché y agregación 4h
│       ├── exportStatic.ts   # Exportador de snapshot estático para GitHub Pages
│       ├── cache.ts          # Caché LRU con TTL en memoria
│       └── types.ts          # Contratos TypeScript de la API
└── client/
    ├── vite.config.ts        # Base relativa (./) y proxy /api hacia localhost:3001
    └── src/
        ├── App.tsx           # Layout principal, estado y coordinación del tutorial
        ├── api.ts            # Cliente HTTP con soporte de modo estático (GitHub Pages)
        ├── types.ts          # Tipos compartidos con la API
        ├── styles.css        # Sistema de diseño y estilos responsive
        ├── data/
        │   └── tutorialContent.ts  # Pasos del tutorial y glosario bursátil
        ├── utils/
        │   ├── format.ts     # Formateo es-ES, SMA y exportación CSV
        │   └── analysis.ts   # RSI, Bollinger, ATR, cono EWMA, backtesting y lab ML
        └── components/
            ├── SearchBar.tsx
            ├── Watchlist.tsx
            ├── PriceChart.tsx
            ├── MetricsPanel.tsx
            ├── AnalysisPanels.tsx
            ├── TutorialPanel.tsx
            └── CandleDiagram.tsx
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
| `npm run export:static` | Genera el snapshot JSON estático en `client/public/data/` |
| `npm start --workspace=server` | Arranca el servidor compilado en `http://localhost:3001` sirviendo también `client/dist` |

---

## Endpoints de la API (modo servidor local)

| Método y ruta | Descripción |
| :--- | :--- |
| `GET /api/health` | Comprobación de estado del servidor |
| `GET /api/watchlist?symbols=AAPL,ITX.MC,^IBEX` | Cotizaciones agrupadas en una sola petición (`&refresh=1` salta caché) |
| `GET /api/quote/:symbol` | Cotización detallada y métricas fundamentales de un activo |
| `GET /api/history/:symbol?range=6m&interval=4h` | Histórico OHLCV. Rangos: `1d`..`max`; temporalidades: `auto`, `5m`, `15m`, `1h`, `4h`, `1d`, `1wk`, `1mo` |
| `GET /api/search?q=santander` | Búsqueda global de acciones, ETFs, índices y cripto |

---

## Aviso y limitaciones

- **Solo fines educativos:** esta aplicación existe únicamente para aprender vocabulario bursátil, lectura de gráficos e indicadores. No es un bróker ni una herramienta de inversión o trading.
- **Fuente de datos:** Yahoo Finance mediante `yahoo-finance2` (datos diferidos/orientativos, no licenciados para uso comercial ni operativo).
- **Sin almacenamiento permanente del histórico:** los datos se cachean brevemente en memoria RAM del servidor (o en el snapshot estático de GitHub Pages).
