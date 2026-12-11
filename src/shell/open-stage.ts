/**
 * ステージの描画(.excalidraw.md)を開く(T-0422)。
 * Excalidraw プラグインは、ノートの見出し情報(frontmatter)が Obsidian に登録されたあとでないと、自分のビューで開かない。
 * 作ったばかりの描画は、まだ登録されていないので、通常のノートのビューで開いてしまっていた。
 * そこで、プラグインが自分で開くときと同じく、Excalidraw のビュー("excalidraw")を直接指定して開く。
 */
export interface LeafLike {
  id?: string;
  view: { file?: { path?: string } | null; getViewType(): string };
  setViewState(state: { type: string; state?: { file?: string }; active?: boolean }): Promise<void>;
}
export interface WorkspaceLike {
  getLeaf(newLeaf?: boolean): LeafLike;
  iterateAllLeaves(callback: (leaf: LeafLike) => void): void;
  setActiveLeaf(leaf: LeafLike, options?: { focus?: boolean }): void;
  openLinkText(linkText: string, sourcePath: string, newLeaf?: boolean): Promise<void>;
}
/** Excalidraw プラグインのうち、使うところ(ファイルを開くビューの種類を覚える表)。 */
export interface ExcalidrawPluginLike { excalidrawFileModes?: Record<string, string> }
const EXCALIDRAW_VIEW = "excalidraw";

export async function openStage(workspace: WorkspaceLike, path: string, excalidraw: ExcalidrawPluginLike | undefined): Promise<void> {
  if (!excalidraw || !path.endsWith(".excalidraw.md")) {
    await workspace.openLinkText(path, "", false);
    return;
  }
  try {
    // すでに開いているタブがあれば、それを使う(Excalidraw のビューならそのまま前に出す。通常のノートのビューなら切り替える)
    let leaf: LeafLike | null = null;
    workspace.iterateAllLeaves((l) => { if (leaf === null && l.view.file?.path === path) leaf = l; });
    const open = leaf as LeafLike | null;
    if (open && open.view.getViewType() === EXCALIDRAW_VIEW) {
      workspace.setActiveLeaf(open, { focus: true });
      return;
    }
    const target = open ?? workspace.getLeaf(false);
    if (excalidraw.excalidrawFileModes) excalidraw.excalidrawFileModes[target.id || path] = EXCALIDRAW_VIEW; // プラグインに、この描画は Excalidraw のビューで開くと伝える
    await target.setViewState({ type: EXCALIDRAW_VIEW, state: { file: path }, active: true });
    workspace.setActiveLeaf(target, { focus: true });
  } catch {
    await workspace.openLinkText(path, "", false); // 開けないことはない(これまでどおり)
  }
}
