/** 「現在のDayをAI用にコピー」(REQ-072)。クリップボードは Web API の抽象。 */
import { parseDayNumber } from "../core/day";
import { loadMatches } from "../core/note";
import { buildAiText, extractTexts } from "./prompt";
import type { NoteStore } from "../core/types";

export interface Clipboard { writeText(text: string): Promise<void> }

/** 指定した Day の試合を、依頼文つきで1回でクリップボードにコピーする。Day が見つからなければ Error。 */
export async function copyDayForAi(store: NoteStore, folder: string, day: number, instruction: string, clipboard: Clipboard): Promise<string> {
  const all = await loadMatches(store, folder);
  const targets = all.map((m, i) => ({ m, i })).filter(({ m }) => m.day === day);
  if (targets.length === 0) throw new Error(`Day ${day} が見つかりません`);
  const blocks = targets.map(({ m, i }) => {
    const prev = i > 0 ? extractTexts(all[i - 1].match.text) : null;
    return buildAiText(prev, extractTexts(m.match.text), "").trimEnd();
  });
  const text = [instruction.trim(), ...blocks].filter((b) => b !== "").join("\n\n") + "\n";
  await clipboard.writeText(text);
  return text;
}
/** 現在の Day(最大の Day 番号)。ノートがなければ null。 */
export function currentDay(fileNames: string[]): number | null {
  const days = fileNames.map(parseDayNumber).filter((n): n is number => n !== null);
  return days.length === 0 ? null : Math.max(...days);
}
