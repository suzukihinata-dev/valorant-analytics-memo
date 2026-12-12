/** ステージの Excalidraw 描画(.excalidraw.md)の組み立て・読み書き・更新。T-0365 */
import LZString from "lz-string";
import type { MapInfo } from "./mapdata";
import { AUTO_PREFIX } from "./builder";
import { cardLines, memoKey } from "./card-text";
import { STATS_SVG } from "./stats-svg";
import { groupReferences, type RefEntry, type RefGroup } from "./reference";

/** Excalidraw の要素(必要な項目だけ型を付け、残りは Excalidraw が読み込み時に補う)。 */
export interface SceneElement { id: string; type: string; x: number; y: number; width: number; height: number; text?: string; fileId?: string; [key: string]: unknown }
/** 描画の中身: 要素と、埋め込みファイル(fileId → Vault のパス)。 */
export interface Scene {
  elements: SceneElement[];
  files: Record<string, string>;
  /** 既存の描画の表示設定と、貼り付けた画像のデータ(更新で失わないよう持ち回る) */
  appState?: Record<string, unknown>;
  rawFiles?: Record<string, unknown>;
}
export interface MapSceneInput {
  map: string;
  /** コールアウト(地点)の座標を持つマップのデータ(なければ骨組みは作らない) */
  info?: MapInfo;
  /** 攻撃(オフェンス)用のマップ画像の Vault のパス(なければ画像と骨組みは作らない) */
  image?: string;
  /** 防衛(ディフェンス)用のマップ画像(攻撃用を 180 度回した向き)の Vault のパス。なければ攻撃用だけ(T-0408 で追加) */
  imageDefense?: string;
  spotsPath: string;
  tacticsPath: string;
  commonPath?: string;
  refs: RefEntry[];
  /** 参考になる戦いが出ない・足りないときの説明(あれば、カードの下に置く。T-0422 で追加) */
  refNote?: string | null;
  /** 参考にする試合のメモ(振り返り)。キーは `ノートのパス#何戦目`(card-text の memoKey)。T-0449 で追加 */
  memos?: Record<string, string>;
  /** 参考にする試合の STATS の SVG の Vault のパス。キーは memoKey。あれば、カードに画像として置く(T-0454 で追加) */
  statsImages?: Record<string, string>;
}

/**
 * 描画の形式のバージョン。画像の要素の customData.mmFormat に記録する。これより古い(記録がない)描画は、起動時に自動で更新する(T-0417)。
 * 描画の中身(要素・配置・色・文章)を変えたら、必ず 1 つ上げる(上げ忘れると、古い描画が更新されない)。
 * 上げ忘れは tests/unit/stage-format-guard.test.ts が検知する。
 * 履歴: 3=カードを試合ごとにまとめた(T-0417) / 4=赤・青の囲み(T-0431)・防衛用の画像の位置・参考試合の説明(T-0422) / 5=カードに STATS とメモ・地点名の四角形が重ならない配置(T-0449) / 6=カードに STATS の SVG の画像(T-0454)
 */
export const STAGE_FORMAT = 6;
const IMG = { x: -450, y: -450, size: 900 };
/** 防衛用の画像は、攻撃用の下に置く */
const IMG_DEF = { x: -450, y: 650, size: 900 };
/**
 * 要素の id の決め方。Excalidraw プラグインは `## Text Elements` の各テキストを `^` に続く「正確に8文字」の id で読む
 * (/\s\^(.{8})\n+/)ので、テキスト要素の id は必ず8文字にする。自動で作り直す要素(参考になる戦い)の id は mmA で始める。
 */
