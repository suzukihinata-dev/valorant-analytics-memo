/** 指標ごとの SVG 折れ線グラフ(REQ-055, 060)。 */
import { allMetrics, metricValue } from "./aggregate";
import { LOWER_IS_BETTER } from "./stats";
import { buildTrendWindows, type TrendWindow } from "./trend-windows";
import { chronological, historicalMetricMarks, matchKey, type MetricMark } from "./performance-history";
import type { ChartModel, MatchPoint, MetricId } from "./types";

/** グラフの余白と高さ(px)。 */
export const CHART_LAYOUT = { height: 200, padL: 40, padR: 12, padT: 12, padB: 24 } as const;

export interface ChartOptions {
  width: number;
  movingAverage: boolean;
  /** 省略は折れ線(T-0213 で追加) */
  kind?: "line" | "bar";
  /** 真のとき、アウトパフォームの点・棒に印を付ける(ダッシュボード。T-0266 で追加) */
  highlight?: boolean;
  windowSize?: number;
  /** 強調の判定に使う全履歴(絞り込む前。なければ表示する試合。T-0469 で追加) */
  history?: MatchPoint[];
}

/** 指標ごとの強調。表示する試合を、全履歴(history。なければ表示する試合)のその試合より前の同じ指標の値で判定する(T-0469)。履歴にない試合は強調しない。 */
function metricMarks(points: MatchPoint[], metric: MetricId, history: MatchPoint[] = points): MetricMark[] {
  const marks = historicalMetricMarks(chronological(history), metric);
  return points.map((p) => marks.get(matchKey(p)) ?? null);
}
/** 指標ごとの、アンダーパフォーム(その試合より前の平均より標準偏差1つ分以上悪い)の判定。 */
function underperformFlags(points: MatchPoint[], metric: MetricId, history?: MatchPoint[]): boolean[] {
  return metricMarks(points, metric, history).map((m) => m === "under");
}
/** 指標ごとの、アウトパフォーム(その試合より前の平均より標準偏差1つ分以上良い。デス数などは小さいほうが良い)の判定。 */
function outperformFlags(points: MatchPoint[], metric: MetricId, history?: MatchPoint[]): boolean[] {
  return metricMarks(points, metric, history).map((m) => m === "out");
}

/** 縦軸の範囲(最小・最大に幅の10%、下端は0未満にしない、全部同じ値なら±1)と3本の目盛り。 */
export function computeAxis(values: number[]): { min: number; max: number; ticks: number[] } {
  if (values.length === 0) return { min: 0, max: 1, ticks: [0, 0.5, 1] };
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  let min: number;
  let max: number;
  if (lo === hi) {
    min = lo - 1;
    max = hi + 1;
  } else {
    const pad = (hi - lo) * 0.1;
    min = lo - pad;
    max = hi + pad;
  }
  min = Math.max(0, min);
  return { min, max, ticks: [min, (min + max) / 2, max] };
}
/** 横軸の目盛りのラベル(`D2-3`)。70px 未満は間引き、最初と最後は必ず表示、360px 未満は出さない。 */
export function xTickLabels(points: MatchPoint[], width: number): (string | null)[] {
  const n = points.length;
  const out: (string | null)[] = points.map(() => null);
  if (n === 0 || width < 360) return out;
  if (n === 1) return [points[0].label];
  const plotW = width - CHART_LAYOUT.padL - CHART_LAYOUT.padR;
  const step = plotW / (n - 1);
  const k = Math.max(1, Math.ceil(70 / step));
  const show: number[] = [];
  for (let i = 0; i < n; i += k) show.push(i);
  const last = n - 1;
  if (show[show.length - 1] !== last) {
    // 最後は必ず出す。直前の目盛りが 70px 未満に近ければ、最初以外のその目盛りを外す。
    if ((last - show[show.length - 1]) * step < 70 && show.length > 1) show.pop();
    show.push(last);
  }
  for (const i of show) out[i] = points[i].label;
  return out;
}
/** 10 以上は小数1桁、10 未満は小数2桁。 */
export function formatTick(v: number): string {
  return Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
}

