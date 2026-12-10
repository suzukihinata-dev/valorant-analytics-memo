import { describe, expect, it } from "vitest";
import { parseScoreboard, serializeScoreboard } from "../../src/core/scoreboard";
import type { ScoreboardValues } from "../../src/core/types";

const v = (x: Partial<ScoreboardValues>): ScoreboardValues => ({ custom: {}, ...x });

describe("serializeScoreboard", () => {
  it("F4-1 の順で `キー: 値` を書く", () => {
    const body = serializeScoreboard(v({ defuses: 1, acs: 57, result: "VICTORY", agent: "セージ", map: "アセント", econ: 2 }));
    expect(body.split("\n")).toEqual(["result: VICTORY", "agent: セージ", "map: アセント", "acs: 57", "econ: 2", "defuses: 1"]);
  });
  it("空欄(undefined)の項目は書かない", () => {
    expect(serializeScoreboard(v({ result: "DRAW" }))).toBe("result: DRAW");
  });
  it("score_ally と score_enemy が揃えば `score: 13-2`", () => {
    expect(serializeScoreboard(v({ score_ally: 13, score_enemy: 2 }))).toBe("score: 13-2");
    expect(serializeScoreboard(v({ score_ally: 13 }))).toBe("");
  });
  it("k・d・a が3つ揃えば `kda: 1/8/7`(欠けていれば書かない)", () => {
    expect(serializeScoreboard(v({ k: 1, d: 8, a: 7 }))).toBe("kda: 1/8/7");
    expect(serializeScoreboard(v({ k: 1, d: 8 }))).toBe("");
  });
  it("custom は `custom.<名前>: 値` で標準項目の後に書く", () => {
    expect(serializeScoreboard(v({ acs: 1, custom: { ヘッドショット: 12 } }))).toBe("acs: 1\ncustom.ヘッドショット: 12");
  });
  it("unknownLines は末尾にそのまま残す", () => {
    expect(serializeScoreboard(v({ acs: 1 }), ["memo: 手書き"])).toBe("acs: 1\nmemo: 手書き");
  });
  it("parseScoreboard の結果を戻すと元の本文と同じになる(往復)", () => {
    const body = "result: VICTORY\nscore: 13-2\nagent: セージ\nmap: アセント\nacs: 57\nkda: 1/8/7\nfb: 0\ndmg_r: 38.9\nkill_r: 0.05\ncustom.x: 3\nmemo: 手書き";
    const p = parseScoreboard(body);
    expect(serializeScoreboard(p.values, p.unknownLines)).toBe(body);
  });
  it("legacy で読んだ値も新形式のキーで書く", () => {
    const p = parseScoreboard("結果: VICTORY\nスコア: 13-2\nK: 1\nD: 8\nA: 7");
    expect(serializeScoreboard(p.values, p.unknownLines)).toBe("result: VICTORY\nscore: 13-2\nkda: 1/8/7");
  });
});

describe("trade と PS(T-0187)", () => {
  it("serializeScoreboard は ps、acs、kda、trade、econ、fb、plants、defuses の順に書く", () => {
    const body = serializeScoreboard(v({ defuses: 1, fb: 0, econ: 5, trade: 2, k: 1, d: 8, a: 7, acs: 40, ps: 57, map: "アセント" }));
    expect(body.split("\n")).toEqual(["map: アセント", "ps: 57", "acs: 40", "kda: 1/8/7", "trade: 2", "econ: 5", "fb: 0", "defuses: 1"]);
  });
  it("trade: 2 を values.trade に数値で読み、unknownLines に入れない", () => {
    const p = parseScoreboard("trade: 2");
    expect(p.values.trade).toBe(2);
    expect(p.unknownLines).toEqual([]);
  });
  it("ps と trade を含む scoreboard を読んで書くと、同じ本文になる(ラウンドトリップ)", () => {
    const body = "ps: 57\nkda: 1/8/7\ntrade: 2";
    const p = parseScoreboard(body);
    expect(serializeScoreboard(p.values, p.unknownLines)).toBe(body);
  });
  it("既存ノートの acs・econ の行は、今までどおり読んで書ける", () => {
    const body = "acs: 57\nkda: 1/8/7\necon: 2";
    const p = parseScoreboard(body);
    expect(p.values).toMatchObject({ acs: 57, econ: 2 });
    expect(serializeScoreboard(p.values, p.unknownLines)).toBe(body);
  });

});

describe("serializeScoreboard の不明 `?`(T-0202)", () => {
  it.fails("値がなく不明のキーを `キー: ?` で、保存するキーの順に書く [T-0202]", () => {
    expect(serializeScoreboard(v({ unknown: ["ps", "result", "agent"] })).split("\n")).toEqual(["result: ?", "agent: ?", "ps: ?"]);
  });
  it.fails("score・kda は構成する値のどれかが不明のとき `score: ?`・`kda: ?` と書く [T-0202]", () => {
    expect(serializeScoreboard(v({ score_ally: 13, unknown: ["score_enemy"] }))).toBe("score: ?");
    expect(serializeScoreboard(v({ k: 1, d: 8, unknown: ["a"] }))).toBe("kda: ?");
  });
  it.fails("値があれば値が優先され、読んで書いて同じ本文になる [T-0202]", () => {
    expect(serializeScoreboard(v({ ps: 57, unknown: ["ps"] }))).toBe("ps: 57");
    const body = "result: ?\nscore: ?\nagent: セージ\nps: ?\nkda: ?";
    const p = parseScoreboard(body);
    expect(serializeScoreboard(p.values, p.unknownLines)).toBe(body);
  });
});
