import { describe, expect, it } from "vitest";
import { commandDefinitions, currentDayPath, saveDaySection, saveMatch, startNewDay } from "../../src/shell/commands";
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
  it("6つのコマンドを順に返す(旧: 5つ。Dayの分析を書く を足した)", () => {
    expect(commandDefinitions().map((c) => c.name)).toEqual(["新しいDayを始める", "今のDayに試合を足す", "試合を記録", "Dayの分析を書く", "スコアの推移を開く", "現在のDayをAI用にコピー"]);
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

describe("新しいコマンドと保存(T-0226)", () => {
  it("commandDefinitions が6つのコマンドを順に返す", () => {
    expect(commandDefinitions().map((c) => c.id)).toEqual(["start-new-day", "add-match-today", "record-match", "write-day-analysis", "open-score-graph", "copy-day-for-ai"]);
    expect(commandDefinitions().map((c) => c.name)).toEqual(["新しいDayを始める", "今のDayに試合を足す", "試合を記録", "Dayの分析を書く", "スコアの推移を開く", "現在のDayをAI用にコピー"]);
  });
  it("saveDaySection がノートの節を置き換え(なければ追加し)、空のときは何もしない", async () => {
    const files: Record<string, string> = { "試合メモ/Day 1.md": "記入日時: x\n" };
    const S = defaultSettings();
    await saveDaySection(store(files), "試合メモ/Day 1.md", "briefing", { focus: ["詰める"] }, S);
    expect(files["試合メモ/Day 1.md"]).toBe("記入日時: x\n\n## ブリーフィング\n#### このDayで意識すること\n- 詰める\n");
    await saveDaySection(store(files), "試合メモ/Day 1.md", "briefing", { focus: ["引く"] }, S);
    expect(files["試合メモ/Day 1.md"]).toContain("- 引く");
    expect(files["試合メモ/Day 1.md"]).not.toContain("- 詰める");
    await saveDaySection(store(files), "試合メモ/Day 1.md", "analysis", { good: ["x"] }, S);
    expect(files["試合メモ/Day 1.md"].trimEnd().endsWith("## 分析\n#### 良かった点\n- x")).toBe(true);
    const before = files["試合メモ/Day 1.md"];
    await saveDaySection(store(files), "試合メモ/Day 1.md", "analysis", {}, S);
    expect(files["試合メモ/Day 1.md"]).toBe(before);
  });
  it("saveMatch(append) が新しい構成の試合を末尾に追加する", async () => {
    const files: Record<string, string> = { "試合メモ/Day 1.md": "記入日時: x\n" };
    await saveMatch(store(files), "試合メモ/Day 1.md", { step: "confirm", matchNumber: 1, fields: { review: "反省" }, scoreboard: { ps: "57" } }, defaultSettings(), "append");
    expect(files["試合メモ/Day 1.md"]).toContain("## 1戦目\n### 試合結果\n```scoreboard\nps: 57\n```\n\n### 振り返り\n反省");
  });
});

describe("ダッシュボードのコマンド(T-0247)", () => {
  it.fails("commandDefinitions が7つのコマンドを順に返し、ダッシュボードを開くがある [T-0247]", () => {
    expect(commandDefinitions().map((c) => c.id)).toEqual(["start-new-day", "add-match-today", "record-match", "write-day-analysis", "open-score-graph", "open-dashboard", "copy-day-for-ai"]);
    expect(commandDefinitions().find((c) => c.id === "open-dashboard")?.name).toBe("ダッシュボードを開く");
    const ids = commandDefinitions().map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
