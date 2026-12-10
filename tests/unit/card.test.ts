import { describe, expect, it } from "vitest";
import { buildCardModel, resultClass } from "../../src/view/card";
import { parseScoreboard } from "../../src/core/scoreboard";

const card = (body: string) => buildCardModel(parseScoreboard(body));

describe("buildCardModel", () => {
  it("header に結果・スコア `13-2`・エージェント・マップを入れる", () => {
    expect(card("result: VICTORY\nscore: 13-2\nagent: セージ\nmap: アセント").header).toEqual({ result: "VICTORY", score: "13-2", agent: "セージ", map: "アセント" });
  });
  it("main に ACS・K/D/A `1/8/7`・K/D(自動計算)を入れる", () => {
    expect(card("acs: 57\nkda: 1/8/7").main).toEqual({ acs: 57, kda: "1/8/7", kd: 0.13 });
  });
  it("grid に値のある /R の項目だけを入れる", () => {
    expect(card("dmg_r: 38.9\nkill_r: 0.05").grid).toEqual([{ label: "ダメージ/R", value: 38.9 }, { label: "調整済みキル/R", value: 0.05 }]);
  });
  it("値がなければ項目を出さない", () => {
    const c = card("result: DRAW");
    expect(c.main).toEqual({});
    expect(c.grid).toEqual([]);
    expect(c.header).toEqual({ result: "DRAW" });
  });
  it("unreadable があれば「読めない行があります(N行目)」(複数行は最初の行番号)", () => {
    expect(card("acs: 1\n読めない\nx: y\nまた読めない").unreadableNotice).toBe("読めない行があります(2行目)");
  });
  it("unreadable がなければ null", () => expect(card("acs: 1").unreadableNotice).toBeNull());
  it("legacy の値も同じカードになる", () => {
    expect(card("結果: VICTORY\nスコア: 13-2\nK: 1\nD: 8\nA: 7")).toEqual(card("result: VICTORY\nscore: 13-2\nkda: 1/8/7"));
  });
});

describe("resultClass", () => {
  it("VICTORY は勝ちのクラス", () => expect(resultClass("VICTORY")).toBe("mm-result-win"));
  it("DEFEAT は負けのクラス", () => expect(resultClass("DEFEAT")).toBe("mm-result-loss"));
  it("DRAW と未入力は引き分け/なしのクラス", () => {
    expect(resultClass("DRAW")).toBe("mm-result-draw");
    expect(resultClass(undefined)).toBe("mm-result-none");
  });
});

describe("buildCardModel の PS(T-0188)", () => {
  it("main に ps と acs と kda と kd が入る", () => {
    expect(card("ps: 57\nacs: 40\nkda: 1/8/7").main).toEqual({ ps: 57, acs: 40, kda: "1/8/7", kd: 0.13 });
  });
  it("ps がなく acs だけなら main.ps は入らない(今の動作)", () => {
    expect(card("acs: 40").main).toEqual({ acs: 40 });
  });
});

describe("buildCardModel の不明(T-0202)", () => {
  it.fails("unknown に、値がなく不明のキーを表示用のキーで入れる [T-0202]", () => {
    expect(card("result: ?\nscore: ?\nps: ?\nkda: ?\nagent: ?").unknown).toEqual(expect.arrayContaining(["result", "score", "ps", "kda", "agent"]));
    expect(card("ps: 57\nresult: ?").unknown).toEqual(["result"]);
  });
  it.fails("不明がなければ unknown は空配列 [T-0202]", () => {
    expect(card("ps: 57").unknown).toEqual([]);
  });
});
