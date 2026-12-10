/** 計算で作る特徴量の式(REQ-105)。四則演算・かっこ・数・名前。eval は使わない。基本設計: docs/design/basic/view-graph.md */
import { computeDerived } from "../core/scoreboard";
import { allMetrics, metricValue } from "./aggregate";
import type { DerivedDef, MatchPoint } from "./types";

export type { DerivedDef };
type Ast = { t: "num"; v: number } | { t: "name"; v: string } | { t: "neg"; e: Ast } | { t: "bin"; op: "+" | "-" | "*" | "/"; l: Ast; r: Ast };
/** 式の構文木(中身は実装が決める)。 */
export type FormulaAst = unknown;
export type FormulaResult = { ok: true; ast: FormulaAst } | { ok: false; error: string };

/** 式で使える名前(標準の指標のキー、kd、rounds、手入力の特徴量の名前)。 */
export function formulaNames(custom: string[]): string[] {
  return [...new Set([...allMetrics([]).map((m) => m.id), "rounds", ...custom])];
}

type Token = { k: "num"; v: number } | { k: "name"; v: string } | { k: "op"; v: string };
const NAME_START = /[A-Za-z_\u3040-\u30ff\u3400-\u9fff]/;
const NAME_PART = /[A-Za-z0-9_\u3040-\u30ff\u3400-\u9fff]/;

function tokenize(src: string): Token[] | string {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^\d+(?:\.\d+)?/.exec(src.slice(i));
      if (!m) return `数の書き方が正しくありません(${src.slice(i, i + 4)})`;
      out.push({ k: "num", v: Number(m[0]) });
      i += m[0].length;
      continue;
    }
    if (NAME_START.test(c)) {
      let j = i + 1;
      while (j < src.length && NAME_PART.test(src[j])) j++;
      out.push({ k: "name", v: src.slice(i, j) });
      i = j;
      continue;
    }
    if ("+-*/()".includes(c)) { out.push({ k: "op", v: c }); i++; continue; }
    return `使えない文字があります(${c})`;
  }
  return out;
}

/** 式を読む。構文の誤り・未知の名前は、理由つきのエラーにする。 */
export function parseFormula(src: string, knownNames: string[]): FormulaResult {
  const fail = (error: string): FormulaResult => ({ ok: false, error });
  if (src.trim() === "") return fail("式が空です");
  const toks = tokenize(src);
  if (typeof toks === "string") return fail(toks);
  let pos = 0;
  const peek = () => toks[pos];
  const isOp = (t: Token | undefined, v: string) => t !== undefined && t.k === "op" && t.v === v;
  let error: string | null = null;
  const bad = (msg: string): Ast => { if (error === null) error = msg; return { t: "num", v: 0 }; };
  const expr = (): Ast => {
    let left = term();
    while (error === null && (isOp(peek(), "+") || isOp(peek(), "-"))) {
      const op = (toks[pos++] as { v: string }).v as "+" | "-";
      left = { t: "bin", op, l: left, r: term() };
    }
    return left;
  };
  const term = (): Ast => {
    let left = factor();
    while (error === null && (isOp(peek(), "*") || isOp(peek(), "/"))) {
      const op = (toks[pos++] as { v: string }).v as "*" | "/";
      left = { t: "bin", op, l: left, r: factor() };
    }
    return left;
  };
  const factor = (): Ast => {
    const t = toks[pos];
    if (t === undefined) return bad("式が途中で終わっています");
    if (t.k === "num") { pos++; return { t: "num", v: t.v }; }
    if (t.k === "name") {
      pos++;
      if (!knownNames.includes(t.v)) return bad(`「${t.v}」は使えない名前です`);
      return { t: "name", v: t.v };
    }
    if (isOp(t, "-")) { pos++; return { t: "neg", e: factor() }; }
    if (isOp(t, "(")) {
      pos++;
      const e = expr();
      if (error !== null) return e;
      if (!isOp(toks[pos], ")")) return bad("かっこが閉じていません");
      pos++;
      return e;
    }
    return bad(isOp(t, ")") ? "かっこの対応が合いません" : `「${t.v}」の位置が正しくありません`);
  };
  const ast = expr();
  if (error !== null) return fail(error);
  if (pos < toks.length) {
    const t = toks[pos];
    return fail(isOp(t, ")") ? "かっこの対応が合いません" : `「${t.v}」の前に演算子が必要です`);
  }
  return { ok: true, ast };
}

/** 式を計算する。名前の値がない・0 で割る・有限でない結果は null。 */
export function evalFormula(ast: FormulaAst, lookup: (name: string) => number | null): number | null {
  const go = (a: Ast): number | null => {
    switch (a.t) {
      case "num": return a.v;
      case "name": return lookup(a.v);
      case "neg": { const v = go(a.e); return v === null ? null : -v; }
      case "bin": {
        const l = go(a.l);
        const r = go(a.r);
        if (l === null || r === null) return null;
        if (a.op === "+") return l + r;
        if (a.op === "-") return l - r;
        if (a.op === "*") return l * r;
        return r === 0 ? null : l / r;
      }
    }
  };
  const v = go(ast as Ast);
  return v === null || !Number.isFinite(v) ? null : v;
}

/** 計算で作る特徴量を `values.custom[名前]` に足した試合の配列を返す(元の配列は変えない。値が出ない試合には足さない)。 */
export function applyDerived(points: MatchPoint[], derived: DerivedDef[], custom: string[] = []): MatchPoint[] {
  const names = formulaNames(custom);
  const defs = derived.flatMap((d) => {
    const r = parseFormula(d.formula, names);
    return r.ok ? [{ name: d.name, ast: r.ast }] : [];
  });
  if (defs.length === 0) return points;
  return points.map((p) => {
    const added: Record<string, number> = {};
    const lookup = (name: string): number | null => {
      if (name === "rounds") return computeDerived(p.values).rounds;
      if (allMetrics([]).some((m) => m.id === name)) return metricValue(p, name);
      return p.values.custom[name] ?? null;
    };
    for (const d of defs) {
      const v = evalFormula(d.ast, lookup);
      if (v !== null) added[d.name] = v;
    }
    return Object.keys(added).length === 0 ? p : { ...p, values: { ...p.values, custom: { ...p.values.custom, ...added } } };
  });
}
