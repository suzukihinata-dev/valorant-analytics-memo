# 詳細設計: ウィザード - 下書き

Issue #19 (T-0019) / 親の基本設計: `docs/design/basic/wizard.md`
対象のモジュール: `src/wizard/draft.ts`

関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。実装の Issue(下の表)でチェックを付ける。

## createDraftManager

- [ ] save した下書きを load で読める
- [ ] 下書きがなければ load は null
- [ ] clear すると load は null
- [ ] 壊れたデータ(型が違う)は null
- [ ] 保存は `draft` のキーに行う
- [ ] ほかのキー(設定)を壊さない
- [ ] target(新規は null、再編集は path と matchNumber)を保つ
- [ ] savedAt を保つ

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| #49 | createDraftManager | 8 |
