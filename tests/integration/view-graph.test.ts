// 結合テスト: スコアボード表示とグラフ画面(基本設計 docs/design/basic/view-graph.md)
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, expect, it, vi } from "vitest";
import { parseScoreboard } from "../../src/core/scoreboard";
import { buildCardModel, buildMatchCompare, resultClass } from "../../src/view/card";
import { allMetrics, applyFilter, collectPoints, defaultMetrics, metricValue, sortPoints } from "../../src/graph/aggregate";
import { buildChartModel, buildOverlayModel, computeAxis, renderChartSvg, renderOverlaySvg, xTickLabels } from "../../src/graph/chart";
import { LOWER_IS_BETTER, classifyCell, correlationMatrix, metricStats } from "../../src/graph/stats";
import { buildRadarModel, defaultRadar, renderRadarSvg } from "../../src/graph/radar";
import { computeSummary } from "../../src/graph/summary";
import { createDebouncer, defaultDashboard, isTargetPath, loadDashboardState, loadGraphState, saveDashboardState, saveGraphState } from "../../src/graph/refresh";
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
  it("buildCardModel: 3段のモデルと「読めない行があります(N行目)」を作る", () => {
    const m = buildCardModel({ values: { custom: {}, result: "VICTORY", score_ally: 13, score_enemy: 2, k: 1, d: 8, a: 7 }, unknownLines: [], unreadable: [{ line: 3, text: "x" }], legacy: false });
    expect(m.header.score).toBe("13-2");
    expect(m.main.kda).toBe("1/8/7");
    expect(m.unreadableNotice).toBe("読めない行があります(3行目)");
  });
  it("resultClass: 勝ち・負け・引き分けで別のクラスを返す", () => {
    expect(new Set([resultClass("VICTORY"), resultClass("DEFEAT"), resultClass("DRAW")]).size).toBe(3);
  });
});

