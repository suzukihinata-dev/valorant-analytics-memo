// @vitest-environment happy-dom
// AFK を、実装側が管理するサイド別(味方/敵)の項目にし、有利・不利の判定に使う(T-0380)
import { describe, expect, it } from "vitest";
import { selectReferences } from "../../src/canvas/reference";
import { parseRounds } from "../../src/core/rounds";
import { parseScoreboard, serializeScoreboard } from "../../src/core/scoreboard";
import { metricValue } from "../../src/graph/aggregate";
import { defaultSettings, loadSettings, metricNames } from "../../src/settings/settings";
import { renderCard, renderWizardStep } from "../../src/shell/dom";
import { buildCardModel } from "../../src/view/card";
import { defaultTemplates } from "../../src/wizard/flow";
import { scoreboardToInput, toScoreboardValues, validateScoreboardInput } from "../../src/wizard/validation";
import type { MatchPoint } from "../../src/graph/types";

describe("scoreboard ブロックの afk_ally・afk_enemy", () => {
  const body = "result: VICTORY\nscore: 13-9\ndefuses: 1\nafk_ally: 1\nafk_enemy: 2\nps: 80";
  it("読み込み・書き出しができ、往復で変わらない(defuses の次、/R の項目の前)", () => {
    const p = parseScoreboard(body);
    expect(p.values.afk_ally).toBe(1);
    expect(p.values.afk_enemy).toBe(2);
    expect(p.unreadable).toEqual([]);
    expect(serializeScoreboard(p.values, p.unknownLines)).toBe("result: VICTORY\nscore: 13-9\nps: 80\ndefuses: 1\nafk_ally: 1\nafk_enemy: 2");
  });
  it("`afk_enemy: ?` は不明、数字でなければ読めない行", () => {
    const u = parseScoreboard("afk_enemy: ?");
    expect(u.values.unknown).toContain("afk_enemy");
    expect(serializeScoreboard(u.values)).toBe("afk_enemy: ?");
    expect(parseScoreboard("afk_ally: たくさん").unreadable).toHaveLength(1);
  });
  it("入力の検査(任意。0〜5の整数)と入力 ↔ 値の往復", () => {
    const base = { result: "VICTORY", agent: "x", score_ally: "1", score_enemy: "0", ps: "1", k: "1", d: "1", a: "1" };
    expect(validateScoreboardInput({ ...base, afk_ally: "1", afk_enemy: "0" })).toEqual([]);
    expect(validateScoreboardInput({ ...base })).toEqual([]);
    expect(validateScoreboardInput({ ...base, afk_ally: "6" }).map((e) => e.field)).toEqual(["afk_ally"]);
    expect(validateScoreboardInput({ ...base, afk_enemy: "1.5" }).map((e) => e.field)).toEqual(["afk_enemy"]);
    expect(validateScoreboardInput({ ...base, afk_enemy: "?" })).toEqual([]);
    const v = toScoreboardValues({ afk_ally: "2", afk_enemy: "?" });
    expect(v.afk_ally).toBe(2);
    expect(v.unknown).toContain("afk_enemy");
    expect(scoreboardToInput(v)).toMatchObject({ afk_ally: "2", afk_enemy: "?" });
  });
});

const pt = (v: object, extra: object = {}): MatchPoint => ({ day: 1, matchNumber: 1, path: "p.md", label: "D1-1", values: { custom: {}, ...v } as MatchPoint["values"], ...extra } as MatchPoint);
describe("特徴量(サイド別の AFK)", () => {
  it("味方のAFK人数・敵のAFK人数・AFKの有利さ(敵−味方。正なら自軍に有利)", () => {
    const p = pt({ afk_ally: 1, afk_enemy: 3 });
    expect([metricValue(p, "afk_ally"), metricValue(p, "afk_enemy"), metricValue(p, "afk_net")]).toEqual([1, 3, 2]);
    expect(metricValue(pt({ afk_ally: 2 }), "afk_net")).toBe(-2); // 片方だけ入力なら、もう片方は 0 とみなす
    expect(metricValue(pt({}), "afk_net")).toBeNull();
    expect(metricValue(pt({}), "afk_ally")).toBeNull();
  });
});

