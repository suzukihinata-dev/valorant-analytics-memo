import { describe, expect, it } from "vitest";
import { computeDerived, normalizeDecimal } from "../../src/core/scoreboard";
import type { ScoreboardValues } from "../../src/core/types";

const v = (x: Partial<ScoreboardValues>): ScoreboardValues => ({ custom: {}, ...x });

describe("normalizeDecimal", () => {
  it("`38.9` は 38.9", () => expect(normalizeDecimal("38.9")).toBe(38.9));
  it("全角 `３８．９` は 38.9", () => expect(normalizeDecimal("３８．９")).toBe(38.9));
  it("「,」区切りと全角「，」区切りは 38.9", () => {
    expect(normalizeDecimal("38,9")).toBe(38.9);
    expect(normalizeDecimal("３８，９")).toBe(38.9);
  });
  it("空文字と空白だけは null", () => {
    expect(normalizeDecimal("")).toBeNull();
    expect(normalizeDecimal("  ")).toBeNull();
  });
  it("`abc` や `1.2.3` は null", () => {
    expect(normalizeDecimal("abc")).toBeNull();
    expect(normalizeDecimal("1.2.3")).toBeNull();
  });
});

describe("computeDerived", () => {
  it("rounds は score_ally + score_enemy", () => expect(computeDerived(v({ score_ally: 13, score_enemy: 2 })).rounds).toBe(15));
  it("rounds は合計 0 または score が欠けていれば null", () => {
    expect(computeDerived(v({ score_ally: 0, score_enemy: 0 })).rounds).toBeNull();
    expect(computeDerived(v({ score_ally: 5 })).rounds).toBeNull();
  });
  it("kd は k ÷ d を小数2桁に四捨五入", () => {
    expect(computeDerived(v({ k: 1, d: 8 })).kd).toBe(0.13);
    expect(computeDerived(v({ k: 2, d: 3 })).kd).toBe(0.67);
  });
  it("d = 0 のとき kd は k", () => expect(computeDerived(v({ k: 16, d: 0 })).kd).toBe(16));
  it("k が欠けていれば kd は null", () => expect(computeDerived(v({ d: 3 })).kd).toBeNull());
});
