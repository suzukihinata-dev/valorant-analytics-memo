// @vitest-environment happy-dom
// 成績の判定: 各指標の「平均との差を標準偏差で数えた値(良い向きが正)」を足し引きした合計が +1 を超えればアウト、-1 を下回ればアンダー(T-0436)
import { describe, expect, it } from "vitest";
import { performanceOf, performanceScores } from "../../src/graph/stats";
import type { MatchPoint } from "../../src/graph/types";

const pt = (n: number, v: object): MatchPoint => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom: {}, ...v } as MatchPoint["values"] });
/** 母集団の標準偏差で、vals の中の x の z 値 */
const z = (vals: number[], x: number) => { const m = vals.reduce((a, b) => a + b, 0) / vals.length; const s = Math.sqrt(vals.reduce((a, v) => a + (v - m) ** 2, 0) / vals.length); return (x - m) / s; };

describe("performanceScores(標準偏差の足し引きの合計)", () => {
  const pts = [pt(1, { ps: 100, dmg_r: 100 }), pt(2, { ps: 200, dmg_r: 100 }), pt(3, { ps: 300, dmg_r: 200 }), pt(4, { ps: 400, dmg_r: 200 })];
  it("指標ごとの z 値を足した合計(値のない指標は 0 として足さない)", () => {
    const s = performanceScores(pts, ["ps", "dmg_r"]);
    expect(s.get(pts[3])).toBeCloseTo(z([100, 200, 300, 400], 400) + z([100, 100, 200, 200], 200), 6);
    expect(s.get(pts[0])).toBeCloseTo(z([100, 200, 300, 400], 100) + z([100, 100, 200, 200], 100), 6);
    const withGap = [pt(1, { ps: 100 }), pt(2, { ps: 300 }), pt(3, {})];
    const missing = performanceScores(withGap, ["ps", "dmg_r"]);
    expect(missing.get(withGap[2])).toBe(0); // ps も dmg_r も値がない試合は 0
    expect([...missing.values()].every((v) => Number.isFinite(v))).toBe(true);
  });
  it("デス数のように小さいほうが良い指標は、向きを逆にして足す", () => {
    const ds = [pt(1, { d: 5 }), pt(2, { d: 10 }), pt(3, { d: 15 })];
    const s = performanceScores(ds, ["d"]);
    expect(s.get(ds[0])).toBeGreaterThan(0);
    expect(s.get(ds[2])).toBeLessThan(0);
  });
  it("標準偏差が出せない(試合が1つ・全部同じ値)指標は 0", () => {
    const one = [pt(1, { ps: 100 })];
    expect(performanceScores(one, ["ps"]).get(one[0])).toBe(0);
    const same = [pt(1, { ps: 100 }), pt(2, { ps: 100 })];
    expect(performanceScores(same, ["ps"]).get(same[0])).toBe(0);
  });
});
describe("performanceOf(合計 +1 超でアウト、-1 未満でアンダー)", () => {
  it("1つの指標だけなら、これまでの「標準偏差1つ分以上」と同じ", () => {
    const pts = [100, 100, 100, 100, 500].map((ps, i) => pt(i + 1, { ps }));
    const m = performanceOf(pts, ["ps"]);
    expect(pts.map((p) => m.get(p))).toEqual(["even", "even", "even", "even", "out"]);
  });
  it("悪い指標が3つ、良い指標が1つの試合(合計が大きくマイナス)は、アンダーパフォーム(これまでは「平均的」だった)", () => {
    // 直近の試合の見かけ: PS・K/D・トレード/R が強く悪く、補助系使用量/R だけ強く良い
    const base = (i: number) => pt(i, { ps: 100 + (i % 2) * 10, dmg_r: 100 + (i % 2) * 2, ability_r: 0.8 + (i % 2) * 0.02, trade_r: 0.2 + (i % 2) * 0.01 });
    const pts = [...Array.from({ length: 9 }, (_, i) => base(i + 1)), pt(10, { ps: 60, dmg_r: 93, ability_r: 1.0, trade_r: 0.1 })];
    const m = performanceOf(pts, ["ps", "dmg_r", "ability_r", "trade_r"]);
    expect(performanceScores(pts, ["ps", "dmg_r", "ability_r", "trade_r"]).get(pts[9])).toBeLessThan(-1);
    expect(m.get(pts[9])).toBe("under");
  });
  it("小さな差でも、同じ向きに重なれば合計が ±1 を超える。逆向きで打ち消し合えば平均的", () => {
    const mk = (a: number, b: number) => [pt(1, { ps: 100, k: 10 }), pt(2, { ps: 100, k: 10 }), pt(3, { ps: 100, k: 10 }), pt(4, { ps: 100, k: 10 }), pt(5, { ps: a, k: b })];
    const both = mk(130, 13); // 両方が少し良い(各 約+1.3σ のうち、合計が 1 を超える)
    expect(performanceOf(both, ["ps", "k"]).get(both[4])).toBe("out");
    const cancel = [pt(1, { ps: 90, k: 11 }), pt(2, { ps: 110, k: 9 }), pt(3, { ps: 100, k: 10 }), pt(4, { ps: 100, k: 10 })];
    expect(performanceOf(cancel, ["ps", "k"]).get(cancel[0])).toBe("even"); // PS は悪い・K は良いが、合計は ±1 以内
  });
  it("ちょうど ±1 は平均的(「1を超えたら」)", () => {
    const pts = [pt(1, { ps: 0 }), pt(2, { ps: 2 })]; // 2試合: z は ±1
    const m = performanceOf(pts, ["ps"]);
    expect(performanceScores(pts, ["ps"]).get(pts[1])).toBeCloseTo(1, 9);
    expect(m.get(pts[1])).toBe("even");
    expect(m.get(pts[0])).toBe("even");
  });
  it("指標がない・試合がない場合は、全部平均的", () => {
    const pts = [pt(1, { ps: 1 }), pt(2, { ps: 5 })];
    expect([...performanceOf(pts, []).values()]).toEqual(["even", "even"]);
    expect(performanceOf([], ["ps"]).size).toBe(0);
  });
});

