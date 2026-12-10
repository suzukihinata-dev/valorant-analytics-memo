# 詳細設計: 棒グラフとレーダーチャート

Issue #215 (T-0215) / 親の基本設計: `docs/design/basic/view-graph.md`、`docs/design/basic/obsidian-shell.md`
対象のモジュール: `src/graph/chart.ts`、`src/graph/radar.ts`(新規)、`src/graph/refresh.ts`、`src/graph/types.ts`、`src/shell/dom.ts(renderGraphView)`、`styles.css`
親の変更要求: #212(REQ-053, 061, 062, 063)。

## buildChartModel・renderChartSvg(棒)

- `options.kind === "bar"` のとき: `segments`・`dots` は空、`movingAverage` は null、`kind` は `"bar"`。
- 縦軸は `computeAxis([...値, 0])` で作る(下端は0。負の値があれば最小値側に伸びる)。0 の線の位置を基準に、値のある試合ごとに1本の `ChartBar` を作る。`width` は `clamp(描画幅 ÷ 試合数 × 0.6, 4, 28)`、`x` は棒の左端(試合の等間隔の位置の中心 − width ÷ 2)、`y` は棒の上端、`height` は 0 の線までの長さ。`result`・`label`・`tooltip`(折れ線の点と同じ文章)・`path`・`matchNumber` は点と同じ。
- 平均 `average` は折れ線と同じ(値のある試合の平均)。`empty` も同じ。
- `renderChartSvg` は棒を `<rect class="mm-bar mm-bar-win|loss|draw" x y width height fill="var(--color-green|--color-red|--text-muted)" data-path data-match><title>吹き出し</title></rect>` で描く(引き分け・結果なしは灰色)。点・折れ線・移動平均は描かない。平均の点線とラベルは同じ。

### テストリスト

- [ ] `kind: "bar"` で値のある試合の数だけ `bars` を作り、値のない試合には作らない [T-0215]
- [ ] 棒のモデルは `segments`・`dots` が空で、`movingAverage` は null、`kind` は `"bar"` [T-0215]
- [ ] 縦軸の下端は0(値がすべて0以上のとき)で、負の値があれば下端が負になる [T-0215]
- [ ] 棒の `height` は値に比例し、値が大きい棒の `y` が小さい(上にある) [T-0215]
- [ ] 値が1つだけでも棒を1本描き、`x` は中央に寄る [T-0215]
- [ ] 値が1つもなければ `bars` は空で `empty` が true [T-0215]
- [ ] SVG に棒を `rect.mm-bar` で描き、結果のクラス・`data-path`・`data-match`・`<title>` が付く。点(`circle`)は描かない [T-0215]
- [x] SVG に棒の色(結果の CSS 変数)と平均の点線・ラベルを描く(折れ線と同じ指定を保つ回帰テスト)

## レーダー(radar.ts)

- `defaultRadar()`: `{ metrics: ["ps", "kd", "dmg_r", "ability_r", "trade_r", "assist_r"], recent: 5, match: null }`(呼ぶたびに新しいオブジェクト)。
- `buildRadarModel(points, settings, custom = [])`:
  - 軸: `settings.metrics` の順に `{ id, label, max }`。`label` は `allMetrics(custom)` の表示名(なければ id)。`max` は `points`(絞り込み後の試合)での `metricValue` の最大値。値が1つもない、または最大値が 0 以下なら `max = 0`。
  - 系列 `all`(ラベル「全体の平均」): 軸ごとに、値のある試合の平均 ÷ `max`(`max` が 0、または値がなければ 0)。0〜1 に収める。
  - 系列 `recent`(ラベル「直近N試合の平均」): `points` の最後のN試合(N は 1 以上の整数に丸める。試合数を超えたら全試合)で同様。
  - 系列 `match`(ラベル「選んだ試合(D2-3)」): `settings.match`(`パス#N戦目`)に当たる試合があれば、その試合の値 ÷ `max`(値がなければ 0)。当たる試合がなければ系列を作らない。
  - `size` は 320。
- `renderRadarSvg(model)`: 中心 `size/2`、半径 `size × 0.32`、軸は上から時計回りに等角。同心の 4 本の目盛り(25・50・75・100%の多角形 `polygon.mm-radar-grid`)、軸の線(`line.mm-radar-axis-line`)、軸のラベル(`text.mm-radar-label`)、系列ごとの `polygon.mm-radar-all|recent|match`(`points` と、正規化した値をカンマ区切りにした `data-values`。小数は 4 桁まで、`0.75`・`1` の形)。色は Obsidian の CSS 変数。

### テストリスト

