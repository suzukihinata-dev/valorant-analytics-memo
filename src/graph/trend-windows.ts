import type { MatchPoint, MetricId } from "./types";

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
export function buildTrendWindows(_points: MatchPoint[], _metric: MetricId, _count: number): TrendWindow[] {
  throw new Error("Not implemented: T-0459");
}
