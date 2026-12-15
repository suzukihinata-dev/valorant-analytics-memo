import { describe, expect, it } from "vitest";
import { CHART_LAYOUT, buildChartModel } from "../../src/graph/chart";
import type { MatchPoint } from "../../src/graph/types";
import type { ScoreboardValues } from "../../src/core/types";

const pt = (day: number, n: number, v: Partial<ScoreboardValues>): MatchPoint => ({ day, matchNumber: n, path: `Day ${day}.md`, label: `D${day}-${n}`, values: { custom: {}, ...v } });
const opt = { width: 600, movingAverage: false };
const seq = (vals: (number | undefined)[]) => vals.map((acs, i) => pt(1, i + 1, { acs }));

describe("buildChartModel", () => {
  it("値のある点を x 等間隔に置く", () => {
    const m = buildChartModel(seq([1, 2, 3]), "acs", opt);
    const plotW = 600 - CHART_LAYOUT.padL - CHART_LAYOUT.padR;
    expect(m.dots.map((d) => d.x)).toEqual([CHART_LAYOUT.padL, CHART_LAYOUT.padL + plotW / 2, CHART_LAYOUT.padL + plotW]);
  });
  it("値のない試合で線を切る(0 として描かない)", () => {
    const m = buildChartModel(seq([10, 20, undefined, 30, 40]), "acs", opt);
    expect(m.segments.map((s) => s.length)).toEqual([2, 2]);
    expect(m.dots).toHaveLength(4);
  });
  it("点に勝ち・負け・引き分けの result を持たせる", () => {
    const m = buildChartModel([pt(1, 1, { acs: 1, result: "VICTORY" }), pt(1, 2, { acs: 2, result: "DEFEAT" }), pt(1, 3, { acs: 3, result: "DRAW" })], "acs", opt);
    expect(m.dots.map((d) => d.result)).toEqual(["VICTORY", "DEFEAT", "DRAW"]);
  });
  it("tooltip は `Day2 3戦目 / セージ / VICTORY 13-2 / PS 57` の形", () => {
    const m = buildChartModel([pt(2, 3, { ps: 57, agent: "セージ", result: "VICTORY", score_ally: 13, score_enemy: 2 })], "ps", opt);
    expect(m.dots[0].tooltip).toBe("Day2 3戦目 / セージ / VICTORY 13-2 / PS 57");
    expect(m.dots[0]).toMatchObject({ path: "Day 2.md", matchNumber: 3, label: "D2-3" });
  });
  it("平均線の y とラベル `平均 値`", () => {
    const m = buildChartModel(seq([100, 200]), "acs", opt);
    expect(m.average?.label).toBe("平均 150.0");
    const mid = m.yAxis.ticks[1].y;
    expect(m.average?.y).toBeCloseTo(mid, 5);
  });
  it("movingAverage が true で5試合そろうと直近5試合の移動平均を持つ", () => {
    const m = buildChartModel(seq([10, 20, 30, 40, 50, 60]), "acs", { width: 600, movingAverage: true });
    expect(m.movingAverage).toHaveLength(2);
  });
  it("5試合そろうまで移動平均は null", () => {
    expect(buildChartModel(seq([1, 2, 3, 4]), "acs", { width: 600, movingAverage: true }).movingAverage).toBeNull();
    expect(buildChartModel(seq([1, 2, 3, 4, 5, 6]), "acs", opt).movingAverage).toBeNull();
  });
  it("値が1つもなければ empty が true", () => {
    const m = buildChartModel(seq([undefined, undefined]), "acs", opt);
    expect(m.empty).toBe(true);
    expect(m.dots).toEqual([]);
    expect(m.average).toBeNull();
    expect(buildChartModel(seq([1]), "acs", opt).empty).toBe(false);
  });
  it("試合が1件なら点を横軸の中央に置き、線を引かない", () => {
    const m = buildChartModel(seq([5]), "acs", opt);
    const plotW = 600 - CHART_LAYOUT.padL - CHART_LAYOUT.padR;
    expect(m.dots[0].x).toBe(CHART_LAYOUT.padL + plotW / 2);
    expect(m.segments.every((s) => s.length < 2)).toBe(true);
  });
  it("高さは 200px", () => {
    const m = buildChartModel(seq([1, 2]), "acs", opt);
    expect(m.height).toBe(200);
    expect(m.width).toBe(600);
    for (const d of m.dots) expect(d.y).toBeGreaterThanOrEqual(CHART_LAYOUT.padT);
  });
});

