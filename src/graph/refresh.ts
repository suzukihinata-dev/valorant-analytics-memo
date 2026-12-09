/** 更新の間引きと、画面の状態の保存(REQ-054, 058)。 */
import { defaultMetrics } from "./aggregate";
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
const STATE_KEY = "graphState";

function initialState(): GraphViewState {
  return { filter: { range: { kind: "all" }, agents: [], maps: [] }, metrics: defaultMetrics(), movingAverage: false };
}

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

function parseState(v: unknown): GraphViewState | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  const f = o.filter as Record<string, unknown> | undefined;
  const r = f?.range as Record<string, unknown> | undefined;
  if (typeof f !== "object" || f === null || typeof r !== "object" || r === null) return null;
  if (!isStrings(f.agents) || !isStrings(f.maps) || !isStrings(o.metrics) || typeof o.movingAverage !== "boolean") return null;
  let range: GraphViewState["filter"]["range"];
  if (r.kind === "all") range = { kind: "all" };
  else if (r.kind === "recent" && typeof r.count === "number") range = { kind: "recent", count: r.count };
  else if (r.kind === "day" && typeof r.day === "number") range = { kind: "day", day: r.day };
  else return null;
  return { filter: { range, agents: [...f.agents], maps: [...f.maps] }, metrics: [...o.metrics], movingAverage: o.movingAverage };
}

export async function loadGraphState(store: KeyValueStore): Promise<GraphViewState> {
  return parseState((await store.load())[STATE_KEY]) ?? initialState();
}
export async function saveGraphState(store: KeyValueStore, state: GraphViewState): Promise<void> {
  await store.save({ ...(await store.load()), [STATE_KEY]: JSON.parse(JSON.stringify(state)) });
}
