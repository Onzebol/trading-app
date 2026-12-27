import type { QuoteSummary } from '../types';
import { formatCompact, formatPrice, formatSigned } from '../utils/format';

export type TutorialTarget =
  | 'search'
  | 'watchlist'
  | 'asset-header'
  | 'toolbar'
  | 'chart'
  | 'metrics'
  | 'history';

export type GlossaryCategory = 'basicos' | 'grafico' | 'metricas' | 'activos';

export interface GlossaryTerm {
  id: string;
  term: string;
  shortLabel?: string;
  category: GlossaryCategory;
  summary: string;
  example: string;
  target?: TutorialTarget;
  showCandleDiagram?: boolean;
}

export interface TutorialStep {
  id: string;
  target: TutorialTarget;
  title: string;
  subtitle: string;
  explanation: string;
  howToUse: string;
  keyTerms: string[];
  showCandleDiagram?: boolean;
  buildLiveNote?: (quote: QuoteSummary | null) => string | null;
}

export const GLOSSARY_CATEGORIES: Array<{ id: 'todos' | GlossaryCategory; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'basicos', label: 'Básicos' },
  { id: 'activos', label: 'Tipos de activos' },
  { id: 'grafico', label: 'Gráfico' },
  { id: 'metricas', label: 'Métricas' },
];

