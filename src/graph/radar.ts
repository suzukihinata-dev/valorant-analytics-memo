/** レーダーチャート(REQ-062)。基本設計: docs/design/basic/view-graph.md */
import { allMetrics, metricValue } from "./aggregate";
import type { MatchPoint, RadarSettings } from "./types";

export interface RadarAxis { id: string; label: string; /** 絞り込み後の試合での最大値(100% の値)。値がなければ 0。 */ max: number }
export interface RadarSeries {
  key: "all" | "recent" | "match";
  label: string;
  /** 軸ごとの 0〜1(値のない軸は 0)。 */
  values: number[];
}
export interface RadarModel {
  /** 描画の一辺(正方形)。 */
  size: number;
  axes: RadarAxis[];
  series: RadarSeries[];
}

const SIZE = 320;

/** 初期の設定(PS・K/D・ダメージ/R・アビリティ/R・トレード/R・アシスト/R、直近5試合、選んだ試合なし)。 */
export function defaultRadar(): RadarSettings {
  return { metrics: ["ps", "kd", "dmg_r", "ability_r", "trade_r", "assist_r"], recent: 5, match: null };
}

const mean = (xs: number[]): number | null => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length);

/** 軸ごとに最大値を 100% にそろえ、全体の平均・直近N試合の平均・選んだ試合の系列を作る。 */
export function buildRadarModel(points: MatchPoint[], settings: RadarSettings, custom: string[] = []): RadarModel {
  const defs = allMetrics(custom);
  const axes: RadarAxis[] = settings.metrics.map((id) => {
    const vals = points.map((p) => metricValue(p, id)).filter((v): v is number => v !== null);
    const max = vals.length === 0 ? 0 : Math.max(...vals);
    return { id, label: defs.find((m) => m.id === id)?.label ?? id, max: max > 0 ? max : 0 };
  });
  const norm = (v: number | null, max: number) => (v === null || max <= 0 ? 0 : Math.min(1, Math.max(0, v / max)));
  const avgSeries = (ps: MatchPoint[]) => axes.map((a) => norm(mean(ps.map((p) => metricValue(p, a.id)).filter((v): v is number => v !== null)), a.max));
  const n = Math.max(1, Math.floor(Number(settings.recent)) || 1);
  const series: RadarSeries[] = [
    { key: "all", label: "全体の平均", values: avgSeries(points) },
    { key: "recent", label: `直近${n}試合の平均`, values: avgSeries(points.slice(-n)) },
  ];
  const chosen = settings.match === null ? undefined : points.find((p) => `${p.path}#${p.matchNumber}` === settings.match);
  if (chosen) series.push({ key: "match", label: `選んだ試合(${chosen.label})`, values: axes.map((a) => norm(metricValue(chosen, a.id), a.max)) });
  return { size: SIZE, axes, series };
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (v: number) => String(Math.round(v * 100) / 100);
const frac = (v: number) => String(Number(v.toFixed(4)));
const SERIES_PAINT: Record<RadarSeries["key"], { stroke: string; fill: string }> = {
  all: { stroke: "var(--text-muted)", fill: "var(--text-muted)" },
  recent: { stroke: "var(--text-accent)", fill: "var(--text-accent)" },
  match: { stroke: "var(--color-orange)", fill: "var(--color-orange)" },
};

/** レーダーの色。CSS 変数が使えない場所(画像として読み込まれる SVG)では、固定の色を渡す(T-0454)。 */
export interface RadarPalette { grid: string; axis: string; label: string; series: Record<RadarSeries["key"], { stroke: string; fill: string }> }
const CSS_PALETTE: RadarPalette = { grid: "var(--background-modifier-border)", axis: "var(--background-modifier-border)", label: "var(--text-muted)", series: SERIES_PAINT };

/** RadarModel を SVG 文字列にする(ライブラリなし、色は既定で Obsidian の CSS 変数。palette があればその色)。 */
export function renderRadarSvg(model: RadarModel, palette: RadarPalette = CSS_PALETTE): string {
  const { size, axes, series } = model;
  const c = size / 2;
  const R = size * 0.32;
  const n = axes.length;
  const angle = (i: number) => -Math.PI / 2 + (2 * Math.PI * i) / Math.max(n, 1);
  const at = (i: number, r: number) => `${num(c + r * Math.cos(angle(i)))},${num(c + r * Math.sin(angle(i)))}`;
  const out: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" class="mm-radar-svg" role="img">`];
  for (const f of [0.25, 0.5, 0.75, 1]) {
    out.push(`<polygon class="mm-radar-grid" fill="none" stroke="${palette.grid}" points="${axes.map((_, i) => at(i, R * f)).join(" ")}"/>`);
  }
  axes.forEach((_, i) => out.push(`<line class="mm-radar-axis-line" x1="${c}" y1="${c}" x2="${num(c + R * Math.cos(angle(i)))}" y2="${num(c + R * Math.sin(angle(i)))}" stroke="${palette.axis}"/>`));
  axes.forEach((a, i) => {
    const cos = Math.cos(angle(i));
    const anchor = Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end";
    out.push(`<text class="mm-radar-label" x="${num(c + (R + 12) * cos)}" y="${num(c + (R + 12) * Math.sin(angle(i)) + 4)}" text-anchor="${anchor}" fill="${palette.label}" font-size="11">${esc(a.label)}</text>`);
  });
  for (const s of series) {
    const paint = palette.series[s.key];
    out.push(`<polygon class="mm-radar-${s.key}" fill="${paint.fill}" fill-opacity="0.15" stroke="${paint.stroke}" stroke-width="2" data-values="${s.values.map(frac).join(",")}" points="${s.values.map((v, i) => at(i, R * v)).join(" ")}"><title>${esc(s.label)}</title></polygon>`);
  }
  out.push("</svg>");
  return out.join("\n");
}
