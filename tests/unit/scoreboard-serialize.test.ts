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