export const GLOSSARY_TERMS: GlossaryTerm[] = [
  {
    id: 'accion',
    term: 'Acción',
    category: 'activos',
    summary:
      'Es una pequeña parte de la propiedad de una empresa. Cuando compras una acción, te conviertes en socio minoritario de esa compañía.',
    example:
      'Si compras una acción de Apple (AAPL) o Inditex (ITX.MC), su valor sube o baja según lo que otros inversores estén dispuestos a pagar por ella cada día.',
    target: 'asset-header',
  },
  {
    id: 'ticker',
    term: 'Ticker o símbolo',
    category: 'basicos',
    summary:
      'Es el código corto con el que se identifica de forma única a una empresa o activo en bolsa.',
    example:
      'AAPL es Apple en EE. UU. Cuando ves un sufijo como .MC (ITX.MC, SAN.MC) indica que cotiza en la Bolsa de Madrid. El prefijo ^ (como ^IBEX) identifica un índice.',
    target: 'search',
  },
  {
    id: 'indice',
    term: 'Índice bursátil',
    category: 'activos',
    summary:
      'Es una cesta que agrupa a las empresas más representativas de un país o sector para medir la salud general del mercado con un solo número.',
    example:
      'El IBEX 35 (^IBEX) resume cómo se comportan las 35 mayores empresas españolas. Si sube un 1 %, significa que, en conjunto, el mercado español ha tenido un buen día.',
    target: 'search',
  },
  {
    id: 'etf',
    term: 'ETF (fondo cotizado)',
    category: 'activos',
    summary:
      'Es un fondo que agrupa muchas acciones (o bonos) dentro de un único producto y se compra y vende en bolsa igual que una acción normal.',
    example:
      'En lugar de elegir una sola empresa, un ETF que replica un índice te permite repartir tu dinero entre decenas o cientos de compañías a la vez.',
    target: 'search',
  },
  {
    id: 'cotizacion',
    term: 'Cotización y divisa',
    category: 'basicos',
    summary:
      'La cotización es el precio más reciente al que se ha comprado o vendido una acción. La divisa (USD, EUR…) indica en qué moneda se expresa ese precio.',
    example:
      'Una acción de 150 USD no es necesariamente «más cara» que una de 20 EUR: depende de cuántas acciones tenga emitidas la empresa y cuánto gane.',
    target: 'asset-header',
  },
  {
    id: 'variacion',
    term: 'Variación diaria (%)',
    category: 'basicos',
    summary:
      'Muestra cuánto ha subido (en verde) o bajado (en rojo) el precio actual en comparación con el cierre de la jornada anterior.',
    example:
      'Si cerró ayer a 100 € y hoy está a 102 €, verás +2,00 (+2,00 %). El porcentaje es más útil que los euros para comparar empresas con precios distintos.',
    target: 'asset-header',
  },
  {
    id: 'sesion',
    term: 'Sesión bursátil',
    category: 'basicos',
    summary:
      'Es una jornada completa de apertura del mercado (un día laborable de bolsa). Fuera de ese horario no se negocian acciones de forma regular.',
    example:
      'La Bolsa de Madrid abre de 9:00 a 17:30 y Wall Street de 15:30 a 22:00 (hora española). En rangos como 3M, 6M o 1A, cada vela del gráfico representa 1 sesión completa (1 día de bolsa).',
    target: 'chart',
  },
  {
    id: 'estado-mercado',
    term: 'Estado del mercado',
    category: 'basicos',
    summary:
      'Indica si el mercado está actualmente dentro de su sesión diaria (abierto) o fuera de horario (cerrado, preapertura o poscierre).',
    example:
      'Si el mercado está cerrado, el precio que ves en la cabecera queda fijo en el último cierre hasta que vuelva a abrir la siguiente sesión.',
    target: 'asset-header',
  },
  {
    id: 'temporalidad',
    term: 'Temporalidad (timeframe) y velas de 4H',
    shortLabel: 'Temporalidad y velas 4H',
    category: 'grafico',
    summary:
      'La temporalidad define cuánto tiempo resume cada vela del gráfico (5 min, 15 min, 1 hora, 4 horas, 1 día…). En velas de 4H, cada barra agrupa lo ocurrido en un bloque de 4 horas.',
    example:
      '4H es muy popular porque filtra el ruido de los minutos pero reacciona antes que la vela diaria: en criptomonedas (24 h) salen 6 velas al día y en bolsa tradicional equivale a unas 2 velas por sesión (media jornada). En esta web puedes dejar «Auto» o elegir 4h directamente en la barra de herramientas.',
    target: 'toolbar',
  },
  {
    id: 'vela',
    term: 'Vela japonesa (OHLC)',
    category: 'grafico',
    summary:
      'Cada barra del gráfico resume cuatro precios de un tramo de tiempo: apertura, máximo, mínimo y cierre. Con el selector «Velas» puedes elegir manualmente 5m, 15m, 1h, 4h o 1D, o dejar «Auto» para que se ajuste al rango.',
    example:
      'Si la vela es verde, el precio terminó más alto de lo que empezó. Si es roja, bajó. Las líneas finas (mechas) muestran los extremos que alcanzó antes de cerrar.',
    target: 'chart',
    showCandleDiagram: true,
  },
  {
    id: 'grafico-area',
    term: 'Gráfico de área',
    category: 'grafico',
    summary:
      'Conecta únicamente los precios de cierre con una línea continua rellena por debajo. Oculta los vaivenes internos de cada sesión para ver la tendencia general más rápido.',
    example:
      'Si estás empezando y las velas te parecen demasiada información, cambia a «Área» para ver de un vistazo si la empresa sube o baja a lo largo de los meses.',
    target: 'toolbar',
  },
  {
    id: 'sma',
    term: 'SMA 20 y SMA 50 (Media móvil)',
    shortLabel: 'Medias móviles (SMA)',
    category: 'grafico',
    summary:
      'Es una línea suavizada que calcula el precio medio de las últimas 20 o 50 velas. Ayuda a distinguir la tendencia real del ruido diario.',
    example:
      'SMA 20 (naranja) reacciona rápido a cambios recientes; SMA 50 (morada) refleja la tendencia de medio plazo. Cuando el precio está por encima de ambas, suele indicar tendencia alcista.',
    target: 'toolbar',
  },
  {
    id: 'apertura',
    term: 'Apertura',
    category: 'metricas',
    summary: 'El primer precio al que se negoció la acción cuando sonó la campana de inicio de la sesión de hoy.',
    example:
      'A veces la apertura es distinta al cierre de ayer porque han salido noticias importantes mientras la bolsa estaba cerrada.',
    target: 'metrics',
  },
  {
    id: 'cierre-anterior',
    term: 'Cierre anterior',
    category: 'metricas',
    summary: 'El último precio registrado al finalizar la sesión bursátil previa. Es la referencia para calcular si hoy sube o baja.',
    example:
      'Si el precio actual está por encima del cierre anterior, la variación diaria saldrá en verde aunque la acción haya caído desde su apertura.',
    target: 'metrics',
  },
  {
    id: 'rango-diario',
    term: 'Rango diario',
    category: 'metricas',
    summary: 'El precio más bajo y el más alto que ha tocado el activo a lo largo de la jornada actual.',
    example:
      'Un rango diario muy amplio indica nerviosismo o mucha actividad (volatilidad); un rango estrecho señala una sesión tranquila.',
    target: 'metrics',
  },
  {
    id: 'volumen',
    term: 'Volumen y volumen medio',
    category: 'metricas',
    summary:
      'El volumen cuenta cuántas acciones han cambiado de manos en ese periodo. El volumen medio es su promedio habitual para poder comparar.',
    example:
      'Si una acción sube un 5 % con el doble de su volumen medio, significa que muchos inversores respaldan ese movimiento; con poco volumen suele ser menos fiable.',
    target: 'metrics',
  },
  {
    id: 'capitalizacion',
    term: 'Capitalización bursátil',
    category: 'metricas',
    summary:
      'Es lo que valdría comprar la empresa entera en bolsa: se calcula multiplicando el precio de una acción por el total de acciones existentes.',
    example:
      'Sirve para saber el tamaño real de la compañía. Las empresas de gran capitalización suelen ser más estables que las pequeñas.',
    target: 'metrics',
  },
  {
    id: 'per',
    term: 'PER (12m)',
    category: 'metricas',
    summary:
      'Relación entre el precio de la acción y el beneficio que ha ganado la empresa en los últimos 12 meses (Price-to-Earnings Ratio).',
    example:
      'Un PER de 15 significa que el mercado paga 15 veces los beneficios anuales de la empresa. Un PER alto suele indicar que se espera mucho crecimiento futuro (o que está cara); conviene compararlo con empresas del mismo sector.',
    target: 'metrics',
  },
  {
    id: 'dividendo',
    term: 'Rentabilidad por dividendo',
    category: 'metricas',
    summary:
      'Porcentaje anual que la empresa reparte en efectivo entre sus accionistas en relación con el precio actual de la acción.',
    example:
      'Una rentabilidad del 4 % significa que, por cada 1.000 € invertidos, la compañía ha repartido unos 40 € al año en dividendos. Muchas tecnológicas no reparten dividendo y reinvierten el dinero en crecer.',
    target: 'metrics',
  },
  {
    id: 'rango-52',
    term: 'Rango 52 semanas',
    category: 'metricas',
    summary:
      'El precio mínimo y máximo que ha alcanzado el activo durante el último año completo (52 semanas). El punto azul marca dónde está hoy.',
    example:
      'Si el punto está muy pegado a la derecha, cotiza cerca de sus máximos del año; si está a la izquierda, está cerca de su punto más bajo del último año.',
    target: 'metrics',
  },
];

