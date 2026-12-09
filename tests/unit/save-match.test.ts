import { describe, expect, it } from "vitest";
import { saveMatch } from "../../src/shell/commands";
import { defaultSettings } from "../../src/settings/settings";
import { buildMatchMarkdown } from "../../src/wizard/flow";
import type { NoteStore } from "../../src/core/types";
import type { WizardState } from "../../src/wizard/types";

const PATH = "試合メモ/Day 1.md";
const st = (n: number, acs = "57", over: Partial<WizardState> = {}): WizardState => ({
  step: "confirm", matchNumber: n, fields: { focus: [`詰める${n}`] },
  scoreboard: { result: "VICTORY", score_ally: "13", score_enemy: "2", agent: "セージ", acs, k: "1", d: "8", a: "7" }, ...over,
});
const store = (files: Record<string, string>): NoteStore => ({
  listNotes: async () => Object.keys(files), read: async (p) => files[p], create: async () => {},
  process: async (p, fn) => { files[p] = fn(files[p]); },
});
const S = defaultSettings();

describe("saveMatch", () => {
  it("append は末尾に N戦目のセクションを足す(前のセクションとの間に空行)", async () => {
    const files = { [PATH]: "記入日時: x\n" };
    await saveMatch(store(files), PATH, st(1), S, "append");
    await saveMatch(store(files), PATH, st(2), S, "append");
    expect(files[PATH]).toContain("```\n\n## 2戦目\n");
    expect(files[PATH].startsWith("記入日時: x\n\n## 1戦目")).toBe(true);
  });
  it("append は buildMatchMarkdown(設定のテンプレート)の内容を書く", async () => {
    const files = { [PATH]: "記入日時: x\n" };
    await saveMatch(store(files), PATH, st(1), S, "append");
    expect(files[PATH]).toContain(buildMatchMarkdown(st(1), S.templates));
  });
  it("replace は同じ N戦目のセクションだけを置き換える", async () => {
    const files = { [PATH]: "記入日時: x\n" };
    const s = store(files);
    await saveMatch(s, PATH, st(1), S, "append");
    await saveMatch(s, PATH, st(2), S, "append");
    await saveMatch(s, PATH, st(2, "99"), S, "replace");
    expect(files[PATH]).toContain("acs: 99");
    expect(files[PATH]).toContain("acs: 57");
    expect(files[PATH].match(/## 2戦目/g)).toHaveLength(1);
  });
  it("replace で N戦目がなければ Error", async () => {
    await expect(saveMatch(store({ [PATH]: "記入日時: x\n" }), PATH, st(3), S, "replace")).rejects.toThrow(Error);
  });
  it("ほかのセクションと記入日時の行は変えない", async () => {
    const files = { [PATH]: "記入日時: x\n" };
    const s = store(files);
    await saveMatch(s, PATH, st(1), S, "append");
    await saveMatch(s, PATH, st(2), S, "append");
    const before = files[PATH];
    await saveMatch(s, PATH, st(2, "99"), S, "replace");
    expect(files[PATH].startsWith("記入日時: x\n\n" + buildMatchMarkdown(st(1), S.templates))).toBe(true);
    const head = (t: string) => t.slice(0, t.indexOf("## 2戦目"));
    expect(head(files[PATH])).toBe(head(before));
    expect(files[PATH]).not.toBe(before);
  });
});
