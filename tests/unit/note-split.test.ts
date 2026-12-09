import { describe, expect, it } from "vitest";
import { splitMatches } from "../../src/core/note";

const block = (b: string) => "```scoreboard\n" + b + "\n```";

describe("splitMatches", () => {
  it("`## N戦目` の見出しごとに分ける", () => {
    const m = splitMatches("## 1戦目\na\n\n## 2戦目\nb\n");
    expect(m.map((s) => s.matchNumber)).toEqual([1, 2]);
    expect(m[0].text).toBe("## 1戦目\na\n");
    expect(m[1].text).toBe("## 2戦目\nb\n");
  });
  it("見出しの前の文章は試合に含めない", () => {
    const m = splitMatches("記入日時: 2026-12-09 21:00\n\n## 1戦目\na");
    expect(m).toHaveLength(1);
    expect(m[0].text.startsWith("## 1戦目")).toBe(true);
  });
  it("`###` 以下の見出しでは分けない", () => {
    const m = splitMatches("## 1戦目\n### ブリーフィング\n- a\n#### 小\n");
    expect(m).toHaveLength(1);
    expect(m[0].text).toContain("### ブリーフィング");
  });
  it("コードブロックの中の `##` は見出しとみなさない", () => {
    const m = splitMatches("## 1戦目\n```\n## 2戦目\n```\nx");
    expect(m.map((s) => s.matchNumber)).toEqual([1]);
  });
  it("各セクションの最初の scoreboard ブロックの本文を返す", () => {
    const m = splitMatches(`## 1戦目\n${block("result: VICTORY\nacs: 57")}\n`);
    expect(m[0].scoreboardBody).toBe("result: VICTORY\nacs: 57");
  });
  it("同じセクションに2つ目のブロックがあっても最初だけ", () => {
    const m = splitMatches(`## 1戦目\n${block("acs: 1")}\n${block("acs: 2")}\n`);
    expect(m[0].scoreboardBody).toBe("acs: 1");
  });
  it("ブロックがなければ scoreboardBody は undefined", () => {
    expect(splitMatches("## 1戦目\nただの文章\n")[0].scoreboardBody).toBeUndefined();
  });
  it("headingLine は見出しの 0 始まりの行番号", () => {
    const m = splitMatches("a\nb\n## 1戦目\nc\n## 2戦目\n");
    expect(m.map((s) => s.headingLine)).toEqual([2, 4]);
  });
  it("`## N戦目` が1つもなければ空配列", () => {
    expect(splitMatches("")).toEqual([]);
    expect(splitMatches("## メモ\nあ\n")).toEqual([]);
  });
});
