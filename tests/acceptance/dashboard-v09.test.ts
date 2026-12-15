// @vitest-environment happy-dom
// 受入テスト: v0.9.0 ダッシュボードの改善とメンバーのスコアボード(REQ-110〜115)。実装タスクごとに pending(T-0262〜T-0267)。
import { describe, expect, it } from "vitest";
import * as dom from "../../src/shell/dom";
import * as team from "../../src/core/team";
import { collectDayAiInput, buildDayAiText } from "../../src/ai/prompt";
import { splitMatches } from "../../src/core/note";
import { buildMatchMarkdown, createInitialState, defaultTemplates } from "../../src/wizard/flow";
import type { MatchPoint } from "../../src/graph/types";
import { INPUT } from "./helpers";
import { pastMatches } from "../history-helper";

type Fn = (...a: unknown[]) => unknown;
const renderDashboard = (dom as unknown as Record<string, Fn>).renderDashboard;
const pt = (n: number, v: object): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, ...v } as MatchPoint["values"] });
const state = (extra: object = {}) => ({
  filter: { range: { kind: "all" }, agents: [], maps: [] },
  trend: { metrics: ["ps"], overlay: false },
  heatmap: { metrics: ["ps", "k", "d"] },
  table: { metrics: ["ps"] },
  ...extra,
});
const noop = { onState() {}, onOpenMatch() {}, onRecord() {} };
function mount(points: MatchPoint[], st: object = state(), handlers: object = noop) {
  const el = document.createElement("div");
  renderDashboard(el, points, st, { customMetrics: [], derived: [] }, handlers);
  return el;
}
const five = [100, 100, 100, 100, 500].map((ps, i) => pt(i + 1, { ps, result: "VICTORY", agent: "セージ", map: "アセント" }));

describe("v0.9.0 ダッシュボードの改善", () => {
  it("REQ-110 操作で描き直してもスクロール位置が戻らない", () => {
    const el = document.createElement("div");
    const orig = el.replaceChildren.bind(el);
    el.replaceChildren = (...a: (Node | string)[]) => { orig(...a); el.scrollTop = 0; }; // 実機は中身を消すと先頭に戻る
    renderDashboard(el, five, state(), { customMetrics: [], derived: [] }, noop);
    el.scrollTop = 240;
    renderDashboard(el, five, state({ heatmap: { metrics: ["ps", "k"] } }), { customMetrics: [], derived: [] }, noop);
    expect(el.scrollTop).toBe(240);
  });

  it("REQ-111 ヒートマップで勝利・ピック・ステージとの相関を見られる", () => {
    const pts = [
      pt(1, { result: "VICTORY", agent: "セージ", map: "アセント", ps: 100 }), pt(2, { result: "VICTORY", agent: "セージ", map: "アセント", ps: 90 }),
      pt(3, { result: "DEFEAT", agent: "ジェット", map: "ヘイヴン", ps: 40 }), pt(4, { result: "DEFEAT", agent: "ジェット", map: "ヘイヴン", ps: 50 }),
      pt(5, { result: "DRAW", agent: "セージ", map: "アセント", ps: 60 }),
    ];
    const ids = ["win", "agent:セージ", "agent:ジェット", "map:アセント"];
    const el = mount(pts, state({ heatmap: { metrics: ids } }));
    const r = (x: string, y: string) => el.querySelector(`.mm-dash-heatmap td[data-x="${x}"][data-y="${y}"]`)?.getAttribute("data-r");
    expect(r("agent:セージ", "win")).toBe("1"); // 引き分けの試合は勝利の値なし(4試合で計算)
    expect(r("agent:ジェット", "win")).toBe("-1");
    expect(r("map:アセント", "win")).toBe("1");
    // 選択肢にピック・ステージが自動で出る
    const boxes = Array.from(el.querySelectorAll<HTMLButtonElement>(".mm-dash-heatmap button.mm-heat-metric")).map((b) => b.dataset.metric);
    expect(boxes).toEqual(expect.arrayContaining(["win", "agent:セージ", "agent:ジェット", "map:アセント", "map:ヘイヴン"]));
  });

  it("REQ-112 棒と折れ線を切り替えられ、アウトパフォームの点が大きい", () => {
    // 強調はその試合より前の全履歴で判定する(T-0469)。基準になる過去20試合(Day 0)は表示しない
    const past = pastMatches((i) => ({ ps: i % 2 ? 110 : 90, result: "VICTORY", agent: "セージ", map: "アセント" }));
    const line = mount([...past, ...five], state({ filter: { range: { kind: "day", day: 1 }, agents: [], maps: [] }, trend: { metrics: ["ps"], overlay: false, kind: "line" } }));
    const radii = Array.from(line.querySelectorAll(".mm-chart-card circle.mm-dot")).map((c) => Number(c.getAttribute("r")));
    expect(radii).toHaveLength(5);
    expect(radii.slice(0, 4).every((x) => x === 5)).toBe(true);
    expect(radii[4]).toBeGreaterThan(5);
    expect(line.querySelectorAll(".mm-chart-card rect.mm-bar")).toHaveLength(0);
    const bar = mount(five, state({ trend: { metrics: ["ps"], overlay: false, kind: "bar" } }));
    expect(bar.querySelectorAll(".mm-chart-card rect.mm-bar-out")).toHaveLength(0); // 集計棒は試合単位の強調を付けない
    // 切り替えの操作は onState に渡る
    const states: { trend: { kind: string } }[] = [];
    const el = mount(five, state({ trend: { metrics: ["ps"], overlay: false, kind: "bar" } }), { ...noop, onState: (s: never) => states.push(s) });
    (el.querySelector('button.mm-kind-toggle[data-kind="line"]') as HTMLElement).click();
    expect(states[0].trend.kind).toBe("line");
  });

  it("REQ-113 絞り込み(期間・ピック・ステージ・成績)とリセット・件数", () => {
    // 成績はその試合より前の全履歴で判定し、先頭20試合は判定対象外(T-0469)。基準になる過去20試合を前に置く
    const history = pastMatches((i) => ({ ps: i % 2 ? 110 : 90, agent: "レイズ", map: "バインド", result: "VICTORY" }));
    const pts = [...history, ...five.map((p) => ({ ...p })), pt(6, { ps: 100, agent: "ジェット", map: "ヘイヴン", result: "DEFEAT" })];
    const out = mount(pts, state({ filter: { range: { kind: "all" }, agents: ["セージ"], maps: [], performance: "out" } }));
    expect(out.querySelectorAll(".mm-dash-table tbody tr")).toHaveLength(1); // セージの中で PS が突出した1試合
    expect(out.querySelector(".mm-filter-count")?.textContent).toContain("1 / 全26試合");
    for (const row of ["period", "pick", "stage", "perf"]) expect(out.querySelector(`.mm-filter-row[data-row="${row}"]`)).not.toBeNull();
    const under = mount(pts, state({ filter: { range: { kind: "all" }, agents: ["セージ"], maps: [], performance: "under" } }));
    expect(under.querySelectorAll(".mm-dash-table tbody tr")).toHaveLength(0); // 標準偏差1つ分以上悪い試合はない
    const states: { filter: object }[] = [];
    const el = mount(pts, state({ filter: { range: { kind: "recent", count: 3 }, agents: ["セージ"], maps: [], performance: "out" } }), { ...noop, onState: (s: never) => states.push(s) });
    (el.querySelector("button.mm-filter-reset") as HTMLElement).click();
    expect(states[0].filter).toEqual({ range: { kind: "all" }, agents: [], maps: [], performance: "all" });
  });

  it("REQ-114 まとめが大きなタイルで出る", () => {
    const el = mount(five.map((p) => ({ ...p, values: { ...p.values, k: 10, d: 5 } })));
    const tiles = el.querySelectorAll(".mm-dash-summary .mm-stat-tile");
    expect(tiles).toHaveLength(4);
    expect(Array.from(tiles).map((t) => t.querySelector(".mm-stat-label")?.textContent).join(",")).toContain("勝率");
    expect(tiles[0].querySelector(".mm-stat-value")?.textContent).not.toBe("");
  });
});

