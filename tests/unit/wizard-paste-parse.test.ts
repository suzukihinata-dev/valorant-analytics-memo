import { describe, expect, it } from "vitest";
import { parsePaste } from "../../src/wizard/paste";

describe("parsePaste", () => {
  it("`VICTORY 13 : 2` から result・score_ally・score_enemy を拾う", () => {
    const r = parsePaste("VICTORY 13 : 2");
    expect(r.input).toEqual({ result: "VICTORY", score_ally: "13", score_enemy: "2" });
    expect(r.filled).toEqual(["result", "score_ally", "score_enemy"]);
  });
  it("DEFEAT・DRAW と、勝利・敗北(日本語)も拾う", () => {
    expect(parsePaste("DEFEAT 5 : 13").input.result).toBe("DEFEAT");
    expect(parsePaste("DRAW 12 : 12").input.result).toBe("DRAW");
    expect(parsePaste("勝利 13 : 2").input.result).toBe("VICTORY");
    expect(parsePaste("敗北 2 : 13").input.result).toBe("DEFEAT");
  });
  it("成績の行から acs・k・d・a・econ・fb・plants・defuses を拾う", () => {
    const r = parsePaste("57 | 1 / 8 / 7 | 2 | 0 | 1 | 1");
    expect(r.input).toEqual({ acs: "57", k: "1", d: "8", a: "7", econ: "2", fb: "0", plants: "1", defuses: "1" });
  });
  it("K/D/A の後ろが3つの行は右詰めで当てはめ、econ は拾わない", () => {
    const r = parsePaste("74 | 7 / 16 / 5 | 0 | 2 | 0");
    expect(r.input).toEqual({ acs: "74", k: "7", d: "16", a: "5", fb: "0", plants: "2", defuses: "0" });
    expect(r.filled).not.toContain("econ");
  });
  it("`ダメージ : 38.9` から dmg_r を拾う", () => expect(parsePaste("ダメージ : 38.9").input).toEqual({ dmg_r: "38.9" }));
  it("調整キル数・調整デス数・トレード数・アシスト数・設置数・解除数の /R を拾う", () => {
    const r = parsePaste("調整キル数 : 0.05\n調整デス数 : 0.62\nトレード数 : 0.13\nアシスト数 : 0.47\n設置数 : 0.07\n解除数 : 0.07\nキル数 0.42");
    expect(r.input).toEqual({ kill_r: "0.42", death_r: "0.62", trade_r: "0.13", assist_r: "0.47", plant_r: "0.07", defuse_r: "0.07" });
  });
  it("`アビリティーの使用`・`補助系使用量` から ability_r を拾う", () => {
    expect(parsePaste("アビリティーの使用 : 0.67").input).toEqual({ ability_r: "0.67" });
    expect(parsePaste("補助系使用量 0.5").input).toEqual({ ability_r: "0.5" });
  });
  it("区切りの「:」「：」や空白がなくても拾う", () => {
    expect(parsePaste("ダメージ：38.9").input).toEqual({ dmg_r: "38.9" });
    expect(parsePaste("ダメージ38.9").input).toEqual({ dmg_r: "38.9" });
    expect(parsePaste("勝利13：2").input.score_ally).toBe("13");
  });
  it("拾えない行は無視し、filled に拾った欄のキーを返す", () => {
    const r = parsePaste("関係ない行\nダメージ : 10\n適当な文章です");
    expect(r.input).toEqual({ dmg_r: "10" });
    expect(r.filled).toEqual(["dmg_r"]);
  });
  it("何も拾えなければ filled が空", () => {
    expect(parsePaste("").filled).toEqual([]);
    expect(parsePaste("あいうえお").input).toEqual({});
  });
});

describe("parsePaste の PS・trade(T-0187)", () => {
  it.fails("成績の行の1列目を ps に入れ、K/D/A の後ろを trade・fb・plants・defuses の順に拾う [T-0187]", () => {
    const r = parsePaste("57 | 1 / 8 / 7 | 2 | 0 | 1 | 1");
    expect(r.input).toEqual({ ps: "57", k: "1", d: "8", a: "7", trade: "2", fb: "0", plants: "1", defuses: "1" });
    expect(r.filled).not.toContain("acs");
    expect(r.filled).not.toContain("econ");
  });
  it.fails("K/D/A の後ろが3つの行は左詰めで、defuses は拾わない [T-0187]", () => {
    const r = parsePaste("74 | 7 / 16 / 5 | 0 | 2 | 0");
    expect(r.input).toEqual({ ps: "74", k: "7", d: "16", a: "5", trade: "0", fb: "2", plants: "0" });
    expect(r.filled).not.toContain("defuses");
  });
  it.fails("K/D/A の後ろが5つ以上の行は、先頭の4つだけを使う [T-0187]", () => {
    const r = parsePaste("57 | 1 / 8 / 7 | 2 | 0 | 1 | 1 | 9");
    expect(r.input.trade).toBe("2");
    expect(r.input.defuses).toBe("1");
  });
});
