// 折れ線の均し(T-0480)。詳細設計: docs/design/detail/trend-aggregation.md「折れ線の均し」
import { describe, expect, it } from "vitest";
import { CHART_LAYOUT, buildChartModel, buildOverlayModel, renderChartSvg, renderOverlaySvg } from "../../src/graph/chart";
import type { MatchPoint } from "../../src/graph/types";
import { pastMatches } from "../history-helper";

const pt = (n: number, v: object): MatchPoint => ({ day: 1, matchNumber: n, path: "Day 1.md", label: `D1-${n}`, values: { custom: {}, result: "VICTORY", ...v } as MatchPoint["values"] });
const points = [10, 20, 30, 40, 500].map((ps, i) => pt(i + 1, { ps }));
const LINE = { width: 600, movingAverage: false, kind: "line" as const };

describe("均した折れ線", () => {
  it("各窓の平均を点にし、吹き出しに期間・有効件数・平均・最小・最大・中央値を出し、終点の試合を指す", () => {
    const m = buildChartModel(points, "ps", { ...LINE, windowSize: 3 });
    expect(m.dots).toHaveLength(5);
    expect(m.dots[4].tooltip).toBe("D1-3〜D1-5 / 3試合 / 平均 190.0 / 最小 30.0 / 最大 500.0 / 中央値 40.0");
    expect(m.dots[1].tooltip).toBe("D1-1〜D1-2 / 2試合 / 平均 15.0 / 最小 10.0 / 最大 20.0 / 中央値 15.0");
    expect([m.dots[4].path, m.dots[4].matchNumber, m.dots[4].result]).toEqual(["Day 1.md", 5, undefined]);
    expect(m.dots[4].y).toBeLessThan(m.dots[0].y); // 平均 190 は 平均 10 より上
    expect(m.movingAverage).toBeNull();
  });
  it("値のない窓は点を作らず、線をそこで切る", () => {
    const gap = [undefined, undefined, 10, undefined, undefined, undefined, 20].map((ps, i) => pt(i + 1, { ps }));
    const m = buildChartModel(gap, "ps", { ...LINE, windowSize: 2 });
    expect(m.dots.map((d) => d.matchNumber)).toEqual([3, 4, 7]);
    expect(m.segments.map((seg) => seg.length)).toEqual([2, 1]);
  });
  it("帯(最小〜最大)と中央値の y を持ち、縦軸に収まり、SVG に帯と中央値の印を描く", () => {
    const m = buildChartModel(points, "ps", { ...LINE, windowSize: 3 });
    expect(m.yAxis.min).toBeLessThanOrEqual(10);
    expect(m.yAxis.max).toBeGreaterThanOrEqual(500);
    expect(m.band).toHaveLength(1);
    expect(m.band![0]).toHaveLength(5);
    const top = CHART_LAYOUT.padT, bottom = CHART_LAYOUT.height - CHART_LAYOUT.padB;
    for (const b of m.band![0]) {
      expect(b.maxY).toBeLessThanOrEqual(b.minY); // 最大のほうが上
      expect(b.maxY).toBeGreaterThanOrEqual(top - 1e-9);
      expect(b.minY).toBeLessThanOrEqual(bottom + 1e-9);
    }
    const d = m.dots[4];
    expect(d.medianY).toBeGreaterThan(d.y); // 中央値 40 は平均 190 より下
    const svg = renderChartSvg(m);
    expect(svg).toMatch(/<polygon class="mm-window-band"[^>]*pointer-events="none"/);
    expect(svg.match(/<line class="mm-window-median"/g)).toHaveLength(5);
    expect(svg.indexOf("mm-window-band")).toBeLessThan(svg.indexOf('class="mm-line"')); // 帯は線の背後
  });
  it("均さない折れ線には帯も中央値もない", () => {
    const m = buildChartModel(points, "ps", LINE);
    expect(m.band ?? null).toBeNull();
    expect(renderChartSvg(m)).not.toContain("mm-window-band");
  });
  it("小さいほど良い指標(デス)は小さい平均ほど上に描く", () => {
    const deaths = [20, 20, 5, 5].map((d, i) => pt(i + 1, { d }));
    const m = buildChartModel(deaths, "d", { ...LINE, windowSize: 2 });
    expect(m.dots[3].y).toBeLessThan(m.dots[0].y); // 平均 5 は 平均 20 より上
  });
  it("highlight と履歴があっても試合ごとの印を付けず、均さない折れ線は従来どおり印を付ける", () => {
    const history = [...pastMatches((i) => ({ ps: i % 2 ? 110 : 90 })), ...points];
    const smooth = buildChartModel(points, "ps", { ...LINE, windowSize: 3, highlight: true, history });
    expect(smooth.dots.some((d) => d.outperform || d.underperform)).toBe(false);
    const raw = buildChartModel(points, "ps", { ...LINE, highlight: true, history });
    expect(raw.dots[4].outperform).toBe(true);
  });
  it("重ね合わせ: 指標ごとに最小〜最大で正規化した平均・帯・中央値を作り、吹き出しは実値、印は付けない", () => {
    const pts = points.map((p) => ({ ...p, values: { ...p.values, dmg_r: (p.values.ps ?? 0) / 2 } }));
    const history = [...pastMatches((i) => ({ ps: i % 2 ? 110 : 90, dmg_r: i % 2 ? 55 : 45 })), ...pts];
    const m = buildOverlayModel(pts, ["ps", "dmg_r"], { width: 600, kind: "line", windowSize: 3, highlight: true, history });
    const ps = m.bars.filter((b) => b.metric === "ps");
    expect(ps[4].tooltip).toContain("平均 190.0");
    expect(ps[4].tooltip).toContain("中央値 40.0");
    expect(m.bars.some((b) => b.outperform || b.underperform)).toBe(false);
    const top = CHART_LAYOUT.padT, bottom = CHART_LAYOUT.height - CHART_LAYOUT.padB;
    for (const b of m.bars) expect([b.range!.maxY >= top - 1e-9, b.range!.minY <= bottom + 1e-9]).toEqual([true, true]);
    const svg = renderOverlaySvg(m);
    expect(svg).toMatch(/<polygon class="mm-window-band" data-metric="ps"[^>]*pointer-events="none"/);
    expect(svg).toMatch(/<polygon class="mm-window-band" data-metric="dmg_r"/);
    expect(svg.match(/<line class="mm-window-median"/g)).toHaveLength(10);
    expect(svg).toMatch(/<line class="mm-window-median" data-metric="dmg_r"[^>]*stroke="var\(--color-orange\)"/); // どの指標の中央値か色で分かる
    expect(svg).not.toContain("mm-overlay-dot-ring");
  });
});
