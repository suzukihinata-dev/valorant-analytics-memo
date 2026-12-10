// 結合テスト: データ基盤(基本設計 docs/design/basic/data-core.md)
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, expect, it } from "vitest";
import { dayNoteName, newDayNoteContent, nextDayNumber, parseDayNumber } from "../../src/core/day";
import { computeDerived, normalizeDecimal, parseScoreboard, serializeScoreboard } from "../../src/core/scoreboard";
import { getDaySection, getMatchReflections, loadMatches, renderMatchBlock, renderMatchSection, replaceScoreboardBlock, saveMatchSection, setDaySection, splitMatches } from "../../src/core/note";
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
  it("parseDayNumber: `Day 12.md` から 12 を取り出し、それ以外は null", () => {
    expect(parseDayNumber("Day 12.md")).toBe(12);
    expect(parseDayNumber("メモ.md")).toBeNull();
  });
  it("nextDayNumber: 既存の最大番号 + 1(欠番は埋めない)", () => {
    expect(nextDayNumber(["Day 1.md", "Day 3.md"])).toBe(4);
    expect(nextDayNumber([])).toBe(1);
  });
  it("dayNoteName: `Day N.md` を返す", () => {
    expect(dayNoteName(4)).toBe("Day 4.md");
  });
  it("newDayNoteContent: 先頭に記入日時を置く", () => {
    const text = newDayNoteContent(new Date("2026-12-09T21:00:00"));
    expect(text.split("\n")[0]).toContain("2026");
  });
});

describe("scoreboard の解析・保存・計算(REQ-033, 040〜043)", () => {
  it("parseScoreboard → serializeScoreboard で、読み込んだ値が同じ形式に戻る", () => {
    const parsed = parseScoreboard(BLOCK);
    expect(parsed.values.score_ally).toBe(13);
    expect(serializeScoreboard(parsed.values, parsed.unknownLines)).toBe(BLOCK);
  });
  it("parseScoreboard: 知らないキーを保持し、読めない行の番号を返す", () => {
    const parsed = parseScoreboard(`${BLOCK}\nmemo: 手書き\nこれは読めない`);
    expect(parsed.unknownLines).toContain("memo: 手書き");
    expect(parsed.unreadable.map((u) => u.line)).toEqual([7]);
  });
  it("parseScoreboard: Artifact 版の日本語キーを読み込み、legacy を立てる", () => {
    const parsed = parseScoreboard("結果: VICTORY\nスコア: 13-2\nK: 1");
    expect(parsed.legacy).toBe(true);
    expect(parsed.values.k).toBe(1);
  });
  it("serializeScoreboard: 空欄を書かず、F4-1 の順で書く", () => {
    const body = serializeScoreboard({ result: "DEFEAT", score_ally: 2, score_enemy: 13, custom: {} });
    expect(body).toBe("result: DEFEAT\nscore: 2-13");
  });
  it("normalizeDecimal: 全角数字と「,」区切りを半角の小数にする", () => {
    expect(normalizeDecimal("３８，９")).toBe(38.9);
    expect(normalizeDecimal("abc")).toBeNull();
  });
  it("computeDerived: ラウンド数と K/D(d=0 は k、スコア 0-0 は null)", () => {
    expect(computeDerived({ k: 16, d: 0, score_ally: 0, score_enemy: 0, custom: {} })).toEqual({ rounds: null, kd: 16 });
    expect(computeDerived({ k: 1, d: 8, score_ally: 13, score_enemy: 2, custom: {} })).toEqual({ rounds: 15, kd: 0.13 });
  });
});

describe("不明 `?`(REQ-039)", () => {
  it("parseScoreboard / serializeScoreboard: `キー: ?` を不明として読み書きする", () => {
    const body = "result: ?\nscore: ?\nagent: セージ\nps: ?\nkda: ?";
    const p = parseScoreboard(body);
    expect(p.unreadable).toEqual([]);
    expect(p.values.ps).toBeUndefined();
    expect(p.values.unknown).toEqual(expect.arrayContaining(["result", "score_ally", "score_enemy", "ps", "k", "d", "a"]));
    expect(serializeScoreboard(p.values, p.unknownLines)).toBe(body);
    // 値があれば値が優先される
    expect(serializeScoreboard({ custom: {}, ps: 57, unknown: ["ps"] })).toBe("ps: 57");
  });
});

