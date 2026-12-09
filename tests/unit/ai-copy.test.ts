import { describe, expect, it } from "vitest";
import { copyDayForAi } from "../../src/ai/copy";
import type { NoteStore } from "../../src/core/types";

const sec = (n: number, brief: string, ana: string, sb: string) => `## ${n}戦目\n### ブリーフィング\n${brief}\n### 分析\n${ana}\n\n\`\`\`scoreboard\n${sb}\n\`\`\`\n`;
const FILES: Record<string, string> = {
  "試合メモ/Day 1.md": sec(1, "d1b1", "d1a1", "acs: 1"),
  "試合メモ/Day 2.md": sec(1, "d2b1", "d2a1", "acs: 2") + "\n" + sec(2, "d2b2", "d2a2", "acs: 3"),
};
const store: NoteStore = { listNotes: async (f) => Object.keys(FILES).filter((p) => p.startsWith(f)), read: async (p) => FILES[p], create: async () => {}, process: async () => {} };
const clip = () => { const calls: string[] = []; return { calls, writeText: async (t: string) => { calls.push(t); } }; };

describe("copyDayForAi", () => {
  it("指定した Day の全試合を、依頼文つきでクリップボードにコピーする", async () => {
    const c = clip();
    await copyDayForAi(store, "試合メモ/", 2, "依頼文です", c);
    const t = c.calls[0];
    expect(t.startsWith("依頼文です")).toBe(true);
    for (const w of ["d2b1", "d2b2", "acs: 2", "acs: 3"]) expect(t).toContain(w);
    expect(t).not.toContain("d1b1\n### 分析\nd1a1".replace("d1b1\n### 分析\n", "")); // Day 1 の本文は今回の試合としては出ない
  });
  it("1回の呼び出しでコピーする", async () => {
    const c = clip();
    await copyDayForAi(store, "試合メモ/", 2, "x", c);
    expect(c.calls).toHaveLength(1);
  });
  it("コピーした文章を返す", async () => {
    const c = clip();
    expect(await copyDayForAi(store, "試合メモ/", 1, "x", c)).toBe(c.calls[0]);
  });
  it("Day が見つからなければ Error(コピーしない)", async () => {
    const c = clip();
    await expect(copyDayForAi(store, "試合メモ/", 9, "x", c)).rejects.toThrow(Error);
    expect(c.calls).toEqual([]);
  });
  it("前の試合は Day をまたいで探す", async () => {
    const c = clip();
    await copyDayForAi(store, "試合メモ/", 2, "x", c);
    // Day 2 の1戦目の「前の試合」は Day 1 の1戦目
    expect(c.calls[0]).toContain("## 前の試合");
    expect(c.calls[0]).toContain("d1a1");
  });
});
