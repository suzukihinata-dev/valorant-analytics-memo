# 詳細設計: 表示とグラフ - まとめと更新

Issue #23 (T-0023) / 親の基本設計: `docs/design/basic/view-graph.md`
対象のモジュール: `src/graph/summary.ts`

関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。実装の Issue(下の表)でチェックを付ける。

## computeSummary

- [ ] 試合数、勝ち・負け・引き分けの数
- [ ] 勝率は W ÷ (W + L) を整数 %(引き分けを含めない)
- [ ] W + L = 0 のとき winRate は null
- [ ] 平均 ACS は値のある試合だけで平均
- [ ] 平均 K/D は各試合の K/D の平均
- [ ] 6試合以上のとき直近5試合の平均との差を持つ
- [ ] 5試合以下のとき recentDiff は null
- [ ] 試合が 0 件でも落ちない

## createDebouncer

- [ ] 最後の call から 500ms 後に1回だけ実行する
- [ ] 続けて call しても1回
- [ ] cancel すると実行しない
- [ ] ms を指定できる

## isTargetPath

- [ ] 保存先フォルダの中のノートは true
- [ ] サブフォルダも true
- [ ] 保存先の外は false
- [ ] フォルダ名が前方一致だけの別フォルダ(`試合メモ2/`)は false

## loadGraphState / saveGraphState

- [ ] 保存した状態を復元する
- [ ] 保存がなければ初期値(範囲 all、defaultMetrics、移動平均オフ)
- [ ] 壊れたデータは初期値
- [ ] ほかのキー(下書き・設定)を壊さない
- [ ] save は元の状態を変更しない

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| #63 | computeSummary | 8 |
| #64 | createDebouncer・isTargetPath | 8 |
| #65 | loadGraphState / saveGraphState | 5 |
