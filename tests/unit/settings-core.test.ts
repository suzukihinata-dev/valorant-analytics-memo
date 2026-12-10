import { describe, expect, it } from "vitest";
import { addDerived, defaultSettings, loadSettings, removeDerived, saveSettings } from "../../src/settings/settings";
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

describe("loadSettings のテンプレートの補完(T-0226)", () => {
  const load = (templates: unknown) => loadSettings(memory({ settings: { templates } }).store);
  it("保存済みのテンプレートを4ステップの順に整え、足りないステップを補い、freeform を取り除き、保存済みの内容を保つ", async () => {
    const saved = [{ step: "freeform", heading: "自由記述", fields: [] }, { step: "info", heading: "試合の情報", fields: [] }, { step: "briefing", heading: "ブリーフィング", fields: [{ id: "x", label: "X", kind: "text" }] }];
    const s = await load(saved);
    expect(s.templates.map((t) => t.step)).toEqual(["info", "briefing", "reflection", "analysis"]);
    expect(s.templates.find((t) => t.step === "briefing")?.fields).toEqual([{ id: "x", label: "X", kind: "text" }]);
    expect(s.templates.find((t) => t.step === "reflection")).toEqual(defaultTemplates().find((t) => t.step === "reflection"));
  });
  it("旧版の初期の表示名を新しい名前にし、ユーザーが変えた名前は保つ", async () => {
    const saved = [
      { step: "info", heading: "試合の情報", fields: [] },
      { step: "briefing", heading: "ブリーフィング", fields: [{ id: "reflection", label: "前回までの反省", kind: "list" }, { id: "focus", label: "この試合で意識すること", kind: "list" }, { id: "mine", label: "自分の欄", kind: "list" }] },
      { step: "reflection", heading: "振り返り", fields: [] },
      { step: "analysis", heading: "分析", fields: [{ id: "next", label: "次の試合で試すこと", kind: "list" }, { id: "good", label: "うまくいった点", kind: "list" }] },
    ];
    const s = await load(saved);
    expect(s.templates.find((t) => t.step === "briefing")?.fields.map((f) => f.label)).toEqual(["前回までの反省", "このDayで意識すること", "自分の欄"]);
    expect(s.templates.find((t) => t.step === "analysis")?.fields.map((f) => f.label)).toEqual(["次のDayで試すこと", "うまくいった点"]);
  });
  it("保存がなければ初期値", async () => {
    expect((await loadSettings(memory().store)).templates).toEqual(defaultTemplates());
  });
});

describe("計算で作る特徴量の設定(T-0245)", () => {
  const base = { ...defaultSettings(), customMetrics: ["ヘッドショット"] };
  it("addDerived が検査して足し、元を変えず、名前の前後の空白を除く", () => {
    const r = addDerived(base, "  KA/D ", " (k+a)/d ");
    expect(r.error).toBeNull();
    expect(r.settings.derivedMetrics).toEqual([{ name: "KA/D", formula: "(k+a)/d" }]);
    expect(base.derivedMetrics).toEqual([]);
    expect(addDerived(r.settings, "H2", "ヘッドショット*2").settings.derivedMetrics).toHaveLength(2);
  });
  it("addDerived が名前の空・重複・式の誤りを error にし、設定を変えない", () => {
    const ok = addDerived(base, "KA/D", "(k+a)/d").settings;
    for (const [name, formula, word] of [["", "k", "名前"], ["ps", "k", "ps"], ["ヘッドショット", "k", "ヘッドショット"], ["KA/D", "k", "KA/D"], ["x", "(k+", ""], ["x", "foo", "foo"], ["x", "", ""]] as const) {
      const r = addDerived(ok, name, formula);
      expect(r.error).not.toBeNull();
      expect(r.error).toContain(word);
      expect(r.settings).toBe(ok);
    }
  });
  it("removeDerived が名前で消す", () => {
    const two = addDerived(addDerived(base, "A", "k").settings, "B", "d").settings;
    expect(removeDerived(two, "A").derivedMetrics).toEqual([{ name: "B", formula: "d" }]);
    expect(removeDerived(two, "Z").derivedMetrics).toEqual(two.derivedMetrics);
  });
  it("loadSettings・saveSettings が derivedMetrics を保存・復元し、壊れた要素を取り除く", async () => {
    const m = memory();
    await saveSettings(m.store, { ...base, derivedMetrics: [{ name: "KA/D", formula: "(k+a)/d" }] });
    expect((await loadSettings(m.store)).derivedMetrics).toEqual([{ name: "KA/D", formula: "(k+a)/d" }]);
    const broken = await loadSettings(memory({ settings: { derivedMetrics: [{ name: 5, formula: "k" }, "x", { name: "", formula: "k" }, { name: "ok", formula: "k" }] } }).store);
    expect(broken.derivedMetrics).toEqual([{ name: "ok", formula: "k" }]);
    expect((await loadSettings(memory({ settings: { derivedMetrics: "x" } }).store)).derivedMetrics).toEqual([]);
  });
});

import { metricNames } from "../../src/settings/settings";
describe("metricNames(手入力の特徴量の名前。AFK は登録なしで常に含める。T-0361)", () => {
  it("AFK の特徴量(afkMetric)を先頭に、登録した特徴量を続ける。重複は1つにする", () => {
    expect(metricNames({ ...defaultSettings(), customMetrics: [] })).toEqual(["AFK"]);
    expect(metricNames({ ...defaultSettings(), customMetrics: ["HS", "AFK", "SP"] })).toEqual(["AFK", "HS", "SP"]);
  });
  it("AFK の特徴量の名前を変えると、その名前が先頭に来る", () => {
    expect(metricNames({ ...defaultSettings(), afkMetric: "放置", customMetrics: ["HS"] })).toEqual(["放置", "HS"]);
  });
});
