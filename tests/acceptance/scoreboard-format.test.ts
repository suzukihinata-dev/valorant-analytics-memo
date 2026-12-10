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
  it("REQ-047 カードは「不明」と表示し、結果が不明なら結果なしの色にする", () => {
    const el = card("result: ?\nps: ?\nkda: 1/8/7");
    expect(el.querySelector(".mm-result-none")).not.toBeNull();
    expect(el.querySelector(".mm-card-main")?.textContent).toContain("不明");
    expect(el.querySelector(".mm-card-header")?.textContent).toContain("不明");
    expect(el.textContent).not.toContain("result:");
  });
  // 注: 比較モデルの関数名は基本設計で決まる。ここでは型に依存しない形で書き、IMP で型付きに直す。
  it.fails("REQ-048 試合の結果の図示(この試合と Day の平均の比較表・レーダー) [T-0223]", async () => {
    const card = (await import("../../src/view/card")) as unknown as Record<string, (...a: unknown[]) => { rows: { id: string; value: number | null; dayAvg: number | null; diff: number | null }[] }>;
    const pt = (n: number, v: object) => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom: {}, ...v } });
    const m = card.buildMatchCompare([pt(1, { ps: 100 }), pt(2, { ps: 200 })], 2);
    const ps = m.rows.find((r) => r.id === "ps")!;
    expect([ps.value, ps.dayAvg, ps.diff]).toEqual([200, 150, 50]);
    const trade = m.rows.find((r) => r.id === "trade_r")!;
    expect([trade.value, trade.dayAvg, trade.diff]).toEqual([null, null, null]); // 値のない指標
    const el = document.createElement("div");
    const render = renderCard as unknown as (...a: unknown[]) => void;
    render(el, buildCardModel(parseScoreboard("ps: 200")), () => {}, m);
    expect(el.querySelector(".mm-compare table")?.textContent).toContain("150");
    expect(el.querySelector(".mm-compare svg polygon.mm-radar-match")).not.toBeNull();
    expect(el.querySelector(".mm-compare svg polygon.mm-radar-all")).not.toBeNull();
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
