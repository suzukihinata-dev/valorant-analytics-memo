import { describe, expect, it } from "vitest";
import { isRequiredNumField, validateScoreboardInput } from "../../src/wizard/validation";

const OK = { result: "VICTORY", score_ally: "13", score_enemy: "2", agent: "セージ", ps: "57", k: "1", d: "8", a: "7" };
const fields = (input: Parameters<typeof validateScoreboardInput>[0]) => validateScoreboardInput(input).map((e) => e.field).sort();

describe("validateScoreboardInput", () => {
  it("必須が空ならエラー", () => {
    expect(fields({})).toEqual(["a", "agent", "d", "k", "ps", "result", "score_ally", "score_enemy"]);
    expect(fields({ ...OK, ps: "  " })).toEqual(["ps"]);
  });
  it("範囲外はエラー", () => {
    expect(fields({ ...OK, score_ally: "31" })).toEqual(["score_ally"]);
    expect(fields({ ...OK, ps: "501" })).toEqual(["ps"]);
    expect(fields({ ...OK, acs: "1000" })).toEqual(["acs"]);
    expect(fields({ ...OK, k: "100" })).toEqual(["k"]);
    expect(fields({ ...OK, score_ally: "30", ps: "500", acs: "999", k: "99" })).toEqual([]);
    expect(fields({ ...OK, k: "-1" })).toEqual(["k"]);
  });
  it("agent が 31 文字以上ならエラー", () => {
    expect(fields({ ...OK, agent: "あ".repeat(31) })).toEqual(["agent"]);
    expect(fields({ ...OK, agent: "あ".repeat(30) })).toEqual([]);
  });
  it("数字でない値はエラー", () => {
    expect(fields({ ...OK, d: "x" })).toEqual(["d"]);
  });
  it("整数の欄に小数はエラー", () => {
    expect(fields({ ...OK, k: "1.5" })).toEqual(["k"]);
  });
  it("任意項目は空欄でもエラーにしない", () => {
    expect(fields({ ...OK, map: "", econ: "", dmg_r: "" })).toEqual([]);
  });
  it("任意項目の範囲外はエラー", () => {
    expect(fields({ ...OK, dmg_r: "1000" })).toEqual(["dmg_r"]);
    expect(fields({ ...OK, kill_r: "10" })).toEqual(["kill_r"]);
    expect(fields({ ...OK, map: "あ".repeat(31) })).toEqual(["map"]);
  });
  it("全角数字・「,」区切りの小数を受け付ける", () => {
    expect(fields({ ...OK, ps: "５７", dmg_r: "３８，９" })).toEqual([]);
  });
  it("エラーは欄のキーと理由を持つ", () => {
    const e = validateScoreboardInput({ ...OK, ps: "" });
    expect(e).toHaveLength(1);
    expect(e[0].field).toBe("ps");
    expect(e[0].message.length).toBeGreaterThan(0);
  });
  it("すべて正しければ空配列", () => {
    expect(validateScoreboardInput(OK)).toEqual([]);
    expect(fields({ ...OK, result: "WIN" })).toEqual(["result"]);
  });
});

describe("isRequiredNumField", () => {
  it("score_ally・score_enemy・ps・k・d・a は true", () => {
    for (const k of ["score_ally", "score_enemy", "ps", "k", "d", "a"]) expect(isRequiredNumField(k)).toBe(true);
  });
  it("econ・dmg_r など任意の項目と、未知のキーは false", () => {
    for (const k of ["econ", "dmg_r", "defuse_r", "unknown"]) expect(isRequiredNumField(k)).toBe(false);
  });
});

describe("ps・acs・trade の入力チェック(T-0187)", () => {
  const ok = { ...OK, ps: "57" };
  const f = (i: Record<string, string>) => validateScoreboardInput(i).map((e) => e.field).sort();
  it("ps が空ならエラー、acs が空でもエラーにならない", () => {
    expect(f({ ...ok, ps: " " })).toEqual(["ps"]);
    expect(f({ ...ok, acs: "" })).toEqual([]);
  });
  it("ps(0〜500)、acs(0〜999)、trade(0〜99)の範囲を検査する", () => {
    expect(f({ ...ok, ps: "500", acs: "999", trade: "99" })).toEqual([]);
    expect(f({ ...ok, ps: "501" })).toEqual(["ps"]);
    expect(f({ ...ok, acs: "1000" })).toEqual(["acs"]);
    expect(f({ ...ok, trade: "100" })).toEqual(["trade"]);
  });
  it("trade は任意で、空欄ならエラーにならない", () => {
    expect(f({ ...ok, trade: "" })).toEqual([]);
  });
  it("isRequiredNumField: ps は true、acs・trade は false", () => {
    expect(isRequiredNumField("ps")).toBe(true);
    expect(isRequiredNumField("acs")).toBe(false);
    expect(isRequiredNumField("trade")).toBe(false);
  });
});

describe("不明 `?` の検査(T-0202)", () => {
  const ok = { ...OK, ps: "57" };
  const f = (i: Record<string, string>) => validateScoreboardInput(i).map((e) => e.field).sort();
  it.fails("\"?\"(前後の空白つきも)の欄は、必須でも範囲でも数字でなくてもエラーにしない [T-0202]", () => {
    expect(f({ ...ok, result: "?", agent: " ? ", ps: "?", k: "?", score_ally: "?", trade: "?" })).toEqual([]);
  });
  it("空欄は今までどおり必須ならエラー", () => {
    expect(f({ ...ok, ps: "" })).toEqual(["ps"]);
  });
});
