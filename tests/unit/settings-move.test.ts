import { describe, expect, it } from "vitest";
import { addField, defaultSettings, moveField, resetTemplates } from "../../src/settings/settings";

const ids = (s: ReturnType<typeof defaultSettings>, step: string) => s.templates.find((t) => t.step === step)!.fields.map((f) => f.id);

describe("moveField", () => {
  const base = defaultSettings();
  const [a, b, c] = ids(base, "analysis");
  it("欄を指定した位置に移す", () => {
    expect(ids(moveField(base, "analysis", a, 2), "analysis")).toEqual([b, c, a]);
    expect(ids(moveField(base, "analysis", c, 0), "analysis")).toEqual([c, a, b]);
  });
  it("範囲外の位置は端に丸める", () => {
    expect(ids(moveField(base, "analysis", a, 99), "analysis")).toEqual([b, c, a]);
    expect(ids(moveField(base, "analysis", c, -5), "analysis")).toEqual([c, a, b]);
  });
  it("元の設定を変更しない", () => {
    moveField(base, "analysis", a, 2);
    expect(base).toEqual(defaultSettings());
  });
  it("存在しない id なら何も変えない", () => expect(moveField(base, "analysis", "nope", 1)).toEqual(base));
});

describe("resetTemplates", () => {
  it("各ステップの欄を初期値に戻す", () => {
    const changed = addField(defaultSettings(), "analysis", "メモ", "text");
    expect(resetTemplates(changed).templates).toEqual(defaultSettings().templates);
  });
  it("templates 以外(保存先・依頼文)は変えない", () => {
    const s = { ...addField(defaultSettings(), "analysis", "メモ", "text"), folder: "別/", instruction: "依頼", customMetrics: ["x"], movingAverage: true };
    const r = resetTemplates(s);
    expect([r.folder, r.instruction, r.customMetrics, r.movingAverage]).toEqual(["別/", "依頼", ["x"], true]);
  });
});
