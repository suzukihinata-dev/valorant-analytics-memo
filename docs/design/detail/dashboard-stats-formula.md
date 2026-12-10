# 詳細設計: ダッシュボード - 統計・相関・色分け・式・期間・状態

Issue #245 (T-0245) / 親の基本設計: `docs/design/basic/view-graph.md`、`ai-settings.md`
対象のモジュール: `src/graph/stats.ts`、`src/graph/formula.ts`、`src/graph/aggregate.ts`(期間)、`src/graph/refresh.ts`(ダッシュボードの状態)、`src/settings/settings.ts`(計算で作る特徴量)
親の変更要求: #242(REQ-102, 103, 105, 106, 107)。要件の明確化: REQ-103 のヒートマップの初期の特徴量を「PS・K・D・A・K/D・ダメージ/R・アビリティ/R・トレード/R・アシスト/R」とした(「標準の指標すべて」は列が多すぎるため)。

## stats.ts

- `metricStats(points, metric, custom = [])`: `metricValue` で値を集め、`n`(値のある試合の数)、`mean`(なければ null)、`std`(母集団の標準偏差 = 偏差の2乗の平均の平方根。値が2つ未満なら null)。
- `correlationMatrix(points, metrics, custom = [])`: `metrics` の順の `{ id, label }`(表示名は `allMetrics(custom)`)。`r[i][j]` は、i・j のどちらの値もある試合から計算したピアソンの相関係数。`n[i][j]` はその試合数。`n < 3` の組、またはどちらかの分散が 0 の組は null。対角線は、その指標の値が3つ以上あれば 1、なければ null。行列は対称(i < j を計算して写す)。r は -1〜1 に収める。
- `classifyCell(value, stats, lowerIsBetter = false)`: `value` か `stats.mean` が null なら `neutral`。`d = value − mean`(`lowerIsBetter` なら符号を逆に)。`d > 0` なら `good`、`d < 0` なら `bad`、0 なら `neutral`。`strong` は `good` で、`std` が null でなく 0 より大きく、`d ≥ std` のとき。
- `LOWER_IS_BETTER` は `["d", "death_r"]`。

## formula.ts

- `formulaNames(custom)`: `allMetrics([])` のキー(標準の指標と `kd`)、`rounds`、`custom` の名前。
- `parseFormula(src, knownNames)`: 次の字句を読む。数(`123`・`1.5`)、名前(英字・かな・カナ・漢字・`_` で始まり、数字を含められる)、`+ - * / ( )`、空白。文法は 式 = 項 (`+`|`-` 項)*、項 = 因子 (`*`|`/` 因子)*、因子 = 数 | 名前 | `(` 式 `)` | `-` 因子。誤りは `{ ok: false, error }`(理由は日本語。空の式、使えない文字、未知の名前(その名前を含める)、`(` が閉じていない・`)` が余る、式が途中で終わる・演算子が続く、名前や数が続く)。`eval` や `Function` は使わない。
- `evalFormula(ast, lookup)`: 名前は `lookup`。値が null、0 で割る、結果が有限でない、のどれかなら null。
- `applyDerived(points, derived, custom = [])`: 定義ごとに式を `formulaNames(custom)` で読み(読めない定義は飛ばす)、試合ごとに計算して、値が出たときだけ `values.custom[名前]` に足した新しい試合(元は変えない)を返す。名前の値は、`rounds` は `computeDerived` のラウンド数、標準の指標は `metricValue`、それ以外は `values.custom[名前]`。

## settings.ts

- `addDerived(s, name, formula)`: 名前は前後の空白を除く。エラー(`error` に日本語の理由、設定は変えない): 名前が空、標準の指標のキー・手入力の特徴量・計算で作る特徴量のどれかと重複、式が読めない(`parseFormula` の理由。名前の候補は `formulaNames(s.customMetrics)`)。成功なら末尾に足す。
- `removeDerived(s, name)`: 名前が合うものを消す(なければ変えない)。
- `loadSettings`: `derivedMetrics` は、`name`・`formula` がどちらも空でない文字列のものだけを読む(式の中身は検査しない)。保存がなければ空。

## aggregate.ts(期間)

- `applyFilter`: `{ kind: "days", from, to }` は、`from`・`to` の小さいほうから大きいほうの Day の試合(両端を含む)。そのあとエージェント・マップで絞るのは今までどおり。

## refresh.ts(ダッシュボードの状態)

