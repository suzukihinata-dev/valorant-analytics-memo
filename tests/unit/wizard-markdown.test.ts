import { describe, expect, it } from "vitest";
import { buildMatchMarkdown, createInitialState, defaultTemplates, suggestionsFromPrevious } from "../../src/wizard/flow";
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
