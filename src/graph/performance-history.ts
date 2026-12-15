import type { MatchPoint, MetricId } from "./types";

export type HistoricalPerformance = "out" | "under" | "even" | "unavailable";
export type HistoricalPerformanceFilter = "all" | "out" | "under" | "exclude-out" | "exclude-under";

/** 全履歴を時系列順に受け取り、各試合の直前までで成績を判定する。 */
export function historicalPerformance(_points: MatchPoint[], _metrics: MetricId[]): Map<MatchPoint, HistoricalPerformance> {
  throw new Error("Not implemented: T-0464");
}

/** 算出済みの成績により表示候補を絞る。 */
export function filterHistoricalPerformance(_points: MatchPoint[], _performance: ReadonlyMap<MatchPoint, HistoricalPerformance>, _filter: HistoricalPerformanceFilter): MatchPoint[] {
  throw new Error("Not implemented: T-0464");
}
