/** 集計・絞り込み・並べ替え・指標(REQ-050〜054, 057)。 */
import { parseDayLevel, parseDayNumber } from "../core/day";
import { rankTier } from "../core/ranks";
import { loadMatches } from "../core/note";
import { computeDerived, parseScoreboard } from "../core/scoreboard";
import type { NoteStore } from "../core/types";
import { summarizeRounds } from "../core/rounds";
import { parseTeam } from "../core/team";
import type { Condition, Filter, MatchPoint, MetricId, MissingFilter } from "./types";

export interface MetricDef { id: MetricId; label: string }
/** 全指標(F4-1 の数値項目 + K/D + custom)。 */
const BASE_METRICS: MetricDef[] = [
  { id: "ps", label: "PS" }, { id: "acs", label: "ACS" }, { id: "kd", label: "K/D" }, { id: "k", label: "キル" }, { id: "d", label: "デス" }, { id: "a", label: "アシスト" },
  { id: "econ", label: "エコレーティング" }, { id: "fb", label: "ファーストブラッド" }, { id: "plants", label: "スパイク設置" },
  { id: "defuses", label: "スパイク解除" }, { id: "trade", label: "トレード" }, { id: "dmg_r", label: "ダメージ/R" },
  { id: "kill_r", label: "調整済みキル/R" }, { id: "death_r", label: "調整済みデス/R" }, { id: "trade_r", label: "トレード/R" },
  { id: "assist_r", label: "アシスト/R" }, { id: "ability_r", label: "補助系使用量/R" }, { id: "plant_r", label: "スパイク設置/R" },
  { id: "defuse_r", label: "スパイク解除/R" },
  { id: "atk_w", label: "攻撃ラウンド勝ち" }, { id: "atk_l", label: "攻撃ラウンド負け" }, { id: "def_w", label: "防衛ラウンド勝ち" }, { id: "def_l", label: "防衛ラウンド負け" },
  { id: "atk_wr", label: "攻撃勝率(%)" }, { id: "def_wr", label: "防衛勝率(%)" },
  { id: "rank_tier", label: "ランク(段階)" }, { id: "rr", label: "RR" }, { id: "afk_ally", label: "味方のAFK人数" }, { id: "afk_enemy", label: "敵のAFK人数" }, { id: "afk_net", label: "AFKの有利さ(敵−味方)" },
  { id: "team_ps", label: "味方平均PS(自分を除く)" }, { id: "enemy_ps", label: "敵平均PS" }, { id: "ps_gap", label: "PS差(味方−敵)" },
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
/** 味方(自分を除く他のメンバー。自分の成績に左右されないよう)と敵の平均PS、その差と、平均に対する差の割合(%)。どちらかの PS がなければ null。 */
export function strengthOf(point: MatchPoint): { ally: number; enemy: number; gap: number; gapPct: number } | null {
  const avg = (xs: (number | undefined)[]): number | null => {
    const v = xs.filter((x): x is number => typeof x === "number");
    return v.length === 0 ? null : v.reduce((a, b) => a + b, 0) / v.length;
  };
  const ally = avg((point.team ?? []).map((m) => m.ps));
  const enemy = avg((point.enemy ?? []).map((m) => m.ps));
  if (ally === null || enemy === null) return null;
  const mean = (ally + enemy) / 2;
  return { ally, enemy, gap: ally - enemy, gapPct: mean === 0 ? 0 : ((ally - enemy) / mean) * 100 };
}
/** 試合の指標の値。欠けていれば null。K/D は自動計算。 */
export function metricValue(point: MatchPoint, metric: MetricId): number | null {
  const v = point.values;
  if (metric === "rank_tier") return rankTier(v.rank);
  if (metric === "afk_net") {
    // 敵の AFK 人数 − 味方の AFK 人数(正なら自軍に有利)。片方だけ入力なら、もう片方は 0 とみなす
    return v.afk_ally === undefined && v.afk_enemy === undefined ? null : (v.afk_enemy ?? 0) - (v.afk_ally ?? 0);
  }
  if (metric === "team_ps" || metric === "enemy_ps" || metric === "ps_gap") {
    const s = strengthOf(point);
    return s === null ? null : metric === "team_ps" ? s.ally : metric === "enemy_ps" ? s.enemy : s.gap;
  }
  if (/^(atk|def)_(w|l|wr)$/.test(metric)) {
    // ラウンドごとの記録(攻撃/防衛)から出す特徴量。記録がなければ値なし
    if (!v.rounds || v.rounds.length === 0) return null;
    const s = summarizeRounds(v.rounds);
    const side = metric.startsWith("atk") ? s.atk : s.def;
    if (metric.endsWith("_wr")) return side.w + side.l === 0 ? null : (side.w / (side.w + side.l)) * 100;
    return metric.endsWith("_w") ? side.w : side.l;
  }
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
    points.push({
      day, matchNumber: match.matchNumber, path, values: parseScoreboard(match.scoreboardBody).values, label: `D${day}-${match.matchNumber}`,
      ...(match.teamBody ? { team: parseTeam(match.teamBody).members } : {}),
      ...(match.enemyBody ? { enemy: parseTeam(match.enemyBody).members } : {}),
    });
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
    if (filter.agents.length > 0 && !filter.agents.includes(p.values.agent ?? "")) return false;
    if (filter.modes && filter.modes.length > 0 && !filter.modes.includes(p.values.mode ?? "")) return false;
    if (filter.maps.length > 0 && !filter.maps.includes(p.values.map ?? "")) return false;
    if (filter.results && filter.results.length > 0 && !filter.results.includes(p.values.result as never)) return false;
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

/** Day ごとのプレーヤーレベル(Day ノートの `レベル: N`。T-0391)。 */
export interface LevelEntry { day: number; level: number; path: string }
/** 保存先フォルダの Day ノートから、レベルのある Day だけを Day 番号順に集める。 */
export async function collectLevels(store: NoteStore, folder: string): Promise<LevelEntry[]> {
  const out: LevelEntry[] = [];
  for (const path of await store.listNotes(folder)) {
    const day = parseDayNumber(path);
    if (day === null) continue;
    const level = parseDayLevel(await store.read(path));
    if (level !== null) out.push({ day, level, path });
  }
  return out.sort((a, b) => a.day - b.day);
}
/** レベルの推移のグラフ用に、Day ごとの点にする(値は custom.レベル)。 */
export const LEVEL_METRIC = "custom.レベル";
export function levelPoints(levels: LevelEntry[]): MatchPoint[] {
  return levels.map((e) => ({ day: e.day, matchNumber: 0, path: e.path, label: `Day ${e.day}`, values: { custom: { レベル: e.level }, unknown: [] } as MatchPoint["values"] }));
}
