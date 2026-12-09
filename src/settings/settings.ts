/** 設定(REQ-002, 055, 071, 080, 094)。保存は loadData/saveData(KeyValueStore)。 */
import type { StepId, StepTemplate, KeyValueStore } from "../wizard/types";

export interface PluginSettings {
  folder: string;
  customMetrics: string[];
  templates: StepTemplate[];
  instruction: string;
  movingAverage: boolean;
}

export function defaultSettings(): PluginSettings {
  throw new Error("未実装: defaultSettings");
}
/** 保存済みの設定を読む。壊れた・足りない項目は初期値で補う。 */
export async function loadSettings(store: KeyValueStore): Promise<PluginSettings> {
  throw new Error("未実装: loadSettings");
}
export async function saveSettings(store: KeyValueStore, settings: PluginSettings): Promise<void> {
  throw new Error("未実装: saveSettings");
}
/** 各ステップの入力欄の編集(新しい設定を返す。元は変更しない)。 */
export function addField(s: PluginSettings, step: StepId, label: string, kind: "text" | "list"): PluginSettings {
  throw new Error("未実装: addField");
}
export function removeField(s: PluginSettings, step: StepId, fieldId: string): PluginSettings {
  throw new Error("未実装: removeField");
}
export function renameField(s: PluginSettings, step: StepId, fieldId: string, label: string): PluginSettings {
  throw new Error("未実装: renameField");
}
export function moveField(s: PluginSettings, step: StepId, fieldId: string, toIndex: number): PluginSettings {
  throw new Error("未実装: moveField");
}
/** 各ステップの入力欄を初期値(仮のテンプレート)に戻す。 */
export function resetTemplates(s: PluginSettings): PluginSettings {
  throw new Error("未実装: resetTemplates");
}
