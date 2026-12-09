/** 更新の間引きと、画面の状態の保存(REQ-054, 058)。 */
import type { KeyValueStore } from "../wizard/types";
import type { GraphViewState } from "./types";

export interface Debounced { call(): void; cancel(): void }
/** 最後の呼び出しから ms 待って1回だけ fn を呼ぶ(既定 500ms)。 */
export function createDebouncer(fn: () => void, ms = 500): Debounced {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  return {
    call() {
      cancel();
      timer = setTimeout(() => {
        timer = null;
        fn();
      }, ms);
    },
    cancel,
  };
}
/** 保存先フォルダの中(サブフォルダ込み)のノートか。 */
export function isTargetPath(path: string, folder: string): boolean {
  const prefix = folder === "" || folder.endsWith("/") ? folder : `${folder}/`;
  return path.startsWith(prefix);
}
export async function loadGraphState(store: KeyValueStore): Promise<GraphViewState> {
  throw new Error("未実装: loadGraphState");
}
export async function saveGraphState(store: KeyValueStore, state: GraphViewState): Promise<void> {
  throw new Error("未実装: saveGraphState");
}
