/** Day の採番とノート名(REQ-001〜004)。基本設計: docs/design/basic/data-core.md */

export const DEFAULT_FOLDER = "試合メモ/";

/** ノート名(拡張子つき、フォルダなし)から Day 番号を取り出す。`Day N.md` 以外は null。 */
export function parseDayNumber(fileName: string): number | null {
  const base = fileName.split("/").pop() ?? "";
  const m = /^Day ([1-9][0-9]*)\.md$/.exec(base);
  return m ? Number(m[1]) : null;
}

/** 既存のノート名から、次の Day 番号(最大番号 + 1、なければ 1)を決める。日付は使わない。 */
export function nextDayNumber(existingFileNames: string[]): number {
  let max = 0;
  for (const name of existingFileNames) {
    const n = parseDayNumber(name);
    if (n !== null && n > max) max = n;
  }
  return max + 1;
}

/** `Day N.md` を返す。 */
export function dayNoteName(dayNumber: number): string {
  if (!Number.isInteger(dayNumber) || dayNumber < 1) {
    throw new RangeError(`Day の番号は 1 以上の整数: ${dayNumber}`);
  }
  return `Day ${dayNumber}.md`;
}

/** 新しい Day のノートの初期本文(先頭に記入日時を置く。番号の決定には使わない)。 */
export function newDayNoteContent(startedAt: Date): string {
  const p2 = (n: number) => String(n).padStart(2, "0");
  const date = `${startedAt.getFullYear()}-${p2(startedAt.getMonth() + 1)}-${p2(startedAt.getDate())}`;
  return `記入日時: ${date} ${p2(startedAt.getHours())}:${p2(startedAt.getMinutes())}\n`;
}
