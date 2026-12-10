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
- [x] briefing・analysis・freeform はテンプレートの欄を出す(list は「＋項目を追加」ボタンつき) [T-0167 で変更: 追加ボタンはやめ、複数行の textarea にする]
- [x] result の画面は数値欄を `table.mm-num-table` の行(th に項目名、td に入力欄)で出し、各入力欄に data-field を付ける [T-0154 で変更: 格子 → テーブル]
- [x] 必須の数値欄(`isRequiredNumField` が true)の項目名に「*」を付け、任意の項目には付けない [T-0154 で追加]
- [x] エラーの欄に mm-invalid を付け、理由を同じ行の入力欄の下に出す [T-0154 で変更: 欄の下 → 行内]
- [ ] 欄の入力で onChange を新しい state で呼ぶ
- [ ] 「次へ」「戻る」ボタンで onNext・onBack を呼ぶ(info では「戻る」を出さない)
- [ ] confirm の画面はプレビューと「保存」ボタンを出す
- [ ] 貼り付け欄の入力で onPaste を呼ぶ
- [x] list の「＋項目を追加」で入力行が1行増える [T-0167 で廃止]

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

## 変更(T-0167): 複数行のテキスト欄とエージェント・マップの select

親の変更要求: #164(REQ-021, 023, 024)、基本設計 #165。対象: `src/shell/dom.ts(renderWizardStep)`、`styles.css`、`src/main.ts`(`options` を渡す)。

- **テキスト欄(kind: text)と箇条書き欄(kind: list)は、どちらも `div.mm-field[data-field=<id>] > div.mm-label + textarea.mm-editor`** にする。`textarea` は `rows=5`。入力のたびに、`scrollHeight` が 0 より大きければ `style.height` を `auto` にしてから `scrollHeight` px にして、内容に合わせて伸ばす(最初の描画のあとにも1回行う)。
- list の `textarea`: 値は `items.join("\n")`。入力で `value` を行に分け、各行の前後の空白と行頭の「- 」「* 」を取り、空行を捨てて `string[]` にして `fields[<id>]` に入れる(`textarea` の値は書き換えない)。text は今までどおり文字列のまま。
- `buildMatchMarkdown`(`src/wizard/flow.ts`)も、list の各項目の前後の空白と行頭の「- 」「* 」を取ってから `- 項目` にする(REQ-021。textarea 側の整形と二重でも結果は同じ)。
- 「＋項目を追加」ボタン(`button.mm-add`)と、list の入力行(`.mm-list > input`)は廃止する。
- エージェント・マップ(info と result の両画面): `select[data-field=agent|map]`。`options` が省略されたら両方 `[]`。選択肢は、先頭に空の選択肢(`value=""`。agent は「選択してください」、map は「未選択」)、続いて `optionsWithCurrent(options.agents|maps, 現在の値)`。現在の値が選ばれた状態にする。`change` で `scoreboard[key]` を更新する(空の選択肢は `""`)。エラーは今までどおり `mm-invalid` と理由の `div.mm-error`(`select` の次の要素)。
- `styles.css`: `.mm-wizard input, .mm-wizard select, .mm-wizard textarea` は `border: none`、背景は `var(--background-secondary)`、角丸、`padding`、幅 100%。`textarea` は縦方向にだけリサイズでき、`min-height` は約5行。`:focus` は `box-shadow` でアクセント色(`var(--interactive-accent)`)の細い線を出す。`.mm-wizard .mm-invalid` は focus より優先して赤(`var(--text-error)`)。欄どうしは余白で区切り、線は引かない。見出し(`.mm-label`)は欄の上に置く。
- `main.ts`: `renderWizardStep` の第6引数に `{ agents: settings.agents, maps: settings.maps }` を渡す。

### renderWizardStep の追加のテストリスト

- [x] 箇条書き(list)・テキスト(text)の欄は `rows` が 5 以上の textarea で、`button.mm-add` と `.mm-list` がない [T-0167]
- [x] list の textarea の値は項目を改行でつないだもので、入力すると空行を捨て行頭の「- 」を取った配列が onChange に渡る [T-0167]
- [x] text の textarea の入力は文字列のまま onChange に渡る(今の動作を保つ回帰テスト。実装済み)
- [x] エージェントの select は先頭が空の選択肢で、一覧と、一覧にない保存済みの値が選択肢になり、保存済みの値が選ばれる [T-0167]
- [x] マップの select の先頭は「未選択」の空の選択肢で、`change` で `scoreboard.map` が更新される [T-0167]
- [x] `options` を省略しても select は描かれる(選択肢は空の選択肢と現在の値だけ) [T-0167]
- [x] select のエラー欄に `mm-invalid` が付き、理由が select の次の要素に出る [T-0167]

### styles.css のテストリスト

- [x] `.mm-wizard textarea` は `border: none`、`:focus` のスタイルがあり、`.mm-wizard .mm-invalid` がある [T-0167]

IMP では、上の変更で意味が変わる既存の項目(「list の「＋項目を追加」で入力行が1行増える」、list の入力行に関する項目)を、新しい項目に置き換える。

実装の Issue: (T-0167 の IMP) renderWizardStep の textarea 化・select 化、`styles.css`、`main.ts`(8 項目)。
