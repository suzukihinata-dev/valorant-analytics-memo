// @vitest-environment happy-dom
// 結合テスト: 折れ線の均し(基本設計 view-graph.md「折れ線の均し(T-0476)」)。実装 Issue で pending を外す。
import { describe, expect, it } from "vitest";
import { buildChartModel, buildOverlayModel, renderChartSvg, renderOverlaySvg } from "../../src/graph/chart";
import { defaultDashboard, loadDashboardState } from "../../src/graph/refresh";
import { renderDashboard } from "../../src/shell/dom";
import type { DashboardState, MatchPoint } from "../../src/graph/types";
import { pastMatches } from "../history-helper";

const pt = (n: number, ps: number): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, ps, dmg_r: ps / 2, result: "VICTORY" } });
const points = [10, 20, 30, 40, 500].map((ps, i) => pt(i + 1, ps));
const LINE = { width: 600, movingAverage: false, kind: "line" as const };
const state = (trend: Partial<DashboardState["trend"]>): DashboardState => ({ ...defaultDashboard(), filter: { range: { kind: "day", day: 1 }, agents: [], maps: [] }, trend: { metrics: ["ps"], overlay: false, kind: "line", windowSize: 3, ...trend } });
const mount = (st: DashboardState, onOpen: (n: number) => void = () => {}, onState: (s: DashboardState) => void = () => {}) => {
  const el = document.createElement("div");
  renderDashboard(el, [...pastMatches(), ...points], st, { customMetrics: [], derived: [] }, { onState, onOpenMatch: (_p, n) => onOpen(n), onRecord: () => {} });
  return el;
};

describe("折れ線の均し", () => {
  it.fails("均すと直近 n 試合の平均の線・最小〜最大の帯・中央値の印を描き、点で終点の試合へ移動する [T-0480]", () => {
    const model = buildChartModel(points, "ps", { ...LINE, windowSize: 3 });
    expect(model.dots[4].tooltip).toContain("平均 190");
    expect(model.dots[4].tooltip).toContain("中央値 40");
    const svg = renderChartSvg(model);
    expect(svg).toContain("mm-window-band");
    expect(svg).toContain("mm-window-median");
    const opened: number[] = [];
    const el = mount(state({ smooth: true }), (n) => opened.push(n));
    el.querySelectorAll<SVGElement>(".mm-dash-trend circle.mm-dot")[4].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(opened).toEqual([5]);
  });
  it.fails("均した線には試合ごとの印を付けず、均さなければ従来どおり印を付ける [T-0480]", () => {
    const smooth = mount(state({ smooth: true }));
    expect(smooth.querySelectorAll(".mm-dash-trend .mm-dot-out, .mm-dash-trend .mm-dot-ring, .mm-dash-trend polygon.mm-tri-under")).toHaveLength(0);
    expect(smooth.querySelector(".mm-dash-trend .mm-window-band")).not.toBeNull();
    const raw = mount(state({ smooth: false }));
    expect(raw.querySelectorAll(".mm-dash-trend .mm-dot-out")).toHaveLength(1); // 500 の試合(過去20試合と比べてアウトパフォーム)
    expect(raw.querySelector(".mm-dash-trend .mm-window-band")).toBeNull();
  });
  it.fails("重ね合わせの折れ線も均せる [T-0480]", () => {
    const svg = renderOverlaySvg(buildOverlayModel(points, ["ps", "dmg_r"], { width: 600, kind: "line", windowSize: 3 }));
    expect(svg).toContain("mm-window-band");
    expect(svg).toContain("中央値");
    const el = mount(state({ smooth: true, overlay: true, metrics: ["ps", "dmg_r"] }));
    expect(el.querySelectorAll(".mm-dash-trend .mm-overlay .mm-window-band").length).toBeGreaterThan(0);
  });
  it.fails("均すの切り替えは折れ線のときだけ出し、操作を通知し、保存・復元する(旧設定・不正値はオフ) [T-0480]", async () => {
    const states: DashboardState[] = [];
    const el = mount(state({}), undefined, (s) => states.push(s));
    const toggle = el.querySelector<HTMLButtonElement>('.mm-dash-trend button[aria-label="均す"]')!;
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    toggle.click();
    expect(states.at(-1)?.trend.smooth).toBe(true);
    expect(mount(state({ kind: "bar" })).querySelector('.mm-dash-trend button[aria-label="均す"]')).toBeNull();
    const load = (smooth: unknown) => loadDashboardState({ load: async () => ({ dashboardState: { ...defaultDashboard(), trend: { metrics: ["ps"], overlay: false, kind: "line", smooth } } }), save: async () => {} });
    expect((await load(true)).trend.smooth).toBe(true);
    expect((await load("yes")).trend.smooth).toBeUndefined();
  });
});
