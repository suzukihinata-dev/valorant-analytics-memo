// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { CHART_LAYOUT, buildOverlayModel, renderOverlaySvg, xTickLabels } from "../../src/graph/chart";
import type { MatchPoint } from "../../src/graph/types";
import type { ScoreboardValues } from "../../src/core/types";

const pt = (n: number, v: Partial<ScoreboardValues>): MatchPoint => ({ day: 2, matchNumber: n, path: "p.md", label: `D2-${n}`, values: { custom: {}, ...v } });
const OPT = { width: 600 };
const P = [pt(1, { ps: 100, dmg_r: 50 }), pt(2, { ps: 200, dmg_r: 100 }), pt(3, { ps: 150 })];
const heights = (m: ReturnType<typeof buildOverlayModel>, id: string) => m.bars.filter((b) => b.metric === id).map((b) => b.height);

describe("buildOverlayModel(T-0246)", () => {
  it("重ね合わせは直近試合の平均・範囲・中央値を描く", () => {
    const options = { width: 600, windowSize: 2 };
    const model = buildOverlayModel(P, ["ps", "dmg_r"], options);
    expect(model.bars.find((b) => b.matchNumber === 3 && b.metric === "dmg_r")?.value).toBe(100);
    const svg = renderOverlaySvg(model);
    expect(svg).toContain("mm-window-range");
    expect(svg).toContain("中央値");
  });
  describe("集計棒の正規化(T-0467)", () => {
    const plotH = CHART_LAYOUT.height - CHART_LAYOUT.padT - CHART_LAYOUT.padB;
    const top = CHART_LAYOUT.padT;
    it("全値が同じ指標は50%の高さにする", () => {
      const m = buildOverlayModel([pt(1, { ps: 100 }), pt(2, { ps: 100 })], ["ps"], { width: 600, windowSize: 2 });
      for (const b of m.bars) expect(b.height).toBeCloseTo(plotH / 2, 5);
    });
    it("負値を含む指標も表示期間の最小〜最大で0〜100%に変換し、欠損の試合は棒を作らず、説明は実値にする", () => {
      const m = buildOverlayModel([pt(1, { ps: -10 }), pt(2, {}), pt(3, { ps: 10 }), pt(4, { ps: 0 })], ["ps"], { width: 600, windowSize: 1 });
      expect(m.bars.map((b) => b.matchNumber)).toEqual([1, 3, 4]);
      expect(m.bars[1].height).toBeCloseTo(plotH, 5);
      expect(m.bars[2].height).toBeCloseTo(plotH / 2, 5);
      expect(m.bars[0].tooltip).toContain("平均 -10");
      for (const b of m.bars) {
        expect(b.range!.minY).toBeGreaterThanOrEqual(top - 1e-9);
        expect(b.range!.maxY).toBeLessThanOrEqual(top + plotH + 1e-9);
      }
    });
    it("高さ0%の集計棒も、描画域の高さの透明な当たり判定で終点の試合を示す", () => {
      const m = buildOverlayModel([pt(1, { ps: 100 }), pt(2, { ps: 200 })], ["ps"], { width: 600, windowSize: 1 });
      expect(m.bars[0].height).toBe(0);
      const doc = new DOMParser().parseFromString(renderOverlaySvg(m), "image/svg+xml");
      const hits = Array.from(doc.querySelectorAll("rect.mm-overlay-hit"));
      expect(hits).toHaveLength(2);
      expect(hits[0].getAttribute("data-match")).toBe("1");
      expect(hits[0].getAttribute("data-path")).toBe("p.md");
      expect(hits[0].getAttribute("data-metric")).toBe("ps");
      expect(Number(hits[0].getAttribute("height"))).toBeCloseTo(plotH, 5);
      expect(Number(hits[0].getAttribute("y"))).toBeCloseTo(top, 5);
      expect(hits[0].querySelector("title")?.textContent).toContain("平均 100");
    });
    it("小さいほど良い指標は集計棒でも小さい値ほど高く、説明は元の値にする", () => {
      const m = buildOverlayModel([pt(1, { d: 2 }), pt(2, { d: 10 }), pt(3, { d: 6 })], ["d"], { width: 600, windowSize: 1 });
      expect(m.bars[0].height).toBeGreaterThan(m.bars[2].height);
      expect(m.bars[2].height).toBeGreaterThan(m.bars[1].height);
      expect(m.bars[0].tooltip).toContain("平均 2");
    });
  });
  it("重ね合わせの折れ線ではデスが少ないほど上に出る", () => {
    const model = buildOverlayModel([pt(1, { d: 2 }), pt(2, { d: 10 })], ["d"], { width: 600, kind: "line" });
    expect(model.bars[0].y).toBeLessThan(model.bars[1].y);
  });
  it("series が metrics の順で、表示名と色(パレットを順に。9つ目は先頭に戻る)を持つ", () => {
    const m = buildOverlayModel(P, ["ps", "dmg_r"], OPT);
    expect(m.series.map((s) => [s.id, s.label])).toEqual([["ps", "PS"], ["dmg_r", "ダメージ/R"]]);
    expect(m.series.map((s) => s.color)).toEqual(["var(--color-blue)", "var(--color-orange)"]);
    const nine = buildOverlayModel(P, ["ps", "k", "d", "a", "trade", "fb", "plants", "defuses", "dmg_r"], OPT);
    expect(nine.series[8].color).toBe(nine.series[0].color);
  });
  it("試合ごとに値のある特徴量の数だけ棒を作り、値のない特徴量の棒は作らない", () => {
    const m = buildOverlayModel(P, ["ps", "dmg_r"], OPT);
    expect(m.bars.map((b) => `${b.matchNumber}:${b.metric}`)).toEqual(["1:ps", "1:dmg_r", "2:ps", "2:dmg_r", "3:ps"]);
  });
  it("各特徴量の最大値が100%(最大の棒の高さが同じ)で、棒の高さは値に比例する", () => {
    const m = buildOverlayModel(P, ["ps", "dmg_r"], OPT);
    const plotH = CHART_LAYOUT.height - CHART_LAYOUT.padT - CHART_LAYOUT.padB;
    expect(Math.max(...heights(m, "ps"))).toBeCloseTo(plotH, 5);
    expect(Math.max(...heights(m, "dmg_r"))).toBeCloseTo(plotH, 5);
    expect(heights(m, "ps")[0] / heights(m, "ps")[1]).toBeCloseTo(0.5, 5);
    expect(heights(m, "ps")[2] / heights(m, "ps")[1]).toBeCloseTo(0.75, 5);
    for (const b of m.bars) expect(b.y + b.height).toBeCloseTo(CHART_LAYOUT.height - CHART_LAYOUT.padB, 5);
  });
  it("最大値が 0 以下の特徴量は棒を作らない。値が 0 の棒は高さ 0", () => {
    const m = buildOverlayModel([pt(1, { ps: 0, k: 0 }), pt(2, { ps: 10, k: 0 })], ["ps", "k"], OPT);
    expect(heights(m, "k")).toEqual([]);
    expect(heights(m, "ps")).toEqual([0, expect.any(Number)]);
  });
  it("棒の tooltip が `D2-3 / PS 150` の形で、path・matchNumber を持つ", () => {
    const b = buildOverlayModel(P, ["ps"], OPT).bars[2];
    expect(b.tooltip).toBe("D2-3 / PS 150");
    expect([b.path, b.matchNumber, b.label, b.value]).toEqual(["p.md", 3, "D2-3", 150]);
  });
  it("棒が試合のグループごとにまとまり、グループが重ならず描画の範囲に収まる", () => {
    const m = buildOverlayModel(P, ["ps", "dmg_r"], OPT);
    const byMatch = [1, 2, 3].map((n) => m.bars.filter((b) => b.matchNumber === n));
    for (let i = 1; i < byMatch.length; i++) expect(Math.max(...byMatch[i - 1].map((b) => b.x + b.width))).toBeLessThanOrEqual(Math.min(...byMatch[i].map((b) => b.x)));
    for (const b of m.bars) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(m.width);
    }
    expect(byMatch[0][0].x + byMatch[0][0].width).toBeLessThanOrEqual(byMatch[0][1].x + 1e-9); // 同じグループの棒も重ならない
  });
  it("縦軸の目盛りが 0%・50%・100%、xTicks が xTickLabels と同じ", () => {
    const m = buildOverlayModel(P, ["ps"], OPT);
    expect(m.yAxis.ticks.map((t) => t.label)).toEqual(["0%", "50%", "100%"]);
    expect(m.xTicks.map((t) => t.label)).toEqual(xTickLabels(P, 600).filter((l): l is string => l !== null));
  });
  it("値が1つもなければ empty が true で棒がない。試合が1つなら中央に寄る", () => {
    expect(buildOverlayModel([pt(1, {})], ["ps"], OPT)).toMatchObject({ empty: true, bars: [] });
    const one = buildOverlayModel([pt(1, { ps: 5 })], ["ps"], OPT);
    expect(one.empty).toBe(false);
    const b = one.bars[0];
    expect(b.x + b.width / 2).toBeCloseTo((CHART_LAYOUT.padL + 600 - CHART_LAYOUT.padR) / 2, 0);
  });
  it("custom の名前の特徴量(custom.名前)も棒にできる", () => {
    const m = buildOverlayModel([pt(1, { custom: { ヘッド: 2 } }), pt(2, { custom: { ヘッド: 4 } })], ["custom.ヘッド"], OPT, ["ヘッド"]);
    expect(m.series[0].label).toBe("ヘッド");
    expect(heights(m, "custom.ヘッド")).toHaveLength(2);
  });
});

