# 基本設計: スコアボード表示とグラフ画面(view-graph)

## 推移の集計と指標選択の変更（T-0459）

ダッシュボードの推移の棒を、絞り込み後の時系列に対する直近 n 試合の移動平均にする。n は 1 以上の整数で、初期値は 5。先頭で n 試合に満たない場合は、存在する試合だけを使う。欠損値は 0 とせず、その指標に値がある試合だけで平均・最大・最小・中央値を計算する。偶数個の中央値は中央 2 値の平均とする。窓に値がなければ棒と統計の印を描かない。試合数 n は設定に保存し、旧設定や不正な値は初期値で読む。

`buildTrendWindows(points: MatchPoint[], metric: MetricId, count: number): TrendWindow[]` は、各試合を終点として `end`、値のある試合数 `count`、`mean`・`min`・`max`・`median` を返す。値がない窓の統計値はすべて null。count が 1 未満または整数でなければ例外とし、画面は入力を検証して呼び出す。`src/graph/trend-windows.ts` に置き、既存の指標値の取得に依存する。独自指標も同じ方法で扱う。

並べる表示は平均を棒の高さにし、最小から最大までの範囲と中央値の印を重ねる。吹き出しには対象期間・値のある試合数・平均・最大・最小・中央値を記す。重ね合わせも同じ集計を使い、指標ごとの値を正規化する。範囲と中央値も同じ変換で描き、吹き出しには実値を表示する。各棒の操作は窓の終点の試合へ移動する。勝敗や突出の判定は集計窓に対する定義がないため、集計棒には試合単位の色や強調を適用しない。折れ線は従来の試合単位を維持する。

小さいほど良い指標は既存の `LOWER_IS_BETTER` を正とし、集計グラフでは上下を反転して小さい値ほど上に表示する。並べる表示は目盛りも反転し、重ね合わせは同じ指標の表示対象の値域内で向きを反転してから 0〜100% に正規化する。全値が同じ場合は一定の高さにする。平均・最大・最小・中央値のラベルと吹き出しは元の値のままとし、印の位置だけ変える。折れ線も同様に向きを反転する。大きいほど良い指標は従来どおりとし、向きが未定義の独自指標は大きいほど良いものとして扱う。

推移の指標選択は、平置きのチップを「表示する指標」ボタンから開く検索可能な複数選択リストに変更する。選択中を示し、その場で追加・解除でき、選択結果は既存の `trend.metrics` に保存する。キーボードと画面読み上げで操作でき、狭い画面でもリストを表示する。ほかの絞り込み、ヒートマップ、表の選択は対象外。公開 UI は `renderDashboard` と既存の状態保存を使う。

## 折れ線の均し（T-0476）

ダッシュボードの推移の折れ線に「均す」の切り替えを付ける（ユーザーの決定: 切り替え方式）。切り替えは折れ線のときだけ表示し、`TrendSettings.smooth?: boolean`（なければオフ）として既存の状態保存・テンプレートに含める。旧設定や真偽値でない値はオフとして読む。

オンでは、棒と同じ試合数 n（`trend.windowSize`、初期値5）と同じ `buildTrendWindows` を使い、各試合を終点とする直近 n 試合の平均を点と線で描く。最小〜最大は線の背後の帯、中央値は小さな印で示す。値のない窓は点・帯・印を描かず、線と帯はそこで切る。点の吹き出しと読み上げ用の名前には、対象期間・値のある試合数・平均・最小・最大・中央値の実値を含め、点を押すと窓の終点の試合へ移動する。小さいほど良い指標は従来の折れ線と同じく上下を反転する。窓は試合ではないので、均した線には試合ごとのアウト/アンダーパフォームの印（`performance-history.md` の判定）を付けない。オフでは従来どおり試合ごとの線と印を描く。

重ね合わせの折れ線も同じ切り替えで均す。指標ごとの平均・帯・中央値は、集計棒と同じく表示期間の最小〜最大による 0〜100% の変換で描き、吹き出しは実値にする。

公開インターフェースは既存の `buildChartModel(points, metric, options)` と `buildOverlayModel(points, metrics, options)` を使い、`kind: "line"` に `windowSize` を渡したときに均した線のモデルを返す（`windowSize` がなければ従来の折れ線）。画面（`renderDashboard`）は、折れ線で `smooth` が真のときだけ `windowSize` を渡す。凡例と説明文は均した線の意味（直近 n 試合の平均・帯・中央値、試合ごとの印なし）を示す。スコアの推移の画面と移動平均（REQ-060）は対象外。

Issue #8 (T-0008) / 親の要件: #3 `docs/requirements/match-memo-plugin.md` / 依存: データ基盤 #4(`docs/design/basic/data-core.md`)
対象の要件: REQ-044〜046、050〜060

