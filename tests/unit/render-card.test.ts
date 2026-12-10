// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { renderCard } from "../../src/shell/dom";
import { buildCardModel } from "../../src/view/card";
import { parseScoreboard } from "../../src/core/scoreboard";

const render = (body: string, onEdit = () => {}) => {
  const el = document.createElement("div");
  renderCard(el, buildCardModel(parseScoreboard(body)), onEdit);
  return el;
};

describe("renderCard", () => {
  it("header・main・grid の3段を描く", () => {
    const el = render("result: VICTORY\nscore: 13-2\nagent: セージ\nmap: アセント\nacs: 57\nkda: 1/8/7\ndmg_r: 38.9");
    expect(el.querySelector(".mm-card-header")?.textContent).toContain("13-2");
    expect(el.querySelector(".mm-card-header")?.textContent).toContain("セージ");
    expect(el.querySelector(".mm-card-main")?.textContent).toContain("1/8/7");
    expect(el.querySelector(".mm-card-main")?.textContent).toContain("57");
    expect(el.querySelector(".mm-card-grid")?.textContent).toContain("ダメージ/R");
    expect(el.querySelector(".mm-card-grid")?.textContent).toContain("38.9");
  });
  it("結果のクラス(mm-result-win/loss/draw/none)を付ける", () => {
    expect(render("result: VICTORY").querySelector(".mm-result-win")).not.toBeNull();
    expect(render("result: DEFEAT").querySelector(".mm-result-loss")).not.toBeNull();
    expect(render("result: DRAW").querySelector(".mm-result-draw")).not.toBeNull();
    expect(render("acs: 1").querySelector(".mm-result-none")).not.toBeNull();
  });
  it("値のない項目は描かない", () => {
    const el = render("result: DRAW");
    expect(el.querySelector(".mm-card-grid")).toBeNull();
    expect(el.querySelector(".mm-card-main")).toBeNull();
    expect(el.textContent).not.toContain("undefined");
  });
  it("読めない行の通知を表示する", () => {
    expect(render("acs: 1\n読めない").querySelector(".mm-notice")?.textContent).toBe("読めない行があります(2行目)");
    expect(render("acs: 1").querySelector(".mm-notice")).toBeNull();
  });
  it("「編集」ボタンで onEdit を呼ぶ", () => {
    let n = 0;
    (render("acs: 1", () => n++).querySelector("button.mm-edit") as HTMLButtonElement).click();
    expect(n).toBe(1);
  });
  it("再描画しても前の内容が残らない", () => {
    const el = document.createElement("div");
    renderCard(el, buildCardModel(parseScoreboard("agent: セージ")), () => {});
    renderCard(el, buildCardModel(parseScoreboard("agent: ジェット")), () => {});
    expect(el.textContent).not.toContain("セージ");
    expect(el.querySelectorAll(".mm-card")).toHaveLength(1);
  });
});

describe("renderCard の PS(T-0188)", () => {
  const labels = (body: string) => Array.from(render(body).querySelectorAll(".mm-card-main .mm-stat-label")).map((e) => e.textContent);
  it("中の段の並びが PS、ACS、K/D/A、K/D の順で、PS がなければ ACS から", () => {
    expect(labels("ps: 57\nacs: 40\nkda: 1/8/7")).toEqual(["PS", "ACS", "K/D/A", "K/D"]);
    expect(labels("acs: 40\nkda: 1/8/7")).toEqual(["ACS", "K/D/A", "K/D"]);
  });
});

describe("renderCard の不明(T-0202)", () => {
  it.fails("result が不明なら結果なしの色のクラスと「不明」を出す [T-0202]", () => {
    const el = render("result: ?\nps: 57");
    expect(el.querySelector(".mm-result-none")).not.toBeNull();
    expect(el.querySelector(".mm-card-header")?.textContent).toContain("不明");
  });
  it.fails("score・agent が不明なら、ヘッダーに「不明」を出す [T-0202]", () => {
    const t = render("result: VICTORY\nscore: ?\nagent: ?").querySelector(".mm-card-header")?.textContent ?? "";
    expect(t.match(/不明/g)?.length).toBe(2);
  });
  it.fails("ps・kda が不明なら、中の段に値の代わりに「不明」を出す [T-0202]", () => {
    const stats = Array.from(render("ps: ?\nkda: ?").querySelectorAll(".mm-card-main .mm-stat")).map((e) => e.textContent);
    expect(stats).toEqual(["PS不明", "K/D/A不明"]);
  });
});
