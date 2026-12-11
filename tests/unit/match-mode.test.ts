// @vitest-environment happy-dom
// 各スタイル(モード)のマッチの入力に対応する(T-0401)
import { describe, expect, it } from "vitest";
import { MODES, modeSpec } from "../../src/core/modes";
import { splitMatches } from "../../src/core/note";
import { parseScoreboard, serializeScoreboard } from "../../src/core/scoreboard";
import { applyFilter } from "../../src/graph/aggregate";
import { defaultDashboard, loadDashboardState } from "../../src/graph/refresh";
import type { MatchPoint } from "../../src/graph/types";
import { renderCard, renderDashboard, renderWizardStep } from "../../src/shell/dom";
import { buildCardModel } from "../../src/view/card";
import { createInitialState } from "../../src/wizard/flow";
import { validateScoreboardInput } from "../../src/wizard/validation";

describe("スタイルの一覧と仕様", () => {
  it("10種類。コンペティティブが先頭", () => {
    expect(MODES.map((m) => m.name)).toEqual(["コンペティティブ", "アンレート", "スウィフトプレイ", "スパイクラッシュ", "プレミア", "カスタム", "デスマッチ", "チームデスマッチ", "エスカレーション", "レプリケーション"]);
  });
  it("ラウンド制(ラウンドの記録・開始サイド・スパイク)は、デスマッチ系・エスカレーション・レプリケーション以外", () => {
    for (const n of ["コンペティティブ", "アンレート", "スウィフトプレイ", "スパイクラッシュ", "プレミア", "カスタム"]) expect(modeSpec(n)).toMatchObject({ rounds: true, objective: true });
    for (const n of ["デスマッチ", "チームデスマッチ", "エスカレーション", "レプリケーション"]) expect(modeSpec(n)).toMatchObject({ rounds: false, objective: false });
  });
  it("ランクはコンペティティブだけ。スコアの上限はスタイルごと(スパイクラッシュ 7、デスマッチ系は大きく、ほかは 30)", () => {
    expect(MODES.filter((m) => m.rank).map((m) => m.name)).toEqual(["コンペティティブ"]);
    expect(modeSpec("スパイクラッシュ").scoreMax).toBe(7);
    expect(modeSpec("デスマッチ").scoreMax).toBe(100);
    expect(modeSpec("チームデスマッチ").scoreMax).toBe(150);
    expect(modeSpec("アンレート").scoreMax).toBe(30);
  });
  it("未設定・一覧にない名前は、これまでどおり(全部の入力欄・上限 30)", () => {
    for (const n of [undefined, "", "謎のスタイル"]) expect(modeSpec(n)).toMatchObject({ rounds: true, objective: true, rank: true, scoreMax: 30 });
  });
});

describe("scoreboard ブロックの mode", () => {
  it("読み込み・書き出しができる(map の次、rank の前)。ない試合の書き出しは、これまでと同じ", () => {
    const p = parseScoreboard("result: VICTORY\nscore: 13-9\nmap: アセント\nmode: アンレート\nps: 80");
    expect(p.values.mode).toBe("アンレート");
    expect(serializeScoreboard(p.values)).toBe("result: VICTORY\nscore: 13-9\nmap: アセント\nmode: アンレート\nps: 80");
    expect(serializeScoreboard(parseScoreboard("result: VICTORY\nscore: 13-9").values)).toBe("result: VICTORY\nscore: 13-9");
    expect(parseScoreboard("mode: ?").values.unknown).toContain("mode");
  });
});

describe("入力の検査(スコアの上限がスタイルで変わる)", () => {
  const base = { result: "VICTORY", ps: "80", k: "1", d: "1", a: "1", agent: "セージ" };
  const scoreErr = (mode: string | undefined, a: string, e: string) =>
    validateScoreboardInput({ ...base, ...(mode ? { mode } : {}), score_ally: a, score_enemy: e }).filter((x) => x.field === "score_ally" || x.field === "score_enemy");
  it("スパイクラッシュは 7 まで", () => {
    expect(scoreErr("スパイクラッシュ", "7", "3")).toEqual([]);
    expect(scoreErr("スパイクラッシュ", "8", "3")).toHaveLength(1);
  });
  it("デスマッチは 100 まで。スタイル未設定は 30 まで", () => {
    expect(scoreErr("デスマッチ", "40", "35")).toEqual([]);
    expect(scoreErr("デスマッチ", "101", "35")).toHaveLength(1);
    expect(scoreErr(undefined, "31", "3")).toHaveLength(1);
    expect(scoreErr("コンペティティブ", "13", "11")).toEqual([]);
  });
  it("スタイル名は30文字まで", () => {
    expect(validateScoreboardInput({ ...base, score_ally: "1", score_enemy: "1", mode: "あ".repeat(31) }).some((e) => e.field === "mode")).toBe(true);
  });
});

