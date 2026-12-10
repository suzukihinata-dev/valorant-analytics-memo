// @vitest-environment happy-dom
// 絞り込みの欠損値(許容する/許さない/あるものだけ。T-0298、T-0316)
import { describe, expect, it } from "vitest";
import { applyFilter, matchesMissing } from "../../src/graph/aggregate";
import { applyTableFilter } from "../../src/graph/stats";
import { defaultDashboard, loadDashboardState, saveDashboardState } from "../../src/graph/refresh";
import { renderDashboard } from "../../src/shell/dom";
import type { DashboardState, MatchPoint } from "../../src/graph/types";

const pt = (n: number, v: object): MatchPoint => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom: {}, ...v } as MatchPoint["values"] });
const pts = [
  pt(1, { result: "VICTORY", agent: "セージ", map: "アセント", ps: 100, k: 5, d: 3, a: 1 }),
  pt(2, { result: "DEFEAT", agent: "ジェット", map: "ヘイヴン", ps: 50, k: 2, d: 6, a: 0 }),
  pt(3, { result: "DRAW", agent: "セージ", map: "ヘイヴン", ps: 80, unknown: ["k", "d", "a"] }),
  pt(4, { result: "VICTORY", agent: "ソーヴァ", map: "アセント", k: 9, d: 1, a: 2 }), // PS が欠損
  pt(5, { ps: 70, k: 4, d: 4, a: 4 }), // 結果・エージェント・マップなし
];
const F = { range: { kind: "all" as const }, agents: [] as string[], maps: [] as string[] };
const labels = (xs: MatchPoint[]) => xs.map((p) => p.label);

describe("欠損値の有無", () => {
  it("あり: 選んだ特徴量のどれかが欠損の試合。なし: どれも欠損でない試合", () => {
    const m = (mode: "with" | "without", metrics: string[]) => labels(pts.filter((p) => matchesMissing(p, { mode, metrics })));
    expect(m("with", ["ps"])).toEqual(["D1-4"]);
    expect(m("with", ["ps", "k"])).toEqual(["D1-3", "D1-4"]);
    expect(m("without", ["ps", "k"])).toEqual(["D1-1", "D1-2", "D1-5"]);
    expect(m("without", ["win"])).toEqual(["D1-1", "D1-2", "D1-4"]); // 引き分け・結果なしは勝利が欠損
  });
  it("特徴量が空・未指定なら何も絞らない。applyFilter に効く", () => {
    expect(pts.every((p) => matchesMissing(p, { mode: "with", metrics: [] }))).toBe(true);
    expect(pts.every((p) => matchesMissing(p, undefined))).toBe(true);
    expect(labels(applyFilter(pts, { ...F, missing: { mode: "without", metrics: ["ps", "k", "d", "a"] } }))).toEqual(["D1-1", "D1-2", "D1-5"]);
  });
  it("欠損を許さない(欠損なし)のは選んだ特徴量だけで、選ばなかった特徴量の欠損は許容する", () => {
    // D1-3 は k・d・a が欠損、D1-4 は ps が欠損。ps だけ許さないなら D1-4 だけが外れる
    expect(labels(applyFilter(pts, { ...F, missing: { mode: "without", metrics: ["ps"] } }))).toEqual(["D1-1", "D1-2", "D1-3", "D1-5"]);
    expect(labels(applyFilter(pts, { ...F, missing: { mode: "without", metrics: ["k"] } }))).toEqual(["D1-1", "D1-2", "D1-5", "D1-4"].sort());
    expect(applyFilter(pts, { ...F })).toHaveLength(5); // 指定しなければ欠損はすべて許容
  });
  it("計算で作った特徴量・手入力の特徴量も指定できる", () => {
    const withCustom = pts.map((p, i) => (i === 0 ? { ...p, values: { ...p.values, custom: { AFK: 1 } } } : p));
    expect(labels(applyFilter(withCustom, { ...F, missing: { mode: "with", metrics: ["custom.AFK"] } }))).toEqual(["D1-2", "D1-3", "D1-4", "D1-5"]);
    expect(labels(applyFilter(withCustom, { ...F, missing: { mode: "without", metrics: ["custom.AFK"] } }))).toEqual(["D1-1"]);
  });
});
describe("一覧表のフィルター", () => {
  it("欠損値", () => {
    expect(labels(applyTableFilter(pts, { missing: { mode: "with", metrics: ["ps"] } }, ["ps"]))).toEqual(["D1-4"]);
  });
});

const ST = (over: Partial<DashboardState> = {}): DashboardState => ({ ...defaultDashboard(), table: { metrics: ["ps"] }, ...over });
function mount(st: DashboardState) {
  const states: DashboardState[] = [];
  const el = document.createElement("div");
  renderDashboard(el, pts, st, { customMetrics: [], derived: [] }, { onState: (s) => states.push(s), onOpenMatch() {}, onRecord() {} });
  return { el, states };
}
const rowOf = (el: Element, scope: string, r: string) => el.querySelector(`${scope} .mm-filter-row[data-row="${r}"]`) as HTMLElement;
const rows = (el: Element) => el.querySelectorAll(".mm-dash-table tbody tr").length;

