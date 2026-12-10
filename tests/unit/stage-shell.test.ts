// ステージのキャンバス・ベストプラクティスのノートの用意(Vault とネットワークはメモリの代役。T-0345)
import { describe, expect, it } from "vitest";
import { bestPracticeEntries, bestPracticePaths, ensureBestPracticeNotes, ensureStageCanvas, stagePaths, type StageEnv } from "../../src/shell/stage";
import { defaultSettings } from "../../src/settings/settings";
import { parseRounds } from "../../src/core/rounds";
import { buildExcalidrawMd, parseExcalidrawMd } from "../../src/canvas/excalidraw";
import type { MatchPoint } from "../../src/graph/types";

const API = { data: [{ displayName: "アセント", uuid: "u", displayIcon: "https://x/icon.png", stylizedBackgroundImage: "https://x/bg.png", premierBackgroundImage: null, splash: null, xMultiplier: 0.0001, yMultiplier: -0.0001, xScalarToAdd: 0.5, yScalarToAdd: 0.4, callouts: [{ regionName: "ツリー", superRegionName: "A", location: { x: 1000, y: 2000 } }] }] };

function env(over: Partial<StageEnv> = {}) {
  const text: Record<string, string> = {};
  const bin: Record<string, number> = {};
  const folders = new Set<string>();
  const urls: string[] = [];
  const e: StageEnv = {
    fetchJson: async (u) => { urls.push(u); return API; },
    fetchBinary: async (u) => { urls.push(u); return new ArrayBuffer(8); },
    composeImage: async (bg, icon) => new ArrayBuffer((bg?.byteLength ?? 0) + icon.byteLength),
    exists: async (p) => p in text || p in bin || folders.has(p),
    readText: async (p) => text[p],
    writeText: async (p, c) => { text[p] = c; },
    writeBinary: async (p, d) => { bin[p] = d.byteLength; },
    ensureFolder: async (p) => { folders.add(p); },
    ...over,
  };
  return { e, text, bin, folders, urls };
}
const S = { ...defaultSettings(), stageFormat: "canvas" as const }; // 既存のテストは Canvas 形式
const X = { ...defaultSettings(), stageFormat: "excalidraw" as const };
const pt = (n: number): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, map: "アセント", result: "VICTORY", score_ally: 13, score_enemy: 4, ps: 120, rounds: parseRounds("A+ D+ D-")! }, team: [{ ps: 100 }], enemy: [{ ps: 100 }] } as MatchPoint);

