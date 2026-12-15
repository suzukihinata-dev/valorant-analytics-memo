/** 更新の間引きと、画面の状態の保存(REQ-054, 058)。 */
import { defaultMetrics } from "./aggregate";
import { CONFIDENCE_LEVELS } from "./stats";
import type { KeyValueStore } from "../wizard/types";
import type { MatchResult } from "../core/types";
import type { Condition, DashboardState, DashboardView, Filter, GraphViewState, HeatmapSettings, MissingFilter, NamedView, TableFilter, TableSettings, TrendSettings } from "./types";
import { PERFORMANCE_FILTERS, type PerformanceFilter } from "./types";
const isPerformanceFilter = (v: unknown): v is PerformanceFilter => typeof v === "string" && (PERFORMANCE_FILTERS as readonly string[]).includes(v);

export interface Debounced { call(): void; cancel(): void }
/** 最後の呼び出しから ms 待って1回だけ fn を呼ぶ(既定 500ms)。 */
export function createDebouncer(fn: () => void, ms = 500): Debounced {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  return {
    call() {
      cancel();
      timer = setTimeout(() => {
        timer = null;
        fn();
      }, ms);
    },
    cancel,
  };
}
/** 保存先フォルダの中(サブフォルダ込み)のノートか。 */
export function isTargetPath(path: string, folder: string): boolean {
  const prefix = folder === "" || folder.endsWith("/") ? folder : `${folder}/`;
  return path.startsWith(prefix);
}
const STATE_KEY = "graphState";

function initialState(): GraphViewState {
  return { filter: { range: { kind: "all" }, agents: [], maps: [] }, metrics: defaultMetrics(), movingAverage: false };
}

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

/** 絞り込み(範囲・エージェント・マップ)を読む。壊れていれば null。 */
function parseFilter(v: unknown): Filter | null {
  if (typeof v !== "object" || v === null) return null;
  const f = v as Record<string, unknown>;
  const r = f.range as Record<string, unknown> | undefined;
  if (typeof r !== "object" || r === null || !isStrings(f.agents) || !isStrings(f.maps)) return null;
  let range: Filter["range"];
  if (r.kind === "all") range = { kind: "all" };
  else if (r.kind === "recent" && typeof r.count === "number") range = { kind: "recent", count: r.count };
  else if (r.kind === "day" && typeof r.day === "number") range = { kind: "day", day: r.day };
  else if (r.kind === "days" && typeof r.from === "number" && typeof r.to === "number") range = { kind: "days", from: r.from, to: r.to };
  else return null;
  const filter: Filter = { range, agents: [...f.agents], maps: [...f.maps] };
  if (isStrings(f.modes) && f.modes.length > 0) filter.modes = [...f.modes];
  if (isPerformanceFilter(f.performance) && f.performance !== "all") filter.performance = f.performance;
  const results = parseResults(f.results);
  if (results) filter.results = results;
  const conditions = parseConditions(f.conditions);
  if (conditions) filter.conditions = conditions;
  const missing = parseMissing(f.missing);
  if (missing) filter.missing = missing;
  return filter;
}
function parseMissing(v: unknown): MissingFilter | undefined {
  const o = typeof v === "object" && v !== null ? (v as Record<string, unknown>) : null;
  return o && (o.mode === "with" || o.mode === "without") && isStrings(o.metrics) ? { mode: o.mode, metrics: [...o.metrics] } : undefined;
}
const RESULTS = ["VICTORY", "DEFEAT", "DRAW"];
function parseResults(v: unknown): MatchResult[] | undefined {
  return isStrings(v) && v.length > 0 && v.every((x) => RESULTS.includes(x)) ? ([...v] as MatchResult[]) : undefined;
}
function parseConditions(v: unknown): Condition[] | undefined {
  if (!Array.isArray(v) || v.length === 0) return undefined;
  const out: Condition[] = [];
  for (const c of v) {
    const o = c as Record<string, unknown>;
    if (typeof o !== "object" || o === null || typeof o.metric !== "string" || typeof o.value !== "number" || !Number.isFinite(o.value) || ![">=", "<=", "=", "!="].includes(o.op as string)) return undefined;
    out.push({ metric: o.metric, op: o.op as Condition["op"], value: o.value });
  }
  return out;
}
function parseTableFilter(v: unknown): TableFilter | undefined {
  if (typeof v !== "object" || v === null) return undefined;
  const o = v as Record<string, unknown>;
  const f: TableFilter = {};
  const results = parseResults(o.results);
  if (results) f.results = results;
  if (isPerformanceFilter(o.performance) && o.performance !== "all") f.performance = o.performance;
  const conditions = parseConditions(o.conditions);
  if (conditions) f.conditions = conditions;
  const missing = parseMissing(o.missing);
  if (missing) f.missing = missing;
  return Object.keys(f).length > 0 ? f : undefined;
}

function parseState(v: unknown): GraphViewState | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  const filter = parseFilter(o.filter);
  if (filter === null || !isStrings(o.metrics) || typeof o.movingAverage !== "boolean") return null;
  const state: GraphViewState = { filter, metrics: [...o.metrics], movingAverage: o.movingAverage };
  // 棒・レーダーの設定は、正しいときだけ読む(壊れていれば取り除き、画面は初期値で描く)
  const kinds = o.chartKinds;
  if (typeof kinds === "object" && kinds !== null && !Array.isArray(kinds) && Object.values(kinds).every((k) => k === "line" || k === "bar")) {
    state.chartKinds = { ...(kinds as Record<string, "line" | "bar">) };
  }
  const radar = o.radar as Record<string, unknown> | undefined;
  if (typeof radar === "object" && radar !== null && isStrings(radar.metrics) && radar.metrics.length >= 3
    && typeof radar.recent === "number" && Number.isInteger(radar.recent) && radar.recent >= 1 && (radar.match === null || typeof radar.match === "string")) {
    state.radar = { metrics: [...radar.metrics], recent: radar.recent, match: radar.match };
  }
  return state;
}

