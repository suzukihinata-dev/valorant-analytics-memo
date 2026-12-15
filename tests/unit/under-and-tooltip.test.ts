// @vitest-environment happy-dom
// アンダーパフォームの表示(表: 取り消し線、折れ線: 逆三角)とホバーの吹き出しの高速化(T-0303)
import { afterEach, describe, expect, it } from "vitest";
import { buildChartModel, buildOverlayModel, renderChartSvg, renderOverlaySvg } from "../../src/graph/chart";
import { defaultDashboard } from "../../src/graph/refresh";
import { attachFastTooltip } from "../../src/shell/tooltip";
import { renderDashboard, renderGraphView } from "../../src/shell/dom";
import { styles } from "./styles-helper";
import type { DashboardState, MatchPoint } from "../../src/graph/types";
import { pastMatches } from "../history-helper";

const pt = (n: number, v: object): MatchPoint => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom: {}, result: "VICTORY", ...v } as MatchPoint["values"] });
// PS: 6試合が 100、1試合だけ極端に低い(0)、1試合だけ極端に高い(400)
const pts = [100, 100, 100, 100, 100, 100, 0, 400].map((ps, i) => pt(i + 1, { ps }));
// 強調はその試合より前の全履歴で判定する(T-0469)。基準になる過去20試合
const history = [...pastMatches(), ...pts];
const W = { width: 600, movingAverage: false };

describe("折れ線のアンダーパフォームは逆三角", () => {
  it("モデル: 標準偏差1つ分以上悪い点に underperform が付く", () => {
    expect(buildChartModel(pts, "ps", { ...W, kind: "line", highlight: true, history }).dots.map((d) => d.underperform)).toEqual([false, false, false, false, false, false, true, false]);
  });
  it("デス数は少ないほうが良いので、多い試合が underperform", () => {
    const ds = [4, 4, 4, 4, 4, 4, 20, 4].map((d, i) => pt(i + 1, { d }));
    expect(buildChartModel(ds, "d", { ...W, kind: "line", highlight: true, history: [...pastMatches((i) => ({ d: i % 2 ? 5 : 3 })), ...ds] }).dots.map((x) => x.underperform)[6]).toBe(true);
  });
  it("SVG: 円の代わりに下向きの三角(polygon.mm-tri-under)を描き、押して試合を開ける", () => {
    const el = document.createElement("div");
    el.innerHTML = renderChartSvg(buildChartModel(pts, "ps", { ...W, kind: "line", highlight: true, history }));
    expect(el.querySelectorAll("circle.mm-dot")).toHaveLength(7);
    const tri = el.querySelectorAll("polygon.mm-tri-under");
    expect(tri).toHaveLength(1);
    expect(tri[0].getAttribute("data-match")).toBe("7");
    const [a, b, c] = (tri[0].getAttribute("points") as string).split(" ").map((p) => p.split(",").map(Number));
    expect(a[1]).toBe(b[1]); // 上の辺が水平
    expect(c[1]).toBeGreaterThan(a[1]); // 頂点が下
    expect(tri[0].querySelector("title")?.textContent).toContain("PS");
  });
  it("highlight なしでは三角を描かない", () => {
    const el = document.createElement("div");
    el.innerHTML = renderChartSvg(buildChartModel(pts, "ps", { ...W, kind: "line" }));
    expect(el.querySelectorAll("polygon.mm-tri-under")).toHaveLength(0);
  });
  it("重ね合わせの折れ線も同じ", () => {
    const el = document.createElement("div");
    el.innerHTML = renderOverlaySvg(buildOverlayModel(pts, ["ps"], { width: 600, kind: "line", highlight: true, history }));
    expect(el.querySelectorAll("polygon.mm-overlay-tri-under")).toHaveLength(1);
    expect(el.querySelectorAll("circle.mm-overlay-dot")).toHaveLength(7);
  });
});

