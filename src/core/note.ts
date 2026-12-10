/** ノート内の試合の切り出しと、1試合だけの安全な書き換え(REQ-022, 050, 091, 093)。 */
import { parseDayNumber } from "./day";
import { findEnemyBlock, findMemberBlock, findTeamBlock } from "./team";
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
    const team = findTeamBlock(sec);
    const enemy = findEnemyBlock(sec);
    out.push({
      matchNumber: Number(m[1]),
      headingLine: h,
      text: sec.join("\n"),
      scoreboardBody: blk ? sec.slice(blk.start + 1, blk.end).join("\n") : undefined,
      teamBody: team ? sec.slice(team.start + 1, team.end).join("\n") : undefined,
      enemyBody: enemy ? sec.slice(enemy.start + 1, enemy.end).join("\n") : undefined,
    });
  });
  return out;
}

/** 試合1つ分を Artifact 版と同じ見出し構成(`## N戦目`、`### ブリーフィング` など)の Markdown にする。 */
export function renderMatchSection(matchNumber: number, sections: { heading: string; markdown: string }[], scoreboardBody: string): string {
  const lines = [`## ${matchNumber}戦目`];
  for (const sec of sections) {
    lines.push(`### ${sec.heading}`, sec.markdown.replace(/\s+$/, ""), "");
  }
  lines.push("```scoreboard", scoreboardBody, "```");
  return lines.join("\n") + "\n";
}

/** N戦目の scoreboard ブロックだけを書き換えた本文を返す(ほかの部分は 1 文字も変えない)。 */
export function replaceScoreboardBlock(noteText: string, matchNumber: number, newBody: string): string {
  const lines = noteText.split("\n");
  const heads = level2Headings(lines);
  const idx = heads.findIndex((h) => new RegExp(`^## ${matchNumber}戦目\\s*$`).test(lines[h]));
  if (idx < 0) throw new Error(`${matchNumber}戦目が見つかりません`);
  const from = heads[idx];
  const to = idx + 1 < heads.length ? heads[idx + 1] : lines.length;
  const cr = noteText.includes("\r\n") ? "\r" : "";
  const bodyLines = newBody.split(/\r?\n/).map((l) => l + cr);
  const blk = findScoreboardBlock(lines.slice(from, to));
  if (blk) {
    lines.splice(from + blk.start + 1, blk.end - blk.start - 1, ...bodyLines);
  } else {
    let p = to;
    while (p > from + 1 && lines[p - 1].trim() === "") p--;
    lines.splice(p, 0, cr, "```scoreboard" + cr, ...bodyLines, "```" + cr);
  }
  return lines.join("\n");
}

/** N戦目の team ブロック(他のメンバーのスコアボード)を、書き換える・足す・消す(body が null)。ほかの部分は 1 文字も変えない。 */
export function replaceTeamBlock(noteText: string, matchNumber: number, body: string | null): string {
  return replaceMemberBlock(noteText, matchNumber, "team", body);
}
/** N戦目の enemy ブロック(敵チームのスコアボード。T-0343)を、書き換える・足す・消す。 */
export function replaceEnemyBlock(noteText: string, matchNumber: number, body: string | null): string {
  return replaceMemberBlock(noteText, matchNumber, "enemy", body);
}
function replaceMemberBlock(noteText: string, matchNumber: number, lang: "team" | "enemy", body: string | null): string {
  const lines = noteText.split("\n");
  const heads = level2Headings(lines);
  const idx = heads.findIndex((h) => new RegExp(`^## ${matchNumber}戦目\\s*$`).test(lines[h]));
  if (idx < 0) throw new Error(`${matchNumber}戦目が見つかりません`);
  const from = heads[idx];
  const to = idx + 1 < heads.length ? heads[idx + 1] : lines.length;
  const cr = noteText.includes("\r\n") ? "\r" : "";
  const sec = lines.slice(from, to);
  const block = findMemberBlock(sec, lang);
  if (block) {
    if (body === null) lines.splice(from + block.start, block.end - block.start + 1);
    else lines.splice(from + block.start + 1, block.end - block.start - 1, ...body.split(/\r?\n/).map((l) => l + cr));
  } else if (body !== null) {
    const bodyLines = body.split(/\r?\n/).map((l) => l + cr);
    // 置く位置: enemy は team の次(なければ scoreboard の次)、team は scoreboard の次
    const anchor = (lang === "enemy" ? findTeamBlock(sec) : null) ?? findScoreboardBlock(sec);
    if (anchor) {
      lines.splice(from + anchor.end + 1, 0, `\`\`\`${lang}` + cr, ...bodyLines, "```" + cr);
    } else {
      let p = to;
      while (p > from + 1 && lines[p - 1].trim() === "") p--;
      lines.splice(p, 0, `\`\`\`${lang}` + cr, ...bodyLines, "```" + cr);
    }
  }
  return lines.join("\n");
}

/** 保存先フォルダの Day ノートを読み、試合の一覧(Day 番号、試合番号、scoreboard)にする。サブフォルダも含む。 */
export async function loadMatches(store: NoteStore, folder: string): Promise<{ day: number; match: MatchSection; path: string }[]> {
  const paths = (await store.listNotes(folder)).filter((p) => parseDayNumber(p) !== null);
  const out: { day: number; match: MatchSection; path: string }[] = [];
  for (const path of paths) {
    const day = parseDayNumber(path) as number;
    for (const match of splitMatches(await store.read(path))) out.push({ day, match, path });
  }
  // Array.prototype.sort は安定。ノート内の並びは splitMatches が上から順に返している。
  return out.sort((a, b) => a.day - b.day);
}

