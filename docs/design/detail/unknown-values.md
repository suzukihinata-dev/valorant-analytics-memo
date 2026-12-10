# 詳細設計: 欠損値(不明)の読み書き・検査・UI・表示

Issue #202 (T-0202) / 親の基本設計: `docs/design/basic/data-core.md`、`wizard.md`、`view-graph.md`、`obsidian-shell.md`
対象のモジュール: `src/core/scoreboard.ts`、`src/wizard/validation.ts`、`src/view/card.ts`、`src/shell/dom.ts`、`src/main.ts`
親の変更要求: #199(REQ-034, 039, 047)。データを持っていない欄を「不明」と明示する。保存は `キー: ?`、入力の文字列では `"?"`(`UNKNOWN_MARK`)。空欄(未入力)とは区別する。

## 変更の内容

- `scoreboard.ts`
  - `parseScoreboard`: 値が `?` の行は、`values.unknown` にキーを足す。`score: ?` は `score_ally`・`score_enemy`、`kda: ?` は `k`・`d`・`a`、`result`・`agent`・`map` と数値のキーはそのキー。`unreadable` にはしない。値のある行があれば、同じキーの不明は取り除く(値が優先)。`custom.<名前>: ?` は今までどおり読めない行(`unreadable`)、知らないキーの `?` は `unknownLines`(そのまま残す)。不明がなければ `unknown` は付けない。
  - `serializeScoreboard`: 保存するキーの順に、値があれば値、なくて不明なら `キー: ?` を書く。`score` は、2つの値が揃えば `13-2`、揃わず `score_ally` か `score_enemy` が不明なら `score: ?`。`kda` も同様(`k`・`d`・`a`)。
- `validation.ts`
  - `validateScoreboardInput`: 値が `"?"`(前後の空白は無視)の欄は、必須でも範囲でも検査しない。空欄は今までどおり必須ならエラー。
  - `toScoreboardValues`: `"?"` の欄は値にせず `unknown` にキーを入れる(不明がなければ `unknown` は付けない)。
  - `scoreboardToInput(values)`: 値を文字列にし、不明のキーは `"?"` にする。`custom` も文字列にする。`src/main.ts` のカードの「編集」はこの関数を使う。
- `card.ts(buildCardModel)`: `unknown` に、値がなく不明のキーを表示用のキー(`result`、`score`、`agent`、`map`、`kda`、そのほかは同名)で入れる(なければ空配列)。
- `dom.ts`
  - `renderCard`: `unknown` に `result` があれば結果の代わりに「不明」を出し、結果なしの色のクラスを付ける。`score`・`agent`・`map` は「不明」の文字。中の段は、`ps`・`acs`・`kda` が不明なら値の代わりに「不明」を出す。
  - `renderWizardStep`: 結果のボタンに4つ目の「不明」(`data-value="?"`)。数値欄の行に「不明」のチェック(`input[type=checkbox].mm-unknown[data-unknown=<キー>]`。チェックで入力欄を無効にして値を `"?"` に、外すと有効にして `""` に)。値が `"?"` で始まるときはチェック済み・無効。エージェント・マップの select は、空の選択肢の次に「不明」(`value="?"`)。現在の値が `"?"` のときは、一覧にない値として選択肢に足さない。
  - `renderGraphView`(一覧表): 値がなく不明のキーのセルは「−」ではなく「不明」。

## parseScoreboard・serializeScoreboard のテストリスト

- [x] `result: ?` を `unknown` に入れ、`result` の値は付けず、`unreadable` にしない [T-0202]
- [x] `score: ?` は score_ally・score_enemy、`kda: ?` は k・d・a を不明にする [T-0202]
- [x] 数値のキー(`ps: ?`)と `agent: ?` を不明にする [T-0202]
- [x] 値のある行は、同じキーの不明より優先する(今の動作を保つ回帰テスト。実装は不明の読み込みと同時に維持する)
- [x] `custom.x: ?` は今までどおり読めない行、知らないキーの `?` は `unknownLines` に元のまま残す(今の動作を保つ回帰テスト)
- [x] 不明がなければ `unknown` は付かない(今の動作を保つ回帰テスト)
- [x] `serializeScoreboard` は値がなく不明のキーを `キー: ?` で、保存するキーの順に書く [T-0202]
- [x] `score`・`kda` は構成する値のどれかが不明のとき `score: ?`・`kda: ?` と書く [T-0202]
- [x] 値があれば値が優先され、読んで書いて同じ本文になる(ラウンドトリップ) [T-0202]

## validateScoreboardInput・toScoreboardValues・scoreboardToInput のテストリスト

- [x] `"?"`(前後の空白つきも)の欄は、必須でも範囲でも数字でなくてもエラーにしない [T-0202]
- [x] 空欄は今までどおり必須ならエラー(今の動作を保つ回帰テスト)
- [x] `toScoreboardValues` は `"?"` の欄を値にせず `unknown` に入れる [T-0202]
- [x] 不明がなければ `unknown` は付かない(今の動作を保つ回帰テスト)
- [x] `scoreboardToInput` は値を文字列に、不明のキーを `"?"` に、`custom` を文字列にする [T-0202]
- [x] `scoreboardToInput` に `toScoreboardValues` をかけると元の入力に戻る(`"?"` も保たれる) [T-0202]

## buildCardModel・renderCard のテストリスト

- [x] `unknown` に、値がなく不明のキーを表示用のキー(`score`・`kda` など)で入れる。なければ空配列 [T-0202]
- [x] `result` が不明なら結果なしの色のクラスと「不明」を出す [T-0202]
- [x] `score`・`agent` が不明なら、ヘッダーに「不明」を出す [T-0202]
- [x] `ps`・`kda` が不明なら、中の段に値の代わりに「不明」を出す [T-0202]

## renderWizardStep(不明の UI)のテストリスト

- [x] 結果に4つ目のボタン「不明」があり、押すと `scoreboard.result` が `"?"` で、選択表示になる [T-0202]
- [x] 数値欄の「不明」のチェックを入れると入力欄が無効になり値が `"?"` に、外すと有効になり `""` に戻る [T-0202]
- [x] 値が `"?"` の欄は、チェック済み・無効で描かれる [T-0202]
- [x] エージェントの select に「不明」(`value="?"`)があり、選ぶと `scoreboard.agent` が `"?"` で、一覧にない値として足されない [T-0202]

## renderGraphView(一覧表)のテストリスト

- [x] 値がなく不明のキーのセルは「不明」、不明でない値なしのセルは「−」 [T-0202]

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| (T-0202 の IMP) | scoreboard.ts・validation.ts・card.ts・dom.ts・main.ts | 19 |
