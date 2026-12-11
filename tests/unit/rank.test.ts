// @vitest-environment happy-dom
// ランクマッチのランク(ティア)と RR を記録する(T-0396)
import { describe, expect, it } from "vitest";
import { RANKS, rankTier } from "../../src/core/ranks";
import { parseScoreboard, serializeScoreboard } from "../../src/core/scoreboard";
import { allMetrics, metricLabel, metricValue } from "../../src/graph/aggregate";
import type { MatchPoint } from "../../src/graph/types";
import { renderWizardStep } from "../../src/shell/dom";
import { buildCardModel } from "../../src/view/card";
import { createInitialState } from "../../src/wizard/flow";
import { scoreboardToInput, toScoreboardValues, validateScoreboardInput } from "../../src/wizard/validation";

describe("ランクの一覧", () => {
  it("アイアン1〜イモータル3の24段階とレディアントの、計25段階を弱い順に持つ", () => {
    expect(RANKS).toHaveLength(25);
    expect(RANKS[0]).toBe("アイアン1");
    expect(RANKS[23]).toBe("イモータル3");
    expect(RANKS[24]).toBe("レディアント");
  });
  it("rankTier: 段階(1〜25)にする。一覧にない名前は null", () => {
    expect(rankTier("アイアン1")).toBe(1);
    expect(rankTier("ゴールド2")).toBe(11);
    expect(rankTier("レディアント")).toBe(25);
    expect(rankTier("謎のランク")).toBeNull();
    expect(rankTier(undefined)).toBeNull();
  });
});

describe("scoreboard ブロックの rank・rr", () => {
  const body = "result: VICTORY\nscore: 13-9\nagent: セージ\nmap: アセント\nrank: ゴールド2\nrr: 45\nps: 80";
  it("読み込み・書き出しができる(map の次)。往復で変わらない", () => {
    const p = parseScoreboard(body);
    expect(p.values.rank).toBe("ゴールド2");
    expect(p.values.rr).toBe(45);
    expect(p.unreadable).toEqual([]);
    expect(serializeScoreboard(p.values, p.unknownLines)).toBe("result: VICTORY\nscore: 13-9\nagent: セージ\nmap: アセント\nrank: ゴールド2\nrr: 45\nps: 80");
  });
  it("ランク戦でない試合(rank なし)の書き出しは、これまでと同じ", () => {
    expect(serializeScoreboard(parseScoreboard("result: VICTORY\nscore: 13-9").values)).toBe("result: VICTORY\nscore: 13-9");
  });
  it("`rank: ?` は不明、rr が数字でなければ読めない行", () => {
    const u = parseScoreboard("rank: ?\nrr: ?");
    expect(u.values.unknown).toEqual(expect.arrayContaining(["rank", "rr"]));
    expect(serializeScoreboard(u.values)).toBe("rank: ?\nrr: ?");
    expect(parseScoreboard("rr: たくさん").unreadable).toHaveLength(1);
  });
  it("入力の検査(rr は任意、0〜999 の整数)と、入力 ↔ 値の往復", () => {
    const base = { result: "VICTORY", score_ally: "13", score_enemy: "9", ps: "80", k: "1", d: "1", a: "1", agent: "セージ" };
    expect(validateScoreboardInput({ ...base, rank: "ゴールド2", rr: "45" }).filter((e) => e.field === "rr")).toEqual([]);
    expect(validateScoreboardInput({ ...base }).filter((e) => e.field === "rr" || e.field === "rank")).toEqual([]);
    expect(validateScoreboardInput({ ...base, rr: "1000" }).some((e) => e.field === "rr")).toBe(true);
    expect(validateScoreboardInput({ ...base, rr: "4.5" }).some((e) => e.field === "rr")).toBe(true);
    const values = toScoreboardValues({ ...base, rank: "ゴールド2", rr: "45" });
    expect(values.rank).toBe("ゴールド2");
    expect(values.rr).toBe(45);
    expect(scoreboardToInput(values)).toMatchObject({ rank: "ゴールド2", rr: "45" });
  });
});

describe("指標(ランク・RR)", () => {
  const pt = (rank?: string, rr?: number): MatchPoint => ({ day: 1, matchNumber: 1, path: "p", label: "D1-1", values: { custom: {}, ...(rank ? { rank } : {}), ...(rr !== undefined ? { rr } : {}) } as never });
  it("rank_tier はランクの段階(1〜25)、rr は RR。どちらもなければ null", () => {
    expect(metricValue(pt("ゴールド2", 45), "rank_tier")).toBe(11);
    expect(metricValue(pt("ゴールド2", 45), "rr")).toBe(45);
    expect(metricValue(pt(), "rank_tier")).toBeNull();
    expect(metricValue(pt("謎"), "rank_tier")).toBeNull();
    expect(metricValue(pt(), "rr")).toBeNull();
  });
  it("指標の一覧にあり、名前がつく", () => {
    const ids = allMetrics([]).map((m) => m.id);
    expect(ids).toEqual(expect.arrayContaining(["rank_tier", "rr"]));
    expect(metricLabel("rank_tier")).toBe("ランク(段階)");
    expect(metricLabel("rr")).toBe("RR");
  });
});

describe("カード", () => {
  it("rank があれば、ヘッダーに「ランク」を出す(RR があれば添える)。なければ出さない", () => {
    const m = (b: string) => buildCardModel(parseScoreboard(b));
    expect(m("result: VICTORY\nrank: ゴールド2\nrr: 45").header.rank).toBe("ゴールド2 (RR 45)");
    expect(m("result: VICTORY\nrank: ゴールド2").header.rank).toBe("ゴールド2");
    expect(m("result: VICTORY").header.rank).toBeUndefined();
  });
});

describe("ウィザード(試合の記録)", () => {
  const draw = (scoreboard: Record<string, string> = {}) => {
    const el = document.createElement("div");
    const changes: Record<string, unknown>[] = [];
    const state = { ...createInitialState([], 1), step: "result" as const, scoreboard };
    renderWizardStep(el, state, [], [], { onChange: (s: { scoreboard: unknown }) => changes.push(s.scoreboard as never), onNext: () => {}, onBack: () => {} } as never, { agents: ["セージ"], maps: ["アセント"] });
    return { el, changes };
  };
  it("ランクの選択欄(ランク戦でないなら未選択)と RR の入力欄がある。ランクは弱い順に25段階", () => {
    const { el } = draw();
    const sel = el.querySelector('select[data-field="rank"]') as HTMLSelectElement;
    expect(sel).not.toBeNull();
    const values = Array.from(sel.options).map((o) => o.value);
    expect(values.slice(0, 2)).toEqual(["", "?"]);
    expect(values.slice(2)).toEqual([...RANKS]);
    expect(el.querySelector('input[data-field="rr"]')).not.toBeNull();
  });
  it("ランクを選ぶと、スコアボードの rank に入る。いまの値が選ばれて見える", () => {
    const { el, changes } = draw({ rank: "ゴールド2" });
    const sel = el.querySelector('select[data-field="rank"]') as HTMLSelectElement;
    expect(sel.value).toBe("ゴールド2");
    sel.value = "プラチナ1";
    sel.dispatchEvent(new Event("change"));
    expect(changes.at(-1)?.rank).toBe("プラチナ1");
  });
});
