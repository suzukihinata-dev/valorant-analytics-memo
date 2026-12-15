// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { historicalPerformance, filterHistoricalPerformance } from "../../src/graph/performance-history";
import { renderDashboard } from "../../src/shell/dom";
import { buildChartModel } from "../../src/graph/chart";
import type { DashboardState, MatchPoint } from "../../src/graph/types";

const points = Array.from({ length: 22 }, (_, i): MatchPoint => ({ day: 1, matchNumber: i + 1, path: "Day 1.md", label: `D1-${i + 1}`, values: { custom: {}, ps: i === 20 ? 100 : i === 21 ? -1000 : i % 2 ? 20 : 10 } }));
const state: DashboardState = { filter: { range: { kind: "all" }, agents: [], maps: [] }, trend: { metrics: ["ps"], overlay: false }, heatmap: { metrics: [] }, table: { metrics: [] } };

describe("過去の試合を基準にした成績判定", () => {
  it.fails("先頭20試合は未判定、21試合目は過去20試合で判定する [T-0464]", () => {
    const result = historicalPerformance(points, ["ps"]);
    expect(points.slice(0, 20).map((p) => result.get(p))).toEqual(Array(20).fill("unavailable"));
    expect(result.get(points[20])).toBe("out");
  });
  it.fails("後の試合と対象試合自身は判定の平均と標準偏差に含めない [T-0464]", () => {
    const a = historicalPerformance(points.slice(0, 21), ["ps"]);
    const b = historicalPerformance(points, ["ps"]);
    expect(a.get(points[20])).toBe("out");
    expect(b.get(points[20])).toBe(a.get(points[20]));
  });
  it.fails("除外では未判定を残し、指定した成績だけを除く [T-0464]", () => {
    const result = new Map([[points[0], "unavailable"], [points[20], "out"], [points[21], "under"]] as const);
    expect(filterHistoricalPerformance([points[0], points[20], points[21]], result, "exclude-out")).toEqual([points[0], points[21]]);
    expect(filterHistoricalPerformance([points[0], points[20], points[21]], result, "exclude-under")).toEqual([points[0], points[20]]);
  });
  it.fails("過去の有効値が同一で標準偏差が0の場合は判定対象外 [T-0464]", () => {
    const flat = points.map((p, i) => ({ ...p, values: { ...p.values, ps: i < 20 ? 10 : 100 } }));
    expect(historicalPerformance(flat, ["ps"]).get(flat[20])).toBe("unavailable");
  });
  it.fails("グラフも先頭20試合は強調せず21試合目を過去との比較で強調する [T-0464]", () => {
    const dots = buildChartModel(points, "ps", { width: 600, movingAverage: false, kind: "line", highlight: true }).dots;
    expect(dots.slice(0, 20).every((d) => !d.outperform && !d.underperform)).toBe(true);
    expect(dots[20].outperform).toBe(true);
  });
  it.fails("成績の除外をダッシュボードと一覧表から選べる [T-0464]", () => {
    const el = document.createElement("div");
    renderDashboard(el, points, state, { customMetrics: [], derived: [] }, { onState: () => {}, onOpenMatch: () => {}, onRecord: () => {} });
    expect(el.textContent?.match(/アウトパフォームを除く/g)).toHaveLength(2);
    expect(el.textContent?.match(/アンダーパフォームを除く/g)).toHaveLength(2);
  });
});
