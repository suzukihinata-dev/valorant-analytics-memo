import { describe, expect, it } from "vitest";
import { LOWER_IS_BETTER, classifyCell, correlationMatrix, metricStats } from "../../src/graph/stats";
import type { MatchPoint } from "../../src/graph/types";
import type { ScoreboardValues } from "../../src/core/types";

const pt = (n: number, v: Partial<ScoreboardValues>): MatchPoint => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom: {}, ...v } });
const seq = (key: "ps" | "k" | "d" | "dmg_r", vals: (number | undefined)[]) => vals.map((v, i) => pt(i + 1, { [key]: v }));

describe("metricStats(T-0245)", () => {
  it.fails("n・平均・標準偏差(母集団)を返し、値がなければ null、1つなら標準偏差は null [T-0245]", () => {
    expect(metricStats(seq("ps", [100, 100, 100, 100, 500]), "ps")).toEqual({ n: 5, mean: 180, std: 160 });
    expect(metricStats(seq("ps", [undefined, undefined]), "ps")).toEqual({ n: 0, mean: null, std: null });
    expect(metricStats(seq("ps", [7]), "ps")).toEqual({ n: 1, mean: 7, std: null });
    expect(metricStats(seq("ps", [10, undefined, 20]), "ps")).toMatchObject({ n: 2, mean: 15, std: 5 });
  });
  it.fails("custom の名前(custom.名前)・kd の指標も扱う [T-0245]", () => {
    const pts = [pt(1, { custom: { ヘッド: 2 } }), pt(2, { custom: { ヘッド: 4 } }), pt(3, { k: 6, d: 3 })];
    expect(metricStats(pts, "custom.ヘッド", ["ヘッド"])).toMatchObject({ n: 2, mean: 3 });
    expect(metricStats(pts, "kd")).toMatchObject({ n: 1, mean: 2 });
  });
});

describe("correlationMatrix(T-0245)", () => {
  const xs = [1, 2, 3, 4, 5];
  const make = (f: (n: number) => Partial<ScoreboardValues>) => xs.map((n) => pt(n, f(n)));
  it.fails("完全な正の相関で 1、負の相関で -1、ほぼ無相関で 0 付近 [T-0245]", () => {
    const m = correlationMatrix(make((n) => ({ ps: n * 10, k: n, d: 20 - n * 3, dmg_r: [3, 1, 4, 1, 5][n - 1] })), ["ps", "k", "d", "dmg_r"]);
    expect(m.r[0][1]).toBeCloseTo(1, 10);
    expect(m.r[0][2]).toBeCloseTo(-1, 10);
    expect(Math.abs(m.r[0][3] as number)).toBeLessThan(0.9);
    expect(m.r[0][3]).toBeCloseTo(0.4, 1); // ps と [3,1,4,1,5] のピアソンの r
  });
  it.fails("対称で、対角線は値が3つ以上あれば 1、なければ null [T-0245]", () => {
    const m = correlationMatrix(make((n) => ({ ps: n, ...(n <= 2 ? { k: n } : {}) })), ["ps", "k", "d"]);
    expect(m.r[0][0]).toBe(1);
    expect(m.r[1][1]).toBeNull(); // k は2つだけ
    expect(m.r[2][2]).toBeNull(); // d は値なし
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) expect(m.r[i][j]).toBe(m.r[j][i]);
  });
  it.fails("同時に値のある試合が3未満の組、分散が 0 の組、値のない指標の組は null で、試合数 n を返す [T-0245]", () => {
    const m = correlationMatrix(make((n) => ({ ps: n, k: n <= 2 ? n : undefined, d: 5, dmg_r: undefined })), ["ps", "k", "d", "dmg_r"]);
    expect(m.r[0][1]).toBeNull();
    expect(m.n[0][1]).toBe(2);
    expect(m.r[0][2]).toBeNull(); // d は全部同じ値
    expect(m.n[0][2]).toBe(5);
    expect(m.r[0][3]).toBeNull();
    expect(m.n[0][3]).toBe(0);
  });
  it.fails("指標の順と表示名を保ち、r を -1〜1 に収める [T-0245]", () => {
    const m = correlationMatrix(make((n) => ({ ps: n * 0.1, k: n * 0.3, custom: { x: n } })), ["k", "ps", "custom.x"], ["x"]);
    expect(m.metrics).toEqual([{ id: "k", label: "キル" }, { id: "ps", label: "PS" }, { id: "custom.x", label: "x" }]);
    for (const row of m.r) for (const v of row) if (v !== null) expect(v >= -1 && v <= 1).toBe(true);
  });
});

describe("classifyCell(T-0245)", () => {
  const st = { n: 5, mean: 180, std: 160 };
  it.fails("平均との差で good・bad・neutral(値なし・平均なし・差0を含む) [T-0245]", () => {
    expect(classifyCell(200, st)).toEqual({ tone: "good", strong: false });
    expect(classifyCell(100, st)).toEqual({ tone: "bad", strong: false });
    expect(classifyCell(180, st)).toEqual({ tone: "neutral", strong: false });
    expect(classifyCell(null, st)).toEqual({ tone: "neutral", strong: false });
    expect(classifyCell(5, { n: 0, mean: null, std: null })).toEqual({ tone: "neutral", strong: false });
  });
  it.fails("strong は良いほうに標準偏差1つ分以上(ちょうど1つ分を含む)。標準偏差 0・なしは strong にしない [T-0245]", () => {
    expect(classifyCell(500, st)).toEqual({ tone: "good", strong: true });
    expect(classifyCell(340, st)).toEqual({ tone: "good", strong: true }); // ちょうど 1σ
    expect(classifyCell(339, st)).toEqual({ tone: "good", strong: false });
    expect(classifyCell(-200, st)).toEqual({ tone: "bad", strong: false }); // 悪いほうは太字にしない
    expect(classifyCell(9, { n: 3, mean: 5, std: 0 })).toEqual({ tone: "good", strong: false });
    expect(classifyCell(9, { n: 2, mean: 5, std: null })).toEqual({ tone: "good", strong: false });
  });
  it.fails("lowerIsBetter で向きが逆になる [T-0245]", () => {
    const d = { n: 5, mean: 8.8, std: 3.2 };
    expect(classifyCell(2, d, true)).toEqual({ tone: "good", strong: true });
    expect(classifyCell(10, d, true)).toEqual({ tone: "bad", strong: false });
    expect(LOWER_IS_BETTER).toEqual(["d", "death_r"]);
  });
});
