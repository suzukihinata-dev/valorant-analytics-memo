/** コマンドの中身(REQ-001〜004, 010, 013, 072)。Plugin.addCommand は main.ts が呼ぶだけ。 */
import type { NoteStore } from "../core/types";
import type { PluginSettings } from "../settings/settings";
import type { WizardState } from "../wizard/types";

export interface CommandDef { id: string; name: string }

/** 登録するコマンド(新しいDayを始める、今のDayに試合を足す、試合を記録、スコアの推移を開く、現在のDayをAI用にコピー)。 */
export function commandDefinitions(): CommandDef[] {
  throw new Error("未実装: commandDefinitions");
}
/** 「新しいDayを始める」: 最大番号 + 1 のノートを作り、そのパスを返す。時間の経過では切り替えない。 */
export async function startNewDay(store: NoteStore, settings: PluginSettings, now: Date): Promise<string> {
  throw new Error("未実装: startNewDay");
}
/** 「今のDayに試合を足す」の対象のパス(最大の Day)。Day がなければ作って返す。 */
export async function currentDayPath(store: NoteStore, settings: PluginSettings, now: Date): Promise<string> {
  throw new Error("未実装: currentDayPath");
}
/** ウィザードの「保存」: 新規なら N戦目 のセクションを末尾に追加、再編集なら同じ N戦目を置き換える。 */
export async function saveMatch(store: NoteStore, path: string, state: WizardState, settings: PluginSettings, mode: "append" | "replace"): Promise<void> {
  throw new Error("未実装: saveMatch");
}
