# 詳細設計: 表示とグラフ - 集計と指標

Issue #21 (T-0021) / 親の基本設計: `docs/design/basic/view-graph.md`
対象のモジュール: `src/graph/aggregate.ts`

関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。実装の Issue(下の表)でチェックを付ける。

## allMetrics

- [ ] F4-1 の数値項目と kd を持つ
- [ ] custom の指標は `custom.<名前>` の id
- [ ] 表示名は日本語の表示名

## defaultMetrics

- [ ] ACS・K/D・ダメージ/R・アビリティ/R の順

## metricValue

- [ ] 標準の数値項目の値を返す
- [ ] 欠けていれば null
- [ ] kd は自動計算(d=0 は k)
- [ ] custom の値を返す
- [ ] 未知の指標は null

## collectPoints

- [ ] Day N.md のノートの試合を MatchPoint にする
- [ ] サブフォルダも含める
- [ ] Day 番号順・ノート内の上からの順
- [ ] label は `D2-3` の形
- [ ] 必須が欠けた試合も含める
- [ ] scoreboard のない試合は含めない

## applyFilter

- [ ] range all は全件
- [ ] recent N は直近 N 試合
- [ ] day は指定した Day だけ
- [ ] agents は指定したエージェントだけ(空なら全部)
- [ ] maps は指定したマップだけ(空なら全部)
- [ ] range と agents/maps を組み合わせて絞る
- [ ] 元の配列を変更しない

## sortPoints

- [ ] 既定(match, 降順)は新しい試合が上
- [ ] result で並べ替える
- [ ] score で並べ替える
- [ ] acs・dmg_r・ability_r で並べ替える(値のない試合は最後)
- [ ] agent で並べ替える
- [ ] 元の配列を変更しない

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| #53 | allMetrics・defaultMetrics・metricValue | 9 |
| #54 | collectPoints | 6 |
| #55 | applyFilter | 7 |
| #56 | sortPoints | 6 |
