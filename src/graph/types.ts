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
}

export type RangeFilter = { kind: "all" } | { kind: "recent"; count: number } | { kind: "day"; day: number };
export interface Filter {
  range: RangeFilter;
  agents: string[];
  maps: string[];
}

export interface GraphViewState {
  filter: Filter;
  metrics: MetricId[];
  movingAverage: boolean;
}

export interface Summary {
  count: number;
  wins: number;
  losses: number;
  draws: number;
  /** 整数%。W+L=0 のとき null。 */
  winRate: number | null;
  /** 平均PS(T-0185 のスタブ。IMP で計算する) */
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
  /** 吹き出しの文章(例: `Day2 3戦目 / セージ / VICTORY 13-2 / ACS 57`)。 */
  tooltip: string;
  path: string;
  matchNumber: number;
}
export interface ChartModel {
  width: number;
  height: number;
  /** 値のある点どうしを結ぶ線分。値のない試合で切れる(0として描かない)。 */
  segments: { x: number; y: number }[][];
  dots: ChartDot[];
  yAxis: { min: number; max: number; ticks: { y: number; label: string }[] };
  xTicks: { x: number; label: string }[];
  average: { y: number; label: string } | null;
  movingAverage: { x: number; y: number }[] | null;
  /** 値が1つもないとき true(「記録なし」を中央に出す)。 */
  empty: boolean;
}