import { buildMatchCompare } from "../../src/view/card";
import { renderCard } from "../../src/shell/dom";
import { buildCardModel } from "../../src/view/card";
import { parseScoreboard } from "../../src/core/scoreboard";
describe("カードの印", () => {
  it("合計の点数を MatchCompare に持ち、バッジの吹き出しに出す。混ざった試合も合計でアンダーになる", () => {
    const day = Array.from({ length: 9 }, (_, i) => pt(i + 1, { ps: 100 + (i % 2) * 10, k: 10, d: 10, dmg_r: 100 + (i % 2) * 2, ability_r: 0.8 + (i % 2) * 0.02, trade_r: 0.2 + (i % 2) * 0.01, assist_r: 0.3 }));
    day.push(pt(10, { ps: 60, k: 5, d: 10, dmg_r: 93, ability_r: 1.0, trade_r: 0.1, assist_r: 0.3 }));
    // 成績はその試合より前の全履歴で判定する(T-0469)。同じ傾向の過去20試合を前に置く
    const past = Array.from({ length: 20 }, (_, i) => ({ ...pt(i + 1, { ps: 100 + (i % 2) * 10, k: 10, d: 10, dmg_r: 100 + (i % 2) * 2, ability_r: 0.8 + (i % 2) * 0.02, trade_r: 0.2 + (i % 2) * 0.01, assist_r: 0.3 }), day: 0, path: "past.md" }));
    const c = buildMatchCompare(day, 10, [], day[0].path, [...past, ...day]);
    expect(c.performance).toBe("under");
    expect(c.performanceScore).toBeLessThan(-1);
    const el = document.createElement("div");
    renderCard(el, buildCardModel(parseScoreboard("ps: 60")), () => {}, c);
    const badge = el.querySelector(".mm-perf-badge") as HTMLElement;
    expect(badge.className).toContain("mm-perf-under");
    expect(badge.title).toMatch(/合計 -\d+\.\d/);
    expect(badge.title).toContain("その試合より前の全試合");
  });
});
