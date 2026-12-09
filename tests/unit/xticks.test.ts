import { describe, expect, it } from "vitest";
import { CHART_LAYOUT, xTickLabels } from "../../src/graph/chart";
import type { MatchPoint } from "../../src/graph/types";

const pts = (n: number): MatchPoint[] =>
  Array.from({ length: n }, (_, i) => ({ day: Math.floor(i / 3) + 1, matchNumber: (i % 3) + 1, path: "p", label: `D${Math.floor(i / 3) + 1}-${(i % 3) + 1}`, values: { custom: {} } }));
const shown = (l: (string | null)[]) => l.map((x, i) => (x === null ? -1 : i)).filter((i) => i >= 0);
const gapPx = (n: number, width: number) => (width - CHART_LAYOUT.padL - CHART_LAYOUT.padR) / (n - 1);

describe("xTickLabels", () => {
  it("`D2-3` の形のラベル", () => {
    const l = xTickLabels(pts(6), 800);
    expect(l).toEqual(["D1-1", "D1-2", "D1-3", "D2-1", "D2-2", "D2-3"]);
  });
  it("間隔が 70px 未満になるときは間引く", () => {
    const l = xTickLabels(pts(20), 400);
    const idx = shown(l);
    expect(idx.length).toBeLessThan(20);
    for (let i = 1; i < idx.length; i++) expect((idx[i] - idx[i - 1]) * gapPx(20, 400)).toBeGreaterThanOrEqual(70);
  });
  it("最初と最後は必ず表示する", () => {
    const l = xTickLabels(pts(20), 400);
    expect(l[0]).toBe("D1-1");
    expect(l[19]).toBe("D7-2");
    expect(l).toHaveLength(20);
  });
  it("幅が 360px 未満のときは全部 null", () => {
    expect(xTickLabels(pts(5), 359).every((x) => x === null)).toBe(true);
    expect(xTickLabels(pts(5), 360)[0]).toBe("D1-1");
  });
  it("試合が1件でもラベルを返す", () => {
    expect(xTickLabels(pts(1), 600)).toEqual(["D1-1"]);
    expect(xTickLabels([], 600)).toEqual([]);
  });
});
