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

/** 最初の `## ` 見出しより前(Day の先頭)の行数。試合の中の行は対象にしない。 */
const headLength = (lines: string[]) => {
  const i = lines.findIndex((l) => /^## /.test(l));
  return i < 0 ? lines.length : i;
};
const LEVEL_LINE = /^レベル[:：]\s*(\d+)\s*$/;
/** Day ノートの先頭の `レベル: N`(プレーヤーレベル。Day の終わりに記入する。T-0391)を読む。なければ null。 */
export function parseDayLevel(text: string): number | null {
  const lines = text.split("\n").map((l) => l.replace(/\r$/, ""));
  for (const l of lines.slice(0, headLength(lines))) {
    const m = LEVEL_LINE.exec(l.trim());
    if (m) return Number(m[1]);
  }
  return null;
}
/** `レベル: N` を書く(記入日時の行の次。あれば置き換え、null なら消す)。ほかの部分は変えない。 */
export function setDayLevel(text: string, level: number | null): string {
  const cr = text.includes("\r\n") ? "\r" : "";
  const lines = text.split("\n");
  const head = headLength(lines);
  const at = lines.slice(0, head).findIndex((l) => LEVEL_LINE.test(l.replace(/\r$/, "").trim()));
  if (at >= 0) {
    if (level === null) lines.splice(at, 1);
    else lines[at] = `レベル: ${level}${cr}`;
    return lines.join("\n");
  }
  if (level === null) return text;
  const stamp = lines.slice(0, head).findIndex((l) => l.startsWith("記入日時:"));
  if (stamp >= 0) {
    lines.splice(stamp + 1, 0, `レベル: ${level}${cr}`);
    return lines.join("\n");
  }
  return text === "" ? `レベル: ${level}\n` : `レベル: ${level}${cr}\n${cr}\n${text}`;
}
/** 入力欄の文字をレベルにする。空は未記入(null)、1〜9999 の整数だけ(全角数字も読む)。 */
export function parseLevelInput(raw: string): { ok: true; level: number | null } | { ok: false; message: string } {
  const t = raw.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).trim();
  if (t === "") return { ok: true, level: null };
  if (!/^\d+$/.test(t) || Number(t) < 1 || Number(t) > 9999) return { ok: false, message: "レベルは 1〜9999 の整数で入力してください" };
  return { ok: true, level: Number(t) };
}
