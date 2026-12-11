// 攻撃(オフェンス)は赤、防衛(ディフェンス)は青の四角で、図・画像を囲む(T-0431)
import { describe, expect, it } from "vitest";
import { buildMapCanvas, mergeAutoNodes, type CanvasData } from "../../src/canvas/builder";
import { buildMapScene, mergeAutoElements, type Scene } from "../../src/canvas/excalidraw";
import { parseMaps } from "../../src/canvas/mapdata";

const API = { data: [{ displayName: "アセント", uuid: "u", displayIcon: "https://x/icon.png", stylizedBackgroundImage: "https://x/bg.png", premierBackgroundImage: null, splash: null, xMultiplier: 0.0001, yMultiplier: -0.0001, xScalarToAdd: 0.5, yScalarToAdd: 0.4, callouts: [{ regionName: "ツリー", superRegionName: "A", location: { x: 1000, y: 2000 } }] }] };
const info = parseMaps(API)[0];
const RED = "#e03131";
const BLUE = "#1971c2";
type Box = { x: number; y: number; width: number; height: number };
const inside = (inner: Box, outer: Box, pad = 0) => inner.x >= outer.x + pad && inner.y >= outer.y + pad && inner.x + inner.width <= outer.x + outer.width - pad && inner.y + inner.height <= outer.y + outer.height - pad;
const overlap = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe(".canvas: 赤と青のグループで囲む", () => {
  const input = { map: "アセント", images: { png: "a.png", pngDef: "d.png", svg: "s.svg" }, spotsPath: "s.md", tacticsPath: "t.md", refs: [] };
  const c = buildMapCanvas(input);
  const node = (id: string) => c.nodes.find((n) => n.id === id)!;
  it("攻撃用の画像は赤、防衛用の画像は青のグループ(ラベルつき)で囲む。id は自動のノード(mm-auto-)", () => {
    const atk = node("mm-auto-frame-atk");
    const def = node("mm-auto-frame-def");
    expect(atk).toMatchObject({ type: "group", color: RED, label: "攻撃(オフェンス)" });
    expect(def).toMatchObject({ type: "group", color: BLUE, label: "防衛(ディフェンス)" });
  });
  it("画像より大きく(四方に 60px 以上の余裕)、赤と青の四角は重ならない。骨組みの SVG はどちらにも入らない", () => {
    const png = node("mm-img-png");
    const dpng = node("mm-img-def");
    const atk = node("mm-auto-frame-atk");
    const def = node("mm-auto-frame-def");
    expect(inside(png, atk, 60)).toBe(true);
    expect(inside(dpng, def, 60)).toBe(true);
    expect(overlap(atk, def)).toBe(false);
    const svg = node("mm-img-svg");
    expect(overlap(svg, atk)).toBe(false);
    expect(overlap(svg, def)).toBe(false);
  });
  it("画像がなければ、その枠も作らない", () => {
    const none = buildMapCanvas({ ...input, images: {} });
    expect(none.nodes.some((n) => n.id.startsWith("mm-auto-frame"))).toBe(false);
    const atkOnly = buildMapCanvas({ ...input, images: { png: "a.png" } });
    expect(atkOnly.nodes.some((n) => n.id === "mm-auto-frame-atk")).toBe(true);
    expect(atkOnly.nodes.some((n) => n.id === "mm-auto-frame-def")).toBe(false);
  });
  it("既存のキャンバスを更新すると、枠が足される(自動のノードなので、更新のたびに作り直す)", () => {
    const old: CanvasData = { nodes: c.nodes.filter((n) => !n.id.startsWith("mm-auto-frame")), edges: [] };
    const merged = mergeAutoNodes(old, c);
    expect(merged.nodes.some((n) => n.id === "mm-auto-frame-atk")).toBe(true);
    expect(merged.nodes.some((n) => n.id === "mm-auto-frame-def")).toBe(true);
  });
});

describe("Excalidraw: 赤と青の四角で囲む", () => {
  const input = { map: "アセント", info, image: "a.png", imageDefense: "d.png", spotsPath: "s.md", tacticsPath: "t.md", refs: [] };
  const scene = buildMapScene(input);
  const el = (s: Scene, id: string) => s.elements.find((e) => e.id === id)!;
  const box = (e: Record<string, unknown>): Box => ({ x: e.x as number, y: e.y as number, width: e.width as number, height: e.height as number });
  it("攻撃用の画像は赤、防衛用の画像は青の四角(線だけ・太め)で囲み、ラベル(8文字 id のテキスト)を付ける", () => {
    const atk = el(scene, "mmAfrAtR");
    const def = el(scene, "mmAfrDeR");
    expect(atk).toMatchObject({ type: "rectangle", strokeColor: RED, backgroundColor: "transparent" });
    expect(def).toMatchObject({ type: "rectangle", strokeColor: BLUE, backgroundColor: "transparent" });
    expect(atk.strokeWidth as number).toBeGreaterThanOrEqual(3);
    expect(el(scene, "mmAfrAtk")).toMatchObject({ type: "text", text: "攻撃(オフェンス)", strokeColor: RED });
    expect(el(scene, "mmAfrDef")).toMatchObject({ type: "text", text: "防衛(ディフェンス)", strokeColor: BLUE });
    expect("mmAfrAtk".length).toBe(8);
  });
  it("画像より大きく(四方に 60px 以上の余裕)、赤と青の四角は重ならない", () => {
    const atk = box(el(scene, "mmAfrAtR"));
    const def = box(el(scene, "mmAfrDeR"));
    expect(inside(box(el(scene, "mm-img")), atk, 60)).toBe(true);
    expect(inside(box(el(scene, "mm-imgD")), def, 60)).toBe(true);
    expect(overlap(atk, def)).toBe(false);
  });
  it("画像がなければ枠も作らない", () => {
    expect(buildMapScene({ ...input, image: undefined, imageDefense: undefined }).elements.some((e) => e.id.startsWith("mmAfr"))).toBe(false);
  });
  it("既存の描画を更新すると、枠が足され、画像を動かしていれば、今の位置の画像を囲み直す", () => {
    const old: Scene = { elements: scene.elements.filter((e) => !e.id.startsWith("mmAfr")).map((e) => (e.id === "mm-img" ? { ...e, x: 2000, y: 3000 } : e)), files: scene.files };
    const merged = mergeAutoElements(old, buildMapScene(input));
    const atk = merged.elements.find((e) => e.id === "mmAfrAtR")!;
    expect(inside({ x: 2000, y: 3000, width: 900, height: 900 }, box(atk), 60)).toBe(true);
    expect(merged.elements.filter((e) => e.id === "mmAfrAtR")).toHaveLength(1); // 重複しない
    expect(merged.elements.some((e) => e.id === "mmAfrDeR")).toBe(true);
  });
  it("2回更新しても、枠は1つずつ", () => {
    const once = mergeAutoElements(scene, buildMapScene(input));
    const twice = mergeAutoElements(once, buildMapScene(input));
    for (const id of ["mmAfrAtR", "mmAfrDeR", "mmAfrAtk", "mmAfrDef"]) expect(twice.elements.filter((e) => e.id === id)).toHaveLength(1);
  });
});
