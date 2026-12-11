/** ランクマッチのランク(ティア)。弱い順に25段階(T-0396)。 */
const TIERS = ["アイアン", "ブロンズ", "シルバー", "ゴールド", "プラチナ", "ダイヤモンド", "アセンダント", "イモータル"];
export const RANKS: readonly string[] = [...TIERS.flatMap((t) => [1, 2, 3].map((n) => `${t}${n}`)), "レディアント"];

/** ランクの段階(1〜25。グラフ・集計に使う)。一覧にない名前・未入力は null。 */
export function rankTier(rank: string | undefined): number | null {
  if (rank === undefined) return null;
  const i = RANKS.indexOf(rank);
  return i < 0 ? null : i + 1;
}
