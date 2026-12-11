// @vitest-environment happy-dom
// お気に入りのエージェントを設定し、試合の記録で初期選択する(T-0387)
import { describe, expect, it } from "vitest";
import { splitMatches } from "../../src/core/note";
import { defaultSettings, effectiveFavoriteAgent, loadSettings } from "../../src/settings/settings";
import { renderSettings } from "../../src/shell/dom";
import { createInitialState } from "../../src/wizard/flow";

const prev = splitMatches("## 1戦目\n```scoreboard\nagent: ジェット\nmap: アセント\n```\n");

describe("createInitialState のお気に入りのエージェント", () => {
  it("お気に入りがあれば、前の試合のエージェントより優先して初期選択する。マップは前の試合の値", () => {
    const s = createInitialState(prev, 2, "セージ");
    expect(s.scoreboard.agent).toBe("セージ");
    expect(s.scoreboard.map).toBe("アセント");
  });
  it("お気に入りがなければ、これまでどおり前の試合のエージェント", () => {
    expect(createInitialState(prev, 2).scoreboard.agent).toBe("ジェット");
    expect(createInitialState(prev, 2, undefined).scoreboard.agent).toBe("ジェット");
    expect(createInitialState(prev, 2, "").scoreboard.agent).toBe("ジェット");
  });
  it("前の試合がなくても、お気に入りを初期選択する", () => {
    expect(createInitialState([], 1, "セージ").scoreboard).toEqual({ agent: "セージ" });
    expect(createInitialState([], 1).scoreboard).toEqual({});
  });
});

describe("設定", () => {
  it("既定は未設定(空)。保存済みの値を読み、文字列でなければ未設定にする", async () => {
    expect(defaultSettings().favoriteAgent).toBe("");
    const load = (v: unknown) => loadSettings({ load: async () => ({ settings: { favoriteAgent: v } }), save: async () => {} });
    expect((await load("セージ")).favoriteAgent).toBe("セージ");
    expect((await load(5)).favoriteAgent).toBe("");
    expect((await load(undefined)).favoriteAgent).toBe("");
  });
  it("effectiveFavoriteAgent: 一覧にあるエージェントだけを返す(一覧から外した・未設定は undefined)", () => {
    const s = { ...defaultSettings(), agents: ["セージ", "ジェット"] };
    expect(effectiveFavoriteAgent({ ...s, favoriteAgent: "セージ" })).toBe("セージ");
    expect(effectiveFavoriteAgent({ ...s, favoriteAgent: "消した" })).toBeUndefined();
    expect(effectiveFavoriteAgent({ ...s, favoriteAgent: "" })).toBeUndefined();
  });
  it("設定画面: エージェントの一覧から選べる(「なし」もある)。選ぶと保存される", () => {
    const changes: { favoriteAgent: string }[] = [];
    const el = document.createElement("div");
    renderSettings(el, { ...defaultSettings(), agents: ["セージ", "ジェット"], favoriteAgent: "ジェット" }, (s) => changes.push(s));
    const sel = el.querySelector('select[name="favoriteAgent"]') as HTMLSelectElement;
    expect(Array.from(sel.options).map((o) => o.value)).toEqual(["", "セージ", "ジェット"]);
    expect(sel.value).toBe("ジェット");
    sel.value = "セージ";
    sel.dispatchEvent(new Event("change"));
    expect(changes.at(-1)?.favoriteAgent).toBe("セージ");
    sel.value = "";
    sel.dispatchEvent(new Event("change"));
    expect(changes.at(-1)?.favoriteAgent).toBe("");
  });
  it("設定画面: お気に入りが一覧から外れていても、選択肢に残して表示する(消えて「なし」に見えない)", () => {
    const el = document.createElement("div");
    renderSettings(el, { ...defaultSettings(), agents: ["セージ"], favoriteAgent: "消した" }, () => {});
    const sel = el.querySelector('select[name="favoriteAgent"]') as HTMLSelectElement;
    expect(sel.value).toBe("消した");
  });
});