describe("参考の戦いの有利・不利の判定", () => {
  const R = (s: string) => parseRounds(s)!;
  const even = { team: [{ ps: 100 }], enemy: [{ ps: 100 }] };
  const m = (n: number, v: object, extra: object = even): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, map: "アセント", ps: 100, k: 10, d: 10, a: 5, rounds: R("A+ D+ A- D-"), result: "VICTORY", score_ally: 13, score_enemy: 11, ...v } as MatchPoint["values"], ...extra } as MatchPoint);
  const base = Array.from({ length: 8 }, (_, i) => m(i + 1, {}));
  const cat3 = (extraPts: MatchPoint[]) => selectReferences([...base, ...extraPts], "アセント").filter((r) => r.category === 3 && r.exact).map((r) => r.point.matchNumber); // 条件に合致する試合だけ(合致がなければ「近い試合」が出る。T-0415)
  const cat2 = (extraPts: MatchPoint[]) => selectReferences([...base, ...extraPts], "アセント").filter((r) => r.category === 2 && r.exact).map((r) => r.point.matchNumber);

  it("味方に AFK がいた(敵より多い)勝ちは、不利な状況から逆転した試合", () => {
    expect(new Set(cat3([m(20, { afk_ally: 1, afk_enemy: 0 })]))).toEqual(new Set([20]));
    expect(new Set(cat3([m(21, { afk_ally: 2, afk_enemy: 1 })]))).toEqual(new Set([21]));
  });
  it("敵に AFK がいた勝ちや、同じ人数の AFK は、不利ではない", () => {
    expect(cat3([m(22, { afk_ally: 0, afk_enemy: 1 })])).toEqual([]);
    expect(cat3([m(23, { afk_ally: 1, afk_enemy: 1 })])).toEqual([]);
  });
  it("AFK の有利・不利が釣り合っていない試合は、平均的ではない(大勝などの観点に入れない)。同数なら平均的のまま", () => {
    const big = (n: number, afk: object) => m(n, { score_enemy: 4, ...afk });
    expect(cat2([big(30, { afk_enemy: 1 })])).not.toContain(30); // 敵だけ AFK = 有利な状況
    expect(cat2([big(31, { afk_ally: 1 })])).not.toContain(31);
    expect(cat2([big(32, { afk_ally: 1, afk_enemy: 1 })])).toContain(32);
    expect(cat2([big(33, {})])).toContain(33);
  });
  it("昔の手入力の特徴量 AFK(サイド不明)は、平均的からは外すが、不利とも言わない", () => {
    const old = m(40, { score_enemy: 4, custom: { AFK: 1 } });
    expect(cat2([old])).not.toContain(40);
    const oldWin = m(41, { custom: { AFK: 1 } });
    expect(cat3([oldWin])).not.toContain(41);
  });
});

describe("設定: AFK は実装側が管理する(名前を設定しない)", () => {
  it("afkMetric の設定は持たず、手入力の特徴量の名前に AFK を勝手に足さない", async () => {
    expect("afkMetric" in defaultSettings()).toBe(false);
    expect(metricNames({ ...defaultSettings(), customMetrics: ["HS"] })).toEqual(["HS"]);
    const loaded = await loadSettings({ load: async () => ({ settings: { afkMetric: "放置", customMetrics: [] } }), save: async () => {} });
    expect("afkMetric" in loaded).toBe(false);
  });
});

describe("入力画面とカード", () => {
  const mount = (scoreboard: Record<string, string> = {}) => {
    const changes: Record<string, unknown>[] = [];
    const el = document.createElement("div");
    renderWizardStep(el, { step: "result", matchNumber: 1, fields: {}, scoreboard }, defaultTemplates(), [], { onChange: (s) => changes.push(s.scoreboard), onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, { agents: [], maps: [] });
    return { el, changes };
  };
  it("「AFK」の欄(味方・敵の人数)が、数値表の上に常に出る。「不明」にもできる", () => {
    const { el, changes } = mount();
    const section = el.querySelector(".mm-afk-section") as HTMLElement;
    expect(section.querySelector(".mm-afk-title")?.textContent).toBe("AFK(いた人数)");
    expect(Array.from(section.querySelectorAll("th")).map((t) => t.textContent)).toEqual(["味方のAFK", "敵のAFK"]);
    const ally = section.querySelector('input[data-field="afk_ally"]') as HTMLInputElement;
    ally.value = "1";
    ally.dispatchEvent(new Event("input"));
    expect(changes.at(-1)?.afk_ally).toBe("1");
    expect(section.querySelector('input[data-unknown="afk_enemy"], [data-unknown="afk_enemy"]')).not.toBeNull();
    const main = el.querySelector("table.mm-num-table") as HTMLElement;
    expect(section.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("入力欄は AFK の2つだけで、手入力の特徴量の欄(追加の指標)には AFK が出ない", () => {
    const { el } = mount();
    expect(el.querySelector('input[data-field="custom.AFK"]')).toBeNull();
    expect(el.querySelector(".mm-custom-section")).toBeNull();
  });
  it("カードは、AFK がいた試合にだけ「味方のAFK」「敵のAFK」を出す(0人・不明なら出さない)", () => {
    const grid = (body: string) => {
      const el = document.createElement("div");
      renderCard(el, buildCardModel(parseScoreboard(body)), () => {});
      return el.querySelector(".mm-card-grid")?.textContent ?? "";
    };
    expect(grid("result: VICTORY\nafk_ally: 1\nafk_enemy: 0\ndmg_r: 50")).toContain("味方のAFK");
    expect(grid("result: VICTORY\nafk_ally: 1\nafk_enemy: 0\ndmg_r: 50")).not.toContain("敵のAFK");
    expect(grid("result: VICTORY\nafk_ally: 0\nafk_enemy: 0\ndmg_r: 50")).not.toContain("AFK");
    expect(grid("result: VICTORY\nafk_enemy: 2")).toContain("敵のAFK");
  });
});
