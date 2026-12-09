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

describe("nextDayNumber", () => {
  it("空の一覧は 1", () => expect(nextDayNumber([])).toBe(1));
  it("`Day 1.md`・`Day 2.md` なら 3", () => expect(nextDayNumber(["Day 1.md", "Day 2.md"])).toBe(3));
  it("欠番があっても最大番号 + 1", () => expect(nextDayNumber(["Day 1.md", "Day 3.md"])).toBe(4));
  it("Day と関係のない名前は無視する", () => expect(nextDayNumber(["メモ.md", "Day 2.md", "Day x.md"])).toBe(3));
  it("順不同でも最大番号で決める", () => expect(nextDayNumber(["Day 10.md", "Day 2.md", "Day 7.md"])).toBe(11));
});

describe("newDayNoteContent", () => {
  const text = newDayNoteContent(new Date(2026, 11, 9, 21, 5));
  it("先頭行は `記入日時: YYYY-MM-DD HH:mm`", () => expect(text.split("\n")[0]).toBe("記入日時: 2026-12-09 21:05"));
  it("月・日・時・分は 0 埋めの2桁", () => expect(newDayNoteContent(new Date(2026, 0, 2, 3, 4)).split("\n")[0]).toBe("記入日時: 2026-01-02 03:04"));
  it("先頭行以外に Day 番号を含めない", () => expect(text.split("\n").slice(1).join("")).not.toMatch(/\d/));
  it("末尾は改行で終わる", () => expect(text.endsWith("\n")).toBe(true));
});
