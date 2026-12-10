// @vitest-environment happy-dom
// 受入テスト: F4 スコアボードの保存形式と表示
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { replaceScoreboardBlock } from "../../src/core/note";
import { parseScoreboard, serializeScoreboard } from "../../src/core/scoreboard";
import { renderCard } from "../../src/shell/dom";
import { buildCardModel, resultClass } from "../../src/view/card";
import { FULL, section } from "./helpers";

const css = readFileSync(join(__dirname, "..", "..", "styles.css"), "utf-8");
const card = (body: string, onEdit = () => {}) => {
  const el = document.createElement("div");
  renderCard(el, buildCardModel(parseScoreboard(body)), onEdit);
  return el;
};

describe("F4 保存形式と表示", () => {
  it("REQ-040 scoreboard ブロックの保存形式", () => {
    const p = parseScoreboard("kill_r: 0.05\nacs: 57\nkda: 1/8/7\nresult: VICTORY\nscore: 13-2");
    expect(serializeScoreboard(p.values, p.unknownLines)).toBe("result: VICTORY\nscore: 13-2\nacs: 57\nkda: 1/8/7\nkill_r: 0.05");
  });
  it("REQ-041 知らないキーの保持", () => {
    const note = section(1, `${FULL}\nmemo: 手書き`);
    const p = parseScoreboard(`${FULL}\nmemo: 手書き`);
    const edited = replaceScoreboardBlock(note, 1, serializeScoreboard({ ...p.values, acs: 99 }, p.unknownLines));
    expect(edited).toContain("memo: 手書き");
    expect(edited).toContain("acs: 99");
  });
  it("REQ-042 読めない行の表示", () => {
    expect(card("acs: 1\nk: 2\nこれは読めない").querySelector(".mm-notice")?.textContent).toBe("読めない行があります(3行目)");
  });
  it("REQ-043 Artifact 版の日本語キーの読み込み", () => {
    const p = parseScoreboard("結果: VICTORY\nスコア: 13-2\nK: 1\nD: 8\nA: 7\nダメージ/R: 38.9");
    expect(p.legacy).toBe(true);
    expect(p.values).toMatchObject({ result: "VICTORY", score_ally: 13, k: 1, dmg_r: 38.9 });
    expect(serializeScoreboard(p.values, p.unknownLines)).toBe("result: VICTORY\nscore: 13-2\nkda: 1/8/7\ndmg_r: 38.9");
  });
  it("REQ-044 閲覧モードのカード表示", () => {
    const el = card(FULL);
    for (const sel of [".mm-card-header", ".mm-card-main", ".mm-card-grid"]) expect(el.querySelector(sel)).not.toBeNull();
    const order = Array.from(el.querySelector(".mm-card")!.children).map((c) => c.className);
    expect(order.indexOf("mm-card-header")).toBeLessThan(order.indexOf("mm-card-main"));
    expect(order.indexOf("mm-card-main")).toBeLessThan(order.indexOf("mm-card-grid"));
    expect(el.textContent).not.toContain("result:");
  });
  it("REQ-044 カードの中の段は PS(ps がなく acs だけのときは ACS)を先頭に出す", () => {
    const main = (body: string) => card(body).querySelector(".mm-card-main")?.textContent ?? "";
    expect(main("ps: 57\nacs: 40\nkda: 1/8/7")).toMatch(/^.*PS.*57/s);
    expect(main("ps: 57\nacs: 40\nkda: 1/8/7").indexOf("PS")).toBeLessThan(main("ps: 57\nacs: 40\nkda: 1/8/7").indexOf("ACS"));
    expect(main("acs: 40\nkda: 1/8/7")).toContain("ACS");
    expect(main("acs: 40\nkda: 1/8/7")).not.toContain("PS");
  });
  it.fails("REQ-047 カードは「不明」と表示し、結果が不明なら結果なしの色にする [T-0199]", () => {
    const el = card("result: ?\nps: ?\nkda: 1/8/7");
    expect(el.querySelector(".mm-result-none")).not.toBeNull();
    expect(el.querySelector(".mm-card-main")?.textContent).toContain("不明");
    expect(el.querySelector(".mm-card-header")?.textContent).toContain("不明");
    expect(el.textContent).not.toContain("result:");
  });
  it("REQ-045 結果の色とテーマ対応", () => {
    expect([resultClass("VICTORY"), resultClass("DEFEAT"), resultClass("DRAW")]).toEqual(["mm-result-win", "mm-result-loss", "mm-result-draw"]);
    expect(css).toMatch(/\.mm-result-win \.mm-result \{ color: var\(--color-green\)/);
    expect(css).toMatch(/\.mm-result-loss \.mm-result \{ color: var\(--color-red\)/);
    expect(css).toMatch(/\.mm-result-draw \.mm-result \{ color: var\(--text-muted\)/);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
  it("REQ-046 カードの「編集」ボタン", () => {
    let edited = 0;
    (card(FULL, () => edited++).querySelector("button.mm-edit") as HTMLButtonElement).click();
    expect(edited).toBe(1);
    const note = `記入日時: x\n\n${section(1, "acs: 1")}\n${section(2, "acs: 2")}`;
    const next = replaceScoreboardBlock(note, 2, "acs: 99");
    expect(next.replace("acs: 99", "acs: 2")).toBe(note); // そのブロックだけが変わる
  });
});
