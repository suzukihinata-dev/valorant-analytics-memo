// @vitest-environment happy-dom
// ラウンドの記録の画面(入力の横長の表とカードの表示。T-0341)
import { describe, expect, it } from "vitest";
import { parseScoreboard } from "../../src/core/scoreboard";
import { renderCard, renderWizardStep } from "../../src/shell/dom";
import { defaultTemplates } from "../../src/wizard/flow";
import { buildCardModel } from "../../src/view/card";
import type { FieldError, WizardState } from "../../src/wizard/types";

function mount(scoreboard: Record<string, string> = {}, errors: FieldError[] = []) {
  const changes: WizardState[] = [];
  const el = document.createElement("div");
  renderWizardStep(el, { step: "result", matchNumber: 1, fields: {}, scoreboard }, defaultTemplates(), errors, { onChange: (s) => changes.push(s), onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, { agents: [], maps: [] });
  return { el, changes, rounds: () => changes.at(-1)?.scoreboard.rounds, start: () => changes.at(-1)?.scoreboard.start_side };
}
const q = <E extends Element>(el: Element, sel: string) => el.querySelector(sel) as E;
const win = (el: Element, n: number) => q<HTMLButtonElement>(el, `button.mm-round-win[data-round="${n}"]`);
const loss = (el: Element, n: number) => q<HTMLButtonElement>(el, `button.mm-round-loss[data-round="${n}"]`);
const side = (el: Element, n: number) => q<HTMLButtonElement>(el, `button.mm-round-side[data-round="${n}"]`);

describe("入力: ラウンドの記録(横長の表のボタン)", () => {
  it("試合結果の画面に「ラウンドの記録」があり、24ラウンド分の列(番号・サイド・勝ち/負けのボタン)を横に並べる", () => {
    const { el } = mount({ start_side: "attack" });
    expect(q(el, ".mm-rounds .mm-rounds-title").textContent).toBe("ラウンドの記録");
    const heads = Array.from(el.querySelectorAll(".mm-rounds-table thead th")).map((t) => t.textContent);
    expect(heads.slice(1, 4)).toEqual(["1", "2", "3"]);
    expect(el.querySelectorAll(".mm-rounds-table button.mm-round-win")).toHaveLength(24);
    expect(el.querySelectorAll(".mm-rounds-table button.mm-round-loss")).toHaveLength(24);
    expect(el.querySelectorAll(".mm-rounds-table button.mm-round-side")).toHaveLength(24);
    // サイドは開始サイドから自動(1〜12 攻撃、13〜24 防衛)
    expect([side(el, 1).textContent, side(el, 12).textContent, side(el, 13).textContent]).toEqual(["攻", "攻", "守"]);
  });
  it("開始サイド(攻撃/防衛)のボタンで start_side を決める。選ぶまでは勝ち/負けのボタンを押せない", () => {
    const m = mount();
    expect(win(m.el, 1).disabled).toBe(true);
    q<HTMLButtonElement>(m.el, 'button.mm-start-side[data-side="defense"]').click();
    expect(m.start()).toBe("defense");
    expect(win(m.el, 1).disabled).toBe(false);
    expect(side(m.el, 1).textContent).toBe("守");
    expect(side(m.el, 13).textContent).toBe("攻");
  });
  it("勝ち・負けのボタンを押していくと rounds に積まれ、同じボタンをもう一度押すと不明に戻る", () => {
    const m = mount({ start_side: "attack" });
    win(m.el, 1).click();
    loss(m.el, 2).click();
    win(m.el, 3).click();
    expect(m.rounds()).toBe("A+ A- A+");
    expect(win(m.el, 1).classList.contains("mm-on")).toBe(true);
    expect(loss(m.el, 2).classList.contains("mm-on")).toBe(true);
    loss(m.el, 2).click();
    expect(m.rounds()).toBe("A+ A? A+");
    win(m.el, 3).click();
    expect(m.rounds()).toBe("A+"); // 末尾の不明は落とす
  });
  it("飛ばして押したラウンドの手前は、サイドだけ決まった不明で埋める。13ラウンド目から守りになる", () => {
    const m = mount({ start_side: "attack" });
    win(m.el, 13).click();
    const tokens = (m.rounds() as string).split(" ");
    expect(tokens).toHaveLength(13);
    expect(tokens[0]).toBe("A?");
    expect(tokens[12]).toBe("D+");
  });
  it("ラウンドごとのサイドのボタンで、そのラウンドの攻撃/守りを入れ替えられる(延長・例外の修正)", () => {
    const m = mount({ start_side: "attack", rounds: "A+ A- A+" });
    side(m.el, 2).click();
    expect(m.rounds()).toBe("A+ D- A+");
  });
  it("既存の rounds を読み込んで、ボタンを押した状態で表示する", () => {
    const { el } = mount({ start_side: "defense", rounds: "D+ D- A+" });
    expect(win(el, 1).classList.contains("mm-on")).toBe(true);
    expect(loss(el, 2).classList.contains("mm-on")).toBe(true);
    expect(win(el, 3).classList.contains("mm-on")).toBe(true);
    expect(side(el, 3).textContent).toBe("攻");
  });
  it("集計(攻撃・防衛それぞれの勝ち負けと合計)を表の下に出す", () => {
    const { el } = mount({ start_side: "attack", rounds: "A+ A+ A- D+ D- D-" });
    const t = q(el, ".mm-rounds-summary").textContent ?? "";
    expect(t).toContain("攻撃 2勝1敗");
    expect(t).toContain("防衛 1勝2敗");
    expect(t).toContain("3-3");
  });
  it("24ラウンドを超えたら延長のラウンドの列が1つずつ増え、「クリア」で空に戻る", () => {
    const tokens = Array.from({ length: 24 }, (_, i) => (i < 12 ? "A+" : "D+")).join(" ");
    const m = mount({ start_side: "attack", rounds: tokens });
    expect(m.el.querySelectorAll(".mm-rounds-table button.mm-round-win")).toHaveLength(25);
    q<HTMLButtonElement>(m.el, "button.mm-rounds-clear").click();
    expect(m.rounds()).toBe("");
  });
  it("rounds の入力チェックのエラーを出す", () => {
    const { el } = mount({ start_side: "attack" }, [{ field: "rounds", message: "ラウンドの記録を読み取れません" }]);
    expect(q(el, ".mm-rounds .mm-error").textContent).toContain("読み取れません");
  });
});
describe("カード: ラウンドの経過と攻撃・防衛の勝ち負け", () => {
  const card = (body: string) => {
    const el = document.createElement("div");
    renderCard(el, buildCardModel(parseScoreboard(body)), () => {});
    return el;
  };
  it("ラウンドごとのマス(勝ちは緑・負けは赤、サイドの文字つき)と、攻撃/防衛の勝ち負けを出す", () => {
    const el = card("result: VICTORY\nstart_side: attack\nrounds: A+ A- D+ D?");
    const cells = Array.from(el.querySelectorAll(".mm-card-rounds .mm-round-cell"));
    expect(cells.map((c) => [c.textContent, c.className.includes("mm-round-win"), c.className.includes("mm-round-loss"), c.className.includes("mm-round-unknown")])).toEqual([
      ["攻", true, false, false], ["攻", false, true, false], ["守", true, false, false], ["守", false, false, true],
    ]);
    const t = el.querySelector(".mm-card-rounds .mm-rounds-summary")?.textContent ?? "";
    expect(t).toContain("攻撃 1勝1敗");
    expect(t).toContain("防衛 1勝0敗");
  });
  it("rounds がなければ出さない", () => {
    expect(card("result: VICTORY").querySelector(".mm-card-rounds")).toBeNull();
  });
});
