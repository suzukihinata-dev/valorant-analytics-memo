/** ステージのキャンバスとベストプラクティスのノートの用意(Vault とネットワークは StageEnv 越し)。T-0345 */
import { buildExcalidrawMd, buildMapScene, isManagedScene, mergeAutoElements, parseExcalidrawMd, STAGE_FORMAT, stageFormatOf } from "../canvas/excalidraw";
import { buildMapCanvas, mergeAutoNodes, type CanvasData } from "../canvas/builder";
import { parseMaps } from "../canvas/mapdata";
import { memoKey } from "../canvas/card-text";
import { buildStatsSvg } from "../canvas/stats-svg";
import { buildMatchCompare, recentMatches } from "../view/card";
import { describeMissingReferences, groupReferences, selectReferences, type RefEntry } from "../canvas/reference";
import { getMatchReflections } from "../core/note";
import { buildSkeletonSvg } from "../canvas/skeleton";
import type { MatchPoint } from "../graph/types";
import type { PluginSettings } from "../settings/settings";

export interface StageEnv {
  fetchJson(url: string): Promise<unknown>;
  fetchBinary(url: string): Promise<ArrayBuffer>;
  /** 背景の絵の上にミニマップを重ねた PNG を作る(ブラウザの canvas。rotate=true なら 180 度回す。なければ攻撃用はミニマップだけを使い、防衛用は作らない) */
  composeImage?(background: ArrayBuffer | null, icon: ArrayBuffer, rotate?: boolean): Promise<ArrayBuffer>;
  exists(path: string): Promise<boolean>;
  readText(path: string): Promise<string>;
  writeText(path: string, content: string): Promise<void>;
  writeBinary(path: string, data: ArrayBuffer): Promise<void>;
  ensureFolder(path: string): Promise<void>;
  /** フォルダの下のファイルのパス一覧(古い形式の描画を、起動時に自動で更新するために使う。なければ自動更新はしない。T-0417 で追加) */
  listFiles?(folder: string): Promise<string[]>;
}
export { mapImageEmbed } from "../core/note";
export const MAPS_API = "https://valorant-api.com/v1/maps?language=ja-JP";

const dir = (f: string) => (f === "" || f.endsWith("/") ? f : `${f}/`);
export function stagePaths(s: PluginSettings, map: string) {
  const c = dir(s.canvasFolder);
  return { canvas: `${c}${map}.canvas`, excalidraw: `${c}${map}.excalidraw.md`, spots: `${c}${map}/定点.md`, tactics: `${c}${map}/基本戦術.md`, pngAtk: `${c}画像/${map}-攻撃.png`, pngDef: `${c}画像/${map}-防衛.png`, svg: `${c}画像/${map}-骨組み.svg`, statsSvg: (p: { day: number; matchNumber: number }) => `${c}画像/参考/${map}-Day${p.day}-${p.matchNumber}戦目.svg` };
}
export function bestPracticePaths(s: PluginSettings, map: string, agent: string) {
  const b = dir(s.bestPracticeFolder);
  const st = stagePaths(s, map);
  return { common: `${b}共通.md`, pick: `${b}ピック/${agent}.md`, stageTactics: st.tactics, stageSpots: st.spots };
}
/** 試合中に見るベストプラクティスの項目(共通・ステージ・ピック)。マップ・エージェントが未選択なら、その項目は出さない。 */
export function bestPracticeEntries(s: PluginSettings, map: string | undefined, agent: string | undefined): { title: string; path: string; kind: "common" | "stage" | "pick" }[] {
  const out: { title: string; path: string; kind: "common" | "stage" | "pick" }[] = [{ title: "共通", path: bestPracticePaths(s, "", "").common, kind: "common" }];
  if (map) {
    const p = stagePaths(s, map);
    out.push({ title: `ステージ: ${map} の基本戦術`, path: p.tactics, kind: "stage" }, { title: `ステージ: ${map} の定点`, path: p.spots, kind: "stage" });
  }
  if (agent) out.push({ title: `ピック: ${agent}`, path: bestPracticePaths(s, "", agent).pick, kind: "pick" });
  return out;
}

