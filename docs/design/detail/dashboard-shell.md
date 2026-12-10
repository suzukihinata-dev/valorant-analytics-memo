# 詳細設計: ダッシュボード - 画面・特徴量の UI・表の色分け

Issue #247 (T-0247) / 親の基本設計: `docs/design/basic/obsidian-shell.md`、`wizard.md`、`view-graph.md`
対象のモジュール: `src/shell/dom.ts`(`renderDashboard`、ウィザードの入力表の特徴量、設定の特徴量、一覧表の色分けと得失点差)、`src/shell/commands.ts`、`styles.css`、`src/main.ts`(`DashboardView`・コマンド・リボン・`customMetrics` の受け渡し)
親の変更要求: #242(REQ-100〜107)。

## renderDashboard(el, points, state, ctx, handlers)

- `all = applyDerived(points, ctx.derived, ctx.customMetrics)`、`custom = ctx.customMetrics + 計算で作る特徴量の名前`、`filtered = applyFilter(all, state.filter)`。表示名・指標の一覧は `allMetrics(custom)`。
- 試合が0件(`points` が空)なら、`p.mm-empty` の「まだスコアボードのある試合がありません」と `button.mm-record`(`onRecord`)だけを出す。
- `div.mm-dashboard` の子は上から次の順(先頭のクラスで判別): `.mm-filter`、`.mm-dash-summary`、`.mm-dash-trend`、`.mm-dash-heatmap`、`.mm-dash-table`。
- **`.mm-filter`**: `select.mm-range`(すべて(`all`)・直近N試合(`recent`)・Dayの範囲(`days`))。`recent` のとき `input.mm-range-value`(N)、`days` のとき `input.mm-days-from`・`input.mm-days-to`(Day の番号。変更で `onState`)。選び直したときの初期値は、`recent` は 5、`days` は `points` の最小・最大の Day。エージェント・マップのチェック(`input.mm-agent`・`input.mm-map`。複数選択)。変更はすべて `onState({ ...state, filter })`。
- **`.mm-dash-summary`**: 「スコアの推移」画面のまとめ(試合数・勝率・平均PS・平均K/D と、直近5試合との差)と同じ内容を `filtered` で出す(共通の関数にする)。
- **`.mm-dash-trend`**: 特徴量のチップ(`button.mm-chip[data-metric]`、選択中は `mm-on`。押すと `state.trend.metrics` に足す・外す)、`button.mm-overlay-toggle`(ラベルは、並べるときは「重ね合わせ」、重ね合わせのときは「並べる」。押すと `trend.overlay` を反転)。並べる: 選んだ特徴量ごとに `.mm-chart-card`(見出し、棒グラフ `buildChartModel(kind: "bar")`)。重ね合わせ: `div.mm-overlay` に `renderOverlaySvg(buildOverlayModel(filtered, trend.metrics, { width }, custom))`。特徴量を1つも選んでいなければ案内(「特徴量を選んでください」)。棒(`rect.mm-bar`・`rect.mm-overlay-bar`)を押すと `onOpenMatch(path, 試合番号)`。
- **`.mm-dash-heatmap`**: 見出し「特徴量の相関(ピアソンの r)」、特徴量のチェック(`input.mm-heat-metric[value=<id>]`。`allMetrics(custom)` の各指標。外すと `heatmap.metrics` から減る)、`table.mm-heatmap`(最上段に列の `th`、各行の先頭に行の `th`)。セルは `td[data-x=<列の id>][data-y=<行の id>][data-r]`。`data-r` は `r` を小数4桁に丸めた文字列(`1`・`-1`・`0.5`)、null なら空文字。表示は r を小数2桁(null は「−」)。`r > 0` で `mm-heat-pos`、`r < 0` で `mm-heat-neg`、`--mm-heat` に `|r|` を入れる。`title` は `行の名前 × 列の名前: r=0.85 (n=12)`(null のときは `r=−`)。特徴量が2つ未満なら案内。
- **`.mm-dash-table`**: 表の特徴量のチェック(`input.mm-table-metric[value=<id>]`)と `table.mm-table`。列は、Dayと試合・結果・スコア・得失点差(`td.mm-score-diff`)・選んだ特徴量(`td[data-metric=<id>]`)。行は古い試合が上。行を押すと `onOpenMatch`。値は `formatTick`、値がなければ、不明なら「不明」、そうでなければ「−」。得失点差は味方スコア − 敵スコアを `+11`・`-8`・`0` で、プラスは `mm-diff-pos`、マイナスは `mm-diff-neg`、スコアがなければ「−」。数値のセルは、`filtered` でのその指標の `metricStats` と `classifyCell(値, 統計, LOWER_IS_BETTER に含む)` で、`good` に `mm-good`、`bad` に `mm-bad`、`strong` に `mm-strong` を付ける(値がなければ付けない)。

## 一覧表(renderGraphView)

