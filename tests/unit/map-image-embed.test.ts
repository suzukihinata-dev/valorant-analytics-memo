// 試合の記録時に、マップの画像を N戦目の直下に埋め込む(T-0354)
import { describe, expect, it } from "vitest";
import { renderMatchBlock, splitMatches } from "../../src/core/note";
import { saveMatch } from "../../src/shell/commands";
import { defaultSettings } from "../../src/settings/settings";
import { ensureMapImage, mapImageEmbed, stagePaths, type StageEnv } from "../../src/shell/stage";
import { buildMatchMarkdown, createInitialState, defaultTemplates } from "../../src/wizard/flow";
import { INPUT, memoryStore } from "../acceptance/helpers";

const API = { data: [{ displayName: "アセント", uuid: "u", displayIcon: "https://x/icon.png", stylizedBackgroundImage: "https://x/bg.png", premierBackgroundImage: null, splash: null, xMultiplier: 0, yMultiplier: 0, xScalarToAdd: 0, yScalarToAdd: 0, callouts: [] }] };
const IMG = "ステージ/画像/アセント-背景付き.png";

describe("画像の埋め込み", () => {
  it("mapImageEmbed: Obsidian の埋め込み(幅つき)", () => {
    expect(mapImageEmbed(IMG)).toBe(`![[${IMG}|360]]`);
  });
  it("renderMatchBlock: `## N戦目` の直下に埋め込む。なければ今までどおり", () => {
    const md = renderMatchBlock(2, "ps: 1", "", "", "", mapImageEmbed(IMG));
    expect(md.split("\n").slice(0, 3)).toEqual(["## 2戦目", `![[${IMG}|360]]`, "### 試合結果"]);
    expect(renderMatchBlock(2, "ps: 1", "").split("\n")[1]).toBe("### 試合結果");
  });
  it("埋め込みがあっても、試合の切り出し(scoreboard・振り返り)は変わらない", () => {
    const md = renderMatchBlock(1, "ps: 7", "良かった", "", "", mapImageEmbed(IMG));
    expect(splitMatches(md)[0].scoreboardBody).toBe("ps: 7");
  });
  it("buildMatchMarkdown に画像のパスを渡すと、直下に入る", () => {
    const st = { ...createInitialState([], 3), step: "confirm" as const, scoreboard: { ...INPUT, map: "アセント" } };
    expect(buildMatchMarkdown(st, defaultTemplates(), IMG).split("\n")[1]).toBe(`![[${IMG}|360]]`);
    expect(buildMatchMarkdown(st, defaultTemplates()).split("\n")[1]).toBe("### 試合結果");
  });
  it("saveMatch(追加・置き換え)が、画像を直下に入れて保存する", async () => {
    const files: Record<string, string> = { "試合メモ/Day 1.md": "記入日時: x\n" };
    const st = { ...createInitialState([], 1), step: "confirm" as const, scoreboard: { ...INPUT, map: "アセント" } };
    await saveMatch(memoryStore(files), "試合メモ/Day 1.md", st, defaultSettings(), "append", IMG);
    expect(files["試合メモ/Day 1.md"]).toContain(`## 1戦目\n![[${IMG}|360]]\n### 試合結果`);
    await saveMatch(memoryStore(files), "試合メモ/Day 1.md", { ...st, scoreboard: { ...st.scoreboard, ps: "99" } }, defaultSettings(), "replace", IMG);
    expect(files["試合メモ/Day 1.md"].match(/!\[\[/g)).toHaveLength(1);
    expect(files["試合メモ/Day 1.md"]).toContain("ps: 99");
  });
});

function env(over: Partial<StageEnv> = {}) {
  const bin: Record<string, number> = {};
  const urls: string[] = [];
  const e: StageEnv = {
    fetchJson: async (u) => { urls.push(u); return API; },
    fetchBinary: async (u) => { urls.push(u); return new ArrayBuffer(4); },
    exists: async (p) => p in bin,
    readText: async () => "",
    writeText: async (p, c) => { bin[p] = c.length; },
    writeBinary: async (p, d) => { bin[p] = d.byteLength; },
    ensureFolder: async () => {},
    ...over,
  };
  return { e, bin, urls };
}
describe("ensureMapImage", () => {
  it("画像がなければ公開 API から保存し、そのパスを返す。あれば通信しない", async () => {
    const m = env();
    const r = await ensureMapImage(m.e, defaultSettings(), "アセント");
    expect(r.path).toBe(stagePaths(defaultSettings(), "アセント").pngBg);
    expect(r.path && r.path in m.bin).toBe(true);
    const before = m.urls.length;
    expect((await ensureMapImage(m.e, defaultSettings(), "アセント")).path).toBe(r.path);
    expect(m.urls.length).toBe(before);
  });
  it("取得できなければ path は null(試合の保存は止めない)で、理由を warnings に入れる", async () => {
    const m = env({ fetchJson: async () => { throw new Error("offline"); } });
    const r = await ensureMapImage(m.e, defaultSettings(), "アセント");
    expect(r.path).toBeNull();
    expect(r.warnings.join()).toContain("画像");
    expect((await ensureMapImage(env().e, defaultSettings(), "ないマップ")).path).toBeNull();
  });
  it("マップが空・不明なら何もしない", async () => {
    const m = env();
    expect((await ensureMapImage(m.e, defaultSettings(), "")).path).toBeNull();
    expect((await ensureMapImage(m.e, defaultSettings(), "?")).path).toBeNull();
    expect(m.urls).toHaveLength(0);
  });
});