describe("パス", () => {
  it("ステージごとのノート・キャンバス・画像の場所を、設定のフォルダから決める", () => {
    const p = stagePaths(S, "アセント");
    expect(p.canvas).toBe("ステージ/アセント.canvas");
    expect(p.spots).toBe("ステージ/アセント/定点.md");
    expect(p.tactics).toBe("ステージ/アセント/基本戦術.md");
    expect(p.pngBg).toBe("ステージ/画像/アセント-背景付き.png");
    expect(p.svg).toBe("ステージ/画像/アセント-骨組み.svg");
    expect(bestPracticePaths(S, "アセント", "セージ")).toEqual({ common: "ベストプラクティス/共通.md", pick: "ベストプラクティス/ピック/セージ.md", stageTactics: "ステージ/アセント/基本戦術.md", stageSpots: "ステージ/アセント/定点.md" });
    expect(stagePaths({ ...S, canvasFolder: "場所" }, "X").canvas).toBe("場所/X.canvas");
  });
});
describe("ensureStageCanvas", () => {
  it("ノートの雛形・画像(背景付き PNG と骨組みの SVG)・キャンバスを作る。画像は API から取る", async () => {
    const m = env();
    const r = await ensureStageCanvas(m.e, S, "アセント", [pt(1), pt(2)]);
    const p = stagePaths(S, "アセント");
    expect(r.path).toBe(p.canvas);
    expect(r.warnings).toEqual([]);
    for (const f of [p.spots, p.tactics, p.canvas, p.svg, "ベストプラクティス/共通.md"]) expect(f in m.text).toBe(true);
    expect(p.pngBg in m.bin).toBe(true);
    expect(m.text[p.spots]).toContain("アセント");
    expect(m.text[p.svg]).toContain(">ツリー<");
    const canvas = JSON.parse(m.text[p.canvas]);
    expect(canvas.nodes.some((n: { id: string }) => n.id === "mm-img-png")).toBe(true);
    expect(canvas.nodes.some((n: { id: string }) => n.id.startsWith("mm-auto-ref-"))).toBe(true);
    expect(m.urls.some((u) => u.includes("valorant-api.com/v1/maps"))).toBe(true);
  });
  it("2回目は、あるノート・画像を作り直さず(ネットワークも使わず)、参考の戦いだけを更新し、ユーザーが足したノードは残す", async () => {
    const m = env();
    await ensureStageCanvas(m.e, S, "アセント", [pt(1)]);
    const p = stagePaths(S, "アセント");
    m.text[p.spots] = "自分のメモ";
    const c = JSON.parse(m.text[p.canvas]);
    c.nodes.push({ id: "mine", type: "text", text: "自分", x: 0, y: 3000, width: 100, height: 50 });
    m.text[p.canvas] = JSON.stringify(c);
    const before = m.urls.length;
    await ensureStageCanvas(m.e, S, "アセント", [pt(1), pt(2)]);
    expect(m.text[p.spots]).toBe("自分のメモ");
    expect(m.urls.length).toBe(before);
    const again = JSON.parse(m.text[p.canvas]);
    expect(again.nodes.some((n: { id: string }) => n.id === "mine")).toBe(true);
  });
  it("ネットワークが使えない・マップが API にないときは、画像なしでキャンバスを作り、警告を返す", async () => {
    const m = env({ fetchJson: async () => { throw new Error("offline"); } });
    const r = await ensureStageCanvas(m.e, S, "アセント", []);
    expect(r.warnings.join()).toContain("画像");
    const canvas = JSON.parse(m.text[stagePaths(S, "アセント").canvas]);
    expect(canvas.nodes.some((n: { id: string }) => n.id.startsWith("mm-img-"))).toBe(false);
    expect(canvas.nodes.some((n: { id: string }) => n.id === "mm-note-spots")).toBe(true);
    const none = env();
    expect((await ensureStageCanvas(none.e, S, "ないマップ", [])).warnings.join()).toContain("ないマップ");
  });
  it("画像の合成に失敗したら、ミニマップだけを PNG にする", async () => {
    const m = env({ composeImage: async () => { throw new Error("no canvas"); } });
    const r = await ensureStageCanvas(m.e, S, "アセント", []);
    expect(stagePaths(S, "アセント").pngBg in m.bin).toBe(true);
    expect(r.path).toContain(".canvas");
  });
});
describe("ベストプラクティスのノート", () => {
  it("共通・ピックのノートの雛形を、なければ作る(ステージのノートはキャンバスと共通)", async () => {
    const m = env();
    await ensureBestPracticeNotes(m.e, S, "アセント", "セージ");
    expect(m.text["ベストプラクティス/共通.md"]).toContain("共通");
    expect(m.text["ベストプラクティス/ピック/セージ.md"]).toContain("セージ");
    expect(m.text["ステージ/アセント/基本戦術.md"]).toContain("アセント");
    m.text["ベストプラクティス/共通.md"] = "自分の共通メモ";
    await ensureBestPracticeNotes(m.e, S, "アセント", "セージ");
    expect(m.text["ベストプラクティス/共通.md"]).toBe("自分の共通メモ");
  });
  it("表示する項目(共通・ステージの基本戦術と定点・ピック)の見出しとパスを返す。マップ・エージェントが未選択なら、その項目は出さない", () => {
    expect(bestPracticeEntries(S, "アセント", "セージ").map((x) => x.title)).toEqual(["共通", "ステージ: アセント の基本戦術", "ステージ: アセント の定点", "ピック: セージ"]);
    expect(bestPracticeEntries(S, undefined, "セージ").map((x) => x.title)).toEqual(["共通", "ピック: セージ"]);
    expect(bestPracticeEntries(S, undefined, undefined).map((x) => x.title)).toEqual(["共通"]);
  });
});

