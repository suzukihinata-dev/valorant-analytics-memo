// 参考になる戦いは、合致する試合がなくても、最も条件の近い試合を出す(T-0415)
import { describe, expect, it } from "vitest";
import { buildMapCanvas } from "../../src/canvas/builder";
import { buildMapScene } from "../../src/canvas/excalidraw";
import { parseMaps } from "../../src/canvas/mapdata";
import { selectReferences } from "../../src/canvas/reference";
import { parseRounds } from "../../src/core/rounds";
import type { MatchPoint } from "../../src/graph/types";
import { pastMatches } from "../history-helper";

const pt = (n: number, v: object, extra: object = {}): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, map: "アセント", ...v } as MatchPoint["values"], ...extra } as MatchPoint);
const R = (s: string) => parseRounds(s)!;
const even = { team: [{ ps: 100 }], enemy: [{ ps: 100 }] };
const win = (n: number, over: object = {}, extra: object = even) => pt(n, { result: "VICTORY", score_ally: 13, score_enemy: 11, ps: 100, k: 10, d: 10, a: 5, rounds: R("A+ D+ A- D-"), ...over }, extra);
const lose = (n: number, over: object = {}, extra: object = even) => pt(n, { result: "DEFEAT", score_ally: 11, score_enemy: 13, ps: 100, k: 10, d: 10, a: 5, rounds: R("A+ D+ A- D-"), ...over }, extra);
const of = (refs: ReturnType<typeof selectReferences>, category: number) => refs.filter((r) => r.category === category);

describe("条件に合う試合がなければ、最も近い試合を出す", () => {
  it("2 大勝した試合: 大勝(差6以上)がなければ、得失点差がいちばん大きい勝ちを出す。exact は false", () => {
    const refs = selectReferences([win(1), win(2, { score_enemy: 10 }), win(3, { score_enemy: 8 })], "アセント");
    const c2 = of(refs, 2);
    expect(c2.length).toBeGreaterThan(0);
    for (const r of c2) {
      expect(r.point.matchNumber).toBe(3); // 13-8(差5)が、もっとも大勝に近い
      expect(r.exact).toBe(false);
    }
  });
  it("2 大勝した試合: 平均的でない(味方と敵の差が大きい)大勝より、平均的で差が近い勝ちが近いこともある。条件のずれの小さい順で選ぶ", () => {
    const slightlyUnbalanced = win(1, { score_enemy: 1 }, { team: [{ ps: 115 }], enemy: [{ ps: 100 }] }); // 差12、平均的から少しだけ外れる(約14%)
    const refs = selectReferences([slightlyUnbalanced, win(2), win(3)], "アセント");
    expect(of(refs, 2)[0].point.matchNumber).toBe(1);
    expect(of(refs, 2)[0].exact).toBe(false);
  });
  it("合致する試合があれば、それを出す(exact は true)。条件に近いだけの試合より優先する", () => {
    const exact = win(1, { score_enemy: 4 });
    const near = win(2, { score_enemy: 8 });
    const refs = selectReferences([near, exact, win(3)], "アセント");
    const c2 = of(refs, 2);
    expect(c2.every((r) => r.point.matchNumber === 1 && r.exact)).toBe(true);
  });
  it("3 不利から逆転して勝った試合: 不利な勝ちがなければ、味方が敵よりいちばん弱い(不利に近い)勝ちを出す", () => {
    const refs = selectReferences([
      win(1, {}, { team: [{ ps: 95 }], enemy: [{ ps: 100 }] }),
      win(2, {}, { team: [{ ps: 106 }], enemy: [{ ps: 100 }] }),
      win(3, {}, { team: [{ ps: 120 }], enemy: [{ ps: 100 }] }),
    ], "アセント");
    const c3 = of(refs, 3);
    expect(c3.length).toBeGreaterThan(0);
    for (const r of c3) { expect(r.point.matchNumber).toBe(1); expect(r.exact).toBe(false); }
  });
  it("成績は全マップの、その試合より前の全履歴で判定してからマップで絞り、判定対象外はアウト/アンダーの一致にしない(T-0469)", () => {
    const star = win(21, { ps: 400, k: 30, d: 3 });
    const others = pastMatches((i) => ({ map: "ヘイヴン", ps: i % 2 ? 110 : 90, k: 10, d: i % 2 ? 9 : 11, a: 5 }));
    const judged = of(selectReferences([...others, star], "アセント"), 1);
    expect(judged.length).toBeGreaterThan(0);
    for (const r of judged) expect([r.point.matchNumber, r.exact]).toEqual([21, true]); // ほかのマップの過去20試合を基準にアウトパフォーム
    const alone = of(selectReferences([win(1), star], "アセント"), 1); // 履歴が20試合に満たない: どちらも判定対象外
    expect(alone.length).toBeGreaterThan(0);
    for (const r of alone) expect(r.exact).toBe(false);
  });
  it("1 アウトパフォームして勝った試合: アウトパフォームがなければ、成績が普通の勝ちを、アンダーの勝ちより近いとして出す", () => {
    const refs = selectReferences([
      ...pastMatches((i) => ({ map: "ヘイヴン", ps: i % 2 ? 110 : 90, k: 10, d: i % 2 ? 9 : 11, a: 5 })), // 成績の基準(T-0469: その試合より前の全マップの全履歴)
      win(1, { ps: 100, k: 10, d: 10 }), win(2, { ps: 100, k: 10, d: 10 }), win(3, { ps: 100, k: 10, d: 10 }), win(4, { ps: 100, k: 10, d: 10 }),
      win(5, { ps: -80, k: 0, d: 30, a: 0, dmg_r: 1 }),
    ], "アセント");
    const c1 = of(refs, 1);
    expect(c1.length).toBeGreaterThan(0);
    for (const r of c1) expect(r.point.matchNumber).not.toBe(5);
  });
  it("5 アンダーパフォームして負けた試合: 近い順(完敗でなくても、負けのなかから出す)", () => {
    const refs = selectReferences([lose(1), lose(2), lose(3)], "アセント");
    expect(of(refs, 5).length).toBeGreaterThan(0);
    expect(of(refs, 4).length).toBeGreaterThan(0); // 完敗がなくても、負けのなかでいちばん差が大きいものを出す
  });
});

