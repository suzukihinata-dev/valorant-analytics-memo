/** キャンバスに置く「参考になる戦い」(防衛5・攻撃5)の選び方。T-0345。合致する試合がなければ、最も条件の近い試合を出す(T-0415) */
import { summarizeRounds } from "../core/rounds";
import { strengthOf } from "../graph/aggregate";
import { chronological, historicalPerformance } from "../graph/performance-history";
import type { MatchPoint } from "../graph/types";

export type RefSide = "D" | "A";
export type RefCategory = 1 | 2 | 3 | 4 | 5;
export const CATEGORY_TITLES: Record<RefCategory, string> = {
  1: "アウトパフォームして勝った試合", 2: "大勝した試合", 3: "不利な状況から逆転して勝った試合", 4: "完敗した試合", 5: "アンダーパフォームして負けた試合",
};
export interface RefEntry {
  side: RefSide;
  category: RefCategory;
  point: MatchPoint;
  /** その側のラウンドの勝ち負け */
  record: { w: number; l: number };
  /** 観点の条件にすべて合う試合か。false は、合う試合がなく、最も条件の近い試合を出したもの(T-0415 で追加) */
  exact: boolean;
}
export interface RefOptions {
  /** 「平均的」とする、味方と敵の平均PSの差の上限(平均に対する%)。 */
  balancePct?: number;
  /** 大勝・完敗とする得失点差。 */
  bigDiff?: number;
}
const PERF_METRICS = ["ps", "kd", "dmg_r", "ability_r"];

/**
 * そのマップの、ラウンドの記録がある試合から、(防衛・攻撃) × 5つの観点で1本ずつ選ぶ。
 * 観点の条件にすべて合う試合があれば、その中から(その側のラウンドの勝率の順に)選ぶ。なければ、条件に最も近い試合を選ぶ(exact=false)。
 * 勝ち負けは必ず合わせる(勝った観点に負けは出さない)。勝ち負けの試合がまったくなければ、その枠は空。
 * 「近さ」は条件ごとのずれの合計(0 なら合致): 成績(アウトパフォーム/アンダー。普通は1、逆は2)、得失点差(大勝・完敗の基準までの不足を基準で割る)、
 * 平均的か(味方と敵の平均PSの差が基準を超えた分を基準で割る + AFKの人数の差 + 昔の手入力の AFK があれば1。敵のデータがなければ1)、不利か(基準までの不足、AFKで味方が不利なら0)。
 */
export function selectReferences(points: MatchPoint[], map: string, options: RefOptions = {}): RefEntry[] {
  const balance = options.balancePct ?? 10;
  const bigDiff = options.bigDiff ?? 6;
  const perf = historicalPerformance(chronological(points), PERF_METRICS); // 全マップの、その試合より前の全試合を基準にした成績(T-0469)
  // AFK(サイド別。実装側が管理する項目)。昔の手入力の特徴量 AFK(サイド不明)は、平均的からは外すが、不利とも言わない
  const afkNet = (p: MatchPoint) => (p.values.afk_enemy ?? 0) - (p.values.afk_ally ?? 0); // 正なら自軍に有利
  const legacyAfk = (p: MatchPoint) => p.values.afk_ally === undefined && p.values.afk_enemy === undefined && (p.values.custom.AFK ?? 0) > 0;
  const diff = (p: MatchPoint) => (p.values.score_ally ?? 0) - (p.values.score_enemy ?? 0);
  const won = (p: MatchPoint) => p.values.result === "VICTORY";
  const lost = (p: MatchPoint) => p.values.result === "DEFEAT";
  // 条件ごとのずれ(0 なら合致)
  const averageGap = (p: MatchPoint) => {
    const v = strengthOf(p);
    return (v === null ? 1 : Math.max(0, Math.abs(v.gapPct) - balance) / balance) + Math.abs(afkNet(p)) + (legacyAfk(p) ? 1 : 0);
  };
  const unfavorableGap = (p: MatchPoint) => {
    const v = strengthOf(p);
    const byPs = v === null ? 1 : Math.max(0, v.gapPct + balance) / balance;
    const byAfk = afkNet(p) < 0 ? 0 : 1 + afkNet(p);
    return Math.min(byPs, byAfk);
  };
  // 判定対象外(先頭20試合など)は平均的と同じく一致にしない(逆の成績よりは近い)
  const perfGap = (p: MatchPoint, want: "out" | "under") => { const x = perf.get(p); return x === want ? 0 : x === "out" || x === "under" ? 2 : 1; };
  const winDiffGap = (p: MatchPoint) => Math.max(0, bigDiff - diff(p)) / bigDiff;
  const loseDiffGap = (p: MatchPoint) => Math.max(0, diff(p) + bigDiff) / bigDiff;
  const gap: Record<RefCategory, (p: MatchPoint) => number> = {
    1: (p) => perfGap(p, "out") + averageGap(p),
    2: (p) => winDiffGap(p) + averageGap(p),
    3: (p) => unfavorableGap(p),
    4: (p) => loseDiffGap(p) + averageGap(p),
    5: (p) => perfGap(p, "under") + averageGap(p),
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
      const scored = pool.filter((p) => (winning ? won(p) : lost(p)) && rate(p, side) !== null).map((p) => ({ p, d: gap[category](p) }));
      // 近い順(合致は 0)。同じなら、勝った観点はその側の勝率が高い順、負けた観点は低い順。それも同じなら新しい試合
      scored.sort((a, b) => a.d - b.d || ((rate(a.p, side) as number) - (rate(b.p, side) as number)) * (winning ? -1 : 1) || recency(b.p) - recency(a.p));
      if (scored.length === 0) continue;
      const taken = used.get(category) ?? new Set<MatchPoint>();
      const best = scored[0].d;
      const pick = (scored.find((x) => x.d === best && !taken.has(x.p)) ?? scored[0]).p; // 同じ近さなら、別の側で使っていない試合を優先。なければ同じ試合を使う
      taken.add(pick);
      used.set(category, taken);
      out.push({ side, category, point: pick, record: sideRecord(pick, side), exact: best === 0 });
    }
  }
  return out;
}

