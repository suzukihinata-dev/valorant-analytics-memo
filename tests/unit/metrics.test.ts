import { describe, expect, it } from "vitest";
import { allMetrics, defaultMetrics, metricValue } from "../../src/graph/aggregate";
import type { MatchPoint } from "../../src/graph/types";
import type { ScoreboardValues } from "../../src/core/types";

const pt = (v: Partial<ScoreboardValues>): MatchPoint => ({ day: 1, matchNumber: 1, path: "p", label: "D1-1", values: { custom: {}, ...v } });

describe("allMetrics", () => {
  it("F4-1 の数値項目と kd を持つ", () => {
    const ids = allMetrics([]).map((m) => m.id);
    for (const id of ["acs", "k", "d", "a", "econ", "fb", "plants", "defuses", "ps", "dmg_r", "kill_r", "death_r", "trade_r", "assist_r", "ability_r", "plant_r", "defuse_r", "kd"]) expect(ids).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("custom の指標は `custom.<名前>` の id", () => {
    const m = allMetrics(["ヘッドショット"]).find((x) => x.id === "custom.ヘッドショット");
    expect(m?.label).toBe("ヘッドショット");
  });
  it("表示名は日本語の表示名", () => {
    const label = (id: string) => allMetrics([]).find((m) => m.id === id)?.label;
    expect(label("acs")).toBe("ACS");
    expect(label("dmg_r")).toBe("ダメージ/R");
    expect(label("kd")).toBe("K/D");
  });
});

describe("defaultMetrics", () => {
  it("ACS・K/D・ダメージ/R・アビリティ/R の順", () => expect(defaultMetrics()).toEqual(["acs", "kd", "dmg_r", "ability_r"]));
});

describe("metricValue", () => {
  it("標準の数値項目の値を返す", () => expect(metricValue(pt({ acs: 57, dmg_r: 38.9 }), "dmg_r")).toBe(38.9));
  it("欠けていれば null", () => expect(metricValue(pt({}), "acs")).toBeNull());
  it("kd は自動計算(d=0 は k)", () => {
    expect(metricValue(pt({ k: 10, d: 5 }), "kd")).toBe(2);
    expect(metricValue(pt({ k: 7, d: 0 }), "kd")).toBe(7);
    expect(metricValue(pt({ d: 5 }), "kd")).toBeNull();
  });
  it("custom の値を返す", () => {
    expect(metricValue(pt({ custom: { x: 3 } }), "custom.x")).toBe(3);
    expect(metricValue(pt({}), "custom.x")).toBeNull();
  });
  it("未知の指標は null", () => expect(metricValue(pt({ acs: 1 }), "nope")).toBeNull());
});


describe("PS・trade の指標(T-0188)", () => {
  it.fails("defaultMetrics() が ps・kd・dmg_r・ability_r [T-0188]", () => {
    expect(defaultMetrics()).toEqual(["ps", "kd", "dmg_r", "ability_r"]);
  });
  it.fails("allMetrics に trade(表示名「トレード」)があり、ps の表示名は「PS」 [T-0188]", () => {
    const label = (id: string) => allMetrics([]).find((m) => m.id === id)?.label;
    expect(label("trade")).toBe("トレード");
    expect(label("ps")).toBe("PS");
  });
  it.fails("metricValue(trade) が値を返し、欠けていれば null [T-0188]", () => {
    expect(metricValue(pt({ trade: 2 }), "trade")).toBe(2);
    expect(metricValue(pt({}), "trade")).toBeNull();
  });
});
