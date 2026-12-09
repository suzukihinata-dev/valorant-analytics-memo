/** ウィザードの画面遷移と初期値(REQ-010, 012, 014, 030)。 */
import { parseScoreboard } from "../core/scoreboard";
import type { MatchSection } from "../core/types";
import { validateScoreboardInput } from "./validation";
import { STEP_ORDER } from "./types";
import type { FieldError, StepTemplate, WizardState } from "./types";

/** 仮のテンプレート(F2 の各ステップの欄)。 */
export function defaultTemplates(): StepTemplate[] {
  return [
    { step: "info", heading: "試合の情報", fields: [] },
    {
      step: "briefing", heading: "ブリーフィング",
      fields: [
        { id: "reflection", label: "前回までの反省", kind: "list" },
        { id: "focus", label: "この試合で意識すること", kind: "list" },
      ],
    },
    {
      step: "analysis", heading: "分析",
      fields: [
        { id: "good", label: "良かった点", kind: "list" },
        { id: "issues", label: "課題", kind: "list" },
        { id: "next", label: "次の試合で試すこと", kind: "list" },
      ],
    },
    { step: "freeform", heading: "自由記述", fields: [{ id: "free", label: "自由記述", kind: "text" }] },
  ];
}

/** 前の試合から初期値(エージェント・マップの前回値)と何戦目かを決めて、最初の状態を作る。 */
export function createInitialState(previous: MatchSection[], nextMatchNumber: number): WizardState {
  const scoreboard: WizardState["scoreboard"] = {};
  const last = previous[previous.length - 1];
  if (last?.scoreboardBody !== undefined) {
    const { values } = parseScoreboard(last.scoreboardBody);
    if (values.agent !== undefined) scoreboard.agent = values.agent;
    if (values.map !== undefined) scoreboard.map = values.map;
  }
  return { step: "info", matchNumber: nextMatchNumber, fields: {}, scoreboard };
}

/** 次の画面へ。「対戦結果」では入力チェックを通らなければ進まず、エラーを返す。 */
export function goNext(state: WizardState): { state: WizardState; errors: FieldError[] } {
  if (state.step === "result") {
    const errors = validateScoreboardInput(state.scoreboard);
    if (errors.length > 0) return { state, errors };
  }
  const i = STEP_ORDER.indexOf(state.step);
  if (i < 0 || i === STEP_ORDER.length - 1) return { state, errors: [] };
  return { state: { ...state, step: STEP_ORDER[i + 1] }, errors: [] };
}

/** 前の画面へ(入力内容は保つ)。 */
export function goBack(state: WizardState): WizardState {
  const i = STEP_ORDER.indexOf(state.step);
  return i <= 0 ? state : { ...state, step: STEP_ORDER[i - 1] };
}

/** 「この試合で意識すること」の欄に参考として出す、前の試合の「次の試合で試すこと」。 */
export function suggestionsFromPrevious(previous: MatchSection[]): string[] {
  throw new Error("未実装: suggestionsFromPrevious");
}

/** 確認画面のプレビューと、保存する試合セクションの Markdown(Artifact 版と同じ見出し構成)。 */
export function buildMatchMarkdown(state: WizardState, templates: StepTemplate[]): string {
  throw new Error("未実装: buildMatchMarkdown");
}
