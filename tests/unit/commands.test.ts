import { describe, expect, it } from "vitest";
import { commandDefinitions, currentDayPath, startNewDay } from "../../src/shell/commands";
import { defaultSettings } from "../../src/settings/settings";
import type { NoteStore } from "../../src/core/types";

const NOW = new Date(2026, 11, 10, 9, 30);
function store(files: Record<string, string>): NoteStore {
  return {
    listNotes: async (f) => Object.keys(files).filter((p) => p.startsWith(f)),
    read: async (p) => files[p], create: async (p, c) => { files[p] = c; },
    process: async (p, fn) => { files[p] = fn(files[p]); },
  };
}

describe("commandDefinitions", () => {
  it("5つのコマンドを順に返す", () => {
    expect(commandDefinitions().map((c) => c.name)).toEqual(["新しいDayを始める", "今のDayに試合を足す", "試合を記録", "スコアの推移を開く", "現在のDayをAI用にコピー"]);
  });
  it("id は重複せず、英小文字とハイフンだけ", () => {
    const ids = commandDefinitions().map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });
});

describe("startNewDay", () => {
  it("最大番号 + 1 のパス `<保存先>Day N.md` にノートを作る", async () => {
    const files: Record<string, string> = { "試合メモ/Day 1.md": "", "試合メモ/Day 3.md": "" };
    expect(await startNewDay(store(files), defaultSettings(), NOW)).toBe("試合メモ/Day 4.md");
    expect("試合メモ/Day 4.md" in files).toBe(true);
  });
  it("Day がなければ Day 1", async () => expect(await startNewDay(store({}), defaultSettings(), NOW)).toBe("試合メモ/Day 1.md"));
  it("新しいノートの本文は記入日時の行", async () => {
    const files: Record<string, string> = {};
    await startNewDay(store(files), defaultSettings(), NOW);
    expect(files["試合メモ/Day 1.md"]).toBe("記入日時: 2026-12-10 09:30\n");
  });
  it("Day 以外のノートは番号の決定に使わない", async () => {
    const files: Record<string, string> = { "試合メモ/メモ.md": "", "試合メモ/Day 2.md": "" };
    expect(await startNewDay(store(files), { ...defaultSettings(), folder: "試合メモ" }, NOW)).toBe("試合メモ/Day 3.md");
  });
});

describe("currentDayPath", () => {
  it("最大の Day のパスを返す", async () => {
    const files: Record<string, string> = { "試合メモ/Day 2.md": "", "試合メモ/Day 10.md": "", "試合メモ/sub/Day 1.md": "" };
    expect(await currentDayPath(store(files), defaultSettings(), NOW)).toBe("試合メモ/Day 10.md");
  });
  it("Day がなければ Day 1 を作って返す", async () => {
    const files: Record<string, string> = {};
    expect(await currentDayPath(store(files), defaultSettings(), NOW)).toBe("試合メモ/Day 1.md");
    expect("試合メモ/Day 1.md" in files).toBe(true);
  });
});
