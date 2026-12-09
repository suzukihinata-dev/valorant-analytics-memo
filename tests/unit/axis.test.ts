import { describe, expect, it } from "vitest";
import { computeAxis } from "../../src/graph/chart";

describe("computeAxis", () => {
  it("最小・最大に幅の 10% を上下に足す", () => {
    const a = computeAxis([100, 200]);
    expect(a.min).toBe(90);
    expect(a.max).toBe(210);
  });
  it("下端は 0 より下にしない", () => {
    expect(computeAxis([0, 10]).min).toBe(0);
    expect(computeAxis([2, 100]).min).toBe(0);
    expect(computeAxis([0, 10]).max).toBe(11);
  });
  it("全部同じ値のときはその値の ±1", () => {
    expect(computeAxis([5, 5, 5])).toMatchObject({ min: 4, max: 6 });
    expect(computeAxis([0])).toMatchObject({ min: 0, max: 1 });
  });
  it("ticks は下端・中央・上端の3本", () => {
    const a = computeAxis([100, 200]);
    expect(a.ticks).toEqual([90, 150, 210]);
  });
  it("値が空のとき既定の範囲を返す", () => {
    expect(computeAxis([])).toEqual({ min: 0, max: 1, ticks: [0, 0.5, 1] });
  });
});
