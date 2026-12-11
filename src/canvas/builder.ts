/** ステージのキャンバス(JSON Canvas 形式。.canvas)の組み立て。T-0345 */
import { CATEGORY_TITLES, type RefEntry } from "./reference";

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
}
/** 自動で作るノード(参考の戦い・グループ)の id の接頭辞。更新のとき、これだけを置き換える。 */
export const AUTO_PREFIX = "mm-auto-";

const SIDE_LABEL = { D: "防衛", A: "攻撃" } as const;
function refText(r: RefEntry): string {
  const v = r.point.values;
  const link = `${r.point.path.replace(/\.md$/, "")}#${r.point.matchNumber}戦目`;
  const parts = [v.result, v.score_ally !== undefined && v.score_enemy !== undefined ? `${v.score_ally}-${v.score_enemy}` : undefined, v.agent, `${SIDE_LABEL[r.side]} ${r.record.w}勝${r.record.l}敗`, v.ps !== undefined ? `PS ${v.ps}` : undefined].filter((x) => x !== undefined);
  const near = r.exact ? "" : "\n(条件に最も近い試合)"; // 合致する試合がなかったとき(T-0415)
  return `### ${SIDE_LABEL[r.side]} ${r.category}. ${CATEGORY_TITLES[r.category]}\n[[${link}]]\n${parts.join(" / ")}${near}`;
}
const colorOf = (c: number) => (c === 3 ? "6" : c <= 2 ? "4" : "1");

export function buildMapCanvas(input: MapCanvasInput): CanvasData {
  const nodes: CanvasNode[] = [];
  // 中央: マップの画像(攻撃用の PNG を中央、その下に骨組みの SVG、さらに下に防衛用の PNG)
  if (input.images.png) nodes.push({ id: "mm-img-png", type: "file", file: input.images.png, x: -450, y: -450, width: 900, height: 900 });
  if (input.images.pngDef) nodes.push({ id: "mm-img-def", type: "file", file: input.images.pngDef, x: -450, y: 1500, width: 900, height: 900 });
  if (input.images.svg) nodes.push({ id: "mm-img-svg", type: "file", file: input.images.svg, x: -450, y: 520, width: 900, height: 900 });
  // 左: メモ(定点・基本戦術・共通のベストプラクティス)
  nodes.push({ id: "mm-note-spots", type: "file", file: input.spotsPath, x: -1450, y: -450, width: 900, height: 520, color: "5" });
  nodes.push({ id: "mm-note-tactics", type: "file", file: input.tacticsPath, x: -1450, y: 100, width: 900, height: 520, color: "2" });
  if (input.commonPath) nodes.push({ id: "mm-note-common", type: "file", file: input.commonPath, x: -1450, y: 650, width: 900, height: 420, color: "6" });
  // 右: 参考になる戦い(防衛を上、攻撃を下。観点1〜5の順に並べる)
  const groupTop = { D: -500, A: 560 } as const;
  for (const side of ["D", "A"] as const) {
    nodes.push({ id: `${AUTO_PREFIX}group-${side}`, type: "group", label: `${SIDE_LABEL[side]} 参考になる戦い`, x: 550, y: groupTop[side], width: 1100, height: 980 });
    for (const r of input.refs.filter((x) => x.side === side)) {
      nodes.push({ id: `${AUTO_PREFIX}ref-${side}-${r.category}`, type: "text", text: refText(r), x: 600, y: groupTop[side] + 40 + (r.category - 1) * 180, width: 1000, height: 160, color: colorOf(r.category) });
    }
  }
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
