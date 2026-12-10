import { describe, expect, it } from "vitest";
import { applyFilter } from "../../src/graph/aggregate";
import type { Filter, MatchPoint } from "../../src/graph/types";

const pt = (day: number, n: number, agent: string, map?: string): MatchPoint => ({ day, matchNumber: n, path: `Day ${day}.md`, label: `D${day}-${n}`, values: { custom: {}, agent, map } });
const P = [pt(1, 1, "セージ", "アセント"), pt(1, 2, "ジェット", "バインド"), pt(2, 1, "セージ", "バインド"), pt(2, 2, "ジェット", "アセント"), pt(3, 1, "セージ", "アセント")];
const f = (over: Partial<Filter>): Filter => ({ range: { kind: "all" }, agents: [], maps: [], ...over });
const labels = (r: MatchPoint[]) => r.map((p) => p.label);

describe("applyFilter", () => {
  it("range all は全件", () => expect(applyFilter(P, f({}))).toHaveLength(5));
  it("recent N は直近 N 試合", () => {
    expect(labels(applyFilter(P, f({ range: { kind: "recent", count: 2 } })))).toEqual(["D2-2", "D3-1"]);
    expect(applyFilter(P, f({ range: { kind: "recent", count: 99 } }))).toHaveLength(5);
  });
  it("day は指定した Day だけ", () => expect(labels(applyFilter(P, f({ range: { kind: "day", day: 2 } })))).toEqual(["D2-1", "D2-2"]));
  it("agents は指定したエージェントだけ(空なら全部)", () => {
    expect(labels(applyFilter(P, f({ agents: ["ジェット"] })))).toEqual(["D1-2", "D2-2"]);
    expect(applyFilter(P, f({ agents: ["セージ", "ジェット"] }))).toHaveLength(5);
  });
  it("maps は指定したマップだけ(空なら全部)", () => expect(labels(applyFilter(P, f({ maps: ["バインド"] })))).toEqual(["D1-2", "D2-1"]));
  it("range と agents/maps を組み合わせて絞る", () => {
    expect(labels(applyFilter(P, f({ range: { kind: "recent", count: 3 }, agents: ["セージ"], maps: ["アセント"] })))).toEqual(["D3-1"]);
  });
  it("元の配列を変更しない", () => {
    const copy = [...P];
    applyFilter(P, f({ agents: ["セージ"] }));
    expect(P).toEqual(copy);
  });
});

describe("applyFilter の Day の範囲(T-0245)", () => {
  const days = (r: { from: number; to: number }, over: Partial<Filter> = {}) => labels(applyFilter(P, f({ range: { kind: "days", ...r }, ...over })));
  it.fails("days は from〜to の Day の試合(両端を含む) [T-0245]", () => {
    expect(days({ from: 1, to: 2 })).toEqual(["D1-1", "D1-2", "D2-1", "D2-2"]);
    expect(days({ from: 2, to: 2 })).toEqual(["D2-1", "D2-2"]);
    expect(days({ from: 4, to: 9 })).toEqual([]);
  });
  it.fails("from と to が逆でも同じ [T-0245]", () => {
    expect(days({ from: 3, to: 2 })).toEqual(["D2-1", "D2-2", "D3-1"]);
    expect(days({ from: 2, to: 3 })).toEqual(["D2-1", "D2-2", "D3-1"]);
  });
  it.fails("エージェント・マップの絞り込みと併用できる [T-0245]", () => {
    expect(days({ from: 1, to: 2 }, { agents: ["セージ"] })).toEqual(["D1-1", "D2-1"]);
    expect(days({ from: 1, to: 3 }, { maps: ["アセント"] })).toEqual(["D1-1", "D2-2", "D3-1"]);
  });
});
