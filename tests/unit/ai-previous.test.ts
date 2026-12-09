import { describe, expect, it } from "vitest";
import { currentDay } from "../../src/ai/copy";
import { previousMatch } from "../../src/ai/prompt";
import type { MatchPoint } from "../../src/graph/types";

const mp = (day: number, n: number): MatchPoint => ({ day, matchNumber: n, path: `Day ${day}.md`, label: `D${day}-${n}`, values: { custom: {} } });
const P = [mp(1, 1), mp(1, 2), mp(3, 1), mp(3, 2)];

describe("previousMatch", () => {
  it("同じ Day の1つ前の試合", () => expect(previousMatch(P, P[1])?.label).toBe("D1-1"));
  it("Day の最初の試合は前の Day の最後の試合", () => expect(previousMatch(P, P[2])?.label).toBe("D1-2"));
  it("最初の試合は null", () => expect(previousMatch(P, P[0])).toBeNull());
  it("Day が飛んでいても直前の試合", () => expect(previousMatch(P, P[3])?.label).toBe("D3-1"));
  it("一覧にない試合は null", () => expect(previousMatch(P, mp(9, 9))).toBeNull());
});

describe("currentDay", () => {
  it("最大の Day 番号", () => expect(currentDay(["Day 1.md", "Day 10.md", "Day 3.md"])).toBe(10));
  it("Day のノートがなければ null", () => expect(currentDay([])).toBeNull());
  it("Day 以外の名前は無視する", () => expect(currentDay(["メモ.md", "Day 2.md", "Day x.md"])).toBe(2));
});
