/** 集計・絞り込み・並べ替え・指標(REQ-050〜054, 057)。 */
import { loadMatches } from "../core/note";
import { computeDerived, parseScoreboard } from "../core/scoreboard";
import type { NoteStore } from "../core/types";
import type { Condition, Filter, ListMode, MatchPoint, MetricId, MissingFilter } from "./types";

export interface MetricDef { id: MetricId; label: string }
/** 全指標(F4-1 の数値項目 + K/D + custom)。 */
const BASE_METRICS: MetricDef[] = [
  { id: "ps", label: "PS" }, { id: "acs", label: "ACS" }, { id: "kd", label: "K/D" }, { id: "k", label: "キル" }, { id: "d", label: "デス" }, { id: "a", label: "アシスト" },
  { id: "econ", label: "エコレーティング" }, { id: "fb", label: "ファーストブラッド" }, { id: "plants", label: "スパイク設置" },
  { id: "defuses", label: "スパイク解除" }, { id: "trade", label: "トレード" }, { id: "dmg_r", label: "ダメージ/R" },
  { id: "kill_r", label: "調整済みキル/R" }, { id: "death_r", label: "調整済みデス/R" }, { id: "trade_r", label: "トレード/R" },
  { id: "assist_r", label: "アシスト/R" }, { id: "ability_r", label: "補助系使用量/R" }, { id: "plant_r", label: "スパイク設置/R" },
  { id: "defuse_r", label: "スパイク解除/R" },
];

