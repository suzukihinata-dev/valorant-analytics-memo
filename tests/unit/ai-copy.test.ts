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

describe("copyDayForAi の新しい構成(T-0227)", () => {
  const M = (n: number, sb: string, refl: string) => `## ${n}戦目\n### 試合結果\n\`\`\`scoreboard\n${sb}\n\`\`\`\n\n### 振り返り\n${refl}\n`;
  const day = (b: string, refl: string, a: string, sb = "ps: 1") => `記入日時: x\n\n## ブリーフィング\n${b}\n\n${M(1, sb, refl)}\n## 分析\n${a}\n`;
  const mk = (files: Record<string, string>): NoteStore => ({ listNotes: async (f) => Object.keys(files).filter((p) => p.startsWith(f)), read: async (p) => files[p], create: async () => {}, process: async () => {} });
  it.fails("新形式の Day を、前の Day の分析つきで1回でコピーし、まとめた文章を返す [T-0227]", async () => {
    const c = clip();
    const files = { "試合メモ/Day 1.md": day("b1", "r1", "a1"), "試合メモ/Day 2.md": day("b2", "r2", "a2", "ps: 2") };
    const text = await copyDayForAi(mk(files), "試合メモ/", 2, "依頼", c);
    expect(c.calls).toEqual([text]);
    expect(text.indexOf("a1")).toBeLessThan(text.indexOf("b2"));
    expect(text.indexOf("b2")).toBeLessThan(text.indexOf("ps: 2"));
    expect(text.indexOf("r2")).toBeLessThan(text.lastIndexOf("a2"));
    expect(text).not.toContain("b1");
    expect(text).not.toContain("r1");
  });
  it.fails("1つ前の Day は番号が小さい最大の Day(欠番があってもよい)で、最初の Day は前の分析なし [T-0227]", async () => {
    const files = { "試合メモ/Day 1.md": day("b1", "r1", "a1"), "試合メモ/Day 3.md": day("b3", "r3", "a3"), "試合メモ/Day 5.md": day("b5", "r5", "a5") };
    const t5 = await copyDayForAi(mk(files), "試合メモ/", 5, "x", clip());
    expect(t5).toContain("前のDayの分析\na3");
    expect(t5).not.toContain("a1");
    const t1 = await copyDayForAi(mk(files), "試合メモ/", 1, "x", clip());
    expect(t1).not.toContain("前のDayの分析");
  });
  it("旧形式の Day も、ブリーフィング・分析・対戦結果を含めてコピーする(今の動作を保つ。作り直したあとも満たす)", async () => {
    const t = await copyDayForAi(store, "試合メモ/", 2, "x", clip());
    for (const w of ["d2b1", "d2a2", "acs: 2", "acs: 3", "d1a1"]) expect(t).toContain(w);
  });
  it("Day が見つからなければ Error(コピーしない。今の動作を保つ)", async () => {
    const c = clip();
    await expect(copyDayForAi(store, "試合メモ/", 9, "x", c)).rejects.toThrow("Day 9 が見つかりません");
    expect(c.calls).toHaveLength(0);
  });
});
