// @vitest-environment happy-dom
// 絞り込みの欠損値(あり/なし)とホワイトリスト/ブラックリスト(T-0298)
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

describe("ホワイトリスト/ブラックリスト", () => {
  it("ピック: 含める(既定)は選んだものだけ、除くは選んだもの以外(エージェントなしの試合は残る)", () => {
    expect(labels(applyFilter(pts, { ...F, agents: ["セージ"] }))).toEqual(["D1-1", "D1-3"]);
    expect(labels(applyFilter(pts, { ...F, agents: ["セージ"], agentMode: "exclude" }))).toEqual(["D1-2", "D1-4", "D1-5"]);
    expect(labels(applyFilter(pts, { ...F, agents: [], agentMode: "exclude" }))).toHaveLength(5); // 選んでいなければ効かない
  });
  it("ステージ・結果も同じ", () => {
    expect(labels(applyFilter(pts, { ...F, maps: ["ヘイヴン"], mapMode: "exclude" }))).toEqual(["D1-1", "D1-4", "D1-5"]);
    expect(labels(applyFilter(pts, { ...F, results: ["VICTORY"], resultMode: "exclude" }))).toEqual(["D1-2", "D1-3", "D1-5"]);
    expect(labels(applyFilter(pts, { ...F, results: ["VICTORY"] }))).toEqual(["D1-1", "D1-4"]);
  });
});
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
  it("計算で作った特徴量・手入力の特徴量も指定できる", () => {
    const withCustom = pts.map((p, i) => (i === 0 ? { ...p, values: { ...p.values, custom: { AFK: 1 } } } : p));
    expect(labels(applyFilter(withCustom, { ...F, missing: { mode: "with", metrics: ["custom.AFK"] } }))).toEqual(["D1-2", "D1-3", "D1-4", "D1-5"]);
    expect(labels(applyFilter(withCustom, { ...F, missing: { mode: "without", metrics: ["custom.AFK"] } }))).toEqual(["D1-1"]);
  });
});
describe("一覧表のフィルター", () => {
  it("結果のブラックリストと欠損値", () => {
    expect(labels(applyTableFilter(pts, { results: ["VICTORY"], resultMode: "exclude" }, ["ps"]))).toEqual(["D1-2", "D1-3", "D1-5"]);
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

describe("画面: ホワイトリスト/ブラックリストの切り替え", () => {
  it("ピック・ステージ・結果の行に「含める(ホワイトリスト)/除く(ブラックリスト)」がある。初期は含める", () => {
    const { el } = mount(ST());
    for (const r of ["pick", "stage", "result"]) {
      const btns = Array.from(rowOf(el, ".mm-filter", r).querySelectorAll<HTMLButtonElement>("button.mm-list-mode"));
      expect(btns.map((b) => [b.dataset.list, b.classList.contains("mm-on")])).toEqual([["include", true], ["exclude", false]]);
      expect(btns[0].textContent).toContain("ホワイトリスト");
      expect(btns[1].textContent).toContain("ブラックリスト");
    }
  });
  it("押すと agentMode / mapMode / resultMode が変わり(含めるに戻すとキーごと消える)、結果が絞り込みに効く", () => {
    const { el, states } = mount(ST({ filter: { ...F, agents: ["セージ"], performance: "all" } }));
    expect(rows(el)).toBe(2);
    (rowOf(el, ".mm-filter", "pick").querySelector('button[data-list="exclude"]') as HTMLElement).click();
    expect(states.at(-1)?.filter.agentMode).toBe("exclude");
    (rowOf(el, ".mm-filter", "stage").querySelector('button[data-list="exclude"]') as HTMLElement).click();
    expect(states.at(-1)?.filter.mapMode).toBe("exclude");
    (rowOf(el, ".mm-filter", "result").querySelector('button[data-list="exclude"]') as HTMLElement).click();
    expect(states.at(-1)?.filter.resultMode).toBe("exclude");
    const ex = mount(ST({ filter: { ...F, agents: ["セージ"], agentMode: "exclude", performance: "all" } }));
    expect(rows(ex.el)).toBe(3);
    (rowOf(ex.el, ".mm-filter", "pick").querySelector('button[data-list="include"]') as HTMLElement).click();
    expect("agentMode" in (ex.states.at(-1)?.filter ?? {})).toBe(false);
  });
  it("一覧表の結果の行にもある", () => {
    const { el, states } = mount(ST());
    (rowOf(el, ".mm-table-filter", "result").querySelector('button[data-list="exclude"]') as HTMLElement).click();
    expect(states.at(-1)?.table.filter?.resultMode).toBe("exclude");
  });
});
describe("画面: 欠損値", () => {
  it("すべて/欠損あり/欠損なし のチップ。あり・なしのときだけ特徴量のチップが出る", () => {
    const { el, states } = mount(ST());
    const row = rowOf(el, ".mm-filter", "missing");
    expect(Array.from(row.querySelectorAll<HTMLButtonElement>("button[data-missing]")).map((b) => [b.dataset.missing, b.textContent])).toEqual([["all", "すべて"], ["with", "欠損あり"], ["without", "欠損なし"]]);
    expect(row.querySelector("button.mm-missing-metric")).toBeNull();
    (row.querySelector('button[data-missing="with"]') as HTMLElement).click();
    expect(states.at(-1)?.filter.missing).toEqual({ mode: "with", metrics: [] });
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
  it("一覧表にも欠損値の行がある", () => {
    const { el, states } = mount(ST());
    (rowOf(el, ".mm-table-filter", "missing").querySelector('button[data-missing="without"]') as HTMLElement).click();
    expect(states.at(-1)?.table.filter?.missing).toEqual({ mode: "without", metrics: [] });
  });
  it("条件をリセットで消える", () => {
    const { el, states } = mount(ST({ filter: { ...F, performance: "all", agentMode: "exclude", missing: { mode: "with", metrics: ["ps"] } } }));
    (el.querySelector("button.mm-filter-reset") as HTMLElement).click();
    expect(states.at(-1)?.filter).toEqual({ range: { kind: "all" }, agents: [], maps: [], performance: "all" });
  });
});
describe("保存", () => {
  const kv = () => { let data: Record<string, unknown> = {}; return { load: async () => data, save: async (d: Record<string, unknown>) => { data = d; } }; };
  it("保存・復元し、壊れた値は無視する", async () => {
    const s = kv();
    const saved = ST({
      filter: { ...F, performance: "all", agents: ["セージ"], agentMode: "exclude", mapMode: "exclude", resultMode: "exclude", missing: { mode: "without", metrics: ["ps"] } },
      table: { metrics: ["ps"], filter: { resultMode: "exclude", missing: { mode: "with", metrics: ["k"] } } },
    });
    await saveDashboardState(s, saved);
    expect(await loadDashboardState(s)).toEqual(saved);
    const broken = await loadDashboardState({ load: async () => ({ dashboardState: { filter: { ...F, agentMode: "zz", missing: { mode: "x", metrics: ["ps"] } }, table: { metrics: ["ps"], filter: { missing: { mode: "with", metrics: 5 } } } } }), save: async () => {} });
    expect(broken.filter.agentMode).toBeUndefined();
    expect(broken.filter.missing).toBeUndefined();
    expect(broken.table.filter).toBeUndefined();
  });
});
