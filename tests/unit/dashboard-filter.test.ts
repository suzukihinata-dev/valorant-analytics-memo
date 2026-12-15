// @vitest-environment happy-dom
// REQ-113 ダッシュボードの絞り込み(期間・ピック・ステージ・成績。T-0265)
import { describe, expect, it } from "vitest";
import { applyDashboardFilter, performanceOf } from "../../src/graph/stats";
import { loadDashboardState } from "../../src/graph/refresh";
import { renderDashboard } from "../../src/shell/dom";
import type { DashboardState, MatchPoint } from "../../src/graph/types";
import { pastMatches } from "../history-helper";

const pt = (day: number, n: number, v: object): MatchPoint => ({ day, matchNumber: n, path: `試合メモ/Day ${day}.md`, label: `D${day}-${n}`, values: { custom: {}, ...v } as MatchPoint["values"] });
// セージ: PS 100×4 と 500(突出)。ジェット1試合。
const pts = [
  ...[100, 100, 100, 100, 500].map((ps, i) => pt(1, i + 1, { ps, d: ps === 500 ? 2 : 10, agent: "セージ", map: "アセント", result: "VICTORY" })),
  pt(2, 1, { ps: 100, d: 10, agent: "ジェット", map: "ヘイヴン", result: "DEFEAT" }),
];
// 判定の基準になる過去20試合(T-0469。別のエージェント・マップ)
const history = pastMatches((i) => ({ ps: i % 2 ? 110 : 90, d: i % 2 ? 11 : 9, agent: "レイズ", map: "バインド" }));
const ST = (over: Partial<DashboardState> = {}): DashboardState => ({
  filter: { range: { kind: "all" }, agents: [], maps: [], performance: "all" },
  trend: { metrics: ["ps"], overlay: false }, heatmap: { metrics: ["ps", "d"] }, table: { metrics: ["ps"] }, ...over,
});

