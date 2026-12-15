import { describe, expect, it } from "vitest";
import { chronological, filterHistoricalPerformance, historicalPerformance, performanceOfMatch, type HistoricalPerformance } from "../../src/graph/performance-history";
import type { MatchPoint } from "../../src/graph/types";
import type { ScoreboardValues } from "../../src/core/types";

const pt = (n: number, v: Partial<ScoreboardValues>, day = 1): MatchPoint => ({ day, matchNumber: n, path: `Day ${day}.md`, label: `D${day}-${n}`, values: { custom: {}, ...v } });
/** 20試合: PS が 10 と 20 の交互(平均15・標準偏差5)。 */
const base = Array.from({ length: 20 }, (_, i) => pt(i + 1, { ps: i % 2 ? 20 : 10 }));

describe("historicalPerformance(T-0469)", () => {
  it("先頭20試合は対象外、21試合目は過去20試合、22試合目は過去21試合で判定する", () => {
    const p21 = pt(21, { ps: 100 });
    const p22 = pt(22, { ps: 26 }); // 過去20試合なら (26-15)/5=2.2 でアウトだが、過去21試合(100を含む)では平均的
    const r = historicalPerformance([...base, p21, p22], ["ps"]);
    expect(base.map((p) => r.get(p))).toEqual(Array(20).fill("unavailable"));
    expect(r.get(p21)).toBe("out");
    expect(r.get(p22)).toBe("even");
  });
  it("未来の試合を足しても、過去の試合の判定は変わらない", () => {
    const p21 = pt(21, { ps: 100 });
    const before = historicalPerformance([...base, p21], ["ps"]).get(p21);
    expect(historicalPerformance([...base, p21, pt(22, { ps: 1000 }), pt(23, { ps: -1000 })], ["ps"]).get(p21)).toBe(before);
  });
  it("対象の値がない・過去の有効値が2つ未満・標準偏差0の指標は合計に加えず、使える指標だけで判定する", () => {
    const hist = base.map((p, i) => ({ ...p, values: { ...p.values, k: 7, a: i === 0 ? 3 : undefined } })); // k は全部同じ(標準偏差0)、a は有効値1つ
    const target = pt(21, { ps: 25, k: 100, a: 100 }); // ps だけ使う: (25-15)/5=2 → アウト
    expect(historicalPerformance([...hist, target], ["ps", "k", "a", "dmg_r"]).get(target)).toBe("out");
    const noPs = pt(21, { k: 100, a: 100 });
    expect(historicalPerformance([...hist, noPs], ["ps", "k", "a", "dmg_r"]).get(noPs)).toBe("unavailable");
  });
  it("指標がなければ対象外、空の履歴は空", () => {
    const p21 = pt(21, { ps: 100 });
    expect(historicalPerformance([...base, p21], []).get(p21)).toBe("unavailable");
    expect(historicalPerformance([], ["ps"]).size).toBe(0);
  });
  it("複数の指標は標準化した差の合計で判定し、+1 ちょうど・-1 ちょうどは平均的", () => {
    const hist = base.map((p, i) => ({ ...p, values: { ...p.values, k: i % 2 ? 10 : 20 } })); // k も平均15・標準偏差5
    const judge = (v: Partial<ScoreboardValues>) => { const t = pt(21, v); return historicalPerformance([...hist, t], ["ps", "k"]).get(t); };
    expect(judge({ ps: 22.5, k: 15 })).toBe("out"); // +1.5
    expect(judge({ ps: 20, k: 15 })).toBe("even"); // +1 ちょうど
    expect(judge({ ps: 10, k: 15 })).toBe("even"); // -1 ちょうど
    expect(judge({ ps: 10, k: 12.5 })).toBe("under"); // -1.5
    expect(judge({ ps: 25, k: 5 })).toBe("even"); // +2 と -2 で打ち消す
  });
  it("小さいほど良い指標(デス)は小さい値を良い向きとして数える", () => {
    const hist = base.map((p, i) => ({ ...p, values: { custom: {}, d: i % 2 ? 10 : 20 } }));
    const few = pt(21, { d: 5 });
    const many = pt(21, { d: 25 });
    expect(historicalPerformance([...hist, few], ["d"]).get(few)).toBe("out");
    expect(historicalPerformance([...hist, many], ["d"]).get(many)).toBe("under");
  });
  it("履歴を Day・試合番号・パスの順にそろえ、元の配列は変えない", () => {
    const a = pt(2, {}, 1), b = pt(1, {}, 2), c = pt(1, {}, 1);
    const input = [b, a, c];
    expect(chronological(input)).toEqual([c, a, b]);
    expect(input).toEqual([b, a, c]);
  });
  it("表示対象を path と試合番号で履歴に対応付け、同じ試合番号の別 Day を区別し、履歴にない試合は対象外", () => {
    const day2 = Array.from({ length: 20 }, (_, i) => pt(i + 1, { ps: i % 2 ? 20 : 10 }, 1));
    const good = pt(1, { ps: 100 }, 2);
    const bad = pt(2, { ps: -100 }, 2);
    const perf = historicalPerformance([...day2, good, bad], ["ps"]);
    const copy = (p: MatchPoint): MatchPoint => ({ ...p, values: { ...p.values } }); // 別の配列・別のオブジェクト
    expect(performanceOfMatch(perf, copy(good))).toBe("out");
    expect(performanceOfMatch(perf, copy(bad))).toBe("under");
    expect(performanceOfMatch(perf, copy(day2[0]))).toBe("unavailable"); // Day 1 の1戦目(同じ試合番号の Day 2 とは別)
    expect(performanceOfMatch(perf, pt(9, { ps: 100 }, 5))).toBe("unavailable");
  });
  it("成績の絞り込み: 除くは指定した成績だけ除いて対象外と平均的を残し、のみは指定した成績だけ残す", () => {
    const [u, o, d, e] = [pt(1, {}), pt(2, {}), pt(3, {}), pt(4, {})];
    const perf = new Map<MatchPoint, HistoricalPerformance>([[u, "unavailable"], [o, "out"], [d, "under"], [e, "even"]]);
    const list = [u, o, d, e];
    expect(filterHistoricalPerformance(list, perf, "all")).toEqual(list);
    expect(filterHistoricalPerformance(list, perf, "out")).toEqual([o]);
    expect(filterHistoricalPerformance(list, perf, "under")).toEqual([d]);
    expect(filterHistoricalPerformance(list, perf, "exclude-out")).toEqual([u, d, e]);
    expect(filterHistoricalPerformance(list, perf, "exclude-under")).toEqual([u, o, e]);
    const copies = list.map((p) => ({ ...p })); // 表示対象が別のオブジェクトでも対応付ける
    expect(filterHistoricalPerformance(copies, perf, "out")).toEqual([copies[1]]);
  });
});
