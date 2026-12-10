# 詳細設計: スコアボードの列の訂正 - 表示と集計(PS)

Issue #188 (T-0188) / 親の基本設計: `docs/design/basic/view-graph.md`、`docs/design/basic/obsidian-shell.md`
対象のモジュール: `src/view/card.ts`、`src/graph/aggregate.ts`、`src/graph/summary.ts`、`src/graph/chart.ts`、`src/graph/types.ts`、`src/shell/dom.ts(renderCard・renderGraphView)`
親の変更要求: #184(REQ-044, 054, 056, 057)。1列目は ACS ではなく PS。画面は PS を主な指標にし、ACS は値があれば残す。

## 変更の内容

- `card.ts(buildCardModel)`: 中の段(`main`)に `ps` を入れる(値があれば)。`acs` は値があれば今までどおり入れる。
- `dom.ts(renderCard)`: 中の段の並びは **PS、ACS(値があれば)、K/D/A、K/D**。PS がなく ACS だけのときは ACS だけが出る。
- `aggregate.ts`
  - `BASE_METRICS` に `trade`(表示名「トレード」)を足し、`ps` の表示名を「PS」にする(チップの表示。順は `ps`、`acs`、`kd`…)。
  - `defaultMetrics()` は `["ps", "kd", "dmg_r", "ability_r"]`。
  - `sortPoints` の対象キーに `ps` を足す(値のない試合は最後。`acs` も残す)。
- `summary.ts(computeSummary)`: `avgPs`(値のある試合だけの平均)と `recentDiff.ps`(6試合以上のとき、直近5試合の平均と全体の平均の差)を計算する。`avgAcs`・`recentDiff.acs` は残す。
- `chart.ts(buildChartModel の吹き出し)`: `PS 57` を出す。`ps` がなく `acs` だけのときは `ACS 57`(両方あれば PS だけ)。
- `dom.ts(renderGraphView)`: まとめのラベルを「平均PS」(`avgPs`、差は `recentDiff.ps`)にする。一覧表は列「PS」(`th[data-sort="ps"]`)を「エージェント」の次に足し、「ACS」の列は残す。

## buildCardModel・renderCard のテストリスト

- [x] `main` に `ps` と `acs` と `kda` と `kd` が入る [T-0188]
- [x] `ps` がなく `acs` だけなら `main.ps` は入らない(`acs` だけ。今の動作を保つ回帰テスト)
- [x] 中の段の並びが PS、ACS、K/D/A、K/D の順で、PS がなければ ACS から [T-0188]

## allMetrics・defaultMetrics・metricValue・sortPoints のテストリスト

- [x] `defaultMetrics()` が `["ps", "kd", "dmg_r", "ability_r"]` [T-0188]
- [x] `allMetrics` に `trade`(表示名「トレード」)があり、`ps` の表示名は「PS」 [T-0188]
- [x] `metricValue(point, "trade")` が値を返し、欠けていれば null [T-0188]
- [x] `sortPoints` が `ps` で並べ替え、値のない試合は最後 [T-0188]

## computeSummary のテストリスト

- [x] `avgPs` は値のある試合だけの平均 [T-0188]
- [x] 6試合以上で `recentDiff.ps` は直近5試合の平均と全体の平均の差、5試合以下は `recentDiff` が null [T-0188]
- [x] `ps` が1つもなければ `avgPs` は null(スタブでも満たす回帰テスト)

## buildChartModel(吹き出し)のテストリスト

- [x] `ps` があれば吹き出しは `Day2 3戦目 / セージ / VICTORY 13-2 / PS 57` [T-0188]
- [x] `ps` がなく `acs` だけなら `... / ACS 57`(今の動作を保つ回帰テスト)
- [x] `ps` と `acs` の両方があれば PS だけ(上の項目に含む) [T-0188]

## renderGraphView のテストリスト

- [x] まとめに「平均PS」が出て、値は PS の平均 [T-0188]
- [x] 一覧表に「PS」の列(`th[data-sort="ps"]`)があり、押すと PS で並べ替わる(ACS の列も残る) [T-0188]

IMP では、意味が変わる既存の単体テスト(`defaultMetrics` の期待値、まとめの「平均ACS」、`main` の期待値の入力など)を新しい項目に置き換える。

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| (T-0188 の IMP) | card.ts・aggregate.ts・summary.ts・chart.ts・dom.ts(カード・まとめ・一覧表) | 14 |