const spotsTemplate = (map: string) => `# ${map} の定点\n\n見つけた定点(立ち位置・スモーク・ラインナップなど)をメモします。\n\n## 攻撃\n- \n\n## 防衛\n- \n`;
const tacticsTemplate = (map: string) => `# ${map} の基本戦術\n\nこのマップでの基本の動きや、守りの配置・攻めの入り方をメモします。\n\n## 攻撃\n- \n\n## 防衛\n- \n`;
const commonTemplate = () => "# 共通のベストプラクティス\n\nマップやエージェントによらず、いつも意識したいことをメモします。\n\n- \n";
const pickTemplate = (agent: string) => `# ${agent} のベストプラクティス\n\nこのエージェントを選んだときに意識したいことをメモします。\n\n- \n`;

async function ensureText(env: StageEnv, path: string, content: string): Promise<boolean> {
  if (await env.exists(path)) return false;
  const i = path.lastIndexOf("/");
  if (i > 0) await env.ensureFolder(path.slice(0, i));
  await env.writeText(path, content);
  return true;
}
/** ベストプラクティスのノート(共通・ステージ・ピック)の雛形を、なければ作る。 */
export async function ensureBestPracticeNotes(env: StageEnv, s: PluginSettings, map: string | undefined, agent: string | undefined): Promise<void> {
  await ensureText(env, bestPracticePaths(s, "", "").common, commonTemplate());
  if (map) {
    const p = stagePaths(s, map);
    await ensureText(env, p.tactics, tacticsTemplate(map));
    await ensureText(env, p.spots, spotsTemplate(map));
  }
  if (agent) await ensureText(env, bestPracticePaths(s, "", agent).pick, pickTemplate(agent));
}

/** マップの画像(攻撃用・防衛用の PNG と骨組みの SVG)を、なければ公開 API から Vault に保存する。失敗しても投げず、warnings に理由を入れる。 */
async function ensureMapImages(env: StageEnv, s: PluginSettings, map: string, warnings: string[], withDefense = true): Promise<void> {
  const p = stagePaths(s, map);
  const needAtk = !(await env.exists(p.pngAtk));
  const needDef = withDefense && !(await env.exists(p.pngDef)); // 試合の記録(ノートの埋め込み)は攻撃用だけでよい
  const needSvg = !(await env.exists(p.svg));
  if (!needAtk && !needDef && !needSvg) return;
  try {
    const info = parseMaps(await env.fetchJson(MAPS_API)).find((m) => m.name === map);
    if (!info) { warnings.push(`「${map}」は valorant-api.com にないので、画像なしで作りました`); return; }
    await env.ensureFolder(p.pngAtk.slice(0, p.pngAtk.lastIndexOf("/")));
    if (needSvg) await env.writeText(p.svg, buildSkeletonSvg(info));
    if (needAtk || needDef) {
      const icon = await env.fetchBinary(info.icon);
      const bg = info.background ? await env.fetchBinary(info.background).catch(() => null) : null;
      if (needAtk) {
        let png = icon;
        if (env.composeImage) png = await env.composeImage(bg, icon, false).catch(() => icon); // 合成できなければミニマップだけ
        await env.writeBinary(p.pngAtk, png);
      }
      if (needDef) {
        // 防衛用は、攻撃用を 180 度回した向き。回せない(合成できない)ときは作らない
        const rotated = env.composeImage ? await env.composeImage(bg, icon, true).catch(() => null) : null;
        if (rotated) await env.writeBinary(p.pngDef, rotated);
        else warnings.push("防衛用の画像を作れませんでした(画像を回せない環境です)。攻撃用だけで作りました");
      }
    }
  } catch (e) {
    warnings.push(`マップの画像を取得できませんでした(${e instanceof Error ? e.message : String(e)})。画像なしで作りました`);
  }
}
/** 試合の記録のために、マップの画像(攻撃用の PNG)を用意してそのパスを返す。マップが空・不明、または取得できないときは null。 */
export async function ensureMapImage(env: StageEnv, s: PluginSettings, map: string | undefined): Promise<{ path: string | null; warnings: string[] }> {
  const warnings: string[] = [];
  if (!map || map === "?") return { path: null, warnings };
  await ensureMapImages(env, s, map, warnings, false);
  const path = stagePaths(s, map).pngAtk;
  return { path: (await env.exists(path)) ? path : null, warnings };
}