function tooltipOf(p: MatchPoint): string {
  const v = p.values;
  const parts = [`Day${p.day} ${p.matchNumber}戦目`];
  if (v.agent !== undefined) parts.push(v.agent);
  if (v.result !== undefined) parts.push(v.score_ally !== undefined && v.score_enemy !== undefined ? `${v.result} ${v.score_ally}-${v.score_enemy}` : v.result);
  if (v.ps !== undefined) parts.push(`PS ${v.ps}`);
  return parts.join(" / ");
}

/** 棒グラフの縦軸(0 を必ず含む。値がすべて 0 以上なら下端は 0、負の値があれば最小値の側に伸ばす)。 */
function computeBarAxis(values: number[]): { min: number; max: number; ticks: number[] } {
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  if (lo === hi) return { min: 0, max: 1, ticks: [0, 0.5, 1] };
  const pad = (hi - lo) * 0.1;
  const min = lo < 0 ? lo - pad : 0;
  const max = hi + pad;
  return { min, max, ticks: [min, (min + max) / 2, max] };
}

/** 集計した窓の吹き出し(期間・有効件数・平均・最小・最大・中央値)。 */
function windowTooltip(points: MatchPoint[], i: number, windowSize: number, win: TrendWindow, mean: number): string {
  return `${points[Math.max(0, i - windowSize + 1)].label}〜${points[i].label} / ${win.count}試合 / 平均 ${formatTick(mean)} / 最小 ${formatTick(win.min!)} / 最大 ${formatTick(win.max!)} / 中央値 ${formatTick(win.median!)}`;
}
function buildBarModel(points: MatchPoint[], metric: MetricId, width: number, highlight = false, windowSize?: number, history?: MatchPoint[]): ChartModel {
  const { height, padL, padR, padT, padB } = CHART_LAYOUT;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const n = points.length;
  const windows = windowSize === undefined ? null : buildTrendWindows(points, metric, windowSize);
  const vals = windows ? windows.map((w) => w.mean) : points.map((p) => metricValue(p, metric));
  const present = vals.filter((v): v is number => v !== null);
  const axis = computeBarAxis(windows ? windows.flatMap((w) => w.min === null || w.max === null ? [] : [w.min, w.max]) : present);
  const xAt = (i: number) => (n <= 1 ? padL + plotW / 2 : padL + (i * plotW) / (n - 1));
  const reverse = LOWER_IS_BETTER.includes(metric);
  const yAt = (v: number) => padT + plotH * (reverse ? (v - axis.min) / (axis.max - axis.min) : 1 - (v - axis.min) / (axis.max - axis.min));
  const barW = Math.max(4, Math.min(28, (plotW / Math.max(n, 1)) * 0.6));
  const y0 = yAt(reverse ? axis.max : 0);
  const flags = highlight && !windows ? outperformFlags(points, metric, history) : null;
  const bars: ChartModel["bars"] = [];
  points.forEach((p, i) => {
    const v = vals[i];
    if (v === null) return;
    const y = yAt(v);
    const win = windows?.[i];
    const tooltip = win && win.min !== null ? windowTooltip(points, i, windowSize!, win, v) : tooltipOf(p);
    bars.push({ x: xAt(i) - barW / 2, y: Math.min(y, y0), width: barW, height: Math.abs(y0 - y), ...(windows ? {} : { result: p.values.result }), label: p.label, tooltip, path: p.path, matchNumber: p.matchNumber, ...(flags ? { outperform: flags[i] } : {}), ...(win && win.min !== null && win.max !== null && win.median !== null ? { range: { minY: yAt(win.min), maxY: yAt(win.max), medianY: yAt(win.median) } } : {}) });
  });
  const avg = present.length > 0 ? present.reduce((a, b) => a + b, 0) / present.length : null;
  return {
    width, height, kind: "bar", bars, segments: [], dots: [],
    yAxis: { min: axis.min, max: axis.max, ticks: axis.ticks.map((t) => ({ y: yAt(t), label: formatTick(t) })) },
    xTicks: xTickLabels(points, width).flatMap((label, i) => (label === null ? [] : [{ x: xAt(i), label }])),
    average: avg === null ? null : { y: yAt(avg), label: `平均 ${formatTick(avg)}` },
    movingAverage: null,
    empty: present.length === 0,
  };
}

