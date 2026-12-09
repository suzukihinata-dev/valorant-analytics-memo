/** 指標ごとの SVG 折れ線グラフ(REQ-055, 060)。 */
import type { ChartModel, MatchPoint, MetricId } from "./types";

export interface ChartOptions { width: number; movingAverage: boolean }

/** 縦軸の範囲(最小・最大に幅の10%、下端は0未満にしない、全部同じ値なら±1)と3本の目盛り。 */
export function computeAxis(values: number[]): { min: number; max: number; ticks: number[] } {
  if (values.length === 0) return { min: 0, max: 1, ticks: [0, 0.5, 1] };
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  let min: number;
  let max: number;
  if (lo === hi) {
    min = lo - 1;
    max = hi + 1;
  } else {
    const pad = (hi - lo) * 0.1;
    min = lo - pad;
    max = hi + pad;
  }
  min = Math.max(0, min);
  return { min, max, ticks: [min, (min + max) / 2, max] };
}
/** 横軸の目盛りのラベル(`D2-3`)。70px 未満は間引き、最初と最後は必ず表示、360px 未満は出さない。 */
export function xTickLabels(points: MatchPoint[], width: number): (string | null)[] {
  throw new Error("未実装: xTickLabels");
}
export function buildChartModel(points: MatchPoint[], metric: MetricId, options: ChartOptions): ChartModel {
  throw new Error("未実装: buildChartModel");
}
/** ChartModel を SVG 文字列にする(ライブラリなし、色は Obsidian の CSS 変数)。 */
export function renderChartSvg(model: ChartModel): string {
  throw new Error("未実装: renderChartSvg");
}