/**
 * ステージのキャンバスを用意して、そのパスを返す。
 * ノート・画像は、なければ作る(あるものは触らない)。画像は公開 API から自分の Vault に保存する。
 * キャンバスは、なければ作り、あれば参考の戦いだけを更新する(ユーザーが足した・動かしたものは残す)。
 */
export async function ensureStageCanvas(env: StageEnv, s: PluginSettings, map: string, points: MatchPoint[]): Promise<{ path: string; warnings: string[] }> {
  const warnings: string[] = [];
  const p = stagePaths(s, map);
  await ensureBestPracticeNotes(env, s, map, undefined);
  await ensureMapImages(env, s, map, warnings);
  if (s.stageFormat === "excalidraw") return { path: await ensureStageExcalidraw(env, s, map, points, warnings), warnings };
  const images = { ...((await env.exists(p.pngAtk)) ? { png: p.pngAtk } : {}), ...((await env.exists(p.pngDef)) ? { pngDef: p.pngDef } : {}), ...((await env.exists(p.svg)) ? { svg: p.svg } : {}) };
  const refs = selectReferences(points, map);
  const memos = await loadMemos(env, refs);
  const statsImages = await ensureStatsSvgs(env, s, map, points, refs);
  const fresh: CanvasData = buildMapCanvas({
    map, images, spotsPath: p.spots, tacticsPath: p.tactics, commonPath: bestPracticePaths(s, map, "").common,
    refs, refNote: describeMissingReferences(points, map, refs), memos, statsImages,
  });
  let result = fresh;
  if (await env.exists(p.canvas)) {
    try {
      const existing = JSON.parse(await env.readText(p.canvas)) as CanvasData;
      if (Array.isArray(existing.nodes)) {
        result = mergeAutoNodes({ nodes: existing.nodes, edges: existing.edges ?? [] }, fresh);
        // 画像が新しくできたのにキャンバスにまだなければ足す
        for (const n of fresh.nodes) if (n.id.startsWith("mm-img-") && !result.nodes.some((x) => x.id === n.id)) result.nodes.push(n);
      }
    } catch { /* 読めないキャンバスは作り直す */ }
  } else {
    const i = p.canvas.lastIndexOf("/");
    if (i > 0) await env.ensureFolder(p.canvas.slice(0, i));
  }
  await env.writeText(p.canvas, JSON.stringify(result, null, "\t"));
  return { path: p.canvas, warnings };
}

/**
 * ステージの Excalidraw 描画(.excalidraw.md)を用意する(T-0365)。
 * なければ、マップ画像の上に骨組み(編集できる点と地点名)を置いて作る。あれば、参考になる戦いだけを更新し、あなたが描いたものは残す。
 */
async function ensureStageExcalidraw(env: StageEnv, s: PluginSettings, map: string, points: MatchPoint[], warnings: string[]): Promise<string> {
  const p = stagePaths(s, map);
  const image = (await env.exists(p.pngAtk)) ? p.pngAtk : undefined;
  const imageDefense = (await env.exists(p.pngDef)) ? p.pngDef : undefined;
  const exists = await env.exists(p.excalidraw);
  const existing = exists ? parseExcalidrawMd(await env.readText(p.excalidraw)) : null;
  // 地点のデータ(API)が要るのは、新しく作るとき、と、防衛用の画像の点をまだ足していないとき
  const needInfo = image !== undefined && (!exists || (existing !== null && imageDefense !== undefined && !existing.elements.some((e) => e.id === "mm-imgD")));
  let info;
  if (needInfo) {
    try { info = parseMaps(await env.fetchJson(MAPS_API)).find((m) => m.name === map); } catch { /* 骨組みなしで作る */ }
  }
  const refs = selectReferences(points, map);
  const memos = await loadMemos(env, refs);
  const statsImages = await ensureStatsSvgs(env, s, map, points, refs);
  const fresh = buildMapScene({
    map, info, image, imageDefense, spotsPath: p.spots, tacticsPath: p.tactics, commonPath: bestPracticePaths(s, map, "").common,
    refs, refNote: describeMissingReferences(points, map, refs), memos, statsImages,
  });
  if (!exists) {
    const i = p.excalidraw.lastIndexOf("/");
    if (i > 0) await env.ensureFolder(p.excalidraw.slice(0, i));
    await env.writeText(p.excalidraw, buildExcalidrawMd(fresh));
    return p.excalidraw;
  }
  if (existing === null) warnings.push("既存の描画を読み取れなかったので、参考になる戦いは更新しませんでした");
  else await env.writeText(p.excalidraw, buildExcalidrawMd(mergeAutoElements(existing, fresh)));
  return p.excalidraw;
}

