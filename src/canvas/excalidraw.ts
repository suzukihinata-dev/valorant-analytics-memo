/** ステージの Excalidraw 描画(.excalidraw.md)の組み立て・読み書き・更新。T-0365 */
import LZString from "lz-string";
import type { MapInfo } from "./mapdata";
import { AUTO_PREFIX } from "./builder";
import { CATEGORY_TITLES, type RefEntry } from "./reference";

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
}

const IMG = { x: -450, y: -450, size: 900 };
/** 防衛用の画像は、攻撃用の下に置く */
const IMG_DEF = { x: -450, y: 550, size: 900 };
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
  head: (side: "D" | "A") => `mmAhead${side}`,
  refText: (side: "D" | "A", cat: number) => `mmAtxt${side}${cat}`,
  refBox: (side: "D" | "A", cat: number) => `mmAbox${side}${cat}`,
};
/** 自動で作り直す要素(参考になる戦い)か。 */
const isAutoId = (id: string) => id.startsWith(AUTO_PREFIX) || id.startsWith("mmA");
const AREA_COLOR: Record<string, string> = { A: "#e5534b", B: "#3b82f6", Mid: "#e0a030", Mid2: "#e0a030" };
const SIDE_LABEL = { D: "防衛", A: "攻撃" } as const;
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
const refText = (r: RefEntry): string => {
  const v = r.point.values;
  const link = `${r.point.path.replace(/\.md$/, "")}#${r.point.matchNumber}戦目`;
  const parts = [v.result, v.score_ally !== undefined && v.score_enemy !== undefined ? `${v.score_ally}-${v.score_enemy}` : undefined, v.agent, `${SIDE_LABEL[r.side]} ${r.record.w}勝${r.record.l}敗`, v.ps !== undefined ? `PS ${v.ps}` : undefined].filter((x) => x !== undefined);
  const near = r.exact ? "" : "\n(条件に最も近い試合)"; // 合致する試合がなかったとき(T-0415)
  return `${SIDE_LABEL[r.side]} ${r.category}. ${CATEGORY_TITLES[r.category]}\n[[${link}]]\n${parts.join(" / ")}${near}`;
};

/**
 * 画像の上の骨組み(編集できる点と地点名)。地点名は、画像(暗い)の上でも、ダーク・ノーマルのどちらのモードでも読めるよう、濃い台(四角)の上に明るい文字で置く。
 * Excalidraw はダークモードで色を反転するが、台と文字の両方が反転するので、対比は保たれる(T-0406)。
 * defense=true は防衛用(180 度回した向き)で、点の位置は(1-x, 1-y)にし、id は防衛用のものにする(T-0408)。
 */
function spotElements(info: MapInfo | undefined, img: { x: number; y: number; size: number }, defense: boolean): SceneElement[] {
  const out: SceneElement[] = [];
  (info?.callouts ?? []).forEach((c, i) => {
    const cx = img.x + (defense ? 1 - c.x : c.x) * img.size;
    const cy = img.y + (defense ? 1 - c.y : c.y) * img.size;
    const color = AREA_COLOR[c.area] ?? "#868e96";
    const w = Math.max(40, c.name.length * 16);
    out.push({ ...base, ...meta(), id: defense ? ID.dSpot(i) : ID.spot(i), type: "ellipse", x: cx - 7, y: cy - 7, width: 14, height: 14, backgroundColor: color, strokeColor: color });
    out.push({ ...rect(defense ? ID.dSpotLabelBox(i) : ID.spotLabelBox(i), cx + 10, cy - 12, w + 8, 24, "#1e1e1e"), strokeColor: "#1e1e1e" });
    out.push(text(defense ? ID.dSpotLabel(i) : ID.spotLabel(i), cx + 14, cy - 8, w, c.name, 16, "#f1f3f5"));
  });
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
    elements.push({ ...base, ...meta(), id: ID.img, type: "image", x: IMG.x, y: IMG.y, width: IMG.size, height: IMG.size, fileId, status: "saved", scale: [1, 1] });
    elements.push(...spotElements(input.info, IMG, false));
    if (input.imageDefense) {
      const defId = fileIdOf(input.imageDefense);
      files[defId] = input.imageDefense;
      elements.push(...defenseElements(input.info, defId));
    }
  }
  // 左: メモへのリンク(クリックで開ける)
  elements.push(text(ID.noteSpots, -1300, -450, 600, `📍 定点\n[[${noExt(input.spotsPath)}]]`, 22));
  elements.push(text(ID.noteTactics, -1300, -300, 600, `🧭 基本戦術\n[[${noExt(input.tacticsPath)}]]`, 22));
  if (input.commonPath) elements.push(text(ID.noteCommon, -1300, -150, 600, `✅ 共通のベストプラクティス\n[[${noExt(input.commonPath)}]]`, 22));
  // 右: 参考になる戦い(防衛を上、攻撃を下)
  const top = { D: -500, A: 520 } as const;
  for (const side of ["D", "A"] as const) {
    elements.push(text(ID.head(side), 550, top[side], 1000, `${SIDE_LABEL[side]} 参考になる戦い`, 28));
    for (const r of input.refs.filter((x) => x.side === side)) {
      const y = top[side] + 50 + (r.category - 1) * 150;
      elements.push(rect(ID.refBox(side, r.category), 550, y, 1000, 130, CARD_COLOR(r.category)));
      elements.push(text(ID.refText(side, r.category), 570, y + 12, 960, refText(r), 18));
    }
  }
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
  return { elements, files, ...keep };
}