/** 同じ試合が複数の条件で選ばれたとき、1枚のカードにまとめるためのグループ(T-0417)。 */
export interface RefGroup { point: MatchPoint; entries: RefEntry[] }
/** 試合ごとにまとめる。順番は、最初に出てきた順(防衛→攻撃、観点の順)。グループの中の条件も、その順。 */
export function groupReferences(refs: RefEntry[]): RefGroup[] {
  const groups: RefGroup[] = [];
  for (const r of refs) {
    const g = groups.find((x) => x.point === r.point);
    if (g) g.entries.push(r);
    else groups.push({ point: r.point, entries: [r] });
  }
  return groups;
}
/** カードの中の1行(条件)。近いだけの試合には、その旨を添える。 */
export function entryLine(r: RefEntry): string {
  return `${r.side === "D" ? "防衛" : "攻撃"} ${r.category}. ${CATEGORY_TITLES[r.category]}(${r.record.w}勝${r.record.l}敗)${r.exact ? "" : " (条件に最も近い試合)"}`;
}
/** カードの見出し(結果・スコア・エージェント・PS)。 */
export function groupSummary(g: RefGroup): string {
  const v = g.point.values;
  return [v.result, v.score_ally !== undefined && v.score_enemy !== undefined ? `${v.score_ally}-${v.score_enemy}` : undefined, v.agent, v.ps !== undefined ? `PS ${v.ps}` : undefined].filter((x) => x !== undefined).join(" / ");
}
/** その試合へのリンク(`Day 1#3戦目`)。 */
export function groupLink(g: RefGroup): string {
  return `${g.point.path.replace(/\.md$/, "")}#${g.point.matchNumber}戦目`;
}

/**
 * 参考になる戦いが出ない・足りないときの説明(T-0422)。すべての条件に試合があれば null。
 * このマップに、ラウンドの記録がある試合がなければ、その旨。一部の条件だけ試合がなければ、その条件と理由。
 */
export function describeMissingReferences(points: MatchPoint[], map: string, refs: RefEntry[]): string | null {
  const pool = points.filter((p) => p.values.map === map && p.values.rounds && p.values.rounds.length > 0);
  if (pool.length === 0) return `該当する試合がありません\nこのマップ(${map})に、ラウンドの記録がある試合がまだありません。`;
  const lines: string[] = [];
  for (const side of ["D", "A"] as RefSide[]) {
    for (const category of [1, 2, 3, 4, 5] as RefCategory[]) {
      if (refs.some((r) => r.side === side && r.category === category)) continue;
      const winning = category <= 3;
      const result = pool.filter((p) => p.values.result === (winning ? "VICTORY" : "DEFEAT"));
      const label = winning ? "勝った" : "負けた";
      const sideName = side === "D" ? "防衛" : "攻撃";
      const reason = result.length === 0 ? `${label}試合がありません` : `${label}試合に、${sideName}のラウンドの記録がありません`;
      lines.push(`・${sideName} ${category}. ${CATEGORY_TITLES[category]}: ${reason}`);
    }
  }
  return lines.length === 0 ? null : `該当する試合がない条件\n${lines.join("\n")}`;
}
