/** 「現在のDayをAI用にコピー」(REQ-072)。クリップボードは Web API の抽象。 */
import { parseDayNumber } from "../core/day";
import type { NoteStore } from "../core/types";

export interface Clipboard { writeText(text: string): Promise<void> }

/** 指定した Day の試合を、依頼文つきで1回でクリップボードにコピーする。Day が見つからなければ Error。 */
export async function copyDayForAi(store: NoteStore, folder: string, day: number, instruction: string, clipboard: Clipboard): Promise<string> {
  throw new Error("未実装: copyDayForAi");
}
/** 現在の Day(最大の Day 番号)。ノートがなければ null。 */
export function currentDay(fileNames: string[]): number | null {
  const days = fileNames.map(parseDayNumber).filter((n): n is number => n !== null);
  return days.length === 0 ? null : Math.max(...days);
}