export function buildChartModel(points: MatchPoint[], metric: MetricId, options: ChartOptions): ChartModel {
  const { width } = options;
  if (options.kind === "bar") return buildBarModel(points, metric, width, options.highlight, options.windowSize, options.history);
  const { height, padL, padR, padT, padB } = CHART_LAYOUT;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const n = points.length;
  // 均す(windowSize あり)ときは、各試合を終点とする直近 windowSize 試合の平均を点にする(T-0480)
  const windows = options.windowSize === undefined ? null : buildTrendWindows(points, metric, options.windowSize);
  const vals = windows ? windows.map((w) => w.mean) : points.map((p) => metricValue(p, metric));
  const present = vals.filter((v): v is number => v !== null);
  const axis = computeAxis(windows ? windows.flatMap((w) => (w.min === null || w.max === null ? [] : [w.min, w.max])) : present);
  const xAt = (i: number) => (n <= 1 ? padL + plotW / 2 : padL + (i * plotW) / (n - 1));
  const reverse = LOWER_IS_BETTER.includes(metric);
  const yAt = (v: number) => padT + plotH * (reverse ? (v - axis.min) / (axis.max - axis.min) : 1 - (v - axis.min) / (axis.max - axis.min));

  const flags = options.highlight ? outperformFlags(points, metric, options.history) : null;
  const uflags = options.highlight ? underperformFlags(points, metric, options.history) : null;
  const dots: ChartModel["dots"] = [];
  const segments: ChartModel["segments"] = [];
  let run: { x: number; y: number }[] = [];
  const band: NonNullable<ChartModel["band"]> = [];
  let bandRun: NonNullable<ChartModel["band"]>[number] = [];
  points.forEach((p, i) => {
    const v = vals[i];
    if (v === null) {
      if (run.length > 0) segments.push(run);
      run = [];
      if (bandRun.length > 0) band.push(bandRun);
      bandRun = [];
      return;
    }
    const x = xAt(i);
    const y = yAt(v);
    run.push({ x, y });
    const win = windows?.[i];
    if (win) {
      bandRun.push({ x, minY: yAt(win.min!), maxY: yAt(win.max!) });
      dots.push({ x, y, label: p.label, tooltip: windowTooltip(points, i, options.windowSize!, win, v), path: p.path, matchNumber: p.matchNumber, medianY: yAt(win.median!) });
      return;
    }
    dots.push({ x, y, result: p.values.result, label: p.label, tooltip: tooltipOf(p), path: p.path, matchNumber: p.matchNumber, ...(flags ? { outperform: flags[i] } : {}), ...(uflags ? { underperform: uflags[i] } : {}) });
  });
  if (run.length > 0) segments.push(run);
  if (bandRun.length > 0) band.push(bandRun);

  const avg = present.length > 0 ? present.reduce((a, b) => a + b, 0) / present.length : null;
  let movingAverage: ChartModel["movingAverage"] = null;
  if (options.movingAverage && !windows && n >= 5) {
    movingAverage = [];
    for (let i = 4; i < n; i++) {
      const win = vals.slice(i - 4, i + 1).filter((v): v is number => v !== null);
      if (win.length > 0) movingAverage.push({ x: xAt(i), y: yAt(win.reduce((a, b) => a + b, 0) / win.length) });
    }
  }
  return {
    width, height, kind: "line", bars: [], segments, dots,
    yAxis: { min: axis.min, max: axis.max, ticks: axis.ticks.map((t) => ({ y: yAt(t), label: formatTick(t) })) },
    xTicks: xTickLabels(points, width).flatMap((label, i) => (label === null ? [] : [{ x: xAt(i), label }])),
    average: avg === null ? null : { y: yAt(avg), label: `平均 ${formatTick(avg)}` },
    movingAverage,
    ...(windows ? { band } : {}),
    empty: present.length === 0,
  };
}
/** ChartModel を SVG 文字列にする(ライブラリなし、色は Obsidian の CSS 変数)。 */
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (v: number) => String(Math.round(v * 100) / 100);

