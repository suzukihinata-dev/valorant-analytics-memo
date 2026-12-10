// ステージの Excalidraw 描画(.excalidraw.md)の組み立て・読み書き・更新(T-0365)
import { describe, expect, it } from "vitest";
import LZString from "lz-string";
import { buildExcalidrawMd, buildMapScene, mergeAutoElements, parseExcalidrawMd, type Scene } from "../../src/canvas/excalidraw";
import { parseMaps } from "../../src/canvas/mapdata";
import { selectReferences } from "../../src/canvas/reference";
import { parseRounds } from "../../src/core/rounds";
import type { MatchPoint } from "../../src/graph/types";

const API = { data: [{ displayName: "アセント", uuid: "u", displayIcon: "https://x/icon.png", stylizedBackgroundImage: "https://x/bg.png", premierBackgroundImage: null, splash: null, xMultiplier: 0.0001, yMultiplier: -0.0001, xScalarToAdd: 0.5, yScalarToAdd: 0.4, callouts: [{ regionName: "ツリー", superRegionName: "A", location: { x: 1000, y: 2000 } }, { regionName: "ミッド", superRegionName: "Mid", location: { x: 0, y: 0 } }] }] };
const map = parseMaps(API)[0];
const pt = (n: number, ps = 120): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, map: "アセント", result: "VICTORY", score_ally: 13, score_enemy: 4, agent: "セージ", ps, rounds: parseRounds("A+ D+ D-")! }, team: [{ ps: 100 }], enemy: [{ ps: 100 }] } as MatchPoint);
const refs = selectReferences([pt(1), pt(2)], "アセント");
const input = { map: "アセント", info: map, image: "ステージ/画像/アセント-背景付き.png", spotsPath: "ステージ/アセント/定点.md", tacticsPath: "ステージ/アセント/基本戦術.md", commonPath: "ベストプラクティス/共通.md", refs };

