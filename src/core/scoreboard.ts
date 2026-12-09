/** scoreboard ブロックの解析・保存・自動計算(REQ-033, 040〜043)。 */
import type { DerivedValues, ParsedScoreboard, ScoreboardValues } from "./types";

/** F4-1 の保存順のキー(custom.<名前> は最後)。 */
export const SCOREBOARD_KEY_ORDER: readonly string[] = [
  "result", "score", "agent", "map", "acs", "kda", "econ", "fb", "plants", "defuses",
  "ps", "dmg_r", "kill_r", "death_r", "trade_r", "assist_r", "ability_r", "plant_r", "defuse_r",
];

/** ブロックの本文(```scoreboard の中身)を読み込む。知らないキーと読めない行は失わない。 */
export function parseScoreboard(body: string): ParsedScoreboard {
  throw new Error("未実装: parseScoreboard");
}

/** 値を F4-1 の順で `キー: 値` の本文にする。空欄は書かない。score は `味方-敵`、kda は `K/D/A`。unknownLines は末尾に残す。 */
export function serializeScoreboard(values: ScoreboardValues, unknownLines?: string[]): string {
  throw new Error("未実装: serializeScoreboard");
}

/** 小数の入力を正規化する(全角数字、「,」区切り → 半角の「.」)。数値にできなければ null。 */
export function normalizeDecimal(input: string): number | null {
  throw new Error("未実装: normalizeDecimal");
}

/** 表示とグラフのたびに計算する値(保存しない)。 */
export function computeDerived(values: ScoreboardValues): DerivedValues {
  throw new Error("未実装: computeDerived");
}
