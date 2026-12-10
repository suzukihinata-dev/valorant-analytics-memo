/** コマンドの中身(REQ-001〜004, 010, 013, 072)。Plugin.addCommand は main.ts が呼ぶだけ。 */
import { currentDay } from "../ai/copy";
import { saveMatchSection, setDaySection } from "../core/note";
import { buildDayMarkdown, buildMatchMarkdown } from "../wizard/flow";
import { dayNoteName, newDayNoteContent, nextDayNumber, setDayLevel } from "../core/day";
import type { NoteStore } from "../core/types";
import type { PluginSettings } from "../settings/settings";
import type { WizardState } from "../wizard/types";

export interface CommandDef { id: string; name: string }

/** 登録するコマンド(新しいDayを始める、今のDayに試合を足す、試合を記録、Dayの分析を書く、スコアの推移を開く、ダッシュボードを開く、現在のDayをAI用にコピー)。 */
export function commandDefinitions(): CommandDef[] {
  return [
    { id: "start-new-day", name: "新しいDayを始める" },
    { id: "add-match-today", name: "今のDayに試合を足す" },
    { id: "record-match", name: "試合を記録" },
    { id: "write-day-analysis", name: "Dayの分析を書く" },
    { id: "open-score-graph", name: "スコアの推移を開く" },
    { id: "open-dashboard", name: "ダッシュボードを開く" },
    { id: "copy-day-for-ai", name: "現在のDayをAI用にコピー" },
    { id: "open-stage-canvas", name: "ステージのキャンバスを開く" },
    { id: "show-best-practice", name: "ベストプラクティスを表示" },
  ];
}

const folderPrefix = (folder: string) => (folder === "" || folder.endsWith("/") ? folder : `${folder}/`);
/** 保存先の直下の Day ノートのファイル名(サブフォルダは番号の決定に使わない)。 */
async function topLevelNames(store: NoteStore, folder: string): Promise<string[]> {
  const prefix = folderPrefix(folder);
  return (await store.listNotes(folder)).filter((p) => !p.slice(prefix.length).includes("/")).map((p) => p.slice(prefix.length));
}
/** 「新しいDayを始める」: 最大番号 + 1 のノートを作り、そのパスを返す。時間の経過では切り替えない。 */
export async function startNewDay(store: NoteStore, settings: PluginSettings, now: Date): Promise<string> {
  const path = `${folderPrefix(settings.folder)}${dayNoteName(nextDayNumber(await topLevelNames(store, settings.folder)))}`;
  await store.create(path, newDayNoteContent(now));
  return path;
}
/** 「今のDayに試合を足す」の対象のパス(最大の Day)。Day がなければ作って返す。 */
export async function currentDayPath(store: NoteStore, settings: PluginSettings, now: Date): Promise<string> {
  const day = currentDay(await topLevelNames(store, settings.folder));
  if (day === null) return startNewDay(store, settings, now);
  return `${folderPrefix(settings.folder)}${dayNoteName(day)}`;
}
/** ウィザードの「保存」: 新規なら N戦目 のセクションを末尾に追加、再編集なら同じ N戦目を置き換える。 */
export async function saveMatch(store: NoteStore, path: string, state: WizardState, settings: PluginSettings, mode: "append" | "replace", mapImagePath?: string): Promise<void> {
  const markdown = buildMatchMarkdown(state, settings.templates, mapImagePath);
  if (mode === "replace") {
    await saveMatchSection(store, path, state.matchNumber, markdown);
    return;
  }
  await store.process(path, (current) => `${current.replace(/\s*$/, "\n")}\n${markdown}`);
}

/** Day のブリーフィング・分析を、ノートの `## ブリーフィング`・`## 分析` に書く(あれば置き換え)。空なら何もしない。 */
export async function saveDaySection(store: NoteStore, path: string, kind: "briefing" | "analysis", fields: WizardState["fields"], settings: PluginSettings): Promise<void> {
  const markdown = buildDayMarkdown(kind, fields, settings.templates);
  if (markdown === "") return;
  const heading = kind === "briefing" ? "ブリーフィング" : "分析";
  await store.process(path, (current) => setDaySection(current, heading, markdown));
}

/** Day の終わりのプレーヤーレベルを、Day ノートの `レベル: N` に書く(null なら消す。T-0391)。 */
export async function saveDayLevel(store: NoteStore, path: string, level: number | null): Promise<void> {
  await store.process(path, (current) => setDayLevel(current, level));
}