/**
 * 古い形式のステージの描画(.excalidraw.md)を、自動で新しい形式に更新する(起動時に呼ぶ。T-0417)。
 * 対象: ステージのフォルダの直下の `<マップ>.excalidraw.md` で、このプラグインが作ったもの(mm で始まる要素がある)のうち、形式のバージョンが古いもの。
 * 新しい形式のものは触らない。開いている描画は、編集中に書き換えないよう、飛ばす(次の起動で更新する)。あなたが描いた・動かした要素は残す。
 * 1つ失敗しても、ほかは更新する(失敗は warnings に)。Excalidraw 形式の設定でないとき、一覧を出せない環境では何もしない。
 */
export async function migrateStageFiles(env: StageEnv, s: PluginSettings, points: MatchPoint[], opts: { isOpen?: (path: string) => boolean } = {}): Promise<{ updated: string[]; warnings: string[] }> {
  const updated: string[] = [];
  const warnings: string[] = [];
  if (s.stageFormat !== "excalidraw" || !env.listFiles) return { updated, warnings };
  const folder = dir(s.canvasFolder);
  const suffix = ".excalidraw.md";
  for (const path of await env.listFiles(folder)) {
    if (!path.startsWith(folder) || !path.endsWith(suffix)) continue;
    const map = path.slice(folder.length, path.length - suffix.length);
    if (map === "" || map.includes("/")) continue; // フォルダの直下だけ
    if (opts.isOpen?.(path)) continue;
    try {
      const scene = parseExcalidrawMd(await env.readText(path));
      if (scene === null || !isManagedScene(scene) || stageFormatOf(scene) >= STAGE_FORMAT) continue;
      const w: string[] = [];
      await ensureMapImages(env, s, map, w);
      await ensureStageExcalidraw(env, s, map, points, w);
      updated.push(path);
      warnings.push(...w.map((x) => `${map}: ${x}`));
    } catch (e) {
      warnings.push(`「${map}」の描画を更新できませんでした(${e instanceof Error ? e.message : String(e)})`);
    }
  }
  return { updated, warnings };
}

/** 参考にする試合のメモ(振り返り)を、試合のノートから読む。読めないノートは、メモなしにする。 */
async function loadMemos(env: StageEnv, refs: RefEntry[]): Promise<Record<string, string>> {
  const memos: Record<string, string> = {};
  for (const path of new Set(refs.map((r) => r.point.path))) {
    try {
      for (const m of getMatchReflections(await env.readText(path))) memos[`${path}#${m.matchNumber}`] = m.text;
    } catch { /* ノートを読めない(移動・削除など)ときは、メモなし */ }
  }
  return memos;
}

/**
 * 参考にする試合ごとに、STATS の SVG(カード・直近10試合との比較・レーダー)を作って、Vault に保存する(T-0454)。
 * 内容が変わらなければ書き直さない。書けなかった試合は、画像なし(文章の STATS)にする。戻り値は、`memoKey` → SVG のパス。
 */
async function ensureStatsSvgs(env: StageEnv, s: PluginSettings, map: string, points: MatchPoint[], refs: RefEntry[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const paths = stagePaths(s, map);
  for (const g of groupReferences(refs)) {
    const path = paths.statsSvg(g.point);
    try {
      const compare = buildMatchCompare(recentMatches(points, g.point.path, g.point.matchNumber), g.point.matchNumber, [], g.point.path, points);
      const svg = buildStatsSvg(g, compare);
      const exists = await env.exists(path);
      if (!exists || (await env.readText(path)) !== svg) {
        await env.ensureFolder(path.slice(0, path.lastIndexOf("/")));
        await env.writeText(path, svg);
      }
      out[memoKey(g.point)] = path;
    } catch { /* 書けない・作れないときは、画像なし(文章の STATS) */ }
  }
  return out;
}
