/** コールアウト(地点名)の位置を点と名前で描く、骨組みの SVG(背景は透明。Riot の画像は使わず、座標だけから作る)。T-0345 */
import type { MapInfo } from "./mapdata";

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const AREA_COLOR: Record<string, string> = { A: "#e5534b", B: "#3b82f6", Mid: "#e0a030", Mid2: "#e0a030" };
const num = (v: number) => String(Math.round(v * 100) / 100);

export function buildSkeletonSvg(map: MapInfo, size = 1024): string {
  const out: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">`];
  out.push(`<rect x="0.5" y="0.5" width="${size - 1}" height="${size - 1}" fill="none" stroke="#888" stroke-opacity="0.4" stroke-dasharray="8 8"/>`);
  for (const c of map.callouts) {
    const x = c.x * size;
    const y = c.y * size;
    const color = AREA_COLOR[c.area] ?? "#999";
    out.push(`<circle cx="${num(x)}" cy="${num(y)}" r="${num(size * 0.007)}" fill="${color}"/>`);
    out.push(`<text x="${num(x + size * 0.012)}" y="${num(y + size * 0.004)}" font-size="${num(size * 0.017)}" font-family="sans-serif" fill="#ccc" stroke="#111" stroke-width="${num(size * 0.003)}" paint-order="stroke">${esc(c.name)}</text>`);
  }
  out.push("</svg>");
  return out.join("\n");
}
