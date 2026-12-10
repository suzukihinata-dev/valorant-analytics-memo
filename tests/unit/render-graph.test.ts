// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { renderGraphView, type GraphHandlers } from "../../src/shell/dom";
import type { GraphViewState, MatchPoint } from "../../src/graph/types";
import type { ScoreboardValues } from "../../src/core/types";

const pt = (day: number, n: number, v: Partial<ScoreboardValues>): MatchPoint => ({ day, matchNumber: n, path: `試合メモ/Day ${day}.md`, label: `D${day}-${n}`, values: { custom: {}, ...v } });
const P = [
  pt(1, 1, { result: "VICTORY", score_ally: 13, score_enemy: 2, agent: "セージ", map: "アセント", acs: 200, k: 10, d: 5, dmg_r: 90 }),
  pt(1, 2, { result: "DEFEAT", score_ally: 5, score_enemy: 13, agent: "ジェット", map: "バインド", acs: 100, k: 5, d: 10 }),
  pt(2, 1, { result: "VICTORY", score_ally: 13, score_enemy: 9, agent: "セージ", map: "アセント", acs: 150, k: 8, d: 4 }),
];
const STATE: GraphViewState = { filter: { range: { kind: "all" }, agents: [], maps: [] }, metrics: ["acs", "dmg_r", "ability_r"], movingAverage: false };
function mount(points = P, state = STATE, width = 0) {
  const states: GraphViewState[] = [];
  const opened: [string, number][] = [];
  let recorded = 0;
  const handlers: GraphHandlers = { onState: (s) => states.push(s), onOpenMatch: (p, n) => opened.push([p, n]), onRecord: () => recorded++ };
  const el = document.createElement("div");
  if (width) Object.defineProperty(el, "clientWidth", { value: width });
  renderGraphView(el, points, state, [], handlers);
  return { el, states, opened, recorded: () => recorded };
}
const q = <E extends Element>(el: Element, sel: string) => el.querySelector(sel) as E;

describe("renderGraphView", () => {
  it("試合が0件のときは案内文と「試合を記録」ボタンを出す", () => {
    const m = mount([]);
    expect(m.el.textContent).toContain("まだスコアボードのある試合がありません");
    q<HTMLButtonElement>(m.el, "button.mm-record").click();
    expect(m.recorded()).toBe(1);
  });
  it("絞り込みの行(範囲・エージェント・マップ)を出し、変更で onState を呼ぶ", () => {
    const m = mount();
    const range = q<HTMLSelectElement>(m.el, "select.mm-range");
    range.value = "recent";
    range.dispatchEvent(new Event("change"));
    expect(m.states.at(-1)?.filter.range.kind).toBe("recent");
    const agent = q<HTMLInputElement>(m.el, 'input.mm-agent[value="セージ"]');
    agent.checked = true;
    agent.dispatchEvent(new Event("change"));
    expect(m.states.at(-1)?.filter.agents).toEqual(["セージ"]);
    expect(m.el.querySelectorAll("input.mm-map").length).toBe(2);
  });
  it("指標のチップを全指標分出し、押すと表示・非表示が切り替わる(onState)", () => {
    const m = mount();
    expect(m.el.querySelectorAll("button.mm-chip").length).toBeGreaterThanOrEqual(18);
    expect(q(m.el, 'button.mm-chip[data-metric="acs"]').classList.contains("mm-on")).toBe(true);
    q<HTMLButtonElement>(m.el, 'button.mm-chip[data-metric="acs"]').click();
    expect(m.states.at(-1)?.metrics).toEqual(["dmg_r", "ability_r"]);
    q<HTMLButtonElement>(m.el, 'button.mm-chip[data-metric="k"]').click();
    expect(m.states.at(-1)?.metrics).toContain("k");
  });
  it("まとめの数字(試合数、勝率、平均PS、平均K/D)を出す", () => {
    const t = q(mount(P.map((p) => ({ ...p, values: { ...p.values, ps: p.values.acs } }))).el, ".mm-summary").textContent ?? "";
    for (const w of ["3", "2勝 1敗 0分", "67%", "150"]) expect(t).toContain(w);
  });
  it("選んだ指標ごとにグラフ(SVG)を1枚出す", () => {
    expect(mount().el.querySelectorAll(".mm-chart-card svg")).toHaveLength(3);
  });
  it("値が1つもない指標のグラフは「記録なし」", () => {
    const cards = mount().el.querySelectorAll(".mm-chart-card");
    expect(cards[2].textContent).toContain("記録なし");
    expect(cards[0].textContent).not.toContain("記録なし");
  });
  it("一覧表は新しい試合が上で、行を押すと onOpenMatch を呼ぶ", () => {
    const m = mount();
    const rows = m.el.querySelectorAll("table.mm-table tbody tr");
    expect(rows[0].textContent).toContain("D2-1");
    (rows[2] as HTMLElement).click();
    expect(m.opened).toEqual([["試合メモ/Day 1.md", 1]]);
  });
  it("一覧表の列の見出しで並べ替わる", () => {
    const m = mount();
    q<HTMLElement>(m.el, 'th[data-sort="acs"]').click();
    const first = () => m.el.querySelector("table.mm-table tbody tr")?.textContent ?? "";
    expect(first()).toContain("D1-2"); // ACS 昇順(100)
    q<HTMLElement>(m.el, 'th[data-sort="acs"]').click();
    expect(first()).toContain("D1-1"); // 降順(200)
  });
  it("点を押すと onOpenMatch を呼ぶ", () => {
    const m = mount();
    (q(m.el, ".mm-chart-card circle") as unknown as HTMLElement).dispatchEvent(new Event("click", { bubbles: true }));
    expect(m.opened).toHaveLength(1);
    expect(m.opened[0][0]).toBe("試合メモ/Day 1.md");
  });
  it("幅が 600px 以上なら2列、未満なら1列のクラスを付ける", () => {
    expect(mount(P, STATE, 700).el.querySelector(".mm-graph")?.classList.contains("mm-cols-2")).toBe(true);
    expect(mount(P, STATE, 500).el.querySelector(".mm-graph")?.classList.contains("mm-cols-1")).toBe(true);
  });
});

