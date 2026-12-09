import { describe, expect, it } from "vitest";
import { applyPaste } from "../../src/wizard/paste";

describe("applyPaste", () => {
  it("拾えた欄だけを上書きする", () => {
    const next = applyPaste({ agent: "ジェット", acs: "1" }, { input: { agent: "セージ" }, filled: ["agent"] });
    expect(next.agent).toBe("セージ");
  });
  it("拾えなかった欄は変更しない", () => {
    const next = applyPaste({ agent: "ジェット", map: "アセント" }, { input: { agent: "セージ" }, filled: ["agent"] });
    expect(next).toEqual({ agent: "セージ", map: "アセント" });
  });
  it("元の入力を変更せず新しい入力を返す", () => {
    const cur = { agent: "ジェット" };
    const next = applyPaste(cur, { input: { agent: "セージ" }, filled: ["agent"] });
    expect(cur).toEqual({ agent: "ジェット" });
    expect(next).not.toBe(cur);
  });
  it("custom の欄を保つ", () => {
    const next = applyPaste({ custom: { x: "1" } }, { input: { acs: "5" }, filled: ["acs"] });
    expect(next.custom).toEqual({ x: "1" });
    expect(next.acs).toBe("5");
  });
});