const ST = (over: Partial<DashboardState> = {}): DashboardState => ({ ...defaultDashboard(), table: { metrics: ["ps"] }, trend: { metrics: ["ps"], overlay: false, kind: "line" }, ...over });
const mount = (st: DashboardState = ST()) => {
  const el = document.createElement("div");
  renderDashboard(el, pts, st, { customMetrics: [], derived: [] }, { onState() {}, onOpenMatch() {}, onRecord() {} });
  return el;
};
describe("表のアンダーパフォームの要素だけ取り消し線", () => {
  it("平均より標準偏差1つ分以上悪い要素(セル)にだけ mm-cell-under を付ける。行全体には付けない", () => {
    const el = mount();
    const cells = Array.from(el.querySelectorAll('.mm-dash-table tbody td[data-metric="ps"]'));
    expect(cells.map((c) => c.classList.contains("mm-cell-under"))).toEqual([false, false, false, false, false, false, true, false]);
    expect(el.querySelectorAll(".mm-dash-table tr.mm-row-under")).toHaveLength(0);
    // 同じ行のほかの要素(結果・スコア・得失点差)には付かない
    const row = el.querySelectorAll(".mm-dash-table tbody tr")[6];
    expect(Array.from(row.children).filter((c) => c.classList.contains("mm-cell-under"))).toHaveLength(1);
  });
  it("デス数は多いほど悪い要素になる", () => {
    const ds = [4, 4, 4, 4, 4, 4, 20, 4].map((d, i) => pt(i + 1, { d }));
    const el = document.createElement("div");
    renderDashboard(el, ds, ST({ table: { metrics: ["d"] } }), { customMetrics: [], derived: [] }, { onState() {}, onOpenMatch() {}, onRecord() {} });
    expect(Array.from(el.querySelectorAll('.mm-dash-table tbody td[data-metric="d"]')).map((c) => c.classList.contains("mm-cell-under"))[6]).toBe(true);
  });
  it("CSS: 取り消し線を引き、ホバーしたときは消す", () => {
    const css = styles();
    expect(css).toMatch(/\.mm-table td\.mm-cell-under\s*\{[^}]*text-decoration:\s*line-through/);
    expect(css).toMatch(/\.mm-table tr:hover td\.mm-cell-under[^{]*\{[^}]*text-decoration:\s*none/);
  });
  it("凡例に、取り消し線と逆三角の意味を書く", () => {
    const el = mount();
    expect(el.querySelector(".mm-dash-table .mm-legend")?.textContent).toContain("取り消し線");
    expect(el.querySelector(".mm-dash-trend .mm-legend")?.textContent).toContain("逆三角");
  });
  it("スコアの推移の画面の表も同じ(要素だけ)", () => {
    const g = document.createElement("div");
    renderGraphView(g, pts, { filter: { range: { kind: "all" }, agents: [], maps: [] }, metrics: ["ps"], movingAverage: false }, [], { onState() {}, onOpenMatch() {}, onRecord() {} });
    expect(g.querySelectorAll('table.mm-table td[data-metric="ps"].mm-cell-under')).toHaveLength(1);
  });
});

describe("ホバーの吹き出しをすぐ出す", () => {
  afterEach(() => document.querySelectorAll(".mm-tooltip").forEach((e) => e.remove()));
  const hover = (el: Element, type: string, x = 50, y = 60) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }));
  const tip = () => document.querySelector(".mm-tooltip") as HTMLElement | null;
  it("title 属性の要素: 載せた瞬間に吹き出しを出し、ブラウザ標準の(遅い)title は外す", () => {
    const root = document.createElement("div");
    root.innerHTML = '<table><tr><td title="PS × キル: r=1.00 (n=4)">1.00</td></tr></table>';
    document.body.append(root);
    attachFastTooltip(root);
    const td = root.querySelector("td") as HTMLElement;
    hover(td, "mouseover");
    expect(tip()?.textContent).toBe("PS × キル: r=1.00 (n=4)");
    expect(td.hasAttribute("title")).toBe(false);
    expect(tip()?.style.left).toBe("62px");
    hover(td, "mousemove", 100, 120);
    expect(tip()?.style.top).toBe("132px");
    hover(td, "mouseout");
    expect(tip()?.style.display).toBe("none");
    hover(td, "mouseover"); // 2回目も出る
    expect(tip()?.style.display).not.toBe("none");
    root.remove();
  });
  it("SVG の <title> を持つ要素にも効く(点・棒)", () => {
    const root = document.createElement("div");
    root.innerHTML = '<svg><circle r="5"><title>Day1 3戦目 / PS 80</title></circle></svg>';
    document.body.append(root);
    attachFastTooltip(root);
    const c = root.querySelector("circle") as Element;
    hover(c, "mouseover");
    expect(tip()?.textContent).toBe("Day1 3戦目 / PS 80");
    expect(c.querySelector("title")).toBeNull();
    root.remove();
  });
  it("吹き出しのない要素では出さない。同じ root に二重に付けない", () => {
    const root = document.createElement("div");
    root.innerHTML = "<p>x</p>";
    document.body.append(root);
    attachFastTooltip(root);
    attachFastTooltip(root);
    hover(root.querySelector("p") as Element, "mouseover");
    expect(tip()).toBeNull();
    root.innerHTML = '<span title="a">a</span>';
    hover(root.querySelector("span") as Element, "mouseover");
    expect(document.querySelectorAll(".mm-tooltip")).toHaveLength(1);
    root.remove();
  });
  it("ダッシュボードのヒートマップのセルでも使える", () => {
    const el = mount(ST({ heatmap: { metrics: ["ps", "k"] } }));
    document.body.append(el);
    const td = el.querySelector(".mm-dash-heatmap td[data-x]") as Element;
    hover(td, "mouseover");
    expect(tip()?.textContent).toContain("×");
    el.remove();
  });
  it("CSS: 吹き出しは固定位置で最前面、マウスを邪魔しない", () => {
    expect(styles()).toMatch(/\.mm-tooltip\s*\{[^}]*position:\s*fixed[^}]*pointer-events:\s*none/);
  });
});
