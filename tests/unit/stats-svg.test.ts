// @vitest-environment happy-dom
// 参考試合の STATS を、SVG の画像(カード・比較表・レーダーチャート)にして、Excalidraw・Canvas に置く(T-0454)
import { describe, expect, it } from "vitest";
import { buildMapCanvas } from "../../src/canvas/builder";
import { cardLines, memoKey } from "../../src/canvas/card-text";
import { buildExcalidrawMd, buildMapScene, mergeAutoElements, parseExcalidrawMd } from "../../src/canvas/excalidraw";
import { parseMaps } from "../../src/canvas/mapdata";
import { groupReferences, selectReferences } from "../../src/canvas/reference";
import { buildStatsSvg, STATS_SVG } from "../../src/canvas/stats-svg";
import { parseRounds } from "../../src/core/rounds";
import { buildMatchCompare, recentMatches } from "../../src/view/card";
import { buildRadarModel, renderRadarSvg } from "../../src/graph/radar";
import type { MatchPoint } from "../../src/graph/types";
import { defaultSettings } from "../../src/settings/settings";
import { ensureStageCanvas, stagePaths, type StageEnv } from "../../src/shell/stage";

const pt = (n: number, v: object = {}): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, map: "アセント", result: "VICTORY", score_ally: 13, score_enemy: 4, agent: "ジェット", mode: "アンレート", ps: 120, acs: 250, k: 20, d: 10, a: 5, dmg_r: 150.5, kill_r: 0.8, death_r: 0.4, trade_r: 0.1, assist_r: 0.3, ability_r: 1.2, rounds: parseRounds("A+ A+ A- D+ D+ D-")!, ...v } as MatchPoint["values"], team: [{ ps: 100 }], enemy: [{ ps: 100 }] } as MatchPoint);
const POINTS = [pt(1), pt(2, { ps: 80, k: 8, d: 12, result: "DEFEAT", score_ally: 6, score_enemy: 13 }), pt(3, { ps: 100 })];
const group = (n: number) => groupReferences(selectReferences(POINTS, "アセント")).find((g) => g.point.matchNumber === n) ?? groupReferences(selectReferences(POINTS, "アセント"))[0];
const compareOf = (n: number) => buildMatchCompare(recentMatches(POINTS, "試合メモ/Day 1.md", n), n, [], "試合メモ/Day 1.md");

describe("buildStatsSvg(STATS の SVG)", () => {
  const g = group(1);
  const svg = buildStatsSvg(g, compareOf(g.point.matchNumber));
  it("画像として単体で読める SVG: xmlns と viewBox があり、Obsidian の CSS 変数(var(--)は使わない)", () => {
    expect(svg.startsWith("<svg xmlns=\"http://www.w3.org/2000/svg\"")).toBe(true);
    expect(svg).toContain(`viewBox="0 0 ${STATS_SVG.width} ${STATS_SVG.height}"`);
    expect(svg).not.toContain("var(--");
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(doc.documentElement.tagName.toLowerCase()).toBe("svg");
  });
  it("Day のカードと同じ内容: 結果・スコア・エージェント・マップ・スタイル、PS・ACS・KDA・K/D、/R などの項目、ラウンドの勝敗", () => {
    for (const t of ["VICTORY", "13-4", "ジェット", "アセント", "アンレート", "PS", "120", "ACS", "250", "KDA", "20/10/5", "K/D", "ダメージ/R", "150.5", "調整済みキル/R", "攻撃", "防衛", "2勝1敗"]) expect(svg, t).toContain(t);
  });
  it("直近10試合との比較表(この試合・直近の平均・差)と、レーダーチャート(直近の平均とこの試合の 2 系列)", () => {
    expect(svg).toContain("直近10試合の平均");
    expect(svg).toContain("この試合");
    for (const label of ["PS", "K/D", "ダメージ/R", "補助系使用量/R"]) expect(svg).toContain(label);
    expect(svg.match(/class="mm-radar-(all|match)"/g)).toHaveLength(2);
    // 平均より大きく良い・悪い指標に印が付く(比較の基準は「その試合を含む、直近の試合」なので、飛び抜けた試合を最後に置く)
    const outlier = [...[1, 2, 3, 4].map((n) => pt(n, { ps: 60, k: 8, d: 12, dmg_r: 60 })), pt(5, { ps: 300, k: 30, d: 4, dmg_r: 300 })];
    const svg2 = buildStatsSvg({ point: outlier[4], entries: [] }, buildMatchCompare(recentMatches(outlier, "試合メモ/Day 1.md", 5), 5, [], "試合メモ/Day 1.md"));
    expect(svg2).toMatch(/[▲▼]/);
  });
  it("結果で色が変わる(勝ち=緑、負け=赤)。色は、固定の値(16進数)", () => {
    const win = buildStatsSvg(group(1), compareOf(1));
    const lose = buildStatsSvg({ point: POINTS[1], entries: [] }, compareOf(2));
    expect(win).toContain("#40c057");
    expect(lose).toContain("#fa5252");
    expect(win).toMatch(/fill="#[0-9a-f]{6}"/);
  });
  it("値がない項目(ACS・ラウンド・比較)は出さず、壊れない。名前の特殊文字はエスケープする", () => {
    const bare = pt(1, { acs: undefined, rounds: undefined, agent: "A<&>" });
    const s = buildStatsSvg({ point: bare, entries: [] }, null);
    expect(s).toContain("A&lt;&amp;&gt;");
    expect(s).not.toContain("ACS");
    expect(s).not.toContain("ラウンド");
    expect(new DOMParser().parseFromString(s, "image/svg+xml").querySelector("parsererror")).toBeNull();
  });
  it("同じ入力なら、同じ SVG(再生成で変わらない)", () => {
    expect(buildStatsSvg(g, compareOf(1))).toBe(svg);
  });
});

