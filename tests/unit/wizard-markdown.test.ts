import { describe, expect, it } from "vitest";
import { buildDayMarkdown, buildDayReferences, buildMatchMarkdown, createInitialState, defaultTemplates } from "../../src/wizard/flow";
import type { WizardState } from "../../src/wizard/types";

describe("新しい構成の Markdown(T-0226)", () => {
  const base2 = (over: Partial<WizardState> = {}): WizardState => ({ ...createInitialState([], 2), scoreboard: { ps: "57" }, ...over });
  const T2 = defaultTemplates();
  it("buildMatchMarkdown: `## N戦目` / `### 試合結果` / `### 振り返り` の順で出力する", () => {
    const md = buildMatchMarkdown(base2({ fields: { review: "良かった" } }), T2);
    expect(md).toBe("## 2戦目\n### 試合結果\n```scoreboard\nps: 57\n```\n\n### 振り返り\n良かった\n");
  });
  it("buildMatchMarkdown: 振り返りが空なら `### 振り返り` を出さない", () => {
    const md = buildMatchMarkdown(base2({ fields: { review: "  " } }), T2);
    expect(md).not.toContain("### 振り返り");
    expect(md.startsWith("## 2戦目\n### 試合結果\n")).toBe(true);
  });
  it("buildDayMarkdown: `#### 見出し` と入力した文章をそのまま作り(字下げ・記号・空行を保つ)、空の欄を出さず、すべて空なら空文字", () => {
    expect(buildDayMarkdown("briefing", { reflection: "\n a\n\n- b  \n", focus: "c" }, T2)).toBe("#### 前回までの反省\n a\n\n- b\n\n#### このDayで意識すること\nc");
    expect(buildDayMarkdown("analysis", { good: "x", issues: "  " }, T2)).toBe("#### 良かった点\nx");
    expect(buildDayMarkdown("analysis", {}, T2)).toBe("");
    expect(buildDayMarkdown("analysis", { good: ["昔の", "下書き"] }, T2)).toBe("#### 良かった点\n昔の\n下書き"); // 配列(昔の下書き)は改行でつなぐ
    expect(buildDayMarkdown("analysis", { good: "# 自分の見出し\n**太字**" }, T2)).toBe("#### 良かった点\n##### 自分の見出し\n**太字**"); // マークダウンはそのまま。ただし見出しは、節を壊さないよう欄の見出しの下へ下げる(T-0389)
  });
  const PREV = "## 1戦目\n### 試合結果\n```scoreboard\nps: 1\n```\n\n### 振り返り\n前の振り返り1\n\n## 2戦目\n### 試合結果\n```scoreboard\nps: 2\n```\n\n### 振り返り\n前の振り返り2\n\n## 分析\n前の分析\n";
  it("buildDayReferences: briefing は前の Day の分析と各試合の振り返り、analysis はこの Day の各試合の振り返り", () => {
    const b = buildDayReferences("briefing", PREV, null);
    expect(b).toEqual([{ title: "前のDayの分析", text: "前の分析" }, { title: "前のDayの各試合の振り返り", text: "1戦目\n前の振り返り1\n\n2戦目\n前の振り返り2" }]);
    expect(buildDayReferences("analysis", PREV, PREV)).toEqual([{ title: "このDayの各試合の振り返り", text: "1戦目\n前の振り返り1\n\n2戦目\n前の振り返り2" }]);
  });
  it("buildDayReferences: 空は含めず、旧形式の前の Day は最後の試合の `### 分析` を使う", () => {
    expect(buildDayReferences("briefing", null, null)).toEqual([]);
    const old = "## 1戦目\n### 分析\n旧分析\n\n```scoreboard\nps: 5\n```\n";
    expect(buildDayReferences("briefing", old, null)).toEqual([{ title: "前のDayの分析", text: "旧分析" }]);
  });
});