## 1. 責務
scoreboard のカード表示と、グラフ画面の**モデルと計算**。Obsidian の描画(`registerMarkdownCodeBlockProcessor`、`ItemView`、DOM、`styles.css`)は薄い殻とし、集計・絞り込み・軸の計算・SVG の組み立て・まとめの数字・更新の間引きは、Obsidian に依存しない純粋な TypeScript に置く。
- カードのモデル(3段、読めない行の通知、結果の色のクラス)(REQ-042、044、045)
- 集計(保存先の全ノート → `MatchPoint`)、絞り込み、一覧表の並べ替え、指標(REQ-050〜054、057)
- 指標ごとの折れ線グラフ(軸、目盛り、線の切れ、点、平均線、移動平均)と SVG への変換(REQ-055、060)
- まとめの数字(REQ-056)
- 更新の間引き(0.5秒)、対象パスの判定、画面の状態の保存(REQ-054、058)

「編集」ボタン(REQ-046)はカードの殻からウィザード(#7)の「対戦結果」だけを開き、保存はデータ基盤の `replaceScoreboardBlock` を使う。この基本設計に固有の関数は持たない。

## 2. 構成
| ファイル | 内容 |
|---|---|
| `src/view/card.ts` | `buildCardModel`、`resultClass` |
| `src/graph/types.ts` | `MatchPoint`、`Filter`、`GraphViewState`、`Summary`、`ChartModel` |
| `src/graph/aggregate.ts` | 指標、集計、絞り込み、並べ替え |
| `src/graph/chart.ts` | 軸、目盛り、グラフのモデルと SVG |
| `src/graph/summary.ts` | まとめの数字 |
| `src/graph/refresh.ts` | デバウンス、対象パス、画面の状態の保存 |

## 3. 公開インターフェース
シグネチャはスタブが正。

| 関数 | 責務 | 要件 |
|---|---|---|
| `buildCardModel(parsed)` | 3段のモデル(`unknown` に「不明」と表示するキー。中の段は `ps`、`acs`(値があれば)、`kda`、`kd`)と「読めない行があります(N行目)」 | REQ-042, 044 |
| `resultClass(result)` | 勝ち・負け・引き分けの CSS クラス | REQ-045 |
| `allMetrics(custom)` / `defaultMetrics()` | 全指標(custom 含む。`trade` を含む)と初期の4指標(`ps`、`kd`、`dmg_r`、`ability_r`) | REQ-054 |
| `metricValue(point, metric)` | 指標の値。欠けていれば null、K/D は自動計算 | REQ-052 |
| `collectPoints(store, folder)` | 保存先を読み、Day 番号順・ノート内の上からの順の `MatchPoint` に | REQ-050〜052 |
| `applyFilter(points, filter)` | 範囲・エージェント・マップで絞り込む | REQ-054 |
| `sortPoints(points, key, asc)` | 一覧表の並べ替え(既定は新しい試合が上)。キーに `ps` を足す(`acs` も残す) | REQ-057 |
| `computeAxis(values)` | 縦軸の範囲と3本の目盛り | REQ-055 |
| `xTickLabels(points, width)` | `D2-3` の目盛り(間引き、最初と最後は必ず) | REQ-055 |
| `buildChartModel(points, metric, opts)` | 線分(値のない試合で切る)、点、平均線、移動平均、空の判定。`opts.kind` が `bar` のときは棒(`bars`。値のある試合だけ、縦軸の下端は0、結果で色、移動平均なし)で、`segments`・`dots` は空 | REQ-055, 060, 061 |
| `renderChartSvg(model)` | SVG 文字列(ライブラリなし)。棒は `rect.mm-bar mm-bar-win|loss|draw`(`data-path`・`data-match`、`<title>` に吹き出し) | REQ-055, 061 |
| `defaultRadar()` | レーダーの初期設定(PS・K/D・ダメージ/R・アビリティ/R・トレード/R・アシスト/R、直近5試合、選んだ試合なし) | REQ-062 |
| `buildRadarModel(points, settings, custom?)` | 軸ごとに最大値を100%にそろえ、全体の平均・直近N試合の平均・選んだ試合(`パス#N戦目`)の系列を0〜1で返す。値のない軸は0 | REQ-062 |
| `renderRadarSvg(model)` | SVG 文字列(同心の目盛り、軸の線、`text.mm-radar-label`、`polygon.mm-radar-all|recent|match` の `data-values`) | REQ-062 |
| `computeSummary(points)` | 試合数、勝率、平均PS(`avgPs`)、平均K/D、直近5試合との差(`recentDiff.ps`、`kd`)。`avgAcs`・`recentDiff.acs` も残す(画面は PS を出す) | REQ-056 |
| `createDebouncer(fn, ms)` | 最後の呼び出しから 500ms 後に1回だけ実行 | REQ-058 |
| `buildMatchCompare(dayPoints, n, custom?)` | この試合と Day の平均の比較(PS・K/D・ダメージ/R・アビリティ/R・トレード/R・アシスト/R の value・dayAvg・diff。不明は `unknown`)と、この試合と Day の平均を重ねたレーダーのモデル | REQ-048 |
| `metricStats(points, metric, custom?)` | 値のある試合の数・平均・標準偏差(母集団。2試合未満は null) | REQ-106 |
| `correlationMatrix(points, metrics, custom?)` | 指標の組ごとのピアソンの r と試合数(同時に値のある試合が3未満は null) | REQ-103 |
| `classifyCell(value, stats, lowerIsBetter?)` | 平均との差で `good`・`bad`・`neutral`、良いほうに標準偏差1つ分以上なら `strong`。`LOWER_IS_BETTER` は `d`・`death_r` | REQ-106 |
| `parseFormula(src, names)` / `evalFormula(ast, lookup)` / `formulaNames(custom)` | 計算で作る特徴量の式(四則・かっこ・数・名前。eval は使わない)の読み込みと計算。誤りは理由つき、値なし・0割りは null | REQ-105 |
| `applyDerived(points, derived, custom?)` | 計算結果を `values.custom[名前]` に足した試合の配列(元は変えない)。以後、グラフ・相関・表は手入力の特徴量と同じに扱う | REQ-105 |
| `buildOverlayModel(points, metrics, opts, custom?)` / `renderOverlaySvg(model)` | 重ね合わせの棒(試合ごとに特徴量の数だけ。各特徴量は最大値が100%。`rect.mm-overlay-bar`) | REQ-101 |
| `defaultDashboard()` / `loadDashboardState` / `saveDashboardState` | ダッシュボードの状態(期間・絞り込み・棒グラフ・ヒートマップ・表)の初期値と保存・復元(壊れた値は初期値) | REQ-107 |
| `applyFilter(points, filter)` | 範囲に `days`(`from`〜`to`。逆なら入れ替え)を足す | REQ-102 |
| `isTargetPath(path, folder)` | 保存先(サブフォルダ込み)のノートか | REQ-058 |
| `loadGraphState` / `saveGraphState` | 絞り込み・指標・移動平均と、指標ごとの折れ線／棒(`chartKinds`)・レーダーの設定(`radar`)の保存と復元。壊れた `chartKinds`・`radar` は取り除く(画面は初期値で描く) | REQ-054, 063 |

## 4. 依存関係
- 内部: `aggregate.ts` が `types.ts` とデータ基盤(`note.ts` の `loadMatches`、`scoreboard.ts` の `parseScoreboard`、`computeDerived`)に依存。`chart.ts`・`summary.ts` は `aggregate.ts` の `metricValue` に依存。`refresh.ts` はウィザードの `KeyValueStore` 型だけに依存。
- 外部: なし。描画の殻(`MarkdownCodeBlockProcessor`、`ItemView`)は別の実装。
- 性能(REQ-059): `collectPoints` は500試合で1秒以内を目標にする。ノートを1回ずつ読み、解析は1度だけ行う。

## 5. エラーの扱い
- 必須が欠けた試合も `MatchPoint` に含め、値は `null` として扱う。0 とは扱わない。
- 読めない行は例外にせず、カードの通知にする。
- 試合が0件・指標が全部欠け・1件だけの場合は、`ChartModel.empty` と点の数で表し、文言は殻が決める(REQ-060)。
- 状態の読み込みで壊れたデータは、初期値(`defaultMetrics`、範囲 all)に戻す。

## 6. テスト
- 結合テスト: `tests/integration/view-graph.test.ts`(17 関数に1つ以上。pending、理由は T-0008)。
- 型チェック: `npm run typecheck`。

## 7. 詳細設計への分け方
| 詳細設計 | 対象 |
|---|---|
| カード(#11) | `card.ts` |
| 集計と指標 | `aggregate.ts` |
| グラフ | `chart.ts` |
| まとめと更新 | `summary.ts`、`refresh.ts` |

## 8. v0.9.0 の追加(REQ-110〜114。#269)
- **ダッシュボードの絞り込み**: `Filter.performance`(all/out/under)と、成績の判定 `performanceOf`・`applyDashboardFilter`(`stats.ts`)を足す。期間 → ピック・ステージ → 成績 の順に絞り、平均・標準偏差は成績で絞る前の試合から出す。
- **特徴量の追加**: 勝利(`win`)、ピック(`agent:<名前>`)、ステージ(`map:<名前>`)を `metricValue` が扱い、`categoryMetrics(points)` で候補を列挙する。ヒートマップだけが選択肢に出す。
- **折れ線と棒・強調**: `DashboardState.trend.kind`。`buildChartModel`・`buildOverlayModel` に `highlight`・`kind`。アウトパフォームは `classifyCell` の strong good。
- **画面**: `keepScroll`(描き直しでスクロール位置を保つ)、まとめのタイル(`.mm-stat-tile`)、絞り込みのチップ。
