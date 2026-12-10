/** レーダーチャート(REQ-062)。基本設計: docs/design/basic/view-graph.md */
import type { MatchPoint, RadarSettings } from "./types";

export interface RadarAxis { id: string; label: string; /** 絞り込み後の試合での最大値(100% の値)。値がなければ 0。 */ max: number }
export interface RadarSeries {
  key: "all" | "recent" | "match";
  label: string;
  /** 軸ごとの 0〜1(値のない軸は 0)。 */
  values: number[];
}
export interface RadarModel {
  /** 描画の一辺(正方形)。 */
  size: number;
  axes: RadarAxis[];
  series: RadarSeries[];
}

/** 初期の設定(PS・K/D・ダメージ/R・アビリティ/R・トレード/R・アシスト/R、直近5試合、選んだ試合なし)。T-0213 のスタブ。 */
export function defaultRadar(): RadarSettings {
  throw new Error("not implemented");
}
/** 軸ごとに最大値を 100% にそろえ、全体の平均・直近N試合の平均・選んだ試合の系列を作る。T-0213 のスタブ。 */
export function buildRadarModel(_points: MatchPoint[], _settings: RadarSettings, _custom?: string[]): RadarModel {
  throw new Error("not implemented");
}
/** RadarModel を SVG 文字列にする(ライブラリなし、色は Obsidian の CSS 変数)。T-0213 のスタブ。 */
export function renderRadarSvg(_model: RadarModel): string {
  throw new Error("not implemented");
}
