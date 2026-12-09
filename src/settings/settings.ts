/** 設定(REQ-002, 055, 071, 080, 094)。保存は loadData/saveData(KeyValueStore)。 */
import { DEFAULT_FOLDER } from "../core/day";
import { defaultInstruction } from "../ai/prompt";
import { defaultTemplates } from "../wizard/flow";
import type { StepId, StepTemplate, KeyValueStore } from "../wizard/types";

export interface PluginSettings {
  folder: string;
  customMetrics: string[];
  templates: StepTemplate[];
  instruction: string;
  movingAverage: boolean;
}

export function defaultSettings(): PluginSettings {
  return { folder: DEFAULT_FOLDER, customMetrics: [], templates: defaultTemplates(), instruction: defaultInstruction(), movingAverage: false };
}

const KEY = "settings";
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const isTemplates = (v: unknown): v is StepTemplate[] =>
  Array.isArray(v) && v.every((t) => typeof t === "object" && t !== null && typeof t.step === "string" && typeof t.heading === "string" && Array.isArray(t.fields));
/** 保存済みの設定を読む。壊れた・足りない項目は初期値で補う。 */
export async function loadSettings(store: KeyValueStore): Promise<PluginSettings> {
  const raw = (await store.load())[KEY];
  const base = defaultSettings();
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  return {
    folder: typeof o.folder === "string" ? o.folder : base.folder,
    customMetrics: isStrings(o.customMetrics) ? [...o.customMetrics] : base.customMetrics,
    templates: isTemplates(o.templates) ? (JSON.parse(JSON.stringify(o.templates)) as StepTemplate[]) : base.templates,
    instruction: typeof o.instruction === "string" ? o.instruction : base.instruction,
    movingAverage: typeof o.movingAverage === "boolean" ? o.movingAverage : base.movingAverage,
  };
}
export async function saveSettings(store: KeyValueStore, settings: PluginSettings): Promise<void> {
  await store.save({ ...(await store.load()), [KEY]: JSON.parse(JSON.stringify(settings)) });
}
/** 指定したステップの欄を差し替えた新しい設定を返す(元は変更しない)。 */
function withFields(s: PluginSettings, step: StepId, change: (fields: StepTemplate["fields"]) => StepTemplate["fields"]): PluginSettings {
  return { ...s, templates: s.templates.map((t) => (t.step === step ? { ...t, fields: change(t.fields.map((f) => ({ ...f }))) } : { ...t, fields: t.fields.map((f) => ({ ...f })) })) };
}

/** 各ステップの入力欄の編集(新しい設定を返す。元は変更しない)。 */
export function addField(s: PluginSettings, step: StepId, label: string, kind: "text" | "list"): PluginSettings {
  const used = new Set(s.templates.flatMap((t) => t.fields.map((f) => f.id)));
  let n = used.size + 1;
  while (used.has(`field-${n}`)) n++;
  return withFields(s, step, (fields) => [...fields, { id: `field-${n}`, label, kind }]);
}
export function removeField(s: PluginSettings, step: StepId, fieldId: string): PluginSettings {
  return withFields(s, step, (fields) => fields.filter((f) => f.id !== fieldId));
}
export function renameField(s: PluginSettings, step: StepId, fieldId: string, label: string): PluginSettings {
  return withFields(s, step, (fields) => fields.map((f) => (f.id === fieldId ? { ...f, label } : f)));
}
export function moveField(s: PluginSettings, step: StepId, fieldId: string, toIndex: number): PluginSettings {
  return withFields(s, step, (fields) => {
    const from = fields.findIndex((f) => f.id === fieldId);
    if (from < 0) return fields;
    const [item] = fields.splice(from, 1);
    fields.splice(Math.max(0, Math.min(toIndex, fields.length)), 0, item);
    return fields;
  });
}
/** 各ステップの入力欄を初期値(仮のテンプレート)に戻す。 */
export function resetTemplates(s: PluginSettings): PluginSettings {
  return { ...s, templates: defaultTemplates() };
}
