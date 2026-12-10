// @vitest-environment happy-dom
// 受入テスト: F8 ダッシュボードと特徴量(REQ-100〜107)
import { describe, expect, it } from "vitest";
import { serializeScoreboard } from "../../src/core/scoreboard";
import * as refresh from "../../src/graph/refresh";
import * as dom from "../../src/shell/dom";
import { commandDefinitions } from "../../src/shell/commands";
import { defaultSettings } from "../../src/settings/settings";
import { defaultTemplates } from "../../src/wizard/flow";
import { scoreboardToInput, toScoreboardValues, validateScoreboardInput } from "../../src/wizard/validation";
import type { MatchPoint } from "../../src/graph/types";
import { INPUT } from "./helpers";

// 注: ダッシュボードの状態・描画関数の型は基本設計で決まる。ここでは型に依存しない形で書き、IMP で型付きに直す。
type Fn = (...a: unknown[]) => unknown;
const renderDashboard = (dom as unknown as Record<string, Fn>).renderDashboard;
const pt = (day: number, n: number, v: object): MatchPoint => ({ day, matchNumber: n, path: `試合メモ/Day ${day}.md`, label: `D${day}-${n}`, values: { custom: {}, ...v } as MatchPoint["values"] });
const ALL = { kind: "all" };
const state = (extra: object = {}) => ({
  filter: { range: ALL, agents: [], maps: [] },
  trend: { metrics: ["ps"], overlay: false },
  heatmap: { metrics: ["ps", "k", "d", "dmg_r", "trade_r"] },
  table: { metrics: ["ps", "d"] },
  ...extra,
});
const noop = { onState() {}, onOpenMatch() {}, onRecord() {} };
function mount(points: MatchPoint[], st: object = state(), handlers: object = noop, ctx: object = { customMetrics: [], derived: [] }) {
  const el = document.createElement("div");
  renderDashboard(el, points, st, ctx, handlers);
  return el;
}
const q = <E extends Element>(el: Element, sel: string) => el.querySelector(sel) as E;