/** N戦目のセクション全体を置き換えた本文を返す(純粋関数)。見つからなければ Error。 */
export function replaceMatchSection(noteText: string, matchNumber: number, sectionText: string): string {
  const lines = noteText.split("\n");
  const heads = level2Headings(lines);
  const idx = heads.findIndex((h) => new RegExp(`^## ${matchNumber}戦目\\s*$`).test(lines[h]));
  if (idx < 0) throw new Error(`${matchNumber}戦目が見つかりません`);
  const to = idx + 1 < heads.length ? heads[idx + 1] : lines.length;
  lines.splice(heads[idx], to - heads[idx], ...sectionText.split("\n"));
  return lines.join("\n");
}

/** N戦目のセクションを store.process で書き換える(読んでから書くまでの他の変更を上書きしない)。 */
export async function saveMatchSection(store: NoteStore, path: string, matchNumber: number, sectionText: string): Promise<void> {
  await store.process(path, (current) => replaceMatchSection(current, matchNumber, sectionText));
}

/** `## <heading>` の節の本文(次の `## ` 見出しの手前まで。コードブロック内の `## ` は見出しとみなさない)。なければ空文字。 */
export function getDaySection(text: string, heading: string): string {
  const lines = text.split("\n");
  const heads = level2Headings(lines);
  const at = heads.findIndex((h) => lines[h].trimEnd() === `## ${heading}`);
  if (at < 0) return "";
  const end = at + 1 < heads.length ? heads[at + 1] : lines.length;
  return lines.slice(heads[at] + 1, end).join("\n").trim();
}
/** Day の節を置き換える(なければ追加。`ブリーフィング` は最初の `## ` 見出しの前、ほかは末尾。ほかの部分は変えない)。 */
export function setDaySection(text: string, heading: string, markdown: string): string {
  const cr = text.includes("\r\n") ? "\r" : "";
  const lines = text.split("\n");
  const heads = level2Headings(lines);
  const block = [`## ${heading}`, ...markdown.trim().split(/\r?\n/).map((l) => l.trimEnd())].map((l) => l + cr);
  const at = heads.findIndex((h) => lines[h].trimEnd() === `## ${heading}`);
  if (at >= 0) {
    const from = heads[at];
    const to = at + 1 < heads.length ? heads[at + 1] : lines.length;
    lines.splice(from, to - from, ...block, to < lines.length ? cr : "");
    return lines.join("\n");
  }
  if (heading === "ブリーフィング" && heads.length > 0) {
    const first = heads[0];
    const needBlank = first > 0 && lines[first - 1].trim() !== "";
    lines.splice(first, 0, ...(needBlank ? [cr] : []), ...block, cr);
    return lines.join("\n");
  }
  const nl = `${cr}\n`;
  const head = text.replace(/\s*$/, "");
  return (head === "" ? "" : head + nl + nl) + block.join("\n") + nl;
}
/** 各 `## N戦目` の `### 振り返り` の本文(なければ含めない)。 */
export function getMatchReflections(text: string): { matchNumber: number; text: string }[] {
  const out: { matchNumber: number; text: string }[] = [];
  for (const m of splitMatches(text)) {
    const lines = m.text.split("\n");
    const start = lines.findIndex((l) => l.trimEnd() === "### 振り返り");
    if (start < 0) continue;
    const body: string[] = [];
    for (let i = start + 1; i < lines.length; i++) {
      if (/^#{1,3}\s/.test(lines[i]) || /^```/.test(lines[i])) break;
      body.push(lines[i]);
    }
    const t = body.join("\n").trim();
    if (t !== "") out.push({ matchNumber: m.matchNumber, text: t });
  }
  return out;
}
/** マップの画像の埋め込みの幅(px)。 */
export const MAP_IMAGE_WIDTH = 360;
/** Obsidian の画像の埋め込み(幅つき)。試合の見出しの直下に置く(T-0354)。 */
export function mapImageEmbed(path: string): string {
  return `![[${path}|${MAP_IMAGE_WIDTH}]]`;
}
/** 新しい構成の試合: `## N戦目` / `### 試合結果`(scoreboard ブロック)/ `### 振り返り`(空なら出さない)。 */
export function renderMatchBlock(matchNumber: number, scoreboardBody: string, reflectionMarkdown: string, teamBody = "", enemyBody = "", mapImageEmbed = ""): string {
  const lines = [`## ${matchNumber}戦目`, ...(mapImageEmbed !== "" ? [mapImageEmbed] : []), "### 試合結果", "```scoreboard", scoreboardBody, "```"];
  if (teamBody.trim() !== "") lines.push("```team", teamBody, "```");
  if (enemyBody.trim() !== "") lines.push("```enemy", enemyBody, "```");
  if (reflectionMarkdown.trim() !== "") lines.push("", "### 振り返り", reflectionMarkdown.trim());
  return lines.join("\n") + "\n";
}

/** 保存先フォルダのノートの `custom.<旧名>:` の行(scoreboard ブロックの手入力の特徴量)を新しい名前に書き換える。書き換えたノートの数を返す。 */
export async function renameCustomKey(store: NoteStore, folder: string, from: string, to: string): Promise<number> {
  const esc = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`^([ \\t]*custom\\.)${esc}([ \\t]*:)`, "gm");
  let changed = 0;
  for (const path of await store.listNotes(folder)) {
    if (!new RegExp(re.source, "m").test(await store.read(path))) continue;
    await store.process(path, (t) => t.replace(re, `$1${to.replace(/\$/g, "$$$$")}$2`));
    changed++;
  }
  return changed;
}
