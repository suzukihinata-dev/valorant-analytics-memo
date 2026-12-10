/** 計算で作る特徴量の式(REQ-105)。四則演算・かっこ・数・名前。eval は使わない。基本設計: docs/design/basic/view-graph.md */
import type { DerivedDef, MatchPoint } from "./types";

export type { DerivedDef };
/** 式の構文木(中身は実装が決める)。 */
export type FormulaAst = unknown;
export type FormulaResult = { ok: true; ast: FormulaAst } | { ok: false; error: string };

/** 式で使える名前(標準の指標のキー、kd、rounds、手入力の特徴量の名前)。T-0243 のスタブ。 */
export function formulaNames(_custom: string[]): string[] {
  throw new Error("not implemented");
}
/** 式を読む。構文の誤り・未知の名前は、理由つきのエラーにする。T-0243 のスタブ。 */
export function parseFormula(_src: string, _knownNames: string[]): FormulaResult {
  throw new Error("not implemented");
}
/** 式を計算する。名前の値がない・0 で割る・有限でない結果は null。T-0243 のスタブ。 */
export function evalFormula(_ast: FormulaAst, _lookup: (name: string) => number | null): number | null {
  throw new Error("not implemented");
}
/** 計算で作る特徴量を `values.custom[名前]` に足した試合の配列を返す(元の配列は変えない。値が出ない試合には足さない)。T-0243 のスタブ。 */
export function applyDerived(_points: MatchPoint[], _derived: DerivedDef[], _custom?: string[]): MatchPoint[] {
  throw new Error("not implemented");
}
