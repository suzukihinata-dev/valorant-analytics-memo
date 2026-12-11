/** ウィザードの画面遷移と初期値(REQ-010, 012, 014, 030)。 */
import { extractTexts } from "../ai/prompt";
import { getDaySection, getMatchReflections, mapImageEmbed, renderMatchBlock, splitMatches } from "../core/note";
import { parseScoreboard, serializeScoreboard } from "../core/scoreboard";
import { mergeMembers, serializeTeam, splitMembers, toTeamMembers, validateMembers, type TeamMemberInput } from "../core/team";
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
        { id: "reflection", label: "前回までの反省", kind: "text" },
        { id: "focus", label: "このDayで意識すること", kind: "text" },
      ],
    },
    { step: "reflection", heading: "振り返り", fields: [{ id: "review", label: "振り返り", kind: "text" }] },
    {
      step: "analysis", heading: "分析",
      fields: [
        { id: "good", label: "良かった点", kind: "text" },
        { id: "issues", label: "課題", kind: "text" },
        { id: "next", label: "次のDayで試すこと", kind: "text" },
      ],
    },
  ];
}

/** 味方・敵のスコアボードの入力(1つの表の行)。昔の下書き(team・enemy が別々)は1つにまとめて読む。 */
export function membersOf(state: WizardState): TeamMemberInput[] {
  return state.members ?? mergeMembers(state.team ?? [], state.enemy ?? []);
}

/**
 * 前の試合から初期値(エージェント・マップの前回値)と何戦目かを決めて、最初の状態を作る。
 * お気に入りのエージェントがあれば、前の試合のエージェントより優先して初期選択する(T-0387)。
 */
export function createInitialState(previous: MatchSection[], nextMatchNumber: number, favoriteAgent?: string): WizardState {
  const scoreboard: WizardState["scoreboard"] = {};
  const last = previous[previous.length - 1];
  if (last?.scoreboardBody !== undefined) {
    const { values } = parseScoreboard(last.scoreboardBody);
    if (values.agent !== undefined) scoreboard.agent = values.agent;
    if (values.map !== undefined) scoreboard.map = values.map;
    if (values.mode !== undefined) scoreboard.mode = values.mode;
  }
  if (favoriteAgent) scoreboard.agent = favoriteAgent;
  return { step: "info", matchNumber: nextMatchNumber, fields: {}, scoreboard };
}

/** 次の画面へ。「対戦結果」では入力チェックを通らなければ進まず、エラーを返す。 */
export function goNext(state: WizardState): { state: WizardState; errors: FieldError[] } {
  if (state.step === "result") {
    const errors = [...validateScoreboardInput(state.scoreboard), ...validateMembers(membersOf(state))];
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

/**
 * 貼り付けた文章の見出し(`# `〜`###### `)を、最も浅いものが minLevel になるよう、まとめて下げる(相対的な深さは保ち、6 まで)。
 * ノートの節(`## 分析`・`## N戦目`)の区切りと見分けがつかなくなり、節が途中で切れて読まれるのを防ぐ。コードブロックの中は変えない。すでに深ければ何もしない。
 */
export function nestHeadings(text: string, minLevel: number): string {
  const lines = text.split("\n");
  let fence: string | null = null;
  const headingAt: (number | null)[] = lines.map((line) => {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (fence === null) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      return null;
    }
    if (fence !== null) return null;
    const m = /^(#{1,6})[ \t]+\S/.exec(line);
    return m ? m[1].length : null;
  });
  const levels = headingAt.filter((l): l is number => l !== null);
  if (levels.length === 0) return text;
  const shift = minLevel - Math.min(...levels);
  if (shift <= 0) return text;
  return lines.map((line, i) => (headingAt[i] === null ? line : "#".repeat(Math.min(6, (headingAt[i] as number) + shift)) + line.slice(headingAt[i] as number))).join("\n");
}

/**
 * テンプレートの欄を `#### 見出し` と、入力した文章そのまま(自由なマークダウン。箇条書きに変換しない)にして空行でつなぐ。
 * 欄が1つだけのテンプレートは見出しなしの本文そのまま。空の欄は出さない。昔の下書きの配列は改行でつなぐ。
 */
function fieldsMarkdown(template: StepTemplate | undefined, fields: WizardState["fields"]): string {
  const parts: string[] = [];
  const defs = template?.fields ?? [];
  // 貼った文章の見出しは、節の見出しより深くする(欄が1つ: Day の節 ## の下は ###、試合の ### 振り返り の下は ####。欄の見出し #### の下は #####)
  const base = defs.length === 1 ? (template?.step === "reflection" ? 4 : 3) : 5;
  for (const f of defs) {
    const v = fields[f.id];
    const text = Array.isArray(v) ? v.join("\n") : typeof v === "string" ? v : "";
    const body = text.replace(/^(?:[ \t]*\r?\n)+/, "").replace(/\s+$/, ""); // 前後の空行だけ取り、行頭の字下げや記号は保つ
    if (body === "") continue;
    const nested = nestHeadings(body, base);
    parts.push(defs.length === 1 ? nested : `#### ${f.label}\n${nested}`);
  }
  return parts.join("\n\n");
}

/** 確認画面のプレビューと、保存する試合の Markdown(`## N戦目` / `### 試合結果` / `### 振り返り`)。 */
export function buildMatchMarkdown(state: WizardState, templates: StepTemplate[], mapImagePath?: string): string {
  const reflection = fieldsMarkdown(templates.find((t) => t.step === "reflection"), state.fields);
  return renderMatchBlock(state.matchNumber, serializeScoreboard(toScoreboardValues(state.scoreboard)), reflection, serializeTeam(toTeamMembers(splitMembers(membersOf(state)).team)), serializeTeam(toTeamMembers(splitMembers(membersOf(state)).enemy)), mapImagePath ? mapImageEmbed(mapImagePath) : "");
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
