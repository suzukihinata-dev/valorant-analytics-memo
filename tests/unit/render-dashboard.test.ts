// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { renderDashboard } from "../../src/shell/dom";
import type { DashboardState, MatchPoint } from "../../src/graph/types";
import type { ScoreboardValues } from "../../src/core/types";

const pt = (day: number, n: number, v: Partial<ScoreboardValues>): MatchPoint => ({ day, matchNumber: n, path: `試合メモ/Day ${day}.md`, label: `D${day}-${n}`, values: { custom: {}, ...v } });
const ST = (over: Partial<DashboardState> = {}): DashboardState => ({
  filter: { range: { kind: "all" }, agents: [], maps: [] },
  trend: { metrics: ["ps"], overlay: false },
  heatmap: { metrics: ["ps", "k", "d"] },
  table: { metrics: ["ps", "d"] },
  ...over,
});
const P = [1, 2, 3, 4].map((n) => pt(n <= 2 ? 1 : 2, n <= 2 ? n : n - 2, { ps: n * 100, k: n, d: 10 - n * 2, agent: n % 2 ? "セージ" : "ジェット", result: "VICTORY", score_ally: 13, score_enemy: n }));
function mount(points = P, state = ST(), ctx = { customMetrics: [] as string[], derived: [] as { name: string; formula: string }[] }) {
  const states: DashboardState[] = [];
  const opened: [string, number][] = [];
  let recorded = 0;
  const el = document.createElement("div");
  renderDashboard(el, points, state, ctx, { onState: (s) => states.push(s), onOpenMatch: (p, n) => opened.push([p, n]), onRecord: () => recorded++ });
  return { el, states, opened, recorded: () => recorded };
}
const q = <E extends Element>(el: Element, sel: string) => el.querySelector(sel) as E;
const fire = (e: Element, type: string) => e.dispatchEvent(new Event(type, { bubbles: true }));

