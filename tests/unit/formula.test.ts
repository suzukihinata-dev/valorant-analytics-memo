import { describe, expect, it } from "vitest";
import { applyDerived, evalFormula, formulaNames, parseFormula } from "../../src/graph/formula";
import { metricValue } from "../../src/graph/aggregate";
import type { MatchPoint } from "../../src/graph/types";
import type { ScoreboardValues } from "../../src/core/types";

const names = () => formulaNames(["ヘッドショット", "HS2"]);
const calc = (src: string, vars: Record<string, number | null> = {}) => {
  const r = parseFormula(src, names());
  if (!r.ok) throw new Error(r.error);
  return evalFormula(r.ast, (n) => vars[n] ?? null);
};
const err = (src: string) => {
  const r = parseFormula(src, names());
  return r.ok ? null : r.error;
};
const pt = (n: number, v: Partial<ScoreboardValues>): MatchPoint => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom: {}, ...v } });

describe("formulaNames(T-0245)", () => {
  it.fails("標準の指標・kd・rounds・手入力の特徴量の名前を返す [T-0245]", () => {
    for (const n of ["ps", "acs", "k", "d", "a", "trade", "fb", "dmg_r", "assist_r", "kd", "rounds", "ヘッドショット", "HS2"]) expect(names()).toContain(n);
    expect(formulaNames([])).not.toContain("ヘッドショット");
  });
});

describe("parseFormula・evalFormula(T-0245)", () => {
  it.fails("四則演算・かっこ・小数・単項マイナス・優先順位・左結合を扱う [T-0245]", () => {
    expect(calc("1+2*3")).toBe(7);
    expect(calc("(1+2)*3")).toBe(9);
    expect(calc("10-4-3")).toBe(3);
    expect(calc("8/4/2")).toBe(1);
    expect(calc("-(k-5)*2", { k: 3 })).toBe(4);
    expect(calc("--k", { k: 3 })).toBe(3);
    expect(calc("ps / 2.5", { ps: 10 })).toBe(4);
    expect(calc("(k+a)/d", { k: 4, a: 2, d: 3 })).toBe(2);
  });
  it.fails("日本語の名前・数字を含む名前・空白を扱う [T-0245]", () => {
    expect(calc("ヘッドショット/k", { ヘッドショット: 3, k: 6 })).toBe(0.5);
    expect(calc("  HS2 +   1 ", { HS2: 1 })).toBe(2);
  });
  it.fails("値のない名前・0 で割る・有限でない結果は null [T-0245]", () => {
    expect(calc("k/d", { k: 1, d: 0 })).toBeNull();
    expect(calc("k/d", { k: 1 })).toBeNull();
    expect(calc("k+1", {})).toBeNull();
    expect(calc("1/0")).toBeNull();
    expect(calc("0/5")).toBe(0);
  });
  it.fails("誤りは理由つきのエラー(空・未知の名前・かっこ・演算子・途中終わり・連続・使えない文字) [T-0245]", () => {
    for (const bad of ["", "   ", "(k+", "k)", "k+*2", "1/", "k k", "1 2", "k$", "()", "foo+1"]) expect(err(bad)).not.toBeNull();
    for (const bad of ["", "(k+", "k)", "1/"]) expect(err(bad)!.length).toBeGreaterThan(0);
    expect(err("foo+1")).toContain("foo");
    expect(err("k+1")).toBeNull();
  });
});

describe("applyDerived(T-0245)", () => {
  const D = [{ name: "KA/D", formula: "(k+a)/d" }];
  it.fails("計算結果を足した新しい試合を返し、元を変えず、値が出ない試合には足さない [T-0245]", () => {
    const pts = [pt(1, { k: 4, a: 2, d: 3 }), pt(2, { k: 5, a: 1, d: 0 }), pt(3, { k: 2 })];
    const out = applyDerived(pts, D);
    expect(out).toHaveLength(3);
    expect(out[0].values.custom["KA/D"]).toBe(2);
    expect("KA/D" in out[1].values.custom).toBe(false);
    expect("KA/D" in out[2].values.custom).toBe(false);
    expect(pts[0].values.custom).toEqual({});
    expect(metricValue(out[0], "custom.KA/D")).toBe(2);
  });
  it.fails("rounds・標準の指標・手入力の特徴量を使え、読めない定義は飛ばす [T-0245]", () => {
    const p = pt(1, { ps: 300, score_ally: 13, score_enemy: 7, custom: { ヘッド: 4 } });
    const out = applyDerived([p], [{ name: "PS/R", formula: "ps/rounds" }, { name: "H", formula: "ヘッド*2" }, { name: "bad", formula: "(k+" }], ["ヘッド"]);
    expect(out[0].values.custom["PS/R"]).toBe(15);
    expect(out[0].values.custom["H"]).toBe(8);
    expect("bad" in out[0].values.custom).toBe(false);
    expect(applyDerived([pt(1, { ps: 1 })], [{ name: "r", formula: "ps/rounds" }])[0].values.custom).toEqual({});
  });
});