describe("buildMapScene", () => {
  const scene = buildMapScene(input);
  const byId = (id: string) => scene.elements.find((e) => e.id === id);
  it("中央にマップの画像(image 要素)を置き、fileId でファイルに結びつける", () => {
    const img = byId("mm-img");
    expect(img).toMatchObject({ type: "image", width: 900, height: 900 });
    expect((img!.x as number) + (img!.width as number) / 2).toBeCloseTo(0, 0);
    expect(scene.files).toEqual({ [img!.fileId as string]: "ステージ/画像/アセント-背景付き.png" });
  });
  it("骨組み: コールアウトを、画像の上の位置に、編集できる点(楕円)と地点名(テキスト)として置く", () => {
    const dot = byId("mm-spot-0");
    expect(dot).toMatchObject({ type: "ellipse" });
    const tree = scene.elements.find((e) => e.type === "text" && e.text === "ツリー")!;
    expect(tree).toBeDefined();
    const img = byId("mm-img")!;
    // x=0.7, y=0.3 → 画像の左上から 70% / 30%
    expect((dot!.x as number) + (dot!.width as number) / 2).toBeCloseTo((img.x as number) + 0.7 * 900, 0);
    expect((dot!.y as number) + (dot!.height as number) / 2).toBeCloseTo((img.y as number) + 0.3 * 900, 0);
  });
  it("メモへのリンク(定点・基本戦術・共通)をテキストに `[[...]]` で置く", () => {
    const text = scene.elements.filter((e) => e.type === "text").map((e) => e.text).join("\n");
    expect(text).toContain("[[ステージ/アセント/定点]]");
    expect(text).toContain("[[ステージ/アセント/基本戦術]]");
    expect(text).toContain("[[ベストプラクティス/共通]]");
  });
  it("参考の戦いは、枠(rectangle)とテキストのカードで、試合ノートへのリンクつき。id は mm-auto-ref- で始まる", () => {
    const cards = scene.elements.filter((e) => e.id.startsWith("mm-auto-ref-") && e.type === "text");
    expect(cards.length).toBe(refs.length);
    expect(cards[0].text).toMatch(/\[\[試合メモ\/Day 1#\d+戦目\]\]/);
    expect(scene.elements.some((e) => e.id.startsWith("mm-auto-ref-") && e.type === "rectangle")).toBe(true);
  });
  it("id が重なる要素はない。画像がなければ画像と骨組みは作らない", () => {
    expect(new Set(scene.elements.map((e) => e.id)).size).toBe(scene.elements.length);
    const none = buildMapScene({ ...input, image: undefined });
    expect(none.elements.some((e) => e.type === "image")).toBe(false);
    expect(none.elements.some((e) => e.id.startsWith("mm-spot-"))).toBe(false);
  });
});

describe("buildExcalidrawMd / parseExcalidrawMd", () => {
  const scene = buildMapScene(input);
  const md = buildExcalidrawMd(scene);
  it("Excalidraw プラグインの形式(parsed)で、テキスト・埋め込みファイル・描画データを書く", () => {
    expect(md).toContain("excalidraw-plugin: parsed");
    expect(md).toContain("## Text Elements");
    expect(md).toContain("## Embedded Files");
    expect(md).toMatch(/[A-Za-z0-9]+: \[\[ステージ\/画像\/アセント-背景付き\.png\]\]/);
    expect(md).toContain("## Drawing\n```json");
    expect(md).toMatch(/ツリー \^mm-spot-label-0/);
  });
  it("書いたものを読み戻せる(往復)", () => {
    const back = parseExcalidrawMd(md)!;
    expect(back.elements.map((e) => e.id)).toEqual(scene.elements.map((e) => e.id));
    expect(back.files).toEqual(scene.files);
  });
  it("プラグインが保存し直した圧縮形式(compressed-json)も読める", () => {
    const json = JSON.stringify({ type: "excalidraw", version: 2, elements: scene.elements, appState: {}, files: {} });
    const compressed = LZString.compressToBase64(json).replace(/(.{64})/g, "$1\n");
    const text = `---\n\nexcalidraw-plugin: parsed\n\n---\n# Excalidraw Data\n\n## Text Elements\n\n## Embedded Files\nf1: [[a.png]]\n\n%%\n## Drawing\n\`\`\`compressed-json\n${compressed}\n\`\`\`\n%%\n`;
    const back = parseExcalidrawMd(text)!;
    expect(back.elements).toHaveLength(scene.elements.length);
    expect(back.files).toEqual({ f1: "a.png" });
  });
  it("読めない文書は null", () => {
    expect(parseExcalidrawMd("ただの文章")).toBeNull();
    expect(parseExcalidrawMd("## Drawing\n```json\n{壊れ\n```")).toBeNull();
  });
});

describe("mergeAutoElements(更新)", () => {
  const scene = buildMapScene(input);
  it("参考の戦い(mm-auto-ref-)だけを新しいものに置き換え、あなたが描いた・動かした要素は残す", () => {
    const mine = { id: "my-arrow", type: "arrow", x: 5, y: 5, width: 100, height: 0 };
    const moved = scene.elements.map((e) => (e.id === "mm-img" ? { ...e, x: 4000 } : e));
    const existing: Scene = { elements: [...moved, mine], files: scene.files };
    const merged = mergeAutoElements(existing, buildMapScene({ ...input, refs: [] }));
    expect(merged.elements.find((e) => e.id === "mm-img")?.x).toBe(4000);
    expect(merged.elements.some((e) => e.id === "my-arrow")).toBe(true);
    expect(merged.elements.some((e) => e.id.startsWith("mm-auto-ref-"))).toBe(false);
  });
  it("骨組みの点を動かしていても、そのまま残す(作り直さない)", () => {
    const existing: Scene = { elements: scene.elements.map((e) => (e.id === "mm-spot-0" ? { ...e, x: 777 } : e)), files: scene.files };
    const merged = mergeAutoElements(existing, buildMapScene(input));
    expect(merged.elements.find((e) => e.id === "mm-spot-0")?.x).toBe(777);
  });
  it("画像がまだなければ(あとから取得できたとき)足す", () => {
    const merged = mergeAutoElements({ elements: [], files: {} }, scene);
    expect(merged.elements.some((e) => e.id === "mm-img")).toBe(true);
    expect(Object.keys(merged.files)).toHaveLength(1);
  });
  it("ユーザーが削除したメモ・点は、作り直さない(画像と参考の戦い以外は足さない)", () => {
    const existing: Scene = { elements: scene.elements.filter((e) => !e.id.startsWith("mm-spot-") && e.id !== "mm-note-spots"), files: scene.files };
    const merged = mergeAutoElements(existing, scene);
    expect(merged.elements.some((e) => e.id === "mm-note-spots")).toBe(false);
    expect(merged.elements.some((e) => e.id.startsWith("mm-spot-"))).toBe(false);
  });
});
