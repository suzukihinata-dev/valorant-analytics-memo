import { describe, expect, it } from "vitest";
import { buildChartModel, renderChartSvg } from "../../src/graph/chart";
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
