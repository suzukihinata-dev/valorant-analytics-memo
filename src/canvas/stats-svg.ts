/**
 * 参考試合の STATS を、SVG の画像(カード・比較表・レーダーチャート)にする(T-0454)。Day のページのカードと同じ内容。
 * SVG は画像として読み込まれ、Obsidian の CSS 変数を使えないので、色はすべて固定の値(暗い背景のカード)にする。
 */
import { renderRadarSvg, type RadarPalette } from "../graph/radar";
import { summarizeRounds } from "../core/rounds";
import { buildCardModel, type MatchCompare } from "../view/card";
import type { RefGroup } from "./reference";

/** SVG の大きさ(固定。Excalidraw・Canvas に置くときの大きさにも使う)。 */
export const STATS_SVG = { width: 960, height: 500 };

const C = {
  bg: "#1f2328", panel: "#2b3138", line: "#3d444d", text: "#e9ecef", muted: "#adb5bd",
  win: "#40c057", loss: "#fa5252", draw: "#868e96", good: "#69db7c", bad: "#ff8787", neutral: "#ced4da", orange: "#ffa94d", blue: "#4dabf7",
};
const RADAR_PALETTE: RadarPalette = {
  grid: "#495057", axis: "#495057", label: C.muted,
  series: { all: { stroke: "#868e96", fill: "#868e96" }, recent: { stroke: C.blue, fill: C.blue }, match: { stroke: C.orange, fill: C.orange } },
};
const FONT = "'Hiragino Sans','Noto Sans CJK JP','Yu Gothic','Meiryo',sans-serif";
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100));
const resultColor = (r: string | undefined) => (r === "VICTORY" ? C.win : r === "DEFEAT" ? C.loss : C.draw);

const txt = (x: number, y: number, size: number, fill: string, s: string, extra = "") => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}"${extra}>${esc(s)}</text>`;

export function buildStatsSvg(g: RefGroup, compare: MatchCompare | null): string {
  const v = g.point.values;
  const m = buildCardModel({ values: v, unknownLines: [], unreadable: [], legacy: false });
  const { width: W, height: H } = STATS_SVG;
  const accent = resultColor(v.result);
  const o: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}">`];
  o.push(`<rect x="0" y="0" width="${W}" height="${H}" rx="14" fill="${C.bg}" stroke="${accent}" stroke-width="4"/>`);

  // 上の段: 結果・スコア・エージェント・マップ・スタイル・ランク
  let x = 28;
  if (m.header.result) { o.push(txt(x, 50, 30, accent, m.header.result, ' font-weight="bold"')); x += m.header.result.length * 19 + 24; }
  if (m.header.score) { o.push(txt(x, 50, 30, C.text, m.header.score, ' font-weight="bold"')); x += m.header.score.length * 19 + 28; }
  const sub = [m.header.agent, m.header.map, m.header.mode, m.header.rank].filter((s): s is string => s !== undefined && s !== "").join("  /  ");
  if (sub !== "") o.push(txt(x, 48, 20, C.muted, sub));

  // 中の段: PS・ACS・KDA・K/D(大きく)
  const main: [string, string][] = [];
  if (m.main.ps !== undefined) main.push(["PS", fmt(m.main.ps)]);
  if (m.main.acs !== undefined) main.push(["ACS", fmt(m.main.acs)]);
  if (m.main.kda !== undefined) main.push(["KDA", m.main.kda]);
  if (m.main.kd !== undefined) main.push(["K/D", fmt(m.main.kd)]);
  const tileW = 224;
  main.forEach(([label, value], i) => {
    const tx = 24 + i * (tileW + 12);
    o.push(`<rect x="${tx}" y="72" width="${tileW}" height="84" rx="10" fill="${C.panel}"/>`);
    o.push(txt(tx + 16, 98, 16, C.muted, label));
    o.push(txt(tx + 16, 142, 40, C.text, value, ' font-weight="bold"'));
  });

  // 下の段・左: /R などの項目、ラウンドの攻撃・防衛の勝敗
  let ly = 192;
  for (const item of m.grid) {
    o.push(txt(28, ly, 16, C.muted, item.label));
    o.push(txt(300, ly, 16, C.text, fmt(item.value), ' text-anchor="end" font-weight="bold"'));
    ly += 26;
  }
  if (v.rounds && v.rounds.length > 0) {
    const r = summarizeRounds(v.rounds);
    ly += 14;
    o.push(txt(28, ly, 16, C.muted, "ラウンド"));
    for (const [label, rec, color] of [["攻撃", r.atk, C.loss], ["防衛", r.def, C.blue]] as const) {
      ly += 30;
      const total = rec.w + rec.l;
      o.push(txt(28, ly, 16, C.text, label));
      o.push(`<rect x="76" y="${ly - 14}" width="130" height="14" rx="4" fill="${C.line}"/>`);
      if (total > 0) o.push(`<rect x="76" y="${ly - 14}" width="${Math.round((130 * rec.w) / total)}" height="14" rx="4" fill="${color}"/>`);
      o.push(txt(216, ly, 16, C.text, `${rec.w}勝${rec.l}敗`));
    }
  }

  // 下の段・中: 直近10試合との比較(この試合・直近の平均・差。平均より大きく良い▲・悪い▼)
  if (compare) {
    const cx = 330; // 列: 指標(左揃え)・この試合・10試合平均・差(右揃え。見出しどうしが重ならない幅)
    o.push(txt(cx, 192, 16, C.muted, "指標"));
    o.push(txt(cx + 190, 192, 16, C.muted, "この試合", ' text-anchor="end"'));
    o.push(txt(cx + 280, 192, 16, C.muted, "10試合平均", ' text-anchor="end"'));
    o.push(txt(cx + 360, 192, 16, C.muted, "差", ' text-anchor="end"'));
    let ry = 222;
    for (const r of compare.rows) {
      const tone = r.tone === "good" ? C.good : r.tone === "bad" ? C.bad : C.neutral;
      const mark = r.strong ? (r.tone === "good" ? "▲" : r.tone === "bad" ? "▼" : "") : "";
      o.push(txt(cx, ry, 15, C.text, r.label));
      o.push(txt(cx + 190, ry, 15, C.text, r.value === null ? "-" : fmt(r.value), ' text-anchor="end"'));
      o.push(txt(cx + 280, ry, 15, C.muted, r.dayAvg === null ? "-" : fmt(r.dayAvg), ' text-anchor="end"'));
      o.push(txt(cx + 360, ry, 15, tone, r.diff === null ? "-" : `${r.diff > 0 ? "+" : ""}${fmt(r.diff)}${mark}`, ' text-anchor="end" font-weight="bold"'));
      ry += 30;
    }
    o.push(`<line x1="${cx}" y1="198" x2="${cx + 370}" y2="198" stroke="${C.line}"/>`);

    // 下の段・右: レーダーチャート(固定の色)
    const inner = renderRadarSvg(compare.radar, RADAR_PALETTE).replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
    o.push(`<g transform="translate(706,170) scale(0.78)">${inner}</g>`);
    o.push(`<rect x="716" y="448" width="14" height="14" fill="${C.draw}"/>`, txt(736, 460, 14, C.muted, "直近10試合の平均"));
    o.push(`<rect x="716" y="470" width="14" height="14" fill="${C.orange}"/>`, txt(736, 482, 14, C.muted, "この試合"));
  }
  o.push("</svg>");
  return o.join("\n");
}
