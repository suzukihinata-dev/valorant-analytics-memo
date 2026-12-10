// @vitest-environment happy-dom
// REQ-121 ビューのテンプレート / REQ-122 名前付きの分析設定(T-0292)
import { describe, expect, it } from "vitest";
import { defaultDashboard, loadDashboardState, saveDashboardState } from "../../src/graph/refresh";
import { renderDashboard } from "../../src/shell/dom";
import type { DashboardState, MatchPoint } from "../../src/graph/types";

const pt = (n: number, v: object): MatchPoint => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom: {}, ...v } as MatchPoint["values"] });
const pts = [1, 2, 3, 4].map((n) => pt(n, { ps: n * 10, k: n, d: 5 - n, result: n % 2 ? "VICTORY" : "DEFEAT", agent: "セージ" }));
const base = (): DashboardState => ({
  ...defaultDashboard(),
  trend: { metrics: ["ps", "k"], overlay: true, kind: "line" },
  heatmap: { metrics: ["ps", "k", "d"], confidence: 95, hidden: ["k\td"] },
});
function mount(st: DashboardState) {
  const states: DashboardState[] = [];
  const el = document.createElement("div");
  renderDashboard(el, pts, st, { customMetrics: [], derived: [] }, { onState: (s) => states.push(s), onOpenMatch() {}, onRecord() {} });
  return { el, states };
}
const bar = (el: Element, kind: string) => el.querySelector(`.mm-template-bar[data-kind="${kind}"]`) as HTMLElement;
const q = <E extends Element>(el: Element, sel: string) => el.querySelector(sel) as E;
function save(el: Element, kind: string, name: string) {
  const input = q<HTMLInputElement>(bar(el, kind), "input.mm-template-name");
  input.value = name;
  input.dispatchEvent(new Event("input"));
  q<HTMLButtonElement>(bar(el, kind), "button.mm-template-save").click();
}
function pick(el: Element, kind: string, name: string, action: "apply" | "delete") {
  const sel = q<HTMLSelectElement>(bar(el, kind), "select.mm-template-select");
  sel.value = name;
  sel.dispatchEvent(new Event("change"));
  q<HTMLButtonElement>(bar(el, kind), `button.mm-template-${action}`).click();
}

