/** ウィザードの画面遷移と初期値(REQ-010, 012, 014, 030)。 */
import { renderMatchSection } from "../core/note";
import { parseScoreboard, serializeScoreboard } from "../core/scoreboard";
import type { MatchSection } from "../core/types";
import { toScoreboardValues, validateScoreboardInput } from "./validation";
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
  const last = previous[previous.length - 1];
  if (!last) return [];
  const lines = last.text.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === "#### 次の試合で試すこと");
  if (start < 0) return [];
  const out: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i];
    if (/^#|^```/.test(l)) break;
    const m = /^-\s+(.*\S)\s*$/.exec(l);
    if (m) out.push(m[1]);
  }
  return out;
}

/** 確認画面のプレビューと、保存する試合セクションの Markdown(Artifact 版と同じ見出し構成)。 */
export function buildMatchMarkdown(state: WizardState, templates: StepTemplate[]): string {
  const sections: { heading: string; markdown: string }[] = [];
  for (const t of templates) {
    const parts: string[] = [];
    for (const f of t.fields) {
      const v = state.fields[f.id];
      if (Array.isArray(v)) {
        const items = v.map((x) => x.trim().replace(/^[-*]\s+/, "").trim()).filter((x) => x !== ""); // 行頭の「- 」は取る(REQ-021)
        if (items.length > 0) parts.push(`#### ${f.label}\n` + items.map((x) => `- ${x}`).join("\n"));
      } else if (typeof v === "string" && v.trim() !== "") {
        parts.push(t.fields.length === 1 && f.kind === "text" ? v.trim() : `#### ${f.label}\n${v.trim()}`);
      }
    }
    if (parts.length > 0) sections.push({ heading: t.heading, markdown: parts.join("\n\n") });
  }
  const body = serializeScoreboard(toScoreboardValues(state.scoreboard));
  return renderMatchSection(state.matchNumber, sections, body);
}

/** Day の画面の参考の欄(隣に出す前の Day の分析・各試合の振り返りなど)。 */
export interface DayReference { title: string; text: string }
/** Day のブリーフィング・分析の節の本文(`#### 見出し` と箇条書き)。T-0224 のスタブ。 */
export function buildDayMarkdown(_step: "briefing" | "analysis", _fields: WizardState["fields"], _templates: StepTemplate[]): string {
  throw new Error("not implemented");
}
/** 参考の欄を作る。briefing: 前の Day の分析と各試合の振り返り、analysis: この Day の各試合の振り返り(空のものは含めない)。T-0224 のスタブ。 */
export function buildDayReferences(_kind: "briefing" | "analysis", _prevDayText: string | null, _thisDayText: string | null): DayReference[] {
  throw new Error("not implemented");
}
