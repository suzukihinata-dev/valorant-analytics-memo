import { expect, it } from "vitest";
import { buildTrendWindows } from "../../src/graph/trend-windows";
import type { MatchPoint } from "../../src/graph/types";

const points = [10, 20, 30, 40, 50].map((ps, i): MatchPoint => ({ day: 1, matchNumber: i + 1, path: "Day 1.md", label: `D1-${i + 1}`, values: { custom: {}, ps } }));

it("直近3試合の平均・最小・最大・中央値と有効件数を返す", () => {
  expect(buildTrendWindows(points, "ps", 3)[4]).toEqual({ end: points[4], count: 3, mean: 40, min: 30, max: 50, median: 40 });
});
