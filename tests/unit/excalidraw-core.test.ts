// ステージの Excalidraw 描画(.excalidraw.md)の組み立て・読み書き・更新(T-0365)
import { describe, expect, it } from "vitest";
import LZString from "lz-string";
import { buildExcalidrawMd, buildMapScene, mergeAutoElements, parseExcalidrawMd, type Scene } from "../../src/canvas/excalidraw";
import { parseMaps } from "../../src/canvas/mapdata";
import { groupReferences, selectReferences } from "../../src/canvas/reference";
import { parseRounds } from "../../src/core/rounds";
import type { MatchPoint } from "../../src/graph/types";

const API = { data: [{ displayName: "アセント", uuid: "u", displayIcon: "https://x/icon.png", stylizedBackgroundImage: "https://x/bg.png", premierBackgroundImage: null, splash: null, xMultiplier: 0.0001, yMultiplier: -0.0001, xScalarToAdd: 0.5, yScalarToAdd: 0.4, callouts: [{ regionName: "ツリー", superRegionName: "A", location: { x: 1000, y: 2000 } }, { regionName: "ミッド", superRegionName: "Mid", location: { x: 0, y: 0 } }] }] };
const map = parseMaps(API)[0];
const pt = (n: number, ps = 120): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, map: "アセント", result: "VICTORY", score_ally: 13, score_enemy: 4, agent: "セージ", ps, rounds: parseRounds("A+ D+ D-")! }, team: [{ ps: 100 }], enemy: [{ ps: 100 }] } as MatchPoint);
const refs = selectReferences([pt(1), pt(2)], "アセント");
const input = { map: "アセント", info: map, image: "ステージ/画像/アセント-攻撃.png", spotsPath: "ステージ/アセント/定点.md", tacticsPath: "ステージ/アセント/基本戦術.md", commonPath: "ベストプラクティス/共通.md", refs };

