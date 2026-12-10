// @vitest-environment happy-dom
// REQ-114 まとめの数字を大きなタイルで出す(T-0264)
import { describe, expect, it } from "vitest";
import { defaultDashboard } from "../../src/graph/refresh";
import { renderDashboard, renderGraphView } from "../../src/shell/dom";
import { styles } from "./styles-helper";
import type { MatchPoint } from "../../src/graph/types";

const pt = (n: number, v: object): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, ...v } as MatchPoint["values"] });
const few = [pt(1, { result: "VICTORY", ps: 100, acs: 200, k: 10, d: 5 }), pt(2, { result: "DEFEAT", ps: 50, acs: 100, k: 5, d: 10 })];
const many = Array.from({ length: 8 }, (_, i) => pt(i + 1, { result: "VICTORY", ps: i < 3 ? 50 : 150, acs: 100, k: 5, d: 5 }));
const dash = (points: MatchPoint[]) => {
  const el = document.createElement("div");
  renderDashboard(el, points, defaultDashboard(), { customMetrics: [], derived: [] }, { onState() {}, onOpenMatch() {}, onRecord() {} });
  return el;
};
const tiles = (el: Element) => Array.from(el.querySelectorAll(".mm-dash-summary .mm-stat-tile"));

describe("まとめのタイル", () => {
  it("勝率・試合数・平均PS・平均ACS・平均K/D の5枚で、ラベルと大きな値を持つ", () => {
    const t = tiles(dash(few));
    expect(t.map((x) => x.querySelector(".mm-stat-label")?.textContent)).toEqual(["勝率", "試合数", "平均PS", "平均ACS", "平均K/D"]);
    expect(t.map((x) => x.querySelector(".mm-stat-value")?.textContent)).toEqual(["50%", "2", "75.0", "150.0", "1.25"]);
    expect(t[1].querySelector(".mm-stat-sub")?.textContent).toBe("1勝 1敗 0分");
  });
  it("値がないときは「−」", () => {
    const t = tiles(dash([pt(1, { ps: 10 })]));
    expect(t[0].querySelector(".mm-stat-value")?.textContent).toBe("−"); // 勝率
    expect(t.at(-1)?.querySelector(".mm-stat-value")?.textContent).toBe("−"); // 平均K/D
  });
  it("ACS は任意の項目なので、値のある試合がないときは平均ACSのタイルを出さない", () => {
    expect(tiles(dash([pt(1, { ps: 10 })])).map((x) => x.querySelector(".mm-stat-label")?.textContent)).toEqual(["勝率", "試合数", "平均PS", "平均K/D"]);
  });
  it("直近5試合との差を、上は緑(mm-diff-pos)・下は赤(mm-diff-neg)の矢印つきで添える", () => {
    const t = tiles(dash(many));
    const ps = t[2].querySelector(".mm-stat-diff") as HTMLElement;
    expect(ps.className).toContain("mm-diff-pos");
    expect(ps.textContent).toBe("▲ +37.5 (直近5試合 - 全体)");
    const down = tiles(dash(many.map((p, i) => ({ ...p, values: { ...p.values, ps: i < 3 ? 150 : 50 } }))))[2].querySelector(".mm-stat-diff") as HTMLElement;
    expect(down.className).toContain("mm-diff-neg");
    expect(down.textContent).toBe("▼ -37.5 (直近5試合 - 全体)");
    expect(tiles(dash(few))[2].querySelector(".mm-stat-diff")).toBeNull();
  });
  it("スコアの推移の画面のまとめも同じタイルで出る", () => {
    const el = document.createElement("div");
    renderGraphView(el, few, { filter: { range: { kind: "all" }, agents: [], maps: [] }, metrics: ["ps"], movingAverage: false }, [], { onState() {}, onOpenMatch() {}, onRecord() {} } as never);
    expect(el.querySelectorAll(".mm-summary .mm-stat-tile")).toHaveLength(5);
  });
  it("数字は大きく(約2em)、タイルは枠と余白を持つ", () => {
    const css = styles();
    expect(css).toMatch(/\.mm-stat-tile\s*\{[^}]*padding/);
    expect(css).toMatch(/\.mm-stat-tile \.mm-stat-value\s*\{[^}]*font-size:\s*2em/);
  });
});
