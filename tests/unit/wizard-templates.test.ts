import { describe, expect, it } from "vitest";
import { createInitialState, defaultTemplates } from "../../src/wizard/flow";
import type { MatchSection } from "../../src/core/types";

const match = (n: number, body?: string): MatchSection => ({ matchNumber: n, headingLine: 0, text: "", scoreboardBody: body });

describe("defaultTemplates", () => {
  const t = defaultTemplates();
  const fieldsOf = (heading: string) => t.find((x) => x.heading === heading)?.fields.map((f) => f.label);
  it("試合の情報・ブリーフィング・分析・自由記述の4ステップの見出しを持つ", () => {
    expect(t.map((x) => x.heading)).toEqual(["試合の情報", "ブリーフィング", "分析", "自由記述"]);
    expect(t.map((x) => x.step)).toEqual(["info", "briefing", "analysis", "freeform"]);
  });
  it("ブリーフィングの欄は「前回までの反省」「この試合で意識すること」", () => {
    expect(fieldsOf("ブリーフィング")).toEqual(["前回までの反省", "この試合で意識すること"]);
  });
  it("分析の欄は「良かった点」「課題」「次の試合で試すこと」", () => {
    expect(fieldsOf("分析")).toEqual(["良かった点", "課題", "次の試合で試すこと"]);
  });
  it("箇条書きの欄は kind が list", () => {
    expect(t.find((x) => x.step === "analysis")?.fields.every((f) => f.kind === "list")).toBe(true);
    expect(t.find((x) => x.step === "freeform")?.fields[0].kind).toBe("text");
    const ids = t.flatMap((x) => x.fields.map((f) => f.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("createInitialState", () => {
  it("最初の画面は info", () => expect(createInitialState([], 1).step).toBe("info"));
  it("matchNumber に渡された番号を入れる", () => expect(createInitialState([], 3).matchNumber).toBe(3));
  it("前の試合の agent・map を初期値にする(最後の試合の値)", () => {
    const s = createInitialState([match(1, "agent: ジェット"), match(2, "agent: セージ\nmap: アセント")], 3);
    expect(s.scoreboard.agent).toBe("セージ");
    expect(s.scoreboard.map).toBe("アセント");
  });
  it("前の試合がなければ空", () => {
    expect(createInitialState([], 1).scoreboard).toEqual({});
    expect(createInitialState([match(1)], 2).scoreboard).toEqual({});
  });
  it("scoreboard の欄はそれ以外は空", () => {
    const s = createInitialState([match(1, "agent: セージ\nacs: 57")], 2);
    expect(Object.keys(s.scoreboard)).toEqual(["agent"]);
    expect(s.fields).toEqual({});
  });
});

describe("defaultTemplates の新しい構成(T-0226)", () => {
  const t = defaultTemplates();
  const fields = (step: string) => t.find((x) => x.step === step)?.fields.map((f) => [f.id, f.label, f.kind]);
  it.fails("info・briefing・reflection・analysis の順で、見出しは 試合の情報・ブリーフィング・振り返り・分析 [T-0226]", () => {
    expect(t.map((x) => x.step)).toEqual(["info", "briefing", "reflection", "analysis"]);
    expect(t.map((x) => x.heading)).toEqual(["試合の情報", "ブリーフィング", "振り返り", "分析"]);
  });
  it.fails("欄の id・表示名・kind が設計どおり [T-0226]", () => {
    expect(fields("info")).toEqual([]);
    expect(fields("briefing")).toEqual([["reflection", "前回までの反省", "list"], ["focus", "このDayで意識すること", "list"]]);
    expect(fields("reflection")).toEqual([["review", "振り返り", "text"]]);
    expect(fields("analysis")).toEqual([["good", "良かった点", "list"], ["issues", "課題", "list"], ["next", "次のDayで試すこと", "list"]]);
    const ids = t.flatMap((x) => x.fields.map((f) => f.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});
