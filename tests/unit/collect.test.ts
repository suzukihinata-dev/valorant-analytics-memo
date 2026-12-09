import { describe, expect, it } from "vitest";
import { collectPoints } from "../../src/graph/aggregate";
import type { NoteStore } from "../../src/core/types";

const note = (...blocks: (string | null)[]) => blocks.map((b, i) => `## ${i + 1}戦目\n` + (b === null ? "文章だけ\n" : "```scoreboard\n" + b + "\n```\n")).join("\n");
const storeOf = (files: Record<string, string>): NoteStore => ({
  listNotes: async (f) => Object.keys(files).filter((p) => p.startsWith(f)),
  read: async (p) => files[p], create: async () => {}, process: async () => {},
});

describe("collectPoints", () => {
  it("Day N.md のノートの試合を MatchPoint にする", async () => {
    const [p] = await collectPoints(storeOf({ "試合メモ/Day 1.md": note("result: VICTORY\nacs: 57") }), "試合メモ/");
    expect(p).toMatchObject({ day: 1, matchNumber: 1, path: "試合メモ/Day 1.md" });
    expect(p.values.acs).toBe(57);
    expect(p.values.result).toBe("VICTORY");
  });
  it("サブフォルダも含める", async () => {
    const r = await collectPoints(storeOf({ "試合メモ/sub/Day 3.md": note("acs: 1") }), "試合メモ/");
    expect(r.map((x) => x.day)).toEqual([3]);
  });
  it("Day 番号順・ノート内の上からの順", async () => {
    const r = await collectPoints(storeOf({ "試合メモ/Day 2.md": note("acs: 1", "acs: 2"), "試合メモ/Day 1.md": note("acs: 3") }), "試合メモ/");
    expect(r.map((x) => x.label)).toEqual(["D1-1", "D2-1", "D2-2"]);
  });
  it("label は `D2-3` の形", async () => {
    const r = await collectPoints(storeOf({ "試合メモ/Day 2.md": note(null, null, "acs: 1") }), "試合メモ/");
    expect(r[0].label).toBe("D2-3");
  });
  it("必須が欠けた試合も含める", async () => {
    const r = await collectPoints(storeOf({ "試合メモ/Day 1.md": note("result: VICTORY") }), "試合メモ/");
    expect(r).toHaveLength(1);
    expect(r[0].values.acs).toBeUndefined();
  });
  it("scoreboard のない試合は含めない", async () => {
    const r = await collectPoints(storeOf({ "試合メモ/Day 1.md": note(null, "acs: 5") }), "試合メモ/");
    expect(r.map((x) => x.label)).toEqual(["D1-2"]);
  });
});
