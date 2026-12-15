/** scoreboard カード表示のモデル(REQ-042, 044, 045)。基本設計: docs/design/basic/view-graph.md */
import type { RoundRecord } from "../core/rounds";
import { computeDerived } from "../core/scoreboard";
import type { MatchResult, ParsedScoreboard, ScoreboardValues } from "../core/types";
import { allMetrics, metricValue } from "../graph/aggregate";
import { buildRadarModel, type RadarModel } from "../graph/radar";
import { LOWER_IS_BETTER, classifyCell, metricStats, performanceClass } from "../graph/stats";
import { chronological, historicalScores, matchKey, type HistoricalPerformance } from "../graph/performance-history";
import type { MatchPoint } from "../graph/types";

export interface CardModel {
  /** 上の段: 結果、スコア、エージェント、マップ。 */
  header: { result?: MatchResult; score?: string; agent?: string; map?: string; mode?: string; rank?: string };
  /** 中の段(大きく): PS、ACS(値があれば)、K/D/A、K/D。 */
  main: { ps?: number; acs?: number; kda?: string; kd?: number };
  /** ラウンドごとの勝敗(攻撃/防衛。あるときだけ。T-0341 で追加)。 */
  rounds?: RoundRecord[];
  /** 下の段: /R の項目などの格子(表示名と値)。値のある項目だけ。 */
  grid: { label: string; value: number }[];
  /** 「読めない行があります(N行目)」。なければ null。 */
  unreadableNotice: string | null;
  /** 「不明」と表示するキー(result、score、agent、map、ps、kda など)。なければ空配列。 */
  unknown?: string[];
}

const GRID: { key: keyof ScoreboardValues; label: string }[] = [
  { key: "dmg_r", label: "ダメージ/R" }, { key: "kill_r", label: "調整済みキル/R" }, { key: "death_r", label: "調整済みデス/R" },
  { key: "trade_r", label: "トレード/R" }, { key: "assist_r", label: "アシスト/R" }, { key: "ability_r", label: "補助系使用量/R" },
  { key: "plant_r", label: "スパイク設置/R" }, { key: "defuse_r", label: "スパイク解除/R" },
];

export function buildCardModel(parsed: ParsedScoreboard): CardModel {
  const v = parsed.values;
  const header: CardModel["header"] = {};
  if (v.result !== undefined) header.result = v.result;
  if (v.score_ally !== undefined && v.score_enemy !== undefined) header.score = `${v.score_ally}-${v.score_enemy}`;
  if (v.agent !== undefined) header.agent = v.agent;
  if (v.mode !== undefined && v.mode !== "") header.mode = v.mode;
  if (v.rank !== undefined && v.rank !== "") header.rank = v.rr !== undefined ? `${v.rank} (RR ${v.rr})` : v.rank;
  if (v.map !== undefined) header.map = v.map;
  const main: CardModel["main"] = {};
  if (v.ps !== undefined) main.ps = v.ps;
  if (v.acs !== undefined) main.acs = v.acs;
  if (v.k !== undefined && v.d !== undefined && v.a !== undefined) main.kda = `${v.k}/${v.d}/${v.a}`;
  const kd = computeDerived(v).kd;
  if (kd !== null) main.kd = kd;
  const grid = GRID.filter((g) => typeof v[g.key] === "number").map((g) => ({ label: g.label, value: v[g.key] as number }));
  // AFK は、いた試合にだけ出す(0人・不明は出さない)
  if ((v.afk_ally ?? 0) > 0) grid.push({ label: "味方のAFK", value: v.afk_ally as number });
  if ((v.afk_enemy ?? 0) > 0) grid.push({ label: "敵のAFK", value: v.afk_enemy as number });
  const unreadableNotice = parsed.unreadable.length > 0 ? `読めない行があります(${parsed.unreadable[0].line}行目)` : null;
  // 「不明」と表示するキー(score・kda は構成する値のどれかが不明のとき)
  const unknown = [...new Set((v.unknown ?? []).map((k) => (k === "score_ally" || k === "score_enemy" ? "score" : k === "k" || k === "d" || k === "a" ? "kda" : k)))];
  return { header, main, grid, unreadableNotice, unknown, ...(v.rounds && v.rounds.length > 0 ? { rounds: v.rounds } : {}) };
}

/** 結果の色の CSS クラス(勝ち=緑、負け=赤、引き分け=灰色)。色そのものは Obsidian の CSS 変数で styles.css に定義する。 */
export function resultClass(result: MatchResult | undefined): string {
  switch (result) {
    case "VICTORY": return "mm-result-win";
    case "DEFEAT": return "mm-result-loss";
    case "DRAW": return "mm-result-draw";
    default: return "mm-result-none";
  }
}

