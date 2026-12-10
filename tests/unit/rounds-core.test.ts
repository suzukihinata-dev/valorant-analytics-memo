// ラウンドごとの勝敗(攻撃/防衛)の記録: 形式・集計・保存・特徴量(T-0341)
import { describe, expect, it } from "vitest";
import { defaultSides, parseRounds, serializeRounds, summarizeRounds } from "../../src/core/rounds";
import { parseScoreboard, serializeScoreboard } from "../../src/core/scoreboard";
import { metricValue } from "../../src/graph/aggregate";
import { checkConsistency, scoreboardToInput, toScoreboardValues, validateScoreboardInput } from "../../src/wizard/validation";
import type { MatchPoint } from "../../src/graph/types";

describe("parseRounds / serializeRounds", () => {
  it("`A+ D- ...`(サイドと勝敗。? は不明)を読み書きする", () => {
    const r = parseRounds("A+ A- D+ D? A+");
    expect(r).toEqual([{ side: "A", win: true }, { side: "A", win: false }, { side: "D", win: true }, { side: "D", win: null }, { side: "A", win: true }]);
    expect(serializeRounds(r!)).toBe("A+ A- D+ D? A+");
  });
  it("空白の数・大小文字は問わず、空文字は空の配列", () => {
    expect(serializeRounds(parseRounds("  a+   d-  ")!)).toBe("A+ D-");
    expect(parseRounds("")).toEqual([]);
  });
  it("読めない記号が混ざると null", () => {
    expect(parseRounds("A+ X-")).toBeNull();
    expect(parseRounds("A")).toBeNull();
    expect(parseRounds("A++")).toBeNull();
  });
});
describe("summarizeRounds", () => {
  it("攻撃・防衛それぞれの勝ち数・負け数と合計(不明は数えない)", () => {
    const s = summarizeRounds(parseRounds("A+ A+ A- D+ D- D- D?")!);
    expect(s.atk).toEqual({ w: 2, l: 1 });
    expect(s.def).toEqual({ w: 1, l: 2 });
    expect(s.total).toEqual({ w: 3, l: 3 });
    expect(summarizeRounds([]).total).toEqual({ w: 0, l: 0 });
  });
});
describe("defaultSides(開始サイドから各ラウンドのサイドを決める)", () => {
  it("1〜12は開始サイド、13〜24は反対、25以降(延長)は1ラウンドごとに入れ替わる", () => {
    const s = defaultSides("attack", 30);
    expect(s.slice(0, 12).every((x) => x === "A")).toBe(true);
    expect(s.slice(12, 24).every((x) => x === "D")).toBe(true);
    expect(s.slice(24, 28)).toEqual(["A", "D", "A", "D"]);
    expect(defaultSides("defense", 13)[12]).toBe("A");
  });
});
describe("scoreboard ブロックの start_side・rounds", () => {
  const body = "result: VICTORY\nscore: 13-9\nstart_side: attack\nrounds: A+ A- D+\nps: 80";
  it("読み込み・書き出し(map の次、ps の前の位置)ができ、往復で変わらない", () => {
    const p = parseScoreboard(body);
    expect(p.values.start_side).toBe("attack");
    expect(p.values.rounds).toEqual([{ side: "A", win: true }, { side: "A", win: false }, { side: "D", win: true }]);
    expect(p.unreadable).toEqual([]);
    expect(serializeScoreboard(p.values, p.unknownLines)).toBe(body);
  });
  it("読めない rounds・start_side は読めない行にし、`rounds: ?` は不明", () => {
    expect(parseScoreboard("rounds: A+ Z-").unreadable).toHaveLength(1);
    expect(parseScoreboard("start_side: 右").unreadable).toHaveLength(1);
    const u = parseScoreboard("rounds: ?");
    expect(u.values.unknown).toContain("rounds");
    expect(serializeScoreboard(u.values)).toBe("rounds: ?");
  });
});
describe("入力の検査・変換", () => {
  it("rounds が読めなければエラー、開始サイドが正しくなければエラー", () => {
    expect(validateScoreboardInput({ result: "VICTORY", agent: "x", score_ally: "1", score_enemy: "0", ps: "1", k: "1", d: "1", a: "1", rounds: "A+ ??" }).map((e) => e.field)).toContain("rounds");
    expect(validateScoreboardInput({ result: "VICTORY", agent: "x", score_ally: "1", score_enemy: "0", ps: "1", k: "1", d: "1", a: "1", rounds: "A+ D-", start_side: "attack" })).toEqual([]);
  });
  it("入力 ↔ 値の往復", () => {
    const v = toScoreboardValues({ rounds: "A+ D-", start_side: "defense" });
    expect(v.rounds).toHaveLength(2);
    expect(v.start_side).toBe("defense");
    expect(scoreboardToInput(v)).toMatchObject({ rounds: "A+ D-", start_side: "defense" });
  });
  it("ラウンドの勝ち負けの合計とスコアが食い違うときは警告(保存はできる)", () => {
    const v = toScoreboardValues({ result: "VICTORY", score_ally: "13", score_enemy: "9", rounds: "A+ A+ D-" });
    expect(checkConsistency(v).map((w) => w.message).join()).toContain("ラウンド");
    const ok = toScoreboardValues({ result: "VICTORY", score_ally: "2", score_enemy: "1", rounds: "A+ A+ D-" });
    expect(checkConsistency(ok)).toEqual([]);
    expect(checkConsistency(toScoreboardValues({ score_ally: "13", score_enemy: "9", rounds: "A+ A+ D?" }))).toEqual([]); // 不明があれば比べない
  });
});
describe("特徴量(攻撃・防衛のラウンド)", () => {
  const pt = (rounds: string | undefined): MatchPoint => ({ day: 1, matchNumber: 1, path: "p.md", label: "D1-1", values: { custom: {}, ...(rounds === undefined ? {} : { rounds: parseRounds(rounds)! }) } });
  it("攻撃/防衛の勝ち・負け・勝率(%)を metricValue で出す", () => {
    const p = pt("A+ A+ A- D+ D- D-");
    expect([metricValue(p, "atk_w"), metricValue(p, "atk_l"), metricValue(p, "def_w"), metricValue(p, "def_l")]).toEqual([2, 1, 1, 2]);
    expect(metricValue(p, "atk_wr")).toBeCloseTo(66.67, 1);
    expect(metricValue(p, "def_wr")).toBeCloseTo(33.33, 1);
  });
  it("記録がなければ値なし。そのサイドのラウンドがなければ勝率は値なし", () => {
    expect(metricValue(pt(undefined), "atk_w")).toBeNull();
    expect(metricValue(pt("A+ A-"), "def_wr")).toBeNull();
    expect(metricValue(pt("A+ A-"), "def_w")).toBe(0);
  });
});
