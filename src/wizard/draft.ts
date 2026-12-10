/** 下書きの保持と再開(REQ-011)。保存先は設定と同じプラグイン専用ファイル(loadData/saveData)。 */
import { STEP_ORDER, type Draft, type KeyValueStore, type StepId } from "./types";

export interface DraftManager {
  load(): Promise<Draft | null>;
  save(draft: Draft): Promise<void>;
  clear(): Promise<void>;
}

const KEY = "draft";

function isDraft(v: unknown): v is Draft {
  if (typeof v !== "object" || v === null) return false;
  const d = v as Record<string, unknown>;
  const st = d.state as Record<string, unknown> | undefined;
  const t = d.target as Record<string, unknown> | null | undefined;
  return (
    typeof st === "object" && st !== null && STEP_ORDER.includes(st.step as StepId) && typeof st.matchNumber === "number" &&
    typeof st.fields === "object" && st.fields !== null && typeof st.scoreboard === "object" && st.scoreboard !== null &&
    typeof d.savedAt === "string" &&
    (t === null || (typeof t === "object" && typeof t.path === "string" && typeof t.matchNumber === "number"))
  );
}

export function createDraftManager(store: KeyValueStore): DraftManager {
  return {
    async load() {
      const v = (await store.load())[KEY];
      return isDraft(v) ? v : null;
    },
    async save(draft) {
      await store.save({ ...(await store.load()), [KEY]: draft });
    },
    async clear() {
      const { [KEY]: _removed, ...rest } = await store.load();
      await store.save(rest);
    },
  };
}