const ID = {
  img: "mm-img",
  imgDef: "mm-imgD",
  dSpot: (i: number) => `mm-dspot-${i}`,
  dSpotLabel: (i: number) => `mmM${String(i).padStart(5, "0")}`,
  dSpotLabelBox: (i: number) => `mmC${String(i).padStart(5, "0")}`,
  spot: (i: number) => `mm-spot-${i}`,
  spotLabel: (i: number) => `mmL${String(i).padStart(5, "0")}`,
  spotLabelBox: (i: number) => `mmB${String(i).padStart(5, "0")}`,
  noteSpots: "mmN-spot",
  noteTactics: "mmN-tact",
  noteCommon: "mmN-comm",
  head: "mmAhead0",
  refNote: "mmAnote0",
  refText: (i: number) => `mmAtxt${String(i).padStart(2, "0")}`,
  refBox: (i: number) => `mmAbox${String(i).padStart(2, "0")}`,
  refImg: (i: number) => `mmAimg${String(i).padStart(2, "0")}`,
};
/** 自動で作り直す要素(参考になる戦い)か。 */
const isAutoId = (id: string) => id.startsWith(AUTO_PREFIX) || id.startsWith("mmA");
const AREA_COLOR: Record<string, string> = { A: "#e5534b", B: "#3b82f6", Mid: "#e0a030", Mid2: "#e0a030" };
const CARD_COLOR = (c: number) => (c === 3 ? "#e9d8fd" : c <= 2 ? "#d3f9d8" : "#ffe3e3");

/** 文字列から決まる、ファイルの id(同じパスなら同じ id)。 */
function fileIdOf(path: string): string {
  let h = 5381;
  for (let i = 0; i < path.length; i++) h = ((h << 5) + h + path.charCodeAt(i)) >>> 0;
  return `mm${h.toString(16).padStart(8, "0")}`;
}
let seedCounter = 1;
const base = { angle: 0, strokeColor: "#1e1e1e", backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 1, strokeStyle: "solid", roughness: 0, opacity: 100, groupIds: [], frameId: null, roundness: null, isDeleted: false, boundElements: null, updated: 1, link: null, locked: false };
const meta = () => ({ seed: seedCounter++, version: 1, versionNonce: seedCounter++ });
const noExt = (p: string) => p.replace(/\.md$/, "");

function text(id: string, x: number, y: number, width: number, value: string, fontSize = 18, color = "#1e1e1e"): SceneElement {
  const lines = value.split("\n").length;
  return { ...base, ...meta(), id, type: "text", x, y, width, height: Math.ceil(fontSize * 1.25 * lines), strokeColor: color, text: value, originalText: value, fontSize, fontFamily: 5, textAlign: "left", verticalAlign: "top", containerId: null, lineHeight: 1.25, autoResize: true };
}
function rect(id: string, x: number, y: number, width: number, height: number, background: string): SceneElement {
  return { ...base, ...meta(), id, type: "rectangle", x, y, width, height, backgroundColor: background, strokeColor: "#adb5bd", roundness: { type: 3 } };
}
/** カード1枚の行(リンク・STATS・条件・メモ。折り返し済み。T-0449)と、それが収まる高さ。 */
const cardHeight = (lines: string[]) => Math.ceil(18 * 1.25 * lines.length) + 28;

/**
 * 画像の上の骨組み(編集できる点と地点名)。地点名は、画像(暗い)の上でも、ダーク・ノーマルのどちらのモードでも読めるよう、濃い台(四角)の上に明るい文字で置く。
 * Excalidraw はダークモードで色を反転するが、台と文字の両方が反転するので、対比は保たれる(T-0406)。
 * defense=true は防衛用(180 度回した向き)で、点の位置は(1-x, 1-y)にし、id は防衛用のものにする(T-0408)。
 */
