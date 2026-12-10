// 試合カードの比較(アウトパフォーム・レーダー)の基準を、Day ではなく直近10試合にする(T-0373)
import { describe, expect, it } from "vitest";
import { buildMatchCompare, recentMatches, RECENT_COMPARE_SIZE } from "../../src/view/card";
import type { MatchPoint } from "../../src/graph/types";

const pt = (day: number, n: number, ps: number): MatchPoint => ({ day, matchNumber: n, path: `試合メモ/Day ${day}.md`, label: `D${day}-${n}`, values: { custom: {}, ps, k: 5, d: 5, a: 1 } });
// Day 1 に5試合、Day 2 に8試合、Day 3 に2試合(通し番号 1〜15)
const all: MatchPoint[] = [
  ...[1, 2, 3, 4, 5].map((n) => pt(1, n, 100)),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => pt(2, n, 100)),
  ...[1, 2].map((n) => pt(3, n, 100)),
];

describe("recentMatches(その試合までの直近の試合)", () => {
  it("比較の基準は10試合", () => {
    expect(RECENT_COMPARE_SIZE).toBe(10);
  });
  it("その試合を含む、直近10試合(Day をまたぐ)", () => {
    const w = recentMatches(all, "試合メモ/Day 3.md", 2);
    expect(w).toHaveLength(10);
    expect(w.map((p) => p.label)).toEqual(["D2-1", "D2-2", "D2-3", "D2-4", "D2-5", "D2-6", "D2-7", "D2-8", "D3-1", "D3-2"].slice(0, 10));
    expect(w.at(-1)?.label).toBe("D3-2");
  });
  it("その試合より後の試合は含めない(過去の試合のカードは、その時点の直近10試合)", () => {
    const w = recentMatches(all, "試合メモ/Day 2.md", 3);
    expect(w.at(-1)?.label).toBe("D2-3");
    expect(w.map((p) => p.label)).toEqual(["D1-1", "D1-2", "D1-3", "D1-4", "D1-5", "D2-1", "D2-2", "D2-3"]); // 8試合しかなければ、ある分だけ
  });
  it("Day が違っても同じ試合番号を取り違えない。見つからなければ空", () => {
    expect(recentMatches(all, "試合メモ/Day 1.md", 1).map((p) => p.label)).toEqual(["D1-1"]);
    expect(recentMatches(all, "試合メモ/Day 9.md", 1)).toEqual([]);
  });
  it("サイズを指定できる", () => {
    expect(recentMatches(all, "試合メモ/Day 3.md", 2, 3).map((p) => p.label)).toEqual(["D2-8", "D3-1", "D3-2"]);
  });
});
describe("buildMatchCompare(直近10試合)", () => {
  it("path を渡すと、同じ試合番号の別の Day と取り違えない", () => {
    const m = buildMatchCompare(all, 1, [], "試合メモ/Day 3.md");
    expect(m.rows.find((r) => r.id === "ps")?.value).toBe(100);
    const mixed = [pt(1, 1, 10), pt(2, 1, 300), pt(2, 2, 300)];
    expect(buildMatchCompare(mixed, 1, [], "試合メモ/Day 2.md").rows.find((r) => r.id === "ps")?.value).toBe(300);
    expect(buildMatchCompare(mixed, 1, [], "試合メモ/Day 1.md").rows.find((r) => r.id === "ps")?.value).toBe(10);
  });
  it("平均・アウトパフォームの判定は、渡した直近10試合だけで決まる", () => {
    const old = Array.from({ length: 6 }, (_, i) => pt(1, i + 1, 1000)); // 昔の高い試合は、直近10試合に入れなければ影響しない
    const recent = [...Array.from({ length: 9 }, (_, i) => pt(2, i + 1, 100)), pt(2, 10, 400)];
    const m = buildMatchCompare(recentMatches([...old, ...recent], "試合メモ/Day 2.md", 10), 10, [], "試合メモ/Day 2.md");
    expect(m.performance).toBe("out");
    expect(m.rows.find((r) => r.id === "ps")?.dayAvg).toBe(130); // (100×9+400)/10
  });
  it("レーダーの系列のラベルは「直近10試合の平均」と「この試合」", () => {
    const m = buildMatchCompare(all, 2, [], "試合メモ/Day 3.md");
    expect(m.radar.series.map((s) => [s.key, s.label])).toEqual([["all", "直近10試合の平均"], ["match", "この試合"]]);
  });
});
