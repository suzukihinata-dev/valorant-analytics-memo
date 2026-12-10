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
  it.fails("defaultAgents() に「ジェット」「セージ」が含まれ、重複がない [T-0168]", () => {
    expect(defaultAgents()).toEqual(expect.arrayContaining(["ジェット", "セージ"]));
    expect(new Set(defaultAgents()).size).toBe(defaultAgents().length);
  });
  it.fails("defaultMaps() に「アセント」が含まれ、重複がない [T-0168]", () => {
    expect(defaultMaps()).toContain("アセント");
    expect(new Set(defaultMaps()).size).toBe(defaultMaps().length);
  });
  it.fails("戻り値を書き換えても、次の呼び出しの結果は変わらない [T-0168]", () => {
    defaultAgents().push("X");
    expect(defaultAgents()).not.toContain("X");
  });
  it.fails("defaultSettings() の agents・maps が標準の一覧と同じで、配列を共有しない [T-0168]", () => {
    expect(defaultSettings().agents).toEqual(defaultAgents());
    expect(defaultSettings().maps).toEqual(defaultMaps());
    expect(defaultSettings().agents).not.toBe(defaultSettings().agents);
  });
});

describe("addOption・removeOption・moveOption・resetOptions", () => {
  it.fails("addOption は末尾に足し、前後の空白を取る [T-0168]", () => {
    expect(addOption(base(), "agents", " D ").agents).toEqual(["A", "B", "C", "D"]);
  });
  it.fails("空(空白だけ)の名前と、すでにある名前は足さない [T-0168]", () => {
    expect(addOption(base(), "agents", "   ").agents).toEqual(["A", "B", "C"]);
    expect(addOption(base(), "agents", "B").agents).toEqual(["A", "B", "C"]);
  });
  it.fails("agents を足しても maps は変わらない [T-0168]", () => {
    expect(addOption(base(), "agents", "D").maps).toEqual(["M"]);
  });
  it.fails("removeOption は名前を消す。ない名前なら変わらない [T-0168]", () => {
    expect(removeOption(base(), "agents", "B").agents).toEqual(["A", "C"]);
    expect(removeOption(base(), "agents", "Z").agents).toEqual(["A", "B", "C"]);
  });
  it.fails("moveOption は名前を指定の位置へ動かす。範囲外は端に丸め、ない名前なら変わらない [T-0168]", () => {
    expect(moveOption(base(), "agents", "C", 0).agents).toEqual(["C", "A", "B"]);
    expect(moveOption(base(), "agents", "A", 99).agents).toEqual(["B", "C", "A"]);
    expect(moveOption(base(), "agents", "Z", 0).agents).toEqual(["A", "B", "C"]);
  });
  it.fails("resetOptions は指定のキーだけ標準に戻し、もう一方は変えない [T-0168]", () => {
    const r = resetOptions(base(), "agents");
    expect(r.agents).toEqual(defaultAgents());
    expect(r.maps).toEqual(["M"]);
  });
  it.fails("元の設定は変えない [T-0168]", () => {
    const s = base();
    addOption(s, "agents", "D");
    removeOption(s, "agents", "A");
    moveOption(s, "agents", "C", 0);
    expect(s.agents).toEqual(["A", "B", "C"]);
  });
});

describe("optionsWithCurrent", () => {
  it.fails("現在の値が一覧になければ、末尾に足した新しい配列を返す [T-0168]", () => {
    const o = ["A"];
    expect(optionsWithCurrent(o, "B")).toEqual(["A", "B"]);
    expect(o).toEqual(["A"]);
  });
  it.fails("現在の値が一覧にあれば、同じ内容の配列を返す [T-0168]", () => {
    expect(optionsWithCurrent(["A", "B"], "B")).toEqual(["A", "B"]);
  });
  it.fails("現在の値が空・未定義なら、一覧のまま返す [T-0168]", () => {
    expect(optionsWithCurrent(["A"], "")).toEqual(["A"]);
    expect(optionsWithCurrent(["A"], undefined)).toEqual(["A"]);
  });
});

describe("loadSettings・saveSettings の一覧", () => {
  it.fails("保存した agents・maps を復元する [T-0168]", async () => {
    const { store } = memory();
    await saveSettings(store, base());
    const l = await loadSettings(store);
    expect(l.agents).toEqual(["A", "B", "C"]);
    expect(l.maps).toEqual(["M"]);
  });
  it.fails("agents・maps が壊れているときは標準で補い、他の項目は壊さない [T-0168]", async () => {
    const { store } = memory({ settings: { folder: "別/", agents: 5, maps: [1] } });
    const l = await loadSettings(store);
    expect(l.agents).toEqual(defaultAgents());
    expect(l.maps).toEqual(defaultMaps());
    expect(l.folder).toBe("別/");
  });
  it.fails("古い設定(agents・maps なし)を読んでも、標準の一覧が入る [T-0168]", async () => {
    const { store } = memory({ settings: { folder: "別/" } });
    expect((await loadSettings(store)).agents).toEqual(defaultAgents());
  });
});
