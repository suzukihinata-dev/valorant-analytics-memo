// 同じ試合が複数の条件で選ばれたらカードをまとめる / 古い形式の描画を自動で更新する(T-0417)
import { describe, expect, it } from "vitest";
import { buildMapCanvas } from "../../src/canvas/builder";
import { buildExcalidrawMd, buildMapScene, mergeAutoElements, parseExcalidrawMd, STAGE_FORMAT, stageFormatOf, type Scene } from "../../src/canvas/excalidraw";
import { parseMaps } from "../../src/canvas/mapdata";
import { groupReferences, selectReferences } from "../../src/canvas/reference";
import { parseRounds } from "../../src/core/rounds";
import type { MatchPoint } from "../../src/graph/types";
import { defaultSettings } from "../../src/settings/settings";
import { migrateStageFiles, stagePaths, type StageEnv } from "../../src/shell/stage";

const API = { data: [{ displayName: "アセント", uuid: "u", displayIcon: "https://x/icon.png", stylizedBackgroundImage: "https://x/bg.png", premierBackgroundImage: null, splash: null, xMultiplier: 0.0001, yMultiplier: -0.0001, xScalarToAdd: 0.5, yScalarToAdd: 0.5, callouts: [{ regionName: "Tree", superRegionName: "Mid", location: { x: 3000, y: 2000 } }] }] };
const info = parseMaps(API)[0];
const pt = (n: number, v: object = {}): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, map: "アセント", result: "VICTORY", score_ally: 13, score_enemy: 11, ps: 100, k: 10, d: 10, a: 5, rounds: parseRounds("A+ D+ A- D-")!, ...v } as MatchPoint["values"], team: [{ ps: 100 }], enemy: [{ ps: 100 }] } as MatchPoint);
const input = (refs: ReturnType<typeof selectReferences>) => ({ map: "アセント", info, image: "ステージ/画像/アセント-攻撃.png", imageDefense: "ステージ/画像/アセント-防衛.png", spotsPath: "ステージ/アセント/定点.md", tacticsPath: "ステージ/アセント/基本戦術.md", refs });

