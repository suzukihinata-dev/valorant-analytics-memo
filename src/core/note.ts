/** ノート内の試合の切り出しと、1試合だけの安全な書き換え(REQ-022, 050, 091, 093)。 */
import type { MatchSection, NoteStore } from "./types";

/** ノート本文を `## N戦目` 単位に分ける。各セクションの最初の scoreboard ブロックだけを対象にする。 */
/** レベル2の見出し(`## `)の行番号を、コードブロックの外だけから集める。 */
function level2Headings(lines: string[]): number[] {
  const heads: number[] = [];
  let fenced = false;
  lines.forEach((line, i) => {
    if (/^```/.test(line)) fenced = !fenced;
    else if (!fenced && /^## /.test(line)) heads.push(i);
  });
  return heads;
}

/** セクションの行から、最初の scoreboard ブロックの範囲(開始行と終了行、フェンスを含む)を返す。 */
export function findScoreboardBlock(lines: string[]): { start: number; end: number } | null {
  const start = lines.findIndex((l) => /^```scoreboard\s*$/.test(l));
  if (start < 0) return null;
  for (let i = start + 1; i < lines.length; i++) if (/^```\s*$/.test(lines[i])) return { start, end: i };
  return null;
}

export function splitMatches(noteText: string): MatchSection[] {
  const lines = noteText.split("\n");
  const heads = level2Headings(lines);
  const out: MatchSection[] = [];
  heads.forEach((h, idx) => {
    const m = /^## (\d+)戦目\s*$/.exec(lines[h]);
    if (!m) return;
    const end = idx + 1 < heads.length ? heads[idx + 1] : lines.length;
    const sec = lines.slice(h, end);
    const blk = findScoreboardBlock(sec);
    out.push({
      matchNumber: Number(m[1]),
      headingLine: h,
      text: sec.join("\n"),
      scoreboardBody: blk ? sec.slice(blk.start + 1, blk.end).join("\n") : undefined,
    });
  });
  return out;
}

/** 試合1つ分を Artifact 版と同じ見出し構成(`## N戦目`、`### ブリーフィング` など)の Markdown にする。 */
export function renderMatchSection(matchNumber: number, sections: { heading: string; markdown: string }[], scoreboardBody: string): string {
  throw new Error("未実装: renderMatchSection");
}

/** N戦目の scoreboard ブロックだけを書き換えた本文を返す(ほかの部分は 1 文字も変えない)。 */
export function replaceScoreboardBlock(noteText: string, matchNumber: number, newBody: string): string {
  throw new Error("未実装: replaceScoreboardBlock");
}

/** 保存先フォルダの Day ノートを読み、試合の一覧(Day 番号、試合番号、scoreboard)にする。サブフォルダも含む。 */
export async function loadMatches(store: NoteStore, folder: string): Promise<{ day: number; match: MatchSection; path: string }[]> {
  throw new Error("未実装: loadMatches");
}

/** N戦目のセクションを store.process で書き換える(読んでから書くまでの他の変更を上書きしない)。 */
export async function saveMatchSection(store: NoteStore, path: string, matchNumber: number, sectionText: string): Promise<void> {
  throw new Error("未実装: saveMatchSection");
}