export function renderChartSvg(model: ChartModel): string {
  const { width, height } = model;
  const { padL, padR } = CHART_LAYOUT;
  const out: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" class="mm-chart" role="img">`];
  for (const t of model.yAxis.ticks) {
    out.push(`<line class="mm-grid" x1="${padL}" x2="${width - padR}" y1="${num(t.y)}" y2="${num(t.y)}" stroke="var(--background-modifier-border)"/>`);
    out.push(`<text class="mm-ytick" x="${padL - 4}" y="${num(t.y + 4)}" text-anchor="end" fill="var(--text-muted)" font-size="10">${esc(t.label)}</text>`);
  }
  for (const t of model.xTicks) {
    out.push(`<text class="mm-xtick" x="${num(t.x)}" y="${height - 6}" text-anchor="middle" fill="var(--text-muted)" font-size="10">${esc(t.label)}</text>`);
  }
  if (model.empty) {
    out.push(`<text class="mm-empty" x="${width / 2}" y="${height / 2}" text-anchor="middle" fill="var(--text-muted)">記録なし</text>`);
  } else {
    if (model.average) {
      out.push(`<line class="mm-avg" x1="${padL}" x2="${width - padR}" y1="${num(model.average.y)}" y2="${num(model.average.y)}" stroke="var(--text-faint)" stroke-dasharray="4 4"/>`);
      out.push(`<text class="mm-avg-label" x="${width - padR}" y="${num(Math.max(12, model.average.y - 4))}" text-anchor="end" fill="var(--text-muted)" font-size="10">${esc(model.average.label)}</text>`);
    }
    for (const b of model.bars) {
      const kind = b.result === "VICTORY" ? "win" : b.result === "DEFEAT" ? "loss" : "draw";
      const color = kind === "win" ? "var(--color-green)" : kind === "loss" ? "var(--color-red)" : "var(--text-muted)";
      const outline = b.outperform ? ' stroke="var(--text-normal)" stroke-width="2"' : "";
      // 集計棒は高さ0もありうるので、描画域の高さの透明な当たり判定を下に敷く(終点の試合へ移動できるように)
      if (b.range) out.push(`<rect class="mm-bar-hit" x="${num(b.x)}" y="${num(CHART_LAYOUT.padT)}" width="${num(b.width)}" height="${num(height - CHART_LAYOUT.padT - CHART_LAYOUT.padB)}" fill="transparent" pointer-events="all" data-path="${esc(b.path)}" data-match="${b.matchNumber}"><title>${esc(b.tooltip)}</title></rect>`);
      out.push(`<rect class="mm-bar mm-bar-${kind}${b.outperform ? " mm-bar-out" : ""}" x="${num(b.x)}" y="${num(b.y)}" width="${num(b.width)}" height="${num(b.height)}" fill="${color}"${outline} data-path="${esc(b.path)}" data-match="${b.matchNumber}"><title>${esc(b.tooltip)}</title></rect>`);
      if (b.range) {
        const cx = b.x + b.width / 2;
        out.push(`<line class="mm-window-range" x1="${num(cx)}" x2="${num(cx)}" y1="${num(b.range.minY)}" y2="${num(b.range.maxY)}" stroke="var(--text-normal)" pointer-events="none"/>`);
        out.push(`<line class="mm-window-median" x1="${num(cx - 5)}" x2="${num(cx + 5)}" y1="${num(b.range.medianY)}" y2="${num(b.range.medianY)}" stroke="var(--text-normal)" stroke-width="2" pointer-events="none"/>`);
      }
    }
    // 均した折れ線の帯(最小〜最大)は線の背後に描く(T-0480)
    for (const seg of model.band ?? []) {
      const pts = [...seg.map((b) => `${num(b.x)},${num(b.maxY)}`), ...[...seg].reverse().map((b) => `${num(b.x)},${num(b.minY)}`)];
      out.push(`<polygon class="mm-window-band" points="${pts.join(" ")}" fill="var(--text-faint)" fill-opacity="0.25" stroke="none" pointer-events="none"/>`);
    }
    for (const seg of model.segments) {
      if (seg.length >= 2) out.push(`<polyline class="mm-line" fill="none" stroke="var(--text-accent)" stroke-width="1.5" points="${seg.map((p) => `${num(p.x)},${num(p.y)}`).join(" ")}"/>`);
    }
    if (model.movingAverage && model.movingAverage.length >= 2) {
      out.push(`<polyline class="mm-ma" fill="none" stroke="var(--text-muted)" stroke-width="1" points="${model.movingAverage.map((p) => `${num(p.x)},${num(p.y)}`).join(" ")}"/>`);
    }
    for (const d of model.dots) {
      const kind = d.result === "VICTORY" ? "win" : d.result === "DEFEAT" ? "loss" : "draw";
      const color = kind === "win" ? "var(--color-green)" : kind === "loss" ? "var(--color-red)" : "var(--text-muted)";
      const paint = kind === "draw" ? `fill="none" stroke="${color}" stroke-width="2"` : `fill="${color}" stroke="${color}"`;
      if (d.outperform) out.push(`<circle class="mm-dot-ring" cx="${num(d.x)}" cy="${num(d.y)}" r="13" fill="none" stroke="${color}" stroke-width="2" data-path="${esc(d.path)}" data-match="${d.matchNumber}"/>`);
      if (d.underperform) {
        // アンダーパフォームは逆三角(上の辺が水平で、頂点が下)
        out.push(`<polygon class="mm-tri mm-tri-under" points="${num(d.x - 7)},${num(d.y - 6)} ${num(d.x + 7)},${num(d.y - 6)} ${num(d.x)},${num(d.y + 7)}" ${paint} data-path="${esc(d.path)}" data-match="${d.matchNumber}"><title>${esc(d.tooltip)}</title></polygon>`);
        continue;
      }
      out.push(`<circle class="mm-dot mm-dot-${kind}${d.outperform ? " mm-dot-out" : ""}" cx="${num(d.x)}" cy="${num(d.y)}" r="${d.outperform ? 8 : 5}" ${paint} data-path="${esc(d.path)}" data-match="${d.matchNumber}"><title>${esc(d.tooltip)}</title></circle>`);
      if (d.medianY !== undefined) out.push(`<line class="mm-window-median" x1="${num(d.x - 5)}" x2="${num(d.x + 5)}" y1="${num(d.medianY)}" y2="${num(d.medianY)}" stroke="var(--text-normal)" stroke-width="2" pointer-events="none"/>`);
    }
  }
  out.push("</svg>");
  return out.join("\n");
}

