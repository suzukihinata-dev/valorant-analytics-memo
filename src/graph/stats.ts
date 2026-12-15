/** 特徴量の統計・相関・色分け(REQ-103, 106)。基本設計: docs/design/basic/view-graph.md */
import { applyFilter, matchesCondition, matchesMissing, metricLabel, metricValue } from "./aggregate";
import type { Filter, MatchPoint, MetricId, TableFilter } from "./types";
import { chronological, filterHistoricalPerformance, historicalPerformance } from "./performance-history";

export interface MetricStats {
  /** 値のある試合の数。 */
  n: number;
  /** 平均(値がなければ null)。 */
  mean: number | null;
  /** 標準偏差(母集団。試合が2つ未満なら null)。 */
  std: number | null;
}
/** 小さいほうが良い指標(デス数・調整済みデス/R)。色分けの向きを逆にする。 */
export const LOWER_IS_BETTER: readonly string[] = ["d", "death_r"];

const valuesOf = (points: MatchPoint[], metric: MetricId): number[] => points.map((p) => metricValue(p, metric)).filter((v): v is number => v !== null);

/** 試合の集合での、ある指標の統計。 */
export function metricStats(points: MatchPoint[], metric: MetricId, _custom: string[] = []): MetricStats {
  const vals = valuesOf(points, metric);
  if (vals.length === 0) return { n: 0, mean: null, std: null };
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const std = vals.length < 2 ? null : Math.sqrt(vals.reduce((a, v) => a + (v - mean) ** 2, 0) / vals.length);
  return { n: vals.length, mean, std };
}

export interface CorrelationMatrix {
  metrics: { id: string; label: string }[];
  /** ピアソンの相関係数 r(-1〜1)。同時に値のある試合が3未満の組は null。対角線は、値が3つ以上あれば 1。 */
  r: (number | null)[][];
  /** 組ごとの、どちらの値もある試合の数。 */
  n: number[][];
}

/** 2つの系列(同じ長さ)のピアソンの r。分散が 0 なら null。 */
function pearson(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return null;
  return Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
}

/** 指標の組ごとの相関行列。 */
export function correlationMatrix(points: MatchPoint[], metrics: MetricId[], custom: string[] = []): CorrelationMatrix {
  const cols = metrics.map((id) => points.map((p) => metricValue(p, id)));
  const size = metrics.length;
  const r: (number | null)[][] = Array.from({ length: size }, () => Array<number | null>(size).fill(null));
  const n: number[][] = Array.from({ length: size }, () => Array<number>(size).fill(0));
  for (let i = 0; i < size; i++) {
    for (let j = i; j < size; j++) {
      const xs: number[] = [];
      const ys: number[] = [];
      cols[i].forEach((v, k) => {
        const w = cols[j][k];
        if (v !== null && w !== null) { xs.push(v); ys.push(w); }
      });
      const value = i === j ? (xs.length >= 3 ? 1 : null) : xs.length >= 3 ? pearson(xs, ys) : null;
      r[i][j] = r[j][i] = value;
      n[i][j] = n[j][i] = xs.length;
    }
  }
  return { metrics: metrics.map((id) => ({ id, label: metricLabel(id, custom) })), r, n };
}

export interface CellClass { tone: "good" | "bad" | "neutral"; strong: boolean }
/** セルの色分け: 平均を上回れば good、下回れば bad(lowerIsBetter なら逆)。良いほうに標準偏差1つ分以上なら strong。 */
export function classifyCell(value: number | null, stats: MetricStats, lowerIsBetter = false): CellClass {
  if (value === null || stats.mean === null) return { tone: "neutral", strong: false };
  const d = lowerIsBetter ? stats.mean - value : value - stats.mean;
  if (d === 0) return { tone: "neutral", strong: false };
  if (d < 0) return { tone: "bad", strong: false };
  return { tone: "good", strong: stats.std !== null && stats.std > 0 && d >= stats.std };
}

export type Performance = "out" | "under" | "even";
/** 平均との差を標準偏差で数えた値(良い向きが正。デス数などは逆向き)。標準偏差が出せない・値がなければ 0。 */
const zScore = (value: number | null, stats: MetricStats, lowerIsBetter: boolean): number =>
  value === null || stats.mean === null || stats.std === null || stats.std === 0 ? 0 : (lowerIsBetter ? stats.mean - value : value - stats.mean) / stats.std;
/**
 * 試合ごとの成績の点数: 選んだ特徴量それぞれの「平均との差を標準偏差で数えた値(良い向きが正)」を足し引きした合計(T-0436)。
 * 平均と標準偏差は、渡した試合から出す。
 */
