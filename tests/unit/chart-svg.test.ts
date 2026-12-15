import { describe, expect, it } from "vitest";
import { CHART_LAYOUT, buildChartModel, renderChartSvg } from "../../src/graph/chart";
import type { MatchPoint } from "../../src/graph/types";

const pt = (n: number, acs: number | undefined, result?: "VICTORY" | "DEFEAT" | "DRAW"): MatchPoint => ({ day: 1, matchNumber: n, path: "p", label: `D1-${n}`, values: { custom: {}, acs, result } });
const svg = (points: MatchPoint[], width = 600) => renderChartSvg(buildChartModel(points, "acs", { width, movingAverage: false }));

describe("renderChartSvg", () => {
  it("`<svg` で始まる文字列", () => {
    const s = svg([pt(1, 100), pt(2, 200)]);
    expect(s.startsWith("<svg")).toBe(true);
    expect(s.trimEnd().endsWith("</svg>")).toBe(true);
    expect(s).toContain('viewBox="0 0 600 200"');
  });
  it("点を勝ち緑・負け赤の別のクラスで描く", () => {
    const s = svg([pt(1, 1, "VICTORY"), pt(2, 2, "DEFEAT")]);
    expect(s).toContain("mm-dot-win");
    expect(s).toContain("mm-dot-loss");
    expect(s).toContain('r="5"');
  });
  it("引き分けは中が空いた丸", () => {
    const s = svg([pt(1, 1, "DRAW"), pt(2, 2, "VICTORY")]);
    expect(s).toMatch(/class="mm-dot mm-dot-draw"[^>]*fill="none"/);
  });
  it("平均線を点線で描く", () => {
    const s = svg([pt(1, 100), pt(2, 200)]);
    expect(s).toMatch(/class="mm-avg"[^>]*stroke-dasharray/);
    expect(s).toContain("平均 150.0");
  });
  it("目盛りの数値は 10 以上で小数1桁、未満で小数2桁", () => {
    expect(svg([pt(1, 100), pt(2, 200)])).toContain(">90.0<");
    expect(svg([pt(1, 1), pt(2, 2)])).toMatch(/>0\.90</);
  });
  it("色は CSS 変数を使う(固定の色を書かない)", () => {
    const s = svg([pt(1, 1, "VICTORY"), pt(2, 2, "DEFEAT")]);
    expect(s).toContain("var(--");
    expect(s).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
    expect(s).not.toMatch(/(?:fill|stroke)="(?:red|green|blue|gray|grey|black|white)"/);
  });
});

describe("renderChartSvg の棒グラフ(T-0215)", () => {
  it("直近試合の集計棒に範囲と中央値を描く", () => {
    const points = [10, 20, 30].map((ps, i) => ({ day: 1, matchNumber: i + 1, path: "Day 1.md", label: `D1-${i + 1}`, values: { custom: {}, ps } }));
    const options = { width: 600, movingAverage: false, kind: "bar" as const, windowSize: 3 };
    const svg = renderChartSvg(buildChartModel(points, "ps", options));
    expect(svg).toContain("mm-window-range");
    expect(svg).toContain("中央値");
  });
  it("集計棒: 値のない窓は棒も範囲も描かず、範囲は描画域に収まる(T-0467)", () => {
    const points = [undefined, undefined, 10, -5].map((ps, i) => ({ day: 1, matchNumber: i + 1, path: "Day 1.md", label: `D1-${i + 1}`, values: { custom: {}, ps } }));
    const model = buildChartModel(points, "ps", { width: 600, movingAverage: false, kind: "bar", windowSize: 2 });
    expect(model.bars.map((b) => b.matchNumber)).toEqual([3, 4]);
    for (const b of model.bars) {
      expect(Math.min(b.range!.minY, b.range!.maxY)).toBeGreaterThanOrEqual(CHART_LAYOUT.padT - 1e-9);
      expect(Math.max(b.range!.minY, b.range!.maxY)).toBeLessThanOrEqual(CHART_LAYOUT.height - CHART_LAYOUT.padB + 1e-9);
    }
    expect(renderChartSvg(model).match(/mm-window-range/g)).toHaveLength(2);
  });
  it("集計棒: 高さ0の棒(平均が0など)も描画域の高さの当たり判定で終点の試合を示す(T-0467)", () => {
    const points = [0, 10].map((ps, i) => ({ day: 1, matchNumber: i + 1, path: "Day 1.md", label: `D1-${i + 1}`, values: { custom: {}, ps } }));
    const model = buildChartModel(points, "ps", { width: 600, movingAverage: false, kind: "bar", windowSize: 1 });
    expect(model.bars[0].height).toBe(0);
    const s = renderChartSvg(model);
    const hits = s.match(/<rect class="mm-bar-hit"[^>]*>/g) ?? [];
    expect(hits).toHaveLength(2);
    expect(hits[0]).toContain('data-match="1"');
    expect(hits[0]).toContain('data-path="Day 1.md"');
    expect(hits[0]).toContain(`height="${CHART_LAYOUT.height - CHART_LAYOUT.padT - CHART_LAYOUT.padB}"`);
    expect(s.match(/<rect class="mm-bar /g)).toHaveLength(2);
  });
  const bars = (vals: [number, "VICTORY" | "DEFEAT" | "DRAW" | undefined][]) =>
    renderChartSvg(buildChartModel(vals.map(([acs, r], i) => pt(i + 1, acs, r)), "acs", { width: 600, movingAverage: false, kind: "bar" }));
  it("棒を rect.mm-bar で描き、結果のクラス・data-path・data-match・title が付く。点は描かない", () => {
    const s = bars([[10, "VICTORY"], [30, "DEFEAT"], [20, "DRAW"], [5, undefined]]);
    expect(s.match(/<rect class="mm-bar /g)).toHaveLength(4);
    for (const c of ["mm-bar-win", "mm-bar-loss", "mm-bar-draw"]) expect(s).toContain(c);
    expect(s).toContain('data-path="p"');
    expect(s).toContain('data-match="2"');
    expect(s).toMatch(/<title>Day1 2戦目/);
    expect(s).not.toContain("<circle");
    expect(s).not.toContain("<polyline");
  });
  it("棒の色は結果の色(勝ち=緑、負け=赤、引き分け・結果なし=灰色)の CSS 変数(折れ線の点と同じ色の指定を保つ)", () => {
    const s = bars([[10, "VICTORY"], [30, "DEFEAT"], [20, undefined]]);
    expect(s).toContain("var(--color-green)");
    expect(s).toContain("var(--color-red)");
    expect(s).toContain("var(--text-muted)");
  });
  it("平均の点線とラベルを描く(折れ線と同じ指定を保つ)", () => {
    const s = bars([[100, undefined], [200, undefined]]);
    expect(s).toMatch(/class="mm-avg"[^>]*stroke-dasharray/);
    expect(s).toContain("平均 150.0");
  });
});
