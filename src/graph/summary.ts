/** まとめの数字(REQ-056)。 */
import { metricValue } from "./aggregate";
import type { MatchPoint, Summary } from "./types";
const mean = (xs: number[]): number | null => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length);
const avgOf = (points: MatchPoint[], metric: string): number | null =>
  mean(points.map((p) => metricValue(p, metric)).filter((v): v is number => v !== null));

export function computeSummary(points: MatchPoint[]): Summary {
  const count = points.length;
  const wins = points.filter((p) => p.values.result === "VICTORY").length;
  const losses = points.filter((p) => p.values.result === "DEFEAT").length;
  const draws = points.filter((p) => p.values.result === "DRAW").length;
  const avgPs = avgOf(points, "ps");
  const avgAcs = avgOf(points, "acs");
  const avgKd = avgOf(points, "kd");
  let recentDiff: Summary["recentDiff"] = null;
  if (count >= 6) {
    const recent = points.slice(-5);
    const diff = (recentAvg: number | null, all: number | null) => (recentAvg === null || all === null ? null : recentAvg - all);
    recentDiff = { ps: diff(avgOf(recent, "ps"), avgPs), acs: diff(avgOf(recent, "acs"), avgAcs), kd: diff(avgOf(recent, "kd"), avgKd) };
  }
  return { count, wins, losses, draws, winRate: wins + losses === 0 ? null : Math.round((wins / (wins + losses)) * 100), avgPs, avgAcs, avgKd, recentDiff };
}
