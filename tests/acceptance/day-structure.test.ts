// 受入テスト: F2 Day ごとのブリーフィングと分析、ノートの構成
import { describe, expect, it } from "vitest";
import { copyDayForAi } from "../../src/ai/copy";
import * as note from "../../src/core/note";
import { collectPoints } from "../../src/graph/aggregate";
import { memoryStore } from "./helpers";

// 注: 関数名は基本設計で決まる。ここでは型に依存しない形で書き、IMP で型付きに直す。
const fn = (name: string) => (note as unknown as Record<string, (...a: unknown[]) => unknown>)[name];
const NEW_DAY = (briefing: string, analysis?: string) =>
  `記入日時: x\n\n## ブリーフィング\n${briefing}\n\n## 1戦目\n### 試合結果\n\`\`\`scoreboard\nps: 100\n\`\`\`\n\n### 振り返り\n1戦目の振り返り\n\n## 2戦目\n### 試合結果\n\`\`\`scoreboard\nps: 200\n\`\`\`\n\n### 振り返り\n2戦目の振り返り\n${analysis === undefined ? "" : `\n## 分析\n${analysis}\n`}`;
const OLD_DAY = "## 1戦目\n### ブリーフィング\n旧ブリーフ\n### 分析\n旧分析\n\n```scoreboard\nps: 50\n```\n";

describe("F2 Day のブリーフィングと分析", () => {
  it.fails("REQ-012 前回の分析・振り返りを参考に出せる(前の Day の分析と各試合の振り返りの取り出し) [T-0223]", () => {
    const text = NEW_DAY("今日のブリーフ", "前日の分析");
    expect(fn("getDaySection")(text, "分析")).toBe("前日の分析");
    expect(fn("getDaySection")(text, "ブリーフィング")).toBe("今日のブリーフ");
    expect(fn("getMatchReflections")(text)).toEqual([{ matchNumber: 1, text: "1戦目の振り返り" }, { matchNumber: 2, text: "2戦目の振り返り" }]);
  });
  it.fails("REQ-015 Day のブリーフィングは `## ブリーフィング` に書かれ、書き直すと同じ節を置き換える [T-0223]", () => {
    const set = fn("setDaySection");
    const base = "記入日時: x\n";
    const once = set(base, "ブリーフィング", "最初") as string;
    expect(once).toContain("## ブリーフィング\n最初");
    const twice = set(once, "ブリーフィング", "書き直し") as string;
    expect(twice).toContain("書き直し");
    expect(twice).not.toContain("最初");
    expect(twice.match(/^## ブリーフィング$/gm)).toHaveLength(1);
    expect(twice.startsWith("記入日時: x")).toBe(true);
    // 試合が既にあるノートでも、ブリーフィングは最初の試合より前に入る
    const withMatches = set(NEW_DAY("旧"), "ブリーフィング", "新") as string;
    expect(withMatches.indexOf("## ブリーフィング")).toBeLessThan(withMatches.indexOf("## 1戦目"));
    expect(withMatches).toContain("1戦目の振り返り");
  });
  it.fails("REQ-016 Day の分析は末尾の `## 分析` に書かれ、書き直すと同じ節を置き換える [T-0223]", () => {
    const set = fn("setDaySection");
    const once = set(NEW_DAY("b"), "分析", "最初の分析") as string;
    expect(once.trimEnd().endsWith("最初の分析")).toBe(true);
    expect(once.indexOf("## 分析")).toBeGreaterThan(once.indexOf("## 2戦目"));
    const twice = set(once, "分析", "書き直しの分析") as string;
    expect(twice).not.toContain("最初の分析");
    expect(twice.match(/^## 分析$/gm)).toHaveLength(1);
    expect(twice).toContain("2戦目の振り返り");
  });
});

describe("F2 ノートの構成と旧形式", () => {
  it("REQ-017 新形式と旧形式のどちらもグラフと AI 用コピーの対象になる(読み込みは今も満たす。AI 用コピーの作り直しのあとも保つ)", async () => {
    const files = { "試合メモ/Day 1.md": OLD_DAY, "試合メモ/Day 2.md": NEW_DAY("新ブリーフ", "新分析") };
    const pts = await collectPoints(memoryStore(files), "試合メモ/");
    expect(pts.map((p) => p.values.ps)).toEqual([50, 100, 200]);
    const calls: string[] = [];
    await copyDayForAi(memoryStore(files), "試合メモ/", 1, "依頼", { writeText: async (t) => { calls.push(t); } });
    expect(calls[0]).toContain("旧ブリーフ");
    expect(calls[0]).toContain("旧分析");
    expect(calls[0]).toContain("ps: 50");
  });
});