- 数値の列(PS・ACS・ダメージ/R・アビリティ/R)のセルに、`filtered` での `classifyCell` による `mm-good`・`mm-bad`・`mm-strong` を付ける。「スコア」の次に「得失点差」の列(`td.mm-score-diff`、`mm-diff-pos|neg`、並べ替えのキー `diff` を `SortKey` に足す)を足す。

## ウィザードの入力表(renderWizardStep)

- `options.customMetrics` の名前ごとに、標準の項目の後ろに行を足す(`th` に名前、`input[data-field="custom.<名前>"]`、必須の印なし、「不明」のチェックなし)。値は `scoreboard.custom[名前]`、入力で `scoreboard.custom` を更新、エラー(`custom.<名前>`)は他の行と同じに行内に出す。

## 設定の特徴量(renderSettings)

- 「計算で作る特徴量」の節 `div.mm-setting[data-derived]`: 定義の行(`.mm-derived-row`: 名前・式・`button.mm-derived-remove`)、`input.mm-derived-name`・`input.mm-derived-formula`・`button.mm-derived-add`、エラー `.mm-derived-error`、使える名前の説明。追加は `addDerived` で、`error` があれば `.mm-derived-error` に理由を出して `onChange` を呼ばず、なければ `onChange` に渡して再描画する(エラーは消す)。削除は `removeDerived`。

## commands.ts・main.ts

- `commandDefinitions()` は 7つ: 新しいDayを始める・今のDayに試合を足す・試合を記録・Dayの分析を書く・スコアの推移を開く・**ダッシュボードを開く(`open-dashboard`)**・現在のDayをAI用にコピー。
- `main.ts`: `DashboardView`(`ItemView`。`loadDashboardState`・`saveDashboardState`、`collectPoints` を読み、`renderDashboard` を呼ぶ。ノートの変更で 0.5 秒の間引きののち再描画)、コマンドとリボン(`layout-dashboard`)、ウィザードの `options.customMetrics` に `settings.customMetrics` を渡す。単体テストの対象外。

## styles.css

- `.mm-dashboard`・`.mm-dash-*` の余白、`.mm-heatmap`(正方形のセル、`mm-heat-pos` は `color-mix(in srgb, var(--color-green) calc(var(--mm-heat) * 100%), transparent)`、`mm-heat-neg` は `var(--color-red)`)、`.mm-good`(`color: var(--color-green)`)、`.mm-bad`(`color: var(--color-red)`)、`.mm-strong`(`font-weight: 700`)、`.mm-diff-pos|neg`、`.mm-overlay`。固定の色は書かない。

## renderDashboard のテストリスト

- [x] 0件では案内と「試合を記録」ボタンだけを出す [T-0247]
- [x] 絞り込み・まとめ・棒グラフ・ヒートマップ・表の順に描く [T-0247]
- [x] 期間: すべて・直近N・Dayの範囲の選択と入力で `onState` に新しい `filter` を渡し、逆の範囲も同じ試合を対象にする [T-0247]
- [x] エージェント・マップの絞り込みが全体に効く [T-0247]
- [x] まとめが期間内の試合数・勝率・平均PS・平均K/D を出す [T-0247]
- [x] 特徴量のチップの切り替えが `trend.metrics` に反映され、並べるでは特徴量ごとに棒グラフ、重ね合わせでは1枚の重ね合わせを出す [T-0247]
- [x] 重ね合わせの切り替えボタンのラベルと `trend.overlay` の反転 [T-0247]
- [x] 棒を押すと `onOpenMatch` が呼ばれる [T-0247]
- [x] ヒートマップのセルの `data-r`・表示・クラス・`title`、特徴量のチェックの切り替え [T-0247]
- [x] ヒートマップは値が足りない組を「−」で色なしにし、対角線は 1.00 [T-0247]
- [x] 表の列(得失点差を含む)と、古い試合が上の並び、行を押すと `onOpenMatch` [T-0247]
- [x] 表の色分け: good・bad・strong(小さいほうが良い指標は逆)、値のないセルは色なし、不明は「不明」 [T-0247]
- [x] 得失点差のプラス・マイナスの色と表示 [T-0247]
- [x] 計算で作る特徴量・手入力の特徴量が、チップ・ヒートマップ・表に出て、`applyDerived` の結果を使う [T-0247]

## その他のテストリスト

- [x] `renderGraphView` の一覧表: 得失点差の列と、数値のセルの色分け [T-0247]
- [x] `sortPoints` が `diff`(得失点差)で並べ替え、値のない試合は最後 [T-0247]
- [x] `renderWizardStep`: 手入力の特徴量の行(値の表示・入力・エラー・必須の印なし・「不明」のチェックなし) [T-0247]
- [x] `renderSettings`: 計算で作る特徴量の追加・削除・エラー表示 [T-0247]
- [x] `commandDefinitions` が7つのコマンドを順に返す [T-0247]
- [x] `styles.css` にダッシュボードのクラスがあり、固定の色を書かない [T-0247]

IMP では、意味が変わる既存の単体テスト(6つのコマンドの期待値)を新しい項目に置き換える。

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| (T-0247 の IMP) | dom.ts・commands.ts・styles.css・main.ts | 20 |
