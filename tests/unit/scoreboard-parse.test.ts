import { describe, expect, it } from "vitest";
import { parseScoreboard } from "../../src/core/scoreboard";

describe("parseScoreboard", () => {
  it("1行1項目の `キー: 値` を読む", () => {
    const p = parseScoreboard("result: VICTORY\nacs: 57");
    expect(p.values.result).toBe("VICTORY");
    expect(p.values.acs).toBe(57);
    expect(p.unreadable).toEqual([]);
    expect(p.legacy).toBe(false);
  });
  it("`score: 13-2` を score_ally=13、score_enemy=2 にする", () => {
    const v = parseScoreboard("score: 13-2").values;
    expect([v.score_ally, v.score_enemy]).toEqual([13, 2]);
  });
  it("`kda: 1/8/7` を k=1、d=8、a=7 にする", () => {
    const v = parseScoreboard("kda: 1/8/7").values;
    expect([v.k, v.d, v.a]).toEqual([1, 8, 7]);
  });
  it("数値の項目を number、agent・map を文字列にする", () => {
    const v = parseScoreboard("agent: セージ\nmap: アセント\ndmg_r: 38.9\nfb: 0").values;
    expect(v.agent).toBe("セージ");
    expect(v.map).toBe("アセント");
    expect(v.dmg_r).toBe(38.9);
    expect(v.fb).toBe(0);
  });
  it("result が VICTORY/DEFEAT/DRAW 以外なら読めない行にする", () => {
    const p = parseScoreboard("result: WIN");
    expect(p.values.result).toBeUndefined();
    expect(p.unreadable).toEqual([{ line: 1, text: "result: WIN" }]);
  });
  it("空行は無視する", () => {
    const p = parseScoreboard("\nacs: 1\n\n  \nk: 2\n");
    expect(p.unreadable).toEqual([]);
    expect(p.values.k).toBe(2);
  });
  it("知らないキーの行を unknownLines に元の順で残す", () => {
    const p = parseScoreboard("memo: 手書き\nacs: 1\nfoo: bar");
    expect(p.unknownLines).toEqual(["memo: 手書き", "foo: bar"]);
    expect(p.unreadable).toEqual([]);
  });
  it("`キー: 値` の形でない行を unreadable に行番号(1 始まり)つきで返す", () => {
    const p = parseScoreboard("acs: 1\nk: 2\nこれは読めない");
    expect(p.unreadable).toEqual([{ line: 3, text: "これは読めない" }]);
    const q = parseScoreboard("acs: abc");
    expect(q.unreadable.map((u) => u.line)).toEqual([1]);
  });
  it("`custom.<名前>: 数値` を custom に入れる", () => {
    const v = parseScoreboard("custom.ヘッドショット: 12").values;
    expect(v.custom).toEqual({ ヘッドショット: 12 });
  });
  it("Artifact 版の日本語キーを読み、legacy を true にする", () => {
    const p = parseScoreboard("結果: VICTORY\nスコア: 13-2\nK: 1\nD: 8\nA: 7\nダメージ/R: 38.9");
    expect(p.legacy).toBe(true);
    expect(p.values.result).toBe("VICTORY");
    expect([p.values.score_ally, p.values.score_enemy, p.values.k, p.values.d, p.values.a]).toEqual([13, 2, 1, 8, 7]);
    expect(p.values.dmg_r).toBe(38.9);
  });
});

describe("parseScoreboard の不明 `?`(T-0202)", () => {
  const u = (body: string) => parseScoreboard(body).values.unknown;
  it("`result: ?` を unknown に入れ、result の値は付けず、unreadable にしない", () => {
    const p = parseScoreboard("result: ?");
    expect(p.values.unknown).toEqual(["result"]);
    expect(p.values.result).toBeUndefined();
    expect(p.unreadable).toEqual([]);
  });
  it("`score: ?` は score_ally・score_enemy、`kda: ?` は k・d・a を不明にする", () => {
    expect(u("score: ?")).toEqual(expect.arrayContaining(["score_ally", "score_enemy"]));
    expect(u("kda: ?")).toEqual(expect.arrayContaining(["k", "d", "a"]));
  });
  it("数値のキー(`ps: ?`)と `agent: ?` を不明にする", () => {
    expect(u("ps: ?\nagent: ?")).toEqual(expect.arrayContaining(["ps", "agent"]));
  });
  it("値のある行は、同じキーの不明より優先する(今の動作を保つ)", () => {
    const p = parseScoreboard("ps: ?\nps: 57");
    expect(p.values.ps).toBe(57);
    expect(p.values.unknown ?? []).not.toContain("ps");
  });
  it("custom.x: ? は今までどおり読めない行、知らないキーの ? は unknownLines に元のまま残す", () => {
    const p = parseScoreboard("custom.x: ?\nmemo: ?");
    expect(p.unreadable).toEqual([{ line: 1, text: "custom.x: ?" }]);
    expect(p.unknownLines).toEqual(["memo: ?"]);
    expect(p.values.unknown ?? []).toEqual([]);
  });
  it("不明がなければ unknown は付かない", () => {
    expect(parseScoreboard("ps: 57").values.unknown).toBeUndefined();
  });
});
