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
  it.fails("REQ-010 試合ごとのウィザードの4画面 [T-0223]", () => {
    expect([...STEP_ORDER]).toEqual(["info", "result", "reflection", "confirm"]);
    let s: WizardState = { ...createInitialState([], 1), scoreboard: INPUT };
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) { seen.push(s.step); s = goNext(s).state; }
    expect(seen).toEqual(["info", "result", "reflection", "confirm"]);
    expect(goBack(s).step).toBe("reflection");
    const el = document.createElement("div");
    renderWizardStep(el, { ...s, step: "confirm" }, T, [], handlers);
    expect(el.querySelector("button.mm-save")).not.toBeNull();
    expect(el.querySelector(".mm-preview")).not.toBeNull();
  });
  it("REQ-011 下書きの保持と再開", async () => {
    let data: Record<string, unknown> = {};
    const store = { load: async () => data, save: async (d: Record<string, unknown>) => { data = d; } };
    const state = { ...createInitialState([], 4), step: "reflection", fields: { review: "x" } } as unknown as WizardState; // reflection は基本設計で StepId に加わる
    await createDraftManager(store).save({ state, target: null, savedAt: "2026-12-10T00:00:00Z" });
    const resumed = await createDraftManager(store).load();
    expect(resumed?.state.step).toBe("reflection");
    expect(resumed?.state.fields).toEqual({ review: "x" });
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
  it.fails("REQ-014 入力欄のテンプレートの初期値 [T-0223]", () => {
    const T0 = defaultSettings().templates;
    expect(T0.map((t) => t.step)).toEqual(["info", "briefing", "reflection", "analysis"]);
    const labels = (step: string) => T0.find((t) => t.step === step)!.fields.map((f) => f.label);
    expect(labels("briefing")).toEqual(["前回までの反省", "このDayで意識すること"]);
    expect(labels("reflection")).toEqual(["振り返り"]);
    expect(labels("analysis")).toEqual(["良かった点", "課題", "次のDayで試すこと"]);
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
  it("REQ-021 箇条書き欄は複数行のテキスト欄", () => {
    const el = document.createElement("div");
    renderWizardStep(el, { ...createInitialState([], 1), step: "briefing" }, T, [], handlers);
    expect(el.querySelector("button.mm-add")).toBeNull();
    expect(el.querySelector('[data-field="focus"] textarea')).not.toBeNull();
    const state = { ...createInitialState([], 1), scoreboard: INPUT, fields: { focus: ["詰める", "", "- 引く"] } };
    expect(buildMatchMarkdown(state, T)).toContain("#### この試合で意識すること\n- 詰める\n- 引く");
  });
  it("REQ-023 エディター風の入力欄", () => {
    const el = document.createElement("div");
    renderWizardStep(el, { ...createInitialState([], 1), step: "briefing" }, T, [], handlers);
    const ta = el.querySelector('[data-field="focus"] textarea') as HTMLTextAreaElement;
    expect(Number(ta.rows)).toBeGreaterThanOrEqual(5);
    expect(css).toMatch(/\.mm-wizard textarea[^}]*border:\s*none/);
    expect(css).toMatch(/\.mm-wizard textarea:focus/);
  });
  it.fails("REQ-022 新しい見出し構成での出力 [T-0223]", () => {
    const md = buildMatchMarkdown({ ...createInitialState([], 1), fields: { review: "反省" }, scoreboard: INPUT }, T);
    const heads = md.split("\n").filter((l) => /^#{2,3} /.test(l));
    expect(heads).toEqual(["## 1戦目", "### 試合結果", "### 振り返り"]);
    expect(md.indexOf("```scoreboard")).toBeGreaterThan(md.indexOf("### 試合結果"));
    expect(md.indexOf("```scoreboard")).toBeLessThan(md.indexOf("### 振り返り"));
    expect(md).toContain("反省");
  });

});
