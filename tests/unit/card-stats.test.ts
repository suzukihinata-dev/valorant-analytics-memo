// 参考になる戦いのカードに、Day のページと同じ STATS とメモを出す / 四角形が重ならない(T-0449)
import { describe, expect, it } from "vitest";
import { buildMapCanvas } from "../../src/canvas/builder";
import { cardLines, groupStatsLines, memoKey, wrapText } from "../../src/canvas/card-text";
import { buildMapScene } from "../../src/canvas/excalidraw";
import { parseMaps } from "../../src/canvas/mapdata";
import { groupReferences, selectReferences } from "../../src/canvas/reference";
import { parseRounds } from "../../src/core/rounds";
import type { MatchPoint } from "../../src/graph/types";
import { defaultSettings } from "../../src/settings/settings";
import { ensureStageCanvas, stagePaths, type StageEnv } from "../../src/shell/stage";

const pt = (n: number, v: object = {}): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, map: "アセント", result: "VICTORY", score_ally: 13, score_enemy: 4, agent: "ジェット", mode: "アンレート", ps: 120, acs: 250, k: 20, d: 10, a: 5, dmg_r: 150.5, kill_r: 0.8, rounds: parseRounds("A+ A+ A- D+ D+ D-")!, ...v } as MatchPoint["values"], team: [{ ps: 100 }], enemy: [{ ps: 100 }] } as MatchPoint);
const refsOf = (points: MatchPoint[]) => selectReferences(points, "アセント");

describe("STATS(Day のカードと同じ項目)", () => {
  const g = groupReferences(refsOf([pt(1)]))[0];
  const lines = groupStatsLines(g);
  it("結果・スコア・エージェント・マップ・スタイルの見出しの行", () => {
    expect(lines[0]).toBe("VICTORY 13-4 / ジェット / アセント / アンレート");
  });
  it("PS・ACS・KDA・K/D の行(値のあるものだけ)", () => {
    expect(lines).toContain("PS 120 / ACS 250 / KDA 20/10/5 / K/D 2");
    const noAcs = groupStatsLines(groupReferences(refsOf([pt(1, { acs: undefined })]))[0]);
    expect(noAcs.some((l) => l.includes("ACS"))).toBe(false);
  });
  it("/R などの項目の行(値のあるものだけ)", () => {
    expect(lines.join("\n")).toContain("ダメージ/R 150.5");
    expect(lines.join("\n")).toContain("調整済みキル/R 0.8");
    expect(lines.join("\n")).not.toContain("トレード/R");
  });
  it("ラウンドの攻撃・防衛の勝敗の行", () => {
    expect(lines).toContain("ラウンド: 攻撃 2勝1敗 / 防衛 2勝1敗");
  });
});

describe("折り返し", () => {
  it("全角は1、半角は約0.55として、指定の幅(文字数)で折り返す。短い行・空行はそのまま", () => {
    expect(wrapText("あいうえおかきくけこ", 5)).toEqual(["あいうえお", "かきくけこ"]);
    expect(wrapText("短い\n\n次", 5)).toEqual(["短い", "", "次"]);
    const asciiLine = "a".repeat(20);
    expect(wrapText(asciiLine, 10).length).toBe(2); // 半角は 1 行に 18 文字ほど入る
    for (const l of wrapText("あ".repeat(37), 10)) expect([...l].length).toBeLessThanOrEqual(10);
  });
});

describe("メモ(振り返り)", () => {
  const points = [pt(1)];
  const refs = refsOf(points);
  const g = groupReferences(refs)[0];
  it("memoKey は、ノートのパスと何戦目", () => {
    expect(memoKey(g.point)).toBe("試合メモ/Day 1.md#1");
  });
  it("カードに、STATS のあとに「メモ」として振り返りを出す(長い行は折り返す。メモがなければ出さない)", () => {
    const withMemo = cardLines(g, "とても良い試合だった。" + "あ".repeat(120)).join("\n");
    expect(withMemo).toContain("\nメモ\n");
    expect(withMemo.indexOf("PS 120")).toBeLessThan(withMemo.indexOf("\nメモ\n"));
    expect(withMemo).toContain("とても良い試合だった。");
    for (const l of cardLines(g, "あ".repeat(300))) expect([...l].length).toBeLessThanOrEqual(60);
    expect(cardLines(g, undefined).join("\n")).not.toContain("\nメモ\n");
    expect(cardLines(g, "  ").join("\n")).not.toContain("\nメモ\n");
  });
  it("Excalidraw のカードでは、メモの見出し(#)と太字(**)の記号を外す。箇条書き(-)は残す", () => {
    const t = cardLines(g, "#### 振り返り(ストラテジー)\n**壁**が良かった\n- 次は定点").join("\n");
    expect(t).toContain("振り返り(ストラテジー)");
    expect(t).not.toContain("####");
    expect(t).toContain("壁が良かった");
    expect(t).not.toContain("**");
    expect(t).toContain("- 次は定点");
  });
  it("メモが長すぎるときは、途中で切って「…」を付ける", () => {
    const long = Array.from({ length: 60 }, (_, i) => `行${i}`).join("\n");
    const t = cardLines(g, long).join("\n");
    expect(t).toContain("行0");
    expect(t).not.toContain("行59");
    expect(t).toContain("…");
  });
});

