// ステージのキャンバス: マップのデータ・骨組みの SVG・参考の戦い・キャンバスの組み立て(T-0345)
import { describe, expect, it } from "vitest";
import { buildMapCanvas, mergeAutoNodes, type CanvasData } from "../../src/canvas/builder";
import { normalizeCallout, parseMaps } from "../../src/canvas/mapdata";
import { selectReferences } from "../../src/canvas/reference";
import { buildSkeletonSvg } from "../../src/canvas/skeleton";
import { parseRounds } from "../../src/core/rounds";
import type { MatchPoint } from "../../src/graph/types";

const API = {
  data: [
    {
      displayName: "アセント", uuid: "u1", displayIcon: "https://x/icon.png", stylizedBackgroundImage: "https://x/bg.png", premierBackgroundImage: "https://x/pbg.png", splash: "https://x/splash.png",
      xMultiplier: 0.0001, yMultiplier: -0.0001, xScalarToAdd: 0.5, yScalarToAdd: 0.4,
      callouts: [{ regionName: "ツリー", superRegionName: "A", location: { x: 1000, y: 2000 } }, { regionName: "ミッド", superRegionName: "Mid", location: { x: -1000, y: 0 } }],
    },
    { displayName: "射撃場", uuid: "u2", displayIcon: null, stylizedBackgroundImage: null, callouts: null },
  ],
};

describe("parseMaps / normalizeCallout", () => {
  it("API の応答からマップ(名前・画像の URL・コールアウト)を取り出す。画像のないマップは外す", () => {
    const maps = parseMaps(API);
    expect(maps.map((m) => m.name)).toEqual(["アセント"]);
    expect(maps[0]).toMatchObject({ icon: "https://x/icon.png", background: "https://x/pbg.png" });
    expect(maps[0].callouts.map((c) => c.name)).toEqual(["ツリー", "ミッド"]);
  });
  it("ゲーム内座標をミニマップの 0〜1 の座標にする(x = y×xMultiplier + xScalarToAdd、y = x×yMultiplier + yScalarToAdd)", () => {
    const c = normalizeCallout({ regionName: "ツリー", superRegionName: "A", location: { x: 1000, y: 2000 } }, API.data[0] as never);
    expect(c.x).toBeCloseTo(0.7, 6);
    expect(c.y).toBeCloseTo(0.3, 6);
    expect(c.area).toBe("A");
  });
  it("壊れた応答は空の一覧", () => {
    expect(parseMaps(null)).toEqual([]);
    expect(parseMaps({ data: "x" })).toEqual([]);
  });
});
describe("buildSkeletonSvg", () => {
  it("コールアウトの位置に点と名前を描く骨組みの SVG(背景は透明)", () => {
    const svg = buildSkeletonSvg(parseMaps(API)[0], 1000);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain('viewBox="0 0 1000 1000"');
    expect(svg).toContain(">ツリー<");
    expect(svg).toContain('cx="700"');
    expect(svg).not.toContain("<image");
  });
  it("名前の特殊文字をエスケープする", () => {
    const m = parseMaps(API)[0];
    const svg = buildSkeletonSvg({ ...m, callouts: [{ name: "A<&>", area: "A", x: 0.5, y: 0.5 }] }, 100);
    expect(svg).toContain("A&lt;&amp;&gt;");
  });
});

const pt = (n: number, v: object, extra: object = {}): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, map: "アセント", ...v } as MatchPoint["values"], ...extra } as MatchPoint);
const R = (s: string) => parseRounds(s)!;
/** 平均的な試合: 味方も敵も PS 100 前後 */
const even = { team: [{ ps: 100 }], enemy: [{ ps: 100 }] };

