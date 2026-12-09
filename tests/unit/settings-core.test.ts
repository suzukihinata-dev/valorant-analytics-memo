import { describe, expect, it } from "vitest";
import { defaultSettings, loadSettings, saveSettings } from "../../src/settings/settings";
import { defaultInstruction } from "../../src/ai/prompt";
import { defaultTemplates } from "../../src/wizard/flow";
import type { KeyValueStore } from "../../src/wizard/types";

function memory(initial: Record<string, unknown> = {}) {
  const box = { data: initial };
  const store: KeyValueStore = { load: async () => box.data, save: async (d) => { box.data = d; } };
  return { box, store };
}

describe("defaultSettings", () => {
  it("保存先は `試合メモ/`", () => expect(defaultSettings().folder).toBe("試合メモ/"));
  it("移動平均はオフ", () => expect(defaultSettings().movingAverage).toBe(false));
  it("templates は defaultTemplates()", () => expect(defaultSettings().templates).toEqual(defaultTemplates()));
  it("依頼文は defaultInstruction()", () => {
    expect(defaultSettings().instruction).toBe(defaultInstruction());
    expect(defaultSettings().customMetrics).toEqual([]);
  });
});

describe("loadSettings / saveSettings", () => {
  const custom = { ...defaultSettings(), folder: "別/", customMetrics: ["ヘッドショット"], instruction: "依頼", movingAverage: true };
  it("保存した設定を復元する", async () => {
    const { store } = memory();
    await saveSettings(store, custom);
    expect(await loadSettings(store)).toEqual(custom);
  });
  it("保存がなければ初期値", async () => expect(await loadSettings(memory().store)).toEqual(defaultSettings()));
  it("壊れた項目(型が違う)は初期値で補う", async () => {
    const s = await loadSettings(memory({ settings: { folder: 5, movingAverage: "yes", customMetrics: "x", templates: 3, instruction: "依頼" } }).store);
    expect(s).toEqual({ ...defaultSettings(), instruction: "依頼" });
  });
  it("足りない項目は初期値で補う", async () => {
    expect(await loadSettings(memory({ settings: { folder: "別/" } }).store)).toEqual({ ...defaultSettings(), folder: "別/" });
  });
  it("ほかのキー(下書き・グラフの状態)を壊さない", async () => {
    const { box, store } = memory({ draft: { x: 1 }, graphState: { y: 2 } });
    await saveSettings(store, custom);
    expect(box.data.draft).toEqual({ x: 1 });
    expect(box.data.graphState).toEqual({ y: 2 });
  });
  it("save は元の設定を変更しない", async () => {
    const copy = JSON.parse(JSON.stringify(custom));
    await saveSettings(memory().store, custom);
    expect(custom).toEqual(copy);
  });
});
