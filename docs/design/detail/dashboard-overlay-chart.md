# 詳細設計: ダッシュボード - 重ね合わせの棒グラフ

Issue #246 (T-0246) / 親の基本設計: `docs/design/basic/view-graph.md`
対象のモジュール: `src/graph/chart.ts`(`buildOverlayModel`・`renderOverlaySvg`)
親の変更要求: #242(REQ-101)。選んだ特徴量を1枚の棒グラフに、試合ごとに特徴量の数だけ棒を並べる。各特徴量は期間内の自分の最大値を100%にそろえる。

## buildOverlayModel(points, metrics, options, custom = [])

- `series`: `metrics` の順に `{ id, label, color }`。表示名は `allMetrics(custom)`(なければ id)、色は次のパレットを順に使う(特徴量が8を超えたら先頭に戻る): `var(--color-blue)`、`var(--color-orange)`、`var(--color-green)`、`var(--color-purple)`、`var(--color-red)`、`var(--color-cyan)`、`var(--color-yellow)`、`var(--color-pink)`。
- 描画の寸法は `CHART_LAYOUT`、幅は `options.width`。縦軸は 0〜100%(目盛りは 0%・50%・100%)。
- 各特徴量の最大値 `max`(値のある試合の最大)を100%とする。`max ≤ 0` の特徴量は棒を作らない(値は 0 以下)。値が 0 の試合は高さ 0 の棒を作る。
- 棒: 試合ごとのグループ(`n` 試合を等間隔)の中に、値のある特徴量ごとに1本。グループの幅は `clamp(描画幅 ÷ 試合数 × 0.8, 6, 60)`、1本の幅はグループの幅 ÷ 特徴量の数(最小 2)。`height = 100%に対する割合 × 描画の高さ`、`y = 下端 − height`。値のない特徴量の棒は作らない(その場所は空ける)。
- 棒の `tooltip`: `D2-3 / PS 150`(試合のラベル、特徴量の名前、実際の値)。`path`・`matchNumber` は試合のもの。
- `xTicks` は `xTickLabels` と同じ。`empty` は、棒が1本もないとき true。

## renderOverlaySvg(model)

- `<svg … class="mm-chart mm-overlay-chart">`。縦軸の目盛りの線と `%` ラベル、横軸のラベル、棒 `<rect class="mm-overlay-bar" x y width height fill="<色>" data-metric data-path data-match><title>吹き出し</title></rect>`、凡例(特徴量の色と名前。`<g class="mm-overlay-legend">` の中に `text`)。
- `empty` のときは中央に「記録なし」。

## テストリスト

- [x] `series` が `metrics` の順で、表示名と色(パレットを順に。9つ目は先頭に戻る)を持つ [T-0246]
- [x] 試合ごとに値のある特徴量の数だけ棒を作り、値のない特徴量の棒は作らない [T-0246]
- [x] 各特徴量の最大値が100%(最大の棒の高さが同じ)で、棒の高さは値に比例する [T-0246]
- [x] 最大値が 0 以下の特徴量は棒を作らない。値が 0 の棒は高さ 0 [T-0246]
- [x] 棒の `tooltip` が `D2-3 / PS 150` の形で、`path`・`matchNumber` を持つ [T-0246]
- [x] 棒が試合のグループごとにまとまり、グループが重ならず描画の範囲に収まる [T-0246]
- [x] 縦軸の目盛りが 0%・50%・100%、`xTicks` が `xTickLabels` と同じ [T-0246]
- [x] 値が1つもなければ `empty` が true で棒がない。試合が1つなら中央に寄る [T-0246]
- [x] `custom` の名前の特徴量(`custom.名前`)も棒にできる [T-0246]
- [x] SVG に棒(`rect.mm-overlay-bar`)を `data-metric`・`data-path`・`data-match`・`<title>` つきで描く [T-0246]
- [x] SVG に縦軸の目盛りと凡例を描き、`empty` では「記録なし」を描く [T-0246]
- [x] 特徴量名・吹き出しの特殊文字(`<`・`&`)をエスケープする [T-0246]

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| (T-0246 の IMP) | chart.ts(重ね合わせ) | 12 |
