// ステージの描画(.excalidraw.md)の中身(要素・配置・色)を変えたら、STAGE_FORMAT を上げ忘れないようにする(T-0444)
// 上げ忘れると、古い形式の描画が自動で更新されず、削除して作り直す手間が出る(T-0431 などで実際に起きた)。
import { describe, expect, it } from "vitest";
import { buildExcalidrawMd, buildMapScene, parseExcalidrawMd, STAGE_FORMAT, stageFormatOf } from "../../src/canvas/excalidraw";
import { parseMaps } from "../../src/canvas/mapdata";
import { memoKey } from "../../src/canvas/card-text";
import { describeMissingReferences, groupReferences, selectReferences } from "../../src/canvas/reference";
import { parseRounds } from "../../src/core/rounds";
import type { MatchPoint } from "../../src/graph/types";
import { defaultSettings } from "../../src/settings/settings";
import { migrateStageFiles, stagePaths, type StageEnv } from "../../src/shell/stage";

const API = { data: [{ displayName: "アセント", uuid: "u", displayIcon: "https://x/icon.png", stylizedBackgroundImage: "https://x/bg.png", premierBackgroundImage: null, splash: null, xMultiplier: 0.0001, yMultiplier: -0.0001, xScalarToAdd: 0.5, yScalarToAdd: 0.5, callouts: [{ regionName: "Tree", superRegionName: "Mid", location: { x: 3000, y: 2000 } }, { regionName: "Heaven", superRegionName: "A", location: { x: 1000, y: -2000 } }] }] };
const info = parseMaps(API)[0];
const pt = (n: number, v: object = {}): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, map: "アセント", result: "VICTORY", score_ally: 13, score_enemy: 11, ps: 100, rounds: parseRounds("A+ D+ A- D-")!, ...v } as MatchPoint["values"], team: [{ ps: 100 }], enemy: [{ ps: 100 }] } as MatchPoint);
const POINTS = [pt(1, { score_enemy: 4 }), pt(2)];
const refs = selectReferences(POINTS, "アセント");
const statsImages = () => Object.fromEntries(groupReferences(refs).map((g) => [memoKey(g.point), `ステージ/画像/参考/アセント-Day${g.point.day}-${g.point.matchNumber}戦目.svg`]));
const scene = () => buildMapScene({ map: "アセント", info, statsImages: statsImages(), image: "ステージ/画像/アセント-攻撃.png", imageDefense: "ステージ/画像/アセント-防衛.png", spotsPath: "ステージ/アセント/定点.md", tacticsPath: "ステージ/アセント/基本戦術.md", commonPath: "ベストプラクティス/共通.md", refs, refNote: describeMissingReferences(POINTS, "アセント", refs) });

/** 描画の中身の署名: 要素の id・種類・位置・大きさ・色・文章(乱数の種などは入れない)。 */
function signature(): string {
  const rows = scene().elements.map((e) => [e.id, e.type, e.x, e.y, e.width, e.height, e.strokeColor, e.backgroundColor, e.strokeWidth, e.text ?? ""].join("|"));
  let h = 2166136261;
  for (const ch of rows.join("\n")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
/**
 * 形式のバージョンごとの署名。描画の中身(要素・配置・色・文章)を変えると、署名が変わってこのテストが落ちる。
 * 落ちたら、STAGE_FORMAT を 1 つ上げ、新しい署名をここに足す(古い形式の描画が、起動時に自動で更新される)。
 */
const SIGNATURES: Record<number, string> = {
  4: "561253a8",
  5: "9f520de6",
  6: "2fb2c9f6",
};

describe("描画の形式のバージョン(上げ忘れの検知)", () => {
  it("描画の中身が、いまの STAGE_FORMAT の署名と同じ。違うなら、中身を変えたのに STAGE_FORMAT を上げていない", () => {
    expect(SIGNATURES[STAGE_FORMAT], `STAGE_FORMAT=${STAGE_FORMAT} の署名がない。署名は ${signature()}`).toBeDefined();
    expect(signature(), "ステージの描画の中身(要素・配置・色・文章)が変わっています。STAGE_FORMAT を 1 つ上げ、新しい署名を SIGNATURES に足してください(古い形式の描画が自動で更新されます)").toBe(SIGNATURES[STAGE_FORMAT]);
  });
  it("作った描画には、いまの STAGE_FORMAT が記録される", () => {
    expect(stageFormatOf(parseExcalidrawMd(buildExcalidrawMd(scene()))!)).toBe(STAGE_FORMAT);
  });
});

describe("1つ前の形式の描画も、自動で更新される", () => {
  const S = { ...defaultSettings(), stageFormat: "excalidraw" as const };
  const p = stagePaths(S, "アセント");
  it("形式が STAGE_FORMAT より古い(記録が 1 つ前の)描画は、起動時の更新の対象になり、現在の形式になる", async () => {
    const cur = scene();
    // 1つ前の形式の描画: 囲み(mmAfr...)がなく、形式の記録が 1 つ前
    const old = { elements: cur.elements.filter((e) => !e.id.startsWith("mmAfr")).map((e) => (e.id === "mm-img" ? { ...e, customData: { mmFormat: STAGE_FORMAT - 1 } } : e)), files: cur.files };
    const text: Record<string, string> = { [p.excalidraw]: buildExcalidrawMd(old) };
    const bin: Record<string, number> = { [p.pngAtk]: 1, [p.pngDef]: 1 };
    const writes: string[] = [];
    const e: StageEnv = {
      fetchJson: async () => API, fetchBinary: async () => new ArrayBuffer(8),
      exists: async (x) => x in text || x in bin || x === "ステージ/",
      readText: async (x) => text[x], writeText: async (x, c) => { text[x] = c; writes.push(x); }, writeBinary: async (x, d) => { bin[x] = d.byteLength; }, ensureFolder: async () => {},
      listFiles: async (folder) => Object.keys(text).filter((f) => f.startsWith(folder)),
    };
    const r = await migrateStageFiles(e, S, POINTS);
    expect(r.updated).toEqual([p.excalidraw]);
    const after = parseExcalidrawMd(text[p.excalidraw])!;
    expect(stageFormatOf(after)).toBe(STAGE_FORMAT);
    expect(after.elements.some((x) => x.id === "mmAfrAtR")).toBe(true); // 囲みが足される
  });
});
