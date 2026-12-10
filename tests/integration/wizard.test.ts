// 結合テスト: ウィザード入力(基本設計 docs/design/basic/wizard.md)
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, expect, it } from "vitest";
import { buildDayMarkdown, buildDayReferences, buildMatchMarkdown, createInitialState, defaultTemplates, goBack, goNext, suggestionsFromPrevious } from "../../src/wizard/flow";
import { STEP_ORDER } from "../../src/wizard/types";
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
  it("validateScoreboardInput: `?` の欄は必須でも範囲でも検査しない", () => {
    expect(validateScoreboardInput({ ...base, result: "?", agent: "?", ps: "?", k: "?", score_ally: "?" })).toEqual([]);
    expect(validateScoreboardInput({ ...base, ps: "" }).map((e) => e.field)).toEqual(["ps"]); // 空欄は従来どおりエラー
  });
  it("toScoreboardValues: `?` の欄は値にせず unknown に入れる", () => {
    const v = toScoreboardValues({ ...base, result: "?", ps: "?", k: "?", score_ally: "?" });
    expect(v.ps).toBeUndefined();
    expect(v.result).toBeUndefined();
    expect(v.unknown).toEqual(expect.arrayContaining(["result", "ps", "k", "score_ally"]));
    expect(v.d).toBe(8);
  });
  it("scoreboardToInput: 値を文字列に、不明のキーを `?` にする", () => {
    const i = scoreboardToInput({ custom: { x: 2 }, result: "DEFEAT", score_ally: 8, score_enemy: 13, agent: "セージ", k: 9, d: 19, a: 4, unknown: ["ps"] });
    expect(i).toMatchObject({ result: "DEFEAT", score_ally: "8", score_enemy: "13", agent: "セージ", k: "9", d: "19", a: "4", ps: "?" });
    expect(i.custom).toEqual({ x: "2" });
  });
});

describe("試合ごとの画面と Day の節(REQ-010, 012, 014, 015, 016, 022)", () => {
  it.fails("STEP_ORDER と goNext: 情報 → 結果 → 振り返り → 確認 [T-0224]", () => {
    expect([...STEP_ORDER]).toEqual(["info", "result", "reflection", "confirm"]);
    const at = (step: string) => ({ ...createInitialState([], 1), step, scoreboard: FULL }) as unknown as Parameters<typeof goNext>[0];
    expect(goNext(at("result")).state.step).toBe("reflection");
    expect(goNext(at("reflection")).state.step).toBe("confirm");
    expect(goBack(at("confirm")).step).toBe("reflection");
  });
  it.fails("defaultTemplates: info・briefing・reflection・analysis で、freeform はない [T-0224]", () => {
    const T = defaultTemplates();
    expect(T.map((t) => t.step)).toEqual(["info", "briefing", "reflection", "analysis"]);
    expect(T.find((t) => t.step === "reflection")?.fields).toEqual([{ id: "review", label: "振り返り", kind: "text" }]);
    expect(T.find((t) => t.step === "analysis")?.fields.map((f) => f.label)).toEqual(["良かった点", "課題", "次のDayで試すこと"]);
    expect(T.find((t) => t.step === "briefing")?.fields.map((f) => f.label)).toEqual(["前回までの反省", "このDayで意識すること"]);
  });
  it.fails("buildMatchMarkdown: 新しい構成(試合結果・振り返り)で出力する [T-0224]", () => {
    const md = buildMatchMarkdown({ ...createInitialState([], 2), fields: { review: "反省" }, scoreboard: FULL }, defaultTemplates());
    expect(md.split("\n").filter((l) => /^#{2,3} /.test(l))).toEqual(["## 2戦目", "### 試合結果", "### 振り返り"]);
    expect(md).toContain("反省");
    expect(md).toContain("ps: 57");
  });
  it.fails("buildDayMarkdown: Day のブリーフィング・分析の節の本文を `#### 見出し` と箇条書きで作る [T-0224]", () => {
    const T = defaultTemplates();
    expect(buildDayMarkdown("briefing", { reflection: ["a", "", "b"], focus: ["c"] }, T)).toBe("#### 前回までの反省\n- a\n- b\n\n#### このDayで意識すること\n- c");
    expect(buildDayMarkdown("analysis", { good: ["x"] }, T)).toBe("#### 良かった点\n- x");
    expect(buildDayMarkdown("analysis", {}, T)).toBe("");
  });
  it.fails("buildDayReferences: ブリーフィングは前の Day の分析と各試合の振り返り、分析はこの Day の各試合の振り返り(空は含めない) [T-0224]", () => {
    const prev = "## 1戦目\n### 試合結果\n```scoreboard\nps: 1\n```\n\n### 振り返り\n前の振り返り\n\n## 分析\n前の分析\n";
    const refs = buildDayReferences("briefing", prev, null);
    expect(refs.map((r) => r.title)).toEqual(["前のDayの分析", "前のDayの各試合の振り返り"]);
    expect(refs[0].text).toBe("前の分析");
    expect(refs[1].text).toContain("1戦目");
    expect(refs[1].text).toContain("前の振り返り");
    expect(buildDayReferences("briefing", null, null)).toEqual([]);
    expect(buildDayReferences("analysis", null, prev).map((r) => r.title)).toEqual(["このDayの各試合の振り返り"]);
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
