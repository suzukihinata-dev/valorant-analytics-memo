/** 基本設計: docs/design/basic/wizard.md */
import type { TeamMemberInput } from "../core/team";
import type { ScoreboardValues } from "../core/types";

export type StepId = "info" | "briefing" | "result" | "reflection" | "analysis" | "confirm";
/** 試合ごとのウィザードの画面の順。briefing・analysis は Day の画面のテンプレート用の ID(REQ-010, 015, 016)。 */
export const STEP_ORDER: readonly StepId[] = ["info", "result", "reflection", "confirm"];

/** 入力の文字列で「不明」(欠損値)を表す印。保存では `キー: ?`(T-0200)。 */
export const UNKNOWN_MARK = "?";

/** 入力欄の定義(設定で追加・削除・名前変更・並べ替えできる)。 */
export interface FieldDef {
  id: string;
  label: string;
  /** 自由なマークダウンのテキスト欄(list は昔の設定の読み込み用で、text と同じに扱う)。 */
  kind: "text" | "list";
}
export interface StepTemplate {
  step: StepId;
  /** Markdown の見出し(`### ブリーフィング` など)。 */
  heading: string;
  fields: FieldDef[];
}

/** 画面上の入力値。数値欄は文字列のまま持ち、検査で数値にする。 */
export interface ScoreboardInput {
  [key: string]: string | Record<string, string> | undefined;
  /** custom.<名前> の欄(キーは名前だけ)。 */
  custom?: Record<string, string>;
}

export interface WizardState {
  step: StepId;
  /** 何戦目か(自動)。 */
  matchNumber: number;
  /** info・briefing・analysis・freeform の入力。キーは FieldDef.id。文字列(昔の下書きは文字列配列でもよい)。 */
  fields: Record<string, string | string[]>;
  scoreboard: ScoreboardInput;
  /** 他のメンバー(味方)のスコアボードの入力。1人1行(キーは name・agent・ps・k・d・a・trade・fb・plants・defuses。T-0267 で追加)。 */
  /** 味方・敵のスコアボードの入力(1つの表。行の enemy が "1" なら敵。T-0426 で追加)。 */
  members?: TeamMemberInput[];
  /** 昔の下書き(味方・敵が別々だったとき)の読み込み用。新しい入力では members を使う。 */
  team?: TeamMemberInput[];
  /** 敵チームのスコアボードの入力(PS と K/D/A のみ。最大5人。T-0343 で追加)。 */
  enemy?: TeamMemberInput[];
}

export interface FieldError {
  /** 赤枠にする欄のキー。 */
  field: string;
  /** 欄の下に出す理由。 */
  message: string;
}
export interface Warning {
  message: string;
}

export interface Draft {
  state: WizardState;
  /** 何を編集中の下書きか(新規は null、既存の試合の再編集は path と matchNumber)。 */
  target: { path: string; matchNumber: number } | null;
  savedAt: string;
}

/** 設定の保存先(loadData/saveData)の抽象。 */
export interface KeyValueStore {
  load(): Promise<Record<string, unknown>>;
  save(data: Record<string, unknown>): Promise<void>;
}