describe("勝ち負けは必ず合わせる(近い、にはならない)", () => {
  it("負けた観点(4・5)に勝ちの試合は出さない。勝った観点(1〜3)に負けの試合は出さない", () => {
    const onlyWins = selectReferences([win(1), win(2)], "アセント");
    expect(of(onlyWins, 4)).toEqual([]);
    expect(of(onlyWins, 5)).toEqual([]);
    const onlyLosses = selectReferences([lose(1), lose(2)], "アセント");
    for (const c of [1, 2, 3]) expect(of(onlyLosses, c)).toEqual([]);
  });
  it("そのマップの、ラウンドの記録がある試合だけが対象(これまでどおり)", () => {
    const refs = selectReferences([win(1, { map: "ヘイヴン" }), win(2, { rounds: undefined })], "アセント");
    expect(refs).toEqual([]);
  });
});

describe("表示(近い試合だと分かる)", () => {
  const info = parseMaps({ data: [{ displayName: "アセント", uuid: "u", displayIcon: "i", stylizedBackgroundImage: null, premierBackgroundImage: null, splash: null, xMultiplier: 0.0001, yMultiplier: -0.0001, xScalarToAdd: 0.5, yScalarToAdd: 0.5, callouts: [] }] })[0];
  const near = selectReferences([win(1), win(2, { score_enemy: 8 })], "アセント");
  const exact = selectReferences([win(1), win(2, { score_enemy: 4 })], "アセント");
  const textOf = (refs: typeof near) => buildMapScene({ map: "アセント", info, image: "a.png", spotsPath: "s.md", tacticsPath: "t.md", refs }).elements.filter((e) => e.id.startsWith("mmAtxt")).map((e) => String(e.text));
  it("Excalidraw: 条件に合わない(近いだけの)試合には「条件に最も近い試合」と添える。合致する試合には添えない", () => {
    expect(textOf(near).some((t) => t.includes("条件に最も近い試合"))).toBe(true);
    const lines = textOf(exact).flatMap((t) => t.split("\n")).filter((l) => l.includes("大勝した試合"));
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.some((l) => l.includes("条件に最も近い試合"))).toBe(false); // 合致する条件の行には添えない
  });
  it("Canvas も同じ", () => {
    const c = buildMapCanvas({ map: "アセント", images: {}, spotsPath: "s.md", tacticsPath: "t.md", refs: near });
    expect(c.nodes.filter((n) => n.id.startsWith("mm-auto-ref-")).some((n) => n.text?.includes("条件に最も近い試合"))).toBe(true);
    const e = buildMapCanvas({ map: "アセント", images: {}, spotsPath: "s.md", tacticsPath: "t.md", refs: exact });
    const lines = e.nodes.filter((n) => n.id.startsWith("mm-auto-ref-")).flatMap((n) => (n.text ?? "").split("\n")).filter((l) => l.includes("大勝した試合"));
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.some((l) => l.includes("条件に最も近い試合"))).toBe(false);
  });
});
