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
  it.fails("値がなく不明のキーのセルは「不明」、不明でない値なしのセルは「−」 [T-0202]", () => {
    const U = [{ ...pt(1, 1, { agent: "セージ" }), values: { custom: {}, agent: "セージ", unknown: ["ps"] } as MatchPoint["values"] }];
    const cells = Array.from(q(mount(U).el, "table.mm-table tbody tr").querySelectorAll("td")).map((c) => c.textContent);
    expect(cells).toContain("不明");
    expect(cells.filter((c) => c === "不明")).toHaveLength(1);
    expect(cells).toContain("−");
  });
});
