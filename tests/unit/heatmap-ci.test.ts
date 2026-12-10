// @vitest-environment happy-dom
// REQ-116 信頼区間で絞る / REQ-117 セルの非表示(T-0289)
import { describe, expect, it } from "vitest";
import { correlationInterval, isSignificant, pairKey } from "../../src/graph/stats";
import { defaultDashboard, loadDashboardState, saveDashboardState } from "../../src/graph/refresh";
import { renderDashboard } from "../../src/shell/dom";
import type { DashboardState, MatchPoint } from "../../src/graph/types";

describe("correlationInterval / isSignificant", () => {
  it("フィッシャーの z 変換: r=0.9, n=10, 95% は約 0.62〜0.98", () => {
    const ci = correlationInterval(0.9, 10, 95)!;
    expect(ci.lo).toBeCloseTo(0.624, 2);
    expect(ci.hi).toBeCloseTo(0.976, 2);
  });
  it("水準が高いほど広く、r は区間の中にある。負の r は対称", () => {
    const a = correlationInterval(0.6, 20, 90)!;
    const b = correlationInterval(0.6, 20, 99)!;
    expect(b.lo).toBeLessThan(a.lo);
    expect(b.hi).toBeGreaterThan(a.hi);
    expect(a.lo).toBeLessThan(0.6);
    expect(a.hi).toBeGreaterThan(0.6);
    const n = correlationInterval(-0.6, 20, 90)!;
    expect(n.lo).toBeCloseTo(-a.hi, 6);
    expect(n.hi).toBeCloseTo(-a.lo, 6);
  });
  it("n が4未満は null、r=±1 は幅0の区間", () => {
    expect(correlationInterval(0.9, 3, 95)).toBeNull();
    expect(correlationInterval(1, 10, 95)).toEqual({ lo: 1, hi: 1 });
    expect(correlationInterval(-1, 10, 95)).toEqual({ lo: -1, hi: -1 });
  });
  it("0 をまたがないときだけ有意", () => {
    expect(isSignificant(0.9, 10, 95)).toBe(true);
    expect(isSignificant(-0.9, 10, 95)).toBe(true);
    expect(isSignificant(0.5, 10, 95)).toBe(false); // 区間 [-0.14, 0.86]
    expect(isSignificant(null, 10, 95)).toBe(false);
    expect(isSignificant(0.9, 3, 95)).toBe(false);
    expect(isSignificant(0.5, 10, 80)).toBe(true); // 80% なら区間が狭く 0 をまたがない
  });
});
describe("pairKey", () => {
  it("順序によらない", () => {
    expect(pairKey("a", "b")).toBe(pairKey("b", "a"));
    expect(pairKey("a", "b")).not.toBe(pairKey("a", "c"));
  });
});
const pt = (n: number, v: object): MatchPoint => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom: {}, ...v } as MatchPoint["values"] });
// ps と k は完全に比例、d は無関係に近い(10試合)
const pts = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => pt(i + 1, { ps: i * 10, k: i, d: [5, 1, 9, 3, 7, 2, 8, 4, 6, 5][i] }));
const ST = (heat: object = {}): DashboardState => ({ ...defaultDashboard(), heatmap: { metrics: ["ps", "k", "d"], ...heat } });
function mount(st: DashboardState) {
  const states: DashboardState[] = [];
  const el = document.createElement("div");
  renderDashboard(el, pts, st, { customMetrics: [], derived: [] }, { onState: (s) => states.push(s), onOpenMatch() {}, onRecord() {} });
  return { el, states };
}
const cell = (el: Element, x: string, y: string) => el.querySelector(`.mm-dash-heatmap td[data-x="${x}"][data-y="${y}"]`) as HTMLElement;

