// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { renderSettings } from "../../src/shell/dom";
import { defaultSettings, type PluginSettings } from "../../src/settings/settings";

function mount(initial: PluginSettings = defaultSettings()) {
  const changes: PluginSettings[] = [];
  const el = document.createElement("div");
  renderSettings(el, initial, (s) => changes.push(s));
  return { el, changes, last: () => changes[changes.length - 1] };
}
const q = <E extends Element>(el: Element, sel: string) => el.querySelector(sel) as E;
const fire = (e: Element, type: string) => e.dispatchEvent(new Event(type, { bubbles: true }));
const analysisFields = (s: PluginSettings) => s.templates.find((t) => t.step === "analysis")!.fields;

describe("renderSettings", () => {
  it("保存先フォルダの入力の変更で onChange を呼ぶ", () => {
    const m = mount();
    const input = q<HTMLInputElement>(m.el, 'input[name="folder"]');
    expect(input.value).toBe("試合メモ/");
    input.value = "別/";
    fire(input, "change");
    expect(m.last().folder).toBe("別/");
  });
  it("追加の指標を追加・削除できる", () => {
    const m = mount();
    const input = q<HTMLInputElement>(m.el, "input.mm-new-metric");
    input.value = "ヘッドショット";
    q<HTMLButtonElement>(m.el, "button.mm-add-metric").click();
    expect(m.last().customMetrics).toEqual(["ヘッドショット"]);
    q<HTMLButtonElement>(m.el, "button.mm-remove-metric").click();
    expect(m.last().customMetrics).toEqual([]);
  });
  it("依頼文を編集できる", () => {
    const m = mount();
    const ta = q<HTMLTextAreaElement>(m.el, 'textarea[name="instruction"]');
    ta.value = "新しい依頼";
    fire(ta, "change");
    expect(m.last().instruction).toBe("新しい依頼");
  });
  it("移動平均のオン・オフを切り替えられる", () => {
    const m = mount();
    const cb = q<HTMLInputElement>(m.el, 'input[name="movingAverage"]');
    cb.checked = true;
    fire(cb, "change");
    expect(m.last().movingAverage).toBe(true);
  });
  it("各ステップの欄を追加・削除・名前変更・並べ替えできる", () => {
    const m = mount();
    const section = () => q(m.el, '[data-step="analysis"]');
    q<HTMLButtonElement>(section(), "button.mm-add-field").click();
    expect(analysisFields(m.last())).toHaveLength(4);
    const first = analysisFields(m.last())[0];
    const name = section().querySelector("input.mm-field-name") as HTMLInputElement;
    name.value = "名前変更";
    fire(name, "change");
    expect(analysisFields(m.last())[0].label).toBe("名前変更");
    q<HTMLButtonElement>(section(), "button.mm-down").click();
    expect(analysisFields(m.last())[1].id).toBe(first.id);
    q<HTMLButtonElement>(section(), "button.mm-del").click();
    expect(analysisFields(m.last())).toHaveLength(3);
  });
  it("「初期値に戻す」で入力欄の設定を初期値にする", () => {
    const m = mount();
    q<HTMLButtonElement>(m.el, '[data-step="analysis"] button.mm-add-field').click();
    q<HTMLButtonElement>(m.el, "button.mm-reset").click();
    expect(m.last().templates).toEqual(defaultSettings().templates);
  });
  it("一覧の名前が行として並び、キーごとの data-options の欄がある", () => {
    const m = mount({ ...defaultSettings(), agents: ["A", "B"], maps: ["M"] });
    expect(m.el.querySelectorAll('[data-options="agents"] .mm-option-row')).toHaveLength(2);
    expect(m.el.querySelectorAll('[data-options="maps"] .mm-option-row')).toHaveLength(1);
    expect(m.el.querySelector('[data-options="agents"] .mm-option-row')?.textContent).toContain("A");
  });
  it("名前を入れて「追加」を押すと onChange に追加後の一覧が渡る", () => {
    const m = mount({ ...defaultSettings(), agents: ["A"], maps: [] });
    q<HTMLInputElement>(m.el, '[data-options="agents"] input.mm-option-new').value = "B";
    q<HTMLButtonElement>(m.el, '[data-options="agents"] button.mm-option-add').click();
    expect(m.last().agents).toEqual(["A", "B"]);
  });
  it("重複・空の名前では onChange を呼ばない", () => {
    const m = mount({ ...defaultSettings(), agents: ["A"], maps: [] });
    const input = q<HTMLInputElement>(m.el, '[data-options="agents"] input.mm-option-new');
    input.value = "A";
    q<HTMLButtonElement>(m.el, '[data-options="agents"] button.mm-option-add').click();
    input.value = "  ";
    q<HTMLButtonElement>(m.el, '[data-options="agents"] button.mm-option-add').click();
    expect(m.changes).toHaveLength(0);
  });
  it("「削除」「↑」「↓」で、その名前が消える・1つ前後に動く", () => {
    const m = mount({ ...defaultSettings(), agents: ["A", "B", "C"], maps: [] });
    const row = (i: number) => m.el.querySelectorAll('[data-options="agents"] .mm-option-row')[i];
    q<HTMLButtonElement>(row(1), "button.mm-option-up").click();
    expect(m.last().agents).toEqual(["B", "A", "C"]);
    q<HTMLButtonElement>(m.el.querySelectorAll('[data-options="agents"] .mm-option-row')[0], "button.mm-option-down").click();
    expect(m.last().agents).toEqual(["A", "B", "C"]);
    q<HTMLButtonElement>(m.el.querySelectorAll('[data-options="agents"] .mm-option-row')[2], "button.mm-option-remove").click();
    expect(m.last().agents).toEqual(["A", "B"]);
  });
  it("「初期値に戻す」でそのキーの一覧が標準に戻る", () => {
    const m = mount({ ...defaultSettings(), agents: ["A"], maps: ["M"] });
    q<HTMLButtonElement>(m.el, '[data-options="maps"] button.mm-option-reset').click();
    expect(m.last().maps).toContain("アセント");
    expect(m.last().agents).toEqual(["A"]);
  });
});

