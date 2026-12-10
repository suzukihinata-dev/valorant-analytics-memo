import { describe, expect, it } from "vitest";
import { computeSummary } from "../../src/graph/summary";
import type { MatchPoint } from "../../src/graph/types";
import type { ScoreboardValues } from "../../src/core/types";

const pt = (n: number, v: Partial<ScoreboardValues>): MatchPoint => ({ day: 1, matchNumber: n, path: "p", label: `D1-${n}`, values: { custom: {}, ...v } });
const wins = (n: number, acs: number) => Array.from({ length: n }, (_, i) => pt(i + 1, { result: "VICTORY", acs, k: 10, d: 5 }));

describe("computeSummary", () => {
  it("試合数、勝ち・負け・引き分けの数", () => {
    const s = computeSummary([pt(1, { result: "VICTORY" }), pt(2, { result: "DEFEAT" }), pt(3, { result: "DEFEAT" }), pt(4, { result: "DRAW" })]);
    expect([s.count, s.wins, s.losses, s.draws]).toEqual([4, 1, 2, 1]);
  });
  it("勝率は W ÷ (W + L) を整数 %(引き分けを含めない)", () => {
    expect(computeSummary([pt(1, { result: "VICTORY" }), pt(2, { result: "DEFEAT" }), pt(3, { result: "DRAW" })]).winRate).toBe(50);
    expect(computeSummary([pt(1, { result: "VICTORY" }), pt(2, { result: "VICTORY" }), pt(3, { result: "DEFEAT" })]).winRate).toBe(67);
  });
  it("W + L = 0 のとき winRate は null", () => {
    expect(computeSummary([pt(1, { result: "DRAW" })]).winRate).toBeNull();
    expect(computeSummary([pt(1, {})]).winRate).toBeNull();
  });
  it("平均 ACS は値のある試合だけで平均", () => {
    expect(computeSummary([pt(1, { acs: 100 }), pt(2, {}), pt(3, { acs: 200 })]).avgAcs).toBe(150);
  });
  it("平均 K/D は各試合の K/D の平均", () => {
    expect(computeSummary([pt(1, { k: 10, d: 5 }), pt(2, { k: 6, d: 3 }), pt(3, { k: 1 })]).avgKd).toBe(2);
    expect(computeSummary([pt(1, { k: 3, d: 2 }), pt(2, { k: 1, d: 3 })]).avgKd).toBeCloseTo((1.5 + 0.33) / 2, 5);
  });
  it("6試合以上のとき直近5試合の平均との差を持つ", () => {
    const pts = [...wins(5, 100), pt(6, { result: "VICTORY", acs: 220, k: 10, d: 5 })];
    // 全体の平均 120、直近5試合(2〜6)の平均 124 → 差 +4
    const s = computeSummary(pts);
    expect(s.recentDiff?.acs).toBeCloseTo(4, 5);
    expect(s.recentDiff?.kd).toBeCloseTo(0, 5);
  });
  it("5試合以下のとき recentDiff は null", () => expect(computeSummary(wins(5, 100)).recentDiff).toBeNull());
  it("試合が 0 件でも落ちない", () => {
    expect(computeSummary([])).toEqual({ count: 0, wins: 0, losses: 0, draws: 0, winRate: null, avgPs: null, avgAcs: null, avgKd: null, recentDiff: null });
  });
});

describe("computeSummary の PS(T-0188)", () => {
  const withPs = (vals: (number | undefined)[]) => vals.map((ps, i) => pt(i + 1, { ps }));
  it.fails("avgPs は値のある試合だけの平均 [T-0188]", () => {
    expect(computeSummary(withPs([100, undefined, 200])).avgPs).toBe(150);
  });
  it.fails("6試合以上で recentDiff.ps は直近5試合の平均と全体の平均の差、5試合以下は recentDiff が null [T-0188]", () => {
    const s = computeSummary(withPs([100, 100, 100, 100, 100, 160]));
    expect(s.recentDiff?.ps).toBeCloseTo(10, 5); // 全体 110、直近5試合(2〜6)の平均 120
    expect(computeSummary(withPs([1, 2, 3, 4, 5])).recentDiff).toBeNull();
  });
  it("ps が1つもなければ avgPs は null", () => {
    expect(computeSummary(withPs([undefined, undefined])).avgPs).toBeNull();
  });
});
