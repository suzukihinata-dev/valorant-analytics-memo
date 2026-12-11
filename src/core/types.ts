/** 基本設計: docs/design/basic/data-core.md */

export type MatchResult = "VICTORY" | "DEFEAT" | "DRAW";

/** scoreboard ブロックの値。キーは F4-1 の保存名。数値は number、未入力は undefined。 */
export interface ScoreboardValues {
  result?: MatchResult;
  score_ally?: number;
  score_enemy?: number;
  agent?: string;
  map?: string;
  acs?: number;
  k?: number;
  d?: number;
  a?: number;
  econ?: number;
  /** AFK(試合中に離席・不在)がいた人数: 味方・敵(T-0380 で追加。実装側が管理する項目)。 */
  /** ランクマッチのランク(「ゴールド2」など)と RR(T-0396 で追加) */
  /** マッチのスタイル(「コンペティティブ」など。T-0401 で追加) */
  mode?: string;
  rank?: string;
  rr?: number;
  afk_ally?: number;
  afk_enemy?: number;
  /** 1ラウンド目のサイド(T-0341 で追加)。 */
  start_side?: "attack" | "defense";
  /** ラウンドごとの勝敗(攻撃/防衛。T-0341 で追加)。 */
  rounds?: import("./rounds").RoundRecord[];
  fb?: number;
  plants?: number;
  defuses?: number;
  ps?: number;
  /** トレード数(T-0185 で追加。スコアボードの3列目) */
  trade?: number;
  dmg_r?: number;
  kill_r?: number;
  death_r?: number;
  trade_r?: number;
  assist_r?: number;
  ability_r?: number;
  plant_r?: number;
  defuse_r?: number;
  /** custom.<名前> の値。キーは「名前」だけ。 */
  custom: Record<string, number>;
  /** データを持っていないと明示したキー(`キー: ?`。T-0200 で追加。`score: ?` は score_ally・score_enemy、`kda: ?` は k・d・a)。 */
  unknown?: string[];
}

/** 読み込めない行(1 始まりのブロック内の行番号)。 */
export interface UnreadableLine {
  line: number;
  text: string;
}

export interface ParsedScoreboard {
  values: ScoreboardValues;
  /** 知らないキーの行。元の順で保持し、書き戻しで消さない。 */
  unknownLines: string[];
  unreadable: UnreadableLine[];
  /** Artifact 版の日本語キーで書かれていたか(保存時に新形式へ書き換える)。 */
  legacy: boolean;
}

export interface DerivedValues {
  /** score_ally + score_enemy。0 または未入力のとき null(表示は「−」)。 */
  rounds: number | null;
  /** k ÷ d(小数2桁四捨五入)。d = 0 のときは k。k が未入力のとき null。 */
  kd: number | null;
}

/** ノート内の1試合(`## N戦目` から次の `##` 見出しの手前まで)。 */
export interface MatchSection {
  /** N戦目の N。 */
  matchNumber: number;
  /** 見出し行の 0 始まりの行番号。 */
  headingLine: number;
  /** 見出しを含むセクション全体のテキスト。 */
  text: string;
  /** セクション内の最初の scoreboard ブロックの本文(なければ undefined)。 */
  scoreboardBody?: string;
  /** セクション内の最初の team ブロックの本文(他のメンバーのスコアボード。なければ undefined。REQ-115)。 */
  teamBody?: string;
  /** セクション内の最初の enemy ブロックの本文(敵チームのスコアボード。T-0343 で追加)。 */
  enemyBody?: string;
}

/** Vault への入出力の抽象(Obsidian 依存を core から切り離すため)。 */
export interface NoteStore {
  /** 保存先フォルダ(サブフォルダを含む)の .md ノートのパス一覧。 */
  listNotes(folder: string): Promise<string[]>;
  read(path: string): Promise<string>;
  create(path: string, content: string): Promise<void>;
  /** 読んでから書くまでの間の他の変更を上書きしない更新(Vault.process 相当)。 */
  process(path: string, update: (current: string) => string): Promise<void>;
}
