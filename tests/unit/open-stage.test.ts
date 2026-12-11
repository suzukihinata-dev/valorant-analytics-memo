// ステージの描画を Excalidraw のビューで開く / 参考試合がないときにその旨を書く(T-0422)
import { describe, expect, it } from "vitest";
import { buildMapCanvas } from "../../src/canvas/builder";
import { buildMapScene } from "../../src/canvas/excalidraw";
import { describeMissingReferences, selectReferences } from "../../src/canvas/reference";
import { parseRounds } from "../../src/core/rounds";
import type { MatchPoint } from "../../src/graph/types";
import { openStage, type LeafLike, type WorkspaceLike } from "../../src/shell/open-stage";

function workspace(initial: { path: string; type: string }[] = []) {
  const calls: string[] = [];
  const leaves: (LeafLike & { _type: string; _path?: string })[] = initial.map((x, i) => makeLeaf(`L${i}`, x.type, x.path, calls));
  let next = 0;
  const ws: WorkspaceLike = {
    getLeaf: () => { const l = makeLeaf(`N${next++}`, "markdown", undefined, calls); leaves.push(l); calls.push("getLeaf"); return l; },
    iterateAllLeaves: (cb) => leaves.forEach(cb),
    setActiveLeaf: (l) => { calls.push(`active:${l.id}`); },
    openLinkText: async (link) => { calls.push(`openLinkText:${link}`); },
  };
  return { ws, calls, leaves };
}
function makeLeaf(id: string, type: string, path: string | undefined, calls: string[]) {
  const leaf = {
    id, _type: type, _path: path,
    view: { get file() { return leaf._path ? { path: leaf._path } : undefined; }, getViewType: () => leaf._type },
    setViewState: async (s: { type: string; state?: { file?: string }; active?: boolean }) => { calls.push(`setViewState:${id}:${s.type}:${s.state?.file}`); leaf._type = s.type; leaf._path = s.state?.file; },
  };
  return leaf as unknown as LeafLike & { _type: string; _path?: string };
}
const PATH = "ステージ/アセント.excalidraw.md";

describe("ステージの描画を開く", () => {
  it("Excalidraw プラグインがあれば、Excalidraw のビューで直接開く(ノートの情報の登録を待たない)。開く前に、プラグインの表(excalidrawFileModes)に印を付ける", async () => {
    const m = workspace();
    const modes: Record<string, string> = {};
    await openStage(m.ws, PATH, { excalidrawFileModes: modes });
    expect(m.calls).toEqual(["getLeaf", `setViewState:N0:excalidraw:${PATH}`, "active:N0"]);
    expect(modes["N0"]).toBe("excalidraw");
  });
  it("すでに Excalidraw のビューで開いている描画は、もう1つ開かず、そのタブを前に出す", async () => {
    const m = workspace([{ path: PATH, type: "excalidraw" }]);
    await openStage(m.ws, PATH, { excalidrawFileModes: {} });
    expect(m.calls).toEqual(["active:L0"]);
  });
  it("通常のノートのビューで開いている描画は、そのタブを Excalidraw のビューに切り替える", async () => {
    const m = workspace([{ path: PATH, type: "markdown" }]);
    const modes: Record<string, string> = {};
    await openStage(m.ws, PATH, { excalidrawFileModes: modes });
    expect(m.calls).toEqual([`setViewState:L0:excalidraw:${PATH}`, "active:L0"]);
    expect(modes["L0"]).toBe("excalidraw");
  });
  it("Excalidraw プラグインがない・Canvas など描画でないファイルは、これまでどおり(openLinkText)", async () => {
    const a = workspace();
    await openStage(a.ws, PATH, undefined);
    expect(a.calls).toEqual([`openLinkText:${PATH}`]);
    const b = workspace();
    await openStage(b.ws, "ステージ/アセント.canvas", { excalidrawFileModes: {} });
    expect(b.calls).toEqual(["openLinkText:ステージ/アセント.canvas"]);
  });
  it("Excalidraw のビューを開けなかったら、これまでどおり開く(開けないことはない)", async () => {
    const m = workspace();
    m.ws.getLeaf = () => ({ id: "X", view: { getViewType: () => "markdown" }, setViewState: async () => { throw new Error("no view"); } }) as unknown as LeafLike;
    await openStage(m.ws, PATH, { excalidrawFileModes: {} });
    expect(m.calls).toEqual([`openLinkText:${PATH}`]);
  });
});

