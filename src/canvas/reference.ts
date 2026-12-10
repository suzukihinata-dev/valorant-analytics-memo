/** キャンバスに置く「参考になる戦い」(防衛5・攻撃5)の選び方。T-0345 */
import { summarizeRounds } from "../core/rounds";
import { strengthOf } from "../graph/aggregate";
import { performanceOf } from "../graph/stats";
import type { MatchPoint } from "../graph/types";

export type RefSide = "D" | "A";
export type RefCategory = 1 | 2 | 3 | 4 | 5;
export const CATEGORY_TITLES: Record<RefCategory, string> = {
  1: "アウトパフォームして勝った試合", 2: "大勝した試合", 3: "不利な状況から逆転して勝った試合", 4: "完敗した試合", 5: "アンダーパフォームして負けた試合",
};
export interface RefEntry { side: RefSide; category: RefCategory; point: MatchPoint; /** その側のラウンドの勝ち負け */ record: { w: number; l: number } }
export interface RefOptions {
  /** 「平均的」とする、味方と敵の平均PSの差の上限(平均に対する%)。 */
  balancePct?: number;
  /** 大勝・完敗とする得失点差。 */
  bigDiff?: number;
}
const PERF_METRICS = ["ps", "kd", "dmg_r", "ability_r"];

/** そのマップの、ラウンドの記録がある試合から、(防衛・攻撃) × 5つの観点で1本ずつ選ぶ。候補がなければ、その枠は空。 */
export function selectReferences(points: MatchPoint[], map: string, options: RefOptions = {}): RefEntry[] {
  const balance = options.balancePct ?? 10;
  const bigDiff = options.bigDiff ?? 6;
  const perf = performanceOf(points, PERF_METRICS); // 全マップの試合を基準にした成績
  // AFK(サイド別。実装側が管理する項目)。昔の手入力の特徴量 AFK(サイド不明)は、平均的からは外すが、不利とも言わない
  const afkNet = (p: MatchPoint) => (p.values.afk_enemy ?? 0) - (p.values.afk_ally ?? 0); // 正なら自軍に有利
  const legacyAfk = (p: MatchPoint) => p.values.afk_ally === undefined && p.values.afk_enemy === undefined && (p.values.custom.AFK ?? 0) > 0;
  const s = (p: MatchPoint) => strengthOf(p);
  const average = (p: MatchPoint) => { const v = s(p); return afkNet(p) === 0 && !legacyAfk(p) && v !== null && Math.abs(v.gapPct) <= balance; };
  const unfavorable = (p: MatchPoint) => afkNet(p) < 0 || (s(p)?.gapPct ?? 0) <= -balance;
  const diff = (p: MatchPoint) => (p.values.score_ally ?? 0) - (p.values.score_enemy ?? 0);
  const won = (p: MatchPoint) => p.values.result === "VICTORY";
  const lost = (p: MatchPoint) => p.values.result === "DEFEAT";
  const tests: Record<RefCategory, (p: MatchPoint) => boolean> = {
    1: (p) => won(p) && perf.get(p) === "out" && average(p),
    2: (p) => won(p) && diff(p) >= bigDiff && average(p),
    3: (p) => won(p) && unfavorable(p),
    4: (p) => lost(p) && diff(p) <= -bigDiff && average(p),
    5: (p) => lost(p) && perf.get(p) === "under" && average(p),
  };
  const pool = points.filter((p) => p.values.map === map && p.values.rounds && p.values.rounds.length > 0);
  const sideRecord = (p: MatchPoint, side: RefSide) => { const r = summarizeRounds(p.values.rounds ?? []); return side === "A" ? r.atk : r.def; };
  const rate = (p: MatchPoint, side: RefSide): number | null => { const r = sideRecord(p, side); return r.w + r.l === 0 ? null : r.w / (r.w + r.l); };
  const recency = (p: MatchPoint) => p.day * 1000 + p.matchNumber;
  const out: RefEntry[] = [];
  const used = new Map<RefCategory, Set<MatchPoint>>();
  for (const side of ["D", "A"] as RefSide[]) {
    for (const category of [1, 2, 3, 4, 5] as RefCategory[]) {
      const winning = category <= 3;
      const cands = pool.filter((p) => tests[category](p) && rate(p, side) !== null);
      // 勝った観点はその側の勝率が高い順、負けた観点は低い順。同じなら新しい試合
      cands.sort((a, b) => ((rate(a, side) as number) - (rate(b, side) as number)) * (winning ? -1 : 1) || recency(b) - recency(a));
      const taken = used.get(category) ?? new Set<MatchPoint>();
      const pick = cands.find((p) => !taken.has(p)) ?? cands[0]; // 別の側で使っていない試合を優先。なければ同じ試合を使う
      if (!pick) continue;
      taken.add(pick);
      used.set(category, taken);
      out.push({ side, category, point: pick, record: sideRecord(pick, side) });
    }
  }
  return out;
}
