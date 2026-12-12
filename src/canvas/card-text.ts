/** 参考になる戦いのカードの文章(Day のカードと同じ STATS と、試合のメモ)。T-0449 */
import { summarizeRounds } from "../core/rounds";
import type { MatchPoint } from "../graph/types";
import { buildCardModel } from "../view/card";
import { entryLine, groupLink, type RefGroup } from "./reference";

/** メモの引き当てのキー(ノートのパスと何戦目)。 */
export const memoKey = (p: MatchPoint): string => `${p.path}#${p.matchNumber}`;

/** カードの 1 行の幅(全角の文字数)。Excalidraw のカードの文字は、幅 960px・文字の大きさ 18px。 */
export const CARD_WRAP_EM = 48;
/** メモの最大の行数(折り返したあと)。これを超えたら、途中で切って「…」を付ける。 */
export const MEMO_MAX_LINES = 12;

/** 半角は約 0.55、全角は 1 として、指定の幅で折り返す。空行・短い行はそのまま。 */
export function wrapText(text: string, maxEm: number): string[] {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    let cur = "";
    let width = 0;
    for (const ch of line) {
      const w = (ch.codePointAt(0) ?? 0) < 0x80 ? 0.55 : 1;
      if (width + w > maxEm && cur !== "") { out.push(cur); cur = ""; width = 0; }
      cur += ch;
      width += w;
    }
    out.push(cur);
  }
  return out;
}

/** Day のカードと同じ項目の STATS: 見出し・PS/ACS/KDA/K/D・/R などの項目・ラウンドの勝敗(値のあるものだけ)。 */
export function groupStatsLines(g: RefGroup): string[] {
  const v = g.point.values;
  const m = buildCardModel({ values: v, unknownLines: [], unreadable: [], legacy: false });
  const lines: string[] = [];
  const resultScore = [m.header.result, m.header.score].filter((x): x is string => x !== undefined).join(" ");
  const head = [resultScore, m.header.agent, m.header.map, m.header.mode, m.header.rank].filter((x): x is string => x !== undefined && x !== "");
  if (head.length > 0) lines.push(head.join(" / "));
  const main = [m.main.ps !== undefined ? `PS ${m.main.ps}` : undefined, m.main.acs !== undefined ? `ACS ${m.main.acs}` : undefined, m.main.kda !== undefined ? `KDA ${m.main.kda}` : undefined, m.main.kd !== undefined ? `K/D ${m.main.kd}` : undefined].filter((x): x is string => x !== undefined);
  if (main.length > 0) lines.push(main.join(" / "));
  const grid = m.grid.map((x) => `${x.label} ${x.value}`);
  for (let i = 0; i < grid.length; i += 3) lines.push(grid.slice(i, i + 3).join(" / "));
  if (v.rounds && v.rounds.length > 0) {
    const r = summarizeRounds(v.rounds);
    lines.push(`ラウンド: 攻撃 ${r.atk.w}勝${r.atk.l}敗 / 防衛 ${r.def.w}勝${r.def.l}敗`);
  }
  return lines;
}

/** メモを折り返して、長すぎれば途中で切る。空なら空の配列。 */
export function memoLines(memo: string | undefined, maxEm: number): string[] {
  const t = (memo ?? "").trim();
  if (t === "") return [];
  const wrapped = wrapText(t, maxEm);
  return wrapped.length > MEMO_MAX_LINES ? [...wrapped.slice(0, MEMO_MAX_LINES), "…"] : wrapped;
}

/** Excalidraw のカード 1 枚の行: リンク・STATS・条件・メモ(折り返し済み。リンクの行は折り返さない)。 */
export function cardLines(g: RefGroup, memo?: string, statsImage = false): string[] {
  // STATS の SVG の画像があるときは、文章の STATS は出さない(T-0454)
  const lines = [`[[${groupLink(g)}]]`, ...(statsImage ? [] : wrapAll(groupStatsLines(g))), "", ...wrapAll(g.entries.map((e) => `・${entryLine(e)}`))];
  const m = memoLines(plainText(memo), CARD_WRAP_EM);
  if (m.length > 0) lines.push("", "メモ", ...m);
  return lines;
}
/** Excalidraw のテキストはマークダウンを描画しないので、見出しの `#` と太字・斜体の記号を外す(箇条書きの `-` は読めるので残す)。 */
function plainText(memo: string | undefined): string | undefined {
  return memo?.split("\n").map((l) => l.replace(/^\s{0,3}#{1,6}\s+/, "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1")).join("\n");
}
const wrapAll = (xs: string[]) => xs.flatMap((x) => wrapText(x, CARD_WRAP_EM));

/** Canvas のカード 1 枚の文章(マークダウン): 見出し・リンク・STATS・条件・メモ(引用)。 */
export function cardMarkdown(g: RefGroup, memo?: string, statsImage = false): string {
  const stats = groupStatsLines(g);
  const out = statsImage
    ? [`### ${stats[0] ?? g.point.label}`, `[[${groupLink(g)}]]`, "", ...g.entries.map((e) => `- ${entryLine(e)}`)] // STATS は SVG の画像
    : [`### ${stats[0] ?? g.point.label}`, `[[${groupLink(g)}]]`, ...stats.slice(1).map((l) => `- ${l}`), "", ...g.entries.map((e) => `- ${entryLine(e)}`)];
  const m = memoLines(memo, 55);
  if (m.length > 0) out.push("", "**メモ**", ...m.map((l) => `> ${l}`));
  return out.join("\n");
}
/** Canvas のカードの高さの目安(行数 × 行の高さ + 余白)。マークダウンは幅に合わせて自動で折り返すので、折り返した行数で数える。 */
export function cardMarkdownHeight(g: RefGroup, memo?: string, statsImage = false): number {
  const lines = cardMarkdown(g, memo, statsImage).split("\n").flatMap((l) => wrapText(l, 62));
  return 60 + 30 * lines.length;
}