describe("renderGraphView の PS(T-0188)", () => {
  const PS = [pt(1, 1, { result: "VICTORY", score_ally: 13, score_enemy: 2, agent: "セージ", ps: 80, acs: 200, k: 10, d: 5 }), pt(1, 2, { result: "DEFEAT", score_ally: 5, score_enemy: 13, agent: "ジェット", ps: 120, acs: 100, k: 5, d: 10 })];
  it("まとめに「平均PS」が出て、値は PS の平均", () => {
    const t = q(mount(PS).el, ".mm-summary").textContent ?? "";
    expect(t).toContain("平均PS");
    expect(t).toContain("100");
    expect(t).not.toContain("平均ACS");
  });
  it("一覧表に PS の列(th[data-sort=\"ps\"])があり、押すと PS で並べ替わる(ACS の列も残る)", () => {
    const m = mount(PS);
    expect(q(m.el, 'th[data-sort="acs"]')).not.toBeNull();
    q<HTMLElement>(m.el, 'th[data-sort="ps"]').click(); // 1回目は昇順(PS の小さい順)
    expect(q(m.el, "table.mm-table tbody tr").textContent).toContain("D1-1");
    q<HTMLElement>(m.el, 'th[data-sort="ps"]').click();
    expect(q(m.el, "table.mm-table tbody tr").textContent).toContain("D1-2");
  });
});

describe("renderGraphView の不明(T-0202)", () => {
  it("値がなく不明のキーのセルは「不明」、不明でない値なしのセルは「−」", () => {
    const U = [{ ...pt(1, 1, { agent: "セージ" }), values: { custom: {}, agent: "セージ", unknown: ["ps"] } as MatchPoint["values"] }];
    const cells = Array.from(q(mount(U).el, "table.mm-table tbody tr").querySelectorAll("td")).map((c) => c.textContent);
    expect(cells).toContain("不明");
    expect(cells.filter((c) => c === "不明")).toHaveLength(1);
    expect(cells).toContain("−");
  });
});