describe("レーダーの描画は、固定の色にもできる(Day のカードの描画は変えない)", () => {
  const model = buildRadarModel(POINTS, { metrics: ["ps", "kd", "dmg_r"], recent: 1, match: "試合メモ/Day 1.md#1" });
  it("既定は、これまでどおり CSS 変数", () => {
    expect(renderRadarSvg(model)).toContain("var(--text-muted)");
  });
  it("パレットを渡すと、CSS 変数を使わない", () => {
    const s = renderRadarSvg(model, { grid: "#495057", axis: "#495057", label: "#adb5bd", series: { all: { stroke: "#868e96", fill: "#868e96" }, recent: { stroke: "#4dabf7", fill: "#4dabf7" }, match: { stroke: "#ffa94d", fill: "#ffa94d" } } });
    expect(s).not.toContain("var(--");
    expect(s).toContain("#ffa94d");
  });
});

describe("パス", () => {
  it("参考試合の STATS の SVG は、画像のフォルダの「参考」の下に、マップ・Day・何戦目で決まる名前", () => {
    expect(stagePaths(defaultSettings(), "アセント").statsSvg(POINTS[0])).toBe("ステージ/画像/参考/アセント-Day1-1戦目.svg");
  });
});

describe("Excalidraw のカードに SVG を置く", () => {
  const info = parseMaps({ data: [{ displayName: "アセント", uuid: "u", displayIcon: "i", stylizedBackgroundImage: null, premierBackgroundImage: null, splash: null, xMultiplier: 0.0001, yMultiplier: -0.0001, xScalarToAdd: 0.5, yScalarToAdd: 0.5, callouts: [] }] })[0];
  const refs = selectReferences(POINTS, "アセント");
  const groups = groupReferences(refs);
  const images = Object.fromEntries(groups.map((g) => [memoKey(g.point), `ステージ/画像/参考/アセント-Day1-${g.point.matchNumber}戦目.svg`]));
  const build = (statsImages?: Record<string, string>, memos?: Record<string, string>) => buildMapScene({ map: "アセント", info, image: "a.png", spotsPath: "s.md", tacticsPath: "t.md", refs, ...(statsImages ? { statsImages } : {}), ...(memos ? { memos } : {}) });
  it("カードごとに、枠の中の上に、STATS の画像(幅 960)を置く。ファイルの対応(files)にも入る", () => {
    const sc = build(images);
    const imgs = sc.elements.filter((e) => e.type === "image" && e.id.startsWith("mmAimg"));
    expect(imgs).toHaveLength(groups.length);
    for (const im of imgs) {
      expect(im.id).toMatch(/^mmAimg\d\d$/);
      expect(im).toMatchObject({ width: STATS_SVG.width, height: STATS_SVG.height });
      const box = sc.elements.find((e) => e.id === im.id.replace("mmAimg", "mmAbox"))!;
      expect(im.x as number).toBeGreaterThanOrEqual(box.x as number);
      expect(im.y as number).toBeGreaterThanOrEqual(box.y as number);
      expect((im.x as number) + (im.width as number)).toBeLessThanOrEqual((box.x as number) + (box.width as number));
    }
    expect(Object.values(sc.files)).toEqual(expect.arrayContaining(Object.values(images)));
  });
  it("画像があるカードは、文章から STATS の行を外す(リンク・条件・メモは残す)。画像の下に文章を置き、枠は重ならない", () => {
    const sc = build(images, { [memoKey(groups[0].point)]: "壁がよかった" });
    const t = sc.elements.find((e) => e.id === "mmAtxt00")!;
    expect(String(t.text)).toContain("[[試合メモ/Day 1#");
    expect(String(t.text)).toContain("壁がよかった");
    expect(String(t.text)).not.toContain("PS 120");
    const im = sc.elements.find((e) => e.id === "mmAimg00")!;
    expect(t.y as number).toBeGreaterThanOrEqual((im.y as number) + (im.height as number));
    const box = sc.elements.find((e) => e.id === "mmAbox00")!;
    expect((t.y as number) + (t.height as number)).toBeLessThanOrEqual((box.y as number) + (box.height as number));
    const boxes = sc.elements.filter((e) => e.id.startsWith("mmAbox")).sort((a, b) => (a.y as number) - (b.y as number));
    for (let i = 1; i < boxes.length; i++) expect(boxes[i].y as number).toBeGreaterThanOrEqual((boxes[i - 1].y as number) + (boxes[i - 1].height as number));
  });
  it("画像がない(作れなかった)ときは、これまでどおり、文章の STATS", () => {
    const sc = build();
    expect(sc.elements.some((e) => e.id.startsWith("mmAimg"))).toBe(false);
    expect(String(sc.elements.find((e) => e.id === "mmAtxt00")!.text)).toContain(`PS ${groups[0].point.values.ps}`); // 先頭のカードの試合(並びは成績の判定で変わる。T-0469)
  });
  it("cardLines(statsImage=true) は STATS の行を出さない", () => {
    const ps = `PS ${groups[0].point.values.ps}`; // 先頭のカードの試合(並びは成績の判定で変わる。T-0469)
    expect(cardLines(groups[0], undefined, true).join("\n")).not.toContain(ps);
    expect(cardLines(groups[0], undefined, false).join("\n")).toContain(ps);
  });
  it("書き出しと読み込みの往復で、埋め込みファイルに SVG が入る", () => {
    const md = buildExcalidrawMd(build(images));
    expect(md).toMatch(/[\w\d]+: \[\[ステージ\/画像\/参考\/アセント-Day1-\d戦目\.svg\]\]/);
    expect(parseExcalidrawMd(md)!.elements.filter((e) => e.type === "image").length).toBeGreaterThan(1);
  });
  it("更新で、新しい画像のファイルを足し、使われなくなった参考の SVG のファイルは外す。あなたが貼った画像は残す", () => {
    const old = build({ [memoKey(groups[0].point)]: "ステージ/画像/参考/古い.svg" });
    const withMine = { ...old, files: { ...old.files, pasted: "どこか/貼った.png" }, elements: [...old.elements, { id: "abcd1234", type: "image", x: 0, y: 0, width: 1, height: 1, fileId: "pasted" }] };
    const merged = mergeAutoElements(withMine, build(images));
    expect(Object.values(merged.files)).not.toContain("ステージ/画像/参考/古い.svg");
    expect(Object.values(merged.files)).toEqual(expect.arrayContaining([...Object.values(images), "どこか/貼った.png"]));
    expect(merged.elements.some((e) => e.id === "abcd1234")).toBe(true);
  });
});

