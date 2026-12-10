// @vitest-environment happy-dom
// 結合テスト: Obsidian の殻(基本設計 docs/design/basic/obsidian-shell.md)
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, expect, it } from "vitest";
import { createVaultNoteStore, type VaultLike } from "../../src/shell/vault-store";
import { commandDefinitions, currentDayPath, saveMatch, startNewDay } from "../../src/shell/commands";
import { renderCard, renderDashboard, renderDayForm, renderGraphView, renderSettings, renderWizardStep } from "../../src/shell/dom";
import { defaultSettings, type PluginSettings } from "../../src/settings/settings";
import { defaultTemplates } from "../../src/wizard/flow";
import { buildCardModel } from "../../src/view/card";
import { parseScoreboard } from "../../src/core/scoreboard";
import type { NoteStore } from "../../src/core/types";
import type { WizardState } from "../../src/wizard/types";
import type { DashboardState, GraphViewState } from "../../src/graph/types";

function memoryVault(files: Record<string, string>): VaultLike {
  return {
    getMarkdownFiles: () => Object.keys(files).map((path) => ({ path })),
    cachedRead: async (f) => files[f.path],
    getAbstractFileByPath: (p) => (p in files ? { path: p } : null),
    create: async (p, c) => { files[p] = c; },
    process: async (f, fn) => (files[f.path] = fn(files[f.path])),
    createFolder: async () => {},
  };
}
function memoryStore(files: Record<string, string>): NoteStore {
  return {
    listNotes: async (folder) => Object.keys(files).filter((p) => p.startsWith(folder)),
    read: async (p) => files[p], create: async (p, c) => { files[p] = c; },
    process: async (p, fn) => { files[p] = fn(files[p]); },
  };
}
const NOW = new Date(2026, 11, 10, 9, 30);
const STATE: WizardState = { step: "confirm", matchNumber: 1, fields: { focus: ["詰める"] }, scoreboard: { result: "VICTORY", score_ally: "13", score_enemy: "2", agent: "セージ", acs: "57", k: "1", d: "8", a: "7" } };

describe("Vault の NoteStore(REQ-050, 093)", () => {
  it("createVaultNoteStore: listNotes は保存先の .md だけ(サブフォルダ込み)を返す", async () => {
    const store = createVaultNoteStore(memoryVault({ "試合メモ/Day 1.md": "", "試合メモ/sub/Day 2.md": "", "他/x.md": "" }));
    expect((await store.listNotes("試合メモ/")).sort()).toEqual(["試合メモ/Day 1.md", "試合メモ/sub/Day 2.md"]);
  });
  it("createVaultNoteStore: read・create・process が Vault に委譲される", async () => {
    const files: Record<string, string> = { "a/Day 1.md": "x" };
    const store = createVaultNoteStore(memoryVault(files));
    expect(await store.read("a/Day 1.md")).toBe("x");
    await store.process("a/Day 1.md", (c) => c + "y");
    await store.create("a/Day 2.md", "z");
    expect(files).toEqual({ "a/Day 1.md": "xy", "a/Day 2.md": "z" });
  });
});

