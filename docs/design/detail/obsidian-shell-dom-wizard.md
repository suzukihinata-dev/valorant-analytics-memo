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
- [x] result の画面は数値欄を `table.mm-num-table` の行(th に項目名、td に入力欄)で出し、各入力欄に data-field を付ける [T-0154 で変更: 格子 → テーブル]
- [x] 必須の数値欄(`isRequiredNumField` が true)の項目名に「*」を付け、任意の項目には付けない [T-0154 で追加]
- [x] エラーの欄に mm-invalid を付け、理由を同じ行の入力欄の下に出す [T-0154 で変更: 欄の下 → 行内]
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
| (T-0154 の IMP) | renderWizardStep の数値欄のテーブル化、`isRequiredNumField`、`styles.css` | 4 |

## 変更(T-0154): 数値欄のテーブル化

親の変更要求: #151(REQ-031)、基本設計 #152。

- `renderWizardStep` の result 画面: `div.mm-grid` をやめ、`table.mm-num-table > tbody > tr` に変える。1行1項目で、`th`(項目名。必須なら末尾に「 *」)と `td`(入力欄 `input[data-field]` と、エラーがあれば `div.mm-error`)を持つ。`agent`・`map` の欄は今までどおり表の外(上)に出す。
- `src/wizard/validation.ts` に `isRequiredNumField(key: string): boolean` を足す(`NUM_RULES` の `required` を返す。未知のキーは false)。
- `styles.css`: `.mm-num-table`(幅100%、`th` は左寄せで幅 40%、`td` の入力欄は幅100%)を足し、数値欄の `.mm-grid` の4列と、狭い画面の2列の指定(`.mm-grid`)を消す。`.mm-card-grid` の2列は変えない。横スクロール(`overflow-x`)は付けない。

## isRequiredNumField

- [x] score_ally・score_enemy・acs・k・d・a は true [T-0154]
- [x] econ・dmg_r など任意の項目と、未知のキーは false [T-0154]

## styles.css

- [x] `.mm-num-table` を定義し、数値欄の `.mm-grid` を使わない [T-0154]