describe("buildMapScene", () => {
  const scene = buildMapScene(input);
  const byId = (id: string) => scene.elements.find((e) => e.id === id);
  it("中央にマップの画像(image 要素)を置き、fileId でファイルに結びつける", () => {
    const img = byId("mm-img");
    expect(img).toMatchObject({ type: "image", width: 900, height: 900 });
    expect((img!.x as number) + (img!.width as number) / 2).toBeCloseTo(0, 0);
    expect(scene.files).toEqual({ [img!.fileId as string]: "ステージ/画像/アセント-攻撃.png" });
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
    const cards = scene.elements.filter((e) => e.id.startsWith("mmAtxt") && e.type === "text");
    expect(cards.length).toBe(groupReferences(refs).length); // 同じ試合は1枚にまとめる(T-0417)
    expect(cards[0].text).toMatch(/\[\[試合メモ\/Day 1#\d+戦目\]\]/);
    expect(scene.elements.some((e) => e.id.startsWith("mmAbox") && e.type === "rectangle")).toBe(true);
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
    expect(md).toMatch(/[A-Za-z0-9]+: \[\[ステージ\/画像\/アセント-攻撃\.png\]\]/);
    expect(md).toContain("## Drawing\n```json");
    expect(md).toMatch(/ツリー \^mmL00000/);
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
  it("参考の戦い(mmA で始まる要素)だけを新しいものに置き換え、あなたが描いた・動かした要素は残す", () => {
    const mine = { id: "my-arrow", type: "arrow", x: 5, y: 5, width: 100, height: 0 };
    const moved = scene.elements.map((e) => (e.id === "mm-img" ? { ...e, x: 4000 } : e));
    const existing: Scene = { elements: [...moved, mine], files: scene.files };
    const merged = mergeAutoElements(existing, buildMapScene({ ...input, refs: [] }));
    expect(merged.elements.find((e) => e.id === "mm-img")?.x).toBe(4000);
    expect(merged.elements.some((e) => e.id === "my-arrow")).toBe(true);
    expect(merged.elements.some((e) => e.id.startsWith("mmAtxt"))).toBe(false);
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
    const existing: Scene = { elements: scene.elements.filter((e) => !e.id.startsWith("mm-spot-") && e.id !== "mmN-spot"), files: scene.files };
    const merged = mergeAutoElements(existing, scene);
    expect(merged.elements.some((e) => e.id === "mmN-spot")).toBe(false);
    expect(merged.elements.some((e) => e.id.startsWith("mm-spot-"))).toBe(false);
  });
});

describe("Excalidraw プラグインが読める形(T-0384)", () => {
  const scene = buildMapScene(input);
  it("テキスト要素の id は、プラグインの読み取り(`^` に続く正確に8文字)に合わせて、すべて8文字の英数字と -_ にする", () => {
    const texts = scene.elements.filter((e) => e.type === "text");
    expect(texts.length).toBeGreaterThan(5);
    for (const e of texts) expect(e.id).toMatch(/^[A-Za-z0-9_-]{8}$/);
    expect(new Set(texts.map((e) => e.id)).size).toBe(texts.length);
  });
  it("`## Text Elements` の各行を、プラグインと同じ正規表現(/\\s\\^(.{8})\\n+/)で読むと、すべてのテキスト要素が見つかる", () => {
    const md = buildExcalidrawMd(scene);
    const section = md.slice(md.indexOf("## Text Elements\n") + "## Text Elements\n".length, md.indexOf("## Embedded Files"));
    const found = [...section.matchAll(/\s\^(.{8})[\n]+/g)].map((m) => m[1]);
    expect(found.sort()).toEqual(scene.elements.filter((e) => e.type === "text").map((e) => e.id).sort());
  });
  it("プラグインの読み取りの条件(Drawing の json ブロック、Embedded Files の行)に合う", () => {
    const md = buildExcalidrawMd(scene);
    expect(/\n##? Drawing\n[^`]*(```json\n)([\s\S]*?)```\n/m.test(md)).toBe(true);
    expect([...md.matchAll(/([\w\d]*):\s*!?\[\[([^\]]*)]]\s*(\{[^}]*})?\n/gm)].map((m) => m[2])).toEqual(["ステージ/画像/アセント-攻撃.png"]);
    expect(md).toMatch(/^---\n\nexcalidraw-plugin: parsed\n/);
  });
  it("参考の戦いの自動の要素は、mmA で始まる(テキストも枠も)。更新ではそれだけを置き換える", () => {
    const auto = scene.elements.filter((e) => e.id.startsWith("mmA"));
    expect(auto.some((e) => e.type === "text")).toBe(true);
    expect(auto.some((e) => e.type === "rectangle")).toBe(true);
    const merged = mergeAutoElements(scene, buildMapScene({ ...input, refs: [] }));
    expect(merged.elements.filter((e) => e.id.startsWith("mmA")).every((e) => e.id.startsWith("mmAhead") || e.id.startsWith("mmAfr"))).toBe(true); // 見出しと、赤・青の囲み(T-0431)以外の参考の戦いは消える
  });
  it("旧形式(長い id のテキスト)の描画は、新しい形式に作り直す。あなたが描いた要素(mm で始まらない id)と、貼った画像の情報は残す", () => {
    const old: Scene = {
      elements: [
        { id: "mm-img", type: "image", x: 0, y: 0, width: 1, height: 1, fileId: "oldfile" },
        { id: "mm-note-spots", type: "text", x: 0, y: 0, width: 1, height: 1, text: "旧" },
        { id: "mm-spot-label-0", type: "text", x: 0, y: 0, width: 1, height: 1, text: "旧ラベル" },
        { id: "abcd1234", type: "arrow", x: 5, y: 5, width: 10, height: 10 },
      ],
      files: { oldfile: "ステージ/画像/旧.png", pasted: "どこか/貼った.png" },
      rawFiles: { pasted: { mimeType: "image/png", dataURL: "data:..." } },
    };
    const merged = mergeAutoElements(old, scene);
    expect(merged.elements.some((e) => e.id === "abcd1234")).toBe(true);
    expect(merged.elements.some((e) => e.id === "mm-note-spots" || e.id === "mm-spot-label-0")).toBe(false);
    for (const e of merged.elements.filter((x) => x.type === "text")) expect(e.id).toMatch(/^[A-Za-z0-9_-]{8}$/);
    expect(merged.elements.some((e) => e.id === "mmN-spot")).toBe(true);
    expect(merged.files.pasted).toBe("どこか/貼った.png");
    expect(merged.files.oldfile).toBeUndefined(); // 旧い mm の画像の fileId は捨てる
    expect(Object.values(merged.files)).toContain("ステージ/画像/アセント-攻撃.png");
    expect(merged.rawFiles).toEqual(old.rawFiles);
  });
  it("新形式の描画は、旧形式の作り直しをせず、動かした位置を残す", () => {
    const moved: Scene = { elements: scene.elements.map((e) => (e.id === "mmN-spot" ? { ...e, x: 4321 } : e)), files: scene.files };
    expect(mergeAutoElements(moved, scene).elements.find((e) => e.id === "mmN-spot")?.x).toBe(4321);
  });
});

describe("ダークモード・ノーマルモードで文字が読める(T-0406)", () => {
  const scene = buildMapScene(input);
  const drawing = (md: string) => JSON.parse(md.slice(md.indexOf("```json\n") + 8, md.indexOf("\n```\n%%"))) as { appState: { viewBackgroundColor: string }; elements: Record<string, unknown>[] };
  it("キャンバスの背景は白(Excalidraw がダークモードで自動で反転する)。文字の色と同じにしない", () => {
    const d = drawing(buildExcalidrawMd(scene));
    expect(d.appState.viewBackgroundColor).toBe("#ffffff");
    for (const e of scene.elements.filter((x) => x.type === "text" && !x.id.startsWith("mmL"))) expect(e.strokeColor).not.toBe(d.appState.viewBackgroundColor);
  });
  it("地点名は、画像の上でも読めるよう、反転しても対比が保たれる濃い色の台(四角)の上に、明るい文字で置く", () => {
    const labels = scene.elements.filter((e) => e.type === "text" && e.id.startsWith("mmL"));
    expect(labels.length).toBeGreaterThan(0);
    for (const t of labels) {
      expect(t.strokeColor).toBe("#f1f3f5");
      const box = scene.elements.find((e) => e.id === t.id.replace("mmL", "mmB"));
      expect(box).toMatchObject({ type: "rectangle", backgroundColor: "#1e1e1e" });
      expect(box!.id).toMatch(/^[A-Za-z0-9_-]{8}$/);
      expect(box!.x as number).toBeLessThanOrEqual(t.x as number);
      expect(box!.y as number).toBeLessThanOrEqual(t.y as number);
      expect((box!.x as number) + (box!.width as number)).toBeGreaterThanOrEqual((t.x as number) + (t.width as number));
      expect((box!.y as number) + (box!.height as number)).toBeGreaterThanOrEqual((t.y as number) + (t.height as number));
    }
  });
  it("台は、文字より先(奥)に並ぶ(文字が台に隠れない)", () => {
    const ids = scene.elements.map((e) => e.id);
    for (const t of scene.elements.filter((e) => e.type === "text" && e.id.startsWith("mmL"))) {
      expect(ids.indexOf(t.id.replace("mmL", "mmB"))).toBeLessThan(ids.indexOf(t.id));
    }
  });
  it("参考の戦いの文字は、薄い色の枠の上に濃い文字(枠と同じ色にしない)", () => {
    for (const t of scene.elements.filter((e) => e.id.startsWith("mmAtxt"))) {
      const box = scene.elements.find((e) => e.id === t.id.replace("mmAtxt", "mmAbox"))!;
      expect(t.strokeColor).not.toBe(box.backgroundColor);
    }
  });
  it("以前の描画(背景が #1e1e1e・台のない地点名)は、更新で新しい色・台に作り直す。あなたが描いた要素は残す", () => {
    const oldScene: Scene = {
      elements: [
        ...scene.elements.filter((e) => !e.id.startsWith("mmB")),
        { id: "abcd1234", type: "arrow", x: 5, y: 5, width: 10, height: 10 },
      ],
      files: scene.files,
      appState: { gridSize: null, viewBackgroundColor: "#1e1e1e" },
    };
    const merged = mergeAutoElements(oldScene, scene);
    expect(merged.appState?.viewBackgroundColor).toBe("#ffffff");
    expect(merged.elements.some((e) => e.id.startsWith("mmB"))).toBe(true);
    expect(merged.elements.some((e) => e.id === "abcd1234")).toBe(true);
  });
  it("台のある新形式の描画は、更新で背景の色を変えない(あなたが選んだ色として残す)", () => {
    const mine: Scene = { ...scene, appState: { gridSize: null, viewBackgroundColor: "#ffeedd" } };
    expect(mergeAutoElements(mine, scene).appState?.viewBackgroundColor).toBe("#ffeedd");
    const dark: Scene = { ...scene, appState: { gridSize: null, viewBackgroundColor: "#1e1e1e" } };
    expect(mergeAutoElements(dark, scene).appState?.viewBackgroundColor).toBe("#1e1e1e");
  });
});