describe("Canvas のカードに SVG を置く", () => {
  const refs = selectReferences(POINTS, "アセント");
  const groups = groupReferences(refs);
  it("カードごとに、STATS の SVG のファイルのノードを置き、文章から STATS の行を外す", () => {
    const images = Object.fromEntries(groups.map((g) => [memoKey(g.point), `ステージ/画像/参考/アセント-Day1-${g.point.matchNumber}戦目.svg`]));
    const c = buildMapCanvas({ map: "アセント", images: {}, spotsPath: "s.md", tacticsPath: "t.md", refs, statsImages: images });
    const stats = c.nodes.filter((n) => n.id.startsWith("mm-auto-stat-"));
    expect(stats).toHaveLength(groups.length);
    expect(stats[0]).toMatchObject({ type: "file", width: STATS_SVG.width, height: STATS_SVG.height });
    const text = c.nodes.find((n) => n.id === "mm-auto-ref-0")!;
    expect(text.text).not.toContain("PS 120");
    expect(text.y).toBeGreaterThanOrEqual(stats[0].y + stats[0].height);
    for (const a of c.nodes) for (const b of c.nodes) {
      if (a === b || a.type === "group" || b.type === "group") continue;
      if (!a.id.startsWith("mm-auto-") || !b.id.startsWith("mm-auto-")) continue;
      expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height, `${a.id} と ${b.id}`).toBe(false);
    }
  });
});