describe("Excalidraw のカード", () => {
  const info = parseMaps({ data: [{ displayName: "アセント", uuid: "u", displayIcon: "i", stylizedBackgroundImage: null, premierBackgroundImage: null, splash: null, xMultiplier: 0.0001, yMultiplier: -0.0001, xScalarToAdd: 0.5, yScalarToAdd: 0.5, callouts: [] }] })[0];
  const build = (points: MatchPoint[], memos: Record<string, string> = {}) => buildMapScene({ map: "アセント", info, image: "a.png", spotsPath: "s.md", tacticsPath: "t.md", refs: refsOf(points), memos });
  it("リンク・STATS・条件・メモがそろい、メモは memos から引く", () => {
    const sc = build([pt(1)], { "試合メモ/Day 1.md#1": "壁の位置がよかった" });
    const t = String(sc.elements.find((e) => e.id.startsWith("mmAtxt"))!.text);
    expect(t).toContain("[[試合メモ/Day 1#1戦目]]");
    expect(t).toContain("VICTORY 13-4");
    expect(t).toContain("PS 120");
    expect(t).toMatch(/・防衛 1\. /);
    expect(t).toContain("壁の位置がよかった");
  });
  it("四角形(カードの枠)は、長いメモがあっても重ならず、文章は枠からはみ出さない", () => {
    const points = [pt(1, { score_enemy: 4 }), pt(2, { score_enemy: 5 }), pt(3, { result: "DEFEAT", score_ally: 4, score_enemy: 13 })];
    const memos = Object.fromEntries(points.map((p) => [memoKey(p), "長いメモ。".repeat(80)]));
    const sc = build(points, memos);
    const boxes = sc.elements.filter((e) => e.id.startsWith("mmAbox")).sort((a, b) => (a.y as number) - (b.y as number));
    expect(boxes.length).toBeGreaterThan(1);
    for (let i = 1; i < boxes.length; i++) expect(boxes[i].y as number).toBeGreaterThanOrEqual((boxes[i - 1].y as number) + (boxes[i - 1].height as number));
    for (const t of sc.elements.filter((e) => e.id.startsWith("mmAtxt"))) {
      const box = sc.elements.find((e) => e.id === t.id.replace("mmAtxt", "mmAbox"))!;
      expect((t.y as number) + (t.height as number)).toBeLessThanOrEqual((box.y as number) + (box.height as number));
      expect((t.x as number) + (t.width as number)).toBeLessThanOrEqual((box.x as number) + (box.width as number));
    }
  });
});

describe("Canvas のカード", () => {
  it("STATS とメモ(引用)を入れる", () => {
    const refs = refsOf([pt(1)]);
    const c = buildMapCanvas({ map: "アセント", images: {}, spotsPath: "s.md", tacticsPath: "t.md", refs, memos: { "試合メモ/Day 1.md#1": "壁の位置がよかった\n次も試す" } });
    const t = c.nodes.find((n) => n.id.startsWith("mm-auto-ref-"))!.text!;
    expect(t).toContain("VICTORY 13-4");
    expect(t).toContain("PS 120");
    expect(t).toContain("> 壁の位置がよかった");
    expect(t).toContain("> 次も試す");
  });
});

