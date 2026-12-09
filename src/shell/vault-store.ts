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
  throw new Error("未実装: createVaultNoteStore");
}
