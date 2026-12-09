import { describe, expect, it } from "vitest";
import { createVaultNoteStore, type VaultLike } from "../../src/shell/vault-store";

function vault(files: Record<string, string>, folders: string[] = [], calls: string[] = []): VaultLike {
  return {
    getMarkdownFiles: () => Object.keys(files).filter((p) => p.endsWith(".md")).map((path) => ({ path })),
    cachedRead: async (f) => { calls.push(`cachedRead ${f.path}`); return files[f.path]; },
    getAbstractFileByPath: (p) => (p in files || folders.includes(p) ? { path: p } : null),
    create: async (p, c) => { calls.push(`create ${p}`); files[p] = c; },
    process: async (f, fn) => { calls.push(`process ${f.path}`); return (files[f.path] = fn(files[f.path])); },
    createFolder: async (p) => { calls.push(`createFolder ${p}`); folders.push(p); },
  };
}

describe("createVaultNoteStore", () => {
  it("listNotes は保存先とサブフォルダの .md だけを返す", async () => {
    const s = createVaultNoteStore(vault({ "試合メモ/Day 1.md": "", "試合メモ/sub/Day 2.md": "" }));
    expect((await s.listNotes("試合メモ/")).sort()).toEqual(["試合メモ/Day 1.md", "試合メモ/sub/Day 2.md"]);
  });
  it("保存先の外と .md 以外は返さない", async () => {
    const s = createVaultNoteStore(vault({ "試合メモ/Day 1.md": "", "他/Day 1.md": "", "試合メモ/a.png": "", "試合メモ2/Day 1.md": "" }));
    expect(await s.listNotes("試合メモ/")).toEqual(["試合メモ/Day 1.md"]);
  });
  it("保存先のフォルダ名は末尾の `/` があってもなくても同じ", async () => {
    const s = createVaultNoteStore(vault({ "試合メモ/Day 1.md": "" }));
    expect(await s.listNotes("試合メモ")).toEqual(await s.listNotes("試合メモ/"));
  });
  it("read は cachedRead に委譲する", async () => {
    const calls: string[] = [];
    const s = createVaultNoteStore(vault({ "a/Day 1.md": "本文" }, [], calls));
    expect(await s.read("a/Day 1.md")).toBe("本文");
    expect(calls).toEqual(["cachedRead a/Day 1.md"]);
  });
  it("create は親フォルダがなければ作ってから作成する", async () => {
    const calls: string[] = [];
    const files: Record<string, string> = {};
    await createVaultNoteStore(vault(files, [], calls)).create("試合メモ/sub/Day 1.md", "x");
    expect(calls).toEqual(["createFolder 試合メモ", "createFolder 試合メモ/sub", "create 試合メモ/sub/Day 1.md"]);
    expect(files["試合メモ/sub/Day 1.md"]).toBe("x");
    const calls2: string[] = [];
    await createVaultNoteStore(vault({}, ["試合メモ"], calls2)).create("試合メモ/Day 2.md", "y");
    expect(calls2).toEqual(["create 試合メモ/Day 2.md"]);
  });
  it("process は Vault.process に委譲し、存在しないパスは Error", async () => {
    const files = { "a/Day 1.md": "x" };
    const s = createVaultNoteStore(vault(files));
    await s.process("a/Day 1.md", (c) => c + "y");
    expect(files["a/Day 1.md"]).toBe("xy");
    await expect(s.process("a/none.md", (c) => c)).rejects.toThrow(Error);
    await expect(s.read("a/none.md")).rejects.toThrow(Error);
  });
});
