import { describe, expect, it } from "vitest";
import { defaultDashboard, loadDashboardState, loadGraphState, saveDashboardState, saveGraphState } from "../../src/graph/refresh";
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
  it("chartKinds・radar を保存して復元できる", async () => {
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

describe("ダッシュボードの状態(T-0245)", () => {
  const SAVED_D = { filter: { range: { kind: "days" as const, from: 2, to: 4 }, agents: ["セージ"], maps: ["アセント"], performance: "all" as const }, trend: { metrics: ["ps", "kd"], overlay: true }, heatmap: { metrics: ["ps", "k", "d"] }, table: { metrics: ["ps"] } };
  it("defaultDashboard が初期値を返し、呼ぶたびに別のオブジェクト", () => {
    const d = defaultDashboard();
    expect(d).toEqual({
      filter: { range: { kind: "all" }, agents: [], maps: [], performance: "all" },
      trend: { metrics: ["ps", "kd", "dmg_r", "ability_r"], overlay: false },
      heatmap: { metrics: ["ps", "k", "d", "a", "kd", "dmg_r", "ability_r", "trade_r", "assist_r", "win"] },
      table: { metrics: ["ps", "kd", "dmg_r", "ability_r", "trade_r", "assist_r"] },
    });
    expect(defaultDashboard()).not.toBe(d);
  });
  it("保存して復元できる(days の範囲を含む)", async () => {
    const { store } = memory();
    await saveDashboardState(store, SAVED_D);
    expect(await loadDashboardState(store)).toEqual(SAVED_D);
  });
  it("推移の平均に使う試合数を保存して復元する", async () => {
    const { store } = memory();
    await saveDashboardState(store, { ...SAVED_D, trend: { ...SAVED_D.trend, windowSize: 7 } });
    expect((await loadDashboardState(store)).trend.windowSize).toBe(7);
  });
  it("折れ線の均し(smooth)の真偽値を保存・復元し、真偽値でない値と旧設定はオフ(未指定)にする。テンプレートも同じ(T-0480)", async () => {
    for (const smooth of [true, false]) {
      const { store } = memory();
      await saveDashboardState(store, { ...SAVED_D, trend: { ...SAVED_D.trend, kind: "line", smooth } });
      expect((await loadDashboardState(store)).trend.smooth).toBe(smooth);
    }
    for (const smooth of ["yes", 1, null]) {
      const l = await loadDashboardState(memory({ dashboardState: { ...SAVED_D, trend: { ...SAVED_D.trend, smooth } } }).store);
      expect(l.trend).toEqual(SAVED_D.trend);
    }
    const tpl = await loadDashboardState(memory({ dashboardState: { ...SAVED_D, templates: { trend: [{ name: "均す", value: { ...SAVED_D.trend, kind: "line", smooth: true } }] } } }).store);
    expect(tpl.templates?.trend?.[0].value.smooth).toBe(true);
  });
  it("試合数が壊れている・旧設定で無い場合は未指定として読み、ほかの推移の設定は保つ(T-0467)", async () => {
    for (const windowSize of [0, -3, 2.5, "7", null]) {
      const l = await loadDashboardState(memory({ dashboardState: { ...SAVED_D, trend: { ...SAVED_D.trend, windowSize } } }).store);
      expect(l.trend).toEqual(SAVED_D.trend);
      expect(l.trend.windowSize).toBeUndefined();
    }
  });
  it("壊れた項目だけ初期値にし、壊れていない項目は保つ。保存がなければ初期値", async () => {
    const d = defaultDashboard();
    expect(await loadDashboardState(memory().store)).toEqual(d);
    const l = await loadDashboardState(memory({ dashboardState: { ...SAVED_D, filter: { range: { kind: "weird" }, agents: [], maps: [] }, trend: { metrics: "x", overlay: 1 }, table: 5 } }).store);
    expect(l.filter).toEqual(d.filter);
    expect(l.trend).toEqual(d.trend);
    expect(l.table).toEqual(d.table);
    expect(l.heatmap).toEqual(SAVED_D.heatmap);
    expect(await loadDashboardState(memory({ dashboardState: "壊れた" }).store)).toEqual(d);
  });
  it("loadGraphState が days の範囲を読める", async () => {
    const days = { ...SAVED, filter: { range: { kind: "days" as const, from: 1, to: 3 }, agents: [], maps: [] } };
    const { store } = memory();
    await saveGraphState(store, days);
    expect(await loadGraphState(store)).toEqual(days);
  });
});