describe("画面: 欠損値", () => {
  it("すべて/欠損あり/欠損なし のチップ。あり・なしのときだけ特徴量のチップが出る", () => {
    const { el, states } = mount(ST());
    const row = rowOf(el, ".mm-filter", "missing");
    expect(Array.from(row.querySelectorAll<HTMLButtonElement>("button[data-missing]")).map((b) => [b.dataset.missing, b.textContent])).toEqual([["all", "すべて"], ["with", "欠損あり"], ["without", "欠損なし"]]);
    expect(row.querySelector("button.mm-missing-metric")).toBeNull();
    (row.querySelector('button[data-missing="with"]') as HTMLElement).click();
    expect(states.at(-1)?.filter.missing).toEqual({ mode: "with", metrics: [] });
  });
  it("欠損を許容するか・許さないかの意味を画面に書く", () => {
    const row = rowOf(mount(ST({ filter: { ...F, performance: "all", missing: { mode: "without", metrics: [] } } })).el, ".mm-filter", "missing");
    expect(row.textContent).toContain("欠損を許容");
    expect(row.textContent).toContain("欠損を許さない");
    expect(row.querySelector("button[data-list]")).toBeNull(); // 含める/除くの切り替えはない
  });
  it("特徴量を選ぶと絞り込みに効き、すべてに戻すと消える", () => {
    const st = ST({ filter: { ...F, performance: "all", missing: { mode: "with", metrics: [] } } });
    const m = mount(st);
    const row = rowOf(m.el, ".mm-filter", "missing");
    const ids = Array.from(row.querySelectorAll<HTMLButtonElement>("button.mm-missing-metric")).map((b) => b.dataset.metric);
    expect(ids).toEqual(expect.arrayContaining(["ps", "k", "d", "a", "kd", "win"]));
    (row.querySelector('button.mm-missing-metric[data-metric="ps"]') as HTMLElement).click();
    expect(m.states.at(-1)?.filter.missing).toEqual({ mode: "with", metrics: ["ps"] });
    const on = mount(ST({ filter: { ...F, performance: "all", missing: { mode: "with", metrics: ["ps"] } } }));
    expect(rows(on.el)).toBe(1);
    expect(on.el.querySelector('.mm-filter .mm-missing-metric[data-metric="ps"]')?.classList.contains("mm-on")).toBe(true);
    (rowOf(on.el, ".mm-filter", "missing").querySelector('button[data-missing="all"]') as HTMLElement).click();
    expect(on.states.at(-1)?.filter.missing).toBeUndefined();
  });
  it("対象の特徴量を「すべて選択」「すべて解除」でまとめて切り替えられる(全体・一覧表とも)", () => {
    const m = mount(ST({ filter: { ...F, performance: "all", missing: { mode: "without", metrics: ["ps"] } } }));
    const row = rowOf(m.el, ".mm-filter", "missing");
    const ids = Array.from(row.querySelectorAll<HTMLButtonElement>("button.mm-missing-metric")).map((b) => b.dataset.metric);
    (row.querySelector("button.mm-missing-all") as HTMLElement).click();
    expect(m.states.at(-1)?.filter.missing).toEqual({ mode: "without", metrics: ids });
    expect(ids.length).toBeGreaterThan(10);
    (row.querySelector("button.mm-missing-none") as HTMLElement).click();
    expect(m.states.at(-1)?.filter.missing).toEqual({ mode: "without", metrics: [] });
    const t = mount(ST({ table: { metrics: ["ps"], filter: { missing: { mode: "with", metrics: [] } } } }));
    (rowOf(t.el, ".mm-table-filter", "missing").querySelector("button.mm-missing-all") as HTMLElement).click();
    expect(t.states.at(-1)?.table.filter?.missing?.metrics.length).toBeGreaterThan(10);
  });
  it("モードが「すべて」のときは、まとめて選ぶボタンを出さない", () => {
    expect(mount(ST()).el.querySelector(".mm-missing-all")).toBeNull();
  });
  it("一覧表にも欠損値の行がある", () => {
    const { el, states } = mount(ST());
    (rowOf(el, ".mm-table-filter", "missing").querySelector('button[data-missing="without"]') as HTMLElement).click();
    expect(states.at(-1)?.table.filter?.missing).toEqual({ mode: "without", metrics: [] });
  });
  it("条件をリセットで消える", () => {
    const { el, states } = mount(ST({ filter: { ...F, performance: "all", missing: { mode: "with", metrics: ["ps"] } } }));
    (el.querySelector("button.mm-filter-reset") as HTMLElement).click();
    expect(states.at(-1)?.filter).toEqual({ range: { kind: "all" }, agents: [], maps: [], performance: "all" });
  });
});
describe("保存", () => {
  const kv = () => { let data: Record<string, unknown> = {}; return { load: async () => data, save: async (d: Record<string, unknown>) => { data = d; } }; };
  it("保存・復元し、壊れた値は無視する", async () => {
    const s = kv();
    const saved = ST({
      filter: { ...F, performance: "all", agents: ["セージ"], missing: { mode: "without", metrics: ["ps"] } },
      table: { metrics: ["ps"], filter: { missing: { mode: "with", metrics: ["k"] } } },
    });
    await saveDashboardState(s, saved);
    expect(await loadDashboardState(s)).toEqual(saved);
    const broken = await loadDashboardState({ load: async () => ({ dashboardState: { filter: { ...F, missing: { mode: "x", metrics: ["ps"] } }, table: { metrics: ["ps"], filter: { missing: { mode: "with", metrics: 5 } } } } }), save: async () => {} });
    expect(broken.filter.missing).toBeUndefined();
    expect(broken.table.filter).toBeUndefined();
  });
});
