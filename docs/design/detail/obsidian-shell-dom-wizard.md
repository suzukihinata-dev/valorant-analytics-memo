# 詳細設計: Obsidian の殻 - カードとウィザードの描画

Issue #120 (T-0120) / 親の基本設計: `docs/design/basic/obsidian-shell.md`
対象のモジュール: `src/shell/dom.ts(renderCard, renderWizardStep)`

関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。実装の Issue(下の表)でチェックを付ける。

## renderCard

- [ ] header・main・grid の3段を描く
- [ ] 結果のクラス(mm-result-win/loss/draw/none)を付ける
- [ ] 値のない項目は描かない
- [ ] 読めない行の通知を表示する
- [ ] 「編集」ボタンで onEdit を呼ぶ
- [ ] 再描画しても前の内容が残らない

## renderWizardStep

- [ ] info の画面は何戦目、エージェント、マップの欄を出す
- [ ] briefing・analysis・freeform はテンプレートの欄を出す(list は「＋項目を追加」ボタンつき)
- [ ] result の画面は数値欄を格子で出し、各欄に data-field を付ける
- [ ] エラーの欄に mm-invalid を付け、理由を欄の下に出す
- [ ] 欄の入力で onChange を新しい state で呼ぶ
- [ ] 「次へ」「戻る」ボタンで onNext・onBack を呼ぶ(info では「戻る」を出さない)
- [ ] confirm の画面はプレビューと「保存」ボタンを出す
- [ ] 貼り付け欄の入力で onPaste を呼ぶ
- [ ] list の「＋項目を追加」で入力行が1行増える

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| #128 | renderCard | 6 |
| #129 | renderWizardStep | 9 |
