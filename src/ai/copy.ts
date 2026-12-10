/** 「現在のDayをAI用にコピー」(REQ-072)。クリップボードは Web API の抽象。 */
import { parseDayNumber } from "../core/day";
import { buildDayAiText, collectDayAiInput } from "./prompt";
import type { NoteStore } from "../core/types";

export interface Clipboard { writeText(text: string): Promise<void> }

/**
 * 指定した Day を、前の Day の分析・ブリーフィング・各試合の結果と振り返り・この Day の分析の順に、依頼文つきで1回でクリップボードにコピーする。
 * 1つ前の Day は、番号が小さい最大の Day。Day が見つからなければ Error。
 */
export async function copyDayForAi(store: NoteStore, folder: string, day: number, instruction: string, clipboard: Clipboard): Promise<string> {
  const pathOf = new Map<number, string>();
  for (const path of (await store.listNotes(folder)).sort()) {
    const n = parseDayNumber(path);
    if (n !== null && !pathOf.has(n)) pathOf.set(n, path);
  }
  const path = pathOf.get(day);
  if (path === undefined) throw new Error(`Day ${day} が見つかりません`);
  const prevDay = Math.max(-1, ...[...pathOf.keys()].filter((n) => n < day));
  const prevPath = pathOf.get(prevDay);
  const input = collectDayAiInput(prevPath === undefined ? null : await store.read(prevPath), await store.read(path));
  const text = buildDayAiText(input, instruction);
  await clipboard.writeText(text);
  return text;
}
/** 現在の Day(最大の Day 番号)。ノートがなければ null。 */
export function currentDay(fileNames: string[]): number | null {
  const days = fileNames.map(parseDayNumber).filter((n): n is number => n !== null);
  return days.length === 0 ? null : Math.max(...days);
}
