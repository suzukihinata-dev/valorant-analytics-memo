import { describe, expect, it } from "vitest";
import { buildAiText } from "../../src/ai/prompt";

const prev = { analysis: "AAA", briefing: "BBB", scoreboard: "SSS" };
const cur = { analysis: "aaa", briefing: "bbb", scoreboard: "sss" };

describe("buildAiText", () => {
  it("前の試合の分析 → ブリーフィング → 対戦結果の順", () => {
    const t = buildAiText(prev, cur, "依頼");
    const idx = ["AAA", "BBB", "SSS"].map((x) => t.indexOf(x));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    expect(t.indexOf("SSS")).toBeLessThan(t.indexOf("bbb"));
  });
  it("依頼文を付ける", () => expect(buildAiText(prev, cur, "これを分析して")).toContain("これを分析して"));
  it("前の試合がなければ現在の試合だけ", () => {
    const t = buildAiText(null, cur, "依頼");
    expect(t).not.toContain("前の試合");
    expect(t).toContain("bbb");
  });
  it("見出しラベルで各部分を区別する", () => {
    const t = buildAiText(prev, cur, "依頼");
    for (const h of ["## 前の試合", "## 今回の試合", "### 分析", "### ブリーフィング", "### 対戦結果"]) expect(t).toContain(h);
  });
  it("空の部分は省く", () => {
    const t = buildAiText(null, { analysis: "", briefing: "bbb", scoreboard: "" }, "依頼");
    expect(t).not.toContain("### 分析");
    expect(t).not.toContain("### 対戦結果");
    expect(t).toContain("### ブリーフィング");
  });
  it("依頼文が空でもエラーにしない", () => {
    expect(() => buildAiText(null, cur, "")).not.toThrow();
    expect(buildAiText(null, cur, "").startsWith("## 今回の試合")).toBe(true);
  });
});