describe("ステージの更新でメモを読む", () => {
  const S = { ...defaultSettings(), stageFormat: "excalidraw" as const };
  const p = stagePaths(S, "アセント");
  const day = "記入日時: 2026-12-10\n\n## 1戦目\n```scoreboard\nresult: VICTORY\nscore: 13-4\nmap: アセント\n```\n\n### 振り返り\n壁で分断できた\n- 次は定点を増やす\n";
  it("参考に選んだ試合のノートから、その試合の振り返りを読んで、カードに入れる", async () => {
    const text: Record<string, string> = { "試合メモ/Day 1.md": day };
    const bin: Record<string, number> = { [p.pngAtk]: 1, [p.pngDef]: 1 };
    const e: StageEnv = {
      fetchJson: async () => ({ data: [] }), fetchBinary: async () => new ArrayBuffer(8),
      exists: async (x) => x in text || x in bin || x === "ステージ/",
      readText: async (x) => text[x], writeText: async (x, c) => { text[x] = c; }, writeBinary: async () => {}, ensureFolder: async () => {},
    };
    await ensureStageCanvas(e, S, "アセント", [pt(1)]);
    expect(text[p.excalidraw]).toContain("壁で分断できた");
    expect(text[p.excalidraw]).toContain("次は定点を増やす");
  });
  it("ノートを読めなくても、カードは作る(メモなし)", async () => {
    const text: Record<string, string> = {};
    const bin: Record<string, number> = { [p.pngAtk]: 1, [p.pngDef]: 1 };
    const e: StageEnv = {
      fetchJson: async () => ({ data: [] }), fetchBinary: async () => new ArrayBuffer(8),
      exists: async (x) => x in text || x in bin || x === "ステージ/",
      readText: async (x) => { if (x === "試合メモ/Day 1.md") throw new Error("not found"); return text[x]; }, writeText: async (x, c) => { text[x] = c; }, writeBinary: async () => {}, ensureFolder: async () => {},
    };
    await ensureStageCanvas(e, S, "アセント", [pt(1)]);
    expect(text[p.excalidraw]).toContain("[[試合メモ/Day 1#1戦目]]"); // カードは作る
    expect(Object.entries(text).some(([k, v]) => k.endsWith(".svg") && v.includes("VICTORY"))).toBe(true); // STATS は SVG の画像(T-0454)
  });
});

describe("地点名の四角形が重ならない", () => {
  type E = { id: string; x: number; y: number; width: number; height: number };
  const hit = (a: E, b: E) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  // 近い位置に、名前の長い地点が並ぶ(これまで、地点名の四角形が重なっていた)
  const crowded = parseMaps({ data: [{ displayName: "アセント", uuid: "u", displayIcon: "i", stylizedBackgroundImage: null, premierBackgroundImage: null, splash: null, xMultiplier: 0.0001, yMultiplier: -0.0001, xScalarToAdd: 0.5, yScalarToAdd: 0.5,
    callouts: Array.from({ length: 14 }, (_, i) => ({ regionName: `地点の長い名前${i}`, superRegionName: "Mid", location: { x: 3000 + (i % 3) * 300, y: 2000 + Math.floor(i / 3) * 200 } })) }] })[0];
  const sc = buildMapScene({ map: "アセント", info: crowded, image: "a.png", imageDefense: "b.png", spotsPath: "s.md", tacticsPath: "t.md", refs: [] });
  const boxes = sc.elements.filter((e) => /^mm[BC]\d{5}$/.test(e.id)) as unknown as E[];
  it("地点名の四角形どうし(攻撃用・防衛用のそれぞれ)が重ならない", () => {
    expect(boxes.length).toBe(28);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(hit(boxes[i], boxes[j]), `${boxes[i].id} と ${boxes[j].id}`).toBe(false);
  });
  it("地点名の四角形が、ほかの地点の点に載らない", () => {
    const dots = sc.elements.filter((e) => e.type === "ellipse") as unknown as E[];
    for (const b of boxes) {
      const own = b.id.replace(/^mm[BC]/, "");
      for (const d of dots) {
        const n = d.id.replace(/^mm-d?spot-/, "").padStart(5, "0");
        if (n === own && d.id.startsWith("mm-dspot-") === b.id.startsWith("mmC")) continue; // 自分の点
        expect(hit(b, d), `${b.id} と ${d.id}`).toBe(false);
      }
    }
  });
  it("地点名は、自分の点の近くに置く(離れすぎない)", () => {
    const dots = sc.elements.filter((e) => e.type === "ellipse") as unknown as E[];
    for (const b of boxes) {
      const own = b.id.replace(/^mm[BC]/, "");
      const d = dots.find((x) => x.id.replace(/^mm-d?spot-/, "").padStart(5, "0") === own && x.id.startsWith("mm-dspot-") === b.id.startsWith("mmC"))!;
      const dist = Math.hypot(b.x + b.width / 2 - (d.x + 7), b.y + b.height / 2 - (d.y + 7));
      expect(dist).toBeLessThan(400);
    }
  });
});
