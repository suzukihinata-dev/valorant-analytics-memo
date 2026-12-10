// 結合テスト: ウィザード入力(基本設計 docs/design/basic/wizard.md)
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, expect, it } from "vitest";
import { buildMatchMarkdown, createInitialState, defaultTemplates, goBack, goNext, suggestionsFromPrevious } from "../../src/wizard/flow";
import { checkConsistency, scoreboardToInput, toScoreboardValues, validateScoreboardInput } from "../../src/wizard/validation";
import { applyPaste, parsePaste } from "../../src/wizard/paste";
import { createDraftManager } from "../../src/wizard/draft";
import type { KeyValueStore } from "../../src/wizard/types";
import type { MatchSection } from "../../src/core/types";

const PREV: MatchSection[] = [{
  matchNumber: 1, headingLine: 0,
  text: "## 1戦目\n### 分析\n#### 次の試合で試すこと\n- 早めに詰める\n\n```scoreboard\nagent: セージ\nmap: アセント\n```\n",
  scoreboardBody: "agent: セージ\nmap: アセント",
}];
const FULL = { result: "VICTORY", score_ally: "13", score_enemy: "2", agent: "セージ", ps: "57", k: "1", d: "8", a: "7" };

describe("画面遷移と初期値(REQ-010, 012, 014)", () => {
  it("defaultTemplates: 仮のテンプレート(ブリーフィング・分析など)を返す", () => {
    expect(defaultTemplates().map((t) => t.heading)).toContain("ブリーフィング");
  });
  it("createInitialState: 前回のエージェント・マップを初期値にし、何戦目かを入れる", () => {
    const s = createInitialState(PREV, 2);
    expect(s.matchNumber).toBe(2);
    expect(s.scoreboard.agent).toBe("セージ");
    expect(s.step).toBe("info");
  });
  it("goNext: 対戦結果で必須が欠けていれば進まずエラーを返す", () => {
    const s = { ...createInitialState([], 1), step: "result" as const };
    const r = goNext(s);
    expect(r.state.step).toBe("result");
    expect(r.errors.length).toBeGreaterThan(0);
  });
  it("goBack: 前の画面へ戻り、入力内容を保つ", () => {
    const s = { ...createInitialState([], 1), step: "analysis" as const };
    expect(goBack(s).step).toBe("result");
  });
  it("suggestionsFromPrevious: 前の試合の「次の試合で試すこと」を返す", () => {
    expect(suggestionsFromPrevious(PREV)).toEqual(["早めに詰める"]);
  });
  it("buildMatchMarkdown: 見出し構成つきの Markdown を作る", () => {
    const md = buildMatchMarkdown(createInitialState([], 1), defaultTemplates());
    expect(md).toContain("## 1戦目");
    expect(md).toContain("```scoreboard");
  });
});

describe("入力チェック(REQ-030, 034, 035, 036)", () => {
  it("validateScoreboardInput: 必須の欠け・範囲外・数字でない値を欄ごとに返す", () => {
    const e = validateScoreboardInput({ ...FULL, ps: "", k: "100", d: "x" });
    expect(e.map((x) => x.field).sort()).toEqual(["d", "k", "ps"]);
  });
  it("toScoreboardValues: 数値に直し、全角・「,」区切りの小数を正規化する", () => {
    expect(toScoreboardValues({ ...FULL, dmg_r: "３８，９" }).dmg_r).toBe(38.9);
  });
  it("checkConsistency: VICTORY なのに味方スコアが少なければ警告する", () => {
    expect(checkConsistency({ result: "VICTORY", score_ally: 5, score_enemy: 13, custom: {} })).toHaveLength(1);
  });
});

describe("貼り付けによる自動入力(REQ-037, 038)", () => {
  it("parsePaste: 結果・スコア行と成績の行から値を拾い、拾えた欄を返す", () => {
    const r = parsePaste("VICTORY 13 : 2\n57 | 1 / 8 / 7 | 2 | 0 | 1 | 1");
    expect(r.input.result).toBe("VICTORY");
    expect(r.input.ps).toBe("57");
    expect(r.filled).toContain("defuses");
  });
  it("applyPaste: 拾えた欄だけを上書きし、ほかは変更しない", () => {
    const next = applyPaste({ map: "アセント", agent: "ジェット" }, { input: { agent: "セージ" }, filled: ["agent"] });
    expect(next).toEqual({ map: "アセント", agent: "セージ" });
  });
});

