export type TimeRange = '1d' | '5d' | '1m' | '3m' | '6m' | '1y' | '5y' | 'max';

export type CandleInterval = 'auto' | '5m' | '15m' | '1h' | '4h' | '1d' | '1wk' | '1mo';

export type ResolvedInterval = Exclude<CandleInterval, 'auto'>;

export interface QuoteSummary {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  marketState: string;
  price: number;
  change: number;
  changePercent: number;
  previousClose: number | null;
  open: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  volume: number | null;
  avgVolume: number | null;
  marketCap: number | null;
  trailingPE: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  dividendYield: number | null;
  updatedAt: string;
}

export interface CandlePoint {
  time: number; // Unix timestamp in seconds (required by lightweight-charts)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface HistoryResponse {
  symbol: string;
  range: TimeRange;
  interval: string;
  currency: string;
  timezone: string;
  candles: CandlePoint[];
}

export interface SearchHit {
  symbol: string;
  name: string;
  exchange: string;
  quoteType: string;
}
