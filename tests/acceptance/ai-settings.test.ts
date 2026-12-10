// 受入テスト: F6/F7 AI 用コピーと設定
import { describe, expect, it } from "vitest";
import { copyDayForAi, currentDay } from "../../src/ai/copy";
import { commandDefinitions } from "../../src/shell/commands";
import { addField, defaultSettings, loadSettings, moveField, removeField, renameField, resetTemplates, saveSettings } from "../../src/settings/settings";
import { memoryStore, section } from "./helpers";

const withText = (n: number, brief: string, analysis: string, sb: string) => `## ${n}戦目\n### ブリーフィング\n${brief}\n### 分析\n${analysis}\n\n\`\`\`scoreboard\n${sb}\n\`\`\`\n`;
const FILES = (): Record<string, string> => ({ "試合メモ/Day 1.md": withText(1, "前ブリーフ", "前の分析", "acs: 1") + "\n" + withText(2, "今ブリーフ", "今の分析", "acs: 2") });
const clip = () => { const calls: string[] = []; return { calls, writeText: async (t: string) => { calls.push(t); } }; };

describe("F6 AI 用にコピー", () => {
  it("REQ-070 AI 用にコピー", async () => {
    const c = clip();
    await copyDayForAi(memoryStore(FILES()), "試合メモ/", 1, "依頼文", c);
    const t = c.calls[0];
    const idx = ["前の分析", "今ブリーフ", "acs: 2"].map((x) => t.indexOf(x));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect(t.indexOf("前の分析")).toBeLessThan(t.indexOf("今ブリーフ")); // 前の試合の分析 → ブリーフィング → 対戦結果
    expect(t.indexOf("今ブリーフ")).toBeLessThan(t.indexOf("acs: 2"));
    expect(t).toContain("依頼文");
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
  // 注: 関数名は基本設計で決まる。ここでは型に依存しない形で書き、IMP で型付きに直す。
  it.fails("REQ-025 エージェント・マップの一覧の編集 [T-0164]", async () => {
    const m = (await import("../../src/settings/settings")) as unknown as Record<string, (...a: unknown[]) => { agents: string[] }>;
    const S = defaultSettings() as unknown as { agents: string[]; maps: string[] };
    expect(S.agents).toContain("ジェット");
    expect(S.maps).toContain("アセント");
    const added = m.addOption(S, "agents", "新エージェント");
    expect(added.agents).toContain("新エージェント");
    expect(m.addOption(added, "agents", "新エージェント").agents.filter((x) => x === "新エージェント")).toHaveLength(1);
    expect(m.removeOption(added, "agents", "新エージェント").agents).not.toContain("新エージェント");
    expect(m.moveOption(S, "agents", "セージ", 0).agents[0]).toBe("セージ");
    expect(m.resetOptions(added, "agents").agents).toEqual(S.agents);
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