describe("performanceOf", () => {
  it("1つ以上の特徴量が平均より標準偏差1つ分以上良く、悪いものがなければ out", () => {
    const sage = pts.slice(0, 5);
    const m = performanceOf(sage, ["ps"]);
    expect(sage.map((p) => m.get(p))).toEqual(["even", "even", "even", "even", "out"]);
  });
  it("標準偏差1つ分以上悪ければ under(デス数は小さいほうが良いので逆)", () => {
    const sage = pts.slice(0, 5);
    const m = performanceOf(sage, ["d"]); // デス: 10×4 と 2 → 2 のほうが良い
    expect(sage.map((p) => m.get(p))).toEqual(["even", "even", "even", "even", "out"]);
    const low = [500, 500, 500, 500, 100].map((ps, i) => pt(1, i + 1, { ps }));
    expect(performanceOf(low, ["ps"]).get(low[4])).toBe("under");
  });
  it("良い特徴量と悪い特徴量が混ざる試合は even、特徴量が空なら全部 even", () => {
    const mixed = [100, 100, 100, 100, 500].map((ps, i) => pt(1, i + 1, { ps, d: 10 })).map((p, i) => (i === 4 ? { ...p, values: { ...p.values, d: 30 } } : p));
    expect(performanceOf(mixed, ["ps", "d"]).get(mixed[4])).toBe("even");
    expect(performanceOf(mixed, []).get(mixed[4])).toBe("even");
  });
});
describe("applyDashboardFilter", () => {
  it("成績は絞り込む前の全履歴(その試合より前)で判定し、期間・ピック・ステージで絞ったうえで成績で絞る(T-0469)", () => {
    const f = (performance: "all" | "out" | "under", agents: string[] = [], maps: string[] = []) =>
      applyDashboardFilter([...history, ...pts], { range: { kind: "all" }, agents, maps, performance }, ["ps"]).map((p) => p.label);
    expect(f("all")).toHaveLength(26);
    expect(f("out", ["セージ"])).toEqual(["D1-5"]);
    expect(f("under", ["セージ"])).toEqual([]);
    expect(f("all", ["ジェット"])).toEqual(["D2-1"]);
    expect(f("all", [], ["アセント"])).toHaveLength(5);
  });
  it("除くは指定した成績だけを除き、判定対象外(先頭20試合)と平均的を残す(T-0469)", () => {
    const f = (performance: "exclude-out" | "exclude-under") => applyDashboardFilter([...history, ...pts], { range: { kind: "all" }, agents: [], maps: [], performance }, ["ps"]).map((p) => p.label);
    expect(f("exclude-out")).toHaveLength(25);
    expect(f("exclude-out")).not.toContain("D1-5");
    expect(f("exclude-out")).toContain("D0-1");
    expect(f("exclude-under")).toHaveLength(26);
  });
  it("performance がなければ all と同じ", () => {
    expect(applyDashboardFilter([...history, ...pts], { range: { kind: "all" }, agents: [], maps: [] }, ["ps"])).toHaveLength(26);
  });
});
describe("保存した絞り込みの読み込み", () => {
  const load = (filter: unknown) => loadDashboardState({ load: async () => ({ dashboardState: { filter } }), save: async () => {} });
  it("performance を保つ。壊れた値は all にする", async () => {
    const f = { range: { kind: "all" }, agents: [], maps: [] };
    expect((await load({ ...f, performance: "out" })).filter.performance).toBe("out");
    expect((await load({ ...f, performance: "exclude-out" })).filter.performance).toBe("exclude-out");
    expect((await load({ ...f, performance: "exclude-under" })).filter.performance).toBe("exclude-under");
    expect((await load({ ...f, performance: "zzz" })).filter.performance).toBe("all");
    expect((await load(f)).filter.performance).toBe("all");
  });
});
describe("絞り込みの画面", () => {
  const mount = (st = ST(), points = pts) => {
    const states: DashboardState[] = [];
    const el = document.createElement("div");
    renderDashboard(el, points, st, { customMetrics: [], derived: [] }, { onState: (s) => states.push(s), onOpenMatch() {}, onRecord() {} });
    return { el, states };
  };
  const row = (el: Element, r: string) => el.querySelector(`.mm-filter-row[data-row="${r}"]`) as HTMLElement;
  const chip = (el: Element, sel: string) => el.querySelector(`button.mm-chip${sel}`) as HTMLButtonElement;
  it("期間・ピック・ステージ・成績の行にラベルとチップが出る", () => {
    const { el } = mount();
    expect(["period", "pick", "stage", "perf"].map((r) => row(el, r).querySelector(".mm-filter-label")?.textContent)).toEqual(["期間", "ピック", "ステージ", "成績"]);
    expect(Array.from(row(el, "pick").querySelectorAll("button.mm-chip")).map((b) => b.textContent)).toEqual(["セージ", "ジェット"]);
    expect(Array.from(row(el, "stage").querySelectorAll("button.mm-chip")).map((b) => b.textContent)).toEqual(["アセント", "ヘイヴン"]);
    expect(Array.from(row(el, "perf").querySelectorAll("button.mm-chip")).map((b) => b.textContent)).toEqual(["すべて", "アウトパフォームのみ", "アンダーパフォームのみ", "アウトパフォームを除く", "アンダーパフォームを除く"]);
    expect(chip(row(el, "perf"), '[data-perf="all"]').classList.contains("mm-on")).toBe(true);
  });
  it("チップを押すと onState に新しい filter が渡り、選択中のチップは mm-on", () => {
    const m = mount();
    chip(row(m.el, "pick"), '[data-value="セージ"]').click();
    expect(m.states.at(-1)?.filter.agents).toEqual(["セージ"]);
    chip(row(m.el, "stage"), '[data-value="ヘイヴン"]').click();
    expect(m.states.at(-1)?.filter.maps).toEqual(["ヘイヴン"]);
    chip(row(m.el, "perf"), '[data-perf="out"]').click();
    expect(m.states.at(-1)?.filter.performance).toBe("out");
    chip(row(m.el, "perf"), '[data-perf="exclude-under"]').click();
    expect(m.states.at(-1)?.filter.performance).toBe("exclude-under");
    const on = mount(ST({ filter: { range: { kind: "all" }, agents: ["セージ"], maps: [], performance: "all" } }));
    expect(chip(row(on.el, "pick"), '[data-value="セージ"]').classList.contains("mm-on")).toBe(true);
    chip(row(on.el, "pick"), '[data-value="セージ"]').click(); // もう一度押すと外れる
    expect(on.states.at(-1)?.filter.agents).toEqual([]);
  });
  it("期間のチップ: すべて・直近N試合・Dayの範囲", () => {
    const m = mount();
    chip(row(m.el, "period"), '[data-range="recent"]').click();
    expect(m.states.at(-1)?.filter.range).toEqual({ kind: "recent", count: 5 });
    chip(row(m.el, "period"), '[data-range="days"]').click();
    expect(m.states.at(-1)?.filter.range).toEqual({ kind: "days", from: 1, to: 2 });
    expect(chip(row(m.el, "period"), '[data-range="all"]').classList.contains("mm-on")).toBe(true);
    const r = mount(ST({ filter: { range: { kind: "recent", count: 3 }, agents: [], maps: [], performance: "all" } }));
    expect(chip(row(r.el, "period"), '[data-range="recent"]').classList.contains("mm-on")).toBe(true);
    const n = r.el.querySelector("input.mm-range-value") as HTMLInputElement;
    expect(n.value).toBe("3");
    n.value = "2";
    n.dispatchEvent(new Event("change"));
    expect(r.states.at(-1)?.filter.range).toEqual({ kind: "recent", count: 2 });
  });
  it("成績の絞り込みは、選んでいる推移の特徴量で判定し、その旨を書く", () => {
    const { el } = mount(ST({ filter: { range: { kind: "all" }, agents: ["セージ"], maps: [], performance: "out" } }), [...history, ...pts]);
    expect(el.querySelectorAll(".mm-dash-table tbody tr")).toHaveLength(1);
    expect(row(el, "perf").textContent).toContain("PS"); // 判定に使う特徴量
    expect(row(el, "perf").textContent).toContain("その試合より前"); // 過去の試合だけを基準にする(T-0469)
    expect(row(el, "perf").textContent).toContain("最初の20試合は判定対象外");
  });
  it("試合数(N / 全M試合)と、条件をリセットのボタン", () => {
    const { el, states } = mount(ST({ filter: { range: { kind: "recent", count: 3 }, agents: ["セージ"], maps: ["アセント"], performance: "out" } }));
    expect(el.querySelector(".mm-filter-count")?.textContent).toContain("全6試合");
    (el.querySelector("button.mm-filter-reset") as HTMLButtonElement).click();
    expect(states.at(-1)?.filter).toEqual({ range: { kind: "all" }, agents: [], maps: [], performance: "all" });
    expect(mount().el.querySelector(".mm-filter-count")?.textContent).toBe("6 / 全6試合");
  });
});