describe("Excalidraw 形式(T-0365)", () => {
  it("既定の形式は Excalidraw。パスは <フォルダ>/<マップ>.excalidraw.md", () => {
    expect(defaultSettings().stageFormat).toBe("excalidraw");
    expect(stagePaths(X, "アセント").excalidraw).toBe("ステージ/アセント.excalidraw.md");
  });
  it("なければ、マップ画像・骨組み(点と地点名)・メモへのリンク・参考の戦いを入れた .excalidraw.md を作る。.canvas は作らない", async () => {
    const m = env();
    const r = await ensureStageCanvas(m.e, X, "アセント", [pt(1), pt(2)]);
    const p = stagePaths(X, "アセント");
    expect(r.path).toBe(p.excalidraw);
    expect(p.canvas in m.text).toBe(false);
    const scene = parseExcalidrawMd(m.text[p.excalidraw])!;
    expect(scene.elements.some((e) => e.id === "mm-img")).toBe(true);
    expect(scene.elements.some((e) => e.id === "mm-spot-0")).toBe(true); // コールアウトの点
    expect(scene.elements.some((e) => e.id.startsWith("mm-auto-ref-"))).toBe(true);
    expect(Object.values(scene.files)).toContain(p.pngBg);
    expect(p.pngBg in m.bin).toBe(true);
  });
  it("2回目は、あなたが描いたものを残し、参考の戦いだけを更新する(ネットワークも使わない)", async () => {
    const m = env();
    await ensureStageCanvas(m.e, X, "アセント", [pt(1)]);
    const p = stagePaths(X, "アセント");
    const scene = parseExcalidrawMd(m.text[p.excalidraw])!;
    scene.elements.push({ id: "my-arrow", type: "arrow", x: 1, y: 2, width: 3, height: 4 });
    m.text[p.excalidraw] = buildExcalidrawMd(scene);
    const before = m.urls.length;
    await ensureStageCanvas(m.e, X, "アセント", [pt(1), pt(2)]);
    expect(m.urls.length).toBe(before);
    const again = parseExcalidrawMd(m.text[p.excalidraw])!;
    expect(again.elements.some((e) => e.id === "my-arrow")).toBe(true);
    expect(again.elements.some((e) => e.id === "mm-spot-0")).toBe(true);
  });
  it("既存の描画が読めないときは、書き換えず警告を返す", async () => {
    const m = env();
    await ensureStageCanvas(m.e, X, "アセント", []);
    const p = stagePaths(X, "アセント");
    m.text[p.excalidraw] = "壊れた文書";
    const r = await ensureStageCanvas(m.e, X, "アセント", []);
    expect(m.text[p.excalidraw]).toBe("壊れた文書");
    expect(r.warnings.join()).toContain("読み取れなかった");
  });
  it("ネットワークが使えないときは、画像と骨組みなしで作り、警告を返す", async () => {
    const m = env({ fetchJson: async () => { throw new Error("offline"); } });
    const r = await ensureStageCanvas(m.e, X, "アセント", []);
    expect(r.warnings.join()).toContain("画像");
    const scene = parseExcalidrawMd(m.text[stagePaths(X, "アセント").excalidraw])!;
    expect(scene.elements.some((e) => e.id === "mm-img")).toBe(false);
    expect(scene.elements.some((e) => e.id === "mm-note-spots")).toBe(true);
  });
});
