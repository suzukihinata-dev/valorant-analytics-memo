/** ウィザードの画面遷移と初期値(REQ-010, 012, 014, 030)。 */
import type { MatchSection } from "../core/types";
import type { StepTemplate, WizardState } from "./types";

/** 仮のテンプレート(F2 の各ステップの欄)。 */
export function defaultTemplates(): StepTemplate[] {
  throw new Error("未実装: defaultTemplates");
}

/** 前の試合から初期値(エージェント・マップの前回値)と何戦目かを決めて、最初の状態を作る。 */
export function createInitialState(previous: MatchSection[], nextMatchNumber: number): WizardState {
  throw new Error("未実装: createInitialState");
}

/** 次の画面へ。「対戦結果」では入力チェックを通らなければ進まず、エラーを返す。 */
export function goNext(state: WizardState): { state: WizardState; errors: import("./types").FieldError[] } {
  throw new Error("未実装: goNext");
}

/** 前の画面へ(入力内容は保つ)。 */
export function goBack(state: WizardState): WizardState {
  throw new Error("未実装: goBack");
}

/** 「この試合で意識すること」の欄に参考として出す、前の試合の「次の試合で試すこと」。 */
export function suggestionsFromPrevious(previous: MatchSection[]): string[] {
  throw new Error("未実装: suggestionsFromPrevious");
}

/** 確認画面のプレビューと、保存する試合セクションの Markdown(Artifact 版と同じ見出し構成)。 */
export function buildMatchMarkdown(state: WizardState, templates: StepTemplate[]): string {
  throw new Error("未実装: buildMatchMarkdown");
}
