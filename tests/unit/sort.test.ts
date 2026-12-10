import { describe, expect, it } from "vitest";
import { sortPoints } from "../../src/graph/aggregate";
import type { MatchPoint } from "../../src/graph/types";
import type { ScoreboardValues } from "../../src/core/types";

const pt = (n: number, v: Partial<ScoreboardValues>): MatchPoint => ({ day: 1, matchNumber: n, path: "p", label: `D1-${n}`, values: { custom: {}, ...v } });
const P = [
  pt(1, { result: "VICTORY", score_ally: 13, score_enemy: 2, agent: "セージ", acs: 200, dmg_r: 90.5 }),
  pt(2, { result: "DEFEAT", score_ally: 5, score_enemy: 13, agent: "ジェット", acs: 100 }),
  pt(3, { result: "DRAW", score_ally: 12, score_enemy: 12, agent: "オーメン", acs: 150, dmg_r: 70 }),
  pt(4, {}),
];
const labels = (r: MatchPoint[]) => r.map((p) => p.label);

describe("sortPoints", () => {
  it("既定(match, 降順)は新しい試合が上", () => {
    expect(labels(sortPoints(P, "match", false))).toEqual(["D1-4", "D1-3", "D1-2", "D1-1"]);
    expect(labels(sortPoints(P, "match", true))).toEqual(["D1-1", "D1-2", "D1-3", "D1-4"]);
  });
  it("result で並べ替える", () => {
    expect(labels(sortPoints(P, "result", true))).toEqual(["D1-2", "D1-3", "D1-1", "D1-4"]);
  });
  it("score で並べ替える(味方スコア、同じなら敵スコア)", () => {
    expect(labels(sortPoints(P, "score", true))).toEqual(["D1-2", "D1-3", "D1-1", "D1-4"]);
    expect(labels(sortPoints(P, "score", false))).toEqual(["D1-1", "D1-3", "D1-2", "D1-4"]);
  });
  it("acs・dmg_r・ability_r で並べ替える(値のない試合は最後)", () => {
    expect(labels(sortPoints(P, "acs", true))).toEqual(["D1-2", "D1-3", "D1-1", "D1-4"]);
    expect(labels(sortPoints(P, "acs", false))).toEqual(["D1-1", "D1-3", "D1-2", "D1-4"]);
    expect(labels(sortPoints(P, "dmg_r", false))).toEqual(["D1-1", "D1-3", "D1-2", "D1-4"]);
    expect(labels(sortPoints(P, "ability_r", true))).toEqual(["D1-1", "D1-2", "D1-3", "D1-4"]);
  });
  it("agent で並べ替える", () => {
    // 五十音順: オーメン < ジェット < セージ
    expect(labels(sortPoints(P, "agent", true))).toEqual(["D1-3", "D1-2", "D1-1", "D1-4"]);
  });
  it("元の配列を変更しない", () => {
    const copy = [...P];
    sortPoints(P, "acs", true);
    expect(P).toEqual(copy);
  });
});

describe("sortPoints の ps(T-0188)", () => {
  it("ps で並べ替え、値のない試合は最後", () => {
    const Q = [pt(1, { ps: 30 }), pt(2, { ps: 10 }), pt(3, {}), pt(4, { ps: 20 })];
    expect(labels(sortPoints(Q, "ps", true))).toEqual(["D1-2", "D1-4", "D1-1", "D1-3"]);
    expect(labels(sortPoints(Q, "ps", false))).toEqual(["D1-1", "D1-4", "D1-2", "D1-3"]);
  });
});

describe("sortPoints の得失点差(T-0247)", () => {
  const Q = [pt(1, { score_ally: 13, score_enemy: 2 }), pt(2, { score_ally: 5, score_enemy: 13 }), pt(3, {}), pt(4, { score_ally: 12, score_enemy: 12 })];
  it.fails("diff(味方スコア − 敵スコア)で並べ替え、値のない試合は最後 [T-0247]", () => {
    expect(labels(sortPoints(Q, "diff", true))).toEqual(["D1-2", "D1-4", "D1-1", "D1-3"]);
    expect(labels(sortPoints(Q, "diff", false))).toEqual(["D1-1", "D1-4", "D1-2", "D1-3"]);
  });
});
