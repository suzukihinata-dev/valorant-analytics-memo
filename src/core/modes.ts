/** マッチのスタイル(モード)と、スタイルごとの入力の仕様(T-0401)。 */
export interface ModeSpec {
  name: string;
  /** ラウンド制か(ラウンドごとの記録・開始サイドを入力する) */
  rounds: boolean;
  /** スパイクの設置・解除など、目的(スパイク)のあるスタイルか */
  objective: boolean;
  /** ランク(ティア)・RR を記録するか */
  rank: boolean;
  /** スコア(味方・敵)の上限 */
  scoreMax: number;
}
const round = (name: string, over: Partial<ModeSpec> = {}): ModeSpec => ({ name, rounds: true, objective: true, rank: false, scoreMax: 30, ...over });
const free = (name: string, scoreMax: number): ModeSpec => ({ name, rounds: false, objective: false, rank: false, scoreMax });
export const MODES: readonly ModeSpec[] = [
  round("コンペティティブ", { rank: true }),
  round("アンレート"),
  round("スウィフトプレイ"),
  round("スパイクラッシュ", { scoreMax: 7 }),
  round("プレミア"),
  round("カスタム"),
  free("デスマッチ", 100),
  free("チームデスマッチ", 150),
  free("エスカレーション", 30),
  free("レプリケーション", 30),
];
/** 未設定・一覧にない名前は、これまでどおり(全部の入力欄・上限 30)。 */
const LEGACY: ModeSpec = { name: "", rounds: true, objective: true, rank: true, scoreMax: 30 };
export function modeSpec(name: string | undefined): ModeSpec {
  return MODES.find((m) => m.name === name) ?? LEGACY;
}
