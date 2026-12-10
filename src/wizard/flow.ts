/** ウィザードの画面遷移と初期値(REQ-010, 012, 014, 030)。 */
import { extractTexts } from "../ai/prompt";
import { getDaySection, getMatchReflections, renderMatchBlock, splitMatches } from "../core/note";
import { parseScoreboard, serializeScoreboard } from "../core/scoreboard";
import { serializeTeam, toTeamMembers, validateTeamInput } from "../core/team";
import type { MatchSection } from "../core/types";
import { toScoreboardValues, validateScoreboardInput } from "./validation";
import { STEP_ORDER } from "./types";
import type { FieldError, StepTemplate, WizardState } from "./types";

/** 仮のテンプレート(F2 の各ステップの欄)。briefing・analysis は Day の画面、reflection は試合ごとの画面で使う。 */
export function defaultTemplates(): StepTemplate[] {
  return [
    { step: "info", heading: "試合の情報", fields: [] },
    {
      step: "briefing", heading: "ブリーフィング",
      fields: [
        { id: "reflection", label: "前回までの反省", kind: "list" },
        { id: "focus", label: "このDayで意識すること", kind: "list" },
      ],
    },
    { step: "reflection", heading: "振り返り", fields: [{ id: "review", label: "振り返り", kind: "text" }] },
    {
      step: "analysis", heading: "分析",
      fields: [
        { id: "good", label: "良かった点", kind: "list" },
        { id: "issues", label: "課題", kind: "list" },
        { id: "next", label: "次のDayで試すこと", kind: "list" },
      ],
    },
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
    const errors = [...validateScoreboardInput(state.scoreboard), ...validateTeamInput(state.team ?? [])];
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

/** テンプレートの欄を `#### 見出し` と箇条書き(list)・本文(text)にして空行でつなぐ。単独の text の欄は本文そのまま。空なら空文字。 */
function fieldsMarkdown(template: StepTemplate | undefined, fields: WizardState["fields"]): string {
  const parts: string[] = [];
  for (const f of template?.fields ?? []) {
    const v = fields[f.id];
    if (Array.isArray(v)) {
      const items = v.map((x) => x.trim().replace(/^[-*]\s+/, "").trim()).filter((x) => x !== ""); // 行頭の「- 」は取る(REQ-021)
      if (items.length > 0) parts.push(`#### ${f.label}\n` + items.map((x) => `- ${x}`).join("\n"));
    } else if (typeof v === "string" && v.trim() !== "") {
      parts.push(template!.fields.length === 1 && f.kind === "text" ? v.trim() : `#### ${f.label}\n${v.trim()}`);
    }
  }
  return parts.join("\n\n");
}

/** 確認画面のプレビューと、保存する試合の Markdown(`## N戦目` / `### 試合結果` / `### 振り返り`)。 */
export function buildMatchMarkdown(state: WizardState, templates: StepTemplate[]): string {
  const reflection = fieldsMarkdown(templates.find((t) => t.step === "reflection"), state.fields);
  return renderMatchBlock(state.matchNumber, serializeScoreboard(toScoreboardValues(state.scoreboard)), reflection, serializeTeam(toTeamMembers(state.team ?? [])));
}

/** Day の画面の参考の欄(隣に出す前の Day の分析・各試合の振り返りなど)。 */
export interface DayReference { title: string; text: string }
/** Day のブリーフィング・分析の節の本文(`#### 見出し` と箇条書き)。 */
export function buildDayMarkdown(step: "briefing" | "analysis", fields: WizardState["fields"], templates: StepTemplate[]): string {
  return fieldsMarkdown(templates.find((t) => t.step === step), fields);
}
const reflectionsText = (dayText: string): string => getMatchReflections(dayText).map((r) => `${r.matchNumber}戦目\n${r.text}`).join("\n\n");
/** 参考の欄を作る。briefing: 前の Day の分析と各試合の振り返り、analysis: この Day の各試合の振り返り(空のものは含めない)。 */
export function buildDayReferences(kind: "briefing" | "analysis", prevDayText: string | null, thisDayText: string | null): DayReference[] {
  const refs: DayReference[] = [];
  if (kind === "briefing" && prevDayText !== null) {
    const legacy = () => {
      const matches = splitMatches(prevDayText);
      return matches.length === 0 ? "" : extractTexts(matches[matches.length - 1].text).analysis;
    };
    const analysis = getDaySection(prevDayText, "分析") || legacy();
    if (analysis !== "") refs.push({ title: "前のDayの分析", text: analysis });
    const reflections = reflectionsText(prevDayText);
    if (reflections !== "") refs.push({ title: "前のDayの各試合の振り返り", text: reflections });
  }
  if (kind === "analysis" && thisDayText !== null) {
    const reflections = reflectionsText(thisDayText);
    if (reflections !== "") refs.push({ title: "このDayの各試合の振り返り", text: reflections });
  }
  return refs;
}
