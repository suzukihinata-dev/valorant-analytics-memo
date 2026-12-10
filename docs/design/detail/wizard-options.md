# 詳細設計: 設定 - エージェント・マップの選択肢の一覧

Issue #168 (T-0168) / 親の基本設計: `docs/design/basic/ai-settings.md`、`docs/design/basic/obsidian-shell.md`
対象のモジュール: `src/settings/settings.ts`、`src/shell/dom.ts(renderSettings)`

親の変更要求: #164(REQ-024, 025)。関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。

## 標準の一覧

- `defaultAgents()`: アストラ、ブリムストーン、ブリーチ、チェンバー、クローブ、サイファー、デッドロック、フェード、ゲッコー、ハーバー、アイソ、ジェット、KAY/O、キルジョイ、ネオン、オーメン、フェニックス、レイズ、レイナ、セージ、スカイ、ソーヴァ、テホ、ヴァイパー、ヴァイス、ウェイレイ、ヨル(カタカナ表記。新しいエージェントは設定で足す)。
- `defaultMaps()`: アビス、アセント、バインド、ブリーズ、コロード、フラクチャー、ヘイヴン、アイスボックス、ロータス、パール、スプリット、サンセット。
- どちらも呼ぶたびに新しい配列を返す(呼び出し側が書き換えても標準は変わらない)。

## defaultAgents・defaultMaps・defaultSettings

- [ ] `defaultAgents()` に「ジェット」「セージ」が含まれ、重複がない [T-0168]
- [ ] `defaultMaps()` に「アセント」が含まれ、重複がない [T-0168]
- [ ] 戻り値を書き換えても、次の呼び出しの結果は変わらない [T-0168]
- [ ] `defaultSettings()` の `agents`・`maps` が標準の一覧と同じで、`defaultSettings()` どうしで配列を共有しない [T-0168]

## addOption / removeOption / moveOption / resetOptions(元の設定は変えない)

- [ ] `addOption` は末尾に足す。前後の空白は取る [T-0168]
- [ ] 空(空白だけ)の名前と、すでにある名前は足さない [T-0168]
- [ ] `agents` を足しても `maps` は変わらない(キーごとに独立) [T-0168]
- [ ] `removeOption` は名前を消す。ない名前なら変わらない [T-0168]
- [ ] `moveOption` は名前を指定の位置へ動かす。範囲外の位置は端に丸め、ない名前なら変わらない [T-0168]
- [ ] `resetOptions` は指定のキーだけ標準に戻し、もう一方は変えない [T-0168]

## optionsWithCurrent

- [ ] 現在の値が一覧になければ、末尾に足した新しい配列を返す [T-0168]
- [ ] 現在の値が一覧にあれば、同じ内容の配列を返す(元の配列は変えない) [T-0168]
- [ ] 現在の値が空・未定義なら、一覧のまま返す [T-0168]

## loadSettings / saveSettings

- [ ] 保存した `agents`・`maps` を復元する [T-0168]
- [ ] `agents`・`maps` が無い・文字列の配列でない(壊れている)ときは標準で補い、他の項目は壊さない [T-0168]
- [ ] 保存済みの古い設定(`agents`・`maps` なし)を読んでも、標準の一覧が入る [T-0168]

## renderSettings(一覧の編集 UI)

- `div.mm-setting` の中に、キー(`agents`・`maps`)ごとに `div[data-options=<キー>]` を置く。見出しは「エージェントの一覧」「マップの一覧」。
- 1名前につき1行(`div.mm-option-row`): 名前、「↑」(`button.mm-option-up`)、「↓」(`button.mm-option-down`)、「削除」(`button.mm-option-remove`)。
- 末尾に `input.mm-option-new`(placeholder「追加する名前」)と `button.mm-option-add`(「追加」)、`button.mm-option-reset`(「初期値に戻す」)。
- 操作は `addOption` など対応する関数を呼び、`onChange` に新しい設定を渡して、再描画する。

- [ ] 一覧の名前が行として並び、キーごとの `data-options` の欄がある [T-0168]
- [ ] 名前を入れて「追加」を押すと onChange に追加後の一覧が渡る [T-0168]
- [ ] 重複・空の名前では onChange を呼ばない [T-0168]
- [ ] 「削除」「↑」「↓」で、その名前が消える・1つ前後に動く [T-0168]
- [ ] 「初期値に戻す」でそのキーの一覧が標準に戻る [T-0168]

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| (T-0168 の IMP) | `settings.ts` の一覧の関数と `renderSettings` | 20 |
