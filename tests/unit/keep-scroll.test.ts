// @vitest-environment happy-dom
// REQ-110 操作で描き直してもスクロール位置を保つ(T-0262)
import { describe, expect, it } from "vitest";
import { defaultDashboard } from "../../src/graph/refresh";
import { keepScroll, renderDashboard, renderGraphView } from "../../src/shell/dom";
import type { MatchPoint } from "../../src/graph/types";

const pts: MatchPoint[] = [1, 2, 3].map((n) => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, ps: 100 * n, k: n, d: 1, a: 1 } }));
/** 実機のように、中身を消すとスクロール位置が先頭に戻る要素。 */
function scroller(): HTMLElement {
  const el = document.createElement("div");
  const orig = el.replaceChildren.bind(el);
  el.replaceChildren = (...a: (Node | string)[]) => { orig(...a); el.scrollTop = 0; };
  return el;
}
const noop = { onState() {}, onOpenMatch() {}, onRecord() {} };

describe("keepScroll", () => {
  it("描き直しの前のスクロール位置を、描いたあとに戻す", () => {
    const el = scroller();
    el.scrollTop = 120;
    keepScroll(el, () => el.replaceChildren());
    expect(el.scrollTop).toBe(120);
  });
  it("描く関数が投げても位置は戻し、エラーはそのまま投げる", () => {
    const el = scroller();
    el.scrollTop = 50;
    expect(() => keepScroll(el, () => { el.replaceChildren(); throw new Error("x"); })).toThrow("x");
    expect(el.scrollTop).toBe(50);
  });
  it("先頭(0)のときは何も変えない", () => {
    const el = scroller();
    keepScroll(el, () => el.replaceChildren());
    expect(el.scrollTop).toBe(0);
  });
});
describe("画面の描き直し", () => {
  it("ダッシュボードは描き直しでスクロール位置を保つ", () => {
    const el = scroller();
    renderDashboard(el, pts, defaultDashboard(), { customMetrics: [], derived: [] }, noop);
    el.scrollTop = 300;
    renderDashboard(el, pts, { ...defaultDashboard(), heatmap: { metrics: ["ps", "k"] } }, { customMetrics: [], derived: [] }, noop);
    expect(el.scrollTop).toBe(300);
  });
  it("スコアの推移の画面も保つ", () => {
    const el = scroller();
    const state = { filter: { range: { kind: "all" as const }, agents: [], maps: [] }, metrics: ["ps"], movingAverage: false };
    renderGraphView(el, pts, state, [], { onState() {}, onOpenMatch() {}, onRecord() {} } as never);
    el.scrollTop = 200;
    renderGraphView(el, pts, state, [], { onState() {}, onOpenMatch() {}, onRecord() {} } as never);
    expect(el.scrollTop).toBe(200);
  });
});