describe("ステージの更新で SVG を作る", () => {
  const S = { ...defaultSettings(), stageFormat: "excalidraw" as const };
  const p = stagePaths(S, "アセント");
  function env(over: Partial<StageEnv> = {}) {
    const text: Record<string, string> = {};
    const bin: Record<string, number> = { [p.pngAtk]: 1, [p.pngDef]: 1 };
    const writes: string[] = [];
    const e: StageEnv = {
      fetchJson: async () => ({ data: [] }), fetchBinary: async () => new ArrayBuffer(8),
      exists: async (x) => x in text || x in bin || x === "ステージ/",
      readText: async (x) => text[x], writeText: async (x, c) => { text[x] = c; writes.push(x); }, writeBinary: async () => {}, ensureFolder: async () => {},
      ...over,
    };
    return { e, text, writes };
  }
  it("参考にする試合ごとに、STATS の SVG を Vault に書き、描画の画像として置く", async () => {
    const m = env();
    await ensureStageCanvas(m.e, S, "アセント", POINTS);
    const svgs = m.writes.filter((w) => w.endsWith(".svg") && w.includes("/参考/"));
    expect(svgs.length).toBeGreaterThan(0);
    expect(m.text[svgs[0]]).toContain("<svg");
    expect(m.text[p.excalidraw]).toContain("参考/アセント-Day1-");
  });
  it("内容が変わらなければ、SVG を書き直さない(ファイルを触らない)", async () => {
    const m = env();
    await ensureStageCanvas(m.e, S, "アセント", POINTS);
    m.writes.length = 0;
    await ensureStageCanvas(m.e, S, "アセント", POINTS);
    expect(m.writes.filter((w) => w.endsWith(".svg") && w.includes("/参考/"))).toEqual([]);
  });
  it("SVG を書けなくても、描画は作る(文章の STATS で)", async () => {
    const m = env({ writeText: async (x, c) => { if (x.endsWith(".svg") && x.includes("/参考/")) throw new Error("locked"); m.text[x] = c; } });
    await ensureStageCanvas(m.e, S, "アセント", POINTS);
    expect(m.text[p.excalidraw]).toContain("PS 120");
    expect(m.text[p.excalidraw]).not.toContain("参考/アセント-Day1-");
  });
  it("Canvas 形式も、SVG のノードを置く", async () => {
    const m = env();
    await ensureStageCanvas(m.e, { ...S, stageFormat: "canvas" }, "アセント", POINTS);
    const canvas = JSON.parse(m.text[p.canvas]);
    expect(canvas.nodes.some((n: { id: string }) => n.id.startsWith("mm-auto-stat-"))).toBe(true);
  });
});
