// 受入テスト: 非機能要件
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { collectPoints } from "../../src/graph/aggregate";
import { createDraftManager } from "../../src/wizard/draft";
import { saveMatchSection, splitMatches } from "../../src/core/note";
import { loadSettings, saveSettings, defaultSettings } from "../../src/settings/settings";
import { findForbiddenImports, missingRootFiles, validateManifest } from "../../src/publish/manifest";
import { buildMatchMarkdown, createInitialState, defaultTemplates } from "../../src/wizard/flow";
import { copyDayForAi } from "../../src/ai/copy";
import { INPUT, memoryStore } from "./helpers";

const ROOT = join(__dirname, "..", "..");
const read = (f: string) => readFileSync(join(ROOT, f), "utf-8");
function sources(dir: string, acc: Record<string, string> = {}): Record<string, string> {
  for (const n of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${n}`;
    if (statSync(join(ROOT, rel)).isDirectory()) sources(rel, acc); else if (n.endsWith(".ts")) acc[rel] = read(rel);
  }
  return acc;
}

describe("非機能要件", () => {
  it("REQ-090 スマホ対応", () => {
    expect(JSON.parse(read("manifest.json")).isDesktopOnly).toBe(false);
    expect(findForbiddenImports(sources("src"))).toEqual([]); // Node.js・Electron を使わない
  });
  it("REQ-091 保存するのは普通の Markdown だけ", () => {
    const md = buildMatchMarkdown({ ...createInitialState([], 1), fields: { focus: ["a"] }, scoreboard: INPUT }, defaultTemplates());
    expect(md).not.toMatch(/[\u0000-\u0008]|<[a-z]+[^>]*>|^\{/m); // バイナリ・HTML・JSON を含まない
    expect(splitMatches(md)).toHaveLength(1); // プラグインなしでも `## N戦目` の通常の見出しとして読める
  });
  it("REQ-092 Artifact 版の書き出しとの互換", async () => {
    const legacy = "## 1戦目\n### ブリーフィング\nA\n### 分析\nB\n\n```scoreboard\n結果: VICTORY\nスコア: 13-2\nK: 1\nD: 8\nA: 7\n```\n";
    const files = { "試合メモ/Day 1.md": legacy };
    const pts = await collectPoints(memoryStore(files), "試合メモ/");
    expect(pts[0].values).toMatchObject({ result: "VICTORY", k: 1 });
    let copied = "";
    await copyDayForAi(memoryStore(files), "試合メモ/", 1, "依頼", { writeText: async (t) => { copied = t; } });
    expect(copied).toContain("結果: VICTORY");
  });
  it("REQ-093 書き込みの安全性", async () => {
    const log: string[] = [];
    const files = { "a/Day 1.md": "## 1戦目\nx\n" };
    const store = memoryStore(files, log);
    await saveMatchSection(store, "a/Day 1.md", 1, "## 1戦目\ny\n");
    expect(log).toEqual(["process a/Day 1.md"]); // 読み書きは process(Vault.process 相当)だけ
    expect(existsSync(join(ROOT, "src/shell/vault-store.ts"))).toBe(true);
    expect(read("src/shell/vault-store.ts")).toContain("vault.process(");
  });
  it("REQ-094 設定の保存", async () => {
    let data: Record<string, unknown> = {};
    const kv = { load: async () => data, save: async (d: Record<string, unknown>) => { data = d; } };
    await saveSettings(kv, { ...defaultSettings(), folder: "別/" });
    expect((await loadSettings(kv)).folder).toBe("別/");
    await createDraftManager(kv).clear();
    expect((await loadSettings(kv)).folder).toBe("別/"); // 同じファイルのほかのキーを壊さない
    expect(read("src/main.ts")).toMatch(/loadData\(\)[\s\S]*saveData\(/);
  });
  it("REQ-095 コミュニティプラグインの提出要件", () => {
    expect(validateManifest(JSON.parse(read("manifest.json")))).toEqual([]);
    expect(missingRootFiles(readdirSync(ROOT))).toEqual([]);
    expect(JSON.parse(read("manifest.json")).id).not.toMatch(/obsidian/i);
  });
});