describe("PS・trade の入力チェックと貼り付け(REQ-030, 034, 037)", () => {
  const base = { result: "VICTORY", score_ally: "13", score_enemy: "2", agent: "セージ", ps: "57", k: "1", d: "8", a: "7" };
  const fields = (i: Record<string, string>) => validateScoreboardInput(i).map((e) => e.field).sort();
  it("validateScoreboardInput: ps が必須、acs と trade は任意で範囲を検査する", () => {
    expect(fields(base)).toEqual([]);
    expect(fields({ ...base, ps: "" })).toEqual(["ps"]);
    expect(fields({ ...base, ps: "501", acs: "1000", trade: "100" })).toEqual(["acs", "ps", "trade"]);
    expect(fields({ ...base, acs: "", trade: "" })).toEqual([]);
  });
  it("parsePaste: 1列目は ps、K/D/A の後ろは trade・fb・plants・defuses で、足りないのは末尾", () => {
    expect(parsePaste("57 | 1 / 8 / 7 | 2 | 0 | 1 | 1").input).toEqual({ ps: "57", k: "1", d: "8", a: "7", trade: "2", fb: "0", plants: "1", defuses: "1" });
    expect(parsePaste("74 | 7 / 16 / 5 | 0 | 2 | 0").input).toEqual({ ps: "74", k: "7", d: "16", a: "5", trade: "0", fb: "2", plants: "0" });
  });
});

describe("不明 `?`(REQ-034, 039)", () => {
  const base = { result: "VICTORY", score_ally: "13", score_enemy: "2", agent: "セージ", ps: "57", k: "1", d: "8", a: "7" };
  it.fails("validateScoreboardInput: `?` の欄は必須でも範囲でも検査しない [T-0200]", () => {
    expect(validateScoreboardInput({ ...base, result: "?", agent: "?", ps: "?", k: "?", score_ally: "?" })).toEqual([]);
    expect(validateScoreboardInput({ ...base, ps: "" }).map((e) => e.field)).toEqual(["ps"]); // 空欄は従来どおりエラー
  });
  it.fails("toScoreboardValues: `?` の欄は値にせず unknown に入れる [T-0200]", () => {
    const v = toScoreboardValues({ ...base, result: "?", ps: "?", k: "?", score_ally: "?" });
    expect(v.ps).toBeUndefined();
    expect(v.result).toBeUndefined();
    expect(v.unknown).toEqual(expect.arrayContaining(["result", "ps", "k", "score_ally"]));
    expect(v.d).toBe(8);
  });
  it.fails("scoreboardToInput: 値を文字列に、不明のキーを `?` にする [T-0200]", () => {
    const i = scoreboardToInput({ custom: { x: 2 }, result: "DEFEAT", score_ally: 8, score_enemy: 13, agent: "セージ", k: 9, d: 19, a: 4, unknown: ["ps"] });
    expect(i).toMatchObject({ result: "DEFEAT", score_ally: "8", score_enemy: "13", agent: "セージ", k: "9", d: "19", a: "4", ps: "?" });
    expect(i.custom).toEqual({ x: "2" });
  });
});

describe("下書き(REQ-011)", () => {
  it("createDraftManager: 保存した下書きを読み込め、clear で消える", async () => {
    let data: Record<string, unknown> = {};
    const store: KeyValueStore = { load: async () => data, save: async (d) => { data = d; } };
    const m = createDraftManager(store);
    const state = { step: "info" as const, matchNumber: 1, fields: {}, scoreboard: {} };
    await m.save({ state, target: null, savedAt: "2026-12-09T21:00:00Z" });
    expect((await m.load())?.state.matchNumber).toBe(1);
    await m.clear();
    expect(await m.load()).toBeNull();
  });
});
