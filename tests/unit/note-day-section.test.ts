import { describe, expect, it } from "vitest";
import { getDaySection, getMatchReflections, renderMatchBlock, setDaySection, splitMatches } from "../../src/core/note";

const M = (n: number, sb: string, refl: string) => `## ${n}戦目\n### 試合結果\n\`\`\`scoreboard\n${sb}\n\`\`\`\n\n### 振り返り\n${refl}\n`;
const NOTE = `記入日時: x\n\n${M(1, "ps: 1", "振り返り1")}\n${M(2, "ps: 2", "振り返り2")}`;

describe("getDaySection(T-0226)", () => {
  it.fails("節の本文を返し、なければ空文字。完全一致で `## 分析時間` は `分析` ではない [T-0226]", () => {
    const t = "記入日時: x\n\n## ブリーフィング\n  本文1\n本文2  \n\n## 分析時間\n別の節\n\n## 分析\n末尾の分析\n";
    expect(getDaySection(t, "ブリーフィング")).toBe("本文1\n本文2");
    expect(getDaySection(t, "分析")).toBe("末尾の分析");
    expect(getDaySection("## 分析時間\nx\n", "分析")).toBe("");
    expect(getDaySection("記入日時: x\n", "ブリーフィング")).toBe("");
  });
  it.fails("コードブロック内の `## ` を見出しとみなさない [T-0226]", () => {
    const t = "## ブリーフィング\n本文\n```\n## 分析\n```\n続き\n";
    expect(getDaySection(t, "分析")).toBe("");
    expect(getDaySection(t, "ブリーフィング")).toBe("本文\n```\n## 分析\n```\n続き");
  });
});

describe("setDaySection(T-0226)", () => {
  it.fails("ブリーフィングを最初の `## ` 見出しの前に、見出しがなければ末尾に入れる [T-0226]", () => {
    const a = setDaySection(NOTE, "ブリーフィング", "B");
    expect(a.indexOf("## ブリーフィング")).toBeLessThan(a.indexOf("## 1戦目"));
    expect(a.startsWith("記入日時: x\n\n## ブリーフィング\nB\n\n## 1戦目")).toBe(true);
    expect(setDaySection("記入日時: x\n", "ブリーフィング", "B")).toBe("記入日時: x\n\n## ブリーフィング\nB\n");
  });
  it.fails("分析などを末尾に追加し、前との間に空行を1つ置く [T-0226]", () => {
    const a = setDaySection(NOTE, "分析", "A");
    expect(a.endsWith("振り返り2\n\n## 分析\nA\n")).toBe(true);
    expect(setDaySection("記入日時: x", "分析", "A")).toBe("記入日時: x\n\n## 分析\nA\n");
  });
  it.fails("節があれば置き換え、重複させない。ほかの節と試合は変えない [T-0226]", () => {
    const withBoth = setDaySection(setDaySection(NOTE, "ブリーフィング", "B1"), "分析", "A1");
    const next = setDaySection(setDaySection(withBoth, "ブリーフィング", "B2"), "分析", "A2");
    expect(next).toBe(withBoth.replace("B1", "B2").replace("A1", "A2"));
    expect(next.match(/^## ブリーフィング$/gm)).toHaveLength(1);
    expect(next.match(/^## 分析$/gm)).toHaveLength(1);
    expect(splitMatches(next).map((m) => m.matchNumber)).toEqual([1, 2]);
    expect(next).toContain("振り返り2");
  });
  it.fails("複数行の本文と、前後の空白を除いた本文を扱う [T-0226]", () => {
    const a = setDaySection("記入日時: x\n", "ブリーフィング", "\n  #### 反省\n- a\n- b  \n\n");
    expect(a).toBe("記入日時: x\n\n## ブリーフィング\n#### 反省\n- a\n- b\n");
    expect(getDaySection(a, "ブリーフィング")).toBe("#### 反省\n- a\n- b");
  });
  it.fails("CRLF のノートの改行を保つ [T-0226]", () => {
    const a = setDaySection("記入日時: x\r\n\r\n## 分析\r\n古い\r\n", "分析", "新しい");
    expect(a).toBe("記入日時: x\r\n\r\n## 分析\r\n新しい\r\n");
  });
});

describe("getMatchReflections・renderMatchBlock(T-0226)", () => {
  it.fails("試合ごとの振り返りを返し、空の試合・旧形式の試合は含めない [T-0226]", () => {
    const t = `${M(1, "ps: 1", "振り返り1")}\n## 2戦目\n### 試合結果\n\`\`\`scoreboard\nps: 2\n\`\`\`\n\n## 3戦目\n### 分析\n旧\n\`\`\`scoreboard\nps: 3\n\`\`\`\n`;
    expect(getMatchReflections(t)).toEqual([{ matchNumber: 1, text: "振り返り1" }]);
  });
  it.fails("振り返りの中の `#### ` 見出しを本文に含め、次の `###` 以前で止める [T-0226]", () => {
    const t = "## 1戦目\n### 振り返り\n#### 良かった点\n- a\n\n#### 課題\n- b\n\n### 補足\nx\n";
    expect(getMatchReflections(t)).toEqual([{ matchNumber: 1, text: "#### 良かった点\n- a\n\n#### 課題\n- b" }]);
  });
  it.fails("renderMatchBlock が 試合結果・振り返り の順に出し、振り返りが空なら `### 振り返り` を出さない [T-0226]", () => {
    expect(renderMatchBlock(3, "ps: 7", "良かった")).toBe("## 3戦目\n### 試合結果\n```scoreboard\nps: 7\n```\n\n### 振り返り\n良かった\n");
    expect(renderMatchBlock(3, "ps: 7", "  ")).toBe("## 3戦目\n### 試合結果\n```scoreboard\nps: 7\n```\n");
  });
  it.fails("renderMatchBlock の出力を splitMatches が読み、scoreboard の本文を取り出せる [T-0226]", () => {
    const m = splitMatches(renderMatchBlock(2, "ps: 7\nkda: 1/2/3", "x"));
    expect(m).toHaveLength(1);
    expect(m[0].matchNumber).toBe(2);
    expect(m[0].scoreboardBody).toBe("ps: 7\nkda: 1/2/3");
  });
});
