import { expect, it } from "vitest";
import { buildTrendWindows } from "../../src/graph/trend-windows";
import type { MatchPoint } from "../../src/graph/types";

const points = [10, 20, 30, 40, 50].map((ps, i): MatchPoint => ({ day: 1, matchNumber: i + 1, path: "Day 1.md", label: `D1-${i + 1}`, values: { custom: {}, ps } }));

it("直近3試合の平均・最小・最大・中央値と有効件数を返す", () => {
  expect(buildTrendWindows(points, "ps", 3)[4]).toEqual({ end: points[4], count: 3, mean: 40, min: 30, max: 50, median: 40 });
});

it("欠損を除いて集計し、有効値がない窓は null を返す", () => {
  const missing = { ...points[1], values: { ...points[1].values, ps: undefined } };
  const result = buildTrendWindows([missing, points[0], missing, points[2]], "ps", 3);
  expect(result[0]).toMatchObject({ count: 0, mean: null, min: null, max: null, median: null });
  expect(result[3]).toMatchObject({ count: 2, mean: 20, min: 10, max: 30, median: 20 });
});

it("試合数が正の整数でなければ拒否する", () => {
  for (const count of [0, -1, 1.5, NaN, Infinity]) expect(() => buildTrendWindows(points, "ps", count)).toThrow();
});