describe("同じ試合は、まとめて1枚のカード", () => {
  const one = selectReferences([pt(1)], "アセント"); // 1試合だけ: すべての条件(勝ちの観点)で同じ試合が選ばれる
  it("groupReferences: 試合ごとにまとめ、条件(防衛→攻撃、観点の順)を並べる", () => {
    expect(one.length).toBeGreaterThan(1);
    const g = groupReferences(one);
    expect(g).toHaveLength(1);
    expect(g[0].point.matchNumber).toBe(1);
    expect(g[0].entries).toHaveLength(one.length);
    expect(g[0].entries.map((e) => `${e.side}${e.category}`)).toEqual(one.map((e) => `${e.side}${e.category}`));
  });
  it("別の試合が選ばれた条件は、別のカード(最初に出てきた順)", () => {
    const refs = selectReferences([pt(1, { score_enemy: 4 }), pt(2, { score_enemy: 5 }), pt(3, { result: "DEFEAT", score_ally: 4, score_enemy: 13 })], "アセント");
    const g = groupReferences(refs);
    expect(g.length).toBeGreaterThan(1);
    expect(new Set(g.map((x) => x.point.matchNumber)).size).toBe(g.length);
    expect(g.reduce((n, x) => n + x.entries.length, 0)).toBe(refs.length);
  });
  it("Excalidraw: 試合ごとに1枚(同じ試合のリンクを何度も出さない)。条件は1枚の中に並べる", () => {
    const scene = buildMapScene(input(one));
    const cards = scene.elements.filter((e) => e.type === "text" && e.id.startsWith("mmAtxt"));
    expect(cards).toHaveLength(1);
    const t = String(cards[0].text);
    expect(t.match(/\[\[/g)).toHaveLength(1);
    for (const e of one) expect(t).toContain(`${e.side === "D" ? "防衛" : "攻撃"} ${e.category}.`);
    expect(scene.elements.filter((e) => e.type === "rectangle" && e.id.startsWith("mmAbox"))).toHaveLength(1);
    expect(cards[0].id).toMatch(/^[A-Za-z0-9_-]{8}$/);
  });
  it("Excalidraw: カードは、条件の数に合わせて高さが変わり、重ならない", () => {
    const refs = selectReferences([pt(1, { score_enemy: 4 }), pt(2, { score_enemy: 5 }), pt(3, { result: "DEFEAT", score_ally: 4, score_enemy: 13 })], "アセント");
    const boxes = buildMapScene(input(refs)).elements.filter((e) => e.type === "rectangle" && e.id.startsWith("mmAbox")).sort((a, b) => (a.y as number) - (b.y as number));
    expect(boxes.length).toBeGreaterThan(1);
    for (let i = 1; i < boxes.length; i++) expect(boxes[i].y as number).toBeGreaterThanOrEqual((boxes[i - 1].y as number) + (boxes[i - 1].height as number));
  });
  it("近いだけの条件には「(条件に最も近い試合)」を、その条件の行に添える", () => {
    const refs = selectReferences([pt(1), pt(2, { score_enemy: 8 })], "アセント");
    const t = buildMapScene(input(refs)).elements.filter((e) => e.id.startsWith("mmAtxt")).map((e) => String(e.text)).join("\n");
    expect(t).toMatch(/大勝した試合.*条件に最も近い試合/);
  });
  it("Canvas も試合ごとに1枚", () => {
    const c = buildMapCanvas({ map: "アセント", images: {}, spotsPath: "s.md", tacticsPath: "t.md", refs: one });
    const cards = c.nodes.filter((n) => n.id.startsWith("mm-auto-ref-"));
    expect(cards).toHaveLength(1);
    expect(cards[0].text?.match(/\[\[/g)).toHaveLength(1);
    for (const e of one) expect(cards[0].text).toContain(`${e.side === "D" ? "防衛" : "攻撃"} ${e.category}.`);
  });
});

describe("形式のバージョン", () => {
  const scene = buildMapScene(input([]));
  it("画像の要素に、形式のバージョン(customData.mmFormat)を記録する。Excalidraw が保存し直しても残る", () => {
    expect(scene.elements.find((e) => e.id === "mm-img")?.customData).toEqual({ mmFormat: STAGE_FORMAT });
    expect(stageFormatOf(scene)).toBe(STAGE_FORMAT);
    const reread = parseExcalidrawMd(buildExcalidrawMd(scene))!;
    expect(stageFormatOf(reread)).toBe(STAGE_FORMAT);
  });
  it("記録のない(古い)描画は 0。画像がない描画も 0", () => {
    expect(stageFormatOf({ elements: scene.elements.map((e) => (e.id === "mm-img" ? { ...e, customData: undefined } : e)), files: scene.files })).toBe(0);
    expect(stageFormatOf({ elements: [], files: {} })).toBe(0);
  });
  it("更新(merge)で、記録を現在のバージョンにする。画像の位置など、あなたが動かしたものは変えない", () => {
    const old: Scene = { elements: scene.elements.map((e) => (e.id === "mm-img" ? { ...e, customData: undefined, x: 123 } : e)), files: scene.files };
    const merged = mergeAutoElements(old, scene);
    const img = merged.elements.find((e) => e.id === "mm-img")!;
    expect(img.customData).toEqual({ mmFormat: STAGE_FORMAT });
    expect(img.x).toBe(123);
  });
  it("以前の形式の参考の戦いのカード(防衛・攻撃の条件ごと。mmAtxtD1 など)は、更新で、まとめたカードに置き換わる。あなたの要素は残す", () => {
    const refs = selectReferences([pt(1)], "アセント");
    const fresh = buildMapScene(input(refs));
    const oldCards = [
      { id: "mmAheadD", type: "text", x: 550, y: -500, width: 1, height: 1, text: "防衛 参考になる戦い" },
      { id: "mmAboxD1", type: "rectangle", x: 550, y: -450, width: 1000, height: 130 },
      { id: "mmAtxtD1", type: "text", x: 570, y: -440, width: 960, height: 50, text: "防衛 1. ..." },
      { id: "mmAtxtA2", type: "text", x: 570, y: 600, width: 960, height: 50, text: "攻撃 2. ..." },
    ];
    const existing: Scene = { elements: [...fresh.elements.filter((e) => !e.id.startsWith("mmA")), ...oldCards, { id: "abcd1234", type: "arrow", x: 1, y: 1, width: 1, height: 1 }], files: fresh.files };
    const merged = mergeAutoElements(existing, fresh);
    expect(merged.elements.some((e) => ["mmAheadD", "mmAboxD1", "mmAtxtD1", "mmAtxtA2"].includes(e.id))).toBe(false);
    expect(merged.elements.filter((e) => e.id.startsWith("mmAtxt"))).toHaveLength(1);
    expect(merged.elements.some((e) => e.id === "abcd1234")).toBe(true);
  });
});

describe("古い形式の描画の自動更新", () => {
  const S = { ...defaultSettings(), stageFormat: "excalidraw" as const };
  const p = stagePaths(S, "アセント");
  const POINTS = [pt(1)];
  /** 古い形式(形式の記録なし・以前のカード・防衛用の画像なし)の描画を、Vault にあるものとして用意する */
  const oldMd = () => {
    const refs = selectReferences(POINTS, "アセント");
    const fresh = buildMapScene({ ...input(refs), imageDefense: undefined });
    const elements = [
      ...fresh.elements.filter((e) => !e.id.startsWith("mmA")).map((e) => (e.id === "mm-img" ? { ...e, customData: undefined } : e)),
      { id: "mmAtxtD1", type: "text", x: 570, y: -440, width: 960, height: 50, text: "防衛 1. 古いカード" },
      { id: "abcd1234", type: "arrow", x: 5, y: 5, width: 10, height: 10 },
    ];
    return buildExcalidrawMd({ elements, files: fresh.files });
  };
  function env(files: Record<string, string>, over: Partial<StageEnv> = {}) {
    const text = { ...files };
    const bin: Record<string, number> = { [p.pngAtk]: 1, [p.pngDef]: 1 };
    const writes: string[] = [];
    const e: StageEnv = {
      fetchJson: async () => API,
      fetchBinary: async () => new ArrayBuffer(8),
      composeImage: async (bg, icon) => new ArrayBuffer(icon.byteLength),
      exists: async (path) => path in text || path in bin || path === "ステージ/",
      readText: async (path) => text[path],
      writeText: async (path, c) => { text[path] = c; writes.push(path); },
      writeBinary: async (path, d) => { bin[path] = d.byteLength; },
      ensureFolder: async () => {},
      listFiles: async (folder) => Object.keys(text).filter((f) => f.startsWith(folder)),
      ...over,
    };
    return { e, text, writes };
  }
  it("古い形式の描画を見つけて、自動で更新する(カードをまとめ、形式の記録を付け、防衛用の画像と点を足す)。あなたの要素は残す", async () => {
    const m = env({ [p.excalidraw]: oldMd() });
    const r = await migrateStageFiles(m.e, S, POINTS);
    expect(r.updated).toEqual([p.excalidraw]);
    const scene = parseExcalidrawMd(m.text[p.excalidraw])!;
    expect(stageFormatOf(scene)).toBe(STAGE_FORMAT);
    expect(scene.elements.some((e) => e.id === "mmAtxtD1")).toBe(false);
    expect(scene.elements.filter((e) => e.id.startsWith("mmAtxt"))).toHaveLength(1);
    expect(scene.elements.some((e) => e.id === "abcd1234")).toBe(true);
    expect(scene.elements.some((e) => e.id === "mm-imgD")).toBe(true);
    expect(scene.elements.some((e) => e.id.startsWith("mm-dspot-"))).toBe(true); // 点は、API の地点のデータから足す
  });
  it("新しい形式の描画は、書き直さない(起動のたびにファイルを触らない)", async () => {
    const m = env({ [p.excalidraw]: oldMd() });
    await migrateStageFiles(m.e, S, POINTS);
    m.writes.length = 0;
    const again = await migrateStageFiles(m.e, S, POINTS);
    expect(again.updated).toEqual([]);
    expect(m.writes).toEqual([]);
  });
  it("開いている描画は、更新しない(編集中に書き換えない)", async () => {
    const m = env({ [p.excalidraw]: oldMd() });
    const r = await migrateStageFiles(m.e, S, POINTS, { isOpen: (path) => path === p.excalidraw });
    expect(r.updated).toEqual([]);
    expect(m.writes).toEqual([]);
  });
  it("読み取れない描画・ステージのフォルダの外・描画以外のファイルは、触らない。一覧を出せない環境では何もしない", async () => {
    const m = env({ [p.excalidraw]: "壊れたファイル", "ステージ/アセント/定点.md": "# 定点", "ほか/アセント.excalidraw.md": oldMd() });
    const r = await migrateStageFiles(m.e, S, POINTS);
    expect(r.updated).toEqual([]);
    expect(m.writes).toEqual([]);
    expect((await migrateStageFiles(env({ [p.excalidraw]: oldMd() }, { listFiles: undefined }).e, S, POINTS)).updated).toEqual([]);
  });
  it("Canvas 形式の設定のときは、何もしない", async () => {
    const m = env({ [p.excalidraw]: oldMd() });
    expect((await migrateStageFiles(m.e, { ...S, stageFormat: "canvas" }, POINTS)).updated).toEqual([]);
  });
  it("1つ失敗しても、ほかは更新する(失敗は warnings に)", async () => {
    const p2 = stagePaths(S, "ヘイヴン");
    const m = env({ [p.excalidraw]: oldMd(), [p2.excalidraw]: oldMd() }, { writeText: async (path, c) => { if (path === p2.excalidraw) throw new Error("locked"); } });
    const r = await migrateStageFiles(m.e, S, POINTS);
    expect(r.warnings.join("")).toContain("ヘイヴン");
  });
});
