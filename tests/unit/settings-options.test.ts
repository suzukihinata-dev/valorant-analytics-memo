import { describe, expect, it } from "vitest";
import { addOption, defaultAgents, defaultMaps, defaultSettings, loadSettings, moveOption, optionsWithCurrent, removeOption, resetOptions, saveSettings } from "../../src/settings/settings";
import type { KeyValueStore } from "../../src/wizard/types";

function memory(initial: Record<string, unknown> = {}) {
  const box = { data: initial };
  const store: KeyValueStore = { load: async () => box.data, save: async (d) => { box.data = d; } };
  return { box, store };
}
const base = () => ({ ...defaultSettings(), agents: ["A", "B", "C"], maps: ["M"] });

describe("defaultAgents・defaultMaps・defaultSettings", () => {
  it("defaultAgents() に「ジェット」「セージ」が含まれ、重複がない", () => {
    expect(defaultAgents()).toEqual(expect.arrayContaining(["ジェット", "セージ"]));
    expect(new Set(defaultAgents()).size).toBe(defaultAgents().length);
  });
  it("defaultMaps() に「アセント」が含まれ、重複がない", () => {
    expect(defaultMaps()).toContain("アセント");
    expect(new Set(defaultMaps()).size).toBe(defaultMaps().length);
  });
  it("戻り値を書き換えても、次の呼び出しの結果は変わらない", () => {
    defaultAgents().push("X");
    expect(defaultAgents()).not.toContain("X");
  });
  it("defaultSettings() の agents・maps が標準の一覧と同じで、配列を共有しない", () => {
    expect(defaultSettings().agents).toEqual(defaultAgents());
    expect(defaultSettings().maps).toEqual(defaultMaps());
    expect(defaultSettings().agents).not.toBe(defaultSettings().agents);
  });
});

describe("addOption・removeOption・moveOption・resetOptions", () => {
  it("addOption は末尾に足し、前後の空白を取る", () => {
    expect(addOption(base(), "agents", " D ").agents).toEqual(["A", "B", "C", "D"]);
  });
  it("空(空白だけ)の名前と、すでにある名前は足さない", () => {
    expect(addOption(base(), "agents", "   ").agents).toEqual(["A", "B", "C"]);
    expect(addOption(base(), "agents", "B").agents).toEqual(["A", "B", "C"]);
  });
  it("agents を足しても maps は変わらない", () => {
    expect(addOption(base(), "agents", "D").maps).toEqual(["M"]);
  });
  it("removeOption は名前を消す。ない名前なら変わらない", () => {
    expect(removeOption(base(), "agents", "B").agents).toEqual(["A", "C"]);
    expect(removeOption(base(), "agents", "Z").agents).toEqual(["A", "B", "C"]);
  });
  it("moveOption は名前を指定の位置へ動かす。範囲外は端に丸め、ない名前なら変わらない", () => {
    expect(moveOption(base(), "agents", "C", 0).agents).toEqual(["C", "A", "B"]);
    expect(moveOption(base(), "agents", "A", 99).agents).toEqual(["B", "C", "A"]);
    expect(moveOption(base(), "agents", "Z", 0).agents).toEqual(["A", "B", "C"]);
  });
  it("resetOptions は指定のキーだけ標準に戻し、もう一方は変えない", () => {
    const r = resetOptions(base(), "agents");
    expect(r.agents).toEqual(defaultAgents());
    expect(r.maps).toEqual(["M"]);
  });
  it("元の設定は変えない", () => {
    const s = base();
    addOption(s, "agents", "D");
    removeOption(s, "agents", "A");
    moveOption(s, "agents", "C", 0);
    expect(s.agents).toEqual(["A", "B", "C"]);
  });
});

describe("optionsWithCurrent", () => {
  it("現在の値が一覧になければ、末尾に足した新しい配列を返す", () => {
    const o = ["A"];
    expect(optionsWithCurrent(o, "B")).toEqual(["A", "B"]);
    expect(o).toEqual(["A"]);
  });
  it("現在の値が一覧にあれば、同じ内容の配列を返す", () => {
    expect(optionsWithCurrent(["A", "B"], "B")).toEqual(["A", "B"]);
  });
  it("現在の値が空・未定義なら、一覧のまま返す", () => {
    expect(optionsWithCurrent(["A"], "")).toEqual(["A"]);
    expect(optionsWithCurrent(["A"], undefined)).toEqual(["A"]);
  });
});

describe("loadSettings・saveSettings の一覧", () => {
  it("保存した agents・maps を復元する", async () => {
    const { store } = memory();
    await saveSettings(store, base());
    const l = await loadSettings(store);
    expect(l.agents).toEqual(["A", "B", "C"]);
    expect(l.maps).toEqual(["M"]);
  });
  it("agents・maps が壊れているときは標準で補い、他の項目は壊さない", async () => {
    const { store } = memory({ settings: { folder: "別/", agents: 5, maps: [1] } });
    const l = await loadSettings(store);
    expect(l.agents).toEqual(defaultAgents());
    expect(l.maps).toEqual(defaultMaps());
    expect(l.folder).toBe("別/");
  });
  it("古い設定(agents・maps なし)を読んでも、標準の一覧が入る", async () => {
    const { store } = memory({ settings: { folder: "別/" } });
    expect((await loadSettings(store)).agents).toEqual(defaultAgents());
  });
});
