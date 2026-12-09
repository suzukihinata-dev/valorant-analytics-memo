// 結合テスト: ウィザード入力(基本設計 docs/design/basic/wizard.md)
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, expect, it } from "vitest";
import { buildMatchMarkdown, createInitialState, defaultTemplates, goBack, goNext, suggestionsFromPrevious } from "../../src/wizard/flow";
import { checkConsistency, toScoreboardValues, validateScoreboardInput } from "../../src/wizard/validation";
import { applyPaste, parsePaste } from "../../src/wizard/paste";
import { createDraftManager } from "../../src/wizard/draft";
import type { KeyValueStore } from "../../src/wizard/types";
import type { MatchSection } from "../../src/core/types";

const PREV: MatchSection[] = [{
  matchNumber: 1, headingLine: 0,
  text: "## 1戦目\n### 分析\n#### 次の試合で試すこと\n- 早めに詰める\n\n```scoreboard\nagent: セージ\nmap: アセント\n```\n",
  scoreboardBody: "agent: セージ\nmap: アセント",
}];
const FULL = { result: "VICTORY", score_ally: "13", score_enemy: "2", agent: "セージ", acs: "57", k: "1", d: "8", a: "7" };

describe("画面遷移と初期値(REQ-010, 012, 014)", () => {
  it.fails("defaultTemplates: 仮のテンプレート(ブリーフィング・分析など)を返す [T-0007]", () => {
    expect(defaultTemplates().map((t) => t.heading)).toContain("ブリーフィング");
  });
  it.fails("createInitialState: 前回のエージェント・マップを初期値にし、何戦目かを入れる [T-0007]", () => {
    const s = createInitialState(PREV, 2);
    expect(s.matchNumber).toBe(2);
    expect(s.scoreboard.agent).toBe("セージ");
    expect(s.step).toBe("info");
  });
  it.fails("goNext: 対戦結果で必須が欠けていれば進まずエラーを返す [T-0007]", () => {
    const s = { ...createInitialState([], 1), step: "result" as const };
    const r = goNext(s);
    expect(r.state.step).toBe("result");
    expect(r.errors.length).toBeGreaterThan(0);
  });
  it.fails("goBack: 前の画面へ戻り、入力内容を保つ [T-0007]", () => {
    const s = { ...createInitialState([], 1), step: "analysis" as const };
    expect(goBack(s).step).toBe("result");
  });
  it.fails("suggestionsFromPrevious: 前の試合の「次の試合で試すこと」を返す [T-0007]", () => {
    expect(suggestionsFromPrevious(PREV)).toEqual(["早めに詰める"]);
  });
  it.fails("buildMatchMarkdown: 見出し構成つきの Markdown を作る [T-0007]", () => {
    const md = buildMatchMarkdown(createInitialState([], 1), defaultTemplates());
    expect(md).toContain("## 1戦目");
    expect(md).toContain("```scoreboard");
  });
});

describe("入力チェック(REQ-030, 034, 035, 036)", () => {
  it.fails("validateScoreboardInput: 必須の欠け・範囲外・数字でない値を欄ごとに返す [T-0007]", () => {
    const e = validateScoreboardInput({ ...FULL, acs: "", k: "100", d: "x" });
    expect(e.map((x) => x.field).sort()).toEqual(["acs", "d", "k"]);
  });
  it.fails("toScoreboardValues: 数値に直し、全角・「,」区切りの小数を正規化する [T-0007]", () => {
    expect(toScoreboardValues({ ...FULL, dmg_r: "３８，９" }).dmg_r).toBe(38.9);
  });
  it.fails("checkConsistency: VICTORY なのに味方スコアが少なければ警告する [T-0007]", () => {
    expect(checkConsistency({ result: "VICTORY", score_ally: 5, score_enemy: 13, custom: {} })).toHaveLength(1);
  });
});

describe("貼り付けによる自動入力(REQ-037, 038)", () => {
  it.fails("parsePaste: 結果・スコア行と成績の行から値を拾い、拾えた欄を返す [T-0007]", () => {
    const r = parsePaste("VICTORY 13 : 2\n57 | 1 / 8 / 7 | 2 | 0 | 1 | 1");
    expect(r.input.result).toBe("VICTORY");
    expect(r.input.acs).toBe("57");
    expect(r.filled).toContain("defuses");
  });
  it.fails("applyPaste: 拾えた欄だけを上書きし、ほかは変更しない [T-0007]", () => {
    const next = applyPaste({ map: "アセント", agent: "ジェット" }, { input: { agent: "セージ" }, filled: ["agent"] });
    expect(next).toEqual({ map: "アセント", agent: "セージ" });
  });
});

describe("下書き(REQ-011)", () => {
  it.fails("createDraftManager: 保存した下書きを読み込め、clear で消える [T-0007]", async () => {
    let data: Record<string, unknown> = {};
    const store: KeyValueStore = { load: async () => data, save: async (d) => { data = d; } };
    const m = createDraftManager(store);
    await m.save({ state: createInitialState([], 1), target: null, savedAt: "2026-12-09T21:00:00Z" });
    expect((await m.load())?.state.matchNumber).toBe(1);
    await m.clear();
    expect(await m.load()).toBeNull();
  });
});
