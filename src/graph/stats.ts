/** 特徴量の統計・相関・色分け(REQ-103, 106)。基本設計: docs/design/basic/view-graph.md */
import type { MatchPoint, MetricId } from "./types";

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

/** 試合の集合での、ある指標の統計。T-0243 のスタブ。 */
export function metricStats(_points: MatchPoint[], _metric: MetricId, _custom?: string[]): MetricStats {
  throw new Error("not implemented");
}

export interface CorrelationMatrix {
  metrics: { id: string; label: string }[];
  /** ピアソンの相関係数 r(-1〜1)。同時に値のある試合が3未満の組は null。対角線は、値が3つ以上あれば 1。 */
  r: (number | null)[][];
  /** 組ごとの、どちらの値もある試合の数。 */
  n: number[][];
}
/** 指標の組ごとの相関行列。T-0243 のスタブ。 */
export function correlationMatrix(_points: MatchPoint[], _metrics: MetricId[], _custom?: string[]): CorrelationMatrix {
  throw new Error("not implemented");
}

export interface CellClass { tone: "good" | "bad" | "neutral"; strong: boolean }
/** セルの色分け: 平均を上回れば good、下回れば bad(lowerIsBetter なら逆)。良いほうに標準偏差1つ分以上なら strong。T-0243 のスタブ。 */
export function classifyCell(_value: number | null, _stats: MetricStats, _lowerIsBetter?: boolean): CellClass {
  throw new Error("not implemented");
}