export function performanceScores(points: MatchPoint[], metrics: MetricId[]): Map<MatchPoint, number> {
  const stats = metrics.map((id) => metricStats(points, id));
  const out = new Map<MatchPoint, number>();
  for (const p of points) {
    out.set(p, metrics.reduce((sum, id, i) => sum + zScore(metricValue(p, id), stats[i], LOWER_IS_BETTER.includes(id)), 0));
  }
  return out;
}
/** 合計が +1 を超えればアウトパフォーム(out)、-1 を下回ればアンダーパフォーム(under)、それ以外は平均的(even)。 */
export const PERFORMANCE_THRESHOLD = 1;
export function performanceClass(score: number): Performance {
  return score > PERFORMANCE_THRESHOLD + 1e-9 ? "out" : score < -PERFORMANCE_THRESHOLD - 1e-9 ? "under" : "even";
}
/**
 * 試合ごとの成績。選んだ特徴量の「標準偏差の足し引きの合計」が +1 を超えれば out、-1 を下回れば under、それ以外は even。
 * 良い指標と悪い指標が混ざっても、合計で決まる(1つの指標だけなら、「標準偏差1つ分以上」と同じ)。
 */
export function performanceOf(points: MatchPoint[], metrics: MetricId[]): Map<MatchPoint, Performance> {
  const out = new Map<MatchPoint, Performance>();
  for (const [p, score] of performanceScores(points, metrics)) out.set(p, performanceClass(score));
  return out;
}
/** ダッシュボードの絞り込み: 期間・ピック・ステージで絞り、成績で絞る(REQ-113)。成績は絞り込む前の全履歴で、その試合より前の試合だけを基準に判定する(T-0469)。 */
export function applyDashboardFilter(points: MatchPoint[], filter: Filter, metrics: MetricId[]): MatchPoint[] {
  const base = applyFilter(points, filter);
  const want = filter.performance ?? "all";
  if (want === "all") return base;
  return filterHistoricalPerformance(base, historicalPerformance(chronological(points), metrics), want);
}

/** 信頼区間の水準(%)。 */
export const CONFIDENCE_LEVELS: readonly number[] = [80, 90, 95, 99];
const Z_CRIT: Record<number, number> = { 80: 1.2816, 90: 1.6449, 95: 1.96, 99: 2.5758 };
/** 相関係数 r の n% 信頼区間(フィッシャーの z 変換。標準誤差 1/√(n-3))。n が4未満は null、r=±1 は幅0(REQ-116)。 */
export function correlationInterval(r: number, n: number, level: number): { lo: number; hi: number } | null {
  if (n < 4) return null;
  if (Math.abs(r) >= 1) return { lo: r, hi: r };
  const z = Math.atanh(r);
  const w = (Z_CRIT[level] ?? Z_CRIT[95]) / Math.sqrt(n - 3);
  return { lo: Math.tanh(z - w), hi: Math.tanh(z + w) };
}
/** 区間が0をまたがない(下限が正、または上限が負)とき真。r が出せない・n が4未満は偽。 */
export function isSignificant(r: number | null, n: number, level: number): boolean {
  if (r === null) return false;
  const ci = correlationInterval(r, n, level);
  return ci !== null && (ci.lo > 0 || ci.hi < 0);
}
/** 特徴量の組のキー(順序によらない。ヒートマップの非表示の管理に使う。REQ-117)。 */
export function pairKey(a: string, b: string): string {
  return a <= b ? `${a}\t${b}` : `${b}\t${a}`;
}

/** ある特徴量にカーソルを載せたときの、各特徴量の濃さ(REQ-119)。自分は1、ほかは相関係数の絶対値(最小0.12。r が出せない組も最小)。行列にない特徴量は空。 */
export function relatedOpacity(cm: CorrelationMatrix, id: string): Record<string, number> {
  const i = cm.metrics.findIndex((m) => m.id === id);
  if (i < 0) return {};
  const out: Record<string, number> = {};
  cm.metrics.forEach((m, j) => {
    const r = cm.r[i][j];
    out[m.id] = j === i ? 1 : Math.max(0.12, r === null ? 0 : Math.abs(r));
  });
  return out;
}

/** 試合の一覧表だけのフィルター: 結果・条件・成績(表の特徴量で判定)。成績は history(絞り込む前の全履歴。なければ points)で、その試合より前の試合だけを基準に判定する(T-0469)。 */
export function applyTableFilter(points: MatchPoint[], filter: TableFilter | undefined, metrics: MetricId[], history: MatchPoint[] = points): MatchPoint[] {
  if (!filter) return points;
  let r = points.filter((p) => (!filter.results || filter.results.length === 0 || filter.results.includes(p.values.result as never)) && matchesMissing(p, filter.missing) && (filter.conditions ?? []).every((c) => matchesCondition(p, c)));
  if (filter.performance && filter.performance !== "all") r = filterHistoricalPerformance(r, historicalPerformance(chronological(history), metrics), filter.performance);
  return r;
}

/** 平均より標準偏差1つ分以上悪いか(アンダーパフォーム。デス数などは大きいほど悪い)。値がない・標準偏差が出せないときは偽。 */
export function isUnderperform(value: number | null, stats: MetricStats, lowerIsBetter = false): boolean {
  const c = classifyCell(value, stats, lowerIsBetter);
  return c.tone === "bad" && classifyCell(value, stats, !lowerIsBetter).strong;
}
