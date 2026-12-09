/** 下書きの保持と再開(REQ-011)。保存先は設定と同じプラグイン専用ファイル(loadData/saveData)。 */
import type { Draft, KeyValueStore } from "./types";

export interface DraftManager {
  load(): Promise<Draft | null>;
  save(draft: Draft): Promise<void>;
  clear(): Promise<void>;
}

export function createDraftManager(store: KeyValueStore): DraftManager {
  throw new Error("未実装: createDraftManager");
}