function spotElements(info: MapInfo | undefined, img: { x: number; y: number; size: number }, defense: boolean): SceneElement[] {
  const callouts = info?.callouts ?? [];
  const dots = callouts.map((c) => ({ cx: img.x + (defense ? 1 - c.x : c.x) * img.size, cy: img.y + (defense ? 1 - c.y : c.y) * img.size }));
  const sizes = callouts.map((c) => ({ w: Math.max(40, c.name.length * 16) + 8, h: 24 }));
  const places = placeLabels(dots, sizes, img);
  const out: SceneElement[] = [];
  callouts.forEach((c, i) => {
    const { cx, cy } = dots[i];
    const color = AREA_COLOR[c.area] ?? "#868e96";
    const { x, y } = places[i];
    out.push({ ...base, ...meta(), id: defense ? ID.dSpot(i) : ID.spot(i), type: "ellipse", x: cx - 7, y: cy - 7, width: 14, height: 14, backgroundColor: color, strokeColor: color });
    out.push({ ...rect(defense ? ID.dSpotLabelBox(i) : ID.spotLabelBox(i), x, y, sizes[i].w, sizes[i].h, "#1e1e1e"), strokeColor: "#1e1e1e" });
    out.push(text(defense ? ID.dSpotLabel(i) : ID.spotLabel(i), x + 4, y + 4, sizes[i].w - 8, c.name, 16, "#f1f3f5"));
  });
  return out;
}
type Box = { x: number; y: number; w: number; h: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/**
 * 地点名の四角形の位置を、重ならないように決める(T-0449)。点の右が基本で、ほかの地点名・点に重なるなら、左・上・下・斜めと、点から離して探す。
 * 画像の中に収まる位置を優先し、どうしても見つからなければ、重なりがいちばん少ない位置にする。順番は地点の並びで決まるので、毎回同じ配置になる。
 */
function placeLabels(dots: { cx: number; cy: number }[], sizes: { w: number; h: number }[], img: { x: number; y: number; size: number }): { x: number; y: number }[] {
  const dotBoxes: Box[] = dots.map((d) => ({ x: d.cx - 7, y: d.cy - 7, w: 14, h: 14 }));
  const placed: Box[] = [];
  const inside = (b: Box) => b.x >= img.x && b.y >= img.y && b.x + b.w <= img.x + img.size && b.y + b.h <= img.y + img.size;
  return dots.map((d, i) => {
    const { w, h } = sizes[i];
    // 点の中心からの向き(右・左・下・上・斜め)と、間隔を広げながら探す
    const dirs: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    let best: Box | null = null;
    let bestScore = Infinity;
    for (let ring = 0; ring < 14 && bestScore > 0; ring++) {
      const gap = 10 + ring * 14;
      for (const [dx, dy] of dirs) {
        const x = dx > 0 ? d.cx + gap : dx < 0 ? d.cx - gap - w : d.cx - w / 2;
        const y = dy > 0 ? d.cy + (dx === 0 ? gap : 4) : dy < 0 ? d.cy - (dx === 0 ? gap : 4) - h : d.cy - h / 2;
        const box: Box = { x, y, w, h };
        const hits = placed.filter((p) => overlaps(box, p)).length + dotBoxes.filter((p, j) => j !== i && overlaps(box, p)).length;
        const score = hits * 10 + (inside(box) ? 0 : 5);
        if (score < bestScore) { best = box; bestScore = score; }
        if (bestScore === 0) break;
      }
    }
    const chosen = best ?? { x: d.cx + 10, y: d.cy - h / 2, w, h };
    placed.push(chosen);
    return { x: chosen.x, y: chosen.y };
  });
}
/** 攻撃(オフェンス)は赤、防衛(ディフェンス)は青(T-0431)。 */
const ATTACK_COLOR = "#e03131";
const DEFENSE_COLOR = "#1971c2";
/** 囲みの、画像からの余白(px)。上は、ラベルの分を広く取る。 */
const FRAME_PAD = { side: 60, top: 80, bottom: 60 };
const FRAME_IDS = ["mmAfrAtR", "mmAfrAtk", "mmAfrDeR", "mmAfrDef"];
/** 今ある画像(攻撃用・防衛用)のまわりを、赤・青の四角(線だけ)とラベルで囲む。画像を動かしていれば、今の位置を囲む。 */
function frameElements(elements: SceneElement[]): SceneElement[] {
  const out: SceneElement[] = [];
  for (const [imgId, rectId, labelId, color, label] of [[ID.img, "mmAfrAtR", "mmAfrAtk", ATTACK_COLOR, "攻撃(オフェンス)"], [ID.imgDef, "mmAfrDeR", "mmAfrDef", DEFENSE_COLOR, "防衛(ディフェンス)"]] as const) {
    const im = elements.find((e) => e.id === imgId && !e.isDeleted);
    if (!im) continue;
    const x = (im.x as number) - FRAME_PAD.side;
    const y = (im.y as number) - FRAME_PAD.top;
    out.push({ ...rect(rectId, x, y, (im.width as number) + FRAME_PAD.side * 2, (im.height as number) + FRAME_PAD.top + FRAME_PAD.bottom, "transparent"), strokeColor: color, strokeWidth: 4 });
    out.push(text(labelId, x + 20, y + 22, 400, label, 28, color));
  }
  return out;
}
/** 防衛用の画像と、その上の骨組み。 */
function defenseElements(info: MapInfo | undefined, fileId: string): SceneElement[] {
  return [
    { ...base, ...meta(), id: ID.imgDef, type: "image", x: IMG_DEF.x, y: IMG_DEF.y, width: IMG_DEF.size, height: IMG_DEF.size, fileId, status: "saved", scale: [1, 1] },
    ...spotElements(info, IMG_DEF, true),
  ];
}
/** 防衛用の画像まわりの要素の id か(更新で、なければ足す対象)。 */
const isDefenseId = (id: string) => id === ID.imgDef || id.startsWith("mm-dspot-") || /^mm[MC]\d{5}$/.test(id);

/** ステージの描画を組み立てる: 中央にマップ画像と、その上の骨組み(編集できる点と地点名)、左にメモへのリンク、右に参考になる戦い。 */
export function buildMapScene(input: MapSceneInput): Scene {
  const elements: SceneElement[] = [];
  const files: Record<string, string> = {};
  if (input.image) {
    const fileId = fileIdOf(input.image);
    files[fileId] = input.image;
    elements.push({ ...base, ...meta(), id: ID.img, type: "image", x: IMG.x, y: IMG.y, width: IMG.size, height: IMG.size, fileId, status: "saved", scale: [1, 1], customData: { mmFormat: STAGE_FORMAT } });
    elements.push(...spotElements(input.info, IMG, false));
    if (input.imageDefense) {
      const defId = fileIdOf(input.imageDefense);
      files[defId] = input.imageDefense;
      elements.push(...defenseElements(input.info, defId));
    }
  }
  elements.push(...frameElements(elements));
  // 左: メモへのリンク(クリックで開ける)
  elements.push(text(ID.noteSpots, -1300, -450, 600, `📍 定点\n[[${noExt(input.spotsPath)}]]`, 22));
  elements.push(text(ID.noteTactics, -1300, -300, 600, `🧭 基本戦術\n[[${noExt(input.tacticsPath)}]]`, 22));
  if (input.commonPath) elements.push(text(ID.noteCommon, -1300, -150, 600, `✅ 共通のベストプラクティス\n[[${noExt(input.commonPath)}]]`, 22));
  // 右: 参考になる戦い(試合ごとに1枚。同じ試合が複数の条件で選ばれたら、1枚の中に条件を並べる)
  const groups = groupReferences(input.refs);
  if (groups.length > 0 || input.refNote) elements.push(text(ID.head, 550, -500, 1000, "参考になる戦い", 28));
  let y = -450;
  groups.forEach((g, i) => {
    const imgPath = input.statsImages?.[memoKey(g.point)];
    const lines = cardLines(g, input.memos?.[memoKey(g.point)], imgPath !== undefined);
    // STATS の SVG の画像があれば、枠の中の上に置き、その下に文章を置く
    const imgH = imgPath !== undefined ? STATS_SVG.height + 10 : 0;
    const h = cardHeight(lines) + imgH;
    elements.push(rect(ID.refBox(i), 550, y, 1000, h, CARD_COLOR(g.entries[0].category)));
    if (imgPath !== undefined) {
      const fileId = fileIdOf(imgPath);
      files[fileId] = imgPath;
      elements.push({ ...base, ...meta(), id: ID.refImg(i), type: "image", x: 570, y: y + 14, width: STATS_SVG.width, height: STATS_SVG.height, fileId, status: "saved", scale: [1, 1] });
    }
    elements.push(text(ID.refText(i), 570, y + 14 + imgH, 960, lines.join("\n"), 18));
    y += h + 20;
  });
  // 参考になる戦いが出ない・足りない理由(カードの下)
  if (input.refNote) elements.push(text(ID.refNote, 570, y, 960, input.refNote, 18));
  return { elements, files };
}

/** `.excalidraw.md` の文章にする(Excalidraw プラグインの parsed 形式。描画データは圧縮しない JSON)。 */
export function buildExcalidrawMd(scene: Scene): string {
  const texts = scene.elements.filter((e) => e.type === "text").map((e) => `${e.text} ^${e.id}`).join("\n\n");
  const embedded = Object.entries(scene.files).map(([id, path]) => `${id}: [[${path}]]`).join("\n");
  const data = { type: "excalidraw", version: 2, source: "match-memo", elements: scene.elements, appState: scene.appState ?? { gridSize: null, viewBackgroundColor: "#ffffff" }, files: scene.rawFiles ?? {} };
  return [
    "---", "", "excalidraw-plugin: parsed", "tags: [excalidraw]", "", "---",
    "==⚠  Switch to EXCALIDRAW VIEW in the MORE OPTIONS menu of this document. ⚠==", "", "",
    "# Excalidraw Data", "", "## Text Elements", texts, "", "## Embedded Files", embedded, "",
    "%%", "## Drawing", "```json", JSON.stringify(data), "```", "%%", "",
  ].join("\n");
}

/** `.excalidraw.md` を読む。描画データは json でも、プラグインが保存し直す compressed-json でもよい。読めなければ null。 */
export function parseExcalidrawMd(md: string): Scene | null {
  const m = /## Drawing\s*\n```(json|compressed-json)\s*\n([\s\S]*?)\n```/.exec(md);
  if (!m) return null;
  try {
    const raw = m[1] === "json" ? m[2] : LZString.decompressFromBase64(m[2].replace(/\s/g, ""));
    if (!raw) return null;
    const data = JSON.parse(raw) as { elements?: SceneElement[]; appState?: Record<string, unknown>; files?: Record<string, unknown> };
    if (!Array.isArray(data.elements)) return null;
    const files: Record<string, string> = {};
    const section = /## Embedded Files\s*\n([\s\S]*?)\n%%/.exec(md)?.[1] ?? "";
    for (const line of section.split("\n")) {
      const f = /^([A-Za-z0-9_-]+): \[\[(.+?)(?:\|[^\]]*)?\]\]\s*$/.exec(line.trim());
      if (f) files[f[1]] = f[2];
    }
    return { elements: data.elements, files, ...(data.appState ? { appState: data.appState } : {}), ...(data.files && Object.keys(data.files).length > 0 ? { rawFiles: data.files } : {}) };
  } catch {
    return null;
  }
}

