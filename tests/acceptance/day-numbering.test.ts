// 受入テスト: F1 Day の自動採番(docs/requirements/match-memo-plugin.md)
import { describe, expect, it } from "vitest";
import { dayNoteName, newDayNoteContent, nextDayNumber } from "../../src/core/day";
import { commandDefinitions, currentDayPath, startNewDay } from "../../src/shell/commands";
import { defaultSettings } from "../../src/settings/settings";
import { memoryStore, NOW } from "./helpers";

describe("F1 Day の自動採番", () => {
  // Given: 保存先に Day 1 と Day 3 / When: 新しいDayを始める / Then: Day 4(欠番は埋めない)
  it("REQ-001 Day の自動採番", async () => {
    expect(nextDayNumber(["Day 1.md", "Day 3.md"])).toBe(4);
    const files: Record<string, string> = { "試合メモ/Day 1.md": "", "試合メモ/Day 3.md": "" };
    expect(await startNewDay(memoryStore(files), defaultSettings(), NOW)).toBe("試合メモ/Day 4.md");
  });
  it("REQ-002 ノート名と保存先", async () => {
    expect(dayNoteName(1)).toBe("Day 1.md");
    const files: Record<string, string> = {};
    expect(await startNewDay(memoryStore(files), defaultSettings(), NOW)).toBe("試合メモ/Day 1.md");
    expect(await startNewDay(memoryStore(files), { ...defaultSettings(), folder: "別/" }, NOW)).toBe("別/Day 1.md");
  });
  it("REQ-003 記入日時の記録", async () => {
    expect(newDayNoteContent(NOW).split("\n")[0]).toBe("記入日時: 2026-12-10 09:30");
    const files: Record<string, string> = {};
    const s = memoryStore(files);
    await startNewDay(s, defaultSettings(), new Date(2030, 0, 1));
    await startNewDay(s, defaultSettings(), new Date(2020, 0, 1));
    expect(Object.keys(files).sort()).toEqual(["試合メモ/Day 1.md", "試合メモ/Day 2.md"]); // 番号は日時と無関係
  });
  it("REQ-004 Day の切り替えは明示操作だけ", async () => {
    expect(commandDefinitions().map((c) => c.name)).toEqual(expect.arrayContaining(["新しいDayを始める", "今のDayに試合を足す"]));
    const files: Record<string, string> = { "試合メモ/Day 2.md": "" };
    expect(await currentDayPath(memoryStore(files), defaultSettings(), new Date(2031, 5, 1))).toBe("試合メモ/Day 2.md");
    expect(Object.keys(files)).toEqual(["試合メモ/Day 2.md"]);
  });
});
