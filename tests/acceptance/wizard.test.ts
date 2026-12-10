// @vitest-environment happy-dom
// 受入テスト: F2/F3 ウィザード入力
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { defaultSettings, resetTemplates, addField } from "../../src/settings/settings";
import { saveMatch } from "../../src/shell/commands";
import { renderWizardStep } from "../../src/shell/dom";
import { buildMatchMarkdown, createInitialState, defaultTemplates, goBack, goNext, suggestionsFromPrevious } from "../../src/wizard/flow";
import { createDraftManager } from "../../src/wizard/draft";
import { splitMatches } from "../../src/core/note";
import { STEP_ORDER, type StepId, type WizardState } from "../../src/wizard/types";
import { INPUT, memoryStore, section } from "./helpers";

const T = defaultTemplates();
const css = readFileSync(join(__dirname, "..", "..", "styles.css"), "utf-8");
const handlers = { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} };

describe("F2 ウィザード", () => {
  it("REQ-010 ウィザードの6画面", () => {
    let s: WizardState = { ...createInitialState([], 1), scoreboard: INPUT };
    const seen: StepId[] = [];
    for (let i = 0; i < 6; i++) { seen.push(s.step); s = goNext(s).state; }
    expect(seen).toEqual([...STEP_ORDER]);
    expect(goBack(s).step).toBe("freeform");
    const el = document.createElement("div");
    renderWizardStep(el, { ...s, step: "confirm" }, T, [], handlers);
    expect(el.querySelector("button.mm-save")).not.toBeNull();
    expect(el.querySelector(".mm-preview")).not.toBeNull();
  });
  it("REQ-011 下書きの保持と再開", async () => {
    let data: Record<string, unknown> = {};
    const store = { load: async () => data, save: async (d: Record<string, unknown>) => { data = d; } };
    const state: WizardState = { ...createInitialState([], 4), step: "analysis", fields: { good: ["a"] } };
    await createDraftManager(store).save({ state, target: null, savedAt: "2026-12-10T00:00:00Z" });
    const resumed = await createDraftManager(store).load();
    expect(resumed?.state.step).toBe("analysis");
    expect(resumed?.state.fields).toEqual({ good: ["a"] });
  });
  it("REQ-012 前回の「次に試すこと」を参考表示", () => {
    const prev = splitMatches("## 1戦目\n### 分析\n#### 次の試合で試すこと\n- 早めに詰める\n");
    expect(suggestionsFromPrevious(prev)).toEqual(["早めに詰める"]);
  });
  it("REQ-013 既存の試合の再編集", async () => {
    const path = "試合メモ/Day 1.md";
    const files = { [path]: "記入日時: x\n" };
    const store = memoryStore(files);
    const S = defaultSettings();
    await saveMatch(store, path, { ...createInitialState([], 1), scoreboard: INPUT }, S, "append");
    await saveMatch(store, path, { ...createInitialState([], 2), scoreboard: INPUT }, S, "append");
    const before = splitMatches(files[path]);
    await saveMatch(store, path, { ...createInitialState([], 2), scoreboard: { ...INPUT, acs: "99" } }, S, "replace");
    const after = splitMatches(files[path]);
    expect(after[0].text).toBe(before[0].text);
    expect(after[1].scoreboardBody).toContain("acs: 99");
  });
  it("REQ-014 入力欄のテンプレートの初期値", () => {
    const labels = defaultSettings().templates.flatMap((t) => t.fields.map((f) => f.label));
    for (const l of ["前回までの反省", "この試合で意識すること", "良かった点", "課題", "次の試合で試すこと"]) expect(labels).toContain(l);
    expect(resetTemplates(addField(defaultSettings(), "analysis", "x", "text")).templates).toEqual(defaultTemplates());
  });
});

describe("F3 Markdown を直接書かない入力", () => {
  it("REQ-020 Markdown を直接書かない入力", () => {
    // 確認画面のプレビューは表示だけで、入力欄ではない。入力する画面(confirm 以外)で検査する。
    for (const step of STEP_ORDER.filter((x) => x !== "confirm")) {
      const el = document.createElement("div");
      renderWizardStep(el, { ...createInitialState([], 1), step }, T, [], handlers);
      expect(el.querySelectorAll("input, textarea, button, pre").length).toBeGreaterThan(0);
      // 「#」や「```」をユーザーに書かせる説明がない
      expect(el.textContent).not.toMatch(/Markdown|```/);
    }
  });
  it.fails("REQ-021 箇条書き欄は複数行のテキスト欄 [T-0164]", () => {
    const el = document.createElement("div");
    renderWizardStep(el, { ...createInitialState([], 1), step: "briefing" }, T, [], handlers);
    expect(el.querySelector("button.mm-add")).toBeNull();
    expect(el.querySelector('[data-field="focus"] textarea')).not.toBeNull();
    const state = { ...createInitialState([], 1), scoreboard: INPUT, fields: { focus: ["詰める", "", "- 引く"] } };
    expect(buildMatchMarkdown(state, T)).toContain("#### この試合で意識すること\n- 詰める\n- 引く");
  });
  it.fails("REQ-023 エディター風の入力欄 [T-0164]", () => {
    const el = document.createElement("div");
    renderWizardStep(el, { ...createInitialState([], 1), step: "briefing" }, T, [], handlers);
    const ta = el.querySelector('[data-field="focus"] textarea') as HTMLTextAreaElement;
    expect(ta.rows).toBeGreaterThanOrEqual(5);
    expect(css).toMatch(/\.mm-wizard textarea[^}]*border:\s*none/);
    expect(css).toMatch(/\.mm-wizard textarea:focus/);
  });
  it("REQ-022 Artifact 版と同じ見出し構成での出力", () => {
    const md = buildMatchMarkdown({ ...createInitialState([], 1), fields: { focus: ["a"], good: ["b"] }, scoreboard: INPUT }, T);
    const heads = md.split("\n").filter((l) => /^#{2,3} /.test(l));
    expect(heads).toEqual(["## 1戦目", "### ブリーフィング", "### 分析"]);
    expect(md).toContain("```scoreboard");
  });
});
