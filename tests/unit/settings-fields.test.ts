import { describe, expect, it } from "vitest";
import { addField, defaultSettings, removeField, renameField } from "../../src/settings/settings";

const fieldsOf = (s: ReturnType<typeof defaultSettings>, step: string) => s.templates.find((t) => t.step === step)!.fields;

describe("addField", () => {
  it("指定したステップの末尾に欄を足す", () => {
    const s = addField(defaultSettings(), "analysis", "メモ", "text");
    const f = fieldsOf(s, "analysis");
    expect(f[f.length - 1]).toMatchObject({ label: "メモ", kind: "text" });
    expect(f).toHaveLength(fieldsOf(defaultSettings(), "analysis").length + 1);
  });
  it("元の設定を変更しない", () => {
    const base = defaultSettings();
    addField(base, "analysis", "メモ", "text");
    expect(base).toEqual(defaultSettings());
  });
  it("新しい欄の id は重複しない", () => {
    let s = defaultSettings();
    s = addField(s, "analysis", "同じ名前", "list");
    s = addField(s, "analysis", "同じ名前", "list");
    const ids = s.templates.flatMap((t) => t.fields.map((f) => f.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("removeField", () => {
  it("指定した欄を消す", () => {
    const base = defaultSettings();
    const id = fieldsOf(base, "analysis")[0].id;
    expect(fieldsOf(removeField(base, "analysis", id), "analysis").map((f) => f.id)).not.toContain(id);
  });
  it("元の設定を変更しない", () => {
    const base = defaultSettings();
    removeField(base, "analysis", fieldsOf(base, "analysis")[0].id);
    expect(base).toEqual(defaultSettings());
  });
  it("存在しない id なら何も変えない", () => expect(removeField(defaultSettings(), "analysis", "nope")).toEqual(defaultSettings()));
});

describe("renameField", () => {
  it("欄の表示名を変える", () => {
    const base = defaultSettings();
    const id = fieldsOf(base, "analysis")[0].id;
    expect(fieldsOf(renameField(base, "analysis", id, "新名"), "analysis")[0].label).toBe("新名");
  });
  it("元の設定を変更しない", () => {
    const base = defaultSettings();
    renameField(base, "analysis", fieldsOf(base, "analysis")[0].id, "新名");
    expect(base).toEqual(defaultSettings());
  });
});
