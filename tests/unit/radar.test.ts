import { describe, expect, it } from "vitest";
import { buildRadarModel, defaultRadar, renderRadarSvg } from "../../src/graph/radar";
import type { MatchPoint } from "../../src/graph/types";
import type { ScoreboardValues } from "../../src/core/types";

const pt = (n: number, v: Partial<ScoreboardValues>): MatchPoint => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom: {}, ...v } });
const P = [pt(1, { ps: 100, k: 2, d: 1 }), pt(2, { ps: 200, k: 1, d: 1 }), pt(3, { ps: 300 })];
const S = { metrics: ["ps", "kd", "dmg_r"], recent: 2, match: null as string | null };
const series = (m: ReturnType<typeof buildRadarModel>, key: string) => m.series.find((x) => x.key === key);

describe("defaultRadar(T-0215)", () => {
  it.fails("初期設定を返し、呼ぶたびに別のオブジェクト [T-0215]", () => {
    expect(defaultRadar()).toEqual({ metrics: ["ps", "kd", "dmg_r", "ability_r", "trade_r", "assist_r"], recent: 5, match: null });
    expect(defaultRadar()).not.toBe(defaultRadar());
  });
});

describe("buildRadarModel(T-0215)", () => {
  it.fails("軸が settings.metrics の順で、表示名と最大値を持つ [T-0215]", () => {
    const m = buildRadarModel(P, S);
    expect(m.axes.map((a) => [a.id, a.label, a.max])).toEqual([["ps", "PS", 300], ["kd", "K/D", 2], ["dmg_r", "ダメージ/R", 0]]);
  });
  it.fails("値のない軸の max は 0 で、その軸の系列の値は 0 [T-0215]", () => {
    const m = buildRadarModel(P, S);
    expect(series(m, "all")?.values[2]).toBe(0);
    expect(series(m, "recent")?.values[2]).toBe(0);
  });
  it.fails("all は値のある試合の平均 ÷ 最大値 [T-0215]", () => {
    const m = buildRadarModel(P, S);
    expect(series(m, "all")?.values[0]).toBeCloseTo(200 / 300, 5);
    expect(series(m, "all")?.values[1]).toBeCloseTo(0.75, 5); // K/D は 2 と 1 の平均 1.5(3試合目は値なし)÷ 最大 2
    expect(series(m, "all")?.label).toBe("全体の平均");
  });
  it.fails("recent は最後のN試合の平均 ÷ 最大値で、Nが試合数を超えれば全試合 [T-0215]", () => {
    expect(series(buildRadarModel(P, S), "recent")?.values[0]).toBeCloseTo(250 / 300, 5);
    expect(series(buildRadarModel(P, S), "recent")?.label).toBe("直近2試合の平均");
    expect(series(buildRadarModel(P, { ...S, recent: 99 }), "recent")?.values).toEqual(series(buildRadarModel(P, S), "all")?.values);
  });
  it.fails("recent の N が 0 や小数でも 1 以上の整数に丸める [T-0215]", () => {
    expect(series(buildRadarModel(P, { ...S, recent: 0 }), "recent")?.label).toBe("直近1試合の平均");
    expect(series(buildRadarModel(P, { ...S, recent: 1.9 }), "recent")?.label).toBe("直近1試合の平均");
  });
  it.fails("match は選んだ試合の値 ÷ 最大値で、当たる試合がなければ系列を作らない [T-0215]", () => {
    const m = buildRadarModel(P, { ...S, match: "p.md#2" });
    expect(series(m, "match")?.values).toEqual([200 / 300, 0.5, 0]);
    expect(series(m, "match")?.label).toBe("選んだ試合(D1-2)");
    expect(series(buildRadarModel(P, { ...S, match: "p.md#9" }), "match")).toBeUndefined();
    expect(series(buildRadarModel(P, S), "match")).toBeUndefined();
  });
  it.fails("値は 0〜1 に収まり、最大値の試合は 100% [T-0215]", () => {
    const m = buildRadarModel(P, { ...S, match: "p.md#3" });
    for (const s of m.series) for (const v of s.values) expect(v >= 0 && v <= 1).toBe(true);
    expect(series(m, "match")?.values[0]).toBe(1);
  });
  it.fails("custom 指標も軸にできる [T-0215]", () => {
    const m = buildRadarModel([pt(1, { custom: { ヘッドショット: 4 } })], { metrics: ["custom.ヘッドショット", "ps", "kd"], recent: 1, match: null }, ["ヘッドショット"]);
    expect(m.axes[0]).toMatchObject({ label: "ヘッドショット", max: 4 });
    expect(series(m, "all")?.values[0]).toBe(1);
  });
});

describe("renderRadarSvg(T-0215)", () => {
  it.fails("軸の数のラベルと目盛りの多角形、系列の polygon と data-values を描く [T-0215]", () => {
    const svg = renderRadarSvg(buildRadarModel(P, { ...S, recent: 1, match: "p.md#1" }));
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg.match(/class="mm-radar-label"/g)).toHaveLength(3);
    expect(svg.match(/class="mm-radar-grid"/g)).toHaveLength(4);
    expect(svg).toContain('class="mm-radar-all"');
    expect(svg).toContain('class="mm-radar-recent"');
    expect(svg).toContain('class="mm-radar-match"');
    expect(svg).toContain('data-values="0.6667,0.75,0"');
    expect(svg).toContain("PS");
  });
  it.fails("match の系列がなければ mm-radar-match を描かない [T-0215]", () => {
    expect(renderRadarSvg(buildRadarModel(P, S))).not.toContain("mm-radar-match");
  });
});
