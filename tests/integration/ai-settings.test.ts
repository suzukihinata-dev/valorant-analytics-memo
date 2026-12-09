// 結合テスト: AI 用コピー・設定・公開要件(基本設計 docs/design/basic/ai-settings.md)
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, expect, it } from "vitest";
import { buildAiText, defaultInstruction, extractTexts, previousMatch } from "../../src/ai/prompt";
import { copyDayForAi, currentDay } from "../../src/ai/copy";
import { addField, defaultSettings, loadSettings, moveField, removeField, renameField, resetTemplates, saveSettings } from "../../src/settings/settings";
import { findForbiddenImports, missingRootFiles, validateManifest } from "../../src/publish/manifest";
import type { MatchPoint } from "../../src/graph/types";
import type { NoteStore } from "../../src/core/types";
import type { KeyValueStore } from "../../src/wizard/types";

const SECTION = "## 2戦目\n### ブリーフィング\n- 詰める\n### 分析\n- 良かった\n\n```scoreboard\nresult: VICTORY\n```\n";
const mp = (day: number, n: number): MatchPoint => ({ day, matchNumber: n, path: `Day ${day}.md`, label: `D${day}-${n}`, values: { custom: {} } });

describe("AI 用コピー(REQ-070〜072)", () => {
  it.fails("defaultInstruction: 空でない依頼文の初期値 [T-0009]", () => {
    expect(defaultInstruction().length).toBeGreaterThan(0);
  });
  it.fails("extractTexts: 分析・ブリーフィング・対戦結果を取り出す [T-0009]", () => {
    const t = extractTexts(SECTION);
    expect(t.briefing).toContain("詰める");
    expect(t.analysis).toContain("良かった");
    expect(t.scoreboard).toBe("result: VICTORY");
  });
  it.fails("previousMatch: 同じ Day の1つ前、最初なら前の Day の最後、なければ null [T-0009]", () => {
    const pts = [mp(1, 1), mp(1, 2), mp(2, 1)];
    expect(previousMatch(pts, pts[1])?.label).toBe("D1-1");
    expect(previousMatch(pts, pts[2])?.label).toBe("D1-2");
    expect(previousMatch(pts, pts[0])).toBeNull();
  });
  it.fails("buildAiText: 前の試合の分析 → ブリーフィング → 対戦結果の順に、依頼文を付ける [T-0009]", () => {
    const text = buildAiText({ analysis: "A", briefing: "B", scoreboard: "S" }, { analysis: "", briefing: "b", scoreboard: "s" }, "依頼");
    expect(text.indexOf("A")).toBeLessThan(text.indexOf("B"));
    expect(text.indexOf("B")).toBeLessThan(text.indexOf("S"));
    expect(text).toContain("依頼");
  });
  it.fails("currentDay: 最大の Day 番号、なければ null [T-0009]", () => {
    expect(currentDay(["Day 1.md", "Day 3.md"])).toBe(3);
    expect(currentDay([])).toBeNull();
  });
  it.fails("copyDayForAi: 1回の呼び出しでクリップボードにコピーする [T-0009]", async () => {
    const files: Record<string, string> = { "試合メモ/Day 1.md": SECTION };
    const store: NoteStore = { listNotes: async () => Object.keys(files), read: async (p) => files[p], create: async () => {}, process: async () => {} };
    let copied = "";
    await copyDayForAi(store, "試合メモ/", 1, "依頼", { writeText: async (t) => { copied = t; } });
    expect(copied).toContain("依頼");
  });
});

describe("設定(REQ-002, 055, 071, 080, 094)", () => {
  it.fails("defaultSettings: 保存先は `試合メモ/`、移動平均はオフ [T-0009]", () => {
    expect(defaultSettings().folder).toBe("試合メモ/");
    expect(defaultSettings().movingAverage).toBe(false);
  });
  it.fails("saveSettings / loadSettings: 保存して復元し、壊れた項目は初期値で補う [T-0009]", async () => {
    let data: Record<string, unknown> = { folder: 5 };
    const store: KeyValueStore = { load: async () => data, save: async (d) => { data = d; } };
    expect((await loadSettings(store)).folder).toBe("試合メモ/");
    await saveSettings(store, { ...defaultSettings(), folder: "別/" });
    expect((await loadSettings(store)).folder).toBe("別/");
  });
  it.fails("addField / removeField / renameField / moveField: 元を変えず、欄を編集する [T-0009]", () => {
    const base = defaultSettings();
    const added = addField(base, "analysis", "メモ", "text");
    const analysis = (s: typeof base) => s.templates.find((t) => t.step === "analysis")!.fields;
    expect(analysis(added)).toHaveLength(analysis(base).length + 1);
    const id = analysis(added)[0].id;
    expect(analysis(removeField(added, "analysis", id))).toHaveLength(analysis(base).length);
    expect(analysis(renameField(base, "analysis", id, "新名"))[0].label).toBe("新名");
    expect(analysis(moveField(base, "analysis", id, 1))[1].id).toBe(id);
  });
  it.fails("resetTemplates: 各ステップの欄を初期値に戻す [T-0009]", () => {
    const changed = addField(defaultSettings(), "analysis", "メモ", "text");
    expect(resetTemplates(changed).templates).toEqual(defaultSettings().templates);
  });
});

describe("公開と非機能(REQ-090, 095)", () => {
  const OK = { id: "match-memo", name: "試合メモ", version: "0.1.0", minAppVersion: "1.5.0", description: "Record Valorant matches and chart their scores.", author: "x", isDesktopOnly: false };
  it.fails("validateManifest: 正しい manifest は誤りなし、違反は一覧にする [T-0009]", () => {
    expect(validateManifest(OK)).toEqual([]);
    expect(validateManifest({ ...OK, isDesktopOnly: true, id: "obsidian-memo", version: "1.0" }).length).toBe(3);
  });
  it.fails("missingRootFiles: README.md・LICENSE・manifest.json の不足を返す [T-0009]", () => {
    expect(missingRootFiles(["README.md", "manifest.json"])).toEqual(["LICENSE"]);
  });
  it.fails("findForbiddenImports: Node.js・Electron の import を見つける [T-0009]", () => {
    expect(findForbiddenImports({ "a.ts": "import fs from 'fs';" })).toHaveLength(1);
    expect(findForbiddenImports({ "b.ts": "import { Modal } from 'obsidian';" })).toEqual([]);
  });
});