describe("ウィザード", () => {
  const draw = (step: "info" | "result", scoreboard: Record<string, string | undefined> = {}) => {
    const el = document.createElement("div");
    const changes: Record<string, unknown>[] = [];
    const state = { ...createInitialState([], 1), step, scoreboard: scoreboard as never };
    renderWizardStep(el, state, [], [], { onChange: (s: { scoreboard: unknown }) => changes.push(s.scoreboard as never), onNext: () => {}, onBack: () => {}, onPaste: () => {}, onSave: () => {} } as never, { agents: ["セージ"], maps: ["アセント"] });
    return { el, changes };
  };
  it("最初の画面に「マッチのスタイル」の選択欄(エージェントの上)。選ぶと mode に入る", () => {
    const { el, changes } = draw("info", { mode: "アンレート" });
    const sel = el.querySelector('select[data-field="mode"]') as HTMLSelectElement;
    expect(Array.from(sel.options).map((o) => o.value).slice(2)).toEqual(MODES.map((m) => m.name));
    expect(sel.value).toBe("アンレート");
    const fields = Array.from(el.querySelectorAll("select[data-field]")).map((s) => (s as HTMLElement).dataset.field);
    expect(fields.slice(0, 2)).toEqual(["mode", "agent"]);
    sel.value = "デスマッチ";
    sel.dispatchEvent(new Event("change"));
    expect(changes.at(-1)?.mode).toBe("デスマッチ");
  });
  it("コンペティティブ(や未設定)なら、ラウンドの記録・ランク・スパイク関連の欄がある", () => {
    for (const sb of [{ mode: "コンペティティブ" }, {}]) {
      const { el } = draw("result", sb);
      expect(el.querySelector(".mm-rounds")).not.toBeNull();
      expect(el.querySelector('select[data-field="rank"]')).not.toBeNull();
      expect(el.querySelector('input[data-field="plants"]')).not.toBeNull();
    }
  });
  it("アンレートなら、ランクの欄だけ出さない。ラウンド・スパイクはある", () => {
    const { el } = draw("result", { mode: "アンレート" });
    expect(el.querySelector('select[data-field="rank"]')).toBeNull();
    expect(el.querySelector('input[data-field="rr"]')).toBeNull();
    expect(el.querySelector(".mm-rounds")).not.toBeNull();
    expect(el.querySelector('input[data-field="plants"]')).not.toBeNull();
  });
  it("デスマッチ系なら、ラウンドの記録・ランク・スパイク関連の欄を出さない。スコア・キル・デスはある", () => {
    const { el } = draw("result", { mode: "デスマッチ" });
    expect(el.querySelector(".mm-rounds")).toBeNull();
    expect(el.querySelector('select[data-field="rank"]')).toBeNull();
    for (const k of ["plants", "defuses", "plant_r", "defuse_r"]) expect(el.querySelector(`input[data-field="${k}"]`)).toBeNull();
    for (const k of ["score_ally", "k", "d"]) expect(el.querySelector(`input[data-field="${k}"]`)).not.toBeNull();
  });
});

describe("初期値", () => {
  it("前の試合のスタイルを引き継ぐ(エージェント・マップと同じ)。ランクは引き継がない", () => {
    const prev = splitMatches("## 1戦目\n```scoreboard\nagent: ジェット\nmap: アセント\nmode: アンレート\nrank: ゴールド2\n```\n");
    const s = createInitialState(prev, 2);
    expect(s.scoreboard).toMatchObject({ agent: "ジェット", map: "アセント", mode: "アンレート" });
    expect(s.scoreboard.rank).toBeUndefined();
  });
});

describe("カード", () => {
  it("ヘッダーにスタイルを出す。なければ出さない", () => {
    expect(buildCardModel(parseScoreboard("result: VICTORY\nmode: アンレート")).header.mode).toBe("アンレート");
    expect(buildCardModel(parseScoreboard("result: VICTORY")).header.mode).toBeUndefined();
    const el = document.createElement("div");
    renderCard(el, buildCardModel(parseScoreboard("result: VICTORY\nmode: アンレート")), { onEdit: () => {} } as never);
    expect(el.textContent).toContain("アンレート");
  });
});

describe("絞り込み(ダッシュボード)", () => {
  const pt = (n: number, mode?: string): MatchPoint => ({ day: 1, matchNumber: n, path: "p", label: `D1-${n}`, values: { custom: {}, result: "VICTORY", ...(mode ? { mode } : {}) } as never });
  const points = [pt(1, "コンペティティブ"), pt(2, "アンレート"), pt(3), pt(4, "コンペティティブ")];
  const filter = (modes?: string[]) => ({ range: { kind: "all" as const }, agents: [], maps: [], ...(modes ? { modes } : {}) });
  it("スタイルで絞れる(複数可)。指定がなければすべて(スタイル未設定の試合も含む)", () => {
    expect(applyFilter(points, filter()).map((p) => p.matchNumber)).toEqual([1, 2, 3, 4]);
    expect(applyFilter(points, filter([])).map((p) => p.matchNumber)).toEqual([1, 2, 3, 4]);
    expect(applyFilter(points, filter(["コンペティティブ"])).map((p) => p.matchNumber)).toEqual([1, 4]);
    expect(applyFilter(points, filter(["コンペティティブ", "アンレート"])).map((p) => p.matchNumber)).toEqual([1, 2, 4]);
  });
  it("画面に「スタイル」の行があり、押すと modes の選択が入れ替わる。試合にあるスタイルだけ出る", () => {
    const el = document.createElement("div");
    Object.defineProperty(el, "clientWidth", { value: 800 });
    const states: { filter: { modes?: string[] } }[] = [];
    renderDashboard(el, points, defaultDashboard(), { customMetrics: [], derived: [] }, { onState: (s) => states.push(s as never), onOpenMatch: () => {}, onRecord: () => {} });
    const row = el.querySelector('[data-row="mode"], .mm-filter-mode') as HTMLElement | null;
    expect(row).not.toBeNull();
    const chips = Array.from((row as HTMLElement).querySelectorAll("button")).map((b) => b.textContent);
    expect(chips).toEqual(["コンペティティブ", "アンレート"]);
    ((row as HTMLElement).querySelector("button") as HTMLButtonElement).click();
    expect(states.at(-1)?.filter.modes).toEqual(["コンペティティブ"]);
  });
  it("保存済みの絞り込み(modes のない昔の状態)も読める", async () => {
    const kv = { load: async () => ({ filter: { range: { kind: "all" }, agents: [], maps: [] } }), save: async () => {} };
    const s = await loadDashboardState(kv as never);
    expect(s.filter.modes ?? []).toEqual([]);
  });
});
