import { describe, expect, it } from "vitest";
import { validateManifest, type Manifest } from "../../src/publish/manifest";

const OK: Manifest = { id: "match-memo", name: "試合メモ", version: "0.1.0", minAppVersion: "1.5.0", description: "Record Valorant matches and chart their scores.", author: "x", isDesktopOnly: false };

describe("validateManifest", () => {
  it("正しい manifest は空配列", () => expect(validateManifest(OK)).toEqual([]));
  it("version が x.y.z でなければ誤り", () => {
    expect(validateManifest({ ...OK, version: "1.0" })).toHaveLength(1);
    expect(validateManifest({ ...OK, version: "v1.0.0" })).toHaveLength(1);
    expect(validateManifest({ ...OK, version: "10.20.30" })).toEqual([]);
  });
  it("isDesktopOnly が true なら誤り", () => expect(validateManifest({ ...OK, isDesktopOnly: true })).toHaveLength(1));
  it("id に「obsidian」を含めば誤り", () => {
    expect(validateManifest({ ...OK, id: "obsidian-memo" })).toHaveLength(1);
    expect(validateManifest({ ...OK, id: "my-Obsidian" })).toHaveLength(1);
  });
  it("description が 250 字以上なら誤り", () => {
    expect(validateManifest({ ...OK, description: "Record " + "a".repeat(243) })).toHaveLength(1);
    expect(validateManifest({ ...OK, description: "Record " + "a".repeat(242) })).toEqual([]);
  });
  it("description が動詞(英語の命令形)で始まらなければ誤り", () => {
    expect(validateManifest({ ...OK, description: "A plugin to record matches." })).toHaveLength(1);
    expect(validateManifest({ ...OK, description: "Records matches." })).toHaveLength(1);
    expect(validateManifest({ ...OK, description: "試合を記録する" })).toHaveLength(1);
    expect(validateManifest({ ...OK, description: "Track your matches." })).toEqual([]);
  });
  it("id が空なら誤り", () => expect(validateManifest({ ...OK, id: "  " })).toHaveLength(1));
  it("name が空なら誤り", () => expect(validateManifest({ ...OK, name: "" })).toHaveLength(1));
  it("複数の違反はすべて一覧にする", () => {
    expect(validateManifest({ ...OK, isDesktopOnly: true, id: "obsidian-memo", version: "1.0" })).toHaveLength(3);
  });
});