/** 重ね合わせの棒(試合ごとに、特徴量の数だけ。各特徴量は期間内の最大値を100%にする)。T-0243 */
export interface OverlayBar {
  x: number; y: number; width: number; height: number; metric: MetricId; label: string; value: number; tooltip: string; path: string; matchNumber: number; color: string;
  /** 試合の並びの番号と、グループの中心の x(折れ線で点を打つ位置。T-0266 で追加)。 */
  index: number; cx: number;
  /** アウトパフォーム(highlight 指定のときだけ)。 */
  outperform?: boolean;
  /** アンダーパフォーム(折れ線で逆三角に描く)。 */
  underperform?: boolean;
  range?: { minY: number; maxY: number; medianY: number };
}
export interface OverlayModel {
  width: number;
  height: number;
  /** 棒か折れ線か(T-0266 で追加)。bars は両方で使い、折れ線では (cx, y) に点を打つ。 */
  kind: "bar" | "line";
  bars: OverlayBar[];
  series: { id: MetricId; label: string; color: string }[];
  yAxis: { ticks: { y: number; label: string }[] };
  xTicks: { x: number; label: string }[];
  empty: boolean;
}
const OVERLAY_COLORS = ["var(--color-blue)", "var(--color-orange)", "var(--color-green)", "var(--color-purple)", "var(--color-red)", "var(--color-cyan)", "var(--color-yellow)", "var(--color-pink)"];