describe("renderGraphView の棒グラフとレーダー(T-0215)", () => {
  const PTS = [pt(1, 1, { ps: 100, result: "VICTORY", k: 2, d: 1 }), pt(1, 2, { ps: 200, result: "DEFEAT", k: 1, d: 1 })];
  const st = (extra: object): GraphViewState => ({ ...STATE, metrics: ["ps"], ...extra }) as GraphViewState;
  it("画面の順が 絞り込み・指標・まとめ・グラフ・レーダー・一覧表", () => {
    const order = Array.from(q(mount(PTS, st({})).el, ".mm-graph").children).map((c) => c.className.split(" ")[0]);
    expect(order).toEqual(["mm-filter", "mm-chips", "mm-summary", "mm-charts", "mm-radar", "mm-table"]);
  });
  it("切り替えボタンのラベルと data-kind が今の種類を表し、押すと chartKinds を更新した状態が onState に渡る", () => {
    const m = mount(PTS, st({}));
    const b = q<HTMLButtonElement>(m.el, 'button.mm-kind[data-metric="ps"]');
    expect([b.textContent, b.dataset.kind]).toEqual(["棒", "line"]);
    b.click();
    expect(m.states.at(-1)?.chartKinds).toEqual({ ps: "bar" });
    const bar = mount(PTS, st({ chartKinds: { ps: "bar" } }));
    const b2 = q<HTMLButtonElement>(bar.el, 'button.mm-kind[data-metric="ps"]');
    expect([b2.textContent, b2.dataset.kind]).toEqual(["折れ線", "bar"]);
    b2.click();
    expect(bar.states.at(-1)?.chartKinds).toEqual({ ps: "line" });
  });
  it("chartKinds が bar の指標は棒、それ以外は点で描く", () => {
    const m = mount(PTS, st({ metrics: ["ps", "kd"], chartKinds: { ps: "bar" } }));
    const cards = m.el.querySelectorAll(".mm-chart-card");
    expect(cards[0].querySelectorAll("rect.mm-bar")).toHaveLength(2);
    expect(cards[0].querySelectorAll("circle.mm-dot")).toHaveLength(0);
    expect(cards[1].querySelectorAll("circle.mm-dot").length).toBeGreaterThan(0);
  });
  it("棒のクリックで onOpenMatch が呼ばれる", () => {
    const m = mount(PTS, st({ chartKinds: { ps: "bar" } }));
    q<SVGElement>(m.el, "rect.mm-bar").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(m.opened).toEqual([["試合メモ/Day 1.md", 1]]);
  });
  it("レーダーの軸は初期設定の6本で、state.radar.metrics があればそれに従う", () => {
    expect(mount(PTS, st({})).el.querySelectorAll(".mm-radar text.mm-radar-label")).toHaveLength(6);
    const m = mount(PTS, st({ radar: { metrics: ["ps", "kd", "trade_r", "assist_r"], recent: 5, match: null } }));
    expect(m.el.querySelectorAll(".mm-radar text.mm-radar-label")).toHaveLength(4);
  });
  it("軸のチェックを外すと radar.metrics から減り、3つ未満になる変更は受け付けない", () => {
    const m = mount(PTS, st({}));
    const box = q<HTMLInputElement>(m.el, '.mm-radar input.mm-radar-axis[value="trade_r"]');
    box.checked = false;
    box.dispatchEvent(new Event("change"));
    expect(m.states.at(-1)?.radar?.metrics).toEqual(["ps", "kd", "dmg_r", "ability_r", "assist_r"]);
    const three = mount(PTS, st({ radar: { metrics: ["ps", "kd", "dmg_r"], recent: 5, match: null } }));
    const b3 = q<HTMLInputElement>(three.el, '.mm-radar input.mm-radar-axis[value="ps"]');
    b3.checked = false;
    b3.dispatchEvent(new Event("change"));
    expect(three.states).toHaveLength(0);
    expect(b3.checked).toBe(true);
  });
  it("直近N試合の入力で radar.recent を更新する(1未満や数字でない入力は 1)", () => {
    const m = mount(PTS, st({}));
    const n = q<HTMLInputElement>(m.el, ".mm-radar input.mm-radar-recent");
    n.value = "3";
    n.dispatchEvent(new Event("change"));
    expect(m.states.at(-1)?.radar?.recent).toBe(3);
    n.value = "0";
    n.dispatchEvent(new Event("change"));
    expect(m.states.at(-1)?.radar?.recent).toBe(1);
    n.value = "x";
    n.dispatchEvent(new Event("change"));
    expect(m.states.at(-1)?.radar?.recent).toBe(1);
  });
  it("選んだ試合の select の変更で radar.match を更新し、「選ばない」で null になる", () => {
    const m = mount(PTS, st({}));
    const sel = q<HTMLSelectElement>(m.el, ".mm-radar select.mm-radar-match");
    expect(Array.from(sel.options).map((o) => o.value)).toEqual(["", "試合メモ/Day 1.md#1", "試合メモ/Day 1.md#2"]);
    sel.value = "試合メモ/Day 1.md#2";
    sel.dispatchEvent(new Event("change"));
    expect(m.states.at(-1)?.radar?.match).toBe("試合メモ/Day 1.md#2");
    sel.value = "";
    sel.dispatchEvent(new Event("change"));
    expect(m.states.at(-1)?.radar?.match).toBeNull();
  });
  it("選んだ試合を選ぶと polygon.mm-radar-match が描かれ、凡例にも出る", () => {
    const m = mount(PTS, st({ radar: { metrics: ["ps", "kd", "dmg_r"], recent: 1, match: "試合メモ/Day 1.md#1" } }));
    expect(m.el.querySelector(".mm-radar polygon.mm-radar-match")?.getAttribute("data-values")).toBe("0.5,1,0");
    expect(m.el.querySelector(".mm-radar-legend .mm-radar-match")?.textContent).toContain("D1-1");
    expect(mount(PTS, st({})).el.querySelector(".mm-radar polygon.mm-radar-match")).toBeNull();
  });
});

