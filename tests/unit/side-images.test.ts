// ステージの画像を、攻撃(オフェンス)用と防衛(ディフェンス)用の二種類にする(T-0408)
import { describe, expect, it } from "vitest";
import { buildMapCanvas } from "../../src/canvas/builder";
import { buildExcalidrawMd, buildMapScene, mergeAutoElements, parseExcalidrawMd } from "../../src/canvas/excalidraw";
import { parseMaps } from "../../src/canvas/mapdata";
import { defaultSettings } from "../../src/settings/settings";
import { ensureMapImage, ensureStageCanvas, stagePaths, type StageEnv } from "../../src/shell/stage";

const API = { data: [{ displayName: "アセント", uuid: "u", displayIcon: "https://x/icon.png", stylizedBackgroundImage: "https://x/bg.png", premierBackgroundImage: null, splash: null, xMultiplier: 0.0001, yMultiplier: -0.0001, xScalarToAdd: 0.5, yScalarToAdd: 0.5, callouts: [{ regionName: "Tree", superRegionName: "Mid", location: { x: 3000, y: 2000 } }] }] };
const info = parseMaps(API)[0];

function env(over: Partial<StageEnv> = {}) {
  const text: Record<string, string> = {};
  const bin: Record<string, number> = {};
  const composed: { rotate: boolean | undefined }[] = [];
  const e: StageEnv = {
    fetchJson: async () => API,
    fetchBinary: async () => new ArrayBuffer(8),
    composeImage: async (bg, icon, rotate) => { composed.push({ rotate }); return new ArrayBuffer((bg?.byteLength ?? 0) + icon.byteLength + (rotate ? 1 : 0)); },
    exists: async (p) => p in text || p in bin,
    readText: async (p) => text[p],
    writeText: async (p, c) => { text[p] = c; },
    writeBinary: async (p, d) => { bin[p] = d.byteLength; },
    ensureFolder: async () => {},
    ...over,
  };
  return { e, text, bin, composed };
}
const X = { ...defaultSettings(), stageFormat: "excalidraw" as const };
const S = { ...defaultSettings(), stageFormat: "canvas" as const };

describe("パス", () => {
  it("攻撃用・防衛用の画像の場所を、画像フォルダに決める", () => {
    const p = stagePaths(defaultSettings(), "アセント");
    expect(p.pngAtk).toBe("ステージ/画像/アセント-攻撃.png");
    expect(p.pngDef).toBe("ステージ/画像/アセント-防衛.png");
  });
});

describe("画像の生成", () => {
  it("攻撃用と防衛用の二種類を作る。防衛用は、攻撃用を 180 度回した向き(合成に rotate を渡す)", async () => {
    const m = env();
    await ensureStageCanvas(m.e, X, "アセント", []);
    const p = stagePaths(X, "アセント");
    expect(p.pngAtk in m.bin).toBe(true);
    expect(p.pngDef in m.bin).toBe(true);
    expect(m.composed).toEqual([{ rotate: false }, { rotate: true }]);
    expect(m.bin[p.pngDef]).not.toBe(m.bin[p.pngAtk]);
  });
  it("どちらかがなければ、足りないほうだけ作る。そろっていれば作らない", async () => {
    const m = env();
    const p = stagePaths(X, "アセント");
    m.bin[p.pngAtk] = 1;
    m.text[p.svg] = "<svg/>";
    await ensureStageCanvas(m.e, X, "アセント", []);
    expect(m.composed).toEqual([{ rotate: true }]);
    expect(m.bin[p.pngAtk]).toBe(1); // 触らない
    const before = m.composed.length;
    await ensureStageCanvas(m.e, X, "アセント", []);
    expect(m.composed.length).toBe(before);
  });
  it("合成できない環境では、攻撃用はミニマップだけを使い、防衛用は回せないので作らず、理由を伝える", async () => {
    const m = env({ composeImage: undefined });
    const r = await ensureStageCanvas(m.e, X, "アセント", []);
    const p = stagePaths(X, "アセント");
    expect(p.pngAtk in m.bin).toBe(true);
    expect(p.pngDef in m.bin).toBe(false);
    expect(r.warnings.join("")).toContain("防衛");
  });
  it("試合の記録のマップ画像(ノートの埋め込み)は、攻撃用を使う", async () => {
    const m = env();
    const r = await ensureMapImage(m.e, defaultSettings(), "アセント");
    expect(r.path).toBe(stagePaths(defaultSettings(), "アセント").pngAtk);
  });
});

