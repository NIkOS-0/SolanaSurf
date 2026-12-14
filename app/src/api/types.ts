// Scope Core contracts audited against docs/CORE_AUDIT.md. No market values are synthesized.
export type Timeframe = "1m" | "5m" | "15m" | "1h" | "4h" | "1d";
export type Condition = {
  kind?: "condition";
  metric: string;
  op:
    | "gt"
    | "gte"
    | "lt"
    | "lte"
    | "between"
    | "crosses_above"
    | "crosses_below"
    | "increasing"
    | "decreasing";
  value?: number | null;
  value2?: number | null;
  params?: Record<string, string | number | boolean>;
  required?: boolean;
  weight?: number;
};
export type Group = {
  kind?: "group";
  op: "AND" | "OR" | "NOT";
  items: (Condition | Group)[];
};
export type Pattern = {
  source: "library" | "drawn" | "token_window";
  library_id?: string | null;
  points?: number[] | null;
  token_window?: {
    pool_address: string;
    start_ts: number;
    end_ts: number;
  } | null;
  series?: "price" | "volume";
  timeframe?: Timeframe;
  window_bars?: number;
  time_flex?: number;
  algorithm?: "dtw" | "euclidean" | "pearson";
  band?: number;
  min_similarity?: number;
  weight?: number;
  invert?: boolean;
  required?: boolean;
};
export type Query = {
  version?: "1.0";
  network?: "solana";
  mode: "analytics" | "pattern" | "hybrid";
  filters?: Group | null;
  patterns?: Pattern[];
  universe_filter?: {
    mints?: string[] | null;
    pool_addresses?: string[] | null;
  } | null;
  ranking?: {
    by: string;
    params?: Record<string, string | number | boolean>;
    order?: "asc" | "desc";
  };
  missing_data_policy?: "exclude" | "include_unknown";
  limit?: number;
  assumptions?: string[];
};
export type CompileResult = {
  query: Query | null;
  assumptions: string[];
  unresolved: string[];
  errors: string[];
  model: string;
};
export type MetricParam = {
  name: string;
  type: string;
  default: string | number;
  choices: (string | number)[] | null;
  min: number | null;
  max: number | null;
};
export type Metric = {
  id: string;
  label: string;
  unit: string;
  cost: string;
  source: string;
  params: MetricParam[];
  description: string;
  available: boolean;
  unavailable_reason: string | null;
  supports_series: boolean;
  min_value: number | null;
};
export type Template = {
  id: string;
  name: string;
  description: string;
  points: number[];
  default_series: "price" | "volume";
  default_timeframe: Timeframe;
  tags: string[];
  status: string;
  review: string | null;
};
export type ConditionResult = {
  path: string;
  metric: string;
  params: Record<string, unknown>;
  op: string;
  value: number | null;
  value2: number | null;
  actual: number | null;
  status: "pass" | "fail" | "unknown";
  required: boolean;
  weight: number;
  unit: string;
  source: string;
  as_of: string | null;
  note: string | null;
};
export type PatternResult = {
  index: number;
  similarity: number | null;
  status: string;
  required: boolean;
  weight: number;
  algorithm: string;
  timeframe: Timeframe;
  query_series: number[];
  matched_series: number[];
  matched_start_ts: number | null;
  matched_end_ts: number | null;
  note: string | null;
  structure: { name: string; value: number; threshold: string; ok: boolean }[];
  structure_ok: boolean | null;
};
export type Match = {
  pool_address: string;
  base_token_mint: string;
  symbol: string;
  name: string;
  dex: string;
  status: string;
  conditions: ConditionResult[];
  patterns: PatternResult[];
  analytics_match: number | null;
  pattern_similarity: number | null;
  final_score: number | null;
  rank_value: number | null;
  data_coverage: number;
  key_metrics: Record<string, number | null>;
};
export type SearchResult = {
  query: Query;
  matches: Match[];
  stages: { name: string; count: number }[];
  exclusions_sample: {
    pool_address: string;
    symbol: string;
    stage: string;
    reason: string;
  }[];
  not_evaluated_budget: number;
  warnings: string[];
  as_of: string;
  universe_as_of: string;
  data_sources: string[];
  calls_used: number;
  core_version: string;
};
export type Pool = {
  snapshot: {
    pool_address: string;
    symbol: string;
    name: string;
    dex: string;
    price_usd: number | null;
    liquidity_usd: number | null;
    market_cap_usd: number | null;
    volume_usd: Record<string, number | null>;
    as_of: string;
  };
  ohlcv: {
    timeframe: Timeframe;
    ts: number[];
    open: number[];
    high: number[];
    low: number[];
    close: number[];
    volume: number[];
  } | null;
};
export type Health = {
  status: "ok" | "degraded";
  universe_as_of: string | null;
  universe_size: number;
  budget: {
    calls_today: number;
    daily_budget: number;
    exhausted_background: boolean;
    exhausted_all: boolean;
  };
};
export type Session = {
  token: string;
  expires_at: string;
  /** Account id: a wallet public key, or "user:<name>" for a password account. */
  pubkey: string;
  username?: string;
  kind?: "wallet" | "password";
};
export type AgentInput = {
  name: string;
  query: Query;
  interval_min: 5 | 15 | 60;
  cooldown_min: number;
};
export type Agent = AgentInput & {
  id: string;
  active: boolean;
  push_enabled?: boolean;
  last_run_at: string | null;
  last_match_count: number;
  last_matches: string[];
  next_run_at: string;
};
export type Run = {
  id: string;
  at: string;
  status: string;
  match_count: number;
  detail: string | null;
  result: SearchResult | null;
};
export type Holding = {
  mint: string;
  amount: string;
  pool_address: string | null;
  symbol: string | null;
};
export type Notice = {
  id: string;
  notification_id: string;
  agent_id: string;
  agent_name: string;
  pool_address: string;
  symbol: string;
  similarity: number | null;
  source: string;
  timeframe: Timeframe;
  created_at: string;
  match: Match;
  query: Query;
};
