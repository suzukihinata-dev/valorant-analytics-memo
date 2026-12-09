# 詳細設計: Obsidian の殻 - Vault とコマンド

Issue #119 (T-0119) / 親の基本設計: `docs/design/basic/obsidian-shell.md`
対象のモジュール: `src/shell/vault-store.ts, src/shell/commands.ts`

関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。実装の Issue(下の表)でチェックを付ける。

## createVaultNoteStore

- [ ] listNotes は保存先とサブフォルダの .md だけを返す
- [ ] 保存先の外と .md 以外は返さない
- [ ] 保存先のフォルダ名は末尾の `/` があってもなくても同じ
- [ ] read は cachedRead に委譲する
- [ ] create は親フォルダがなければ作ってから作成する
- [ ] process は Vault.process に委譲し、存在しないパスは Error

## commandDefinitions

- [ ] 5つのコマンドを順に返す(新しいDayを始める、今のDayに試合を足す、試合を記録、スコアの推移を開く、現在のDayをAI用にコピー)
- [ ] id は重複せず、英小文字とハイフンだけ

## startNewDay

- [ ] 最大番号 + 1 のパス `<保存先>Day N.md` にノートを作る
- [ ] Day がなければ Day 1
- [ ] 新しいノートの本文は記入日時の行(newDayNoteContent)
- [ ] Day 以外のノートは番号の決定に使わない

## currentDayPath

- [ ] 最大の Day のパスを返す
- [ ] Day がなければ Day 1 を作って返す

## saveMatch

- [ ] append は末尾に N戦目のセクションを足す(前のセクションとの間に空行)
- [ ] append は buildMatchMarkdown(設定のテンプレート)の内容を書く
- [ ] replace は同じ N戦目のセクションだけを置き換える
- [ ] replace で N戦目がなければ Error
- [ ] ほかのセクションと記入日時の行は変えない

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| #124 | createVaultNoteStore | 6 |
| #125 | commandDefinitions・startNewDay・currentDayPath | 8 |
| #126 | saveMatch | 5 |
