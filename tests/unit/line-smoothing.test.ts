// 折れ線の均し(T-0480)。詳細設計: docs/design/detail/trend-aggregation.md「折れ線の均し」
import { describe, expect, it } from "vitest";
import { buildChartModel } from "../../src/graph/chart";
import type { MatchPoint } from "../../src/graph/types";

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
});
