// 結合テスト: スコアボード表示とグラフ画面(基本設計 docs/design/basic/view-graph.md)
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, expect, it, vi } from "vitest";
import { buildCardModel, resultClass } from "../../src/view/card";
import { allMetrics, applyFilter, collectPoints, defaultMetrics, metricValue, sortPoints } from "../../src/graph/aggregate";
import { buildChartModel, computeAxis, renderChartSvg, xTickLabels } from "../../src/graph/chart";
import { computeSummary } from "../../src/graph/summary";
import { createDebouncer, isTargetPath, loadGraphState, saveGraphState } from "../../src/graph/refresh";
import type { MatchPoint } from "../../src/graph/types";
import type { NoteStore } from "../../src/core/types";
import type { KeyValueStore } from "../../src/wizard/types";

const pt = (day: number, n: number, v: Partial<MatchPoint["values"]>): MatchPoint => ({
  day, matchNumber: n, path: `試合メモ/Day ${day}.md`, label: `D${day}-${n}`, values: { custom: {}, ...v },
});
const POINTS = [
  pt(1, 1, { result: "VICTORY", acs: 200, k: 10, d: 5, agent: "セージ" }),
  pt(1, 2, { result: "DEFEAT", k: 3, d: 9, agent: "ジェット" }),
  pt(2, 1, { result: "DRAW", acs: 150, k: 8, d: 8, agent: "セージ" }),
];

describe("カード表示(REQ-042, 044, 045)", () => {
  it.fails("buildCardModel: 3段のモデルと「読めない行があります(N行目)」を作る [T-0008]", () => {
    const m = buildCardModel({ values: { custom: {}, result: "VICTORY", score_ally: 13, score_enemy: 2, k: 1, d: 8, a: 7 }, unknownLines: [], unreadable: [{ line: 3, text: "x" }], legacy: false });
    expect(m.header.score).toBe("13-2");
    expect(m.main.kda).toBe("1/8/7");
    expect(m.unreadableNotice).toBe("読めない行があります(3行目)");
  });
  it.fails("resultClass: 勝ち・負け・引き分けで別のクラスを返す [T-0008]", () => {
    expect(new Set([resultClass("VICTORY"), resultClass("DEFEAT"), resultClass("DRAW")]).size).toBe(3);
  });
});

describe("集計・絞り込み・指標(REQ-050〜054, 057)", () => {
  it.fails("allMetrics / defaultMetrics: 全指標と初期の4指標 [T-0008]", () => {
    expect(defaultMetrics()).toEqual(["acs", "kd", "dmg_r", "ability_r"]);
    expect(allMetrics(["ヘッドショット"]).map((m) => m.id)).toContain("custom.ヘッドショット");
  });
  it.fails("metricValue: 欠けた値は null、K/D は自動計算 [T-0008]", () => {
    expect(metricValue(POINTS[1], "acs")).toBeNull();
    expect(metricValue(POINTS[0], "kd")).toBe(2);
  });
  it.fails("collectPoints: サブフォルダも含め、Day 番号順に MatchPoint にする [T-0008]", async () => {
    const note = "## 1戦目\n```scoreboard\nresult: VICTORY\nacs: 100\n```\n";
    const files: Record<string, string> = { "試合メモ/Day 2.md": note, "試合メモ/sub/Day 1.md": note };
    const store: NoteStore = { listNotes: async () => Object.keys(files), read: async (p) => files[p], create: async () => {}, process: async () => {} };
    expect((await collectPoints(store, "試合メモ/")).map((p) => p.label)).toEqual(["D1-1", "D2-1"]);
  });
  it.fails("applyFilter: 直近N試合・Day・エージェントで絞り込む [T-0008]", () => {
    expect(applyFilter(POINTS, { range: { kind: "recent", count: 2 }, agents: [], maps: [] })).toHaveLength(2);
    expect(applyFilter(POINTS, { range: { kind: "all" }, agents: ["セージ"], maps: [] })).toHaveLength(2);
  });
  it.fails("sortPoints: 既定は新しい試合が上、列で並べ替えられる [T-0008]", () => {
    expect(sortPoints(POINTS, "match", false)[0].label).toBe("D2-1");
  });
});

describe("グラフ(REQ-055, 060)", () => {
  it.fails("computeAxis: 幅の10%を足し、下端は0未満にならず、全部同じ値は±1 [T-0008]", () => {
    expect(computeAxis([5, 5]).min).toBe(4);
    expect(computeAxis([0, 10]).min).toBe(0);
    expect(computeAxis([0, 10]).ticks).toHaveLength(3);
  });
  it.fails("xTickLabels: 最初と最後は必ず出し、360px 未満は出さない [T-0008]", () => {
    const labels = xTickLabels(POINTS, 800);
    expect(labels[0]).toBe("D1-1");
    expect(labels[2]).toBe("D2-1");
    expect(xTickLabels(POINTS, 300).every((l) => l === null)).toBe(true);
  });
  it.fails("buildChartModel: 値のない試合で線が切れ、平均線を持つ [T-0008]", () => {
    const m = buildChartModel(POINTS, "acs", { width: 600, movingAverage: false });
    expect(m.segments).toHaveLength(2);
    expect(m.average?.label).toContain("175");
  });
  it.fails("renderChartSvg: SVG 文字列を返す [T-0008]", () => {
    expect(renderChartSvg(buildChartModel(POINTS, "acs", { width: 600, movingAverage: false }))).toMatch(/^<svg/);
  });
});

describe("まとめの数字と更新(REQ-054, 056, 058)", () => {
  it.fails("computeSummary: 試合数・勝率(引き分け除く)・平均 [T-0008]", () => {
    const s = computeSummary(POINTS);
    expect([s.count, s.wins, s.losses, s.draws, s.winRate]).toEqual([3, 1, 1, 1, 50]);
    expect(s.avgAcs).toBe(175);
  });
  it.fails("createDebouncer: 最後の呼び出しから500ms後に1回だけ実行する [T-0008]", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const d = createDebouncer(fn);
    d.call(); vi.advanceTimersByTime(300); d.call(); vi.advanceTimersByTime(300); d.call();
    vi.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
  it.fails("isTargetPath: 保存先フォルダの中(サブフォルダ込み)だけが対象 [T-0008]", () => {
    expect(isTargetPath("試合メモ/sub/Day 1.md", "試合メモ/")).toBe(true);
    expect(isTargetPath("その他/Day 1.md", "試合メモ/")).toBe(false);
  });
  it.fails("loadGraphState / saveGraphState: 絞り込みと指標を保存して復元する [T-0008]", async () => {
    let data: Record<string, unknown> = {};
    const store: KeyValueStore = { load: async () => data, save: async (d) => { data = d; } };
    const state = { filter: { range: { kind: "recent" as const, count: 5 }, agents: [], maps: [] }, metrics: ["acs"], movingAverage: true };
    await saveGraphState(store, state);
    expect(await loadGraphState(store)).toEqual(state);
  });
});
