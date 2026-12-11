// 貼り付けたマークダウンが、節の見出しを壊さず、箇条書きにも変わらず保存される(T-0389)
import { describe, expect, it } from "vitest";
import { getDaySection, setDaySection, splitMatches } from "../../src/core/note";
import { buildDayMarkdown, buildMatchMarkdown, createInitialState, defaultTemplates } from "../../src/wizard/flow";
import type { StepTemplate } from "../../src/wizard/types";

const tpl = (step: "analysis" | "briefing" | "reflection", ids: string[], kind: "text" | "list" = "text"): StepTemplate[] => [
  { step, heading: step, fields: ids.map((id) => ({ id, label: id, kind })) },
];
const PASTED = "# Day 3 のレビュー\n\n**3 勝 1 敗でした。**\n\n## ブリーフィングの項目\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n## 良かった点\n\n1. **壁で分断**\n   - 2戦目「挟んだ」\n   - 3戦目「背面」\n";

describe("貼り付けたマークダウンの保存", () => {
  it("箇条書きに変えない。字下げ・表・番号つきの行もそのまま(欄の種類が list でも)", () => {
    const md = buildDayMarkdown("analysis", { a: "1. **壁**\n   - 2戦目\n\n| x | y |\n|---|---|\n| 1 | 2 |" }, tpl("analysis", ["a"], "list"));
    expect(md).toBe("1. **壁**\n   - 2戦目\n\n| x | y |\n|---|---|\n| 1 | 2 |");
  });
  it("欄の見出し(####)の下に貼った # / ## の見出しは、その下の見出し(#####〜)に下げる。相対的な深さは保つ", () => {
    const md = buildDayMarkdown("analysis", { good: PASTED, issues: "本文だけ" }, tpl("analysis", ["good", "issues"]));
    expect(md).toContain("#### good\n##### Day 3 のレビュー");
    expect(md).toContain("###### ブリーフィングの項目");
    expect(md).toContain("###### 良かった点");
    expect(md).not.toMatch(/^#{1,3} /m);
    expect(md).toContain("#### issues\n本文だけ");
    expect(md).toContain("| a | b |\n|---|---|\n| 1 | 2 |");
    expect(md).toContain("1. **壁で分断**\n   - 2戦目「挟んだ」");
  });
  it("欄が1つなら、節(## 分析)の下の見出し(###〜)に下げる", () => {
    const md = buildDayMarkdown("analysis", { a: "# 大\n本文\n## 中\n### 小" }, tpl("analysis", ["a"]));
    expect(md).toBe("### 大\n本文\n#### 中\n##### 小");
  });
  it("すでに十分深い見出しと、コードブロックの中の # は変えない。6より深くはしない", () => {
    expect(buildDayMarkdown("analysis", { a: "#### 既に深い\n本文" }, tpl("analysis", ["a"]))).toBe("#### 既に深い\n本文");
    expect(buildDayMarkdown("analysis", { a: "# 大\n```sh\n# コメント\n## これも\n```" }, tpl("analysis", ["a"]))).toBe("### 大\n```sh\n# コメント\n## これも\n```");
    expect(buildDayMarkdown("analysis", { a: "# 1\n## 2\n### 3\n#### 4\n##### 5\n###### 6" }, tpl("analysis", ["a"]))).toBe("### 1\n#### 2\n##### 3\n###### 4\n###### 5\n###### 6");
  });
  it("見出しの記号だけの行(#タグ、# なしの文)は変えない", () => {
    expect(buildDayMarkdown("analysis", { a: "#タグ つき\nC# の話\n# 見出し" }, tpl("analysis", ["a"]))).toBe("#タグ つき\nC# の話\n### 見出し");
  });
  it("貼ったあとのノートで、分析の節が最後まで読める。再保存で取り残しも出ない", () => {
    const md = buildDayMarkdown("analysis", { a: PASTED }, tpl("analysis", ["a"]));
    const note = setDaySection("# Day\n\n## 1戦目\nx\n\n## 2戦目\ny\n", "分析", md);
    const section = getDaySection(note, "分析");
    expect(section).toContain("壁で分断");
    expect(section).toContain("3戦目「背面」");
    const again = setDaySection(note, "分析", buildDayMarkdown("analysis", { a: "書き直し" }, tpl("analysis", ["a"])));
    expect(again).not.toContain("壁で分断");
    expect(again).not.toContain("Day 3 のレビュー");
    expect(again.match(/^## /gm)?.length).toBe(3); // 1戦目・2戦目・分析
  });
  it("試合の振り返りも同じ。## N戦目 の構造(試合の区切り)を壊さない", () => {
    const state = { ...createInitialState([], 1), fields: { review: "# 総評\n良かった\n## 次回\n- 壁" } };
    const md = buildMatchMarkdown(state, defaultTemplates());
    const matches = splitMatches(md);
    expect(matches).toHaveLength(1);
    expect(md).toContain("#### 総評");
    expect(md).toContain("##### 次回");
    expect(md.match(/^## /gm)?.length).toBe(1);
    expect(md).toContain("- 壁");
  });
});