describe("コマンド(REQ-001〜004, 010, 013, 072)", () => {
  it("commandDefinitions: 6つのコマンドを返す(Dayの分析を書く を含む)", () => {
    expect(commandDefinitions().map((c) => c.name)).toEqual(["新しいDayを始める", "今のDayに試合を足す", "試合を記録", "Dayの分析を書く", "スコアの推移を開く", "現在のDayをAI用にコピー"]);
  });
  it("startNewDay: 最大番号 + 1 のノートを作る", async () => {
    const files: Record<string, string> = { "試合メモ/Day 1.md": "", "試合メモ/Day 3.md": "" };
    expect(await startNewDay(memoryStore(files), defaultSettings(), NOW)).toBe("試合メモ/Day 4.md");
    expect(files["試合メモ/Day 4.md"].startsWith("記入日時:")).toBe(true);
  });
  it("currentDayPath: 最大の Day のパス、なければ Day 1 を作る", async () => {
    const files: Record<string, string> = { "試合メモ/Day 2.md": "" };
    expect(await currentDayPath(memoryStore(files), defaultSettings(), NOW)).toBe("試合メモ/Day 2.md");
    expect(await currentDayPath(memoryStore({}), defaultSettings(), NOW)).toBe("試合メモ/Day 1.md");
  });
  it("saveMatch: append は末尾に追加、replace は N戦目だけ置き換える", async () => {
    const files: Record<string, string> = { "試合メモ/Day 1.md": "記入日時: x\n" };
    const store = memoryStore(files);
    await saveMatch(store, "試合メモ/Day 1.md", STATE, defaultSettings(), "append");
    expect(files["試合メモ/Day 1.md"]).toContain("## 1戦目");
    await saveMatch(store, "試合メモ/Day 1.md", { ...STATE, scoreboard: { ...STATE.scoreboard, acs: "99" } }, defaultSettings(), "replace");
    expect(files["試合メモ/Day 1.md"]).toContain("acs: 99");
    expect(files["試合メモ/Day 1.md"].match(/## 1戦目/g)).toHaveLength(1);
  });
});

describe("DOM の描画(REQ-031, 034, 044, 045, 053〜058, 080)", () => {
  it("renderCard: 結果のクラスと「編集」ボタンを描く", () => {
    const el = document.createElement("div");
    let edited = false;
    renderCard(el, buildCardModel(parseScoreboard("result: VICTORY\nscore: 13-2")), () => { edited = true; });
    expect(el.querySelector(".mm-result-win")).not.toBeNull();
    (el.querySelector("button.mm-edit") as HTMLButtonElement).click();
    expect(edited).toBe(true);
  });
  it("renderWizardStep: 検査エラーの欄を赤枠にして理由を欄の下に出す", () => {
    const el = document.createElement("div");
    renderWizardStep(el, { ...STATE, step: "result" }, [], [{ field: "acs", message: "ACSを入力してください" }], { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} });
    expect(el.querySelector('[data-field="acs"].mm-invalid')).not.toBeNull();
    expect(el.textContent).toContain("ACSを入力してください");
  });
  it("renderWizardStep: 数値欄はテーブルの行になり、検査エラーの理由は同じ行に出る", () => {
    const el = document.createElement("div");
    renderWizardStep(el, { ...STATE, step: "result" }, [], [{ field: "acs", message: "ACSを入力してください" }], { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} });
    const row = el.querySelector('table.mm-num-table input[data-field="acs"]')?.closest("tr");
    expect(row).not.toBeNull();
    expect(row!.querySelector("th")?.textContent).toContain("ACS");
    expect(row!.textContent).toContain("ACSを入力してください");
    expect(row!.querySelector("input.mm-invalid")).not.toBeNull();
  });
  it("renderWizardStep: 箇条書き欄は複数行の textarea で、追加ボタンがない", () => {
    const el = document.createElement("div");
    renderWizardStep(el, { ...STATE, step: "briefing", fields: { focus: ["詰める", "引く"] } }, defaultTemplates(), [], { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} });
    expect(el.querySelector("button.mm-add")).toBeNull();
    const ta = el.querySelector('[data-field="focus"] textarea') as HTMLTextAreaElement;
    expect(ta.value).toBe("詰める\n引く");
    expect(Number(ta.rows)).toBeGreaterThanOrEqual(5);
  });
  it("renderWizardStep: 箇条書き欄の入力は1行1項目で onChange に渡り、空行は捨てる", () => {
    const el = document.createElement("div");
    const changes: WizardState[] = [];
    renderWizardStep(el, { ...STATE, step: "briefing", fields: {} }, defaultTemplates(), [], { onChange: (s) => changes.push(s), onNext() {}, onBack() {}, onSave() {}, onPaste() {} });
    const ta = el.querySelector('[data-field="focus"] textarea') as HTMLTextAreaElement;
    ta.value = "詰める\n\n- 引く";
    ta.dispatchEvent(new Event("input"));
    expect(changes.at(-1)?.fields.focus).toEqual(["詰める", "引く"]);
  });
  it("renderWizardStep: エージェント・マップは select で、保存済みの値が一覧になくても選択肢に残る", () => {
    const el = document.createElement("div");
    const changes: WizardState[] = [];
    renderWizardStep(el, { ...STATE, step: "info", scoreboard: { agent: "旧エージェント" } }, [], [], { onChange: (s) => changes.push(s), onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, { agents: ["ジェット", "セージ"], maps: ["アセント"] });
    const agent = el.querySelector('select[data-field="agent"]') as HTMLSelectElement;
    const map = el.querySelector('select[data-field="map"]') as HTMLSelectElement;
    expect(Array.from(agent.options).map((o) => o.value)).toEqual(expect.arrayContaining(["ジェット", "セージ", "旧エージェント"]));
    expect(agent.value).toBe("旧エージェント");
    expect(Array.from(map.options).map((o) => o.value)).toEqual(["", "?", "アセント"]);
    agent.value = "セージ";
    agent.dispatchEvent(new Event("change"));
    expect(changes.at(-1)?.scoreboard.agent).toBe("セージ");
  });
  it("renderSettings: エージェントの一覧に名前を追加すると onChange に渡る", () => {
    const el = document.createElement("div");
    let next = defaultSettings();
    renderSettings(el, { ...defaultSettings(), agents: ["ジェット"] }, (s) => { next = s; });
    const input = el.querySelector('[data-options="agents"] input.mm-option-new') as HTMLInputElement;
    input.value = "新エージェント";
    (el.querySelector('[data-options="agents"] button.mm-option-add') as HTMLButtonElement).click();
    expect(next.agents).toEqual(["ジェット", "新エージェント"]);
  });
  it("renderWizardStep: 結果の「不明」ボタン、数値欄の「不明」チェック、エージェントの「不明」の選択肢", () => {
    const el = document.createElement("div");
    const changes: WizardState[] = [];
    renderWizardStep(el, { ...STATE, step: "result", scoreboard: { agent: "セージ" } }, [], [], { onChange: (s) => changes.push(s), onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, { agents: ["セージ"], maps: [] });
    (el.querySelector('button.mm-result-btn[data-value="?"]') as HTMLButtonElement).click();
    expect(changes.at(-1)?.scoreboard.result).toBe("?");
    const box = el.querySelector('input[type="checkbox"][data-unknown="ps"]') as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event("change"));
    expect(changes.at(-1)?.scoreboard.ps).toBe("?");
    expect((el.querySelector('input[data-field="ps"]') as HTMLInputElement).disabled).toBe(true);
    box.checked = false;
    box.dispatchEvent(new Event("change"));
    expect(changes.at(-1)?.scoreboard.ps).toBe("");
    expect((el.querySelector('input[data-field="ps"]') as HTMLInputElement).disabled).toBe(false);
    expect(Array.from((el.querySelector('select[data-field="agent"]') as HTMLSelectElement).options).map((o) => o.value)).toContain("?");
  });
  it("renderCard: 不明のキーは「不明」と表示し、結果が不明なら結果なしの色", () => {
    const el = document.createElement("div");
    renderCard(el, buildCardModel(parseScoreboard("result: ?\nps: ?\nkda: 1/8/7")), () => {});
    expect(el.querySelector(".mm-result-none")).not.toBeNull();
    expect(el.querySelector(".mm-card-main")?.textContent).toContain("不明");
  });
  it("renderGraphView: 切り替えボタンで chartKinds を、レーダーの操作で radar を onState に渡す", () => {
    const pts = [{ day: 1, matchNumber: 1, path: "p.md", label: "D1-1", values: { custom: {}, ps: 100 } }, { day: 1, matchNumber: 2, path: "p.md", label: "D1-2", values: { custom: {}, ps: 200 } }];
    const states: GraphViewState[] = [];
    const el = document.createElement("div");
    const state: GraphViewState = { filter: { range: { kind: "all" }, agents: [], maps: [] }, metrics: ["ps"], movingAverage: false };
    renderGraphView(el, pts, state, [], { onState: (s) => states.push(s), onOpenMatch() {}, onRecord() {} });
    expect(Array.from(el.querySelector(".mm-graph")!.children).map((c) => c.className.split(" ")[0])).toEqual(["mm-filter", "mm-chips", "mm-summary", "mm-charts", "mm-radar", "mm-table"]);
    (el.querySelector('button.mm-kind[data-metric="ps"]') as HTMLButtonElement).click();
    expect(states.at(-1)?.chartKinds).toEqual({ ps: "bar" });
    const axis = el.querySelector('input.mm-radar-axis[value="trade_r"]') as HTMLInputElement;
    axis.checked = false;
    axis.dispatchEvent(new Event("change"));
    expect(states.at(-1)?.radar?.metrics).not.toContain("trade_r");
    expect(states.at(-1)?.radar?.metrics.length).toBe(5);
    expect(el.querySelectorAll("select.mm-radar-match option").length).toBe(3); // なし + 2試合
  });
  it("commandDefinitions: 6つのコマンド(Dayの分析を書く を含む)", () => {
    expect(commandDefinitions().map((c) => c.id)).toEqual(["start-new-day", "add-match-today", "record-match", "write-day-analysis", "open-score-graph", "copy-day-for-ai"]);
    expect(commandDefinitions().find((c) => c.id === "write-day-analysis")?.name).toBe("Dayの分析を書く");
  });
  it("renderDayForm: 参考の欄と入力欄を並べ、入力で onChange、「保存」で onSave を呼ぶ", () => {
    const el = document.createElement("div");
    const changes: unknown[] = [];
    let saved = 0;
    renderDayForm(el, "briefing", defaultTemplates(), { reflection: ["a"] }, [{ title: "前のDayの分析", text: "前の分析" }], { onChange: (f) => changes.push(f), onSave: () => saved++ });
    expect(el.querySelector(".mm-day-reference")?.textContent).toContain("前の分析");
    expect(el.querySelector(".mm-day-reference")?.textContent).toContain("前のDayの分析");
    const ta = el.querySelector('[data-field="reflection"] textarea') as HTMLTextAreaElement;
    expect(ta.value).toBe("a");
    ta.value = "a\nb";
    ta.dispatchEvent(new Event("input"));
    expect(changes.at(-1)).toEqual({ reflection: ["a", "b"] });
    (el.querySelector("button.mm-save") as HTMLButtonElement).click();
    expect(saved).toBe(1);
    expect(el.querySelectorAll("textarea.mm-editor")).toHaveLength(2); // 前回までの反省・このDayで意識すること
  });
  it("renderCard: compare があれば、カードの下に比較表とレーダー(この試合と Day の平均)を出す", () => {
    const el = document.createElement("div");
    const radar = { size: 320, axes: [{ id: "ps", label: "PS", max: 200 }], series: [{ key: "all" as const, label: "全体の平均", values: [0.75] }, { key: "match" as const, label: "選んだ試合(D1-2)", values: [1] }] };
    renderCard(el, buildCardModel(parseScoreboard("ps: 200")), () => {}, { rows: [{ id: "ps", label: "PS", value: 200, dayAvg: 150, diff: 50, unknown: false }, { id: "kd", label: "K/D", value: null, dayAvg: null, diff: null, unknown: false }, { id: "trade_r", label: "トレード/R", value: null, dayAvg: null, diff: null, unknown: true }], radar });
    const t = el.querySelector(".mm-compare table")?.textContent ?? "";
    expect(t).toContain("150");
    expect(t).toContain("+50");
    expect(t).toContain("不明");
    expect(t).toContain("−");
    expect(el.querySelector(".mm-compare svg polygon.mm-radar-match")).not.toBeNull();
    // compare を渡さなければ今までどおり(比較は出ない)
    const plain = document.createElement("div");
    renderCard(plain, buildCardModel(parseScoreboard("ps: 200")), () => {});
    expect(plain.querySelector(".mm-compare")).toBeNull();
  });
  it.fails("renderDashboard: 絞り込み・まとめ・棒グラフ・ヒートマップ・表の順に描き、操作は onState に渡る [T-0243]", () => {
    const pts = [1, 2, 3, 4].map((n) => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom: {}, ps: n * 100, k: n, d: 10 - n * 2, result: "VICTORY" as const, score_ally: 13, score_enemy: n } }));
    const states: DashboardState[] = [];
    const el = document.createElement("div");
    const st: DashboardState = { filter: { range: { kind: "all" }, agents: [], maps: [] }, trend: { metrics: ["ps"], overlay: false }, heatmap: { metrics: ["ps", "k", "d"] }, table: { metrics: ["ps", "d"] } };
    renderDashboard(el, pts, st, { customMetrics: [], derived: [] }, { onState: (s) => states.push(s), onOpenMatch() {}, onRecord() {} });
    expect(Array.from(el.querySelector(".mm-dashboard")!.children).map((c) => c.className.split(" ")[0])).toEqual(["mm-filter", "mm-dash-summary", "mm-dash-trend", "mm-dash-heatmap", "mm-dash-table"]);
    expect(el.querySelectorAll(".mm-dash-heatmap td[data-x]")).toHaveLength(9);
    expect(el.querySelectorAll(".mm-dash-table tbody tr")).toHaveLength(4);
    (el.querySelector(".mm-dash-trend button.mm-overlay-toggle") as HTMLButtonElement).click();
    expect(states.at(-1)?.trend.overlay).toBe(true);
    const sel = el.querySelector("select.mm-range") as HTMLSelectElement;
    sel.value = "days";
    sel.dispatchEvent(new Event("change"));
    expect(states.at(-1)?.filter.range.kind).toBe("days");
    const hm = el.querySelector('.mm-dash-heatmap input.mm-heat-metric[value="k"]') as HTMLInputElement;
    hm.checked = false;
    hm.dispatchEvent(new Event("change"));
    expect(states.at(-1)?.heatmap.metrics).toEqual(["ps", "d"]);
  });
  it.fails("renderWizardStep: 手入力の特徴量の行(custom.<名前>)を入力表に出し、値を scoreboard.custom に入れる [T-0243]", () => {
    const el = document.createElement("div");
    const changes: WizardState[] = [];
    renderWizardStep(el, { ...STATE, step: "result", scoreboard: { custom: { ヘッドショット: "2" } } }, [], [], { onChange: (s) => changes.push(s), onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, { agents: [], maps: [], customMetrics: ["ヘッドショット"] });
    const input = el.querySelector('table.mm-num-table input[data-field="custom.ヘッドショット"]') as HTMLInputElement;
    expect(input.value).toBe("2");
    input.value = "5";
    input.dispatchEvent(new Event("input"));
    expect(changes.at(-1)?.scoreboard.custom).toEqual({ ヘッドショット: "5" });
  });
  it.fails("renderSettings: 計算で作る特徴量の追加・削除と、式の誤りのエラー表示 [T-0243]", () => {
    const el = document.createElement("div");
    const changes: PluginSettings[] = [];
    renderSettings(el, { ...defaultSettings(), derivedMetrics: [{ name: "X", formula: "k" }] }, (s) => changes.push(s));
    expect(el.querySelectorAll("[data-derived] .mm-derived-row")).toHaveLength(1);
    const name = el.querySelector("[data-derived] input.mm-derived-name") as HTMLInputElement;
    const formula = el.querySelector("[data-derived] input.mm-derived-formula") as HTMLInputElement;
    name.value = "壊れた";
    formula.value = "(k+";
    (el.querySelector("[data-derived] button.mm-derived-add") as HTMLButtonElement).click();
    expect(changes).toHaveLength(0);
    expect(el.querySelector("[data-derived] .mm-derived-error")?.textContent).not.toBe("");
    (el.querySelector("[data-derived] button.mm-derived-remove") as HTMLButtonElement).click();
    expect(changes.at(-1)?.derivedMetrics).toEqual([]);
  });
  it("renderGraphView: 試合が0件のときは案内と「試合を記録」ボタンを出す", () => {
    const el = document.createElement("div");
    let recorded = false;
    renderGraphView(el, [], { filter: { range: { kind: "all" }, agents: [], maps: [] }, metrics: ["acs"], movingAverage: false }, [], { onState() {}, onOpenMatch() {}, onRecord: () => { recorded = true; } });
    expect(el.textContent).toContain("まだスコアボードのある試合がありません");
    (el.querySelector("button.mm-record") as HTMLButtonElement).click();
    expect(recorded).toBe(true);
  });
  it("renderSettings: 保存先の変更が onChange に渡る", () => {
    const el = document.createElement("div");
    let next = defaultSettings();
    renderSettings(el, defaultSettings(), (s) => { next = s; });
    const input = el.querySelector('input[name="folder"]') as HTMLInputElement;
    input.value = "別/";
    input.dispatchEvent(new Event("change"));
    expect(next.folder).toBe("別/");
  });
});
