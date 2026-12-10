/** ラウンドごとの勝敗(攻撃/防衛)の記録。形式は `A+ A- D+ D?`(サイド A=攻撃・D=防衛、+ 勝ち・- 負け・? 不明)。T-0341 */
export type Side = "A" | "D";
/** ラウンドの終わり方(T-0359): 全滅・スパイク爆発・スパイク解除・時間切れ。 */
export type How = "kill" | "bomb" | "defuse" | "time";
export interface RoundRecord { side: Side; win: boolean | null; /** どうやって勝った/負けたか(勝敗がわかっているときだけ) */ how?: How }
const HOW_CODE: Record<How, string> = { kill: "k", bomb: "b", defuse: "d", time: "t" };
const CODE_HOW: Record<string, How> = { k: "kill", b: "bomb", d: "defuse", t: "time" };
/** ボタンの短い表示名と、吹き出しの正式名。 */
export const HOW_LABEL: Record<How, string> = { kill: "全滅", bomb: "爆発", defuse: "解除", time: "時間" };
export const HOW_FULL: Record<How, string> = { kill: "全滅", bomb: "スパイク爆発", defuse: "スパイク解除", time: "時間切れ" };
/** そのサイドで勝った/負けたときに選べる終わり方。攻撃勝ち=全滅・爆発、攻撃負け=全滅・解除・時間切れ、防衛勝ち=全滅・解除・時間切れ、防衛負け=全滅・爆発。 */
export function allowedHows(side: Side, win: boolean | null): How[] {
  if (win === null) return [];
  return (side === "A") === win ? ["kill", "bomb"] : ["kill", "defuse", "time"];
}
export type StartSide = "attack" | "defense";

/** `A+ D-` の形を読む。空は空の配列、読めない記号があれば null。 */
export function parseRounds(text: string): RoundRecord[] | null {
  const t = text.trim();
  if (t === "") return [];
  const out: RoundRecord[] = [];
  for (const tok of t.split(/\s+/)) {
    const m = /^([ADad])([+\-?])([kbdtKBDT])?$/.exec(tok);
    if (!m) return null;
    const side = m[1].toUpperCase() as Side;
    const win = m[2] === "+" ? true : m[2] === "-" ? false : null;
    const how = m[3] ? CODE_HOW[m[3].toLowerCase()] : undefined;
    if (how !== undefined && !allowedHows(side, win).includes(how)) return null; // サイド・勝敗に合わない終わり方は読まない
    out.push({ side, win, ...(how ? { how } : {}) });
  }
  return out;
}
export function serializeRounds(rounds: RoundRecord[]): string {
  return rounds.map((r) => `${r.side}${r.win === true ? "+" : r.win === false ? "-" : "?"}${r.how ? HOW_CODE[r.how] : ""}`).join(" ");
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

export type HowCounts = Partial<Record<How, number>>;
/** 攻撃・防衛それぞれの、勝ち・負けの終わり方の内訳。 */
export function howBreakdown(rounds: RoundRecord[]): { atk: { win: HowCounts; loss: HowCounts }; def: { win: HowCounts; loss: HowCounts } } {
  const out = { atk: { win: {} as HowCounts, loss: {} as HowCounts }, def: { win: {} as HowCounts, loss: {} as HowCounts } };
  for (const r of rounds) {
    if (r.win === null || !r.how) continue;
    const bucket = (r.side === "A" ? out.atk : out.def)[r.win ? "win" : "loss"];
    bucket[r.how] = (bucket[r.how] ?? 0) + 1;
  }
  return out;
}
