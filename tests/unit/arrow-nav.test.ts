// @vitest-environment happy-dom
// 入力ボックスで ↓/↑ を押すと、下/上の入力ボックスへ移動する(T-0371)
import { afterEach, describe, expect, it } from "vitest";
import { renderWizardStep } from "../../src/shell/dom";
import { defaultTemplates } from "../../src/wizard/flow";
import type { WizardState } from "../../src/wizard/types";

function mount(scoreboard: Record<string, string> = {}, extra: Partial<WizardState> = {}) {
  const el = document.createElement("div");
  document.body.append(el);
  renderWizardStep(el, { step: "result", matchNumber: 1, fields: {}, scoreboard, ...extra }, defaultTemplates(), [], { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, { agents: ["セージ"], maps: [], customMetrics: ["HS"] });
  return el;
}
const field = (el: Element, f: string) => el.querySelector(`input[data-field="${f}"]`) as HTMLInputElement;
const press = (target: Element, key: string) => {
  const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  target.dispatchEvent(e);
  return e;
};
const active = () => (document.activeElement as HTMLElement | null)?.getAttribute("data-field");

describe("↓/↑ で入力ボックスを移る", () => {
  afterEach(() => { document.body.replaceChildren(); });
  it("数値表: ↓ で下の入力ボックス、↑ で上の入力ボックスへ(既定の動作は止める)", () => {
    const el = mount();
    field(el, "ps").focus();
    const down = press(field(el, "ps"), "ArrowDown");
    expect(active()).toBe("k");
    expect(down.defaultPrevented).toBe(true);
    press(field(el, "k"), "ArrowDown");
    expect(active()).toBe("d");
    press(field(el, "d"), "ArrowUp");
    expect(active()).toBe("k");
  });
  it("無効の欄(「不明」にした欄)は飛ばす", () => {
    const el = mount({ k: "?" });
    field(el, "ps").focus();
    press(field(el, "ps"), "ArrowDown");
    expect(active()).toBe("d");
  });
  it("表の最後の入力ボックスの下には何もないので、何も起きない(既定の動作も止めない)", () => {
    const el = mount();
    const inputs = Array.from(el.querySelectorAll<HTMLInputElement>("input[data-field]:not(:disabled)"));
    const last = inputs[inputs.length - 1];
    last.focus();
    const e = press(last, "ArrowDown");
    expect(e.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(last);
  });
  it("追加の指標(AFK など)の入力欄にも移れる", () => {
    const el = mount();
    field(el, "custom.HS").focus();
    press(field(el, "custom.HS"), "ArrowDown");
    expect(active()).toBe("score_ally"); // 追加の指標の次は、数値表の先頭
  });
  it("メンバー・敵チームの表: 同じ列の次の行へ移る。行がなければ止まる", () => {
    const el = mount({}, { team: [{}, {}], enemy: [{}, {}] });
    field(el, "member.0.ps").focus();
    press(field(el, "member.0.ps"), "ArrowDown");
    expect(active()).toBe("member.1.ps");
    press(field(el, "member.1.k"), "ArrowUp");
    expect(active()).toBe("member.0.k");
    // 敵の行(チェックを入れた行)も、同じ表の中で同じ列の次の行へ移る(統合した表。T-0426)
    field(el, "member.2.d").focus();
    press(field(el, "member.2.d"), "ArrowDown");
    expect(active()).toBe("member.3.d");
  });
  it("複数行のテキスト欄(textarea)・選択欄(select)・チェックボックスでは、矢印キーを奪わない", () => {
    const el = mount();
    const sel = el.querySelector("select") as HTMLSelectElement;
    sel.focus();
    expect(press(sel, "ArrowDown").defaultPrevented).toBe(false);
    const box = el.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(press(box, "ArrowDown").defaultPrevented).toBe(false);
    const ta = el.querySelector("textarea") as HTMLTextAreaElement;
    expect(press(ta, "ArrowDown").defaultPrevented).toBe(false);
  });
  it("Enter でも、↓ と同じく次の入力ボックスへ移る。Shift+Enter は↑と同じ", () => {
    const el = mount();
    field(el, "ps").focus();
    const e = press(field(el, "ps"), "Enter");
    expect(active()).toBe("k");
    expect(e.defaultPrevented).toBe(true);
    const back = new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true, cancelable: true });
    field(el, "k").dispatchEvent(back);
    expect(active()).toBe("ps");
  });
  it("Enter: 表(メンバー・敵チーム)では次の欄(右隣)へ。行末では次の行の先頭の欄へ。Shift+Enter は前の欄へ", () => {
    const el = mount({}, { team: [{}, {}], enemy: [{}, {}] });
    const order = ["member.0.ps", "member.0.k", "member.0.d", "member.0.a", "member.0.trade", "member.0.fb", "member.0.plants", "member.0.defuses"];
    field(el, order[0]).focus();
    for (let i = 0; i < order.length - 1; i++) {
      press(field(el, order[i]), "Enter");
      expect(active()).toBe(order[i + 1]);
    }
    // 行末の次は、次の行の先頭(エージェントの選択欄)
    press(field(el, "member.0.defuses"), "Enter");
    expect(document.activeElement?.getAttribute("data-field")).toBe("member.1.agent");
    // 選択欄でも Enter で次の欄へ
    press(document.activeElement as HTMLElement, "Enter");
    expect(active()).toBe("member.1.ps");
    // Shift+Enter は前の欄へ(先頭の欄からは前の行の末尾へ)
    const back = (target: Element) => target.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true, cancelable: true }));
    back(field(el, "member.1.ps"));
    expect(document.activeElement?.getAttribute("data-field")).toBe("member.1.agent");
    back(document.activeElement as HTMLElement);
    expect(active()).toBe("member.0.defuses");
    // 敵の行も同じ並び(統合した表。敵も全項目を入力する): PS → K → D → A → トレード…
    field(el, "member.2.ps").focus();
    for (const f of ["member.2.k", "member.2.d", "member.2.a", "member.2.trade"]) {
      press(document.activeElement as HTMLElement, "Enter");
      expect(active()).toBe(f);
    }
  });
  it("Enter: 表の最後の欄では何もしない(既定の動作も止めない)", () => {
    const el = mount({}, { enemy: [{}, {}] });
    const last = field(el, "member.1.defuses");
    last.focus();
    expect(press(last, "Enter").defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(last);
  });
  it("↓/↑ は、表の中では今までどおり同じ列の次/前の行(Enter とは別)", () => {
    const el = mount({}, { team: [{}, {}] });
    field(el, "member.0.k").focus();
    press(field(el, "member.0.k"), "ArrowDown");
    expect(active()).toBe("member.1.k");
  });
  it("表の外の選択欄(エージェント・マップ)では、Enter を奪わない", () => {
    const el = mount();
    const sel = el.querySelector("select") as HTMLSelectElement;
    expect(press(sel, "Enter").defaultPrevented).toBe(false);
  });
  it("日本語入力の変換中(確定の Enter)では移らない", () => {
    const el = mount();
    field(el, "ps").focus();
    const e = new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true });
    field(el, "ps").dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
    expect(active()).toBe("ps");
  });
  it("Enter は、複数行のテキスト欄(改行)・ボタンでは奪わない", () => {
    const el = mount();
    const ta = el.querySelector("textarea") as HTMLTextAreaElement;
    expect(press(ta, "Enter").defaultPrevented).toBe(false);
    const btn = el.querySelector("button") as HTMLButtonElement;
    expect(press(btn, "Enter").defaultPrevented).toBe(false);
  });
  it("矢印・Enter 以外のキーは何もしない", () => {
    const el = mount();
    field(el, "ps").focus();
    expect(press(field(el, "ps"), "Tab").defaultPrevented).toBe(false);
    expect(press(field(el, "ps"), "a").defaultPrevented).toBe(false);
    expect(active()).toBe("ps");
  });
});