export async function loadGraphState(store: KeyValueStore): Promise<GraphViewState> {
  return parseState((await store.load())[STATE_KEY]) ?? initialState();
}
export async function saveGraphState(store: KeyValueStore, state: GraphViewState): Promise<void> {
  await store.save({ ...(await store.load()), [STATE_KEY]: JSON.parse(JSON.stringify(state)) });
}

const DASHBOARD_KEY = "dashboardState";
/** ダッシュボードの初期の状態(REQ-107)。 */
export function defaultDashboard(): DashboardState {
  return {
    filter: { range: { kind: "all" }, agents: [], maps: [], performance: "all" },
    trend: { metrics: ["ps", "kd", "dmg_r", "ability_r"], overlay: false },
    heatmap: { metrics: ["ps", "k", "d", "a", "kd", "dmg_r", "ability_r", "trade_r", "assist_r", "win"] },
    table: { metrics: ["ps", "kd", "dmg_r", "ability_r", "trade_r", "assist_r"] },
  };
}
const asObj = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
function parseTrend(v: unknown): TrendSettings | null {
  const t = asObj(v);
  return t && isStrings(t.metrics) && typeof t.overlay === "boolean" ? { metrics: [...t.metrics], overlay: t.overlay, ...(t.kind === "bar" || t.kind === "line" ? { kind: t.kind } : {}), ...(typeof t.windowSize === "number" && Number.isInteger(t.windowSize) && t.windowSize > 0 ? { windowSize: t.windowSize } : {}), ...(typeof t.smooth === "boolean" ? { smooth: t.smooth } : {}) } : null;
}
function parseHeat(v: unknown): HeatmapSettings | null {
  const h = asObj(v);
  if (!h || !isStrings(h.metrics)) return null;
  return {
    metrics: [...h.metrics],
    ...(typeof h.confidence === "number" && CONFIDENCE_LEVELS.includes(h.confidence) ? { confidence: h.confidence } : {}),
    ...(isStrings(h.hidden) && h.hidden.length > 0 ? { hidden: [...h.hidden] } : {}),
  };
}
function parseTable(v: unknown): TableSettings | null {
  const t = asObj(v);
  if (!t || !isStrings(t.metrics)) return null;
  const filter = parseTableFilter(t.filter);
  return { metrics: [...t.metrics], ...(filter ? { filter } : {}) };
}
/** 壊れた項目だけ初期値で補ってページ全体の設定を読む。 */
function parseView(raw: unknown, d: DashboardView): DashboardView {
  const o = asObj(raw) ?? {};
  const f = parseFilter(o.filter);
  return { filter: f ? { ...f, performance: f.performance ?? "all" } : d.filter, trend: parseTrend(o.trend) ?? d.trend, heatmap: parseHeat(o.heatmap) ?? d.heatmap, table: parseTable(o.table) ?? d.table };
}
/** 名前付きの項目の一覧を読む(名前が空・値が壊れたものは捨てる)。 */
function parseNamed<T>(v: unknown, parse: (x: unknown) => T | null): NamedView<T>[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: NamedView<T>[] = [];
  for (const item of v) {
    const o = asObj(item);
    const value = o ? parse(o.value) : null;
    if (o && typeof o.name === "string" && o.name.trim() !== "" && value !== null) out.push({ name: o.name, value });
  }
  return out.length > 0 ? out : undefined;
}
/** 保存したダッシュボードの状態を読む。壊れた項目だけ初期値で補う。 */
export async function loadDashboardState(store: KeyValueStore): Promise<DashboardState> {
  const d = defaultDashboard();
  const raw = asObj((await store.load())[DASHBOARD_KEY]);
  if (!raw) return d;
  const state: DashboardState = parseView(raw, d);
  const tpl = asObj(raw.templates);
  if (tpl) {
    const trend = parseNamed(tpl.trend, parseTrend);
    const heatmap = parseNamed(tpl.heatmap, parseHeat);
    if (trend || heatmap) state.templates = { ...(trend ? { trend } : {}), ...(heatmap ? { heatmap } : {}) };
  }
  const presets = parseNamed(raw.presets, (x) => {
    const o = asObj(x);
    return o ? parseView(o, d) : null;
  });
  if (presets) state.presets = presets;
  return state;
}
export async function saveDashboardState(store: KeyValueStore, state: DashboardState): Promise<void> {
  await store.save({ ...(await store.load()), [DASHBOARD_KEY]: JSON.parse(JSON.stringify(state)) });
}

/** 保存した設定(ダッシュボード・グラフの状態)の中の特徴量 ID を、新しい名前に移す(元は変えない)。ヒートマップの非表示の組(pairKey)も並べ直す。 */
export function renameMetricRefs<T>(value: T, from: string, to: string): T {
  const map = (v: unknown): unknown => {
    if (typeof v === "string") {
      if (v === from) return to;
      if (!v.includes("\t")) return v;
      const [a, b] = v.split("\t").map((x) => (x === from ? to : x));
      return a <= b ? `${a}\t${b}` : `${b}\t${a}`;
    }
    if (Array.isArray(v)) return v.map(map);
    if (typeof v === "object" && v !== null) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, map(x)]));
    return v;
  };
  return map(value) as T;
}
