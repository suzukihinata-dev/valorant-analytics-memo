# 詳細設計: スコアボードの列の訂正 - データ基盤と入力(PS・trade)

Issue #187 (T-0187) / 親の基本設計: `docs/design/basic/data-core.md`、`docs/design/basic/wizard.md`、`docs/design/basic/obsidian-shell.md`
対象のモジュール: `src/core/scoreboard.ts`、`src/wizard/validation.ts`、`src/wizard/paste.ts`、`src/shell/dom.ts(renderWizardStep の数値欄)`
親の変更要求: #184(REQ-030, 034, 037)。スコアボードの列は **PS｜KDA｜トレード｜ファースト・キル｜設置｜解除**(1列目は ACS ではなく PS、3列目はエコレーティングではなくトレード数)。

## 変更の内容

- `scoreboard.ts`
  - `SCOREBOARD_KEY_ORDER` を `result, score, agent, map, ps, acs, kda, trade, econ, fb, plants, defuses, dmg_r, kill_r, death_r, trade_r, assist_r, ability_r, plant_r, defuse_r` にする(`ps` を先頭の数値に。`acs`・`econ` の相対順は今までどおり)。
  - `NUMBER_KEYS` に `trade` を足し、`parseScoreboard` で `trade` を数値として読み、`unknownLines` に入れない。
- `validation.ts`
  - `ps`: 整数 0〜500、**必須**。`acs`: 整数 0〜999、**任意**。`trade`: 整数 0〜99、任意(新規)。`econ` は規則を残す(任意。既存ノートと互換)。
  - `isRequiredNumField` は規則の `required` を返すだけなので、`ps` が true、`acs` が false になる。
- `paste.ts`
  - 成績の行(`|` 区切りで、1列目が整数、2列目が `K/D/A`): 1列目を `ps` に入れる(`acs` ではない)。
  - K/D/A の後ろの整数(最大4つ)は、`trade`、`fb`、`plants`、`defuses` の順に**左詰め**で当てはめる(足りないのは末尾。5つ以上は先頭の4つだけ)。
- `dom.ts(renderWizardStep の result 画面)`
  - 数値欄の順を、味方スコア、敵スコア、PS、キル、デス、アシスト、トレード、ファースト・キル、設置、解除、ACS、以降は /R の項目に変える。`econ` は出さない。表示名は「PS」「トレード」「ファーストブラッド」「ACS」。

## parseScoreboard・serializeScoreboard のテストリスト

- [ ] `trade: 2` を `values.trade` に数値で読み、`unknownLines` に入れない [T-0187]
- [ ] `serializeScoreboard` は `ps`、`acs`、`kda`、`trade`、`econ`、`fb`、`plants`、`defuses` の順に書く [T-0187]
- [ ] `ps` と `trade` を含む scoreboard を読んで書くと同じ本文になる(ラウンドトリップ) [T-0187]
- [x] 既存ノートの `acs`・`econ` 行は、今までどおり読んで書ける(今の動作を保つ回帰テスト。実装済み)

## validateScoreboardInput・isRequiredNumField のテストリスト

- [ ] `ps` が空ならエラー、`acs` が空でもエラーにならない [T-0187]
- [ ] `ps` の範囲(0〜500)、`acs` の範囲(0〜999)、`trade` の範囲(0〜99)を検査する [T-0187]
- [x] `trade` は任意で、空欄ならエラーにならない(今の動作を保つ回帰テスト。実装済み)
- [ ] `isRequiredNumField("ps")` は true、`"acs"`・`"trade"` は false [T-0187]

## parsePaste のテストリスト

- [ ] 成績の行の1列目を `ps` に入れ、K/D/A の後ろを `trade`・`fb`・`plants`・`defuses` の順に拾う [T-0187]
- [ ] K/D/A の後ろが3つの行は左詰め(`trade`・`fb`・`plants` に入り、`defuses` は拾わない) [T-0187]
- [ ] K/D/A の後ろが5つ以上の行は、先頭の4つだけを使う [T-0187]
- [ ] 成績の行から `acs`・`econ` は拾わない [T-0187]

## renderWizardStep(数値欄)のテストリスト

- [ ] result の画面の数値欄の順が、味方スコア、敵スコア、PS、キル、デス、アシスト、トレード、ファースト・キル、設置、解除、ACS …の順で、`econ` の欄がない [T-0187]
- [ ] 必須の印(「*」)は PS にあり、ACS・トレードにはない [T-0187]

IMP では、上の変更で意味が変わる既存の単体テスト(`acs` を必須・貼り付けの1列目としているもの、右詰めの貼り付け、数値欄の順)を新しい項目に置き換え、必須の入力に `ps` が要るテストの入力データに `ps` を足す。

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| (T-0187 の IMP) | scoreboard.ts・validation.ts・paste.ts・dom.ts の数値欄 | 14 |