describe("v0.9.0 他のメンバーのスコアボード", () => {
  const members = [
    { name: "Ann", agent: "ジェット", ps: "80", k: "20", d: "10", a: "5", trade: "2", fb: "1", plants: "0", defuses: "0" },
    { name: "Bob", agent: "ソーヴァ", ps: "?", k: "3", d: "9", a: "1" },
  ];
  const withTeam = () => buildMatchMarkdown({ ...createInitialState([], 1), step: "confirm", scoreboard: INPUT, team: members } as never, defaultTemplates());

  it("REQ-115 メンバーのスコアボードを team ブロックに保存し、読み込み・表示・AI コピーに使う", () => {
    const md = withTeam();
    expect(md).toContain("```team\n- name: Ann | agent: ジェット | ps: 80 | kda: 20/10/5 | trade: 2 | fb: 1 | plants: 0 | defuses: 0\n- name: Bob | agent: ソーヴァ | ps: ? | kda: 3/9/1\n```");
    const sec = splitMatches(md)[0] as unknown as { teamBody?: string };
    const parsed = (team as unknown as Record<string, Fn>).parseTeam(sec.teamBody) as { members: { name: string; k: number; unknown?: string[] }[]; unreadable: unknown[] };
    expect(parsed.members.map((m) => m.name)).toEqual(["Ann", "Bob"]);
    expect(parsed.members[0].k).toBe(20);
    expect(parsed.members[1].unknown).toContain("ps");
    // 閲覧モードの表
    const el = document.createElement("div");
    (dom as unknown as Record<string, Fn>).renderTeamTable(el, parsed.members);
    expect(el.querySelectorAll("table.mm-team tbody tr")).toHaveLength(2);
    // AI 用コピー
    const input = collectDayAiInput(null, `# Day 1\n\n${md}`);
    expect(buildDayAiText(input, "")).toContain("Ann");
    // メンバーがいなければブロックは書かない
    const none = buildMatchMarkdown({ ...createInitialState([], 1), step: "confirm", scoreboard: INPUT } as never, defaultTemplates());
    expect(none).not.toContain("```team");
  });
  it("REQ-115 メンバーの入力チェック", () => {
    const errors = (team as unknown as Record<string, Fn>).validateTeamInput([{ name: "Ann", ps: "abc" }]) as { field: string }[];
    expect(errors.map((e) => e.field)).toContain("team.0.ps");
  });
});