const pt = (n: number, v: object = {}): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, map: "アセント", result: "VICTORY", score_ally: 13, score_enemy: 11, ps: 100, rounds: parseRounds("A+ D+ A- D-")!, ...v } as MatchPoint["values"], team: [{ ps: 100 }], enemy: [{ ps: 100 }] } as MatchPoint);
const input = (refs: ReturnType<typeof selectReferences>, refNote?: string | null) => ({ map: "アセント", image: "a.png", spotsPath: "s.md", tacticsPath: "t.md", refs, ...(refNote ? { refNote } : {}) });

describe("参考になる戦いが出ない・足りないときの説明", () => {
  it("このマップに、ラウンドの記録がある試合がなければ、その旨を書く", () => {
    const points = [pt(1, { rounds: undefined }), pt(2, { map: "ヘイヴン" })];
    const note = describeMissingReferences(points, "アセント", selectReferences(points, "アセント"));
    expect(note).toContain("該当する試合がありません");
    expect(note).toContain("アセント");
    expect(note).toContain("ラウンドの記録");
  });
  it("試合がまったくなくても、同じ", () => {
    expect(describeMissingReferences([], "アセント", [])).toContain("ラウンドの記録がある試合がまだありません");
  });
  it("一部の条件にだけ試合がないときは、その条件を、理由とともに挙げる。全部そろっていれば null", () => {
    const wins = [pt(1), pt(2)]; // 勝ちだけ: 負けの観点(4・5)に試合がない
    const note = describeMissingReferences(wins, "アセント", selectReferences(wins, "アセント"))!;
    expect(note).toContain("該当する試合がない条件");
    expect(note).toMatch(/防衛 4\. .*負けた試合がありません/);
    expect(note).toMatch(/攻撃 5\. .*負けた試合がありません/);
    expect(note).not.toMatch(/防衛 1\./);
    const both = [pt(1), pt(2), pt(3, { result: "DEFEAT", score_ally: 4, score_enemy: 13 })];
    expect(describeMissingReferences(both, "アセント", selectReferences(both, "アセント"))).toBeNull();
  });
  it("勝った試合はあるが、その側のラウンドの記録がないときは、その理由を書く", () => {
    const onlyAttack = [pt(1, { rounds: parseRounds("A+ A-")! }), pt(2, { rounds: parseRounds("A+ A+")!, result: "DEFEAT", score_ally: 4, score_enemy: 13 })];
    const note = describeMissingReferences(onlyAttack, "アセント", selectReferences(onlyAttack, "アセント"))!;
    expect(note).toMatch(/防衛 1\. .*防衛のラウンドの記録がありません/);
  });
  it("Excalidraw: 説明を、参考になる戦いの見出しの下に置く(自動の要素なので、更新で置き換わる)。ないときは置かない", () => {
    const note = "該当する試合がありません";
    const el = buildMapScene(input([], note)).elements;
    const t = el.find((e) => e.type === "text" && String(e.text).includes(note))!;
    expect(t).toBeDefined();
    expect(t.id).toMatch(/^mmA[A-Za-z0-9_-]{5}$/);
    expect(el.some((e) => e.type === "text" && String(e.text).includes("参考になる戦い"))).toBe(true); // 見出しは、カードがなくても出す
    expect(buildMapScene(input([])).elements.some((e) => String(e.text ?? "").includes("該当する"))).toBe(false);
  });
  it("Excalidraw: カードがあるときは、説明をカードの下に置く(重ならない)", () => {
    const refs = selectReferences([pt(1), pt(2)], "アセント");
    const el = buildMapScene(input(refs, "該当する試合がない条件\n・防衛 4. x")).elements;
    const note = el.find((e) => e.type === "text" && String(e.text).includes("該当する試合がない条件"))!;
    const boxes = el.filter((e) => e.id.startsWith("mmAbox"));
    for (const b of boxes) expect((note.y as number) >= (b.y as number) + (b.height as number)).toBe(true);
  });
  it("Canvas も同じ", () => {
    const c = buildMapCanvas({ map: "アセント", images: {}, spotsPath: "s.md", tacticsPath: "t.md", refs: [], refNote: "該当する試合がありません" });
    const n = c.nodes.find((x) => x.id === "mm-auto-note")!;
    expect(n.text).toContain("該当する試合がありません");
    expect(c.nodes.some((x) => x.id === "mm-auto-group")).toBe(true);
    expect(buildMapCanvas({ map: "アセント", images: {}, spotsPath: "s.md", tacticsPath: "t.md", refs: [] }).nodes.some((x) => x.id === "mm-auto-note")).toBe(false);
  });
});
