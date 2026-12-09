# 詳細設計: 表示とグラフ - カード

Issue #11 (T-0011) / 親の基本設計: `docs/design/basic/view-graph.md`
対象のモジュール: `src/view/card.ts`

関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。実装の Issue(下の表)でチェックを付ける。

## buildCardModel

- [ ] header に結果・スコア `13-2`・エージェント・マップを入れる
- [ ] main に ACS・K/D/A `1/8/7`・K/D(自動計算)を入れる
- [ ] grid に値のある /R の項目だけを入れる
- [ ] 値がなければ項目を出さない
- [ ] unreadable があれば「読めない行があります(N行目)」(複数行は最初の行番号)
- [ ] unreadable がなければ null
- [ ] legacy の値も同じカードになる

## resultClass

- [ ] VICTORY は勝ちのクラス
- [ ] DEFEAT は負けのクラス
- [ ] DRAW と未入力は引き分け/なしのクラス

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| #51 | buildCardModel・resultClass | 10 |
