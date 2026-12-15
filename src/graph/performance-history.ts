/** 過去の試合だけを基準にした成績判定(T-0469)。詳細設計: docs/design/detail/performance-history.md */
import { metricValue } from "./aggregate";
import { LOWER_IS_BETTER, performanceClass } from "./stats";
import type { MatchPoint, MetricId } from "./types";

export type HistoricalPerformance = "out" | "under" | "even" | "unavailable";
export type HistoricalPerformanceFilter = "all" | "out" | "under" | "exclude-out" | "exclude-under";

/** 判定に必要な過去の試合数。これより前の試合(先頭20試合)は判定対象外。 */
export const HISTORY_MIN_MATCHES = 20;

/** 過去の値の平均・母分散を1試合ずつ足していく(Welford 法。同じ値だけなら分散はちょうど0)。 */
class RunningStats {
  n = 0;
  mean = 0;
  private m2 = 0;
  add(v: number): void {
    this.n++;
    const d = v - this.mean;
    this.mean += d / this.n;
    this.m2 += d * (v - this.mean);
  }
  get std(): number { return this.n === 0 ? 0 : Math.sqrt(this.m2 / this.n); }
}

/**
 * 全履歴を時系列順に受け取り、各試合の成績の点数(標準化した差の合計。良い向きが正)を、その試合より前の試合だけで出す。
 * 先頭20試合は null。各指標は、対象の値・過去の有効値2つ以上・標準偏差が0でないときだけ合計に加える。加えた指標がなければ null。
 */
export function historicalScores(points: MatchPoint[], metrics: MetricId[]): Map<MatchPoint, number | null> {
  const out = new Map<MatchPoint, number | null>();
  const stats = metrics.map(() => new RunningStats());
  points.forEach((p, i) => {
    const values = metrics.map((id) => metricValue(p, id));
    if (i < HISTORY_MIN_MATCHES) out.set(p, null);
    else {
      let sum = 0;
      let used = 0;
      metrics.forEach((id, j) => {
        const v = values[j];
        const s = stats[j];
        if (v === null || s.n < 2 || s.std === 0) return;
        sum += (LOWER_IS_BETTER.includes(id) ? s.mean - v : v - s.mean) / s.std;
        used++;
      });
      out.set(p, used === 0 ? null : sum);
    }
    values.forEach((v, j) => { if (v !== null) stats[j].add(v); });
  });
  return out;
}

/** 全履歴を時系列順に受け取り、各試合をその試合より前の試合だけで判定する。点数が出せない試合は unavailable、それ以外は合計 +1 超で out、-1 未満で under。 */
export function historicalPerformance(points: MatchPoint[], metrics: MetricId[]): Map<MatchPoint, HistoricalPerformance> {
  const out = new Map<MatchPoint, HistoricalPerformance>();
  for (const [p, score] of historicalScores(points, metrics)) out.set(p, score === null ? "unavailable" : performanceClass(score));
  return out;
}

/** グラフの指標ごとの強調。out=良い向きに標準偏差1つ分以上、under=悪い向きに標準偏差1つ分以上、null=どちらでもない・判定できない。 */
export type MetricMark = "out" | "under" | null;
/**
 * 全履歴を時系列順に受け取り、各試合のある指標を、その試合より前の同じ指標の値(平均・母標準偏差)で判定する(グラフの強調)。
 * 先頭20試合・値がない・過去の有効値2つ未満・標準偏差0は null。小さいほど良い指標は向きを逆にする。キーは path と試合番号。
 */
export function historicalMetricMarks(points: MatchPoint[], metric: MetricId): Map<string, MetricMark> {
  const out = new Map<string, MetricMark>();
  const s = new RunningStats();
  const lower = LOWER_IS_BETTER.includes(metric);
  points.forEach((p, i) => {
    const v = metricValue(p, metric);
    let mark: MetricMark = null;
    if (i >= HISTORY_MIN_MATCHES && v !== null && s.n >= 2 && s.std > 0) {
      const d = lower ? s.mean - v : v - s.mean;
      mark = d > 0 && d >= s.std ? "out" : d < 0 && -d >= s.std ? "under" : null;
    }
    out.set(matchKey(p), mark);
    if (v !== null) s.add(v);
  });
  return out;
}

/** 履歴の時系列順(Day → 試合番号 → パス)にそろえた新しい配列。元の配列は変えない。 */
export function chronological(points: readonly MatchPoint[]): MatchPoint[] {
  return [...points].sort((a, b) => a.day - b.day || a.matchNumber - b.matchNumber || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** 履歴と表示対象を対応付けるキー(path と試合番号。同じ試合番号の別 Day を区別する)。 */
export const matchKey = (p: Pick<MatchPoint, "path" | "matchNumber">) => `${p.path}\u0000${p.matchNumber}`;
const keyIndex = new WeakMap<ReadonlyMap<MatchPoint, HistoricalPerformance>, Map<string, HistoricalPerformance>>();
/** 表示対象の試合の成績。履歴とは別のオブジェクトでも path と試合番号で対応付ける。履歴にない試合は unavailable。 */
export function performanceOfMatch(performance: ReadonlyMap<MatchPoint, HistoricalPerformance>, target: Pick<MatchPoint, "path" | "matchNumber">): HistoricalPerformance {
  let index = keyIndex.get(performance);
  if (!index) {
    index = new Map([...performance].map(([p, v]) => [matchKey(p), v]));
    keyIndex.set(performance, index);
  }
  return index.get(matchKey(target)) ?? "unavailable";
}

/** 算出済みの成績により表示候補を絞る。除く(exclude-*)は指定した成績だけ除き、対象外と平均的を残す。のみ(out・under)は指定した成績だけ残す。 */
export function filterHistoricalPerformance(points: MatchPoint[], performance: ReadonlyMap<MatchPoint, HistoricalPerformance>, filter: HistoricalPerformanceFilter): MatchPoint[] {
  if (filter === "all") return points;
  const of = (p: MatchPoint) => performance.get(p) ?? performanceOfMatch(performance, p);
  if (filter === "exclude-out") return points.filter((p) => of(p) !== "out");
  if (filter === "exclude-under") return points.filter((p) => of(p) !== "under");
  return points.filter((p) => of(p) === filter);
}
