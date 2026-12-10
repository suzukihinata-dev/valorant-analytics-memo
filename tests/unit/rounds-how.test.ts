// @vitest-environment happy-dom
// ラウンドごとの勝ち方・負け方(全滅・爆発・解除・時間切れ。T-0359)
import { describe, expect, it } from "vitest";
import { allowedHows, howBreakdown, parseRounds, serializeRounds, HOW_LABEL } from "../../src/core/rounds";
import { parseScoreboard, serializeScoreboard } from "../../src/core/scoreboard";
import { buildCardModel } from "../../src/view/card";
import { renderCard, renderWizardStep } from "../../src/shell/dom";
import { defaultTemplates } from "../../src/wizard/flow";
import type { WizardState } from "../../src/wizard/types";

describe("形式: A+b = 攻撃で勝ち(スパイク爆発)", () => {
  it("勝ち負けの後ろに k(全滅)・b(爆発)・d(解除)・t(時間切れ)を付けて読み書きする", () => {
    const r = parseRounds("A+b A-d D+t D-k A+k D?")!;
    expect(r.map((x) => x.how)).toEqual(["bomb", "defuse", "time", "kill", "kill", undefined]);
    expect(serializeRounds(r)).toBe("A+b A-d D+t D-k A+k D?");
  });
  it("理由なしの記録は今までどおり読める", () => {
    expect(serializeRounds(parseRounds("A+ D-")!)).toBe("A+ D-");
  });
  it("サイドと勝敗に合わない理由・不明のラウンドの理由は読めない", () => {
    expect(parseRounds("A+d")).toBeNull(); // 攻撃が解除して勝つことはない
    expect(parseRounds("D-t")).toBeNull();
    expect(parseRounds("A?k")).toBeNull();
    expect(parseRounds("A+x")).toBeNull();
  });
  it("scoreboard ブロックにそのまま入って往復する", () => {
    const body = "start_side: attack\nrounds: A+b A-d D+t";
    const p = parseScoreboard(body);
    expect(p.unreadable).toEqual([]);
    expect(serializeScoreboard(p.values)).toBe(body);
  });
});
describe("allowedHows / 表示名", () => {
  it("攻撃勝ち=全滅・爆発、攻撃負け=全滅・解除・時間切れ、防衛勝ち=全滅・解除・時間切れ、防衛負け=全滅・爆発", () => {
    expect(allowedHows("A", true)).toEqual(["kill", "bomb"]);
    expect(allowedHows("A", false)).toEqual(["kill", "defuse", "time"]);
    expect(allowedHows("D", true)).toEqual(["kill", "defuse", "time"]);
    expect(allowedHows("D", false)).toEqual(["kill", "bomb"]);
    expect(allowedHows("A", null)).toEqual([]);
    expect(HOW_LABEL.defuse).toBe("解除");
  });
});
describe("集計", () => {
  it("勝ち・負けそれぞれの理由の内訳を数える", () => {
    const s = howBreakdown(parseRounds("A+k A+b A+b A-d A-k D+t D-b")!);
    expect(s.atk.win).toEqual({ kill: 1, bomb: 2 });
    expect(s.atk.loss).toEqual({ defuse: 1, kill: 1 });
    expect(s.def.win).toEqual({ time: 1 });
    expect(s.def.loss).toEqual({ bomb: 1 });
  });
});