describe("棒グラフ(REQ-061)", () => {
  it("buildChartModel(kind: bar): 値のある試合だけ棒にし、縦軸の下端は0、結果で色を決める", () => {
    const pts = [pt(1, 1, { ps: 10, result: "VICTORY" }), pt(1, 2, {}), pt(1, 3, { ps: 30, result: "DEFEAT" })];
    const m = buildChartModel(pts, "ps", { width: 600, movingAverage: true, kind: "bar" });
    expect(m.kind).toBe("bar");
    expect(m.bars).toHaveLength(2);
    expect(m.dots).toEqual([]);
    expect(m.segments).toEqual([]);
    expect(m.movingAverage).toBeNull();
    expect(m.yAxis.min).toBe(0);
    expect(m.bars[1].height).toBeGreaterThan(m.bars[0].height);
    expect(m.bars.map((b) => b.matchNumber)).toEqual([1, 3]);
    expect(m.bars[0].tooltip).toContain("PS 10");
    expect(m.average).not.toBeNull();
  });
  it("renderChartSvg: 棒は rect.mm-bar(結果のクラス、data-path・data-match、title)で描き、点は描かない", () => {
    const pts = [pt(1, 1, { ps: 10, result: "VICTORY" }), pt(1, 2, { ps: 30, result: "DEFEAT" })];
    const svg = renderChartSvg(buildChartModel(pts, "ps", { width: 600, movingAverage: false, kind: "bar" }));
    expect(svg.match(/<rect class="mm-bar /g)).toHaveLength(2);
    expect(svg).toContain("mm-bar-win");
    expect(svg).toContain("mm-bar-loss");
    expect(svg).toContain('data-match="2"');
    expect(svg).not.toContain("<circle");
    expect(svg).toContain('class="mm-avg"');
  });
  it("buildChartModel(kind 省略): 折れ線のまま(bars は空)", () => {
    const m = buildChartModel([pt(1, 1, { ps: 10 })], "ps", { width: 600, movingAverage: false });
    expect(m.kind).toBe("line");
    expect(m.bars).toEqual([]);
  });
});

describe("レーダーチャート(REQ-062)", () => {
  const PTS = [pt(1, 1, { ps: 100, k: 2, d: 1, result: "VICTORY" }), pt(1, 2, { ps: 200, k: 1, d: 1, result: "DEFEAT" })];
  it("defaultRadar: PS・K/D・ダメージ/R・アビリティ/R・トレード/R・アシスト/R、直近5試合、選んだ試合なし", () => {
    expect(defaultRadar()).toEqual({ metrics: ["ps", "kd", "dmg_r", "ability_r", "trade_r", "assist_r"], recent: 5, match: null });
  });
  it("buildRadarModel: 軸ごとに最大値を100%にそろえ、全体の平均・直近N試合の平均を作る", () => {
    const m = buildRadarModel(PTS, { metrics: ["ps", "kd", "dmg_r"], recent: 1, match: null });
    expect(m.axes.map((a) => a.id)).toEqual(["ps", "kd", "dmg_r"]);
    expect(m.axes[0].max).toBe(200);
    expect(m.axes[2].max).toBe(0); // 値のない軸
    const s = (key: string) => m.series.find((x) => x.key === key)?.values;
    expect(s("all")).toEqual([0.75, 0.75, 0]); // PS 平均150÷200、K/D 平均 1.5÷2(= (2+1)/2 ÷ 2)
    expect(s("recent")).toEqual([1, 0.5, 0]); // 直近1試合: PS 200÷200、K/D 1÷2
    expect(s("match")).toBeUndefined();
  });
  it("buildRadarModel: 選んだ試合(パス#N戦目)の系列を重ね、直近Nが試合数を超えたら全試合", () => {
    const m = buildRadarModel(PTS, { metrics: ["ps", "kd", "dmg_r"], recent: 9, match: "試合メモ/Day 1.md#1" });
    expect(m.series.find((x) => x.key === "match")?.values).toEqual([0.5, 1, 0]);
    expect(m.series.find((x) => x.key === "recent")?.values).toEqual(m.series.find((x) => x.key === "all")?.values);
    expect(buildRadarModel(PTS, { metrics: ["ps", "kd", "dmg_r"], recent: 1, match: "none#9" }).series.find((x) => x.key === "match")).toBeUndefined();
  });
  it("renderRadarSvg: 軸のラベル、系列の polygon と data-values を描く", () => {
    const svg = renderRadarSvg(buildRadarModel(PTS, { metrics: ["ps", "kd", "dmg_r"], recent: 1, match: null }));
    expect(svg.match(/class="mm-radar-label"/g)).toHaveLength(3);
    expect(svg).toContain('class="mm-radar-all"');
    expect(svg).toContain('data-values="0.75,0.75,0"');
    expect(svg).toContain('data-values="1,0.5,0"');
    expect(svg).not.toContain("mm-radar-match");
  });
});

describe("ダッシュボードの統計・相関・色分け・期間・重ね合わせ(REQ-101〜107)", () => {
  const P5 = [100, 100, 100, 100, 500].map((ps, i) => pt(1, i + 1, { ps, d: ps === 500 ? 2 : 10 }));
  it.fails("metricStats: 値のある試合の数・平均・標準偏差(母集団) [T-0243]", () => {
    const s = metricStats(P5, "ps");
    expect([s.n, s.mean, s.std]).toEqual([5, 180, 160]);
    expect(metricStats([pt(1, 1, { ps: 5 })], "ps")).toEqual({ n: 1, mean: 5, std: null });
    expect(metricStats([pt(1, 1, {})], "ps")).toEqual({ n: 0, mean: null, std: null });
  });
  it.fails("correlationMatrix: ピアソンの r と試合数。3試合未満の組は null [T-0243]", () => {
    const pts = [1, 2, 3, 4].map((n) => pt(1, n, { ps: n * 100, k: n, d: 10 - n * 2, ...(n <= 2 ? { trade_r: n / 10 } : {}) }));
    const m = correlationMatrix(pts, ["ps", "k", "d", "trade_r", "dmg_r"]);
    expect(m.metrics.map((x) => x.id)).toEqual(["ps", "k", "d", "trade_r", "dmg_r"]);
    const r = (a: number, b: number) => m.r[a][b];
    expect(r(0, 1)).toBeCloseTo(1, 10);
    expect(r(0, 2)).toBeCloseTo(-1, 10);
    expect(r(0, 0)).toBe(1);
    expect(r(0, 3)).toBeNull();
    expect(r(0, 4)).toBeNull();
    expect(m.n[0][1]).toBe(4);
    expect(m.n[0][3]).toBe(2);
    expect(r(0, 1)).toBe(r(1, 0)); // 対称
  });
  it.fails("correlationMatrix: 片方の値が全部同じ(分散0)の組は null [T-0243]", () => {
    const pts = [1, 2, 3].map((n) => pt(1, n, { ps: n * 10, k: 5 }));
    expect(correlationMatrix(pts, ["ps", "k"]).r[0][1]).toBeNull();
  });
  it.fails("classifyCell: 平均との差で good・bad、良いほうに標準偏差1つ分以上なら strong、小さいほうが良い指標は逆 [T-0243]", () => {
    const st = metricStats(P5, "ps");
    expect(classifyCell(500, st)).toEqual({ tone: "good", strong: true });
    expect(classifyCell(100, st)).toEqual({ tone: "bad", strong: false });
    expect(classifyCell(180, st)).toEqual({ tone: "neutral", strong: false });
    expect(classifyCell(null, st)).toEqual({ tone: "neutral", strong: false });
    const d = metricStats(P5, "d");
    expect(classifyCell(2, d, true)).toEqual({ tone: "good", strong: true });
    expect(classifyCell(10, d, true)).toEqual({ tone: "bad", strong: false });
    expect(LOWER_IS_BETTER).toEqual(["d", "death_r"]);
    expect(classifyCell(5, { n: 1, mean: 5, std: null })).toEqual({ tone: "neutral", strong: false });
    expect(classifyCell(9, { n: 3, mean: 5, std: 0 })).toEqual({ tone: "good", strong: false }); // 標準偏差0は太字にしない
  });
  it.fails("applyFilter: Day の範囲(from〜to。逆なら入れ替え) [T-0243]", () => {
    const pts = [1, 2, 3, 4].map((d) => pt(d, 1, { ps: d }));
    expect(applyFilter(pts, { range: { kind: "days", from: 2, to: 3 }, agents: [], maps: [] }).map((p) => p.day)).toEqual([2, 3]);
    expect(applyFilter(pts, { range: { kind: "days", from: 3, to: 2 }, agents: [], maps: [] }).map((p) => p.day)).toEqual([2, 3]);
  });
  it.fails("buildOverlayModel: 試合ごとに特徴量の数だけ棒を作り、各特徴量は最大値が100%で、値のない棒は作らない [T-0243]", () => {
    const pts = [pt(1, 1, { ps: 100, dmg_r: 50 }), pt(1, 2, { ps: 200, dmg_r: 100 }), pt(1, 3, { ps: 150 })];
    const m = buildOverlayModel(pts, ["ps", "dmg_r"], { width: 600 });
    expect(m.bars).toHaveLength(5);
    const h = (id: string) => m.bars.filter((b) => b.metric === id).map((b) => b.height);
    expect(Math.max(...h("ps"))).toBeCloseTo(Math.max(...h("dmg_r")), 5);
    expect(h("ps")[0] / h("ps")[1]).toBeCloseTo(0.5, 5);
    expect(m.series.map((s) => s.id)).toEqual(["ps", "dmg_r"]);
    expect(new Set(m.series.map((s) => s.color)).size).toBe(2);
    expect(m.bars[0].tooltip).toContain("PS");
    expect(m.bars[0].tooltip).toContain("100");
    expect(m.empty).toBe(false);
    expect(buildOverlayModel([pt(1, 1, {})], ["ps"], { width: 600 }).empty).toBe(true);
  });
  it.fails("renderOverlaySvg: rect.mm-overlay-bar に data-metric・data-path・data-match・title を付ける [T-0243]", () => {
    const svg = renderOverlaySvg(buildOverlayModel([pt(1, 1, { ps: 100 }), pt(1, 2, { ps: 200 })], ["ps"], { width: 600 }));
    expect(svg.match(/<rect class="mm-overlay-bar"/g)).toHaveLength(2);
    expect(svg).toContain('data-metric="ps"');
    expect(svg).toContain('data-match="2"');
    expect(svg).toMatch(/<title>[^<]*PS/);
  });
  it.fails("defaultDashboard・loadDashboardState・saveDashboardState: 保存・復元し、壊れた値は初期値で補う [T-0243]", async () => {
    let data: Record<string, unknown> = {};
    const kv: KeyValueStore = { load: async () => data, save: async (d) => { data = d; } };
    const d = defaultDashboard();
    expect([d.filter.range.kind, d.trend.overlay]).toEqual(["all", false]);
    expect(d.trend.metrics.length).toBeGreaterThan(0);
    expect(d.heatmap.metrics.length).toBeGreaterThan(2);
    const saved = { ...d, filter: { range: { kind: "days" as const, from: 2, to: 4 }, agents: ["セージ"], maps: [] }, trend: { metrics: ["ps", "kd"], overlay: true }, heatmap: { metrics: ["ps", "k", "d"] }, table: { metrics: ["ps"] } };
    await saveDashboardState(kv, saved);
    expect(await loadDashboardState(kv)).toEqual(saved);
    const broken = await loadDashboardState({ load: async () => ({ dashboardState: { ...saved, filter: 5, trend: { metrics: "x", overlay: 1 } } }), save: async () => {} });
    expect(broken.filter).toEqual(d.filter);
    expect(broken.trend).toEqual(d.trend);
    expect(broken.heatmap).toEqual(saved.heatmap); // 壊れていない項目は保つ
  });
});

describe("棒・レーダーの状態の保存(REQ-063)", () => {
  it("saveGraphState / loadGraphState: chartKinds と radar を保存して復元し、壊れた値は取り除く", async () => {
    let data: Record<string, unknown> = {};
    const kv: KeyValueStore = { load: async () => data, save: async (d) => { data = d; } };
    const base = { filter: { range: { kind: "all" as const }, agents: [], maps: [] }, metrics: ["ps"], movingAverage: false };
    const saved = { ...base, chartKinds: { ps: "bar" as const }, radar: { metrics: ["ps", "kd", "trade_r"], recent: 3, match: "p#2" } };
    await saveGraphState(kv, saved);
    expect(await loadGraphState(kv)).toEqual(saved);
    const broken = { graphState: { ...base, chartKinds: 5, radar: { metrics: "x", recent: "y" } } };
    const loaded = await loadGraphState({ load: async () => broken, save: async () => {} });
    expect(loaded.chartKinds).toBeUndefined();
    expect(loaded.radar).toBeUndefined();
    expect(loaded.metrics).toEqual(["ps"]);
  });
});

describe("PS・trade の表示と集計(REQ-044, 054, 056, 057)", () => {
  it("buildCardModel: 中の段に ps を出す", () => {
    expect(buildCardModel(parseScoreboard("ps: 57\nacs: 40\nkda: 1/8/7")).main).toMatchObject({ ps: 57, acs: 40, kda: "1/8/7" });
  });
  it("defaultMetrics / allMetrics: 初期は ps・kd・dmg_r・ability_r で、trade を含む", () => {
    expect(defaultMetrics()).toEqual(["ps", "kd", "dmg_r", "ability_r"]);
    expect(allMetrics([]).map((m) => m.id)).toContain("trade");
  });
  it("computeSummary: avgPs と recentDiff.ps を計算する", () => {
    const pts = [1, 2, 3, 4, 5, 6].map((n) => pt(1, n, { ps: n <= 5 ? 100 : 160 }));
    const s = computeSummary(pts);
    expect(s.avgPs).toBe(110);
    expect(s.recentDiff?.ps).toBeCloseTo(2, 5); // 直近5試合(2〜6)の平均 112 − 全体の平均 110
  });
  it("sortPoints: ps で並べ替えられる", () => {
    const pts = [pt(1, 1, { ps: 10 }), pt(1, 2, { ps: 30 }), pt(1, 3, { ps: 20 })];
    expect(sortPoints(pts, "ps", false).map((p) => p.matchNumber)).toEqual([2, 3, 1]);
  });
});

describe("不明の表示と集計(REQ-047)", () => {
  it("buildCardModel: 不明のキーを unknown に入れ、値は入れない", () => {
    const m = buildCardModel(parseScoreboard("result: ?\nps: ?\nkda: 1/8/7"));
    expect(m.unknown).toEqual(expect.arrayContaining(["result", "ps"]));
    expect(m.main.ps).toBeUndefined();
    expect(m.header.result).toBeUndefined();
  });
  it("metricValue: 不明は欠損値(null)、集計は値のある試合だけ", () => {
    const a = { ...pt(1, 1, {}), values: parseScoreboard("ps: ?").values };
    const b = pt(1, 2, { ps: 100 });
    expect(metricValue(a, "ps")).toBeNull();
    expect(computeSummary([a, b]).avgPs).toBe(100);
  });
});

describe("試合と Day の平均の比較(REQ-048)", () => {
  it("buildMatchCompare: この試合の値・Day の平均・差を指標ごとに返し、値のない指標は null、不明は unknown", () => {
    const day = [pt(1, 1, { ps: 100 }), pt(1, 2, { ps: 200, unknown: ["trade_r"] }), pt(1, 3, { ps: 300 })];
    const m = buildMatchCompare(day, 2);
    expect(m.rows.map((r) => r.id)).toEqual(["ps", "kd", "dmg_r", "ability_r", "trade_r", "assist_r"]);
    const ps = m.rows.find((r) => r.id === "ps")!;
    expect([ps.value, ps.dayAvg, ps.diff, ps.unknown]).toEqual([200, 200, 0, false]);
    const kd = m.rows.find((r) => r.id === "kd")!;
    expect([kd.value, kd.dayAvg, kd.diff]).toEqual([null, null, null]);
    expect(m.rows.find((r) => r.id === "trade_r")?.unknown).toBe(true);
  });
  it("buildMatchCompare: レーダーは Day の平均とこの試合の系列を持ち、各軸は Day の最大値が100%", () => {
    const m = buildMatchCompare([pt(1, 1, { ps: 100 }), pt(1, 2, { ps: 200 })], 2);
    const s = (key: string) => m.radar.series.find((x) => x.key === key)?.values[0];
    expect(s("all")).toBe(0.75);
    expect(s("match")).toBe(1);
    expect(m.radar.axes[0]).toMatchObject({ id: "ps", max: 200 });
  });
  it("buildMatchCompare: 該当する試合がなければ value はすべて null", () => {
    expect(buildMatchCompare([pt(1, 1, { ps: 100 })], 9).rows.every((r) => r.value === null)).toBe(true);
  });
});

describe("集計・絞り込み・指標(REQ-050〜054, 057)", () => {
  it("allMetrics / defaultMetrics: 全指標と初期の4指標", () => {
    expect(defaultMetrics()).toEqual(["ps", "kd", "dmg_r", "ability_r"]);
    expect(allMetrics(["ヘッドショット"]).map((m) => m.id)).toContain("custom.ヘッドショット");
  });
  it("metricValue: 欠けた値は null、K/D は自動計算", () => {
    expect(metricValue(POINTS[1], "acs")).toBeNull();
    expect(metricValue(POINTS[0], "kd")).toBe(2);
  });
  it("collectPoints: サブフォルダも含め、Day 番号順に MatchPoint にする", async () => {
    const note = "## 1戦目\n```scoreboard\nresult: VICTORY\nacs: 100\n```\n";
    const files: Record<string, string> = { "試合メモ/Day 2.md": note, "試合メモ/sub/Day 1.md": note };
    const store: NoteStore = { listNotes: async () => Object.keys(files), read: async (p) => files[p], create: async () => {}, process: async () => {} };
    expect((await collectPoints(store, "試合メモ/")).map((p) => p.label)).toEqual(["D1-1", "D2-1"]);
  });
  it("applyFilter: 直近N試合・Day・エージェントで絞り込む", () => {
    expect(applyFilter(POINTS, { range: { kind: "recent", count: 2 }, agents: [], maps: [] })).toHaveLength(2);
    expect(applyFilter(POINTS, { range: { kind: "all" }, agents: ["セージ"], maps: [] })).toHaveLength(2);
  });
  it("sortPoints: 既定は新しい試合が上、列で並べ替えられる", () => {
    expect(sortPoints(POINTS, "match", false)[0].label).toBe("D2-1");
  });
});

describe("グラフ(REQ-055, 060)", () => {
  it("computeAxis: 幅の10%を足し、下端は0未満にならず、全部同じ値は±1", () => {
    expect(computeAxis([5, 5]).min).toBe(4);
    expect(computeAxis([0, 10]).min).toBe(0);
    expect(computeAxis([0, 10]).ticks).toHaveLength(3);
  });
  it("xTickLabels: 最初と最後は必ず出し、360px 未満は出さない", () => {
    const labels = xTickLabels(POINTS, 800);
    expect(labels[0]).toBe("D1-1");
    expect(labels[2]).toBe("D2-1");
    expect(xTickLabels(POINTS, 300).every((l) => l === null)).toBe(true);
  });
  it("buildChartModel: 値のない試合で線が切れ、平均線を持つ", () => {
    const m = buildChartModel(POINTS, "acs", { width: 600, movingAverage: false });
    expect(m.segments).toHaveLength(2);
    expect(m.average?.label).toContain("175");
  });
  it("renderChartSvg: SVG 文字列を返す", () => {
    expect(renderChartSvg(buildChartModel(POINTS, "acs", { width: 600, movingAverage: false }))).toMatch(/^<svg/);
  });
});

describe("まとめの数字と更新(REQ-054, 056, 058)", () => {
  it("computeSummary: 試合数・勝率(引き分け除く)・平均", () => {
    const s = computeSummary(POINTS);
    expect([s.count, s.wins, s.losses, s.draws, s.winRate]).toEqual([3, 1, 1, 1, 50]);
    expect(s.avgAcs).toBe(175);
  });
  it("createDebouncer: 最後の呼び出しから500ms後に1回だけ実行する", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const d = createDebouncer(fn);
    d.call(); vi.advanceTimersByTime(300); d.call(); vi.advanceTimersByTime(300); d.call();
    vi.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
  it("isTargetPath: 保存先フォルダの中(サブフォルダ込み)だけが対象", () => {
    expect(isTargetPath("試合メモ/sub/Day 1.md", "試合メモ/")).toBe(true);
    expect(isTargetPath("その他/Day 1.md", "試合メモ/")).toBe(false);
  });
  it("loadGraphState / saveGraphState: 絞り込みと指標を保存して復元する", async () => {
    let data: Record<string, unknown> = {};
    const store: KeyValueStore = { load: async () => data, save: async (d) => { data = d; } };
    const state = { filter: { range: { kind: "recent" as const, count: 5 }, agents: [], maps: [] }, metrics: ["acs"], movingAverage: true };
    await saveGraphState(store, state);
    expect(await loadGraphState(store)).toEqual(state);
  });
});
