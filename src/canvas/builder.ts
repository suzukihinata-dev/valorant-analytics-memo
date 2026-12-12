/** ステージのキャンバス(JSON Canvas 形式。.canvas)の組み立て。T-0345 */
import { cardMarkdown, cardMarkdownHeight, memoKey } from "./card-text";
import { STATS_SVG } from "./stats-svg";
import { groupReferences, type RefEntry } from "./reference";

export interface CanvasNode { id: string; type: "text" | "file" | "group"; x: number; y: number; width: number; height: number; text?: string; file?: string; subpath?: string; label?: string; color?: string }
export interface CanvasEdge { id: string; fromNode: string; toNode: string; label?: string }
export interface CanvasData { nodes: CanvasNode[]; edges: CanvasEdge[] }
export interface MapCanvasInput {
  map: string;
  images: { png?: string; /** 防衛用(攻撃用を 180 度回した向き。T-0408 で追加) */ pngDef?: string; svg?: string };
  spotsPath: string;
  tacticsPath: string;
  commonPath?: string;
  refs: RefEntry[];
  /** 参考になる戦いが出ない・足りないときの説明(あれば、カードの下に置く。T-0422 で追加) */
  refNote?: string | null;
  /** 参考にする試合のメモ(振り返り)。キーは `ノートのパス#何戦目`。T-0449 で追加 */
  memos?: Record<string, string>;
  /** 参考にする試合の STATS の SVG の Vault のパス。キーは memoKey。あれば、カードの上にファイルのノードで置く(T-0454 で追加) */
  statsImages?: Record<string, string>;
}
/** 自動で作るノード(参考の戦い・グループ)の id の接頭辞。更新のとき、これだけを置き換える。 */
export const AUTO_PREFIX = "mm-auto-";

const colorOf = (c: number) => (c === 3 ? "6" : c <= 2 ? "4" : "1");

/** 攻撃(オフェンス)は赤、防衛(ディフェンス)は青の、囲みの色(T-0431)。 */
export const ATTACK_COLOR = "#e03131";
export const DEFENSE_COLOR = "#1971c2";
/** 囲みの、画像からの余白(px)。 */
export const FRAME_PAD = 60;
const frameNode = (id: string, label: string, color: string, img: { x: number; y: number; width: number; height: number }): CanvasNode => ({
  id, type: "group", label, color, x: img.x - FRAME_PAD, y: img.y - FRAME_PAD, width: img.width + FRAME_PAD * 2, height: img.height + FRAME_PAD * 2,
});

export function buildMapCanvas(input: MapCanvasInput): CanvasData {
  const nodes: CanvasNode[] = [];
  // 中央: マップの画像(攻撃用の PNG を中央、その下に骨組みの SVG、さらに下に防衛用の PNG)
  if (input.images.png) nodes.push({ id: "mm-img-png", type: "file", file: input.images.png, x: -450, y: -450, width: 900, height: 900 });
  if (input.images.pngDef) nodes.push({ id: "mm-img-def", type: "file", file: input.images.pngDef, x: -450, y: 1500, width: 900, height: 900 });
  if (input.images.svg) nodes.push({ id: "mm-img-svg", type: "file", file: input.images.svg, x: -450, y: 520, width: 900, height: 900 });
  // 攻撃用は赤、防衛用は青の、余裕のある四角(グループ)で囲む。自動のノードなので、更新のたびに作り直す
  if (input.images.png) nodes.push(frameNode(`${AUTO_PREFIX}frame-atk`, "攻撃(オフェンス)", ATTACK_COLOR, { x: -450, y: -450, width: 900, height: 900 }));
  if (input.images.pngDef) nodes.push(frameNode(`${AUTO_PREFIX}frame-def`, "防衛(ディフェンス)", DEFENSE_COLOR, { x: -450, y: 1500, width: 900, height: 900 }));
  // 左: メモ(定点・基本戦術・共通のベストプラクティス)
  nodes.push({ id: "mm-note-spots", type: "file", file: input.spotsPath, x: -1450, y: -450, width: 900, height: 520, color: "5" });
  nodes.push({ id: "mm-note-tactics", type: "file", file: input.tacticsPath, x: -1450, y: 100, width: 900, height: 520, color: "2" });
  if (input.commonPath) nodes.push({ id: "mm-note-common", type: "file", file: input.commonPath, x: -1450, y: 650, width: 900, height: 420, color: "6" });
  // 右: 参考になる戦い(試合ごとに1枚。同じ試合が複数の条件で選ばれたら、1枚の中に条件を並べる)
  const groups = groupReferences(input.refs);
  const imgOf = (g: (typeof groups)[number]) => input.statsImages?.[memoKey(g.point)];
  const imgH = (g: (typeof groups)[number]) => (imgOf(g) !== undefined ? STATS_SVG.height + 20 : 0);
  const heights = groups.map((g) => cardMarkdownHeight(g, input.memos?.[memoKey(g.point)], imgOf(g) !== undefined) + imgH(g));
  const noteHeight = input.refNote ? 60 + 30 * input.refNote.split("\n").length : 0;
  if (groups.length > 0 || input.refNote) nodes.push({ id: `${AUTO_PREFIX}group`, type: "group", label: "参考になる戦い", x: 550, y: -500, width: 1100, height: heights.reduce((a, h) => a + h + 20, 0) + (noteHeight > 0 ? noteHeight + 20 : 0) + 60 });
  let y = -460;
  groups.forEach((g, i) => {
    // STATS の SVG のファイルのノードを上に、その下にカード(リンク・条件・メモ)を置く
    const img = imgOf(g);
    if (img !== undefined) nodes.push({ id: `${AUTO_PREFIX}stat-${i}`, type: "file", file: img, x: 600, y, width: STATS_SVG.width, height: STATS_SVG.height });
    nodes.push({ id: `${AUTO_PREFIX}ref-${i}`, type: "text", text: cardMarkdown(g, input.memos?.[memoKey(g.point)], img !== undefined), x: 600, y: y + imgH(g), width: 1000, height: heights[i] - imgH(g), color: colorOf(g.entries[0].category) });
    y += heights[i] + 20;
  });
  if (input.refNote) nodes.push({ id: `${AUTO_PREFIX}note`, type: "text", text: input.refNote, x: 600, y, width: 1000, height: noteHeight, color: "2" });
  return { nodes, edges: [] };
}
/** 既存のキャンバスの、自動のノード(mm-auto-)だけを新しいものに置き換える。ユーザーが足したノード・動かした位置は残す。 */
export function mergeAutoNodes(existing: CanvasData, fresh: CanvasData): CanvasData {
  const isAuto = (id: string) => id.startsWith(AUTO_PREFIX);
  return {
    nodes: [...existing.nodes.filter((n) => !isAuto(n.id)), ...fresh.nodes.filter((n) => isAuto(n.id))],
    edges: [...existing.edges.filter((e) => !isAuto(e.id)), ...fresh.edges.filter((e) => isAuto(e.id))],
  };
}