describe("renderGraphView の一覧表の色分け(T-0247)", () => {
  const SC = [100, 100, 100, 100, 500].map((ps, i) => pt(1, i + 1, { ps, score_ally: i === 1 ? 5 : 13, score_enemy: i === 1 ? 13 : 2, result: "VICTORY" }));
  const cells = (el: HTMLElement, sel: string) => Array.from(el.querySelectorAll(`table.mm-table tbody ${sel}`));
  it.fails("得失点差の列を「スコア」の次に出し、プラスは mm-diff-pos、マイナスは mm-diff-neg [T-0247]", () => {
    const m = mount(SC, { ...STATE, metrics: ["ps"] });
    const heads = Array.from(m.el.querySelectorAll("table.mm-table thead th")).map((t) => t.textContent);
    expect(heads.indexOf("得失点差")).toBe(heads.indexOf("スコア") + 1);
    const diffs = cells(m.el, "td.mm-score-diff");
    expect(diffs.map((c) => c.textContent).sort()).toEqual(["+11", "+11", "+11", "+11", "-8"]);
    expect(diffs.filter((c) => c.classList.contains("mm-diff-neg"))).toHaveLength(1);
    expect(diffs.filter((c) => c.classList.contains("mm-diff-pos"))).toHaveLength(4);
  });
  it.fails("数値のセル(PS・ACS・ダメージ/R・アビリティ/R)に good・bad・strong を付ける [T-0247]", () => {
    const m = mount(SC, { ...STATE, metrics: ["ps"] });
    const ps = cells(m.el, 'td[data-metric="ps"]');
    expect(ps).toHaveLength(5);
    expect(ps.filter((c) => c.classList.contains("mm-bad"))).toHaveLength(4);
    const best = ps.filter((c) => c.classList.contains("mm-good"));
    expect(best).toHaveLength(1);
    expect(best[0].classList.contains("mm-strong")).toBe(true);
    expect(cells(m.el, 'td[data-metric="acs"]').every((c) => !/mm-good|mm-bad/.test(c.className))).toBe(true); // 値なし
  });
  it.fails("得失点差の見出しで並べ替えられる [T-0247]", () => {
    const m = mount(SC, { ...STATE, metrics: ["ps"] });
    q<HTMLElement>(m.el, 'th[data-sort="diff"]').click();
    expect(cells(m.el, "td.mm-score-diff")[0].textContent).toBe("-8");
  });
});