/** この試合と直近10試合の平均の比較の1行(値のない指標は value・dayAvg・diff が null)。 */
export interface CompareRow {
  id: string; label: string; value: number | null; dayAvg: number | null; diff: number | null; unknown: boolean;
  /** 直近10試合の平均との比較の色(good=緑、bad=赤)。標準偏差1つ分以上の差なら strong(良いほうは▲、悪いほうは▼)。 */
  tone?: "good" | "bad" | "neutral";
  strong?: boolean;
}
export interface MatchCompare {
  rows: CompareRow[];
  radar: RadarModel;
  /** この試合の成績(その試合より前の全履歴と比べて、out=アウトパフォーム、under=アンダーパフォーム、even=どちらでもない、unavailable=判定対象外。T-0469)。 */
  performance?: HistoricalPerformance;
  /** 成績の点数(各指標の「その試合より前の平均との差を標準偏差で数えた値」の足し引きの合計。+1 超でアウト、-1 未満でアンダー。T-0436・T-0469) */
  performanceScore?: number;
}
const COMPARE_METRICS = ["ps", "kd", "dmg_r", "ability_r", "trade_r", "assist_r"];
/** 比較の基準にする試合数(その試合を含む直近の試合。T-0373 で Day から変更)。 */
export const RECENT_COMPARE_SIZE = 10;
const RADAR_LABELS: Record<string, string> = { all: `直近${RECENT_COMPARE_SIZE}試合の平均`, match: "この試合" };
/** その試合を含む、直近 size 試合(通し番号順の points から。Day をまたぐ)。試合が見つからなければ空。 */
export function recentMatches(points: MatchPoint[], path: string, matchNumber: number, size = RECENT_COMPARE_SIZE): MatchPoint[] {
  const i = points.findIndex((p) => p.path === path && p.matchNumber === matchNumber);
  return i < 0 ? [] : points.slice(Math.max(0, i - size + 1), i + 1);
}
/**
 * この試合と直近の試合の平均の比較表とレーダーのモデル。dayPoints は比較の基準の試合(recentMatches の結果)。path があれば、同じ試合番号の別の Day と取り違えない。
 * 成績は history(全履歴)で、その試合より前の試合だけを基準に判定する。history がなければ推測せず unavailable(T-0469)。
 */
export function buildMatchCompare(dayPoints: MatchPoint[], matchNumber: number, custom: string[] = [], path?: string, history?: MatchPoint[]): MatchCompare {
  const target = dayPoints.find((p) => p.matchNumber === matchNumber && (path === undefined || p.path === path));
  const defs = allMetrics(custom);
  const unknownOf = (id: string, p: MatchPoint | undefined) => (id === "kd" ? ["k", "d"] : [id]).some((k) => p?.values.unknown?.includes(k));
  const rows = COMPARE_METRICS.map((id): CompareRow => {
    const value = target ? metricValue(target, id) : null;
    const present = dayPoints.map((p) => metricValue(p, id)).filter((v): v is number => v !== null);
    const dayAvg = present.length === 0 ? null : present.reduce((a, b) => a + b, 0) / present.length;
    const stats = metricStats(dayPoints, id);
    const lower = LOWER_IS_BETTER.includes(id);
    const c = classifyCell(value, stats, lower);
    const strong = c.tone === "good" ? c.strong : c.tone === "bad" ? classifyCell(value, stats, !lower).strong : false; // 悪いほうは、向きを逆にして強く良いなら強く悪い
    return { id, label: defs.find((m) => m.id === id)?.label ?? id, value, dayAvg, diff: value !== null && dayAvg !== null ? value - dayAvg : null, unknown: value === null && unknownOf(id, target), tone: c.tone, strong };
  });
  const scored = target && history ? [...historicalScores(chronological(history), COMPARE_METRICS)].find(([p]) => matchKey(p) === matchKey(target)) : undefined;
  const performanceScore = scored?.[1] ?? undefined;
  const performance: HistoricalPerformance | undefined = !target ? undefined : performanceScore === undefined ? "unavailable" : performanceClass(performanceScore);
  const radar = buildRadarModel(dayPoints, { metrics: COMPARE_METRICS, recent: 1, match: target ? `${target.path}#${target.matchNumber}` : null }, custom);
  return { rows, performance, ...(performanceScore === undefined ? {} : { performanceScore }), radar: { ...radar, series: radar.series.filter((s) => s.key !== "recent").map((s) => ({ ...s, label: RADAR_LABELS[s.key] ?? s.label })) } };
}
