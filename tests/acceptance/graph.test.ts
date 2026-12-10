// @vitest-environment happy-dom
// 受入テスト: F5 グラフ画面
import { describe, expect, it, vi } from "vitest";
import { allMetrics, applyFilter, collectPoints, defaultMetrics, metricValue, sortPoints } from "../../src/graph/aggregate";
import { buildChartModel, renderChartSvg } from "../../src/graph/chart";
import { createDebouncer, isTargetPath, loadGraphState, saveGraphState } from "../../src/graph/refresh";
import { computeSummary } from "../../src/graph/summary";
import { renderGraphView } from "../../src/shell/dom";
import type { GraphViewState, MatchPoint } from "../../src/graph/types";
import { memoryStore, section } from "./helpers";

const OPT = { width: 600, movingAverage: false };
const STATE: GraphViewState = { filter: { range: { kind: "all" }, agents: [], maps: [] }, metrics: defaultMetrics(), movingAverage: false };
const pt = (day: number, n: number, v: object): MatchPoint => ({ day, matchNumber: n, path: `試合メモ/Day ${day}.md`, label: `D${day}-${n}`, values: { custom: {}, ...v } });
const noop = { onState() {}, onOpenMatch() {}, onRecord() {} };

describe("F5 グラフ画面", () => {
  it("REQ-050 集計の対象", async () => {
    const files = { "試合メモ/Day 1.md": section(1, "acs: 1") + section(2, "acs: 2") + "\n```scoreboard\nacs: 99\n```\n", "試合メモ/sub/Day 2.md": section(1, "acs: 3"), "他/Day 1.md": section(1, "acs: 4") };
    const pts = await collectPoints(memoryStore(files), "試合メモ/");
    expect(pts.map((p) => p.values.acs)).toEqual([1, 2, 3]); // サブフォルダ込み、保存先の外は除く、最初のブロックだけ
  });
  it("REQ-051 並べ順", async () => {
    const files = { "試合メモ/Day 2.md": section(1, "acs: 21") + section(2, "acs: 22"), "試合メモ/Day 1.md": section(1, "acs: 11") };
    expect((await collectPoints(memoryStore(files), "試合メモ/")).map((p) => p.label)).toEqual(["D1-1", "D2-1", "D2-2"]);
  });
  it("REQ-052 必須項目が欠けた試合も対象", async () => {
    const pts = await collectPoints(memoryStore({ "試合メモ/Day 1.md": section(1, "result: VICTORY") }), "試合メモ/");
    expect(pts).toHaveLength(1);
    expect(metricValue(pts[0], "acs")).toBeNull();
  });
  it("REQ-053 画面の構成", () => {
    const el = document.createElement("div");
    renderGraphView(el, [pt(1, 1, { acs: 1 })], STATE, [], noop);
    const order = Array.from(el.querySelector(".mm-graph")!.children).map((c) => c.className.split(" ")[0]);
    expect(order).toEqual(["mm-filter", "mm-chips", "mm-summary", "mm-charts", "mm-table"]);
  });
  it("REQ-054 絞り込み・指標の選択と設定への保存", async () => {
    expect(defaultMetrics()).toEqual(["ps", "kd", "dmg_r", "ability_r"]);
    expect(allMetrics([]).length).toBeGreaterThanOrEqual(18);
    const pts = [pt(1, 1, { agent: "セージ", map: "A" }), pt(1, 2, { agent: "ジェット", map: "B" }), pt(2, 1, { agent: "セージ", map: "B" })];
    expect(applyFilter(pts, { range: { kind: "recent", count: 2 }, agents: ["セージ"], maps: [] }).map((p) => p.label)).toEqual(["D2-1"]);
    let data: Record<string, unknown> = {};
    const kv = { load: async () => data, save: async (d: Record<string, unknown>) => { data = d; } };
    const saved = { ...STATE, metrics: ["acs"], filter: { range: { kind: "recent" as const, count: 5 }, agents: ["セージ"], maps: [] } };
    await saveGraphState(kv, saved);
    expect(await loadGraphState(kv)).toEqual(saved);
  });
  it("REQ-055 指標ごとの折れ線グラフ", () => {
    const pts = [pt(1, 1, { acs: 100, result: "VICTORY" }), pt(1, 2, { result: "DEFEAT" }), pt(1, 3, { acs: 200, result: "DEFEAT" }), pt(1, 4, { acs: 150, result: "DRAW" }), pt(1, 5, { acs: 120, result: "VICTORY" })];
    const m = buildChartModel(pts, "acs", { width: 600, movingAverage: true });
    expect(m.height).toBe(200);
    expect(m.segments.map((s) => s.length)).toEqual([1, 3]); // 値のない試合で線が切れる(0 として描かない)
    expect(m.yAxis.ticks).toHaveLength(3);
    expect(m.average?.label).toBe("平均 142.5");
    expect(m.movingAverage).toHaveLength(1);
    const svg = renderChartSvg(m);
    for (const c of ["mm-dot-win", "mm-dot-loss", "mm-dot-draw", "mm-avg"]) expect(svg).toContain(c);
    expect(svg).toContain("stroke-dasharray");
    expect(svg).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
    expect(buildChartModel(pts.slice(0, 4), "acs", { width: 600, movingAverage: true }).movingAverage).toBeNull();
  });
  it("REQ-056 まとめの数字", () => {
    const pts = [1, 2, 3].map((n) => pt(1, n, { result: "VICTORY", ps: 100, k: 10, d: 5 })).concat([pt(1, 4, { result: "DEFEAT", ps: 200 }), pt(1, 5, { result: "DRAW" })]);
    const s = computeSummary(pts);
    // 平均PS は avgPs(型は BD で追加するため、ここでは型に依存しない形で読む)
    expect([s.count, s.wins, s.losses, s.draws, s.winRate, (s as unknown as { avgPs: number | null }).avgPs, s.avgKd]).toEqual([5, 3, 1, 1, 75, 125, 2]);
    expect(s.recentDiff).toBeNull(); // 6試合未満
  });
  it.fails("REQ-047 「不明」はグラフと集計で欠損値として扱い、一覧表では「不明」と表示する [T-0199]", async () => {
    const files = { "試合メモ/Day 1.md": section(1, "ps: ?") + section(2, "ps: 100") };
    const pts = await collectPoints(memoryStore(files), "試合メモ/");
    expect(metricValue(pts[0], "ps")).toBeNull();
    expect(computeSummary(pts).avgPs).toBe(100); // 0 を混ぜない
    expect(buildChartModel(pts, "ps", OPT).segments.flat().length).toBe(1);
    const el = document.createElement("div");
    renderGraphView(el, pts, STATE, [], noop);
    expect(el.querySelector("table.mm-table tbody")?.textContent).toContain("不明");
  });
  it("REQ-057 操作(吹き出し・ジャンプ・並べ替え)", () => {
    const pts = [pt(2, 3, { acs: 57, agent: "セージ", result: "VICTORY", score_ally: 13, score_enemy: 2 }), pt(2, 4, { acs: 10 })];
    expect(buildChartModel(pts, "acs", OPT).dots[0].tooltip).toBe("Day2 3戦目 / セージ / VICTORY 13-2 / ACS 57");
    expect(sortPoints(pts, "acs", false)[0].matchNumber).toBe(3);
    const opened: [string, number][] = [];
    const el = document.createElement("div");
    renderGraphView(el, pts, STATE, [], { ...noop, onOpenMatch: (p, n) => opened.push([p, n]) });
    (el.querySelector("table.mm-table tbody tr") as HTMLElement).click();
    expect(opened).toEqual([["試合メモ/Day 2.md", 4]]); // 新しい試合が上
    (el.querySelector('th[data-sort="acs"]') as HTMLElement).click();
    expect(el.querySelector("table.mm-table tbody tr")?.textContent).toContain("D2-4");
  });
  it("REQ-058 自動再描画", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const d = createDebouncer(fn);
    d.call(); vi.advanceTimersByTime(300); d.call(); vi.advanceTimersByTime(300); d.call();
    vi.advanceTimersByTime(499);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
    expect(isTargetPath("試合メモ/sub/Day 1.md", "試合メモ/")).toBe(true);
    expect(isTargetPath("他/Day 1.md", "試合メモ/")).toBe(false);
  });
  it("REQ-059 表示の速さ", async () => {
    const files: Record<string, string> = {};
    for (let d = 1; d <= 50; d++) files[`試合メモ/Day ${d}.md`] = Array.from({ length: 10 }, (_, i) => section(i + 1, `result: VICTORY\nscore: 13-${i}\nagent: セージ\nacs: ${100 + i}\nkda: ${i}/5/3\ndmg_r: 80.5`)).join("\n");
    const t0 = performance.now();
    const pts = await collectPoints(memoryStore(files), "試合メモ/");
    const el = document.createElement("div");
    renderGraphView(el, pts, STATE, [], noop);
    const ms = performance.now() - t0;
    expect(pts).toHaveLength(500);
    expect(ms).toBeLessThan(1000);
  });
  it("REQ-060 データがないときの表示", () => {
    const empty = document.createElement("div");
    renderGraphView(empty, [], STATE, [], noop);
    expect(empty.textContent).toContain("まだスコアボードのある試合がありません");
    expect(empty.querySelector("button.mm-record")).not.toBeNull();
    const none = document.createElement("div");
    renderGraphView(none, [pt(1, 1, { acs: 1 })], { ...STATE, metrics: ["ability_r"] }, [], noop);
    expect(none.querySelector(".mm-chart-card")?.textContent).toContain("記録なし");
    const one = buildChartModel([pt(1, 1, { acs: 5 })], "acs", OPT);
    expect(one.dots).toHaveLength(1);
    expect(one.segments.every((s) => s.length < 2)).toBe(true);
  });
});
