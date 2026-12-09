/** AI 用コピーの文章の組み立て(REQ-070〜072)。基本設計: docs/design/basic/ai-settings.md */
import type { MatchPoint } from "../graph/types";

export interface MatchTexts {
  /** `### 分析` の本文(なければ空文字)。 */
  analysis: string;
  /** `### ブリーフィング` の本文。 */
  briefing: string;
  /** scoreboard ブロックの本文。 */
  scoreboard: string;
}

/** 依頼文の初期値(設定で編集できる)。 */
export function defaultInstruction(): string {
  throw new Error("未実装: defaultInstruction");
}
/** 試合セクションの Markdown から、分析・ブリーフィング・対戦結果を取り出す。 */
export function extractTexts(sectionText: string): MatchTexts {
  throw new Error("未実装: extractTexts");
}
/** 選んだ試合の1つ前(同じ Day の中、最初の試合なら前の Day の最後)。なければ null。 */
export function previousMatch(points: MatchPoint[], target: MatchPoint): MatchPoint | null {
  throw new Error("未実装: previousMatch");
}
/** 「前の試合の分析 → ブリーフィング → 対戦結果」の順に並べ、依頼文を付けた文章を作る。 */
export function buildAiText(previous: MatchTexts | null, current: MatchTexts, instruction: string): string {
  throw new Error("未実装: buildAiText");
}
