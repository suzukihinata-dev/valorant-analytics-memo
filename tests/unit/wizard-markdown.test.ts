import { describe, expect, it } from "vitest";
import { buildDayMarkdown, buildDayReferences, buildMatchMarkdown, createInitialState, defaultTemplates, suggestionsFromPrevious } from "../../src/wizard/flow";
import type { MatchSection } from "../../src/core/types";
import type { WizardState } from "../../src/wizard/types";

const sec = (text: string): MatchSection => ({ matchNumber: 1, headingLine: 0, text });

describe("suggestionsFromPrevious", () => {
  const text = "## 1戦目\n### 分析\n#### 良かった点\n- a\n#### 次の試合で試すこと\n- 早めに詰める\n- 声を出す\n\n#### 課題\n- c\n";
  it("最後の試合の「次の試合で試すこと」の箇条書きを返す", () => {
    expect(suggestionsFromPrevious([sec("## 1戦目\n#### 次の試合で試すこと\n- 古い\n"), sec(text)])).toEqual(["早めに詰める", "声を出す"]);
  });
  it("見出しがなければ空配列", () => expect(suggestionsFromPrevious([sec("## 1戦目\n### 分析\n- a\n")])).toEqual([]));
  it("前の試合がなければ空配列", () => expect(suggestionsFromPrevious([])).toEqual([]));
  it("箇条書きの記号 `- ` を除く", () => expect(suggestionsFromPrevious([sec("#### 次の試合で試すこと\n- x\n-  y \n")])).toEqual(["x", "y"]));
});

describe("buildMatchMarkdown", () => {
  const base = (over: Partial<WizardState> = {}): WizardState => ({ ...createInitialState([], 2), ...over });
  const T = defaultTemplates();
  it("`## N戦目` で始める", () => expect(buildMatchMarkdown(base(), T).startsWith("## 2戦目\n")).toBe(true));
  it("`### ブリーフィング` などの見出しをテンプレートの順に出力する", () => {
    const md = buildMatchMarkdown(base({ fields: { focus: ["a"], good: ["b"], free: "c" } }), T);
    const idx = ["### ブリーフィング", "### 分析", "### 自由記述"].map((h) => md.indexOf(h));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
  });
  it("list の欄は `- ` の箇条書きにする", () => {
    const md = buildMatchMarkdown(base({ fields: { focus: ["詰める", "声"] } }), T);
    expect(md).toContain("#### この試合で意識すること\n- 詰める\n- 声\n");
  });
  it("空の欄は出力しない", () => {
    const md = buildMatchMarkdown(base({ fields: { focus: [""], free: "  " } }), T);
    expect(md).not.toContain("### ブリーフィング");
    expect(md).not.toContain("### 自由記述");
    expect(md).not.toContain("#### この試合で意識すること");
  });
  it("scoreboard ブロックを末尾に置く(serializeScoreboard を使う)", () => {
    const md = buildMatchMarkdown(base({ scoreboard: { result: "VICTORY", score_ally: "13", score_enemy: "2", k: "1", d: "8", a: "7" } }), T);
    expect(md.endsWith("```scoreboard\nresult: VICTORY\nscore: 13-2\nkda: 1/8/7\n```\n")).toBe(true);
  });
  it("入力値の数値は toScoreboardValues で変換する", () => {
    const md = buildMatchMarkdown(base({ scoreboard: { dmg_r: "３８，９", acs: "５７" } }), T);
    expect(md).toContain("acs: 57");
    expect(md).toContain("dmg_r: 38.9");
  });
});

describe("新しい構成の Markdown(T-0226)", () => {
  const base2 = (over: Partial<WizardState> = {}): WizardState => ({ ...createInitialState([], 2), scoreboard: { ps: "57" }, ...over });
  const T2 = defaultTemplates();
  it.fails("buildMatchMarkdown: `## N戦目` / `### 試合結果` / `### 振り返り` の順で出力する [T-0226]", () => {
    const md = buildMatchMarkdown(base2({ fields: { review: "良かった" } }), T2);
    expect(md).toBe("## 2戦目\n### 試合結果\n```scoreboard\nps: 57\n```\n\n### 振り返り\n良かった\n");
  });
  it.fails("buildMatchMarkdown: 振り返りが空なら `### 振り返り` を出さない [T-0226]", () => {
    const md = buildMatchMarkdown(base2({ fields: { review: "  " } }), T2);
    expect(md).not.toContain("### 振り返り");
    expect(md.startsWith("## 2戦目\n### 試合結果\n")).toBe(true);
  });
  it.fails("buildDayMarkdown: `#### 見出し` と箇条書きを作り、空の欄を出さず、すべて空なら空文字 [T-0226]", () => {
    expect(buildDayMarkdown("briefing", { reflection: ["a", "", " b "], focus: ["c"] }, T2)).toBe("#### 前回までの反省\n- a\n- b\n\n#### このDayで意識すること\n- c");
    expect(buildDayMarkdown("analysis", { good: ["x"], issues: [""] }, T2)).toBe("#### 良かった点\n- x");
    expect(buildDayMarkdown("analysis", {}, T2)).toBe("");
  });
  const PREV = "## 1戦目\n### 試合結果\n```scoreboard\nps: 1\n```\n\n### 振り返り\n前の振り返り1\n\n## 2戦目\n### 試合結果\n```scoreboard\nps: 2\n```\n\n### 振り返り\n前の振り返り2\n\n## 分析\n前の分析\n";
  it.fails("buildDayReferences: briefing は前の Day の分析と各試合の振り返り、analysis はこの Day の各試合の振り返り [T-0226]", () => {
    const b = buildDayReferences("briefing", PREV, null);
    expect(b).toEqual([{ title: "前のDayの分析", text: "前の分析" }, { title: "前のDayの各試合の振り返り", text: "1戦目\n前の振り返り1\n\n2戦目\n前の振り返り2" }]);
    expect(buildDayReferences("analysis", PREV, PREV)).toEqual([{ title: "このDayの各試合の振り返り", text: "1戦目\n前の振り返り1\n\n2戦目\n前の振り返り2" }]);
  });
  it.fails("buildDayReferences: 空は含めず、旧形式の前の Day は最後の試合の `### 分析` を使う [T-0226]", () => {
    expect(buildDayReferences("briefing", null, null)).toEqual([]);
    const old = "## 1戦目\n### 分析\n旧分析\n\n```scoreboard\nps: 5\n```\n";
    expect(buildDayReferences("briefing", old, null)).toEqual([{ title: "前のDayの分析", text: "旧分析" }]);
  });
});