- [ ] `defaultRadar()` が初期設定を返し、呼ぶたびに別のオブジェクト [T-0215]
- [ ] 軸が `settings.metrics` の順で、表示名と最大値を持つ [T-0215]
- [ ] 値のない軸の `max` は 0 で、その軸の系列の値は 0 [T-0215]
- [ ] `all` は値のある試合の平均 ÷ 最大値 [T-0215]
- [ ] `recent` は最後のN試合の平均 ÷ 最大値で、Nが試合数を超えれば全試合 [T-0215]
- [ ] `recent` の N が 0 や小数でも 1 以上の整数に丸める [T-0215]
- [ ] `match` は選んだ試合の値 ÷ 最大値で、当たる試合がなければ系列を作らない [T-0215]
- [ ] 値は 0〜1 に収まる(最大値は 100%) [T-0215]
- [ ] K/D・custom 指標も軸にできる [T-0215]
- [ ] SVG に軸の数のラベルと目盛りの多角形、系列の `polygon` と `data-values` を描く [T-0215]
- [ ] `match` の系列がなければ `mm-radar-match` を描かない [T-0215]

## 状態の保存(refresh.ts)

- `saveGraphState` は `chartKinds`・`radar` をそのまま保存する。
- `loadGraphState`: `chartKinds` は値がすべて `"line"`・`"bar"` のオブジェクトのときだけ読み、それ以外は取り除く。`radar` は `metrics`(文字列の配列で3つ以上)・`recent`(1以上の整数)・`match`(文字列か null)が揃うときだけ読み、それ以外は取り除く。取り除いても、絞り込み・指標・移動平均は壊さない。保存がなければ、これらの項目は付かない(画面は初期値で描く)。

### テストリスト

- [ ] `chartKinds`・`radar` を保存して復元できる [T-0215]
- [x] 壊れた `chartKinds` は取り除く(未知の項目を読まない今の動作を保つ回帰テスト。読み込みを足したあとも満たす)
- [x] 壊れた `radar` は取り除き、ほかの項目は保つ(同上)
- [x] 保存になければ `chartKinds`・`radar` は付かない(今の動作を保つ回帰テスト)

## renderGraphView(UI)

- 各グラフのカードに `button.mm-kind[data-metric=<id>][data-kind=<今の種類>]`。ラベルは、折れ線のとき「棒」、棒のとき「折れ線」。押すと `onState` に `chartKinds` を更新した状態を渡す。グラフの SVG は `state.chartKinds?.[id] ?? "line"` で描く(`kind: "bar"` のときは移動平均を重ねない)。
- 棒のクリック(`rect.mm-bar[data-path]`)も、折れ線の点と同じく `onOpenMatch` を呼ぶ。
- グラフ(`div.mm-charts`)の後ろ、一覧表の前に `div.mm-radar`:
  - 見出し「レーダーチャート」、操作の行 `div.mm-radar-controls`: 軸の選択(`label.mm-check > input.mm-radar-axis[type=checkbox][value=<id>]`、`allMetrics` の各指標。3つ未満になる変更は受け付けず、チェックを戻す)、直近N試合の `input.mm-radar-recent[type=number][min=1]`、選んだ試合の `select.mm-radar-match`(先頭が「選ばない」(`value=""`)、続いて絞り込み後の試合ごとに `パス#N戦目` と `D2-3` の表示)。変更で `onState` に `radar` を更新した状態を渡す。
  - `div.mm-radar-chart` に `renderRadarSvg(buildRadarModel(絞り込み後の試合, state.radar ?? defaultRadar(), customMetrics))`、`div.mm-radar-legend` に系列ごとの `span.mm-radar-legend-item.mm-radar-all|recent|match`(系列のラベル)。
- `styles.css`: `.mm-radar`、`.mm-radar-controls`、`.mm-radar-legend`、`.mm-kind` の指定。色は CSS 変数だけ。

### テストリスト

- [ ] 画面の順が 絞り込み・指標・まとめ・グラフ・レーダー・一覧表 [T-0215]
- [ ] 切り替えボタンのラベルと `data-kind` が今の種類を表し、押すと `chartKinds` を更新した状態が `onState` に渡る [T-0215]
- [ ] `chartKinds` が bar の指標は棒(`rect.mm-bar`)、それ以外は点(`circle.mm-dot`)で描く [T-0215]
- [ ] 棒のクリックで `onOpenMatch` が呼ばれる [T-0215]
- [ ] レーダーの軸は初期設定の6本で、`state.radar.metrics` があればそれに従う [T-0215]
- [ ] 軸のチェックを外すと `radar.metrics` から減り、3つ未満になる変更は受け付けない [T-0215]
- [ ] 直近N試合の入力で `radar.recent` を更新する(1未満や数字でない入力は 1) [T-0215]
- [ ] 選んだ試合の `select` の変更で `radar.match` を更新し、「選ばない」で null になる [T-0215]
- [ ] 選んだ試合を選ぶと `polygon.mm-radar-match` が描かれ、凡例にも出る [T-0215]
- [ ] `styles.css` に `.mm-radar`・`.mm-kind` があり、固定の色を書かない [T-0215]

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| (T-0215 の IMP) | chart.ts(棒)、radar.ts、refresh.ts、dom.ts、styles.css | 29 |