describe("Excalidraw のステージ", () => {
  const input = { map: "アセント", info, image: "ステージ/画像/アセント-攻撃.png", imageDefense: "ステージ/画像/アセント-防衛.png", spotsPath: "ステージ/アセント/定点.md", tacticsPath: "ステージ/アセント/基本戦術.md", refs: [] };
  const scene = buildMapScene(input);
  const by = (id: string) => scene.elements.find((e) => e.id === id)!;
  it("攻撃用の画像(これまでの位置)と、その下に防衛用の画像を置く。どちらも別のファイル", () => {
    const a = by("mm-img");
    const d = by("mm-imgD");
    expect(a).toMatchObject({ type: "image", x: -450, y: -450, width: 900, height: 900 });
    expect(d).toMatchObject({ type: "image", x: -450, width: 900, height: 900 });
    expect(d.y as number).toBeGreaterThanOrEqual((a.y as number) + 900);
    expect(a.fileId).not.toBe(d.fileId);
    expect(Object.values(scene.files).sort()).toEqual(["ステージ/画像/アセント-攻撃.png", "ステージ/画像/アセント-防衛.png"]);
  });
  it("防衛用の画像の上にも、地点の点と地点名を置く。向きが 180 度逆なので、点の位置も逆(1-x, 1-y)", () => {
    const aDot = by("mm-spot-0");
    const dDot = by("mm-dspot-0");
    expect(dDot).toMatchObject({ type: "ellipse" });
    const a = by("mm-img");
    const d = by("mm-imgD");
    const rel = (e: Record<string, unknown>, img: Record<string, unknown>) => [((e.x as number) + 7 - (img.x as number)) / 900, ((e.y as number) + 7 - (img.y as number)) / 900];
    const [ax, ay] = rel(aDot, a);
    const [dx, dy] = rel(dDot, d);
    expect(dx).toBeCloseTo(1 - ax, 5);
    expect(dy).toBeCloseTo(1 - ay, 5);
    const spotName = info.callouts[0].name;
    const labels = scene.elements.filter((e) => e.type === "text" && e.text === spotName);
    expect(labels).toHaveLength(2);
  });
  it("要素の id は、テキストは8文字。台は文字より先(奥)に並ぶ", () => {
    for (const t of scene.elements.filter((e) => e.type === "text")) expect(t.id).toMatch(/^[A-Za-z0-9_-]{8}$/);
    const ids = scene.elements.map((e) => e.id);
    for (const t of scene.elements.filter((e) => e.type === "text" && /^mm[LM]/.test(e.id))) {
      const boxId = t.id.replace(/^mmL/, "mmB").replace(/^mmM/, "mmC");
      expect(ids.indexOf(boxId)).toBeGreaterThanOrEqual(0);
      expect(ids.indexOf(boxId)).toBeLessThan(ids.indexOf(t.id));
    }
  });
  it("防衛用の画像がなければ(まだ作れていない)、攻撃用だけで作る", () => {
    const only = buildMapScene({ ...input, imageDefense: undefined });
    expect(only.elements.some((e) => e.id === "mm-imgD" || e.id.startsWith("mm-dspot-"))).toBe(false);
  });
  it("書き出し・読み込みの往復と、プラグインの正規表現で、テキストがすべて見つかり、埋め込みファイルは二つ", () => {
    const md = buildExcalidrawMd(scene);
    expect(parseExcalidrawMd(md)!.elements.length).toBe(scene.elements.length);
    const section = md.slice(md.indexOf("## Text Elements\n") + 17, md.indexOf("## Embedded Files"));
    expect([...section.matchAll(/\s\^(.{8})[\n]+/g)].length).toBe(scene.elements.filter((e) => e.type === "text").length);
    expect([...md.matchAll(/([\w\d]*):\s*!?\[\[([^\]]*)]]\s*(\{[^}]*})?\n/gm)]).toHaveLength(2);
  });
  it("攻撃用だけの昔の描画は、更新で防衛用の画像と点を足す。あなたが描いた要素と、動かした位置は残す", () => {
    const old = buildMapScene({ ...input, imageDefense: undefined });
    const moved = { ...old, elements: [...old.elements.map((e) => (e.id === "mm-spot-0" ? { ...e, x: 4321 } : e)), { id: "abcd1234", type: "arrow", x: 5, y: 5, width: 1, height: 1 }] };
    const merged = mergeAutoElements(moved, scene);
    expect(merged.elements.some((e) => e.id === "mm-imgD")).toBe(true);
    expect(merged.elements.some((e) => e.id === "mm-dspot-0")).toBe(true);
    expect(merged.elements.find((e) => e.id === "mm-spot-0")?.x).toBe(4321);
    expect(merged.elements.some((e) => e.id === "abcd1234")).toBe(true);
    expect(Object.values(merged.files)).toContain("ステージ/画像/アセント-防衛.png");
  });
});

describe("Canvas のステージ", () => {
  it("攻撃用の画像と、防衛用の画像を別のノードで置く", () => {
    const c = buildMapCanvas({ map: "アセント", images: { png: "ステージ/画像/アセント-攻撃.png", pngDef: "ステージ/画像/アセント-防衛.png", svg: "ステージ/画像/アセント-骨組み.svg" }, spotsPath: "a.md", tacticsPath: "b.md", refs: [] });
    expect(c.nodes.find((n) => n.id === "mm-img-png")).toMatchObject({ file: "ステージ/画像/アセント-攻撃.png" });
    expect(c.nodes.find((n) => n.id === "mm-img-def")).toMatchObject({ type: "file", file: "ステージ/画像/アセント-防衛.png", width: 900, height: 900 });
  });
  it("ensureStageCanvas(Canvas 形式)も、二種類の画像を作ってキャンバスに入れる", async () => {
    const m = env();
    await ensureStageCanvas(m.e, S, "アセント", []);
    const p = stagePaths(S, "アセント");
    const canvas = JSON.parse(m.text[p.canvas]);
    expect(canvas.nodes.some((n: { id: string }) => n.id === "mm-img-def")).toBe(true);
    expect(p.pngDef in m.bin).toBe(true);
  });
});
