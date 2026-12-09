# 詳細設計: AI コピー・設定・公開 - AI コピー

Issue #12 (T-0012) / 親の基本設計: `docs/design/basic/ai-settings.md`
対象のモジュール: `src/ai/prompt.ts, src/ai/copy.ts`

関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。実装の Issue(下の表)でチェックを付ける。

## defaultInstruction

- [ ] 空でない文章
- [ ] 分析・ブリーフィング・対戦結果に触れている

## extractTexts

- [ ] `### 分析` の本文を取り出す
- [ ] `### ブリーフィング` の本文を取り出す
- [ ] scoreboard ブロックの本文を取り出す
- [ ] ない部分は空文字
- [ ] 次の `###` 見出しの手前までを本文とする
- [ ] scoreboard ブロックの前後の空行を除く

## previousMatch

- [ ] 同じ Day の1つ前の試合
- [ ] Day の最初の試合は前の Day の最後の試合
- [ ] 最初の試合は null
- [ ] Day が飛んでいても直前の試合

## buildAiText

- [ ] 前の試合の分析 → ブリーフィング → 対戦結果の順
- [ ] 依頼文を付ける
- [ ] 前の試合がなければ現在の試合だけ
- [ ] 見出しラベルで各部分を区別する
- [ ] 空の部分は省く
- [ ] 依頼文が空でもエラーにしない

## currentDay

- [ ] 最大の Day 番号
- [ ] Day のノートがなければ null
- [ ] Day 以外の名前は無視する

## copyDayForAi

- [ ] 指定した Day の全試合を、依頼文つきでクリップボードにコピーする
- [ ] 1回の呼び出しでコピーする
- [ ] コピーした文章を返す
- [ ] Day が見つからなければ Error
- [ ] 前の試合は Day をまたいで探す

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| #74 | defaultInstruction・extractTexts | 8 |
| #75 | previousMatch・currentDay | 7 |
| #76 | buildAiText | 6 |
| #77 | copyDayForAi | 5 |
