# AGENTS.md

Guía de contexto, arquitectura y convenciones para agentes de código que trabajen en `trading-app`.

## 1. Visión general

`trading-app` ("Mesa de Mercado") es un monorepo en **TypeScript** con **npm workspaces** (`server` y `client`) para visualizar datos bursátiles en tiempo real/diferido e históricos OHLCV.

- **Backend (`server/`):** Express 5 + Node.js ESM (`"type": "module"`) + `yahoo-finance2` v3. Puerto por defecto: `3001`.
- **Frontend (`client/`):** React 19 + Vite 6 + `lightweight-charts` v5 + `lucide-react`. Puerto de desarrollo: `5173` (con proxy `/api` → `http://localhost:3001`).

---

## 2. Comandos esenciales

Ejecutar siempre desde la raíz del repositorio:

```bash
npm install                     # Instala dependencias de ambos workspaces
npm run dev                     # Levanta API (:3001) y Web (:5173) en paralelo
npm run typecheck               # tsc --noEmit en server y client
npm run build                   # Compila server/dist y client/dist
npm start --workspace=server    # Sirve API + client/dist en :3001
```

---

## 3. Mapa de archivos clave

### Backend (`server/src/`)
- `index.ts`: Servidor Express, rutas `/api/health`, `/api/watchlist`, `/api/quote/:symbol`, `/api/history/:symbol`, `/api/search` y servicio estático opcional de `client/dist`.
- `marketService.ts`: Única capa que habla con `yahoo-finance2`. Normaliza símbolos, aplica caché, limpia/deduplica velas OHLCV y mapea los rangos (`1d`..`max`) a intervalos (`5m`, `15m`, `1h`, `1d`, `1wk`, `1mo`).
- `cache.ts`: Caché genérica `TtlCache<T>` con expiración por TTL y desalojo LRU.
- `types.ts`: Contratos `QuoteSummary`, `CandlePoint`, `HistoryResponse`, `SearchHit`, `TimeRange`.

### Frontend (`client/src/`)
- `App.tsx`: Estado principal (`watchlist` persistida en `localStorage` bajo `trading-app:watchlist:v1`, símbolo activo, rango, modo de gráfico y overlays SMA), peticiones en paralelo de cotización + histórico.
- `api.ts`: Envoltorio `fetchJson` con soporte `AbortSignal`.
- `types.ts`: Espejo de los contratos de `server/src/types.ts` (**mantener sincronizados** al modificar la API).
- `utils/format.ts`: Formateo en español (`es-ES`), cálculo de `computeSMA` y exportación `exportCandlesToCsv`.
- `components/PriceChart.tsx`: Instancia de `lightweight-charts` v5 (velas/área, volumen, SMA 20/50, `ResizeObserver` y lectura de crosshair).
- `components/Watchlist.tsx`: Lista lateral memorizada (`React.memo`).
- `components/SearchBar.tsx`: Buscador con *debounce* (240 ms), cancelación `AbortController` y navegación por teclado.
- `components/MetricsPanel.tsx`: Pestañas de resumen de sesión (con barra 52 semanas) y tabla de velas recientes con descarga CSV.
- `styles.css`: Tokens CSS y layout completo sin framework CSS externo.

---

## 4. Invariantes técnicas y detalles importantes

1. **`yahoo-finance2` v3 (NO v2):**
   - Debe instanciarse como clase: `const yahooFinance = new YahooFinance({ suppressNotices: [...] })`.
   - Para la *watchlist*, agrupar siempre los símbolos no cacheados en **una única llamada** `yahooFinance.quote(missing)` para evitar errores `429 Too Many Requests` de Yahoo.
   - Mantener los TTL de caché salvo cuando llegue `?refresh=1`.

2. **TradingView `lightweight-charts` v5:**
   - Usar la API v5: `chart.addSeries(CandlestickSeries, opts)`, `AreaSeries`, `HistogramSeries`, `LineSeries` (NO `addCandlestickSeries` de v4).
   - Las velas enviadas al gráfico deben tener `time` en **segundos Unix (`UTCTimestamp`)**, **estrictamente ascendentes y sin duplicados** (la deduplicación se garantiza en `marketService.ts`).
   - Mantener la instancia del gráfico y las series en `useRef`; no recrear el gráfico al cambiar de ticker o rango.

3. **Express 5 y ESM en `server/`:**
   - Las importaciones locales en `server/src/` deben llevar extensión `.js` (por `moduleResolution: "NodeNext"`).
   - El fallback SPA en Express 5 usa `/{*splat}` (el antiguo `*` lanza error en `path-to-regexp` v8).

4. **Precisión financiera futura:**
   - Actualmente la app solo muestra datos. Si se añaden simulador de cartera, saldos u órdenes con dinero, evitar aritmética `number` directa en cálculos monetarios (usar céntimos enteros o una librería decimal como `decimal.js`).

---

## 5. Convenciones de código y diseño

- **Idioma de la interfaz:** Español, en formato frase (*sentence case*, evitar etiquetas en MAYÚSCULAS innecesarias).
- **Tipografía y números:** `Plus Jakarta Sans` para interfaz y `IBM Plex Mono` con `font-variant-numeric: tabular-nums` (clase `.mono`) únicamente para tickers y cifras tabulares.
- **Estética:** Espacio de trabajo financiero diurno limpio con paneles divididos por bordes de `1px` (`--border-hairline`), sin tarjetas genéricas con sombras pesadas ni gradientes decorativos.
- **Rendimiento React:**
  - Paralelizar peticiones independientes (`Promise.all`) y cancelarlas con `AbortController` en los `useEffect`.
  - Derivar valores calculados con `useMemo` o en render (evitar `useEffect` + `setState` para estado derivado).
  - Respetar accesibilidad básica (`aria-label`, `role`, `:focus-visible`, `prefers-reduced-motion`).

---

## 6. Verificación antes de cerrar cambios

1. Ejecutar `npm run build` desde la raíz (valida `tsc` en `server` y `client`, más el bundle de Vite).
2. Si se modificó `server/`, arrancar `node server/dist/index.js` y verificar al menos `/api/health`, `/api/watchlist`, `/api/quote/AAPL`, `/api/history/ITX.MC?range=3m` y `/api/search?q=santander`.
3. Comprobar `git status` y asegurarse de no dejar procesos de prueba corriendo ni archivos temporales fuera de `.gitignore`.
