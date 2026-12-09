import { describe, expect, it } from "vitest";
import { defaultInstruction, extractTexts } from "../../src/ai/prompt";

const SECTION = "## 2戦目\n### ブリーフィング\n- 詰める\n- 声\n### 分析\n#### 課題\n- 遅い\n\n### 自由記述\nメモ\n\n```scoreboard\n\nresult: VICTORY\nacs: 57\n\n```\n";

describe("defaultInstruction", () => {
  it("空でない文章", () => expect(defaultInstruction().trim().length).toBeGreaterThan(0));
  it("分析・ブリーフィング・対戦結果に触れている", () => {
    const t = defaultInstruction();
    for (const w of ["分析", "ブリーフィング", "対戦結果"]) expect(t).toContain(w);
  });
});

describe("extractTexts", () => {
  const t = extractTexts(SECTION);
  it("`### 分析` の本文を取り出す", () => expect(t.analysis).toBe("#### 課題\n- 遅い"));
  it("`### ブリーフィング` の本文を取り出す", () => expect(t.briefing).toBe("- 詰める\n- 声"));
  it("scoreboard ブロックの本文を取り出す", () => expect(t.scoreboard).toBe("result: VICTORY\nacs: 57"));
  it("ない部分は空文字", () => expect(extractTexts("## 1戦目\nただの文章\n")).toEqual({ analysis: "", briefing: "", scoreboard: "" }));
  it("次の `###` 見出しの手前までを本文とする", () => {
    expect(extractTexts("### ブリーフィング\nA\n### 分析\nB\n### 自由記述\nC\n").analysis).toBe("B");
    expect(extractTexts("### ブリーフィング\nA\n### 分析\nB\n").briefing).toBe("A");
  });
  it("scoreboard ブロックの前後の空行を除く", () => {
    expect(extractTexts("```scoreboard\n\n\nacs: 1\n\n```\n").scoreboard).toBe("acs: 1");
  });
});