export function allMetrics(custom: string[]): MetricDef[] {
  return [...BASE_METRICS, ...custom.map((name) => ({ id: `custom.${name}`, label: name }))];
}
/** 初期の表示指標(PS、K/D、ダメージ/R、アビリティ/R)。 */
export function defaultMetrics(): MetricId[] {
  return ["ps", "kd", "dmg_r", "ability_r"];
}
/** 勝利の指標の ID。VICTORY=1、DEFEAT=0、ほかは値なし(REQ-111)。 */
export const WIN_METRIC = "win";
const AGENT_PREFIX = "agent:";
const MAP_PREFIX = "map:";
/** 指標の表示名(標準の指標・手入力・勝利・ピック・ステージ)。知らない ID はそのまま。 */
export function metricLabel(id: MetricId, custom: string[] = []): string {
  if (id === WIN_METRIC) return "勝利";
  if (id.startsWith(AGENT_PREFIX)) return `ピック: ${id.slice(AGENT_PREFIX.length)}`;
  if (id.startsWith(MAP_PREFIX)) return `ステージ: ${id.slice(MAP_PREFIX.length)}`;
  if (id.startsWith("custom.")) return id.slice("custom.".length);
  return allMetrics(custom).find((m) => m.id === id)?.label ?? id;
}
/** 試合にあるエージェント(ピック)とマップ(ステージ)を、出てきた順に指標として列挙する。 */
export function categoryMetrics(points: MatchPoint[]): MetricDef[] {
  const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => x !== undefined && x !== ""))];
  return [
    ...uniq(points.map((p) => p.values.agent)).map((a) => ({ id: `${AGENT_PREFIX}${a}`, label: metricLabel(`${AGENT_PREFIX}${a}`) })),
    ...uniq(points.map((p) => p.values.map)).map((m) => ({ id: `${MAP_PREFIX}${m}`, label: metricLabel(`${MAP_PREFIX}${m}`) })),
  ];
}
/** 試合の指標の値。欠けていれば null。K/D は自動計算。 */
export function metricValue(point: MatchPoint, metric: MetricId): number | null {
  const v = point.values;
  if (metric === WIN_METRIC) return v.result === "VICTORY" ? 1 : v.result === "DEFEAT" ? 0 : null;
  if (metric.startsWith(AGENT_PREFIX)) return v.agent === undefined ? null : v.agent === metric.slice(AGENT_PREFIX.length) ? 1 : 0;
  if (metric.startsWith(MAP_PREFIX)) return v.map === undefined ? null : v.map === metric.slice(MAP_PREFIX.length) ? 1 : 0;
  if (metric === "kd") return computeDerived(v).kd;
  if (metric.startsWith("custom.")) return v.custom[metric.slice("custom.".length)] ?? null;
  if (!BASE_METRICS.some((m) => m.id === metric)) return null;
  const x = (v as unknown as Record<string, unknown>)[metric];
  return typeof x === "number" ? x : null;
}
/** 保存先フォルダのノートを読み、試合の通し番号順の MatchPoint にする(サブフォルダ込み)。 */
export async function collectPoints(store: NoteStore, folder: string): Promise<MatchPoint[]> {
  const points: MatchPoint[] = [];
  for (const { day, match, path } of await loadMatches(store, folder)) {
    if (match.scoreboardBody === undefined) continue;
    points.push({ day, matchNumber: match.matchNumber, path, values: parseScoreboard(match.scoreboardBody).values, label: `D${day}-${match.matchNumber}` });
  }
  return points;
}
/** 特徴量の条件を満たすか。metricValue で値が出るものなら何でも使える(標準の指標・手入力・計算・勝利・ピック・ステージ)。値がなければ ≠ だけ満たす。 */
export function matchesCondition(point: MatchPoint, c: Condition): boolean {
  const v = metricValue(point, c.metric);
  if (v === null) return c.op === "!=";
  const eq = Math.abs(v - c.value) < 1e-9;
  return c.op === ">=" ? v >= c.value : c.op === "<=" ? v <= c.value : c.op === "=" ? eq : !eq;
}
/** 選んだ項目のリストで通すか。含める(ホワイトリスト)は選んだものだけ、除く(ブラックリスト)は選んだもの以外(値のない試合は残る)。リストが空なら何も絞らない。 */
export function passesList(list: readonly string[], value: string | undefined, mode: ListMode | undefined): boolean {
  if (list.length === 0) return true;
  return mode === "exclude" ? !list.includes(value ?? "") : list.includes(value ?? "");
}
/** 欠損値の絞り込み: with=選んだ特徴量のどれかが欠損、without=どれも欠損でない。指定がない・特徴量が空なら通す。 */
export function matchesMissing(point: MatchPoint, m: MissingFilter | undefined): boolean {
  if (!m || m.metrics.length === 0) return true;
  const anyMissing = m.metrics.some((id) => metricValue(point, id) === null);
  return m.mode === "with" ? anyMissing : !anyMissing;
}
export function applyFilter(points: MatchPoint[], filter: Filter): MatchPoint[] {
  // 範囲(直近N試合・Day)を先に適用し、そのあとエージェント・マップで絞る(画面の上から下の順)。
  let r = points;
  if (filter.range.kind === "day") {
    const day = filter.range.day;
    r = r.filter((p) => p.day === day);
  } else if (filter.range.kind === "days") {
    const lo = Math.min(filter.range.from, filter.range.to);
    const hi = Math.max(filter.range.from, filter.range.to);
    r = r.filter((p) => p.day >= lo && p.day <= hi);
  } else if (filter.range.kind === "recent") {
    r = r.slice(Math.max(0, r.length - filter.range.count));
  }
  return r.filter((p) => {
    if (!passesList(filter.agents, p.values.agent, filter.agentMode)) return false;
    if (!passesList(filter.maps, p.values.map, filter.mapMode)) return false;
    if (!passesList(filter.results ?? [], p.values.result, filter.resultMode)) return false;
    if (!matchesMissing(p, filter.missing)) return false;
    return (filter.conditions ?? []).every((c) => matchesCondition(p, c));
  });
}
export type SortKey = "match" | "result" | "score" | "diff" | "agent" | "ps" | "acs" | "kda" | "dmg_r" | "ability_r";
/** 一覧表の並べ替え。既定は新しい試合が上。 */
export function sortPoints(points: MatchPoint[], key: SortKey, ascending: boolean): MatchPoint[] {
  const order = new Map(points.map((p, i) => [p, i]));
  const dir = ascending ? 1 : -1;
  const num = (p: MatchPoint): number | null => {
    if (key === "ps" || key === "acs" || key === "dmg_r" || key === "ability_r") return metricValue(p, key);
    if (key === "kda") return metricValue(p, "kd");
    if (key === "diff") return p.values.score_ally !== undefined && p.values.score_enemy !== undefined ? p.values.score_ally - p.values.score_enemy : null;
    return null;
  };
  const str = (p: MatchPoint): string | null => (key === "result" ? p.values.result ?? null : key === "agent" ? p.values.agent ?? null : null);
  const cmp = (a: MatchPoint, b: MatchPoint): number => {
    if (key === "match") return dir * ((order.get(a) as number) - (order.get(b) as number));
    let x: number | string | null;
    let y: number | string | null;
    if (key === "score") {
      x = a.values.score_ally === undefined ? null : a.values.score_ally * 1000 + (a.values.score_enemy ?? 0);
      y = b.values.score_ally === undefined ? null : b.values.score_ally * 1000 + (b.values.score_enemy ?? 0);
    } else if (key === "result" || key === "agent") {
      x = str(a); y = str(b);
    } else {
      x = num(a); y = num(b);
    }
    if (x === null && y === null) return 0;
    if (x === null) return 1; // 値のない試合は昇順・降順どちらでも最後
    if (y === null) return -1;
    return dir * (typeof x === "string" ? x.localeCompare(y as string, "ja") : x - (y as number));
  };
  return [...points].sort(cmp);
}
