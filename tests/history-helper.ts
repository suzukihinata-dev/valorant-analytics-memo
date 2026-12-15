import type { MatchPoint } from "../src/graph/types";

/**
 * 成績は過去の試合だけで判定し、先頭20試合は判定対象外(T-0469)。判定を確かめるテストで、対象の試合より前に置く過去20試合。
 * Day 0 に置くので、どの Day の試合よりも前になる。既定は PS が 90 と 110 の交互(平均100・標準偏差10)。
 */
export function pastMatches(values: (i: number) => object = (i) => ({ ps: i % 2 ? 110 : 90 }), day = 0): MatchPoint[] {
  return Array.from({ length: 20 }, (_, i) => ({ day, matchNumber: i + 1, path: `試合メモ/Day ${day}.md`, label: `D${day}-${i + 1}`, values: { custom: {}, ...values(i) } as MatchPoint["values"] }));
}
