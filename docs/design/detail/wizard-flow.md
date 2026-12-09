# 詳細設計: ウィザード - 画面遷移とテンプレート

Issue #10 (T-0010) / 親の基本設計: `docs/design/basic/wizard.md`
対象のモジュール: `src/wizard/flow.ts`

関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。実装の Issue(下の表)でチェックを付ける。

## defaultTemplates

- [ ] 試合の情報・ブリーフィング・分析・自由記述の4ステップの見出しを持つ
- [ ] ブリーフィングの欄は「前回までの反省」「この試合で意識すること」
- [ ] 分析の欄は「良かった点」「課題」「次の試合で試すこと」
- [ ] 箇条書きの欄は kind が list

## createInitialState

- [ ] 最初の画面は info
- [ ] matchNumber に渡された番号を入れる
- [ ] 前の試合の agent・map を初期値にする(最後の試合の値)
- [ ] 前の試合がなければ空
- [ ] scoreboard の欄はそれ以外は空

## goNext

- [ ] info → briefing → result → analysis → freeform → confirm の順に進む
- [ ] result で入力チェックを通れば analysis へ進む
- [ ] result で検査に失敗すれば進まず、エラーを返す
- [ ] confirm では進まずそのまま返す
- [ ] 進んでも入力内容を保つ

## goBack

- [ ] 前の画面へ戻る
- [ ] info では動かない
- [ ] 戻っても入力内容を保つ

## suggestionsFromPrevious

- [ ] 最後の試合の「次の試合で試すこと」の箇条書きを返す
- [ ] 見出しがなければ空配列
- [ ] 前の試合がなければ空配列
- [ ] 箇条書きの記号 `- ` を除く

## buildMatchMarkdown

- [ ] `## N戦目` で始める
- [ ] `### ブリーフィング` などの見出しをテンプレートの順に出力する
- [ ] list の欄は `- ` の箇条書きにする
- [ ] 空の欄は出力しない
- [ ] scoreboard ブロックを末尾に置く(serializeScoreboard を使う)
- [ ] 入力値の数値は toScoreboardValues で変換する

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| #39 | defaultTemplates・createInitialState | 9 |
| #40 | goNext・goBack | 8 |
| #41 | suggestionsFromPrevious・buildMatchMarkdown | 10 |