/** 重ね合わせの棒グラフのモデル。各特徴量は、期間内の自分の最大値を100%にする。 */
export function buildOverlayModel(points: MatchPoint[], metrics: MetricId[], options: { width: number; kind?: "bar" | "line"; highlight?: boolean; windowSize?: number; history?: MatchPoint[] }, custom: string[] = []): OverlayModel {
  const { width } = options;
  const flags = options.highlight && options.windowSize === undefined ? metrics.map((id) => outperformFlags(points, id, options.history)) : null;
  const uflags = options.highlight && options.windowSize === undefined ? metrics.map((id) => underperformFlags(points, id, options.history)) : null;
  const { height, padL, padR, padT, padB } = CHART_LAYOUT;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const defs = allMetrics(custom);
  const series = metrics.map((id, i) => ({ id, label: defs.find((m) => m.id === id)?.label ?? id, color: OVERLAY_COLORS[i % OVERLAY_COLORS.length] }));
  const n = points.length;
  const maxOf = metrics.map((id) => Math.max(0, ...points.map((p) => metricValue(p, id) ?? 0)));
  const windows = options.windowSize === undefined ? null : metrics.map((id) => buildTrendWindows(points, id, options.windowSize!));
  const bounds = windows?.map((ws) => {
    const values = ws.flatMap((w) => w.min === null || w.max === null ? [] : [w.min, w.max]);
    return values.length ? { min: Math.min(...values), max: Math.max(...values) } : null;
  });
  const slot = n <= 1 ? plotW : plotW / n;
  const groupW = Math.max(6, Math.min(60, slot * 0.8));
  const barW = Math.max(2, groupW / Math.max(metrics.length, 1));
  const bars: OverlayBar[] = [];
  points.forEach((p, i) => {
    const cx = n <= 1 ? padL + plotW / 2 : padL + slot * (i + 0.5);
    const left = cx - (barW * metrics.length) / 2;
    metrics.forEach((id, j) => {
      const win = windows?.[j][i];
      const v = win ? win.mean : metricValue(p, id);
      if (v === null || (!windows && maxOf[j] <= 0)) return;
      const bound = bounds?.[j];
      const fraction = (value: number) => {
        if (!bound) {
          const f = Math.max(0, value) / maxOf[j];
          return LOWER_IS_BETTER.includes(id) ? 1 - f : f;
        }
        const f = bound.max === bound.min ? 0.5 : (value - bound.min) / (bound.max - bound.min);
        return LOWER_IS_BETTER.includes(id) ? 1 - f : f;
      };
      const at = (value: number) => padT + plotH * (1 - fraction(value));
      const h = fraction(v) * plotH;
      const tooltip = win && win.min !== null && win.max !== null && win.median !== null ? `${points[Math.max(0, i - options.windowSize! + 1)].label}〜${p.label} / ${series[j].label} / ${win.count}試合 / 平均 ${formatTick(v)} / 最小 ${formatTick(win.min)} / 最大 ${formatTick(win.max)} / 中央値 ${formatTick(win.median)}` : `${p.label} / ${series[j].label} ${Math.round(v * 100) / 100}`;
      bars.push({ x: left + barW * j, y: padT + plotH - h, width: barW, height: h, metric: id, label: p.label, value: v, tooltip, path: p.path, matchNumber: p.matchNumber, color: series[j].color, index: i, cx, ...(flags ? { outperform: flags[j][i] } : {}), ...(uflags ? { underperform: uflags[j][i] } : {}), ...(win && win.min !== null && win.max !== null && win.median !== null ? { range: { minY: at(win.min), maxY: at(win.max), medianY: at(win.median) } } : {}) });
    });
  });
  const yAt = (f: number) => padT + plotH * (1 - f);
  return {
    width, height, kind: options.kind ?? "bar", bars, series,
    yAxis: { ticks: [0, 0.5, 1].map((f) => ({ y: yAt(f), label: `${f * 100}%` })) },
    xTicks: xTickLabels(points, width).flatMap((label, i) => (label === null ? [] : [{ x: n <= 1 ? padL + plotW / 2 : padL + slot * (i + 0.5), label }])),
    empty: bars.length === 0,
  };
}
/** OverlayModel を SVG 文字列にする(`rect.mm-overlay-bar`、`data-metric`・`data-path`・`data-match`、`<title>` に吹き出し)。 */
export function renderOverlaySvg(model: OverlayModel): string {
  const { width, height } = model;
  const { padL, padR } = CHART_LAYOUT;
  const out: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" class="mm-chart mm-overlay-chart" role="img">`];
  for (const t of model.yAxis.ticks) {
    out.push(`<line class="mm-grid" x1="${padL}" x2="${width - padR}" y1="${num(t.y)}" y2="${num(t.y)}" stroke="var(--background-modifier-border)"/>`);
    out.push(`<text class="mm-ytick" x="${padL - 4}" y="${num(t.y + 4)}" text-anchor="end" fill="var(--text-muted)" font-size="10">${esc(t.label)}</text>`);
  }
  for (const t of model.xTicks) out.push(`<text class="mm-xtick" x="${num(t.x)}" y="${height - 6}" text-anchor="middle" fill="var(--text-muted)" font-size="10">${esc(t.label)}</text>`);
  if (model.empty) {
    out.push(`<text class="mm-empty" x="${width / 2}" y="${height / 2}" text-anchor="middle" fill="var(--text-muted)">記録なし</text>`);
  } else {
    if (model.kind === "line") {
      // 均した折れ線の帯(指標ごとの最小〜最大)を線の背後に描く。値のない試合で切る(T-0480)
      for (const s of model.series) {
        const mine = model.bars.filter((b) => b.metric === s.id && b.range);
        let run: OverlayBar[] = [];
        const flushBand = () => {
          if (run.length > 0) {
            const pts = [...run.map((b) => `${num(b.cx)},${num(b.range!.maxY)}`), ...[...run].reverse().map((b) => `${num(b.cx)},${num(b.range!.minY)}`)];
            out.push(`<polygon class="mm-window-band" data-metric="${esc(s.id)}" points="${pts.join(" ")}" fill="${s.color}" fill-opacity="0.15" stroke="none" pointer-events="none"/>`);
          }
          run = [];
        };
        for (const b of mine) {
          if (run.length > 0 && b.index !== run[run.length - 1].index + 1) flushBand();
          run.push(b);
        }
        flushBand();
      }
      for (const s of model.series) {
        const mine = model.bars.filter((b) => b.metric === s.id);
        let run: OverlayBar[] = [];
        const flush = () => {
          if (run.length >= 2) out.push(`<polyline class="mm-overlay-line" data-metric="${esc(s.id)}" fill="none" stroke="${s.color}" stroke-width="1.5" points="${run.map((b) => `${num(b.cx)},${num(b.y)}`).join(" ")}"/>`);
          run = [];
        };
        for (const b of mine) {
          if (run.length > 0 && b.index !== run[run.length - 1].index + 1) flush(); // 値のない試合で線を切る
          run.push(b);
        }
        flush();
      }
      for (const s of model.series) {
        // 線にカーソルを載せやすいよう、太い透明の線を重ねる(ホバーで関連の強い特徴量を濃くする。REQ-119)
        const mine = model.bars.filter((b) => b.metric === s.id);
        if (mine.length >= 2) out.push(`<polyline class="mm-overlay-hit" data-metric="${esc(s.id)}" fill="none" stroke="rgba(0,0,0,0)" stroke-width="12" pointer-events="stroke" points="${mine.map((b) => `${num(b.cx)},${num(b.y)}`).join(" ")}"/>`);
      }
      for (const b of model.bars) {
        if (b.outperform) out.push(`<circle class="mm-overlay-dot-ring" cx="${num(b.cx)}" cy="${num(b.y)}" r="11" fill="none" stroke="${b.color}" stroke-width="2" data-metric="${esc(b.metric)}" data-path="${esc(b.path)}" data-match="${b.matchNumber}"/>`);
        if (b.underperform) {
          out.push(`<polygon class="mm-overlay-tri mm-overlay-tri-under" points="${num(b.cx - 6)},${num(b.y - 5)} ${num(b.cx + 6)},${num(b.y - 5)} ${num(b.cx)},${num(b.y + 6)}" fill="${b.color}" data-metric="${esc(b.metric)}" data-path="${esc(b.path)}" data-match="${b.matchNumber}"><title>${esc(b.tooltip)}</title></polygon>`);
          continue;
        }
        out.push(`<circle class="mm-overlay-dot${b.outperform ? " mm-overlay-dot-out" : ""}" cx="${num(b.cx)}" cy="${num(b.y)}" r="${b.outperform ? 7 : 4}" fill="${b.color}" data-metric="${esc(b.metric)}" data-path="${esc(b.path)}" data-match="${b.matchNumber}"><title>${esc(b.tooltip)}</title></circle>`);
        if (b.range) out.push(`<line class="mm-window-median" data-metric="${esc(b.metric)}" x1="${num(b.cx - 4)}" x2="${num(b.cx + 4)}" y1="${num(b.range.medianY)}" y2="${num(b.range.medianY)}" stroke="var(--text-normal)" stroke-width="2" pointer-events="none"/>`);
      }
    } else for (const b of model.bars) {
      // 集計棒は高さ0%もありうるので、描画域の高さの透明な当たり判定を下に敷く(終点の試合へ移動できるように)
      if (b.range) out.push(`<rect class="mm-overlay-hit mm-overlay-bar-hit" x="${num(b.x)}" y="${num(CHART_LAYOUT.padT)}" width="${num(b.width)}" height="${num(height - CHART_LAYOUT.padT - CHART_LAYOUT.padB)}" fill="transparent" pointer-events="all" data-metric="${esc(b.metric)}" data-path="${esc(b.path)}" data-match="${b.matchNumber}"><title>${esc(b.tooltip)}</title></rect>`);
      out.push(`<rect class="mm-overlay-bar${b.outperform ? " mm-overlay-bar-out" : ""}"${b.outperform ? ' stroke="var(--text-normal)" stroke-width="2"' : ""} x="${num(b.x)}" y="${num(b.y)}" width="${num(b.width)}" height="${num(b.height)}" fill="${b.color}" data-metric="${esc(b.metric)}" data-path="${esc(b.path)}" data-match="${b.matchNumber}"><title>${esc(b.tooltip)}</title></rect>`);
      if (b.range) {
        const x = b.x + b.width / 2;
        out.push(`<line class="mm-window-range" x1="${num(x)}" x2="${num(x)}" y1="${num(b.range.minY)}" y2="${num(b.range.maxY)}" stroke="var(--text-normal)" pointer-events="none"/>`);
        out.push(`<line class="mm-window-median" x1="${num(x - 4)}" x2="${num(x + 4)}" y1="${num(b.range.medianY)}" y2="${num(b.range.medianY)}" stroke="var(--text-normal)" stroke-width="2" pointer-events="none"/>`);
      }
    }
  }
  out.push('<g class="mm-overlay-legend">');
  model.series.forEach((s, i) => {
    const x = padL + i * 110;
    out.push(`<rect x="${x}" y="2" width="10" height="10" fill="${s.color}"/>`);
    out.push(`<text x="${x + 14}" y="11" fill="var(--text-muted)" font-size="10">${esc(s.label)}</text>`);
  });
  out.push("</g>");
  out.push("</svg>");
  return out.join("\n");
}