- `defaultDashboard()`: `filter` は すべて・絞り込みなし、`trend` は `{ metrics: ["ps", "kd", "dmg_r", "ability_r"], overlay: false }`、`heatmap.metrics` は `["ps", "k", "d", "a", "kd", "dmg_r", "ability_r", "trade_r", "assist_r"]`、`table.metrics` は `["ps", "kd", "dmg_r", "ability_r", "trade_r", "assist_r"]`(呼ぶたびに新しいオブジェクト)。
- `saveDashboardState` は `dashboardState` のキーに保存する。`loadDashboardState` は、`filter`(範囲は `all`・`recent`・`day`・`days`、`agents`・`maps` は文字列の配列)、`trend`(`metrics` は文字列の配列、`overlay` は真偽値)、`heatmap`(`metrics`)、`table`(`metrics`)を項目ごとに検査し、壊れた項目だけ初期値にする。保存がなければ初期値。
- `GraphViewState` の読み込み(`parseState`)も、範囲に `days` を読めるようにする。

## stats のテストリスト

- [x] `metricStats` が n・平均・標準偏差(母集団)を返し、値がなければ null、1つなら標準偏差は null [T-0245]
- [x] `metricStats` が custom の名前(`custom.名前`)・`kd` の指標も扱う [T-0245]
- [x] `correlationMatrix` が完全な正の相関で 1、負の相関で -1、無相関に近い値で 0 付近を返す [T-0245]
- [x] `correlationMatrix` は対称で、対角線は値が3つ以上あれば 1、なければ null [T-0245]
- [x] `correlationMatrix` は同時に値のある試合が3未満の組、分散が 0 の組、値のない指標の組を null にし、試合数 `n` を返す [T-0245]
- [x] `correlationMatrix` は指標の順と表示名を保ち、r を -1〜1 に収める [T-0245]
- [x] `classifyCell` の good・bad・neutral(平均との差、値なし、標準偏差なし) [T-0245]
- [x] `classifyCell` の strong(標準偏差1つ分以上、ちょうど1つ分、標準偏差 0 は strong にしない) [T-0245]
- [x] `classifyCell` は `lowerIsBetter` で向きが逆になる [T-0245]

## formula のテストリスト

- [x] `formulaNames` が標準の指標・kd・rounds・手入力の特徴量の名前を返す [T-0245]
- [x] `parseFormula`・`evalFormula` が四則演算・かっこ・小数・単項マイナス・優先順位・左結合を扱う [T-0245]
- [x] 日本語の名前、数字を含む名前、前後・途中の空白を扱う [T-0245]
- [x] 値のない名前・0 で割る・有限でない結果は null [T-0245]
- [x] 空の式・未知の名前(名前を含む理由)・かっこの不一致・演算子の連続・式の途中での終わり・名前や数の連続・使えない文字は、理由つきのエラー [T-0245]
- [x] `applyDerived` が計算結果を足した新しい試合を返し、元を変えず、値が出ない試合には足さない [T-0245]
- [x] `applyDerived` は `rounds`・標準の指標・手入力の特徴量を使え、読めない定義は飛ばす [T-0245]

## settings のテストリスト

- [x] `addDerived` が検査して足し、元を変えず、名前の前後の空白を除く [T-0245]
- [x] `addDerived` が名前の空・重複(標準の指標・手入力・計算で作るもの)・式の誤りを error にし、設定を変えない [T-0245]
- [x] `removeDerived` が名前で消す [T-0245]
- [x] `loadSettings`・`saveSettings` が `derivedMetrics` を保存・復元し、壊れた要素を取り除く [T-0245]

## applyFilter・ダッシュボードの状態のテストリスト

- [x] `applyFilter` の `days`: 範囲(両端を含む)、逆の指定、範囲外、エージェント・マップとの併用 [T-0245]
- [x] `defaultDashboard` が初期値を返し、呼ぶたびに別のオブジェクト [T-0245]
- [x] `saveDashboardState`・`loadDashboardState` が保存して復元する(`days` の範囲を含む) [T-0245]
- [x] 壊れた項目だけ初期値にし、壊れていない項目は保つ。保存がなければ初期値 [T-0245]
- [x] `loadGraphState` が `days` の範囲を読める [T-0245]

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| (T-0245 の IMP) | stats.ts・formula.ts・aggregate.ts・refresh.ts・settings.ts | 32 |