describe("推移グラフのテンプレート", () => {
  it("今の設定(特徴量・重ね合わせ・棒/折れ線)に名前を付けて保存する。空の名前は保存しない", () => {
    const { el, states } = mount(base());
    save(el, "trend", "  ");
    expect(states).toHaveLength(0);
    save(el, "trend", "打撃系");
    expect(states.at(-1)?.templates?.trend).toEqual([{ name: "打撃系", value: { metrics: ["ps", "k"], overlay: true, kind: "line" } }]);
  });
  it("同じ名前で保存すると上書きする", () => {
    const st = { ...base(), templates: { trend: [{ name: "A", value: { metrics: ["d"], overlay: false } }, { name: "B", value: { metrics: ["a"], overlay: false } }] } };
    const { el, states } = mount(st);
    save(el, "trend", "A");
    expect(states.at(-1)?.templates?.trend?.map((t) => [t.name, t.value.metrics])).toEqual([["A", ["ps", "k"]], ["B", ["a"]]]);
  });
  it("選んで適用すると推移の設定だけが置き換わる。削除もできる", () => {
    const st = { ...base(), templates: { trend: [{ name: "A", value: { metrics: ["d"], overlay: false, kind: "bar" as const } }] } };
    const { el, states } = mount(st);
    expect(Array.from(bar(el, "trend").querySelectorAll("select.mm-template-select option")).map((o) => (o as HTMLOptionElement).value)).toEqual(["", "A"]);
    pick(el, "trend", "A", "apply");
    expect(states.at(-1)?.trend).toEqual({ metrics: ["d"], overlay: false, kind: "bar" });
    expect(states.at(-1)?.heatmap).toEqual(st.heatmap);
    expect(states.at(-1)?.templates?.trend).toHaveLength(1);
    pick(el, "trend", "A", "delete");
    expect(states.at(-1)?.templates).toBeUndefined();
  });
  it("何も選ばずに適用・削除しても何も起きない", () => {
    const { el, states } = mount(base());
    q<HTMLButtonElement>(bar(el, "trend"), "button.mm-template-apply").click();
    q<HTMLButtonElement>(bar(el, "trend"), "button.mm-template-delete").click();
    expect(states).toHaveLength(0);
  });
});
describe("ヒートマップのテンプレート", () => {
  it("特徴量・信頼区間・非表示の組を保存し、適用で戻す(コピーなので元と共有しない)", () => {
    const { el, states } = mount(base());
    save(el, "heatmap", "有意のみ");
    const saved = states.at(-1)!;
    expect(saved.templates?.heatmap).toEqual([{ name: "有意のみ", value: { metrics: ["ps", "k", "d"], confidence: 95, hidden: ["k\td"] } }]);
    const other = mount({ ...saved, heatmap: { metrics: ["ps"] } });
    pick(other.el, "heatmap", "有意のみ", "apply");
    expect(other.states.at(-1)?.heatmap).toEqual({ metrics: ["ps", "k", "d"], confidence: 95, hidden: ["k\td"] });
    expect(other.states.at(-1)?.heatmap.hidden).not.toBe(saved.templates?.heatmap?.[0].value.hidden);
    expect(other.states.at(-1)?.trend).toEqual(saved.trend);
  });
  it("推移とヒートマップのテンプレートは別々に持つ", () => {
    const { el, states } = mount(base());
    save(el, "trend", "T");
    expect(states.at(-1)?.templates?.heatmap).toBeUndefined();
  });
});
describe("名前付きの分析設定(ページ全体)", () => {
  const preset = (el: Element) => q<HTMLElement>(el, '.mm-filter .mm-template-bar[data-kind="preset"]');
  const withFilters = (): DashboardState => ({
    ...base(),
    filter: { range: { kind: "recent", count: 3 }, agents: ["セージ"], maps: [], performance: "under", results: ["DEFEAT"], conditions: [{ metric: "ps", op: ">=", value: 1 }] },
    table: { metrics: ["ps", "d"], filter: { performance: "out" } },
  });
  it("絞り込み・推移・ヒートマップ・表の設定をまとめて保存する(テンプレートや分析設定は入れない)", () => {
    const st = { ...withFilters(), templates: { trend: [{ name: "T", value: { metrics: ["d"], overlay: false } }] } };
    const { el, states } = mount(st);
    const input = q<HTMLInputElement>(preset(el), "input.mm-template-name");
    input.value = "アンダーパフォーム条件洗い出し用";
    input.dispatchEvent(new Event("input"));
    q<HTMLButtonElement>(preset(el), "button.mm-template-save").click();
    const p = states.at(-1)?.presets?.[0];
    expect(p?.name).toBe("アンダーパフォーム条件洗い出し用");
    expect(p?.value).toEqual({ filter: st.filter, trend: st.trend, heatmap: st.heatmap, table: st.table });
    expect(Object.keys(p!.value)).not.toContain("templates");
    expect(states.at(-1)?.templates).toEqual(st.templates);
  });
  it("呼び出すと全体の設定が置き換わり、テンプレートと分析設定は残る", () => {
    const saved = withFilters();
    const view = { filter: saved.filter, trend: saved.trend, heatmap: saved.heatmap, table: saved.table };
    const st: DashboardState = { ...defaultDashboard(), templates: { heatmap: [{ name: "H", value: { metrics: ["ps", "k"] } }] }, presets: [{ name: "ピック相性分析用", value: view }, { name: "他", value: { ...view, filter: { ...saved.filter, agents: [] } } }] };
    const { el, states } = mount(st);
    pick(el, "preset", "ピック相性分析用", "apply");
    const next = states.at(-1)!;
    expect({ filter: next.filter, trend: next.trend, heatmap: next.heatmap, table: next.table }).toEqual(view);
    expect(next.templates).toEqual(st.templates);
    expect(next.presets).toHaveLength(2);
    void el;
    expect(preset(el).querySelector("input.mm-template-name")).not.toBeNull();
  });
  it("同じ名前で保存すると上書き、削除で消える", () => {
    const st: DashboardState = { ...withFilters(), presets: [{ name: "X", value: { filter: defaultDashboard().filter, trend: defaultDashboard().trend, heatmap: defaultDashboard().heatmap, table: defaultDashboard().table } }] };
    const { el, states } = mount(st);
    const input = q<HTMLInputElement>(preset(el), "input.mm-template-name");
    input.value = "X";
    input.dispatchEvent(new Event("input"));
    q<HTMLButtonElement>(preset(el), "button.mm-template-save").click();
    expect(states.at(-1)?.presets).toHaveLength(1);
    expect(states.at(-1)?.presets?.[0].value.filter).toEqual(st.filter);
    pick(el, "preset", "X", "delete");
    expect(states.at(-1)?.presets).toBeUndefined();
  });
  it("条件リセットは、保存済みの分析設定・テンプレートを消さない", () => {
    const st: DashboardState = { ...withFilters(), presets: [{ name: "X", value: { filter: defaultDashboard().filter, trend: defaultDashboard().trend, heatmap: defaultDashboard().heatmap, table: defaultDashboard().table } }], templates: { trend: [{ name: "T", value: { metrics: ["d"], overlay: false } }] } };
    const { el, states } = mount(st);
    q<HTMLButtonElement>(el, "button.mm-filter-reset").click();
    expect(states.at(-1)?.presets).toHaveLength(1);
    expect(states.at(-1)?.templates).toEqual(st.templates);
  });
});
describe("保存と復元", () => {
  const kv = () => { let data: Record<string, unknown> = {}; return { load: async () => data, save: async (d: Record<string, unknown>) => { data = d; } }; };
  it("テンプレートと分析設定を保存・復元する", async () => {
    const view = { filter: defaultDashboard().filter, trend: base().trend, heatmap: base().heatmap, table: defaultDashboard().table };
    const st: DashboardState = { ...base(), templates: { trend: [{ name: "T", value: base().trend }], heatmap: [{ name: "H", value: base().heatmap }] }, presets: [{ name: "P", value: view }] };
    const s = kv();
    await saveDashboardState(s, st);
    expect(await loadDashboardState(s)).toEqual(st);
  });
  it("壊れたテンプレート・分析設定は捨て、ほかは残す", async () => {
    const view = { filter: defaultDashboard().filter, trend: base().trend, heatmap: base().heatmap, table: defaultDashboard().table };
    const raw = { ...base(), templates: { trend: [{ name: "ok", value: base().trend }, { name: "", value: base().trend }, { name: 3 }, { name: "x", value: { metrics: "no" } }], heatmap: "zzz" }, presets: [{ name: "P", value: view }, { value: view }, "q", { name: "bad", value: 5 }] };
    const back = await loadDashboardState({ load: async () => ({ dashboardState: raw }), save: async () => {} });
    expect(back.templates?.trend?.map((t) => t.name)).toEqual(["ok"]);
    expect(back.templates?.heatmap).toBeUndefined();
    expect(back.presets?.map((p) => p.name)).toEqual(["P"]);
  });
  it("何も保存していなければ、templates・presets のキーは作らない", async () => {
    const back = await loadDashboardState({ load: async () => ({ dashboardState: base() }), save: async () => {} });
    expect("templates" in back).toBe(false);
    expect("presets" in back).toBe(false);
  });
});
