/** 集計・絞り込み・並べ替え・指標(REQ-050〜054, 057)。 */
import type { NoteStore } from "../core/types";
import type { Filter, MatchPoint, MetricId } from "./types";

export interface MetricDef { id: MetricId; label: string }
/** 全指標(F4-1 の数値項目 + K/D + custom)。 */
export function allMetrics(custom: string[]): MetricDef[] {
  throw new Error("未実装: allMetrics");
}
/** 初期の表示指標(ACS、K/D、ダメージ/R、アビリティ/R)。 */
export function defaultMetrics(): MetricId[] {
  throw new Error("未実装: defaultMetrics");
}
/** 試合の指標の値。欠けていれば null。K/D は自動計算。 */
export function metricValue(point: MatchPoint, metric: MetricId): number | null {
  throw new Error("未実装: metricValue");
}
/** 保存先フォルダのノートを読み、試合の通し番号順の MatchPoint にする(サブフォルダ込み)。 */
export async function collectPoints(store: NoteStore, folder: string): Promise<MatchPoint[]> {
  throw new Error("未実装: collectPoints");
}
export function applyFilter(points: MatchPoint[], filter: Filter): MatchPoint[] {
  throw new Error("未実装: applyFilter");
}
export type SortKey = "match" | "result" | "score" | "agent" | "acs" | "kda" | "dmg_r" | "ability_r";
/** 一覧表の並べ替え。既定は新しい試合が上。 */
export function sortPoints(points: MatchPoint[], key: SortKey, ascending: boolean): MatchPoint[] {
  throw new Error("未実装: sortPoints");
}
