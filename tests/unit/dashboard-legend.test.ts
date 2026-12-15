// @vitest-environment happy-dom
// 色の凡例(緑・赤の意味を画面に書く)
import { describe, expect, it } from "vitest";
import { defaultDashboard } from "../../src/graph/refresh";
import { renderDashboard } from "../../src/shell/dom";
import type { MatchPoint } from "../../src/graph/types";

const pts: MatchPoint[] = [1, 2, 3].map((n) => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom: {}, ps: n * 100, k: n, d: 4 - n, result: "VICTORY" } }));
const el = document.createElement("div");
renderDashboard(el, pts, defaultDashboard(), { customMetrics: [], derived: [] }, { onState() {}, onOpenMatch() {}, onRecord() {} });
const legend = (sel: string) => el.querySelector(`${sel} .mm-legend`)?.textContent ?? "";
const renderTrend = (trend: Partial<ReturnType<typeof defaultDashboard>["trend"]>) => {
  const box = document.createElement("div");
  const state = defaultDashboard();
  renderDashboard(box, pts, { ...state, trend: { ...state.trend, ...trend } }, { customMetrics: [], derived: [] }, { onState() {}, onOpenMatch() {}, onRecord() {} });
  return box;
};
const trendLegend = (trend: Partial<ReturnType<typeof defaultDashboard>["trend"]>) => renderTrend(trend).querySelector(".mm-dash-trend .mm-legend")?.textContent ?? "";
const trendSub = (trend: Partial<ReturnType<typeof defaultDashboard>["trend"]>) => renderTrend(trend).querySelector(".mm-dash-trend .mm-section-sub")?.textContent ?? "";

describe("色の凡例", () => {
  it("推移グラフ(棒): 直近n試合の平均の棒・最小〜最大・中央値を説明し、勝敗色や試合の強調は書かない(T-0467)", () => {
    const t = trendLegend({ kind: "bar", windowSize: 7 });
    for (const w of ["直近7試合", "平均", "最小", "最大", "中央値"]) expect(t).toContain(w);
    for (const w of ["勝ち", "負け", "アウトパフォーム"]) expect(t).not.toContain(w);
  });
  it("推移グラフ(重ね合わせの棒): 直近n試合の平均・範囲・中央値と、最小〜最大を0〜100%にそろえることを説明し、試合の強調は書かない(T-0467)", () => {
    const t = trendLegend({ kind: "bar", overlay: true, windowSize: 3 });
    for (const w of ["直近3試合", "平均", "最小", "最大", "中央値", "0〜100%"]) expect(t).toContain(w);
    expect(t).not.toContain("アウトパフォーム");
  });
  it("推移グラフの説明文: 棒は直近n試合の集計と書き、試合の強調は書かない。折れ線は試合ごとの値と強調を書く(T-0467)", () => {
    const bar = trendSub({ kind: "bar", windowSize: 4 });
    expect(bar).toContain("直近4試合");
    expect(bar).not.toContain("強調");
    const line = trendSub({ kind: "line" });
    expect(line).toContain("試合ごとの値");
    expect(line).toContain("強調");
  });
  it("推移グラフ(均した折れ線): 直近n試合の平均の線・最小〜最大の帯・中央値を説明し、試合ごとの印は書かない。重ね合わせは0〜100%も書く(T-0480)", () => {
    const t = trendLegend({ kind: "line", smooth: true, windowSize: 4 });
    for (const w of ["直近4試合", "平均", "帯", "最小", "最大", "中央値"]) expect(t).toContain(w);
    for (const w of ["勝ち", "アウトパフォーム"]) expect(t).not.toContain(w);
    const o = trendLegend({ kind: "line", smooth: true, overlay: true, windowSize: 4 });
    for (const w of ["直近4試合", "帯", "中央値", "0〜100%"]) expect(o).toContain(w);
    expect(o).not.toContain("アウトパフォーム");
    const sub = trendSub({ kind: "line", smooth: true, windowSize: 4 });
    expect(sub).toContain("直近4試合");
    expect(sub).not.toContain("強調");
  });
  it("推移グラフ(折れ線): 点の色(勝ち・負け・引き分け)とアウトパフォームの印", () => {
    const t = trendLegend({ kind: "line" });
    for (const w of ["緑", "勝ち", "赤", "負け", "灰", "アウトパフォーム"]) expect(t).toContain(w);
  });
  it("ヒートマップ: 緑=正の相関、赤=負の相関、濃さ、−の意味", () => {
    const t = legend(".mm-dash-heatmap");
    for (const w of ["緑", "正の相関", "赤", "負の相関", "濃い", "−"]) expect(t).toContain(w);
  });
  it("表: 緑=平均より良い、赤=平均より悪い、太字、デス数、得失点差", () => {
    const t = legend(".mm-dash-table");
    for (const w of ["緑", "平均より良い", "赤", "平均より悪い", "太字", "デス", "得失点差"]) expect(t).toContain(w);
  });
  it("まとめ: ▲緑・▼赤の意味", () => {
    const t = legend(".mm-dash-summary");
    for (const w of ["▲", "緑", "▼", "赤", "直近5試合"]) expect(t).toContain(w);
  });
  it("凡例の色見本(mm-legend-swatch)がある", () => {
    expect(el.querySelectorAll(".mm-legend-swatch").length).toBeGreaterThanOrEqual(6);
  });
});
