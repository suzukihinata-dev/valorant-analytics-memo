// 受入テスト: F6/F7 AI 用コピーと設定
import { describe, expect, it } from "vitest";
import { copyDayForAi, currentDay } from "../../src/ai/copy";
import { commandDefinitions } from "../../src/shell/commands";
import { addField, addOption, defaultSettings, moveOption, removeOption, resetOptions, loadSettings, moveField, removeField, renameField, resetTemplates, saveSettings } from "../../src/settings/settings";
import { memoryStore, section } from "./helpers";

const withText = (n: number, brief: string, analysis: string, sb: string) => `## ${n}戦目\n### ブリーフィング\n${brief}\n### 分析\n${analysis}\n\n\`\`\`scoreboard\n${sb}\n\`\`\`\n`;
const FILES = (): Record<string, string> => ({ "試合メモ/Day 1.md": withText(1, "前ブリーフ", "前の分析", "acs: 1") + "\n" + withText(2, "今ブリーフ", "今の分析", "acs: 2") });
const clip = () => { const calls: string[] = []; return { calls, writeText: async (t: string) => { calls.push(t); } }; };

describe("F6 AI 用にコピー", () => {
  it.fails("REQ-070 AI 用にコピー [T-0223]", async () => {
    const day1 = "記入日時: x\n\n## ブリーフィング\n前のブリーフ\n\n## 1戦目\n### 試合結果\n```scoreboard\nps: 1\n```\n\n### 振り返り\n前の振り返り\n\n## 分析\n前の分析\n";
    const day2 = "記入日時: x\n\n## ブリーフィング\n今のブリーフ\n\n## 1戦目\n### 試合結果\n```scoreboard\nps: 2\n```\n\n### 振り返り\n今の振り返り\n\n## 分析\n今の分析\n";
    const c = clip();
    await copyDayForAi(memoryStore({ "試合メモ/Day 1.md": day1, "試合メモ/Day 2.md": day2 }), "試合メモ/", 2, "依頼文", c);
    const t = c.calls[0];
    const order = ["前の分析", "今のブリーフ", "ps: 2", "今の振り返り", "今の分析"].map((x) => t.indexOf(x));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order); // 前の Day の分析 → ブリーフィング → 結果 → 振り返り → この Day の分析
    expect(t).toContain("依頼文");
    expect(t).not.toContain("前のブリーフ"); // 前の Day のブリーフィングや振り返りは入れない
  });
  it("REQ-071 依頼文の編集", async () => {
    let data: Record<string, unknown> = {};
    const kv = { load: async () => data, save: async (d: Record<string, unknown>) => { data = d; } };
    await saveSettings(kv, { ...defaultSettings(), instruction: "書き換えた依頼文" });
    const s = await loadSettings(kv);
    const c = clip();
    await copyDayForAi(memoryStore(FILES()), "試合メモ/", 1, s.instruction, c);
    expect(c.calls[0].startsWith("書き換えた依頼文")).toBe(true);
  });
  it("REQ-072 「現在のDayをAI用にコピー」コマンド", async () => {
    expect(commandDefinitions().map((x) => x.name)).toContain("現在のDayをAI用にコピー");
    const files = { ...FILES(), "試合メモ/Day 2.md": section(1, "acs: 3") };
    const day = currentDay(Object.keys(files).map((p) => p.split("/").pop()!));
    expect(day).toBe(2);
    const c = clip();
    await copyDayForAi(memoryStore(files), "試合メモ/", day!, "x", c);
    expect(c.calls).toHaveLength(1); // 1回で完了
  });
});

describe("F7 選択肢の一覧", () => {
  it("REQ-025 エージェント・マップの一覧の編集", () => {
    const S = defaultSettings();
    expect(S.agents).toContain("ジェット");
    expect(S.maps).toContain("アセント");
    const added = addOption(S, "agents", "新エージェント");
    expect(added.agents).toContain("新エージェント");
    expect(addOption(added, "agents", "新エージェント").agents.filter((x) => x === "新エージェント")).toHaveLength(1);
    expect(removeOption(added, "agents", "新エージェント").agents).not.toContain("新エージェント");
    expect(moveOption(S, "agents", "セージ", 0).agents[0]).toBe("セージ");
    expect(resetOptions(added, "agents").agents).toEqual(S.agents);
  });
});

describe("F7 設定", () => {
  it("REQ-080 設定項目", () => {
    const S = defaultSettings();
    expect(S.folder).toBe("試合メモ/");
    const fields = (s: typeof S) => s.templates.find((t) => t.step === "analysis")!.fields;
    const added = addField(S, "analysis", "メモ", "text");
    expect(fields(added)).toHaveLength(4);
    const id = fields(added)[0].id;
    expect(fields(renameField(added, "analysis", id, "新名"))[0].label).toBe("新名");
    expect(fields(moveField(added, "analysis", id, 2))[2].id).toBe(id);
    expect(fields(removeField(added, "analysis", id))).toHaveLength(3);
    expect(resetTemplates(added).templates).toEqual(S.templates);
    expect({ ...S, customMetrics: ["ヘッドショット"], instruction: "依頼" }.customMetrics).toEqual(["ヘッドショット"]);
  });
});