describe("selectReferences(参考の戦い)", () => {
  // 大勝・アウトパフォーム・完敗・アンダーパフォームの試合を用意する(PS はアウトパフォーム/アンダーの判定の素)
  const base = [
    ...Array.from({ length: 8 }, (_, i) => pt(i + 1, { result: "VICTORY", score_ally: 13, score_enemy: 11, ps: 100, k: 10, d: 10, a: 5, rounds: R("A+ D+ A- D-") }, even)),
  ];
  it("1 アウトパフォームして勝った試合(平均的): 勝ちで、PS などが平均より大きく良く、敵味方の差が小さい", () => {
    const star = pt(20, { result: "VICTORY", score_ally: 13, score_enemy: 11, ps: 400, k: 30, d: 3, a: 9, dmg_r: 200, rounds: R("A+ A+ A+ D+ D+ D-") }, even);
    const refs = selectReferences([...base, star], "アセント");
    const c1 = refs.filter((r) => r.category === 1);
    expect(c1.map((r) => r.point.matchNumber)).toEqual([20, 20]); // 防衛・攻撃それぞれ(候補が1つならどちらにも使う)
    expect(c1.map((r) => r.side).sort()).toEqual(["A", "D"]);
  });
  it("2 大勝した試合(平均的): 得失点差が6以上の勝ち", () => {
    const big = pt(21, { result: "VICTORY", score_ally: 13, score_enemy: 5, ps: 120, rounds: R("A+ A+ D+ D+ D-") }, even);
    expect(selectReferences([...base, big], "アセント").filter((r) => r.category === 2).map((r) => r.point.matchNumber)).toContain(21);
  });
  it("3 不利な状況から逆転して勝った試合: AFK あり、または味方が敵より10%以上弱い勝ち(平均的でなくてよい)", () => {
    const afk = pt(22, { result: "VICTORY", score_ally: 13, score_enemy: 12, ps: 90, custom: { AFK: 1 }, rounds: R("A+ D+ D-") }, even);
    const weak = pt(23, { result: "VICTORY", score_ally: 13, score_enemy: 10, ps: 70, rounds: R("A+ D+ D-") }, { team: [{ ps: 60 }], enemy: [{ ps: 100 }] });
    const c3 = selectReferences([...base, afk, weak], "アセント").filter((r) => r.category === 3).map((r) => r.point.matchNumber);
    expect(new Set(c3)).toEqual(new Set([22, 23]));
  });
  it("4 完敗した試合(平均的): 得失点差が-6以下の負け", () => {
    const lost = pt(24, { result: "DEFEAT", score_ally: 4, score_enemy: 13, ps: 80, rounds: R("A- D- D+") }, even);
    expect(selectReferences([...base, lost], "アセント").filter((r) => r.category === 4).map((r) => r.point.matchNumber)).toContain(24);
  });
  it("5 アンダーパフォームして負けた試合(平均的)", () => {
    const bad = pt(25, { result: "DEFEAT", score_ally: 9, score_enemy: 13, ps: -50, k: 0, d: 25, a: 0, rounds: R("A- D-") }, even);
    expect(selectReferences([...base, bad], "アセント").filter((r) => r.category === 5).map((r) => r.point.matchNumber)).toContain(25);
  });
  it("「平均的」でない試合(味方と敵の差が大きい・AFK・敵のデータなし)は 1・2・4・5 に入れない", () => {
    const unbalanced = pt(30, { result: "VICTORY", score_ally: 13, score_enemy: 3, ps: 400, rounds: R("A+ D+") }, { team: [{ ps: 150 }], enemy: [{ ps: 60 }] });
    const noEnemy = pt(31, { result: "VICTORY", score_ally: 13, score_enemy: 3, ps: 400, rounds: R("A+ D+") });
    const refs = selectReferences([...base, unbalanced, noEnemy], "アセント");
    expect(refs.filter((r) => [1, 2, 4, 5].includes(r.category)).map((r) => r.point.matchNumber)).not.toContain(30);
    expect(refs.filter((r) => [1, 2, 4, 5].includes(r.category)).map((r) => r.point.matchNumber)).not.toContain(31);
  });
  it("そのマップの、ラウンドの記録がある試合だけが対象。防衛と攻撃のそれぞれの勝ち負けで並べ、重複を避ける", () => {
    const big1 = pt(40, { result: "VICTORY", score_ally: 13, score_enemy: 4, ps: 120, rounds: R("D+ D+ D+ A+ A-") }, even); // 防衛が強い
    const big2 = pt(41, { result: "VICTORY", score_ally: 13, score_enemy: 5, ps: 120, rounds: R("D+ D- A+ A+ A+") }, even); // 攻撃が強い
    const other = pt(42, { result: "VICTORY", score_ally: 13, score_enemy: 0, ps: 120, map: "ヘイヴン", rounds: R("A+") }, even);
    const noRounds = pt(43, { result: "VICTORY", score_ally: 13, score_enemy: 0, ps: 120 }, even);
    const refs = selectReferences([...base, big1, big2, other, noRounds], "アセント").filter((r) => r.category === 2);
    expect(refs.find((r) => r.side === "D")?.point.matchNumber).toBe(40);
    expect(refs.find((r) => r.side === "A")?.point.matchNumber).toBe(41);
    expect(refs.map((r) => r.point.matchNumber)).not.toContain(42);
    expect(refs.map((r) => r.point.matchNumber)).not.toContain(43);
  });
  it("最大10本(防衛5・攻撃5)", () => {
    const refs = selectReferences(base, "アセント");
    expect(refs.length).toBeLessThanOrEqual(10);
    expect(refs.filter((r) => r.side === "D").length).toBeLessThanOrEqual(5);
  });
  it("AFK の特徴量の名前は指定できる", () => {
    const p = pt(50, { result: "VICTORY", score_ally: 13, score_enemy: 12, ps: 90, custom: { 放置: 2 }, rounds: R("A+ D+") }, even);
    expect(selectReferences([...base, p], "アセント", { afkMetric: "放置" }).some((r) => r.category === 3 && r.point.matchNumber === 50)).toBe(true);
    expect(selectReferences([...base, p], "アセント").some((r) => r.category === 3 && r.point.matchNumber === 50)).toBe(false);
  });
});