/** 描画の形式のバージョン(画像の要素の記録)。記録がない・画像がなければ 0。 */
export function stageFormatOf(scene: Scene): number {
  const img = scene.elements.find((e) => e.id === "mm-img");
  const v = (img?.customData as { mmFormat?: unknown } | undefined)?.mmFormat;
  return typeof v === "number" ? v : 0;
}
/** このプラグインが作った描画か(mm で始まる要素がある)。あなたが自分で作った描画は、自動では更新しない。 */
export const isManagedScene = (scene: Scene) => scene.elements.some((e) => e.id.startsWith("mm"));

/** 旧形式(8文字でない id のテキスト要素 mm-...)を含む描画か。プラグインがテキストを読めないので、作り直す。 */
const isLegacy = (scene: Scene) =>
  scene.elements.some((e) => e.type === "text" && e.id.startsWith("mm") && e.id.length !== 8) ||
  // 地点名の台がない(T-0406 より前の描画。背景も文字も暗い色で、文字が読めなかった)
  (scene.elements.some((e) => e.id.startsWith("mmL")) && !scene.elements.some((e) => e.id.startsWith("mmB")));

/**
 * 既存の描画の、自動の要素(参考になる戦い。id が mmA / mm-auto- で始まる)だけを新しいものに置き換える。
 * あなたが描いた・動かした・消した要素はそのまま。画像がまだなければ足す。
 * 旧形式(テキストの id が8文字でない)の描画は、プラグインが読めないので新しい形式に作り直す(mm で始まらない id のあなたの要素と、貼った画像の情報は残す)。
 */
