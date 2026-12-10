/** 更新の間引きと、画面の状態の保存(REQ-054, 058)。 */
import { defaultMetrics } from "./aggregate";
import { CONFIDENCE_LEVELS } from "./stats";
import type { KeyValueStore } from "../wizard/types";
import type { MatchResult } from "../core/types";
import type { Condition, DashboardState, Filter, GraphViewState, TableFilter } from "./types";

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
  if (f.performance === "out" || f.performance === "under") filter.performance = f.performance;
  const results = parseResults(f.results);
  if (results) filter.results = results;
  const conditions = parseConditions(f.conditions);
  if (conditions) filter.conditions = conditions;
  return filter;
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
  if (o.performance === "out" || o.performance === "under") f.performance = o.performance;
  const conditions = parseConditions(o.conditions);
  if (conditions) f.conditions = conditions;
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
/** 保存したダッシュボードの状態を読む。壊れた項目だけ初期値で補う。 */
export async function loadDashboardState(store: KeyValueStore): Promise<DashboardState> {
  const d = defaultDashboard();
  const raw = (await store.load())[DASHBOARD_KEY];
  if (typeof raw !== "object" || raw === null) return d;
  const o = raw as Record<string, unknown>;
  const trend = o.trend as Record<string, unknown> | undefined;
  const heat = o.heatmap as Record<string, unknown> | undefined;
  const table = o.table as Record<string, unknown> | undefined;
  return {
    filter: ((f) => (f ? { ...f, performance: f.performance ?? "all" } : d.filter))(parseFilter(o.filter)),
    trend: trend && isStrings(trend.metrics) && typeof trend.overlay === "boolean" ? { metrics: [...trend.metrics], overlay: trend.overlay, ...(trend.kind === "bar" || trend.kind === "line" ? { kind: trend.kind } : {}) } : d.trend,
    heatmap: heat && isStrings(heat.metrics)
      ? {
        metrics: [...heat.metrics],
        ...(typeof heat.confidence === "number" && CONFIDENCE_LEVELS.includes(heat.confidence) ? { confidence: heat.confidence } : {}),
        ...(isStrings(heat.hidden) && heat.hidden.length > 0 ? { hidden: [...heat.hidden] } : {}),
      }
      : d.heatmap,
    table: table && isStrings(table.metrics) ? { metrics: [...table.metrics], ...(parseTableFilter(table.filter) ? { filter: parseTableFilter(table.filter) } : {}) } : d.table,
  };
}
export async function saveDashboardState(store: KeyValueStore, state: DashboardState): Promise<void> {
  await store.save({ ...(await store.load()), [DASHBOARD_KEY]: JSON.parse(JSON.stringify(state)) });
}
