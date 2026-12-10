/** valorant-api.com(非公式の公開 API)のマップのデータの読み取り。画像は Riot の著作物なので、同梱せず実行時に Vault へ保存する。T-0345 */
export interface Callout { name: string; area: string; /** ミニマップ上の位置(0〜1) */ x: number; y: number }
export interface MapInfo {
  name: string;
  uuid: string;
  /** 透明背景のミニマップ */
  icon: string;
  /** 背景の絵(Premier 用があればそれ、なければスタイライズ背景、なければスプラッシュ) */
  background: string | null;
  callouts: Callout[];
}
interface RawCallout { regionName?: string; superRegionName?: string; location?: { x: number; y: number } }
interface RawMap { displayName?: string; uuid?: string; displayIcon?: string | null; stylizedBackgroundImage?: string | null; premierBackgroundImage?: string | null; splash?: string | null; xMultiplier?: number; yMultiplier?: number; xScalarToAdd?: number; yScalarToAdd?: number; callouts?: RawCallout[] | null }

/** ゲーム内座標 → ミニマップ上の位置(x = y×xMultiplier + xScalarToAdd、y = x×yMultiplier + yScalarToAdd)。 */
export function normalizeCallout(c: RawCallout, m: RawMap): Callout {
  const loc = c.location ?? { x: 0, y: 0 };
  return { name: c.regionName ?? "", area: c.superRegionName ?? "", x: loc.y * (m.xMultiplier ?? 0) + (m.xScalarToAdd ?? 0), y: loc.x * (m.yMultiplier ?? 0) + (m.yScalarToAdd ?? 0) };
}
/** API の応答(`{ data: [...] }`)から、ミニマップの画像があるマップを取り出す。壊れた応答は空。 */
export function parseMaps(json: unknown): MapInfo[] {
  const data = (json as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) return [];
  const out: MapInfo[] = [];
  for (const raw of data as RawMap[]) {
    if (!raw || typeof raw.displayName !== "string" || typeof raw.displayIcon !== "string" || raw.displayIcon === "") continue;
    out.push({
      name: raw.displayName,
      uuid: raw.uuid ?? "",
      icon: raw.displayIcon,
      background: raw.premierBackgroundImage || raw.stylizedBackgroundImage || raw.splash || null,
      callouts: (raw.callouts ?? []).map((c) => normalizeCallout(c, raw)).filter((c) => c.name !== ""),
    });
  }
  return out;
}
