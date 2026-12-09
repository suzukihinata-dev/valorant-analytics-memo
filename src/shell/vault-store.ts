/** Obsidian の Vault を NoteStore にする(REQ-050, 093)。基本設計: docs/design/basic/obsidian-shell.md */
import type { NoteStore } from "../core/types";

/** Obsidian の Vault のうち、使う部分(テストではメモリ実装に差し替える)。 */
export interface VaultLike {
  getMarkdownFiles(): { path: string }[];
  cachedRead(file: { path: string }): Promise<string>;
  getAbstractFileByPath(path: string): { path: string } | null;
  create(path: string, content: string): Promise<unknown>;
  /** Vault.process 相当: 読んでから書くまでの他の変更を上書きしない。 */
  process(file: { path: string }, fn: (data: string) => string): Promise<string>;
  createFolder(path: string): Promise<unknown>;
}

export function createVaultNoteStore(vault: VaultLike): NoteStore {
  const fileOf = (path: string) => {
    const f = vault.getAbstractFileByPath(path);
    if (f === null) throw new Error(`ノートが見つかりません: ${path}`);
    return f;
  };
  return {
    async listNotes(folder) {
      const prefix = folder === "" || folder.endsWith("/") ? folder : `${folder}/`;
      return vault.getMarkdownFiles().map((f) => f.path).filter((p) => p.startsWith(prefix) && p.endsWith(".md"));
    },
    async read(path) {
      return vault.cachedRead(fileOf(path));
    },
    async create(path, content) {
      const parts = path.split("/").slice(0, -1);
      for (let i = 1; i <= parts.length; i++) {
        const dir = parts.slice(0, i).join("/");
        if (vault.getAbstractFileByPath(dir) === null) await vault.createFolder(dir);
      }
      await vault.create(path, content);
    },
    async process(path, update) {
      await vault.process(fileOf(path), update);
    },
  };
}
