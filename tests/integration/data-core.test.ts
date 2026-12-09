// 結合テスト: データ基盤(基本設計 docs/design/basic/data-core.md)
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, expect, it } from "vitest";
import { dayNoteName, newDayNoteContent, nextDayNumber, parseDayNumber } from "../../src/core/day";
import { computeDerived, normalizeDecimal, parseScoreboard, serializeScoreboard } from "../../src/core/scoreboard";
import { loadMatches, renderMatchSection, replaceScoreboardBlock, saveMatchSection, splitMatches } from "../../src/core/note";
import type { NoteStore } from "../../src/core/types";

const BLOCK = ["result: VICTORY", "score: 13-2", "agent: セージ", "acs: 57", "kda: 1/8/7"].join("\n");
const NOTE = `記入: 2026-12-09 21:00\n\n## 1戦目\n### ブリーフィング\n- a\n\n\`\`\`scoreboard\n${BLOCK}\n\`\`\`\n\n## 2戦目\n### ブリーフィング\n- b\n`;

function memoryStore(files: Record<string, string>): NoteStore {
  return {
    listNotes: async (folder) => Object.keys(files).filter((p) => p.startsWith(folder)),
    read: async (p) => files[p],
    create: async (p, c) => { files[p] = c; },
    process: async (p, fn) => { files[p] = fn(files[p]); },
  };
}

describe("Day の採番とノート名(REQ-001〜004)", () => {
  it.fails("parseDayNumber: `Day 12.md` から 12 を取り出し、それ以外は null [T-0004]", () => {
    expect(parseDayNumber("Day 12.md")).toBe(12);
    expect(parseDayNumber("メモ.md")).toBeNull();
  });
  it.fails("nextDayNumber: 既存の最大番号 + 1(欠番は埋めない) [T-0004]", () => {
    expect(nextDayNumber(["Day 1.md", "Day 3.md"])).toBe(4);
    expect(nextDayNumber([])).toBe(1);
  });
  it.fails("dayNoteName: `Day N.md` を返す [T-0004]", () => {
    expect(dayNoteName(4)).toBe("Day 4.md");
  });
  it.fails("newDayNoteContent: 先頭に記入日時を置く [T-0004]", () => {
    const text = newDayNoteContent(new Date("2026-12-09T21:00:00"));
    expect(text.split("\n")[0]).toContain("2026");
  });
});

describe("scoreboard の解析・保存・計算(REQ-033, 040〜043)", () => {
  it.fails("parseScoreboard → serializeScoreboard で、読み込んだ値が同じ形式に戻る [T-0004]", () => {
    const parsed = parseScoreboard(BLOCK);
    expect(parsed.values.score_ally).toBe(13);
    expect(serializeScoreboard(parsed.values, parsed.unknownLines)).toBe(BLOCK);
  });
  it.fails("parseScoreboard: 知らないキーを保持し、読めない行の番号を返す [T-0004]", () => {
    const parsed = parseScoreboard(`${BLOCK}\nmemo: 手書き\nこれは読めない`);
    expect(parsed.unknownLines).toContain("memo: 手書き");
    expect(parsed.unreadable.map((u) => u.line)).toEqual([7]);
  });
  it.fails("parseScoreboard: Artifact 版の日本語キーを読み込み、legacy を立てる [T-0004]", () => {
    const parsed = parseScoreboard("結果: VICTORY\nスコア: 13-2\nK: 1");
    expect(parsed.legacy).toBe(true);
    expect(parsed.values.k).toBe(1);
  });
  it.fails("serializeScoreboard: 空欄を書かず、F4-1 の順で書く [T-0004]", () => {
    const body = serializeScoreboard({ result: "DEFEAT", score_ally: 2, score_enemy: 13, custom: {} });
    expect(body).toBe("result: DEFEAT\nscore: 2-13");
  });
  it.fails("normalizeDecimal: 全角数字と「,」区切りを半角の小数にする [T-0004]", () => {
    expect(normalizeDecimal("３８，９")).toBe(38.9);
    expect(normalizeDecimal("abc")).toBeNull();
  });
  it.fails("computeDerived: ラウンド数と K/D(d=0 は k、スコア 0-0 は null) [T-0004]", () => {
    expect(computeDerived({ k: 16, d: 0, score_ally: 0, score_enemy: 0, custom: {} })).toEqual({ rounds: null, kd: 16 });
    expect(computeDerived({ k: 1, d: 8, score_ally: 13, score_enemy: 2, custom: {} })).toEqual({ rounds: 15, kd: 0.13 });
  });
});

describe("ノートの切り出しと安全な書き換え(REQ-022, 050, 091, 093)", () => {
  it.fails("splitMatches: `## N戦目` ごとに分け、最初の scoreboard ブロックだけを取る [T-0004]", () => {
    const m = splitMatches(NOTE);
    expect(m.map((s) => s.matchNumber)).toEqual([1, 2]);
    expect(m[0].scoreboardBody).toBe(BLOCK);
    expect(m[1].scoreboardBody).toBeUndefined();
  });
  it.fails("renderMatchSection: Artifact 版と同じ見出し構成で出力する [T-0004]", () => {
    const text = renderMatchSection(1, [{ heading: "ブリーフィング", markdown: "- a" }], BLOCK);
    expect(text).toContain("## 1戦目");
    expect(text).toContain("### ブリーフィング");
    expect(text).toContain("```scoreboard");
  });
  it.fails("replaceScoreboardBlock: 対象のブロック以外を 1 文字も変えない [T-0004]", () => {
    const next = replaceScoreboardBlock(NOTE, 1, "result: DEFEAT");
    expect(next).toBe(NOTE.replace(BLOCK, "result: DEFEAT"));
  });
  it.fails("loadMatches: サブフォルダも含め、Day 番号順・試合の上から順に返す [T-0004]", async () => {
    const store = memoryStore({ "試合メモ/Day 2.md": NOTE, "試合メモ/sub/Day 1.md": NOTE });
    const list = await loadMatches(store, "試合メモ/");
    expect(list.map((x) => `${x.day}-${x.match.matchNumber}`)).toEqual(["1-1", "1-2", "2-1", "2-2"]);
  });
  it.fails("saveMatchSection: store.process を使い、読んでから書くまでの他の変更を上書きしない [T-0004]", async () => {
    const files: Record<string, string> = { "試合メモ/Day 1.md": NOTE };
    const store = memoryStore(files);
    await saveMatchSection(store, "試合メモ/Day 1.md", 2, "## 2戦目\n### ブリーフィング\n- changed\n");
    expect(files["試合メモ/Day 1.md"]).toContain("- changed");
    expect(files["試合メモ/Day 1.md"]).toContain("- a");
  });
});
