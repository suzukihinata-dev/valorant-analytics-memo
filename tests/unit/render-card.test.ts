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
  it("result が不明なら結果なしの色のクラスと「不明」を出す", () => {
    const el = render("result: ?\nps: 57");
    expect(el.querySelector(".mm-result-none")).not.toBeNull();
    expect(el.querySelector(".mm-card-header")?.textContent).toContain("不明");
  });
  it("score・agent が不明なら、ヘッダーに「不明」を出す", () => {
    const t = render("result: VICTORY\nscore: ?\nagent: ?").querySelector(".mm-card-header")?.textContent ?? "";
    expect(t.match(/不明/g)?.length).toBe(2);
  });
  it("ps・kda が不明なら、中の段に値の代わりに「不明」を出す", () => {
    const stats = Array.from(render("ps: ?\nkda: ?").querySelectorAll(".mm-card-main .mm-stat")).map((e) => e.textContent);
    expect(stats).toEqual(["PS不明", "K/D/A不明"]);
  });
});

describe("renderCard の比較(T-0228)", () => {
  const radar = { size: 320, axes: [{ id: "ps", label: "PS", max: 200 }, { id: "kd", label: "K/D", max: 2 }, { id: "dmg_r", label: "ダメージ/R", max: 0 }], series: [{ key: "all" as const, label: "Dayの平均", values: [0.75, 0.5, 0] }, { key: "match" as const, label: "この試合", values: [1, 1, 0] }] };
  const compare = { rows: [
    { id: "ps", label: "PS", value: 200, dayAvg: 150, diff: 50, unknown: false },
    { id: "kd", label: "K/D", value: 1.5, dayAvg: 1.5, diff: 0, unknown: false },
    { id: "dmg_r", label: "ダメージ/R", value: null, dayAvg: null, diff: null, unknown: false },
    { id: "trade_r", label: "トレード/R", value: null, dayAvg: 0.1, diff: null, unknown: true },
  ], radar };
  const withCompare = () => {
    const el = document.createElement("div");
    renderCard(el, buildCardModel(parseScoreboard("ps: 200")), () => {}, compare);
    return el;
  };
  it.fails("compare があれば、カードの後ろに .mm-compare(見出し、比較表、レーダー、凡例)を出す [T-0228]", () => {
    const el = withCompare();
    const c = el.querySelector(".mm-compare");
    expect(c).not.toBeNull();
    expect(c!.previousElementSibling?.classList.contains("mm-card")).toBe(true);
    expect(c!.textContent).toContain("この試合と Day の平均");
    expect(c!.querySelector("table.mm-compare-table")).not.toBeNull();
    expect(c!.querySelector(".mm-compare-radar svg")).not.toBeNull();
    expect(Array.from(c!.querySelectorAll(".mm-radar-legend-item")).map((e) => e.textContent)).toEqual(["Dayの平均", "この試合"]);
  });
  it.fails("比較表の行と列と、値・差の書式(符号つき、値なしは「−」、不明は「不明」) [T-0228]", () => {
    const rows = Array.from(withCompare().querySelectorAll(".mm-compare-table tbody tr")).map((r) => Array.from(r.querySelectorAll("th, td")).map((c) => c.textContent));
    expect(Array.from(withCompare().querySelectorAll(".mm-compare-table thead th")).map((c) => c.textContent)).toEqual(["指標", "この試合", "Dayの平均", "差"]);
    expect(rows[0]).toEqual(["PS", "200.0", "150.0", "+50.0"]);
    expect(rows[1]).toEqual(["K/D", "1.50", "1.50", "+0.00"]);
    expect(rows[2]).toEqual(["ダメージ/R", "−", "−", "−"]);
    expect(rows[3]).toEqual(["トレード/R", "不明", "0.10", "−"]);
  });
  it.fails("レーダーに「Dayの平均」と「この試合」の polygon が描かれる [T-0228]", () => {
    const el = withCompare();
    expect(el.querySelector(".mm-compare svg polygon.mm-radar-all")).not.toBeNull();
    expect(el.querySelector(".mm-compare svg polygon.mm-radar-match")?.getAttribute("data-values")).toBe("1,1,0");
  });
  it("compare がなければ .mm-compare を出さない(今の動作)", () => {
    expect(render("ps: 1").querySelector(".mm-compare")).toBeNull();
  });
});