const SC = (n: number, sb: string, refl: string) => `## ${n}戦目\n### 試合結果\n\`\`\`scoreboard\n${sb}\n\`\`\`\n\n### 振り返り\n${refl}\n`;
describe("Day の節と新しい構成(REQ-015〜017, 022)", () => {
  const NOTE = `記入日時: x\n\n${SC(1, "ps: 1", "振り返り1")}\n${SC(2, "ps: 2", "振り返り2")}`;
  it.fails("renderMatchBlock: `## N戦目` / `### 試合結果` / `### 振り返り` の順で、scoreboard ブロックは試合結果の下 [T-0224]", () => {
    const md = renderMatchBlock(3, "ps: 7", "良かった");
    expect(md.split("\n").filter((l) => /^#{2,3} /.test(l))).toEqual(["## 3戦目", "### 試合結果", "### 振り返り"]);
    expect(md.indexOf("```scoreboard")).toBeGreaterThan(md.indexOf("### 試合結果"));
    expect(md.indexOf("ps: 7")).toBeLessThan(md.indexOf("### 振り返り"));
    expect(splitMatches(md)[0].scoreboardBody).toBe("ps: 7");
  });
  it.fails("getDaySection: `## <heading>` の本文を返し、なければ空文字。コードブロック内の `## ` は見出しにしない [T-0224]", () => {
    const text = "記入日時: x\n\n## ブリーフィング\n本文1\n本文2\n\n## 1戦目\n```\n## 分析\n```\n";
    expect(getDaySection(text, "ブリーフィング")).toBe("本文1\n本文2");
    expect(getDaySection(text, "分析")).toBe("");
  });
  it.fails("setDaySection: ブリーフィングは最初の `## ` 見出しの前、分析は末尾に入れ、あれば置き換える。ほかの部分は変えない [T-0224]", () => {
    const withB = setDaySection(NOTE, "ブリーフィング", "B1");
    expect(withB.indexOf("## ブリーフィング")).toBeLessThan(withB.indexOf("## 1戦目"));
    expect(withB.replace(/## ブリーフィング\nB1\n+/, "")).toBe(NOTE);
    const withA = setDaySection(withB, "分析", "A1");
    expect(withA.trimEnd().endsWith("A1")).toBe(true);
    const again = setDaySection(setDaySection(withA, "分析", "A2"), "ブリーフィング", "B2");
    expect(again.match(/^## 分析$/gm)).toHaveLength(1);
    expect(again.match(/^## ブリーフィング$/gm)).toHaveLength(1);
    expect(getDaySection(again, "分析")).toBe("A2");
    expect(getDaySection(again, "ブリーフィング")).toBe("B2");
    expect(splitMatches(again).map((m) => m.matchNumber)).toEqual([1, 2]);
  });
  it.fails("getMatchReflections: 各試合の `### 振り返り` の本文(なければ含めない)。旧形式は含めない [T-0224]", () => {
    expect(getMatchReflections(NOTE)).toEqual([{ matchNumber: 1, text: "振り返り1" }, { matchNumber: 2, text: "振り返り2" }]);
    expect(getMatchReflections("## 1戦目\n### 分析\n旧\n```scoreboard\nps: 1\n```\n")).toEqual([]);
  });
});

describe("trade と PS(REQ-030, 040)", () => {
  it("parseScoreboard / serializeScoreboard: trade を知っているキーとして読み、ps・acs・kda・trade・econ の順で書く", () => {
    const p = parseScoreboard("econ: 3\ntrade: 2\nacs: 40\nkda: 1/8/7\nps: 57\nresult: VICTORY");
    expect(p.values.trade).toBe(2);
    expect(p.unknownLines).toEqual([]);
    expect(serializeScoreboard(p.values, p.unknownLines)).toBe("result: VICTORY\nps: 57\nacs: 40\nkda: 1/8/7\ntrade: 2\necon: 3");
  });
});

describe("ノートの切り出しと安全な書き換え(REQ-022, 050, 091, 093)", () => {
  it("splitMatches: `## N戦目` ごとに分け、最初の scoreboard ブロックだけを取る", () => {
    const m = splitMatches(NOTE);
    expect(m.map((s) => s.matchNumber)).toEqual([1, 2]);
    expect(m[0].scoreboardBody).toBe(BLOCK);
    expect(m[1].scoreboardBody).toBeUndefined();
  });
  it("renderMatchSection: Artifact 版と同じ見出し構成で出力する", () => {
    const text = renderMatchSection(1, [{ heading: "ブリーフィング", markdown: "- a" }], BLOCK);
    expect(text).toContain("## 1戦目");
    expect(text).toContain("### ブリーフィング");
    expect(text).toContain("```scoreboard");
  });
  it("replaceScoreboardBlock: 対象のブロック以外を 1 文字も変えない", () => {
    const next = replaceScoreboardBlock(NOTE, 1, "result: DEFEAT");
    expect(next).toBe(NOTE.replace(BLOCK, "result: DEFEAT"));
  });
  it("loadMatches: サブフォルダも含め、Day 番号順・試合の上から順に返す", async () => {
    const store = memoryStore({ "試合メモ/Day 2.md": NOTE, "試合メモ/sub/Day 1.md": NOTE });
    const list = await loadMatches(store, "試合メモ/");
    expect(list.map((x) => `${x.day}-${x.match.matchNumber}`)).toEqual(["1-1", "1-2", "2-1", "2-2"]);
  });
  it("saveMatchSection: store.process を使い、読んでから書くまでの他の変更を上書きしない", async () => {
    const files: Record<string, string> = { "試合メモ/Day 1.md": NOTE };
    const store = memoryStore(files);
    await saveMatchSection(store, "試合メモ/Day 1.md", 2, "## 2戦目\n### ブリーフィング\n- changed\n");
    expect(files["試合メモ/Day 1.md"]).toContain("- changed");
    expect(files["試合メモ/Day 1.md"]).toContain("- a");
  });
});
