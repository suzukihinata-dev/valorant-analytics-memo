import { describe, expect, it } from "vitest";
import { loadGraphState, saveGraphState } from "../../src/graph/refresh";
import type { GraphViewState } from "../../src/graph/types";
import type { KeyValueStore } from "../../src/wizard/types";

const INITIAL: GraphViewState = { filter: { range: { kind: "all" }, agents: [], maps: [] }, metrics: ["ps", "kd", "dmg_r", "ability_r"], movingAverage: false };
const SAVED: GraphViewState = { filter: { range: { kind: "recent", count: 5 }, agents: ["セージ"], maps: ["アセント"] }, metrics: ["acs"], movingAverage: true };
function memory(initial: Record<string, unknown> = {}) {
  const box = { data: initial };
  const store: KeyValueStore = { load: async () => box.data, save: async (d) => { box.data = d; } };
  return { box, store };
}

describe("loadGraphState / saveGraphState", () => {
  it("保存した状態を復元する", async () => {
    const { store } = memory();
    await saveGraphState(store, SAVED);
    expect(await loadGraphState(store)).toEqual(SAVED);
    await saveGraphState(store, { ...SAVED, filter: { ...SAVED.filter, range: { kind: "day", day: 3 } } });
    expect((await loadGraphState(store)).filter.range).toEqual({ kind: "day", day: 3 });
  });
  it("保存がなければ初期値(範囲 all、defaultMetrics、移動平均オフ)", async () => {
    expect(await loadGraphState(memory().store)).toEqual(INITIAL);
  });
  it("壊れたデータは初期値", async () => {
    expect(await loadGraphState(memory({ graphState: "壊れた" }).store)).toEqual(INITIAL);
    expect(await loadGraphState(memory({ graphState: { ...SAVED, metrics: "acs" } }).store)).toEqual(INITIAL);
    expect(await loadGraphState(memory({ graphState: { ...SAVED, filter: { range: { kind: "recent" }, agents: [], maps: [] } } }).store)).toEqual(INITIAL);
  });
  it("ほかのキー(下書き・設定)を壊さない", async () => {
    const { box, store } = memory({ draft: { x: 1 }, folder: "試合メモ/" });
    await saveGraphState(store, SAVED);
    expect(box.data.draft).toEqual({ x: 1 });
    expect(box.data.folder).toBe("試合メモ/");
    expect(Object.keys(box.data).sort()).toEqual(["draft", "folder", "graphState"]);
  });
  it("save は元の状態を変更しない", async () => {
    const copy = JSON.parse(JSON.stringify(SAVED));
    await saveGraphState(memory().store, SAVED);
    expect(SAVED).toEqual(copy);
  });
});

describe("graphState の棒・レーダー(T-0215)", () => {
  const WITH: GraphViewState = { ...SAVED, chartKinds: { ps: "bar", kd: "line" }, radar: { metrics: ["ps", "kd", "trade_r"], recent: 3, match: "p.md#2" } };
  it.fails("chartKinds・radar を保存して復元できる [T-0215]", async () => {
    const { store } = memory();
    await saveGraphState(store, WITH);
    expect(await loadGraphState(store)).toEqual(WITH);
  });
  it("壊れた chartKinds(数値・値が不正)は取り除く(未知の項目を読まない今の動作を保つ)", async () => {
    for (const bad of [5, { ps: "area" }, [1]]) {
      const l = await loadGraphState(memory({ graphState: { ...SAVED, chartKinds: bad } }).store);
      expect(l.chartKinds).toBeUndefined();
      expect(l.metrics).toEqual(SAVED.metrics);
    }
  });
  it("壊れた radar は取り除き、ほかの項目は保つ(未知の項目を読まない今の動作を保つ)", async () => {
    for (const bad of [{ metrics: "x", recent: 3, match: null }, { metrics: ["ps", "kd"], recent: 3, match: null }, { metrics: ["a", "b", "c"], recent: "y", match: null }, { metrics: ["a", "b", "c"], recent: 0, match: null }, { metrics: ["a", "b", "c"], recent: 3, match: 5 }]) {
      const l = await loadGraphState(memory({ graphState: { ...SAVED, radar: bad } }).store);
      expect(l.radar).toBeUndefined();
      expect(l.filter).toEqual(SAVED.filter);
    }
  });
  it("保存になければ chartKinds・radar は付かない(今の動作)", async () => {
    const { store } = memory();
    await saveGraphState(store, SAVED);
    const l = await loadGraphState(store);
    expect(l.chartKinds).toBeUndefined();
    expect(l.radar).toBeUndefined();
  });
});
