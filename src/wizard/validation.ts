/** 対戦結果の入力チェック(REQ-030, 034, 035, 036)。 */
import type { ScoreboardValues } from "../core/types";
import type { FieldError, ScoreboardInput, Warning } from "./types";

/** 入力(文字列)を検査し、必須欠け・範囲外・数字でない値を欄ごとのエラーにする。 */
export function validateScoreboardInput(input: ScoreboardInput): FieldError[] {
  throw new Error("未実装: validateScoreboardInput");
}

/** 入力を数値に直した ScoreboardValues にする(空欄は undefined。全角・「,」区切りの小数を正規化)。 */
export function toScoreboardValues(input: ScoreboardInput): ScoreboardValues {
  throw new Error("未実装: toScoreboardValues");
}

/** 勝敗とスコアの矛盾の警告(保存はできる)。 */
export function checkConsistency(values: ScoreboardValues): Warning[] {
  throw new Error("未実装: checkConsistency");
}
