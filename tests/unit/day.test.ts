import { describe, expect, it } from "vitest";
import { dayNoteName, newDayNoteContent, nextDayNumber, parseDayNumber } from "../../src/core/day";

describe("parseDayNumber", () => {
  it("`Day 12.md` から 12 を返す", () => expect(parseDayNumber("Day 12.md")).toBe(12));
  it("`Day 1.md` から 1 を返す", () => expect(parseDayNumber("Day 1.md")).toBe(1));
  it("フォルダつきのパスは最後の要素で判定する", () => expect(parseDayNumber("試合メモ/Day 5.md")).toBe(5));
  it("`Day 0.md` は null", () => expect(parseDayNumber("Day 0.md")).toBeNull());
  it("小文字 `day 1.md` は null", () => expect(parseDayNumber("day 1.md")).toBeNull());
  it("拡張子が違うものは null", () => {
    expect(parseDayNumber("Day 1.txt")).toBeNull();
    expect(parseDayNumber("Day 1.md.bak")).toBeNull();
  });
  it("数字以外は null", () => {
    expect(parseDayNumber("Day x.md")).toBeNull();
    expect(parseDayNumber("Day.md")).toBeNull();
  });
});

describe("dayNoteName", () => {
  it("1 は `Day 1.md`", () => expect(dayNoteName(1)).toBe("Day 1.md"));
  it("12 は `Day 12.md`", () => expect(dayNoteName(12)).toBe("Day 12.md"));
  it("0・負の数・小数は RangeError", () => {
    expect(() => dayNoteName(0)).toThrow(RangeError);
    expect(() => dayNoteName(-1)).toThrow(RangeError);
    expect(() => dayNoteName(1.5)).toThrow(RangeError);
  });
});