export const GLOSSARY_BY_ID = new Map<string, GlossaryTerm>(
  GLOSSARY_TERMS.map((item) => [item.id, item]),
);

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'step-search',
    target: 'search',
    title: 'Buscar cualquier empresa o índice',
    subtitle: 'Paso 1 de 7 · El buscador',
    explanation:
      'En bolsa cada empresa, fondo cotizado (ETF) o índice tiene un código corto llamado «ticker». Desde aquí puedes escribir tanto el nombre de la empresa (por ejemplo «Santander» o «Apple») como su ticker directo.',
    howToUse:
      'Prueba a escribir «Inditex», «NVDA» o «IBEX». Verás el tipo de activo (Acción, Índice, ETF) y la bolsa donde cotiza. Pulsa Intro o haz clic para cargarlo.',
    keyTerms: ['ticker', 'accion', 'indice', 'etf'],
  },
  {
    id: 'step-watchlist',
    target: 'watchlist',
    title: 'Tu lista de seguimiento',
    subtitle: 'Paso 2 de 7 · Panel izquierdo',
    explanation:
      'La lista lateral guarda los activos que quieres vigilar de un vistazo. De serie incluye grandes empresas de EE. UU. (como AAPL o NVDA), empresas españolas con sufijo .MC (Bolsa de Madrid) y el índice ^IBEX.',
    howToUse:
      'Haz clic en cualquier fila para ver su gráfico. El porcentaje verde o rojo te dice si hoy está subiendo o bajando. Puedes quitar activos pasando el ratón por encima y pulsando la X, o añadir nuevos con el botón «Seguir».',
    keyTerms: ['ticker', 'variacion'],
  },
  {
    id: 'step-header',
    target: 'asset-header',
    title: 'Leer la cotización actual',
    subtitle: 'Paso 3 de 7 · Cabecera del activo',
    explanation:
      'Aquí tienes la foto inmediata del activo seleccionado: su nombre, el mercado donde cotiza, si el mercado está abierto o cerrado ahora mismo, y el precio más reciente junto a su divisa (USD, EUR…).',
    howToUse:
      'Debajo del precio grande aparece la variación del día en dinero y en porcentaje respecto al cierre anterior. Fíjate sobre todo en el porcentaje: te permite comparar movimientos entre empresas con precios muy distintos.',
    keyTerms: ['cotizacion', 'variacion', 'estado-mercado'],
    buildLiveNote: (quote) => {
      if (!quote) return null;
      const direction = quote.change >= 0 ? 'subiendo' : 'bajando';
      return `Ahora mismo estás viendo ${quote.name} (${quote.symbol}) a ${formatPrice(
        quote.price,
        quote.currency,
      )} ${quote.currency}, ${direction} un ${formatSigned(
        quote.changePercent,
        '%',
      )} respecto al cierre anterior.`;
    },
  },
  {
    id: 'step-toolbar',
    target: 'toolbar',
    title: 'Elegir rango, temporalidad (como 4H) y medias',
    subtitle: 'Paso 4 de 7 · Barra de herramientas',
    explanation:
      'A la izquierda eliges el rango total que quieres mirar (desde 1D hasta Máx). Justo al lado, en «Velas», eliges la temporalidad de cada barra: «Auto» la adapta al rango, o puedes fijar 5m, 15m, 1h, 4h (bloques de 4 horas, muy usados para ver tendencias sin el ruido del minuto a minuto) o 1D.',
    howToUse:
      'Prueba a pulsar «4h» en el selector de velas para ver cómo cada barra agrupa 4 horas de negociación. Si prefieres una línea sencilla en lugar de velas, cambia a «Área». SMA 20 y SMA 50 añaden medias móviles de tendencia.',
    keyTerms: ['temporalidad', 'grafico-area', 'sesion', 'sma'],
  },
  {
    id: 'step-chart',
    target: 'chart',
    title: 'Cómo leer las velas y el volumen',
    subtitle: 'Paso 5 de 7 · El gráfico principal',
    explanation:
      'Cada vela resume el bloque de tiempo elegido (por ejemplo, 4 horas si marcaste 4h, o 1 sesión diaria en 1D): el color indica si el precio subió (verde) o bajó (rojo) desde la apertura hasta el cierre, y las líneas finas muestran el máximo y mínimo. Las barras del fondo son el volumen.',
    howToUse:
      'Mueve el ratón por encima del gráfico: la franja superior te muestra el tamaño de la vela activa («Vela 4 h», «Vela 1 día»…) junto con los valores exactos de Apertura, Máximo, Mínimo, Cierre y Volumen.',
    keyTerms: ['vela', 'temporalidad', 'sesion', 'volumen', 'sma'],
    showCandleDiagram: true,
  },
  {
    id: 'step-metrics',
    target: 'metrics',
    title: 'Entender las cifras del resumen',
    subtitle: 'Paso 6 de 7 · Resumen de sesión',
    explanation:
      'Aquí debajo se reúnen los datos fundamentales para contextualizar el precio: tamaño de la empresa (Capitalización), relación precio/beneficio (PER), dividendos y dónde se sitúa hoy respecto al último año (Rango 52 semanas).',
    howToUse:
      'Mientras el Modo tutorial esté activo, puedes hacer clic directamente en cualquier casilla del resumen (las marcadas con ?) para abrir su explicación detallada con un ejemplo práctico.',
    keyTerms: ['capitalizacion', 'per', 'dividendo', 'rango-52'],
    buildLiveNote: (quote) => {
      if (!quote) return null;
      const parts: string[] = [];
      if (quote.marketCap != null) {
        parts.push(`capitalización de ${formatCompact(quote.marketCap)}`);
      }
      if (quote.trailingPE != null) {
        parts.push(`PER de ${formatPrice(quote.trailingPE)} veces beneficios`);
      }
      if (quote.dividendYield != null) {
        parts.push(`dividendo del ${formatPrice(quote.dividendYield * 100)} %`);
      }
      if (parts.length === 0) return null;
      return `En ${quote.symbol} ahora mismo ves: ${parts.join(', ')}.`;
    },
  },
  {
    id: 'step-history',
    target: 'history',
    title: 'Consultar y exportar el histórico',
    subtitle: 'Paso 7 de 7 · Tabla de velas y CSV',
    explanation:
      'La pestaña «Histórico de velas» muestra en formato tabla las últimas sesiones del rango que elegiste, ordenadas de la más reciente a la más antigua, con apertura, máximo, mínimo, cierre y volumen.',
    howToUse:
      'Si quieres analizar los precios en Excel o Google Sheets, pulsa «Descargar CSV» para guardar todos los datos del rango actual en tu ordenador. Ya tienes lo necesario para explorar la bolsa con criterio.',
    keyTerms: ['vela', 'apertura', 'cierre-anterior', 'volumen'],
  },
];