export function mergeAutoElements(existing: Scene, fresh: Scene): Scene {
  const keep = { ...(existing.appState ? { appState: existing.appState } : {}), ...(existing.rawFiles ? { rawFiles: existing.rawFiles } : {}) };
  if (isLegacy(existing)) {
    const mine = existing.elements.filter((e) => !e.id.startsWith("mm"));
    // 旧い mm の画像の fileId は捨て、あなたが貼った画像など(mm の要素が使っていないもの)は残す
    const oldMmFiles = new Set(existing.elements.filter((e) => e.id.startsWith("mm")).map((e) => e.fileId).filter((x): x is string => typeof x === "string"));
    const files = { ...fresh.files };
    for (const [id, path] of Object.entries(existing.files)) if (!oldMmFiles.has(id)) files[id] = path;
    // 以前の背景(#1e1e1e)は、文字が読めなかった色なので白にする。あなたが選んだほかの色は残す
    const appState = existing.appState?.viewBackgroundColor === "#1e1e1e" ? { ...existing.appState, viewBackgroundColor: "#ffffff" } : existing.appState;
    return { elements: [...mine, ...fresh.elements], files, ...keep, ...(appState ? { appState } : {}) };
  }
  const elements = [...existing.elements.filter((e) => !isAutoId(e.id)), ...fresh.elements.filter((e) => isAutoId(e.id))];
  const files = { ...existing.files };
  const img = fresh.elements.find((e) => e.id === ID.img);
  if (img && !existing.elements.some((e) => e.id === ID.img)) {
    elements.unshift(img);
    if (img.fileId && fresh.files[img.fileId]) files[img.fileId] = fresh.files[img.fileId];
  }
  // 防衛用の画像がまだない描画(攻撃用だけの昔の描画)には、防衛用の画像と点を足す(あるものは触らない)
  const defImg = fresh.elements.find((e) => e.id === ID.imgDef);
  if (defImg && !existing.elements.some((e) => e.id === ID.imgDef)) {
    elements.push(...fresh.elements.filter((e) => isDefenseId(e.id)));
    if (defImg.fileId && fresh.files[defImg.fileId]) files[defImg.fileId] = fresh.files[defImg.fileId];
  }
  // 参考の STATS の画像(自動の要素)のファイルを足し、使われなくなったものを外す(あなたが貼った画像のファイルは残す)
  for (const e of fresh.elements) if (e.type === "image" && isAutoId(e.id) && typeof e.fileId === "string" && fresh.files[e.fileId]) files[e.fileId] = fresh.files[e.fileId];
  const used = new Set(elements.filter((e) => e.type === "image" && typeof e.fileId === "string").map((e) => e.fileId as string));
  for (const e of existing.elements) if (e.type === "image" && isAutoId(e.id) && typeof e.fileId === "string" && !used.has(e.fileId)) delete files[e.fileId];
  // 形式のバージョンを、現在のものにする(画像の位置など、あなたが動かしたものは変えない)
  const stamped0 = elements.map((e) => (e.id === ID.img ? { ...e, customData: { ...((e.customData as object | undefined) ?? {}), mmFormat: STAGE_FORMAT } } : e));
  // 赤・青の囲みは、今ある画像の位置から作り直す(増えない・動かした画像に追従する)
  const stamped = [...stamped0.filter((e) => !FRAME_IDS.includes(e.id)), ...frameElements(stamped0)];
  return { elements: stamped, files, ...keep };
}
