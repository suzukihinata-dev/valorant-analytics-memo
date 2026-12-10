import { describe, expect, it } from "vitest";
import { checkConsistency, scoreboardToInput, toScoreboardValues } from "../../src/wizard/validation";
import type { ScoreboardValues } from "../../src/core/types";

const sv = (x: Partial<ScoreboardValues>): ScoreboardValues => ({ custom: {}, ...x });

describe("toScoreboardValues", () => {
  it("数値の欄を number にする", () => {
    const v = toScoreboardValues({ score_ally: "13", acs: "57", k: "1" });
    expect([v.score_ally, v.acs, v.k]).toEqual([13, 57, 1]);
  });
  it("空欄は undefined", () => {
    const v = toScoreboardValues({ acs: "", map: "" });
    expect(v.acs).toBeUndefined();
    expect(v.map).toBeUndefined();
  });
  it("全角・「,」区切りの小数を数値にする", () => expect(toScoreboardValues({ dmg_r: "３８，９" }).dmg_r).toBe(38.9));
  it("custom の欄を custom に入れる", () => expect(toScoreboardValues({ custom: { ヘッドショット: "12", 空: "" } }).custom).toEqual({ ヘッドショット: 12 }));
  it("result を列挙の値にする", () => {
    expect(toScoreboardValues({ result: "DEFEAT", agent: "セージ" }).result).toBe("DEFEAT");
    expect(toScoreboardValues({ result: "WIN" }).result).toBeUndefined();
  });
});

describe("checkConsistency", () => {
  it("VICTORY で score_ally ≤ score_enemy なら警告", () => {
    expect(checkConsistency(sv({ result: "VICTORY", score_ally: 5, score_enemy: 13 }))).toHaveLength(1);
    expect(checkConsistency(sv({ result: "VICTORY", score_ally: 13, score_enemy: 13 }))).toHaveLength(1);
  });
  it("DEFEAT で score_ally ≥ score_enemy なら警告", () => {
    expect(checkConsistency(sv({ result: "DEFEAT", score_ally: 13, score_enemy: 5 }))).toHaveLength(1);
  });
  it("DRAW で score が等しくなければ警告", () => {
    expect(checkConsistency(sv({ result: "DRAW", score_ally: 13, score_enemy: 5 }))).toHaveLength(1);
  });
  it("矛盾がなければ空配列", () => {
    expect(checkConsistency(sv({ result: "VICTORY", score_ally: 13, score_enemy: 2 }))).toEqual([]);
    expect(checkConsistency(sv({ result: "DEFEAT", score_ally: 2, score_enemy: 13 }))).toEqual([]);
    expect(checkConsistency(sv({ result: "DRAW", score_ally: 12, score_enemy: 12 }))).toEqual([]);
  });
  it("score が欠けていれば警告しない", () => {
    expect(checkConsistency(sv({ result: "VICTORY", score_ally: 13 }))).toEqual([]);
    expect(checkConsistency(sv({ score_ally: 1, score_enemy: 2 }))).toEqual([]);
  });
});

describe("不明 `?` の変換(T-0202)", () => {
  it.fails("toScoreboardValues は \"?\" の欄を値にせず unknown に入れる [T-0202]", () => {
    const v = toScoreboardValues({ ps: "?", k: "1", result: "?" });
    expect(v.ps).toBeUndefined();
    expect(v.k).toBe(1);
    expect(v.unknown).toEqual(expect.arrayContaining(["ps", "result"]));
  });
  it("不明がなければ unknown は付かない", () => {
    expect(toScoreboardValues({ ps: "57" }).unknown).toBeUndefined();
  });
  it.fails("scoreboardToInput は値を文字列に、不明のキーを \"?\" に、custom を文字列にする [T-0202]", () => {
    const i = scoreboardToInput(sv({ result: "VICTORY", score_ally: 13, score_enemy: 2, agent: "セージ", k: 1, unknown: ["ps", "d"], custom: { x: 2 } }));
    expect(i).toMatchObject({ result: "VICTORY", score_ally: "13", score_enemy: "2", agent: "セージ", k: "1", ps: "?", d: "?" });
    expect(i.custom).toEqual({ x: "2" });
  });
  it.fails("scoreboardToInput に toScoreboardValues をかけると元の入力に戻る(\"?\" も保たれる) [T-0202]", () => {
    const input = { result: "?", score_ally: "13", score_enemy: "2", agent: "セージ", ps: "?", k: "1", d: "8", a: "7" };
    expect(scoreboardToInput(toScoreboardValues(input))).toMatchObject(input);
  });
});
