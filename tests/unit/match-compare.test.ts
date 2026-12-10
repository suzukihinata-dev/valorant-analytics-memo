import { describe, expect, it } from "vitest";
import { buildMatchCompare } from "../../src/view/card";
import type { MatchPoint } from "../../src/graph/types";
import type { ScoreboardValues } from "../../src/core/types";

const pt = (n: number, v: Partial<ScoreboardValues>): MatchPoint => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom: {}, ...v } });
const DAY = [pt(1, { ps: 100, k: 4, d: 2 }), pt(2, { ps: 200, k: 1, d: 1, unknown: ["trade_r"] }), pt(3, { ps: 300 })];
const row = (m: ReturnType<typeof buildMatchCompare>, id: string) => m.rows.find((r) => r.id === id)!;

describe("buildMatchCompare(T-0228)", () => {
  it.fails("指標の順が ps・kd・dmg_r・ability_r・trade_r・assist_r で、表示名がつく [T-0228]", () => {
    const m = buildMatchCompare(DAY, 2);
    expect(m.rows.map((r) => r.id)).toEqual(["ps", "kd", "dmg_r", "ability_r", "trade_r", "assist_r"]);
    expect(m.rows.map((r) => r.label)).toEqual(["PS", "K/D", "ダメージ/R", "補助系使用量/R", "トレード/R", "アシスト/R"]);
  });
  it.fails("value・dayAvg・diff を計算し、dayAvg は値のある試合だけの平均 [T-0228]", () => {
    const m = buildMatchCompare(DAY, 2);
    expect([row(m, "ps").value, row(m, "ps").dayAvg, row(m, "ps").diff]).toEqual([200, 200, 0]);
    expect([row(m, "kd").value, row(m, "kd").dayAvg]).toEqual([1, 1.5]); // K/D は 2試合(2 と 1)の平均。3試合目は値なし
    expect(row(buildMatchCompare(DAY, 3), "ps").diff).toBe(100);
  });
  it.fails("値のない指標は null で、unknown は不明のときだけ true(kd は k か d) [T-0228]", () => {
    const m = buildMatchCompare(DAY, 2);
    expect([row(m, "dmg_r").value, row(m, "dmg_r").dayAvg, row(m, "dmg_r").diff, row(m, "dmg_r").unknown]).toEqual([null, null, null, false]);
    expect(row(m, "trade_r").unknown).toBe(true);
    const kd = buildMatchCompare([pt(1, { ps: 1, unknown: ["k"] })], 1);
    expect(row(kd, "kd").unknown).toBe(true);
  });
  it.fails("radar に「Dayの平均」と「この試合」の2系列があり、各軸は Day の最大値が100% [T-0228]", () => {
    const m = buildMatchCompare([pt(1, { ps: 100 }), pt(2, { ps: 200 })], 2);
    expect(m.radar.series.map((s) => [s.key, s.label])).toEqual([["all", "Dayの平均"], ["match", "この試合"]]);
    expect(m.radar.series[0].values[0]).toBe(0.75);
    expect(m.radar.series[1].values[0]).toBe(1);
    expect(m.radar.axes[0]).toMatchObject({ id: "ps", max: 200 });
  });
  it.fails("該当する試合がなければ value はすべて null で、radar に「この試合」の系列がない [T-0228]", () => {
    const m = buildMatchCompare([pt(1, { ps: 100 })], 9);
    expect(m.rows.every((r) => r.value === null)).toBe(true);
    expect(m.radar.series.map((s) => s.key)).toEqual(["all"]);
  });
});