describe("F8 ダッシュボード", () => {
  it.fails("REQ-100 ダッシュボード画面 [T-0242]", () => {
    const el = mount([pt(1, 1, { ps: 100 })]);
    const order = Array.from(q(el, ".mm-dashboard").children).map((c) => c.className.split(" ")[0]);
    expect(order).toEqual(["mm-filter", "mm-dash-summary", "mm-dash-trend", "mm-dash-heatmap", "mm-dash-table"]);
    const cmd = commandDefinitions().find((c) => c.id === "open-dashboard");
    expect(cmd?.name).toBe("ダッシュボードを開く");
    const empty = mount([]);
    expect(empty.textContent).toContain("まだスコアボードのある試合がありません");
    expect(empty.querySelector("button.mm-record")).not.toBeNull();
  });
  it.fails("REQ-101 特徴量ごとの棒グラフと重ね合わせ [T-0242]", () => {
    const pts = [pt(1, 1, { ps: 100, dmg_r: 50, result: "VICTORY" }), pt(1, 2, { ps: 200, dmg_r: 100 }), pt(1, 3, { ps: 150 })];
    const split = mount(pts, state({ trend: { metrics: ["ps", "dmg_r"], overlay: false } }));
    expect(split.querySelectorAll(".mm-dash-trend .mm-chart-card")).toHaveLength(2);
    expect(split.querySelectorAll(".mm-dash-trend .mm-chart-card rect.mm-bar")).toHaveLength(3 + 2); // 値のない試合の棒はない
    const over = mount(pts, state({ trend: { metrics: ["ps", "dmg_r"], overlay: true } }));
    expect(over.querySelectorAll(".mm-dash-trend .mm-chart-card")).toHaveLength(0);
    const bars = Array.from(over.querySelectorAll(".mm-dash-trend .mm-overlay rect.mm-overlay-bar"));
    expect(bars).toHaveLength(5);
    const h = (m: string) => bars.filter((b) => b.getAttribute("data-metric") === m).map((b) => Number(b.getAttribute("height")));
    expect(Math.max(...h("ps"))).toBeCloseTo(Math.max(...h("dmg_r")), 5); // 各特徴量の最大が100%
    expect(h("ps")[0] / h("ps")[1]).toBeCloseTo(0.5, 2);
    expect(bars[0].querySelector("title")?.textContent).toContain("PS");
    // 切り替えの操作は onState に渡る
    const states: unknown[] = [];
    const el = mount(pts, state(), { ...noop, onState: (s: unknown) => states.push(s) });
    (el.querySelector('.mm-dash-trend button.mm-chip[data-metric="dmg_r"]') as HTMLButtonElement).click();
    expect((states.at(-1) as { trend: { metrics: string[] } }).trend.metrics).toEqual(["ps", "dmg_r"]);
    (el.querySelector(".mm-dash-trend button.mm-overlay-toggle") as HTMLButtonElement).click();
    expect((states.at(-1) as { trend: { overlay: boolean } }).trend.overlay).toBe(true);
  });
  it.fails("REQ-102 期間の指定 [T-0242]", () => {
    const pts = [1, 2, 3, 4].map((d) => pt(d, 1, { ps: d * 100, result: "VICTORY" }));
    const rows = (el: HTMLElement) => el.querySelectorAll(".mm-dash-table tbody tr").length;
    expect(rows(mount(pts, state({ filter: { range: { kind: "days", from: 2, to: 3 }, agents: [], maps: [] } })))).toBe(2);
    expect(rows(mount(pts, state({ filter: { range: { kind: "days", from: 3, to: 2 }, agents: [], maps: [] } })))).toBe(2); // 逆でも同じ
    expect(rows(mount(pts, state({ filter: { range: { kind: "recent", count: 3 }, agents: [], maps: [] } })))).toBe(3);
    const states: unknown[] = [];
    const el = mount(pts, state({ filter: { range: { kind: "days", from: 2, to: 3 }, agents: [], maps: [] } }), { ...noop, onState: (s: unknown) => states.push(s) });
    const to = el.querySelector("input.mm-days-to") as HTMLInputElement;
    to.value = "4";
    to.dispatchEvent(new Event("change"));
    expect((states.at(-1) as { filter: { range: unknown } }).filter.range).toEqual({ kind: "days", from: 2, to: 4 });
  });
  it.fails("REQ-103 特徴量の相関のヒートマップ [T-0242]", () => {
    const pts = [1, 2, 3, 4].map((n) => pt(1, n, { ps: n * 100, k: n, d: 10 - n * 2, ...(n <= 2 ? { trade_r: n / 10 } : {}) }));
    const el = mount(pts);
    const cell = (x: string, y: string) => q<HTMLElement>(el, `.mm-dash-heatmap td[data-x="${x}"][data-y="${y}"]`);
    expect(cell("ps", "k").getAttribute("data-r")).toBe("1");
    expect(cell("ps", "k").textContent).toBe("1.00");
    expect(cell("ps", "d").getAttribute("data-r")).toBe("-1");
    expect(cell("ps", "d").textContent).toBe("-1.00");
    expect(cell("ps", "ps").getAttribute("data-r")).toBe("1");
    expect(cell("ps", "trade_r").getAttribute("data-r")).toBe(""); // 同時に値のある試合が2試合
    expect(cell("ps", "trade_r").textContent).toBe("−");
    expect(cell("ps", "dmg_r").textContent).toBe("−"); // 値が1つもない
    expect(el.querySelectorAll(".mm-dash-heatmap td[data-x]")).toHaveLength(25);
    expect(cell("ps", "k").classList.contains("mm-heat-pos")).toBe(true);
    expect(cell("ps", "d").classList.contains("mm-heat-neg")).toBe(true);
    expect(cell("ps", "k").getAttribute("title")).toContain("4");
  });
  it.fails("REQ-104 手入力の特徴量 [T-0242]", () => {
    const render = dom.renderWizardStep as unknown as Fn;
    const el = document.createElement("div");
    const changes: { scoreboard: { custom?: Record<string, string> } }[] = [];
    render(el, { step: "result", matchNumber: 1, fields: {}, scoreboard: {} }, defaultTemplates(), [], { onChange: (s: never) => changes.push(s), onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, { agents: [], maps: [], customMetrics: ["ヘッドショット"] });
    const input = q<HTMLInputElement>(el, 'table.mm-num-table input[data-field="custom.ヘッドショット"]');
    expect(input).not.toBeNull();
    input.value = "3";
    input.dispatchEvent(new Event("input"));
    expect(changes.at(-1)?.scoreboard.custom).toEqual({ ヘッドショット: "3" });
    const body = serializeScoreboard(toScoreboardValues({ ...INPUT, custom: { ヘッドショット: "3" } }));
    expect(body).toContain("custom.ヘッドショット: 3");
    expect(scoreboardToInput(toScoreboardValues({ ...INPUT, custom: { ヘッドショット: "3" } })).custom).toEqual({ ヘッドショット: "3" });
    expect(validateScoreboardInput({ ...INPUT, custom: { ヘッドショット: "x" } }).map((e) => e.field)).toEqual(["custom.ヘッドショット"]);
    // 再描画しても値が入っている
    const again = document.createElement("div");
    render(again, { step: "result", matchNumber: 1, fields: {}, scoreboard: { custom: { ヘッドショット: "3" } } }, defaultTemplates(), [], { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, { agents: [], maps: [], customMetrics: ["ヘッドショット"] });
    expect(q<HTMLInputElement>(again, 'input[data-field="custom.ヘッドショット"]').value).toBe("3");
  });
  it.fails("REQ-105 計算で作る特徴量 [T-0242]", () => {
    const pts = [pt(1, 1, { k: 4, a: 2, d: 3 }), pt(1, 2, { k: 5, a: 1, d: 0 }), pt(1, 3, { k: 2, a: 2 })];
    const ctx = { customMetrics: [], derived: [{ name: "KA/D", formula: "(k+a)/d" }] };
    const el = mount(pts, state({ table: { metrics: ["custom.KA/D"] }, trend: { metrics: ["custom.KA/D"], overlay: false } }), noop, ctx);
    const cells = Array.from(el.querySelectorAll('.mm-dash-table td[data-metric="custom.KA/D"]')).map((c) => c.textContent);
    expect(cells[0]).toContain("2");
    expect(cells[1]).toBe("−"); // d が 0
    expect(cells[2]).toBe("−"); // d がない
    expect(el.querySelectorAll(".mm-dash-trend .mm-chart-card rect.mm-bar")).toHaveLength(1);
    // 設定: 式の検査
    const changes: { derivedMetrics?: { name: string; formula: string }[] }[] = [];
    const host = document.createElement("div");
    const base = { ...defaultSettings(), derivedMetrics: [] };
    dom.renderSettings(host, base as never, (s) => changes.push(s as never));
    const add = (name: string, formula: string) => {
      (host.querySelector("[data-derived] input.mm-derived-name") as HTMLInputElement).value = name;
      (host.querySelector("[data-derived] input.mm-derived-formula") as HTMLInputElement).value = formula;
      (host.querySelector("[data-derived] button.mm-derived-add") as HTMLButtonElement).click();
    };
    add("壊れた", "(k+");
    add("未知", "foo+1");
    add("ps", "k+a");
    expect(changes).toHaveLength(0);
    expect(host.querySelector("[data-derived] .mm-derived-error")?.textContent).not.toBe("");
    add("KA/D", "(k+a)/d");
    expect(changes.at(-1)?.derivedMetrics).toEqual([{ name: "KA/D", formula: "(k+a)/d" }]);
  });
  it.fails("REQ-106 表の色分け [T-0242]", () => {
    const base = [
      { ps: 100, d: 10, score_ally: 13, score_enemy: 2, result: "VICTORY" }, { ps: 100, d: 10, score_ally: 5, score_enemy: 13, result: "DEFEAT" },
      { ps: 100, d: 10, score_ally: 13, score_enemy: 11 }, { ps: 100, d: 10, score_ally: 7, score_enemy: 13 }, { ps: 500, d: 2, score_ally: 13, score_enemy: 0 },
    ];
    const el = mount(base.map((v, i) => pt(1, i + 1, v)));
    const cls = (metric: string) => Array.from(el.querySelectorAll(`.mm-dash-table tbody td[data-metric="${metric}"]`)).map((c) => c.className);
    const ps = cls("ps");
    expect(ps.slice(0, 4).every((c) => c.includes("mm-bad") && !c.includes("mm-strong"))).toBe(true);
    expect(ps[4]).toContain("mm-good");
    expect(ps[4]).toContain("mm-strong");
    const d = cls("d");
    expect(d.slice(0, 4).every((c) => c.includes("mm-bad"))).toBe(true);
    expect(d[4]).toContain("mm-good");
    expect(d[4]).toContain("mm-strong");
    const diff = Array.from(el.querySelectorAll(".mm-dash-table tbody td.mm-score-diff")).map((c) => [c.textContent, c.className]);
    expect(diff[0][0]).toBe("+11");
    expect(diff[0][1]).toContain("mm-diff-pos");
    expect(diff[1][0]).toBe("-8");
    expect(diff[1][1]).toContain("mm-diff-neg");
    // 値のないセルは色を付けない
    const missing = mount([pt(1, 1, { ps: 100 }), pt(1, 2, {}), pt(1, 3, { ps: 300 })]);
    expect(missing.querySelectorAll('.mm-dash-table tbody td[data-metric="ps"]')[1].className).not.toMatch(/mm-good|mm-bad/);
    // 「スコアの推移」の一覧表も同じ色分け
    const graph = document.createElement("div");
    dom.renderGraphView(graph, base.map((v, i) => pt(1, i + 1, v)), { filter: { range: { kind: "all" }, agents: [], maps: [] }, metrics: ["ps"], movingAverage: false }, [], noop);
    expect(graph.querySelector("table.mm-table tbody td.mm-diff-pos, table.mm-table tbody td.mm-diff-neg")).not.toBeNull();
    expect(graph.querySelectorAll("table.mm-table tbody td.mm-good, table.mm-table tbody td.mm-bad").length).toBeGreaterThan(0);
  });
  it.fails("REQ-107 ダッシュボードの設定の保存 [T-0242]", async () => {
    const load = (refresh as unknown as Record<string, Fn>).loadDashboardState;
    const save = (refresh as unknown as Record<string, Fn>).saveDashboardState;
    let data: Record<string, unknown> = {};
    const kv = { load: async () => data, save: async (d: Record<string, unknown>) => { data = d; } };
    const saved = state({ filter: { range: { kind: "days", from: 2, to: 4 }, agents: ["セージ"], maps: [] }, trend: { metrics: ["ps", "kd"], overlay: true }, heatmap: { metrics: ["ps", "k", "d"] }, table: { metrics: ["ps"] } });
    await save(kv, saved);
    expect(await load(kv)).toEqual(saved);
    const broken = (await load({ load: async () => ({ dashboardState: { filter: 5, trend: { metrics: "x" } } }), save: async () => {} })) as { filter: { range: { kind: string } }; trend: { overlay: boolean; metrics: string[] } };
    expect(broken.filter.range.kind).toBe("all");
    expect(broken.trend.overlay).toBe(false);
    expect(broken.trend.metrics.length).toBeGreaterThan(0);
  });
});
