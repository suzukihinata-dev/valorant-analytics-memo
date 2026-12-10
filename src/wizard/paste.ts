/** 貼り付けによる自動入力(REQ-037, 038)。 */
import { normalizeDecimal } from "../core/scoreboard";
import type { ScoreboardInput } from "./types";

export interface PasteResult {
  /** 拾えた欄だけを入れた入力(拾えなかった欄は含めない)。 */
  input: ScoreboardInput;
  /** 拾えた欄のキー(2秒間のハイライトと「N項目」の表示に使う)。 */
  filled: string[];
}

/** 貼り付けた文字列から、F4-4 のルールで値を拾う。 */
const RESULT_WORDS: Record<string, string> = { VICTORY: "VICTORY", DEFEAT: "DEFEAT", DRAW: "DRAW", 勝利: "VICTORY", 敗北: "DEFEAT", 引き分け: "DRAW", 引分: "DRAW" };
const LABELS: Record<string, string> = {
  ダメージ: "dmg_r", 調整キル数: "kill_r", キル数: "kill_r", 調整デス数: "death_r", トレード数: "trade_r", アシスト数: "assist_r",
  アビリティーの使用: "ability_r", 補助系使用量: "ability_r", 設置数: "plant_r", 解除数: "defuse_r",
};
const TAIL_KEYS = ["trade", "fb", "plants", "defuses"];

export function parsePaste(text: string): PasteResult {
  const input: Record<string, string> = {};
  const filled: string[] = [];
  const put = (key: string, value: string) => {
    if (!(key in input)) filled.push(key);
    input[key] = value;
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "") continue;
    const res = /^(VICTORY|DEFEAT|DRAW|勝利|敗北|引き分け|引分)\s*(\d+)\s*[:：]\s*(\d+)$/.exec(line);
    if (res) {
      put("result", RESULT_WORDS[res[1]]);
      put("score_ally", res[2]);
      put("score_enemy", res[3]);
      continue;
    }
    if (line.includes("|")) {
      const cells = line.split("|").map((c) => c.trim());
      const kda = /^(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)$/.exec(cells[1] ?? "");
      if (/^\d+$/.test(cells[0]) && kda) {
        put("ps", cells[0]);
        put("k", kda[1]);
        put("d", kda[2]);
        put("a", kda[3]);
        // K/D/A の後ろは trade・fb・plants・defuses の順に左詰めで当てはめる(足りないのは末尾、5つ以上は先頭の4つ)
        const tail = cells.slice(2).filter((c) => /^\d+$/.test(c)).slice(0, TAIL_KEYS.length);
        tail.forEach((v, i) => put(TAIL_KEYS[i], v));
        continue;
      }
    }
    const lab = /^(\D+?)[\s:：]*([0-9０-９]+(?:[.,．，][0-9０-９]+)?)$/.exec(line);
    if (lab) {
      const key = LABELS[lab[1].trim()];
      const n = key ? normalizeDecimal(lab[2]) : null;
      if (key && n !== null) put(key, String(n));
    }
  }
  return { input, filled };
}

/** 現在の入力に、拾えた欄だけを上書きして返す(拾えなかった欄は変更しない)。 */
export function applyPaste(current: ScoreboardInput, result: PasteResult): ScoreboardInput {
  const next: ScoreboardInput = { ...current };
  for (const key of result.filled) {
    const v = result.input[key];
    if (v !== undefined) next[key] = v;
  }
  return next;
}
