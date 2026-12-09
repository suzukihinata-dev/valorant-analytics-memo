import { describe, expect, it } from "vitest";
import { loadMatches, saveMatchSection } from "../../src/core/note";
import type { NoteStore } from "../../src/core/types";

function memoryStore(files: Record<string, string>, calls: string[] = []): NoteStore & { updates: ((s: string) => string)[] } {
  const updates: ((s: string) => string)[] = [];
  return {
    updates,
    listNotes: async (folder) => Object.keys(files).filter((p) => p.startsWith(folder)),
    read: async (p) => files[p],
    create: async (p, c) => { calls.push(`create ${p}`); files[p] = c; },
    process: async (p, fn) => { calls.push(`process ${p}`); updates.push(fn); files[p] = fn(files[p]); },
  };
}
const note = (a: string, b?: string) => `## 1戦目\n${a}\n` + (b ? `\n## 2戦目\n${b}\n` : "");

describe("loadMatches", () => {
  it("`Day N.md` のノートだけを対象にする", async () => {
    const store = memoryStore({ "試合メモ/Day 1.md": note("a"), "試合メモ/メモ.md": note("b"), "試合メモ/Day x.md": note("c") });
    const r = await loadMatches(store, "試合メモ/");
    expect(r.map((x) => x.path)).toEqual(["試合メモ/Day 1.md"]);
  });
  it("サブフォルダのノートも含める", async () => {
    const store = memoryStore({ "試合メモ/sub/Day 1.md": note("a") });
    expect(await loadMatches(store, "試合メモ/")).toHaveLength(1);
  });
  it("Day 番号の小さい順に並べる", async () => {
    const store = memoryStore({ "試合メモ/Day 10.md": note("a"), "試合メモ/Day 2.md": note("b") });
    expect((await loadMatches(store, "試合メモ/")).map((x) => x.day)).toEqual([2, 10]);
  });
  it("同じ Day の中はノート内で上にある順", async () => {
    const store = memoryStore({ "試合メモ/Day 1.md": "## 2戦目\nx\n\n## 1戦目\ny\n" });
    expect((await loadMatches(store, "試合メモ/")).map((x) => x.match.matchNumber)).toEqual([2, 1]);
  });
  it("試合のないノートは何も返さない", async () => {
    const store = memoryStore({ "試合メモ/Day 1.md": "記入日時: x\n" });
    expect(await loadMatches(store, "試合メモ/")).toEqual([]);
  });
});

describe("saveMatchSection", () => {
  const path = "試合メモ/Day 1.md";
  it("store.process を使って書き換える", async () => {
    const calls: string[] = [];
    const store = memoryStore({ [path]: note("a", "b") }, calls);
    await saveMatchSection(store, path, 2, "## 2戦目\nB\n");
    expect(calls).toEqual([`process ${path}`]);
  });
  it("N戦目のセクションだけを置き換える", async () => {
    const files = { [path]: note("a", "b") };
    await saveMatchSection(memoryStore(files), path, 2, "## 2戦目\nB\n");
    expect(files[path]).toBe(note("a", "B"));
  });
  it("ほかのセクションは変えない", async () => {
    const files = { [path]: note("a", "b") };
    await saveMatchSection(memoryStore(files), path, 1, "## 1戦目\nA\n");
    expect(files[path]).toContain("## 2戦目\nb\n");
    expect(files[path].startsWith("## 1戦目\nA\n")).toBe(true);
  });
  it("N戦目がなければ Error", async () => {
    const store = memoryStore({ [path]: note("a") });
    await expect(saveMatchSection(store, path, 5, "## 5戦目\nz\n")).rejects.toThrow(Error);
  });
  it("更新関数は純粋で、再実行しても結果が同じ", async () => {
    const files = { [path]: note("a", "b") };
    const store = memoryStore(files);
    await saveMatchSection(store, path, 2, "## 2戦目\nB\n");
    const fn = store.updates[0];
    expect(fn(note("a", "b"))).toBe(fn(note("a", "b")));
  });
});
