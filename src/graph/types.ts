import type { MatchResult, ScoreboardValues } from "../core/types";

export type MetricId = string;

/** 集計の1試合(Day 番号順・ノート内の上からの順に並べる)。 */
export interface MatchPoint {
  day: number;
  matchNumber: number;
  path: string;
  /** 必須が欠けた試合も含む。欠けた値は undefined。 */
  values: ScoreboardValues;
  /** `D2-3` の形のラベル。 */
  label: string;
  /** 味方のほかのメンバー・敵チームのスコアボード(あるときだけ。T-0343 で追加)。 */
  team?: import("../core/team").TeamMember[];
  enemy?: import("../core/team").TeamMember[];
}

export type RangeFilter = { kind: "all" } | { kind: "recent"; count: number } | { kind: "day"; day: number } | { kind: "days"; from: number; to: number };
/** 成績の絞り込み(ダッシュボード。REQ-113): すべて/アウトパフォームのみ/アンダーパフォームのみ/アウトパフォームを除く/アンダーパフォームを除く(除くは T-0469 で追加)。 */
export type PerformanceFilter = "all" | "out" | "under" | "exclude-out" | "exclude-under";
export const PERFORMANCE_FILTERS: readonly PerformanceFilter[] = ["all", "out", "under", "exclude-out", "exclude-under"];
/** 特徴量の条件(どの特徴量でも指定できる。値のない試合は ≠ なら残し、ほかは外す。T-0291 で追加)。 */
export type ConditionOp = ">=" | "<=" | "=" | "!=";
export interface Condition { metric: MetricId; op: ConditionOp; value: number }
/** 欠損値の絞り込み(T-0298 で追加): without=選んだ特徴量の欠損を許さない(欠損のある試合を除く。選んでいない特徴量の欠損は許容する)、with=選んだ特徴量のどれかが欠損の試合だけ。 */
export interface MissingFilter { mode: "with" | "without"; metrics: MetricId[] }
/** 試合の一覧表だけのフィルター(T-0291 で追加)。 */
export interface TableFilter { results?: MatchResult[]; performance?: PerformanceFilter; conditions?: Condition[]; missing?: MissingFilter }
export interface Filter {
  range: RangeFilter;
  agents: string[];
  maps: string[];
  /** マッチのスタイル(複数)。なければすべて(スタイル未設定の試合も含む。T-0401 で追加)。 */
  modes?: string[];
  /** ダッシュボードだけが使う。なければ all(T-0265 で追加)。 */
  performance?: PerformanceFilter;
  /** 結果(複数)。なければすべて(T-0291 で追加)。 */
  results?: MatchResult[];
  /** 特徴量の条件(すべてを満たす試合だけ。T-0291 で追加)。 */
  conditions?: Condition[];
  /** 欠損値の絞り込み(なければなし)。 */
  missing?: MissingFilter;
}

/** 指標ごとのグラフの種類(REQ-061)。 */
export type ChartKind = "line" | "bar";
/** レーダーチャートの設定(REQ-062, 063)。match は `パス#N戦目`(選んだ試合。なければ null)。 */
export interface RadarSettings {
  metrics: MetricId[];
  recent: number;
  match: string | null;
}

export interface GraphViewState {
  filter: Filter;
  metrics: MetricId[];
  movingAverage: boolean;
  /** 指標ごとのグラフの種類。指標がなければ折れ線(T-0213 で追加)。 */
  chartKinds?: Record<MetricId, ChartKind>;
  /** レーダーチャートの設定。なければ初期値(T-0213 で追加)。 */
  radar?: RadarSettings;
}

export interface Summary {
  count: number;
  wins: number;
  losses: number;
  draws: number;
  /** 整数%。W+L=0 のとき null。 */
  winRate: number | null;
  /** 平均PS(値のある試合だけ) */
  avgPs: number | null;
  avgAcs: number | null;
  avgKd: number | null;
  /** 直近5試合の平均と全体の平均との差。6試合以上のときだけ値を持つ。 */
  recentDiff: { ps: number | null; acs: number | null; kd: number | null } | null;
}