describe("renderOverlaySvg(T-0246)", () => {
  const svg = (points = P, metrics = ["ps", "dmg_r"]) => renderOverlaySvg(buildOverlayModel(points, metrics, OPT));
  it("棒を rect.mm-overlay-bar で描き、data-metric・data-path・data-match・title を付ける", () => {
    const s = svg();
    expect(s.startsWith("<svg")).toBe(true);
    expect(s.match(/<rect class="mm-overlay-bar"/g)).toHaveLength(5);
    expect(s).toContain('data-metric="dmg_r"');
    expect(s).toContain('data-path="p.md"');
    expect(s).toContain('data-match="3"');
    expect(s).toContain("<title>D2-3 / PS 150</title>");
    expect(s).toContain("var(--color-orange)");
  });
  it("縦軸の目盛りと凡例を描き、empty では「記録なし」を描く", () => {
    const s = svg();
    for (const w of ["0%", "50%", "100%"]) expect(s).toContain(w);
    expect(s).toContain("mm-overlay-legend");
    expect(s).toContain("ダメージ/R");
    expect(renderOverlaySvg(buildOverlayModel([pt(1, {})], ["ps"], OPT))).toContain("記録なし");
  });
  it("特徴量名・吹き出しの特殊文字をエスケープする", () => {
    const s = renderOverlaySvg(buildOverlayModel([pt(1, { custom: { "a<b&c": 3 } })], ["custom.a<b&c"], OPT, ["a<b&c"]));
    expect(s).toContain("a&lt;b&amp;c");
    expect(s).not.toContain("a<b&c");
  });
});