describe("buildMapCanvas / mergeAutoNodes", () => {
  const refs = selectReferences([
    pt(1, { result: "VICTORY", score_ally: 13, score_enemy: 5, ps: 120, rounds: R("A+ D+") }, even),
    pt(2, { result: "VICTORY", score_ally: 13, score_enemy: 11, ps: 100, rounds: R("A+ D+") }, even),
  ], "アセント");
  const input = { map: "アセント", images: { png: "ステージ/画像/アセント-背景付き.png", svg: "ステージ/画像/アセント-骨組み.svg" }, spotsPath: "ステージ/アセント/定点.md", tacticsPath: "ステージ/アセント/基本戦術.md", commonPath: "ベストプラクティス/共通.md", refs };
  const canvas = buildMapCanvas(input);
  it("中央に画像(PNG と SVG)、まわりにメモ(定点・基本戦術・共通)、参考の戦い(防衛・攻撃のグループ)を置く", () => {
    const byId = (id: string) => canvas.nodes.find((n) => n.id === id);
    expect(byId("mm-img-png")).toMatchObject({ type: "file", file: "ステージ/画像/アセント-背景付き.png" });
    expect(byId("mm-img-svg")).toMatchObject({ type: "file", file: "ステージ/画像/アセント-骨組み.svg" });
    expect(byId("mm-note-spots")).toMatchObject({ type: "file", file: "ステージ/アセント/定点.md" });
    expect(byId("mm-note-tactics")).toMatchObject({ type: "file", file: "ステージ/アセント/基本戦術.md" });
    expect(byId("mm-note-common")).toMatchObject({ type: "file", file: "ベストプラクティス/共通.md" });
    expect(byId("mm-auto-group-D")).toMatchObject({ type: "group" });
    expect(byId("mm-auto-group-A")).toMatchObject({ type: "group" });
    const img = byId("mm-img-png")!;
    expect(img.x + img.width / 2).toBeCloseTo(0, 0); // 画像が中央
  });
  it("参考の戦いは text ノード(見出し・試合へのリンク・成績)で、ノードの id は mm-auto- で始まり重ならない", () => {
    const auto = canvas.nodes.filter((n) => n.id.startsWith("mm-auto-ref-"));
    expect(auto.length).toBe(refs.length);
    expect(auto[0].type).toBe("text");
    expect(auto[0].text).toMatch(/\[\[試合メモ\/Day 1#\d+戦目\]\]/);
    expect(new Set(canvas.nodes.map((n) => n.id)).size).toBe(canvas.nodes.length);
    for (const a of canvas.nodes) for (const b of canvas.nodes) {
      if (a.type === "group" || b.type === "group" || a === b) continue;
      const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      expect(overlap).toBe(false);
    }
  });
  it("画像がないときはそのノードを作らない", () => {
    const c = buildMapCanvas({ ...input, images: {} });
    expect(c.nodes.some((n) => n.id.startsWith("mm-img-"))).toBe(false);
  });
  it("mergeAutoNodes: 参考の戦い(mm-auto-)だけを置き換え、ユーザーが足したノード・動かした位置は残す", () => {
    const edited: CanvasData = { nodes: canvas.nodes.map((n) => (n.id === "mm-note-spots" ? { ...n, x: 9999 } : n)).concat([{ id: "mine", type: "text", text: "自分のメモ", x: 0, y: 3000, width: 200, height: 80 }]), edges: [] };
    const merged = mergeAutoNodes(edited, buildMapCanvas({ ...input, refs: [] }));
    expect(merged.nodes.find((n) => n.id === "mm-note-spots")?.x).toBe(9999);
    expect(merged.nodes.some((n) => n.id === "mine")).toBe(true);
    expect(merged.nodes.some((n) => n.id.startsWith("mm-auto-ref-"))).toBe(false);
    expect(merged.nodes.some((n) => n.id === "mm-auto-group-D")).toBe(true);
  });
});
