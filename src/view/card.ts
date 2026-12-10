/** scoreboard カード表示のモデル(REQ-042, 044, 045)。基本設計: docs/design/basic/view-graph.md */
import { computeDerived } from "../core/scoreboard";
import type { MatchResult, ParsedScoreboard, ScoreboardValues } from "../core/types";
import type { MatchPoint } from "../graph/types";
import type { RadarModel } from "../graph/radar";

export interface CardModel {
  /** 上の段: 結果、スコア、エージェント、マップ。 */
  header: { result?: MatchResult; score?: string; agent?: string; map?: string };
  /** 中の段(大きく): PS、ACS(値があれば)、K/D/A、K/D。 */
  main: { ps?: number; acs?: number; kda?: string; kd?: number };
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
  if (v.map !== undefined) header.map = v.map;
  const main: CardModel["main"] = {};
  if (v.ps !== undefined) main.ps = v.ps;
  if (v.acs !== undefined) main.acs = v.acs;
  if (v.k !== undefined && v.d !== undefined && v.a !== undefined) main.kda = `${v.k}/${v.d}/${v.a}`;
  const kd = computeDerived(v).kd;
  if (kd !== null) main.kd = kd;
  const grid = GRID.filter((g) => typeof v[g.key] === "number").map((g) => ({ label: g.label, value: v[g.key] as number }));
  const unreadableNotice = parsed.unreadable.length > 0 ? `読めない行があります(${parsed.unreadable[0].line}行目)` : null;
  // 「不明」と表示するキー(score・kda は構成する値のどれかが不明のとき)
  const unknown = [...new Set((v.unknown ?? []).map((k) => (k === "score_ally" || k === "score_enemy" ? "score" : k === "k" || k === "d" || k === "a" ? "kda" : k)))];
  return { header, main, grid, unreadableNotice, unknown };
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

/** この試合と Day の平均の比較の1行(値のない指標は value・dayAvg・diff が null)。 */
export interface CompareRow { id: string; label: string; value: number | null; dayAvg: number | null; diff: number | null; unknown: boolean }
export interface MatchCompare { rows: CompareRow[]; radar: RadarModel }
/** この試合と Day の平均の比較表とレーダーのモデル。dayPoints はその Day の全試合(T-0224 のスタブ)。 */
export function buildMatchCompare(_dayPoints: MatchPoint[], _matchNumber: number, _custom?: string[]): MatchCompare {
  throw new Error("not implemented");
}