function mount(scoreboard: Record<string, string>) {
  const changes: WizardState[] = [];
  const el = document.createElement("div");
  renderWizardStep(el, { step: "result", matchNumber: 1, fields: {}, scoreboard }, defaultTemplates(), [], { onChange: (s) => changes.push(s), onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, { agents: [], maps: [] });
  return { el, rounds: () => changes.at(-1)?.scoreboard.rounds };
}
const how = (el: Element, n: number) => el.querySelector(`button.mm-round-how[data-round="${n}"]`) as HTMLButtonElement;
const win = (el: Element, n: number) => el.querySelector(`button.mm-round-win[data-round="${n}"]`) as HTMLButtonElement;
const loss = (el: Element, n: number) => el.querySelector(`button.mm-round-loss[data-round="${n}"]`) as HTMLButtonElement;

describe("入力: 理由のボタン", () => {
  it("「理由」の行に、ラウンドごとのボタンがある。結果が未入力のラウンドでは押せない", () => {
    const { el } = mount({ start_side: "attack" });
    expect(el.querySelectorAll(".mm-rounds-table button.mm-round-how")).toHaveLength(24);
    expect(how(el, 1).disabled).toBe(true);
    expect(how(el, 1).textContent).toBe("−");
  });
  it("押すたびに、そのラウンドで選べる理由を順に切り替え、最後は未選択に戻る(攻撃で勝った: 全滅 → 爆発 → 未選択)", () => {
    const m = mount({ start_side: "attack", rounds: "A+" });
    expect(how(m.el, 1).disabled).toBe(false);
    how(m.el, 1).click();
    expect(m.rounds()).toBe("A+k");
    expect(how(m.el, 1).textContent).toBe("全滅");
    how(m.el, 1).click();
    expect(m.rounds()).toBe("A+b");
    expect(how(m.el, 1).textContent).toBe("爆発");
    how(m.el, 1).click();
    expect(m.rounds()).toBe("A+");
  });
  it("負けのラウンドは負けの理由(攻撃で負けた: 全滅 → 解除 → 時間切れ)", () => {
    const m = mount({ start_side: "attack", rounds: "A-" });
    for (const [t, tok] of [["全滅", "A-k"], ["解除", "A-d"], ["時間", "A-t"]]) { how(m.el, 1).click(); expect(how(m.el, 1).textContent).toBe(t); expect(m.rounds()).toBe(tok); }
    how(m.el, 1).click();
    expect(m.rounds()).toBe("A-");
  });
  it("勝ち負けやサイドを変えて、今の理由が使えなくなったら理由を消す。同じ理由が使えるなら残す", () => {
    const m = mount({ start_side: "attack", rounds: "A+b" });
    win(m.el, 1).click(); // 勝ちを外す → 不明
    expect(m.rounds()).toBe("");
    const m2 = mount({ start_side: "attack", rounds: "A+k" });
    loss(m2.el, 1).click(); // 勝ち → 負け。全滅は負けでも使える
    expect(m2.rounds()).toBe("A-k");
    const m3 = mount({ start_side: "attack", rounds: "A+b" });
    loss(m3.el, 1).click(); // 爆発は攻撃の負けでは使えない
    expect(m3.rounds()).toBe("A-");
  });
  it("既存の理由を読み込んで表示する", () => {
    const { el } = mount({ start_side: "defense", rounds: "D+t D-b" });
    expect(how(el, 1).textContent).toBe("時間");
    expect(how(el, 2).textContent).toBe("爆発");
  });
});
describe("カード", () => {
  it("ラウンドのマスの吹き出しに理由を入れ、集計に理由の内訳を出す", () => {
    const el = document.createElement("div");
    renderCard(el, buildCardModel(parseScoreboard("start_side: attack\nrounds: A+b A+k A-d")), () => {});
    const cells = Array.from(el.querySelectorAll(".mm-card-rounds .mm-round-cell")) as HTMLElement[];
    expect(cells[0].title).toContain("スパイク爆発");
    expect(cells[2].title).toContain("スパイク解除");
    const t = el.querySelector(".mm-card-rounds .mm-rounds-summary")?.textContent ?? "";
    expect(t).toContain("勝ち 全滅1・爆発1");
    expect(t).toContain("負け 解除1");
  });
  it("理由の記録がなければ内訳は出さない", () => {
    const el = document.createElement("div");
    renderCard(el, buildCardModel(parseScoreboard("rounds: A+ A-")), () => {});
    expect(el.querySelector(".mm-card-rounds .mm-rounds-summary")?.textContent).not.toContain("勝ち 全滅");
  });
});