describe("信頼区間のチップ", () => {
  it("オフ・80・90・95・99 のチップ。初期はオフ。押すと confidence が onState に渡る", () => {
    const { el, states } = mount(ST());
    const chips = Array.from(el.querySelectorAll<HTMLButtonElement>(".mm-heat-conf button.mm-chip"));
    expect(chips.map((c) => c.textContent)).toEqual(["オフ", "80%", "90%", "95%", "99%"]);
    expect(chips[0].classList.contains("mm-on")).toBe(true);
    chips[3].click();
    expect(states.at(-1)?.heatmap.confidence).toBe(95);
    chips[0].click();
    expect(states.at(-1)?.heatmap.confidence).toBeUndefined();
  });
  it("オンのとき、区間が0をまたぐセルは値を出さず薄く(data-hidden=ci)、またがないセルと対角線は残る", () => {
    const { el } = mount(ST({ confidence: 95 }));
    expect(cell(el, "k", "ps").textContent).toBe("1.00");
    expect(cell(el, "k", "ps").dataset.hidden).toBeUndefined();
    expect(cell(el, "d", "d").textContent).toBe("1.00");
    const dp = cell(el, "d", "ps");
    expect(dp.dataset.hidden).toBe("ci");
    expect(dp.textContent).toBe("");
    expect(dp.classList.contains("mm-heat-dim")).toBe(true);
    expect(dp.style.getPropertyValue("--mm-heat")).toBe("");
  });
  it("オフなら全部出る", () => {
    expect(cell(mount(ST()).el, "d", "ps").textContent).not.toBe("");
  });
});
describe("セルの非表示", () => {
  it("対角線以外のセルを押すと、その組(順不同)が hidden に入る。対角線は押せない", () => {
    const { el, states } = mount(ST());
    cell(el, "k", "ps").click();
    expect(states.at(-1)?.heatmap.hidden).toEqual([pairKey("k", "ps")]);
    cell(el, "d", "d").click();
    expect(states).toHaveLength(1);
  });
  it("非表示の組は両方向のセルが「×」になり、押すと戻る", () => {
    const { el, states } = mount(ST({ hidden: [pairKey("ps", "k")] }));
    for (const [x, y] of [["k", "ps"], ["ps", "k"]]) {
      expect(cell(el, x, y).textContent).toBe("×");
      expect(cell(el, x, y).dataset.hidden).toBe("user");
    }
    cell(el, "k", "ps").click();
    expect(states.at(-1)?.heatmap.hidden).toBeUndefined(); // 空になれば項目ごと消える
  });
  it("非表示の一覧(「A × B」のボタン)で個別に戻せ、「すべて戻す」で全部戻る", () => {
    const { el, states } = mount(ST({ hidden: [pairKey("ps", "k"), pairKey("ps", "d")] }));
    const items = Array.from(el.querySelectorAll<HTMLButtonElement>(".mm-heat-hidden-list button.mm-hidden-pair"));
    expect(items.map((b) => b.textContent)).toEqual(["PS × キル", "PS × デス"]);
    items[0].click();
    expect(states.at(-1)?.heatmap.hidden).toEqual([pairKey("ps", "d")]);
    (el.querySelector(".mm-heat-hidden-list button.mm-hidden-reset") as HTMLButtonElement).click();
    expect(states.at(-1)?.heatmap.hidden).toBeUndefined();
  });
  it("非表示がなければ一覧を出さない", () => {
    expect(mount(ST()).el.querySelector(".mm-heat-hidden-list")).toBeNull();
  });
});
describe("保存", () => {
  const kv = () => { let data: Record<string, unknown> = {}; return { load: async () => data, save: async (d: Record<string, unknown>) => { data = d; } }; };
  it("confidence と hidden を保存・復元し、壊れた値は無視する", async () => {
    const s = kv();
    await saveDashboardState(s, ST({ confidence: 90, hidden: [pairKey("a", "b")] }));
    const back = await loadDashboardState(s);
    expect(back.heatmap.confidence).toBe(90);
    expect(back.heatmap.hidden).toEqual([pairKey("a", "b")]);
    const broken = await loadDashboardState({ load: async () => ({ dashboardState: { heatmap: { metrics: ["ps"], confidence: 42, hidden: 5 } } }), save: async () => {} });
    expect(broken.heatmap.confidence).toBeUndefined();
    expect(broken.heatmap.hidden).toBeUndefined();
    expect(broken.heatmap.metrics).toEqual(["ps"]);
  });
});