export interface ChartDot {
  x: number;
  y: number;
  result?: MatchResult;
  label: string;
  /** 吹き出しの文章(例: `Day2 3戦目 / セージ / VICTORY 13-2 / PS 57`)。 */
  tooltip: string;
  path: string;
  matchNumber: number;
  /** この指標でアウトパフォーム(平均より標準偏差1つ分以上良い)。highlight 指定のときだけ(T-0266 で追加)。 */
  outperform?: boolean;
  /** アンダーパフォーム(平均より標準偏差1つ分以上悪い)。折れ線では逆三角で描く。highlight 指定のときだけ。 */
  underperform?: boolean;
  /** 均した折れ線で、窓の中央値の y(T-0480 で追加)。 */
  medianY?: number;
}
/** 棒グラフの1本(値のある試合だけ。y は棒の上端、height は 0 の線までの長さ)。 */
export interface ChartBar {
  x: number;
  y: number;
  width: number;
  height: number;
  result?: MatchResult;
  label: string;
  tooltip: string;
  path: string;
  matchNumber: number;
  outperform?: boolean;
  range?: { minY: number; maxY: number; medianY: number };
}
export interface ChartModel {
  width: number;
  height: number;
  /** グラフの種類。bar のとき segments・dots は空で、bars を使う(T-0213 で追加)。 */
  kind: ChartKind;
  bars: ChartBar[];
  /** 値のある点どうしを結ぶ線分。値のない試合で切れる(0として描かない)。 */
  segments: { x: number; y: number }[][];
  dots: ChartDot[];
  yAxis: { min: number; max: number; ticks: { y: number; label: string }[] };
  xTicks: { x: number; label: string }[];
  average: { y: number; label: string } | null;
  movingAverage: { x: number; y: number }[] | null;
  /** 均した折れ線の帯(窓の最小〜最大の y)。値のない窓で切った区間の配列。均さないときはない(T-0480 で追加)。 */
  band?: { x: number; minY: number; maxY: number }[][];
  /** 値が1つもないとき true(「記録なし」を中央に出す)。 */
  empty: boolean;
}

/** ダッシュボードの設定の一部(推移・ヒートマップ・表)。 */
export type TrendSettings = { metrics: MetricId[]; overlay: boolean; windowSize?: number; /** 棒か折れ線か。なければ棒(T-0266 で追加) */ kind?: ChartKind; /** 折れ線を直近 windowSize 試合の平均で均す。なければオフ(T-0476 で追加) */ smooth?: boolean };
export type HeatmapSettings = { metrics: MetricId[]; /** 信頼区間の水準(%)。なければオフ(T-0289 で追加) */ confidence?: number; /** 非表示にした特徴量の組(pairKey)。なければなし(T-0289 で追加) */ hidden?: string[] };
export type TableSettings = { metrics: MetricId[]; /** 一覧表だけのフィルター(T-0291 で追加) */ filter?: TableFilter };
/** ページ全体の設定(絞り込み・推移・ヒートマップ・表)。名前を付けて保存する(REQ-122)。 */
export interface DashboardView { filter: Filter; trend: TrendSettings; heatmap: HeatmapSettings; table: TableSettings }
export interface NamedView<T> { name: string; value: T }

/** ダッシュボードの状態(REQ-100〜107。T-0243 で追加)。 */
export interface DashboardState extends DashboardView {
  /** 推移・ヒートマップのテンプレート(REQ-121。T-0292 で追加)。 */
  templates?: { trend?: NamedView<TrendSettings>[]; heatmap?: NamedView<HeatmapSettings>[] };
  /** 名前付きの分析設定(REQ-122。T-0292 で追加)。 */
  presets?: NamedView<DashboardView>[];
}
/** 計算で作る特徴量(名前と式)。計算結果はノートには書かない。 */
export interface DerivedDef { name: string; formula: string }
