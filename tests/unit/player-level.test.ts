// @vitest-environment happy-dom
// Day の終わりにプレーヤーレベルを記入し、ダッシュボードで日ごとの推移を見る(T-0391)
import { describe, expect, it } from "vitest";
import { parseDayLevel, parseLevelInput, setDayLevel } from "../../src/core/day";
import type { NoteStore } from "../../src/core/types";
import { collectLevels, levelPoints } from "../../src/graph/aggregate";
import { defaultDashboard } from "../../src/graph/refresh";
import { renderDashboard, renderDayForm } from "../../src/shell/dom";
import { saveDayLevel } from "../../src/shell/commands";
import { defaultTemplates } from "../../src/wizard/flow";

const DAY = "記入日時: 2026-12-10 09:00\n\n## 1戦目\n```scoreboard\nresult: VICTORY\nscore: 13-9\n```\n";

describe("Day ノートの `レベル: N`", () => {
  it("読む: 先頭(最初の ## 見出しの前)の `レベル: 数字` 行。全角コロン・前後の空白も読む。なければ null", () => {
    expect(parseDayLevel("記入日時: x\nレベル: 42\n\n## 1戦目\n")).toBe(42);
    expect(parseDayLevel("レベル：  7  \n")).toBe(7);
    expect(parseDayLevel(DAY)).toBeNull();
    expect(parseDayLevel("レベル: たくさん\n")).toBeNull();
    expect(parseDayLevel("## 1戦目\nレベル: 5\n")).toBeNull(); // 試合の中の行は読まない
  });
  it("書く: 記入日時の行の次に足す。あれば置き換え、null なら行を消す。ほかの部分は変えない", () => {
    const set = setDayLevel(DAY, 30);
    expect(set).toBe("記入日時: 2026-12-10 09:00\nレベル: 30\n\n## 1戦目\n```scoreboard\nresult: VICTORY\nscore: 13-9\n```\n");
    expect(setDayLevel(set, 31)).toBe(set.replace("レベル: 30", "レベル: 31"));
    expect(setDayLevel(set, null)).toBe(DAY);
    expect(setDayLevel("## 1戦目\nx\n", 5)).toBe("レベル: 5\n\n## 1戦目\nx\n"); // 記入日時がなければ先頭
    expect(setDayLevel("", 5)).toBe("レベル: 5\n");
  });
  it("書く: 改行が CRLF のノートは CRLF のまま", () => {
    expect(setDayLevel("記入日時: x\r\n\r\n## 1戦目\r\n", 9)).toBe("記入日時: x\r\nレベル: 9\r\n\r\n## 1戦目\r\n");
  });
  it("入力の検査: 空は未記入(null)、1〜9999 の整数だけ。全角数字も読む", () => {
    expect(parseLevelInput("")).toEqual({ ok: true, level: null });
    expect(parseLevelInput("  ")).toEqual({ ok: true, level: null });
    expect(parseLevelInput("45")).toEqual({ ok: true, level: 45 });
    expect(parseLevelInput("４５")).toEqual({ ok: true, level: 45 });
    for (const bad of ["0", "-3", "4.5", "abc", "10000"]) expect(parseLevelInput(bad).ok).toBe(false);
  });
});

function memoryStore(files: Record<string, string>): NoteStore & { files: Record<string, string> } {
  return {
    files,
    listNotes: async () => Object.keys(files),
    read: async (p) => files[p],
    create: async (p, c) => { files[p] = c; },
    process: async (p, u) => { files[p] = u(files[p]); },
  };
}

describe("レベルの集計と保存", () => {
  it("collectLevels: レベルのある Day だけを、Day 番号順に返す", async () => {
    const store = memoryStore({
      "試合メモ/Day 10.md": "レベル: 50\n",
      "試合メモ/Day 2.md": "記入日時: x\nレベル: 20\n",
      "試合メモ/Day 3.md": "記入日時: x\n",
    });
    expect(await collectLevels(store, "試合メモ/")).toEqual([
      { day: 2, level: 20, path: "試合メモ/Day 2.md" },
      { day: 10, level: 50, path: "試合メモ/Day 10.md" },
    ]);
  });
  it("levelPoints: Day ごとの点(ラベル Day N、値は custom.レベル)にする", () => {
    const pts = levelPoints([{ day: 2, level: 20, path: "p" }]);
    expect(pts[0].label).toBe("Day 2");
    expect(pts[0].values.custom["レベル"]).toBe(20);
  });
  it("saveDayLevel: Day ノートに書き、null なら消す。ほかは変えない", async () => {
    const store = memoryStore({ "試合メモ/Day 1.md": DAY });
    await saveDayLevel(store, "試合メモ/Day 1.md", 12);
    expect(parseDayLevel(store.files["試合メモ/Day 1.md"])).toBe(12);
    expect(store.files["試合メモ/Day 1.md"]).toContain("## 1戦目");
    await saveDayLevel(store, "試合メモ/Day 1.md", null);
    expect(store.files["試合メモ/Day 1.md"]).toBe(DAY);
  });
});

describe("入力欄(Dayの分析を書く)", () => {
  const draw = (kind: "briefing" | "analysis", level: number | null) => {
    const el = document.createElement("div");
    const typed: string[] = [];
    renderDayForm(el, kind, defaultTemplates(), {}, [], { onChange: () => {}, onSave: () => {}, level, onLevel: (v) => typed.push(v) });
    return { el, typed };
  };
  it("分析の画面に「プレーヤーレベル」の入力欄があり、いまの値が入る。入力すると知らせる", () => {
    const { el, typed } = draw("analysis", 33);
    const input = el.querySelector('input[name="level"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.value).toBe("33");
    input.value = "34";
    input.dispatchEvent(new Event("input"));
    expect(typed).toEqual(["34"]);
  });
  it("未記入なら空。ブリーフィングの画面には出さない", () => {
    expect((draw("analysis", null).el.querySelector('input[name="level"]') as HTMLInputElement).value).toBe("");
    expect(draw("briefing", 5).el.querySelector('input[name="level"]')).toBeNull();
  });
});

describe("ダッシュボードのレベルの推移", () => {
  const point = { day: 1, matchNumber: 1, path: "p", label: "D1-1", values: { result: "VICTORY" as const, custom: {}, unknown: [] } };
  const draw = (levels?: { day: number; level: number; path: string }[]) => {
    const el = document.createElement("div");
    Object.defineProperty(el, "clientWidth", { value: 800 });
    renderDashboard(el, [point as never], defaultDashboard(), { customMetrics: [], derived: [], ...(levels ? { levels } : {}) }, { onState: () => {}, onOpenMatch: () => {}, onRecord: () => {} });
    return el;
  };
  it("レベルがあれば、「レベルの推移」に折れ線(点は Day ごと)を出す", () => {
    const box = draw([{ day: 1, level: 10, path: "a" }, { day: 2, level: 14, path: "b" }]).querySelector(".mm-dash-level") as HTMLElement;
    expect(box.textContent).toContain("レベルの推移");
    expect(box.querySelectorAll("svg circle").length).toBe(2);
    expect(box.textContent).toContain("Day 2");
  });
  it("レベルがなければ、書き方の案内を出す", () => {
    const box = draw([]).querySelector(".mm-dash-level") as HTMLElement;
    expect(box.querySelector("svg")).toBeNull();
    expect(box.textContent).toContain("Dayの分析を書く");
  });
});
