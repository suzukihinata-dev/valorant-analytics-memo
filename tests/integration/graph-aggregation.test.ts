// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { buildTrendWindows } from "../../src/graph/trend-windows";
import { renderDashboard } from "../../src/shell/dom";
import { buildChartModel } from "../../src/graph/chart";
import type { DashboardState, MatchPoint } from "../../src/graph/types";

const points = [10, 20, 30, 40, 50].map((ps, i): MatchPoint => ({ day: 1, matchNumber: i + 1, path: "Day 1.md", label: `D1-${i + 1}`, values: { custom: {}, ps } }));
const state: DashboardState = { filter: { range: { kind: "all" }, agents: [], maps: [] }, trend: { metrics: ["ps"], overlay: false }, heatmap: { metrics: [] }, table: { metrics: [] } };

describe("集計した推移と指標の選択", () => {
  it("直近 n 試合の平均・最大・最小・中央値を試合ごとに出す", () => {
    const windows = buildTrendWindows(points, "ps", 3);
    expect(windows[4]).toMatchObject({ mean: 40, min: 30, max: 50, median: 40, count: 3 });
    expect(windows[1]).toMatchObject({ mean: 15, min: 10, max: 20, median: 15, count: 2 });
  });
  it("値が不明な試合を 0 にせず、窓内の値が全て不明なら集計値を null にする", () => {
    const missing = points.map((p) => ({ ...p, values: { ...p.values, ps: undefined } }));
    const mixed = [points[0], missing[1], points[2]];
    expect(buildTrendWindows(mixed, "ps", 3)[2]).toMatchObject({ mean: 20, min: 10, max: 30, median: 20, count: 2 });
    expect(buildTrendWindows(missing, "ps", 3)[4]).toMatchObject({ mean: null, min: null, max: null, median: null, count: 0 });
  });
  it("ダッシュボードで試合数と指標リストを操作できる", () => {
    const el = document.createElement("div");
    renderDashboard(el, points, state, { customMetrics: [], derived: [] }, { onState: () => {}, onOpenMatch: () => {}, onRecord: () => {} });
    expect(el.querySelector('input[aria-label="平均する試合数"]')).not.toBeNull();
    expect(el.querySelector('button[aria-label="表示する指標"]')).not.toBeNull();
  });
  it("集計棒に最大・最小・中央値を表示し、終点の試合へ移動できる", () => {
    const el = document.createElement("div");
    const opened: number[] = [];
    renderDashboard(el, points, state, { customMetrics: [], derived: [] }, { onState: () => {}, onOpenMatch: (_p, n) => opened.push(n), onRecord: () => {} });
    const last = el.querySelectorAll<SVGElement>(".mm-dash-trend rect.mm-bar")[4];
    expect(last.textContent).toContain("中央値");
    expect(last.textContent).toContain("最大");
    expect(last.textContent).toContain("最小");
    expect(el.querySelectorAll(".mm-dash-trend .mm-window-range")).toHaveLength(5);
    last.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(opened).toEqual([5]);
  });
  it("重ね合わせで高さ0%の集計棒も、当たり判定を押すと終点の試合へ移動できる(T-0467)", () => {
    const el = document.createElement("div");
    const opened: number[] = [];
    renderDashboard(el, points, { ...state, trend: { metrics: ["ps"], overlay: true, windowSize: 1 } }, { customMetrics: [], derived: [] }, { onState: () => {}, onOpenMatch: (_p, n) => opened.push(n), onRecord: () => {} });
    const hit = el.querySelector<SVGElement>('.mm-dash-trend rect.mm-overlay-hit[data-match="1"]')!;
    hit.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(opened).toEqual([1]);
  });
  it("並べる表示でも、集計棒の当たり判定を押すと終点の試合へ移動できる(T-0467)", () => {
    const el = document.createElement("div");
    const opened: number[] = [];
    renderDashboard(el, points, state, { customMetrics: [], derived: [] }, { onState: () => {}, onOpenMatch: (_p, n) => opened.push(n), onRecord: () => {} });
    el.querySelector<SVGElement>('.mm-dash-trend rect.mm-bar-hit[data-match="2"]')!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(opened).toEqual([2]);
  });
  it("小さいほど良いデス数は折れ線で小さい値ほど上に出す", () => {
    const deaths = points.slice(0, 2).map((p, i) => ({ ...p, values: { ...p.values, d: i === 0 ? 2 : 10 } }));
    const model = buildChartModel(deaths, "d", { width: 600, movingAverage: false, kind: "line" });
    expect(model.dots[0].y).toBeLessThan(model.dots[1].y);
  });
});
