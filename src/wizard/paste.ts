/** 貼り付けによる自動入力(REQ-037, 038)。 */
import type { ScoreboardInput } from "./types";

export interface PasteResult {
  /** 拾えた欄だけを入れた入力(拾えなかった欄は含めない)。 */
  input: ScoreboardInput;
  /** 拾えた欄のキー(2秒間のハイライトと「N項目」の表示に使う)。 */
  filled: string[];
}

/** 貼り付けた文字列から、F4-4 のルールで値を拾う。 */
export function parsePaste(text: string): PasteResult {
  throw new Error("未実装: parsePaste");
}

/** 現在の入力に、拾えた欄だけを上書きして返す(拾えなかった欄は変更しない)。 */
export function applyPaste(current: ScoreboardInput, result: PasteResult): ScoreboardInput {
  throw new Error("未実装: applyPaste");
}
