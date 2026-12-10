/** AI 用コピーの文章の組み立て(REQ-070〜072)。基本設計: docs/design/basic/ai-settings.md */
import { findScoreboardBlock, getDaySection, getMatchReflections, splitMatches } from "../core/note";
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
  return [
    "以下は Valorant の Day ごとのメモです。前のDayの分析、このDayのブリーフィング、各試合の対戦結果と振り返り、このDayの分析を踏まえて、",
    "良かった点、課題、次のDayで試すことを、具体的に提案してください。",
  ].join("\n");
}
/** 試合セクションの Markdown から、分析・ブリーフィング・対戦結果を取り出す。 */
/** `### <heading>` の本文(次の `##`/`###` 見出しかコードブロックの手前まで)。なければ空文字。 */
function bodyUnder(lines: string[], heading: string): string {
  const start = lines.findIndex((l) => l.trim() === `### ${heading}`);
  if (start < 0) return "";
  const body: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^#{2,3} /.test(lines[i]) || /^```/.test(lines[i])) break;
    body.push(lines[i]);
  }
  return body.join("\n").trim();
}

export function extractTexts(sectionText: string): MatchTexts {
  const lines = sectionText.split(/\r?\n/);
  const blk = findScoreboardBlock(lines);
  return {
    analysis: bodyUnder(lines, "分析"),
    briefing: bodyUnder(lines, "ブリーフィング"),
    scoreboard: blk ? lines.slice(blk.start + 1, blk.end).join("\n").trim() : "",
  };
}
/** 選んだ試合の1つ前(同じ Day の中、最初の試合なら前の Day の最後)。なければ null。 */
export function previousMatch(points: MatchPoint[], target: MatchPoint): MatchPoint | null {
  const i = points.findIndex((p) => p.path === target.path && p.matchNumber === target.matchNumber);
  return i > 0 ? points[i - 1] : null;
}
/** 「前の試合の分析 → ブリーフィング → 対戦結果」の順に並べ、依頼文を付けた文章を作る。 */
export function buildAiText(previous: MatchTexts | null, current: MatchTexts, instruction: string): string {
  const block = (title: string, t: MatchTexts): string | null => {
    const parts = [
      ["分析", t.analysis],
      ["ブリーフィング", t.briefing],
      ["対戦結果", t.scoreboard],
    ].filter(([, body]) => body.trim() !== "").map(([h, body]) => `### ${h}\n${body.trim()}`);
    return parts.length === 0 ? null : `## ${title}\n${parts.join("\n\n")}`;
  };
  const blocks = [instruction.trim() === "" ? null : instruction.trim(), previous ? block("前の試合", previous) : null, block("今回の試合", current)];
  return blocks.filter((b): b is string => b !== null).join("\n\n") + "\n";
}

/** 1つの Day の AI 用コピーの材料。 */
export interface DayAiInput {
  prevAnalysis: string;
  briefing: string;
  /** team: 他のメンバーのスコアボード(team ブロックの本文。なければ空文字。T-0267 で追加)。 */
  matches: { matchNumber: number; scoreboard: string; team?: string; enemy?: string; reflection: string }[];
  analysis: string;
}
/** Day のノートの本文から材料を取り出す。旧形式は、試合の中の `### ブリーフィング`・`### 分析` を拾う。 */
export function collectDayAiInput(prevDayText: string | null, dayText: string): DayAiInput {
  const dayMatches = splitMatches(dayText);
  const reflections = new Map(getMatchReflections(dayText).map((r) => [r.matchNumber, r.text]));
  const legacyBriefing = dayMatches.length > 0 ? extractTexts(dayMatches[0].text).briefing : "";
  let prevAnalysis = "";
  if (prevDayText !== null) {
    const prevMatches = splitMatches(prevDayText);
    prevAnalysis = getDaySection(prevDayText, "分析") || (prevMatches.length > 0 ? extractTexts(prevMatches[prevMatches.length - 1].text).analysis : "");
  }
  return {
    prevAnalysis,
    briefing: getDaySection(dayText, "ブリーフィング") || legacyBriefing,
    matches: dayMatches.map((m) => {
      const t = extractTexts(m.text);
      return { matchNumber: m.matchNumber, scoreboard: t.scoreboard, ...((m.teamBody ?? "").trim() === "" ? {} : { team: (m.teamBody as string).trim() }), ...((m.enemyBody ?? "").trim() === "" ? {} : { enemy: (m.enemyBody as string).trim() }), reflection: reflections.get(m.matchNumber) ?? t.analysis };
    }),
    analysis: getDaySection(dayText, "分析"),
  };
}
/** 前の Day の分析 → ブリーフィング → 各試合(対戦結果・振り返り)→ この Day の分析 の順に並べ、依頼文を付けた文章を作る。 */
export function buildDayAiText(input: DayAiInput, instruction: string): string {
  const section = (title: string, body: string): string | null => (body.trim() === "" ? null : `## ${title}\n${body.trim()}`);
  const matchBlocks = input.matches.map((m) => {
    const parts = [m.scoreboard.trim() === "" ? null : `### 対戦結果\n${m.scoreboard.trim()}`, (m.team ?? "").trim() === "" ? null : `### 他のメンバー\n${(m.team as string).trim()}`, (m.enemy ?? "").trim() === "" ? null : `### 敵チーム\n${(m.enemy as string).trim()}`, m.reflection.trim() === "" ? null : `### 振り返り\n${m.reflection.trim()}`].filter((p): p is string => p !== null);
    return parts.length === 0 ? null : `## ${m.matchNumber}戦目\n${parts.join("\n\n")}`;
  });
  const blocks = [
    instruction.trim() === "" ? null : instruction.trim(),
    section("前のDayの分析", input.prevAnalysis),
    section("このDayのブリーフィング", input.briefing),
    ...matchBlocks,
    section("このDayの分析", input.analysis),
  ];
  return blocks.filter((b): b is string => b !== null).join("\n\n") + "\n";
}