describe("buildChartModel の吹き出しの PS(T-0188)", () => {
  const tip = (v: Partial<ScoreboardValues>) => buildChartModel([pt(2, 3, { agent: "セージ", result: "VICTORY", score_ally: 13, score_enemy: 2, ...v })], "ps", opt).dots[0].tooltip;
  it("ps があれば PS を出し、両方あれば PS だけ", () => {
    expect(tip({ ps: 57 })).toBe("Day2 3戦目 / セージ / VICTORY 13-2 / PS 57");
    expect(tip({ ps: 57, acs: 40 })).toBe("Day2 3戦目 / セージ / VICTORY 13-2 / PS 57");
  });
  it("ps がなければ指標は出さない(ACS は今の Valorant に表示がないので出さない)", () => {
    const m = buildChartModel([pt(2, 3, { agent: "セージ", result: "VICTORY", score_ally: 13, score_enemy: 2, acs: 40 })], "acs", opt);
    expect(m.dots[0].tooltip).toBe("Day2 3戦目 / セージ / VICTORY 13-2");
  });
});

describe("buildChartModel の棒グラフ(T-0215)", () => {
  it("小さいほど良い指標の棒は小さい値ほど高く表示する", () => {
    const points = [2, 10].map((d, i) => ({ day: 1, matchNumber: i + 1, path: "Day.md", label: `D1-${i + 1}`, values: { custom: {}, d } }));
    const model = buildChartModel(points, "d", { width: 600, movingAverage: false, kind: "bar", windowSize: 1 });
    expect(model.bars[0].y).toBeLessThan(model.bars[1].y);
  });
  const bar = (vals: (number | undefined)[], extra: Partial<{ movingAverage: boolean }> = {}) =>
    buildChartModel(vals.map((ps, i) => pt(1, i + 1, { ps })), "ps", { width: 600, movingAverage: false, ...extra, kind: "bar" });
  it("kind: bar で値のある試合の数だけ bars を作り、値のない試合には作らない", () => {
    const m = bar([10, undefined, 30]);
    expect(m.bars.map((b) => b.matchNumber)).toEqual([1, 3]);
  });
  it("棒のモデルは segments・dots が空で、movingAverage は null、kind は bar", () => {
    const m = bar([1, 2, 3, 4, 5, 6], { movingAverage: true });
    expect([m.kind, m.segments, m.dots, m.movingAverage]).toEqual(["bar", [], [], null]);
  });
  it("縦軸の下端は0(値がすべて0以上のとき)で、負の値があれば下端が負になる", () => {
    expect(bar([10, 30]).yAxis.min).toBe(0);
    expect(bar([-10, 30]).yAxis.min).toBeLessThan(0);
  });
  it("棒の height は値に比例し、値が大きい棒の y が小さい", () => {
    const [a, b] = bar([10, 30]).bars;
    expect(b.height / a.height).toBeCloseTo(3, 1);
    expect(b.y).toBeLessThan(a.y);
    expect(a.y + a.height).toBeCloseTo(b.y + b.height, 5); // 0 の線がそろう
  });
  it("値が1つだけでも棒を1本描き、x は中央に寄る", () => {
    const m = bar([5]);
    expect(m.bars).toHaveLength(1);
    expect(m.bars[0].x + m.bars[0].width / 2).toBeCloseTo(m.width / 2 + (CHART_LAYOUT.padL - CHART_LAYOUT.padR) / 2, 0);
  });
  it("値が1つもなければ bars は空で empty が true", () => {
    const m = bar([undefined, undefined]);
    expect(m.bars).toEqual([]);
    expect(m.empty).toBe(true);
    expect(m.kind).toBe("bar");
  });
});
