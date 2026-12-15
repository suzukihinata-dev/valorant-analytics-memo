import type { MatchPoint, MetricId } from "./types";
import { metricValue } from "./aggregate";

/** 各試合を終点とする集計。値がない窓は count が 0、各統計値が null。 */
export interface TrendWindow {
  end: MatchPoint;
  count: number;
  mean: number | null;
  min: number | null;
  max: number | null;
  median: number | null;
}

/** 時系列順の試合と指標、窓の試合数から各終点の統計を作る。 */
export function buildTrendWindows(points: MatchPoint[], metric: MetricId, count: number): TrendWindow[] {
  if (!Number.isInteger(count) || count < 1) throw new RangeError("試合数は1以上の整数を指定してください");
  return points.map((end, i) => {
    const sorted = points.slice(Math.max(0, i - count + 1), i + 1).map((p) => metricValue(p, metric)).filter((v): v is number => v !== null).sort((a, b) => a - b);
    const n = sorted.length;
    if (n === 0) return { end, count: 0, mean: null, min: null, max: null, median: null };
    return { end, count: n, mean: sorted.reduce((a, b) => a + b, 0) / n, min: sorted[0], max: sorted[n - 1], median: (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2 };
  });
}
