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

describe("色の凡例", () => {
  it("推移グラフ: 棒の色(勝ち・負け・引き分け)とアウトパフォームの印", () => {
    const t = legend(".mm-dash-trend");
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
