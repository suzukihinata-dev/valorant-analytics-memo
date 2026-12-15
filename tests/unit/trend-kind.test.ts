// @vitest-environment happy-dom
// REQ-112 推移グラフの折れ線と棒の切り替え・アウトパフォームの強調(T-0266)
import { describe, expect, it } from "vitest";
import { buildChartModel, buildOverlayModel, renderChartSvg, renderOverlaySvg } from "../../src/graph/chart";
import { loadDashboardState, saveDashboardState } from "../../src/graph/refresh";
import { renderDashboard } from "../../src/shell/dom";
import type { DashboardState, MatchPoint } from "../../src/graph/types";
import { pastMatches } from "../history-helper";

const pt = (n: number, v: object): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, ...v } as MatchPoint["values"] });
// PS は最後だけ突出、デスは最後だけ極端に少ない(小さいほうが良い)
const pts = [100, 100, 100, 100, 500].map((ps, i) => pt(i + 1, { ps, d: i === 4 ? 2 : 10, dmg_r: ps / 2, result: "VICTORY", agent: "セージ" }));
// 強調はその試合より前の全履歴の同じ指標で判定し、先頭20試合は判定対象外(T-0469)。基準になる過去20試合を履歴の前に置く
const past = pastMatches((i) => ({ ps: i % 2 ? 110 : 90, d: i % 2 ? 11 : 9, dmg_r: i % 2 ? 55 : 45, result: "VICTORY", agent: "セージ" }));
const history = [...past, ...pts];
const W = { width: 600, movingAverage: false };

