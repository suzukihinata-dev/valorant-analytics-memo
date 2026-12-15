// @vitest-environment happy-dom
// REQ-120 フィルターの拡張(結果・条件)と試合の一覧表のフィルター(T-0291)
import { describe, expect, it } from "vitest";
import { applyFilter, matchesCondition } from "../../src/graph/aggregate";
import { applyTableFilter } from "../../src/graph/stats";
import { defaultDashboard, loadDashboardState, saveDashboardState } from "../../src/graph/refresh";
import { renderDashboard } from "../../src/shell/dom";
import type { DashboardState, MatchPoint } from "../../src/graph/types";
import { pastMatches } from "../history-helper";

const pt = (n: number, v: object, custom: Record<string, number> = {}): MatchPoint => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom, ...v } as MatchPoint["values"] });
const pts = [
  pt(1, { result: "VICTORY", ps: 100, agent: "セージ" }, { AFK: 0 }),
  pt(2, { result: "DEFEAT", ps: 50, agent: "ジェット" }, { AFK: 1 }),
  pt(3, { result: "DRAW", ps: 80, agent: "セージ" }),
  pt(4, { result: "VICTORY", ps: 300, agent: "セージ" }, { AFK: 0 }),
  pt(5, { result: "VICTORY", ps: 90, agent: "ジェット" }, { AFK: 0 }),
  pt(6, { ps: 95 }),
];
const F = { range: { kind: "all" as const }, agents: [], maps: [] };
const labels = (xs: MatchPoint[]) => xs.map((p) => p.label);

describe("matchesCondition(どの特徴量でも使える)", () => {
  it("≥ ≤ = は値のない試合を外し、≠ は残す", () => {
    const c = (op: ">=" | "<=" | "=" | "!=", value: number) => labels(pts.filter((p) => matchesCondition(p, { metric: "custom.AFK", op, value })));
    expect(c("!=", 1)).toEqual(["D1-1", "D1-3", "D1-4", "D1-5", "D1-6"]); // AFK の試合だけ外れ、値のない試合は残る
    expect(c("=", 1)).toEqual(["D1-2"]);
    expect(c(">=", 0)).toEqual(["D1-1", "D1-2", "D1-4", "D1-5"]);
    expect(c("<=", 0)).toEqual(["D1-1", "D1-4", "D1-5"]);
  });
  it("標準の指標・勝利・ピックなど、metricValue で値が出るものはすべて使える", () => {
    const l = (metric: string, op: ">=" | "<=" | "=" | "!=", value: number) => labels(pts.filter((p) => matchesCondition(p, { metric, op, value })));
    expect(l("ps", ">=", 95)).toEqual(["D1-1", "D1-4", "D1-6"]);
    expect(l("win", "=", 1)).toEqual(["D1-1", "D1-4", "D1-5"]);
    expect(l("agent:セージ", "=", 1)).toEqual(["D1-1", "D1-3", "D1-4"]);
  });
});
describe("applyFilter の結果・条件", () => {
  it("結果(複数)で絞る。結果のない試合は、結果を選んだとき外れる", () => {
    expect(labels(applyFilter(pts, { ...F, results: ["VICTORY"] }))).toEqual(["D1-1", "D1-4", "D1-5"]);
    expect(labels(applyFilter(pts, { ...F, results: ["DEFEAT", "DRAW"] }))).toEqual(["D1-2", "D1-3"]);
    expect(applyFilter(pts, { ...F, results: [] })).toHaveLength(6);
  });
  it("条件は AND で、ほかの絞り込みと組み合わさる", () => {
    const f = { ...F, results: ["VICTORY" as const], conditions: [{ metric: "custom.AFK", op: "!=" as const, value: 1 }, { metric: "ps", op: ">=" as const, value: 95 }] };
    expect(labels(applyFilter(pts, f))).toEqual(["D1-1", "D1-4"]);
    expect(labels(applyFilter(pts, { ...f, agents: ["ジェット"] }))).toEqual([]);
  });
});
describe("applyTableFilter", () => {
  it("結果・条件・成績で絞る(成績は表の特徴量で判定)", () => {
    expect(labels(applyTableFilter(pts, { results: ["VICTORY"] }, ["ps"]))).toEqual(["D1-1", "D1-4", "D1-5"]);
    expect(labels(applyTableFilter(pts, { conditions: [{ metric: "ps", op: "<=", value: 90 }] }, ["ps"]))).toEqual(["D1-2", "D1-3", "D1-5"]);
    const history = pastMatches(); // 成績は表に出す試合より前の全履歴で判定する(T-0469)
    expect(labels(applyTableFilter(pts, { performance: "out" }, ["ps"], [...history, ...pts]))).toEqual(["D1-4"]);
    expect(labels(applyTableFilter(pts, { performance: "out" }, ["ps"]))).toEqual([]); // 履歴が20試合に満たなければ判定対象外
    expect(applyTableFilter(pts, undefined, ["ps"])).toHaveLength(6);
  });
});