describe("renderDashboard(T-0247)", () => {
  it("「均す」ボタンを折れ線のときだけ出し、押下状態を示し、押すと smooth を反転して通知する(T-0480)", () => {
    const toggle = (el: Element) => el.querySelector<HTMLButtonElement>('.mm-dash-trend button.mm-smooth-toggle[aria-label="均す"]');
    expect(toggle(mount().el)).toBeNull(); // 棒(既定)では出さない
    const off = mount(P, ST({ trend: { metrics: ["ps"], overlay: false, kind: "line" } }));
    expect(toggle(off.el)?.getAttribute("aria-pressed")).toBe("false");
    toggle(off.el)!.click();
    expect(off.states.at(-1)?.trend.smooth).toBe(true);
    const on = mount(P, ST({ trend: { metrics: ["ps"], overlay: true, kind: "line", smooth: true } }));
    expect(toggle(on.el)?.getAttribute("aria-pressed")).toBe("true");
    expect(toggle(on.el)!.classList.contains("mm-on")).toBe(true);
    toggle(on.el)!.click();
    expect(on.states.at(-1)?.trend.smooth).toBe(false);
  });
  it("推移の試合数と指標リストを開く操作を表示する", () => {
    const m = mount();
    expect(m.el.querySelector('input[aria-label="平均する試合数"]')).not.toBeNull();
    expect(m.el.querySelector('button[aria-label="表示する指標"]')).not.toBeNull();
  });
  it("試合数の入力欄は見えるラベル付きで、指標リストのボタンと1つの操作行にまとまる(T-0467)", () => {
    const row = q<HTMLElement>(mount().el, ".mm-dash-trend .mm-trend-controls");
    const label = row.querySelector("label");
    expect(label?.textContent).toContain("平均する試合数");
    expect(label?.querySelector('input[aria-label="平均する試合数"]')).not.toBeNull();
    expect(row.querySelector('button[aria-label="表示する指標"]')).not.toBeNull();
    expect(row.querySelector(".mm-trend-window-error")).not.toBeNull();
  });
  it("試合数が未指定(旧設定)なら入力欄に初期値5を出す(T-0467)", () => {
    expect(q<HTMLInputElement>(mount().el, 'input[aria-label="平均する試合数"]').value).toBe("5");
    expect(q<HTMLInputElement>(mount(P, ST({ trend: { metrics: ["ps"], overlay: false, windowSize: 9 } })).el, 'input[aria-label="平均する試合数"]').value).toBe("9");
  });
  it("平均する試合数を変更すると新しい設定を通知する", () => {
    const m = mount();
    const input = q<HTMLInputElement>(m.el, 'input[aria-label="平均する試合数"]');
    input.value = "7";
    fire(input, "change");
    expect((m.states.at(-1)?.trend as { windowSize?: number }).windowSize).toBe(7);
  });
  it("指標選択を開いて検索し、候補を選べる", () => {
    const m = mount();
    const open = q<HTMLButtonElement>(m.el, 'button[aria-label="表示する指標"]');
    open.click();
    const search = q<HTMLInputElement>(m.el, 'input[aria-label="指標を検索"]');
    expect(open.getAttribute("aria-expanded")).toBe("true");
    search.value = "デス";
    fire(search, "input");
    const death = q<HTMLButtonElement>(m.el, '.mm-trend-metric-list button[data-metric="d"]');
    expect(death.hidden).toBe(false);
    death.click();
    expect(m.states.at(-1)?.trend.metrics).toContain("d");
  });
  it("指標リストは Escape で閉じ、開くボタンにフォーカスを戻す(T-0467)", () => {
    const m = mount();
    document.body.append(m.el);
    const open = q<HTMLButtonElement>(m.el, 'button[aria-label="表示する指標"]');
    open.click();
    const search = q<HTMLInputElement>(m.el, 'input[aria-label="指標を検索"]');
    expect(document.activeElement).toBe(search);
    search.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(q<HTMLElement>(m.el, ".mm-trend-metric-menu").hidden).toBe(true);
    expect(open.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(open);
    m.el.remove();
  });
  it("指標を選んで描き直しても、リストは開いたままで検索語と絞り込みを保つ(複数選択を続けられる。T-0467)", () => {
    const el = document.createElement("div");
    document.body.append(el);
    const ctx = { customMetrics: [] as string[], derived: [] as { name: string; formula: string }[] };
    const handlers = { onState: (next: DashboardState) => renderDashboard(el, P, next, ctx, handlers), onOpenMatch: () => {}, onRecord: () => {} };
    renderDashboard(el, P, ST(), ctx, handlers);
    q<HTMLButtonElement>(el, 'button[aria-label="表示する指標"]').click();
    const search = q<HTMLInputElement>(el, 'input[aria-label="指標を検索"]');
    search.value = "デス";
    fire(search, "input");
    q<HTMLButtonElement>(el, '.mm-trend-metric-list button[data-metric="d"]').click();
    expect(q<HTMLElement>(el, ".mm-trend-metric-menu").hidden).toBe(false);
    expect(q<HTMLButtonElement>(el, 'button[aria-label="表示する指標"]').getAttribute("aria-expanded")).toBe("true");
    expect(q<HTMLInputElement>(el, 'input[aria-label="指標を検索"]').value).toBe("デス");
    expect(q<HTMLButtonElement>(el, '.mm-trend-metric-list button[data-metric="ps"]').hidden).toBe(true);
    expect(q<HTMLButtonElement>(el, '.mm-trend-metric-list button[data-metric="d"]').getAttribute("aria-pressed")).toBe("true");
    el.remove();
  });
  it("保存済みの指標が選択状態で表示され、選び直すと解除できる(T-0467)", () => {
    const m = mount(P, ST({ trend: { metrics: ["ps", "d"], overlay: false } }));
    const chip = (id: string) => q<HTMLButtonElement>(m.el, `.mm-trend-metric-list button[data-metric="${id}"]`);
    expect([chip("ps").getAttribute("aria-pressed"), chip("d").getAttribute("aria-pressed"), chip("k").getAttribute("aria-pressed")]).toEqual(["true", "true", "false"]);
    chip("ps").click();
    expect(m.states.at(-1)?.trend.metrics).toEqual(["d"]);
  });
  it("不正な試合数は保存せず入力理由を表示する", () => {
    const m = mount();
    const input = q<HTMLInputElement>(m.el, 'input[aria-label="平均する試合数"]');
    input.value = "0";
    fire(input, "change");
    expect(m.states).toHaveLength(0);
    expect(m.el.querySelector(".mm-trend-window-error")?.textContent).toContain("1以上の整数");
  });
  it("0件では案内と「試合を記録」ボタンだけを出す", () => {
    const m = mount([]);
    expect(m.el.textContent).toContain("まだスコアボードのある試合がありません");
    q<HTMLButtonElement>(m.el, "button.mm-record").click();
    expect(m.recorded()).toBe(1);
    expect(m.el.querySelector(".mm-dash-trend")).toBeNull();
  });
  it("絞り込み・まとめ・棒グラフ・ヒートマップ・表の順に描く", () => {
    const order = Array.from(q(mount().el, ".mm-dashboard").children).map((c) => c.className.split(" ")[0]);
    expect(order).toEqual(["mm-dash-summary", "mm-filter", "mm-dash-level", "mm-dash-trend", "mm-dash-heatmap", "mm-dash-table"]);
  });
  it("期間: すべて・直近N・Dayの範囲の選択と入力で onState に新しい filter を渡す", () => {
    const m = mount();
    const chips = Array.from(m.el.querySelectorAll<HTMLButtonElement>('.mm-filter-row[data-row="period"] button.mm-chip'));
    expect(chips.map((c) => c.dataset.range)).toEqual(["all", "recent", "days"]);
    chips[1].click();
    expect(m.states.at(-1)?.filter.range).toEqual({ kind: "recent", count: 5 });
    chips[2].click();
    expect(m.states.at(-1)?.filter.range).toEqual({ kind: "days", from: 1, to: 2 });
    const d = mount(P, ST({ filter: { range: { kind: "days", from: 1, to: 2 }, agents: [], maps: [] } }));
    const from = q<HTMLInputElement>(d.el, "input.mm-days-from");
    expect([from.value, q<HTMLInputElement>(d.el, "input.mm-days-to").value]).toEqual(["1", "2"]);
    from.value = "2";
    fire(from, "change");
    expect(d.states.at(-1)?.filter.range).toEqual({ kind: "days", from: 2, to: 2 });
    const r = mount(P, ST({ filter: { range: { kind: "recent", count: 3 }, agents: [], maps: [] } }));
    const n = q<HTMLInputElement>(r.el, "input.mm-range-value");
    n.value = "2";
    fire(n, "change");
    expect(r.states.at(-1)?.filter.range).toEqual({ kind: "recent", count: 2 });
  });
  it("期間とエージェント・マップの絞り込みが全体(まとめ・表・ヒートマップの試合数)に効く", () => {
    const rows = (m: ReturnType<typeof mount>) => m.el.querySelectorAll(".mm-dash-table tbody tr").length;
    expect(rows(mount())).toBe(4);
    expect(rows(mount(P, ST({ filter: { range: { kind: "days", from: 2, to: 3 }, agents: [], maps: [] } })))).toBe(2);
    expect(rows(mount(P, ST({ filter: { range: { kind: "recent", count: 3 }, agents: [], maps: [] } })))).toBe(3);
    const ag = mount(P, ST({ filter: { range: { kind: "all" }, agents: ["セージ"], maps: [] } }));
    expect(rows(ag)).toBe(2);
    expect(q(ag.el, ".mm-dash-summary").textContent).toContain("2");
    expect(q<HTMLButtonElement>(mount().el, 'button.mm-chip[data-value="セージ"]')).not.toBeNull();
  });
  it("まとめが期間内の試合数・勝率・平均PS・平均K/D を出す", () => {
    const t = q(mount().el, ".mm-dash-summary").textContent ?? "";
    for (const w of ["試合数", "4", "勝率", "100%", "平均PS", "250", "平均K/D"]) expect(t).toContain(w);
  });
  it("特徴量のチップが trend.metrics を切り替え、並べるでは特徴量ごとの棒グラフ、重ね合わせでは1枚を出す", () => {
    const m = mount(P, ST({ trend: { metrics: ["ps", "k"], overlay: false } }));
    expect(m.el.querySelectorAll(".mm-dash-trend .mm-chart-card")).toHaveLength(2);
    expect(m.el.querySelectorAll(".mm-dash-trend .mm-chart-card rect.mm-bar")).toHaveLength(8);
    expect(q(m.el, '.mm-dash-trend button.mm-chip[data-metric="ps"]').classList.contains("mm-on")).toBe(true);
    q<HTMLButtonElement>(m.el, '.mm-dash-trend button.mm-chip[data-metric="d"]').click();
    expect(m.states.at(-1)?.trend.metrics).toEqual(["ps", "k", "d"]);
    q<HTMLButtonElement>(m.el, '.mm-dash-trend button.mm-chip[data-metric="ps"]').click();
    expect(m.states.at(-1)?.trend.metrics).toEqual(["k"]);
    const o = mount(P, ST({ trend: { metrics: ["ps", "k"], overlay: true } }));
    expect(o.el.querySelectorAll(".mm-dash-trend .mm-chart-card")).toHaveLength(0);
    expect(o.el.querySelectorAll(".mm-dash-trend .mm-overlay rect.mm-overlay-bar")).toHaveLength(8);
    const none = mount(P, ST({ trend: { metrics: [], overlay: false } }));
    expect(none.el.querySelector(".mm-dash-trend")?.textContent).toContain("特徴量を選んでください");
  });
  it("重ね合わせの切り替えボタンのラベルと trend.overlay の反転", () => {
    const a = mount();
    const b = q<HTMLButtonElement>(a.el, ".mm-dash-trend button.mm-overlay-toggle");
    expect(b.textContent).toBe("重ね合わせ");
    b.click();
    expect(a.states.at(-1)?.trend.overlay).toBe(true);
    const c = mount(P, ST({ trend: { metrics: ["ps"], overlay: true } }));
    const b2 = q<HTMLButtonElement>(c.el, ".mm-dash-trend button.mm-overlay-toggle");
    expect(b2.textContent).toBe("並べる");
    b2.click();
    expect(c.states.at(-1)?.trend.overlay).toBe(false);
  });
  it("棒を押すと onOpenMatch が呼ばれる(並べる・重ね合わせの両方)", () => {
    const m = mount();
    q<SVGElement>(m.el, ".mm-dash-trend rect.mm-bar").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(m.opened).toEqual([["試合メモ/Day 1.md", 1]]);
    const o = mount(P, ST({ trend: { metrics: ["ps"], overlay: true } }));
    q<SVGElement>(o.el, ".mm-dash-trend rect.mm-overlay-bar").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(o.opened).toEqual([["試合メモ/Day 1.md", 1]]);
  });
  it("ヒートマップのセルの data-r・表示・クラス・title、特徴量のチェックの切り替え", () => {
    const m = mount();
    const c = (x: string, y: string) => q<HTMLElement>(m.el, `.mm-dash-heatmap td[data-x="${x}"][data-y="${y}"]`);
    expect([c("k", "ps").dataset.r, c("k", "ps").textContent]).toEqual(["1", "1.00"]);
    expect([c("d", "ps").dataset.r, c("d", "ps").textContent]).toEqual(["-1", "-1.00"]);
    expect(c("k", "ps").classList.contains("mm-heat-pos")).toBe(true);
    expect(c("d", "ps").classList.contains("mm-heat-neg")).toBe(true);
    expect(c("d", "ps").style.getPropertyValue("--mm-heat")).toBe("1");
    expect(c("k", "ps").title).toBe("PS × キル: r=1.00 (n=4)");
    expect(m.el.querySelectorAll(".mm-dash-heatmap td[data-x]")).toHaveLength(9);
    const box = q<HTMLButtonElement>(m.el, '.mm-dash-heatmap button.mm-heat-metric[data-metric="k"]');
    expect(box.classList.contains("mm-on")).toBe(true);
    box.click();
    expect(m.states.at(-1)?.heatmap.metrics).toEqual(["ps", "d"]);
  });
  it("ヒートマップは値が足りない組を「−」で色なしにし、対角線は 1.00。特徴量が2つ未満なら案内", () => {
    const few = [pt(1, 1, { ps: 1, k: 1 }), pt(1, 2, { ps: 2, k: 2 }), pt(1, 3, { ps: 3 })];
    const m = mount(few, ST({ heatmap: { metrics: ["ps", "k"] } }));
    const kc = q<HTMLElement>(m.el, '.mm-dash-heatmap td[data-x="k"][data-y="ps"]');
    expect([kc.dataset.r, kc.textContent, kc.className]).toEqual(["", "−", expect.not.stringMatching(/mm-heat/)]);
    expect(q<HTMLElement>(m.el, '.mm-dash-heatmap td[data-x="ps"][data-y="ps"]').textContent).toBe("1.00");
    expect(q<HTMLElement>(m.el, '.mm-dash-heatmap td[data-x="k"][data-y="k"]').textContent).toBe("−"); // k は2つだけ
    expect(mount(P, ST({ heatmap: { metrics: ["ps"] } })).el.querySelector(".mm-dash-heatmap")?.textContent).toContain("2つ以上");
  });
  it("表の列(得失点差を含む)と、古い試合が上の並び、行を押すと onOpenMatch", () => {
    const m = mount();
    expect(Array.from(m.el.querySelectorAll(".mm-dash-table thead th")).map((t) => t.textContent)).toEqual(["Dayと試合", "結果", "スコア", "得失点差", "PS", "キル".replace("キル", "デス")]);
    const rows = Array.from(m.el.querySelectorAll(".mm-dash-table tbody tr"));
    expect(rows.map((r) => r.querySelector("td")?.textContent)).toEqual(["D1-1", "D1-2", "D2-1", "D2-2"]);
    (rows[2] as HTMLElement).click();
    expect(m.opened).toEqual([["試合メモ/Day 2.md", 1]]);
  });
  it("表の色分け: good・bad・strong(小さいほうが良い指標は逆)、値のないセルは色なし、不明は「不明」", () => {
    const base = [100, 100, 100, 100, 500].map((ps, i) => pt(1, i + 1, { ps, d: ps === 500 ? 2 : 10 }));
    const cls = (m: ReturnType<typeof mount>, id: string) => Array.from(m.el.querySelectorAll(`.mm-dash-table tbody td[data-metric="${id}"]`)).map((c) => c.className);
    const m = mount(base);
    expect(cls(m, "ps").slice(0, 4).every((c) => c.includes("mm-bad") && !c.includes("mm-strong"))).toBe(true);
    expect(cls(m, "ps")[4]).toMatch(/mm-good.*mm-strong|mm-strong.*mm-good/);
    expect(cls(m, "d")[4]).toMatch(/mm-good.*mm-strong|mm-strong.*mm-good/);
    expect(cls(m, "d")[0]).toContain("mm-bad");
    const miss = mount([pt(1, 1, { ps: 100 }), pt(1, 2, { unknown: ["ps"] }), pt(1, 3, {}), pt(1, 4, { ps: 300 })]);
    const cells = Array.from(miss.el.querySelectorAll('.mm-dash-table tbody td[data-metric="ps"]'));
    expect(cells.map((c) => c.textContent)).toEqual(["100.0", "不明", "−", "300.0"]);
    expect(cells[1].className).not.toMatch(/mm-good|mm-bad/);
    expect(cells[2].className).not.toMatch(/mm-good|mm-bad/);
  });
  it("得失点差のプラス・マイナスの色と表示", () => {
    const pts = [pt(1, 1, { score_ally: 13, score_enemy: 2 }), pt(1, 2, { score_ally: 5, score_enemy: 13 }), pt(1, 3, { score_ally: 12, score_enemy: 12 }), pt(1, 4, {})];
    const cells = Array.from(mount(pts).el.querySelectorAll(".mm-dash-table tbody td.mm-score-diff"));
    expect(cells.map((c) => c.textContent)).toEqual(["+11", "-8", "0", "−"]);
    expect(cells[0].classList.contains("mm-diff-pos")).toBe(true);
    expect(cells[1].classList.contains("mm-diff-neg")).toBe(true);
    expect(cells[2].className).not.toMatch(/mm-diff-(pos|neg)/);
    expect(cells[3].className).not.toMatch(/mm-diff-(pos|neg)/);
  });
  it("計算で作る特徴量・手入力の特徴量が、チップ・ヒートマップ・表に出て、applyDerived の結果を使う", () => {
    const pts = [pt(1, 1, { k: 4, a: 2, d: 3, custom: { ヘッド: 2 } }), pt(1, 2, { k: 6, a: 0, d: 2, custom: { ヘッド: 4 } }), pt(1, 3, { k: 5, a: 1, d: 0, custom: { ヘッド: 6 } })];
    const ctx = { customMetrics: ["ヘッド"], derived: [{ name: "KA/D", formula: "(k+a)/d" }] };
    const m = mount(pts, ST({ trend: { metrics: ["custom.KA/D", "custom.ヘッド"], overlay: false }, heatmap: { metrics: ["k", "custom.KA/D", "custom.ヘッド"] }, table: { metrics: ["custom.KA/D"] } }), ctx);
    expect(m.el.querySelector('.mm-dash-trend button.mm-chip[data-metric="custom.KA/D"]')).not.toBeNull();
    expect(m.el.querySelector('.mm-dash-trend button.mm-chip[data-metric="custom.ヘッド"]')).not.toBeNull();
    expect(m.el.querySelectorAll(".mm-dash-trend .mm-chart-card")).toHaveLength(2);
    expect(Array.from(m.el.querySelectorAll('.mm-dash-table td[data-metric="custom.KA/D"]')).map((c) => c.textContent)).toEqual(["2.00", "3.00", "−"]);
    expect(q<HTMLElement>(m.el, '.mm-dash-heatmap td[data-x="custom.ヘッド"][data-y="k"]').textContent).not.toBeNull();
    expect(m.el.querySelector('.mm-dash-heatmap button.mm-heat-metric[data-metric="custom.KA/D"]')).not.toBeNull();
  });
});