describe("buildChartModel の highlight", () => {
  it("折れ線: 平均より標準偏差1つ分以上良い点だけ outperform", () => {
    expect(buildChartModel(pts, "ps", { ...W, kind: "line", highlight: true, history }).dots.map((d) => d.outperform)).toEqual([false, false, false, false, true]);
  });
  it("棒: 同じ判定。デス数は小さいほうが良いので、少ない試合が outperform", () => {
    expect(buildChartModel(pts, "ps", { ...W, kind: "bar", highlight: true, history }).bars.map((b) => b.outperform)).toEqual([false, false, false, false, true]);
    expect(buildChartModel(pts, "d", { ...W, kind: "bar", highlight: true, history }).bars.map((b) => b.outperform)).toEqual([false, false, false, false, true]);
  });
  it("表示する試合が履歴の一部でも、履歴の過去の値で判定する。履歴がなければ表示する試合を履歴とし、20試合に満たなければ強調しない(T-0469)", () => {
    expect(buildChartModel(pts.slice(3), "ps", { ...W, kind: "line", highlight: true, history }).dots.map((d) => d.outperform)).toEqual([false, true]);
    expect(buildChartModel(pts, "ps", { ...W, kind: "line", highlight: true }).dots.some((d) => d.outperform || d.underperform)).toBe(false);
    const flat = [...pastMatches((i) => ({ ps: 100 + 0 * i })), ...pts]; // 過去の値がすべて同じ(標準偏差0)
    expect(buildChartModel(pts, "ps", { ...W, kind: "line", highlight: true, history: flat }).dots.some((d) => d.outperform || d.underperform)).toBe(false);
  });
  it("highlight なし(スコアの推移の画面)では印を付けない", () => {
    expect(buildChartModel(pts, "ps", { ...W, kind: "line" }).dots.every((d) => !d.outperform)).toBe(true);
    expect(buildChartModel(pts, "ps", { ...W, kind: "bar" }).bars.every((b) => !b.outperform)).toBe(true);
  });
  it("値のない試合・標準偏差が出せないときは強調しない", () => {
    expect(buildChartModel([pt(1, { ps: 100 })], "ps", { ...W, kind: "line", highlight: true }).dots[0].outperform).toBe(false);
    expect(buildChartModel(pts.map((p) => ({ ...p, values: { ...p.values, ps: 100 } })), "ps", { ...W, kind: "line", highlight: true }).dots.some((d) => d.outperform)).toBe(false);
  });
});
describe("renderChartSvg の強調", () => {
  const svg = (kind: "line" | "bar") => {
    const el = document.createElement("div");
    el.innerHTML = renderChartSvg(buildChartModel(pts, "ps", { ...W, kind, highlight: true, history }));
    return el;
  };
  it("折れ線の点は半径5、アウトパフォームは8で mm-dot-out", () => {
    const dots = Array.from(svg("line").querySelectorAll("circle.mm-dot"));
    expect(dots.map((d) => d.getAttribute("r"))).toEqual(["5", "5", "5", "5", "8"]);
    expect(dots.map((d) => d.classList.contains("mm-dot-out"))).toEqual([false, false, false, false, true]);
  });
  it("棒はアウトパフォームに mm-bar-out(枠線)", () => {
    const bars = Array.from(svg("bar").querySelectorAll("rect.mm-bar"));
    expect(bars.map((b) => b.classList.contains("mm-bar-out"))).toEqual([false, false, false, false, true]);
    expect(bars[4].getAttribute("stroke")).not.toBeNull();
    expect(bars[0].getAttribute("stroke")).toBeNull();
  });
});
describe("重ね合わせ", () => {
  const model = (kind?: "bar" | "line") => buildOverlayModel(pts, ["ps", "dmg_r"], { width: 600, kind, highlight: true, history });
  it("バー: 棒に outperform が付く(特徴量ごとの判定)", () => {
    const m = model();
    expect(m.kind).toBe("bar");
    expect(m.bars.filter((b) => b.outperform).map((b) => `${b.metric}:${b.matchNumber}`)).toEqual(["ps:5", "dmg_r:5"]);
  });
  it("折れ線: 特徴量ごとの線(mm-overlay-line)と点(mm-overlay-dot。アウトパフォームは大きい)", () => {
    const el = document.createElement("div");
    el.innerHTML = renderOverlaySvg(model("line"));
    expect(el.querySelectorAll("rect.mm-overlay-bar")).toHaveLength(0);
    expect(Array.from(el.querySelectorAll("polyline.mm-overlay-line")).map((l) => l.getAttribute("data-metric"))).toEqual(["ps", "dmg_r"]);
    const dots = Array.from(el.querySelectorAll('circle.mm-overlay-dot[data-metric="ps"]'));
    expect(dots.map((d) => d.getAttribute("r"))).toEqual(["4", "4", "4", "4", "7"]);
    expect(dots[0].querySelector("title")?.textContent).toContain("PS");
    expect(dots[4].getAttribute("data-match")).toBe("5");
  });
  it("折れ線は値のない試合で線を切る", () => {
    const gap = pts.map((p, i) => (i === 2 ? { ...p, values: { ...p.values, ps: undefined } } : p));
    const el = document.createElement("div");
    el.innerHTML = renderOverlaySvg(buildOverlayModel(gap, ["ps"], { width: 600, kind: "line" }));
    expect(el.querySelectorAll("polyline.mm-overlay-line")).toHaveLength(2); // 1-2戦目と4-5戦目
  });
});
describe("ダッシュボード", () => {
  const ST = (kind?: "bar" | "line", overlay = false): DashboardState => ({
    filter: { range: { kind: "day", day: 1 }, agents: [], maps: [], performance: "all" }, // 過去20試合(Day 0)は表示しないが、判定の基準にする
    trend: { metrics: ["ps"], overlay, ...(kind ? { kind } : {}) }, heatmap: { metrics: ["ps", "k"] }, table: { metrics: ["ps"] },
  });
  const mount = (st: DashboardState) => {
    const states: DashboardState[] = [];
    const opened: [string, number][] = [];
    const el = document.createElement("div");
    renderDashboard(el, history, st, { customMetrics: [], derived: [] }, { onState: (s) => states.push(s), onOpenMatch: (p, n) => opened.push([p, n]), onRecord() {} });
    return { el, states, opened };
  };
  it("初期は棒。切り替えボタン(棒グラフ・折れ線グラフ)で kind を変える", () => {
    const m = mount(ST());
    expect(m.el.querySelectorAll(".mm-chart-card rect.mm-bar")).toHaveLength(5);
    const btns = Array.from(m.el.querySelectorAll<HTMLButtonElement>(".mm-dash-trend button.mm-kind-toggle"));
    expect(btns.map((b) => [b.dataset.kind, b.textContent, b.classList.contains("mm-on")])).toEqual([["bar", "棒グラフ", true], ["line", "折れ線グラフ", false]]);
    btns[1].click();
    expect(m.states.at(-1)?.trend.kind).toBe("line");
  });
  it("折れ線では点が出て、アウトパフォームの点は大きく、押すと試合を開く", () => {
    const m = mount(ST("line"));
    expect(m.el.querySelectorAll(".mm-chart-card rect.mm-bar")).toHaveLength(0);
    const dots = Array.from(m.el.querySelectorAll<SVGElement>(".mm-chart-card circle.mm-dot"));
    expect(dots.map((d) => d.getAttribute("r"))).toEqual(["5", "5", "5", "5", "8"]);
    dots[4].dispatchEvent(new Event("click", { bubbles: true }));
    expect(m.opened).toEqual([["試合メモ/Day 1.md", 5]]);
  });
  it("重ね合わせでも切り替えが効く", () => {
    expect(mount(ST("line", true)).el.querySelectorAll(".mm-overlay circle.mm-overlay-dot").length).toBe(5);
    expect(mount(ST("bar", true)).el.querySelectorAll(".mm-overlay rect.mm-overlay-bar").length).toBe(5);
    const o = mount(ST("line", true));
    (o.el.querySelector(".mm-overlay circle.mm-overlay-dot") as SVGElement).dispatchEvent(new Event("click", { bubbles: true }));
    expect(o.opened).toHaveLength(1);
  });
  it("kind は保存・復元でき、壊れた値は無視する", async () => {
    let data: Record<string, unknown> = {};
    const kv = { load: async () => data, save: async (d: Record<string, unknown>) => { data = d; } };
    await saveDashboardState(kv, ST("line"));
    expect((await loadDashboardState(kv)).trend.kind).toBe("line");
    data = { dashboardState: { trend: { metrics: ["ps"], overlay: false, kind: "zzz" } } };
    expect((await loadDashboardState(kv)).trend.kind).toBeUndefined();
  });
});
