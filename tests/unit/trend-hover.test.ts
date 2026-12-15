// @vitest-environment happy-dom
// REQ-118 二重丸 / REQ-119 ホバーで関連の強い特徴量を濃く(T-0290)
import { describe, expect, it } from "vitest";
import { buildChartModel, buildOverlayModel, renderChartSvg, renderOverlaySvg } from "../../src/graph/chart";
import { defaultDashboard } from "../../src/graph/refresh";
import { correlationMatrix, relatedOpacity } from "../../src/graph/stats";
import { renderDashboard } from "../../src/shell/dom";
import type { DashboardState, MatchPoint } from "../../src/graph/types";
import { pastMatches } from "../history-helper";

const pt = (n: number, v: object): MatchPoint => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom: {}, ...v } as MatchPoint["values"] });
// ps と k は完全に比例、d は弱い関係、a は一定(相関なし)
const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => pt(i + 1, { ps: i === 7 ? 900 : 100 + i, k: i === 7 ? 90 : 10 + i, d: [5, 1, 9, 3, 7, 2, 8, 4][i], a: 3 }));
// 強調はその試合より前の全履歴で判定する(T-0469)。基準になる過去20試合
const history = [...pastMatches((i) => ({ ps: i % 2 ? 110 : 90, k: i % 2 ? 15 : 5 })), ...pts];

describe("二重丸", () => {
  it("折れ線のアウトパフォームの点は、点の外側に輪(mm-dot-ring)がもう1つ付く", () => {
    const el = document.createElement("div");
    el.innerHTML = renderChartSvg(buildChartModel(pts, "ps", { width: 600, movingAverage: false, kind: "line", highlight: true, history }));
    const dots = el.querySelectorAll("circle.mm-dot");
    const rings = Array.from(el.querySelectorAll("circle.mm-dot-ring"));
    expect(dots).toHaveLength(8);
    expect(rings).toHaveLength(1);
    const big = el.querySelector("circle.mm-dot-out") as Element;
    expect(rings[0].getAttribute("cx")).toBe(big.getAttribute("cx"));
    expect(Number(rings[0].getAttribute("r"))).toBeGreaterThan(Number(big.getAttribute("r")));
    expect(rings[0].getAttribute("fill")).toBe("none");
    expect(rings[0].getAttribute("data-match")).toBe("8"); // 押して試合を開ける
  });
  it("highlight なしでは輪を描かない", () => {
    const el = document.createElement("div");
    el.innerHTML = renderChartSvg(buildChartModel(pts, "ps", { width: 600, movingAverage: false, kind: "line" }));
    expect(el.querySelectorAll("circle.mm-dot-ring")).toHaveLength(0);
  });
  it("重ね合わせの折れ線も二重丸", () => {
    const el = document.createElement("div");
    el.innerHTML = renderOverlaySvg(buildOverlayModel(pts, ["ps"], { width: 600, kind: "line", highlight: true, history }));
    expect(el.querySelectorAll("circle.mm-overlay-dot-ring")).toHaveLength(1);
  });
});
describe("relatedOpacity", () => {
  const cm = correlationMatrix(pts, ["ps", "k", "d", "a"]);
  it("自分は1、ほかは |r| に比例(最小0.12、値の出せない組も最小)", () => {
    const o = relatedOpacity(cm, "ps");
    expect(o.ps).toBe(1);
    expect(o.k).toBeCloseTo(1, 1);
    expect(o.d).toBeCloseTo(Math.max(0.12, Math.abs(cm.r[0][2] as number)), 6);
    expect(o.a).toBe(0.12); // 分散0で r が出せない
  });
  it("特徴量が行列にないときは空", () => {
    expect(relatedOpacity(cm, "zzz")).toEqual({});
  });
});
describe("ホバー", () => {
  const ST = (over: object): DashboardState => ({ ...defaultDashboard(), trend: { metrics: ["ps", "k", "d", "a"], overlay: false, ...over } });
  const mount = (st: DashboardState) => {
    const el = document.createElement("div");
    renderDashboard(el, pts, st, { customMetrics: [], derived: [] }, { onState() {}, onOpenMatch() {}, onRecord() {} });
    return el;
  };
  const op = (el: Element, m: string) => (el.querySelector(`.mm-dash-trend [data-metric="${m}"]`) as HTMLElement).style.opacity;
  it("重ね合わせ: 線にカーソルを載せると、ほかの特徴量の線・点が相関の絶対値に比例して薄くなり、外すと戻る", () => {
    const el = mount(ST({ overlay: true, kind: "line" }));
    const hit = el.querySelector('.mm-overlay polyline.mm-overlay-hit[data-metric="ps"]') as Element;
    hit.dispatchEvent(new Event("mouseover", { bubbles: true }));
    expect(op(el, "ps")).toBe("1");
    expect(Number(op(el, "k"))).toBeCloseTo(1, 1);
    expect(Number(op(el, "a"))).toBeCloseTo(0.12, 3);
    expect(Number(op(el, "d"))).toBeLessThan(Number(op(el, "k")));
    hit.dispatchEvent(new Event("mouseout", { bubbles: true }));
    for (const m of ["ps", "k", "d", "a"]) expect(op(el, m)).toBe("");
  });
  it("並べる: グラフ(カード)にカーソルを載せると、ほかのカードが薄くなる", () => {
    const el = mount(ST({ overlay: false, kind: "line" }));
    const card = el.querySelector('.mm-chart-card[data-metric="ps"]') as Element;
    card.dispatchEvent(new Event("mouseover", { bubbles: true }));
    expect(Number(op(el, "k"))).toBeCloseTo(1, 1);
    expect(Number(op(el, "a"))).toBeCloseTo(0.12, 3);
    card.dispatchEvent(new Event("mouseout", { bubbles: true }));
    expect(op(el, "a")).toBe("");
  });
  it("説明の一文がある", () => {
    expect(mount(ST({ kind: "line" })).querySelector(".mm-dash-trend")?.textContent).toContain("カーソル");
  });
});
