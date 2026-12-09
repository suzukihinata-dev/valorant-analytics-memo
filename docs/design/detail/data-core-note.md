# 詳細設計: データ基盤 - ノート

Issue #15 (T-0015) / 親の基本設計: `docs/design/basic/data-core.md`
対象のモジュール: `src/core/note.ts`

関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。実装の Issue(下の表)でチェックを付ける。

## splitMatches

- [ ] `## N戦目` の見出しごとに分ける(N は半角数字)
- [ ] 見出しの前の文章は試合に含めない
- [ ] `###` 以下の見出しでは分けない
- [ ] コードブロックの中の `##` は見出しとみなさない
- [ ] 各セクションの最初の scoreboard ブロックの本文を返す
- [ ] 同じセクションに2つ目のブロックがあっても最初だけ
- [ ] ブロックがなければ scoreboardBody は undefined
- [ ] headingLine は見出しの 0 始まりの行番号
- [ ] `## N戦目` が1つもなければ空配列

## renderMatchSection

- [ ] `## N戦目` の見出しで始める
- [ ] `### <見出し>` を渡された順に出力する
- [ ] 各見出しの下に本文を置く
- [ ] 最後に ```scoreboard ブロックを置く

## replaceScoreboardBlock

- [ ] N戦目のブロックの本文だけを置き換える
- [ ] ほかの部分は 1 文字も変えない
- [ ] 改行コード(LF/CRLF)を保つ
- [ ] N戦目にブロックがなければセクションの末尾に追加する
- [ ] N戦目がなければ Error
- [ ] ほかの試合のブロックには触れない

## loadMatches

- [ ] `Day N.md` のノートだけを対象にする(ほかの名前は無視)
- [ ] サブフォルダのノートも含める
- [ ] Day 番号の小さい順に並べる
- [ ] 同じ Day の中はノート内で上にある順
- [ ] 試合のないノートは何も返さない

## saveMatchSection

- [ ] store.process を使って書き換える
- [ ] N戦目のセクションだけを置き換える
- [ ] ほかのセクションは変えない
- [ ] N戦目がなければ Error
- [ ] 更新関数は純粋で、再実行しても結果が同じ

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| #35 | splitMatches | 9 |
| #36 | renderMatchSection・replaceScoreboardBlock | 10 |
| #37 | loadMatches・saveMatchSection | 10 |
