import { describe, expect, it } from "vitest";
import { buildDayAiText, collectDayAiInput, defaultInstruction } from "../../src/ai/prompt";

const M = (n: number, sb: string, refl: string) => `## ${n}戦目\n### 試合結果\n\`\`\`scoreboard\n${sb}\n\`\`\`\n\n### 振り返り\n${refl}\n`;
const PREV = `記入日時: x\n\n## ブリーフィング\n前のブリーフ\n\n${M(1, "ps: 1", "前の振り返り")}\n## 分析\n前の分析\n`;
const CUR = `記入日時: x\n\n## ブリーフィング\n今のブリーフ\n\n${M(1, "ps: 2", "今の振り返り1")}\n${M(2, "ps: 3", "今の振り返り2")}\n## 分析\n今の分析\n`;
const OLD = "## 1戦目\n### ブリーフィング\n旧ブリーフ1\n### 分析\n旧分析1\n\n```scoreboard\nps: 5\n```\n\n## 2戦目\n### ブリーフィング\n旧ブリーフ2\n### 分析\n旧分析2\n\n```scoreboard\nps: 6\n```\n";

describe("collectDayAiInput(T-0227)", () => {
  it.fails("新形式: 前の Day の分析、ブリーフィング、各試合の対戦結果と振り返り、この Day の分析を取り出す [T-0227]", () => {
    expect(collectDayAiInput(PREV, CUR)).toEqual({
      prevAnalysis: "前の分析", briefing: "今のブリーフ", analysis: "今の分析",
      matches: [{ matchNumber: 1, scoreboard: "ps: 2", reflection: "今の振り返り1" }, { matchNumber: 2, scoreboard: "ps: 3", reflection: "今の振り返り2" }],
    });
  });
  it.fails("prevDayText が null なら prevAnalysis は空文字 [T-0227]", () => {
    expect(collectDayAiInput(null, CUR).prevAnalysis).toBe("");
  });
  it.fails("旧形式: ブリーフィングは最初の試合の ブリーフィング、前の Day の分析は最後の試合の 分析、各試合の振り返りは 分析 [T-0227]", () => {
    const i = collectDayAiInput(OLD, OLD);
    expect(i.briefing).toBe("旧ブリーフ1");
    expect(i.prevAnalysis).toBe("旧分析2");
    expect(i.analysis).toBe("");
    expect(i.matches).toEqual([{ matchNumber: 1, scoreboard: "ps: 5", reflection: "旧分析1" }, { matchNumber: 2, scoreboard: "ps: 6", reflection: "旧分析2" }]);
  });
  it.fails("新形式と旧形式が混ざった前の Day・この Day でも取り出せる [T-0227]", () => {
    const a = collectDayAiInput(OLD, CUR);
    expect(a.prevAnalysis).toBe("旧分析2");
    expect(a.briefing).toBe("今のブリーフ");
    const b = collectDayAiInput(PREV, OLD);
    expect(b.prevAnalysis).toBe("前の分析");
    expect(b.briefing).toBe("旧ブリーフ1");
  });
  it.fails("scoreboard ブロックのない試合や、振り返りのない試合も含め、足りない項目は空文字 [T-0227]", () => {
    const i = collectDayAiInput(null, "## 1戦目\n### 試合結果\n```scoreboard\nps: 9\n```\n\n## 2戦目\nメモだけ\n");
    expect(i.matches).toEqual([{ matchNumber: 1, scoreboard: "ps: 9", reflection: "" }, { matchNumber: 2, scoreboard: "", reflection: "" }]);
    expect([i.briefing, i.analysis]).toEqual(["", ""]);
  });
});

describe("buildDayAiText(T-0227)", () => {
  const input = () => collectDayAiInput(PREV, CUR);
  it.fails("依頼文 → 前の Day の分析 → ブリーフィング → 各試合 → この Day の分析 の順に並べる [T-0227]", () => {
    const t = buildDayAiText(input(), "依頼文");
    const order = ["依頼文", "## 前のDayの分析", "前の分析", "## このDayのブリーフィング", "今のブリーフ", "## 1戦目", "ps: 2", "今の振り返り1", "## 2戦目", "ps: 3", "今の振り返り2", "## このDayの分析", "今の分析"].map((x) => t.indexOf(x));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it.fails("中身のない節は出さず、依頼文が空なら先頭に空行を作らない [T-0227]", () => {
    const t = buildDayAiText({ prevAnalysis: "", briefing: "", matches: [{ matchNumber: 1, scoreboard: "ps: 1", reflection: "" }], analysis: "" }, "  ");
    expect(t).toBe("## 1戦目\n### 対戦結果\nps: 1\n");
    expect(t).not.toContain("前のDayの分析");
    expect(t).not.toContain("### 振り返り");
  });
  it.fails("前の Day のブリーフィングと振り返りは入れない [T-0227]", () => {
    const t = buildDayAiText(input(), "x");
    expect(t).not.toContain("前のブリーフ");
    expect(t).not.toContain("前の振り返り");
  });
  it.fails("各試合は `## N戦目` の下に 対戦結果・振り返り の順で、末尾は改行1つ [T-0227]", () => {
    const t = buildDayAiText({ prevAnalysis: "", briefing: "", matches: [{ matchNumber: 4, scoreboard: "ps: 4", reflection: "振り" }], analysis: "" }, "");
    expect(t).toBe("## 4戦目\n### 対戦結果\nps: 4\n\n### 振り返り\n振り\n");
  });
  it.fails("defaultInstruction が新しい構成の言葉(分析・ブリーフィング・対戦結果・振り返り)を含む [T-0227]", () => {
    for (const w of ["分析", "ブリーフィング", "対戦結果", "振り返り"]) expect(defaultInstruction()).toContain(w);
  });
});
