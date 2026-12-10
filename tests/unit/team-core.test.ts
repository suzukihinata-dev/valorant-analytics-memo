// REQ-115 他のメンバーのスコアボード: team ブロックの読み書きと入力チェック(T-0267)
import { describe, expect, it } from "vitest";
import { findTeamBlock, parseTeam, serializeTeam, teamToInput, toTeamMembers, validateTeamInput } from "../../src/core/team";

const ANN = { name: "Ann", agent: "ジェット", ps: 80, k: 20, d: 10, a: 5, trade: 2, fb: 1, plants: 0, defuses: 0 };
const ANN_LINE = "- name: Ann | agent: ジェット | ps: 80 | kda: 20/10/5 | trade: 2 | fb: 1 | plants: 0 | defuses: 0";

describe("serializeTeam", () => {
  it("1人1行。kda は k/d/a、空の項目は書かない", () => {
    expect(serializeTeam([ANN])).toBe(ANN_LINE);
    expect(serializeTeam([{ name: "Bob", k: 3, d: 9, a: 1 }])).toBe("- name: Bob | kda: 3/9/1");
  });
  it("不明は `?`(kda は3つとも不明のとき `kda: ?`)", () => {
    expect(serializeTeam([{ name: "Bob", agent: "ソーヴァ", k: 3, d: 9, a: 1, unknown: ["ps", "trade"] }])).toBe("- name: Bob | agent: ソーヴァ | ps: ? | kda: 3/9/1 | trade: ?");
    expect(serializeTeam([{ name: "Cy", unknown: ["k", "d", "a"] }])).toBe("- name: Cy | kda: ?");
  });
  it("名前の `|` や改行は書き換えて、行を壊さない", () => {
    expect(serializeTeam([{ name: "a|b\nc" }])).toBe("- name: a/b c");
  });
  it("メンバーがいなければ空文字", () => {
    expect(serializeTeam([])).toBe("");
  });
});
describe("parseTeam", () => {
  it("書き出した形を読み戻せる", () => {
    const members = [ANN, { name: "Bob", agent: "ソーヴァ", k: 3, d: 9, a: 1, unknown: ["ps"] }];
    expect(parseTeam(serializeTeam(members)).members).toEqual(members);
  });
  it("先頭の `- ` なし・空行・余分な空白を許す", () => {
    const r = parseTeam("\nname: Ann |  ps:80 | kda: 1 / 2 / 3\n");
    expect(r.members).toEqual([{ name: "Ann", ps: 80, k: 1, d: 2, a: 3 }]);
    expect(r.unreadable).toEqual([]);
  });
  it("`kda: ?` は k・d・a の不明", () => {
    expect(parseTeam("- name: Cy | kda: ?").members[0].unknown).toEqual(["k", "d", "a"]);
  });
  it("読めない行は unreadable に分け、読める行は読む。知らないキーは失わない", () => {
    const r = parseTeam("- name: Ann | ps: abc\nただの文章\n- name: Bob | mood: 良い | ps: 5");
    expect(r.unreadable.map((u) => u.line)).toEqual([1, 2]);
    expect(r.members).toHaveLength(1);
    expect(r.members[0]).toEqual({ name: "Bob", ps: 5, extra: ["mood: 良い"] });
    expect(serializeTeam(r.members)).toBe("- name: Bob | ps: 5 | mood: 良い");
  });
  it("空のブロックはメンバーなし", () => {
    expect(parseTeam("").members).toEqual([]);
  });
});
describe("findTeamBlock", () => {
  it("最初の team ブロックの範囲(フェンスを含む)", () => {
    expect(findTeamBlock(["## 1戦目", "```scoreboard", "ps: 1", "```", "```team", "- name: A", "```"])).toEqual({ start: 4, end: 6 });
    expect(findTeamBlock(["## 1戦目", "```scoreboard", "```"])).toBeNull();
    expect(findTeamBlock(["```team", "- name: A"])).toBeNull(); // 閉じていない
  });
});
describe("入力(文字列)との変換", () => {
  const input = [
    { name: " Ann ", agent: "ジェット", ps: "80", k: "20", d: "10", a: "5", trade: "2", fb: "1", plants: "0", defuses: "0" },
    { name: "", agent: "", ps: "", k: "", d: "", a: "", trade: "", fb: "", plants: "", defuses: "" }, // 空の行は捨てる
    { name: "Bob", ps: "?", k: "3", d: "9", a: "1" },
    { name: "Cy", k: "?", d: "1", a: "1" },
    { ps: "８０．５" },
  ];
  it("toTeamMembers: 空の行を捨て、数値にし、`?` は不明にする(kda のどれかが `?` なら kda 全体が不明)", () => {
    expect(toTeamMembers(input)).toEqual([
      ANN,
      { name: "Bob", k: 3, d: 9, a: 1, unknown: ["ps"] },
      { name: "Cy", unknown: ["k", "d", "a"] },
      { ps: 80.5 },
    ]);
  });
  it("teamToInput: 数値は文字列、不明は `?`", () => {
    expect(teamToInput([ANN, { name: "Cy", unknown: ["k", "d", "a", "ps"] }])).toEqual([
      { name: "Ann", agent: "ジェット", ps: "80", k: "20", d: "10", a: "5", trade: "2", fb: "1", plants: "0", defuses: "0" },
      { name: "Cy", ps: "?", k: "?", d: "?", a: "?" },
    ]);
  });
});
describe("validateTeamInput", () => {
  const fields = (t: Record<string, string>[]) => validateTeamInput(t).map((e) => e.field);
  it("正しい入力・空の行はエラーなし", () => {
    expect(fields([{ name: "Ann", ps: "80", k: "1", d: "2", a: "3", trade: "0" }, {}, { ps: "?" }])).toEqual([]);
  });
  it("数字でない・整数でない・範囲外は team.<行>.<キー> のエラー", () => {
    expect(fields([{ ps: "abc" }, { k: "1.5", d: "1", a: "1" }, { k: "100", d: "1", a: "1" }, { fb: "31" }])).toEqual(["team.0.ps", "team.1.k", "team.2.k", "team.3.fb"]);
    expect(validateTeamInput([{ ps: "abc" }])[0].message).toContain("PS");
  });
  it("kda は、どれかを入れたら3つとも要る(`?` でもよい)", () => {
    expect(fields([{ k: "1" }])).toEqual(["team.0.d", "team.0.a"]);
    expect(fields([{ k: "?", d: "", a: "" }])).toEqual([]);
  });
  it("名前・エージェントは30文字まで", () => {
    expect(fields([{ name: "あ".repeat(31), agent: "い".repeat(31) }])).toEqual(["team.0.name", "team.0.agent"]);
  });
  it("メンバーは最大4人", () => {
    expect(fields(Array.from({ length: 5 }, () => ({ name: "x" })))).toEqual(["team"]);
  });
});