const ST = (over: Partial<DashboardState> = {}): DashboardState => ({ ...defaultDashboard(), table: { metrics: ["ps"] }, ...over });
function mount(st: DashboardState, ctx = { customMetrics: ["AFK"], derived: [] as { name: string; formula: string }[] }, points = pts) {
  const states: DashboardState[] = [];
  const el = document.createElement("div");
  renderDashboard(el, points, st, ctx, { onState: (s) => states.push(s), onOpenMatch() {}, onRecord() {} });
  return { el, states };
}
const row = (el: Element, scope: string, r: string) => el.querySelector(`${scope} .mm-filter-row[data-row="${r}"]`) as HTMLElement;
const rowsCount = (el: Element) => el.querySelectorAll(".mm-dash-table tbody tr").length;

describe("ダッシュボードの絞り込み(結果・条件)", () => {
  it("結果のチップ(勝ち・負け・引き分け)で filter.results を切り替える", () => {
    const { el, states } = mount(ST());
    const chips = Array.from(row(el, ".mm-filter", "result").querySelectorAll<HTMLButtonElement>("button.mm-chip"));
    expect(chips.map((c) => [c.textContent, c.dataset.result])).toEqual([["勝ち", "VICTORY"], ["負け", "DEFEAT"], ["引き分け", "DRAW"]]);
    chips[0].click();
    expect(states.at(-1)?.filter.results).toEqual(["VICTORY"]);
    const on = mount(ST({ filter: { ...F, results: ["VICTORY"] } }));
    expect(on.el.querySelector('.mm-filter button[data-result="VICTORY"]')?.classList.contains("mm-on")).toBe(true);
    expect(rowsCount(on.el)).toBe(3);
    (on.el.querySelector('.mm-filter button[data-result="VICTORY"]') as HTMLElement).click();
    expect(on.states.at(-1)?.filter.results).toBeUndefined();
  });
  it("条件の行: 特徴量・演算子・数値。追加・変更・削除ができ、全体に効く", () => {
    const { el, states } = mount(ST({ filter: { ...F, conditions: [{ metric: "custom.AFK", op: "!=", value: 1 }] } }));
    expect(rowsCount(el)).toBe(5); // AFK の試合だけ外れる
    expect(el.querySelector(".mm-filter-count")?.textContent).toBe("5 / 全6試合");
    const cond = row(el, ".mm-filter", "cond");
    const metric = cond.querySelector("select.mm-cond-metric") as HTMLSelectElement;
    const ids = Array.from(metric.options).map((o) => o.value);
    expect(ids).toEqual(expect.arrayContaining(["ps", "kd", "custom.AFK", "win", "agent:セージ"])); // 特徴量なら何でも選べる
    expect(metric.value).toBe("custom.AFK");
    expect(Array.from((cond.querySelector("select.mm-cond-op") as HTMLSelectElement).options).map((o) => o.value)).toEqual([">=", "<=", "=", "!="]);
    const value = cond.querySelector("input.mm-cond-value") as HTMLInputElement;
    value.value = "0";
    value.dispatchEvent(new Event("change"));
    expect(states.at(-1)?.filter.conditions).toEqual([{ metric: "custom.AFK", op: "!=", value: 0 }]);
    metric.value = "ps";
    metric.dispatchEvent(new Event("change"));
    expect(states.at(-1)?.filter.conditions?.[0].metric).toBe("ps");
    (cond.querySelector("button.mm-cond-remove") as HTMLElement).click();
    expect(states.at(-1)?.filter.conditions).toBeUndefined();
    (cond.querySelector("button.mm-cond-add") as HTMLElement).click();
    expect(states.at(-1)?.filter.conditions).toHaveLength(2);
  });
  it("計算で作った特徴量も条件に選べる", () => {
    const { el } = mount(ST({ filter: { ...F, conditions: [{ metric: "custom.KA/D", op: ">=", value: 1 }] } }), { customMetrics: [], derived: [{ name: "KA/D", formula: "(k+a)/d" }] });
    const ids = Array.from(row(el, ".mm-filter", "cond").querySelectorAll<HTMLOptionElement>("select.mm-cond-metric option")).map((o) => o.value);
    expect(ids).toContain("custom.KA/D");
  });
  it("条件をリセットで、結果・条件も消える", () => {
    const { el, states } = mount(ST({ filter: { ...F, results: ["DRAW"], conditions: [{ metric: "ps", op: ">=", value: 1 }], performance: "out" } }));
    (el.querySelector("button.mm-filter-reset") as HTMLElement).click();
    expect(states.at(-1)?.filter).toEqual({ range: { kind: "all" }, agents: [], maps: [], performance: "all" });
  });
});
describe("試合の一覧表のフィルター", () => {
  const tf = ".mm-dash-table .mm-table-filter";
  it("結果・成績・条件の行と、件数、リセットがある。表の行だけに効き、まとめには効かない", () => {
    const { el, states } = mount(ST({ table: { metrics: ["ps"], filter: { results: ["VICTORY"] } } }));
    expect(rowsCount(el)).toBe(3);
    expect(el.querySelector(".mm-table-count")?.textContent).toBe("3 / 6試合");
    expect(el.querySelector(".mm-dash-summary .mm-stat-value")).not.toBeNull();
    expect(Array.from(el.querySelectorAll(".mm-dash-summary .mm-stat-tile .mm-stat-value"))[1].textContent).toBe("6"); // 試合数は全体のまま
    for (const r of ["result", "perf", "cond"]) expect(row(el, tf, r)).not.toBeNull();
    (el.querySelector(`${tf} button.mm-table-filter-reset`) as HTMLElement).click();
    expect(states.at(-1)?.table.filter).toBeUndefined();
  });
  it("チップ・条件の操作が table.filter に入る", () => {
    const { el, states } = mount(ST());
    (row(el, tf, "result").querySelector('button[data-result="DEFEAT"]') as HTMLElement).click();
    expect(states.at(-1)?.table.filter).toEqual({ results: ["DEFEAT"] });
    (row(el, tf, "perf").querySelector('button[data-perf="out"]') as HTMLElement).click();
    expect(states.at(-1)?.table.filter?.performance).toBe("out");
    (row(el, tf, "perf").querySelector('button[data-perf="exclude-out"]') as HTMLElement).click(); // T-0469
    expect(states.at(-1)?.table.filter?.performance).toBe("exclude-out");
    expect(row(el, tf, "perf").textContent).toContain("アンダーパフォームを除く");
    expect(row(el, tf, "perf").textContent).toContain("その試合より前");
    (row(el, tf, "cond").querySelector("button.mm-cond-add") as HTMLElement).click();
    expect(states.at(-1)?.table.filter?.conditions).toHaveLength(1);
  });
  it("成績の絞り込みは、表の特徴量で判定する", () => {
    expect(rowsCount(mount(ST({ table: { metrics: ["ps"], filter: { performance: "out" } } }), undefined, [...pastMatches(), ...pts]).el)).toBe(1);
  });
});
describe("保存(成績の除く。T-0469)", () => {
  it("表と絞り込みの「除く」を保存・復元する", async () => {
    let data: Record<string, unknown> = {};
    const s = { load: async () => data, save: async (d: Record<string, unknown>) => { data = d; } };
    const saved = ST({ filter: { ...F, performance: "exclude-under" }, table: { metrics: ["ps"], filter: { performance: "exclude-out" } } });
    await saveDashboardState(s, saved);
    expect(await loadDashboardState(s)).toEqual(saved);
  });
});
describe("保存", () => {
  const kv = () => { let data: Record<string, unknown> = {}; return { load: async () => data, save: async (d: Record<string, unknown>) => { data = d; } }; };
  it("結果・条件・表のフィルターを保存・復元し、壊れた値は無視する", async () => {
    const s = kv();
    const saved = ST({ filter: { ...F, performance: "all", results: ["VICTORY", "DRAW"], conditions: [{ metric: "custom.AFK", op: "!=", value: 1 }] }, table: { metrics: ["ps"], filter: { results: ["DEFEAT"], performance: "under", conditions: [{ metric: "ps", op: ">=", value: 5 }] } } });
    await saveDashboardState(s, saved);
    expect(await loadDashboardState(s)).toEqual(saved);
    const broken = await loadDashboardState({ load: async () => ({ dashboardState: { filter: { ...F, results: ["x"], conditions: [{ metric: 1 }] }, table: { metrics: ["ps"], filter: { results: 3, conditions: "x", performance: "zz" } } } }), save: async () => {} });
    expect(broken.filter.results).toBeUndefined();
    expect(broken.filter.conditions).toBeUndefined();
    expect(broken.table.filter).toBeUndefined();
  });
});
