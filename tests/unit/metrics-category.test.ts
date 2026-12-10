// @vitest-environment happy-dom
// REQ-111 ヒートマップの勝利・ピック・ステージ(T-0263)
import { describe, expect, it } from "vitest";
import { categoryMetrics, metricLabel, metricValue } from "../../src/graph/aggregate";
import { defaultDashboard } from "../../src/graph/refresh";
import { correlationMatrix } from "../../src/graph/stats";
import { renderDashboard } from "../../src/shell/dom";
import type { MatchPoint } from "../../src/graph/types";

const pt = (n: number, v: object): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, ...v } as MatchPoint["values"] });
const pts = [
  pt(1, { result: "VICTORY", agent: "セージ", map: "アセント", ps: 100 }), pt(2, { result: "VICTORY", agent: "セージ", map: "アセント", ps: 90 }),
  pt(3, { result: "DEFEAT", agent: "ジェット", map: "ヘイヴン", ps: 40 }), pt(4, { result: "DEFEAT", agent: "ジェット", map: "ヘイヴン", ps: 50 }),
  pt(5, { result: "DRAW", agent: "セージ", map: "アセント", ps: 60 }), pt(6, { ps: 70 }),
];

describe("metricValue(勝利・ピック・ステージ)", () => {
  it("win: VICTORY=1、DEFEAT=0、引き分けと結果なしは null", () => {
    expect(pts.map((p) => metricValue(p, "win"))).toEqual([1, 1, 0, 0, null, null]);
  });
  it("agent:<名前>: 一致=1、不一致=0、エージェントなしは null", () => {
    expect(pts.map((p) => metricValue(p, "agent:セージ"))).toEqual([1, 1, 0, 0, 1, null]);
  });
  it("map:<名前>: 一致=1、不一致=0、マップなしは null", () => {
    expect(pts.map((p) => metricValue(p, "map:ヘイヴン"))).toEqual([0, 0, 1, 1, 0, null]);
  });
  it("不明の(`?`)エージェントは値なし", () => {
    expect(metricValue(pt(1, { unknown: ["agent"] }), "agent:セージ")).toBeNull();
  });
});
describe("categoryMetrics / metricLabel", () => {
  it("試合にあるエージェント・マップを、出てきた順に列挙する", () => {
    expect(categoryMetrics(pts)).toEqual([
      { id: "agent:セージ", label: "ピック: セージ" }, { id: "agent:ジェット", label: "ピック: ジェット" },
      { id: "map:アセント", label: "ステージ: アセント" }, { id: "map:ヘイヴン", label: "ステージ: ヘイヴン" },
    ]);
    expect(categoryMetrics([])).toEqual([]);
  });
  it("ラベル", () => {
    expect([metricLabel("win"), metricLabel("agent:セージ"), metricLabel("map:アセント"), metricLabel("ps"), metricLabel("custom.X"), metricLabel("zzz")])
      .toEqual(["勝利", "ピック: セージ", "ステージ: アセント", "PS", "X", "zzz"]);
  });
});
describe("相関", () => {
  it("勝利とピック・ステージのピアソンの r(引き分け・結果なしは組から外れる)", () => {
    const cm = correlationMatrix(pts, ["win", "agent:セージ", "agent:ジェット", "map:アセント"]);
    expect(cm.metrics.map((m) => m.label)).toEqual(["勝利", "ピック: セージ", "ピック: ジェット", "ステージ: アセント"]);
    expect(cm.r[0][1]).toBeCloseTo(1, 5);
    expect(cm.r[0][2]).toBeCloseTo(-1, 5);
    expect(cm.r[0][3]).toBeCloseTo(1, 5);
    expect(cm.n[0][1]).toBe(4);
  });
});
describe("ダッシュボードのヒートマップ", () => {
  const mount = (heat: string[]) => {
    const el = document.createElement("div");
    const state = { ...defaultDashboard(), heatmap: { metrics: heat } };
    const states: typeof state[] = [];
    renderDashboard(el, pts, state, { customMetrics: [], derived: [] }, { onState: (s) => states.push(s as typeof state), onOpenMatch() {}, onRecord() {} });
    return { el, states };
  };
  it("グループ(スコア・勝敗・ピック・ステージ)に分けて選べる", () => {
    const { el } = mount(["win", "agent:セージ"]);
    const group = (g: string) => Array.from(el.querySelectorAll<HTMLInputElement>(`.mm-dash-heatmap .mm-heat-group[data-group="${g}"] input.mm-heat-metric`)).map((b) => b.value);
    expect(group("result")).toEqual(["win"]);
    expect(group("pick")).toEqual(["agent:セージ", "agent:ジェット"]);
    expect(group("stage")).toEqual(["map:アセント", "map:ヘイヴン"]);
    expect(group("score")).toContain("ps");
  });
  it("セルに相関が出て、選択を変えると onState に渡る", () => {
    const { el, states } = mount(["win", "agent:セージ", "map:アセント"]);
    expect(el.querySelector('.mm-dash-heatmap td[data-x="agent:セージ"][data-y="win"]')?.getAttribute("data-r")).toBe("1");
    const box = el.querySelector('.mm-dash-heatmap input.mm-heat-metric[value="map:ヘイヴン"]') as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event("change"));
    expect(states.at(-1)?.heatmap.metrics).toEqual(["win", "agent:セージ", "map:アセント", "map:ヘイヴン"]);
  });
  it("初期の選択に勝利が入っている", () => {
    expect(defaultDashboard().heatmap.metrics).toContain("win");
  });
});
