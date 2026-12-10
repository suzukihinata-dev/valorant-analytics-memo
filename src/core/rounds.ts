/** ラウンドごとの勝敗(攻撃/防衛)の記録。形式は `A+ A- D+ D?`(サイド A=攻撃・D=防衛、+ 勝ち・- 負け・? 不明)。T-0341 */
export type Side = "A" | "D";
export interface RoundRecord { side: Side; win: boolean | null }
export type StartSide = "attack" | "defense";

/** `A+ D-` の形を読む。空は空の配列、読めない記号があれば null。 */
export function parseRounds(text: string): RoundRecord[] | null {
  const t = text.trim();
  if (t === "") return [];
  const out: RoundRecord[] = [];
  for (const tok of t.split(/\s+/)) {
    const m = /^([ADad])([+\-?])$/.exec(tok);
    if (!m) return null;
    out.push({ side: m[1].toUpperCase() as Side, win: m[2] === "+" ? true : m[2] === "-" ? false : null });
  }
  return out;
}
export function serializeRounds(rounds: RoundRecord[]): string {
  return rounds.map((r) => `${r.side}${r.win === true ? "+" : r.win === false ? "-" : "?"}`).join(" ");
}
export interface RoundsSummary { atk: { w: number; l: number }; def: { w: number; l: number }; total: { w: number; l: number } }
/** 攻撃・防衛それぞれの勝ち数・負け数と合計(不明のラウンドは数えない)。 */
export function summarizeRounds(rounds: RoundRecord[]): RoundsSummary {
  const s: RoundsSummary = { atk: { w: 0, l: 0 }, def: { w: 0, l: 0 }, total: { w: 0, l: 0 } };
  for (const r of rounds) {
    if (r.win === null) continue;
    const side = r.side === "A" ? s.atk : s.def;
    if (r.win) { side.w++; s.total.w++; } else { side.l++; s.total.l++; }
  }
  return s;
}
/** 開始サイドから、各ラウンドの標準のサイド: 1〜12は開始サイド、13〜24は反対、25以降(延長)は1ラウンドごとに入れ替わる(最初は開始サイド)。 */
export function defaultSides(start: StartSide, count: number): Side[] {
  const first: Side = start === "attack" ? "A" : "D";
  const other: Side = first === "A" ? "D" : "A";
  return Array.from({ length: count }, (_, i) => (i < 12 ? first : i < 24 ? other : (i - 24) % 2 === 0 ? first : other));
}
