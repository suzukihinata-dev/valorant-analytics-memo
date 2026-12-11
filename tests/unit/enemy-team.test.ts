// @vitest-environment happy-dom
// 敵チームのスコアボード(```enemy ブロック)と、チーム強さの特徴量(T-0343)
import { describe, expect, it } from "vitest";
import { buildDayAiText, collectDayAiInput } from "../../src/ai/prompt";
import { renderMatchBlock, replaceEnemyBlock, replaceScoreboardBlock, replaceTeamBlock, splitMatches } from "../../src/core/note";
import { findEnemyBlock, validateTeamInput } from "../../src/core/team";
import { metricValue, strengthOf } from "../../src/graph/aggregate";
import { buildMatchMarkdown, createInitialState, defaultTemplates, goNext } from "../../src/wizard/flow";
import { INPUT } from "../acceptance/helpers";
import type { MatchPoint } from "../../src/graph/types";
import type { WizardState } from "../../src/wizard/types";

const ENEMY = "- name: E1 | ps: 90 | kda: 10/12/3\n- name: E2 | ps: 110";
const TEAM = "- name: Ann | ps: 80 | kda: 20/10/5";
const BASE = "## 1戦目\n### 試合結果\n```scoreboard\nps: 100\n```\n";

describe("enemy ブロックの読み書き", () => {
  it("findEnemyBlock は最初の enemy ブロックの範囲を返す", () => {
    expect(findEnemyBlock(["```scoreboard", "```", "```enemy", "- name: A", "```"])).toEqual({ start: 2, end: 4 });
    expect(findEnemyBlock(["```team", "- x", "```"])).toBeNull();
  });
  it("renderMatchBlock: scoreboard → team → enemy の順。空なら書かない", () => {
    const md = renderMatchBlock(1, "ps: 1", "", TEAM, ENEMY);
    expect(md.indexOf("```team")).toBeLessThan(md.indexOf("```enemy"));
    expect(renderMatchBlock(1, "ps: 1", "", "", ENEMY)).toContain("```enemy");
    expect(renderMatchBlock(1, "ps: 1", "", TEAM)).not.toContain("```enemy");
  });
  it("splitMatches は enemyBody を持つ(team ブロックと混ざらない)", () => {
    const m = splitMatches(renderMatchBlock(1, "ps: 1", "", TEAM, ENEMY))[0];
    expect(m.teamBody).toBe(TEAM);
    expect(m.enemyBody).toBe(ENEMY);
  });
  it("replaceEnemyBlock: なければ team(なければ scoreboard)の次に足し、あれば置き換え、null で消す", () => {
    const added = replaceEnemyBlock(BASE, 1, ENEMY);
    expect(splitMatches(added)[0].enemyBody).toBe(ENEMY);
    expect(replaceEnemyBlock(added, 1, null)).toBe(BASE);
    const withTeam = replaceEnemyBlock(replaceTeamBlock(BASE, 1, TEAM), 1, ENEMY);
    const lines = withTeam.split("\n");
    expect(lines.indexOf("```team")).toBeLessThan(lines.indexOf("```enemy"));
    const s = splitMatches(replaceScoreboardBlock(withTeam, 1, "ps: 9"))[0];
    expect([s.scoreboardBody, s.teamBody, s.enemyBody]).toEqual(["ps: 9", TEAM, ENEMY]);
  });
});
describe("入力の検査と保存", () => {
  it("敵は5人まで。エラーの欄は enemy.<行>.<キー>、文言は「敵N」", () => {
    expect(validateTeamInput(Array.from({ length: 6 }, () => ({ name: "x" })), "enemy").map((e) => e.field)).toEqual(["enemy"]);
    expect(validateTeamInput(Array.from({ length: 5 }, () => ({ name: "x" })), "enemy")).toEqual([]);
    const e = validateTeamInput([{ ps: "abc" }], "enemy")[0];
    expect(e.field).toBe("enemy.0.ps");
    expect(e.message).toContain("敵1");
  });
  const state = (over: Partial<WizardState>): WizardState => ({ ...createInitialState([], 1), step: "confirm", scoreboard: INPUT, ...over });
  it("buildMatchMarkdown が enemy ブロックを書く。空の行は書かない", () => {
    const md = buildMatchMarkdown(state({ enemy: [{ name: "E1", ps: "90" }, {}] }), defaultTemplates());
    expect(md).toContain("```enemy\n- name: E1 | ps: 90\n```");
    expect(buildMatchMarkdown(state({ enemy: [{}] }), defaultTemplates())).not.toContain("```enemy");
  });
  it("対戦結果で、敵の入力の誤りも止める", () => {
    const r = goNext(state({ step: "result", enemy: [{ ps: "abc" }] }));
    expect(r.errors.map((x) => x.field)).toEqual(["member.0.ps"]);
  });
});
describe("AI 用コピー", () => {
  it("各試合の敵チームを「敵チーム」として含める", () => {
    const day = `# Day 1\n\n${renderMatchBlock(1, "ps: 57", "", TEAM, ENEMY)}`;
    const text = buildDayAiText(collectDayAiInput(null, day), "");
    expect(text).toContain("### 敵チーム\n- name: E1");
    expect(text.indexOf("### 他のメンバー")).toBeLessThan(text.indexOf("### 敵チーム"));
  });
});
describe("チーム強さの特徴量", () => {
  const pt = (v: object, team?: object[], enemy?: object[]): MatchPoint => ({ day: 1, matchNumber: 1, path: "p.md", label: "D1-1", values: { custom: {}, ...v } as MatchPoint["values"], ...(team ? { team } : {}), ...(enemy ? { enemy } : {}) } as MatchPoint);
  const p = pt({ ps: 100 }, [{ ps: 80 }, { ps: 60 }], [{ ps: 90 }, { ps: 110 }, { ps: 100 }]);
  it("味方平均PS(自分を除く)・敵平均PS・PS差(味方−敵)", () => {
    expect(metricValue(p, "team_ps")).toBe(70);
    expect(metricValue(p, "enemy_ps")).toBe(100);
    expect(metricValue(p, "ps_gap")).toBe(-30);
  });
  it("strengthOf: 差の割合(平均に対する%)。敵のデータがなければ null", () => {
    expect(strengthOf(p)?.gapPct).toBeCloseTo(-35.3, 1);
    expect(strengthOf(pt({ ps: 100 }, [{ ps: 80 }]))).toBeNull();
    expect(strengthOf(pt({ ps: 100 }, undefined, [{ ps: 90 }]))).toBeNull(); // 味方のデータがなければ出さない
    expect(metricValue(pt({ ps: 100 }), "ps_gap")).toBeNull();
  });
});
