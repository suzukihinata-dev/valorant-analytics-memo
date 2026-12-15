import { describe, expect, it } from "vitest";
import { historicalPerformance } from "../../src/graph/performance-history";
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
});