describe("renderSettings の計算で作る特徴量(T-0247)", () => {
  const withDerived = (derived: { name: string; formula: string }[] = []) => mount({ ...defaultSettings(), derivedMetrics: derived });
  const add = (m: ReturnType<typeof mount>, name: string, formula: string) => {
    q<HTMLInputElement>(m.el, "[data-derived] input.mm-derived-name").value = name;
    q<HTMLInputElement>(m.el, "[data-derived] input.mm-derived-formula").value = formula;
    q<HTMLButtonElement>(m.el, "[data-derived] button.mm-derived-add").click();
  };
  it.fails("定義の行(名前・式・削除)と、使える名前の説明を出す [T-0247]", () => {
    const m = withDerived([{ name: "KA/D", formula: "(k+a)/d" }]);
    const rows = m.el.querySelectorAll("[data-derived] .mm-derived-row");
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain("KA/D");
    expect(rows[0].textContent).toContain("(k+a)/d");
    expect(q(m.el, "[data-derived]").textContent).toContain("rounds");
  });
  it.fails("追加すると onChange に derivedMetrics を渡し、入力欄とエラーを消して再描画する [T-0247]", () => {
    const m = withDerived();
    add(m, "KA/D", "(k+a)/d");
    expect(m.last().derivedMetrics).toEqual([{ name: "KA/D", formula: "(k+a)/d" }]);
    expect(m.el.querySelectorAll("[data-derived] .mm-derived-row")).toHaveLength(1);
    expect(q<HTMLInputElement>(m.el, "[data-derived] input.mm-derived-name").value).toBe("");
  });
  it.fails("式・名前の誤りでは onChange を呼ばず、理由を .mm-derived-error に出す。成功すると消える [T-0247]", () => {
    const m = withDerived();
    add(m, "壊れた", "(k+");
    add(m, "未知", "foo+1");
    add(m, "ps", "k");
    expect(m.changes).toHaveLength(0);
    expect(q(m.el, "[data-derived] .mm-derived-error").textContent).toContain("ps");
    add(m, "OK", "k+a");
    expect(m.changes).toHaveLength(1);
    expect(q(m.el, "[data-derived] .mm-derived-error").textContent).toBe("");
  });
  it.fails("削除すると onChange に derivedMetrics から消したものを渡す [T-0247]", () => {
    const m = withDerived([{ name: "A", formula: "k" }, { name: "B", formula: "d" }]);
    q<HTMLButtonElement>(m.el, "[data-derived] .mm-derived-row button.mm-derived-remove").click();
    expect(m.last().derivedMetrics).toEqual([{ name: "B", formula: "d" }]);
  });
});
