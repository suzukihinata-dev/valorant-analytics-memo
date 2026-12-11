// REQ-115 team ブロックのノートへの保存・読み込み・AI 用コピー(T-0267)
import { describe, expect, it } from "vitest";
import { buildDayAiText, collectDayAiInput } from "../../src/ai/prompt";
import { renderMatchBlock, replaceScoreboardBlock, replaceTeamBlock, splitMatches } from "../../src/core/note";
import { buildMatchMarkdown, createInitialState, defaultTemplates } from "../../src/wizard/flow";
import { goNext } from "../../src/wizard/flow";
import { INPUT } from "../acceptance/helpers";
import type { WizardState } from "../../src/wizard/types";

const TEAM = "- name: Ann | ps: 80 | kda: 20/10/5";
const BASE = "## 1戦目\n### 試合結果\n```scoreboard\nps: 1\n```\n";

describe("renderMatchBlock", () => {
  it("team ブロックを scoreboard の次に書く。なければ書かない", () => {
    expect(renderMatchBlock(1, "ps: 1", "", TEAM)).toBe(`${BASE}\`\`\`team\n${TEAM}\n\`\`\`\n`);
    expect(renderMatchBlock(1, "ps: 1", "")).toBe(BASE);
    expect(renderMatchBlock(1, "ps: 1", "メモ", "")).toBe(`${BASE}\n### 振り返り\nメモ\n`); // 空文字はブロックなし
    expect(renderMatchBlock(1, "ps: 1", "メモ", TEAM)).toContain("```\n```team");
  });
});
describe("splitMatches の teamBody", () => {
  it("試合ごとの team ブロックの本文を持つ。ない試合は undefined。scoreboardBody は変わらない", () => {
    const text = `${renderMatchBlock(1, "ps: 1", "", TEAM)}\n${renderMatchBlock(2, "ps: 2", "")}`;
    const ms = splitMatches(text);
    expect(ms.map((m) => m.teamBody)).toEqual([TEAM, undefined]);
    expect(ms.map((m) => m.scoreboardBody)).toEqual(["ps: 1", "ps: 2"]);
  });
});
describe("replaceTeamBlock", () => {
  it("なければ scoreboard の次に足し、あれば置き換え、null で消す(ほかは1文字も変えない)", () => {
    const added = replaceTeamBlock(BASE, 1, TEAM);
    expect(added).toBe(`${BASE.replace(/\n$/, "")}\n\`\`\`team\n${TEAM}\n\`\`\`\n`);
    const changed = replaceTeamBlock(added, 1, "- name: Bob");
    expect(splitMatches(changed)[0].teamBody).toBe("- name: Bob");
    expect(replaceTeamBlock(added, 1, null)).toBe(BASE);
    expect(replaceTeamBlock(BASE, 1, null)).toBe(BASE);
  });
  it("ほかの試合・振り返りには触れない。見つからない試合は Error", () => {
    const text = `${renderMatchBlock(1, "ps: 1", "メモ1")}\n${renderMatchBlock(2, "ps: 2", "メモ2")}`;
    const next = replaceTeamBlock(text, 2, TEAM);
    expect(next.startsWith(text.slice(0, text.indexOf("## 2戦目")))).toBe(true);
    expect(splitMatches(next).map((m) => m.teamBody)).toEqual([undefined, TEAM]);
    expect(next).toContain("### 振り返り\nメモ2");
    expect(() => replaceTeamBlock(text, 9, TEAM)).toThrow("9戦目");
  });
  it("CRLF のノートは CRLF のまま書く", () => {
    const next = replaceTeamBlock(BASE.replace(/\n/g, "\r\n"), 1, TEAM);
    expect(next.replace(/\r\n/g, "")).not.toContain("\n");
    expect(splitMatches(next)[0].teamBody?.trim()).toBe(TEAM);
  });
  it("replaceScoreboardBlock は team ブロックに影響しない", () => {
    const withTeam = replaceTeamBlock(BASE, 1, TEAM);
    const next = replaceScoreboardBlock(withTeam, 1, "ps: 9");
    expect(splitMatches(next)[0]).toMatchObject({ scoreboardBody: "ps: 9", teamBody: TEAM });
  });
});
describe("ウィザードの確認・保存の Markdown", () => {
  const state = (team?: Record<string, string>[]): WizardState => ({ ...createInitialState([], 1), step: "confirm", scoreboard: INPUT, ...(team ? { team } : {}) });
  it("メンバーを入れると team ブロックを書く。空の行は書かず、全部空ならブロックなし", () => {
    const md = buildMatchMarkdown(state([{ name: "Ann", ps: "80", k: "20", d: "10", a: "5" }, {}]), defaultTemplates());
    expect(md).toContain("```team\n- name: Ann | ps: 80 | kda: 20/10/5\n```");
    expect(buildMatchMarkdown(state([{}]), defaultTemplates())).not.toContain("```team");
    expect(buildMatchMarkdown(state(), defaultTemplates())).not.toContain("```team");
  });
  it("対戦結果の入力チェックで、メンバーの誤りも止める", () => {
    const bad = { ...state([{ name: "Ann", ps: "abc" }]), step: "result" as const };
    const r = goNext(bad);
    expect(r.errors.map((e) => e.field)).toEqual(["member.0.ps"]);
    expect(r.state.step).toBe("result");
    expect(goNext({ ...bad, team: [{ name: "Ann", ps: "80" }] }).state.step).toBe("reflection");
  });
});
describe("AI 用コピー", () => {
  const day = `# Day 1\n\n${renderMatchBlock(1, "ps: 57", "良かった", `${TEAM}\n- name: Bob | ps: ? | kda: 3/9/1`)}\n${renderMatchBlock(2, "ps: 40", "")}`;
  it("各試合のメンバーのスコアボードを、対戦結果の次に「他のメンバー」として含める", () => {
    const input = collectDayAiInput(null, day);
    expect(input.matches.map((m) => m.team)).toEqual([`${TEAM}\n- name: Bob | ps: ? | kda: 3/9/1`, undefined]);
    const text = buildDayAiText(input, "");
    expect(text).toContain("### 他のメンバー\n- name: Ann | ps: 80 | kda: 20/10/5");
    expect(text.indexOf("### 対戦結果")).toBeLessThan(text.indexOf("### 他のメンバー"));
    expect(text.indexOf("### 他のメンバー")).toBeLessThan(text.indexOf("### 振り返り"));
    expect(text.match(/### 他のメンバー/g)).toHaveLength(1); // メンバーのいない試合には出さない
  });
});
