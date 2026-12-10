import { describe, expect, it } from "vitest";
import { createInitialState, goBack, goNext } from "../../src/wizard/flow";
import { STEP_ORDER, type StepId, type WizardState } from "../../src/wizard/types";

const OK = { result: "VICTORY", score_ally: "13", score_enemy: "2", agent: "セージ", ps: "57", k: "1", d: "8", a: "7" };
const at = (step: StepId, over: Partial<WizardState> = {}): WizardState => ({ ...createInitialState([], 1), step, ...over });

describe("goNext", () => {
  it("info → briefing → result → analysis → freeform → confirm の順に進む", () => {
    const order: StepId[] = [];
    let s = at("info", { scoreboard: OK });
    for (let i = 0; i < 6; i++) {
      order.push(s.step);
      s = goNext(s).state;
    }
    expect(order).toEqual(["info", "briefing", "result", "analysis", "freeform", "confirm"]);
    expect(s.step).toBe("confirm");
  });
  it("result で入力チェックを通れば analysis へ進む", () => {
    const r = goNext(at("result", { scoreboard: OK }));
    expect(r.state.step).toBe("analysis");
    expect(r.errors).toEqual([]);
  });
  it("result で検査に失敗すれば進まず、エラーを返す", () => {
    const r = goNext(at("result", { scoreboard: { ...OK, ps: "" } }));
    expect(r.state.step).toBe("result");
    expect(r.errors.map((e) => e.field)).toEqual(["ps"]);
  });
  it("confirm では進まずそのまま返す", () => {
    const s = at("confirm");
    const r = goNext(s);
    expect(r.state.step).toBe("confirm");
    expect(r.errors).toEqual([]);
  });
  it("進んでも入力内容を保つ", () => {
    const s = at("briefing", { fields: { focus: ["詰める"] }, scoreboard: { agent: "セージ" } });
    const n = goNext(s).state;
    expect(n.fields).toEqual({ focus: ["詰める"] });
    expect(n.scoreboard).toEqual({ agent: "セージ" });
    expect(n.matchNumber).toBe(1);
  });
});

describe("goBack", () => {
  it("前の画面へ戻る", () => {
    expect(goBack(at("analysis")).step).toBe("result");
    expect(goBack(at("confirm")).step).toBe("freeform");
  });
  it("info では動かない", () => expect(goBack(at("info")).step).toBe("info"));
  it("戻っても入力内容を保つ", () => {
    const s = at("result", { scoreboard: { acs: "5" }, fields: { good: ["x"] } });
    const b = goBack(s);
    expect(b.scoreboard).toEqual({ acs: "5" });
    expect(b.fields).toEqual({ good: ["x"] });
  });
});

describe("新しい画面の順(T-0226)", () => {
  const at2 = (step: string) => ({ step, matchNumber: 1, fields: {}, scoreboard: { result: "VICTORY", score_ally: "13", score_enemy: "2", agent: "セージ", ps: "57", k: "1", d: "8", a: "7" } }) as unknown as Parameters<typeof goNext>[0];
  it.fails("STEP_ORDER が info → result → reflection → confirm で、goNext・goBack がそれに従う [T-0226]", () => {
    expect([...STEP_ORDER]).toEqual(["info", "result", "reflection", "confirm"]);
    const seen: string[] = [];
    let s = at2("info");
    for (let i = 0; i < 4; i++) { seen.push(s.step); s = goNext(s).state; }
    expect(seen).toEqual(["info", "result", "reflection", "confirm"]);
    expect(goBack(at2("confirm")).step).toBe("reflection");
    expect(goBack(at2("reflection")).step).toBe("result");
    expect(goBack(at2("info")).step).toBe("info");
  });
});
