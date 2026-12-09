/** scoreboard カード表示のモデル(REQ-042, 044, 045)。基本設計: docs/design/basic/view-graph.md */
import type { MatchResult, ParsedScoreboard } from "../core/types";

export interface CardModel {
  /** 上の段: 結果、スコア、エージェント、マップ。 */
  header: { result?: MatchResult; score?: string; agent?: string; map?: string };
  /** 中の段(大きく): ACS、K/D/A、K/D。 */
  main: { acs?: number; kda?: string; kd?: number };
  /** 下の段: /R の項目などの格子(表示名と値)。値のある項目だけ。 */
  grid: { label: string; value: number }[];
  /** 「読めない行があります(N行目)」。なければ null。 */
  unreadableNotice: string | null;
}

export function buildCardModel(parsed: ParsedScoreboard): CardModel {
  throw new Error("未実装: buildCardModel");
}

/** 結果の色の CSS クラス(勝ち=緑、負け=赤、引き分け=灰色)。色そのものは Obsidian の CSS 変数で styles.css に定義する。 */
export function resultClass(result: MatchResult | undefined): string {
  throw new Error("未実装: resultClass");
}
