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
});
