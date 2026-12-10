// @vitest-environment happy-dom
// 受入テスト: F4 スコアボードの入力
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { computeDerived, normalizeDecimal, parseScoreboard, serializeScoreboard } from "../../src/core/scoreboard";
import { saveMatch } from "../../src/shell/commands";
import { renderWizardStep } from "../../src/shell/dom";
import { defaultSettings } from "../../src/settings/settings";
import { createInitialState, defaultTemplates, goNext } from "../../src/wizard/flow";
import { applyPaste, parsePaste } from "../../src/wizard/paste";
import { checkConsistency, toScoreboardValues, validateScoreboardInput } from "../../src/wizard/validation";
import { INPUT, memoryStore } from "./helpers";

const fields = (i: Parameters<typeof validateScoreboardInput>[0]) => validateScoreboardInput(i).map((e) => e.field).sort();
const css = readFileSync(join(__dirname, "..", "..", "styles.css"), "utf-8");

describe("F4 スコアボードの入力", () => {
  it("REQ-030 スコアボードの項目定義", () => {
    expect(fields(INPUT)).toEqual([]);
    expect(fields({ ...INPUT, ps: "" })).toEqual(["ps"]); // ps は必須
    expect(fields({ ...INPUT, acs: "" })).toEqual([]); // acs は任意
    expect(fields({ ...INPUT, score_ally: "30", acs: "999", k: "99", d: "0", a: "0", trade: "99", econ: "999", ps: "500", dmg_r: "999.9", kill_r: "9.99" })).toEqual([]);
    expect(fields({ ...INPUT, score_ally: "31", acs: "1000", k: "100", ps: "501", trade: "100", kill_r: "10", agent: "あ".repeat(31) })).toEqual(["acs", "agent", "k", "kill_r", "ps", "score_ally", "trade"]);
    expect(fields({ ...INPUT, result: "WIN" })).toEqual(["result"]);
    expect(toScoreboardValues({ ...INPUT, custom: { x: "3" } }).custom).toEqual({ x: 3 });
    expect(serializeScoreboard(toScoreboardValues({ ...INPUT, trade: "2" }))).toContain("trade: 2");
  });
  it("REQ-031 数値欄のテーブル表示", () => {
    const el = document.createElement("div");
    renderWizardStep(el, { ...createInitialState([], 1), step: "result" }, defaultTemplates(), [], { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} });
    const table = el.querySelector("table.mm-num-table");
    expect(table).not.toBeNull();
    const rows = Array.from(table!.querySelectorAll("tbody tr"));
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.querySelectorAll("th")).toHaveLength(1);
      expect(r.querySelectorAll("td input")).toHaveLength(1);
    }
    expect(el.querySelector(".mm-grid")).toBeNull();
    expect(rows.find((r) => r.querySelector("input")?.getAttribute("data-field") === "ps")?.querySelector("th")?.textContent).toContain("*");
    expect(rows.find((r) => r.querySelector("input")?.getAttribute("data-field") === "acs")?.querySelector("th")?.textContent).not.toContain("*");
    expect(el.querySelector('table.mm-num-table [data-field="trade"]')).not.toBeNull();
    expect(el.querySelector('table.mm-num-table [data-field="econ"]')).toBeNull();
    expect(css).not.toMatch(/\.mm-num-table[^}]*overflow-x/);
  });
  // 注: 選択肢の渡し方は基本設計(T-0152 系の次の BD)で決まる。ここでは型に依存しない形で書き、IMP で型付きに直す。
  it("REQ-024 エージェント・マップの選択式", () => {
    const render = renderWizardStep as unknown as (...a: unknown[]) => void;
    const opts = { agents: ["ジェット", "セージ"], maps: ["アセント", "バインド"] };
    const el = document.createElement("div");
    render(el, { ...createInitialState([], 1), step: "info", scoreboard: { agent: "旧エージェント" } }, defaultTemplates(), [], { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, opts);
    const agent = el.querySelector('select[data-field="agent"]') as HTMLSelectElement;
    const map = el.querySelector('select[data-field="map"]') as HTMLSelectElement;
    expect(agent).not.toBeNull();
    expect(Array.from(agent.options).map((o) => o.value)).toEqual(expect.arrayContaining(["ジェット", "セージ", "旧エージェント"]));
    expect(agent.value).toBe("旧エージェント");
    expect(Array.from(map.options).map((o) => o.value)).toContain("");
    expect(Array.from(map.options).map((o) => o.value)).toEqual(expect.arrayContaining(["アセント", "バインド"]));
  });
  it("REQ-032 任意項目の空欄は保存しない", () => {
    const body = serializeScoreboard(toScoreboardValues({ ...INPUT, map: "", econ: "", dmg_r: "" }));
    expect(body).not.toMatch(/map|econ|dmg_r/);
  });
  it("REQ-033 自動計算する値", () => {
    expect(computeDerived(toScoreboardValues({ ...INPUT, k: "16", d: "0", score_ally: "0", score_enemy: "0" }))).toEqual({ rounds: null, kd: 16 });
    expect(computeDerived(toScoreboardValues(INPUT))).toEqual({ rounds: 15, kd: 0.13 });
    expect(serializeScoreboard(toScoreboardValues(INPUT))).not.toMatch(/rounds|kd:/);
  });
  it("REQ-034 「次へ」での入力チェック", () => {
    const r = goNext({ ...createInitialState([], 1), step: "result", scoreboard: { ...INPUT, ps: "" } });
    expect(r.state.step).toBe("result");
    const el = document.createElement("div");
    renderWizardStep(el, r.state, defaultTemplates(), r.errors, { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} });
    expect(el.querySelector('[data-field="ps"].mm-invalid')).not.toBeNull();
    expect(el.querySelector('[data-field="ps"]')?.nextElementSibling?.textContent).toBe(r.errors[0].message);
  });
  it.fails("REQ-034 「不明」にした必須の欄は検査せず、先に進める [T-0199]", () => {
    expect(validateScoreboardInput({ ...INPUT, ps: "?" })).toEqual([]);
    const r = goNext({ ...createInitialState([], 1), step: "result", scoreboard: { ...INPUT, ps: "?" } });
    expect(r.errors).toEqual([]);
    expect(r.state.step).not.toBe("result");
  });
  it.fails("REQ-039 「不明」の指定と保存形式 [T-0199]", () => {
    // 結果・スコア・PS を不明にして保存 → `?` で書かれ、読み込んでも不明のまま
    const unknown = { ...INPUT, result: "?", score_ally: "?", score_enemy: "?", ps: "?" };
    expect(validateScoreboardInput(unknown)).toEqual([]);
    const body = serializeScoreboard(toScoreboardValues(unknown));
    expect(body).toContain("result: ?");
    expect(body).toContain("score: ?");
    expect(body).toContain("ps: ?");
    expect(body).not.toMatch(/ps: 57|VICTORY/);
    const p = parseScoreboard(body) as unknown as { values: { ps?: number; unknown?: string[] }; unreadable: unknown[] };
    expect(p.unreadable).toEqual([]);
    expect(p.values.ps).toBeUndefined();
    expect(p.values.unknown).toEqual(expect.arrayContaining(["result", "score_ally", "score_enemy", "ps"]));
    // 空欄(未入力)は書かない(REQ-032)
    expect(serializeScoreboard(toScoreboardValues({ ...INPUT, map: "" }))).not.toContain("map");
    // 画面: 結果の「不明」ボタン、数値欄の「不明」チェック、エージェントの選択肢
    const el = document.createElement("div");
    renderWizardStep(el, { ...createInitialState([], 1), step: "result", scoreboard: { ...unknown, agent: "?" } }, defaultTemplates(), [], { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} });
    expect(el.querySelector('button.mm-result-btn[data-value="?"]')?.classList.contains("mm-selected")).toBe(true);
    const box = el.querySelector('input[type="checkbox"][data-unknown="ps"]') as HTMLInputElement;
    expect(box.checked).toBe(true);
    expect((el.querySelector('input[data-field="ps"]') as HTMLInputElement).disabled).toBe(true);
    expect((el.querySelector('select[data-field="agent"]') as HTMLSelectElement).value).toBe("?");
  });
  it("REQ-035 勝敗とスコアの矛盾の警告", async () => {
    const v = toScoreboardValues({ ...INPUT, score_ally: "5", score_enemy: "13" });
    expect(checkConsistency(v)).toHaveLength(1);
    const files = { "試合メモ/Day 1.md": "記入日時: x\n" };
    await saveMatch(memoryStore(files), "試合メモ/Day 1.md", { ...createInitialState([], 1), scoreboard: { ...INPUT, score_ally: "5", score_enemy: "13" } }, defaultSettings(), "append");
    expect(files["試合メモ/Day 1.md"]).toContain("score: 5-13"); // 警告だけで保存はできる
  });
  it("REQ-036 小数の正規化", () => {
    expect(normalizeDecimal("３８，９")).toBe(38.9);
    expect(serializeScoreboard(toScoreboardValues({ ...INPUT, dmg_r: "３８，９" }))).toContain("dmg_r: 38.9");
  });
  it("REQ-037 貼り付けによる自動入力", () => {
    const r = parsePaste("VICTORY 13 : 2\n57 | 1 / 8 / 7 | 2 | 0 | 1 | 1");
    expect(r.input).toEqual({ result: "VICTORY", score_ally: "13", score_enemy: "2", ps: "57", k: "1", d: "8", a: "7", trade: "2", fb: "0", plants: "1", defuses: "1" });
    expect(applyPaste({ agent: "セージ" }, r).agent).toBe("セージ"); // 拾えなかった欄は変更しない
    // 列が欠けたときは左詰め(足りないのは末尾)
    expect(parsePaste("74 | 7 / 16 / 5 | 0 | 2 | 0").input).toEqual({ ps: "74", k: "7", d: "16", a: "5", trade: "0", fb: "2", plants: "0" });
  });
  it("REQ-038 自動入力のハイライトと件数", () => {
    const r = parsePaste("ダメージ : 38.9\n調整キル数 : 0.05\n設置数 : 0.07");
    expect(r.filled).toEqual(["dmg_r", "kill_r", "plant_r"]);
    expect(r.filled).toHaveLength(3);
  });
});
